// @ts-check
// Stage 1: a side-scrolling run on a path of stairs, in time with the music.
//   · Beat lights come down from the sky onto the path, a step on every beat, and settle where the sphere will be.
//     Eat them: low ones by rolling through, high ones by jumping (a jump ON the beat meets them in the middle).
//   · The path climbs and drops in stairs: jump on the beat to climb a step (a missed step bumps and breaks the combo).
//   · Spikes want a jump, hanging blades a dive (↓); both cost a shield.
//   · Every light eaten adds to the combo; the combo speeds the run up, and at 12, 30, 55 … the sphere goes into
//     RESONANCE: invincible for a while, it breaks what it touches and pulls the lights in.
//   · The resonance gauge (lights eaten) brings the colour back into the grey world.
import { STEP } from '../../engine/pixelcore.js';
import { W, H, GROUND_Y, C, LIN, G, BEAT, makeMusic, clamp, lerp, mix, hash, pulse, filmFrame, veil, text, F, uiRing } from '../common.js';
import { drawOrb, ORB_R } from '../orb.js';
import { bakeWorld, worldEnv, PERIOD, drawAurora } from '../world.js';
import { drawShields, drawGauge, drawPop, drawButton } from '../hud.js';

const ORB_X = 120;                 // the sphere's place on screen
const FLOAT = 15, DIVE = 9;        // its centre above the floor while it floats / dives
const STAIR = 18;                  // one step of the path, px
const MAX_LEVEL = 4;
const BARS = 32, START_BAR = 2;    // 32 bars at 128 BPM: one minute; the first two bars are a free run
const END_T = BARS * 4 * BEAT;
const AHEAD = 4;                   // beats ahead the path and its lights are laid out (off the right edge)
const JUMP_V = 390, GRAV = 1100;
const GAIN = { perfect: 2.4, good: 1.6, miss: -1.5, bump: -3, hit: -6 };
const RESONANCE = [12, 30, 55, 80, 105];   // combo marks that set the sphere resonating
const RES_TIME = [5, 8, 10, 10, 10];
// where a light sits, relative to the beat's spot and the floor, so that the natural move meets it:
//   low  rolled through at floating height, ON the beat
//   mid  on the arc of a jump made ON the beat, 0.12 s later
//   high the top of that jump, 0.35 s later
const ARC = (/** @type {number} */ t) => JUMP_V * t - GRAV * t * t / 2;
const NOTE = { low: { dt: 0, up: FLOAT }, mid: { dt: 0.12, up: FLOAT + ARC(0.12) }, high: { dt: 0.35, up: FLOAT + ARC(0.35) } };
const NOTE_COL = { low: C.cyan2, mid: C.cyan, high: C.white };

// a bar is four beats; each beat holds one event
const PATTERNS = [
  ['low', 'low', 'low', 'low'], ['mid', null, 'mid', null], ['up', null, 'up', null], ['down', 'low', 'down', 'low'],
  ['spike', null, 'mid', null], ['mid', null, 'spike', null], ['up', null, 'down', 'low'], ['hanger', 'low', 'mid', null],
  ['high', null, 'low', 'low'], ['low', 'low', 'up', null], ['up', null, 'high', null], ['spike', null, 'up', null],
];

