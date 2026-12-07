// @ts-check
// The world behind the sphere: a cold LIMBO ruin in fog. Planes from far to near:
//   far   (z .92, ×.25)  pale towers and broken arches dissolving in fog
//   mid   (z .80, ×.50)  columns, walls, a fallen colossus' hand
//   near  (z .68, ×.75)  dead trees and rubble, nearly black
//   play  (z .42, ×1)    obsidian ground with a broken lip and tufts of dead grass
//   fore  (z .10, ×1.25) black roots and chains that pass in front (flat ink)
// A scrolling run repeats with period P (play px): every plane repeats after P·parallax of its own px, so the camera
// can wrap from P back to 0 and nothing jumps. Static screens use P = 0 (one view, nothing repeats).
import { Z, bakeScene } from '../engine/pixelcore.js';
import { W, H, GROUND_Y, C, hash, mix, clamp, lerp } from './common.js';

export const PERIOD = 2048;
const PLANES = [
  { name: 'far', z: 0.92, p: 0.25 }, { name: 'mid', z: 0.80, p: 0.5 }, { name: 'near', z: 0.68, p: 0.75 },
  { name: 'play', z: Z.SURFACE, p: 1 }, { name: 'fore', z: 0.1, p: 1.25 },
];

/**
 * @param {{ period?: number, seed?: number, minimal?: boolean, altar?: boolean, ground?: boolean, fore?: boolean, horizon?: number, clear?: [number, number] }} o
 */
