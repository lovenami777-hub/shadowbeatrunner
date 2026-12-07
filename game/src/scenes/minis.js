// @ts-check
// The three focused tuning minigames. The background is stripped to a far fog of ruins so only the timing reads.
//   1 HEARTBEAT TUNING   a ring closes on the target on every beat: tap as it meets it. Cyan = hit, red = miss
//                        (a red after-image stays), every hit swells the core.
//   2 COLOR WAVE FILL    obsidian shards drift in from the left; dodge them (up / down) and gather the cyan and
//                        aurora waves into the round gauge at the bottom.
//   3 RESONANCE RUNES    cyan rune rings of different sizes close on the core rune; tap on the beat when one
//                        matches the core and it bursts.
import { STEP } from '../../engine/pixelcore.js';
import { W, H, C, LIN, G, BEAT, makeMusic, clamp, lerp, mix, hash, pulse, filmFrame, veil, text, F, uiRing } from '../common.js';
import { drawOrb } from '../orb.js';
import { bakeWorld, worldEnv } from '../world.js';
import { drawPop } from '../hud.js';

const CX = W / 2, CY = 128;
const INTRO_BEATS = 4;

/**
 * The frame every minigame shares: a minimal world, the music, a count-in card, the play, a score card, the next scene.
 * @param {any} app
 * @param {{ index: number, title: string, help: string, beats: number, next: string, demoTap?: (t: number) => boolean,
 *   reset: () => void, update: (t: number, dt: number, tap: boolean, input: any) => void, render: (r: any, t: number, beat: number) => void,
 *   ui: (ui: any, t: number, beat: number) => void, score: () => number, level: () => number }} cfg
 */
