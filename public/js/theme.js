// Two themes, set on <html> before first paint (this script is loaded in <head>, not deferred):
//   data-theme   the page: light or dark, always the visitor's system setting.
//   data-screen  the phone screen: light, dark or night. It matches the page until the
//                visitor picks one with the switch by the phone; the pick is remembered,
//                and picking what the page would give anyway goes back to following it.
// For screenshots, ?theme=light|dark forces the page and ?screen=light|dark|night the phone.
(function () {
  var KEY = 'aelos-screen-theme';
  var PAGE = { light: '#eef1f3', dark: '#080b0f' }; // browser chrome colour per page theme
  var SCREEN = { light: 1, dark: 1, night: 1 };
  var root = document.documentElement;
  var system = matchMedia('(prefers-color-scheme: light)');
  var query = new URLSearchParams(location.search);
  var forcedPage = PAGE[query.get('theme')] ? query.get('theme') : null;
  var forcedScreen = SCREEN[query.get('screen')] ? query.get('screen') : null;

  function stored() {
    try { var t = localStorage.getItem(KEY); return SCREEN[t] ? t : null; } catch (e) { return null; }
  }
  function pageTheme() { return forcedPage || (system.matches ? 'light' : 'dark'); }
  function apply() {
    var page = pageTheme();
    // A page whose switch is hidden (<html data-switch="off">) ignores a remembered pick,
    // so nobody is left on a theme they can no longer change.
    var screen = forcedScreen || (root.dataset.switch === 'off' ? null : stored()) || page;
    root.dataset.theme = page;
    root.dataset.screen = screen;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = PAGE[page];
    var buttons = document.querySelectorAll('[data-screen-set]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute('aria-pressed', String(buttons[i].dataset.screenSet === screen));
    }
  }

  apply();
  system.addEventListener('change', apply);

  document.addEventListener('DOMContentLoaded', function () {
    apply(); // mark the active button now that the switch exists
    document.addEventListener('click', function (e) {
      var button = e.target.closest && e.target.closest('[data-screen-set]');
      if (!button) return;
      var pick = button.dataset.screenSet;
      forcedScreen = null;
      try {
        if (pick === pageTheme()) localStorage.removeItem(KEY); else localStorage.setItem(KEY, pick);
      } catch (err) { forcedScreen = pick; /* private mode: the pick still applies for this visit */ }
      apply();
    });
  });
})();