export function bakeWorld(o = {}) {
  const P = o.period ?? 0, seed = o.seed ?? 7, minimal = !!o.minimal, groundY = o.horizon ?? GROUND_Y;
  const sceneW = P + W;
  const layers = PLANES.filter((l) => (o.fore !== false || l.name !== 'fore') && (!minimal || l.name === 'far' || l.name === 'play'))
    .map((l) => ({ name: l.name, z: l.z, parallax: l.p, finish: l.name !== 'fore' }));
  /** paint fn(x) at x and at x + the plane's period (so the plane repeats) @param {number} p @param {(x: number) => void} fn @param {number} x */
  const twice = (p, fn, x) => { if (o.clear && !P && x > o.clear[0] && x < o.clear[1]) return; fn(x); if (P) fn(x + P * p); };
  /** the x positions to place things on a plane: from -margin up to its period less the margin @param {number} p @param {number} step @param {number} salt */
  const spots = (p, step, salt) => {
    const span = P ? P * p : W + 60, out = [];
    for (let x = -40, i = 0; x < span - 40; i++) { out.push([x, i]); x += step * (0.6 + hash(i, salt + seed) * 0.8); }
    return out;
  };

  const stages = [];
  // ---- far: tall towers and arches, pale, few ------------------------------------------------------------------
  stages.push({ name: 'far', paint(/** @type {any} */ ctx) {
    const L = ctx.layers.far, base = Math.round(groundY - 18);
    const pb = L.brush({ z: 0.92, occ: 0 });
    // a long low ridge of rubble the towers stand in
    for (let x = 0; x < L.w; x++) {
      const xp = P ? x % Math.round(P * 0.25) : x;
      const h = 10 + Math.round(6 * Math.sin(xp * 0.021) + 4 * Math.sin(xp * 0.057 + 1));
      L.rect(x, base - h, 1, H - base + h, minimal ? C.smoke1 : C.smoke2);
    }
    for (const [x, i] of spots(0.25, minimal ? 150 : 90, 1)) {
      const kind = hash(i, 5 + seed);
      twice(0.25, (xx) => {
        const tone = minimal ? C.smoke1 : C.smoke3;
        if (kind < 0.45) tower(L, xx, base, 14 + hash(i, 6) * 12, 70 + hash(i, 7) * 70, tone, i);
        else if (kind < 0.75) arch(L, xx, base, 40 + hash(i, 8) * 30, 46 + hash(i, 9) * 30, tone, i);
        else column(L, xx, base, 8, 40 + hash(i, 10) * 40, tone, i);
      }, x);
    }
    void pb;
  } });
  if (!minimal) {
    // ---- mid: columns, walls, the giant's hand --------------------------------------------------------------------
    stages.push({ name: 'mid', paint(/** @type {any} */ ctx) {
      const L = ctx.layers.mid, base = Math.round(groundY - 6);
      L.brush({ z: 0.8, occ: 0 });
      for (let x = 0; x < L.w; x++) {
        const xp = P ? x % Math.round(P * 0.5) : x;
        const h = 6 + Math.round(4 * Math.sin(xp * 0.03 + 2) + 3 * Math.sin(xp * 0.083));
        L.rect(x, base - h, 1, H - base + h, C.smoke1);
      }
      for (const [x, i] of spots(0.5, 70, 2)) {
        const kind = hash(i, 15 + seed);
        twice(0.5, (xx) => {
          if (kind < 0.4) column(L, xx, base, 10 + hash(i, 16) * 6, 50 + hash(i, 17) * 60, C.smoke1, i + 100);
          else if (kind < 0.62) wall(L, xx, base, 40 + hash(i, 18) * 50, 26 + hash(i, 19) * 34, C.smoke1, i + 100);
          else if (kind < 0.8) arch(L, xx, base, 34 + hash(i, 8) * 24, 40 + hash(i, 20) * 26, C.smoke1, i + 100);
          else hand(L, xx, base, C.smoke1, i);
        }, x);
      }
    } });
    // ---- near: dead trees, rubble ---------------------------------------------------------------------------------
    stages.push({ name: 'near', paint(/** @type {any} */ ctx) {
      const L = ctx.layers.near, base = Math.round(groundY + 4);
      L.brush({ z: 0.68, occ: 0 });
      for (let x = 0; x < L.w; x++) {
        const xp = P ? x % Math.round(P * 0.75) : x;
        const h = 4 + Math.round(3 * Math.sin(xp * 0.05) + 2 * Math.sin(xp * 0.13 + 1));
        L.rect(x, base - h, 1, H - base + h, C.obs1);
      }
      for (const [x, i] of spots(0.75, 120, 3)) {
        const kind = hash(i, 25 + seed);
        twice(0.75, (xx) => {
          if (kind < 0.55) tree(L, xx, base, 60 + hash(i, 26) * 70, C.obs2, i);
          else rubble(L, xx, base, 20 + hash(i, 27) * 30, C.obs2, i);
        }, x);
      }
    } });
  }
  // ---- play: the obsidian ground, its lip and dead grass; the altar on the title screen -------------------------
  if (o.ground !== false) stages.push({ name: 'ground', paint(/** @type {any} */ ctx) {
    const L = ctx.layers.play;
    L.brush({ z: Z.SURFACE, occ: 255 });
    for (let x = 0; x < L.w; x++) {
      const xp = P ? x % P : x;
      const lip = Math.round(1.2 * Math.sin(xp * 0.11) + 1.1 * Math.sin(xp * 0.037 + 2) + (hash(xp >> 2, 41) > 0.85 ? 1 : 0));
      const top = groundY + lip;
      L.rect(x, top, 1, H - top, C.obs1);
      L.put(x, top, C.obs3);                                                          // the worn lip catches light
      if (hash(xp, 77) > 0.86) L.rect(x, top + 3 + Math.floor(hash(xp, 78) * 30), 1, 2 + Math.floor(hash(xp, 79) * 3), C.obs2);   // strata flecks
    }
    // strata bands in the cut face
    for (let y = groundY + 9; y < H; y += 11) for (let x = 0; x < L.w; x++) {
      const xp = P ? x % P : x;
      if (Math.sin(xp * 0.02 + y) > -0.3) L.put(x, y + Math.round(Math.sin(xp * 0.05 + y * 0.3)), C.obs0);
    }
    // tufts of dead grass on the lip
    L.brush({ z: Z.SURFACE - 0.01, occ: 0 });
    const span = P || W;
    for (let x = 2; x < span; x += 3) {
      if (hash(x, 91 + seed) < 0.55) continue;
      const h = 2 + Math.floor(hash(x, 92) * 5), lean = hash(x, 93) > 0.5 ? 1 : -1;
      twice(1, (xx) => {
        const top = groundY + Math.round(1.2 * Math.sin(x * 0.11) + 1.1 * Math.sin(x * 0.037 + 2));
        L.line(xx, top, xx + lean, top - h, C.obs2, 1);
      }, x);
    }
    if (o.altar) altar(L, W / 2, groundY);
  } });
  // ---- fore: black roots and chains in front -----------------------------------------------------------------
  if (o.fore !== false && !minimal) stages.push({ name: 'fore', paint(/** @type {any} */ ctx) {
    const L = ctx.layers.fore;
    L.brush({ z: 0.1, occ: 0 });
    for (const [x, i] of spots(1.25, 520, 4)) {
      const kind = hash(i, 55 + seed);
      twice(1.25, (xx) => {
        if (kind < 0.5) { // hanging chain from the top
          const len = 30 + hash(i, 56) * 50;
          for (let y = 0; y < len; y += 4) { L.rect(xx, y, 2, 3, C.ink); L.rect(xx - 1, y + 3, 4, 1, C.ink); }
          L.disc(xx + 1, len + 3, 3, C.ink);
        } else { // a root mass rising from the bottom
          const h = 18 + hash(i, 57) * 22;
          L.poly([[xx - 22, H], [xx - 6, H - h * 0.6], [xx - 2, H - h], [xx + 4, H - h * 0.7], [xx + 26, H]], C.ink);
          L.line(xx - 2, H - h, xx - 12, H - h - 12, C.ink, 2);
          L.line(xx + 2, H - h * 0.8, xx + 14, H - h - 6, C.ink, 1);
        }
      }, x);
    }
  } });

  return bakeScene({ seed, view: [W, H], size: [sceneW, H], layers, stages });
}

