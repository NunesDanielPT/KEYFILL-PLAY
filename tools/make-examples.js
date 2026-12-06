#!/usr/bin/env node
/*
 * Gera os projetos de exemplo (examples/*.json) e o índice da galeria (examples/index.json).
 *   node tools/make-examples.js
 *   python tools/make-thumbs.py      (miniaturas da galeria)
 * Os desenhos são originais do KEYFILL PLAY.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const P = require('../src/core/project');

const OUT = path.join(__dirname, '..', 'examples');
const FONT = 'Inter, "Segoe UI", Arial, sans-serif';
const COND = 'Bahnschrift, "Segoe UI", Arial, sans-serif';
const SYMBOL = '"Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji", sans-serif';

/* ------------------------------------------------------------------ */

function project(name, duration, opts) {
  const p = P.newProject({ name, duration, fps: 50 });
  Object.assign(p, opts || {});
  return p;
}

let seq = 0;
function layer(p, type, name, props, extra) {
  const base = P.newLayer(type, p);
  const l = Object.assign(base, { id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + (++seq), name }, extra || {});
  l.props = Object.assign(base.props, props);
  l.end = p.duration - 1;
  p.layers.push(l); // por ordem de desenho: o último fica por cima (invertido no fim)
  return l;
}

/** k(l, 'opacity', [[f, v, ease], ...]) */
function k(l, prop, keys) {
  keys.forEach(([f, v, e]) => P.setKeyframe(l, prop, f, v, e === undefined ? 'easeInOut' : e));
}

function text(p, name, props, extra) {
  return layer(p, 'text', name, Object.assign({ fontFamily: FONT, fontWeight: '700', color: '#ffffff', align: 'left', valign: 'center', lineHeight: 1.1, padding: 0 }, props), extra);
}
function rect(p, name, props) { return layer(p, 'rect', name, Object.assign({ radius: 0 }, props)); }
function ellipse(p, name, props) { return layer(p, 'ellipse', name, props); }

/** Entrada e saída com fade + deslize. */
function fadeSlide(l, f0, f1, o0, o1, dx, dy) {
  const x = l.props.x, y = l.props.y, op = l.props.opacity == null ? 1 : l.props.opacity;
  k(l, 'opacity', [[f0, 0, 'easeOut'], [f1, op, 'easeIn'], [o0, op, 'easeIn'], [o1, 0]]);
  if (dx) k(l, 'x', [[f0, x + dx, 'easeOutExpo'], [f1, x, 'easeInExpo'], [o0, x, 'easeInExpo'], [o1, x + dx]]);
  if (dy) k(l, 'y', [[f0, y + dy, 'easeOutExpo'], [f1, y, 'easeInExpo'], [o0, y, 'easeInExpo'], [o1, y + dy]]);
}

/** Abre a partir de uma borda (escala) e fecha para a mesma borda. */
function wipe(l, axis, f0, f1, o0, o1, origin) {
  const prop = axis === 'x' ? 'scaleX' : 'scaleY';
  l.props[axis === 'x' ? 'originX' : 'originY'] = origin == null ? 0 : origin;
  k(l, prop, [[f0, 0, 'easeOutExpo'], [f1, 1, 'easeInExpo'], [o0, 1, 'easeInExpo'], [o1, 0]]);
}

function finish(p) {
  p.layers.reverse();
  return P.normalize(p);
}

