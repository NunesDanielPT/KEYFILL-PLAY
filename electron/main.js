'use strict';
/*
 * Processo principal do KEYFILL PLAY (Electron): janela, ficheiros e exportação.
 */
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const fs = require('fs');
const path = require('path');
const kfp = require('../src/core/kfp');
const exporter = require('../src/core/exporter');
const { OutputManager, DECKLINK_MODES } = require('./outputs');
const { Settings } = require('./settings');
const updater = require('./updater');
const { VideoExport } = require('./video-export');
const V = require('../src/core/video');

const ROOT = path.join(__dirname, '..');
const RUNTIME_FILE = path.join(ROOT, 'runtime', 'keyfill-runtime.js');
let win = null;
let dirty = false;
let pendingOpen = null;
let outputs = null;
let updateFile = null;
const settings = new Settings(path.join(app.getPath('userData'), 'settings.json'));
if (!settings.get().performance.hardwareAcceleration) app.disableHardwareAcceleration();

/** Prioridade do processador para todos os processos da app (e para os kfout das saídas). */
function applyPriority() {
  const pids = new Set([process.pid]);
  try { app.getAppMetrics().forEach((m) => pids.add(m.pid)); } catch (e) { /* ignorar */ }
  if (outputs) outputs.pids().forEach((p) => pids.add(p));
  return settings.applyPriority([...pids]);
}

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
  win.on('closed', () => { if (outputs) outputs.stopAll(); app.quit(); });
  win.on('close', (e) => {
    if (!dirty || !settings.get().general.confirmOnClose) return;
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
    outputs = new OutputManager({
      playoutFile: path.join(ROOT, 'app', 'playout.html'),
      preload: path.join(__dirname, 'playout-preload.js'),
      helper: app.isPackaged ? path.join(process.resourcesPath, 'kfout.exe') : path.join(ROOT, 'native', 'build', 'kfout.exe'),
      configFile: path.join(app.getPath('userData'), 'outputs.json'),
      onStatus: (id, status) => { if (win && !win.isDestroyed()) win.webContents.send('out:status', { id, status }); }
    });
    createWindow();
    applyPriority();
    setInterval(applyPriority, 15000); // novas janelas e saídas também ficam com a prioridade escolhida
  });
  app.on('before-quit', () => { if (outputs) outputs.stopAll(); });
  app.on('window-all-closed', () => app.quit());
}

/* ------------------------------------------------------------------ */

const KFP_FILTERS = [{ name: 'Projeto KEYFILL PLAY', extensions: ['kfp'] }, { name: 'Projeto JSON', extensions: ['json'] }];

ipcMain.handle('app:info', () => ({
  version: app.getVersion(), openFile: pendingOpen, packaged: app.isPackaged,
  electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node,
  platform: process.platform + ' ' + require('os').release(), userData: app.getPath('userData')
}));
ipcMain.handle('settings:get', () => settings.get());
ipcMain.handle('settings:set', (_e, partial) => {
  const before = settings.get().performance.hardwareAcceleration;
  const s = settings.set(partial);
  const failed = applyPriority();
  return { settings: s, restartNeeded: before !== s.performance.hardwareAcceleration, priorityFailed: failed.length > 0 };
});
ipcMain.handle('settings:reset', () => { const s = settings.reset(); applyPriority(); return s; });
ipcMain.handle('app:relaunch', () => { dirty = false; app.relaunch(); app.quit(); });
ipcMain.handle('app:quit', () => { if (win) win.close(); });
ipcMain.handle('app:fullscreen', () => { if (win) win.setFullScreen(!win.isFullScreen()); return win ? win.isFullScreen() : false; });
ipcMain.handle('app:devtools', () => { if (win) win.webContents.toggleDevTools(); });
ipcMain.handle('app:open-folder', (_e, which) => { shell.openPath(which === 'logs' ? app.getPath('logs') : app.getPath('userData')); });

ipcMain.handle('update:check', async () => {
  if (!app.isPackaged) return { available: false, current: app.getVersion(), dev: true };
  return updater.check();
});
ipcMain.handle('update:download', async (e, info) => {
  updateFile = await updater.download(info, (got, total) => { if (!e.sender.isDestroyed()) e.sender.send('update:progress', { got, total }); });
  return { file: updateFile };
});
ipcMain.handle('update:install', () => {
  if (!updateFile) throw new Error('Ainda não há instalador descarregado.');
  dirty = false;
  if (outputs) outputs.stopAll();
  updater.install(updateFile);
});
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