// ---- kit ----------------------------------------------------------------------------------------------------------
/** @param {any} L @param {number} x @param {number} base @param {number} w @param {number} h @param {number} c @param {number} i */
function tower(L, x, base, w, h, c, i) {
  w = Math.round(w); h = Math.round(h);
  L.rect(x, base - h, w, h, c);
  // a broken crown
  for (let k = 0; k < w; k++) { const d = Math.floor(hash(k + i * 31, 3) * 7); L.rect(x + k, base - h - d, 1, d, c); }
  // windows: dark slits read as ruin
  for (let y = base - h + 10; y < base - 12; y += 16) if (hash(y, i) > 0.3) L.rect(x + Math.round(w / 2) - 1, y, 2, 6, mix(c, 0x000000, 0.25));
}
/** @param {any} L @param {number} x @param {number} base @param {number} w @param {number} h @param {number} c @param {number} i */
function arch(L, x, base, w, h, c, i) {
  w = Math.round(w); h = Math.round(h);
  const pw = Math.max(5, Math.round(w * 0.18)), r = (w - pw * 2) / 2, cx = x + w / 2, top = base - h;
  L.rect(x, top + r, pw, h - r, c);
  const broken = hash(i, 4) > 0.55;
  if (!broken) L.rect(x + w - pw, top + r, pw, h - r, c);
  else L.rect(x + w - pw, base - h * 0.45, pw, h * 0.45, c);
  // the arch band: a half ring
  for (let a = 0; a <= 64; a++) {
    if (broken && a > 40) break;
    const t = Math.PI * (1 + a / 64), ox = cx + Math.cos(t) * (r + pw / 2), oy = top + r + Math.sin(t) * (r + pw / 2);
    L.disc(Math.round(ox), Math.round(oy), Math.max(2, Math.round(pw / 2)), c);
  }
}
/** @param {any} L @param {number} x @param {number} base @param {number} w @param {number} h @param {number} c @param {number} i */
function column(L, x, base, w, h, c, i) {
  w = Math.round(w); h = Math.round(h);
  L.rect(x, base - h, w, h, c);
  L.rect(x - 2, base - 4, w + 4, 4, c);                                    // the plinth
  // a snapped top: jagged
  const tilt = hash(i, 12) > 0.5;
  for (let k = 0; k < w; k++) { const d = Math.floor((tilt ? k : w - k) / w * 6 + hash(k, i) * 3); L.rect(x + k, base - h - d, 1, d, c); }
  // flutes
  for (let k = 2; k < w - 1; k += 3) L.rect(x + k, base - h + 4, 1, h - 10, mix(c, 0x000000, 0.18));
}
/** @param {any} L @param {number} x @param {number} base @param {number} w @param {number} h @param {number} c @param {number} i */
function wall(L, x, base, w, h, c, i) {
  w = Math.round(w); h = Math.round(h);
  for (let k = 0; k < w; k++) {
    const top = Math.round(h * (0.55 + 0.45 * Math.abs(Math.sin(k * 0.09 + i))) - hash(k, i + 3) * 4);
    L.rect(x + k, base - top, 1, top, c);
  }
  // courses
  for (let y = base - 6; y > base - h; y -= 7) for (let k = 0; k < w; k += 1) if ((k + (y >> 2)) % 13 !== 0) L.put(x + k, y, mix(c, 0x000000, 0.12));
}
/** a fallen colossus' hand, fingers to the sky @param {any} L @param {number} x @param {number} base @param {number} c @param {number} i */
function hand(L, x, base, c, i) {
  const s = 0.8 + hash(i, 33) * 0.5;
  L.ellipse(x + 22 * s, base - 8 * s, 26 * s, 10 * s, c);
  const fingers = [[-14, 30], [-4, 40], [6, 44], [16, 38], [28, 22]];
  for (const [fx, fh] of fingers) L.capsule(x + (22 + fx) * s, base - 10 * s, x + (22 + fx * 1.15) * s, base - (10 + fh) * s, 4 * s, 3 * s, c);
}
/** @param {any} L @param {number} x @param {number} base @param {number} h @param {number} c @param {number} i */
function tree(L, x, base, h, c, i) {
  const branch = (/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ ang, /** @type {number} */ len, /** @type {number} */ wd, /** @type {number} */ depth) => {
    const x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len;
    L.capsule(x0, y0, x1, y1, wd, Math.max(0.5, wd * 0.6), c);
    if (depth <= 0 || len < 6) return;
    const n = 2;
    for (let k = 0; k < n; k++) {
      const a = ang + (k === 0 ? -1 : 1) * (0.35 + hash(i * 7 + depth, k) * 0.5);
      branch(x1, y1, a, len * (0.55 + hash(i + depth, k + 9) * 0.2), wd * 0.6, depth - 1);
    }
  };
  branch(x, base, -Math.PI / 2 + (hash(i, 61) - 0.5) * 0.3, h * 0.45, 4, 4);
  L.ellipse(x, base, 10, 4, c);                                             // roots
}
/** @param {any} L @param {number} x @param {number} base @param {number} w @param {number} c @param {number} i */
function rubble(L, x, base, w, c, i) {
  for (let k = 0; k < 5; k++) {
    const rx = x + hash(i, k) * w, ry = base - hash(i, k + 5) * 6, rr = 3 + hash(i, k + 9) * 6;
    L.disc(Math.round(rx), Math.round(ry), Math.round(rr), mix(c, 0x000000, hash(i, k + 13) * 0.3));
  }
  // a toppled block
  L.poly([[x + w * 0.2, base], [x + w * 0.35, base - 14], [x + w * 0.8, base - 10], [x + w, base]], c);
}
/** the altar of tuning: three stepped stones under the sphere @param {any} L @param {number} cx @param {number} gy */
function altar(L, cx, gy) {
  L.brush({ z: Z.SURFACE - 0.02, occ: 255 });
  const steps = [[120, 8, C.obs2], [86, 8, C.obs2], [54, 7, C.obs3]];
  let y = gy;
  for (const [w, h, c] of steps) {
    y -= h;
    L.rect(Math.round(cx - w / 2), y, w, h, c);
    L.rect(Math.round(cx - w / 2), y, w, 1, C.obs4);                        // the worn top edge
    for (let x = Math.round(cx - w / 2) + 4; x < cx + w / 2 - 2; x += 9) L.rect(x, y + 2, 1, h - 3, C.obs1);   // joints
  }
  // rune grooves on the top slab that will glow from the light above
  L.brush({ z: Z.SURFACE - 0.03, occ: 0, emis: 40 });
  for (let k = -3; k <= 3; k++) L.rect(Math.round(cx + k * 7 - 1), y + 3, 2, 1, C.cyanDeep);
}

