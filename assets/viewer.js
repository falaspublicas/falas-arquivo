(function () {
  var data = JSON.parse(document.getElementById('page-data').textContent);
  var site = data.site;

  // ── Escape HTML ──────────────────────────────────────────────────────────
  function h(s) {
    if (s == null) return '';
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  // ── Paginated, searchable list ───────────────────────────────────────────
  // Wraps a long list in a search box + page controls when items > threshold.
  // State lives on window.__conn keyed by an auto id; events use globals.
  var __connSeq = 0;
  window.__conn = window.__conn || {};

  function renderConnectionList(label, items, opts) {
    // opts: { renderItem, searchFn, placeholder, perPage = 50 }
    var perPage = opts.perPage || 50;
    if (!items || !items.length) return '';

    var header = '<div class="section-label">' + h(label) +
                 ' (' + items.length + ')</div>';

    if (items.length <= perPage) {
      return header + items.map(opts.renderItem).join('');
    }

    var id = 'cn' + (++__connSeq);
    window.__conn[id] = {
      all: items,
      renderItem: opts.renderItem,
      searchFn: opts.searchFn,
      perPage: perPage,
      page: 0,
      query: ''
    };

    return header +
      '<div class="conn-toolbar">' +
        '<input type="search" class="conn-search" ' +
          'placeholder="' + h(opts.placeholder || 'filtrar nome, @handle ou ID…') + '" ' +
          'oninput="connSetQuery(\'' + id + '\', this.value)">' +
      '</div>' +
      '<div id="conn-list-' + id + '" class="conn-list">' + renderConnPage(id) + '</div>' +
      '<div id="conn-pager-' + id + '" class="conn-pager">' + renderConnPager(id) + '</div>';
  }

  function connFilteredItems(id) {
    var s = window.__conn[id];
    if (!s.query) return s.all;
    return s.all.filter(function (it) { return s.searchFn(it, s.query); });
  }

  function renderConnPage(id) {
    var s = window.__conn[id];
    var filtered = connFilteredItems(id);
    if (!filtered.length) {
      return '<div class="conn-empty">Nenhum resultado para &ldquo;' + h(s.query) + '&rdquo;</div>';
    }
    var start = s.page * s.perPage;
    return filtered.slice(start, start + s.perPage).map(s.renderItem).join('');
  }

  function renderConnPager(id) {
    var s = window.__conn[id];
    var filtered = connFilteredItems(id);
    var noun = filtered.length === 1 ? ' resultado' : ' resultados';
    if (filtered.length <= s.perPage) {
      return '<span class="conn-meta">' + filtered.length + noun + '</span>';
    }
    var totalPages = Math.ceil(filtered.length / s.perPage);
    return '<button class="conn-pgbtn" onclick="connGo(\'' + id + '\', -1)"' +
        (s.page === 0 ? ' disabled' : '') + '>← anterior</button>' +
      '<span class="conn-meta">página ' + (s.page + 1) + ' de ' + totalPages +
        ' · ' + filtered.length + noun + '</span>' +
      '<button class="conn-pgbtn" onclick="connGo(\'' + id + '\', 1)"' +
        (s.page === totalPages - 1 ? ' disabled' : '') + '>seguinte →</button>';
  }

  window.connSetQuery = function (id, q) {
    var s = window.__conn[id];
    if (!s) return;
    s.query = (q || '').toLowerCase().trim();
    s.page = 0;
    document.getElementById('conn-list-' + id).innerHTML = renderConnPage(id);
    document.getElementById('conn-pager-' + id).innerHTML = renderConnPager(id);
  };

  window.connGo = function (id, delta) {
    var s = window.__conn[id];
    if (!s) return;
    var filtered = connFilteredItems(id);
    var totalPages = Math.max(1, Math.ceil(filtered.length / s.perPage));
    s.page = Math.max(0, Math.min(totalPages - 1, s.page + delta));
    document.getElementById('conn-list-' + id).innerHTML = renderConnPage(id);
    document.getElementById('conn-pager-' + id).innerHTML = renderConnPager(id);
    var top = document.getElementById('conn-list-' + id);
    if (top && top.scrollIntoView) top.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // ── Base DOM ─────────────────────────────────────────────────────────────
  document.body.innerHTML =
    '<header class="site-header">' +
      '<div style="display:flex;align-items:center;gap:16px;">' +
        '<a class="site-title" href="/">Falas <span>P\xfablicas</span></a>' +
        '<span class="site-desc">' + h(site.description) + '</span>' +
      '</div>' +
      '<a class="site-back" href="/">← \xedndice</a>' +
    '</header>' +
    '<div class="page" id="vw-page"></div>' +
    '<div class="lb-overlay" id="lb-overlay">' +
      '<button class="lb-close" onclick="closeLb()">✕ fechar</button>' +
      '<div id="lb-content"></div>' +
      '<a class="lb-download" id="lb-dl" href="#" download>↓ download</a>' +
    '</div>' +
    '<footer class="site-footer">' +
      '<a href="/">' + h(site.title) + '</a> \xb7 arquivo de registro p\xfablico \xb7 cc by-nc-sa 4.0' +
    '</footer>';

  var pageEl = document.getElementById('vw-page');

  // ── Dispatch ─────────────────────────────────────────────────────────────
  if (data.type === 'perfil')    renderPerfil(pageEl, data);
  else if (data.type === 'conteudo')  renderConteudo(pageEl, data);
  else if (data.type === 'interacao') renderInteracao(pageEl, data);

  // ── Lightbox events ──────────────────────────────────────────────────────
  document.getElementById('lb-overlay').addEventListener('click', function (e) {
    if (e.target === this) closeLb();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeLb(); });

  // ── Media helpers ────────────────────────────────────────────────────────
  function classifyMedia(midia) {
    var images = [], pageCaptures = [], importBatches = {};
    for (var i = 0; i < midia.length; i++) {
      var m = midia[i];
      if (m.tipo === 'screenshot') {
        images.push(m);
      } else if (m.tipo === 'captura_pagina' || m.tipo === 'captura_conteudo') {
        pageCaptures.push(m);
      } else if (m.tipo === 'csv-import' || m.tipo === 'html-capture') {
        var batch = m.filename.split('/')[0];
        if (!importBatches[batch]) importBatches[batch] = [];
        importBatches[batch].push(m);
      } else if (m.tipo !== 'foto_perfil') {
        images.push(m);
      }
    }
    return { images: images, pageCaptures: pageCaptures, importBatches: importBatches };
  }

  // classify including all media types (no foto_perfil exclusion — used for conteudo/interacao)
  function classifyMediaFull(midia) {
    var images = [], pageCaptures = [], importBatches = {};
    for (var i = 0; i < midia.length; i++) {
      var m = midia[i];
      if (m.tipo === 'foto_perfil' || m.tipo === 'screenshot') {
        images.push(m);
      } else if (m.tipo === 'captura_pagina' || m.tipo === 'captura_conteudo') {
        pageCaptures.push(m);
      } else if (m.tipo === 'csv-import' || m.tipo === 'html-capture') {
        var batch = m.filename.split('/')[0];
        if (!importBatches[batch]) importBatches[batch] = [];
        importBatches[batch].push(m);
      } else {
        images.push(m);
      }
    }
    return { images: images, pageCaptures: pageCaptures, importBatches: importBatches };
  }

  function isImageFile(filename) {
    return /\.(jpg|jpeg|png|webp|gif)$/i.test(filename);
  }

  function renderImgOrCapture(m, rowClass) {
    if (isImageFile(m.filename)) {
      return '<img class="evidence-img" src="' + h(m.resolved_url) + '" alt="Captura de tela" onclick="openLb(this.src, false)">';
    }
    return '<div class="' + rowClass + '" onclick="openLb(\'' + h(m.resolved_url) + '\', true)" style="cursor:pointer;justify-content:space-between;border-left:3px solid #3498db;">' +
      '<span style="font-family:var(--mono);font-size:11px;color:var(--text-dim);">🌐 P\xe1gina original (HTML)</span>' +
      '<span style="font-family:var(--mono);font-size:9px;color:var(--text-muted);">' + h(m.filename) + '</span>' +
    '</div>';
  }

  function renderBatchRow(m, rowClass) {
    var shortName = m.filename.indexOf('/') !== -1 ? m.filename.split('/')[1] : m.filename;
    if (m.tipo === 'html-capture') {
      return '<div class="' + rowClass + '" onclick="openLb(\'' + h(m.resolved_url) + '\', true)" style="cursor:pointer;justify-content:space-between;border-left:3px solid #3498db;">' +
        '<span style="font-family:var(--mono);font-size:11px;color:var(--text-dim);">🌐 Lista original (HTML)</span>' +
        '<span style="font-family:var(--mono);font-size:9px;color:var(--text-muted);">' + h(shortName) + '</span>' +
      '</div>';
    }
    return '<a class="' + rowClass + '" href="' + h(m.resolved_url) + '" target="_blank" rel="noopener" style="justify-content:space-between;border-left:3px solid #27ae60;">' +
      '<span style="font-family:var(--mono);font-size:11px;color:var(--text-dim);">📊 Dados da lista (CSV)</span>' +
      '<span style="font-family:var(--mono);font-size:9px;color:var(--text-muted);">' + h(shortName) + '</span>' +
    '</a>';
  }

  function renderMediaSections(classified, rowClass) {
    var html = '';
    var imgs = classified.images, caps = classified.pageCaptures, batches = classified.importBatches;

    if (imgs.length) {
      html += '<div class="section-label">Evid\xeancia Visual</div>';
      for (var i = 0; i < imgs.length; i++) html += renderImgOrCapture(imgs[i], rowClass);
    }
    if (caps.length) {
      html += '<div class="section-label">Capturas de P\xe1gina</div>';
      for (var i = 0; i < caps.length; i++) {
        html += '<div class="' + rowClass + '" onclick="openLb(\'' + h(caps[i].resolved_url) + '\', true)" style="cursor:pointer;justify-content:space-between;border-left:3px solid #3498db;">' +
          '<span style="font-family:var(--mono);font-size:11px;color:var(--text-dim);">🌐 P\xe1gina original (HTML)</span>' +
          '<span style="font-family:var(--mono);font-size:9px;color:var(--text-muted);">' + h(caps[i].filename) + '</span>' +
        '</div>';
      }
    }
    var batchKeys = Object.keys(batches).sort();
    if (batchKeys.length) {
      html += '<div class="section-label">Dados de Importa\xe7\xe3o</div>';
      for (var k = 0; k < batchKeys.length; k++) {
        var batch = batchKeys[k];
        var ts = batch.slice(0,10) + ' ' + batch.slice(11,13) + ':' + batch.slice(14,16);
        html += '<div style="font-family:var(--mono);font-size:9px;letter-spacing:0.12em;text-transform:uppercase;color:var(--text-muted);padding:10px 12px 4px;border-top:1px solid var(--border);margin-top:4px;">' + h(ts) + '</div>';
        var items = batches[batch].slice().sort(function(a,b){ return a.tipo.localeCompare(b.tipo); });
        for (var j = 0; j < items.length; j++) html += renderBatchRow(items[j], rowClass);
      }
    }
    return html;
  }

  function evidenceNotes() {
    return '<div class="section-label">Sobre as evid\xeancias</div>' +
    '<div class="blockquote" style="line-height:1.8;">' +
      '🌐 <strong>P\xe1gina original (HTML)</strong> — arquivo da p\xe1gina como estava no momento do registro, com endere\xe7o e data.<br>' +
      '🖼️ <strong>Captura de tela</strong> — imagem da p\xe1gina como aparecia na tela.<br>' +
      '📊 <strong>Dados de lista (CSV)</strong> — tabela com os perfis que apareciam na lista da plataforma. Pode ser aberta em qualquer editor de texto ou planilha.' +
    '</div>';
  }

  // ── renderPerfil ──────────────────────────────────────────────────────────
  function renderPerfil(el, data) {
    var p = data.perfil;
    var tags = data.tags || [];
    var midia = data.midia || [];
    var conteudos = data.conteudos || [];
    var interacoesByAutor = data.interacoes_by || [];
    var seguidosPor = data.seguidos_por || [];

    var foto = null;
    for (var i = 0; i < midia.length; i++) {
      if (midia[i].tipo === 'foto_perfil') { foto = midia[i]; break; }
    }

    var tagHtml = tags.map(function(t) {
      return '<span class="tag" style="background:' + h(t.cor) + '22;color:' + h(t.cor) + ';border-color:' + h(t.cor) + '44;">' + h(t.label) + '</span>';
    }).join('');

    var html = '<div class="record-stamp">perfil \xb7 ' + h(p.id) + '</div>';
    html += '<div class="profile-card">';
    if (foto) html += '<img class="profile-photo" src="' + h(foto.resolved_url) + '" alt="Foto de ' + h(p.nome_da_conta) + '">';
    html += '<div class="profile-info">' +
      '<div class="profile-platform">' + h(p.plataforma) + '</div>' +
      '<div class="profile-name">' + h(p.nome_da_conta) + '</div>' +
      (p.usuario ? '<div class="profile-handle">@' + h(p.usuario) + '</div>' : '') +
      (p.nome_completo_real ? '<div class="profile-handle" style="color:var(--text-muted);">' + h(p.nome_completo_real) + '</div>' : '') +
      (p.url_perfil ? '<a class="profile-link" href="' + h(p.url_perfil) + '" target="_blank" rel="noopener">↗ ver perfil original</a>' : '') +
      (tagHtml ? '<div class="tag-list">' + tagHtml + '</div>' : '') +
    '</div></div>';

    if (p.descricao) html += '<div class="section-label">Descri\xe7\xe3o</div><p class="body-text">' + h(p.descricao) + '</p>';

    // Media (excluding foto_perfil — that's shown in the card)
    var classified = classifyMedia(midia);
    html += renderMediaSections(classified, 'content-row');

    // Authored content
    html += renderConnectionList('Conte\xfados Arquivados', conteudos, {
      placeholder: 'filtrar t\xedtulo ou ID…',
      renderItem: function (c) {
        return '<a class="content-row" href="/dados/conteudo/' + h(c.id) + '/">' +
          '<span class="cr-id">' + h(c.id) + '</span>' +
          '<span class="cr-title">' + h(c.title) + '</span>' +
          '<span class="cr-date">' + (c.capturado_em ? h(c.capturado_em.slice(0,10)) : '') + '</span>' +
        '</a>';
      },
      searchFn: function (c, q) {
        return (c.id || '').toLowerCase().indexOf(q) !== -1 ||
               (c.title || '').toLowerCase().indexOf(q) !== -1;
      }
    });

    // Follows by this profile
    var follows = interacoesByAutor.filter(function (i) { return i.tipo === 'seguimento'; });
    var outrasInteracoes = interacoesByAutor.filter(function (i) { return i.tipo !== 'seguimento'; });

    html += renderConnectionList('Segue', follows, {
      renderItem: function (f) {
        return '<a class="content-row" href="/dados/perfis/' + h(f.destino_id || '') + '/" style="border-color:#00b4d822;">' +
          '<span class="cr-id" style="color:#00b4d8;font-family:var(--mono);font-size:10px;">follow</span>' +
          '<span class="cr-title">' + h(f.destino_nome || f.destino_id || '') + '</span>' +
          '<span class="cr-date">' + (f.capturado_em ? h(f.capturado_em.slice(0,10)) : '') + '</span>' +
        '</a>';
      },
      searchFn: function (f, q) {
        return (f.destino_id || '').toLowerCase().indexOf(q) !== -1 ||
               (f.destino_nome || '').toLowerCase().indexOf(q) !== -1;
      }
    });

    html += renderConnectionList('Seguido Por', seguidosPor, {
      renderItem: function (s) {
        return '<a class="content-row" href="/dados/perfis/' + h(s.autor_id) + '/" style="border-color:#00b4d822;">' +
          '<span class="cr-id" style="color:#00b4d8;font-family:var(--mono);font-size:10px;">follow</span>' +
          '<span class="cr-title">' + h(s.autor_nome || '') + '</span>' +
          '<span class="cr-date">' + (s.capturado_em ? h(s.capturado_em.slice(0,10)) : '') + '</span>' +
        '</a>';
      },
      searchFn: function (s, q) {
        return (s.autor_id || '').toLowerCase().indexOf(q) !== -1 ||
               (s.autor_nome || '').toLowerCase().indexOf(q) !== -1;
      }
    });

    html += renderConnectionList('Intera\xe7\xf5es Documentadas', outrasInteracoes, {
      placeholder: 'filtrar tipo, t\xedtulo ou ID…',
      renderItem: function (inter) {
        var badgeCls = inter.tipo === 'curtida'
          ? 'background:#1a0a1a;color:#e91e63;border:1px solid #3d1a30;'
          : 'background:#0a1a2a;color:#3498db;border:1px solid #1a3050;';
        return '<a class="content-row" href="/dados/conteudo/' + h(inter.conteudo_id || '') + '/" style="opacity:0.82;">' +
          '<span class="cr-id" style="display:flex;align-items:center;gap:6px;">' +
            '<span style="font-family:var(--mono);font-size:9px;padding:2px 6px;border-radius:2px;font-weight:600;' + badgeCls + '">' + h(inter.tipo) + '</span>' +
          '</span>' +
          '<span class="cr-title">' + h(inter.conteudo_title || '') + '</span>' +
          '<span class="cr-date">' + (inter.capturado_em ? h(inter.capturado_em.slice(0,10)) : '') + '</span>' +
        '</a>';
      },
      searchFn: function (inter, q) {
        return (inter.conteudo_id || '').toLowerCase().indexOf(q) !== -1 ||
               (inter.conteudo_title || '').toLowerCase().indexOf(q) !== -1 ||
               (inter.tipo || '').toLowerCase().indexOf(q) !== -1;
      }
    });

    html += evidenceNotes();
    html += '<div class="section-label">Notas Legais</div>' +
      '<div class="blockquote">Este perfil foi documentado a partir de fontes publicamente acess\xedveis. Nenhuma informa\xe7\xe3o privada foi coletada ou exibida.</div>';

    el.innerHTML = html;
  }

  // ── renderConteudo ────────────────────────────────────────────────────────
  function renderConteudo(el, data) {
    var c = data.conteudo;
    var tags = data.tags || [];
    var autor = data.autor;
    var autorFoto = data.autor_foto;
    var contexto = data.contexto;
    var interacoes = data.interacoes || [];
    var midia = data.midia || [];

    var tagHtml = tags.map(function(t) {
      return '<span class="tag" style="background:' + h(t.cor) + '22;color:' + h(t.cor) + ';border-color:' + h(t.cor) + '44;">' + h(t.label) + '</span>';
    }).join('');

    var html = '<div class="record-stamp">conte\xfado \xb7 ' + h(c.id) + '</div>' +
      '<div class="content-title">' + h(c.title) + '</div>';

    html += '<div class="meta-strip">';
    if (c.capturado_em) html += '<div class="meta-item"><div class="meta-label">Capturado em</div><div class="meta-value">' + h(c.capturado_em.slice(0,10)) + '</div></div>';
    html += '<div class="meta-item"><div class="meta-label">Plataforma</div><div class="meta-value">' + h(c.plataforma) + '</div></div>';
    if (c.url_origem) html += '<div class="meta-item"><div class="meta-label">Fonte Original</div><div class="meta-value"><a href="' + h(c.url_origem) + '" target="_blank" rel="noopener">↗ ver fonte</a></div></div>';
    if (contexto) html += '<div class="meta-item"><div class="meta-label">Publicado em</div><div class="meta-value"><a href="/dados/perfis/' + h(contexto.id) + '/">' + h(contexto.nome_da_conta) + '</a></div></div>';
    html += '</div>';

    if (tagHtml) html += '<div class="tag-list" style="margin-bottom:32px;">' + tagHtml + '</div>';

    if (autor) {
      html += '<div class="section-label">Autor</div>' +
        '<a class="autor-strip" href="/dados/perfis/' + h(autor.id) + '/">' +
        (autorFoto ? '<img class="autor-photo" src="' + h(autorFoto.resolved_url) + '" alt="' + h(autor.nome_da_conta) + '">' : '') +
        '<div>' +
          '<div class="autor-name">' + h(autor.nome_da_conta) + '</div>' +
          (autor.usuario ? '<div class="autor-handle">@' + h(autor.usuario) + ' \xb7 ' + h(autor.plataforma) + '</div>' : '') +
        '</div>' +
        '<span style="margin-left:auto;font-family:var(--mono);font-size:10px;color:var(--text-muted);">' + h(autor.id) + '</span>' +
        '</a>';
    }

    if (c.descricao) html += '<div class="section-label">Descri\xe7\xe3o</div><p class="body-text">' + h(c.descricao) + '</p>';
    if (c.transcricao) html += '<div class="section-label">Transcri\xe7\xe3o</div><div class="transcription">&ldquo;' + h(c.transcricao) + '&rdquo;</div>';

    var classified = classifyMediaFull(midia);
    html += renderMediaSections(classified, 'interaction-row');

    html += renderConnectionList('Intera\xe7\xf5es Documentadas', interacoes, {
      placeholder: 'filtrar tipo, nome, @handle ou ID…',
      renderItem: function (inter) {
        var badgeCls = inter.tipo === 'curtida' ? 'int-curtida' : 'int-compartilhamento';
        return '<a class="interaction-row" href="/dados/interacoes/' + h(inter.id) + '/">' +
          '<span class="int-badge ' + badgeCls + '">' + h(inter.tipo) + '</span>' +
          '<span style="font-size:13px;color:var(--text);">' + h(inter.nome_da_conta || '') + '</span>' +
          (inter.usuario ? '<span style="font-family:var(--mono);font-size:10px;color:var(--text-muted);">@' + h(inter.usuario) + '</span>' : '') +
          '<span style="margin-left:auto;font-family:var(--mono);font-size:10px;color:var(--text-muted);">' + h(inter.id) + '</span>' +
        '</a>';
      },
      searchFn: function (inter, q) {
        return (inter.id || '').toLowerCase().indexOf(q) !== -1 ||
               (inter.nome_da_conta || '').toLowerCase().indexOf(q) !== -1 ||
               (inter.usuario || '').toLowerCase().indexOf(q) !== -1 ||
               (inter.tipo || '').toLowerCase().indexOf(q) !== -1;
      }
    });

    html += evidenceNotes();
    html += '<div class="section-label">Notas Legais</div>' +
      '<div class="blockquote">Este conte\xfado foi capturado de uma fonte p\xfablica. A transcri\xe7\xe3o \xe9 fiel ao original.</div>';

    el.innerHTML = html;
  }

  // ── renderInteracao ───────────────────────────────────────────────────────
  function renderInteracao(el, data) {
    var inter = data.interacao;
    var autor = data.autor;
    var autorFoto = data.autor_foto;
    var conteudo = data.conteudo;
    var destino = data.destino;
    var midia = data.midia || [];

    var typeCls = inter.tipo === 'curtida' ? 'type-curtida' :
                  inter.tipo === 'seguimento' ? 'type-seguimento' :
                  'type-compartilhamento';

    var html = '<div class="record-stamp">intera\xe7\xe3o \xb7 ' + h(inter.id) + '</div>' +
      '<div class="int-header">' +
        '<span class="int-type-badge ' + typeCls + '">' + h(inter.tipo) + '</span>' +
        (inter.capturado_em ? '<span style="font-family:var(--mono);font-size:11px;color:var(--text-dim);">' + h(inter.capturado_em.slice(0,10)) + '</span>' : '') +
        (inter.url_evidencia ? '<a href="' + h(inter.url_evidencia) + '" target="_blank" rel="noopener" style="font-family:var(--mono);font-size:10px;color:var(--red);">↗ fonte</a>' : '') +
      '</div>';

    if (autor) {
      html += '<div class="section-label">Autor da Intera\xe7\xe3o</div>' +
        '<a class="linked-card" href="/dados/perfis/' + h(autor.id) + '/">' +
        (autorFoto ? '<img class="linked-photo" src="' + h(autorFoto.resolved_url) + '" alt="' + h(autor.nome_da_conta) + '">' : '') +
        '<div>' +
          '<div style="font-size:14px;font-weight:600;color:var(--text);">' + h(autor.nome_da_conta) + '</div>' +
          (autor.usuario ? '<div style="font-family:var(--mono);font-size:11px;color:var(--text-dim);">@' + h(autor.usuario) + ' \xb7 ' + h(autor.plataforma) + '</div>' : '') +
        '</div>' +
        '<span class="linked-id">' + h(autor.id) + '</span>' +
        '</a>';
    }

    if (conteudo) {
      html += '<div class="section-label">Conte\xfado Alvo</div>' +
        '<a class="linked-card" href="/dados/conteudo/' + h(conteudo.id) + '/">' +
        '<div>' +
          '<div style="font-size:14px;font-weight:600;color:var(--text);">' + h(conteudo.title) + '</div>' +
          '<div style="font-family:var(--mono);font-size:11px;color:var(--text-dim);">' + h(conteudo.plataforma) + (conteudo.capturado_em ? ' \xb7 ' + h(conteudo.capturado_em.slice(0,10)) : '') + '</div>' +
        '</div>' +
        '<span class="linked-id">' + h(conteudo.id) + '</span>' +
        '</a>';
    }

    if (destino) {
      html += '<div class="section-label">Perfil Seguido</div>' +
        '<a class="linked-card" href="/dados/perfis/' + h(destino.id) + '/">' +
        (destino.foto_url ? '<img class="linked-photo" src="' + h(destino.foto_url) + '" alt="' + h(destino.nome_da_conta) + '">' : '') +
        '<div>' +
          '<div style="font-size:14px;font-weight:600;color:var(--text);">' + h(destino.nome_da_conta) + '</div>' +
          (destino.usuario ? '<div style="font-family:var(--mono);font-size:11px;color:var(--text-dim);">@' + h(destino.usuario) + ' \xb7 ' + h(destino.plataforma) + '</div>' : '') +
        '</div>' +
        '<span class="linked-id">' + h(destino.id) + '</span>' +
        '</a>';
    }

    var classified = classifyMediaFull(midia);
    html += renderMediaSections(classified, 'interaction-row');

    html += evidenceNotes();
    html += '<div class="section-label">Notas Legais</div>' +
      '<div class="blockquote">Esta intera\xe7\xe3o foi capturada de uma fonte p\xfablica. Constitui evid\xeancia de endosso p\xfablico ao conte\xfado referenciado.</div>';

    el.innerHTML = html;
  }

  // ── Lightbox (global) ────────────────────────────────────────────────────
  window.openLb = function (src, isCapture) {
    var overlay = document.getElementById('lb-overlay');
    var content = document.getElementById('lb-content');
    var dl = document.getElementById('lb-dl');
    if (isCapture) {
      content.innerHTML = '<iframe class="lb-iframe" src="' + src + '" sandbox="allow-same-origin allow-scripts"></iframe>';
    } else {
      content.innerHTML = '<img class="lb-img" src="' + src + '" alt="evid\xeancia">';
    }
    dl.href = src;
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
  };

  window.closeLb = function () {
    document.getElementById('lb-overlay').classList.remove('open');
    document.getElementById('lb-content').innerHTML = '';
    document.body.style.overflow = '';
  };

})();