/* ------------------------------------------------------------------ */
/* 1. Lower third moderno                                              */
/* ------------------------------------------------------------------ */
function lowerThird2() {
  const p = project('lower-third-moderno', 76);
  const acc = rect(p, 'Bloco', { x: 140, y: 830, width: 120, height: 120, fill: '#ff4d6a' });
  k(acc, 'scaleY', [[0, 0, 'easeOutBack'], [12, 1, 'easeInExpo'], [58, 1, 'easeInExpo'], [70, 0]]);
  acc.props.originY = 1;
  const slab = rect(p, 'Faixa nome', { x: 260, y: 830, width: 760, height: 76, fill: '#ffffff' });
  wipe(slab, 'x', 6, 24, 50, 64);
  const sub = rect(p, 'Faixa cargo', { x: 260, y: 906, width: 560, height: 44, fill: 'rgba(16,16,24,0.92)' });
  wipe(sub, 'x', 12, 30, 48, 62);
  const tag = text(p, 'Sigla', { x: 140, y: 830, width: 120, height: 120, text: 'PT', fontSize: 44, fontWeight: '800', align: 'center', fontFamily: COND }, { key: '_sigla', label: 'Sigla / número' });
  fadeSlide(tag, 10, 20, 54, 60, 0, 20);
  const nome = text(p, 'Nome', { x: 290, y: 830, width: 710, height: 76, text: 'Joana Marques', color: '#111118', fontSize: 44, fontWeight: '800', uppercase: true, autoFit: true, letterSpacing: 0.5 }, { key: '_nome', label: 'Nome' });
  fadeSlide(nome, 16, 30, 45, 54, -24);
  const cargo = text(p, 'Cargo', { x: 290, y: 906, width: 520, height: 44, text: 'Diretora de produção', color: '#ffffff', fontSize: 24, fontWeight: '500', autoFit: true }, { key: '_cargo', label: 'Cargo' });
  fadeSlide(cargo, 20, 34, 45, 54, -24);
  p.actions = [{ frame: 45, type: 'outro' }];
  return finish(p);
}

/* ------------------------------------------------------------------ */
/* 2. Previsão do tempo                                                */
/* ------------------------------------------------------------------ */
function weather() {
  const p = project('previsao-do-tempo', 90);
  const bar = rect(p, 'Barra título', { x: 420, y: 300, width: 1080, height: 84, fill: 'rgba(12,28,52,0.92)', radius: 14 });
  wipe(bar, 'x', 0, 18, 66, 80, 0.5);
  const tit = text(p, 'Título', { x: 450, y: 300, width: 600, height: 84, text: 'PREVISÃO DO TEMPO', fontSize: 34, fontWeight: '800', letterSpacing: 2, fontFamily: COND }, {});
  fadeSlide(tit, 10, 22, 60, 70, -20);
  const city = text(p, 'Cidade', { x: 1050, y: 300, width: 420, height: 84, text: 'Lisboa', fontSize: 34, fontWeight: '500', align: 'right', color: '#9fd3ff', autoFit: true }, { key: '_cidade', label: 'Cidade' });
  fadeSlide(city, 12, 24, 60, 70, 20);
  const days = [['Sexta', '☀', '24°', '15°'], ['Sábado', '⛅', '21°', '14°'], ['Domingo', '☂', '17°', '12°']];
  days.forEach((d, i) => {
    const x = 420 + i * 380, y = 410, s = 6 + i * 5;
    const card = rect(p, 'Cartão ' + (i + 1), { x, y, width: 320, height: 380, fill: 'rgba(255,255,255,0.94)', radius: 18, shadowColor: 'rgba(0,0,0,0.35)', shadowY: 10, shadowBlur: 30 });
    fadeSlide(card, s, s + 18, 56 + i * 2, 68 + i * 2, 0, 80);
    const day = text(p, 'Dia ' + (i + 1), { x, y: y + 20, width: 320, height: 50, text: d[0], color: '#0c1c34', fontSize: 30, fontWeight: '700', align: 'center' }, { key: '_dia' + (i + 1), label: 'Dia ' + (i + 1) });
    fadeSlide(day, s + 4, s + 20, 56 + i * 2, 66 + i * 2, 0, 60);
    const ic = text(p, 'Ícone ' + (i + 1), { x, y: y + 80, width: 320, height: 150, text: d[1], color: '#f2a516', fontSize: 110, fontWeight: '400', align: 'center', fontFamily: SYMBOL }, { key: '_icone' + (i + 1), label: 'Ícone ' + (i + 1) + ' (☀ ⛅ ☁ ☂ ❄ ⚡)' });
    fadeSlide(ic, s + 6, s + 22, 56 + i * 2, 66 + i * 2, 0, 60);
    k(ic, 'scaleX', [[s + 6, 0.6, 'easeOutBack'], [s + 22, 1]]);
    k(ic, 'scaleY', [[s + 6, 0.6, 'easeOutBack'], [s + 22, 1]]);
    const max = text(p, 'Máxima ' + (i + 1), { x: x + 20, y: y + 250, width: 140, height: 90, text: d[2], color: '#ff6a00', fontSize: 58, fontWeight: '800', align: 'center' }, { key: '_max' + (i + 1), label: 'Máxima ' + (i + 1) });
    fadeSlide(max, s + 8, s + 24, 56 + i * 2, 66 + i * 2, 0, 50);
    const min = text(p, 'Mínima ' + (i + 1), { x: x + 160, y: y + 250, width: 140, height: 90, text: d[3], color: '#2f8ff0', fontSize: 58, fontWeight: '800', align: 'center' }, { key: '_min' + (i + 1), label: 'Mínima ' + (i + 1) });
    fadeSlide(min, s + 10, s + 26, 56 + i * 2, 66 + i * 2, 0, 50);
  });
  p.actions = [{ frame: 52, type: 'outro' }];
  return finish(p);
}

