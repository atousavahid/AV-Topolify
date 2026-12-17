(function () {
  var root = document.documentElement;
  var get = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var THEME_COLOR = { dark: '#0b0d10', black: '#000000', light: '#eef2f7' };

  function resolveTheme(pref) {
    if (pref === 'dark' || pref === 'black' || pref === 'light') return pref;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  function applyTheme(pref) {
    var t = resolveTheme(pref || 'auto');
    root.setAttribute('data-theme', t);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', THEME_COLOR[t]);
  }
  function applyAccent(a) { root.setAttribute('data-accent', a || 'green'); }

  if (get('topolify_reduce_motion') === '1') root.classList.add('reduce-motion');
  applyAccent(get('topolify_accent'));
  applyTheme(get('topolify_theme') || 'dark');
  document.addEventListener('DOMContentLoaded', function () { applyTheme(get('topolify_theme') || 'dark'); });
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: light)');
    var onChange = function () { if (get('topolify_theme') === 'auto') applyTheme('auto'); };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
  }
  window.TopolifyPrefs = { applyTheme: applyTheme, applyAccent: applyAccent };
})();
