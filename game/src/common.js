// @ts-check
// Shadow Beat Runner — shared pieces: frame, colours, game state, input, music, grain / vignette.
import { createSequencer, hexToLinear, font, scaleFont } from '../engine/pixelcore.js';
const { FONT_UI, FONT_BOLD, FONT_TINY } = font;

export const W = 480, H = 270;
export const GROUND_Y = 222;          // the top of the run's ground, view px

// ---- colours: an obsidian / smoke world, two living accents ------------------------------------------------------
export const C = {
  ink: 0x07080a, obs0: 0x0c0d10, obs1: 0x15171c, obs2: 0x20232a, obs3: 0x2e323b, obs4: 0x434956, obs5: 0x5e6574,
  smoke0: 0x24272d, smoke1: 0x353940, smoke2: 0x4a4f57, smoke3: 0x636871, smoke4: 0x7d838c, fog: 0x9aa0a8,
  cyan: 0x00ffff, cyan1: 0x6ff6ff, cyan2: 0x00b8c8, cyan3: 0x006a78, cyanDeep: 0x063a44,
  // the second accent: an icy pale cyan and a teal (no violet or pink: the world stays cold)
  pink: 0xb8fff4, pink1: 0xe2fffb, purple: 0x2fb5a8, purple1: 0x8fe8dc, purpleDeep: 0x062a30,
  red: 0xff2a3a, red1: 0xff7a80, redDeep: 0x4a0a10, gold: 0xffd36a, gold1: 0xfff0b8, white: 0xf4f8ff,
  steel0: 0x2a2f38, steel1: 0x4d5562, steel2: 0x7b8594, steel3: 0xb4bdc9, steel4: 0xe2e8f0,
};
export const LIN = { cyan: hexToLinear(0x30f0ff), pink: hexToLinear(0xb0fff0), purple: hexToLinear(0x30b0a0), red: hexToLinear(0xff3040), white: hexToLinear(0xdfe8ff), gold: hexToLinear(0xffd070) };

// ---- what the whole run carries from screen to screen -------------------------------------------------------------
export const G = {
  run: { gauge: 0, perfect: 0, great: 0, good: 0, miss: 0, hits: 0, shields: 3, cleared: false, distance: 0, maxCombo: 0 },
  mini: [0, 0, 0],          // 0..100 per minigame
  settings: { grain: true, shake: true, volume: 1, offset: 0 },   // offset: ms added to every beat judgement (audio latency)
  /** a fresh run */
  reset() {
    Object.assign(G.run, { gauge: 0, perfect: 0, great: 0, good: 0, miss: 0, hits: 0, shields: 3, cleared: false, distance: 0, maxCombo: 0 });
    G.mini = [0, 0, 0];
  },
};
try {
  const s = JSON.parse(localStorage.getItem('sbr.settings') || 'null');
  if (s) Object.assign(G.settings, s);
} catch { /* no storage */ }
export function saveSettings() { try { localStorage.setItem('sbr.settings', JSON.stringify(G.settings)); } catch { /* no storage */ } }

// ---- input: one tap key for the beat, jump, dive, the two invincibility items --------------------------------------
export const INPUT = {
  actions: ['left', 'right', 'up', 'down', 'confirm', 'cancel', 'pause', 'jump', 'dive', 'beat', 'inv5', 'inv10'],
  keys: {
    ArrowLeft: ['left'], KeyA: ['left'], ArrowRight: ['right'], KeyD: ['right'],
    ArrowUp: ['up', 'jump'], KeyW: ['up', 'jump'], Space: ['jump', 'confirm'],
    ArrowDown: ['down', 'dive'], KeyS: ['down', 'dive'],
    KeyF: ['beat'], KeyJ: ['beat'], KeyK: ['beat'],
    KeyQ: ['inv5'], Digit1: ['inv5'], KeyE: ['inv10'], Digit2: ['inv10'],
    Enter: ['confirm'], NumpadEnter: ['confirm'], Escape: ['cancel', 'pause'], Backspace: ['cancel'], KeyP: ['pause'],
  },
  padButtons: { 12: ['up', 'jump'], 13: ['down', 'dive'], 14: ['left'], 15: ['right'], 0: ['jump', 'confirm'], 1: ['dive', 'cancel'], 2: ['beat'], 3: ['beat'], 4: ['inv5'], 5: ['inv10'], 9: ['pause'] },
};