// ---- light env: the colour comes back with the gauge (0 = grey LIMBO, 1 = full resonance) -----------------------
/** @param {number} level 0..1 @param {{ dark?: number }} [o] */
export function worldEnv(level, o = {}) {
  const t = clamp(level, 0, 1), dk = o.dark ?? 0;
  const v = (/** @type {number[]} */ a, /** @type {number[]} */ b) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const dim = 1 - dk * 0.7;
  const s = (/** @type {number[]} */ c) => [c[0] * dim, c[1] * dim, c[2] * dim];
  return {
    palette: null,
    sky: { top: s(v([0.004, 0.005, 0.007], [0.025, 0.006, 0.06])), bottom: s(v([0.055, 0.06, 0.066], [0.03, 0.16, 0.22])) },
    ambient: { near: s(v([0.045, 0.047, 0.055], [0.05, 0.06, 0.09])), far: s(v([0.14, 0.15, 0.165], [0.12, 0.17, 0.24])) },
    sun: { dir: [0.3, 0.95], intensity: 0.22 * dim, color: v([0.8, 0.85, 0.95], [0.75, 0.85, 1.0]) },
    fog: { near: s(v([0.07, 0.075, 0.085], [0.04, 0.12, 0.16])), far: s(v([0.2, 0.21, 0.23], [0.2, 0.12, 0.36])), start: 0.5, density: 0.85, hue: 0.2 },
    grade: { saturation: lerp(0.45, 1.25, t), contrast: 1.08, exposure: lerp(1, 1.08, t), dither: 0, tint: v([1, 1, 1], [0.9, 1.02, 1.18]) },
    bloom: { threshold: 0.85, intensity: 1.5, halo: 0.08 },
    lights: { dither: 0.0, wobble: 0.2 },
    gi: { emissiveGain: 1.6 },
    emissiveGain: 0.6,
    litClamp: 0.8,
  };
}

