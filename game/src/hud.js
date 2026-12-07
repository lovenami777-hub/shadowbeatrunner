// @ts-check
// Shared HUD pieces drawn in exact colours on top of the lit frame: shields, the resonance gauge, item icons,
// judgement pop-ups, buttons.
import { C, W, H, text, measure, F, mix, clamp, uiRing } from './common.js';

/** three shield gems, filled while they hold @param {any} ui @param {number} x @param {number} y @param {number} n @param {number} flash */
export function drawShields(ui, x, y, n, flash = 0) {
  for (let i = 0; i < 3; i++) {
    const on = i < n, gx = x + i * 13;
    const c = on ? C.cyan : C.obs3, edge = on ? C.cyan1 : C.obs4;
    // a hexagonal gem, 9 × 10 px
    const rows = [[3, 3], [2, 5], [1, 7], [1, 7], [1, 7], [1, 7], [2, 5], [3, 3]];
    rows.forEach(([o, w], k) => ui.rect(gx + o, y + k, w, 1, k === 0 || k === rows.length - 1 ? edge : c, 1));
    ui.rect(gx, y + 2, 1, 4, C.obs0, 1); ui.rect(gx + 8, y + 2, 1, 4, C.obs0, 1);
    if (on) ui.rect(gx + 3, y + 2, 1, 2, C.white, 0.85);
    if (!on && flash > 0 && i === n) ui.rect(gx - 1, y - 1, 11, 10, C.red, flash);
  }
}

/** the resonance gauge: a bar of rune notches, grey → cyan → aurora @param {any} ui @param {number} x @param {number} y @param {number} w @param {number} pct 0..100 @param {number} beat 0..1 pulse */
export function drawGauge(ui, x, y, w, pct, beat = 0) {
  const p = clamp(pct / 100, 0, 1);
  ui.rect(x - 1, y - 1, w + 2, 7, C.obs0, 0.9);
  ui.rect(x, y, w, 5, C.obs2, 1);
  const fill = Math.round(w * p);
  for (let i = 0; i < fill; i++) {
    const t = i / w, c = t < 0.5 ? mix(C.cyan3, C.cyan, t * 2) : mix(C.cyan, C.pink, (t - 0.5) * 2);
    ui.rect(x + i, y, 1, 5, c, 1);
  }
  if (fill > 0) ui.rect(x + fill - 1, y - 1, 1, 7, C.white, 0.5 + beat * 0.5);
  for (let i = 1; i < 10; i++) ui.rect(x + Math.round(w * i / 10), y, 1, 5, C.obs0, 0.6);
  text(ui, `${Math.floor(pct)}%`, x + w + 5, y - 1, p >= 1 ? C.pink1 : C.cyan1, { font: F.ui });
}

/**
 * an invincibility item icon: grey until it is charged, then in colour; a ring counts down while it runs
 * @param {any} ui @param {number} x @param {number} y @param {string} label @param {string} key
 * @param {'locked' | 'ready' | 'active' | 'used'} state @param {number} t 0..1 the active time left, or the charge @param {number} tick
 */
export function drawItem(ui, x, y, label, key, state, t, tick) {
  const S = 22, ready = state === 'ready', active = state === 'active';
  const frame = ready ? (Math.floor(tick / 15) & 1 ? C.pink : C.cyan) : active ? C.white : C.obs4;
  ui.rect(x - 1, y - 1, S + 2, S + 2, C.obs0, 0.9);
  ui.rect(x, y, S, S, ready || active ? C.purpleDeep : C.obs1, 1);
  ui.rect(x, y, S, 1, frame, 1); ui.rect(x, y + S - 1, S, 1, frame, 1); ui.rect(x, y, 1, S, frame, 1); ui.rect(x + S - 1, y, 1, S, frame, 1);
  // the emblem: a shield crest, grey or in aurora colour
  const col = state === 'locked' || state === 'used' ? C.obs4 : C.cyan, col2 = state === 'locked' || state === 'used' ? C.obs3 : C.pink;
  const cx = x + S / 2 - 0.5;
  const rows = [[6, 10], [6, 10], [6, 10], [7, 8], [7, 8], [8, 6], [9, 4], [10, 2]];
  rows.forEach(([o, w], k) => { ui.rect(x + o - 1, y + 4 + k, w, 1, k < 3 ? col : col2, 1); });
  ui.rect(Math.round(cx), y + 5, 1, 6, C.white, state === 'locked' || state === 'used' ? 0.2 : 0.9);
  text(ui, label, x + S / 2, y + S - 8, state === 'locked' || state === 'used' ? C.obs5 : C.white, { font: F.tiny, align: 'center' });
  if (state === 'locked') {             // the charge toward unlocking, as a bar under the icon
    ui.rect(x, y + S + 2, S, 2, C.obs2, 1);
    ui.rect(x, y + S + 2, Math.round(S * clamp(t, 0, 1)), 2, C.cyan3, 1);
  }
  if (active) uiRing(ui, x + S / 2, y + S / 2, S / 2 + 3, C.pink1, 0.9, 0, t, 1);
  text(ui, key, x + S / 2, y + S + 6, ready ? C.cyan1 : C.obs5, { font: F.tiny, align: 'center' });
}

/** a judgement word that rises and fades @param {any} ui @param {{ word: string, color: number, x: number, y: number, age: number }} p */
export function drawPop(ui, p) {
  const a = clamp(1 - p.age / 0.6, 0, 1);
  if (a <= 0) return;
  text(ui, p.word, Math.round(p.x), Math.round(p.y - p.age * 18), p.color, { font: F.bold, align: 'center', shadow: C.ink });
  void a;
}

/** a flat obsidian button in exact colours @param {any} ui @param {number} x @param {number} y @param {number} w @param {number} h @param {string} label @param {boolean} focus @param {number} tick */
export function drawButton(ui, x, y, w, h, label, focus, tick) {
  ui.rect(x, y, w, h, focus ? C.obs2 : C.obs1, 0.92);
  const edge = focus ? (Math.floor(tick / 20) & 1 ? C.cyan : C.cyan1) : C.obs4;
  ui.rect(x, y, w, 1, edge, 1); ui.rect(x, y + h - 1, w, 1, C.obs0, 1); ui.rect(x, y, 1, h, edge, 1); ui.rect(x + w - 1, y, 1, h, C.obs0, 1);
  text(ui, label, x + w / 2, y + Math.round(h / 2) - 3, focus ? C.white : C.smoke4, { font: F.ui, align: 'center' });
}

/** a title in big letters with a cyan rim @param {any} ui @param {string} s @param {number} y @param {number} a @param {number} [color] */
export function bigTitle(ui, s, y, a, color = C.white) {
  if (a <= 0) return;
  const f = F.big;
  const w = measure(s, f);
  const x = Math.round(W / 2 - w / 2);
  text(ui, s, x + 1, y + 1, C.cyan3, { font: f });
  text(ui, s, x, y, color, { font: f });
  void H;
}
