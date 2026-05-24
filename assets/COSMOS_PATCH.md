# cosmos.gl v2.6.4 — mobile picking precision patch

## Problem

cosmos.gl's hover-point picking shader writes the integer point index into the
R channel of a `colorType:"float"` FBO. On iOS Safari and many Android devices,
`EXT_color_buffer_float` is unsupported; regl silently degrades the FBO to
RGBA16F (half-float). The 11-bit mantissa quantises the integer index for any
node beyond ~2048 (quantum ≥2 at 2048, ≥4 at 4096, ≥8 at 8192, ≥16 at 16384).
At 32615 nodes the quantum is 16, so a click on node 32598 gets read back as
32592 — a different profile six slots away.

**Confused pairs reported:**
- C-000000000001 ↔ P-000000032615 (delta 6, quantum 16)
- P-000000010695 ↔ P-000000010693 (delta 2, quantum 8)
- P-000000005440 ↔ P-000000005437 (delta 3, quantum 4)
- P-000000006031 ↔ P-000000006029 (delta 2, quantum 4)

All match round-to-nearest-even fp16 quantisation of the vertex index.

## Fix

**Encode the index across two fp16-safe channels (R + G), add an explicit hit
flag in B, and unpack on readback.** Each channel carries a value < 2048
(fp16-exact), giving 16-bit range (2048 × 16 = 32768 — enough for the current
32615 nodes with ~150 headroom).

### Patch 1 — vertex shader `yv` (byte 280134 in original bundle)

```diff
     float index = pointIndices.g * pointsTextureSize + pointIndices.r;
-    rgba = vec4(index, size, pointPosition.xy);
+    float indexLow = mod(index, 2048.0);
+    float indexHigh = floor(index / 2048.0);
+    rgba = vec4(indexLow, indexHigh, 1.0, pointPosition.x);
```

- R = index % 2048 (low 11 bits, fp16-exact)
- G = index // 2048 (high bits, 0–15, fp16-exact)
- B = 1.0 (explicit hit flag — always 1 when a point is under the cursor)
- A = position.x (not used by our code — we ignore the position arg in
  `onPointClick`/`onPointMouseOver`)

### Patch 2 — readback in `findHoveredPoint` (byte 363975 in original bundle)

```diff
-if(i[1]){const d=i[0];((o=this.store.hoveredPoint)==null?void 0:o.index)!==d&&(e=!0);const y=i[2],S=i[3];this.store.hoveredPoint={index:d,position:[y,S]}}
+if(i[2]>.5){const d=Math.round(i[0]+i[1]*2048);((o=this.store.hoveredPoint)==null?void 0:o.index)!==d&&(e=!0);const y=i[3],S=0;this.store.hoveredPoint={index:d,position:[y,S]}}
```

- Hit check moves from `i[1]` (G=size, which is now part of the index) to
  `i[2]` (B=1.0 hit flag, > 0.5 threshold for fp16 tolerance).
- Index unpacked: `Math.round(i[0] + i[1] × 2048)`.
- Position read from `i[3]`; y is set to 0 (we never consume position from the
  callbacks — `onPointClick(idx)` and `onPointMouseOver(idx)` only use the
  first arg).

### What is NOT changed

- FBO `colorType` stays `"float"` — the encoded values are all < 2048, so
  they survive RGBA16F degradation intact.
- The `gv` fragment shader (passthrough `gl_FragColor = rgba`) is untouched.
- The `rgba = vec4(0.0)` no-hit path in `yv` is untouched — the FBO clear to
  zeros means `i[2]` (B) is 0 → no hit.

## Re-applying after a cosmos.gl upgrade

1. Download the new version:  
   `curl -sL "https://cdn.jsdelivr.net/npm/@cosmos.gl/graph@<VERSION>/dist/index.min.js" -o /tmp/cosmos.js`
2. Find the shader line to patch:  
   `grep -ob 'rgba = vec4(index, size, pointPosition.xy)' /tmp/cosmos.js`
3. Find the readback line to patch:  
   `grep -ob 'if(i\[1\]){const d=i\[0\]' /tmp/cosmos.js`
4. Apply the same replacements (the exact minified variable names may differ
   across cosmos.gl versions — verify the surrounding context).
5. Copy to `_build/assets/cosmos.gl.v<VERSION>.js` and update the `<script>`
   tag in `_build/index.html`.
6. Run a build and test hover/click on a real mobile device against a pair
   from the list above.

## Verification

On the patched bundle, with the dev server running (`python _tools/server.py dev`),
open the preview on a mobile device (or Chrome DevTools mobile emulation),
hover over a known high-index node, and verify the side panel opens for the
correct profile (the ID shown in `.sp-id` should match the label you hovered).
