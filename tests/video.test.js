'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../src/core/video');

const proj = (actions) => ({ width: 1920, height: 1080, fps: 50, duration: 100, actions: actions || [] });

test('plano completo: entrada, tempo no ar e saída a partir do Outro', () => {
  const plan = V.framePlan(proj([{ type: 'outro', frame: 60 }]), 'full', 2);
  assert.equal(plan.length, 61 + 100 + 39);
  assert.deepEqual(plan[60], { frame: 60, scroll: 0 });
  assert.deepEqual(plan[61], { frame: 60, scroll: 0.02 });
  assert.deepEqual(plan[160], { frame: 60, scroll: 2 });
  assert.deepEqual(plan[161], { frame: 61, scroll: 2 });
  assert.equal(plan[plan.length - 1].frame, 99);
});

test('sem Outro: fica no último frame e sai ao contrário', () => {
  const plan = V.framePlan(proj(), 'full', 0);
  assert.equal(plan.length, 100 + 99);
  assert.equal(plan[99].frame, 99);
  assert.equal(plan[plan.length - 1].frame, 0);
});

test('só entrada, só saída e timeline', () => {
  const p = proj([{ type: 'outro', frame: 60 }]);
  assert.equal(V.framePlan(p, 'in', 1).length, 61 + 50);
  const out = V.framePlan(p, 'out', 0);
  assert.equal(out[0].frame, 60);
  assert.equal(out.length, 1 + 39);
  assert.equal(V.framePlan(p, 'timeline', 9).length, 100);
});

test('argumentos do ffmpeg por formato', () => {
  const a = V.ffmpegArgs('prores', 1920, 1080, 50, 'x.mov');
  assert.ok(a.includes('prores_ks') && a.includes('yuva444p10le') && a.some((x) => String(x).startsWith('unpremultiply=inplace=1')));
  assert.equal(a[a.length - 1], 'x.mov');
  const fk = V.ffmpegArgs('fillkey', 1920, 1080, 29.97, ['f.mp4', 'k.mp4']);
  assert.ok(fk.includes('30000/1001'));
  assert.equal(fk.filter((x) => x === 'libx264').length, 2);
  assert.deepEqual(V.outputPaths('fillkey', '/t/INA'), ['/t/INA_FILL.mp4', '/t/INA_KEY.mp4']);
  assert.deepEqual(V.outputPaths('png', '/t/INA'), ['/t/INA/INA_%05d.png']);
  assert.deepEqual(V.outputPaths('webm', '/t/INA'), ['/t/INA.webm']);
});

test('lista de pessoas: um vídeo por linha', () => {
  const fields = [{ key: '_nome' }, { key: '_cargo' }];
  const rows = V.parseBatch('Joana Ribeiro; Ministra da Cultura\n\n# comentário\nRui Sá\tPresidente\nJoana Ribeiro;Outra/coisa', fields);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], { name: 'Joana Ribeiro', data: { _nome: 'Joana Ribeiro', _cargo: 'Ministra da Cultura' } });
  assert.deepEqual(rows[1].data, { _nome: 'Rui Sá', _cargo: 'Presidente' });
  assert.equal(rows[2].name, 'Joana Ribeiro (2)');
});

test('entrada e saída em 2 ficheiros: a saída começa no frame onde a entrada parou', () => {
  const p = proj([{ type: 'outro', frame: 60 }]);
  const jobs = V.expandJobs([{ base: '/t/INA', data: { _nome: 'A' } }], 'split', 5);
  assert.deepEqual(jobs.map((j) => [j.base, j.mode, j.hold]), [['/t/INA_ENTRADA', 'in', 0], ['/t/INA_SAIDA', 'out', 0]]);
  const a = V.framePlan(p, 'in', 0), b = V.framePlan(p, 'out', 0);
  assert.equal(a[a.length - 1].frame, 60);
  assert.equal(b[0].frame, 60);
  assert.equal(V.planLength(p, 'split', 5), a.length + b.length);
  assert.equal(V.expandJobs([{ base: 'x' }], 'full', 3)[0].hold, 3);
});

test('tabela: colar do Excel, CSV com aspas, cabeçalho e linhas desligadas', () => {
  assert.deepEqual(V.parseTable('Ana Silva\tMinistra\r\nRui Sá\tPresidente\r\n'), [['Ana Silva', 'Ministra'], ['Rui Sá', 'Presidente']]);
  assert.deepEqual(V.parseTable('Nome,Cargo\n"Silva, Ana","Diretora ""geral"""\n'), [['Nome', 'Cargo'], ['Silva, Ana', 'Diretora "geral"']]);
  assert.deepEqual(V.parseTable('Ana;Ministra\n\nRui;Presidente'), [['Ana', 'Ministra'], ['Rui', 'Presidente']]);
  const fields = [{ key: '_nome', label: 'Nome' }, { key: '_cargo', label: 'Cargo' }];
  assert.equal(V.dropHeader([['Nome', 'Cargo'], ['Ana', 'X']], fields).length, 1);
  assert.equal(V.dropHeader([['Ana', 'X']], fields).length, 1);
  const b = V.rowsToBatch([
    { on: true, values: { _nome: 'Ana', _cargo: 'Ministra' } },
    { on: false, values: { _nome: 'Rui' } },
    { on: true, values: {} },
    { on: true, values: { _nome: 'Ana', _cargo: 'Outra' } }
  ], fields);
  assert.deepEqual(b.map((x) => x.name), ['Ana', 'Ana (2)']);
  assert.deepEqual(b[0].data, { _nome: 'Ana', _cargo: 'Ministra' });
});