/** @param {any} app */
export function runScene(app) {
  const demo = !!app.param('demo', false);
  let baked = /** @type {any} */ (null);
  /** @typedef {{ X: number, y: number, kind: 'low' | 'mid' | 'high', tb: number, eaten: number, missed: number, age: number }} Note */
  /** @typedef {{ kind: string, X: number, w: number, h: number, floor: number, broken: number, hit: boolean }} Ob */
  /** @typedef {{ tb: number, act: 'jump' | 'dive' | 'none', X: number, Xend?: number }} Ev */
  const S = {
    t: 0, D: 0, v: 0, y: GROUND_Y - FLOAT, vy: 0, air: false, jumps: 0, dive: false, squash: 0, roll: 0,
    shake: 0, iframe: 0, hitFlash: 0, inv: 0, invMax: 0, nextRes: 0, combo: 0, level: 0,
    /** @type {{ x0: number, level: number }[]} */ path: [{ x0: -1e9, level: 0 }],
    /** @type {Note[]} */ notes: [], /** @type {Ob[]} */ obs: [], /** @type {Ev[]} */ events: [], nextBeat: START_BAR * 4,
    pops: /** @type {any[]} */ ([]), shards: /** @type {any[]} */ ([]), waves: /** @type {any[]} */ ([]),
    state: 'run', lastHit: '', endT: 0, colorKick: 0, envLevel: -1, menu: 0, resFlash: 0, music: makeMusic('run'),
  };
  const IN = { jump: false, diveHeld: false };

  function reset() {
    G.reset();
    Object.assign(S, { t: 0, D: 0, v: 0, y: GROUND_Y - FLOAT, vy: 0, air: false, jumps: 0, dive: false, squash: 0, roll: 0, shake: 0, iframe: 0,
      hitFlash: 0, inv: 0, invMax: 0, nextRes: 0, combo: 0, level: 0, path: [{ x0: -1e9, level: 0 }], notes: [], obs: [], events: [],
      nextBeat: START_BAR * 4, pops: [], shards: [], waves: [], state: 'run', lastHit: '', endT: 0, colorKick: 0, resFlash: 0 });
    S.music = makeMusic('run');
  }

  // ---- the path --------------------------------------------------------------------------------------------------
  /** the path's level under world x */
  const levelAt = (/** @type {number} */ x) => { let l = 0; for (const s of S.path) { if (s.x0 <= x) l = s.level; else break; } return l; };
  const floorAt = (/** @type {number} */ x) => GROUND_Y - levelAt(x) * STAIR;
  /** the run's speed: it grows with time and with the combo, and a little more while resonating */
  const speedNow = () => (205 + 1.3 * Math.min(S.t, END_T)) * (1 + Math.min(S.combo, 50) * 0.008) * (S.inv > 0 ? 1.12 : 1);

  /** lay out beat k: where the sphere will be on it, and what waits there */
  function layBeat(/** @type {number} */ k) {
    const tb = k * BEAT, v = speedNow(), Xk = S.D + ORB_X + v * (tb - S.t);
    const bar = Math.floor(k / 4), slot = k % 4;
    let pat = PATTERNS[Math.floor(hash(bar, 17) * (bar < 6 ? 4 : bar < 12 ? 9 : PATTERNS.length))];
    if (bar < 4) pat = bar % 2 ? PATTERNS[1] : PATTERNS[0];                           // the first bars teach: roll, then jump
    if (bar >= BARS - 1) pat = [null, null, null, null];
    let ev = pat[slot];
    if (ev === 'up' && S.level >= MAX_LEVEL) ev = 'mid';
    if (ev === 'down' && S.level <= 0) ev = 'low';
    const floor = GROUND_Y - S.level * STAIR;
    const note = (/** @type {'low' | 'mid' | 'high'} */ kind, /** @type {number} */ fl) => S.notes.push({ X: Xk + v * NOTE[kind].dt, y: fl - NOTE[kind].up, kind, tb, eaten: 0, missed: 0, age: 0 });
    if (ev === 'low') { note('low', floor); S.events.push({ tb, act: 'none', X: Xk }); }
    else if (ev === 'mid' || ev === 'high') { note(ev, floor); S.events.push({ tb, act: 'jump', X: Xk }); }
    else if (ev === 'up') {                     // a step up just past the beat's spot: jump on the beat to climb it
      note('mid', floor);
      S.level++; S.path.push({ x0: Xk + v * 0.1 + ORB_R, level: S.level });
      S.events.push({ tb, act: 'jump', X: Xk });
    } else if (ev === 'down') {                 // a step down: eat the light on the edge, then drop
      note('low', floor);
      S.level--; S.path.push({ x0: Xk + v * 0.05, level: S.level });
      S.events.push({ tb, act: 'none', X: Xk });
    } else if (ev === 'spike') {                // jump on the beat: over the spikes and through the light
      const w = 22;
      S.obs.push({ kind: 'spike', X: Xk + v * 0.13 + ORB_R + w / 2, w, h: 17, floor, broken: 0, hit: false });
      note('mid', floor);
      S.events.push({ tb, act: 'jump', X: Xk });
    } else if (ev === 'hanger') {               // dive on the beat: under the blade, through a low light
      const w = 22, X = Xk + v * 0.12 + ORB_R + w / 2;
      S.obs.push({ kind: 'hanger', X, w, h: floor - 24, floor, broken: 0, hit: false });
      S.notes.push({ X, y: floor - DIVE, kind: 'low', tb, eaten: 0, missed: 0, age: 0 });
      S.events.push({ tb, act: 'dive', X: Xk, Xend: X + w / 2 + ORB_R });
    }
  }

  const gauge = (/** @type {number} */ d) => { G.run.gauge = clamp(G.run.gauge + d, 0, 100); };
  const pop = (/** @type {string} */ word, /** @type {number} */ color, /** @type {number} */ x, /** @type {number} */ y) => S.pops.push({ word, color, x, y, age: 0 });
  const burst = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ n, /** @type {number} */ color, /** @type {number} */ spd) => {
    for (let i = 0; i < n; i++) {
      const a = hash(i, Math.floor(S.t * 60)) * Math.PI * 2, v = spd * (0.4 + hash(i + 50, Math.floor(S.t * 60)) * 0.8);
      S.shards.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - spd * 0.3, age: 0, life: 0.5 + hash(i, 3) * 0.4, color });
    }
  };
  const breakCombo = () => { S.combo = 0; S.nextRes = 0; };   // a broken combo counts toward resonance from 12 again

  // ---- the autopilot (?demo=1, and every seek for a still) ---------------------------------------------------------
  function pilot() {
    IN.jump = false; IN.diveHeld = false;
    const ox = S.D + ORB_X;
    for (const e of S.events) {
      if (e.tb > S.t + 0.5) break;
      if (e.act === 'jump' && Math.abs(e.tb - S.t) < STEP * 0.6) IN.jump = true;
      if (e.act === 'dive' && S.t > e.tb - STEP && ox < (e.Xend ?? 0)) IN.diveHeld = true;
    }
  }

  function readInput() {
    const i = app.input, p = i.pointer;
    IN.jump = i.pressed('jump') || i.pressed('beat'); IN.diveHeld = i.down('dive');
    if (p && p.x >= 0) { if (p.pressed && p.y < H * 0.66) IN.jump = true; if (p.down && p.y >= H * 0.66) IN.diveHeld = true; }   // tap = jump, hold low = dive
  }

  function step(/** @type {number} */ dt) {
    if (S.state === 'fail' || S.state === 'clear') { S.endT += dt; tickFx(dt); return; }
    S.t += dt;
    S.v = speedNow();
    S.D += S.v * dt;
    G.run.distance = S.D;
    const ox = S.D + ORB_X;
    while (S.nextBeat * BEAT < S.t + AHEAD * BEAT && S.nextBeat < BARS * 4) layBeat(S.nextBeat++);

    // move: float over the path, jump (a second one in the air), dive
    if (IN.jump && S.jumps < 2) { S.vy = S.jumps === 0 ? -JUMP_V : -330; S.jumps++; S.air = true; app.audio.play('jump', { gain: 0.45 }); burst(ox, S.y + 8, 5, C.cyan1, 50); }
    S.dive = IN.diveHeld;
    const floor = floorAt(ox);
    if (S.air) {
      S.vy += (S.dive ? 3200 : GRAV) * dt;
      S.y += S.vy * dt;
      if (S.vy > 0 && S.y >= floor - FLOAT) { S.y = floor - FLOAT; S.vy = 0; S.air = false; S.jumps = 0; burst(ox, floor - 2, 4, C.smoke4, 40); }
    } else if (floor - FLOAT > S.y + 3) { S.air = true; S.vy = 0; S.jumps = 1; }                 // the path drops away: fall
    else {
      const target = (S.dive ? floor - DIVE : floor - FLOAT) + (pulse(S.music.beat(S.t)) > 0.6 ? 1 : 0);
      S.y = lerp(S.y, target, 0.45);
    }
    // a step up in front of the sphere: it must be above it; a resonating sphere just rides up
    const front = floorAt(ox + ORB_R * 0.6);
    if (front < floor && S.y + ORB_R * 0.7 > front) {
      if (S.inv > 0) { S.y = front - FLOAT; }
      else if (S.iframe <= 0) {
        S.y = front - FLOAT - 2; S.vy = -120; S.air = true; S.jumps = 1;
        breakCombo(); gauge(GAIN.bump); S.shake = 0.18; S.iframe = 0.3;
        pop('BUMP', C.smoke4, ORB_X, S.y - 22); app.audio.play('hurt', { gain: 0.3 });
      } else S.y = front - FLOAT;
    }
    S.squash = lerp(S.squash, S.dive ? 1 : 0, 0.4);
    S.roll += S.v * dt / ORB_R;

    // the lights: eaten when the sphere passes through them; resonance pulls them in
    const sq = S.squash, rx = ORB_R * (1 + 0.22 * sq), ry = ORB_R * (1 - 0.42 * sq);
    for (const n of S.notes) {
      if (n.eaten || n.missed) { n.age += dt; continue; }
      const dx = n.X - ox, dy = n.y - S.y;
      const reach = S.inv > 0 ? 34 : 6;
      if (Math.abs(dx) < rx + reach && Math.abs(dy) < ry + reach + (S.inv > 0 ? 60 : 0)) {
        n.eaten = 1;
        const q = Math.abs(dy) <= 7 || S.inv > 0 ? 'perfect' : 'good';
        G.run[q]++; S.combo++; G.run.maxCombo = Math.max(G.run.maxCombo, S.combo);
        gauge(GAIN[q] * (1 + Math.min(S.combo, 20) * 0.02));
        S.colorKick = q === 'perfect' ? 1 : 0.5;
        S.waves.push({ x: n.X, y: n.y, age: 0, color: NOTE_COL[n.kind] });
        if (S.combo % 5 === 0 || q === 'perfect') pop(q === 'perfect' ? 'PERFECT' : 'GOOD', q === 'perfect' ? C.cyan1 : C.smoke4, ORB_X, S.y - 24);
        app.audio.play('pickup', { gain: 0.28, pitch: 1 + Math.min(S.combo, 24) * 0.03 });
      } else if (dx < -rx - 8) {
        n.missed = 1; G.run.miss++; breakCombo(); gauge(GAIN.miss);
        pop('MISS', C.red1, ORB_X + (n.X - ox), n.y - 10);
      }
    }
    // resonance: the combo sets the sphere ringing
    if (S.nextRes < RESONANCE.length && S.combo >= RESONANCE[S.nextRes] && !app.param('noinv', false)) {
      S.inv = S.invMax = RES_TIME[S.nextRes]; S.nextRes++; S.resFlash = 1;
      pop(`RESONANCE ${S.invMax}S`, C.white, ORB_X + 40, S.y - 40); app.audio.play('ignite', { gain: 0.6 });
    }
    if (S.inv > 0) S.inv = Math.max(0, S.inv - dt);

    // obstacles: spikes and blades cost a shield (a resonating sphere breaks them)
    for (const o of S.obs) {
      if (o.broken || o.hit) continue;
      if (Math.abs(o.X - ox) > 60) continue;
      const box = o.kind === 'hanger' ? [o.X - o.w / 2 + 2, 0, o.w - 4, o.h] : [o.X - o.w / 2 + 3, o.floor - 12, o.w - 6, 12];
      const bx = rx * 0.72, by = ry * 0.72;
      const hit = ox + bx > box[0] && ox - bx < box[0] + box[2] && S.y + by > box[1] && S.y - by < box[1] + box[3];
      if (!hit) continue;
      if (S.inv > 0) { o.broken = 1; burst(o.X, box[1] + box[3] / 2, 14, C.cyan1, 160); app.audio.play('break', { gain: 0.5 }); continue; }
      if (S.iframe > 0) continue;
      o.hit = true; S.lastHit = `${o.kind}@${(S.t / BEAT).toFixed(1)}`;
      G.run.shields--; G.run.hits++; breakCombo(); gauge(GAIN.hit);
      S.shake = 0.3; S.iframe = 1.1; S.hitFlash = 1;
      burst(ox, S.y, 12, C.red1, 120);
      app.audio.play('hurt', { gain: 0.7 });
      pop('-1 SHIELD', C.red, ORB_X, S.y - 34);
      if (G.run.shields <= 0) { S.state = 'fail'; S.endT = 0; app.audio.play('death', { gain: 0.6 }); }
    }
    // forget what is far behind
    S.notes = S.notes.filter((n) => n.X > ox - 300);
    S.obs = S.obs.filter((o) => o.X > ox - 300);
    S.events = S.events.filter((e) => e.tb > S.t - 1);
    if (S.path.length > 8) S.path = S.path.filter((s, i) => i === S.path.length - 1 || S.path[i + 1].x0 > ox - 600);

    if (S.t >= END_T - BEAT && S.state === 'run') { S.state = 'clear'; S.endT = 0; G.run.cleared = true; app.audio.play('chime', { gain: 0.8 }); }
    S.shake = Math.max(0, S.shake - dt); S.iframe = Math.max(0, S.iframe - dt); S.hitFlash = Math.max(0, S.hitFlash - dt * 4);
    S.colorKick = Math.max(0, S.colorKick - dt * 1.8); S.resFlash = Math.max(0, S.resFlash - dt * 2);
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

  /** the world's colour level: the gauge, a kick on good bites, more while resonating */
  const colorLevel = () => clamp(G.run.gauge / 100 + S.colorKick * 0.12 + (S.inv > 0 ? 0.25 : 0), 0, 1);
  function syncEnv() {
    const lv = Math.round(colorLevel() * 40) / 40;
    if (lv !== S.envLevel) { S.envLevel = lv; app.renderer.setEnvironment(worldEnv(lv)); }
  }
  /** where a light is drawn: it comes down from the sky a step on each of the beats before its own, and settles one beat early
   * @param {Note} n */
  function noteY(n) {
    const k = (S.t - (n.tb - AHEAD * BEAT)) / BEAT;            // beats since it was laid out
    const steps = AHEAD - 1, whole = Math.floor(k), frac = k - whole;
    const p = clamp((whole + Math.min(1, frac * 4)) / steps, 0, 1);   // a quick drop on each beat, then it holds
    return lerp(-24, n.y, 1 - (1 - p) * (1 - p));
  }

  const scene = {
    camera: { x: 0, y: 0 },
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
      const tip = typeof document !== 'undefined' ? document.getElementById('tip') : null;
      if (tip) tip.style.opacity = S.state === 'run' && S.t < 7 && !app.param('clean', false) ? '1' : '0';
    },
    time(/** @type {number} */ t) {
      reset();
      for (let i = 0, n = Math.round(t / STEP); i < n; i++) { pilot(); step(STEP); }
      syncEnv();
    },
    render(/** @type {any} */ r) {
      const di = Math.floor(S.D), cam = ((di % PERIOD) + PERIOD) % PERIOD;
      scene.camera.x = cam;
      const sk = S.shake > 0 && G.settings.shake ? S.shake / 0.3 : 0;
      app.renderer.setScreenShake(Math.round((hash(app.tick, 1) - 0.5) * 6 * sk), Math.round((hash(app.tick, 2) - 0.5) * 4 * sk));
      const toView = (/** @type {number} */ X) => X - di + cam;
      const beat = pulse(S.music.beat(S.t)), lv = colorLevel();
      drawAurora(r, cam, lv, S.t);

      // the path: raised steps of black stone over the base ground
      const left = di - 20, right = di + W + 20, b = r.batch;
      for (let i = 0; i < S.path.length; i++) {
        const s = S.path[i], x0 = Math.max(s.x0, left), x1 = Math.min(i + 1 < S.path.length ? S.path[i + 1].x0 : 1e12, right);
        if (x1 <= x0 || s.level <= 0) continue;
        const top = GROUND_Y - s.level * STAIR, vx0 = Math.round(toView(x0)), vx1 = Math.round(toView(x1));
        b.style({ z: 0.41, occ: 255, emis: 0, shade: 'flat', outline: null });
        b.rect(vx0, top, vx1 - vx0, H - top, 0x0a0b0d);
        b.rect(vx0, top, vx1 - vx0, 1, C.obs2);                                   // the worn top edge
        for (let x = vx0; x < vx1; x++) {                                          // grass on the step
          const wx = x - cam + di, r0 = hash(wx, 91);
          if (r0 > 0.45) b.rect(x, top - 1 - Math.floor(r0 * 3.2), 1, 1 + Math.floor(r0 * 3.2), 0x0a0b0d);
        }
        if (s.x0 >= left) { b.rect(vx0, top, 1, H - top, C.obs3); }               // the riser catches the light
        // a faint rune seam on each step: it breathes with the beat, brighter as the colour returns
        b.style({ emis: 40 + Math.round(beat * 60) });
        b.rect(vx0 + 3, top + 4, Math.max(0, vx1 - vx0 - 6), 1, mix(C.cyanDeep, C.cyan3, lv));
      }
      // obstacles
      for (const o of S.obs) {
        const x = toView(o.X);
        if (o.broken || x < cam - 60 || x > cam + W + 60) continue;
        drawObstacle(r, o, x, lv, beat);
      }
      // the beat lights: they come down in steps with the music and pulse on each beat
      r.fx.style({ blend: 'add', lit: false, z: 0 });
      let lights = 0;
      for (const n of S.notes) {
        const x = Math.round(toView(n.X));
        if (x < cam - 20 || x > cam + W + 20) continue;
        if (n.eaten) { if (n.age < 0.35) { const a = 1 - n.age / 0.35; r.fx.ring(x + 0.5, n.y + 0.5, 6 + n.age * 50, 1, NOTE_COL[n.kind], a, 1); } continue; }
        if (n.missed) { if (n.age < 0.3) r.fx.circle(x, n.y, 3, C.red, 0.6 * (1 - n.age / 0.3)); continue; }
        const y = Math.round(noteY(n)), settled = S.t > n.tb - BEAT, col = NOTE_COL[n.kind];
        const s = settled ? 5 + beat * 2 : 4;
        r.fx.circle(x + 0.5, y + 0.5, s + 4, col, 0.12 + beat * 0.08);
        r.fx.quad(x, y - s, x + s, y, x, y + s, x - s, y, col, 0.95);              // a diamond of light
        r.fx.circle(x + 0.5, y + 0.5, 1.5, C.white, 0.9);
        if (!settled) r.fx.rect(x, y - 16, 1, 14, col, 0.25);                       // its fall trail
        if (settled && n.kind !== 'low') r.fx.rect(x, y + s + 2, 1, Math.max(0, n.y + NOTE[n.kind].up - FLOAT - y - s - 2), col, 0.08);   // a thread down to the path
        if (lights++ < 4) r.addLight({ x, y, color: LIN.cyan, intensity: 0.5 + beat * 0.4, radius: 34, kind: 'glow' });
      }
      // a soul trail, the eaten lights' waves, the sphere
      for (let k = 1; k <= 5; k++) r.fx.circle(cam + ORB_X - k * 5, S.y + Math.sin(S.t * 9 + k) * 1.5, Math.max(1, 4 - k * 0.6), mix(C.cyan, C.cyan3, k / 6), 0.22 - k * 0.035);
      for (const w of S.waves) r.fx.ring(toView(w.x) + 0.5, w.y + 0.5, 6 + w.age * 70, 1, w.color, (1 - w.age / 0.7) * 0.6, 1);
      const blink = S.iframe > 0 && S.inv <= 0 && (Math.floor(S.iframe * 14) & 1);
      if (!blink) drawOrb(r, cam + ORB_X, S.y, { roll: S.roll, sword: false, core: Math.max(beat, S.inv > 0 ? 0.7 : 0), squash: S.squash, hue: S.inv > 0 ? (Math.sin(S.t * 10) * 0.5 + 0.5) : lv * 0.35, invincible: S.inv > 0 ? S.t : 0, flash: S.hitFlash * 0.8 });
      for (const sh of S.shards) r.fx.rect(toView(sh.x), sh.y, 2, 2, sh.color, 1 - sh.age / sh.life);
    },
    drawUi(/** @type {any} */ ui) {
      const tick = app.tick, beat = pulse(S.music.beat(S.t));
      // top left: shields and the resonance gauge
      text(ui, 'SHIELD', 10, 9, C.smoke4, { font: F.tiny });
      drawShields(ui, 36, 8, G.run.shields, S.hitFlash);
      text(ui, 'RESONANCE', 10, 21, C.smoke4, { font: F.tiny });
      drawGauge(ui, 10, 30, 70, G.run.gauge, beat);
      // top centre: the combo, big, with the speed it has bought
      const cx = W / 2;
      if (S.combo > 0) {
        const big = S.combo >= 10;
        text(ui, String(S.combo), cx + 1, 9, C.cyan3, { font: big ? F.big : F.bold, align: 'center' });
        text(ui, String(S.combo), cx, 8, S.inv > 0 ? C.white : C.cyan1, { font: big ? F.big : F.bold, align: 'center' });
        text(ui, 'COMBO', cx, big ? 26 : 18, C.smoke4, { font: F.tiny, align: 'center' });
      }
      text(ui, `SPEED x${(S.v / (205 + 1.3 * Math.min(S.t, END_T))).toFixed(2)}`, cx, 36, C.smoke3, { font: F.tiny, align: 'center' });
      // top right: the next resonance, a ring that fills with the combo
      const rx = W - 30, ry = 24;
      uiRing(ui, rx, ry, 13, C.obs3, 1, 0, 1, 2);
      if (S.inv > 0) {
        uiRing(ui, rx, ry, 13, Math.floor(tick / 6) & 1 ? C.white : C.cyan, 1, 0, S.inv / S.invMax, 2);
        text(ui, `${Math.ceil(S.inv)}S`, rx, ry - 3, C.white, { font: F.ui, align: 'center' });
      } else if (S.nextRes < RESONANCE.length) {
        const prev = S.nextRes ? RESONANCE[S.nextRes - 1] : 0, need = RESONANCE[S.nextRes];
        uiRing(ui, rx, ry, 13, C.cyan2, 1, 0, clamp((S.combo - prev) / (need - prev), 0, 1), 2);
        text(ui, String(need), rx, ry - 3, C.smoke4, { font: F.ui, align: 'center' });
      }
      text(ui, S.inv > 0 ? 'RESONATING' : 'RESONANCE AT', rx, ry + 17, S.inv > 0 ? C.cyan1 : C.smoke3, { font: F.tiny, align: 'center' });
      // bottom: how far through the stage
      const prog = clamp(S.t / END_T, 0, 1);
      ui.rect(140, H - 7, 200, 1, C.smoke2, 0.7);
      ui.rect(140, H - 7, Math.round(200 * prog), 1, C.cyan2, 0.9);
      ui.rect(140 + Math.round(200 * prog) - 1, H - 9, 3, 5, C.cyan1, 1);
      text(ui, 'STAGE 1', 100, H - 10, C.smoke3, { font: F.tiny });
      for (const p of S.pops) drawPop(ui, p);
      if (S.t < 4 && S.state === 'run') {
        text(ui, 'EAT THE LIGHTS ON THE BEAT', W / 2, 120, C.white, { font: F.ui, align: 'center', shadow: C.ink });
        text(ui, 'UP / SPACE / TAP: JUMP      DOWN: DIVE', W / 2, 132, C.cyan1, { font: F.tiny, align: 'center', shadow: C.ink });
      }
      if (S.resFlash > 0) veil(ui, S.resFlash * 0.3, C.cyan1);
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
        text(ui, `GAUGE ${Math.floor(G.run.gauge)}%   MAX COMBO ${G.run.maxCombo}`, W / 2, 124, C.smoke4, { font: F.ui, align: 'center' });
        if (S.endT > 1.2) {
          drawButton(ui, W / 2 - 104, 146, 96, 18, 'RETRY', S.menu === 0, tick);
          drawButton(ui, W / 2 + 8, 146, 96, 18, 'TITLE', S.menu === 1, tick);
        }
      }
    },
    inspect() {
      return { t: +S.t.toFixed(2), state: S.state, y: Math.round(S.y), level: levelAt(S.D + ORB_X), gauge: Math.round(G.run.gauge), shields: G.run.shields,
        hits: G.run.hits, lastHit: S.lastHit, perfect: G.run.perfect, good: G.run.good, miss: G.run.miss, combo: S.combo, maxCombo: G.run.maxCombo,
        inv: +S.inv.toFixed(1), speed: Math.round(S.v) };
    },
    boxes() { return [{ name: 'hero', role: 'hero', x: scene.camera.x + ORB_X - 12, y: S.y - 12, w: 24, h: 24 }]; },
  };
  return scene;
}

