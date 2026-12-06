'use strict';
/*
 * Saídas do KEYFILL PLAY: ecrã (HDMI / monitor), NDI e Blackmagic DeckLink.
 *
 * - Ecrã: janela em ecrã inteiro no monitor escolhido a mostrar o programa (fill), o key
 *   (alfa em branco sobre preto), ou os dois em monitores diferentes.
 * - NDI / DeckLink: o programa é desenhado numa janela fora do ecrã (offscreen, com alfa);
 *   cada frame segue pelo stdin para o kfout.exe, que o envia para a rede NDI ou para a placa.
 *
 * Todas as janelas de programa recebem os mesmos comandos (take, next, stop…).
 */
const { BrowserWindow, screen } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

/** Formatos DeckLink (código BMDDisplayMode de 4 letras), iguais aos do BROADSport. */
const DECKLINK_MODES = {
  '1080i50': { label: '1080i 50', w: 1920, h: 1080, fpsN: 25, fpsD: 1, code: 'Hi50' },
  '1080p25': { label: '1080p 25', w: 1920, h: 1080, fpsN: 25, fpsD: 1, code: 'Hp25' },
  '1080p50': { label: '1080p 50', w: 1920, h: 1080, fpsN: 50, fpsD: 1, code: 'Hp50' },
  '1080i5994': { label: '1080i 59.94', w: 1920, h: 1080, fpsN: 30000, fpsD: 1001, code: 'Hi59' },
  '1080p2997': { label: '1080p 29.97', w: 1920, h: 1080, fpsN: 30000, fpsD: 1001, code: 'Hp29' },
  '1080p30': { label: '1080p 30', w: 1920, h: 1080, fpsN: 30, fpsD: 1, code: 'Hp30' },
  '1080p5994': { label: '1080p 59.94', w: 1920, h: 1080, fpsN: 60000, fpsD: 1001, code: 'Hp59' },
  '1080p60': { label: '1080p 60', w: 1920, h: 1080, fpsN: 60, fpsD: 1, code: 'Hp60' },
  '720p50': { label: '720p 50', w: 1280, h: 720, fpsN: 50, fpsD: 1, code: 'hp50' },
  '2160p25': { label: '2160p 25 (4K)', w: 3840, h: 2160, fpsN: 25, fpsD: 1, code: '4k25' },
  '2160p50': { label: '2160p 50 (4K)', w: 3840, h: 2160, fpsN: 50, fpsD: 1, code: '4k50' }
};

class OutputManager {
  /**
   * @param {object} o { playoutFile, preload, helper, configFile, onStatus(id, status) }
   */
  constructor(o) {
    this.playoutFile = o.playoutFile;
    this.preload = o.preload;
    this.helper = o.helper;
    this.configFile = o.configFile;
    this.onStatus = o.onStatus || (() => {});
    this.outputs = this._load();
    this.running = {}; // id -> { windows: [], proc, timer, status }
    this.layers = {};  // n.º da camada -> { html, data } (o que está no ar, para sincronizar)
  }

  _load() {
    try { return JSON.parse(fs.readFileSync(this.configFile, 'utf8')).outputs || []; } catch (e) { return []; }
  }
  _save() {
    try { fs.writeFileSync(this.configFile, JSON.stringify({ outputs: this.outputs }, null, 2)); } catch (e) { /* ignorar */ }
  }

  list() {
    return this.outputs.map((o) => Object.assign({}, o, { status: (this.running[o.id] && this.running[o.id].status) || { state: 'off' } }));
  }

  setConfig(outputs) {
    const ids = new Set(outputs.map((o) => o.id));
    Object.keys(this.running).forEach((id) => { if (!ids.has(id)) this.stop(id); });
    this.outputs = outputs;
    this._save();
    return this.list();
  }

  displays() {
    const primary = screen.getPrimaryDisplay().id;
    return screen.getAllDisplays().map((d, i) => ({
      id: d.id, label: 'Ecrã ' + (i + 1) + ' — ' + d.size.width + '×' + d.size.height + (d.id === primary ? ' (principal)' : ''),
      primary: d.id === primary, bounds: d.bounds
    }));
  }