function miniScene(app, cfg) {
  let baked = /** @type {any} */ (null);
  const demo = !!app.param('demo', false);
  const S = { t: 0, music: makeMusic('mini'), envLevel: -1, done: false, outT: 0, pops: /** @type {any[]} */ ([]) };
  const playEnd = (INTRO_BEATS + cfg.beats + 1) * BEAT;
  function reset() { S.t = 0; S.music = makeMusic('mini'); S.done = false; S.outT = 0; S.pops = []; cfg.reset(); }
  function step(/** @type {number} */ dt, /** @type {boolean} */ tap, /** @type {any} */ input) {
    S.t += dt;
    for (const p of S.pops) p.age += dt;
    S.pops = S.pops.filter((p) => p.age < 0.6);
    if (S.t > INTRO_BEATS * BEAT && !S.done) cfg.update(S.t - INTRO_BEATS * BEAT, dt, tap, input);
    if (S.t >= playEnd && !S.done) { S.done = true; G.mini[cfg.index] = Math.round(cfg.score()); app.audio.play('chime', { gain: 0.6 }); }
    if (S.done) S.outT += dt;
  }
  const demoInput = { up: false, down: false, y: -1 };
  function syncEnv() {
    const lv = Math.round(cfg.level() * 30) / 30;
    if (lv !== S.envLevel) { S.envLevel = lv; app.renderer.setEnvironment(worldEnv(lv * 0.8, { dark: 0.55 })); }
  }
  const scene = {
    camera: { x: 0, y: 0 },
    pop(/** @type {string} */ word, /** @type {number} */ color, /** @type {number} */ x, /** @type {number} */ y) { S.pops.push({ word, color, x, y, age: 0 }); },
    enter() {
      baked = baked || bakeWorld({ minimal: true, seed: 20 + cfg.index, horizon: 252 });
      app.setLayers(baked);
      S.envLevel = -1;
      reset();
      syncEnv();
    },
    update(/** @type {number} */ dt) {
      const i = app.input, p = i.pointer;
      const lt = S.t - INTRO_BEATS * BEAT;
      const tap = demo ? !!cfg.demoTap?.(lt) : (i.pressed('beat') || i.pressed('jump') || (p && p.pressed));
      const input = demo ? demoInput : { up: i.down('up'), down: i.down('down'), y: p && p.down ? p.y : -1 };
      S.music.update(S.t, app.audio);
      step(dt, tap, input);
      if (S.done && S.outT > 2.4) { S.outT = -99; app.switchTo(cfg.next); }
      syncEnv();
    },
    time(/** @type {number} */ t) { reset(); for (let k = 0, n = Math.round(t / STEP); k < n; k++) step(STEP, !!cfg.demoTap?.(S.t - INTRO_BEATS * BEAT), demoInput); syncEnv(); },
    render(/** @type {any} */ r) {
      app.renderer.setScreenShake(0, 0);
      cfg.render(r, S.t - INTRO_BEATS * BEAT, pulse(S.music.beat(S.t)));
    },
    drawUi(/** @type {any} */ ui) {
      const lt = S.t - INTRO_BEATS * BEAT, beat = pulse(S.music.beat(S.t));
      cfg.ui(ui, lt, beat);
      for (const p of S.pops) drawPop(ui, p);
      text(ui, `TUNING ${cfg.index + 1}/3`, 10, 9, C.smoke4, { font: F.tiny });
      text(ui, cfg.title, 10, 17, C.cyan1, { font: F.ui });
      // the time left, as a thin rune bar
      const prog = clamp(lt / ((cfg.beats + 1) * BEAT), 0, 1);
      ui.rect(W - 110, 12, 100, 1, C.smoke2, 0.8);
      ui.rect(W - 110, 12, Math.round(100 * prog), 1, C.cyan2, 1);
      if (lt < 0) {                       // the count-in card
        const n = Math.ceil(-lt / BEAT);
        veil(ui, 0.35);
        text(ui, cfg.title, W / 2, 84, C.white, { font: F.big, align: 'center', shadow: C.cyan3 });
        text(ui, cfg.help, W / 2, 112, C.smoke4, { font: F.ui, align: 'center' });
        text(ui, String(n), W / 2, 136, n === 1 ? C.pink1 : C.cyan1, { font: F.big, align: 'center' });
      }
      if (S.done) {
        veil(ui, clamp(S.outT * 1.5, 0, 0.5), C.purpleDeep);
        text(ui, `${G.mini[cfg.index]}%`, W / 2, 96, C.white, { font: F.big, align: 'center', shadow: C.cyan3 });
        text(ui, G.mini[cfg.index] >= 85 ? 'PERFECT TUNING' : G.mini[cfg.index] >= 60 ? 'IN TUNE' : 'FAINT ECHO', W / 2, 124, C.cyan1, { font: F.ui, align: 'center' });
      }
      filmFrame(ui, app.tick, 0.8);
    },
    inspect: () => ({ t: +S.t.toFixed(2), done: S.done, score: Math.round(cfg.score()), mini: [...G.mini] }),
  };
  return scene;
}

