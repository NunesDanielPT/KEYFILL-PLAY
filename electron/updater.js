'use strict';
/*
 * Atualização automática a partir das releases do GitHub (as mesmas que o ShowKit usa).
 * 1. Pergunta a última versão à API do GitHub (ou, se a API recusar, segue o redirect de
 *    github.com/.../releases/latest).
 * 2. Descarrega o KEYFILL-PLAY-Setup-x.y.z.exe para a pasta temporária, com progresso.
 * 3. Corre o instalador em modo silencioso e fecha a app; o instalador volta a abri-la.
 */
const { net, app } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const REPO = 'NunesDanielPT/KEYFILL-PLAY';
const ASSET = /^KEYFILL-PLAY-Setup-.*\.exe$/;

const { newer } = require('./version');

async function latest() {
  const headers = { 'User-Agent': 'KEYFILL-PLAY/' + app.getVersion(), Accept: 'application/vnd.github+json' };
  try {
    const r = await net.fetch('https://api.github.com/repos/' + REPO + '/releases/latest', { headers });
    if (r.ok) {
      const j = await r.json();
      const asset = (j.assets || []).find((a) => ASSET.test(a.name));
      return {
        version: String(j.tag_name || '').replace(/^v/i, ''),
        notes: j.body || '',
        page: j.html_url,
        url: asset ? asset.browser_download_url : null,
        size: asset ? asset.size : 0,
        name: asset ? asset.name : null,
        published: j.published_at
      };
    }
  } catch (e) { /* tenta pela página */ }
  // Sem API (limite de pedidos): o redirect diz qual é a última tag
  const r = await net.fetch('https://github.com/' + REPO + '/releases/latest', { headers: { 'User-Agent': headers['User-Agent'] }, redirect: 'manual' });
  const loc = r.headers.get('location') || r.url || '';
  const m = /\/tag\/v?([0-9][^/?#]*)/.exec(loc);
  if (!m) throw new Error('Não consegui saber qual é a última versão (sem ligação ao GitHub?).');
  const v = m[1];
  const name = 'KEYFILL-PLAY-Setup-' + v + '.exe';
  return { version: v, notes: '', page: 'https://github.com/' + REPO + '/releases/tag/v' + v, url: 'https://github.com/' + REPO + '/releases/download/v' + v + '/' + name, size: 0, name };
}

/** { available, current, version, notes, url, ... } */
async function check() {
  const current = app.getVersion();
  const l = await latest();
  return Object.assign({ current, available: newer(l.version, current) }, l);
}

/** Descarrega o instalador; onProgress(recebido, total). Devolve o caminho. */
async function download(info, onProgress) {
  if (!info || !info.url) throw new Error('Esta versão não tem instalador para Windows.');
  const file = path.join(app.getPath('temp'), info.name || ('KEYFILL-PLAY-Setup-' + info.version + '.exe'));
  const r = await net.fetch(info.url, { headers: { 'User-Agent': 'KEYFILL-PLAY/' + app.getVersion() } });
  if (!r.ok || !r.body) throw new Error('O download falhou (HTTP ' + r.status + ').');
  const total = Number(r.headers.get('content-length')) || info.size || 0;
  const out = fs.createWriteStream(file);
  const reader = r.body.getReader();
  let got = 0, last = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      got += value.length;
      if (!out.write(Buffer.from(value))) await new Promise((res) => out.once('drain', res));
      const now = Date.now();
      if (onProgress && now - last > 150) { last = now; onProgress(got, total); }
    }
  } finally {
    await new Promise((res) => out.end(res));
  }
  if (total && got < total) throw new Error('O download ficou incompleto.');
  if (onProgress) onProgress(got, total || got);
  return file;
}

/** Corre o instalador em silêncio e fecha a app (o instalador volta a abri-la). */
function install(file) {
  if (!file || !fs.existsSync(file)) throw new Error('O instalador descarregado desapareceu.');
  const p = spawn(file, ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/CLOSEAPPLICATIONS', '/RELAUNCH=1'], { detached: true, stdio: 'ignore', windowsHide: false });
  p.unref();
  setTimeout(() => app.quit(), 300);
}

module.exports = { check, download, install, newer, REPO };
