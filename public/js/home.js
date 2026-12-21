// Home page, below the hero.
// 1. Fades each section in as it scrolls into view. The page's <head> adds "reveal-on" to
//    <html> so the sections start hidden only when this script is going to run.
// 2. Builds the live gauges in the section figures. They are the app's gauges drawn flat
//    (css/home.css), and they show the same readings as the phone in the hero: showcase.js
//    runs the simulation and publishes it on the feed in gaugekit.js.

import { buildDial, el, pad3, polar, feed, emit, STBD, PORT } from './gaugekit.js?v=70';

// ---------- reveal ----------
const bands = document.querySelectorAll('.band');
if ('IntersectionObserver' in window) {
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); }
  }, { rootMargin: '0px 0px -12% 0px' });
  bands.forEach((b) => seen.observe(b));
} else {
  bands.forEach((b) => b.classList.add('in'));
}

// ---------- live gauges ----------
const onFrame = [], onReadout = [];
const set = (node, value) => { if (node.textContent !== value) node.textContent = value; };
const html = (parent, cls, inner) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = inner; parent.appendChild(d); return d; };

// The house battery is not part of the phone's simulation; a slow drift stands in for it.
const house = () => 12.74 + 0.09 * Math.sin(performance.now() / 23000) + 0.03 * Math.sin(performance.now() / 5300);

// The DC system is not in the phone's simulation either: solar and load wander, current is the net.
const solar = () => 5.6 + 1.4 * Math.sin(performance.now() / 19000) + 0.4 * Math.sin(performance.now() / 4100);
const load = () => 4.9 + 1.1 * Math.sin(performance.now() / 27000 + 2) + 0.3 * Math.sin(performance.now() / 3300);

// What a value tile can show: label, unit, decimals, and where the reading comes from.
const READINGS = {
  depth: ['Depth', 'ft', 0, (s) => s.depth],
  sog: ['SOG', 'kt', 1, (s) => s.sog],
  stw: ['STW', 'kt', 1, (s) => s.stw],
  tws: ['TWS', 'kt', 1, (s) => s.tws],
  house: ['House', 'V', 1, house],
  batt: ['Batt Volts', 'V', 1, house],
  solar: ['Solar', 'A', 1, () => solar()],
  ah: ['Ah Used', 'Ah', 1, () => (100 - soc()) * 2], // a 200 Ah bank, so it agrees with the SoC dial
  current: ['Current', 'A', 1, () => solar() - load()],
  rpm: ['RPM', '', 0, () => Math.round((1840 + 45 * Math.sin(performance.now() / 15000) + 12 * Math.sin(performance.now() / 2700)) / 10) * 10],
  fuelp: ['Fuel', '%', 0, () => TANKS.fuel[2]()], // tank levels as plain number tiles
  waterp: ['Water', '%', 0, () => TANKS.water[2]()],
  hdg: ['Heading', '°M', 0, (s) => s.hdg, pad3],
  awa: ['AWA', '°', 0, (s) => Math.abs(s.awa)],
  // more readings for the wide tablet pages
  vmg: ['VMG', 'kt', 1, (s) => s.stw * 0.78],
  temp: ['Sea Temp', '°F', 1, () => 64.2 + 0.4 * Math.sin(performance.now() / 41000)],
  coolant: ['Coolant', '°F', 0, () => 181 + 3 * Math.sin(performance.now() / 30000)],
  oil: ['Oil', 'psi', 0, () => 52 + 2 * Math.sin(performance.now() / 21000 + 1)],
  hours: ['Engine Hours', 'h', 1, () => 1284.6],
  load: ['DC Load', 'A', 1, () => load()],
  alt: ['Alternator', 'A', 0, () => 38 + 4 * Math.sin(performance.now() / 17000 + 2)],
};
const show = (key, v) => (READINGS[key][4] ? READINGS[key][4](v) : v.toFixed(READINGS[key][2]));
const extremes = {};