/* ------------------------------------------------------------------ */
/* 3. Notícias: última hora                                            */
/* ------------------------------------------------------------------ */
function news() {
  const p = project('noticias-ultima-hora', 80);
  const head = rect(p, 'Faixa título', { x: 360, y: 850, width: 1460, height: 96, fill: 'linear-gradient(90deg, #0b1f4d 0%, #123a8a 100%)' });
  wipe(head, 'x', 8, 28, 54, 70);
  const sub = rect(p, 'Faixa resumo', { x: 360, y: 946, width: 1460, height: 48, fill: 'rgba(255,255,255,0.95)' });
  wipe(sub, 'x', 14, 34, 50, 66);
  const tagBg = rect(p, 'Etiqueta', { x: 100, y: 850, width: 260, height: 144, fill: '#e3122b' });
  k(tagBg, 'scaleX', [[0, 0, 'easeOutBack'], [14, 1, 'easeInExpo'], [60, 1, 'easeInExpo'], [74, 0]]);
  tagBg.props.originX = 1;
  const tag = text(p, 'Texto etiqueta', { x: 100, y: 850, width: 260, height: 144, text: 'ÚLTIMA\nHORA', fontSize: 46, fontWeight: '800', align: 'center', fontFamily: COND, lineHeight: 1 }, { key: '_etiqueta', label: 'Etiqueta' });
  fadeSlide(tag, 8, 18, 56, 64, 0, 0);
  const t = text(p, 'Título', { x: 390, y: 850, width: 1400, height: 96, text: 'Governo anuncia novo plano para a ferrovia', fontSize: 50, fontWeight: '800', autoFit: true }, { key: '_titulo', label: 'Título' });
  fadeSlide(t, 18, 34, 46, 56, 40);
  const r = text(p, 'Resumo', { x: 390, y: 946, width: 1400, height: 48, text: 'Investimento de 2 mil milhões até 2030 · Linha Lisboa–Porto em 1h15', color: '#0b1f4d', fontSize: 26, fontWeight: '600', autoFit: true }, { key: '_resumo', label: 'Resumo' });
  fadeSlide(r, 22, 38, 46, 56, 40);
  const bug = rect(p, 'Logótipo', { x: 1620, y: 60, width: 220, height: 64, fill: 'rgba(11,31,77,0.9)', radius: 8 });
  fadeSlide(bug, 0, 16, 60, 74, 0, -30);
  const bugT = text(p, 'Canal', { x: 1620, y: 60, width: 220, height: 64, text: 'NOTÍCIAS', fontSize: 30, fontWeight: '800', align: 'center', fontFamily: COND, letterSpacing: 2 }, { key: '_canal', label: 'Nome do canal' });
  fadeSlide(bugT, 4, 18, 60, 72, 0, -30);
  p.actions = [{ frame: 46, type: 'outro' }];
  return finish(p);
}

