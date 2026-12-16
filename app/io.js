/*
 * KEYFILL PLAY — importar (GT Title do vMix, PSD) e exportar (HTML, SPX, OGraf, vídeo com alfa, PNG, JSON).
 */
(function () {
  'use strict';
  var P = window.KeyfillProject;
  var X = window.KeyfillExporter;
  var V = window.KeyfillVideo;
  var api = window.keyfill;
  var E = function () { return window.KeyfillEditor; };
  var el = function () { return E().el.apply(null, arguments); };

  /** Janela de diálogo simples por cima de tudo. Devolve close(). */
  function dialog(title, body, opts) {
    opts = opts || {};
    var modal = document.getElementById('modal');
    modal.innerHTML = '';
    modal.classList.remove('hidden');
    var close = function () {
      window.removeEventListener('keydown', onKey, true);
      modal.classList.add('hidden');
      modal.innerHTML = '';
      if (opts.onClose) opts.onClose();
    };
    var onKey = function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
    window.addEventListener('keydown', onKey, true);
    var box = el('div', { class: 'dialog-box', style: opts.width ? 'width:' + opts.width + 'px' : null }, [
      el('div', { class: 'modal-head' }, [el('span', { text: title }), el('span', { class: 'sp' }), el('button', { class: 'mini', text: 'Fechar  Esc', onclick: close })]),
      el('div', { class: 'dialog-body' }, [body])
    ]);
    modal.appendChild(box);
    modal.onmousedown = function (e) { if (e.target === modal) close(); };
    return close;
  }

  function baseName(n) { return String(n || '').replace(/\.[^.]+$/, ''); }

  /* ================================================================== */
  /* Importar                                                            */
  /* ================================================================== */

  function openImport() {
    var close;
    var card = function (title, desc, ext, fn) {
      return el('button', { class: 'choice', onclick: function () { close(); fn(); } }, [
        el('b', { text: title }), el('span', { text: desc }), el('code', { text: ext })
      ]);
    };
    var body = el('div', { class: 'choices' }, [
      card('Título do vMix (GT Title)', 'Camadas, textos, imagens, formas e animações de entrada e saída do GT Designer.', '.gtzip  .gtxml', importGt),
      card('Photoshop', 'Cada layer visível vira uma camada; os textos ficam editáveis e passam a campos do operador.', '.psd', importPsd)
    ]);
    body.appendChild(el('div', { class: 'hint', html: 'O import cria um projeto novo. Depois ajusta tempos e posições na timeline e grava como <code>.kfp</code>.' }));
    close = dialog('Importar', body, { width: 620 });
  }

  function pick(title, filters, accept) {
    if (api.isDesktop) return api.pickFile(title, filters);
    return new Promise(function (resolve) {
      var input = document.getElementById('file-input');
      input.value = '';
      input.accept = accept;
      input.onchange = function () {
        var f = input.files[0];
        if (!f) return resolve(null);
        var r = new FileReader();
        r.onload = function () { resolve({ name: f.name, data: new Uint8Array(r.result) }); };
        r.readAsArrayBuffer(f);
      };
      input.click();
    });
  }

  function report(kind, rep) {
    var p = rep.project;
    var body = el('div', {});
    body.appendChild(el('p', { html: '<b>' + p.layers.length + '</b> camadas · ' + p.width + '×' + p.height + ' · ' + p.duration + ' frames a ' + p.fps + ' fps. O Outro ficou no frame <b>' + (p.actions[0] ? p.actions[0].frame : '—') + '</b>.' }));
    var fields = P.fieldsOf(p);
    body.appendChild(el('p', { html: fields.length ? 'Campos do operador: ' + fields.map(function (f) { return '<code>' + f.key.replace(/</g, '&lt;') + '</code>'; }).join(' ') : 'Sem campos do operador (dá uma chave às camadas que mudam).' }));
    if (rep.skipped.length) {
      var uniq = rep.skipped.filter(function (s, i) { return rep.skipped.indexOf(s) === i; });
      body.appendChild(el('p', { class: 'hint', text: 'Não importado ou aproximado:' }));
      body.appendChild(el('ul', { class: 'skipped' }, uniq.slice(0, 40).map(function (s) { return el('li', { text: s }); })));
    }
    if (kind === 'gt') body.appendChild(el('p', { class: 'hint', text: 'Os "wipes" (Reveal/Expand) do vMix ficam como escala a partir da borda. Confirma também as letras: se não estiverem instaladas neste PC, aparecem em Arial.' }));
    if (kind === 'psd') body.appendChild(el('p', { class: 'hint', text: 'Entrada em cascata e saída em fade. Confirma as letras: se não estiverem instaladas neste PC, aparecem em Arial.' }));
    dialog('Importado: ' + p.name, body, { width: 620 });
  }

  function importGt() {
    pick('Importar título do vMix', [{ name: 'GT Title', extensions: ['gtzip', 'gtxml'] }], '.gtzip,.gtxml').then(function (f) {
      if (!f) return;
      var rep = window.KeyfillImportGT.importGt(f.data, { name: baseName(f.name), fps: 50 });
      if (E().loadProject(rep.project)) report('gt', rep);
    }).catch(E().showError);
  }

  function importPsd() {
    pick('Importar Photoshop', [{ name: 'Photoshop', extensions: ['psd'] }], '.psd').then(function (f) {
      if (!f) return;
      E().toast('A ler o PSD…');
      setTimeout(function () {
        try {
          var bytes = f.data instanceof Uint8Array ? f.data : new Uint8Array(f.data);
          var buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
          var rep = window.KeyfillImportPSD.importPsd(buf, { name: baseName(f.name), fps: 50 });
          if (E().loadProject(rep.project)) report('psd', rep);
        } catch (e) { E().showError(e); }
      }, 30);
    }).catch(E().showError);
  }

  /* ================================================================== */
  /* Exportar                                                            */
  /* ================================================================== */

  function download(name, data, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: type || 'application/octet-stream' }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function writeFiles(kind, suggested, files, filters) {
    if (api.isDesktop) return api.exportFiles(kind, suggested, files, filters);
    files.forEach(function (f) { download(kind === 'folder' ? suggested + '__' + f.name : f.name, f.data); });
    return Promise.resolve({ path: suggested });
  }

  var TARGETS = [
    { id: 'html', title: 'HTML · CasparCG, vMix, OBS', desc: 'Um único ficheiro .html com tudo dentro. Funciona no CasparCG (com GDD), no vMix (Web Browser) e no OBS (Browser source).' },
    { id: 'spx', title: 'SPX Graphics', desc: 'Pasta pronta a copiar para ASSETS/templates do SPX, com os campos e a camada de playout definidos.' },
    { id: 'ograf', title: 'OGraf (EBU)', desc: 'Pacote OGraf v1: manifesto .ograf.json e graphic.mjs. Para SPX, BBright, OGraf Devtool e outros sistemas compatíveis.' },
    { id: 'video', title: 'Vídeo com transparência', desc: 'ProRes 4444, QuickTime Animation, WebM com alfa, sequência PNG ou Fill + Key separados. Com a animação toda, para vMix, CasparCG, ATEM, Resolume ou edição.' },
    { id: 'png', title: 'Imagem PNG', desc: 'O frame atual da timeline, com transparência. Útil para aprovar com o cliente ou para usar como still.' },
    { id: 'json', title: 'Projeto em JSON', desc: 'O projeto em texto (sem ZIP). Bom para guardar no Git ou enviar para outra pessoa abrir no KEYFILL PLAY.' }
  ];

  function openExport() {
    var p = E().getProject();
    var sel = 'html';
    var body = el('div', { class: 'export' });
    var list = el('div', { class: 'export-list' });
    var opts = el('div', { class: 'export-opts' });
    body.appendChild(list);
    body.appendChild(opts);
    var spx = { playserver: 'OVERLAY', playchannel: 1, playlayer: 7, uicolor: 7 };
    var vid = { format: 'prores', mode: 'full', hold: 5, batchOn: !!(p.dataList && p.dataList.rows && p.dataList.rows.length > 1), data: {} };
    P.fieldsOf(p).forEach(function (f) { if (f.type !== 'image') vid.data[f.key] = f.default; });

    function renderList() {
      list.innerHTML = '';
      TARGETS.forEach(function (t) {
        list.appendChild(el('button', { class: 'choice' + (t.id === sel ? ' on' : ''), onclick: function () { sel = t.id; renderList(); renderOpts(); } }, [
          el('b', { text: t.title }), el('span', { text: t.desc })
        ]));
      });
    }

    function row(label, input) { return el('div', { class: 'row nokf' }, [el('label', { text: label }), el('div', { class: 'ctl' }, [input])]); }
    function num(obj, k) {
      var i = el('input', { type: 'number', value: obj[k], min: 1 });
      i.addEventListener('change', function () { obj[k] = Number(i.value) || obj[k]; });
      return i;
    }

    function renderOpts() {
      opts.innerHTML = '';
      var fields = P.fieldsOf(p);
      var summary = el('div', { class: 'hint', html: '<b>' + p.name + '</b> · ' + p.width + '×' + p.height + ' · ' + p.fps + ' fps · ' +
        (fields.length ? fields.length + ' campo(s): ' + fields.map(function (f) { return '<code>' + f.key + '</code>'; }).join(' ') : '<span style="color:var(--danger)">sem campos do operador</span>') });
      opts.appendChild(summary);
      if (sel === 'spx') {
        var srv = el('input', { type: 'text', value: spx.playserver });
        srv.addEventListener('change', function () { spx.playserver = srv.value || 'OVERLAY'; });
        opts.appendChild(row('Servidor', srv));
        opts.appendChild(row('Canal', num(spx, 'playchannel')));
        opts.appendChild(row('Camada', num(spx, 'playlayer')));
        opts.appendChild(row('Cor na lista (1–7)', num(spx, 'uicolor')));
        opts.appendChild(el('div', { class: 'hint', html: 'Copia a pasta para <code>ASSETS/templates/&lt;projeto&gt;/</code> no servidor SPX. Os passos (Next) contam com os marcadores de Pausa.' }));
      } else if (sel === 'html') {
        opts.appendChild(el('div', { class: 'hint', html:
          '<b>CasparCG:</b> copia para <code>templates</code> e usa <code>CG 1-20 ADD 1 "nome" 1 "{\\"_nome\\":\\"Ana\\"}"</code>.<br>' +
          '<b>vMix:</b> input Web Browser com o ficheiro e <code>?autoplay=1&amp;_nome=Ana</code>.<br>' +
          '<b>OBS:</b> Browser source (ficheiro local) ' + p.width + '×' + p.height + '.' }));
      } else if (sel === 'ograf') {
        opts.appendChild(el('div', { class: 'hint', html: 'Cria uma pasta com <code>' + X.safeFileName(p.name).toLowerCase() + '.ograf.json</code> e <code>graphic.mjs</code>. Passos: ' + X.stepCount(p) + '. Os campos vão no <code>schema</code> do manifesto.' }));
      } else if (sel === 'video') {
        renderVideoOpts(fields);
      } else if (sel === 'png') {
        opts.appendChild(el('div', { class: 'hint', html: 'Frame <b>' + E().getFrame() + '</b> (muda o frame na timeline antes de exportar), ' + p.width + '×' + p.height + ', com transparência.' + (api.isDesktop ? '' : '<br><span style="color:var(--danger)">Só disponível na app instalada.</span>') }));
      }
      opts.appendChild(el('div', { class: 'btn-row' }, [el('button', { class: 'accent', text: 'Exportar', onclick: run })]));
    }

    /* -------- Tabela de pessoas (gravada no projeto, em p.dataList) -------- */
    function listRows() {
      if (!p.dataList || !Array.isArray(p.dataList.rows)) p.dataList = { rows: [] };
      return p.dataList.rows;
    }
    var commitTimer = null;
    function saveList() { clearTimeout(commitTimer); commitTimer = setTimeout(function () { if (E().commit) E().commit(); }, 400); }

    function listTable(fields) {
      var rows = listRows();
      if (!rows.length) rows.push({ on: true, values: {} });
      var wrap = el('div', { class: 'vlist' });
      var count = el('b');
      var updateCount = function () {
        var n = V.rowsToBatch(rows, fields).length;
        count.textContent = n + (n === 1 ? ' vídeo' : ' vídeos') + (vid.mode === 'split' ? ' (' + n * 2 + ' ficheiros)' : '');
      };
      var table = el('table', { class: 'vtable' });
      var head = el('tr', {}, [el('th', { class: 'c-on', title: 'Exportar esta linha' }, [allChk()]), el('th', { class: 'c-n', text: '#' })]
        .concat(fields.map(function (f) { return el('th', { text: f.label }); })).concat([el('th', { class: 'c-x' })]));
      table.appendChild(el('thead', {}, [head]));
      var tbody = el('tbody');
      table.appendChild(tbody);

      function allChk() {
        var c = el('input', { type: 'checkbox' });
        c.checked = rows.every(function (r) { return r.on !== false; });
        c.addEventListener('change', function () { rows.forEach(function (r) { r.on = c.checked; }); draw(); saveList(); });
        return c;
      }
      /** Colar várias linhas/colunas a partir de uma célula: preenche para baixo e para a direita. */
      function pasteAt(ri, ci, text) {
        var data = V.dropHeader(V.parseTable(text), fields);
        if (!data.length) return;
        data.forEach(function (cells, k) {
          var r = rows[ri + k] || (rows[ri + k] = { on: true, values: {} });
          cells.forEach(function (v, j) { var f = fields[ci + j]; if (f) r.values[f.key] = v; });
        });
        draw(); saveList();
      }
      function draw() {
        tbody.innerHTML = '';
        rows.forEach(function (r, ri) {
          var on = el('input', { type: 'checkbox' });
          on.checked = r.on !== false;
          on.addEventListener('change', function () { r.on = on.checked; tr.classList.toggle('off', !on.checked); updateCount(); saveList(); });
          var tr = el('tr', { class: r.on === false ? 'off' : '' }, [el('td', { class: 'c-on' }, [on]), el('td', { class: 'c-n', text: String(ri + 1) })]);
          fields.forEach(function (f, ci) {
            var inp = el('input', { type: 'text', placeholder: f.default || f.label });
            inp.value = r.values[f.key] == null ? '' : r.values[f.key];
            inp.dataset.r = ri; inp.dataset.c = ci;
            inp.addEventListener('input', function () { r.values[f.key] = inp.value; updateCount(); saveList(); });
            inp.addEventListener('paste', function (e) {
              var t = (e.clipboardData || window.clipboardData).getData('text');
              if (/[\t\n]/.test(t.replace(/\s+$/, ''))) { e.preventDefault(); pasteAt(ri, ci, t); }
            });
            inp.addEventListener('keydown', function (e) {
              if (e.key === 'Enter' || (e.key === 'ArrowDown' && !e.altKey)) {
                e.preventDefault();
                if (ri === rows.length - 1 && e.key === 'Enter') { rows.push({ on: true, values: {} }); draw(); }
                focusCell(ri + 1, ci);
              } else if (e.key === 'ArrowUp') { e.preventDefault(); focusCell(ri - 1, ci); }
            });
            tr.appendChild(el('td', {}, [inp]));
          });
          tr.appendChild(el('td', { class: 'c-x' }, [el('button', { class: 'mini', text: '✕', title: 'Apagar linha', onclick: function () {
            rows.splice(ri, 1); if (!rows.length) rows.push({ on: true, values: {} }); draw(); saveList();
          } })]));
          tbody.appendChild(tr);
        });
        updateCount();
      }
      function focusCell(r, c) {
        var i = tbody.querySelector('input[data-r="' + r + '"][data-c="' + c + '"]');
        if (i) { i.focus(); i.select(); }
      }
      draw();

      var importCsv = function () {
        pick('Importar lista (CSV ou texto)', [{ name: 'Lista', extensions: ['csv', 'tsv', 'txt'] }], '.csv,.tsv,.txt').then(function (f) {
          if (!f) return;
          var text = new TextDecoder('utf-8').decode(f.data);
          if (text.indexOf('\ufffd') >= 0) text = new TextDecoder('windows-1252').decode(f.data); // CSV do Excel antigo
          var data = V.dropHeader(V.parseTable(text), fields);
          if (!data.length) return E().toast('O ficheiro não tem linhas.');
          var empty = rows.length === 1 && !Object.keys(rows[0].values).some(function (k) { return rows[0].values[k]; });
          if (empty) rows.length = 0;
          data.forEach(function (cells) {
            var v = {};
            fields.forEach(function (fl, j) { if (cells[j] != null) v[fl.key] = cells[j]; });
            rows.push({ on: true, values: v });
          });
          draw(); saveList();
          E().toast(data.length + ' linha(s) importada(s) de ' + f.name);
        }).catch(function (e) { E().toast('Erro: ' + e.message); });
      };
      var tools = el('div', { class: 'btn-row vtools' }, [
        el('button', { class: 'mini', text: '+ Linha', onclick: function () { rows.push({ on: true, values: {} }); draw(); saveList(); focusCell(rows.length - 1, 0); } }),
        el('button', { class: 'mini', text: 'Importar CSV…', onclick: importCsv }),
        el('button', { class: 'mini', text: 'Limpar', onclick: function () {
          if (!confirm('Apagar todas as linhas da tabela?')) return;
          rows.length = 0; rows.push({ on: true, values: {} }); draw(); saveList();
        } }),
        el('span', { class: 'sp' }), count
      ]);
      wrap.appendChild(tools);
      wrap.appendChild(el('div', { class: 'vtable-wrap' }, [table]));
      wrap.appendChild(el('div', { class: 'hint', html: 'Copia as colunas do Excel (' + fields.map(function (f) { return '<code>' + f.label + '</code>'; }).join(', ') +
        ') e cola na 1.ª célula: as linhas são criadas sozinhas. Enter passa à linha de baixo. Desmarca a caixa de uma linha para não a exportar. A tabela fica gravada no projeto.' }));
      return wrap;
    }

    function renderVideoOpts(fields) {
      var fmtSel = el('select', {}, V.FORMATS.map(function (f) { return el('option', { value: f.id, text: f.title, selected: f.id === vid.format ? '' : null }); }));
      fmtSel.value = vid.format;
      fmtSel.addEventListener('change', function () { vid.format = fmtSel.value; renderOpts(); });
      opts.appendChild(row('Formato', fmtSel));
      opts.appendChild(el('div', { class: 'hint', text: V.formatById(vid.format).desc }));
      var modeSel = el('select', {}, V.MODES.map(function (m) { return el('option', { value: m.id, text: m.title }); }));
      modeSel.value = vid.mode;
      modeSel.addEventListener('change', function () { vid.mode = modeSel.value; renderOpts(); });
      opts.appendChild(row('O que exportar', modeSel));
      if (vid.mode !== 'timeline' && vid.mode !== 'split') {
        var hold = el('input', { type: 'number', value: vid.hold, min: 0, max: 3600, step: 0.5 });
        hold.addEventListener('change', function () { vid.hold = Math.max(0, Number(hold.value) || 0); renderOpts(); });
        opts.appendChild(row('Tempo no ar (s)', hold));
      }
      if (vid.mode === 'split') {
        opts.appendChild(el('div', { class: 'hint', html: 'Saem dois ficheiros por vídeo: <b>_ENTRADA</b> (acaba parado no ar) e <b>_SAIDA</b> (começa nesse mesmo frame). ' +
          'No vMix a entrada fica no ar até tirares o overlay e aí toca a saída.' }));
      }
      var plan = { length: V.planLength(p, vid.mode, vid.hold) };
      opts.appendChild(el('div', { class: 'hint', html: (vid.mode === 'split' ? 'Total' : 'Duração') + ': <b>' + (plan.length / p.fps).toFixed(2) + ' s</b> (' + plan.length + ' frames) · ' + p.width + '×' + p.height + ' · ' + p.fps + ' fps' +
        (vid.mode !== 'timeline' ? ' · fica parado no frame ' + V.holdFrame(p) + (V.outroFrame(p) == null ? ' (sem Outro marcado: sai ao contrário)' : '') : '') }));
      var textFields = fields.filter(function (f) { return f.type !== 'image'; });
      if (textFields.length) {
        var batchChk = el('input', { type: 'checkbox' });
        batchChk.checked = vid.batchOn;
        batchChk.addEventListener('change', function () { vid.batchOn = batchChk.checked; renderOpts(); });
        opts.appendChild(el('label', { class: 'hint', style: 'display:flex;gap:8px;align-items:center;cursor:pointer' }, [batchChk, el('span', { text: 'Um vídeo por pessoa (tabela)' })]));
        if (vid.batchOn) {
          opts.appendChild(listTable(textFields));
        } else {
          textFields.forEach(function (f) {
            var i = el(f.type === 'textarea' ? 'textarea' : 'input', { type: 'text' });
            i.value = vid.data[f.key] == null ? '' : vid.data[f.key];
            i.addEventListener('input', function () { vid.data[f.key] = i.value; });
            opts.appendChild(row(f.label, i));
          });
        }
      }
      if (!api.isDesktop) opts.appendChild(el('div', { class: 'hint', html: '<span style="color:var(--danger)">Só disponível na app instalada.</span>' }));
    }

    /** Exporta o vídeo e mostra o progresso no lugar das opções. */
    function runVideo(name, rt) {
      if (!api.isDesktop || !api.exportVideo) throw new Error('A exportação de vídeo só funciona na app instalada.');
      var textFields = P.fieldsOf(p).filter(function (f) { return f.type !== 'image'; });
      var batch = null;
      if (vid.batchOn) {
        batch = V.rowsToBatch(listRows(), textFields);
        if (!batch.length) throw new Error('A tabela está vazia: preenche pelo menos uma linha.');
      }
      var bar = el('div', { class: 'vbar' }, [el('i')]);
      var txt = el('div', { class: 'hint', text: 'A preparar…' });
      var cancelBtn = el('button', { text: 'Cancelar', onclick: function () { cancelBtn.disabled = true; txt.textContent = 'A cancelar…'; api.cancelVideo(); } });
      var prog = el('div', { class: 'vprog' }, [el('b', { text: V.formatById(vid.format).title }), bar, txt, el('div', { class: 'btn-row' }, [cancelBtn])]);
      list.style.pointerEvents = 'none';
      list.style.opacity = '0.5';
      opts.innerHTML = '';
      opts.appendChild(prog);
      var off = api.onVideoProgress(function (pr) {
        bar.firstChild.style.width = (100 * pr.done / pr.total).toFixed(1) + '%';
        txt.textContent = (pr.jobs > 1 ? 'Vídeo ' + pr.job + ' de ' + pr.jobs + ' (' + pr.name + ') · ' : '') +
          'frame ' + pr.done + ' de ' + pr.total + (pr.eta > 0 ? ' · faltam ~' + pr.eta + ' s' : '');
      });
      var restore = function () { off(); list.style.pointerEvents = ''; list.style.opacity = ''; };
      return api.exportVideo({
        html: X.buildTemplateHtml(p, rt), project: P.clone(p), format: vid.format, mode: vid.mode, holdSeconds: vid.hold,
        suggested: name, batch: batch, data: vid.data
      }).then(function (r) { restore(); if (!r) renderOpts(); return r; }, function (err) { restore(); renderOpts(); throw err; });
    }

    var close;
    function run() {
      var name = X.safeFileName(p.name);
      E().runtime().then(function (rt) {
        if (sel === 'html') return writeFiles('file', name + '.html', [{ name: name + '.html', data: X.buildTemplateHtml(p, rt) }], [{ name: 'Template HTML', extensions: ['html'] }]);
        if (sel === 'spx') return writeFiles('folder', name, [{ name: name + '.html', data: X.buildTemplateHtml(p, rt, { spx: spx }) }]);
        if (sel === 'ograf') return writeFiles('folder', name, X.buildOgraf(p, rt));
        if (sel === 'json') return writeFiles('file', name + '.json', [{ name: name + '.json', data: JSON.stringify(p, null, 2) }], [{ name: 'Projeto JSON', extensions: ['json'] }]);
        if (sel === 'video') return runVideo(name, rt);
        if (sel === 'png') {
          if (!api.isDesktop) throw new Error('A exportação PNG só funciona na app instalada.');
          return api.exportPng(X.buildTemplateHtml(p, rt), E().getFrame(), p.width, p.height, name + '-frame' + E().getFrame() + '.png');
        }
      }).then(function (r) {
        if (!r) return;
        close();
        E().toast('Exportado: ' + r.path);
        if (sel === 'video' && api.reveal) api.reveal(r.paths ? r.paths[0] : r.path);
      }).catch(E().showError);
    }

    renderList();
    renderOpts();
    close = dialog('Exportar', body, { width: 860 });
  }

  /* ================================================================== */
  /* Galeria de exemplos                                                 */
  /* ================================================================== */

  function openExamples() {
    var R = window.KeyfillRuntime;
    var body = el('div', { class: 'gallery' });
    var playing = null;
    var stopPreview = function () { if (playing) { playing.comp.pause(); playing.comp._onEnd = null; playing.host.remove(); playing.thumb.classList.remove('live'); playing = null; } };
    var close = dialog('Exemplos', body, { width: 1080, onClose: stopPreview });
    body.appendChild(el('div', { class: 'hint', text: 'Passa o rato por cima de um exemplo para ver a animação; clica para o abrir e adaptar.' }));
    var grid = el('div', { class: 'gallery-grid' });
    body.appendChild(grid);
    var cache = {};
    var load = function (file) { return cache[file] || (cache[file] = api.example(file)); };

    function preview(ex, thumb) {
      stopPreview();
      load(ex.file).then(function (p) {
        if (!thumb.matches(':hover')) return;
        var host = el('div', { class: 'thumb-host' });
        thumb.appendChild(host);
        var c = new R.Composition(P.clone(p), { container: host, editor: true, scrollClock: 'live' });
        c.fitTo(thumb.clientWidth || 320, thumb.clientHeight || 180);
        c.stage.classList.add('solid');
        playing = { comp: c, host: host, thumb: thumb };
        thumb.classList.add('live');
        // toca a entrada, fica um pouco no ar e repete (o rodapé e o "ao vivo" correm o ciclo)
        var hold = c.holdFrame();
        var loopUntil = ex.thumbFrame != null ? Math.max(hold, ex.thumbFrame) : hold;
        var run = function () {
          if (!playing || playing.comp !== c) return;
          c.seek(0);
          c.play();
          var timer = setInterval(function () {
            if (!playing || playing.comp !== c) return clearInterval(timer);
            if (c.activeFrame >= loopUntil) {
              clearInterval(timer);
              c.pause();
              setTimeout(function () { if (playing && playing.comp === c) { c.play({ from: loopUntil }); c._onEnd = function () { setTimeout(run, 400); }; } }, 1200);
            }
          }, 30);
        };
        run();
      }).catch(function () { /* fica a imagem */ });
    }

    api.examples().then(function (list) {
      list.forEach(function (ex) {
        var thumb = el('div', { class: 'thumb' }, [
          ex.thumb ? el('img', { src: '../examples/' + ex.thumb, alt: ex.title, draggable: 'false' }) : el('div', { class: 'bg' })
        ]);
        thumb.addEventListener('mouseenter', function () { preview(ex, thumb); });
        thumb.addEventListener('mouseleave', stopPreview);
        var card = el('div', { class: 'ex-card', role: 'button', tabindex: '0', onclick: function () {
          stopPreview();
          load(ex.file).then(function (p) { if (E().loadProject(P.clone(p))) { close(); E().toast('Exemplo aberto: ' + ex.title); } }).catch(E().showError);
        } }, [thumb, el('div', { class: 'ex-txt' }, [el('span', { class: 'ex-cat', text: ex.category || '' }), el('b', { text: ex.title }), el('span', { text: ex.desc || '' })])]);
        grid.appendChild(card);
      });
    }).catch(E().showError);
  }

  window.KeyfillIO = { openImport: openImport, openExport: openExport, openExamples: openExamples, dialog: dialog };
})();
