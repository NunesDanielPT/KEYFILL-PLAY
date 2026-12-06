'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const P = require('../src/core/project');
const X = require('../src/core/exporter');
const K = require('../src/core/kfp');

const runtime = fs.readFileSync(path.join(__dirname, '..', 'runtime', 'keyfill-runtime.js'), 'utf8');
const example = () => P.normalize(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'examples', 'lower-third.json'), 'utf8')));

test('o exemplo é um projeto válido', () => {
  const p = example();
  assert.equal(p.layers.length, 4);
  assert.deepEqual(P.fieldsOf(p).map((f) => f.key), ['_nome', '_cargo']);
});

test('normalize recusa projetos inválidos', () => {
  assert.throws(() => P.normalize(null), /inválido/);
  assert.throws(() => P.normalize({ format: 'outro' }), /Formato/);
  assert.throws(() => P.normalize({ width: -1 }), /width/);
  assert.throws(() => P.normalize({ layers: [{ type: 'video' }] }), /tipo inválido/);
  assert.throws(() => P.normalize({ version: 99 }), /mais recente/);
});

test('setKeyframe ordena e substitui; setProp grava keyframe só se a pista existir', () => {
  const p = P.newProject();
  const l = P.newLayer('rect', p);
  P.setKeyframe(l, 'x', 20, 5);
  P.setKeyframe(l, 'x', 0, 1);
  P.setKeyframe(l, 'x', 20, 9);
  assert.deepEqual(l.tracks.x.map((k) => [k.frame, k.value]), [[0, 1], [20, 9]]);
  P.setProp(l, 'x', 10, 3);
  assert.equal(l.tracks.x.length, 3);
  P.setProp(l, 'y', 10, 42);
  assert.equal(l.props.y, 42);
  P.removeKeyframe(l, 'x', 0); P.removeKeyframe(l, 'x', 10); P.removeKeyframe(l, 'x', 20);
  assert.equal(l.tracks.x, undefined);
  assert.deepEqual(P.keyframeFrames(example().layers[0]), [10, 28, 30, 40, 54]);
});

test('export HTML: runtime, projeto, GDD e definição SPX embutidos', () => {
  const html = X.buildTemplateHtml(example(), runtime);
  assert.match(html, /^<!DOCTYPE html>/);
  assert.match(html, /KeyfillRuntime/);
  assert.match(html, /application\/json\+gdd/);
  assert.match(html, /SPXGCTemplateDefinition/);
  assert.ok(html.includes('"_nome"'));
  const gdd = X.buildGdd(example());
  assert.equal(gdd.properties._cargo.label, 'Cargo / função');
  const spx = X.buildSpx(example());
  assert.equal(spx.steps, '1');
  assert.equal(spx.DataFields[0].field, '_nome');
});

test('export não deixa texto fechar a tag <script>', () => {
  const p = example();
  p.layers[0].props.text = '</script><script>alert(1)</script>';
  const html = X.buildTemplateHtml(p, runtime);
  assert.ok(!html.includes('</script><script>alert(1)'));
});

test('.kfp: guarda e abre com imagens', () => {
  const p = example();
  const png = 'data:image/png;base64,' + Buffer.from([137, 80, 78, 71, 1, 2, 3]).toString('base64');
  p.assets.logo = png;
  const img = P.newLayer('image', p, { props: Object.assign(P.newLayer('image', p).props, { src: 'asset:logo' }) });
  p.layers.push(img);
  const buf = K.pack(p);
  assert.equal(buf[0], 0x50);
  const back = K.unpack(buf);
  assert.equal(back.assets.logo, png);
  assert.equal(back.layers.length, 5);
  assert.equal(K.unpack(Buffer.from(JSON.stringify(example()))).name, 'lower-third');
});

test('nome de ficheiro seguro', () => {
  assert.equal(X.safeFileName('Lower third: "Ana"/2'), 'Lower-third-Ana2');
  assert.equal(X.safeFileName(''), 'grafismo');
});

test('todos os exemplos da galeria abrem e exportam', () => {
  const dir = path.join(__dirname, '..', 'examples');
  const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
  assert.ok(index.length >= 8);
  for (const ex of index) {
    const p = P.normalize(JSON.parse(fs.readFileSync(path.join(dir, ex.file), 'utf8')));
    assert.ok(p.layers.length > 0, ex.file);
    assert.ok(p.actions.some((a) => a.type === 'outro'), ex.file + ' tem Outro');
    assert.ok(P.fieldsOf(p).length > 0, ex.file + ' tem campos');
    assert.match(X.buildTemplateHtml(p, runtime), /KEYFILL_PROJECT/);
  }
});
