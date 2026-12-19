// Layered 3D showcase: a small sailing simulation drives the gauges, and a slow
// camera drift (plus the pointer) tilts the phone so the depth layers separate.

import { S, buildPanel } from './settings.js';

const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const wrap360 = (d) => ((d % 360) + 360) % 360;
const pad3 = (n) => String(Math.round(wrap360(n)) % 360).padStart(3, '0');

// ---------- static dial artwork ----------
function el(parent, name, attrs, text) {
  const node = document.createElementNS(NS, name);
  // stroke and fill go on as styles so they can be theme variables (var() does not work in SVG attributes)
  for (const k in attrs) { if (k === 'stroke' || k === 'fill') node.style[k] = attrs[k]; else node.setAttribute(k, attrs[k]); }
  if (text != null) node.textContent = text;
  parent.appendChild(node);
  return node;
}
const polar = (r, a) => [r * Math.sin(rad(a)), -r * Math.cos(rad(a))];
function arc(r, a0, a1) {
  const [x0, y0] = polar(r, a0);
  const [x1, y1] = polar(r, a1);
  return `M${x0},${y0} A${r},${r} 0 0 1 ${x1},${y1}`;
}

// Geometry and colors follow the app's WindCompass: rim radius 150, ring band centred on 141.
const RIM = 150, RING = 141, RING_W = 18, STBD = 'var(--a-stbd)', PORT = 'var(--a-port)';
el($('dial-track'), 'circle', { r: RIM, fill: 'var(--a-dial-face)' }); // light theme lifts the dial face to white
el($('dial-track'), 'circle', { r: RING, fill: 'none', stroke: 'var(--a-num)', 'stroke-width': RING_W, opacity: 0.06 });
el($('dial-sectors'), 'path', { d: arc(RING, 30, 60), fill: 'none', stroke: STBD, 'stroke-width': RING_W, opacity: 0.5 });
el($('dial-sectors'), 'path', { d: arc(RING, -60, -30), fill: 'none', stroke: PORT, 'stroke-width': RING_W, opacity: 0.5 });

for (let a = 0; a < 360; a += 10) {
  const g = $('dial-ticks');
  const major = a % 30 === 0;
  const groove = a >= 30 && a <= 60 ? STBD : a >= 300 && a <= 330 ? PORT : null;
  const [x0, y0] = polar(RIM, a);
  const [x1, y1] = polar(RIM - (major ? 18 : 9), a);
  el(g, 'line', { x1: x0, y1: y0, x2: x1, y2: y1, stroke: groove ?? (major ? 'var(--a-text2)' : 'var(--a-num-dim)'), opacity: groove ? 1 : major ? 0.95 : 0.45, 'stroke-width': major ? 2.6 : 1.4, 'stroke-linecap': 'round' });
  if (major) {
    const [x, y] = polar(RIM - 30, a);
    el(g, 'text', { x, y, class: 'tick-num', 'text-anchor': 'middle', 'dominant-baseline': 'central', transform: `rotate(${a} ${x} ${y})` }, a > 180 ? 360 - a : a);
  }
}

// ---------- simulation ----------
// Sums of slow sines stand in for wind shifts, gusts, helm wander and the seabed.
const wave = (t, parts) => parts.reduce((sum, [amp, period, phase]) => sum + amp * Math.sin((t / period) * 2 * Math.PI + phase), 0);
const ease = (dt, tau) => 1 - Math.exp(-dt / tau);

// The autopilot steers the simulated boat, so engaging it or nudging the course
// swings the heading and, with it, the wind angles on the dial.
const HELM_COURSE = 46;
const pilot = { mode: 'STANDBY', target: HELM_COURSE, awaLock: 31 };
const boat = { course: HELM_COURSE, wander: 2.2, awa: 31, hdg: HELM_COURSE, rudder: 0 };

const seabed = (t) => Math.max(1, S.depthMean + S.seabed * wave(t, [[4.5, 53, 0], [1.6, 19, 1.1], [0.5, 5.3, 2.4]]));

