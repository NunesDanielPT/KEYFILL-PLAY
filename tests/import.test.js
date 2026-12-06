'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { DOMParser } = require('@xmldom/xmldom');
const { zipSync, strToU8 } = require('fflate');
const GT = require('../src/importers/gt');
const P = require('../src/core/project');
const X = require('../src/core/exporter');

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');

/** Título de teste à imagem de um cartão de estatísticas do vMix (igual ao teste do BROADSport). */
function makeGtzip(withOut = true) {
  const fields = [['NOME', 'NUNO BORGES', 300, 395], ['PAÍS', 'PORTUGAL', 400, 458], ['IDADE', '25', 400, 496]];
  const texts = fields.map(([n, t, x, y]) =>
    `<TextBlock Name="${n}" Dimensions="160,36,0" Location="${x},${y},0" Text="${t}" FontFamily="Agency FB" FontSize="32" FontWeight="Bold" TextAlign="Right" VerticalAlign="Center" TextEffect="Uppercase"><TextBlock.Fill><Brush Color="#FFFFFFFF" /></TextBlock.Fill></TextBlock>`).join('\n');
  const out = withOut ? '<Storyboard Type="TransitionOut"><Storyboard.Animations><Fade Object="Layer1" Duration="0.3" /></Storyboard.Animations></Storyboard>' : '';
  const doc = `<?xml version="1.0" encoding="utf-16"?>
<Composition Width="1920" Height="1080">
  <Layer Name="Layer1" Dimensions="1920,1080,0">
    <Layer.Composition>
      <Composition Width="1920" Height="1080">
        <Image Name="Image1" Dimensions="425,520,0" Location="165,318,0" SizeMode="Stretch"><Image.Bitmap><Bitmap Source="aaaa\\fundo.png" /></Image.Bitmap></Image>
        <Rectangle Name="Barra" Dimensions="20,520,0" Location="165,318,0"><Rectangle.Fill><Brush Color="#80FFE600" /></Rectangle.Fill></Rectangle>
        <Rectangle Name="Grad" Dimensions="100,50,0" Location="0,0,0"><Rectangle.Fill><Brush Type="LinearGradient" StartPoint="0,0.5" EndPoint="1,0.5"><GradientStop Position="0" Color="#FFFF0000"/><GradientStop Position="1" Color="#FF0000FF"/></Brush></Rectangle.Fill></Rectangle>
        ${texts}
      </Composition>
    </Layer.Composition>
  </Layer>
  <Storyboard><Storyboard.Animations>
    <Reveal Object="Image1" Duration="0.5" Interpolation="CubicEasingIn" Direction="Left" />
    <Fly Object="Barra" Duration="0.4" Interpolation="CubicEasingIn" Direction="Bottom" />
    <Fade Object="NOME" Delay="0.4" Duration="0.3" />
    <Fade Object="Layer1" Delay="0.2" Duration="0.5" />
  </Storyboard.Animations></Storyboard>
  ${out}
</Composition>`;
  const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(doc, 'utf16le')]);
  const res = '<resources><resource filename="aaaa\\fundo.png"><source guid="1111-2222">aaaa\\fundo.png</source></resource></resources>';
  return zipSync({ 'document.xml': new Uint8Array(utf16), 'resources.xml': strToU8(res), '1111-2222': new Uint8Array(PNG), '[Content_Types].xml': strToU8('<Types/>') });
}

