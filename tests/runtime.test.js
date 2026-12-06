'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../runtime/keyfill-runtime');

const close = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('cubicBezier: extremos e linear', () => {
  assert.equal(R.cubicBezier(0.42, 0, 0.58, 1, 0), 0);
  assert.equal(R.cubicBezier(0.42, 0, 0.58, 1, 1), 1);
  close(R.cubicBezier(0, 0, 1, 1, 0.3), 0.3);
  close(R.cubicBezier(0.42, 0, 0.58, 1, 0.5), 0.5); // easeInOut é simétrica
  assert.ok(R.cubicBezier(0.42, 0, 1, 1, 0.25) < 0.25); // easeIn começa devagar
});

test('easeOutBack passa do alvo', () => {
  const vals = Array.from({ length: 50 }, (_, i) => R.cubicBezier(0.34, 1.56, 0.64, 1, i / 49));
  assert.ok(Math.max(...vals) > 1);
});

test('sampleTrack: antes, entre e depois dos keyframes', () => {
  const tr = [{ frame: 10, value: 0, ease: 'linear' }, { frame: 20, value: 100 }];
  assert.equal(R.sampleTrack(tr, 0), 0);
  close(R.sampleTrack(tr, 15), 50);
  assert.equal(R.sampleTrack(tr, 25), 100);
  assert.equal(R.sampleTrack([], 5), undefined);
});

test('sampleTrack: hold e texto mudam no fim do troço', () => {
  const tr = [{ frame: 0, value: 'A', ease: 'linear' }, { frame: 10, value: 'B' }];
  assert.equal(R.sampleTrack(tr, 5), 'A');
  assert.equal(R.sampleTrack(tr, 10), 'B');
  const h = [{ frame: 0, value: 1, ease: 'hold' }, { frame: 10, value: 5 }];
  assert.equal(R.sampleTrack(h, 9), 1);
});

test('cores interpolam em rgba', () => {
  assert.deepEqual(R.parseColor('#fff'), [255, 255, 255, 1]);
  assert.deepEqual(R.parseColor('rgba(10, 20, 30, 0.5)'), [10, 20, 30, 0.5]);
  assert.equal(R.lerpValue('#000000', '#ffffff', 0.5), 'rgba(128,128,128,1)');
});

test('layerStateAt junta props base e pistas', () => {
  const layer = { props: { x: 5, y: 7, opacity: 1 }, tracks: { x: [{ frame: 0, value: 0, ease: 'linear' }, { frame: 10, value: 10 }] } };
  const s = R.layerStateAt(layer, 4);
  close(s.x, 4);
  assert.equal(s.y, 7);
});

test('isLayerActive respeita início, fim e visibilidade', () => {
  assert.equal(R.isLayerActive({ start: 5, end: 10 }, 4), false);
  assert.equal(R.isLayerActive({ start: 5, end: 10 }, 7), true);
  assert.equal(R.isLayerActive({ start: 0, end: 10, visible: false }, 7), false);
});

test('parseTemplateData: JSON, XML do CasparCG e objeto', () => {
  assert.deepEqual(R.parseTemplateData('{"_nome":"Ana"}'), { _nome: 'Ana' });
  const xml = '<templateData><componentData id="_nome"><data id="text" value="Ana &amp; Rui"/></componentData><componentData id="f1"><data id="text" value="x"/></componentData></templateData>';
  assert.deepEqual(R.parseTemplateData(xml), { _nome: 'Ana & Rui', f1: 'x' });
  assert.deepEqual(R.parseTemplateData({ a: 1 }), { a: 1 });
  assert.deepEqual(R.parseTemplateData(''), {});
  assert.deepEqual(R.parseTemplateData('lixo'), {});
});

test('Composition sem DOM: play, pausa no outro, stop e fim', async () => {
  const project = {
    fps: 1000, duration: 30, width: 100, height: 100,
    actions: [{ frame: 10, type: 'outro' }],
    layers: []
  };
  const t = new R.Template(project, null);
  t.comp.render = () => {};
  t.play();
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(t.comp.activeFrame, 10);
  assert.equal(t.comp.holding, true);
  t.stop();
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(t.comp.activeFrame, 29);
  assert.equal(t.state, 'idle');
});

test('middlewares: onUpdate por chave pode substituir o comportamento', () => {
  const t = new R.Template({ fps: 50, duration: 10, width: 10, height: 10, layers: [] }, null);
  const seen = [];
  t.onUpdate('_nome', (k, v, next) => { seen.push(v.toUpperCase()); });
  t.onUpdate((k, v, next) => { seen.push('todos:' + k); next(); });
  t.update({ _nome: 'ana', _cargo: 'x' });
  assert.deepEqual(seen, ['todos:_nome', 'ANA', 'todos:_cargo']);
});

test('rolagem: o texto entra pela borda e repete sem cortes', () => {
  // caixa de 1000 px, texto de 300 px, 100 px entre repetições (período 400)
  assert.deepEqual(R.scrollPositions('toLeft', 1000, 300, 100, 0), []);           // ainda fora, à direita
  assert.deepEqual(R.scrollPositions('toLeft', 1000, 300, 100, 100), [900]);      // a entrar
  const pos = R.scrollPositions('toLeft', 1000, 300, 100, 5000);
  assert.ok(pos[0] <= 0 && pos[0] > -400);                                        // primeira cópia a sair à esquerda
  assert.ok(pos[pos.length - 1] + 400 >= 1000);                                   // a caixa fica sempre cheia
  for (let i = 1; i < pos.length; i++) assert.equal(pos[i] - pos[i - 1], 400);
  // para a direita é o espelho
  assert.deepEqual(R.scrollPositions('toRight', 1000, 300, 100, 100), [-200]);
  assert.deepEqual(R.scrollPositions('toUp', 500, 200, 50, 50), [450]);
  assert.deepEqual(R.scrollPositions('toDown', 500, 200, 50, 50), [-150]);
  assert.deepEqual(R.scrollPositions('toLeft', 1000, 0, 0, 10), []);              // texto vazio
});