// ---- 1. heartbeat tuning ------------------------------------------------------------------------------------------
/** @param {any} app */
export function mini1(app) {
  const BEATS = 16, TR = 34;                     // the target ring's radius
  const st = { results: /** @type {{ t: number, q: string, age: number }[]} */ ([]), next: 0, swell: 0, ghosts: /** @type {{ r: number, age: number }[]} */ ([]), border: 0, borderCol: C.smoke4 };
  const beatT = (/** @type {number} */ i) => i * BEAT;
  let sc = /** @type {any} */ (null);
  const judge = (/** @type {string} */ q, /** @type {number} */ e) => {
    st.results.push({ t: e, q, age: 0 });
    st.border = 1; st.borderCol = q === 'miss' ? C.red : C.cyan;
    if (q === 'miss') { st.ghosts.push({ r: TR + 4, age: 0 }); sc.pop('MISS', C.red1, CX, CY + 54); app.audio.play('hurt', { gain: 0.35 }); }
    else { st.swell = 1; sc.pop(q.toUpperCase(), q === 'perfect' ? C.cyan1 : C.purple1, CX, CY + 54); app.audio.play('pickup', { gain: 0.3, pitch: q === 'perfect' ? 1.5 : 1.2 }); }
  };
  sc = miniScene(app, {
    index: 0, title: 'HEARTBEAT TUNING', help: 'TAP  F / SPACE  AS THE RING MEETS THE TARGET', beats: BEATS, next: 'mini2',
    demoTap: (t) => st.next < BEATS && Math.abs(t - beatT(st.next)) < STEP * 0.6,
    reset() { st.results = []; st.next = 0; st.swell = 0; st.ghosts = []; st.border = 0; },
    update(t, dt, tap) {
      st.swell = Math.max(0, st.swell - dt * 2.2); st.border = Math.max(0, st.border - dt * 2.5);
      for (const g of st.ghosts) g.age += dt;
      st.ghosts = st.ghosts.filter((g) => g.age < 1.2);
      if (st.next >= BEATS) return;
      const e = t - beatT(st.next);
      if (tap && Math.abs(e) <= 0.14) { judge(Math.abs(e) <= 0.05 ? 'perfect' : Math.abs(e) <= 0.095 ? 'great' : 'good', e); st.next++; }
      else if (e > 0.14) { judge('miss', e); st.next++; }
    },
    render(r, t, beat) {
      drawOrb(r, CX, CY, { sword: true, core: Math.max(beat * 0.6, st.swell), scale: 1.3 + st.swell * 0.35, roll: 0.3, hue: 0, light: 1.2 });
    },
    ui(ui, t, beat) {
      // the target, its border answering hits (cyan) and misses (red)
      const bc = st.border > 0 ? mix(C.smoke3, st.borderCol, st.border) : mix(C.smoke3, C.smoke4, beat);
      uiRing(ui, CX, CY, TR, bc, 1, 0, 1, 2);
      uiRing(ui, CX, CY, TR + 6, C.smoke2, 0.5, 0, 1, 1);
      for (let k = 0; k < 12; k++) {                   // tick marks round the target
        const a = k / 12 * Math.PI * 2;
        ui.rect(Math.round(CX + Math.cos(a) * (TR + 10)), Math.round(CY + Math.sin(a) * (TR + 10)), 1, 1, C.smoke3, 0.8);
      }
      for (const g of st.ghosts) uiRing(ui, CX, CY, g.r + g.age * 6, C.red, (1 - g.age / 1.2) * 0.8, 0, 1, 1);
      // the closing ring for the next beat (and the one after, faint)
      for (let k = 0; k < 2; k++) {
        const i = st.next + k;
        if (i >= BEATS || t < -BEAT) continue;
        const left = beatT(i) - t, rr = TR + left * 70;
        if (rr > TR + 140 || rr < TR - 8) continue;
        uiRing(ui, CX, CY, rr, mix(C.cyan2, C.cyan1, 1 - left), k === 0 ? 0.95 : 0.35, 0, 1, 1);
      }
      // hits so far
      st.results.forEach((res, k) => ui.rect(CX - BEATS * 3 + k * 6, CY + 70, 4, 4, res.q === 'miss' ? C.red : res.q === 'perfect' ? C.cyan : C.purple1, 1));
      for (let k = st.results.length; k < BEATS; k++) ui.rect(CX - BEATS * 3 + k * 6, CY + 70, 4, 4, C.obs3, 1);
    },
    score() {
      if (!st.results.length) return 0;
      const s = st.results.reduce((a, r) => a + (r.q === 'perfect' ? 1 : r.q === 'great' ? 0.75 : r.q === 'good' ? 0.45 : 0), 0);
      return 100 * s / BEATS;
    },
    level() { return clamp(this.score() / 100 * (st.results.length / BEATS), 0, 1) * 0.6 + st.swell * 0.2; },
  });
  return sc;
}

