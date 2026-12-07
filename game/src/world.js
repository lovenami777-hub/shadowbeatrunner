// @ts-check
// The world behind the sphere: a cold, deep LIMBO dark. Everything is painted near-black and the FOG gives each
// plane its value, so depth reads as a stack of greys: the far forest a pale ghost, the near trees ink.
// Detail lives in the silhouettes (twigs, grass blades, broken stone, vines, chains), not in painted light.
//   far   (z .92, ×.25)   a forest line and far towers, almost lost in the fog
//         (z .90 inside the far plane) tall bare trunks of a dead forest
//   mid   (z .80, ×.50)   ruins: columns, arches, broken stairs, a fallen statue's head, hanging vines
//   near  (z .68, ×.75)   gnarled trees, fence posts, a hanging cage, tall grass
//   play  (z .42, ×1)     the ground: lumpy lip, grass blades, stones, roots; black below
//   fore  (z .10, ×1.25)  black branches and vines hanging into the frame, grass at the bottom edge
// A scrolling run repeats with period P (play px): every plane repeats after P·parallax of its own px, so the
// camera can wrap from P back to 0 and nothing jumps. Static screens use P = 0.
import { Z, bakeScene } from '../engine/pixelcore.js';
import { W, H, GROUND_Y, C, hash, mix, clamp, lerp } from './common.js';

export const PERIOD = 2048;
const INK = 0x0a0b0d, INK2 = 0x101215, INK3 = 0x16181c;
const PLANES = [
  { name: 'far', z: 0.92, p: 0.25 }, { name: 'mid', z: 0.80, p: 0.5 },
  { name: 'near', z: 0.68, p: 0.75 }, { name: 'play', z: Z.SURFACE, p: 1 }, { name: 'fore', z: 0.1, p: 1.25 },
];

/** a small seeded generator for one painted thing @param {number} seed */
function rngOf(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  r.range = (/** @type {number} */ a, /** @type {number} */ b) => a + (b - a) * r();
  return r;
}

/**
 * @param {{ period?: number, seed?: number, minimal?: boolean, altar?: boolean, ground?: boolean, fore?: boolean, horizon?: number, clear?: [number, number] }} o
 */
