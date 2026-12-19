// Every tunable number in the showcase lives here. SCHEMA describes each one
// (label, range, default); S holds the live values; buildPanel() draws the
// control panel. Non-default values are mirrored into the URL so a look can be
// reloaded, shared, or frozen with ?t=<seconds> for a still.

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// [key, label, min, max, step, default, unit]  (booleans: [key, label, default])
export const SCHEMA = [
  { title: 'Camera', open: true, items: [
    ['drift', 'Drift', !reducedMotion],
    ['yaw', 'Yaw', -70, 70, 0.5, -26.5, '°'],
    ['pitch', 'Pitch', -50, 60, 0.5, 6, '°'],
    ['roll', 'Roll', -45, 45, 0.5, 5, '°'],
    ['yawSwing', 'Yaw swing', 0, 60, 0.5, 0, '°'],
    ['pitchSwing', 'Pitch swing', 0, 30, 0.5, 0, '°'],
    ['yawPeriod', 'Yaw period', 3, 90, 0.5, 21, 's'],
    ['pitchPeriod', 'Pitch period', 3, 90, 0.5, 28, 's'],
    ['pointer', 'Pointer pull', 0, 3, 0.05, 1, '×'],
    ['persp', 'Lens distance', 400, 5000, 50, 1500, 'px'],
    ['zoom', 'Zoom', 0.4, 1.8, 0.01, 1, '×'],
  ] },
  { title: 'Layer depth', open: true, items: [
    ['depth', 'All layers', 0, 4, 0.01, 2, '×'],
    ['gDial', 'Dial ring', 0, 4, 0.05, 0.2, '×'],
    ['gMarkers', 'Wind arrows', 0, 4, 0.05, 0.3, '×'],
    ['gReadouts', 'Wind readouts', 0, 4, 0.05, 0.1, '×'],
    ['gTiles', 'Tiles', 0, 4, 0.05, 0.1, '×'],
    ['gPilot', 'Autopilot', 0, 4, 0.05, 0.1, '×'],
    ['gChrome', 'Header', 0, 4, 0.05, 0.1, '×'],
  ] },
  { title: 'Phone', open: true, items: [
    ['thick', 'Thickness', 0, 80, 1, 44, 'px'],
  ] },
  { title: 'Conditions', items: [
    ['speed', 'Time speed', 0, 5, 0.05, 1, '×'],
    ['tws', 'Wind speed', 2, 35, 0.1, 13.2, 'kt'],
    ['gust', 'Gustiness', 0, 4, 0.05, 1, '×'],
    ['twd', 'Wind direction', 0, 359, 1, 90, '°'],
    ['shift', 'Wind shifts', 0, 4, 0.05, 1, '×'],
    ['stw', 'Boat speed', 0, 12, 0.1, 5.7, 'kt'],
    ['wander', 'Helm wander', 0, 5, 0.05, 1, '×'],
    ['depthMean', 'Water depth', 5, 150, 1, 31, 'ft'],
    ['seabed', 'Seabed relief', 0, 4, 0.05, 1, '×'],
    ['rate', 'Readout interval', 50, 2000, 10, 400, 'ms'],
  ] },
  { title: 'Autopilot', items: [
    ['demo', 'Demo loop', true],
    ['response', 'Turn time', 0.3, 8, 0.1, 1.6, 's'],
    ['hold', 'Resume after tap', 0, 60, 1, 20, 's'],
  ] },
  { title: 'Look', items: [
    ['glow', 'Backdrop glow', 0, 0.6, 0.01, 0.6, ''],
    ['shadow', 'Ground shadow', 0, 1, 0.01, 0.24, ''],
    ['sheen', 'Glass sheen', 0, 4, 0.05, 4, '×'],
  ] },
];

const ITEMS = SCHEMA.flatMap((g) => g.items);
const isBool = (item) => item.length === 3;
const defaultOf = (item) => (isBool(item) ? item[2] : item[5]);