// ---- music: one sequencer per screen, all on the sim clock (the visuals read the same clock) ----------------------
export const BPM = 128, BEAT = 60 / BPM;
/** @param {'intro' | 'title' | 'run' | 'mini' | 'result'} kind @param {number} [start] @param {any[]} [extra] tracks to add (the run's note claps); with them the snare steps aside */
export function makeMusic(kind, start = 0, extra = []) {
  if (kind === 'intro') return createSequencer({ bpm: 60, stepsPerBeat: 4, start, tracks: [
    { voice: 'kick', steps: 'x..x............', gain: 0.9 },
    { voice: 'pad', steps: ['A1', null, null, null, null, null, null, null, null, null, null, null, null, null, null, null], len: 16, gain: 0.35 },
  ] });
  if (kind === 'title') return createSequencer({ bpm: 96, stepsPerBeat: 4, start, tracks: [
    { voice: 'kick', steps: 'x...............x...............', gain: 0.6 },
    { voice: 'pad', steps: ['A2', null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, 'F2', null, null, null, null, null, null, null, null, null, null, null, null, null, null, null], len: 15, gain: 0.3 },
    { voice: 'bell', steps: '....x.......x...........x.......', notes: ['E5', 'A5', 'C6', 'B5'], gain: 0.18 },
  ] });
  if (kind === 'result') return createSequencer({ bpm: 112, stepsPerBeat: 4, start, tracks: [
    { voice: 'kick', steps: 'x...x...x...x...', gain: 0.7 },
    { voice: 'clap', steps: '....x.......x...', gain: 0.4 },
    { voice: 'pad', steps: ['A3', null, null, null, null, null, null, null, 'C4', null, null, null, null, null, null, null, 'F3', null, null, null, null, null, null, null, 'G3', null, null, null, null, null, null, null], len: 8, gain: 0.25 },
    { voice: 'bell', steps: 'x.x.x...x.x.x...', notes: ['A5', 'C6', 'E6', 'G5', 'B5', 'D6'], gain: 0.16 },
  ] });
  // run and minigames: 128 BPM, a heartbeat kick on every beat
  return createSequencer({ bpm: BPM, stepsPerBeat: 4, start, tracks: [
    ...extra,
    { voice: 'kick', steps: 'X...x...X...x...', gain: 0.85 },
    { voice: 'hat', steps: '..x...x...x...x.', gain: 0.25 },
    ...(extra.length ? [] : [{ voice: 'snare', steps: '....x.......x...', gain: 0.45 }]),
    { voice: 'bass', steps: ['A1', null, null, 'A1', null, null, 'A1', null, 'F1', null, null, 'F1', null, null, 'G1', null,
      'A1', null, null, 'A1', null, null, 'C2', null, 'E1', null, null, 'E1', null, null, 'G1', null], len: 2, gain: 0.55 },
    { voice: 'pluck', steps: 'x..x..x.x..x..x.x..x..x.x.x.x.x.', notes: ['A4', 'C5', 'E5', 'A5', 'G4', 'B4', 'E5', 'G5', 'F4', 'A4', 'C5', 'F5', 'E4', 'G#4', 'B4', 'E5'], gain: 0.22 },
  ] });
}

// ---- text ---------------------------------------------------------------------------------------------------------
export const F = { ui: FONT_UI, bold: FONT_BOLD, tiny: FONT_TINY, big: scaleFont(FONT_BOLD, 2) };
/** @param {any} ui @param {string} s @param {number} x @param {number} y @param {number} color @param {any} [o] */
export function text(ui, s, x, y, color, o = {}) { font.draw(ui, s, x, y, { font: FONT_UI, color, ...o }); }
/** @param {string} s @param {any} [f] */
export const measure = (s, f = FONT_UI) => font.measure(s, f);

// ---- small helpers ------------------------------------------------------------------------------------------------
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
/** mix two 0xRRGGBB colours @param {number} a @param {number} b @param {number} t */
export function mix(a, b, t) {
  t = clamp(t, 0, 1);
  const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, t)), g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, t)), bl = Math.round(lerp(a & 255, b & 255, t));
  return (r << 16) | (g << 8) | bl;
}
/** a hash in [0, 1) for integer inputs (deterministic grain, shards) @param {number} a @param {number} [b] */
export function hash(a, b = 0) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** the heart pulse: 1 right on the beat, falling to 0 @param {number} phase 0..1 within the beat */
export const pulse = (phase) => Math.pow(1 - clamp(phase, 0, 1), 3);

// ---- film grain + vignette, drawn last in every screen's UI ---------------------------------------------------------
/** @param {any} ui @param {number} tick @param {number} [strength] */
export function filmFrame(ui, tick, strength = 1) {
  // vignette: stacked frames that darken toward the edges, in whole px
  for (let i = 0; i < 28; i++) {
    const a = 0.085 * strength * (1 - i / 28);
    const ix = Math.round(i * 2.4), iy = Math.round(i * 1.5);
    ui.rect(ix, iy, W - ix * 2, 2, 0x000000, a);
    ui.rect(ix, H - iy - 2, W - ix * 2, 2, 0x000000, a);
    ui.rect(ix, iy + 2, 3, H - iy * 2 - 4, 0x000000, a);
    ui.rect(W - ix - 3, iy + 2, 3, H - iy * 2 - 4, 0x000000, a);
  }
  if (!G.settings.grain) return;
  // grain: sparse single px, the pattern held for 4 ticks so it flickers like film rather than boiling
  const seed = Math.floor(tick / 4);
  for (let i = 0; i < 260; i++) {
    const x = Math.floor(hash(i, seed) * W), y = Math.floor(hash(i + 7919, seed) * H), v = hash(i + 104729, seed);
    ui.rect(x, y, 1, 1, v > 0.5 ? 0xd8dde4 : 0x000000, 0.06 * strength + v * 0.05 * strength);
  }
  // a rare vertical scratch
  if (hash(seed, 99) > 0.93) ui.rect(Math.floor(hash(seed, 3) * W), 0, 1, H, 0xc8ccd2, 0.06 * strength);
}

/** a fade over the frame for in-scene steps @param {any} ui @param {number} a @param {number} [color] */
export function veil(ui, a, color = 0x000000) { if (a > 0) ui.rect(0, 0, W, H, color, clamp(a, 0, 1)); }

/** a ring drawn in UI px (exact colour) @param {any} ui @param {number} cx @param {number} cy @param {number} r @param {number} color @param {number} a @param {number} [from] 0..1 start of the arc @param {number} [to] 0..1 end */
export function uiRing(ui, cx, cy, r, color, a, from = 0, to = 1, thick = 1) {
  const n = Math.max(24, Math.round(r * 7));
  let lx = -9999, ly = -9999;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (t < from || t > to) continue;
    const ang = -Math.PI / 2 + t * Math.PI * 2;
    const x = Math.round(cx + Math.cos(ang) * r), y = Math.round(cy + Math.sin(ang) * r);
    if (x === lx && y === ly) continue;
    lx = x; ly = y;
    ui.rect(x - (thick >> 1), y - (thick >> 1), thick, thick, color, a);
  }
}