export function bakeWorld(o = {}) {
  const P = o.period ?? 0, seed = o.seed ?? 7, minimal = !!o.minimal, groundY = o.horizon ?? GROUND_Y;
  const sceneW = P + W;
  const skip = (globalThis.location?.search?.match(/skip=([a-z,]+)/)?.[1] ?? '').split(',');
  const keep = (/** @type {string} */ n) => !skip.includes(n) && (minimal ? (n === 'far' || n === 'haze' || n === 'play') : (o.fore !== false || n !== 'fore'));
  const layers = PLANES.filter((l) => keep(l.name)).map((l) => ({ name: l.name, z: l.z, parallax: l.p, finish: false }));
  /** paint fn(x) at x and at x + the plane's period @param {number} p @param {(x: number) => void} fn @param {number} x */
  const twice = (p, fn, x) => { if (o.clear && !P && x > o.clear[0] && x < o.clear[1]) return; fn(x); if (P) fn(x + P * p); };
  /** places along a plane: from -margin to its period less the margin @param {number} p @param {number} step @param {number} salt */
  const spots = (p, step, salt) => {
    const span = P ? P * p : W + 80, out = [];
    for (let x = -50, i = 0; x < span - 50; i++) { out.push([x, i]); x += step * (0.55 + hash(i, salt + seed) * 0.9); }
    return out;
  };
  /** the plane's own x for periodic noise @param {number} x @param {number} p */
  const wrap = (x, p) => P ? ((x % Math.round(P * p)) + Math.round(P * p)) % Math.round(P * p) : x;
  /** a rolling base line @param {number} x @param {number} a @param {number} f @param {number} ph */
  const roll = (x, a, f, ph) => a * Math.sin(x * f + ph) + a * 0.6 * Math.sin(x * f * 2.7 + ph * 2) + a * 0.3 * Math.sin(x * f * 6.1 + ph);

  const stages = [];
  // ---- far: a forest line and far towers ------------------------------------------------------------------------
  stages.push({ name: 'far', paint(/** @type {any} */ ctx) {
    const L = ctx.layers.far, base = Math.round(groundY - 26);
    L.brush({ z: 0.92, occ: 0 });
    for (let x = 0; x < L.w; x++) {
      const xp = wrap(x, 0.25);
      const crown = 10 + roll(xp, 5, 0.035, 1) + (hash(xp >> 1, 5) > 0.82 ? 3 + hash(xp, 6) * 6 : 0);
      L.rect(x, Math.round(base - crown), 1, H - base + crown, INK);
    }
    for (const [x, i] of spots(0.25, minimal ? 140 : 110, 1)) twice(0.25, (xx) => {
      const k = hash(i, 9 + seed);
      if (k < 0.5) farTower(L, xx, base - 8, 8 + hash(i, 2) * 10, 40 + hash(i, 3) * 60, i);
      else if (k < 0.7) bareTree(L, xx, base - 6, 30 + hash(i, 4) * 30, i + 900, { depth: 4, w: 2 });
    }, x);
  } });
  // ---- haze: tall bare trunks of a dead forest ---------------------------------------------------------------------
  stages.push({ name: 'haze', paint(/** @type {any} */ ctx) {
    // the dead forest's tall trunks stand in the far plane (one plane fewer to draw: every plane is a full-frame pass)
    const L = ctx.layers.far, base = Math.round(groundY - 18);
    L.brush({ z: 0.9, occ: 0 });
    for (const [x, i] of spots(0.25, minimal ? 60 : 26, 2)) twice(0.25, (xx) => {
      if (hash(i, 41 + seed) < (minimal ? 0.5 : 0.3)) return;
      tallTrunk(L, xx, base, 2 + Math.floor(hash(i, 7) * 4), i + 300);
    }, x);
  } });
  if (!minimal) {
    // ---- mid: ruins among the trees ----------------------------------------------------------------------------------
    stages.push({ name: 'mid', paint(/** @type {any} */ ctx) {
      const L = ctx.layers.mid, base = Math.round(groundY - 6);
      L.brush({ z: 0.8, occ: 0 });
      for (let x = 0; x < L.w; x++) { const xp = wrap(x, 0.5); const h = 5 + roll(xp, 3, 0.04, 3) + (hash(xp >> 2, 13) > 0.9 ? 2 : 0); L.rect(x, Math.round(base - h), 1, H, INK); }
      for (const [x, i] of spots(0.5, 64, 3)) twice(0.5, (xx) => {
        const k = hash(i, 15 + seed);
        if (k < 0.24) column(L, xx, base, 9 + Math.floor(hash(i, 16) * 6), 50 + hash(i, 17) * 70, i);
        else if (k < 0.42) arch(L, xx, base, 44 + hash(i, 8) * 26, 56 + hash(i, 20) * 30, i);
        else if (k < 0.55) stairs(L, xx, base, i);
        else if (k < 0.65) statueHead(L, xx, base, i);
        else if (k < 0.9) bareTree(L, xx, base, 70 + hash(i, 18) * 60, i + 500, { depth: 5, w: 3.5 });
        else lamppost(L, xx, base, i);
      }, x);
    } });
    // ---- near: gnarled trees, posts, a cage, tall grass --------------------------------------------------------------
    stages.push({ name: 'near', paint(/** @type {any} */ ctx) {
      const L = ctx.layers.near, base = Math.round(groundY + 2);
      L.brush({ z: 0.68, occ: 0 });
      for (let x = 0; x < L.w; x++) {
        const xp = wrap(x, 0.75), h = 4 + roll(xp, 3, 0.06, 4);
        L.rect(x, Math.round(base - h), 1, H, INK);
        if (hash(xp, 21) > 0.45) { const g = 2 + Math.floor(hash(xp, 22) * 7); L.line(x, Math.round(base - h), x + (hash(xp, 23) > 0.5 ? 1 : -1), Math.round(base - h - g), INK, 1); }
      }
      for (const [x, i] of spots(0.75, 110, 4)) twice(0.75, (xx) => {
        const k = hash(i, 25 + seed);
        if (k < 0.5) bareTree(L, xx, base - 2, 110 + hash(i, 26) * 70, i + 700, { depth: 6, w: 6, gnarl: true });
        else if (k < 0.72) fence(L, xx, base - 3, i);
        else if (k < 0.84) cage(L, xx, i);
        else reeds(L, xx, base - 3, i);
      }, x);
    } });
  }
  // ---- play: the ground ------------------------------------------------------------------------------------------
  if (o.ground !== false) stages.push({ name: 'ground', paint(/** @type {any} */ ctx) {
    const L = ctx.layers.play;
    L.brush({ z: Z.SURFACE, occ: 255 });
    const topAt = (/** @type {number} */ x) => { const xp = P ? ((x % P) + P) % P : x; return Math.round(groundY + 1.1 * Math.sin(xp * 0.09) + 1.2 * Math.sin(xp * 0.031 + 2) - (hash(xp >> 3, 41) > 0.8 ? 1 : 0)); };
    for (let x = 0; x < L.w; x++) { const top = topAt(x); L.rect(x, top, 1, H - top, INK); }
    // grass blades, stones and roots on the lip
    L.brush({ z: Z.SURFACE + 0.01, occ: 0 });
    const span = P || W;
    for (let x = 0; x < span; x++) {
      const r = hash(x, 91 + seed);
      twice(1, (xx) => {
        const top = topAt(xx);
        if (r > 0.38) { const h = 1 + Math.floor(hash(x, 92) * (r > 0.93 ? 8 : 4)), lean = hash(x, 93) > 0.5 ? 1 : -1; L.line(xx, top, xx + (h > 4 ? lean : 0), top - h, INK, 1); }
        if (r > 0.985) L.disc(xx, top, 1 + Math.floor(hash(x, 94) * 2), INK);                    // a stone
        if (r < 0.006) L.line(xx, top + 1, xx + 6, top + 4, INK2, 1);                             // a root over the lip
        if (r > 0.996) { L.line(xx, top, xx + 1, top - 11, INK, 1); L.disc(xx + 1, top - 12, 1, INK); }   // a seed stalk
      }, x);
    }
    if (o.altar) altar(L, W / 2, groundY);
  } });
  // ---- fore: black branches and vines hanging in, grass at the bottom -----------------------------------------------
  if (o.fore !== false && !minimal) stages.push({ name: 'fore', paint(/** @type {any} */ ctx) {
    const L = ctx.layers.fore;
    L.brush({ z: 0.1, occ: 0 });
    for (const [x, i] of spots(1.25, 420, 5)) twice(1.25, (xx) => {
      const k = hash(i, 55 + seed);
      if (k < 0.55) hangingBranch(L, xx, i);
      else for (let g = 0; g < 26; g++) { const gx = xx + g * 2 - 26 + Math.floor(hash(g, i) * 3), h = 8 + hash(g + 40, i) * 22; L.line(gx, H, gx + Math.round((hash(g, i + 1) - 0.5) * 8), Math.round(H - h), INK, g % 3 ? 1 : 2); }
    }, x);
  } });

  const live = stages.filter((st) => keep(st.name === 'ground' ? 'play' : st.name === 'haze' ? 'far' : st.name));
  return bakeScene({ seed, view: [W, H], size: [sceneW, H], layers, stages: live });
}

