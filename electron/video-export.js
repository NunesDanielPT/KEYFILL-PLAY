'use strict';
/*
 * Exportar vídeo com transparência (ProRes 4444, QuickTime Animation, WebM VP9, PNG, Fill + Key).
 *
 * O template é aberto numa janela fora do ecrã com fundo transparente. Para cada frame do plano
 * o tempo é posto exatamente nesse frame (kf.comp.seek), a janela é redesenhada e a imagem BGRA
 * segue pelo stdin para o ffmpeg. Não depende do relógio: cada frame sai certo, por mais lento que o PC seja.
 */
const { BrowserWindow, app } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const V = require('../src/core/video');

function ffmpegPath() {
  const exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  const list = [];
  if (process.resourcesPath) list.push(path.join(process.resourcesPath, exe));
  list.push(path.join(__dirname, '..', 'native', 'build', exe));
  try { list.push(require('ffmpeg-static')); } catch (e) { /* só em desenvolvimento */ }
  for (const p of list) if (p && fs.existsSync(p)) return p;
  return exe; // no PATH
}

/**
 * Próximo desenho completo da janela fora do ecrã. No Windows os primeiros desenhos (e às vezes
 * alguns pelo meio) chegam vazios (0×0): esses são ignorados e pede-se outro. Se não vier nenhum
 * a tempo, tenta-se uma captura direta antes de desistir.
 */
function nextPaint(wc, timeoutMs) {
  return new Promise((resolve, reject) => {
    let finished = false;
    const done = (fn, v) => { if (finished) return; finished = true; clearTimeout(t); clearInterval(iv); wc.removeListener('paint', on); fn(v); };
    const on = (_e, _dirty, image) => {
      if (!image || image.isEmpty()) return;
      const s = image.getSize();
      if (s.width > 0 && s.height > 0) done(resolve, image);
    };
    const iv = setInterval(() => { if (!wc.isDestroyed()) wc.invalidate(); }, 40);
    const t = setTimeout(async () => {
      try {
        const img = await wc.capturePage();
        if (img && !img.isEmpty() && img.getSize().width > 0) return done(resolve, img);
      } catch (e) { /* segue para o erro */ }
      done(reject, new Error('O template não desenhou nenhuma imagem. Experimenta desligar a aceleração por hardware em Definições › Desempenho.'));
    }, timeoutMs || 6000);
    wc.on('paint', on);
    wc.invalidate();
  });
}

function writeAsync(stream, buf) {
  return new Promise((resolve, reject) => {
    if (stream.destroyed) return reject(new Error('O ffmpeg fechou.'));
    if (stream.write(buf)) return resolve();
    stream.once('drain', resolve);
  });
}

class VideoExport {
  constructor() { this.cancelled = false; this.proc = null; }

  cancel() {
    this.cancelled = true;
    if (this.proc) try { this.proc.kill(); } catch (e) { /* ignorar */ }
  }

  /**
   * opts: { html, project, format, mode, holdSeconds, jobs: [{ base, data }], onProgress }
   * base = caminho sem extensão (a pasta, na sequência PNG).
   */
  async run(opts) {
    const { project, format } = opts;
    const fmt = V.formatById(format);
    const jobs = V.expandJobs(opts.jobs, opts.mode, opts.holdSeconds);
    const plans = jobs.map((j) => V.framePlan(project, j.mode, j.hold));
    if (!plans.every((pl) => pl.length)) throw new Error('Não há frames para exportar.');
    const tmp = path.join(app.getPath('temp'), 'keyfill-video-' + Date.now() + '.html');
    fs.writeFileSync(tmp, opts.html, 'utf8');
    const done = [];
    const total = plans.reduce((a, pl) => a + pl.length, 0);
    let count = 0;
    let frames = 0;
    const started = Date.now();
    try {
      for (let j = 0; j < jobs.length; j++) {
        if (this.cancelled) break;
        const job = jobs[j];
        const outs = V.outputPaths(format, job.base);
        if (fmt.folder) fs.mkdirSync(job.base, { recursive: true });
        else fs.mkdirSync(path.dirname(outs[0]), { recursive: true });
        await this._one(tmp, project, plans[j], fmt, outs, job.data || {}, () => {
          count++;
          if (opts.onProgress && (count % 3 === 0 || count === total)) {
            const el = (Date.now() - started) / 1000;
            opts.onProgress({ job: j + 1, jobs: jobs.length, name: path.basename(job.base), done: count, total, eta: Math.round(el / count * (total - count)) });
          }
        });
        frames += plans[j].length;
        done.push(fmt.folder ? job.base : outs[0]);
      }
    } finally {
      fs.unlink(tmp, () => {});
    }
    if (this.cancelled) throw new Error('Exportação cancelada.');
    return { paths: done, frames, seconds: frames / (project.fps || 25) };
  }

