// @ts-check
// The hero: a rough obsidian sphere with a soul core inside, a sword driven diagonally through its body.
// While it runs, rolls or leaps the sword is hidden and it floats as a light soul sphere (sword: false).
import { Z } from '../engine/pixelcore.js';
import { C, LIN, mix, hash, clamp } from './common.js';

export const ORB_R = 11;

// the facets of the rough obsidian: seeds on the unit disc, each a chip of glassy black
const SEEDS = Array.from({ length: 11 }, (_, i) => {
  const a = hash(i, 11) * Math.PI * 2, d = Math.sqrt(hash(i, 23)) * 0.95;
  return [Math.cos(a) * d, Math.sin(a) * d, Math.floor(hash(i, 37) * 4)];
});
const FACET = [C.obs1, C.obs2, C.obs3, C.obs2];
// cracks the core light leaks through: angle and length (unit radius)
const CRACKS = [[0.4, 0.95], [1.9, 0.75], [3.1, 0.9], [4.4, 0.7], [5.4, 0.85]];

/**
 * @param {any} r renderer frame
 * @param {number} x centre, world px
 * @param {number} y centre, world px
 * @param {{ roll?: number, sword?: boolean, core?: number, squash?: number, hue?: number, invincible?: number, scale?: number, light?: number, flash?: number, z?: number }} [o]
 *   core 0..1 the beat pulse; hue 0 cyan → 1 aurora pink/purple; invincible > 0 an aurora shell; flash a hit's white
 */
export function drawOrb(r, x, y, o = {}) {
  const R = ORB_R * (o.scale ?? 1), roll = o.roll ?? 0, sq = clamp(o.squash ?? 0, 0, 1), core = clamp(o.core ?? 0, 0, 1);
  const z = o.z ?? Z.HERO, cx = Math.round(x), cy = Math.round(y);
  const rx = R * (1 + 0.22 * sq), ry = R * (1 - 0.42 * sq);
  const ca = Math.cos(-roll), sa = Math.sin(-roll);
  const hueCol = mix(C.cyan, C.pink, o.hue ?? 0), coreHot = mix(C.cyan1, C.pink1, o.hue ?? 0);
  const b = r.batch;

  // the sword, behind the body: only its hilt and tip show either side
  if (o.sword) {
    const ang = Math.PI * 0.23, dx = Math.cos(ang), dy = Math.sin(ang), L0 = R * 1.75, L1 = R * 1.65;
    const hx = cx - dx * L0, hy = cy - dy * L0, tx = cx + dx * L1, ty = cy + dy * L1;
    b.style({ z: z + 0.012, occ: 0, emis: 0, shade: 'flat', outline: null });
    b.line(cx - dx * R * 0.9, cy - dy * R * 0.9, tx, ty, 3, C.steel2);
    b.line(cx - dx * R * 0.9 + 1, cy - dy * R * 0.9 - 1, tx + 1, ty - 1, 1, C.steel4);      // the lit edge
    b.style({ z: z - 0.006 });
    const gx = cx - dx * R * 1.02, gy = cy - dy * R * 1.02;                                   // cross-guard at the body
    b.line(gx - dy * 5, gy + dx * 5, gx + dy * 5, gy - dx * 5, 2, C.steel1);
    b.line(gx, gy, hx, hy, 2, C.obs3);                                                         // grip
    b.circle(Math.round(hx - dx * 1.5), Math.round(hy - dy * 1.5), 1.5, C.steel3);           // pommel
    b.style({ emis: 120 });
    b.pixel(Math.round(gx), Math.round(gy), hueCol);                                           // a rune gem in the guard
  }

  // the body: rough obsidian chips that turn with the roll, a cool sheen from the upper left
  b.style({ z, occ: 0, emis: 0, shade: 'flat', outline: null });
  const X0 = Math.floor(cx - rx - 1), X1 = Math.ceil(cx + rx + 1), Y0 = Math.floor(cy - ry - 1), Y1 = Math.ceil(cy + ry + 1);
  for (let py = Y0; py <= Y1; py++) for (let px = X0; px <= X1; px++) {
    const u = (px + 0.5 - cx) / rx, v = (py + 0.5 - cy) / ry, d2 = u * u + v * v;
    if (d2 > 1) continue;
    const ru = u * ca - v * sa, rv = u * sa + v * ca;
    let best = 9, bi = 0, second = 9;
    for (let i = 0; i < SEEDS.length; i++) {
      const s = SEEDS[i], e = (ru - s[0]) ** 2 + (rv - s[1]) ** 2;
      if (e < best) { second = best; best = e; bi = i; } else if (e < second) second = e;
    }
    let c = FACET[SEEDS[bi][2]];
    if (second - best < 0.035) c = C.obs0;                                  // the seams between chips
    const lit = -u * 0.6 - v * 0.8;                                         // facing the sheen
    if (lit > 0.55 && d2 > 0.25) c = mix(c, C.obs5, 0.55);
    else if (lit > 0.3) c = mix(c, C.obs4, 0.35);
    if (d2 > 0.82) c = lit > 0.2 ? C.obs4 : C.obs0;                          // the rim
    if (o.flash) c = mix(c, C.white, o.flash);
    b.pixel(px, py, c);
  }

  // the soul core, seen through the glass, and the cracks its light leaks along
  const cr = 2.6 + core * 2.2 + (o.invincible ? 1 : 0);
  b.style({ z: z - 0.004, emis: 110 + Math.round(core * 60) });
  for (const [a0, len] of CRACKS) {
    const a = a0 + roll, ex = cx + Math.cos(a) * rx * len * (0.75 + core * 0.2), ey = cy + Math.sin(a) * ry * len * (0.75 + core * 0.2);
    b.line(cx, cy, ex, ey, 1, mix(C.cyanDeep, hueCol, 0.45 + core * 0.5));
  }
  b.style({ emis: 150 + Math.round(core * 90) });
  b.circle(cx + 0.5, cy + 0.5, cr, hueCol);
  b.circle(cx + 0.5, cy + 0.5, Math.max(1, cr - 1.6), coreHot);

  // a real light at the core: the ground and the ruins answer the heartbeat
  const k = o.light ?? 1;
  if (k > 0) r.addLight({ x: cx, y: cy, color: o.hue ? mixLin(LIN.cyan, LIN.pink, o.hue) : LIN.cyan, intensity: (0.55 + core * 0.9) * k, radius: 52 + core * 34, kind: 'glow', important: true, name: 'core' });
  if (o.invincible) {
    r.fx.style({ blend: 'add', lit: false, z: 0 });
    const t = o.invincible;
    r.fx.ring(cx + 0.5, cy + 0.5, rx + 3 + (t * 7 % 2), 1, (Math.floor(t * 8) & 1) ? C.pink : C.cyan, 0.75, 1);
    r.fx.ring(cx + 0.5, cy + 0.5, rx + 6, 1, C.purple, 0.35, 1);
  }
}

/** @param {number[]} a @param {number[]} b @param {number} t */
function mixLin(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