function compass(host, corners) {
  const svg = el(host, 'svg', { viewBox: corners ? '-180 -180 360 360' : '-157 -157 314 314', class: 'ap-dial' });
  const g = (cls) => el(svg, 'g', cls ? { class: cls } : {});
  buildDial({ track: g(), sectors: g(), ticks: g() });
  el(svg, 'path', { d: 'M-36,-14 Q-33,-52 0,-85 Q33,-52 36,-14', fill: 'none', stroke: 'var(--a-num-dim)', 'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.4 });
  const mark = g('soft');
  el(mark, 'circle', { cx: 0, cy: -141, r: 10.5, fill: 'var(--a-wind-t)' });
  el(mark, 'text', { x: 0.5, y: -136.3, 'text-anchor': 'middle', class: 'mark-letter t' }, 'T');
  const needle = g('hard');
  el(needle, 'path', { d: 'M0,-143 L16,-126 L0,-48 L-16,-126 Z', fill: 'var(--a-wind-a)' });
  el(needle, 'text', { x: 0.5, y: -111.6, 'text-anchor': 'middle', class: 'mark-letter a' }, 'A');
  const centre = el(svg, 'text', { 'text-anchor': 'middle', y: 14, class: 'ap-c' });
  const aws = el(centre, 'tspan', { class: 'n' }, '16.1');
  el(centre, 'tspan', { class: 'u', dx: 4 }, 'kt');
  el(svg, 'text', { 'text-anchor': 'middle', y: 34, class: 'ap-k' }, 'AWS');
  onFrame.push(({ s }) => {
    needle.setAttribute('transform', `rotate(${s.awa.toFixed(2)})`);
    mark.setAttribute('transform', `rotate(${s.twa.toFixed(2)})`);
  });
  onReadout.push(({ s }) => set(aws, s.aws.toFixed(1)));
  if (!corners) return;

  // The four corner readouts, placed as on the phone.
  const corner = (right, bottom, label, angle) => {
    const x = right ? 180 : -180, anchor = right ? 'end' : 'start';
    el(svg, 'text', { x, y: bottom ? 135 : -165, 'text-anchor': anchor, class: 'ap-k' }, label);
    const v = el(svg, 'text', { x, y: bottom ? 164 : -136, 'text-anchor': anchor, class: 'ap-v' });
    const n = el(v, 'tspan', { class: 'n' });
    if (!angle) { el(v, 'tspan', { class: 'u', dx: 4 }, 'kt'); return [n]; }
    el(v, 'tspan', { class: 'd', dy: -7 }, '°');
    return [n, el(v, 'tspan', { class: 's', dy: 7, dx: -7 }, 'M')];
  };
  const [twd] = corner(false, false, 'TWD', true);
  const [awa, awaSide] = corner(true, false, 'AWA', true);
  const [tws] = corner(false, true, 'TWS', false);
  const [twa, twaSide] = corner(true, true, 'TWA', true);
  onReadout.push(({ s }) => {
    set(twd, pad3(s.twd)); set(tws, s.tws.toFixed(1));
    set(awa, pad3(Math.abs(s.awa))); set(awaSide, s.awa >= 0 ? 'S' : 'P');
    set(twa, pad3(Math.abs(s.twa))); set(twaSide, s.twa >= 0 ? 'S' : 'P');
  });
}

function tile(row, spec) {
  // "depth@2x2" is a Depth tile two cells wide and two tall (grid layouts only)
  const [key, size] = spec.split('@');
  if (key === 'add') { html(row, 'ap-add', '<b>+</b><span>Add a gauge</span>'); return; }
  const stale = key === 'stale';
  const [label, unit] = READINGS[stale ? 'depth' : key];
  const t = html(row, `ap-tile${stale ? ' stale' : ''}`,
    (key === 'depth' ? '<svg class="ap-trend" viewBox="0 0 115 114" preserveAspectRatio="none"><path class="f"/><path class="l"/></svg>' : '') +
    `<div class="ap-cap"><span>${label}</span><u>${unit}</u></div><div class="ap-big"><b>${stale ? '- -' : ''}</b></div>` +
    '<div class="ap-foot"><i>▲</i><span>↓<em></em> ↑<em></em></span></div>');
  if (size) {
    const [w, h] = size.split('x').map(Number);
    t.style.gridColumn = `span ${w}`; t.style.gridRow = `span ${h}`;
    if (w === 2 && h === 2) t.classList.add('x2');
  }
  if (stale) return;
  const big = t.querySelector('.ap-big b'), arrow = t.querySelector('.ap-foot i'), [lo, hi] = t.querySelectorAll('.ap-foot em');
  const line = t.querySelector('.ap-trend .l'), fill = t.querySelector('.ap-trend .f');
  onReadout.push(({ history }) => {
    const e = extremes[key];
    if (size === '2x2') big.style.fontSize = `calc(${Math.min(96, 217 / (0.6 * show(key, e.value).length)).toFixed(1)} * var(--px))`; // fit the digits, as the app does
    set(big, show(key, e.value)); set(lo, show(key, e.lo)); set(hi, show(key, e.hi)); set(arrow, e.up ? '▲' : '▼');
    if (!line) return;
    const min = Math.min(...history) - 2, max = Math.max(...history) + 2;
    const pts = history.map((d, i) => `${(i / 47) * 115},${52 + ((d - min) / (max - min)) * 34}`);
    line.setAttribute('d', 'M' + pts.join(' L'));
    fill.setAttribute('d', `M${pts.join(' L')} L${((history.length - 1) / 47) * 115},114 L0,114 Z`);
  });
}
// Low, high and direction for each reading, worked out once per readout and shared by every tile showing it.
onReadout.push(({ s }) => {
  for (const key in READINGS) {
    const value = READINGS[key][3](s);
    const e = (extremes[key] ??= { lo: value, hi: value, value });
    e.up = value >= e.value; e.value = value; e.lo = Math.min(e.lo, value); e.hi = Math.max(e.hi, value);
  }
});

// ---------- tanks and bars ----------
// Tank levels and the house bank are not in the phone's simulation; slow drifts stand in.
const drift = (base, swing, period, phase = 0) => () => base + swing * Math.sin(performance.now() / period + phase);
const TANKS = {
  fuel: ['Fuel', 'M16.62 21V6.45C16.62 4.43 15.36 3 13.34 3H7.55C5.53 3 4.27 4.43 4.27 6.45V21M3.01 21H17.88M19.14 6.64L20.99 8.49V16.02C20.99 16.64 20.49 17.15 19.87 17.15 19.25 17.15 18.74 16.64 18.74 16.02V14.59C18.74 13.97 18.24 13.46 17.61 13.46H16.62M9.21 17.5H11.68M8.39 6.46H12.49C13.36 6.46 13.89 7.07 13.89 7.93V10.26C13.89 11.12 13.36 11.73 12.49 11.73H8.39C7.53 11.73 6.99 11.12 6.99 10.26V7.93C6.99 7.07 7.53 6.46 8.39 6.46ZM11.04 9.2L10.17 11.73', drift(63, 2.4, 41000)],
  water: ['Water', 'M12 2.7l5.7 5.7a8 8 0 1 1-11.4 0L12 2.7zM5.5 13.6h13', drift(82, 2.6, 33000, 2)],
  waste: ['Waste', 'M12 2.7l5.7 5.7a8 8 0 1 1-11.4 0L12 2.7zM5.5 13.6h13M6.4 16.4h11.2M7.8 19.2h8.4', drift(31, 2.2, 37000, 4)],
};
function level(block, spec) {
  const [label, icon, read] = TANKS[spec.split('@')[0]];
  const inner = `<div class="in"><svg viewBox="0 0 24 24"><path d="${icon}"/></svg><b></b></div>`;
  const t = html(block, 'ap-tile ap-level', `<div class="ap-cap"><span>${label}</span><u>%</u></div><div class="trk">${inner}<div class="fill">${inner}</div></div>`);
  t.style.gridRow = 'span 2';
  const fill = t.querySelector('.fill'), nums = t.querySelectorAll('b');
  onReadout.push(() => {
    const v = Math.round(read());
    fill.style.height = `${v}%`;
    nums.forEach((n) => set(n, String(v)));
  });
}
// A small round dial (the app's ringless radial, 1x1): a 270 degree band that fills with the
// reading, with the number in the middle.
const soc = drift(87, 3, 52000, 1);
function dial(block) {
  const R = 39.4, sweep = `M${57.5 + polar(R, -135)[0]},${69 + polar(R, -135)[1]} A${R},${R} 0 1 1 ${57.5 + polar(R, 135)[0]},${69 + polar(R, 135)[1]}`;
  const t = html(block, 'ap-tile ap-ring', `<div class="ap-cap"><span>SoC</span><u>%</u></div><svg viewBox="0 0 115 115"><path class="t" d="${sweep}"/><path class="f" d="${sweep}" pathLength="100"/><text x="57.5" y="69"></text></svg>`);
  const fill = t.querySelector('.f'), value = t.querySelector('text');
  onReadout.push(() => {
    const v = Math.round(soc());
    fill.setAttribute('stroke-dasharray', `${v} 100`);
    set(value, String(v));
  });
}

// A switch tile (digital switching in the app): shows the state and flips when tapped.
function toggle(block) {
  const t = html(block, 'ap-tile ap-switch', '<div class="ap-cap"><span>Alt Force Float</span></div><strong>On</strong><button type="button" role="switch" aria-checked="true" aria-label="Alt Force Float"><i></i></button>');
  const state = t.querySelector('strong'), button = t.querySelector('button');
  button.addEventListener('click', () => {
    const on = button.getAttribute('aria-checked') !== 'true';
    button.setAttribute('aria-checked', String(on));
    state.textContent = on ? 'On' : 'Off';
  });
}

const GLYPH = { '-10': 'M17 16L13 12 17 8M11 16L7 12 11 8', '-1': 'M15 19L8 12 15 5', 1: 'M9 5L16 12 9 19', 10: 'M13 8L17 12 13 16M7 8L11 12 7 16' };
const POWER = '<svg viewBox="0 0 24 24"><path d="M16.9 6.16C18.66 7.59 19.79 9.76 19.79 12.21 19.79 16.51 16.3 20 12 20 7.7 20 4.21 16.51 4.21 12.21 4.21 9.76 5.34 7.59 7.1 6.16M12 4V10.79"/></svg>';
function pilotPanel(host) {
  const key = (delta, left) => `<button type="button" class="ap-key" style="--l:calc(${left} * var(--px))" data-nudge="${delta}" aria-label="Steer ${Math.abs(delta)} degree${Math.abs(delta) > 1 ? 's' : ''} to ${delta < 0 ? 'port' : 'starboard'}"><svg viewBox="0 0 24 24"><path d="${GLYPH[delta]}"/></svg><span>${Math.abs(delta)}°</span></button>`;
  const p = html(host, 'ap-pilot',
    '<div class="ap-rudder"><b class="fill"></b><i data-d="-20"></i><i data-d="-10"></i><i class="mid"></i><i data-d="10"></i><i data-d="20"></i></div>' +
    key(-10, 0) + key(-1, 66) +
    '<div class="ap-hdg"><div class="live"><span>HDG</span><div><b data-hdg>046</b><sup>°</sup><sub>M</sub></div></div>' +
    '<div class="target"><span>PILOT</span><div><b data-target>046</b><sup>°</sup><sub data-ref>M</sub></div></div></div>' +
    key(1, 236) + key(10, 302) +
    `<div class="ap-mode"><button type="button" class="ap-seg power" data-mode="STANDBY" aria-label="Standby">${POWER}</button><button type="button" class="ap-seg" data-mode="AUTO">AUTO</button><button type="button" class="ap-seg" data-mode="WIND">WIND</button></div>` +
    `<div class="ap-pill" aria-hidden="true"><div class="ap-knock"><span class="ap-seg power">${POWER}</span><span class="ap-seg">AUTO</span><span class="ap-seg">WIND</span></div></div>`);
  p.dataset.mode = 'STANDBY';
  const hdg = p.querySelector('[data-hdg]'), target = p.querySelector('[data-target]'), ref = p.querySelector('[data-ref]');
  const bar = p.querySelector('.ap-rudder'), fill = bar.querySelector('.fill'), ticks = bar.querySelectorAll('[data-d]');
  onFrame.push(({ s, pilot }) => {
    const r = s.rudder, half = (Math.abs(r) / 30) * 50, mid = Math.min(1, Math.abs(r));
    fill.style.left = `${r >= 0 ? 50 : 50 - half}%`; fill.style.width = `${half}%`;
    bar.style.setProperty('--tone', r >= 0 ? STBD : PORT);
    bar.style.setProperty('--mid', mid > 0.5 ? (r >= 0 ? STBD : PORT) : 'var(--a-text3)');
    bar.style.setProperty('--mid-o', (0.5 + 0.5 * mid).toFixed(2));
    for (const t of ticks) { const d = Number(t.dataset.d); t.classList.toggle('lit', d > 0 ? r >= d : r <= d); }
    if (p.dataset.mode !== pilot.mode) p.dataset.mode = pilot.mode;
    const wind = pilot.mode === 'WIND';
    set(target, pad3(wind ? Math.abs(pilot.awaLock) : pilot.target));
    set(ref, wind ? (pilot.awaLock >= 0 ? 'S' : 'P') : 'M');
  });
  onReadout.push(({ s }) => set(hdg, pad3(s.hdg)));
  // Taps here steer the same simulated boat as the phone in the hero.
  p.addEventListener('click', (e) => {
    const mode = e.target.closest('[data-mode]'), k = e.target.closest('[data-nudge]');
    if (mode && mode !== p) emit('cmd', { mode: mode.dataset.mode });
    else if (k && p.dataset.mode !== 'STANDBY') emit('cmd', { nudge: Number(k.dataset.nudge) });
  });
  feed.addEventListener('nudge', (e) => {
    const k = p.querySelector(`[data-nudge="${e.detail.delta}"]`);
    k.classList.add('held'); setTimeout(() => k.classList.remove('held'), 190);
  });
}

// The anchor watch plot. The boat lies downwind of her anchor and swings as the wind shifts.
function anchorPlot(host) {
  const R = 112, CX = 180, CY = 150, RADIUS_M = 30;
  const svg = el(host, 'svg', { viewBox: '0 0 360 300', class: 'ap-anchor' });
  el(svg, 'circle', { cx: CX, cy: CY, r: R, class: 'ring' });
  el(svg, 'circle', { cx: CX, cy: CY, r: R / 2, class: 'inner' });
  const trail = el(svg, 'path', { class: 'trail' });
  const rode = el(svg, 'line', { x1: CX, y1: CY, class: 'rode' });
  el(svg, 'circle', { cx: CX, cy: CY, r: 5.5, class: 'mark' });
  const boat = el(svg, 'path', { d: 'M0,-12 C6.5,-4 6.5,6 4,11 L-4,11 C-6.5,6 -6.5,-4 0,-12 Z', class: 'boat' });
  const label = (x, anchor, text) => {
    el(svg, 'text', { x, y: 22, 'text-anchor': anchor, class: 'ap-k' }, text);
    const v = el(svg, 'text', { x, y: 50, 'text-anchor': anchor, class: 'ap-v' });
    const n = el(v, 'tspan', { class: 'n' }); el(v, 'tspan', { class: 'u', dx: 4 }, 'm'); return n;
  };
  set(label(0, 'start', 'Radius'), String(RADIUS_M));
  const dist = label(360, 'end', 'Distance');
  const points = [];
  const where = (s) => {
    const bearing = 222 + (s.twd - 90) * 2.6;            // downwind, with the swing widened so it reads
    const metres = 20.5 + (s.tws - 12) * 0.5;            // the rode stretches a little in the gusts
    const [x, y] = polar((metres / RADIUS_M) * R, bearing);
    return { x: CX + x, y: CY + y, bearing, metres };
  };
  onFrame.push(({ s }) => {
    const b = where(s);
    boat.setAttribute('transform', `translate(${b.x.toFixed(1)} ${b.y.toFixed(1)}) rotate(${(b.bearing + 180 + (s.hdg - 46) * 1.5).toFixed(1)})`);
    rode.setAttribute('x2', b.x.toFixed(1)); rode.setAttribute('y2', b.y.toFixed(1));
  });
  onReadout.push(({ s }) => {
    const b = where(s);
    points.push(`${b.x.toFixed(1)},${b.y.toFixed(1)}`);
    if (points.length > 700) points.shift();
    trail.setAttribute('d', 'M' + points.join(' L'));
    set(dist, b.metres.toFixed(0));
  });
}

// Other gauge types that can sit in a grid, by name.
const GAUGES = { fuel: level, water: level, waste: level, soc: dial, float: toggle };

// ---------- building a page (section 02) ----------
// An empty 3x3 page fills up: a gauge is added, resized, gets its trend line and its low and
// high, and the rest follow. It plays once, shortly after the figure scrolls into view, and
// stops on the finished page. The round button under it (.build-ctl in the same figure)
// pauses and resumes while it plays, and replays it once it is done.
function buildDemo(inner, app) {
  const stage = html(inner, 'ap-build', '<i></i>'.repeat(9));
  const ctl = app.parentElement.querySelector('.build-ctl');
  const add = (make, spec, c, r, w = 1, h = 1) => {
    make(stage, spec);
    const t = stage.lastElementChild;
    t.removeAttribute('style');
    const place = (cc, rr, ww, hh) => { for (const [k, v] of [['--c', cc], ['--r', rr], ['--w', ww], ['--h', hh]]) t.style.setProperty(k, v); };
    place(c, r, w, h);
    return Object.assign(t, { place });
  };
  const depth = add(tile, 'depth', 0, 0);
  const rest = [add(tile, 'sog', 2, 0), add(tile, 'stw', 2, 1), add(dial, 'soc', 0, 2), add(tile, 'hdg', 1, 2), add(tile, 'tws', 2, 2)];
  const all = [depth, ...rest];
  const reset = () => {
    all.forEach((t) => t.classList.remove('in'));
    depth.classList.remove('x2'); depth.classList.add('no-trend', 'no-foot'); depth.place(0, 0, 1, 1);
  };
  const STEPS = [
    [700, () => depth.classList.add('in')],
    [1300, () => { depth.place(0, 0, 2, 2); depth.classList.add('x2'); }],
    [1300, () => depth.classList.remove('no-trend')],
    [1000, () => depth.classList.remove('no-foot')],
    [1100, () => rest[0].classList.add('in')],
    ...rest.slice(1).map((t) => [450, () => t.classList.add('in')]),
    [700, () => {}],
  ];
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window) || !ctl) {
    // no animation: show the finished page, with no control
    depth.place(0, 0, 2, 2); depth.classList.add('x2'); all.forEach((t) => t.classList.add('in'));
    if (ctl) ctl.hidden = true;
    return;
  }
  reset();
  player(ctl, app, STEPS, reset);
}