  async _one(tmp, project, plan, fmt, outs, data, tick) {
    const w = project.width, h = project.height;
    const win = new BrowserWindow({
      show: false, width: w, height: h, useContentSize: true, transparent: true, frame: false,
      backgroundColor: '#00000000', enableLargerThanScreen: true,
      webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, backgroundThrottling: false }
    });
    let proc = null;
    let errText = '';
    try {
      win.webContents.setFrameRate(120);
      const query = { frame: '0' };
      Object.keys(data).forEach((k) => { query[k] = String(data[k]); });
      await win.loadFile(tmp, { query });
      const ok = await win.webContents.executeJavaScript(`(async () => {
        try { await document.fonts.ready; } catch (e) {}
        await Promise.all([].map.call(document.images, (i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; })));
        if (!window.kf || !window.kf.comp) return false;
        window.kf.comp.pause && window.kf.comp.pause();
        window.kf.comp.scrollClock = 'frame';
        if (window.kf.comp.stage) window.kf.comp.stage.style.visibility = '';
        return true;
      })()`);
      if (!ok) throw new Error('O template não arrancou.');

      proc = spawn(ffmpegPath(), V.ffmpegArgs(fmt.id, w, h, project.fps, outs), { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
      this.proc = proc;
      proc.stderr.on('data', (d) => { errText = (errText + d).slice(-2000); });
      const exited = new Promise((resolve, reject) => {
        proc.on('error', (e) => reject(new Error(e.code === 'ENOENT' ? 'Não encontrei o ffmpeg. Reinstala o KEYFILL PLAY.' : e.message)));
        proc.on('close', (code) => code === 0 || this.cancelled ? resolve() : reject(new Error('O ffmpeg falhou (' + code + '): ' + errText.trim())));
      });
      exited.catch(() => {}); // tratado no fim
      proc.stdin.on('error', () => {});
      const bytes = w * h * 4;
      // aquecimento: o primeiro desenho depois de abrir a página pode chegar atrasado; deita-se fora
      await win.webContents.executeJavaScript(
        'window.kf.comp.scrollOffset=' + plan[0].scroll + ';window.kf.comp.seek(' + plan[0].frame + ');' +
        'new Promise((r)=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))');
      for (let i = 0; i < 3; i++) await nextPaint(win.webContents, 15000);
      for (const step of plan) {
        if (this.cancelled) break;
        await win.webContents.executeJavaScript(
          'window.kf.comp.scrollOffset=' + step.scroll + ';window.kf.comp.seek(' + step.frame + ');' +
          'new Promise((r)=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))');
        let img = await nextPaint(win.webContents);
        const s = img.getSize();
        if (s.width !== w || s.height !== h) img = img.resize({ width: w, height: h, quality: 'best' });
        const bmp = img.toBitmap();
        if (bmp.length !== bytes) throw new Error('Frame com tamanho inesperado (' + s.width + '×' + s.height + ').');
        await Promise.race([writeAsync(proc.stdin, bmp), exited]);
        tick();
      }
      proc.stdin.end();
      await exited;
    } catch (e) {
      if (proc) try { proc.kill(); } catch (x) { /* ignorar */ }
      throw e;
    } finally {
      this.proc = null;
      win.destroy();
      if (this.cancelled) {
        outs.forEach((o) => { if (o.indexOf('%') < 0) fs.unlink(o, () => {}); });
      }
    }
  }
}

module.exports = { VideoExport, ffmpegPath };
