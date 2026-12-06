'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kfPlayout', {
  onCommand: (fn) => ipcRenderer.on('playout:cmd', (_e, c) => fn(c)),
  ready: () => ipcRenderer.send('playout:ready')
});
