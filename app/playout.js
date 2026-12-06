/*
 * KEYFILL PLAY — programa (o que vai para o ar).
 * Cada saída (ecrã HDMI, NDI, DeckLink) e o monitor PGM do operador abrem esta página.
 * Todos recebem os mesmos comandos; cada camada de playout é um iframe com o template exportado.
 *
 * Comandos: { op: 'take'|'next'|'stop'|'update'|'clear'|'clearLayer'|'sync'|'ident', ... }
 * Vêm do processo principal (window.kfPlayout) ou do editor (postMessage, no monitor PGM).
 *
 * Parâmetros do endereço: ?mode=fill|key|program  (key = alfa em branco sobre preto;
 * program = fundo preto opaco)
 */
(function () {
  'use strict';
  var q = new URLSearchParams(location.search);
  var mode = q.get('mode') || 'fill';
  if (mode === 'key') document.body.classList.add('key');
  if (mode === 'program') document.body.classList.add('opaque');
  var root = document.getElementById('root');
  var layers = {}; // n.º da camada -> { frame, ready, queue }

  function win(l) { try { return l.frame.contentWindow; } catch (e) { return null; } }

  function call(l, fn, arg) {
    if (!l) return;
    if (!l.ready) { l.queue.push([fn, arg]); return; }
    var w = win(l);
    if (w && typeof w[fn] === 'function') {
      try { w[fn](arg); } catch (e) { console.error('[KEYFILL PLAY] erro no template:', e); }
    }
  }

  function zOrder() {
    Object.keys(layers).forEach(function (n) { layers[n].frame.style.zIndex = String(10 + Number(n)); });
  }

  /** Cria um iframe com o template; chama then(l) quando carregar. */
  function load(n, html, then) {
    var frame = document.createElement('iframe');
    frame.setAttribute('title', 'camada ' + n);
    var l = { frame: frame, ready: false, queue: [] };
    frame.addEventListener('load', function () {
      l.ready = true;
      if (then) then(l);
      l.queue.splice(0).forEach(function (c) { call(l, c[0], c[1]); });
    });
    frame.srcdoc = html;
    root.appendChild(frame);
    return l;
  }

  /** Tira uma camada antiga: anima a saída e remove quando terminar (máx. 15 s). */
  function retire(l) {
    if (!l) return;
    call(l, 'stop');
    var t0 = Date.now();
    var timer = setInterval(function () {
      var w = win(l), done = true;
      try { done = !w || !w.kf || w.kf.state === 'idle'; } catch (e) { done = true; }
      if (done || Date.now() - t0 > 15000) { clearInterval(timer); l.frame.remove(); }
    }, 100);
  }

  function data(d) { return typeof d === 'string' ? d : JSON.stringify(d || {}); }

  var ops = {
    take: function (c) {
      var old = layers[c.layer];
      var l = load(c.layer, c.html, function (l) {
        call(l, 'update', data(c.data));
        call(l, 'play');
      });
      layers[c.layer] = l;
      zOrder();
      if (old) retire(old);
    },
    next: function (c) { call(layers[c.layer], 'next'); },
    stop: function (c) {
      var l = layers[c.layer];
      if (!l) return;
      delete layers[c.layer];
      retire(l);
    },
    update: function (c) { call(layers[c.layer], 'update', data(c.data)); },
    clearLayer: function (c) {
      var l = layers[c.layer];
      if (l) { l.frame.remove(); delete layers[c.layer]; }
    },
    clear: function () {
      Object.keys(layers).forEach(function (n) { layers[n].frame.remove(); });
      layers = {};
      root.innerHTML = '';
    },
    /** Estado completo (ao abrir uma saída a meio): põe já no ar, sem animar. */
    sync: function (c) {
      ops.clear();
      (c.layers || []).forEach(function (s) {
        layers[s.layer] = load(s.layer, s.html, function (l) {
          call(l, 'update', data(s.data));
          call(l, 'show');
        });
      });
      zOrder();
    },
    ident: function (c) {
      document.getElementById('id').textContent = c.text || 'KEYFILL PLAY';
      document.body.classList.toggle('ident', !!c.on);
    }
  };

  function handle(c) {
    if (!c || !ops[c.op]) return;
    try { ops[c.op](c); } catch (e) { console.error('[KEYFILL PLAY] comando falhou:', c.op, e); }
  }

  if (window.kfPlayout) {
    window.kfPlayout.onCommand(handle);
    window.kfPlayout.ready();
  }
  window.addEventListener('message', function (e) {
    if (e.data && e.data.kfPlayout) handle(e.data.kfPlayout);
  });
  window.__playout = { handle: handle, layers: function () { return layers; } };
})();