function sample(t, dt) {
  const twd = S.twd + S.shift * wave(t, [[9, 41, 0.4], [4, 17, 2.1], [1.5, 6.1, 0.9]]);
  const gusts = S.gust * wave(t, [[2.1, 29, 1.2], [1.0, 11, 0.3], [0.4, 3.7, 2.2]]);
  const tws = Math.max(0, S.tws + gusts);
  if (pilot.mode === 'AUTO') boat.course += (((pilot.target - boat.course + 540) % 360) - 180) * ease(dt, S.response);
  else if (pilot.mode === 'WIND') boat.course += (boat.awa - pilot.awaLock) * 0.9 * dt;
  else boat.course += (HELM_COURSE - boat.course) * ease(dt, 6);
  boat.wander += ((pilot.mode === 'STANDBY' ? 2.2 : 0.6) * S.wander - boat.wander) * ease(dt, 1.5);
  const hdg = boat.course + boat.wander * wave(t, [[1, 9, 0], [0.5, 4.3, 1.7]]);
  const twa = ((twd - hdg + 540) % 360) - 180;
  const stw = Math.max(0, S.stw + gusts * 0.22 + wave(t, [[0.15, 7.3, 0.6]]));
  const sog = stw + 0.25 + wave(t, [[0.2, 23, 2.6]]);
  const ax = tws * Math.sin(rad(twa));
  const ay = tws * Math.cos(rad(twa)) + stw;
  const depth = seabed(t);
  if (dt > 0) {
    const target = Math.max(-30, Math.min(30, ((hdg - boat.hdg) / dt) * 3));
    boat.rudder += (target - boat.rudder) * ease(dt, 0.25);
  }
  boat.awa = deg(Math.atan2(ax, ay)); boat.hdg = hdg;
  return { hdg, twd, tws, twa, stw, sog, awa: boat.awa, aws: Math.hypot(ax, ay), depth, rudder: boat.rudder };
}

const text = (id, value) => { const n = $(id); if (n.textContent !== value) n.textContent = value; };
const extremes = {};
function track(key, value, digits) {
  const e = (extremes[key] ??= { lo: value, hi: value, last: value });
  e.lo = Math.min(e.lo, value); e.hi = Math.max(e.hi, value);
  text(`${key}-lo`, e.lo.toFixed(digits)); text(`${key}-hi`, e.hi.toFixed(digits));
  text(`${key}-t`, value >= e.last ? '▲' : '▼');
  e.last = value;
}

const history = [];
function drawTrend(depth) {
  history.push(depth);
  if (history.length > 48) history.shift();
  const lo = Math.min(...history) - 2, hi = Math.max(...history) + 2;
  const pts = history.map((d, i) => `${(i / 47) * 115},${52 + ((d - lo) / (hi - lo)) * 34}`);
  $('trend-line').setAttribute('d', 'M' + pts.join(' L'));
  $('trend-fill').setAttribute('d', `M${pts.join(' L')} L${((history.length - 1) / 47) * 115},114 L0,114 Z`);
}

// Readouts tick a few times a second like the app; the needle moves every frame.
function readouts(s) {
  text('twd', pad3(s.twd)); text('hdg', pad3(s.hdg));
  text('awa', pad3(Math.abs(s.awa))); text('awa-side', s.awa >= 0 ? 'S' : 'P');
  text('twa', pad3(Math.abs(s.twa))); text('twa-side', s.twa >= 0 ? 'S' : 'P');
  text('aws', s.aws.toFixed(1)); text('tws', s.tws.toFixed(1));
  text('sog', s.sog.toFixed(1)); text('stw', s.stw.toFixed(1));
  text('depth-v', String(Math.round(s.depth)));
  track('sog', s.sog, 1); track('stw', s.stw, 1); track('depth', s.depth, 0);
  drawTrend(s.depth);
}

const rudderBar = $('rudder'), rudderFill = rudderBar.querySelector('.fill'), rudderTicks = rudderBar.querySelectorAll('[data-d]');
function drawRudder(r) {
  const half = (Math.abs(r) / 30) * 50;
  rudderFill.style.left = `${r >= 0 ? 50 : 50 - half}%`;
  rudderFill.style.width = `${half}%`;
  rudderBar.style.setProperty('--tone', r >= 0 ? STBD : PORT);
  const mid = Math.min(1, Math.abs(r)); // the centre line fades to the tack colour across the first degree
  rudderBar.style.setProperty('--mid', mid > 0.5 ? (r >= 0 ? STBD : PORT) : 'var(--a-text3)');
  rudderBar.style.setProperty('--mid-o', (0.5 + 0.5 * mid).toFixed(2));
  for (const tick of rudderTicks) { const d = Number(tick.dataset.d); tick.classList.toggle('lit', d > 0 ? r >= d : r <= d); }
}