/** the aurora over the sky: it only shows where the sky is open, and grows with the colour @param {any} r @param {number} cam @param {number} lv @param {number} t */
export function drawAurora(r, cam, lv, t, gain = 1) {
  if (lv < 0.12) return;
  r.fx.style({ blend: 'add', lit: false, z: 0.97 });
  const a = (lv - 0.12) * 0.26 * gain, N = 40, step = W / N;
  for (let i = 0; i < N; i++) {
    const x0 = i * step, x1 = x0 + step, w0 = x0 + cam * 0.05, w1 = x1 + cam * 0.05;
    const y0 = 30 + Math.sin(w0 * 0.018 + t * 0.4) * 14 + Math.sin(w0 * 0.047) * 6, y1 = 30 + Math.sin(w1 * 0.018 + t * 0.4) * 14 + Math.sin(w1 * 0.047) * 6;
    const h0 = 14 + Math.sin(w0 * 0.03 + t * 0.6) * 8, h1 = 14 + Math.sin(w1 * 0.03 + t * 0.6) * 8;
    const col = mix(C.cyan2, C.pink, (Math.sin(w0 * 0.011) + 1) / 2);
    r.fx.quad(cam + x0, Math.round(y0), cam + x1, Math.round(y1), cam + x1, Math.round(y1 + h1), cam + x0, Math.round(y0 + h0), col, a * (0.6 + 0.4 * Math.sin(w0 * 0.07 + t)));
    r.fx.quad(cam + x0, Math.round(y0 + h0), cam + x1, Math.round(y1 + h1), cam + x1, Math.round(y1 + h1 + 10), cam + x0, Math.round(y0 + h0 + 10), C.purple, a * 0.25);
  }
}