  /** Placas DeckLink e disponibilidade do NDI (pergunta ao kfout.exe). */
  devices() {
    return new Promise((resolve) => {
      if (!this.helper || !fs.existsSync(this.helper)) {
        return resolve({ helper: false, ndi: false, ndiMessage: 'Falta o kfout.exe (só existe na versão instalada da app).', decklink: null });
      }
      let out = '';
      let p;
      try { p = spawn(this.helper, ['list'], { windowsHide: true }); } catch (e) { return resolve({ helper: false, ndi: false, ndiMessage: String(e.message), decklink: null }); }
      const t = setTimeout(() => { try { p.kill(); } catch (e) { /* ignorar */ } }, 8000);
      p.stdout.on('data', (d) => { out += d; });
      p.on('error', (e) => { clearTimeout(t); resolve({ helper: false, ndi: false, ndiMessage: e.message, decklink: null }); });
      p.on('close', () => {
        clearTimeout(t);
        const line = out.split(/\r?\n/).filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter((x) => x && x.event === 'list')[0];
        resolve(line ? { helper: true, ndi: line.ndi, ndiMessage: line.ndiMessage, decklink: line.decklink } : { helper: true, ndi: false, ndiMessage: 'Resposta inválida do kfout.exe', decklink: null });
      });
    });
  }

  _status(id, s) {
    const r = this.running[id];
    if (r) r.status = s;
    this.onStatus(id, s);
  }

  _playoutWindow(opts) {
    const w = new BrowserWindow(Object.assign({
      show: false,
      frame: false,
      backgroundColor: opts.offscreen ? '#00000000' : '#000000',
      transparent: !!opts.offscreen,
      skipTaskbar: true,
      autoHideMenuBar: true,
      title: 'KEYFILL PLAY — saída',
      webPreferences: { preload: this.preload, contextIsolation: true, nodeIntegration: false, sandbox: true, offscreen: !!opts.offscreen, backgroundThrottling: false }
    }, opts.window || {}));
    w.setMenu(null);
    w.loadFile(this.playoutFile, { query: { mode: opts.mode || 'fill' } });
    return w;
  }

  _sync(win) {
    const layers = Object.keys(this.layers).map((n) => ({ layer: Number(n), html: this.layers[n].html, data: this.layers[n].data }));
    win.webContents.send('playout:cmd', { op: 'sync', layers });
  }

  /** Chamado quando uma janela de programa avisa que está pronta. */
  playoutReady(webContents) {
    for (const id of Object.keys(this.running)) {
      for (const w of this.running[id].windows) {
        if (!w.isDestroyed() && w.webContents === webContents) this._sync(w);
      }
    }
  }

  start(id) {
    const o = this.outputs.find((x) => x.id === id);
    if (!o) throw new Error('Saída desconhecida.');
    if (this.running[id]) this.stop(id);
    const r = { windows: [], proc: null, timer: null, status: { state: 'starting' } };
    this.running[id] = r;
    this._status(id, { state: 'starting' });
    try {
      if (o.type === 'screen') this._startScreen(o, r);
      else if (o.type === 'ndi') this._startStream(o, r, 'ndi');
      else if (o.type === 'decklink') this._startStream(o, r, 'decklink');
      else throw new Error('Tipo de saída desconhecido.');
    } catch (e) {
      this.stop(id);
      this._status(id, { state: 'error', message: e.message });
      throw e;
    }
    return this.list();
  }

  _startScreen(o, r) {
    const ds = screen.getAllDisplays();
    const find = (did) => ds.find((d) => String(d.id) === String(did));
    const open = (did, mode) => {
      const d = find(did);
      if (!d) throw new Error('O ecrã escolhido já não está ligado.');
      const w = this._playoutWindow({ mode, window: { x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height, fullscreen: true } });
      w.once('ready-to-show', () => { w.setFullScreen(true); w.showInactive(); });
      w.on('closed', () => { if (this.running[o.id]) this.stop(o.id); });
      r.windows.push(w);
    };
    const signal = o.signal || 'fill';
    if (signal === 'fillkey') {
      if (!o.keyDisplay || String(o.keyDisplay) === String(o.display)) throw new Error('Para fill + key escolhe dois ecrãs diferentes.');
      open(o.display, 'fill');
      open(o.keyDisplay, 'key');
    } else {
      open(o.display, signal === 'key' ? 'key' : 'fill');
    }
    this._status(o.id, { state: 'on', message: signal === 'fillkey' ? 'fill + key' : signal });
  }