test('GT: camadas, imagem, campos e cores', () => {
  const rep = GT.importGt(makeGtzip(), { name: 'stats PLAYER', fps: 50, DOMParser });
  const p = rep.project;
  const by = Object.fromEntries(p.layers.map((l) => [l.name, l]));
  assert.equal(p.width, 1920);
  assert.equal(p.layers.length, 6);
  assert.equal(p.layers[0].name, 'IDADE');                 // último no XML = por cima
  assert.equal(by.Image1.type, 'image');
  assert.match(p.assets[by.Image1.props.src.slice(6)], /^data:image\/png;base64,/);
  assert.equal(by.Image1.props.fit, 'fill');
  assert.equal(by.Image1.key, '');                          // nome por defeito: não é campo
  assert.deepEqual(rep.fields.sort(), ['IDADE', 'NOME', 'PAÍS'].sort());
  assert.equal(by.NOME.props.text, 'NUNO BORGES');
  assert.equal(by.NOME.props.align, 'right');
  assert.equal(by.NOME.props.uppercase, true);
  assert.equal(by.NOME.props.fontWeight, '700');
  assert.match(by.NOME.props.fontFamily, /^Agency FB/);
  assert.equal(by.Barra.props.fill, 'rgba(255,230,0,0.502)');
  assert.match(by.Grad.props.fill, /^linear-gradient\(90deg, #ff0000 0%, #0000ff 100%\)$/);
});

test('GT: animações viram keyframes, Outro no fim da entrada', () => {
  const p = GT.importGt(makeGtzip(), { fps: 50, DOMParser }).project;
  const by = Object.fromEntries(p.layers.map((l) => [l.name, l]));
  // entrada acaba aos 0.7 s (Fade da Layer1: 0.2 + 0.5) = frame 35
  assert.deepEqual(p.actions, [{ frame: 35, type: 'outro' }]);
  // Reveal da esquerda = escala X a partir da borda esquerda
  assert.equal(by.Image1.props.originX, 0);
  assert.deepEqual(by.Image1.tracks.scaleX.map((k) => [k.frame, k.value]), [[0, 0], [25, 1]]);
  // Fly de baixo: começa fora do ecrã
  assert.equal(by.Barra.tracks.y[0].value, 1100);
  assert.equal(by.Barra.tracks.y[1].value, 318);
  // fade do grupo + fade próprio; saída: fade de 0.3 s a partir do Outro
  const op = by.NOME.tracks.opacity.map((k) => [k.frame, k.value]);
  assert.deepEqual(op[0], [10, 0]);
  assert.deepEqual(op.slice(-2), [[35, 1], [50, 0]]);
  assert.equal(p.duration, 35 + 15 + 2);
});

test('GT: sem TransitionOut a saída é a entrada ao contrário', () => {
  const p = GT.importGt(makeGtzip(false), { fps: 50, DOMParser }).project;
  const img = p.layers.find((l) => l.name === 'Image1');
  const sx = img.tracks.scaleX.map((k) => [k.frame, k.value]);
  assert.deepEqual(sx.slice(-2), [[45, 1], [70, 0]]);   // começa 10 frames depois do Outro (35 - 25)
});

test('GT: recusa ficheiros que não são títulos', () => {
  assert.throws(() => GT.importGt(zipSync({ 'a.txt': strToU8('x') }), { DOMParser }), /document\.xml/);
  assert.throws(() => GT.importGt('<html/>', { DOMParser }), /GT Designer/);
});

test('GT: .gtxml sem ZIP também abre', () => {
  const rep = GT.importGt('<Composition Width="1280" Height="720"><TextBlock Name="TITULO" Dimensions="400,60,0" Location="10,10,0" Text="Olá" /></Composition>', { DOMParser });
  assert.equal(rep.project.width, 1280);
  assert.equal(rep.project.layers[0].key, 'TITULO');
  assert.ok(rep.project.layers[0].tracks.opacity); // sem storyboards: fade simples
});

test('OGraf: manifesto válido e módulo com sintaxe correta', () => {
  const p = P.normalize(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'examples', 'lower-third.json'), 'utf8')));
  const rt = fs.readFileSync(path.join(__dirname, '..', 'runtime', 'keyfill-runtime.js'), 'utf8');
  const files = X.buildOgraf(p, rt);
  const man = JSON.parse(files[0].data);
  assert.equal(files[0].name, 'lower-third.ograf.json');
  assert.equal(man.$schema, 'https://ograf.ebu.io/v1/specification/json-schemas/graphics/schema.json');
  assert.equal(man.main, 'graphic.mjs');
  assert.equal(man.supportsRealTime, true);
  assert.equal(man.supportsNonRealTime, false);
  assert.equal(man.stepCount, 1);
  assert.equal(man.schema.properties._nome.default, 'DANIEL NUNES');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kf-'));
  const f = path.join(dir, 'graphic.mjs');
  fs.writeFileSync(f, files[1].data);
  execFileSync(process.execPath, ['--check', f]);
  assert.match(files[1].data, /export default class KeyfillGraphic extends HTMLElement/);
});
