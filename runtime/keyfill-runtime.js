/*!
 * KEYFILL PLAY runtime
 * Motor de animação embutido em cada template exportado pelo KEYFILL PLAY.
 * Também é usado pelo editor para desenhar o canvas, por isso o que se vê no
 * editor é exatamente o que vai para o ar.
 *
 * Sem dependências. Funciona em CasparCG (HTML producer), SPX Graphics,
 * vMix (Web Browser input), OBS (Browser source) e em qualquer Chromium.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.KeyfillRuntime = api;
})(this, function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* Easing (curvas bézier cúbicas, como em CSS)                        */
  /* ------------------------------------------------------------------ */

  var EASES = {
    linear: [0, 0, 1, 1],
    ease: [0.25, 0.1, 0.25, 1],
    easeIn: [0.42, 0, 1, 1],
    easeOut: [0, 0, 0.58, 1],
    easeInOut: [0.42, 0, 0.58, 1],
    easeOutBack: [0.34, 1.56, 0.64, 1],
    easeInBack: [0.36, 0, 0.66, -0.56],
    easeOutExpo: [0.16, 1, 0.3, 1],
    easeInExpo: [0.7, 0, 0.84, 0],
    hold: 'hold'
  };

  function resolveEase(ease) {
    if (ease == null) return EASES.easeInOut;
    if (typeof ease === 'string') return EASES[ease] || EASES.easeInOut;
    if (Array.isArray(ease) && ease.length === 4) return ease;
    return EASES.easeInOut;
  }

  /** Avalia uma curva bézier cúbica (0,0)-(x1,y1)-(x2,y2)-(1,1) no ponto t ∈ [0,1] do eixo x. */
  function cubicBezier(x1, y1, x2, y2, t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    if (x1 === y1 && x2 === y2) return t; // linear
    var cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    var cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    function sx(s) { return ((ax * s + bx) * s + cx) * s; }
    function sy(s) { return ((ay * s + by) * s + cy) * s; }
    function dx(s) { return (3 * ax * s + 2 * bx) * s + cx; }
    // Newton-Raphson
    var s = t;
    for (var i = 0; i < 8; i++) {
      var err = sx(s) - t;
      if (Math.abs(err) < 1e-6) return sy(s);
      var d = dx(s);
      if (Math.abs(d) < 1e-6) break;
      s -= err / d;
    }
    // Bisseção (fallback)
    var lo = 0, hi = 1;
    s = t;
    for (var j = 0; j < 40; j++) {
      var v = sx(s);
      if (Math.abs(v - t) < 1e-6) break;
      if (v < t) lo = s; else hi = s;
      s = (lo + hi) / 2;
    }
    return sy(s);
  }

  /* ------------------------------------------------------------------ */
  /* Cores                                                               */
  /* ------------------------------------------------------------------ */

  function parseColor(c) {
    if (typeof c !== 'string') return null;
    c = c.trim();
    var m;
    if (c[0] === '#') {
      var h = c.slice(1);
      if (h.length === 3 || h.length === 4) h = h.split('').map(function (x) { return x + x; }).join('');
      if (h.length === 6) h += 'ff';
      if (h.length !== 8 || /[^0-9a-f]/i.test(h)) return null;
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), parseInt(h.slice(6, 8), 16) / 255];
    }
    if ((m = c.match(/^rgba?\(([^)]+)\)$/i))) {
      var p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
      if (p.length < 3) return null;
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    }
    if (c === 'transparent') return [0, 0, 0, 0];
    return null;
  }

  function colorToString(c) {
    return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + (Math.round(c[3] * 1000) / 1000) + ')';
  }

  /* ------------------------------------------------------------------ */
  /* Interpolação de valores                                             */
  /* ------------------------------------------------------------------ */

  function lerpValue(a, b, k) {
    if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * k;
    var ca = parseColor(a), cb = parseColor(b);
    if (ca && cb) {
      return colorToString([0, 1, 2, 3].map(function (i) { return ca[i] + (cb[i] - ca[i]) * k; }));
    }
    return k < 1 ? a : b; // texto, booleanos, etc.: muda no fim
  }

  /**
   * Valor de uma pista de keyframes num frame.
   * track = [{ frame, value, ease }] ordenado por frame; o ease de um keyframe
   * aplica-se ao troço entre ele e o seguinte.
   */
  function sampleTrack(track, frame) {
    if (!track || !track.length) return undefined;
    if (frame <= track[0].frame) return track[0].value;
    var last = track[track.length - 1];
    if (frame >= last.frame) return last.value;
    for (var i = 0; i < track.length - 1; i++) {
      var a = track[i], b = track[i + 1];
      if (frame >= a.frame && frame < b.frame) {
        var ease = resolveEase(a.ease);
        if (ease === 'hold') return a.value;
        var t = (frame - a.frame) / (b.frame - a.frame);
        var k = cubicBezier(ease[0], ease[1], ease[2], ease[3], t);
        return lerpValue(a.value, b.value, k);
      }
    }
    return last.value;
  }

  /** Propriedades finais de uma camada num frame (props base + pistas animadas). */
  function layerStateAt(layer, frame) {
    var out = {};
    var props = layer.props || {};
    for (var k in props) if (Object.prototype.hasOwnProperty.call(props, k)) out[k] = props[k];
    var tracks = layer.tracks || {};
    for (var t in tracks) {
      if (!Object.prototype.hasOwnProperty.call(tracks, t)) continue;
      var v = sampleTrack(tracks[t], frame);
      if (v !== undefined) out[t] = v;
    }
    return out;
  }

  function isLayerActive(layer, frame) {
    var start = layer.start || 0;
    var end = layer.end == null ? Infinity : layer.end;
    return layer.visible !== false && frame >= start && frame <= end;
  }

  /* ------------------------------------------------------------------ */
  /* Dados vindos do playout (CasparCG XML, JSON, SPX, objeto)          */
  /* ------------------------------------------------------------------ */

  function parseTemplateData(raw) {
    if (raw == null || raw === '') return {};
    if (typeof raw === 'object') return raw;
    var s = String(raw).trim();
    if (s[0] === '{' || s[0] === '[') {
      try { return JSON.parse(s); } catch (e) { return {}; }
    }
    if (s[0] === '<') {
      // CasparCG: <templateData><componentData id="f0"><data id="text" value="..."/></componentData></templateData>
      var out = {};
      var re = /<componentData[^>]*id="([^"]*)"[^>]*>([\s\S]*?)<\/componentData>/g, m;
      while ((m = re.exec(s))) {
        var v = m[2].match(/<data[^>]*value="([^"]*)"/);
        if (v) out[m[1]] = decodeXml(v[1]);
      }
      return out;
    }
    return {};
  }

  function decodeXml(s) {
    return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  }

  /* ------------------------------------------------------------------ */
  /* Composição (DOM + relógio)                                          */
  /* ------------------------------------------------------------------ */

  var TRANSFORM_KEYS = { x: 1, y: 1, rotation: 1, scaleX: 1, scaleY: 1 };

  function Composition(project, options) {
    options = options || {};
    this.project = project;
    this.fps = project.fps || 50;
    this.duration = project.duration || 150;
    this.activeFrame = 0;
    this.isPlaying = false;
    this.reverse = false;
    this.editor = !!options.editor; // no editor não correm ações nem código
    this.assets = project.assets || {};
    this.elements = {}; // id da camada -> { layer, node, content }
    this._raf = null;
    this._lastTime = 0;
    this._acc = 0;
    this._stopAt = null;
    this._onFrame = options.onFrame || null;
    this._onEnd = null;
    this.scrollClock = options.scrollClock || 'frame'; // 'live' no ar, 'frame' no editor
    this.scrollOffset = 0;
    this.root = options.container || null;
    if (this.root) this.mount(this.root);
  }

  Composition.prototype.mount = function (container) {
    var doc = container.ownerDocument;
    var p = this.project;
    var stage = doc.createElement('div');
    stage.className = 'kf-stage';
    stage.style.cssText = 'position:absolute;left:0;top:0;overflow:hidden;transform-origin:0 0;' +
      'width:' + p.width + 'px;height:' + p.height + 'px;' +
      'background:' + (p.background || 'transparent') + ';';
    container.appendChild(stage);
    this.stage = stage;
    this.build();
    this.render(this.activeFrame);
    if (this.scrollClock === 'live') this._scrollTicker();
  };

  /** (Re)cria os elementos DOM a partir das camadas. Chamar depois de mudar a estrutura. */
  Composition.prototype.build = function () {
    var doc = this.stage.ownerDocument;
    this.stage.innerHTML = '';
    this.elements = {};
    var layers = this.project.layers || [];
    // A primeira camada da lista fica por cima (como no After Effects).
    for (var i = layers.length - 1; i >= 0; i--) {
      var layer = layers[i];
      var node = doc.createElement('div');
      node.className = 'kf-layer kf-' + layer.type;
      node.setAttribute('data-layer', layer.id);
      if (layer.key) node.setAttribute('data-key', layer.key);
      node.style.cssText = 'position:absolute;left:0;top:0;box-sizing:border-box;will-change:transform,opacity;';
      var content = node;
      if (layer.type === 'text') {
        content = doc.createElement('div');
        content.className = 'kf-text';
        content.style.cssText = 'width:100%;height:100%;display:flex;white-space:pre-wrap;overflow:hidden;';
        node.appendChild(content);
      } else if (layer.type === 'image') {
        content = doc.createElement('img');
        content.draggable = false;
        content.style.cssText = 'width:100%;height:100%;display:block;pointer-events:none;';
        node.appendChild(content);
      }
      this.stage.appendChild(node);
      this.elements[layer.id] = { layer: layer, node: node, content: content, _text: null, _src: null, _font: null };
    }
  };

  Composition.prototype.resolveSrc = function (src) {
    if (!src) return '';
    if (src.indexOf('asset:') === 0) return this.assets[src.slice(6)] || '';
    return src;
  };

  Composition.prototype.renderLayer = function (el, frame) {
    var layer = el.layer, node = el.node;
    if (!isLayerActive(layer, frame)) { node.style.display = 'none'; el._t0 = null; return; }
    node.style.display = '';
    var s = layerStateAt(layer, frame);
    var w = num(s.width, 100), h = num(s.height, 100);
    node.style.width = w + 'px';
    node.style.height = h + 'px';
    node.style.transform = 'translate(' + num(s.x, 0) + 'px,' + num(s.y, 0) + 'px) rotate(' + num(s.rotation, 0) + 'deg) scale(' + num(s.scaleX, 1) + ',' + num(s.scaleY, 1) + ')';
    node.style.transformOrigin = (num(s.originX, 0.5) * 100) + '% ' + (num(s.originY, 0.5) * 100) + '%';
    node.style.opacity = String(num(s.opacity, 1));

    var filters = [];
    if (s.blur) filters.push('blur(' + s.blur + 'px)');
    if (s.shadowColor && (s.shadowBlur || s.shadowX || s.shadowY)) {
      filters.push('drop-shadow(' + num(s.shadowX, 0) + 'px ' + num(s.shadowY, 0) + 'px ' + num(s.shadowBlur, 0) + 'px ' + s.shadowColor + ')');
    }
    node.style.filter = filters.join(' ');
    node.style.borderRadius = layer.type === 'ellipse' ? '50%' : num(s.radius, 0) + 'px';
    node.style.border = s.strokeWidth ? s.strokeWidth + 'px solid ' + (s.stroke || '#ffffff') : '';
    node.style.overflow = s.clip ? 'hidden' : '';

    if (layer.type === 'rect' || layer.type === 'ellipse') {
      node.style.background = s.fill || 'transparent';
    } else if (layer.type === 'text') {
      node.style.background = s.fill || 'transparent';
      var c = el.content;
      var scrollMode = SCROLL_MODES[s.scroll] ? s.scroll : null;
      if (!scrollMode && el.scroll) {
        // a rolagem foi desligada: volta ao texto normal
        el.scroll = null;
        el._text = undefined;
        c.innerHTML = '';
        c.style.display = 'flex';
        c.style.position = '';
      }
      if (!scrollMode && el._text !== s.text) { c.textContent = s.text == null ? '' : String(s.text); el._text = s.text; el._fit = null; }
      c.style.color = s.color || '#ffffff';
      c.style.fontFamily = s.fontFamily || 'Inter, Arial, sans-serif';
      c.style.fontWeight = String(s.fontWeight || 700);
      c.style.fontStyle = s.italic ? 'italic' : 'normal';
      c.style.letterSpacing = num(s.letterSpacing, 0) + 'px';
      c.style.lineHeight = String(num(s.lineHeight, 1.15));
      c.style.textTransform = s.uppercase ? 'uppercase' : 'none';
      c.style.padding = num(s.padding, 0) + 'px';
      c.style.boxSizing = 'border-box';
      var align = s.align || 'left';
      c.style.justifyContent = align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start';
      c.style.textAlign = align;
      var va = s.valign || 'center';
      c.style.alignItems = va === 'top' ? 'flex-start' : va === 'bottom' ? 'flex-end' : 'center';
      var size = num(s.fontSize, 48);
      if (scrollMode) {
        c.style.fontSize = size + 'px';
        this.renderScroll(el, s, w, h, scrollMode, frame);
        return;
      }
      if (s.autoFit) {
        // Encolhe o texto até caber na largura da caixa (útil para nomes compridos).
        var key = el._text + '|' + size + '|' + w + '|' + h + '|' + c.style.fontFamily + '|' + c.style.fontWeight;
        if (el._fit && el._fit.key === key) size = el._fit.size;
        else {
          // medir com o texto encostado ao início: o que transborda para a esquerda/cima não conta no scroll
          var jc = c.style.justifyContent, ai = c.style.alignItems;
          c.style.justifyContent = 'flex-start';
          c.style.alignItems = 'flex-start';
          c.style.fontSize = size + 'px';
          var guard = 0;
          while (size > 6 && (c.scrollWidth > c.clientWidth + 1 || c.scrollHeight > c.clientHeight + 1) && guard++ < 200) {
            size -= 1;
            c.style.fontSize = size + 'px';
          }
          c.style.justifyContent = jc;
          c.style.alignItems = ai;
          el._fit = { key: key, size: size };
        }
      }
      c.style.fontSize = size + 'px';
    } else if (layer.type === 'image') {
      var src = this.resolveSrc(s.src);
      if (el._src !== src) { el.content.src = src; el._src = src; }
      el.content.style.objectFit = s.fit || 'contain';
      node.style.background = s.fill || 'transparent';
    }
  };

  /* --- Rolagem de texto (rodapés, créditos) ------------------------ */

  /** Segundos de rolagem: relógio real no ar (continua parado no Outro), frames no editor. */
  Composition.prototype.scrollTime = function (el, frame) {
    if (this.scrollClock === 'live') {
      var now = perfNow();
      if (el._t0 == null) el._t0 = now;
      return (now - el._t0) / 1000 + this.scrollOffset;
    }
    return Math.max(0, (frame - (el.layer.start || 0)) / this.fps) + this.scrollOffset;
  };

  Composition.prototype.renderScroll = function (el, s, w, h, mode, frame) {
    var c = el.content, doc = c.ownerDocument;
    var text = s.text == null ? '' : String(s.text);
    var horiz = mode === 'toLeft' || mode === 'toRight';
    if (!el.scroll || el.scroll.mode !== mode || el.scroll.text !== text) {
      c.innerHTML = '';
      el.scroll = { mode: mode, text: text, spans: [], size: 0, key: '' };
      el._text = undefined;
      el._fit = null;
    }
    c.style.display = 'block';
    c.style.position = 'relative';
    var sc = el.scroll;
    var pad = num(s.padding, 0);
    var innerW = Math.max(1, w - pad * 2), innerH = Math.max(1, h - pad * 2);
    var self = this;
    var make = function () {
      var d = doc.createElement('div');
      d.textContent = text;
      d.style.position = 'absolute';
      d.style.left = '0';
      d.style.top = horiz ? '50%' : '0';
      d.style.whiteSpace = horiz ? 'pre' : 'pre-wrap';
      d.style.width = horiz ? 'auto' : innerW + 'px';
      d.style.textAlign = s.align || 'left';
      d.style.willChange = 'transform';
      c.appendChild(d);
      sc.spans.push(d);
      return d;
    };
    if (!sc.spans.length) make();
    var key = [c.style.fontFamily, c.style.fontSize, c.style.fontWeight, c.style.letterSpacing, c.style.textTransform, c.style.fontStyle, innerW, innerH, s.align].join('|');
    if (sc.key !== key) {
      sc.spans.forEach(function (d) { d.style.width = horiz ? 'auto' : innerW + 'px'; d.style.textAlign = s.align || 'left'; });
      sc.size = horiz ? sc.spans[0].offsetWidth : sc.spans[0].offsetHeight;
      sc.key = key;
    }
    var L = horiz ? innerW : innerH;
    var t = self.scrollTime(el, frame);
    var list = scrollPositions(mode, L, sc.size, num(s.scrollGap, 80), num(s.scrollSpeed, 120) * t);
    while (sc.spans.length < list.length) make();
    sc.spans.forEach(function (d, i) {
      if (i >= list.length) { d.style.display = 'none'; return; }
      d.style.display = '';
      d.style.transform = horiz ? 'translate(' + list[i] + 'px,-50%)' : 'translate(0,' + list[i] + 'px)';
    });
  };

  /** Mantém a rolagem a andar enquanto o grafismo está no ar (mesmo parado no Outro). */
  Composition.prototype._scrollTicker = function () {
    if (this._scrollRaf || typeof requestAnimationFrame === 'undefined') return;
    var self = this;
    var tick = function () {
      self._scrollRaf = requestAnimationFrame(tick);
      if (self.isPlaying) return; // a reprodução já redesenha tudo
      for (var id in self.elements) {
        var el = self.elements[id];
        if (el.scroll && el.node.style.display !== 'none') self.renderLayer(el, self.activeFrame);
      }
    };
    this._scrollRaf = requestAnimationFrame(tick);
  };

  Composition.prototype.render = function (frame) {
    if (frame == null) frame = this.activeFrame;
    for (var id in this.elements) {
      if (Object.prototype.hasOwnProperty.call(this.elements, id)) this.renderLayer(this.elements[id], frame);
    }
    if (this._onFrame) this._onFrame(frame);
  };

  /** Ajusta o palco ao tamanho da janela (mantém proporção). */
  Composition.prototype.fitTo = function (width, height) {
    if (!this.stage) return 1;
    var sc = Math.min(width / this.project.width, height / this.project.height);
    var ox = (width - this.project.width * sc) / 2, oy = (height - this.project.height * sc) / 2;
    this.stage.style.transform = 'translate(' + ox + 'px,' + oy + 'px) scale(' + sc + ')';
    this.scale = sc;
    return sc;
  };

  Composition.prototype.findByKey = function (key) {
    for (var id in this.elements) {
      var el = this.elements[id];
      if (el.layer.key === key) return new ElementHandle(this, el);
    }
    return null;
  };

  Composition.prototype.findById = function (id) {
    var el = this.elements[id];
    return el ? new ElementHandle(this, el) : null;
  };

  /* --- Reprodução --------------------------------------------------- */

  Composition.prototype.seek = function (frame) {
    this.activeFrame = clamp(Math.round(frame), 0, this.duration - 1);
    this.render(this.activeFrame);
  };

  Composition.prototype.play = function (opts) {
    opts = opts || {};
    this.reverse = !!opts.reverse;
    if (opts.from != null) this.activeFrame = clamp(opts.from, 0, this.duration - 1);
    if (this.isPlaying) return;
    this.isPlaying = true;
    this._lastTime = 0;
    this._acc = 0;
    var self = this;
    var raf = typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame : function (f) { return setTimeout(function () { f(Date.now()); }, 1000 / 60); };
    var tick = function (now) {
      if (!self.isPlaying) return;
      if (!self._lastTime) self._lastTime = now;
      self._acc += (now - self._lastTime) * self.fps / 1000;
      self._lastTime = now;
      while (self._acc >= 1 && self.isPlaying) {
        self._acc -= 1;
        self._step();
      }
      if (self.isPlaying) self._raf = raf(tick);
    };
    this._raf = raf(tick);
  };

  Composition.prototype._step = function () {
    var next = this.activeFrame + (this.reverse ? -1 : 1);
    if (next < 0 || next >= this.duration) {
      this.pause();
      if (this._onEnd) { var f = this._onEnd; this._onEnd = null; f(); }
      return;
    }
    this.activeFrame = next;
    this.render(next);
    if (!this.editor && !this.reverse) this._runActions(next);
  };

  Composition.prototype.pause = function () {
    this.isPlaying = false;
    if (this._raf != null) {
      if (typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(this._raf);
      else clearTimeout(this._raf);
    }
    this._raf = null;
  };

  Composition.prototype.goToAndPlay = function (frame) { this.seek(frame); this.play(); };
  Composition.prototype.goToAndStop = function (frame) { this.pause(); this.seek(frame); };

  Composition.prototype.markers = function () {
    return (this.project.actions || []).slice().sort(function (a, b) { return a.frame - b.frame; });
  };

  Composition.prototype.outroFrame = function () {
    var m = this.markers().filter(function (a) { return a.type === 'outro'; })[0];
    return m ? m.frame : null;
  };

  Composition.prototype._runActions = function (frame) {
    var acts = this.project.actions || [];
    for (var i = 0; i < acts.length; i++) {
      var a = acts[i];
      if (a.frame !== frame) continue;
      if (a.type === 'pause') { this.pause(); this.holding = true; }
      else if (a.type === 'outro' && !this.stopping) { this.pause(); this.holding = true; }
      else if (a.type === 'loop') { this.activeFrame = num(a.to, 0) - 1; }
      else if (a.type === 'code' && a.code && this._kf) this._kf._runCode(a.code, this);
    }
  };

  /* ------------------------------------------------------------------ */
  /* Elemento (para usar no código das ações)                            */
  /* ------------------------------------------------------------------ */

  function ElementHandle(comp, el) { this.comp = comp; this.el = el; this.layer = el.layer; this.node = el.node; this.key = el.layer.key; }
  ElementHandle.prototype.setText = function (text) {
    this.layer.props = this.layer.props || {};
    this.layer.props.text = text;
    if (this.layer.tracks) delete this.layer.tracks.text;
    this.comp.renderLayer(this.el, this.comp.activeFrame);
  };
  ElementHandle.prototype.setImage = function (src) {
    this.layer.props = this.layer.props || {};
    this.layer.props.src = src;
    if (this.layer.tracks) delete this.layer.tracks.src;
    this.comp.renderLayer(this.el, this.comp.activeFrame);
  };
  ElementHandle.prototype.set = function (prop, value) {
    this.layer.props = this.layer.props || {};
    this.layer.props[prop] = value;
    if (this.layer.tracks) delete this.layer.tracks[prop];
    this.comp.renderLayer(this.el, this.comp.activeFrame);
  };
  ElementHandle.prototype.show = function () { this.layer.visible = true; this.comp.renderLayer(this.el, this.comp.activeFrame); };
  ElementHandle.prototype.hide = function () { this.layer.visible = false; this.comp.renderLayer(this.el, this.comp.activeFrame); };

  /* ------------------------------------------------------------------ */
  /* Controlador do template: comandos do playout + middlewares         */
  /* ------------------------------------------------------------------ */

  function Template(project, container) {
    this.project = project;
    this.data = {};
    this.comp = new Composition(project, { container: container, scrollClock: 'live' });
    this.comp._kf = this;
    this._mw = { play: [], next: [], stop: [], update: [] };
    this.state = 'idle'; // idle | in | hold | out
  }

  Template.prototype.onPlay = function (fn) { this._mw.play.push(fn); return this; };
  Template.prototype.onNext = function (fn) { this._mw.next.push(fn); return this; };
  Template.prototype.onStop = function (fn) { this._mw.stop.push(fn); return this; };
  /** onUpdate(fn) para todos os campos, ou onUpdate('_chave', fn) só para um. fn(key, value, next) */
  Template.prototype.onUpdate = function (key, fn) {
    if (typeof key === 'function') { fn = key; key = null; }
    this._mw.update.push({ key: key, fn: fn });
    return this;
  };

  function chain(list, last, args) {
    var i = list.length;
    var run = function (idx) {
      if (idx < 0) return last();
      list[idx].apply(null, args.concat([function () { run(idx - 1); }]));
    };
    // os middlewares mais recentes correm primeiro e decidem se chamam next()
    run(i - 1);
  }

  Template.prototype.play = function () {
    var self = this, c = this.comp;
    chain(this._mw.play, function () {
      c.stopping = false;
      c.holding = false;
      self.state = 'in';
      for (var id in c.elements) c.elements[id]._t0 = null; // a rolagem começa da borda
      c.goToAndPlay(0);
    }, []);
  };

  Template.prototype.next = function () {
    var self = this, c = this.comp;
    chain(this._mw.next, function () {
      if (!c.holding) return;
      var out = c.outroFrame();
      if (out != null && c.activeFrame >= out) return self.stop(); // no outro, next = stop
      c.holding = false;
      self.state = 'in';
      c.seek(c.activeFrame + 1);
      c.play();
    }, []);
  };

  Template.prototype.stop = function () {
    var self = this, c = this.comp;
    chain(this._mw.stop, function () {
      self.state = 'out';
      c.stopping = true;
      c.holding = false;
      var out = c.outroFrame();
      c._onEnd = function () { self.state = 'idle'; };
      if (out != null && c.activeFrame <= out) c.goToAndPlay(out);
      else if (out == null) c.play({ reverse: true }); // sem outro marcado: anima ao contrário
      else c.play();
    }, []);
  };

  /** Frame onde o grafismo fica parado no ar (Outro, ou a primeira Pausa, ou o último frame). */
  Composition.prototype.holdFrame = function () {
    var out = this.outroFrame();
    if (out != null) return out;
    var p = this.markers().filter(function (a) { return a.type === 'pause'; })[0];
    return p ? p.frame : this.duration - 1;
  };

  /** Põe o grafismo já no ar, sem animar a entrada (usado ao ligar uma saída a meio). */
  Template.prototype.show = function () {
    var c = this.comp;
    c.stopping = false;
    c.pause();
    c.seek(c.holdFrame());
    c.holding = true;
    this.state = 'in';
    if (c.stage) c.stage.style.visibility = '';
  };

  /** Tira o grafismo do ar sem animar. */
  Template.prototype.clear = function () {
    var c = this.comp;
    c.pause();
    c.holding = false;
    c.stopping = false;
    this.state = 'idle';
    if (c.stage) c.stage.style.visibility = 'hidden';
  };

  Template.prototype.update = function (raw) {
    var data = parseTemplateData(raw);
    var self = this, c = this.comp;
    for (var key in data) {
      if (!Object.prototype.hasOwnProperty.call(data, key)) continue;
      (function (key, value) {
        self.data[key] = value;
        var list = self._mw.update.filter(function (m) { return m.key == null || m.key === key; }).map(function (m) { return m.fn; });
        chain(list, function () {
          var el = c.findByKey(key);
          if (!el) return;
          if (el.layer.type === 'image') el.setImage(value);
          else if (el.layer.type === 'text') el.setText(value);
        }, [key, value]);
      })(key, data[key]);
    }
  };

  Template.prototype._runCode = function (code, comp) {
    try {
      // `this` = composição; `kf` = template; `data` = últimos dados recebidos
      var fn = new Function('kf', 'data', code);
      fn.call(comp, this, this.data);
    } catch (e) {
      if (typeof console !== 'undefined') console.error('[KEYFILL PLAY] erro no código da ação:', e);
    }
  };

  /** Liga o template à página: funções globais esperadas pelo CasparCG, SPX, etc. */
  Template.prototype.expose = function (win) {
    var self = this;
    win.kf = this;
    win.play = function () { self.play(); };
    win.next = function () { self.next(); };
    win.stop = function () { self.stop(); };
    win.update = function (d) { self.update(d); };
    win.remove = function () { self.clear(); };
    win.show = function () { self.show(); };
    // SPX Graphics
    win.runTemplateUpdate = function () { };
    // OBS / browser: ?autoplay=1&_nome=Daniel
    try {
      var q = new URLSearchParams(win.location.search);
      var init = {};
      q.forEach(function (v, k) { if (k !== 'autoplay' && k !== 'fit' && k !== 'frame' && k !== 'hold' && k !== 'scrollt') init[k] = v; });
      if (q.get('scrollt') != null) self.comp.scrollOffset = Number(q.get('scrollt')) || 0;
      if (q.get('frame') != null) self.comp.scrollClock = 'frame';
      if (Object.keys(init).length) self.update(init);
      if (q.get('autoplay') === '1') setTimeout(function () { self.play(); }, 50);
      else if (q.get('hold') === '1') self.show();
      else if (q.get('frame') != null) { self.comp.stage.style.visibility = ''; self.comp.seek(Number(q.get('frame')) || 0); }
    } catch (e) { /* sem location */ }
  };

  /* ------------------------------------------------------------------ */

  var SCROLL_MODES = { toLeft: 1, toRight: 1, toUp: 1, toDown: 1 };

  /**
   * Posições (px) das cópias do texto numa rolagem contínua.
   * L = tamanho da caixa na direção da rolagem, size = tamanho do texto, gap = espaço entre
   * repetições, s = distância já percorrida. O texto entra pela borda e repete sem cortes.
   */
  function scrollPositions(mode, L, size, gap, s) {
    var P = size + Math.max(0, gap);
    if (!(P > 0) || !isFinite(s)) return [];
    var x = L - s;
    if (x < 0) { x = ((x % P) + P) % P; if (x > 0) x -= P; }
    var n = Math.ceil((L - x) / P) + 1;
    var out = [];
    for (var k = 0; k < n && k < 200; k++) {
      var pos = x + k * P;
      if (pos >= L) break;
      out.push(mode === 'toLeft' || mode === 'toUp' ? pos : L - pos - size);
    }
    return out;
  }

  function perfNow() { return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); }

  function num(v, d) { var n = typeof v === 'number' ? v : parseFloat(v); return isFinite(n) ? n : d; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  return {
    version: '0.5.0',
    EASES: EASES,
    cubicBezier: cubicBezier,
    parseColor: parseColor,
    lerpValue: lerpValue,
    sampleTrack: sampleTrack,
    layerStateAt: layerStateAt,
    isLayerActive: isLayerActive,
    parseTemplateData: parseTemplateData,
    scrollPositions: scrollPositions,
    SCROLL_MODES: SCROLL_MODES,
    Composition: Composition,
    Template: Template,
    TRANSFORM_KEYS: TRANSFORM_KEYS
  };
});