// ---------- camera ----------
const stage = $('stage'), rig = $('rig');
const look = { x: 0, y: 0, tx: 0, ty: 0 };

function fit() {
  const { width, height } = stage.getBoundingClientRect();
  const scale = (Math.min(width / 560, height / 1090, 1.15) * S.zoom).toFixed(4);
  rig.style.setProperty('--s', scale);
  stage.style.setProperty('--ps', scale); // lets the theme switch sit at the phone's corner
}
new ResizeObserver(fit).observe(stage);

stage.addEventListener('pointermove', (e) => {
  const r = stage.getBoundingClientRect();
  look.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
  look.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
});
stage.addEventListener('pointerleave', () => { look.tx = look.ty = 0; });

// The phone's physical thickness, in px, independent of how far the UI layers float.
// Slices sit at most 1.5px apart so the side wall reads as solid at any angle.
let edgeBuilt = -1;
function buildEdge(thickness) {
  if (thickness === edgeBuilt) return;
  edgeBuilt = thickness;
  const body = $('body');
  for (const old of body.parentNode.querySelectorAll('.edge')) old.remove();
  const count = Math.ceil(thickness / 1.5);
  for (let i = 1; i <= count; i++) {
    const slice = document.createElement('div');
    slice.className = i === count ? 'edge back' : 'edge';
    slice.style.transform = `translateZ(${(-(thickness * i) / count).toFixed(2)}px)`;
    body.before(slice);
  }
}

// Settings that are plain CSS values are pushed onto the scene whenever the panel changes.
function applySettings() {
  const css = { '--depth': S.depth, '--g-dial': S.gDial, '--g-markers': S.gMarkers, '--g-readouts': S.gReadouts,
    '--g-tiles': S.gTiles, '--g-pilot': S.gPilot, '--g-chrome': S.gChrome,
    '--rz': `${S.roll}deg`, '--shadow': S.shadow, '--sheen': S.sheen };
  for (const k in css) rig.style.setProperty(k, css[k]);
  buildEdge(S.thick);
  stage.style.setProperty('--persp', `${S.persp}px`);
  stage.style.setProperty('--glow', S.glow);
  fit();
}

// ---------- autopilot ----------
const screen = $('screen');
function showTarget() {
  const wind = pilot.mode === 'WIND';
  text('pilot', pad3(wind ? Math.abs(pilot.awaLock) : pilot.target));
  text('pilot-ref', wind ? (pilot.awaLock >= 0 ? 'S' : 'P') : 'M');
}
function setMode(mode) {
  if (mode === 'AUTO') pilot.target = Math.round(wrap360(boat.hdg));
  if (mode === 'WIND') pilot.awaLock = Math.round(boat.awa);
  pilot.mode = mode;
  showTarget();
  screen.dataset.mode = mode;
}
function nudge(delta) {
  if (pilot.mode === 'STANDBY') return;
  if (pilot.mode === 'AUTO') pilot.target = wrap360(pilot.target + delta);
  else pilot.awaLock -= delta; // steering to starboard closes the wind angle on this tack
  showTarget();
  stepGlyph(screen.querySelector(`[data-nudge="${delta}"]`));
}

// Tap feedback, timed as in the app's ChevronBtn: the chip holds 100ms past release so a
// quick tap is still seen, and the glyph steps 3px the way it points, then springs home.
const LINGER_MS = 100;
const releaseTimers = new WeakMap();
function hold(key) { clearTimeout(releaseTimers.get(key)); key.classList.add('held'); }
function release(key) { releaseTimers.set(key, setTimeout(() => key.classList.remove('held'), LINGER_MS)); }
function stepGlyph(key) {
  const x = Math.sign(Number(key.dataset.nudge)) * 3;
  for (const svg of key.querySelectorAll('svg')) {
    svg.animate([
      { transform: 'translateX(0)', easing: 'cubic-bezier(0.5, 1, 0.89, 1)' },
      { transform: `translateX(${x}px)`, offset: 0.26, easing: 'cubic-bezier(0.3, 0, 0.3, 1)' },
      { transform: `translateX(${-x * 0.05}px)`, offset: 0.7, easing: 'ease-out' },
      { transform: 'translateX(0)' },
    ], { duration: 460 });
  }
}
// A scripted tap: finger down, the nudge on release, as a person would.
function tapKey(delta) {
  if (pilot.mode === 'STANDBY') return;
  const key = screen.querySelector(`[data-nudge="${delta}"]`);
  hold(key);
  setTimeout(() => { release(key); nudge(delta); }, 90);
}

