/*
 * Importar um PSD do Photoshop: cada layer visível vira uma camada do KEYFILL PLAY.
 *
 * - Layers de texto passam a camadas de texto editáveis (letra, tamanho, cor, alinhamento)
 *   e a campos do operador (chave = nome da layer).
 * - As outras layers passam a imagens (PNG com transparência, recortadas à sua área).
 * - Uma layer de imagem cujo nome começa por "_" (ex.: "_logo") também fica campo do operador.
 * - Grupos escondidos e layers escondidas ficam de fora.
 * - Entrada por defeito: cada camada aparece com fade e um pequeno deslize, em cascata;
 *   saída em fade. Ajusta depois na timeline.
 *
 * Corre no editor (browser/Electron): usa a biblioteca ag-psd e canvas.
 * Mesmas convenções do importador de PSD do BROADSport.
 */
(function (root, factory) {
  var api = factory(root.KeyfillProject);
  if (typeof window !== 'undefined') window.KeyfillImportPSD = api;
})(this, function (P) {
  'use strict';

  function slugKey(name) {
    var s = String(name || '').trim().replace(/\s+/g, '_').replace(/[<>"'&{}]/g, '');
    if (!s) return '';
    return s[0] === '_' ? s : '_' + s;
  }

  function rgb(c) {
    if (!c) return '#ffffff';
    if (c.r != null) {
      var to = function (v) { var h = Math.max(0, Math.min(255, Math.round(v))).toString(16); return h.length < 2 ? '0' + h : h; };
      return '#' + to(c.r) + to(c.g) + to(c.b);
    }
    return '#ffffff';
  }

  /**
   * @param {ArrayBuffer} buf  bytes do .psd
   * @param {object} opts { name, fps, agPsd }
   */
  function importPsd(buf, opts) {
    opts = opts || {};
    var lib = opts.agPsd || (typeof agPsd !== 'undefined' ? agPsd : null);
    if (!lib) throw new Error('Falta a biblioteca ag-psd.');
    var psd;
    try {
      psd = lib.readPsd(buf, { skipThumbnail: true, skipCompositeImageData: true, useImageData: false });
    } catch (e) {
      throw new Error('Não consegui ler o PSD: ' + (e && e.message ? e.message : e));
    }
    var fps = opts.fps || 50;
    var project = P.newProject({ name: opts.name || 'psd', width: psd.width, height: psd.height, fps: fps });
    var report = { project: project, fields: [], skipped: [] };
    var made = []; // fundo -> topo

    function walk(list, opacity) {
      (list || []).forEach(function (l) {
        if (l.hidden) return;
        var op = opacity * (l.opacity == null ? 1 : l.opacity);
        if (l.children) { walk(l.children, op); return; }
        var left = l.left || 0, top = l.top || 0, right = l.right || 0, bottom = l.bottom || 0;
        if (right <= left || bottom <= top) { if (!l.text) return; }
        var name = l.name || 'Camada';
        var layer;
        if (l.text && l.text.text != null) {
          var st = l.text.style || {};
          var tr = l.text.transform || [1, 0, 0, 1, 0, 0];
          var scale = Math.abs(tr[3]) || 1;
          var size = (st.fontSize || 40) * scale;
          var font = st.font && st.font.name ? String(st.font.name) : '';
          var family = font.split('-')[0].replace(/([a-z])([A-Z])/g, '$1 $2');
          var bold = /bold|black|heavy/i.test(font);
          var just = (l.text.paragraphStyle && l.text.paragraphStyle.justification) || 'left';
          var align = /center/.test(just) ? 'center' : /right/.test(just) ? 'right' : 'left';
          var w = right - left, h = bottom - top;
          if (w <= 0) w = size * String(l.text.text).length * 0.6;
          if (h <= 0) h = size * 1.3;
          // a caixa do texto no PSD é justa ao texto: dar margem para textos maiores
          var pad = h * 0.25;
          var bw = align === 'left' ? Math.max(w * 1.6, w + 200) : w * 1.4;
          var bx = align === 'center' ? left - (bw - w) / 2 : align === 'right' ? right - bw : left;
          layer = P.newLayer('text', project, {
            name: name,
            props: Object.assign(P.newLayer('text', project).props, {
              x: Math.round(bx), y: Math.round(top - pad), width: Math.round(bw), height: Math.round(h + 2 * pad),
              text: String(l.text.text).replace(/\r/g, '\n').trim(),
              color: rgb(st.fillColor), fontSize: Math.round(size * 10) / 10,
              fontFamily: (family ? family + ', ' : '') + 'Arial, sans-serif',
              fontWeight: bold ? '700' : '400', align: align, valign: 'center', autoFit: true, lineHeight: 1.1, padding: 0
            })
          });
          layer.key = slugKey(name);
          layer.label = name;
        } else {
          if (!l.canvas) { report.skipped.push('layer sem imagem "' + name + '" (ajuste ou efeito)'); return; }
          var id = P.uid('psd');
          project.assets[id] = l.canvas.toDataURL('image/png');
          layer = P.newLayer('image', project, {
            name: name,
            props: Object.assign(P.newLayer('image', project).props, { x: left, y: top, width: right - left, height: bottom - top, src: 'asset:' + id, fit: 'fill' })
          });
          if (name.trim()[0] === '_') { layer.key = slugKey(name); layer.label = name.trim().slice(1); }
        }
        layer.props.opacity = Math.round(op * 1000) / 1000;
        if (l.blendMode && l.blendMode !== 'normal' && l.blendMode !== 'pass through') report.skipped.push('modo de mistura "' + l.blendMode + '" em "' + name + '"');
        made.push(layer);
      });
    }
    walk(psd.children, 1);
    if (!made.length) throw new Error('O PSD não tem layers visíveis.');

    // animação por defeito: entrada em cascata (fade + deslize), saída em fade
    var stagger = Math.max(1, Math.round(fps * 0.06)), dur = Math.round(fps * 0.35);
    made.forEach(function (ly, i) {
      var f0 = i * stagger, f1 = f0 + dur, fin = ly.props.opacity;
      P.setKeyframe(ly, 'opacity', f0, 0, 'easeOut');
      P.setKeyframe(ly, 'opacity', f1, fin, 'easeIn');
      P.setKeyframe(ly, 'x', f0, ly.props.x - 30, 'easeOutExpo');
      P.setKeyframe(ly, 'x', f1, ly.props.x);
    });
    var outro = (made.length - 1) * stagger + dur + 1;
    var outDur = Math.round(fps * 0.3);
    made.forEach(function (ly) {
      P.setKeyframe(ly, 'opacity', outro, ly.props.opacity, 'easeIn');
      P.setKeyframe(ly, 'opacity', outro + outDur, 0);
    });
    project.duration = outro + outDur + 2;
    project.actions = [{ frame: outro, type: 'outro' }];
    made.forEach(function (ly) { ly.end = project.duration - 1; });
    project.layers = made.reverse();
    report.fields = P.fieldsOf(project).map(function (f) { return f.key; });
    return report;
  }

  return { importPsd: importPsd };
});