// The round control under an animation (.build-ctl). The steps ([wait in ms, what to do])
// play once, starting when `watch` is mostly on screen. The button pauses and resumes while
// they play, and once they are done it resets and replays them.
function player(ctl, watch, STEPS, reset) {
  const button = ctl.querySelector('button');
  const LABEL = { pause: 'Pause the animation', play: 'Play the animation', replay: 'Replay the animation' };
  let step = 0, timer = 0;
  const state = (s) => { button.dataset.state = s; button.setAttribute('aria-label', LABEL[s]); };
  const next = () => {
    if (step >= STEPS.length) { state('replay'); return; }
    const [wait, run] = STEPS[step];
    timer = setTimeout(() => { run(); step += 1; next(); }, wait);
  };
  const play = () => { state('pause'); next(); };
  button.addEventListener('click', () => {
    const s = button.dataset.state;
    if (s === 'pause') { clearTimeout(timer); state('play'); }
    else if (s === 'play') play();
    else { reset(); step = 0; play(); }
  });
  const seen = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    seen.disconnect();
    ctl.classList.add('on');
    play();
  }, { threshold: 0.6 });
  seen.observe(watch);
}

// Each .app element lists what it holds in data-app, for example "compass+ tiles:depth,sog,stw".
for (const app of document.querySelectorAll('.app[data-app]')) {
  const inner = html(app, 'app-in', '');
  for (const part of app.dataset.app.split(' ')) {
    const [kind, args] = part.split(':');
    if (kind === 'compass' || kind === 'compass+') compass(inner, kind === 'compass+');
    else if (kind === 'tiles') {
      const keys = args.split(',');
      const row = html(inner, 'ap-tiles', '');
      row.style.setProperty('--n', keys.includes('add') ? 3 : keys.length);
      keys.forEach((k) => tile(row, k));
    } else if (kind === 'grid') {
      // a block three cells wide: tiles flow into it and may span cells ("depth@2x2")
      const block = html(inner, 'ap-grid', '');
      args.split(',').forEach((k) => (GAUGES[k.split('@')[0]] ?? tile)(block, k));
    } else if (kind === 'build') { buildDemo(inner, app);
    } else if (kind === 'pilot') pilotPanel(inner);
    else if (kind === 'anchor') anchorPlot(inner);
    else if (kind === 'dots') html(inner, 'ap-dots', '<i></i><i></i><i></i>');
  }
}