// A looping demo: engage AUTO, trim the course, hand over to WIND, stand by.
// It pauses for a while whenever someone works the controls themselves.
const SCRIPT = [
  [3, () => setMode('AUTO')], [7, () => tapKey(1)], [8, () => tapKey(1)], [9, () => tapKey(1)],
  [13, () => tapKey(10)], [20, () => tapKey(-10)], [24, () => tapKey(-1)],
  [29, () => setMode('WIND')], [35, () => tapKey(1)], [36, () => tapKey(1)],
  [42, () => setMode('STANDBY')],
];
const SCRIPT_LOOP = 47;
const script = { t: 0, next: 0, holdUntil: 0 };
function runScript(dt, now) {
  if (!S.demo || now < script.holdUntil) return;
  script.t += dt;
  while (script.next < SCRIPT.length && SCRIPT[script.next][0] <= script.t) SCRIPT[script.next++][1]();
  if (script.t >= SCRIPT_LOOP) { script.t -= SCRIPT_LOOP; script.next = 0; }
}
screen.addEventListener('pointerdown', (e) => {
  const key = e.target.closest('[data-nudge]');
  if (key && pilot.mode !== 'STANDBY') hold(key);
});
for (const type of ['pointerup', 'pointercancel', 'pointerout']) {
  screen.addEventListener(type, (e) => {
    const key = e.target.closest('[data-nudge]');
    if (key && key.classList.contains('held')) release(key);
  });
}
screen.addEventListener('click', (e) => {
  const mode = e.target.closest('[data-mode]:not(.screen)');
  const key = e.target.closest('[data-nudge]');
  if (!mode && !key) return;
  script.holdUntil = performance.now() + S.hold * 1000;
  if (mode) setMode(mode.dataset.mode); else nudge(Number(key.dataset.nudge));
});

// ---------- loop ----------
// ?t=<seconds> freezes the scene that many seconds into the demo, for repeatable still captures.
const WAVE_START = 40;
const frozen = new URLSearchParams(location.search).get('t');
let simT = 0, camT = 0, last = performance.now(), nextReadout = 0, current;

function step(dt, now) {
  runScript(dt, now);
  simT += dt;
  current = sample(WAVE_START + simT, dt);
}

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1); last = now;
  if (frozen == null && !S.paused) { step(dt * S.speed, now); if (S.drift) camT += dt; }

  const s = current;
  $('needle').style.setProperty('--rot', `${s.awa.toFixed(2)}deg`);
  $('mark-t').style.setProperty('--rot', `${s.twa.toFixed(2)}deg`);
  drawRudder(s.rudder);
  if (now >= nextReadout) { readouts(s); nextReadout = now + S.rate; }

  look.x += (look.tx - look.x) * 0.06; look.y += (look.ty - look.y) * 0.06;
  const ry = S.yaw + S.yawSwing * Math.sin((camT / S.yawPeriod) * 2 * Math.PI) + look.x * 12 * S.pointer;
  const rx = S.pitch + S.pitchSwing * Math.sin((camT / S.pitchPeriod) * 2 * Math.PI + 1.3) - look.y * 9 * S.pointer;
  rig.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
  rig.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
  requestAnimationFrame(frame);
}
// The control panel only exists on the tuning page (/showcase); the home page just applies the defaults.
const panelHost = $('panel');
if (panelHost) buildPanel(panelHost, applySettings); else applySettings();
if (frozen != null) { for (let t = 0; t < Number(frozen); t += 0.05) step(0.05, 0); camT = Number(frozen); }
for (let i = 47; i >= 0; i--) history.push(seabed(WAVE_START + simT - i * 0.4));
step(0, 0);
// The stage stays hidden (showcase.css) until the phone has its size, pose and first readings,
// so it never shows unscaled while the page loads.
requestAnimationFrame((now) => { frame(now); stage.classList.add('ready'); });