ipcMain.handle('project:examples', () => JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', 'index.json'), 'utf8')));
ipcMain.handle('project:example', (_e, file) => kfp.load(path.join(ROOT, 'examples', path.basename(file || 'lower-third.json'))));

ipcMain.handle('project:open', async (_e, file) => {
  const remember = (r) => { if (r && r.path && /\.kfp$/i.test(r.path)) settings.set({ lastProject: r.path }); return r; };
  return remember(await openProject(file));
});
async function openProject(file) {
  if (!file) {
    const r = await dialog.showOpenDialog(win, { title: 'Abrir projeto', filters: KFP_FILTERS, properties: ['openFile'] });
    if (r.canceled || !r.filePaths.length) return null;
    file = r.filePaths[0];
  }
  return { project: kfp.load(file), path: file };
}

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
  settings.set({ lastProject: file });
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

/* ------------------------------------------------------------------ */
/* Importar (GT Title, PSD) e exportar (vários ficheiros, PNG)          */
/* ------------------------------------------------------------------ */

ipcMain.handle('file:pick', async (_e, { title, filters }) => {
  const r = await dialog.showOpenDialog(win, { title, filters, properties: ['openFile'] });
  if (r.canceled || !r.filePaths.length) return null;
  const f = r.filePaths[0];
  if (fs.statSync(f).size > 500 * 1024 * 1024) throw new Error('O ficheiro tem mais de 500 MB.');
  return { name: path.basename(f), path: f, data: fs.readFileSync(f) };
});

/** files: [{ name, data (string | Uint8Array) }]; kind 'file' (um ficheiro) ou 'folder' (pasta nova). */
ipcMain.handle('export:files', async (_e, { kind, suggested, files, filters }) => {
  if (kind === 'file') {
    const r = await dialog.showSaveDialog(win, { title: 'Exportar', defaultPath: suggested, filters });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, files[0].data);
    return { path: r.filePath };
  }
  const r = await dialog.showOpenDialog(win, { title: 'Escolhe onde criar a pasta "' + suggested + '"', properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths.length) return null;
  const dir = path.join(r.filePaths[0], suggested);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of files) {
    const target = path.join(dir, f.name);
    if (!target.startsWith(dir)) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, f.data);
  }
  return { path: dir };
});

/** PNG com transparência de um frame do template (desenhado fora do ecrã). */
ipcMain.handle('export:png', async (_e, { html, frame, width, height, suggested }) => {
  const r = await dialog.showSaveDialog(win, { title: 'Exportar imagem PNG', defaultPath: suggested, filters: [{ name: 'Imagem PNG', extensions: ['png'] }] });
  if (r.canceled || !r.filePath) return null;
  const tmp = path.join(app.getPath('temp'), 'keyfill-frame-' + Date.now() + '.html');
  fs.writeFileSync(tmp, html, 'utf8');
  const w = new BrowserWindow({ show: false, width, height, useContentSize: true, transparent: true, frame: false, webPreferences: { offscreen: true, sandbox: true } });
  try {
    const png = await new Promise((resolve, reject) => {
      let done = false;
      const timer = setTimeout(() => { if (!done) reject(new Error('O template demorou demasiado a desenhar.')); }, 10000);
      let shots = 0;
      w.webContents.on('paint', (_ev, _d, image) => {
        if (done) return;
        shots++;
        if (shots < 3) return; // esperar que as imagens e o texto assentem
        done = true;
        clearTimeout(timer);
        let img = image;
        const s = img.getSize();
        if (s.width !== width || s.height !== height) img = img.resize({ width, height, quality: 'best' });
        resolve(img.toPNG());
      });
      w.webContents.setFrameRate(30);
      w.loadFile(tmp, { query: { frame: String(frame) } }).catch(reject);
      w.webContents.once('did-finish-load', () => { w.webContents.invalidate(); setTimeout(() => w.webContents.invalidate(), 200); setTimeout(() => w.webContents.invalidate(), 400); });
    });
    fs.writeFileSync(r.filePath, png);
    return { path: r.filePath };
  } finally {
    w.destroy();
    fs.unlink(tmp, () => {});
  }
});

