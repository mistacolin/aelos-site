// Light / dark / night. Loaded in <head> (not deferred) so the theme is set before first paint.
// Default: follow the system light/dark setting. A pick from the switch is remembered;
// picking the theme the system would give anyway goes back to following the system.
// ?theme=light|dark|night forces one for a single visit (handy for screenshots).
(function () {
  var KEY = 'aelos-theme';
  var PAGE = { light: '#eef1f3', dark: '#080b0f', night: '#070302' }; // browser chrome colour per theme
  var root = document.documentElement;
  var system = matchMedia('(prefers-color-scheme: light)');
  var forced = new URLSearchParams(location.search).get('theme');
  if (!PAGE[forced]) forced = null;

  function stored() {
    try { var t = localStorage.getItem(KEY); return PAGE[t] ? t : null; } catch (e) { return null; }
  }
  function systemTheme() { return system.matches ? 'light' : 'dark'; }
  function apply(theme) {
    root.dataset.theme = theme;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = PAGE[theme];
    var buttons = document.querySelectorAll('[data-theme-set]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute('aria-pressed', String(buttons[i].dataset.themeSet === theme));
    }
  }

  apply(forced || stored() || systemTheme());
  system.addEventListener('change', function () { if (!forced && !stored()) apply(systemTheme()); });

  document.addEventListener('DOMContentLoaded', function () {
    apply(root.dataset.theme); // mark the active button now that the switch exists
    document.addEventListener('click', function (e) {
      var button = e.target.closest && e.target.closest('[data-theme-set]');
      if (!button) return;
      var theme = button.dataset.themeSet;
      forced = null;
      try {
        if (theme === systemTheme()) localStorage.removeItem(KEY); else localStorage.setItem(KEY, theme);
      } catch (err) { /* private mode: the pick still applies for this visit */ }
      apply(theme);
    });
  });
})();