// ---- kit: every piece is a silhouette with a broken edge ------------------------------------------------------------
/** a bare, gnarled tree: a tapering trunk that bends, branches that fork down to 1 px twigs
 * @param {any} L @param {number} x @param {number} base @param {number} h @param {number} seed @param {{ depth?: number, w?: number, gnarl?: boolean }} o */
function bareTree(L, x, base, h, seed, o = {}) {
  const r = rngOf(seed), depth = o.depth ?? 5, w0 = o.w ?? 4;
  for (let k = 0; k < 4; k++) { const a = (k < 2 ? -1 : 1) * r.range(0.2, 1.1); L.line(x, base - 2, Math.round(x + a * w0 * 3), base + 1, INK, Math.max(1, Math.round(w0 * 0.5))); }
  const branch = (/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ ang, /** @type {number} */ len, /** @type {number} */ wd, /** @type {number} */ d) => {
    let cx = x0, cy = y0, a = ang;
    for (let s = 0; s < 3; s++) {
      a += r.range(-0.28, 0.28) * (o.gnarl ? 1.6 : 1);
      const nx = cx + Math.cos(a) * len / 3, ny = cy + Math.sin(a) * len / 3, w1 = Math.max(1, wd * (1 - (s + 1) * 0.12));
      if (wd >= 1.6) L.capsule(cx, cy, nx, ny, wd / 2, w1 / 2, INK); else L.line(Math.round(cx), Math.round(cy), Math.round(nx), Math.round(ny), INK, 1);
      if (d > 1 && s === 1 && r() < 0.55) branch(nx, ny, a + r.range(-1.1, 1.1), len * r.range(0.35, 0.55), wd * 0.5, d - 2);
      cx = nx; cy = ny; wd = w1;
    }
    if (d <= 0) { if (r() < 0.6) L.line(Math.round(cx), Math.round(cy), Math.round(cx + Math.cos(a + 0.6) * 3), Math.round(cy + Math.sin(a + 0.6) * 3), INK, 1); return; }
    const n = r() < 0.3 ? 3 : 2;
    for (let k = 0; k < n; k++) branch(cx, cy, a + (k - (n - 1) / 2) * r.range(0.45, 0.9), len * r.range(0.55, 0.78), Math.max(1, wd * 0.62), d - 1);
  };
  branch(x, base, -Math.PI / 2 + r.range(-0.18, 0.18), h * 0.42, w0, depth);
  if (o.gnarl) L.line(x, Math.round(base - h * 0.25), Math.round(x + w0 * 1.4), Math.round(base - h * 0.25 - 4), INK, 2);
}
/** a tall straight trunk of a dead forest, running out of the frame @param {any} L @param {number} x @param {number} base @param {number} w @param {number} seed */
function tallTrunk(L, x, base, w, seed) {
  const r = rngOf(seed);
  L.rect(x, -2, w, base + 4, INK);
  L.rect(x - 1, base - 3, w + 2, 4, INK);
  void r;
}
/** @param {any} L @param {number} x @param {number} base @param {number} w @param {number} h @param {number} i */
function farTower(L, x, base, w, h, i) {
  w = Math.round(w); h = Math.round(h);
  L.rect(x, base - h, w, h, INK);
  for (let k = 0; k < w; k++) { const d = Math.floor(hash(k + i * 31, 3) * 6); L.rect(x + k, base - h - d, 1, d, INK); }
  if (hash(i, 77) > 0.5) L.rect(x + Math.round(w / 2) - 1, base - h - 12, 2, 12, INK);
}
/** a fluted column, snapped, with a fallen drum beside it @param {any} L @param {number} x @param {number} base @param {number} w @param {number} h @param {number} i */
function column(L, x, base, w, h, i) {
  h = Math.round(h);
  L.rect(x - 2, base - 4, w + 4, 4, INK); L.rect(x - 1, base - 6, w + 2, 2, INK);
  L.rect(x, base - h, w, h - 6, INK);
  const tilt = hash(i, 12) > 0.5;
  for (let k = 0; k < w; k++) { const d = Math.floor((tilt ? k : w - k) / w * 7 + hash(k, i) * 3); L.rect(x + k, base - h - d, 1, d, INK); }
  if (hash(i, 14) > 0.5) L.rect(x - 2, base - h - 4, w + 4, 3, INK);
  if (hash(i, 19) > 0.4) L.ellipse(x + w + 10, base - 4, 7, 4, INK);
}
/** @param {any} L @param {number} x @param {number} base @param {number} w @param {number} h @param {number} i */
function arch(L, x, base, w, h, i) {
  w = Math.round(w); h = Math.round(h);
  const pw = Math.max(6, Math.round(w * 0.17)), r = (w - pw * 2) / 2, cx = x + w / 2, top = base - h;
  const broken = hash(i, 4) > 0.5;
  L.rect(x, top + r, pw, h - r, INK);
  L.rect(x + w - pw, broken ? Math.round(base - h * 0.45) : top + r, pw, broken ? Math.round(h * 0.45) : h - r, INK);
  for (let a = 0; a <= 72; a++) {
    if (broken && a > 46) break;
    const t = Math.PI * (1 + a / 72);
    L.disc(Math.round(cx + Math.cos(t) * (r + pw / 2)), Math.round(top + r + Math.sin(t) * (r + pw / 2)), Math.max(2, Math.round(pw / 2)), INK);
  }
  L.rect(Math.round(cx) - 3, top - 4, 6, 6, INK);
  const n = 2 + Math.floor(hash(i, 5) * 4);
  for (let k = 0; k < n; k++) {
    const vx = Math.round(x + pw + (w - pw * 2) * hash(i, k + 6)), len = 8 + hash(i, k + 7) * (h * 0.5);
    for (let y = 0; y < len; y++) L.put(vx + Math.round(Math.sin((y + k * 5) * 0.3)), top + Math.round(r * 0.3) + y, INK);
  }
}
/** broken stairs climbing to nothing @param {any} L @param {number} x @param {number} base @param {number} i */
function stairs(L, x, base, i) {
  const n = 4 + Math.floor(hash(i, 3) * 4);
  for (let k = 0; k < n; k++) L.rect(x + k * 7, base - (k + 1) * 6, Math.round(7 * (n - k) * 0.6 + 7), (k + 1) * 6, INK);
  L.line(x + n * 7, base - n * 6, x + n * 7 + 10, base - n * 6 + 14, INK, 2);
}
/** a fallen statue's head, half sunk @param {any} L @param {number} x @param {number} base @param {number} i */
function statueHead(L, x, base, i) {
  const s = 0.9 + hash(i, 33) * 0.4;
  L.ellipse(x, base - 12 * s, 16 * s, 14 * s, INK);
  L.poly([[x + 12 * s, base - 22 * s], [x + 22 * s, base - 14 * s], [x + 18 * s, base - 6 * s], [x + 10 * s, base - 8 * s]], INK);
  L.rect(Math.round(x - 18 * s), base - 3, Math.round(40 * s), 4, INK);
  L.line(Math.round(x - 6 * s), Math.round(base - 26 * s), Math.round(x - 12 * s), Math.round(base - 34 * s), INK, 1);
}
/** a dead lamppost leaning, a chain hanging from it @param {any} L @param {number} x @param {number} base @param {number} i */
function lamppost(L, x, base, i) {
  const h = 70 + hash(i, 2) * 30, lean = (hash(i, 3) - 0.5) * 14;
  L.line(x, base, Math.round(x + lean), Math.round(base - h), INK, 3);
  L.line(Math.round(x + lean), Math.round(base - h), Math.round(x + lean + 14), Math.round(base - h + 4), INK, 2);
  const cx = Math.round(x + lean + 14), cy = Math.round(base - h + 4);
  for (let y = 0; y < 12; y += 2) L.put(cx, cy + y, INK);
  L.rect(cx - 3, cy + 12, 7, 8, INK); L.rect(cx - 2, cy + 20, 5, 1, INK);
}
/** a broken fence of crooked posts and a sagging wire @param {any} L @param {number} x @param {number} base @param {number} i */
function fence(L, x, base, i) {
  const n = 3 + Math.floor(hash(i, 2) * 4);
  let px = x, py = base - 30;
  for (let k = 0; k < n; k++) {
    const h = 22 + hash(i, k + 3) * 14, lean = (hash(i, k + 9) - 0.5) * 6, nx = x + k * 18;
    L.line(nx, base, Math.round(nx + lean), Math.round(base - h), INK, 2);
    if (k > 0) for (let t = 0; t <= 18; t++) { const yy = py + (base - h * 0.8 - py) * t / 18 + Math.sin(t / 18 * Math.PI) * 4; L.put(px + t, Math.round(yy), INK); }
    px = nx; py = Math.round(base - h * 0.8);
  }
}
/** an empty cage hanging on a chain from above @param {any} L @param {number} x @param {number} i */
function cage(L, x, i) {
  const len = 40 + hash(i, 2) * 40, cy = Math.round(len);
  for (let y = 0; y < len; y += 3) { L.rect(x, y, 1, 2, INK); L.put(x - 1, y + 2, INK); }
  L.ellipse(x, cy + 3, 9, 3, INK);
  for (let k = -8; k <= 8; k += 3) L.line(x + k, cy + 3, x + Math.round(k * 0.9), cy + 26, INK, 1);
  L.rect(x - 9, cy + 26, 19, 2, INK);
  L.line(x + 9, cy + 26, x + 13, cy + 30, INK, 1);
}
/** tall reeds with seed heads @param {any} L @param {number} x @param {number} base @param {number} i */
function reeds(L, x, base, i) {
  for (let k = 0; k < 14; k++) {
    const gx = x + k * 2 + Math.floor(hash(k, i) * 3), h = 16 + hash(k + 20, i) * 26, lean = Math.round((hash(k + 40, i) - 0.5) * 8);
    L.line(gx, base, gx + lean, Math.round(base - h), INK, 1);
    if (hash(k, i + 7) > 0.6) L.ellipse(gx + lean, Math.round(base - h), 1, 3, INK);
  }
}
/** a black branch reaching in from the top, vines dangling from it @param {any} L @param {number} x @param {number} i */
function hangingBranch(L, x, i) {
  const r = rngOf(i + 4000);
  let cx = x, cy = -4, a = Math.PI * r.range(0.12, 0.35), w = 7;
  for (let s = 0; s < 6; s++) {
    const nx = cx + Math.cos(a) * 18, ny = cy + Math.sin(a) * 12;
    L.capsule(cx, cy, nx, ny, w / 2, Math.max(0.6, w * 0.4), INK);
    if (r() < 0.6) {
      const len = r.range(10, 50);
      for (let y = 0; y < len; y++) L.put(Math.round(nx + Math.sin(y * 0.25 + s) * 1.5), Math.round(ny + y), INK);
      if (r() < 0.5) L.disc(Math.round(nx), Math.round(ny + len), 1, INK);
    }
    if (r() < 0.5) L.line(Math.round(nx), Math.round(ny), Math.round(nx + r.range(-10, 10)), Math.round(ny - r.range(4, 12)), INK, 1);
    cx = nx; cy = ny; a += r.range(-0.4, 0.3); w = Math.max(1, w * 0.72);
  }
}
/** the altar of tuning: three stepped stones under the sphere, two broken pillars @param {any} L @param {number} cx @param {number} gy */
function altar(L, cx, gy) {
  L.brush({ z: Z.SURFACE - 0.02, occ: 255 });
  const steps = [[120, 8], [86, 8], [54, 7]];
  let y = gy;
  for (const [w, h] of steps) {
    y -= h;
    L.rect(Math.round(cx - w / 2), y, w, h, INK2);
    L.rect(Math.round(cx - w / 2), y, w, 1, INK3);
    for (let x = Math.round(cx - w / 2) + 4; x < cx + w / 2 - 2; x += 9) L.rect(x, y + 2, 1, h - 3, INK);
  }
  for (const dx of [-76, 68]) { const hh = dx > 0 ? 34 : 46; L.rect(Math.round(cx + dx), gy - hh, 8, hh, INK2); L.rect(Math.round(cx + dx) - 2, gy - 4, 12, 4, INK2); L.rect(Math.round(cx + dx) + 2, gy - hh - 3, 3, 3, INK2); }
  L.brush({ z: Z.SURFACE - 0.03, occ: 0, emis: 40 });
  for (let k = -3; k <= 3; k++) L.rect(Math.round(cx + k * 7 - 1), y + 3, 2, 1, C.cyanDeep);
}

