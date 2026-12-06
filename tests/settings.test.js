'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Settings, DEFAULTS } = require('../electron/settings');
const { newer } = require('../electron/version');

test('definições: valores de origem, gravar e juntar sem perder o resto', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kfs-')), 'settings.json');
  const s = new Settings(file);
  assert.equal(s.get().general.theme, 'dark');
  assert.equal(s.get().performance.priority, 'normal');
  s.set({ general: { theme: 'light' }, operate: { autoStartOutputs: ['a', 'b'] } });
  const again = new Settings(file).get();
  assert.equal(again.general.theme, 'light');
  assert.equal(again.general.startMode, 'create');      // o resto da secção fica
  assert.deepEqual(again.operate.autoStartOutputs, ['a', 'b']);
  s.set({ operate: { autoStartOutputs: ['b'] } });       // listas são substituídas, não juntas
  assert.deepEqual(s.get().operate.autoStartOutputs, ['b']);
});

test('definições: ficheiro danificado volta aos valores de origem', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kfs-')), 'settings.json');
  fs.writeFileSync(file, '{ isto não é json');
  assert.deepEqual(new Settings(file).get(), JSON.parse(JSON.stringify(DEFAULTS)));
});

test('definições: repor mantém o último projeto', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kfs-')), 'settings.json');
  const s = new Settings(file);
  s.set({ lastProject: 'C:/x.kfp', performance: { priority: 'high' } });
  const r = s.reset();
  assert.equal(r.performance.priority, 'normal');
  assert.equal(r.lastProject, 'C:/x.kfp');
});

test('definições: prioridade aplica-se a este processo sem erro', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kfs-')), 'settings.json');
  const s = new Settings(file);
  assert.deepEqual(s.applyPriority([process.pid]), []);
});

test('versões: compara x.y.z', () => {
  assert.equal(newer('0.3.0', '0.2.1'), true);
  assert.equal(newer('v0.2.10', '0.2.9'), true);
  assert.equal(newer('0.2.1', '0.2.1'), false);
  assert.equal(newer('0.2.0', '0.10.0'), false);
  assert.equal(newer('1.0', '0.9.9'), true);
});