// ---- 2. colour wave fill ------------------------------------------------------------------------------------------
/** @param {any} app */
export function mini2(app) {
  const BEATS = 24, OX = 360, TOP = 44, BOT = 206;
  const st = { y: 125, vy: 0, fill: 0, items: /** @type {any[]} */ ([]), spawned: 0, hit: 0, roll: 0, sparks: /** @type {any[]} */ ([]) };
  let sc = /** @type {any} */ (null);
  sc = miniScene(app, {
    index: 1, title: 'COLOR WAVE FILL', help: 'UP / DOWN  OR DRAG:  DODGE THE SHARDS, GATHER THE COLOR', beats: BEATS, next: 'mini3',
    reset() { st.y = 125; st.vy = 0; st.fill = 0; st.items = []; st.spawned = 0; st.hit = 0; st.sparks = []; },
    update(t, dt, tap, input) {
      // spawn on every half beat: colour waves and obsidian shards, from the left
      while (st.spawned * BEAT * 0.5 <= t && st.spawned < BEATS * 2) {
        const i = st.spawned++, shard = hash(i, 7) < 0.45;
        st.items.push({ x: -16, y: lerp(TOP + 10, BOT - 10, hash(i, 3)), shard, hue: hash(i, 5), size: shard ? 6 + hash(i, 9) * 6 : 7, taken: false, spin: hash(i, 2) * 6 });
      }
      // move: keys or a held pointer; the demo steers to the nearest colour and away from shards
      let want = 0;
      if (input.y >= 0) want = clamp((input.y - st.y) * 0.08, -1, 1);
      else if (input.up) want = -1; else if (input.down) want = 1;
      if (app.param('demo', false)) {
        let best = null, bd = 1e9;
        for (const it of st.items) if (!it.taken && !it.shard && it.x < OX && OX - it.x < bd) { bd = OX - it.x; best = it; }
        let ty = best ? best.y : 125;
        for (const it of st.items) if (it.shard && it.x < OX + 10 && OX - it.x < 90 && Math.abs(it.y - ty) < 18) ty += it.y > ty ? -26 : 26;
        want = clamp((ty - st.y) * 0.1, -1, 1);
      }
      st.vy = lerp(st.vy, want * 190, 0.25);
      st.y = clamp(st.y + st.vy * dt, TOP + 8, BOT - 8);
      st.roll += dt * 6;
      st.hit = Math.max(0, st.hit - dt * 3);
      const spd = 150 + t * 3;
      for (const it of st.items) {
        if (it.taken) continue;
        it.x += spd * dt; it.spin += dt * 3;
        if (Math.abs(it.x - OX) < 12 && Math.abs(it.y - st.y) < (it.shard ? 8 + it.size * 0.5 : 14)) {
          it.taken = true;
          if (it.shard) { st.fill = Math.max(0, st.fill - 6); st.hit = 1; sc.pop('-6%', C.red1, OX, st.y - 20); app.audio.play('hurt', { gain: 0.35 }); }
          else { st.fill = Math.min(100, st.fill + 5.5); sc.pop('+COLOR', it.hue > 0.5 ? C.pink1 : C.cyan1, OX, st.y - 20); app.audio.play('pickup', { gain: 0.25, pitch: 1 + it.hue * 0.5 });
            for (let k = 0; k < 6; k++) st.sparks.push({ x: OX, y: st.y, vx: (hash(k, it.x | 0) - 0.5) * 120, vy: 40 + hash(k + 9, it.y | 0) * 80, age: 0, c: it.hue > 0.5 ? C.pink : C.cyan }); }
        }
      }
      st.items = st.items.filter((it) => !it.taken && it.x < W + 20);
      for (const s of st.sparks) { s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.96; }
      st.sparks = st.sparks.filter((s) => s.age < 0.7);
    },
    render(r, t, beat) {
      const b = r.batch;
      for (const it of st.items) {
        if (it.shard) {          // a dull obsidian shard, lit only by the core
          b.style({ z: 0.38, occ: 0, emis: 0, shade: 'flat', outline: null });
          const s = it.size, a = it.spin;
          const p = [0, 1, 2, 3].map((k) => [it.x + Math.cos(a + k * 1.7) * s * (k & 1 ? 0.6 : 1), it.y + Math.sin(a + k * 1.7) * s * (k & 1 ? 0.6 : 1)]);
          b.tri(p[0][0], p[0][1], p[1][0], p[1][1], p[2][0], p[2][1], C.obs3);
          b.tri(p[0][0], p[0][1], p[2][0], p[2][1], p[3][0], p[3][1], C.obs2);
        } else {                 // a colour wave: a crescent of light that lights the shards near it
          const col = mix(C.cyan, C.pink, it.hue);
          r.fx.style({ blend: 'add', lit: false, z: 0 });
          for (let k = 0; k < 3; k++) {           // three crescents, bowed the way the wave travels
            const R = 9 - k * 2.5, ox = it.x - k * 4;
            for (let a = -6; a <= 6; a++) {
              const an = a / 6 * 1.1, px = Math.round(ox + Math.cos(an) * R * 0.55), py = Math.round(it.y + Math.sin(an) * R * 1.3);
              r.fx.rect(px, py, k === 0 ? 2 : 1, 1, k === 0 ? col : mix(col, C.white, 0.35), 0.95 - k * 0.25);
            }
          }
          r.addLight({ x: Math.round(it.x), y: Math.round(it.y), color: it.hue > 0.5 ? LIN.pink : LIN.cyan, intensity: 0.7, radius: 40, kind: 'glow' });
        }
      }
      drawOrb(r, OX, st.y, { sword: false, core: beat, roll: st.roll, hue: st.fill / 100 * 0.6, flash: st.hit * 0.7 });
      r.fx.style({ blend: 'add', lit: false, z: 0 });
      for (const s of st.sparks) r.fx.rect(s.x, s.y, 2, 2, s.c, 1 - s.age / 0.7);
      void t;
    },
    ui(ui, t, beat) {
      // the lane edges
      ui.rect(0, TOP, W, 1, C.smoke2, 0.4); ui.rect(0, BOT, W, 1, C.smoke2, 0.4);
      // the round gauge at the bottom: it fills from the bottom up, cyan then aurora
      const gx = W / 2, gy = 238, R = 20;
      for (let y = -R; y <= R; y++) {
        const half = Math.round(Math.sqrt(R * R - y * y)), level = (R - y) / (2 * R);
        const filled = level <= st.fill / 100;
        ui.rect(gx - half, gy + y, half * 2, 1, filled ? mix(C.cyan2, C.pink, level) : C.obs1, filled ? 0.95 : 0.85);
      }
      uiRing(ui, gx, gy, R + 1, mix(C.smoke4, C.cyan1, beat), 1, 0, 1, 1);
      text(ui, `${Math.floor(st.fill)}%`, gx, gy - 3, C.white, { font: F.ui, align: 'center', shadow: C.ink });
      if (st.hit > 0) veil(ui, st.hit * 0.15, C.red);
      void t;
    },
    score: () => st.fill,
    level: () => st.fill / 100,
  });
  return sc;
}

