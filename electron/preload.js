'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('keyfill', {
  isDesktop: true,
  info: () => ipcRenderer.invoke('app:info'),
  runtime: () => ipcRenderer.invoke('app:runtime'),
  example: (file) => ipcRenderer.invoke('project:example', file),
  examples: () => ipcRenderer.invoke('project:examples'),
  open: (file) => ipcRenderer.invoke('project:open', file || null),
  save: (project, file, saveAs) => ipcRenderer.invoke('project:save', { project, file, saveAs }),
  exportHtml: (project) => ipcRenderer.invoke('project:export', { project }),
  reveal: (file) => ipcRenderer.invoke('project:reveal', file),
  pickImage: () => ipcRenderer.invoke('asset:pick'),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url),
  setDirty: (v) => ipcRenderer.send('app:dirty', v),
  setTitle: (t) => ipcRenderer.send('app:title', t),
  closeNow: () => ipcRenderer.send('app:close-now'),
  onOpenFile: (fn) => ipcRenderer.on('app:open-file', (_e, f) => fn(f)),
  onSaveAndClose: (fn) => ipcRenderer.on('app:save-and-close', () => fn()),
  pickFile: (title, filters) => ipcRenderer.invoke('file:pick', { title, filters }),
  exportFiles: (kind, suggested, files, filters) => ipcRenderer.invoke('export:files', { kind, suggested, files, filters }),
  exportPng: (html, frame, width, height, suggested) => ipcRenderer.invoke('export:png', { html, frame, width, height, suggested }),
  exportVideo: (o) => ipcRenderer.invoke('export:video', o),
  cancelVideo: () => ipcRenderer.invoke('export:video-cancel'),
  onVideoProgress: (fn) => { const h = (_e, p) => fn(p); ipcRenderer.on('export:video-progress', h); return () => ipcRenderer.removeListener('export:video-progress', h); },
  rundown: {
    load: () => ipcRenderer.invoke('rundown:load'),
    save: (d) => ipcRenderer.invoke('rundown:save', d),
    exportFile: (d) => ipcRenderer.invoke('rundown:export', d),
    importFile: () => ipcRenderer.invoke('rundown:import'),
    addProjects: () => ipcRenderer.invoke('rundown:add-project')
  },
  out: {
    list: () => ipcRenderer.invoke('out:list'),
    set: (l) => ipcRenderer.invoke('out:set', l),
    displays: () => ipcRenderer.invoke('out:displays'),
    devices: () => ipcRenderer.invoke('out:devices'),
    modes: () => ipcRenderer.invoke('out:modes'),
    start: (id) => ipcRenderer.invoke('out:start', id),
    stop: (id) => ipcRenderer.invoke('out:stop', id),
    identify: (on) => ipcRenderer.invoke('out:identify', on),
    onStatus: (fn) => ipcRenderer.on('out:status', (_e, s) => fn(s))
  },
  playout: (c) => ipcRenderer.send('playout:cmd', c),
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    set: (s) => ipcRenderer.invoke('settings:set', s),
    reset: () => ipcRenderer.invoke('settings:reset')
  },
  update: {
    check: () => ipcRenderer.invoke('update:check'),
    download: (info) => ipcRenderer.invoke('update:download', info),
    install: () => ipcRenderer.invoke('update:install'),
    onProgress: (fn) => ipcRenderer.on('update:progress', (_e, p) => fn(p))
  },
  relaunch: () => ipcRenderer.invoke('app:relaunch'),
  quit: () => ipcRenderer.invoke('app:quit'),
  fullscreen: () => ipcRenderer.invoke('app:fullscreen'),
  devtools: () => ipcRenderer.invoke('app:devtools'),
  openFolder: (which) => ipcRenderer.invoke('app:open-folder', which)
});
