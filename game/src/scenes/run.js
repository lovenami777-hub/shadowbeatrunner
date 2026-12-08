// @ts-check
// Stage 1: a side-scrolling run in time with the music. The sphere floats forward ever faster. Every obstacle has its
// beat rune: the rune falls from the top into the ring and, at the same moment, a gate of light on the ground reaches
// the sphere — that is the instant to act. The rune shows the key: ▲ cyan = jump (↑ / Space / tap), ▼ white = dive
// (↓ / hold the lower screen). Acting on the beat fills the resonance gauge, which brings the colour back. Three shields: a graze shakes the screen and costs a shield and some
// gauge, and the run goes on. Charged gauge lights the 5 s / 10 s invincibility icons (Q / E, or tap them).
import { STEP } from '../../engine/pixelcore.js';
import { W, H, GROUND_Y, C, LIN, G, BEAT, makeMusic, clamp, lerp, mix, hash, pulse, filmFrame, veil, text, F, uiRing } from '../common.js';
import { drawOrb, ORB_R } from '../orb.js';
import { bakeWorld, worldEnv, PERIOD, drawAurora } from '../world.js';
import { drawShields, drawGauge, drawItem, drawPop, drawButton } from '../hud.js';

const ORB_X = 120;                     // the sphere's place on screen
const FLOAT_Y = GROUND_Y - 15;         // its centre while it floats
const DIVE_Y = GROUND_Y - 9;
const LANE_TOP = -8, JUDGE_Y = 64;     // beat runes fall from LANE_TOP to the judging ring
const FALL = 1.3;                      // seconds a rune takes to fall
const BARS = 32, COUNT_IN = 2;         // 32 bars at 128 BPM: one minute
const END_T = BARS * 4 * BEAT;
const WIN = { perfect: 0.06, great: 0.11, good: 0.16 };
const GAIN = { perfect: 2.2, great: 1.5, good: 0.8, miss: -1.5, clear: 0.25, hit: -6 };
const UNLOCK = { inv5: 30, inv10: 60 };
const ITEM_RECT = { inv5: [W - 62, 8], inv10: [W - 34, 8] };
const ACT_COL = { jump: C.cyan, dive: C.white };     // the rune's colour says the key: cyan ▲ jump, white ▼ dive

// ---- the level: speed profile, obstacles on beats, beat runes ------------------------------------------------------
/** @typedef {{ kind: string, X: number, w: number, beat: number, t: number, h: number, done: boolean, broken: number, passed: boolean }} Ob */
function buildLevel(seed) {
  /** speed in px/s at time t, portals step it up */
  const portalAt = [8, 16, 24].map((b) => b * 4 * BEAT);
  const speed = (/** @type {number} */ t) => {
    let m = 1;
    for (const pt of portalAt) if (t >= pt) m += 0.06;
    return (228 + 1.5 * Math.min(t, END_T)) * m;
  };
  // distance per tick, the sphere's world x is d(t) + ORB_X
  const N = Math.ceil((END_T + 6) / STEP) + 2, D = new Float64Array(N);
  for (let i = 1; i < N; i++) D[i] = D[i - 1] + speed((i - 1) * STEP) * STEP;
  const dAt = (/** @type {number} */ t) => { const f = clamp(t / STEP, 0, N - 1.001), i = Math.floor(f); return D[i] + (D[i + 1] - D[i]) * (f - i); };

  /** @type {Ob[]} */ const obs = [];
  /** @type {{ t: number, beat: number, act: 'jump' | 'dive', judged: string, age: number }[]} */ const notes = [];
  // how long before its front edge meets the sphere an obstacle wants its action: the obstacle is placed so that
  // this moment falls exactly on its beat (act on the beat and you clear it)
  const LEAD = { spike: 0.13, spike2: 0.17, pillarL: 0.13, pillarH: 0.2, hanger: 0.12 };
  const add = (/** @type {string} */ kind, /** @type {number} */ beat) => {
    const t = beat * BEAT;
    const w = { spike: 20, spike2: 38, pillarL: 14, pillarH: 16, hanger: 22, portalA: 20, portalB: 20 }[kind] ?? 16;
    const h = { spike: 17, spike2: 17, pillarL: 26, pillarH: 42, hanger: GROUND_Y - 24, portalA: 72, portalB: 72 }[kind] ?? 20;
    const lead = LEAD[kind];
    const X = lead === undefined ? dAt(t) + ORB_X : dAt(t + lead) + ORB_X + ORB_R + w / 2;
    obs.push({ kind, X, w, beat, t, h, done: false, broken: 0, passed: false });
  };
  const PATTERNS = [
    [['spike', 0], ['pillarL', 2]], [['hanger', 0], ['spike', 2]], [['pillarL', 0], ['hanger', 2]],
    [['spike2', 0], ['pillarL', 3]], [['pillarH', 0]], [['hanger', 0], ['hanger', 2]], [['spike', 0], ['pillarH', 2]],
    [['spike', 0], ['spike', 1], ['hanger', 3]], [['pillarL', 0], ['spike', 1.5], ['hanger', 3]],
  ];
  for (let b = COUNT_IN; b < BARS - 1; b++) {
    const base = b * 4;
    if (b === 8 || b === 16 || b === 24) { add('portalA', base); add(hash(b, seed) > 0.5 ? 'spike' : 'pillarL', base + 2); continue; }
    if (b === 12 || b === 20 || b === 28) { add('portalB', base); add('hanger', base + 2); continue; }
    const hard = b / BARS;
    const pool = b < 6 ? PATTERNS.slice(0, 3) : b < 14 ? PATTERNS.slice(0, 6) : PATTERNS;
    let pat = pool[Math.floor(hash(b, seed + 3) * pool.length)];
    if (b < 5 && pat.length > 1 && hash(b, 9) > 0.4) pat = [pat[0]];
    for (const [k, off] of pat) add(/** @type {string} */ (k), base + /** @type {number} */ (off));
    void hard;
  }
  // keep only pairs a player can read and do: after a jump the sphere is in the air for ~1.5 beats, so no hanger
  // within 2 beats of a jump, and no second jump landing in the awkward instant just before touchdown
  obs.sort((a, c) => a.t - c.t);
  const isJump = (/** @type {Ob} */ o) => /^(spike|pillar)/.test(o.kind);
  /** @type {Ob[]} */ const kept = [];
  for (const o of obs) {
    const prev = [...kept].reverse().find((k) => !k.kind.startsWith('portal'));
    const gap = prev ? o.beat - prev.beat : 99;
    if (prev && isJump(prev) && o.kind === 'hanger' && gap < 2) continue;
    if (prev && isJump(prev) && isJump(o) && gap > 1.1 && gap < 1.9) continue;
    kept.push(o);
  }
  obs.length = 0; obs.push(...kept);
  for (const o of obs) if (LEAD[o.kind] !== undefined) notes.push({ t: o.t, beat: o.beat, act: o.kind === 'hanger' ? 'dive' : 'jump', judged: '', age: 0 });
  return { obs, notes, dAt, speed, portalAt };
}

