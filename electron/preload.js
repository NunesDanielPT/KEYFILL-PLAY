'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('keyfill', {
  isDesktop: true,
  info: () => ipcRenderer.invoke('app:info'),
  runtime: () => ipcRenderer.invoke('app:runtime'),
  example: () => ipcRenderer.invoke('project:example'),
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
  onSaveAndClose: (fn) => ipcRenderer.on('app:save-and-close', () => fn())
});