/* ------------------------------------------------------------------ */
/* 4. Rodapé que corre (crawler)                                       */
/* ------------------------------------------------------------------ */
function crawler() {
  const crawlStart = 30, crawlFrames = 870, loopAt = crawlStart + crawlFrames, outro = loopAt + 1;
  const p = project('rodape-noticias', outro + 26);
  const bar = rect(p, 'Barra', { x: 0, y: 990, width: 1920, height: 70, fill: 'rgba(10,10,18,0.92)' });
  fadeSlide(bar, 0, 16, outro, outro + 16, 0, 80);
  const txt = text(p, 'Texto', {
    x: 1920, y: 990, width: 9000, height: 70, fontSize: 32, fontWeight: '600', autoFit: false,
    text: 'Bolsa de Lisboa fecha em alta de 1,2%   •   Chuva forte prevista para o norte a partir de amanhã   •   Seleção nacional convocada para o jogo de quinta-feira   •   Metro de Lisboa com circulação normal em todas as linhas'
  }, { key: '_texto', label: 'Texto do rodapé' });
  k(txt, 'x', [[crawlStart, 1920, 'linear'], [loopAt, -4600]]);
  k(txt, 'opacity', [[outro, 1, 'easeIn'], [outro + 12, 0]]);
  const lab = rect(p, 'Etiqueta', { x: 0, y: 990, width: 250, height: 70, fill: '#a066ff' });
  wipe(lab, 'x', 6, 20, outro + 4, outro + 18);
  const labT = text(p, 'Texto etiqueta', { x: 0, y: 990, width: 250, height: 70, text: 'DIRETO', fontSize: 32, fontWeight: '800', align: 'center', fontFamily: COND, letterSpacing: 2 }, { key: '_etiqueta', label: 'Etiqueta' });
  fadeSlide(labT, 12, 22, outro, outro + 8, 0, 0);
  p.actions = [{ frame: loopAt, type: 'loop', to: crawlStart }, { frame: outro, type: 'outro' }];
  return finish(p);
}

/* ------------------------------------------------------------------ */
/* 5. Marcador desportivo                                              */
/* ------------------------------------------------------------------ */
function scorebug() {
  const p = project('marcador-desporto', 70);
  const box = rect(p, 'Caixa', { x: 60, y: 50, width: 640, height: 64, fill: 'rgba(12,12,18,0.94)', radius: 10 });
  wipe(box, 'x', 0, 16, 52, 66);
  const time = rect(p, 'Caixa tempo', { x: 700, y: 50, width: 150, height: 64, fill: '#a066ff', radius: 10 });
  wipe(time, 'x', 10, 24, 46, 58);
  const stripeA = rect(p, 'Cor equipa A', { x: 60, y: 108, width: 190, height: 6, fill: '#e3122b' });
  wipe(stripeA, 'x', 12, 24, 46, 56);
  const stripeB = rect(p, 'Cor equipa B', { x: 450, y: 108, width: 190, height: 6, fill: '#1e7bff' });
  wipe(stripeB, 'x', 14, 26, 46, 56);
  const sep = rect(p, 'Fundo resultado', { x: 250, y: 50, width: 200, height: 64, fill: 'rgba(255,255,255,0.1)' });
  wipe(sep, 'y', 8, 20, 48, 58, 0.5);
  const tA = text(p, 'Equipa A', { x: 60, y: 50, width: 190, height: 64, text: 'LEÕES', fontSize: 30, fontWeight: '800', align: 'center', fontFamily: COND, autoFit: true }, { key: '_equipaA', label: 'Equipa A' });
  fadeSlide(tA, 12, 24, 44, 52, 0, 20);
  const sA = text(p, 'Golos A', { x: 250, y: 50, width: 100, height: 64, text: '2', fontSize: 40, fontWeight: '800', align: 'center' }, { key: '_golosA', label: 'Golos A' });
  fadeSlide(sA, 14, 26, 44, 52, 0, 20);
  const sB = text(p, 'Golos B', { x: 350, y: 50, width: 100, height: 64, text: '1', fontSize: 40, fontWeight: '800', align: 'center' }, { key: '_golosB', label: 'Golos B' });
  fadeSlide(sB, 15, 27, 44, 52, 0, 20);
  const tB = text(p, 'Equipa B', { x: 450, y: 50, width: 190, height: 64, text: 'DRAGÕES', fontSize: 30, fontWeight: '800', align: 'center', fontFamily: COND, autoFit: true }, { key: '_equipaB', label: 'Equipa B' });
  fadeSlide(tB, 16, 28, 44, 52, 0, 20);
  const per = text(p, 'Parte', { x: 640, y: 50, width: 60, height: 64, text: '2ª', fontSize: 24, fontWeight: '700', align: 'center', color: '#b8b6c6' }, { key: '_parte', label: 'Parte' });
  fadeSlide(per, 18, 30, 44, 52, 0, 20);
  const tm = text(p, 'Tempo', { x: 700, y: 50, width: 150, height: 64, text: "67'", fontSize: 34, fontWeight: '800', align: 'center' }, { key: '_tempo', label: 'Tempo de jogo' });
  fadeSlide(tm, 20, 32, 42, 50, 0, 20);
  p.actions = [{ frame: 40, type: 'outro' }];
  return finish(p);
}

