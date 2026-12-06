/* Tema da interface: escuro (quase preto), médio ou claro — como no Photoshop. */
(function () {
  'use strict';
  var THEMES = ['dark', 'medium', 'light'];
  function get() {
    try { var t = localStorage.getItem('keyfill.theme'); if (THEMES.indexOf(t) >= 0) return t; } catch (e) { /* sem storage */ }
    return 'dark';
  }
  function apply(t) {
    document.documentElement.setAttribute('data-theme', t);
    var bs = document.querySelectorAll('[data-theme-set]');
    for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].getAttribute('data-theme-set') === t);
  }
  function set(t) {
    if (THEMES.indexOf(t) < 0) return;
    try { localStorage.setItem('keyfill.theme', t); } catch (e) { /* sem storage */ }
    apply(t);
    if (window.KeyfillTheme && window.KeyfillTheme.onChange) window.KeyfillTheme.onChange(t);
  }
  apply(get());
  document.addEventListener('DOMContentLoaded', function () {
    apply(get());
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-theme-set]');
      if (b) { set(b.getAttribute('data-theme-set')); b.blur(); }
    });
  });
  window.KeyfillTheme = { get: get, set: set, list: THEMES };
})();