/** the run's music: the base loop plus a clap exactly on every beat rune, so the ear knows when to tap
 * @param {{ beat: number }[]} notes */
function runMusic(notes) {
  const steps = Array(BARS * 16).fill('.');
  for (const n of notes) steps[Math.round(n.beat * 4)] = 'x';
  return makeMusic('run', 0, [{ voice: 'clap', steps: steps.join(''), gain: 0.75 }, { voice: 'snare', steps: steps.join(''), gain: 0.35 }]);
}

/** @param {any} app */
export function runScene(app) {
  const demo = !!app.param('demo', false);
  let baked = /** @type {any} */ (null);
  const L = buildLevel(app.seed | 0);
  const S = {
    t: 0, y: FLOAT_Y, vy: 0, air: false, jumps: 0, dive: false, squash: 0, roll: 0,
    shake: 0, iframe: 0, hitFlash: 0, inv: 0, invMax: 0, items: { inv5: 'locked', inv10: 'locked' },
    combo: 0, pops: /** @type {any[]} */ ([]), shards: /** @type {any[]} */ ([]), waves: /** @type {any[]} */ ([]),
    state: 'run', lastHit: '', endT: 0, flashColor: 0, colorKick: 0, envLevel: -1, menu: 0, portalFlash: 0, music: /** @type {any} */ (null), early: 0,
  };
  /** @type {{ jump: boolean, diveHeld: boolean, inv5: boolean, inv10: boolean }} */
  const IN = { jump: false, diveHeld: false, inv5: false, inv10: false };
  let diveWas = false;

  function reset() {
    G.reset();
    for (const o of L.obs) { o.done = false; o.broken = 0; o.passed = false; }
    for (const n of L.notes) { n.judged = ''; n.age = 0; }
    Object.assign(S, { t: 0, y: FLOAT_Y, vy: 0, air: false, jumps: 0, dive: false, squash: 0, roll: 0, shake: 0, iframe: 0, hitFlash: 0,
      inv: 0, invMax: 0, items: { inv5: 'locked', inv10: 'locked' }, combo: 0, pops: [], shards: [], waves: [], state: 'run', endT: 0, colorKick: 0, portalFlash: 0 });
    S.music = runMusic(L.notes);
    diveWas = false;
  }

  const gauge = (/** @type {number} */ d) => { G.run.gauge = clamp(G.run.gauge + d, 0, 100); };
  const pop = (/** @type {string} */ word, /** @type {number} */ color, /** @type {number} */ x, /** @type {number} */ y) => S.pops.push({ word, color, x, y, age: 0 });
  const burst = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ n, /** @type {number} */ color, /** @type {number} */ spd) => {
    for (let i = 0; i < n; i++) {
      const a = hash(i, Math.floor(S.t * 60)) * Math.PI * 2, v = spd * (0.4 + hash(i + 50, Math.floor(S.t * 60)) * 0.8);
      S.shards.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - spd * 0.3, age: 0, life: 0.5 + hash(i, 3) * 0.4, color });
    }
  };

  // ---- the autopilot (?demo=1, and every seek for a still): jumps, dives and taps as a good player would ---------
  function pilot() {
    IN.jump = false; IN.inv5 = false; IN.inv10 = false; IN.diveHeld = false;
    const d = L.dAt(S.t), v = L.speed(S.t), ox = d + ORB_X;
    // act on each rune's beat: that is the moment its obstacle wants
    for (const n of L.notes) {
      if (n.t > S.t + 0.5) break;
      if (!n.judged && Math.abs(n.t - S.t) < STEP * 0.6 && n.act === 'jump') IN.jump = true;
    }
    for (const o of L.obs) {                          // hold the dive from the beat until the hanger is behind
      if (o.kind !== 'hanger' || o.done) continue;
      const gap = o.X - o.w / 2 - (ox + ORB_R);
      if (gap > v * 0.5) break;
      if (gap < v * 0.125 && o.X + o.w / 2 > ox - ORB_R) IN.diveHeld = true;
    }
    if (app.param('noitems', false)) return;
    if (S.items.inv10 === 'ready' && S.t > 40) IN.inv10 = true;
    else if (S.items.inv5 === 'ready' && S.t > 24) IN.inv5 = true;
  }

  function readInput() {
    const i = app.input, p = i.pointer;
    IN.jump = i.pressed('jump') || i.pressed('beat'); IN.diveHeld = i.down('dive');
    IN.inv5 = i.pressed('inv5'); IN.inv10 = i.pressed('inv10');
    if (p && p.x >= 0) {
      const inItem = (/** @type {number[]} */ r) => p.x >= r[0] - 2 && p.x < r[0] + 24 && p.y >= r[1] - 2 && p.y < r[1] + 24;
      if (p.pressed && inItem(ITEM_RECT.inv5)) IN.inv5 = true;
      else if (p.pressed && inItem(ITEM_RECT.inv10)) IN.inv10 = true;
      else { if (p.pressed && p.y < H * 0.66) IN.jump = true; if (p.down && p.y >= H * 0.66) IN.diveHeld = true; }   // tap = jump, hold low = dive
    }
  }

  function step(/** @type {number} */ dt) {
    if (S.state === 'fail' || S.state === 'clear') { S.endT += dt; tickFx(dt); return; }
    S.t += dt;
    const d = L.dAt(S.t), v = L.speed(S.t), ox = d + ORB_X;
    G.run.distance = d;

    // move: float, jump (a second jump in the air), dive
    if (IN.jump && S.jumps < 2) { S.vy = S.jumps === 0 ? -390 : -330; S.jumps++; S.air = true; app.audio.play('jump', { gain: 0.5 }); burst(ORB_X + d, S.y + 8, 5, C.cyan1, 50); }
    S.dive = IN.diveHeld;
    if (S.air) {
      S.vy += (S.dive ? 3200 : 1100) * dt;
      S.y += S.vy * dt;
      if (S.y >= FLOAT_Y) { S.y = FLOAT_Y; S.vy = 0; S.air = false; S.jumps = 0; burst(ox, GROUND_Y - 2, 4, C.smoke4, 40); }
    } else {
      const target = S.dive ? DIVE_Y : FLOAT_Y + (pulse(S.music.beat(S.t)) > 0.6 ? 1 : 0);
      S.y = lerp(S.y, target, 0.45);
    }
    S.squash = lerp(S.squash, S.dive ? 1 : S.air ? 0.0 : 0, 0.4);
    S.roll += v * dt / ORB_R;

    // beat runes: a jump judges the nearest jump rune, the start of a dive the nearest dive rune; one let past is a miss
    const divePressed = S.dive && !diveWas; diveWas = S.dive;
    const acts = { jump: IN.jump, dive: divePressed };
    for (const n of L.notes) {
      if (n.judged) { n.age += dt; continue; }
      const e = S.t - n.t - (G.settings.offset || 0) / 1000;
      if (e > WIN.good) { n.judged = 'miss'; G.run.miss++; S.combo = 0; gauge(GAIN.miss); pop('MISS', C.red1, ORB_X, JUDGE_Y + 12); continue; }
      if (acts[n.act] && Math.abs(e) <= WIN.good) {
        acts[n.act] = false;
        const q = Math.abs(e) <= WIN.perfect ? 'perfect' : Math.abs(e) <= WIN.great ? 'great' : 'good';
        n.judged = q; G.run[q]++; S.combo++; G.run.maxCombo = Math.max(G.run.maxCombo, S.combo);
        gauge(GAIN[q] * (1 + Math.min(S.combo, 20) * 0.02));
        S.colorKick = q === 'perfect' ? 1 : q === 'great' ? 0.6 : 0.3;
        S.waves.push({ x: ox, y: S.y, age: 0, color: n.act === 'dive' ? C.white : C.cyan });
        pop(q === 'perfect' ? 'PERFECT' : q === 'great' ? 'GREAT' : 'GOOD', q === 'perfect' ? C.cyan1 : q === 'great' ? C.purple1 : C.smoke4, ORB_X, JUDGE_Y + 12);
        S.early = q === 'perfect' ? 0 : e < 0 ? -1 : 1; S.earlyT = 0.6;
        app.audio.play('pickup', { gain: 0.25, pitch: q === 'perfect' ? 1.5 : 1.2 });
      }
      if (n.t > S.t + FALL + 0.2) break;
    }
    // the invincibility items: charged by the gauge, one use each per run
    for (const id of /** @type {const} */ (['inv5', 'inv10'])) if (S.items[id] === 'locked' && G.run.gauge >= UNLOCK[id]) { S.items[id] = 'ready'; pop(id === 'inv5' ? '5S READY' : '10S READY', C.pink1, W - 48, 44); app.audio.play('ui_select', { gain: 0.4 }); }
    if (IN.inv5 && S.items.inv5 === 'ready' && S.inv <= 0) { S.items.inv5 = 'active'; S.inv = S.invMax = 5; app.audio.play('ignite', { gain: 0.6 }); }
    else if (IN.inv10 && S.items.inv10 === 'ready' && S.inv <= 0) { S.items.inv10 = 'active'; S.inv = S.invMax = 10; app.audio.play('ignite', { gain: 0.6 }); }
    if (S.inv > 0) { S.inv -= dt; if (S.inv <= 0) { S.inv = 0; for (const id of /** @type {const} */ (['inv5', 'inv10'])) if (S.items[id] === 'active') S.items[id] = 'used'; } }

    // obstacles: the sphere's box against each; a graze shakes, costs a shield and gauge, and the run goes on
    const sq = S.squash, rx = ORB_R * (1 + 0.22 * sq) * 0.72, ry = ORB_R * (1 - 0.42 * sq) * 0.72;
    for (const o of L.obs) {
      if (o.done) continue;
      if (o.X + o.w / 2 < ox - ORB_R * 2) {
        o.done = true;
        if (!o.passed && !o.kind.startsWith('portal') && !o.broken) gauge(GAIN.clear);
        continue;
      }
      if (o.X - o.w / 2 > ox + ORB_R * 2) break;
      if (o.kind.startsWith('portal')) {
        if (!o.passed && ox >= o.X) {
          o.passed = true; S.portalFlash = 1;
          if (o.kind === 'portalA') { pop('SPEED UP', C.cyan1, ORB_X + 40, FLOAT_Y - 40); app.audio.play('whoosh', { gain: 0.6 }); }
          else { gauge(5); S.colorKick = 1.4; pop('COLOR SHIFT +5%', C.pink1, ORB_X + 40, FLOAT_Y - 40); app.audio.play('chime', { gain: 0.5 }); }
        }
        continue;
      }
      if (o.passed || o.broken) continue;
      const box = hitBox(o);
      const hit = ox + rx > box[0] && ox - rx < box[0] + box[2] && S.y + ry > box[1] && S.y - ry < box[1] + box[3];
      if (!hit) continue;
      if (S.inv > 0) { o.broken = 1; gauge(0.5); burst(o.X, box[1] + box[3] / 2, 14, C.pink, 160); app.audio.play('break', { gain: 0.5 }); continue; }
      if (S.iframe > 0) continue;
      o.passed = true; S.lastHit = `${o.kind}@${o.beat}`;
      G.run.shields--; G.run.hits++; S.combo = 0; gauge(GAIN.hit);
      S.shake = 0.3; S.iframe = 1.1; S.hitFlash = 1;
      burst(ox, S.y, 12, C.red1, 120);
      app.audio.play('hurt', { gain: 0.7 });
      pop('-1 SHIELD', C.red, ORB_X, FLOAT_Y - 34);
      if (G.run.shields <= 0) { S.state = 'fail'; S.endT = 0; app.audio.play('death', { gain: 0.6 }); }
    }
    if (S.t >= END_T - 1 * BEAT && S.state === 'run') { S.state = 'clear'; S.endT = 0; G.run.cleared = true; app.audio.play('chime', { gain: 0.8 }); }

    S.shake = Math.max(0, S.shake - dt); S.iframe = Math.max(0, S.iframe - dt); S.hitFlash = Math.max(0, S.hitFlash - dt * 4);
    S.colorKick = Math.max(0, S.colorKick - dt * 1.8); S.earlyT = Math.max(0, (S.earlyT || 0) - dt); S.portalFlash = Math.max(0, S.portalFlash - dt * 2.5);
    tickFx(dt);
  }

  function tickFx(/** @type {number} */ dt) {
    for (const p of S.pops) p.age += dt;
    S.pops = S.pops.filter((p) => p.age < 0.6);
    for (const s of S.shards) { s.age += dt; s.vy += 400 * dt; s.x += s.vx * dt; s.y += s.vy * dt; }
    S.shards = S.shards.filter((s) => s.age < s.life);
    for (const w of S.waves) w.age += dt;
    S.waves = S.waves.filter((w) => w.age < 0.7);
  }

  /** @param {Ob} o */
  function hitBox(o) {
    const x0 = o.X - o.w / 2;
    if (o.kind === 'hanger') return [x0 + 2, 0, o.w - 4, o.h];
    if (o.kind.startsWith('spike')) return [x0 + 3, GROUND_Y - 12, o.w - 6, 12];
    return [x0 + 1, GROUND_Y - o.h, o.w - 2, o.h];
  }

  /** what the world's colour level is now: the gauge, a kick on good taps, more while invincible */
  const colorLevel = () => clamp(G.run.gauge / 100 + S.colorKick * 0.12 + (S.inv > 0 ? 0.25 : 0), 0, 1);

  /** the light env follows the colour level (rebuilt only when it moves a visible step; set before the frame begins) */
  function syncEnv() {
    const lv = Math.round(colorLevel() * 40) / 40;
    if (lv !== S.envLevel) { S.envLevel = lv; app.renderer.setEnvironment(worldEnv(lv)); }
  }

  const scene = {
    camera: { x: 0, y: 0, shakeX: 0, shakeY: 0 },
    enter() {
      baked = baked || bakeWorld({ period: PERIOD, seed: 11 });
      app.setLayers(baked);
      S.envLevel = -1;
      reset();
      syncEnv();
    },
    update(/** @type {number} */ dt) {
      if (S.state === 'run') { if (demo) pilot(); else readInput(); }
      if (S.state !== 'fail') S.music.update(S.t, app.audio);
      step(dt);
      if (S.state === 'fail' && S.endT > 1.2) {
        const i = app.input;
        if (i.pressed('left') || i.pressed('right') || i.pressed('up') || i.pressed('down')) S.menu = 1 - S.menu;
        const p = i.pointer;
        if (p && p.pressed) S.menu = p.x < W / 2 ? 0 : 1;
        if (i.pressed('confirm') || i.pressed('jump') || (p && p.pressed)) { if (S.menu === 0) { reset(); app.audio.play('ui_select'); } else app.switchTo('title'); }
        if (i.pressed('cancel')) app.switchTo('title');
      }
      if (S.state === 'clear' && S.endT > 2.6) { S.endT = -99; app.switchTo('mini1', null, { color: 0x000000 }); }
      syncEnv();
      // the Korean how-to card: shown for the first bars of every run
      const tip = typeof document !== 'undefined' ? document.getElementById('tip') : null;
      if (tip) tip.style.opacity = S.state === 'run' && S.t < 6 && !app.param('clean', false) ? '1' : '0';
    },
    time(/** @type {number} */ t) {        // a seek for a still or a clip: the autopilot plays up to t
      reset();
      for (let i = 0, n = Math.round(t / STEP); i < n; i++) { pilot(); step(STEP); }
      syncEnv();
    },
    render(/** @type {any} */ r) {
      const d = L.dAt(S.t), di = Math.floor(d), cam = di % PERIOD;
      scene.camera.x = cam;
      const sk = S.shake > 0 && G.settings.shake ? S.shake / 0.3 : 0;
      app.renderer.setScreenShake(Math.round((hash(app.tick, 1) - 0.5) * 6 * sk), Math.round((hash(app.tick, 2) - 0.5) * 4 * sk));
      const toView = (/** @type {number} */ X) => X - di + cam;   // world x → the camera's px
      const beat = pulse(S.music.beat(S.t));

      drawAurora(r, cam, colorLevel(), S.t);
      // obstacles
      for (const o of L.obs) {
        const x = toView(o.X);
        if (x < cam - 60 || x > cam + W + 60) continue;
        if (o.broken) continue;
        drawObstacle(r, o, x, colorLevel(), beat, S.t);
      }
      // gates of light on the ground: one for each rune, at the spot the sphere reaches on its beat
      r.fx.style({ blend: 'add', lit: false, z: 0 });
      for (const n of L.notes) {
        if (n.t > S.t + 2.2) break;
        if (n.judged && (n.judged === 'miss' || n.age > 0.3)) continue;
        const gx = Math.round(toView(L.dAt(n.t) + ORB_X));
        if (gx < cam - 10 || gx > cam + W + 10) continue;
        const col = ACT_COL[n.act], near = clamp(1 - (n.t - S.t) / 1.2, 0.25, 1), a = n.judged ? 1 - n.age / 0.3 : near;
        r.fx.rect(gx, GROUND_Y - 30, 1, 30, col, 0.55 * a);
        r.fx.rect(gx - 1, GROUND_Y - 30, 3, 30, col, 0.12 * a);
        r.fx.tri(gx - 3, GROUND_Y - (n.act === 'dive' ? 36 : 31), gx + 4, GROUND_Y - (n.act === 'dive' ? 36 : 31), gx + 0.5, GROUND_Y - (n.act === 'dive' ? 31 : 36), col, 0.8 * a);
      }
      // a soul trail behind the sphere
      r.fx.style({ blend: 'add', lit: false, z: 0 });
      for (let k = 1; k <= 5; k++) {
        const tx = cam + ORB_X - k * 5, ty = S.y + Math.sin(S.t * 9 + k) * 1.5;
        r.fx.circle(tx, ty, Math.max(1, 4 - k * 0.6), mix(C.cyan, C.cyan3, k / 6), 0.22 - k * 0.035);
      }
      // the beat's wave from the core
      for (const w of S.waves) r.fx.ring(toView(w.x) + 0.5, w.y + 0.5, 8 + w.age * 90, 1, w.color, (1 - w.age / 0.7) * 0.7, 1);
      if (beat > 0.85 && S.state === 'run') r.fx.ring(cam + ORB_X + 0.5, S.y + 0.5, ORB_R + 3, 1, C.cyan3, 0.35, 1);
      const blink = S.iframe > 0 && (Math.floor(S.iframe * 14) & 1);
      if (!blink) drawOrb(r, cam + ORB_X, S.y, { roll: S.roll, sword: false, core: beat, squash: S.squash, hue: S.inv > 0 ? (Math.sin(S.t * 10) * 0.5 + 0.5) : colorLevel() * 0.35, invincible: S.inv > 0 ? S.t : 0, flash: S.hitFlash * 0.8 });
      // shards of broken things and sparks
      for (const s of S.shards) r.fx.rect(toView(s.x), s.y, 2, 2, s.color, 1 - s.age / s.life);
    },
    drawUi(/** @type {any} */ ui) {
      const tick = app.tick, beat = pulse(S.music.beat(S.t));
      // the beat lane: a thread from the top to the judging ring; beat lines fall with the runes like a ruler
      const ph = S.music.beat(S.t), beatNo = Math.floor(S.t / BEAT + 1e-6), onNote = L.notes.some((n) => Math.abs(n.t - S.t) < 0.09);
      ui.rect(ORB_X, 0, 1, JUDGE_Y - 10, C.smoke2, 0.6);
      for (let b = beatNo + 1; b * BEAT < S.t + FALL; b++) {               // a faint tick for every coming beat
        const k = 1 - (b * BEAT - S.t) / FALL, y = Math.round(lerp(LANE_TOP, JUDGE_Y, k));
        ui.rect(ORB_X - 4, y, 9, 1, C.smoke3, 0.35 + k * 0.3);
      }
      // the judging ring flashes on every beat, brightest when a rune lands
      const flash = pulse(ph);
      uiRing(ui, ORB_X, JUDGE_Y, 9, mix(C.smoke4, onNote ? C.white : C.cyan, flash), 1, 0, 1, onNote && flash > 0.5 ? 2 : 1);
      if (flash > 0.3) uiRing(ui, ORB_X, JUDGE_Y, 9 + Math.round((1 - flash) * 8), C.cyan, flash * 0.5, 0, 1, 1);
      uiRing(ui, ORB_X, JUDGE_Y, 3, C.cyan3, 0.7, 0, 1, 1);
      // the next rune's approach ring closes on the judging ring exactly on its beat
      const next = L.notes.find((n) => !n.judged);
      if (next) {
        const left = next.t - S.t;
        if (left < BEAT * 1.5 && left > -0.1) uiRing(ui, ORB_X, JUDGE_Y, 9 + Math.max(0, left) / BEAT * 22, ACT_COL[next.act], clamp(1 - left / (BEAT * 1.5), 0, 1), 0, 1, 1);
      }
      for (const n of L.notes) {
        if (n.t > S.t + FALL) break;
        if (n.judged && n.judged !== 'miss') { if (n.age < 0.25) uiRing(ui, ORB_X, JUDGE_Y, 10 + n.age * 50, ACT_COL[n.act], 1 - n.age / 0.25, 0, 1, 2); continue; }
        const k = 1 - (n.t - S.t) / FALL, y = Math.round(lerp(LANE_TOP, JUDGE_Y, k));
        if (n.judged === 'miss') { if (n.age < 0.3) rune(ui, ORB_X, y, C.red, 1 - n.age / 0.3, n.act); continue; }
        if (k < 0) continue;
        const col = mix(C.smoke3, ACT_COL[n.act], clamp(k * 1.3, 0, 1));   // grey at the top, its own colour as it lands
        rune(ui, ORB_X, y, col, 1, n.act);
      }
      // the count: four marks for the bar, the one now lit; hollow where a rune lands
      for (let k = 0; k < 4; k++) {
        const x = ORB_X - 15 + k * 10, y = JUDGE_Y + 14, now = beatNo % 4 === k;
        const has = L.notes.some((n) => Math.floor(n.beat) === Math.floor(beatNo / 4) * 4 + k);
        ui.rect(x, y, 5, 5, now ? (has ? C.white : C.cyan) : C.obs3, now ? 0.6 + flash * 0.4 : 0.9);
        if (has && !now) ui.rect(x + 1, y + 1, 3, 3, C.obs0, 1);
      }
      // the first runes: show which key to press
      const firstIdx = next ? L.notes.indexOf(next) : 99;
      if (next && next.t - S.t < FALL) {
        const label = next.act === 'jump' ? 'JUMP: UP / SPACE / TAP' : 'DIVE: DOWN / HOLD LOW';
        if (firstIdx < 6) text(ui, label, ORB_X + 16, JUDGE_Y - 3, Math.floor(app.tick / 10) & 1 ? C.white : ACT_COL[next.act], { font: F.tiny });
        else text(ui, next.act === 'jump' ? 'JUMP' : 'DIVE', ORB_X + 16, JUDGE_Y - 3, ACT_COL[next.act], { font: F.tiny });
      }
      if (S.earlyT > 0 && S.early) text(ui, S.early < 0 ? 'EARLY' : 'LATE', ORB_X, JUDGE_Y + 30, S.early < 0 ? C.cyan2 : C.gold, { font: F.tiny, align: 'center' });
      // top left: shields and the resonance gauge
      text(ui, 'SHIELD', 10, 9, C.smoke4, { font: F.tiny });
      drawShields(ui, 36, 8, G.run.shields, S.hitFlash);
      text(ui, 'RESONANCE', 10, 21, C.smoke4, { font: F.tiny });
      drawGauge(ui, 10, 30, 70, G.run.gauge, beat);
      if (S.combo >= 4) text(ui, `${S.combo} COMBO`, ORB_X + 16, JUDGE_Y + 8, C.cyan1, { font: F.tiny });
      // top right: the invincibility items
      for (const id of /** @type {const} */ (['inv5', 'inv10'])) {
        const st = S.items[id], [x, y] = ITEM_RECT[id];
        drawItem(ui, x, y, id === 'inv5' ? '5S' : '10S', id === 'inv5' ? 'Q' : 'E', st, st === 'active' ? S.inv / S.invMax : G.run.gauge / UNLOCK[id], tick);
      }
      // bottom: how far through the stage
      const prog = clamp(S.t / END_T, 0, 1);
      ui.rect(140, H - 7, 200, 1, C.smoke2, 0.7);
      ui.rect(140, H - 7, Math.round(200 * prog), 1, C.cyan2, 0.9);
      ui.rect(140 + Math.round(200 * prog) - 1, H - 9, 3, 5, C.cyan1, 1);
      text(ui, 'STAGE 1', 100, H - 10, C.smoke3, { font: F.tiny });
      for (const p of S.pops) drawPop(ui, p);
      if (S.t < 3.6 && S.state === 'run') {
        const a = clamp(2.5 - S.t, 0, 1);
        text(ui, 'ACT WHEN THE RUNE HITS THE RING', W / 2, 140, C.white, { font: F.ui, align: 'center', shadow: C.ink });
        text(ui, 'CYAN UP = JUMP (UP / SPACE)    WHITE DOWN = DIVE (DOWN)', W / 2, 152, C.cyan1, { font: F.tiny, align: 'center', shadow: C.ink });
        void a;
      }
      if (S.portalFlash > 0) veil(ui, S.portalFlash * 0.25, C.cyan1);
      if (S.hitFlash > 0) veil(ui, S.hitFlash * 0.2, C.red);
      filmFrame(ui, tick, 1 - colorLevel() * 0.5);
      if (S.state === 'clear') {
        const a = clamp(S.endT * 1.5, 0, 1);
        veil(ui, a * 0.35, C.cyanDeep);
        text(ui, 'RESONANCE CLEAR', W / 2, 110, C.white, { font: F.big, align: 'center', shadow: C.cyan3 });
        text(ui, `GAUGE ${Math.floor(G.run.gauge)}%   PERFECT ${G.run.perfect}   MAX COMBO ${G.run.maxCombo}`, W / 2, 138, C.cyan1, { font: F.ui, align: 'center' });
      }
      if (S.state === 'fail') {
        const a = clamp(S.endT * 1.2, 0, 1);
        veil(ui, a * 0.7, 0x000000);
        text(ui, 'RESONANCE BROKEN', W / 2, 96, C.red1, { font: F.big, align: 'center', shadow: C.redDeep });
        text(ui, `GAUGE ${Math.floor(G.run.gauge)}%`, W / 2, 124, C.smoke4, { font: F.ui, align: 'center' });
        if (S.endT > 1.2) {
          drawButton(ui, W / 2 - 104, 146, 96, 18, 'RETRY', S.menu === 0, tick);
          drawButton(ui, W / 2 + 8, 146, 96, 18, 'TITLE', S.menu === 1, tick);
        }
      }
    },
    inspect() {
      return { t: +S.t.toFixed(2), state: S.state, lastHit: S.lastHit, y: Math.round(S.y), gauge: Math.round(G.run.gauge), shields: G.run.shields, hits: G.run.hits,
        perfect: G.run.perfect, miss: G.run.miss, items: { ...S.items }, inv: +S.inv.toFixed(1), speed: Math.round(L.speed(S.t)), obstacles: L.obs.length, notes: L.notes.length };
    },
    boxes() { return [{ name: 'hero', role: 'hero', x: scene.camera.x + ORB_X - 12, y: S.y - 12, w: 24, h: 24 }]; },
  };
  return scene;
}

