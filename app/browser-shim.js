/*
 * Quando o editor abre num browser normal (sem Electron), esta camada imita a
 * API do processo principal: abre/guarda .json, exporta por download.
 * Serve para desenvolver e testar a interface sem compilar a app.
 */
(function () {
  'use strict';
  if (window.keyfill) return;

  function download(name, text, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/octet-stream' }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function pickFile(accept, asDataUrl) {
    return new Promise(function (resolve) {
      var input = document.getElementById('file-input');
      input.value = '';
      input.accept = accept;
      input.onchange = function () {
        var f = input.files[0];
        if (!f) return resolve(null);
        var r = new FileReader();
        r.onload = function () { resolve({ name: f.name, data: r.result }); };
        if (asDataUrl) r.readAsDataURL(f); else r.readAsText(f);
      };
      input.click();
    });
  }

  window.keyfill = {
    isDesktop: false,
    info: function () { return Promise.resolve({ version: 'browser', openFile: null }); },
    runtime: function () { return fetch('../runtime/keyfill-runtime.js').then(function (r) { return r.text(); }); },
    example: function (file) {
      return fetch('../examples/' + (file || 'lower-third.json')).then(function (r) { return r.json(); }).then(KeyfillProject.normalize);
    },
    examples: function () { return fetch('../examples/index.json').then(function (r) { return r.json(); }); },
    open: function () {
      return pickFile('.json', false).then(function (f) {
        if (!f) return null;
        return { project: KeyfillProject.normalize(JSON.parse(f.data)), path: f.name };
      });
    },
    save: function (project) {
      var name = KeyfillExporter.safeFileName(project.name) + '.json';
      download(name, JSON.stringify(project, null, 2), 'application/json');
      return Promise.resolve({ path: name });
    },
    exportHtml: function (project) {
      return window.keyfill.runtime().then(function (rt) {
        var name = KeyfillExporter.safeFileName(project.name) + '.html';
        download(name, KeyfillExporter.buildTemplateHtml(project, rt), 'text/html');
        return { path: name };
      });
    },
    reveal: function () { return Promise.resolve(); },
    pickImage: function () {
      return pickFile('image/*', true).then(function (f) { return f && { name: f.name, dataUrl: f.data }; });
    },
    openExternal: function (url) { window.open(url, '_blank'); return Promise.resolve(); },
    setDirty: function () {},
    setTitle: function (t) { document.title = t; },
    closeNow: function () {},
    onOpenFile: function () {},
    onSaveAndClose: function () {},
    exportFiles: function () { return Promise.reject(new Error('Só na app instalada.')); },
    exportPng: function () { return Promise.reject(new Error('Só na app instalada.')); },
    rundown: {
      load: function () { try { return Promise.resolve(JSON.parse(localStorage.getItem('keyfill.rundown') || 'null')); } catch (e) { return Promise.resolve(null); } },
      save: function (d) { try { localStorage.setItem('keyfill.rundown', JSON.stringify(d)); } catch (e) { /* cheio */ } return Promise.resolve(true); },
      exportFile: function () { return Promise.resolve(null); },
      importFile: function () { return Promise.resolve(null); },
      addProjects: function () { return Promise.resolve([]); }
    },
    out: {
      list: function () { return Promise.resolve([]); },
      set: function (l) { return Promise.resolve(l); },
      displays: function () { return Promise.resolve([]); },
      devices: function () { return Promise.resolve({ helper: false, ndi: false, decklink: null }); },
      modes: function () { return Promise.resolve({}); },
      start: function () { return Promise.reject(new Error('Só na app instalada.')); },
      stop: function () { return Promise.resolve([]); },
      identify: function () { return Promise.resolve(); },
      onStatus: function () {}
    },
    playout: function () {},
    settings: (function () {
      var DEF = { general: { theme: 'dark', startMode: 'create', reopenLast: false, autosaveMinutes: 0, confirmOnClose: true },
        updates: { checkOnStart: false, autoDownload: false }, performance: { priority: 'normal', hardwareAcceleration: true },
        projects: { width: 1920, height: 1080, fps: 50, duration: 200 },
        operate: { advance: true, autoStartOutputs: [], mainOutput: '', confirmClear: true },
        outputDefaults: { decklinkDevice: 0, decklinkMode: '1080i50', decklinkKeyer: 'external', ndiName: 'KEYFILL PLAY', ndiResolution: '1920x1080', ndiFps: '50', screenSignal: 'fill' },
        lastProject: '' };
      function load() { try { var s = JSON.parse(localStorage.getItem('keyfill.settings') || 'null'); return merge(DEF, s || {}); } catch (e) { return JSON.parse(JSON.stringify(DEF)); } }
      function merge(a, b) { var o = JSON.parse(JSON.stringify(a)); for (var k in b) { if (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) && b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) o[k] = merge(o[k], b[k]); else o[k] = b[k]; } return o; }
      return {
        get: function () { return Promise.resolve(load()); },
        set: function (p) { var s = merge(load(), p); try { localStorage.setItem('keyfill.settings', JSON.stringify(s)); } catch (e) { /* cheio */ } return Promise.resolve({ settings: s, restartNeeded: false }); },
        reset: function () { localStorage.removeItem('keyfill.settings'); return Promise.resolve(load()); }
      };
    })()
  };
})();