// Connecting to the boat (.feed): three kinds of source on the left, a 3x3 gauge panel on the
// right. Each source lights up in turn, its line runs across, and its row of gauges fills in.
for (const scene of document.querySelectorAll('.feed')) {
  const ctl = scene.parentElement.querySelector('.build-ctl');
  scene.querySelectorAll('.ap-grid > *').forEach((t, i) => { t.dataset.row = Math.floor(i / 3) + 1; t.style.setProperty('--i', i % 3); });
  const all = ['s1', 's2', 's3'];
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window) || !ctl) {
    scene.classList.add(...all);
    if (ctl) ctl.hidden = true;
    continue;
  }
  player(ctl, scene, [
    [700, () => scene.classList.add('s1')],
    [1700, () => scene.classList.add('s2')],
    [1700, () => scene.classList.add('s3')],
    [1300, () => {}],
  ], () => scene.classList.remove(...all));
}

// The autopilot panel's demo: with the round control under it, the panel engages Auto, steps
// the heading, switches to Wind and returns to Standby, as if someone were tapping it. The
// commands go to the same simulated boat as a visitor's own taps, which still work.
for (const panel of document.querySelectorAll('.ap-pilot')) {
  const ctl = panel.closest('.fig')?.querySelector('.build-ctl');
  if (!ctl) continue;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) { ctl.hidden = true; continue; }
  const mode = (m) => () => emit('cmd', { mode: m });
  const steer = (d) => () => emit('cmd', { nudge: d });
  player(ctl, panel, [
    [700, mode('STANDBY')],
    [900, mode('AUTO')],
    [1400, steer(1)], [800, steer(1)],
    [1200, steer(10)],
    [1800, mode('WIND')],
    [1500, steer(-1)], [800, steer(-1)],
    [1800, mode('STANDBY')],
    [500, () => {}],
  ], mode('STANDBY'));
}

