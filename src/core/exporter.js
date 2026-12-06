/*
 * Exportador: transforma um projeto num único ficheiro HTML autónomo
 * (runtime + dados + imagens embutidas).
 *
 * O mesmo ficheiro funciona em:
 *  - CasparCG (CG ADD ... / funções globais play, next, stop, update; GDD embutido)
 *  - SPX Graphics (SPXGCTemplateDefinition embutido)
 *  - vMix (Web Browser input) e OBS (Browser source): ?autoplay=1&_chave=valor
 */
(function (root, factory) {
  var api = factory(typeof module === 'object' && module.exports ? require('./project') : root.KeyfillProject);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.KeyfillExporter = api;
})(this, function (P) {
  'use strict';

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /** JSON seguro para meter dentro de <script> (evita fechar a tag). */
  function scriptJson(o, pretty) {
    return JSON.stringify(o, null, pretty ? 2 : 0)
      .replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  }

  /** Graphics Data Definition (usado pelo CasparCG Client e outros). */
  function buildGdd(project) {
    var props = {};
    P.fieldsOf(project).forEach(function (f) {
      props[f.key] = {
        type: 'string',
        label: f.label,
        default: f.default,
        gddType: f.type === 'textarea' ? 'multi-line' : f.type === 'image' ? 'file-path/image-path' : undefined
      };
      if (!props[f.key].gddType) delete props[f.key].gddType;
    });
    return { $schema: 'https://superflytv.github.io/GraphicsDataDefinition/gdd-meta-schema/v1/schema.json', title: project.name, type: 'object', properties: props };
  }

  /** Definição de template do SPX Graphics. */
  function buildSpx(project, opts) {
    opts = opts || {};
    var pauses = (project.actions || []).filter(function (a) { return a.type === 'pause'; }).length;
    return {
      description: project.name,
      playserver: opts.playserver || 'OVERLAY',
      playchannel: String(opts.playchannel || 1),
      playlayer: String(opts.playlayer || 7),
      webplayout: String(opts.webplayout || opts.playlayer || 7),
      out: 'manual',
      uicolor: String(opts.uicolor || 7),
      steps: String(pauses + 1),
      dataformat: 'json',
      DataFields: P.fieldsOf(project).map(function (f) {
        return { field: f.key, ftype: f.type === 'textarea' ? 'textarea' : 'textfield', title: f.label, value: f.default };
      })
    };
  }

  /**
   * Gera o HTML do template.
   * @param {object} project  projeto (normalizado)
   * @param {string} runtimeSource  conteúdo de runtime/keyfill-runtime.js
   * @param {object} [opts] { pretty, spx: {...} }
   */
  function buildTemplateHtml(project, runtimeSource, opts) {
    opts = opts || {};
    if (!runtimeSource) throw new Error('Falta o runtime para exportar.');
    var data = P.clone(project);
    var html = [];
    html.push('<!DOCTYPE html>');
    html.push('<html lang="pt"><head><meta charset="utf-8">');
    html.push('<meta name="generator" content="KEYFILL PLAY">');
    html.push('<meta name="viewport" content="width=' + project.width + ',height=' + project.height + '">');
    html.push('<title>' + escapeHtml(project.name) + '</title>');
    html.push('<style>html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:transparent}#kf-root{position:absolute;inset:0}</style>');
    html.push('<script name="graphics-data-definition" type="application/json+gdd">' + scriptJson(buildGdd(project), true) + '</script>');
    html.push('<script>window.SPXGCTemplateDefinition=' + scriptJson(buildSpx(project, opts.spx), true) + ';</script>');
    html.push('</head><body><div id="kf-root"></div>');
    html.push('<script>\n' + runtimeSource + '\n</script>');
    html.push('<script>window.KEYFILL_PROJECT=' + scriptJson(data, opts.pretty) + ';</script>');
    html.push('<script>\n' + bootScript() + '\n</script>');
    html.push('</body></html>');
    return html.join('\n');
  }

  function bootScript() {
    return [
      '(function(){',
      '  var root=document.getElementById("kf-root");',
      '  var t=new KeyfillRuntime.Template(window.KEYFILL_PROJECT, root);',
      '  function fit(){ t.comp.fitTo(window.innerWidth||KEYFILL_PROJECT.width, window.innerHeight||KEYFILL_PROJECT.height); }',
      '  window.addEventListener("resize", fit); fit();',
      '  t.comp.seek(0);',
      '  t.comp.stage.style.visibility="hidden";',
      '  t.onPlay(function(next){ t.comp.stage.style.visibility=""; next(); });',
      '  if (KEYFILL_PROJECT.script) t._runCode(KEYFILL_PROJECT.script, t.comp);',
      '  t.expose(window);',
      '})();'
    ].join('\n');
  }

  function safeFileName(name) {
    return String(name || 'grafismo').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().replace(/\s+/g, '-') || 'grafismo';
  }

  function stepCount(project) {
    return (project.actions || []).filter(function (a) { return a.type === 'pause'; }).length + 1;
  }

  /** JSON Schema dos campos (usado pelo OGraf). */
  function buildSchema(project) {
    var props = {};
    P.fieldsOf(project).forEach(function (f) {
      props[f.key] = { type: 'string', title: f.label, default: f.default };
      if (f.type === 'textarea') props[f.key]['gddType'] = 'multi-line';
    });
    return { type: 'object', properties: props };
  }

  /**
   * Pacote OGraf (EBU): manifesto <id>.ograf.json + graphic.mjs (Web Component).
   * @returns {Array<{name, data}>} ficheiros a escrever na pasta do grafismo
   */
  function buildOgraf(project, runtimeSource) {
    if (!runtimeSource) throw new Error('Falta o runtime para exportar.');
    var id = safeFileName(project.name).toLowerCase();
    var manifest = {
      $schema: 'https://ograf.ebu.io/v1/specification/json-schemas/graphics/schema.json',
      id: id,
      version: '1',
      name: project.name,
      description: 'Grafismo criado no KEYFILL PLAY (' + project.width + '×' + project.height + ', ' + project.fps + ' fps).',
      author: { name: 'KEYFILL PLAY', url: 'https://github.com/NunesDanielPT/KEYFILL-PLAY' },
      main: 'graphic.mjs',
      supportsRealTime: true,
      supportsNonRealTime: false,
      stepCount: stepCount(project),
      schema: buildSchema(project)
    };
    var mjs = [
      '// Grafismo exportado pelo KEYFILL PLAY no formato EBU OGraf v1.',
      '// O runtime do KEYFILL PLAY vai embutido; não precisa de mais ficheiros.',
      runtimeSource,
      'const PROJECT = ' + JSON.stringify(P.clone(project)) + ';',
      'const STEPS = ' + manifest.stepCount + ';',
      'const R = window.KeyfillRuntime;',
      '',
      'export default class KeyfillGraphic extends HTMLElement {',
      '  async load(params) {',
      '    this.style.cssText = "position:absolute;inset:0;display:block;overflow:hidden";',
      '    const root = document.createElement("div");',
      '    root.style.cssText = "position:absolute;inset:0";',
      '    this.appendChild(root);',
      '    this._tpl = new R.Template(JSON.parse(JSON.stringify(PROJECT)), root);',
      '    const fit = () => this._tpl.comp.fitTo(this.clientWidth || PROJECT.width, this.clientHeight || PROJECT.height);',
      '    fit();',
      '    if (typeof ResizeObserver !== "undefined") { this._ro = new ResizeObserver(fit); this._ro.observe(this); }',
      '    this._tpl.comp.seek(0);',
      '    this._tpl.comp.stage.style.visibility = "hidden";',
      '    this._tpl.onPlay((next) => { this._tpl.comp.stage.style.visibility = ""; next(); });',
      '    if (PROJECT.script) this._tpl._runCode(PROJECT.script, this._tpl.comp);',
      '    if (params && params.data) this._tpl.update(params.data);',
      '    this._step = undefined;',
      '    return { statusCode: 200 };',
      '  }',
      '  async dispose() {',
      '    if (this._ro) this._ro.disconnect();',
      '    if (this._tpl) this._tpl.comp.pause();',
      '    this.innerHTML = "";',
      '    return { statusCode: 200 };',
      '  }',
      '  async updateAction(params) {',
      '    this._tpl.update((params && params.data) || {});',
      '    return { statusCode: 200 };',
      '  }',
      '  async playAction(params) {',
      '    params = params || {};',
      '    const cur = this._step === undefined ? -1 : this._step;',
      '    const target = params.goto !== undefined && params.goto >= 0 ? params.goto : cur + (params.delta === undefined ? 1 : params.delta);',
      '    if (target >= STEPS) { await this.stopAction(params); return { statusCode: 200, currentStep: undefined }; }',
      '    if (this._step === undefined) {',
      '      if (params.skipAnimation) this._tpl.show(); else this._tpl.play();',
      '    } else if (target > this._step) {',
      '      this._tpl.next();',
      '    }',
      '    this._step = Math.max(0, target);',
      '    return { statusCode: 200, currentStep: this._step };',
      '  }',
      '  async stopAction(params) {',
      '    if (params && params.skipAnimation) this._tpl.clear(); else this._tpl.stop();',
      '    this._step = undefined;',
      '    return { statusCode: 200 };',
      '  }',
      '  async customAction() {',
      '    return { statusCode: 404, statusMessage: "Este grafismo não tem ações personalizadas." };',
      '  }',
      '}',
      ''
    ].join('\n');
    return [
      { name: id + '.ograf.json', data: JSON.stringify(manifest, null, 2) },
      { name: 'graphic.mjs', data: mjs }
    ];
  }

  return {
    buildTemplateHtml: buildTemplateHtml, buildGdd: buildGdd, buildSpx: buildSpx, buildOgraf: buildOgraf,
    buildSchema: buildSchema, stepCount: stepCount, safeFileName: safeFileName
  };
});
