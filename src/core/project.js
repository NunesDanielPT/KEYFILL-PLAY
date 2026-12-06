/*
 * Modelo de projeto do KEYFILL PLAY: valores por defeito, criação de camadas,
 * keyframes e validação. Usado pelo editor (browser) e pelo processo principal (Node).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.KeyfillProject = api;
})(this, function () {
  'use strict';

  var FORMAT = 'keyfill-play';
  var FORMAT_VERSION = 1;

  /** Propriedades que se podem animar, por tipo de camada (ordem = ordem no inspetor). */
  var ANIMATABLE = {
    common: ['x', 'y', 'width', 'height', 'rotation', 'scaleX', 'scaleY', 'opacity', 'blur', 'shadowX', 'shadowY', 'shadowBlur', 'shadowColor', 'radius', 'strokeWidth', 'stroke'],
    text: ['text', 'color', 'fill', 'fontSize', 'letterSpacing'],
    rect: ['fill'],
    ellipse: ['fill'],
    image: ['src', 'fill']
  };

  var PROP_META = {
    x: { label: 'X', type: 'number', step: 1 },
    y: { label: 'Y', type: 'number', step: 1 },
    width: { label: 'Largura', type: 'number', step: 1, min: 0 },
    height: { label: 'Altura', type: 'number', step: 1, min: 0 },
    rotation: { label: 'Rotação (°)', type: 'number', step: 1 },
    scaleX: { label: 'Escala X', type: 'number', step: 0.01 },
    scaleY: { label: 'Escala Y', type: 'number', step: 0.01 },
    opacity: { label: 'Opacidade', type: 'number', step: 0.01, min: 0, max: 1 },
    blur: { label: 'Desfoque', type: 'number', step: 0.5, min: 0 },
    shadowX: { label: 'Sombra X', type: 'number', step: 1 },
    shadowY: { label: 'Sombra Y', type: 'number', step: 1 },
    shadowBlur: { label: 'Sombra desfoque', type: 'number', step: 1, min: 0 },
    shadowColor: { label: 'Sombra cor', type: 'color' },
    radius: { label: 'Cantos', type: 'number', step: 1, min: 0 },
    strokeWidth: { label: 'Contorno', type: 'number', step: 1, min: 0 },
    stroke: { label: 'Cor do contorno', type: 'color' },
    fill: { label: 'Preenchimento', type: 'color' },
    text: { label: 'Texto', type: 'textarea' },
    color: { label: 'Cor do texto', type: 'color' },
    fontSize: { label: 'Tamanho', type: 'number', step: 1, min: 1 },
    letterSpacing: { label: 'Espaçamento', type: 'number', step: 0.5 },
    fontFamily: { label: 'Fonte', type: 'font' },
    fontWeight: { label: 'Peso', type: 'select', options: ['300', '400', '500', '600', '700', '800', '900'] },
    italic: { label: 'Itálico', type: 'bool' },
    uppercase: { label: 'Maiúsculas', type: 'bool' },
    align: { label: 'Alinhamento', type: 'select', options: ['left', 'center', 'right'] },
    valign: { label: 'Vertical', type: 'select', options: ['top', 'center', 'bottom'] },
    lineHeight: { label: 'Entrelinha', type: 'number', step: 0.05 },
    padding: { label: 'Margem interna', type: 'number', step: 1, min: 0 },
    autoFit: { label: 'Encolher para caber', type: 'bool' },
    src: { label: 'Imagem', type: 'image' },
    fit: { label: 'Ajuste', type: 'select', options: ['contain', 'cover', 'fill'] },
    clip: { label: 'Recortar conteúdo', type: 'bool' },
    scroll: { label: 'Rolagem', type: 'select', options: ['none', 'toLeft', 'toRight', 'toUp', 'toDown'] },
    scrollSpeed: { label: 'Velocidade (px/s)', type: 'number', step: 10, min: 1 },
    scrollGap: { label: 'Espaço entre repetições', type: 'number', step: 10, min: 0 }
  };

  var STATIC = {
    text: ['fontFamily', 'fontWeight', 'italic', 'uppercase', 'align', 'valign', 'lineHeight', 'padding', 'autoFit', 'scroll', 'scrollSpeed', 'scrollGap'],
    rect: ['clip'],
    ellipse: [],
    image: ['fit']
  };

  var FONTS = ['Inter, Arial, sans-serif', 'Arial, Helvetica, sans-serif', 'Segoe UI, sans-serif', 'Bahnschrift, Arial, sans-serif',
    'Impact, sans-serif', 'Georgia, serif', 'Times New Roman, serif', 'Consolas, monospace', 'Verdana, sans-serif', 'Tahoma, sans-serif'];

  function uid(prefix) {
    return (prefix || 'l') + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  }

  function newProject(opts) {
    opts = opts || {};
    return {
      format: FORMAT,
      version: FORMAT_VERSION,
      name: opts.name || 'novo-grafismo',
      width: opts.width || 1920,
      height: opts.height || 1080,
      fps: opts.fps || 50,
      duration: opts.duration || 200,
      background: 'transparent',
      layers: [],
      actions: [],
      script: '',
      assets: {}
    };
  }

  function newLayer(type, project, overrides) {
    var w = project ? project.width : 1920, h = project ? project.height : 1080;
    var base = { x: Math.round(w / 2 - 300), y: Math.round(h / 2 - 60), width: 600, height: 120, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1 };
    var props;
    if (type === 'text') {
      props = merge(base, { text: 'Texto', color: '#ffffff', fontSize: 64, fontFamily: FONTS[0], fontWeight: '700', align: 'left', valign: 'center', lineHeight: 1.15, padding: 0 });
    } else if (type === 'rect') {
      props = merge(base, { fill: '#a066ff', radius: 0 });
    } else if (type === 'ellipse') {
      props = merge(base, { width: 200, height: 200, x: Math.round(w / 2 - 100), y: Math.round(h / 2 - 100), fill: '#ffffff' });
    } else if (type === 'image') {
      props = merge(base, { width: 400, height: 400, x: Math.round(w / 2 - 200), y: Math.round(h / 2 - 200), src: '', fit: 'contain' });
    } else throw new Error('Tipo de camada desconhecido: ' + type);
    var names = { text: 'Texto', rect: 'Retângulo', ellipse: 'Elipse', image: 'Imagem' };
    var layer = {
      id: uid('l'),
      name: names[type],
      type: type,
      key: '',
      label: '',
      start: 0,
      end: project ? project.duration - 1 : 199,
      visible: true,
      locked: false,
      props: props,
      tracks: {}
    };
    return merge(layer, overrides || {});
  }

  function merge(a, b) {
    var o = {};
    for (var k in a) o[k] = a[k];
    for (var j in b) o[j] = b[j];
    return o;
  }

  function isAnimatable(type, prop) {
    return ANIMATABLE.common.indexOf(prop) >= 0 || (ANIMATABLE[type] || []).indexOf(prop) >= 0;
  }

  /** Cria ou atualiza o keyframe de uma propriedade num frame. */
  function setKeyframe(layer, prop, frame, value, ease) {
    layer.tracks = layer.tracks || {};
    var track = layer.tracks[prop] || (layer.tracks[prop] = []);
    for (var i = 0; i < track.length; i++) {
      if (track[i].frame === frame) {
        track[i].value = value;
        if (ease !== undefined) track[i].ease = ease;
        return track[i];
      }
    }
    var kf = { frame: frame, value: value, ease: ease === undefined ? 'easeInOut' : ease };
    track.push(kf);
    track.sort(function (a, b) { return a.frame - b.frame; });
    return kf;
  }

  function removeKeyframe(layer, prop, frame) {
    var track = layer.tracks && layer.tracks[prop];
    if (!track) return;
    for (var i = track.length - 1; i >= 0; i--) if (track[i].frame === frame) track.splice(i, 1);
    if (!track.length) delete layer.tracks[prop];
  }

  function hasKeyframeAt(layer, prop, frame) {
    var track = layer.tracks && layer.tracks[prop];
    return !!(track && track.some(function (k) { return k.frame === frame; }));
  }

  /** Todos os frames com keyframes numa camada (para a timeline). */
  function keyframeFrames(layer) {
    var set = {};
    var tracks = layer.tracks || {};
    for (var p in tracks) tracks[p].forEach(function (k) { set[k.frame] = true; });
    return Object.keys(set).map(Number).sort(function (a, b) { return a - b; });
  }

  /**
   * Muda o valor de uma propriedade a partir do editor: se a propriedade já
   * tem pista, grava keyframe no frame atual; senão muda o valor base.
   */
  function setProp(layer, prop, frame, value) {
    if (layer.tracks && layer.tracks[prop] && layer.tracks[prop].length) setKeyframe(layer, prop, frame, value);
    else layer.props[prop] = value;
  }

  /** Campos editáveis pelo operador = camadas com chave. */
  function fieldsOf(project) {
    var out = [];
    // pela ordem de leitura no ecrã: de cima para baixo, da esquerda para a direita
    var layers = (project.layers || []).slice().sort(function (a, b) {
      var ay = Math.round(((a.props && a.props.y) || 0) / 20), by = Math.round(((b.props && b.props.y) || 0) / 20);
      return ay - by || (((a.props && a.props.x) || 0) - ((b.props && b.props.x) || 0));
    });
    layers.forEach(function (l) {
      if (!l.key) return;
      if (out.some(function (f) { return f.key === l.key; })) return;
      out.push({
        key: l.key,
        label: l.label || l.name || l.key,
        type: l.type === 'image' ? 'image' : (l.props && String(l.props.text || '').indexOf('\n') >= 0 ? 'textarea' : 'text'),
        default: l.type === 'image' ? (l.props.src && l.props.src.indexOf('asset:') !== 0 ? l.props.src : '') : String(l.props.text == null ? '' : l.props.text)
      });
    });
    return out;
  }

  /** Verifica e normaliza um projeto lido de disco. Lança erro com mensagem em português. */
  function normalize(p) {
    if (!p || typeof p !== 'object') throw new Error('Ficheiro inválido: não é um projeto KEYFILL PLAY.');
    if (p.format && p.format !== FORMAT) throw new Error('Formato desconhecido: ' + p.format);
    if (p.version && p.version > FORMAT_VERSION) throw new Error('Este projeto foi feito numa versão mais recente do KEYFILL PLAY. Atualiza a app.');
    var d = newProject();
    var out = merge(d, p);
    out.format = FORMAT;
    out.version = FORMAT_VERSION;
    ['width', 'height', 'fps', 'duration'].forEach(function (k) {
      var n = Number(out[k]);
      if (!isFinite(n) || n <= 0) throw new Error('Valor inválido em "' + k + '".');
      out[k] = Math.round(n);
    });
    out.layers = (out.layers || []).map(function (l) {
      if (!l.type || !STATIC[l.type]) throw new Error('Camada com tipo inválido: ' + l.type);
      var n = merge(newLayer(l.type, out), l);
      n.props = merge(newLayer(l.type, out).props, l.props || {});
      n.tracks = l.tracks || {};
      for (var k in n.tracks) n.tracks[k].sort(function (a, b) { return a.frame - b.frame; });
      return n;
    });
    out.actions = (out.actions || []).filter(function (a) { return a && isFinite(a.frame) && a.type; });
    out.assets = out.assets || {};
    return out;
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  return {
    FORMAT: FORMAT,
    FORMAT_VERSION: FORMAT_VERSION,
    ANIMATABLE: ANIMATABLE,
    STATIC: STATIC,
    PROP_META: PROP_META,
    FONTS: FONTS,
    uid: uid,
    newProject: newProject,
    newLayer: newLayer,
    isAnimatable: isAnimatable,
    setKeyframe: setKeyframe,
    removeKeyframe: removeKeyframe,
    hasKeyframeAt: hasKeyframeAt,
    keyframeFrames: keyframeFrames,
    setProp: setProp,
    fieldsOf: fieldsOf,
    normalize: normalize,
    clone: clone
  };
});
