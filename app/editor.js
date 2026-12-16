/*
 * KEYFILL PLAY — editor
 * Canvas, camadas, inspetor, timeline com keyframes, marcadores e janela de teste.
 */
(function () {
  'use strict';

  var R = window.KeyfillRuntime;
  var P = window.KeyfillProject;
  var X = window.KeyfillExporter;
  var api = window.keyfill;

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var el = function (tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k.indexOf('on') === 0 && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    (kids || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  };

  var MARKER_LABEL = { pause: 'PAUSA', outro: 'OUTRO', loop: 'CICLO', code: 'CÓDIGO' };
  var EASE_LABEL = {
    linear: 'Linear', ease: 'Suave', easeIn: 'Acelera (in)', easeOut: 'Trava (out)', easeInOut: 'Acelera e trava',
    easeOutBack: 'Trava com ressalto', easeInBack: 'Recua e acelera', easeOutExpo: 'Trava forte (expo)', easeInExpo: 'Acelera forte (expo)', hold: 'Sem transição (salto)'
  };
  var TYPE_ICON = { text: 'T', rect: '▭', ellipse: '◯', image: '▣' };

  var S = {
    project: null, file: null, comp: null,
    sel: null, selKf: null, selMarker: null,
    frame: 0, playing: false, loop: true, zoom: 6,
    history: [], hIdx: -1, saved: '', runtimeSrc: null,
    scale: 1, ox: 0, oy: 0, inspInputs: {}
  };

  /* ================================================================== */
  /* Projeto                                                             */
  /* ================================================================== */

  function setProject(p, file) {
    S.project = p;
    S.file = file || null;
    S.sel = null; S.selKf = null; S.selMarker = null;
    S.frame = 0;
    stopPlayback();
    var host = $('#stage-host');
    host.innerHTML = '';
    S.comp = new R.Composition(p, { container: host, editor: true, onFrame: onCompFrame });
    S.history = [JSON.stringify(p)];
    S.hIdx = 0;
    S.saved = file ? S.history[0] : (p.layers.length ? '' : S.history[0]);
    var tw = $('#tl-tracks').clientWidth || 1000;
    S.zoom = Math.max(1, Math.min(40, (tw - 70) / p.duration));
    refresh(true);
    fit();
  }

  function layerById(id) {
    var ls = S.project.layers;
    for (var i = 0; i < ls.length; i++) if (ls[i].id === id) return ls[i];
    return null;
  }
  function selLayer() { return S.sel ? layerById(S.sel) : null; }

  function commit() {
    var s = JSON.stringify(S.project);
    if (s !== S.history[S.hIdx]) {
      S.history = S.history.slice(0, S.hIdx + 1);
      S.history.push(s);
      if (S.history.length > 200) S.history.shift();
      S.hIdx = S.history.length - 1;
    }
    updateDirty();
  }

  function restore(idx) {
    if (idx < 0 || idx >= S.history.length) return;
    S.hIdx = idx;
    var p = JSON.parse(S.history[idx]);
    S.project = p;
    S.comp.project = p;
    if (S.sel && !layerById(S.sel)) S.sel = null;
    S.selKf = null; S.selMarker = null;
    refresh(true);
    updateDirty();
  }

  function isDirty() { return JSON.stringify(S.project) !== S.saved; }
  function updateDirty() {
    var d = isDirty();
    api.setDirty(d);
    var name = S.project.name || 'sem nome';
    api.setTitle((d ? '• ' : '') + name + ' — KEYFILL PLAY');
  }

  /* ================================================================== */
  /* Desenho                                                             */
  /* ================================================================== */

  /** Atualiza tudo. structure=true quando mudam camadas/tamanho. */
  function refresh(structure) {
    var c = S.comp, p = S.project;
    c.project = p;
    c.assets = p.assets || {};
    c.fps = p.fps;
    c.duration = p.duration;
    if (S.frame > p.duration - 1) S.frame = p.duration - 1;
    c.activeFrame = S.frame;
    if (structure) {
      c.stage.style.width = p.width + 'px';
      c.stage.style.height = p.height + 'px';
      c.build();
      fit();
    }
    var transparent = !p.background || p.background === 'transparent';
    c.stage.classList.toggle('solid', !transparent);
    c.stage.style.background = transparent ? 'transparent' : p.background;
    for (var id in c.elements) {
      var l = c.elements[id].layer;
      c.elements[id].node.style.pointerEvents = l.locked ? 'none' : '';
    }
    c.render(S.frame);
    renderLayers();
    renderFields();
    renderInspector();
    renderTimeline();
    updateSelection();
    updateReadout();
  }

  /** Redesenho rápido durante arrastos e digitação. */
  function refreshLight() {
    S.comp.render(S.frame);
    updateSelection();
    renderTimelineRows();
    updateInspectorValues();
  }

  function fit() {
    var vp = $('#viewport');
    var w = vp.clientWidth, h = vp.clientHeight, p = S.project;
    if (!w || !h || !S.comp) return;
    var pad = 36;
    var sc = Math.min((w - pad * 2) / p.width, (h - pad * 2) / p.height);
    S.scale = sc;
    S.ox = (w - p.width * sc) / 2;
    S.oy = (h - p.height * sc) / 2;
    S.comp.stage.style.transform = 'translate(' + S.ox + 'px,' + S.oy + 'px) scale(' + sc + ')';
    $('#vp-size').textContent = p.width + '×' + p.height + ' · ' + p.fps + ' fps';
    $('#vp-zoom').textContent = Math.round(sc * 100) + '%';
    updateSelection();
  }

  function updateSelection() {
    var box = $('#selection');
    var l = selLayer();
    if (!l || !R.isLayerActive(l, S.frame)) { box.classList.add('hidden'); return; }
    var s = R.layerStateAt(l, S.frame);
    var w = num(s.width), h = num(s.height), sx = num(s.scaleX, 1), sy = num(s.scaleY, 1);
    var ox = num(s.originX, 0.5), oy = num(s.originY, 0.5);
    var left = num(s.x) + ox * w * (1 - sx), top = num(s.y) + oy * h * (1 - sy);
    box.classList.remove('hidden');
    box.style.left = (S.ox + left * S.scale) + 'px';
    box.style.top = (S.oy + top * S.scale) + 'px';
    box.style.width = Math.abs(w * sx * S.scale) + 'px';
    box.style.height = Math.abs(h * sy * S.scale) + 'px';
    box.style.transformOrigin = (ox * 100) + '% ' + (oy * 100) + '%';
    box.style.transform = 'rotate(' + num(s.rotation) + 'deg)';
  }

  /* --- Camadas e campos ------------------------------------------- */

  function renderLayers() {
    var ul = $('#layers');
    ul.innerHTML = '';
    if (!S.project.layers.length) {
      ul.appendChild(el('li', { class: 'empty-hint' }, ['Sem camadas. Usa os botões Texto, Retângulo, Elipse ou Imagem, ou ', el('a', { href: '#', text: 'abre um exemplo', onclick: function (ev) { ev.preventDefault(); cmd.example(); } }), '.']));
      return;
    }
    S.project.layers.forEach(function (l) {
      var li = el('li', {
        class: (l.id === S.sel ? 'sel' : '') + (l.visible === false ? ' off' : ''),
        onclick: function () { select(l.id); }
      }, [
        el('span', { class: 't', text: TYPE_ICON[l.type] }),
        el('span', { class: 'n', text: l.name }),
        l.key ? el('span', { class: 'k', text: l.key }) : null,
        el('span', { class: 'eye', title: 'Mostrar / esconder', text: l.visible === false ? '◌' : '●', onclick: function (e) { e.stopPropagation(); l.visible = l.visible === false; commit(); refresh(false); } }),
        el('span', { class: 'lock', title: 'Bloquear no canvas', text: l.locked ? '🔒' : '·', onclick: function (e) { e.stopPropagation(); l.locked = !l.locked; commit(); refresh(false); } })
      ]);
      ul.appendChild(li);
    });
  }

  function renderFields() {
    var ul = $('#fields');
    ul.innerHTML = '';
    var fs = P.fieldsOf(S.project);
    if (!fs.length) {
      ul.appendChild(el('li', { class: 'empty', text: 'Dá uma chave a uma camada de texto ou imagem para o operador a poder mudar.' }));
      ul.lastChild.style.whiteSpace = 'normal';
      return;
    }
    fs.forEach(function (f) { ul.appendChild(el('li', {}, [el('span', { text: f.label }), el('code', { text: f.key })])); });
  }

  function select(id, keepKf) {
    S.sel = id;
    if (!keepKf) S.selKf = null;
    S.selMarker = null;
    renderLayers();
    renderInspector();
    renderTimeline();
    updateSelection();
  }

  /* ================================================================== */
  /* Inspetor                                                            */
  /* ================================================================== */

  function renderInspector() {
    var box = $('#inspector');
    box.innerHTML = '';
    S.inspInputs = {};
    if (S.selMarker != null && S.project.actions[S.selMarker]) return inspectMarker(box, S.project.actions[S.selMarker]);
    var l = selLayer();
    if (l) return inspectLayer(box, l);
    inspectComposition(box);
  }

  function section(parent, title) {
    var s = el('div', { class: 'insp-section' }, [el('h4', { text: title })]);
    parent.appendChild(s);
    return s;
  }

  function simpleRow(parent, label, control) {
    parent.appendChild(el('div', { class: 'row nokf' }, [el('label', { text: label, title: label }), el('div', { class: 'ctl' }, [control])]));
  }

  function textInput(value, onInput, onChange, type) {
    var i = el('input', { type: type || 'text', value: value == null ? '' : value });
    i.addEventListener('input', function () { onInput(i.value); });
    i.addEventListener('change', function () { (onChange || function () {})(i.value); commit(); });
    return i;
  }

  function inspectComposition(box) {
    var p = S.project;
    box.appendChild(el('div', { class: 'insp-title', text: 'Composição' }));
    box.appendChild(el('div', { class: 'insp-sub', text: 'Clica numa camada para a editar.' }));
    var s = section(box, 'Definições');
    simpleRow(s, 'Nome', textInput(p.name, function (v) { p.name = v; updateDirty(); }));
    simpleRow(s, 'Largura', textInput(p.width, null, function (v) { setCompNum('width', v); }, 'number'));
    simpleRow(s, 'Altura', textInput(p.height, null, function (v) { setCompNum('height', v); }, 'number'));
    var fps = el('select', {}, [24, 25, 30, 50, 60].map(function (f) { return el('option', { value: f, text: f + ' fps', selected: f === p.fps }); }));
    fps.addEventListener('change', function () { setCompNum('fps', fps.value); commit(); });
    simpleRow(s, 'Frame rate', fps);
    simpleRow(s, 'Duração (frames)', textInput(p.duration, null, function (v) { setCompNum('duration', v); }, 'number'));
    var transparent = !p.background || p.background === 'transparent';
    var chk = el('input', { type: 'checkbox', checked: transparent });
    var col = el('input', { type: 'color', value: transparent ? '#000000' : toHex(p.background) });
    chk.addEventListener('change', function () { p.background = chk.checked ? 'transparent' : col.value; commit(); refresh(false); });
    col.addEventListener('input', function () { if (!chk.checked) { p.background = col.value; refresh(false); } });
    col.addEventListener('change', commit);
    simpleRow(s, 'Fundo', el('div', { class: 'ctl' }, [chk, el('span', { text: 'transparente', style: 'color:var(--muted);font-size:12px' }), col]));

    var sc = section(box, 'Código ao carregar (opcional)');
    sc.appendChild(el('div', { class: 'hint', html: 'Corre uma vez quando o template abre. <code>this</code> é a composição, <code>kf</code> o template. Ex.: <code>kf.onUpdate("_nome", (k, v, next) =&gt; { this.findByKey(k).setText(v.toUpperCase()); });</code>' }));
    var ta = el('textarea', { class: 'code-area', spellcheck: 'false' });
    ta.value = p.script || '';
    ta.addEventListener('input', function () { p.script = ta.value; updateDirty(); });
    ta.addEventListener('change', commit);
    ta.addEventListener('keydown', tabInTextarea);
    sc.appendChild(ta);

    var h = section(box, 'Como funciona');
    h.appendChild(el('div', { class: 'hint', html:
      '1. Adiciona camadas e anima-as com ◆ (keyframe no frame atual).<br>' +
      '2. Dá uma <b>chave</b> (ex.: <code>_nome</code>) às camadas que o operador muda.<br>' +
      '3. Marca o <b>Outro</b> no fim da entrada: o template fica parado aí até receber Stop, e a saída toca a partir desse frame.<br>' +
      '4. <b>Testar</b> mostra o template exatamente como no playout; <b>Exportar HTML</b> gera o ficheiro para CasparCG, SPX, vMix ou OBS.' }));
  }

  function setCompNum(key, v) {
    var n = Math.round(Number(v));
    if (!isFinite(n) || n <= 0) return toast('Valor inválido.', true);
    var p = S.project;
    if (key === 'duration') {
      var old = p.duration;
      p.layers.forEach(function (l) { if (l.end >= old - 1) l.end = n - 1; });
      p.actions = p.actions.filter(function (a) { return a.frame < n; });
    }
    p[key] = n;
    refresh(key === 'width' || key === 'height');
  }

  function inspectLayer(box, l) {
    box.appendChild(el('div', { class: 'insp-title' }, [el('span', { text: TYPE_ICON[l.type] }), el('span', { text: l.name })]));
    box.appendChild(el('div', { class: 'insp-sub', html: '◆ grava um keyframe no frame atual (<b>' + S.frame + '</b>).' }));

    if (S.selKf && S.selKf.layer === l.id) inspectKeyframe(box, l);

    var s = section(box, 'Camada');
    simpleRow(s, 'Nome', textInput(l.name, function (v) { l.name = v; renderLayers(); renderTimelineNames(); }));
    if (l.type === 'text' || l.type === 'image') {
      var key = textInput(l.key, function (v) { l.key = v.replace(/\s+/g, '_'); }, function () { renderLayers(); renderFields(); });
      key.placeholder = 'ex.: _nome';
      simpleRow(s, 'Chave do campo', key);
      var lab = textInput(l.label, function (v) { l.label = v; renderFields(); });
      lab.placeholder = 'Nome que o operador vê';
      simpleRow(s, 'Rótulo', lab);
    }
    simpleRow(s, 'Início (frame)', textInput(l.start, null, function (v) { l.start = clampInt(v, 0, S.project.duration - 1); refresh(false); }, 'number'));
    simpleRow(s, 'Fim (frame)', textInput(l.end, null, function (v) { l.end = clampInt(v, l.start, S.project.duration - 1); refresh(false); }, 'number'));

    var t = section(box, 'Transformação');
    ['x', 'y', 'width', 'height', 'rotation', 'scaleX', 'scaleY', 'opacity'].forEach(function (p) { propRow(t, l, p); });
    var ox = el('select', {}, [['0', 'esquerda'], ['0.5', 'centro'], ['1', 'direita']].map(function (o) { return el('option', { value: o[0], text: o[1], selected: String(num(l.props.originX, 0.5)) === o[0] }); }));
    ox.addEventListener('change', function () { l.props.originX = Number(ox.value); commit(); refreshLight(); });
    simpleRow(t, 'Origem X', ox);
    var oy = el('select', {}, [['0', 'topo'], ['0.5', 'centro'], ['1', 'base']].map(function (o) { return el('option', { value: o[0], text: o[1], selected: String(num(l.props.originY, 0.5)) === o[0] }); }));
    oy.addEventListener('change', function () { l.props.originY = Number(oy.value); commit(); refreshLight(); });
    simpleRow(t, 'Origem Y', oy);

    if (l.type === 'text') {
      var tx = section(box, 'Texto');
      ['text', 'fontFamily', 'fontWeight', 'fontSize', 'color', 'letterSpacing', 'lineHeight', 'align', 'valign', 'padding', 'italic', 'uppercase', 'autoFit'].forEach(function (p) { propRow(tx, l, p); });
      var sc = section(box, 'Rolagem (rodapé, créditos)');
      ['scroll', 'scrollSpeed', 'scrollGap'].forEach(function (p) { propRow(sc, l, p); });
      sc.appendChild(el('div', { class: 'hint', html: 'O texto corre dentro da caixa e repete sem cortes. No ar continua a andar mesmo parado no Outro, até ao Stop. Aqui no editor anda quando tocas a timeline; no <b>Testar</b> vês como fica no ar.<br>Para um rodapé: caixa larga e baixa, <b>para a esquerda</b>, 120–250 px/s. Para créditos: caixa alta, <b>para cima</b>.' }));
    }
    if (l.type === 'image') {
      var im = section(box, 'Imagem');
      var cur = l.props.src || '';
      var info = el('span', { style: 'color:var(--muted);font-size:12px;overflow:hidden;text-overflow:ellipsis', text: cur.indexOf('asset:') === 0 ? 'imagem embutida' : (cur ? cur.slice(0, 40) : 'nenhuma') });
      var pick = el('button', { class: 'mini', text: 'Escolher…', onclick: function () { chooseImage(l); } });
      simpleRow(im, 'Ficheiro', el('div', { class: 'ctl' }, [pick, info]));
      propRow(im, l, 'fit');
      im.appendChild(el('div', { class: 'hint', html: 'Com chave, o playout pode trocar a imagem enviando um URL ou caminho (ex.: <code>file:///C:/logos/clube.png</code>).' }));
    }

    var a = section(box, 'Aparência');
    var ap = ['fill'];
    if (l.type !== 'ellipse') ap.push('radius');
    ap = ap.concat(['strokeWidth', 'stroke', 'blur', 'shadowX', 'shadowY', 'shadowBlur', 'shadowColor']);
    if (l.type === 'rect') ap.push('clip');
    ap.forEach(function (p) { propRow(a, l, p); });

    var btns = el('div', { class: 'btn-row' }, [
      el('button', { class: 'mini', text: 'Duplicar', onclick: function () { cmd.duplicate(); } }),
      el('button', { class: 'mini danger', text: 'Apagar camada', onclick: function () { cmd.deleteLayer(); } })
    ]);
    box.appendChild(btns);
  }

  function currentValue(l, prop) {
    var s = R.layerStateAt(l, S.frame);
    return s[prop];
  }

  /** Linha de propriedade com botão de keyframe quando é animável. */
  function propRow(parent, l, prop) {
    var meta = P.PROP_META[prop] || { label: prop, type: 'text' };
    var animatable = P.isAnimatable(l.type, prop);
    var val = currentValue(l, prop);
    var ctl, setVal;

    var apply = function (v, final) {
      if (prop === 'scroll' && v !== 'none') {
        if (l.props.scrollSpeed == null) l.props.scrollSpeed = 160;
        if (l.props.scrollGap == null) l.props.scrollGap = 120;
        if (final) setTimeout(renderInspector, 0);
      }
      P.setProp(l, prop, S.frame, v);
      refreshLight();
      if (final) commit(); else updateDirty();
    };

    if (meta.type === 'number') {
      var i = el('input', { type: 'number', step: meta.step || 1 });
      if (meta.min != null) i.min = meta.min;
      if (meta.max != null) i.max = meta.max;
      setVal = function (v) { i.value = v == null ? '' : round(v); };
      i.addEventListener('input', function () { var n = parseFloat(i.value); if (isFinite(n)) apply(n, false); });
      i.addEventListener('change', function () { var n = parseFloat(i.value); if (isFinite(n)) apply(n, true); });
      ctl = i;
    } else if (meta.type === 'color') {
      var pick = el('input', { type: 'color' });
      var txt = el('input', { type: 'text' });
      setVal = function (v) { txt.value = v || ''; pick.value = toHex(v); };
      pick.addEventListener('input', function () { txt.value = pick.value; apply(pick.value, false); });
      pick.addEventListener('change', function () { apply(pick.value, true); });
      txt.addEventListener('change', function () { if (R.parseColor(txt.value) || txt.value === '') { pick.value = toHex(txt.value); apply(txt.value, true); } else toast('Cor inválida. Usa #rrggbb ou rgba(r,g,b,a).', true); });
      ctl = el('div', { class: 'ctl' }, [pick, txt]);
    } else if (meta.type === 'textarea') {
      var ta = el('textarea', { rows: 2 });
      setVal = function (v) { ta.value = v == null ? '' : v; };
      ta.addEventListener('input', function () { apply(ta.value, false); });
      ta.addEventListener('change', function () { apply(ta.value, true); });
      ctl = ta;
    } else if (meta.type === 'select' || meta.type === 'font') {
      var opts = meta.type === 'font' ? P.FONTS.slice() : meta.options;
      if (meta.type === 'font' && val && opts.indexOf(val) < 0) opts.unshift(val);
      var labels = { left: 'esquerda', center: 'centro', right: 'direita', top: 'topo', bottom: 'base', contain: 'conter', cover: 'cobrir', fill: 'esticar',
        none: 'Sem rolagem', toLeft: '← Para a esquerda', toRight: '→ Para a direita', toUp: '↑ Para cima', toDown: '↓ Para baixo' };
      var sel = el('select', {}, opts.map(function (o) { return el('option', { value: o, text: meta.type === 'font' ? o.split(',')[0] : (labels[o] || o) }); }));
      setVal = function (v) { sel.value = v == null ? opts[0] : String(v); };
      sel.addEventListener('change', function () { apply(sel.value, true); if (prop === 'fontFamily' || prop === 'fontWeight') refreshLight(); });
      ctl = sel;
    } else if (meta.type === 'bool') {
      var c = el('input', { type: 'checkbox' });
      setVal = function (v) { c.checked = !!v; };
      c.addEventListener('change', function () { apply(c.checked, true); });
      ctl = c;
    } else {
      var t = el('input', { type: 'text' });
      setVal = function (v) { t.value = v == null ? '' : v; };
      t.addEventListener('change', function () { apply(t.value, true); });
      ctl = t;
    }
    setVal(val);

    var row = el('div', { class: 'row' + (animatable ? '' : ' nokf') }, [el('label', { text: meta.label, title: meta.label + ' (' + prop + ')' }), ctl]);
    var kb = null;
    if (animatable) {
      kb = el('button', { class: 'kfbtn', title: 'Keyframe no frame atual', text: '◆', onclick: function () { toggleKeyframe(l, prop); } });
      row.appendChild(kb);
    }
    parent.appendChild(row);
    S.inspInputs[prop] = { set: setVal, kb: kb, l: l, ctl: ctl };
    updateKfButton(prop);
  }

  function updateKfButton(prop) {
    var r = S.inspInputs[prop];
    if (!r || !r.kb) return;
    var track = r.l.tracks && r.l.tracks[prop];
    var here = P.hasKeyframeAt(r.l, prop, S.frame);
    r.kb.className = 'kfbtn' + (track && track.length ? ' track' : '') + (here ? ' here' : '');
    r.kb.textContent = here ? '◆' : '◇';
    r.kb.title = here ? 'Apagar o keyframe deste frame' : (track && track.length ? 'Gravar keyframe neste frame' : 'Começar a animar: keyframe neste frame');
  }

  function updateInspectorValues() {
    for (var prop in S.inspInputs) {
      var r = S.inspInputs[prop];
      if (document.activeElement && r.ctl.contains && r.ctl.contains(document.activeElement)) { updateKfButton(prop); continue; }
      if (document.activeElement === r.ctl) { updateKfButton(prop); continue; }
      r.set(currentValue(r.l, prop));
      updateKfButton(prop);
    }
    var sub = $('.insp-sub b');
    if (sub) sub.textContent = S.frame;
  }

  function toggleKeyframe(l, prop) {
    var v = currentValue(l, prop);
    if (P.hasKeyframeAt(l, prop, S.frame)) {
      P.removeKeyframe(l, prop, S.frame);
      if (!l.tracks[prop]) l.props[prop] = v; // última: fica o valor como base
    } else {
      P.setKeyframe(l, prop, S.frame, v);
    }
    commit();
    refreshLight();
    renderTimeline();
  }

  function inspectKeyframe(box, l) {
    var k = S.selKf;
    var props = k.prop ? [k.prop] : Object.keys(l.tracks || {}).filter(function (p) { return P.hasKeyframeAt(l, p, k.frame); });
    if (!props.length) { S.selKf = null; return; }
    var s = el('div', { class: 'insp-section', style: 'border-top:none;padding-top:0' });
    box.appendChild(s);
    s.appendChild(el('h4', { text: 'Keyframe · frame ' + k.frame + (k.prop ? ' · ' + (P.PROP_META[k.prop] || {}).label : ' · ' + props.length + ' propriedade(s)') }));
    var first = l.tracks[props[0]].filter(function (x) { return x.frame === k.frame; })[0];
    var curEase = typeof first.ease === 'string' ? first.ease : (Array.isArray(first.ease) ? 'custom' : 'easeInOut');
    var sel = el('select', {}, Object.keys(EASE_LABEL).map(function (e) { return el('option', { value: e, text: EASE_LABEL[e], selected: e === curEase }); }).concat([el('option', { value: 'custom', text: 'Curva personalizada', selected: curEase === 'custom' })]));
    var bez = el('input', { type: 'text', value: Array.isArray(first.ease) ? first.ease.join(', ') : (R.EASES[curEase] && R.EASES[curEase] !== 'hold' ? R.EASES[curEase].join(', ') : '') });
    var setEase = function (e) {
      props.forEach(function (p) { l.tracks[p].forEach(function (x) { if (x.frame === k.frame) x.ease = e; }); });
      commit(); refreshLight();
    };
    sel.addEventListener('change', function () {
      if (sel.value === 'custom') { bez.focus(); return; }
      setEase(sel.value);
      bez.value = R.EASES[sel.value] && R.EASES[sel.value] !== 'hold' ? R.EASES[sel.value].join(', ') : '';
    });
    bez.addEventListener('change', function () {
      var n = bez.value.split(/[ ,]+/).filter(Boolean).map(Number);
      if (n.length !== 4 || n.some(function (v) { return !isFinite(v); }) || n[0] < 0 || n[0] > 1 || n[2] < 0 || n[2] > 1) return toast('A curva precisa de 4 números (x1 entre 0 e 1, y1, x2 entre 0 e 1, y2).', true);
      sel.value = 'custom';
      setEase(n);
    });
    simpleRow(s, 'Transição até ao seguinte', sel);
    simpleRow(s, 'Bézier', bez);
    s.appendChild(el('div', { class: 'btn-row' }, [
      el('button', { class: 'mini danger', text: 'Apagar keyframe', onclick: function () { deleteSelectedKeyframe(); } })
    ]));
  }

  function inspectMarker(box, m) {
    box.appendChild(el('div', { class: 'insp-title', text: 'Marcador · ' + MARKER_LABEL[m.type] }));
    var s = section(box, 'Marcador');
    var type = el('select', {}, Object.keys(MARKER_LABEL).map(function (t) { return el('option', { value: t, text: MARKER_LABEL[t], selected: t === m.type }); }));
    type.addEventListener('change', function () {
      if (type.value === 'outro') S.project.actions.forEach(function (a) { if (a !== m && a.type === 'outro') a.type = 'pause'; });
      m.type = type.value; commit(); renderTimeline(); renderInspector();
    });
    simpleRow(s, 'Tipo', type);
    simpleRow(s, 'Frame', textInput(m.frame, null, function (v) { m.frame = clampInt(v, 0, S.project.duration - 1); renderTimeline(); }, 'number'));
    var help = {
      pause: 'O template pára neste frame e espera por <b>Next</b> (passos no SPX / CasparCG). Útil para grafismos com várias fases.',
      outro: 'Fim da entrada. O template fica parado aqui; ao receber <b>Stop</b> toca a saída a partir deste frame até ao fim. Só pode haver um.',
      loop: 'Ao chegar aqui volta ao frame indicado e continua (ex.: um brilho a repetir enquanto está no ar).',
      code: 'Corre JavaScript neste frame. <code>this</code> é a composição (<code>this.pause()</code>, <code>this.goToAndPlay(10)</code>, <code>this.findByKey("_nome")</code>); <code>data</code> tem os últimos dados recebidos.'
    };
    s.appendChild(el('div', { class: 'hint', html: help[m.type] }));
    if (m.type === 'loop') simpleRow(s, 'Voltar ao frame', textInput(m.to || 0, null, function (v) { m.to = clampInt(v, 0, m.frame); }, 'number'));
    if (m.type === 'code') {
      var ta = el('textarea', { class: 'code-area', spellcheck: 'false' });
      ta.value = m.code || '';
      ta.addEventListener('input', function () { m.code = ta.value; updateDirty(); });
      ta.addEventListener('change', commit);
      ta.addEventListener('keydown', tabInTextarea);
      s.appendChild(ta);
    }
    s.appendChild(el('div', { class: 'btn-row' }, [el('button', { class: 'mini danger', text: 'Apagar marcador', onclick: function () { S.project.actions.splice(S.selMarker, 1); S.selMarker = null; commit(); refresh(false); } })]));
  }

  /* ================================================================== */
  /* Timeline                                                            */
  /* ================================================================== */

  function renderTimeline() {
    var p = S.project;
    var width = p.duration * S.zoom + 60;
    $('#tl-inner').style.width = width + 'px';
    var ruler = $('#tl-ruler');
    ruler.innerHTML = '';
    var steps = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000];
    var step = steps.filter(function (s) { return s * S.zoom >= 56; })[0] || 1000;
    var minor = steps.filter(function (s) { return s * S.zoom >= 10 && step % s === 0; })[0];
    for (var f = 0; f <= p.duration; f += minor || step) {
      var major = f % step === 0;
      var t = el('div', { class: 'tick' + (major ? '' : ' minor') });
      t.style.left = (f * S.zoom) + 'px';
      if (major) t.appendChild(el('span', { text: String(f) }));
      ruler.appendChild(t);
    }
    var end = el('div', { class: 'tick' });
    end.style.left = (p.duration * S.zoom) + 'px';
    end.style.borderLeft = '2px solid #ff4d6a';
    ruler.appendChild(end);
    renderMarkers();
    renderTimelineNames();
    renderTimelineRows();
    updatePlayhead();
  }

  function renderMarkers() {
    var box = $('#tl-markers');
    box.innerHTML = '';
    S.project.actions.forEach(function (a, i) {
      var m = el('div', { class: 'marker ' + a.type + (S.selMarker === i ? ' sel' : ''), title: MARKER_LABEL[a.type] + ' · frame ' + a.frame, text: MARKER_LABEL[a.type] + (a.type === 'loop' ? ' → ' + (a.to || 0) : '') });
      m.style.left = (a.frame * S.zoom) + 'px';
      m.addEventListener('mousedown', function (e) {
        e.stopPropagation();
        S.selMarker = i; S.sel = null; S.selKf = null;
        seek(a.frame);
        renderLayers(); renderInspector(); renderTimeline(); updateSelection();
        dragFrames(e, a.frame, function (nf) { a.frame = clampInt(nf, 0, S.project.duration - 1); renderMarkers(); seek(a.frame); }, function () { commit(); renderInspector(); });
      });
      box.appendChild(m);
    });
  }

  /** Linhas visíveis: cada camada + (camada selecionada) as suas propriedades animadas. */
  function visibleRows() {
    var rows = [];
    S.project.layers.forEach(function (l) {
      rows.push({ layer: l, prop: null });
      if (l.id === S.sel) Object.keys(l.tracks || {}).forEach(function (p) { if (l.tracks[p].length) rows.push({ layer: l, prop: p }); });
    });
    return rows;
  }

  function renderTimelineNames() {
    var box = $('#tl-names');
    box.innerHTML = '';
    visibleRows().forEach(function (r) {
      var l = r.layer;
      var n = el('div', {
        class: 'nm' + (r.prop ? ' prop' : '') + (l.id === S.sel && !r.prop ? ' sel' : ''),
        text: r.prop ? (P.PROP_META[r.prop] || { label: r.prop }).label : TYPE_ICON[l.type] + '  ' + l.name,
        onclick: function () { select(l.id); }
      });
      box.appendChild(n);
    });
  }

  function renderTimelineRows() {
    var box = $('#tl-rows');
    box.innerHTML = '';
    var z = S.zoom;
    visibleRows().forEach(function (r) {
      var l = r.layer;
      var row = el('div', { class: 'tl-row' + (r.prop ? ' prop' : '') + (l.id === S.sel && !r.prop ? ' sel' : '') + (l.visible === false ? ' off' : '') });
      row.addEventListener('mousedown', function (e) {
        if (e.target !== row) return;
        if (S.sel !== l.id) select(l.id);
        scrubFromEvent(e, row);
      });
      if (!r.prop) {
        var bar = el('div', { class: 'bar' }, [el('div', { class: 'edge l' }), el('div', { class: 'edge r' })]);
        bar.style.left = (l.start * z) + 'px';
        bar.style.width = Math.max(4, (l.end - l.start + 1) * z) + 'px';
        bar.addEventListener('mousedown', function (e) { barDrag(e, l); });
        row.appendChild(bar);
        P.keyframeFrames(l).forEach(function (f) { row.appendChild(kfDiamond(l, null, f)); });
      } else {
        l.tracks[r.prop].forEach(function (k) { row.appendChild(kfDiamond(l, r.prop, k.frame)); });
      }
      box.appendChild(row);
    });
  }

  function kfDiamond(l, prop, frame) {
    var sk = S.selKf;
    var isSel = sk && sk.layer === l.id && sk.frame === frame && (sk.prop === prop || (!sk.prop && !prop));
    var d = el('div', { class: 'kf' + (isSel ? ' sel' : ''), title: (prop ? (P.PROP_META[prop] || {}).label + ' · ' : '') + 'frame ' + frame });
    d.style.left = (frame * S.zoom + S.zoom / 2) + 'px';
    d.addEventListener('mousedown', function (e) {
      e.stopPropagation();
      S.sel = l.id; S.selMarker = null;
      S.selKf = { layer: l.id, prop: prop, frame: frame };
      seek(frame);
      renderLayers(); renderInspector(); renderTimeline(); updateSelection();
      var cur = frame;
      dragFrames(e, frame, function (nf) {
        nf = clampInt(nf, 0, S.project.duration - 1);
        if (nf === cur) return;
        var props = prop ? [prop] : Object.keys(l.tracks).filter(function (p) { return P.hasKeyframeAt(l, p, cur); });
        if (props.some(function (p) { return P.hasKeyframeAt(l, p, nf); })) return; // já há keyframe ali
        props.forEach(function (p) {
          l.tracks[p].forEach(function (k) { if (k.frame === cur) k.frame = nf; });
          l.tracks[p].sort(function (a, b) { return a.frame - b.frame; });
        });
        cur = nf;
        S.selKf.frame = nf;
        S.frame = nf;
        S.comp.activeFrame = nf;
        refreshLight();
        updatePlayhead(); updateReadout();
      }, function (moved) { if (moved) { commit(); renderInspector(); } });
    });
    return d;
  }

  function barDrag(e, l) {
    e.stopPropagation();
    if (S.sel !== l.id) select(l.id);
    var mode = e.target.classList.contains('l') ? 'l' : e.target.classList.contains('r') ? 'r' : 'm';
    var s0 = l.start, e0 = l.end;
    var snap = JSON.stringify(l.tracks);
    var startFrame = Math.round(frameAtClient(e.clientX));
    dragFrames(e, startFrame, function (nf) {
      var d = nf - startFrame, max = S.project.duration - 1;
      if (mode === 'l') l.start = clampInt(s0 + d, 0, l.end);
      else if (mode === 'r') l.end = clampInt(e0 + d, l.start, max);
      else {
        d = Math.max(-s0, Math.min(max - e0, d));
        l.start = s0 + d; l.end = e0 + d;
        var tr = JSON.parse(snap);
        for (var p in tr) tr[p].forEach(function (k) { k.frame += d; });
        l.tracks = tr;
      }
      refreshLight();
    }, function (moved) { if (moved) commit(); });
  }

  function frameAtClient(x) {
    var r = $('#tl-inner').getBoundingClientRect();
    return (x - r.left) / S.zoom;
  }

  /** Arrasto horizontal em frames; onMove(frame), onEnd(moved). */
  function dragFrames(e, startFrame, onMove, onEnd) {
    var moved = false;
    var x0 = e.clientX;
    var move = function (ev) {
      if (!moved && Math.abs(ev.clientX - x0) < 3) return;
      moved = true;
      onMove(Math.round(startFrame + (ev.clientX - x0) / S.zoom));
    };
    var up = function () {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      if (onEnd) onEnd(moved);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  }

  function scrubFromEvent(e) {
    stopPlayback();
    var go = function (ev) { seek(Math.floor(frameAtClient(ev.clientX))); };
    go(e);
    var up = function () { window.removeEventListener('mousemove', go); window.removeEventListener('mouseup', up); };
    window.addEventListener('mousemove', go);
    window.addEventListener('mouseup', up);
  }

  function updatePlayhead() {
    $('#tl-playhead').style.left = (S.frame * S.zoom + S.zoom / 2) + 'px';
  }

  function updateReadout() {
    var p = S.project;
    var fi = $('#frame-input');
    if (document.activeElement !== fi) fi.value = S.frame;
    fi.max = p.duration - 1;
    $('#frame-total').textContent = '/ ' + p.duration + ' @ ' + p.fps + ' fps';
    var secs = Math.floor(S.frame / p.fps), fr = S.frame % p.fps;
    $('#frame-time').textContent = pad(Math.floor(secs / 60)) + ':' + pad(secs % 60) + ':' + pad(fr);
    $('#btn-play').textContent = S.playing ? '❚❚' : '▶';
    $('#btn-loop').classList.toggle('on', S.loop);
  }

  function seek(f) {
    S.frame = clampInt(f, 0, S.project.duration - 1);
    S.comp.seek(S.frame);
  }

  /** Chamado pelo runtime em cada frame desenhado. */
  function onCompFrame(f) {
    S.frame = f;
    updatePlayhead();
    updateReadout();
    updateSelection();
    updateInspectorValues();
  }

  function startPlayback() {
    var c = S.comp;
    if (S.frame >= S.project.duration - 1) seek(0);
    S.playing = true;
    var onEnd = function () {
      if (S.loop && S.playing) { c.seek(0); c._onEnd = onEnd; c.play(); }
      else { S.playing = false; updateReadout(); }
    };
    c._onEnd = onEnd;
    c.play();
    updateReadout();
  }
  function stopPlayback() {
    S.playing = false;
    if (S.comp) { S.comp.pause(); S.comp._onEnd = null; }
    if (S.project) updateReadout();
  }

  /* ================================================================== */
  /* Canvas: selecionar, mover, redimensionar                            */
  /* ================================================================== */

  function initCanvas() {
    var vp = $('#viewport');
    vp.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return;
      var handle = e.target.closest('.h');
      var l;
      if (handle) {
        l = selLayer();
        if (!l || l.locked) return;
        return startResize(e, l, handle.getAttribute('data-h'));
      }
      var node = e.target.closest('.kf-layer');
      if (!node) {
        S.sel = null; S.selKf = null; S.selMarker = null;
        renderLayers(); renderInspector(); renderTimeline(); updateSelection();
        return;
      }
      l = layerById(node.getAttribute('data-layer'));
      if (!l) return;
      if (S.sel !== l.id) select(l.id);
      if (!l.locked) startMove(e, l);
    });
    window.addEventListener('resize', fit);
  }

  function startMove(e, l) {
    stopPlayback();
    var s = R.layerStateAt(l, S.frame);
    var x0 = num(s.x), y0 = num(s.y), cx = e.clientX, cy = e.clientY, moved = false;
    var move = function (ev) {
      var dx = (ev.clientX - cx) / S.scale, dy = (ev.clientY - cy) / S.scale;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 2) return;
      moved = true;
      if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      P.setProp(l, 'x', S.frame, Math.round(x0 + dx));
      P.setProp(l, 'y', S.frame, Math.round(y0 + dy));
      refreshLight();
    };
    var up = function () {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      if (moved) { commit(); renderTimeline(); }
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  }

  function startResize(e, l, h) {
    e.stopPropagation();
    stopPlayback();
    var s = R.layerStateAt(l, S.frame);
    var o = { x: num(s.x), y: num(s.y), w: num(s.width), h: num(s.height) };
    var ratio = o.w / (o.h || 1);
    var cx = e.clientX, cy = e.clientY, moved = false;
    var move = function (ev) {
      var dx = (ev.clientX - cx) / S.scale, dy = (ev.clientY - cy) / S.scale;
      moved = true;
      var n = { x: o.x, y: o.y, w: o.w, h: o.h };
      if (h.indexOf('e') >= 0) n.w = o.w + dx;
      if (h.indexOf('w') >= 0) { n.w = o.w - dx; n.x = o.x + dx; }
      if (h.indexOf('s') >= 0) n.h = o.h + dy;
      if (h.indexOf('n') >= 0) { n.h = o.h - dy; n.y = o.y + dy; }
      if (ev.shiftKey) {
        var nh = n.w / ratio;
        if (h.indexOf('n') >= 0) n.y = o.y + o.h - nh;
        n.h = nh;
      }
      n.w = Math.max(1, Math.round(n.w)); n.h = Math.max(1, Math.round(n.h));
      ['x', 'y'].forEach(function (k) { if (Math.round(n[k]) !== Math.round(o[k])) P.setProp(l, k, S.frame, Math.round(n[k])); });
      P.setProp(l, 'width', S.frame, n.w);
      P.setProp(l, 'height', S.frame, n.h);
      refreshLight();
    };
    var up = function () {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      if (moved) { commit(); renderTimeline(); }
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  }

  /* ================================================================== */
  /* Comandos                                                            */
  /* ================================================================== */

  function addLayer(type, overrides) {
    var l = P.newLayer(type, S.project, overrides);
    var n = 1;
    S.project.layers.forEach(function (x) { if (x.type === type) n++; });
    if (n > 1) l.name += ' ' + n;
    S.project.layers.unshift(l);
    S.sel = l.id; S.selKf = null; S.selMarker = null;
    commit();
    refresh(true);
    return l;
  }

  function chooseImage(layer) {
    return api.pickImage().then(function (r) {
      if (!r) return;
      var id = P.uid('img');
      S.project.assets[id] = r.dataUrl;
      var img = new Image();
      img.onload = function () {
        var target = layer;
        if (!target) {
          var maxW = S.project.width * 0.5, maxH = S.project.height * 0.5;
          var k = Math.min(1, maxW / img.naturalWidth, maxH / img.naturalHeight);
          var w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
          target = addLayer('image', { name: r.name.replace(/\.[^.]+$/, '') });
          target.props.width = w; target.props.height = h;
          target.props.x = Math.round((S.project.width - w) / 2);
          target.props.y = Math.round((S.project.height - h) / 2);
        }
        target.props.src = 'asset:' + id;
        if (target.tracks) delete target.tracks.src;
        pruneAssets();
        commit();
        refresh(true);
      };
      img.onerror = function () { toast('Não consegui ler essa imagem.', true); };
      img.src = r.dataUrl;
    }).catch(showError);
  }

  /** Remove imagens embutidas que já nenhuma camada usa. */
  function pruneAssets() {
    var used = {};
    S.project.layers.forEach(function (l) {
      var refs = [l.props.src].concat((l.tracks && l.tracks.src || []).map(function (k) { return k.value; }));
      refs.forEach(function (s) { if (typeof s === 'string' && s.indexOf('asset:') === 0) used[s.slice(6)] = true; });
    });
    Object.keys(S.project.assets).forEach(function (id) { if (!used[id]) delete S.project.assets[id]; });
  }

  function addMarker(type) {
    var acts = S.project.actions;
    if (acts.some(function (a) { return a.frame === S.frame && a.type === type; })) return;
    if (type === 'outro') {
      var ex = acts.filter(function (a) { return a.type === 'outro'; })[0];
      if (ex) { ex.frame = S.frame; S.selMarker = acts.indexOf(ex); commit(); refresh(false); return toast('Outro movido para o frame ' + S.frame + '.'); }
    }
    var m = { frame: S.frame, type: type };
    if (type === 'loop') m.to = 0;
    if (type === 'code') m.code = '// this = composição\n';
    acts.push(m);
    S.selMarker = acts.length - 1; S.sel = null; S.selKf = null;
    commit();
    refresh(false);
  }

  function deleteSelectedKeyframe() {
    var k = S.selKf;
    if (!k) return false;
    var l = layerById(k.layer);
    if (!l) return false;
    var props = k.prop ? [k.prop] : Object.keys(l.tracks || {});
    props.forEach(function (p) {
      if (!P.hasKeyframeAt(l, p, k.frame)) return;
      var v = R.layerStateAt(l, k.frame)[p];
      P.removeKeyframe(l, p, k.frame);
      if (!l.tracks[p]) l.props[p] = v;
    });
    S.selKf = null;
    commit();
    refresh(false);
    return true;
  }

  function ensureRuntime() {
    if (S.runtimeSrc) return Promise.resolve(S.runtimeSrc);
    return api.runtime().then(function (s) { S.runtimeSrc = s; return s; });
  }

  function doSave(saveAs) {
    stopPlayback();
    return api.save(S.project, S.file, saveAs).then(function (r) {
      if (!r) return false;
      S.file = r.path;
      S.saved = JSON.stringify(S.project);
      updateDirty();
      toast('Guardado: ' + r.path);
      return true;
    }).catch(function (e) { showError(e); return false; });
  }

  function confirmDiscard() {
    if (!isDirty()) return true;
    return window.confirm('Há alterações por guardar. Continuar e perdê-las?');
  }

  function openProject(file) {
    if (!confirmDiscard()) return;
    api.open(file).then(function (r) { if (r) { setProject(r.project, r.path); toast('Aberto: ' + r.path); } }).catch(showError);
  }

  var cmd = {
    new: function () {
      if (!confirmDiscard()) return;
      var st = window.KeyfillSettings && window.KeyfillSettings.get();
      setProject(P.newProject(st ? st.projects : null), null);
    },
    open: function () { openProject(); },
    save: function () { doSave(false); },
    saveAs: function () { doSave(true); },
    example: function () { stopPlayback(); window.KeyfillIO.openExamples(); },
    addText: function () { addLayer('text'); },
    addRect: function () { addLayer('rect'); },
    addEllipse: function () { addLayer('ellipse'); },
    addImage: function () { chooseImage(null); },
    undo: function () { restore(S.hIdx - 1); },
    redo: function () { restore(S.hIdx + 1); },
    composition: function () { S.sel = null; S.selKf = null; S.selMarker = null; refresh(false); },
    layerUp: function () { moveLayer(-1); },
    layerDown: function () { moveLayer(1); },
    duplicate: function () {
      var l = selLayer();
      if (!l) return;
      var c = P.clone(l);
      c.id = P.uid('l');
      c.name = l.name + ' cópia';
      c.key = '';
      c.props.x = num(c.props.x) + 20; c.props.y = num(c.props.y) + 20;
      if (c.tracks.x) c.tracks.x.forEach(function (k) { k.value += 20; });
      if (c.tracks.y) c.tracks.y.forEach(function (k) { k.value += 20; });
      var i = S.project.layers.indexOf(l);
      S.project.layers.splice(i, 0, c);
      S.sel = c.id; S.selKf = null;
      commit(); refresh(true);
    },
    deleteLayer: function () {
      var l = selLayer();
      if (!l) return;
      S.project.layers.splice(S.project.layers.indexOf(l), 1);
      S.sel = null; S.selKf = null;
      pruneAssets();
      commit(); refresh(true);
    },
    first: function () { stopPlayback(); seek(0); },
    prevFrame: function () { stopPlayback(); seek(S.frame - 1); },
    nextFrame: function () { stopPlayback(); seek(S.frame + 1); },
    togglePlay: function () { if (S.playing) stopPlayback(); else startPlayback(); },
    toggleLoop: function () { S.loop = !S.loop; updateReadout(); },
    addPause: function () { addMarker('pause'); },
    addOutro: function () { addMarker('outro'); },
    addLoop: function () { addMarker('loop'); },
    addCode: function () { addMarker('code'); },
    zoomIn: function () { S.zoom = Math.min(40, S.zoom * 1.4); renderTimeline(); },
    zoomOut: function () { S.zoom = Math.max(1, S.zoom / 1.4); renderTimeline(); },
    preview: function () { openPreview(); },
    export: function () { stopPlayback(); window.KeyfillIO.openExport(); },
    import: function () { stopPlayback(); window.KeyfillIO.openImport(); }
  };

  function moveLayer(dir) {
    var l = selLayer();
    if (!l) return;
    var ls = S.project.layers, i = ls.indexOf(l), j = i + dir;
    if (j < 0 || j >= ls.length) return;
    ls.splice(i, 1);
    ls.splice(j, 0, l);
    commit(); refresh(true);
  }

  /* ================================================================== */
  /* Testar (mesmo HTML que é exportado)                                 */
  /* ================================================================== */

  function openPreview() {
    stopPlayback();
    ensureRuntime().then(function (rt) {
      var html = X.buildTemplateHtml(S.project, rt);
      var modal = $('#modal');
      modal.innerHTML = '';
      modal.classList.remove('hidden');
      var bg = el('div', { class: 'bg' });
      var frame = el('iframe', { title: 'Template' });
      var screen = el('div', { class: 'pv-screen' }, [el('div', { class: 'pv-frame' }, [bg, frame])]);
      var fields = P.fieldsOf(S.project);
      var inputs = {};
      var side = el('div', { class: 'pv-side' });
      var call = function (fn, arg) {
        var w = frame.contentWindow;
        if (!w || typeof w[fn] !== 'function') return toast('O template ainda não carregou.', true);
        try { w[fn](arg); } catch (e) { showError(e); }
      };
      var data = function () { var o = {}; for (var k in inputs) o[k] = inputs[k].value; return JSON.stringify(o); };
      var actions = {
        play: function () { if (fields.length) call('update', data()); call('play'); },
        next: function () { call('next'); },
        stop: function () { call('stop'); },
        update: function () { call('update', data()); }
      };
      side.appendChild(el('div', { class: 'pv-buttons' }, [
        el('button', { class: 'play', text: 'PLAY  F1', onclick: actions.play }),
        el('button', { text: 'NEXT  F2', onclick: actions.next }),
        el('button', { class: 'stop', text: 'STOP  F3', onclick: actions.stop }),
        el('button', { text: 'UPDATE  F4', onclick: actions.update })
      ]));
      var state = el('div', { class: 'pv-state', text: '—' });
      side.appendChild(state);
      if (fields.length) {
        fields.forEach(function (f) {
          var i = f.type === 'textarea' ? el('textarea', { rows: 3 }) : el('input', { type: 'text' });
          i.value = f.default;
          if (f.type === 'image') i.placeholder = 'URL ou file:///...';
          inputs[f.key] = i;
          side.appendChild(el('div', { class: 'pv-field' }, [el('label', { text: f.label + '  (' + f.key + ')' }), i]));
        });
      } else side.appendChild(el('div', { class: 'hint', text: 'Este grafismo não tem campos. Dá uma chave a uma camada para aparecer aqui.' }));
      var bgSel = el('select', {}, [el('option', { value: 'img', text: 'Fundo: imagem de exemplo' }), el('option', { value: 'checker', text: 'Fundo: xadrez (transparente)' })]);
      bgSel.addEventListener('change', function () { bg.classList.toggle('checker', bgSel.value === 'checker'); });
      side.appendChild(bgSel);
      side.appendChild(el('div', { class: 'hint', html: 'É exatamente o ficheiro que vais exportar. Teclas: F1 Play, F2 Next, F3 Stop, F4 Update, Esc fechar.<br><br>No vMix / OBS podes abrir o HTML com <code>?autoplay=1&amp;_nome=Ana</code> no fim do endereço.' }));

      var close = function () {
        clearInterval(timer);
        window.removeEventListener('keydown', keys, true);
        modal.classList.add('hidden');
        modal.innerHTML = '';
      };
      var head = el('div', { class: 'modal-head' }, [el('span', { text: 'Testar · ' + S.project.name }), el('span', { class: 'sp' }), el('button', { class: 'mini', text: 'Fechar  Esc', onclick: close })]);
      modal.appendChild(el('div', { class: 'modal-box' }, [head, screen, side]));
      frame.srcdoc = html;
      var keys = function (e) {
        var map = { F1: 'play', F2: 'next', F3: 'stop', F4: 'update' };
        if (e.key === 'Escape') { e.preventDefault(); close(); }
        else if (map[e.key]) { e.preventDefault(); actions[map[e.key]](); }
      };
      window.addEventListener('keydown', keys, true);
      var timer = setInterval(function () {
        try {
          var t = frame.contentWindow && frame.contentWindow.kf;
          if (t) state.textContent = 'estado: ' + (t.comp.holding ? 'no ar (à espera)' : ({ idle: 'parado', in: 'a entrar', out: 'a sair' }[t.state] || t.state)) + ' · frame ' + t.comp.activeFrame;
        } catch (e) { /* ignorar */ }
      }, 100);
    }).catch(showError);
  }

  /* ================================================================== */
  /* Teclado                                                             */
  /* ================================================================== */

  function initKeys() {
    window.addEventListener('keydown', function (e) {
      if (!$('#modal').classList.contains('hidden')) return;
      var tag = (document.activeElement && document.activeElement.tagName) || '';
      var typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      var ctrl = e.ctrlKey || e.metaKey;
      var k = e.key.toLowerCase();
      if (document.body.classList.contains('mode-operate') && !(ctrl && (k === 's' || k === 'o'))) return;
      if (ctrl && k === 's') { e.preventDefault(); return e.shiftKey ? cmd.saveAs() : cmd.save(); }
      if (ctrl && k === 'o') { e.preventDefault(); return cmd.open(); }
      if (ctrl && k === 'n') { e.preventDefault(); return cmd.new(); }
      if (document.body.classList.contains('mode-operate')) return; // a operação tem os seus atalhos
      if (ctrl && k === 'e') { e.preventDefault(); return cmd.export(); }
      if (ctrl && k === 'i' && !e.shiftKey) { e.preventDefault(); return cmd.import(); }
      if (e.key === 'F5') { e.preventDefault(); return cmd.preview(); }
      if (typing) return;
      if (ctrl && k === 'z') { e.preventDefault(); return e.shiftKey ? cmd.redo() : cmd.undo(); }
      if (ctrl && k === 'y') { e.preventDefault(); return cmd.redo(); }
      if (ctrl && k === 'd') { e.preventDefault(); return cmd.duplicate(); }
      if (ctrl) return;
      if (e.key === ' ' || k === 'k') { e.preventDefault(); return cmd.togglePlay(); }
      if (k === 'l') { if (!S.playing) startPlayback(); return; }
      if (k === 'j' || e.key === ',') return cmd.prevFrame();
      if (e.key === '.') return cmd.nextFrame();
      if (e.key === 'Home') return cmd.first();
      if (e.key === 'End') { stopPlayback(); return seek(S.project.duration - 1); }
      if (k === 't') return cmd.addText();
      if (k === 'r') return cmd.addRect();
      if (k === 'e') return cmd.addEllipse();
      if (k === 'i') return cmd.addImage();
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (S.selKf) return deleteSelectedKeyframe();
        if (S.selMarker != null) { S.project.actions.splice(S.selMarker, 1); S.selMarker = null; commit(); return refresh(false); }
        return cmd.deleteLayer();
      }
      if (e.key.indexOf('Arrow') === 0) {
        var l = selLayer();
        if (!l || l.locked) return;
        e.preventDefault();
        var step = e.shiftKey ? 10 : 1;
        var s = R.layerStateAt(l, S.frame);
        if (e.key === 'ArrowLeft') P.setProp(l, 'x', S.frame, num(s.x) - step);
        if (e.key === 'ArrowRight') P.setProp(l, 'x', S.frame, num(s.x) + step);
        if (e.key === 'ArrowUp') P.setProp(l, 'y', S.frame, num(s.y) - step);
        if (e.key === 'ArrowDown') P.setProp(l, 'y', S.frame, num(s.y) + step);
        refreshLight();
        clearTimeout(S._nudge);
        S._nudge = setTimeout(commit, 400);
      }
    });
  }

  /* ================================================================== */
  /* Utilitários                                                         */
  /* ================================================================== */

  function num(v, d) { var n = typeof v === 'number' ? v : parseFloat(v); return isFinite(n) ? n : (d == null ? 0 : d); }
  function round(v) { return typeof v === 'number' ? Math.round(v * 1000) / 1000 : v; }
  function clampInt(v, a, b) { var n = Math.round(Number(v)); if (!isFinite(n)) n = a; return Math.max(a, Math.min(b, n)); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function toHex(c) {
    var p = R.parseColor(c);
    if (!p) return '#000000';
    return '#' + p.slice(0, 3).map(function (v) { var h = Math.round(v).toString(16); return h.length < 2 ? '0' + h : h; }).join('');
  }
  function tabInTextarea(e) {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    var t = e.target, s = t.selectionStart;
    t.value = t.value.slice(0, s) + '  ' + t.value.slice(t.selectionEnd);
    t.selectionStart = t.selectionEnd = s + 2;
    t.dispatchEvent(new Event('input'));
  }
  var toastTimer;
  function toast(msg, err) {
    var t = $('#toast');
    t.textContent = msg;
    t.className = 'toast' + (err ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.add('hidden'); }, err ? 5000 : 2800);
  }
  function showError(e) {
    console.error(e);
    toast(String(e && e.message ? e.message : e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true);
  }

  /* ================================================================== */
  /* Arranque                                                            */
  /* ================================================================== */

  function init() {
    document.querySelectorAll('[data-cmd]').forEach(function (b) {
      b.addEventListener('click', function () { var c = cmd[b.getAttribute('data-cmd')]; if (c) c(); b.blur(); });
    });
    $('#tl-ruler').addEventListener('mousedown', scrubFromEvent);
    var fi = $('#frame-input');
    fi.addEventListener('change', function () { stopPlayback(); seek(fi.value); fi.blur(); });
    $('#tl-tracks').addEventListener('wheel', function (e) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      if (e.deltaY < 0) cmd.zoomIn(); else cmd.zoomOut();
    }, { passive: false });
    initCanvas();
    initKeys();
    api.onOpenFile(function (f) { openProject(f); });
    api.onSaveAndClose(function () { doSave(false).then(function (ok) { if (ok) api.closeNow(); }); });
    setProject(P.newProject(), null);
    api.info().then(function (info) {
      if (info && info.openFile) openProject(info.openFile);
    });
    window.__keyfill = S; // para depuração
  }

  /** API usada pelos outros módulos (importar/exportar, operação). */
  window.KeyfillEditor = {
    getProject: function () { return S.project; },
    commit: function () { commit(); },
    getFrame: function () { return S.frame; },
    loadProject: function (p) { if (!confirmDiscard()) return false; setProject(p, null); S.saved = ''; updateDirty(); return true; },
    runtime: ensureRuntime,
    toast: toast,
    showError: showError,
    stop: stopPlayback,
    refit: function () { if (S.project) { fit(); renderTimeline(); } },
    el: el,
    cmd: cmd,
    confirmDiscard: confirmDiscard,
    openFile: function (f) { api.open(f).then(function (r) { if (r) setProject(r.project, r.path); }).catch(function () { /* o ficheiro já não existe */ }); },
    autosave: function () { if (isDirty() && S.file && /\.kfp$/i.test(S.file) && !S.playing) doSave(false); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