/** a beat rune: a diamond with the key's arrow in it (up = jump, down = dive)
 * @param {any} ui @param {number} x @param {number} y @param {number} c @param {number} a @param {'jump' | 'dive'} act */
function rune(ui, x, y, c, a, act) {
  const rows = [1, 3, 5, 7, 9, 11, 9, 7, 5, 3, 1];
  rows.forEach((w, k) => ui.rect(x - (w >> 1), y - 5 + k, w, 1, c, a));
  // the arrow, dark in the bright diamond
  const ar = act === 'dive' ? [[0, 1], [-1, 0], [-2, -1]] : [[0, -1], [-1, 0], [-2, 1]];
  for (const [dy, half, k] of ar.map(([yy, h], i) => [yy, -h, i])) ui.rect(x - half, y + dy, half * 2 + 1, 1, C.obs0, a);
  ui.rect(x, y + (act === 'dive' ? -3 : 2), 1, 2, C.obs0, a);
}

/** @param {any} r @param {Ob} o @param {number} x view-world x of its centre @param {number} lv @param {number} beat @param {number} t */
function drawObstacle(r, o, x, lv, beat, t) {
  const b = r.batch, gy = GROUND_Y, x0 = Math.round(x - o.w / 2);
  const vein = mix(C.cyan3, C.cyan, lv);
  if (o.kind.startsWith('spike')) {
    b.style({ z: 0.4, occ: 120, emis: 0, shade: 'flat', outline: null });
    const n = Math.round(o.w / 6.5);
    for (let i = 0; i < n; i++) {
      const sx = x0 + i * 6.5, h = o.h - (i % 2) * 4;
      b.tri(sx, gy + 1, sx + 7, gy + 1, sx + 3.5, gy - h, C.obs0);
      b.line(sx + 3.5, gy - h + 1, sx + 1.5, gy, 1, C.obs4);                 // the lit flank
    }
    b.style({ emis: 120 + Math.round(beat * 100) });
    b.rect(x0 + 1, gy - 2, o.w - 2, 2, vein);
    for (let i = 0; i < n; i++) b.pixel(Math.round(x0 + i * 6.5 + 3.5), gy - o.h + (i % 2) * 4 + 2, vein);
  } else if (o.kind.startsWith('pillar')) {
    b.style({ z: 0.4, occ: 200, emis: 0, shade: 'flat', outline: null });
    b.rect(x0, gy - o.h, o.w, o.h + 1, C.obs2);
    b.rect(x0, gy - o.h, 2, o.h + 1, C.obs4);                                 // the lit side
    b.rect(x0 + o.w - 2, gy - o.h, 2, o.h + 1, C.obs1);
    b.rect(x0 - 2, gy - o.h - 3, o.w + 4, 4, C.obs3);                         // the cap
    b.rect(x0 - 2, gy - o.h - 3, o.w + 4, 1, C.obs5);
    for (let y = gy - o.h + 6; y < gy - 2; y += 7) b.rect(x0 + 2, y, o.w - 4, 1, C.obs1);
    b.style({ emis: 70 + Math.round(beat * 70) });
    b.line(x0 + o.w / 2, gy - o.h + 4, x0 + o.w / 2 + 2, gy - 3, 1, vein);      // a glowing crack
  } else if (o.kind === 'hanger') {
    b.style({ z: 0.4, occ: 150, emis: 0, shade: 'flat', outline: null });
    const bottom = o.h, top = bottom - 30;
    for (let y = 0; y < top; y += 5) { b.rect(x0 + o.w / 2 - 1, y, 2, 4, C.obs3); b.rect(x0 + o.w / 2 - 2, y + 4, 4, 1, C.obs1); }
    b.rect(x0, top, o.w, 26, C.obs2);
    b.rect(x0, top, o.w, 2, C.obs4);
    b.rect(x0, top + 2, 2, 24, C.obs3);
    for (let i = 0; i < 4; i++) b.tri(x0 + i * 5.5, top + 26, x0 + i * 5.5 + 5.5, top + 26, x0 + i * 5.5 + 2.75, bottom, C.obs2);
    b.style({ emis: 80 + Math.round(beat * 80) });
    b.rect(x0 + 5, top + 10, o.w - 10, 2, vein);
  } else {
    // a portal: a tall ring of light, cyan for speed, aurora for a colour shift
    const col = o.kind === 'portalA' ? C.cyan : C.pink, cy = gy - o.h / 2;
    r.fx.style({ blend: 'add', lit: false, z: 0 });
    for (let k = 0; k < 3; k++) r.fx.ellipse(x + 0.5, cy, 9 - k * 2, o.h / 2 - k * 4, col, 0.12 + k * 0.05);
    r.fx.ring(x + 0.5, cy, 10, 2, col, 0.85, o.h / 20);
    r.fx.ring(x + 0.5, cy, 7, 1, o.kind === 'portalA' ? C.white : C.purple1, 0.6, (o.h / 2 - 5 + Math.sin(t * 8) * 2) / 7);
    r.addLight({ x: Math.round(x), y: Math.round(cy), color: o.kind === 'portalA' ? LIN.cyan : LIN.pink, intensity: 1.2, radius: 80, kind: 'glow', name: 'portal' });
  }
}