// Remote viewing (.relay): the boat's server on the left, an encrypted link, and a phone at
// home on the right. The server lights up, the link runs across, and the gauges fill the phone.
for (const scene of document.querySelectorAll('.relay')) {
  const ctl = scene.parentElement.querySelector('.build-ctl');
  scene.querySelectorAll('.ap-grid > *').forEach((t, i) => t.style.setProperty('--i', i));
  const all = ['s1', 's2', 's3'];
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window) || !ctl) {
    scene.classList.add(...all);
    if (ctl) ctl.hidden = true;
    continue;
  }
  player(ctl, scene, [
    [700, () => scene.classList.add('s1')],
    [800, () => scene.classList.add('s2')],
    [1100, () => scene.classList.add('s3')],
    [1900, () => {}],
  ], () => scene.classList.remove(...all));
}

// Syncing between devices (.sync): a phone with a gauge page; a tablet slides out from behind
// it and the same gauges pop in there. Plays once when scrolled to, with the round control.
for (const scene of document.querySelectorAll('.sync')) {
  const ctl = scene.parentElement.querySelector('.build-ctl');
  scene.querySelectorAll('.tablet .ap-grid > *').forEach((t, i) => t.style.setProperty('--i', i));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window) || !ctl) {
    scene.classList.add('s1', 's2');
    if (ctl) ctl.hidden = true;
    continue;
  }
  player(ctl, scene, [
    [700, () => scene.classList.add('s1')],
    [1000, () => scene.classList.add('s2')],
    [1800, () => {}],
  ], () => scene.classList.remove('s1', 's2'));
}