/** @param {any} r @param {{ kind: string, w: number, h: number, floor: number }} o @param {number} x view-world x of its centre @param {number} lv @param {number} beat */
function drawObstacle(r, o, x, lv, beat) {
  const b = r.batch, gy = o.floor, x0 = Math.round(x - o.w / 2);
  const vein = mix(C.cyan3, C.cyan, lv);
  if (o.kind === 'spike') {
    b.style({ z: 0.4, occ: 120, emis: 0, shade: 'flat', outline: null });
    const n = Math.round(o.w / 6.5);
    for (let i = 0; i < n; i++) {
      const sx = x0 + i * 6.5, h = o.h - (i % 2) * 4;
      b.tri(sx, gy + 1, sx + 7, gy + 1, sx + 3.5, gy - h, C.obs0);
      b.line(sx + 3.5, gy - h + 1, sx + 1.5, gy, 1, C.obs4);
    }
    b.style({ emis: 120 + Math.round(beat * 100) });
    b.rect(x0 + 1, gy - 2, o.w - 2, 2, vein);
  } else {
    b.style({ z: 0.4, occ: 150, emis: 0, shade: 'flat', outline: null });
    const bottom = o.h, top = bottom - 30;
    for (let y = 0; y < top; y += 5) { b.rect(x0 + o.w / 2 - 1, y, 2, 4, C.obs3); b.rect(x0 + o.w / 2 - 2, y + 4, 4, 1, C.obs1); }
    b.rect(x0, top, o.w, 26, C.obs2);
    b.rect(x0, top, o.w, 2, C.obs4);
    b.rect(x0, top + 2, 2, 24, C.obs3);
    for (let i = 0; i < 4; i++) b.tri(x0 + i * 5.5, top + 26, x0 + i * 5.5 + 5.5, top + 26, x0 + i * 5.5 + 2.75, bottom, C.obs2);
    b.style({ emis: 80 + Math.round(beat * 80) });
    b.rect(x0 + 5, top + 10, o.w - 10, 2, vein);
  }
}