// ---- light env: deep cold grey; the resonance brings back COLD colour (cyan / teal), never violet ------------------
/** @param {number} level 0..1 @param {{ dark?: number }} [o] */
export function worldEnv(level, o = {}) {
  const t = clamp(level, 0, 1), dk = o.dark ?? 0;
  const v = (/** @type {number[]} */ a, /** @type {number[]} */ b) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const dim = 1 - dk * 0.6;
  const s = (/** @type {number[]} */ c) => [c[0] * dim, c[1] * dim, c[2] * dim];
  return {
    palette: null,
    sky: {
      top: s(v([0.012, 0.013, 0.015], [0.006, 0.03, 0.04])), bottom: s(v([0.11, 0.115, 0.12], [0.05, 0.2, 0.23])),
    },
    ambient: { near: s([0.025, 0.026, 0.028]), far: s([0.05, 0.052, 0.056]) },
    sun: { dir: [0.35, 0.94], intensity: 0.12 * dim, color: [0.85, 0.9, 1] },
    fog: { near: s(v([0.018, 0.019, 0.021], [0.01, 0.04, 0.05])), far: s(v([0.15, 0.155, 0.16], [0.06, 0.22, 0.25])), start: 0.46, density: 0.9,
      layers: { bg1: { amount: 0.1 }, bg2: { amount: 0.42 }, bg3: { amount: 0.8 } } },
    grade: { saturation: lerp(0.35, 1.2, t), contrast: 1.12, exposure: 1, dither: 0, tint: v([0.97, 1, 1.03], [0.92, 1.02, 1.05]) },
    bloom: { threshold: 0.85, intensity: 1.5, halo: 0.08 },
    lights: { dither: 0.0, wobble: 0.2 },
    gi: { emissiveGain: 1.6 },
    emissiveGain: 0.6,
    litClamp: 0.8,
  };
}

