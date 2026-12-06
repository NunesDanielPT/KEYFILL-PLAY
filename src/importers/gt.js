/*
 * Importar títulos do vMix GT Designer (.gtzip / .gtxml) para um projeto KEYFILL PLAY.
 *
 * O .gtzip é um ZIP com:
 *   document.xml   a composição (camadas, textos, imagens, formas, animações), normalmente em UTF-16
 *   resources.xml  tabela "caminho da imagem" -> nome da entrada no ZIP
 *   {guid}         as imagens (sem extensão)
 *
 * Importa: camadas aninhadas (posição e escala), TextBlock/Ticker, Image, Rectangle, Ellipse
 * (cor, gradiente linear, contorno, preenchimento com imagem), opacidade, visibilidade, rotação,
 * e as animações dos storyboards TransitionIn / TransitionOut (Fade, Fly, Bounce, Scroll, Reveal,
 * Expand, Zoom, ZoomFade, Rotate) convertidas em keyframes.
 * As camadas com nome próprio (ex.: NOME, CARGO) passam a campos do operador.
 *
 * Não importa (fica no relatório): storyboards DataChange/Page/Continuous, sequências de imagens,
 * máscaras, recortes, sombras/brilho, ticker em movimento. Os "wipes" (Reveal/Expand) são
 * aproximados com escala a partir da borda.
 *
 * Mesma lógica do importador do BROADSport. Formato documentado pelo projeto GT Plus
 * (github.com/Coow/GT-Plus, GTZIP-Format.md).
 */