// ---- 3. resonance runes -------------------------------------------------------------------------------------------
/** @param {any} app */
export function mini3(app) {
  const BEATS = 26, CORE_R = 16;
  // a ring for every second beat, each from its own size: the big ones start earlier and close faster
  const RINGS = Array.from({ length: 12 }, (_, i) => {
    const at = (2 + i * 2) * BEAT, size = [64, 96, 120][Math.floor(hash(i, 4) * 3)], lead = size > 100 ? 3 : size > 80 ? 2.5 : 2;
    return { at, r0: size, from: at - lead * BEAT, q: '', age: 0 };
  });
  const st = { swell: 0, burst: /** @type {{ r: number, age: number, c: number }[]} */ ([]) };
  let sc = /** @type {any} */ (null);
  sc = miniScene(app, {
    index: 2, title: 'RESONANCE RUNES', help: 'TAP ON THE BEAT WHEN A RING MATCHES THE CORE RUNE', beats: BEATS, next: 'result',
    demoTap: (t) => RINGS.some((g) => !g.q && Math.abs(t - g.at) < STEP * 0.6),
    reset() { for (const g of RINGS) { g.q = ''; g.age = 0; } st.swell = 0; st.burst = []; },
    update(t, dt, tap) {
      st.swell = Math.max(0, st.swell - dt * 2);
      for (const b of st.burst) b.age += dt;
      st.burst = st.burst.filter((b) => b.age < 0.6);
      let used = !tap;
      for (const g of RINGS) {
        if (g.q) { g.age += dt; continue; }
        const e = t - g.at;
        if (e > 0.14) { g.q = 'miss'; sc.pop('MISS', C.red1, CX, CY + 46); app.audio.play('hurt', { gain: 0.3 }); continue; }
        if (!used && Math.abs(e) <= 0.14) {
          used = true;
          g.q = Math.abs(e) <= 0.05 ? 'perfect' : Math.abs(e) <= 0.095 ? 'great' : 'good';
          st.swell = 1; st.burst.push({ r: CORE_R + 2, age: 0, c: g.r0 > 100 ? C.pink : g.r0 > 80 ? C.purple : C.cyan });
          sc.pop(g.q.toUpperCase(), g.q === 'perfect' ? C.cyan1 : C.purple1, CX, CY + 46);
          app.audio.play('chime', { gain: 0.3, pitch: g.r0 / 80 });
        }
      }
    },
    render(r, t, beat) {
      drawOrb(r, CX, CY, { sword: true, core: Math.max(beat * 0.7, st.swell), scale: 1.1 + st.swell * 0.2, roll: -0.4, hue: 0.2, light: 1.1 });
      r.fx.style({ blend: 'add', lit: false, z: 0 });
      for (const b of st.burst) {             // a ring bursting: shards fly out on its circle
        const rr = b.r + b.age * 120, a = 1 - b.age / 0.6;
        r.fx.ring(CX + 0.5, CY + 0.5, rr, 2, b.c, a, 1);
        for (let k = 0; k < 10; k++) { const an = k / 10 * Math.PI * 2 + b.age; r.fx.rect(CX + Math.cos(an) * rr, CY + Math.sin(an) * rr, 2, 2, C.white, a); }
      }
      void t;
    },
    ui(ui, t, beat) {
      // the core rune: a fixed ring of glyph marks
      uiRing(ui, CX, CY, CORE_R + 6, mix(C.cyan3, C.cyan1, beat), 1, 0, 1, 1);
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * Math.PI * 2 + t * 0.3;
        glyph(ui, CX + Math.cos(a) * (CORE_R + 11), CY + Math.sin(a) * (CORE_R + 11), C.cyan2, 0.9, k);
      }
      // the closing rune rings
      for (const g of RINGS) {
        if (g.q === 'miss') { if (g.age < 0.4) uiRing(ui, CX, CY, CORE_R + 6, C.red, 1 - g.age / 0.4, 0, 1, 2); continue; }
        if (g.q || t < g.from) continue;
        const k = clamp((t - g.from) / (g.at - g.from), 0, 1.2), rr = lerp(g.r0, CORE_R + 6, k);
        const near = Math.abs(rr - (CORE_R + 6)) < 3;
        const col = g.r0 > 100 ? C.pink : g.r0 > 80 ? C.purple1 : C.cyan;
        uiRing(ui, CX, CY, rr, near ? C.white : col, 0.95, 0, 1, near ? 2 : 1);
        for (let j = 0; j < 6; j++) {          // glyphs riding the ring
          const a = j / 6 * Math.PI * 2 - t * (g.r0 / 60);
          glyph(ui, CX + Math.cos(a) * rr, CY + Math.sin(a) * rr, col, 0.8, j);
        }
      }
      const hits = RINGS.filter((g) => g.q && g.q !== 'miss').length;
      text(ui, `RUNES ${hits}/${RINGS.length}`, CX, CY + 76, C.smoke4, { font: F.ui, align: 'center' });
    },
    score() { return 100 * RINGS.reduce((a, g) => a + (g.q === 'perfect' ? 1 : g.q === 'great' ? 0.75 : g.q === 'good' ? 0.45 : 0), 0) / RINGS.length; },
    level() { return clamp(this.score() / 100, 0, 1) * 0.7 + st.swell * 0.15; },
  });
  return sc;
}

/** a 3 × 3 rune glyph @param {any} ui @param {number} x @param {number} y @param {number} c @param {number} a @param {number} k */
function glyph(ui, x, y, c, a, k) {
  const shapes = [[1, 0, 1, 0, 1, 0, 1, 0, 1], [0, 1, 0, 1, 1, 1, 0, 1, 0], [1, 1, 1, 0, 1, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0, 1, 1, 1]];
  const s = shapes[k % shapes.length], X = Math.round(x) - 1, Y = Math.round(y) - 1;
  for (let i = 0; i < 9; i++) if (s[i]) ui.rect(X + (i % 3), Y + Math.floor(i / 3), 1, 1, c, a);
}