/* ------------------------------------------------------------------ */
/* 6. Abertura desportiva (ecrã inteiro)                               */
/* ------------------------------------------------------------------ */
function sportIntro() {
  const p = project('abertura-desporto', 150);
  const bg = rect(p, 'Fundo', { x: 0, y: 0, width: 1920, height: 1080, fill: 'radial-gradient(circle, #1b1440 0%, #07060f 75%)' });
  k(bg, 'opacity', [[0, 0, 'easeOut'], [10, 1], [124, 1, 'easeIn'], [140, 0]]);
  const colors = ['#a066ff', '#ff4d6a', '#ffffff'];
  colors.forEach((c, i) => {
    const s = rect(p, 'Faixa ' + (i + 1), { x: -600, y: 820 + i * 90, width: 3200, height: i === 2 ? 14 : 60, fill: c, rotation: -12, opacity: i === 2 ? 0.8 : 0.9 });
    k(s, 'x', [[4 + i * 4, -3400, 'easeOutExpo'], [34 + i * 4, -600, 'linear'], [110, -500, 'easeInExpo'], [128 + i * 3, 2200]]);
  });
  const t = text(p, 'Título', { x: 160, y: 380, width: 1600, height: 200, text: 'FINAL DA TAÇA', fontSize: 150, fontWeight: '800', align: 'center', fontFamily: COND, letterSpacing: 6, autoFit: true, shadowColor: 'rgba(0,0,0,0.6)', shadowY: 8, shadowBlur: 24 }, { key: '_titulo', label: 'Título' });
  k(t, 'opacity', [[30, 0, 'easeOut'], [46, 1], [104, 1, 'easeIn'], [118, 0]]);
  k(t, 'scaleX', [[30, 1.35, 'easeOutExpo'], [56, 1], [104, 1, 'easeInExpo'], [118, 0.9]]);
  k(t, 'scaleY', [[30, 1.35, 'easeOutExpo'], [56, 1], [104, 1, 'easeInExpo'], [118, 0.9]]);
  k(t, 'letterSpacing', [[30, 40, 'easeOutExpo'], [64, 6]]);
  const sub = text(p, 'Subtítulo', { x: 360, y: 590, width: 1200, height: 70, text: 'Estádio Nacional  ·  20:45', fontSize: 40, fontWeight: '500', align: 'center', color: '#d9c8ff', autoFit: true }, { key: '_subtitulo', label: 'Subtítulo' });
  fadeSlide(sub, 50, 66, 100, 112, 0, 30);
  const line = rect(p, 'Linha', { x: 760, y: 580, width: 400, height: 4, fill: '#a066ff' });
  wipe(line, 'x', 44, 62, 100, 112, 0.5);
  p.actions = [{ frame: 72, type: 'outro' }];
  // a saída começa no Outro: encaixar os tempos de saída a partir do frame 72
  shiftOut(p, 100, 72);
  p.duration = 150 - 28 + 4;
  p.layers.forEach((l) => { l.end = p.duration - 1; });
  return finish(p);
}

