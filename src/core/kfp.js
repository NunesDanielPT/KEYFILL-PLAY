/*
 * Ficheiro de projeto .kfp = ZIP com:
 *   project.json      (o projeto, com imagens referidas por "asset:<id>")
 *   assets/<id>.<ext> (as imagens, em binário)
 *
 * Também abre .json simples (projeto sem ZIP), útil para exemplos e Git.
 * Só para Node (processo principal do Electron e testes).
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { zipSync, unzipSync, strToU8, strFromU8 } = require('fflate');
const P = require('./project');

const MIME_EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg' };
const EXT_MIME = Object.fromEntries(Object.entries(MIME_EXT).map(([m, e]) => [e, m]));
EXT_MIME.jpeg = 'image/jpeg';

function dataUrlToBytes(url) {
  const m = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(url);
  if (!m) return null;
  const mime = m[1];
  const bytes = m[2] ? Buffer.from(m[3], 'base64') : Buffer.from(decodeURIComponent(m[3]), 'utf8');
  return { mime, bytes };
}

function bytesToDataUrl(bytes, ext) {
  const mime = EXT_MIME[ext.toLowerCase()] || 'application/octet-stream';
  return 'data:' + mime + ';base64,' + Buffer.from(bytes).toString('base64');
}

/** Projeto (em memória, assets como data URL) -> bytes do .kfp */
function pack(project) {
  const p = P.clone(project);
  const files = {};
  const assetFiles = {};
  for (const [id, url] of Object.entries(p.assets || {})) {
    const d = dataUrlToBytes(url);
    if (!d) continue;
    const name = 'assets/' + id + '.' + (MIME_EXT[d.mime] || 'bin');
    files[name] = new Uint8Array(d.bytes);
    assetFiles[id] = name;
  }
  p.assets = {};
  p.assetFiles = assetFiles;
  files['project.json'] = strToU8(JSON.stringify(p, null, 2));
  return Buffer.from(zipSync(files, { level: 6 }));
}

/** bytes do .kfp (ou de um .json) -> projeto normalizado */
function unpack(buf) {
  const bytes = new Uint8Array(buf);
  // ZIP começa por "PK"
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const files = unzipSync(bytes);
    if (!files['project.json']) throw new Error('O ficheiro .kfp não tem project.json.');
    const p = JSON.parse(strFromU8(files['project.json']));
    p.assets = p.assets || {};
    for (const [id, name] of Object.entries(p.assetFiles || {})) {
      if (files[name]) p.assets[id] = bytesToDataUrl(files[name], path.extname(name).slice(1));
    }
    delete p.assetFiles;
    return P.normalize(p);
  }
  return P.normalize(JSON.parse(Buffer.from(bytes).toString('utf8')));
}

function save(file, project) { fs.writeFileSync(file, pack(project)); }
function load(file) { return unpack(fs.readFileSync(file)); }

module.exports = { pack, unpack, save, load, dataUrlToBytes, bytesToDataUrl };