  _startStream(o, r, kind) {
    if (!this.helper || !fs.existsSync(this.helper)) throw new Error('Falta o kfout.exe. Instala a app pelo instalador para usar NDI e DeckLink.');
    let w, h, fpsN, fpsD, args;
    if (kind === 'ndi') {
      const res = String(o.resolution || '1920x1080').split('x').map(Number);
      w = res[0] || 1920; h = res[1] || 1080;
      fpsN = Number(o.fps) || 50; fpsD = 1;
      if (o.fps === '29.97') { fpsN = 30000; fpsD = 1001; }
      if (o.fps === '59.94') { fpsN = 60000; fpsD = 1001; }
      args = ['ndi', '--name', o.ndiName || 'KEYFILL PLAY', '--width', String(w), '--height', String(h), '--fps', String(fpsN), '--fpsden', String(fpsD), '--alpha', o.alpha === false ? '0' : '1'];
    } else {
      const m = DECKLINK_MODES[o.mode] || DECKLINK_MODES['1080i50'];
      w = m.w; h = m.h; fpsN = m.fpsN; fpsD = m.fpsD;
      args = ['decklink', '--device', String(o.device || 0), '--mode', m.code, '--keyer', o.keyer || 'external'];
    }
    const fps = fpsN / fpsD;
    const win = this._playoutWindow({ offscreen: true, mode: kind === 'decklink' && o.keyer === 'none' ? 'program' : 'fill', window: { width: w, height: h, useContentSize: true } });
    r.windows.push(win);
    win.webContents.setFrameRate(Math.min(60, Math.ceil(fps)));
    let latest = null;
    win.webContents.on('paint', (_e, _dirty, image) => { latest = image; });

    const proc = spawn(this.helper, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    r.proc = proc;
    let congested = false, ready = false, buf = '';
    proc.stdin.on('drain', () => { congested = false; });
    proc.stdin.on('error', () => { /* o processo fechou */ });
    proc.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line) continue;
        let ev;
        try { ev = JSON.parse(line); } catch (e) { continue; }
        if (ev.event === 'ready') {
          ready = true;
          this._status(o.id, { state: 'on', message: kind === 'ndi' ? 'NDI "' + ev.name + '"' : 'DeckLink ' + ev.width + '×' + ev.height + (ev.keyer !== 'none' ? ' · key ' + (ev.keyer === 'external' ? 'externo' : 'interno') : '') });
        } else if (ev.event === 'error') {
          this._status(o.id, { state: ready ? 'warning' : 'error', message: ev.message });
        }
      }
    });
    proc.on('error', (e) => this._status(o.id, { state: 'error', message: e.message }));
    proc.on('exit', (code) => {
      if (this.running[o.id] && this.running[o.id].proc === proc) {
        const prev = this.running[o.id].status;
        this.stop(o.id, true);
        this._status(o.id, prev && prev.state === 'error' ? prev : { state: code ? 'error' : 'off', message: code ? 'A saída fechou (código ' + code + ').' : '' });
      }
    });

    const empty = Buffer.alloc(w * h * 4); // transparente até haver o primeiro frame
    const frameBytes = w * h * 4;
    r.timer = setInterval(() => {
      if (!ready || congested || proc.stdin.destroyed) return;
      let bmp = empty;
      if (latest) {
        let img = latest;
        const s = img.getSize();
        if (s.width !== w || s.height !== h) img = img.resize({ width: w, height: h, quality: 'good' });
        bmp = img.toBitmap(); // BGRA no Windows
        if (bmp.length !== frameBytes) return;
      }
      congested = !proc.stdin.write(bmp);
    }, 1000 / fps);
  }

  stop(id, keepStatus) {
    const r = this.running[id];
    if (!r) return this.list();
    delete this.running[id];
    if (r.timer) clearInterval(r.timer);
    if (r.proc) { try { r.proc.stdin.end(); } catch (e) { /* ignorar */ } setTimeout(() => { try { r.proc.kill(); } catch (e) { /* ignorar */ } }, 1500); }
    r.windows.forEach((w) => { if (!w.isDestroyed()) w.destroy(); });
    if (!keepStatus) this._status(id, { state: 'off' });
    return this.list();
  }

  /** PIDs dos kfout.exe a correr (para a prioridade do processador). */
  pids() {
    return Object.values(this.running).map((r) => r.proc && r.proc.pid).filter(Boolean);
  }

  stopAll() { Object.keys(this.running).forEach((id) => this.stop(id)); }

  /** Envia um comando a todas as janelas de programa e guarda o estado para sincronizar. */
  command(c) {
    if (c.op === 'take') this.layers[c.layer] = { html: c.html, data: c.data };
    else if (c.op === 'update' && this.layers[c.layer]) this.layers[c.layer].data = Object.assign({}, this.layers[c.layer].data, c.data);
    else if (c.op === 'stop' || c.op === 'clearLayer') delete this.layers[c.layer];
    else if (c.op === 'clear') this.layers = {};
    for (const id of Object.keys(this.running)) {
      for (const w of this.running[id].windows) if (!w.isDestroyed()) w.webContents.send('playout:cmd', c);
    }
  }

  identify(on) {
    for (const id of Object.keys(this.running)) {
      const o = this.outputs.find((x) => x.id === id);
      for (const w of this.running[id].windows) if (!w.isDestroyed()) w.webContents.send('playout:cmd', { op: 'ident', on, text: o ? o.name : 'KEYFILL PLAY' });
    }
  }
}

module.exports = { OutputManager, DECKLINK_MODES };