/** Vídeo com transparência: um ficheiro, ou um por pessoa (lista). */
let videoJob = null;
ipcMain.handle('export:video', async (e, { html, project, format, mode, holdSeconds, suggested, batch, data }) => {
  if (videoJob) throw new Error('Já está uma exportação de vídeo a correr.');
  const fmt = V.formatById(format);
  let jobs;
  if (batch && batch.length) {
    const r = await dialog.showOpenDialog(win, { title: 'Escolhe a pasta para os ' + batch.length + ' vídeos', properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths.length) return null;
    const dir = r.filePaths[0];
    jobs = batch.map((b) => ({ base: path.join(dir, V.safeName(suggested + ' - ' + b.name)), data: b.data }));
  } else if (fmt.folder) {
    const r = await dialog.showOpenDialog(win, { title: 'Escolhe onde criar a pasta "' + suggested + '"', properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths.length) return null;
    jobs = [{ base: path.join(r.filePaths[0], V.safeName(suggested)), data: data || {} }];
  } else {
    const r = await dialog.showSaveDialog(win, {
      title: 'Exportar vídeo', defaultPath: suggested + (fmt.pair ? '.mp4' : '.' + fmt.ext),
      filters: [{ name: fmt.title, extensions: [fmt.ext] }]
    });
    if (r.canceled || !r.filePath) return null;
    let base = r.filePath.replace(/\.[^.\\/]+$/, '');
    if (fmt.pair) base = base.replace(/_(FILL|KEY)$/i, '');
    jobs = [{ base, data: data || {} }];
  }
  videoJob = new VideoExport();
  try {
    const res = await videoJob.run({
      html, project, format, mode, holdSeconds, jobs,
      onProgress: (p) => { if (!e.sender.isDestroyed()) e.sender.send('export:video-progress', p); }
    });
    return { path: res.paths.length === 1 ? res.paths[0] : path.dirname(res.paths[0]), paths: res.paths, seconds: res.seconds };
  } finally {
    videoJob = null;
  }
});
ipcMain.handle('export:video-cancel', () => { if (videoJob) videoJob.cancel(); return true; });

/* ------------------------------------------------------------------ */
/* Operação: alinhamento, programa e saídas                            */
/* ------------------------------------------------------------------ */

const RUNDOWN_FILE = () => path.join(app.getPath('userData'), 'rundown.json');

ipcMain.handle('rundown:load', () => {
  try { return JSON.parse(fs.readFileSync(RUNDOWN_FILE(), 'utf8')); } catch (e) { return null; }
});
ipcMain.handle('rundown:save', (_e, data) => { fs.writeFileSync(RUNDOWN_FILE(), JSON.stringify(data)); return true; });
ipcMain.handle('rundown:export', async (_e, data) => {
  const r = await dialog.showSaveDialog(win, { title: 'Guardar alinhamento', defaultPath: 'alinhamento.kfr', filters: [{ name: 'Alinhamento KEYFILL PLAY', extensions: ['kfr'] }] });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, JSON.stringify(data));
  return { path: r.filePath };
});
ipcMain.handle('rundown:import', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Abrir alinhamento', filters: [{ name: 'Alinhamento KEYFILL PLAY', extensions: ['kfr'] }], properties: ['openFile'] });
  if (r.canceled || !r.filePaths.length) return null;
  return JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
});
ipcMain.handle('rundown:add-project', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Adicionar grafismos ao alinhamento', filters: KFP_FILTERS, properties: ['openFile', 'multiSelections'] });
  if (r.canceled || !r.filePaths.length) return [];
  return r.filePaths.map((f) => ({ path: f, project: kfp.load(f) }));
});

ipcMain.handle('out:list', () => outputs.list());
ipcMain.handle('out:set', (_e, list) => outputs.setConfig(list));
ipcMain.handle('out:displays', () => outputs.displays());
ipcMain.handle('out:devices', () => outputs.devices());
ipcMain.handle('out:modes', () => DECKLINK_MODES);
ipcMain.handle('out:start', (_e, id) => outputs.start(id));
ipcMain.handle('out:stop', (_e, id) => outputs.stop(id));
ipcMain.handle('out:identify', (_e, on) => outputs.identify(on));
ipcMain.on('playout:cmd', (_e, c) => outputs.command(c));
ipcMain.on('playout:ready', (e) => outputs.playoutReady(e.sender));
