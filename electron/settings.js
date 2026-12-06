'use strict';
/*
 * Definições do KEYFILL PLAY (userData/settings.json).
 * Lidas de forma síncrona no arranque (a aceleração por hardware tem de ser decidida antes
 * de a app ficar pronta) e aplicadas no processo principal (prioridade do processador).
 */
const fs = require('fs');
const os = require('os');

const DEFAULTS = {
  general: {
    theme: 'dark',            // dark | medium | light
    startMode: 'create',      // create | operate
    reopenLast: false,        // reabrir o último projeto ao arrancar
    autosaveMinutes: 0,       // 0 = desligado
    confirmOnClose: true
  },
  updates: {
    checkOnStart: true,
    autoDownload: false       // descarregar sozinho quando há versão nova
  },
  performance: {
    priority: 'normal',       // low | belowNormal | normal | aboveNormal | high
    hardwareAcceleration: true
  },
  projects: {
    width: 1920,
    height: 1080,
    fps: 50,
    duration: 200
  },
  operate: {
    advance: true,            // avançar a seleção depois do TAKE
    autoStartOutputs: [],     // ids das saídas a ligar ao abrir o modo Operar
    mainOutput: '',           // saída principal (destacada e ligada primeiro)
    confirmClear: true
  },
  outputDefaults: {
    decklinkDevice: 0,
    decklinkMode: '1080i50',
    decklinkKeyer: 'external',
    ndiName: 'KEYFILL PLAY',
    ndiResolution: '1920x1080',
    ndiFps: '50',
    screenSignal: 'fill'
  },
  lastProject: ''
};

const PRIORITIES = {
  low: 'PRIORITY_LOW',
  belowNormal: 'PRIORITY_BELOW_NORMAL',
  normal: 'PRIORITY_NORMAL',
  aboveNormal: 'PRIORITY_ABOVE_NORMAL',
  high: 'PRIORITY_HIGH'
};

function merge(base, over) {
  const out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
  if (!over || typeof over !== 'object') return out;
  for (const k of Object.keys(over)) {
    const b = base ? base[k] : undefined;
    const v = over[k];
    if (b && typeof b === 'object' && !Array.isArray(b) && v && typeof v === 'object' && !Array.isArray(v)) out[k] = merge(b, v);
    else if (v !== undefined) out[k] = v;
  }
  return out;
}

class Settings {
  constructor(file) {
    this.file = file;
    let saved = {};
    try { saved = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { /* primeira vez */ }
    this.data = merge(DEFAULTS, saved);
  }

  get() { return JSON.parse(JSON.stringify(this.data)); }

  set(partial) {
    this.data = merge(this.data, partial);
    try { fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2)); } catch (e) { /* disco cheio? */ }
    return this.get();
  }

  reset() {
    this.data = merge(DEFAULTS, { lastProject: this.data.lastProject });
    return this.set({});
  }

  /** Aplica a prioridade a todos os processos da app (principal, janelas, GPU) e aos extra (kfout). */
  applyPriority(pids) {
    const name = PRIORITIES[this.data.performance.priority] || PRIORITIES.normal;
    const value = os.constants.priority[name];
    const errors = [];
    for (const pid of pids) {
      try { os.setPriority(pid, value); } catch (e) { errors.push(pid); }
    }
    return errors;
  }
}

module.exports = { Settings, DEFAULTS, PRIORITIES };
