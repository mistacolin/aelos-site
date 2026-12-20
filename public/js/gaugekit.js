// Shared by the phone (showcase.js) and the home page's section figures (home.js):
// the wind compass artwork, and a feed that carries the simulation's readings to
// anything on the page that wants to show them.

export const NS = 'http://www.w3.org/2000/svg';
export const rad = (d) => (d * Math.PI) / 180;
export const wrap360 = (d) => ((d % 360) + 360) % 360;
export const pad3 = (n) => String(Math.round(wrap360(n)) % 360).padStart(3, '0');

export function el(parent, name, attrs, text) {
  const node = document.createElementNS(NS, name);
  // stroke and fill go on as styles so they can be theme variables (var() does not work in SVG attributes)
  for (const k in attrs) { if (k === 'stroke' || k === 'fill') node.style[k] = attrs[k]; else node.setAttribute(k, attrs[k]); }
  if (text != null) node.textContent = text;
  parent.appendChild(node);
  return node;
}
export const polar = (r, a) => [r * Math.sin(rad(a)), -r * Math.cos(rad(a))];
export function arc(r, a0, a1) {
  const [x0, y0] = polar(r, a0);
  const [x1, y1] = polar(r, a1);
  return `M${x0},${y0} A${r},${r} 0 0 1 ${x1},${y1}`;
}

// Geometry and colors follow the app's WindCompass: rim radius 150, ring band centred on 141.
export const RIM = 150, RING = 141, RING_W = 18, STBD = 'var(--a-stbd)', PORT = 'var(--a-port)';

// Draws the static dial into three SVG containers (separate layers on the phone, groups elsewhere).
export function buildDial({ track, sectors, ticks }) {
  el(track, 'circle', { r: RIM, fill: 'var(--a-dial-face)' }); // light theme lifts the dial face to white
  el(track, 'circle', { r: RING, fill: 'none', stroke: 'var(--a-num)', 'stroke-width': RING_W, opacity: 0.06 });
  el(sectors, 'path', { d: arc(RING, 30, 60), fill: 'none', stroke: STBD, 'stroke-width': RING_W, opacity: 0.5 });
  el(sectors, 'path', { d: arc(RING, -60, -30), fill: 'none', stroke: PORT, 'stroke-width': RING_W, opacity: 0.5 });
  for (let a = 0; a < 360; a += 10) {
    const major = a % 30 === 0;
    const groove = a >= 30 && a <= 60 ? STBD : a >= 300 && a <= 330 ? PORT : null;
    const [x0, y0] = polar(RIM, a);
    const [x1, y1] = polar(RIM - (major ? 18 : 9), a);
    el(ticks, 'line', { x1: x0, y1: y0, x2: x1, y2: y1, stroke: groove ?? (major ? 'var(--a-text2)' : 'var(--a-num-dim)'), opacity: groove ? 1 : major ? 0.95 : 0.45, 'stroke-width': major ? 2.6 : 1.4, 'stroke-linecap': 'round' });
    if (major) {
      const [x, y] = polar(RIM - 30, a);
      el(ticks, 'text', { x, y, class: 'tick-num', 'text-anchor': 'middle', 'dominant-baseline': 'central', transform: `rotate(${a} ${x} ${y})` }, a > 180 ? 360 - a : a);
    }
  }
}

// The feed. showcase.js emits:
//   frame    every animation frame: { s, pilot }            s = the current readings
//   readout  a few times a second:  { s, pilot, extremes, history }
//   nudge    when a course key is pressed: { delta }
// and listens for:
//   cmd      { mode } or { nudge } from another autopilot panel on the page
export const feed = new EventTarget();
export const emit = (type, detail) => feed.dispatchEvent(new CustomEvent(type, { detail }));