(function (root, factory) {
  var isNode = typeof module === 'object' && module.exports;
  var api = factory(isNode ? require('../core/project') : root.KeyfillProject, isNode ? require('fflate') : root.fflate);
  if (isNode) module.exports = api;
  if (typeof window !== 'undefined') window.KeyfillImportGT = api;
})(this, function (P, fflate) {
  'use strict';

  var DEFAULT_NAME = /^(TextBlock|Image|Rectangle|Ellipse|Ticker|Layer)\d*$/i;
  var WEIGHTS = { thin: 100, extralight: 200, light: 300, book: 350, semilight: 350, regular: 400, normal: 400, medium: 500,
    demibold: 600, semibold: 600, bold: 700, extrabold: 800, black: 900, extrablack: 900 };
  var EASE = { Linear: 'linear', CubicEasingIn: 'out', CubicEasingOut: 'in', CubicEasingInOut: 'inout', BounceIn: 'back', BounceOut: 'back' };
  var CURVE = { linear: 'linear', out: [0.33, 1, 0.68, 1], in: [0.32, 0, 0.67, 0], inout: [0.65, 0, 0.35, 1], back: 'easeOutBack' };
  var REVERSED = { linear: 'linear', out: 'in', in: 'out', inout: 'inout', back: 'in' };
  var ANCHOR = { TopLeft: [0, 0], TopCenter: [0.5, 0], TopRight: [1, 0], MiddleLeft: [0, 0.5], MiddleCenter: [0.5, 0.5],
    MiddleRight: [1, 0.5], BottomLeft: [0, 1], BottomCenter: [0.5, 1], BottomRight: [1, 1] };

  /* ---------------- utilitários ---------------- */

  function decodeXml(bytes) {
    if (typeof bytes === 'string') return bytes.replace(/^\s*<\?xml[^>]*\?>/, '');
    var u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    var enc = 'utf-8', start = 0;
    if (u[0] === 0xff && u[1] === 0xfe) { enc = 'utf-16le'; start = 2; }
    else if (u[0] === 0xfe && u[1] === 0xff) { enc = 'utf-16be'; start = 2; }
    else if (u.length > 1 && u[1] === 0) enc = 'utf-16le';
    else if (u[0] === 0xef && u[1] === 0xbb && u[2] === 0xbf) start = 3;
    var text = new TextDecoder(enc).decode(u.subarray(start));
    return text.replace(/^\s*<\?xml[^>]*\?>/, '');
  }

  function nums(v, n) {
    var parts = String(v || '').split(',').filter(function (x) { return x.trim() !== ''; }).map(Number);
    while (parts.length < (n || 2)) parts.push(0);
    return parts.slice(0, n || 2);
  }
  function bool(v, d) { return v == null ? d : String(v).trim().toLowerCase() === 'true'; }
  function attr(el, name, d) { var v = el.getAttribute(name); return v == null ? d : v; }
  function kids(el) { var out = []; for (var i = 0; i < el.childNodes.length; i++) if (el.childNodes[i].nodeType === 1) out.push(el.childNodes[i]); return out; }
  function child(el, tag) { return kids(el).filter(function (k) { return k.tagName === tag; })[0] || null; }
  function path(el, tags) { var cur = el; for (var i = 0; i < tags.length && cur; i++) cur = child(cur, tags[i]); return cur; }
  function prop(el, name) { var h = child(el, el.tagName + '.' + name); return h ? kids(h)[0] || null : null; }
  function all(el, tag) { return Array.prototype.slice.call(el.getElementsByTagName(tag)); }

  /** GT usa #AARRGGBB (WPF). Devolve uma cor CSS. */
  function gtColor(c) {
    if (!c) return '#ffffff';
    var h = String(c).replace('#', '');
    if (h.length === 8) {
      var a = parseInt(h.slice(0, 2), 16) / 255;
      var r = parseInt(h.slice(2, 4), 16), g = parseInt(h.slice(4, 6), 16), b = parseInt(h.slice(6, 8), 16);
      return a >= 1 ? '#' + h.slice(2).toLowerCase() : 'rgba(' + r + ',' + g + ',' + b + ',' + (Math.round(a * 1000) / 1000) + ')';
    }
    if (h.length === 6) return '#' + h.toLowerCase();
    return c;
  }

  function sniffMime(u) {
    if (u[0] === 0x89 && u[1] === 0x50) return 'image/png';
    if (u[0] === 0xff && u[1] === 0xd8) return 'image/jpeg';
    if (u[0] === 0x47 && u[1] === 0x49) return 'image/gif';
    if (u[0] === 0x52 && u[1] === 0x49 && u[8] === 0x57) return 'image/webp';
    if (u[0] === 0x3c) return 'image/svg+xml';
    if (u[0] === 0x42 && u[1] === 0x4d) return 'image/bmp';
    return 'image/png';
  }

  function toBase64(u) {
    if (typeof Buffer !== 'undefined') return Buffer.from(u).toString('base64');
    var s = '';
    for (var i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }

  function slugKey(name) {
    return String(name).trim().replace(/\s+/g, '_').replace(/[<>"'&]/g, '');
  }

  /* ---------------- importação ---------------- */

  /**
   * @param {Uint8Array|ArrayBuffer|string} input  bytes do .gtzip / .gtxml (ou o XML em texto)
   * @param {object} opts { name, fps, DOMParser }
   * @returns {{ project, fields: string[], skipped: string[] }}
   */
  function importGt(input, opts) {
    opts = opts || {};
    var Parser = opts.DOMParser || (typeof DOMParser !== 'undefined' ? DOMParser : null);
    if (!Parser) throw new Error('Falta DOMParser para ler o XML.');
    var files = null, docText;
    var bytes = typeof input === 'string' ? null : (input instanceof Uint8Array ? input : new Uint8Array(input));
    if (bytes && bytes[0] === 0x50 && bytes[1] === 0x4b) {
      files = fflate.unzipSync(bytes);
      if (!files['document.xml']) throw new Error('Este ficheiro não é um título do GT Designer (falta o document.xml).');
      docText = decodeXml(files['document.xml']);
    } else {
      docText = decodeXml(bytes || input);
      if (!/<Composition[\s>]/.test(docText)) throw new Error('Este ficheiro não parece um título do GT Designer.');
    }
    var parser = new Parser();
    var doc = parser.parseFromString(docText, 'text/xml');
    var rootEl = doc.documentElement;
    if (!rootEl || rootEl.tagName !== 'Composition' || doc.getElementsByTagName('parsererror').length) throw new Error('O XML do título está danificado.');

    var fps = opts.fps || 50;
    var project = P.newProject({ name: opts.name || 'titulo-gt', fps: fps });
    project.width = Math.round(Number(attr(rootEl, 'Width', 1920))) || 1920;
    project.height = Math.round(Number(attr(rootEl, 'Height', 1080))) || 1080;
    var report = { project: project, fields: [], skipped: [] };

    // recursos (imagens)
    var res = {};
    if (files && files['resources.xml']) {
      var rdoc = parser.parseFromString(decodeXml(files['resources.xml']), 'text/xml');
      all(rdoc, 'resource').forEach(function (r) {
        var src = all(r, 'source')[0];
        if (src && src.getAttribute('guid')) res[String(r.getAttribute('filename') || '').replace(/\//g, '\\').toLowerCase()] = src.getAttribute('guid');
      });
    }
    var assetIds = {};
    function image(logical) {
      var key = String(logical || '').replace(/\//g, '\\').toLowerCase();
      if (assetIds[key]) return 'asset:' + assetIds[key];
      var entry = res[key];
      if (!files || !entry || !files[entry]) return '';
      var u = files[entry];
      var id = P.uid('gt');
      project.assets[id] = 'data:' + sniffMime(u) + ';base64,' + toBase64(u);
      assetIds[key] = id;
      return 'asset:' + id;
    }

    function brush(b) {
      if (!b) return null;
      var stops = all(b, 'GradientStop').map(function (s) { return [Number(attr(s, 'Position', 0)), gtColor(attr(s, 'Color', '#FFFFFFFF'))]; })
        .sort(function (a, c) { return a[0] - c[0]; });
      var kind = attr(b, 'Type', 'Solid');
      var out = { color: gtColor(attr(b, 'Color', '#FFFFFFFF')), type: kind };
      if ((kind === 'LinearGradient' || kind === 'RadialGradient') && stops.length >= 2) {
        out.stops = stops;
        var s = nums(attr(b, 'StartPoint', '0.5,0')), e = nums(attr(b, 'EndPoint', '0.5,1'));
        var css = stops.map(function (st) { return st[1] + ' ' + Math.round(st[0] * 100) + '%'; }).join(', ');
        out.css = kind === 'RadialGradient' ? 'radial-gradient(circle, ' + css + ')'
          : 'linear-gradient(' + Math.round(Math.atan2(e[0] - s[0], -(e[1] - s[1])) * 180 / Math.PI) + 'deg, ' + css + ')';
      }
      if (kind === 'Bitmap') {
        var bmp = all(b, 'Bitmap')[0];
        if (bmp) out.bitmap = image(bmp.getAttribute('Source'));
      }
      return out;
    }

    var made = []; // em ordem de desenho (fundo -> topo)
    var byObject = {};

    function walk(comp, off, scale, opacity, visible, groups) {
      kids(comp).forEach(function (el) {
        var tag = el.tagName;
        if (tag === 'Storyboard' || tag.indexOf('.') >= 0) return;
        var name = attr(el, 'Name', tag);
        var d = nums(el.getAttribute('Dimensions')), loc = nums(el.getAttribute('Location'));
        var w = d[0], h = d[1];
        var an = ANCHOR[attr(el, 'Anchor', 'TopLeft')] || [0, 0];
        var x = loc[0] - an[0] * w, y = loc[1] - an[1] * h;
        var ax = off[0] + x * scale[0], ay = off[1] + y * scale[1];
        var aw = w * scale[0], ah = h * scale[1];
        var op = opacity * Number(attr(el, 'Opacity', 1));
        var vis = visible && bool(el.getAttribute('Visible'), true);
        if (tag === 'Layer') {
          var inner = path(el, ['Layer.Composition', 'Composition']);
          if (!inner) return;
          var cw = Number(attr(inner, 'Width', w || 1)) || 1, ch = Number(attr(inner, 'Height', h || 1)) || 1;
          walk(inner, [ax, ay], [w ? aw / cw : scale[0], h ? ah / ch : scale[1]], op, vis, groups.concat([name]));
          return;
        }
        var layer = element(el, tag, name, ax, ay, aw, ah, Math.min(scale[0], scale[1]));
        if (!layer) { report.skipped.push(tag + ' "' + name + '"'); return; }
        layer.props.opacity = Math.round(op * 1000) / 1000;
        layer.visible = vis;
        var tr = path(el, [tag + '.Transform', 'Transform']);
        if (tr) layer.props.rotation = Math.round(nums(tr.getAttribute('Rotate'), 3)[2] * 180 / Math.PI * 100) / 100;
        made.push(layer);
        [name].concat(groups).forEach(function (k) { (byObject[k] = byObject[k] || []).push(layer); });
      });
    }

    function base(type, name, x, y, w, h, over) {
      return P.newLayer(type, project, {
        name: name, props: Object.assign(P.newLayer(type, project).props, { x: Math.round(x), y: Math.round(y), width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }, over || {})
      });
    }

    function element(el, tag, name, x, y, w, h, k) {
      var exposed = !DEFAULT_NAME.test(name) && (el.getAttribute('DataFlags') || '').indexOf('Hidden') < 0;
      if (tag === 'TextBlock' || tag === 'Ticker') {
        var srcEl = tag === 'Ticker' ? path(el, ['Ticker.Template', 'TextBlock']) : el;
        var text = String((srcEl && srcEl.getAttribute('Text')) || el.getAttribute('Text') || '').replace(/\r\n|\n/g, ' ');
        var fill = brush(prop(el, 'Fill'));
        var color = fill ? (fill.stops ? fill.stops[0][1] : fill.color) : '#ffffff';
        var fw = WEIGHTS[String(el.getAttribute('FontWeight') || 'Regular').toLowerCase()] || 400;
        var ly = base('text', name, x, y, w, h, {
          text: text, color: color,
          fontFamily: (el.getAttribute('FontFamily') ? el.getAttribute('FontFamily') + ', ' : '') + 'Arial, sans-serif',
          fontSize: Math.round(Number(attr(el, 'FontSize', 40)) * k * 10) / 10,
          fontWeight: String(Math.min(900, Math.round(fw / 100) * 100)),
          italic: String(el.getAttribute('FontStyle') || '').toLowerCase() === 'italic',
          align: String(attr(el, 'TextAlign', 'Left')).toLowerCase(),
          valign: { Top: 'top', Bottom: 'bottom' }[attr(el, 'VerticalAlign', 'Top')] || 'center',
          uppercase: String(el.getAttribute('TextEffect') || '').indexOf('Uppercase') >= 0,
          autoFit: true, lineHeight: 1.1, padding: 0
        });
        var auto = attr(el, 'AutoSize', 'Fixed');
        if (auto === 'Width' || auto === 'WidthAndHeight') {
          ly.props.autoFit = false;
          ly.props.align = 'left';
          ly.props.width = Math.max(ly.props.width, project.width - ly.props.x);
        }
        if (tag === 'Ticker') report.skipped.push('movimento do ticker "' + name + '" (fica texto fixo)');
        if (exposed) { ly.key = slugKey(name); ly.label = name; }
        return ly;
      }
      if (tag === 'Image') {
        var bmp = path(el, ['Image.Bitmap', 'Bitmap']);
        var src = bmp ? image(bmp.getAttribute('Source')) : '';
        var img = base('image', name, x, y, w, h, { src: src, fit: attr(el, 'SizeMode', 'Centered') === 'Stretch' ? 'fill' : 'contain' });
        if (exposed) { img.key = slugKey(name); img.label = name; }
        if (!src && files) report.skipped.push('imagem em falta em "' + name + '"');
        return img;
      }
      if (tag === 'Rectangle' || tag === 'Ellipse') {
        var f = brush(prop(el, 'Fill'));
        if (f && f.bitmap) return base('image', name, x, y, w, h, { src: f.bitmap, fit: 'fill' });
        var st = brush(prop(el, 'Stroke'));
        var sw = Number(attr(el, 'StrokeThickness', 0)) * k;
        var shape = base(tag === 'Ellipse' ? 'ellipse' : 'rect', name, x, y, w, h, {
          fill: f ? (f.css || f.color) : 'transparent',
          strokeWidth: sw > 0 ? Math.round(sw * 10) / 10 : 0,
          stroke: sw > 0 && st ? st.color : '#ffffff',
          radius: 0
        });
        return shape;
      }
      return null;
    }

    walk(rootEl, [0, 0], [1, 1], 1, true, []);

    /* ---------------- animações ---------------- */

    function effectOf(a) {
      var kind = a.tagName;
      var dir = attr(a, 'Direction', kind === 'Scroll' ? 'Bottom' : 'Left');
      var sides = ['left', 'right', 'top', 'bottom'].filter(function (s) { return dir.toLowerCase().indexOf(s) >= 0; });
      if (kind === 'Fade') return ['fade'];
      if (kind === 'Fly' || kind === 'Bounce' || kind === 'Scroll') {
        if (kind === 'Scroll') { var opp = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' }; sides = sides.map(function (s) { return opp[s]; }); }
        return sides.map(function (s) { return 'fly_' + s; });
      }
      if (kind === 'Reveal' || kind === 'Expand') {
        if (dir === 'Center' || (dir === 'None' && kind === 'Expand')) {
          var axis = attr(a, 'CenterAxis', 'Both');
          return [{ X: 'wipe_cx', Y: 'wipe_cy' }[axis] || 'wipe_c'];
        }
        return (sides.length ? sides : ['left']).map(function (s) { return { left: 'wipe_l', right: 'wipe_r', top: 'wipe_t', bottom: 'wipe_b' }[s]; });
      }
      if (kind === 'Zoom') return ['scale'];
      if (kind === 'ZoomFade') return ['scale_half', 'fade'];
      if (kind === 'Rotate') return ['rotate', 'fade'];
      return null;
    }

    function collect(sb) {
      var out = new Map();
      var anims = sb ? child(sb, 'Storyboard.Animations') : null;
      (anims ? kids(anims) : []).forEach(function (a) {
        if (a.tagName === 'None') return;
        var eff = effectOf(a);
        if (!eff) { report.skipped.push('animação ' + a.tagName + ' em "' + a.getAttribute('Object') + '"'); return; }
        if (bool(a.getAttribute('Reverse'), false)) { report.skipped.push('saída automática (Reverse) em "' + a.getAttribute('Object') + '"'); return; }
        var info = { effects: eff, delay: Number(attr(a, 'Delay', 0)), duration: Number(attr(a, 'Duration', 1)),
          ease: a.tagName === 'Bounce' ? 'back' : (EASE[attr(a, 'Interpolation', 'Linear')] || 'linear') };
        (byObject[a.getAttribute('Object')] || []).forEach(function (ly) {
          if (!out.has(ly)) out.set(ly, []);
          out.get(ly).push(info);
        });
      });
      return out;
    }

    var sbs = kids(rootEl).filter(function (k) { return k.tagName === 'Storyboard'; });
    var sbIn = sbs.filter(function (s) { return attr(s, 'Type', 'TransitionIn') === 'TransitionIn'; })[0] || null;
    var sbOut = sbs.filter(function (s) { return s.getAttribute('Type') === 'TransitionOut'; })[0] || null;
    sbs.forEach(function (s) { if (s !== sbIn && s !== sbOut) report.skipped.push('storyboard ' + s.getAttribute('Type')); });

    var F = function (sec) { return Math.round(sec * fps); };
    var ins = collect(sbIn);
    var outs = sbOut ? collect(sbOut) : null;
    if (!sbIn && !sbOut) made.forEach(function (ly) { ins.set(ly, [{ effects: ['fade'], delay: 0, duration: 0.3, ease: 'out' }]); });

    var inEnd = 0;
    ins.forEach(function (list) { list.forEach(function (a) { inEnd = Math.max(inEnd, F(a.delay + a.duration)); }); });
    var outro = Math.max(1, inEnd);
    var outLen = 0;

    function fromState(ly, effects) {
      var p = ly.props, s = {};
      effects.forEach(function (e) {
        if (e === 'fade') s.opacity = 0;
        else if (e === 'fly_left') s.x = -p.width - 20;
        else if (e === 'fly_right') s.x = project.width + 20;
        else if (e === 'fly_top') s.y = -p.height - 20;
        else if (e === 'fly_bottom') s.y = project.height + 20;
        else if (e === 'wipe_l') { s.scaleX = 0; p.originX = 0; }
        else if (e === 'wipe_r') { s.scaleX = 0; p.originX = 1; }
        else if (e === 'wipe_t') { s.scaleY = 0; p.originY = 0; }
        else if (e === 'wipe_b') { s.scaleY = 0; p.originY = 1; }
        else if (e === 'wipe_cx') s.scaleX = 0;
        else if (e === 'wipe_cy') s.scaleY = 0;
        else if (e === 'wipe_c' || e === 'scale') { s.scaleX = 0; s.scaleY = 0; }
        else if (e === 'scale_half') { s.scaleX = 0.5; s.scaleY = 0.5; }
        else if (e === 'rotate') s.rotation = (p.rotation || 0) - 90;
      });
      return s;
    }

    function addMove(ly, from, f0, f1, ease, reverse) {
      f1 = Math.max(f0 + 1, f1);
      Object.keys(from).forEach(function (k) {
        var fin = ly.props[k] == null ? (k.indexOf('scale') === 0 ? 1 : 0) : ly.props[k];
        if (!reverse) {
          P.setKeyframe(ly, k, f0, from[k], CURVE[ease]);
          P.setKeyframe(ly, k, f1, fin, P.hasKeyframeAt(ly, k, f1) ? undefined : 'easeInOut');
        } else {
          P.setKeyframe(ly, k, f0, fin, CURVE[REVERSED[ease]]);
          P.setKeyframe(ly, k, f1, from[k]);
        }
      });
    }

    made.forEach(function (ly) {
      (ins.get(ly) || []).forEach(function (a) { addMove(ly, fromState(ly, a.effects), F(a.delay), F(a.delay + a.duration), a.ease, false); });
    });

    if (outs) {
      var tOut = 0;
      outs.forEach(function (list) { list.forEach(function (a) { tOut = Math.max(tOut, F(a.delay + a.duration)); }); });
      made.forEach(function (ly) {
        var list = outs.get(ly);
        if (list && list.length) list.forEach(function (a) { addMove(ly, fromState(ly, a.effects), outro + F(a.delay), outro + F(a.delay + a.duration), a.ease, true); });
        else ly._end = outro + tOut; // sem animação de saída: desaparece no fim da saída das outras
      });
      outLen = tOut;
    } else {
      // como no vMix: a saída é a entrada ao contrário
      made.forEach(function (ly) {
        var list = ins.get(ly) || [];
        if (!list.length) { ly._end = outro + inEnd; return; }
        list.forEach(function (a) {
          var start = outro + (inEnd - F(a.delay + a.duration));
          addMove(ly, fromState(ly, a.effects), start, start + F(a.duration), a.ease, true);
        });
      });
      outLen = inEnd;
    }

    project.duration = outro + Math.max(outLen, 1) + 2;
    project.actions = [{ frame: outro, type: 'outro' }];
    made.forEach(function (ly) {
      ly.end = ly._end != null ? Math.min(ly._end, project.duration - 1) : project.duration - 1;
      delete ly._end;
    });
    // KEYFILL: a primeira camada da lista fica por cima
    project.layers = made.reverse();
    report.fields = P.fieldsOf(project).map(function (f) { return f.key; });
    return report;
  }

  return { importGt: importGt, gtColor: gtColor, decodeXml: decodeXml };
});