/** Puxa todos os keyframes a partir de "from" para começarem em "to". */
function shiftOut(p, from, to) {
  const d = to - from;
  p.layers.forEach((l) => {
    Object.keys(l.tracks).forEach((prop) => l.tracks[prop].forEach((kf) => { if (kf.frame >= from) kf.frame += d; }));
  });
}

/* ------------------------------------------------------------------ */
/* 7. "Ao vivo" no canto (com ciclo)                                   */
/* ------------------------------------------------------------------ */
function liveBug() {
  const p = project('ao-vivo-canto', 70);
  const pill = rect(p, 'Fundo', { x: 1560, y: 60, width: 280, height: 60, fill: 'rgba(12,12,18,0.9)', radius: 30 });
  k(pill, 'scaleX', [[0, 0, 'easeOutBack'], [14, 1], [56, 1, 'easeInExpo'], [68, 0]]);
  pill.props.originX = 1;
  const dot = ellipse(p, 'Ponto', { x: 1584, y: 80, width: 20, height: 20, fill: '#ff2a3d' });
  k(dot, 'opacity', [[6, 0], [12, 1], [24, 0.25, 'easeInOut'], [36, 1], [54, 1], [60, 0]]);
  const t = text(p, 'Texto', { x: 1614, y: 60, width: 210, height: 60, text: 'AO VIVO', fontSize: 28, fontWeight: '800', fontFamily: COND, letterSpacing: 3 }, { key: '_texto', label: 'Texto' });
  fadeSlide(t, 8, 18, 50, 58, 20);
  // ciclo: o ponto pisca enquanto está no ar (12 → 36); o Stop salta para o Outro
  p.actions = [{ frame: 36, type: 'loop', to: 12 }, { frame: 50, type: 'outro' }];
  return finish(p);
}

/* ------------------------------------------------------------------ */

const EXAMPLES = [
  { file: 'lower-third.json', title: 'Lower third', desc: 'Nome e cargo com barra e fundo que abrem da esquerda.', category: 'Oráculos' },
  { file: 'lower-third-moderno.json', title: 'Lower third moderno', desc: 'Faixa branca com sigla, nome e cargo; entra por camadas.', category: 'Oráculos', make: lowerThird2 },
  { file: 'noticias-ultima-hora.json', title: 'Notícias · última hora', desc: 'Etiqueta, título, resumo e logótipo do canal.', category: 'Notícias', make: news },
  { file: 'rodape-noticias.json', title: 'Rodapé que corre', desc: 'Crawler com texto a correr em ciclo até ao Stop.', category: 'Notícias', make: crawler, thumbFrame: 330 },
  { file: 'previsao-do-tempo.json', title: 'Previsão do tempo', desc: 'Três dias com ícone, máxima e mínima; cidade editável.', category: 'Meteorologia', make: weather },
  { file: 'marcador-desporto.json', title: 'Marcador desportivo', desc: 'Equipas, resultado, parte e tempo de jogo no canto.', category: 'Desporto', make: scorebug },
  { file: 'abertura-desporto.json', title: 'Abertura desportiva', desc: 'Ecrã inteiro com faixas, título e subtítulo.', category: 'Desporto', make: sportIntro },
  { file: 'ao-vivo-canto.json', title: '"Ao vivo" no canto', desc: 'Indicador com ponto a piscar em ciclo enquanto está no ar.', category: 'Canal', make: liveBug, thumbFrame: 14 }
];

for (const ex of EXAMPLES) {
  if (!ex.make) continue;
  const p = ex.make();
  fs.writeFileSync(path.join(OUT, ex.file), JSON.stringify(p, null, 2) + '\n');
}
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(EXAMPLES.map(({ make, ...rest }) => Object.assign(rest, { thumb: 'thumbs/' + rest.file.replace(/\.json$/, '.jpg') })), null, 2) + '\n');
console.log('Exemplos gerados:', EXAMPLES.length);
