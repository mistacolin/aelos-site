// Layered 3D showcase: a small sailing simulation drives the gauges, and a slow
// camera drift (plus the pointer) tilts the phone so the depth layers separate.

import { S, buildPanel } from './settings.js?v=69';

import { buildDial, rad, wrap360, pad3, STBD, PORT, feed, emit } from './gaugekit.js?v=69';

const $ = (id) => document.getElementById(id);
const deg = (r) => (r * 180) / Math.PI;

// ---------- static dial artwork ----------
buildDial({ track: $('dial-track'), sectors: $('dial-sectors'), ticks: $('dial-ticks') });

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
  // on the home page's desktop layout the stage is the left half of the window and the phone
  // hangs off its right edge, so it needs a little more room per unit of scale
  const room = document.body.classList.contains('home') && wide.matches ? 610 : 560;
  const scale = (Math.min(width / room, height / 1090, 1.15) * S.zoom).toFixed(4);
  rig.style.setProperty('--s', scale);
  stage.style.setProperty('--ps', scale); // lets the theme switch sit at the phone's corner
  buildEdge(S.thick, Number(scale));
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
let edgeBuilt = '';
function buildEdge(thickness, scale) {
  // Every slice is a phone-sized GPU layer. Thirty of them took more graphics memory than some
  // Android phones allow a page, and the browser dropped parts of the phone. The lite build
  // spaces them by how big the phone is drawn: five when it is phone-sized, ten at full size.
  const count = Math.ceil(thickness / (lite() ? Math.max(1.5, 4.4 / scale) : 1.5));
  if (`${thickness}/${count}` === edgeBuilt) return;
  edgeBuilt = `${thickness}/${count}`;
  const body = $('body');
  for (const old of body.parentNode.querySelectorAll('.edge')) old.remove();
  for (let i = 1; i <= count; i++) {
    const slice = document.createElement('div');
    slice.className = i === count ? 'edge back' : 'edge';
    slice.style.transform = `translateZ(${(-(thickness * i) / count).toFixed(2)}px)`;
    body.before(slice);
  }
}

// On the home page's desktop layout the phone sits left of the text, so its yaw and roll are
// mirrored to turn it towards the text. The stacked (mobile) layout keeps the original angle.
const wide = matchMedia('(min-width: 56.01rem)');
const facing = () => (document.body.classList.contains('home') && wide.matches ? -1 : 1);
// The home page builds the phone's side wall lite (see buildEdge) on touch screens and in the
// stacked layout, where the phone is drawn small.
const touch = matchMedia('(hover: none)');
const lite = () => document.body.classList.contains('home') && (touch.matches || !wide.matches);
wide.addEventListener('change', () => applySettings());
touch.addEventListener('change', () => applySettings());

// Settings that are plain CSS values are pushed onto the scene whenever the panel changes.
function applySettings() {
  const css = { '--depth': S.depth, '--g-dial': S.gDial, '--g-markers': S.gMarkers, '--g-readouts': S.gReadouts,
    '--g-tiles': S.gTiles, '--g-pilot': S.gPilot, '--g-chrome': S.gChrome,
    '--rz': `${S.roll * facing()}deg`, '--shadow': S.shadow, '--sheen': S.sheen };
  for (const k in css) rig.style.setProperty(k, css[k]);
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
  emit('nudge', { delta });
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
// Another autopilot panel on the page (the home page's section figure) drives the same pilot.
feed.addEventListener('cmd', (e) => {
  script.holdUntil = performance.now() + S.hold * 1000;
  if (e.detail.mode) setMode(e.detail.mode); else nudge(e.detail.nudge);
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
  emit('frame', { s, pilot });
  if (now >= nextReadout) { readouts(s); nextReadout = now + S.rate; emit('readout', { s, pilot, extremes, history }); }

  look.x += (look.tx - look.x) * 0.06; look.y += (look.ty - look.y) * 0.06;
  const ry = S.yaw * facing() + S.yawSwing * Math.sin((camT / S.yawPeriod) * 2 * Math.PI) + look.x * 12 * S.pointer;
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