// Pages side by side (.panes): a tablet held upright with one page turns to landscape, and two
// more pages appear beside the first. Plays once when scrolled to, with the round control.
for (const scene of document.querySelectorAll('.panes')) {
  const ctl = scene.parentElement.querySelector('.build-ctl');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window) || !ctl) {
    scene.classList.add('s1', 's2');
    if (ctl) ctl.hidden = true;
    continue;
  }
  player(ctl, scene, [
    [1500, () => scene.classList.add('s1')],
    [1250, () => scene.classList.add('s2')],
    [1300, () => {}],
  ], () => scene.classList.remove('s1', 's2'));
}

// A theme switch above a gauge: its buttons set the theme of the app panel in the same figure
// only. Until one is picked, the panel follows the page like every other gauge.
for (const group of document.querySelectorAll('.modes')) {
  const panels = group.parentElement.querySelectorAll('.app');
  const seg = group.querySelector('.modes-seg');
  const buttons = [...group.querySelectorAll('[data-gauge-set]')];
  const show = (theme) => {
    buttons.forEach((b, i) => {
      const on = b.dataset.gaugeSet === theme;
      b.setAttribute('aria-pressed', String(on));
      if (on) seg.style.setProperty('--pick', i);
    });
  };
  show(document.documentElement.dataset.screen);
  group.addEventListener('click', (e) => {
    const b = e.target.closest('[data-gauge-set]');
    if (!b) return;
    panels.forEach((p) => { p.dataset.screen = b.dataset.gaugeSet; });
    show(b.dataset.gaugeSet);
  });
}