/** the aurora over the open sky: cold cyan and teal, growing with the colour @param {any} r @param {number} cam @param {number} lv @param {number} t @param {number} [gain] */
export function drawAurora(r, cam, lv, t, gain = 1) {
  if (lv < 0.12) return;
  r.fx.style({ blend: 'add', lit: false, z: 0.97 });
  const a = (lv - 0.12) * 0.22 * gain, N = 40, step = W / N;
  for (let i = 0; i < N; i++) {
    const x0 = i * step, x1 = x0 + step, w0 = x0 + cam * 0.05, w1 = x1 + cam * 0.05;
    const y0 = 26 + Math.sin(w0 * 0.018 + t * 0.4) * 12 + Math.sin(w0 * 0.047) * 5, y1 = 26 + Math.sin(w1 * 0.018 + t * 0.4) * 12 + Math.sin(w1 * 0.047) * 5;
    const h0 = 12 + Math.sin(w0 * 0.03 + t * 0.6) * 7, h1 = 12 + Math.sin(w1 * 0.03 + t * 0.6) * 7;
    const col = mix(C.cyan3, C.cyan1, (Math.sin(w0 * 0.011) + 1) / 2);
    r.fx.quad(cam + x0, Math.round(y0), cam + x1, Math.round(y1), cam + x1, Math.round(y1 + h1), cam + x0, Math.round(y0 + h0), col, a * (0.6 + 0.4 * Math.sin(w0 * 0.07 + t)));
    r.fx.quad(cam + x0, Math.round(y0 + h0), cam + x1, Math.round(y1 + h1), cam + x1, Math.round(y1 + h1 + 8), cam + x0, Math.round(y0 + h0 + 8), C.cyanDeep, a * 0.5);
  }
}
