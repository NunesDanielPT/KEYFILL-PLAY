'use strict';
/** Compara versões x.y.z (aceita "v" no início). */
function parse(v) {
  return String(v || '').replace(/^v/i, '').split(/[.-]/).slice(0, 3).map((n) => parseInt(n, 10) || 0);
}

/** true se a for mais recente do que b. */
function newer(a, b) {
  const x = parse(a), y = parse(b);
  for (let i = 0; i < 3; i++) {
    if (x[i] > y[i]) return true;
    if (x[i] < y[i]) return false;
  }
  return false;
}

module.exports = { parse, newer };