// A carousel of app panels (.reel): swipe or use the dots. It advances by itself every few
// seconds until the visitor touches it, and not at all if they prefer reduced motion.
for (const reel of document.querySelectorAll('.reel')) {
  const track = reel.querySelector('.reel-track');
  const slides = [...track.children];
  const dots = html(reel, 'reel-dots', slides.map((s, i) => `<button type="button" aria-label="${s.dataset.name || `Gauges ${i + 1}`}"></button>`).join(''));
  dots.setAttribute('role', 'group'); dots.setAttribute('aria-label', 'Gauge examples');
  const buttons = [...dots.children];
  // While it runs by itself (class "running"), the active dot fills over DWELL ms and the reel
  // then moves on. Each change of slide restarts both, so the fill and the move stay in step.
  const DWELL = 4500;
  let current = -1, timer = 0, auto = !matchMedia('(prefers-reduced-motion: reduce)').matches, visible = false;
  reel.style.setProperty('--dwell', `${DWELL}ms`);
  const go = (i) => track.scrollTo({ left: slides[i].offsetLeft - track.offsetLeft, behavior: 'smooth' });
  const arm = () => {
    clearTimeout(timer);
    const run = auto && visible;
    reel.classList.toggle('running', run);
    if (run) timer = setTimeout(() => go((current + 1) % slides.length), DWELL);
  };
  const mark = (i) => {
    if (i === current) return;
    current = i;
    buttons.forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)));
    arm();
  };
  const stop = () => { if (auto) { auto = false; arm(); } };
  mark(0);
  track.addEventListener('scroll', () => mark(Math.round(track.scrollLeft / track.clientWidth)), { passive: true });
  dots.addEventListener('click', (e) => { const i = buttons.indexOf(e.target.closest('button')); if (i >= 0) { stop(); go(i); } });
  for (const type of ['pointerdown', 'wheel', 'keydown', 'touchstart']) reel.addEventListener(type, stop, { passive: true });
  if ('IntersectionObserver' in window) {
    // only run while the carousel is on screen
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; arm(); }, { threshold: 0.6 }).observe(reel);
  }
}

feed.addEventListener('frame', (e) => { for (const f of onFrame) f(e.detail); });
feed.addEventListener('readout', (e) => { for (const f of onReadout) f(e.detail); });
