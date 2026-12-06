/*
 * KEYFILL PLAY — Operar.
 * Alinhamento de grafismos (cada item = template + valores dos campos + camada de playout),
 * monitores de Preview e Programa, botões TAKE / NEXT / STOP / UPDATE e saídas para o ar
 * (ecrã HDMI, NDI, Blackmagic DeckLink).
 */
(function () {
  'use strict';
  var P = window.KeyfillProject;
  var X = window.KeyfillExporter;
  var api = window.keyfill;
  var E = function () { return window.KeyfillEditor; };
  var $ = function (s) { return document.querySelector(s); };
  var el = function () { return E().el.apply(null, arguments); };

  var R = {
    rundown: { version: 1, items: [], projects: {} },
    sel: null,
    onAir: {},        // camada -> id do item
    lastLayer: 1,
    advance: true,
    htmlCache: {},    // id do projeto -> html
    outputs: [],
    displays: [],
    devices: null,
    modes: {},
    pvwTimer: null,
    started: false
  };

  /* ================================================================== */
  /* Modo                                                                */
  /* ================================================================== */

  function setMode(m) {
    var op = m === 'operate';
    document.body.classList.toggle('mode-operate', op);
    document.querySelectorAll('[data-mode]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-mode') === m); });
    if (op) {
      E().stop();
      if (!R.started) start();
      renderAll();
      refreshPreview();
    } else {
      setTimeout(function () { E().refit(); }, 0);
    }
  }

  function start() {
    R.started = true;
    $('#pgm').src = 'playout.html?mode=fill';
    api.rundown.load().then(function (d) {
      if (d && d.items) { R.rundown = d; R.rundown.projects = d.projects || {}; }
      R.sel = R.rundown.items[0] ? R.rundown.items[0].id : null;
      renderAll();
      refreshPreview();
    });
    api.out.modes().then(function (m) { R.modes = m || {}; });
    loadOutputs().then(autoStartOutputs);
    api.out.onStatus(function (s) {
      var o = R.outputs.filter(function (x) { return x.id === s.id; })[0];
      if (o) { o.status = s.status; renderOutputs(); }
      if (s.status && s.status.state === 'error') E().toast((o ? o.name + ': ' : '') + s.status.message, true);
    });
  }

  function settings() { return (window.KeyfillSettings && window.KeyfillSettings.get()) || null; }

  /** Liga as saídas marcadas nas Definições (a principal primeiro). */
  function autoStartOutputs() {
    var st = settings();
    if (!st || !api.isDesktop) return;
    var ids = (st.operate.autoStartOutputs || []).slice();
    if (st.operate.mainOutput && ids.indexOf(st.operate.mainOutput) > 0) { ids.splice(ids.indexOf(st.operate.mainOutput), 1); ids.unshift(st.operate.mainOutput); }
    ids.reduce(function (p, id) {
      var o = R.outputs.filter(function (x) { return x.id === id; })[0];
      if (!o || (o.status && o.status.state === 'on')) return p;
      return p.then(function () { return api.out.start(id).then(function (l) { if (l) { R.outputs = l; renderOutputs(); } }).catch(function (e) { E().toast(o.name + ': ' + e.message, true); }); });
    }, Promise.resolve());
  }

  function loadOutputs() {
    return api.out.list().then(function (l) { R.outputs = l || []; renderOutputs(); });
  }

  /* ================================================================== */
  /* Alinhamento                                                         */
  /* ================================================================== */

  var saveTimer;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { api.rundown.save(R.rundown); }, 400);
  }

  function item(id) { return R.rundown.items.filter(function (i) { return i.id === id; })[0] || null; }
  function project(it) { return it ? R.rundown.projects[it.projectId] : null; }
  function selItem() { return item(R.sel); }

  function addProject(p, name) {
    var pid = P.uid('p');
    R.rundown.projects[pid] = P.clone(p);
    var data = {};
    P.fieldsOf(p).forEach(function (f) { data[f.key] = f.default; });
    var it = { id: P.uid('i'), name: name || p.name, projectId: pid, data: data, layer: 1 };
    R.rundown.items.push(it);
    R.sel = it.id;
    save();
    renderAll();
    refreshPreview();
    return it;
  }

  function templateHtml(it) {
    var p = project(it);
    if (!p) return Promise.reject(new Error('O grafismo deste item desapareceu.'));
    if (R.htmlCache[it.projectId]) return Promise.resolve(R.htmlCache[it.projectId]);
    return E().runtime().then(function (rt) {
      var html = X.buildTemplateHtml(p, rt);
      R.htmlCache[it.projectId] = html;
      return html;
    });
  }

  function isOnAir(it) { return it && R.onAir[it.layer] === it.id; }

  function renderRundown() {
    var ul = $('#op-items');
    ul.innerHTML = '';
    if (!R.rundown.items.length) {
      ul.appendChild(el('li', { class: 'empty', html: 'O alinhamento está vazio.<br>Usa <b>+ Projeto atual</b> para trazer o grafismo que estás a criar, ou <b>+ Ficheiros</b> para juntar vários .kfp.' }));
      return;
    }
    R.rundown.items.forEach(function (it, i) {
      var p = project(it);
      var first = P.fieldsOf(p || { layers: [] })[0];
      var preview = first ? String(it.data[first.key] == null ? '' : it.data[first.key]) : '';
      var li = el('li', {
        class: (it.id === R.sel ? 'sel' : '') + (isOnAir(it) ? ' air' : ''),
        onclick: function () { R.sel = it.id; renderAll(); refreshPreview(); },
        ondblclick: function () { R.sel = it.id; take(); }
      }, [
        el('span', { class: 'num', text: String(i + 1) }),
        el('div', { class: 'txt' }, [el('b', { text: it.name }), el('span', { text: preview || (p ? p.name : '?') })]),
        el('span', { class: 'lay', title: 'Camada de playout', text: 'C' + it.layer }),
        isOnAir(it) ? el('span', { class: 'badge', text: 'NO AR' }) : null
      ]);
      ul.appendChild(li);
    });
    var s = ul.querySelector('li.sel');
    if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest' });
  }

  function renderItemPanel() {
    var box = $('#op-item');
    box.innerHTML = '';
    var it = selItem();
    if (!it) { box.appendChild(el('div', { class: 'hint', text: 'Escolhe um item do alinhamento.' })); return; }
    var p = project(it);
    box.appendChild(el('div', { class: 'insp-title', text: it.name }));
    box.appendChild(el('div', { class: 'insp-sub', text: p ? p.name + ' · ' + p.width + '×' + p.height : '' }));
    var fields = P.fieldsOf(p || { layers: [] });
    if (!fields.length) box.appendChild(el('div', { class: 'hint', text: 'Este grafismo não tem campos.' }));
    fields.forEach(function (f) {
      var i = f.type === 'textarea' ? el('textarea', { rows: 2 }) : el('input', { type: 'text' });
      i.value = it.data[f.key] == null ? '' : it.data[f.key];
      if (f.type === 'image') i.placeholder = 'URL ou file:///C:/...';
      i.addEventListener('input', function () {
        it.data[f.key] = i.value;
        save();
        updatePreviewData();
        renderRundownSoon();
      });
      i.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && f.type !== 'textarea') { e.preventDefault(); i.blur(); } });
      box.appendChild(el('div', { class: 'pv-field' }, [el('label', { text: f.label + '  (' + f.key + ')' }), i]));
    });
    var s = el('div', { class: 'insp-section' }, [el('h4', { text: 'Item' })]);
    var nm = el('input', { type: 'text', value: it.name });
    nm.addEventListener('input', function () { it.name = nm.value; save(); renderRundownSoon(); });
    s.appendChild(el('div', { class: 'row nokf' }, [el('label', { text: 'Nome' }), nm]));
    var ly = el('select', {}, [1, 2, 3, 4, 5, 6, 7, 8].map(function (n) { return el('option', { value: n, text: 'Camada ' + n + (n === 1 ? ' (baixo)' : n === 8 ? ' (cima)' : ''), selected: n === it.layer }); }));
    ly.addEventListener('change', function () { it.layer = Number(ly.value); save(); renderRundown(); });
    s.appendChild(el('div', { class: 'row nokf' }, [el('label', { text: 'Camada' }), ly]));
    s.appendChild(el('div', { class: 'hint', text: 'Itens em camadas diferentes podem estar no ar ao mesmo tempo (ex.: logótipo na 8 e oráculos na 1). Na mesma camada, o TAKE troca um pelo outro.' }));
    box.appendChild(s);
  }

  var rrTimer;
  function renderRundownSoon() { clearTimeout(rrTimer); rrTimer = setTimeout(renderRundown, 150); }

  function renderOnAir() {
    var box = $('#op-onair');
    box.innerHTML = '';
    var layers = Object.keys(R.onAir).map(Number).sort(function (a, b) { return b - a; });
    if (!layers.length) { box.appendChild(el('span', { class: 'hint', text: 'Nada no ar.' })); return; }
    layers.forEach(function (n) {
      var it = item(R.onAir[n]);
      box.appendChild(el('div', { class: 'air-chip' }, [
        el('span', { class: 'dot' }),
        el('span', { text: 'C' + n + ' · ' + (it ? it.name : '?') }),
        el('button', { class: 'mini', text: 'Next', onclick: function () { send({ op: 'next', layer: n }); } }),
        el('button', { class: 'mini danger', text: 'Stop', onclick: function () { stopLayer(n); } })
      ]));
    });
  }

  function renderAll() { renderRundown(); renderItemPanel(); renderOnAir(); renderOutputs(); }

  /* ================================================================== */
  /* Preview e programa                                                  */
  /* ================================================================== */

  function refreshPreview() {
    clearTimeout(R.pvwTimer);
    R.pvwTimer = setTimeout(function () {
      var frame = $('#pvw');
      var it = selItem();
      if (!it) { frame.removeAttribute('srcdoc'); frame.src = 'about:blank'; return; }
      templateHtml(it).then(function (html) {
        frame.onload = function () { updatePreviewData(true); };
        frame.srcdoc = html;
      }).catch(E().showError);
    }, 60);
  }

  function updatePreviewData(show) {
    var it = selItem();
    var w = $('#pvw').contentWindow;
    if (!it || !w || typeof w.update !== 'function') return;
    try {
      w.update(JSON.stringify(it.data));
      if (show) w.show();
    } catch (e) { /* template ainda a carregar */ }
  }

  /** Envia um comando ao programa: saídas (processo principal) e monitor PGM. */
  function send(c) {
    api.playout(c);
    var w = $('#pgm').contentWindow;
    if (w) w.postMessage({ kfPlayout: c }, '*');
  }

  function take() {
    var it = selItem();
    if (!it) return E().toast('Escolhe um item do alinhamento.', true);
    templateHtml(it).then(function (html) {
      send({ op: 'take', layer: it.layer, html: html, data: Object.assign({}, it.data) });
      R.onAir[it.layer] = it.id;
      R.lastLayer = it.layer;
      if (R.advance) {
        var idx = R.rundown.items.indexOf(it);
        if (idx >= 0 && idx < R.rundown.items.length - 1) { R.sel = R.rundown.items[idx + 1].id; refreshPreview(); }
      }
      renderAll();
    }).catch(E().showError);
  }

  function targetLayer() {
    var it = selItem();
    if (it && isOnAir(it)) return it.layer;
    if (R.onAir[R.lastLayer]) return R.lastLayer;
    var ls = Object.keys(R.onAir).map(Number);
    return ls.length ? Math.max.apply(null, ls) : null;
  }

  function next() { var n = targetLayer(); if (n != null) send({ op: 'next', layer: n }); }
  function stopLayer(n) { send({ op: 'stop', layer: n }); delete R.onAir[n]; renderAll(); }
  function stop() { var n = targetLayer(); if (n != null) stopLayer(n); }
  function update() {
    var it = selItem();
    if (!it) return;
    if (!isOnAir(it)) return E().toast('Este item não está no ar. Usa TAKE.', true);
    send({ op: 'update', layer: it.layer, data: Object.assign({}, it.data) });
    E().toast('Atualizado no ar.');
  }
  function clearAll() {
    var st = settings();
    if (!Object.keys(R.onAir).length) return;
    if (st && st.operate.confirmClear && !window.confirm('Tirar tudo do ar de imediato?')) return;
    send({ op: 'clear' }); R.onAir = {}; renderAll();
  }

  /* ================================================================== */
  /* Saídas                                                              */
  /* ================================================================== */

  var TYPE_LABEL = { screen: 'Ecrã / HDMI', ndi: 'NDI', decklink: 'Blackmagic DeckLink' };
  var STATE_LABEL = { off: 'desligada', starting: 'a ligar…', on: 'no ar', warning: 'aviso', error: 'erro' };

  function renderOutputs() {
    var box = $('#op-outputs');
    if (!box) return;
    box.innerHTML = '';
    if (!api.isDesktop) {
      box.appendChild(el('div', { class: 'hint', html: 'As saídas (HDMI, NDI, DeckLink) só funcionam na app instalada. Aqui só vês o monitor de programa.' }));
      return;
    }
    if (!R.outputs.length) box.appendChild(el('div', { class: 'hint', text: 'Sem saídas. Adiciona um ecrã HDMI, uma fonte NDI ou uma placa DeckLink.' }));
    R.outputs.forEach(function (o) {
      var st = (o.status && o.status.state) || 'off';
      var on = st === 'on' || st === 'starting' || st === 'warning';
      var main = settings() && settings().operate.mainOutput === o.id;
      box.appendChild(el('div', { class: 'out-row st-' + st + (main ? ' main' : '') }, [
        el('span', { class: 'dot', title: STATE_LABEL[st] }),
        el('div', { class: 'txt' }, [
          el('b', { text: o.name }),
          el('span', { text: TYPE_LABEL[o.type] + ' · ' + describe(o) + ((o.status && o.status.message) ? ' — ' + o.status.message : '') })
        ]),
        el('button', { class: 'mini' + (on ? ' on' : ''), text: on ? 'Desligar' : 'Ligar', onclick: function () { toggleOutput(o, on); } }),
        el('button', { class: 'mini', text: '✎', title: 'Editar', onclick: function () { editOutput(o); } })
      ]));
    });
    box.appendChild(el('div', { class: 'btn-row' }, [
      el('button', { class: 'mini', text: '+ Adicionar saída', onclick: function () { editOutput(null); } }),
      el('button', { class: 'mini', text: 'Identificar', title: 'Mostra o nome de cada saída durante 3 segundos', onclick: identify })
    ]));
  }

  function describe(o) {
    if (o.type === 'screen') {
      var d = R.displays.filter(function (x) { return String(x.id) === String(o.display); })[0];
      return (o.signal === 'fillkey' ? 'fill + key' : o.signal === 'key' ? 'key' : 'fill') + (d ? ' · ' + d.label.split(' — ')[0] : '');
    }
    if (o.type === 'ndi') return '"' + (o.ndiName || 'KEYFILL PLAY') + '" ' + (o.resolution || '1920x1080') + ' ' + (o.fps || 50) + 'p' + (o.alpha === false ? '' : ' com alfa');
    if (o.type === 'decklink') {
      var m = R.modes[o.mode];
      return 'placa ' + ((o.device || 0) + 1) + ' · ' + (m ? m.label : o.mode) + ' · ' + ({ external: 'fill + key', internal: 'key interno', none: 'sem key' }[o.keyer || 'external']);
    }
    return '';
  }

  function toggleOutput(o, on) {
    (on ? api.out.stop(o.id) : api.out.start(o.id)).then(function (l) { if (l) { R.outputs = l; renderOutputs(); } }).catch(E().showError);
  }

  function identify() {
    api.out.identify(true);
    setTimeout(function () { api.out.identify(false); }, 3000);
  }

  function editOutput(o) {
    var isNew = !o;
    var D = (settings() || {}).outputDefaults || {};
    var d = o ? P.clone(o) : {
      id: P.uid('o'), name: 'Saída ' + (R.outputs.length + 1), type: 'screen', signal: D.screenSignal || 'fill',
      ndiName: D.ndiName, resolution: D.ndiResolution, fps: D.ndiFps,
      device: D.decklinkDevice || 0, mode: D.decklinkMode || '1080i50', keyer: D.decklinkKeyer || 'external'
    };
    delete d.status;
    Promise.all([api.out.displays(), api.out.devices()]).then(function (res) {
      R.displays = res[0] || [];
      R.devices = res[1];
      var body = el('div', { class: 'out-form' });
      var close;
      function row(label, input, hint) {
        body.appendChild(el('div', { class: 'row nokf' }, [el('label', { text: label }), el('div', { class: 'ctl' }, [input])]));
        if (hint) body.appendChild(el('div', { class: 'hint', html: hint }));
      }
      function select(options, value, onchange) {
        var s = el('select', {}, options.map(function (op) { return el('option', { value: op[0], text: op[1], selected: String(op[0]) === String(value) }); }));
        s.addEventListener('change', function () { onchange(s.value); });
        return s;
      }
      function draw() {
        body.innerHTML = '';
        var name = el('input', { type: 'text', value: d.name });
        name.addEventListener('input', function () { d.name = name.value; });
        row('Nome', name);
        row('Tipo', select([['screen', 'Ecrã / HDMI (monitor, projetor, entrada da mesa)'], ['ndi', 'NDI (rede)'], ['decklink', 'Blackmagic DeckLink (SDI/HDMI)']], d.type, function (v) { d.type = v; draw(); }));
        if (d.type === 'screen') {
          var disp = R.displays.map(function (x) { return [x.id, x.label]; });
          if (d.display == null && R.displays.length) d.display = (R.displays.filter(function (x) { return !x.primary; })[0] || R.displays[0]).id;
          row('Sinal', select([['fill', 'Fill (o grafismo sobre preto)'], ['key', 'Key (alfa em branco sobre preto)'], ['fillkey', 'Fill + key (dois ecrãs)']], d.signal || 'fill', function (v) { d.signal = v; draw(); }));
          row(d.signal === 'fillkey' ? 'Ecrã do fill' : 'Ecrã', select(disp, d.display, function (v) { d.display = v; }));
          if (d.signal === 'fillkey') row('Ecrã do key', select(disp, d.keyDisplay, function (v) { d.keyDisplay = v; }));
          body.appendChild(el('div', { class: 'hint', html: 'A janela abre em ecrã inteiro nesse monitor. Liga a saída HDMI à mesa de mistura (ex.: ATEM) e usa um luma key com o sinal de key, ou o fill sobre preto com luma/linear key.' + (R.displays.length < 2 ? '<br><b>Só há um ecrã ligado</b>: a saída vai tapar a app.' : '') }));
        } else if (d.type === 'ndi') {
          var nn = el('input', { type: 'text', value: d.ndiName || 'KEYFILL PLAY' });
          nn.addEventListener('input', function () { d.ndiName = nn.value; });
          row('Nome NDI', nn);
          row('Resolução', select([['1920x1080', '1920×1080'], ['1280x720', '1280×720'], ['3840x2160', '3840×2160 (4K)']], d.resolution || '1920x1080', function (v) { d.resolution = v; }));
          row('Frames/s', select([['25', '25'], ['29.97', '29.97'], ['30', '30'], ['50', '50'], ['59.94', '59.94'], ['60', '60']], d.fps || '50', function (v) { d.fps = v; }));
          var al = el('input', { type: 'checkbox', checked: d.alpha !== false });
          al.addEventListener('change', function () { d.alpha = al.checked; });
          row('Com alfa', al);
          var dv = R.devices || {};
          body.appendChild(el('div', { class: 'hint', html: dv.ndi ? 'NDI encontrado: <code>' + (dv.ndiMessage || '') + '</code>' : '<span style="color:var(--danger)">' + (dv.ndiMessage || 'NDI não encontrado.') + '</span> Instala o <b>NDI Runtime</b> ou as <b>NDI Tools</b> (ndi.video).' }));
        } else if (d.type === 'decklink') {
          var dl = (R.devices && R.devices.decklink) || [];
          if (!dl.length) body.appendChild(el('div', { class: 'hint', html: '<span style="color:var(--danger)">' + (R.devices && R.devices.decklink === null ? 'Driver Blackmagic Desktop Video não encontrado (ou falta o kfout.exe).' : 'Nenhuma placa DeckLink encontrada.') + '</span> ' + ((R.devices && !R.devices.helper) ? (R.devices.ndiMessage || '') : '') }));
          row('Placa', select(dl.length ? dl.map(function (x) { return [x.index, (x.index + 1) + '. ' + x.name + (x.externalKey ? ' · fill+key' : '')]; }) : [[0, 'Placa 1']], d.device || 0, function (v) { d.device = Number(v); }));
          row('Formato', select(Object.keys(R.modes).map(function (k) { return [k, R.modes[k].label]; }), d.mode || '1080i50', function (v) { d.mode = v; }));
          row('Key', select([['external', 'Fill + key externo (duas saídas SDI)'], ['internal', 'Key interno (sobre o vídeo que entra na placa)'], ['none', 'Sem key (programa sobre preto)']], d.keyer || 'external', function (v) { d.keyer = v; }));
          body.appendChild(el('div', { class: 'hint', html: 'O fill e o key saem com alfa pré-multiplicado: na mesa (ex.: ATEM) liga a opção <b>Pre Multiplied Key</b>.' }));
        }
        body.appendChild(el('div', { class: 'btn-row' }, [
          el('button', { class: 'accent', text: isNew ? 'Adicionar' : 'Guardar', onclick: function () {
            var list = R.outputs.map(function (x) { var c = P.clone(x); delete c.status; return c; });
            if (isNew) list.push(d); else list = list.map(function (x) { return x.id === d.id ? d : x; });
            api.out.set(list).then(function (l) { R.outputs = l; renderOutputs(); close(); }).catch(E().showError);
          } }),
          isNew ? null : el('button', { class: 'mini danger', text: 'Apagar saída', onclick: function () {
            var list = R.outputs.filter(function (x) { return x.id !== d.id; }).map(function (x) { var c = P.clone(x); delete c.status; return c; });
            api.out.set(list).then(function (l) { R.outputs = l; renderOutputs(); close(); }).catch(E().showError);
          } })
        ]));
      }
      draw();
      close = window.KeyfillIO.dialog(isNew ? 'Nova saída' : 'Editar saída', body, { width: 620 });
    }).catch(E().showError);
  }

  /* ================================================================== */
  /* Comandos e teclado                                                  */
  /* ================================================================== */

  var cmd = {
    addCurrent: function () {
      var p = E().getProject();
      if (!p.layers.length) return E().toast('O projeto atual está vazio.', true);
      addProject(p, p.name);
      E().toast('Adicionado ao alinhamento: ' + p.name);
    },
    addFiles: function () {
      if (!api.isDesktop) return E().toast('Na versão de browser usa "+ Projeto atual".', true);
      api.rundown.addProjects().then(function (list) { (list || []).forEach(function (r) { addProject(r.project, r.project.name); }); }).catch(E().showError);
    },
    duplicate: function () {
      var it = selItem();
      if (!it) return;
      var c = P.clone(it);
      c.id = P.uid('i');
      c.name = it.name;
      var idx = R.rundown.items.indexOf(it);
      R.rundown.items.splice(idx + 1, 0, c);
      R.sel = c.id;
      save(); renderAll();
    },
    remove: function () {
      var it = selItem();
      if (!it) return;
      if (isOnAir(it)) return E().toast('Tira o item do ar antes de o apagar.', true);
      var idx = R.rundown.items.indexOf(it);
      R.rundown.items.splice(idx, 1);
      var used = {};
      R.rundown.items.forEach(function (x) { used[x.projectId] = true; });
      Object.keys(R.rundown.projects).forEach(function (pid) { if (!used[pid]) { delete R.rundown.projects[pid]; delete R.htmlCache[pid]; } });
      var n = R.rundown.items[Math.min(idx, R.rundown.items.length - 1)];
      R.sel = n ? n.id : null;
      save(); renderAll(); refreshPreview();
    },
    up: function () { move(-1); },
    down: function () { move(1); },
    saveFile: function () {
      if (!api.isDesktop) return E().toast('Só na app instalada.', true);
      api.rundown.exportFile(R.rundown).then(function (r) { if (r) E().toast('Alinhamento guardado: ' + r.path); }).catch(E().showError);
    },
    openFile: function () {
      if (!api.isDesktop) return E().toast('Só na app instalada.', true);
      api.rundown.importFile().then(function (d) {
        if (!d || !d.items) return;
        R.rundown = d; R.rundown.projects = d.projects || {}; R.htmlCache = {};
        R.sel = d.items[0] ? d.items[0].id : null;
        save(); renderAll(); refreshPreview();
      }).catch(E().showError);
    },
    edit: function () {
      var it = selItem();
      if (!it) return;
      var p = project(it);
      if (p && E().loadProject(P.clone(p))) setMode('create');
    },
    take: take, next: next, stop: stop, update: update, clearAll: clearAll,
    addOutput: function () { editOutput(null); },
    toggleAdvance: function () { R.advance = !R.advance; $('#op-advance').classList.toggle('on', R.advance); }
  };

  function move(dir) {
    var it = selItem();
    if (!it) return;
    var l = R.rundown.items, i = l.indexOf(it), j = i + dir;
    if (j < 0 || j >= l.length) return;
    l.splice(i, 1); l.splice(j, 0, it);
    save(); renderRundown();
  }

  function onKey(e) {
    if (!document.body.classList.contains('mode-operate')) return;
    if (!$('#modal').classList.contains('hidden')) return;
    var tag = (document.activeElement && document.activeElement.tagName) || '';
    var typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    var map = { F1: take, F2: next, F3: stop, F4: update };
    if (map[e.key]) { e.preventDefault(); return map[e.key](); }
    if (e.key === 'Escape' && e.shiftKey) { e.preventDefault(); return clearAll(); }
    if (typing) return;
    if (e.key === 'Enter') { e.preventDefault(); return take(); }
    if (e.key === ' ') { e.preventDefault(); return next(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      var l = R.rundown.items, i = l.indexOf(selItem());
      var n = l[Math.max(0, Math.min(l.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (n) { R.sel = n.id; renderAll(); refreshPreview(); }
    }
    if (e.key === 'Delete') { e.preventDefault(); cmd.remove(); }
  }

  function init() {
    document.querySelectorAll('[data-mode]').forEach(function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); b.blur(); });
    });
    document.querySelectorAll('[data-op]').forEach(function (b) {
      b.addEventListener('click', function () { var c = cmd[b.getAttribute('data-op')]; if (c) c(); b.blur(); });
    });
    window.addEventListener('keydown', onKey);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  window.KeyfillOperate = { setMode: setMode, state: R, send: send, cmd: cmd, anyOnAir: function () { return Object.keys(R.onAir).length > 0; } };
})();