export const S = { paused: false };
const query = new URLSearchParams(location.search);
for (const item of ITEMS) {
  const raw = query.get(item[0]);
  S[item[0]] = raw == null ? defaultOf(item) : isBool(item) ? raw === '1' : Number(raw);
}

let urlTimer;
function syncUrl() {
  clearTimeout(urlTimer);
  urlTimer = setTimeout(() => {
    const q = new URLSearchParams();
    if (query.has('t')) q.set('t', query.get('t'));
    for (const item of ITEMS) {
      const v = S[item[0]];
      if (v !== defaultOf(item)) q.set(item[0], isBool(item) ? (v ? '1' : '0') : String(v));
    }
    const qs = q.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : ''));
  }, 250);
}

export function buildPanel(host, onChange) {
  const make = (tag, props = {}, ...kids) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids);
    return node;
  };
  const inputs = new Map();
  const changed = () => { onChange(); syncUrl(); };

  const pause = make('button', { type: 'button', textContent: 'Pause' });
  pause.addEventListener('click', () => {
    S.paused = !S.paused;
    pause.textContent = S.paused ? 'Play' : 'Pause';
    pause.setAttribute('aria-pressed', String(S.paused));
  });
  const reset = make('button', { type: 'button', textContent: 'Reset' });
  reset.addEventListener('click', () => {
    for (const item of ITEMS) S[item[0]] = defaultOf(item);
    for (const refresh of inputs.values()) refresh();
    changed();
  });
  const copy = make('button', { type: 'button', textContent: 'Copy link' });
  copy.addEventListener('click', async () => {
    clearTimeout(urlTimer);
    syncUrl();
    await new Promise((r) => setTimeout(r, 300));
    try { await navigator.clipboard.writeText(location.href); copy.textContent = 'Copied'; }
    catch { copy.textContent = 'See address bar'; }
    setTimeout(() => { copy.textContent = 'Copy link'; }, 1600);
  });

  const body = make('div', { className: 'panel-body' }, make('div', { className: 'panel-actions' }, pause, reset, copy));

  for (const group of SCHEMA) {
    const details = make('details', { open: Boolean(group.open) }, make('summary', { textContent: group.title }));
    for (const item of group.items) {
      const [key, label] = item;
      const id = `set-${key}`;
      if (isBool(item)) {
        const box = make('input', { type: 'checkbox', id });
        box.addEventListener('change', () => { S[key] = box.checked; changed(); });
        inputs.set(key, () => { box.checked = S[key]; });
        details.append(make('div', { className: 'row check' }, make('label', { htmlFor: id, textContent: label }), box));
      } else {
        const [, , min, max, step, , unit] = item;
        const range = make('input', { type: 'range', id, min, max, step });
        const num = make('input', { type: 'number', min, max, step, ariaLabel: `${label} value` });
        const set = (v) => {
          if (Number.isNaN(v)) return;
          S[key] = Math.min(max, Math.max(min, v));
          range.value = S[key]; if (document.activeElement !== num) num.value = S[key];
          changed();
        };
        range.addEventListener('input', () => set(Number(range.value)));
        num.addEventListener('input', () => set(num.valueAsNumber));
        num.addEventListener('blur', () => { num.value = S[key]; });
        range.addEventListener('dblclick', () => set(defaultOf(item)));
        inputs.set(key, () => { range.value = S[key]; num.value = S[key]; });
        details.append(make('div', { className: 'row' },
          make('label', { htmlFor: id, textContent: label }), range, num, make('span', { className: 'unit', textContent: unit })));
      }
    }
    body.append(details);
  }
  for (const refresh of inputs.values()) refresh();

  const toggle = make('button', { type: 'button', className: 'panel-toggle', textContent: 'Controls' });
  const setOpen = (open) => {
    host.classList.toggle('open', open);
    document.body.classList.toggle('panel-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  };
  toggle.addEventListener('click', () => setOpen(!host.classList.contains('open')));
  host.append(toggle, body);
  setOpen(innerWidth >= 900);
  onChange();
}
