'use strict';
/*
 * Processo principal do KEYFILL PLAY (Electron): janela, ficheiros e exportação.
 */
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const fs = require('fs');
const path = require('path');
const kfp = require('../src/core/kfp');
const exporter = require('../src/core/exporter');

const ROOT = path.join(__dirname, '..');
const RUNTIME_FILE = path.join(ROOT, 'runtime', 'keyfill-runtime.js');
let win = null;
let dirty = false;
let pendingOpen = null;

function fileFromArgv(argv) {
  return argv.slice(1).find((a) => /\.(kfp|json)$/i.test(a) && fs.existsSync(a)) || null;
}

function createWindow() {
  win = new BrowserWindow({
    width: 1600,
    height: 940,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#14131a',
    title: 'KEYFILL PLAY',
    icon: path.join(ROOT, 'assets', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(ROOT, 'app', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.on('close', (e) => {
    if (!dirty) return;
    const r = dialog.showMessageBoxSync(win, {
      type: 'question',
      buttons: ['Guardar', 'Não guardar', 'Cancelar'],
      defaultId: 0,
      cancelId: 2,
      title: 'KEYFILL PLAY',
      message: 'Há alterações por guardar.',
      detail: 'Queres guardar o projeto antes de sair?'
    });
    if (r === 2) e.preventDefault();
    else if (r === 0) {
      e.preventDefault();
      win.webContents.send('app:save-and-close');
    }
  });
}

const single = app.requestSingleInstanceLock();
if (!single) app.quit();
else {
  app.on('second-instance', (_e, argv) => {
    const f = fileFromArgv(argv);
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
      if (f) win.webContents.send('app:open-file', f);
    }
  });
  app.whenReady().then(() => {
    pendingOpen = fileFromArgv(process.argv);
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
}

/* ------------------------------------------------------------------ */

const KFP_FILTERS = [{ name: 'Projeto KEYFILL PLAY', extensions: ['kfp'] }, { name: 'Projeto JSON', extensions: ['json'] }];

ipcMain.handle('app:info', () => ({ version: app.getVersion(), openFile: pendingOpen }));
ipcMain.handle('app:runtime', () => fs.readFileSync(RUNTIME_FILE, 'utf8'));
ipcMain.on('app:dirty', (_e, v) => {
  dirty = !!v;
});
ipcMain.on('app:title', (_e, t) => {
  if (win) win.setTitle(String(t));
});
ipcMain.on('app:close-now', () => {
  dirty = false;
  if (win) win.close();
});
ipcMain.handle('app:open-external', (_e, url) => {
  if (/^https:\/\//.test(url)) shell.openExternal(url);
});

ipcMain.handle('project:example', () => kfp.load(path.join(ROOT, 'examples', 'lower-third.json')));

ipcMain.handle('project:open', async (_e, file) => {
  if (!file) {
    const r = await dialog.showOpenDialog(win, { title: 'Abrir projeto', filters: KFP_FILTERS, properties: ['openFile'] });
    if (r.canceled || !r.filePaths.length) return null;
    file = r.filePaths[0];
  }
  return { project: kfp.load(file), path: file };
});

ipcMain.handle('project:save', async (_e, { project, file, saveAs }) => {
  if (!file || saveAs || !/\.kfp$/i.test(file)) {
    const r = await dialog.showSaveDialog(win, {
      title: 'Guardar projeto',
      defaultPath: exporter.safeFileName(project.name) + '.kfp',
      filters: [KFP_FILTERS[0]]
    });
    if (r.canceled || !r.filePath) return null;
    file = r.filePath;
  }
  kfp.save(file, project);
  return { path: file };
});

ipcMain.handle('project:export', async (_e, { project }) => {
  const r = await dialog.showSaveDialog(win, {
    title: 'Exportar template HTML',
    defaultPath: exporter.safeFileName(project.name) + '.html',
    filters: [{ name: 'Template HTML', extensions: ['html'] }]
  });
  if (r.canceled || !r.filePath) return null;
  const html = exporter.buildTemplateHtml(project, fs.readFileSync(RUNTIME_FILE, 'utf8'));
  fs.writeFileSync(r.filePath, html, 'utf8');
  return { path: r.filePath };
});

ipcMain.handle('project:reveal', (_e, file) => {
  if (file && fs.existsSync(file)) shell.showItemInFolder(file);
});

ipcMain.handle('asset:pick', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Escolher imagem',
    filters: [{ name: 'Imagens', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'] }],
    properties: ['openFile']
  });
  if (r.canceled || !r.filePaths.length) return null;
  const f = r.filePaths[0];
  const stat = fs.statSync(f);
  if (stat.size > 25 * 1024 * 1024) throw new Error('A imagem tem mais de 25 MB.');
  return { name: path.basename(f), dataUrl: kfp.bytesToDataUrl(fs.readFileSync(f), path.extname(f).slice(1)) };
});
