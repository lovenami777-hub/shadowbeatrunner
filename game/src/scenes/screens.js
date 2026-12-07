// @ts-check
// The still screens: the intro (a heartbeat in silence), the title (the altar of tuning) and the result (full
// resonance and the reward).
import { STEP } from '../../engine/pixelcore.js';
import { W, H, GROUND_Y, C, LIN, G, makeMusic, clamp, lerp, mix, hash, pulse, filmFrame, veil, text, F, uiRing, saveSettings } from '../common.js';
import { drawOrb } from '../orb.js';
import { bakeWorld, worldEnv, drawAurora } from '../world.js';
import { drawButton } from '../hud.js';

// ---- 1. intro: silence, a heartbeat, the cyan comes alive ------------------------------------------------------
/** @param {any} app */
export function introScene(app) {
  let baked = /** @type {any} */ (null);
  const OY = GROUND_Y - 16;
  const SHARDS = Array.from({ length: 28 }, (_, i) => ({ a: hash(i, 1) * Math.PI * 2, d: 26 + hash(i, 2) * 70, s: 2 + Math.floor(hash(i, 3) * 4), y0: hash(i, 4) * 30 - 15, k: i }));
  const S = { t: 0, started: false, music: makeMusic('intro'), envLevel: -1, out: false };
  const AWAKE = 6.0, TITLE = 7.2, END = 11.5;
  function syncIntro() {
    const awake = clamp((S.t - AWAKE) / 1.2, 0, 1), lv = Math.round(awake * 0.5 * 20) / 20, dk = Math.round((0.75 - awake * 0.55) * 20) / 20;
    if (lv * 100 + dk !== S.envLevel) { S.envLevel = lv * 100 + dk; app.renderer.setEnvironment(worldEnv(lv, { dark: dk })); }
  }
  const scene = {
    camera: { x: 0, y: 0 },
    enter() {
      baked = baked || bakeWorld({ seed: 3 });
      app.setLayers(baked);
      S.t = 0; S.started = !!app.param('auto', false); S.music = makeMusic('intro'); S.envLevel = -1; S.out = false; syncIntro();
    },
    update(/** @type {number} */ dt) {
      const i = app.input, any = i.any() || (i.pointer && i.pointer.pressed);
      if (!S.started) { if (any) { S.started = true; S.t = 0; } return; }
      S.t += dt;
      if (S.t < AWAKE) S.music.update(S.t, app.audio);
      if (Math.abs(S.t - AWAKE) < dt / 2 + 1e-6) app.audio.play('ignite', { gain: 0.7 });
      if (!S.out && (S.t > END || (S.t > 1 && any))) { S.out = true; app.switchTo('title'); }
      syncIntro();
    },
    time(/** @type {number} */ t) { S.started = true; S.t = t; syncIntro(); },
    render(/** @type {any} */ r) {
      const t = S.t, awake = clamp((t - AWAKE) / 1.2, 0, 1);
      // the heartbeat: 60 BPM, a double beat (lub-dub)
      const ph = t % 1, beat = !S.started ? 0.15 : Math.max(pulse(ph * 3), pulse((ph - 0.25) * 3) * 0.6);
      // shadow shards hover round the sphere; they shiver with the beat and are thrown out when it wakes
      r.batch.style({ z: 0.38, occ: 0, emis: 0, shade: 'flat', outline: null });
      for (const s of SHARDS) {
        const shiver = Math.round((hash(s.k, Math.floor(t * 12)) - 0.5) * 2 * beat * (t > AWAKE - 2 ? 2 : 1));
        const d = s.d + awake * 160, a = s.a + t * 0.05;
        const x = Math.round(W / 2 + Math.cos(a) * d + shiver), y = Math.round(OY - 30 + Math.sin(a) * d * 0.5 + s.y0 - awake * 20);
        r.batch.tri(x, y - s.s, x + s.s, y + s.s * 0.6, x - s.s * 0.8, y + s.s * 0.4, awake > 0 ? mix(C.obs3, C.cyan3, awake) : C.obs2);
      }
      const core = S.started ? (t < AWAKE ? beat * 0.45 : 0.6 + beat * 0.4) : 0.08;
      drawOrb(r, W / 2, OY, { sword: true, core, roll: 0.2, light: t < AWAKE ? 0.35 + beat * 0.4 : 0.7 + awake * 0.8 });
      if (awake > 0) {                                  // the wake: a ring of cyan light rolls out over the ruins
        r.fx.style({ blend: 'add', lit: false, z: 0 });
        const rr = (t - AWAKE) * 220;
        if (rr < 600) r.fx.ring(W / 2 + 0.5, OY + 0.5, rr, 2, C.cyan, clamp(1 - rr / 600, 0, 1) * 0.8, 0.45);
      }
    },
    drawUi(/** @type {any} */ ui) {
      const t = S.t;
      if (!S.started) {
        veil(ui, 0.45);
        if (Math.floor(app.tick / 40) & 1) text(ui, 'TAP OR PRESS ANY KEY TO AWAKEN', W / 2, 140, C.smoke4, { font: F.ui, align: 'center' });
      } else {
        veil(ui, clamp(1 - t / 2.5, 0, 1) * 0.8);       // up out of the black
        const a = clamp((t - TITLE) / 1.2, 0, 1);
        if (a > 0) {
          const y = 56 - Math.round((1 - a) * 6);
          text(ui, 'SHADOW BEAT', W / 2 + 1, y + 1, C.cyan3, { font: F.big, align: 'center' });
          text(ui, 'SHADOW BEAT', W / 2, y, a > 0.6 ? C.white : C.smoke4, { font: F.big, align: 'center' });
          text(ui, 'RUNNER', W / 2 + 1, y + 21, C.pink, { font: F.big, align: 'center' });
          text(ui, 'RUNNER', W / 2, y + 20, a > 0.6 ? C.cyan1 : C.smoke4, { font: F.big, align: 'center' });
        }
      }
      filmFrame(ui, app.tick, 1.2);
    },
    inspect: () => ({ t: +S.t.toFixed(2), started: S.started }),
    boxes: () => [{ name: 'hero', role: 'hero', x: W / 2 - 20, y: GROUND_Y - 40, w: 40, h: 36 }],
  };
  return scene;
}

// ---- 2. title: the altar of tuning ---------------------------------------------------------------------------
const MENU = [
  { id: 'start', label: 'START' }, { id: 'allies', label: 'TRAITS' }, { id: 'settings', label: 'SETTINGS' },
];
/** @param {any} app */
export function titleScene(app) {
  let baked = /** @type {any} */ (null);
  const OY = GROUND_Y - 23 - 30;      // the sphere floats above the altar
  const S = { t: 0, sel: 0, panel: '', pset: 0, music: makeMusic('title'), envSet: false, going: false };
  const BW = 70, BH = 40, GAP = 14, BX = Math.round(W / 2 - (BW * 3 + GAP * 2) / 2), BY = 206;
  const SETTINGS = ['grain', 'shake', 'volume', 'offset', 'back'];
  const go = (/** @type {string} */ id) => {
    app.audio.play('ui_select');
    if (id === 'start') { S.going = true; G.reset(); app.switchTo('run'); }
    else S.panel = id, S.pset = 0;
  };
  const scene = {
    camera: { x: 0, y: 0 },
    enter() {
      baked = baked || bakeWorld({ seed: 5, altar: true, clear: [W / 2 - 90, W / 2 + 70] });
      app.setLayers(baked);
      app.renderer.setEnvironment(worldEnv(0.08, { dark: 0.25 }));
      S.t = 0; S.panel = ''; S.music = makeMusic('title'); S.going = false;
      app.audio.setVolume?.('master', G.settings.volume);
    },
    update(/** @type {number} */ dt) {
      S.t += dt;
      S.music.update(S.t, app.audio);
      if (S.going) return;
      const i = app.input, p = i.pointer;
      if (S.panel === 'settings') {
        if (i.pressed('up')) S.pset = (S.pset + 4) % 5;
        if (i.pressed('down')) S.pset = (S.pset + 1) % 5;
        if (p && p.x >= 0) for (let k = 0; k < 5; k++) if (p.y >= 88 + k * 20 && p.y < 104 + k * 20 && p.x > W / 2 - 90 && p.x < W / 2 + 90) { S.pset = k; if (p.pressed) act(k, k === 3 && p.x < W / 2 ? -1 : 1); }
        if (i.pressed('confirm') || i.pressed('left') || i.pressed('right')) act(S.pset, i.pressed('left') ? -1 : 1);
        if (i.pressed('cancel')) S.panel = '';
        return;
      }
      if (S.panel === 'allies') { if (i.pressed('cancel') || i.pressed('confirm') || (p && p.pressed)) { S.panel = ''; app.audio.play('ui_back'); } return; }
      if (i.pressed('left')) { S.sel = (S.sel + 2) % 3; app.audio.play('ui_move'); }
      if (i.pressed('right')) { S.sel = (S.sel + 1) % 3; app.audio.play('ui_move'); }
      if (p && p.x >= 0) for (let k = 0; k < 3; k++) {
        const x = BX + k * (BW + GAP);
        if (p.x >= x && p.x < x + BW && p.y >= BY && p.y < BY + BH) { if (S.sel !== k) S.sel = k; if (p.pressed) go(MENU[k].id); }
      }
      if (i.pressed('confirm')) go(MENU[S.sel].id);
    },
    time(/** @type {number} */ t) { S.t = t; },
    render(/** @type {any} */ r) {
      const beat = pulse((S.t / (60 / 96)) % 1);
      drawOrb(r, W / 2, OY + Math.round(Math.sin(S.t * 1.6) * 2), { sword: true, core: 0.25 + beat * 0.35, roll: 0.15, light: 1.1, scale: 1.4 });
      // the altar's runes answer the sphere
      r.addLight({ x: W / 2, y: GROUND_Y - 22, color: LIN.cyan, intensity: 0.35 + beat * 0.3, radius: 60, kind: 'plain', soft: true, aspect: 0.4 });
    },
    drawUi(/** @type {any} */ ui) {
      const t = S.t, beat = pulse((t / (60 / 96)) % 1);
      // the rune gauge ring round the sphere: a spiral of 0 % resonance, dark notches waiting for colour
      const cx = W / 2, cy = OY + Math.round(Math.sin(t * 1.6) * 2);
      for (let k = 0; k < 48; k++) {
        const a = k / 48 * Math.PI * 2 - Math.PI / 2 + t * 0.15, rr = 34 + (k % 2) * 3 + k * 0.14;
        ui.rect(Math.round(cx + Math.cos(a) * rr), Math.round(cy + Math.sin(a) * rr), 2, 1, k === 0 ? C.cyan : C.obs4, k === 0 ? 0.6 + beat * 0.4 : 0.9);
      }
      uiRing(ui, cx, cy, 48, C.obs3, 0.8, 0, 1, 1);
      uiRing(ui, cx, cy, 48, C.cyan, 0.9, 0, 0.004 + beat * 0.006, 2);
      text(ui, '0%', cx + 54, cy - 3, C.smoke4, { font: F.tiny, align: 'center' });
      // the title
      text(ui, 'SHADOW BEAT RUNNER', W / 2 + 1, 25, C.cyan3, { font: F.big, align: 'center' });
      text(ui, 'SHADOW BEAT RUNNER', W / 2, 24, C.white, { font: F.big, align: 'center' });
      text(ui, 'THE ALTAR OF TUNING', W / 2, 46, C.smoke4, { font: F.tiny, align: 'center' });
      // the obsidian icon menu
      for (let k = 0; k < 3; k++) {
        const x = BX + k * (BW + GAP), on = S.sel === k && !S.panel;
        ui.rect(x, BY, BW, BH, on ? C.obs2 : C.obs1, 0.95);
        for (let j = 0; j < 6; j++) ui.rect(x + 3 + Math.floor(hash(j, k) * (BW - 8)), BY + 3 + Math.floor(hash(j + 9, k) * (BH - 8)), 3, 1, C.obs3, 0.8);  // chips
        const edge = on ? (Math.floor(app.tick / 20) & 1 ? C.cyan : C.cyan1) : C.obs4;
        ui.rect(x, BY, BW, 1, edge, 1); ui.rect(x, BY + BH - 1, BW, 1, C.obs0, 1); ui.rect(x, BY, 1, BH, edge, 1); ui.rect(x + BW - 1, BY, 1, BH, C.obs0, 1);
        icon(ui, MENU[k].id, x + BW / 2, BY + 15, on ? C.cyan : C.smoke4, t);
        text(ui, MENU[k].label, x + BW / 2, BY + BH - 10, on ? C.white : C.smoke3, { font: F.tiny, align: 'center' });
      }
      if (S.panel === 'allies') alliesPanel(ui, t);
      if (S.panel === 'settings') settingsPanel(ui, S.pset, app.tick);
      filmFrame(ui, app.tick, 0.9);
    },
    inspect: () => ({ sel: S.sel, panel: S.panel }),
    boxes: () => [{ name: 'hero', role: 'hero', x: W / 2 - 22, y: OY - 18, w: 44, h: 36 }],
  };
  /** @param {number} k @param {number} [dir] */
  function act(k, dir = 1) {
    const s = G.settings;
    if (k === 0) s.grain = !s.grain;
    else if (k === 1) s.shake = !s.shake;
    else if (k === 2) { s.volume = Math.round(clamp(s.volume + 0.25 * dir, 0, 1) * 4) / 4; if (s.volume === 0 && dir > 0) s.volume = 0.25; app.audio.setVolume?.('master', s.volume); }
    else if (k === 3) s.offset = clamp((s.offset || 0) + 10 * dir, -150, 150);
    else S.panel = '';
    saveSettings();
    app.audio.play(k === 4 ? 'ui_back' : 'ui_move');
  }
  return scene;
}

/** @param {any} ui @param {string} id @param {number} x @param {number} y @param {number} c @param {number} t */
function icon(ui, id, x, y, c, t) {
  x = Math.round(x); y = Math.round(y);
  if (id === 'start') { for (let k = 0; k < 11; k++) ui.rect(x - 4, y - 5 + k, Math.round(10 - Math.abs(k - 5) * 2), 1, c, 1); }
  else if (id === 'allies') {
    for (const [dx, dy, col] of [[-9, 2, C.purple1], [0, -3, c], [9, 2, C.pink1]]) {
      for (let yy = -3; yy <= 3; yy++) { const w = Math.round(Math.sqrt(9 - yy * yy) * 2) + 1; ui.rect(x + dx - (w >> 1), y + dy + yy, w, 1, col === c ? c : mix(C.obs4, col, c === C.cyan ? 1 : 0.2), 1); }
    }
  } else {
    const a0 = t * 0.6;
    for (let k = 0; k < 8; k++) { const a = a0 + k / 8 * Math.PI * 2; ui.rect(Math.round(x + Math.cos(a) * 6) - 1, Math.round(y + Math.sin(a) * 6) - 1, 2, 2, c, 1); }
    uiRing(ui, x, y, 4, c, 1, 0, 1, 1);
  }
}

/** the three soul companions and the traits they bring @param {any} ui @param {number} t */
function alliesPanel(ui, t) {
  ui.rect(60, 64, W - 120, 132, C.obs0, 0.94);
  ui.rect(60, 64, W - 120, 1, C.cyan2, 1);
  text(ui, 'SONIC KNIGHT AND SOUL ALLIES', W / 2, 72, C.white, { font: F.ui, align: 'center' });
  const rows = [
    ['SONIC KNIGHT', C.cyan, 'THE SWORD IN THE SPHERE. RUN GAUGE = ITS POWER'],
    ['LUMEN', C.cyan1, 'HEARTBEAT TUNING. PERFECT BEATS SWELL THE CORE'],
    ['PRISM', C.pink, 'COLOR WAVES. GATHERED COLOR FEEDS THE AURORA'],
    ['ECHO', C.purple1, 'RESONANCE RUNES. BURST RINGS EARN TRAITS'],
  ];
  rows.forEach(([name, col, desc], k) => {
    const y = 92 + k * 22;
    for (let yy = -4; yy <= 4; yy++) { const w = Math.round(Math.sqrt(16 - Math.min(16, yy * yy)) * 2) + 1; ui.rect(84 - (w >> 1), y + 3 + yy, w, 1, /** @type {number} */ (col), 0.9); }
    text(ui, /** @type {string} */ (name), 96, y, /** @type {number} */ (col), { font: F.ui });
    text(ui, /** @type {string} */ (desc), 96, y + 9, C.smoke4, { font: F.tiny });
  });
  text(ui, 'PRESS ANY KEY', W / 2, 186, Math.floor(t * 2) & 1 ? C.smoke4 : C.smoke3, { font: F.tiny, align: 'center' });
}

/** @param {any} ui @param {number} sel @param {number} tick */
function settingsPanel(ui, sel, tick) {
  ui.rect(W / 2 - 100, 62, 200, 146, C.obs0, 0.94);
  ui.rect(W / 2 - 100, 62, 200, 1, C.cyan2, 1);
  text(ui, 'SETTINGS', W / 2, 70, C.white, { font: F.ui, align: 'center' });
  const s = G.settings, off = s.offset || 0;
  const rows = [`FILM GRAIN   ${s.grain ? 'ON' : 'OFF'}`, `SCREEN SHAKE   ${s.shake ? 'ON' : 'OFF'}`, `VOLUME   ${Math.round(s.volume * 100)}%`, `< BEAT OFFSET ${off > 0 ? '+' : ''}${off}MS >`, 'BACK'];
  rows.forEach((label, k) => drawButton(ui, W / 2 - 90, 88 + k * 20, 180, 16, label, sel === k, tick));
  text(ui, 'OFTEN LATE: RAISE  /  OFTEN EARLY: LOWER', W / 2, 190, C.smoke4, { font: F.tiny, align: 'center' });
}

// ---- 5. result: full resonance and the reward ------------------------------------------------------------------
/** @param {any} app */
export function resultScene(app) {
  let baked = /** @type {any} */ (null);
  const S = { t: 0, sel: 0, music: makeMusic('result'), envLevel: -1, parts: /** @type {any[]} */ ([]), going: false };
  const CHEST = { x: W / 2, y: GROUND_Y - 2 };
  const total = () => G.run.gauge * 0.4 + G.mini[0] * 0.2 + G.mini[1] * 0.2 + G.mini[2] * 0.2;
  const grade = () => { const v = total(); return v >= 90 ? 'S' : v >= 75 ? 'A' : v >= 55 ? 'B' : 'C'; };
  const rewards = () => {
    const v = total();
    return { shards: Math.round(40 + v * 2.4), runes: Math.round(2 + v / 14), trait: v >= 90 ? 'AURORA STEP' : v >= 75 ? 'DOUBLE PULSE' : v >= 55 ? 'STEADY CORE' : 'FAINT ECHO' };
  };
  const scene = {
    camera: { x: 0, y: 0 },
    enter() {
      baked = baked || bakeWorld({ seed: 9, clear: [W / 2 - 60, W / 2 + 60] });
      app.setLayers(baked);
      S.t = 0; S.music = makeMusic('result'); S.envLevel = -1; S.parts = []; S.going = false;
      if (app.param('demo', false) && G.run.gauge === 0) { G.run.gauge = 92; G.mini = [88, 76, 95]; }
    },
    update(/** @type {number} */ dt) {
      S.t += dt;
      S.music.update(S.t, app.audio);
      if (S.t > 1.6 && S.t < 3.6) {                        // the chest pours out shards, fragments and trait icons
        if (app.tick % 2 === 0) for (let k = 0; k < 1; k++) {
          const i = S.parts.length, a = -Math.PI / 2 + (hash(i, 1) - 0.5) * 2.2, v = 90 + hash(i, 2) * 140;
          const kind = hash(i, 3) < 0.6 ? 'shard' : hash(i, 3) < 0.9 ? 'rune' : 'trait';
          S.parts.push({ x: CHEST.x, y: CHEST.y - 28, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, kind, c: [C.cyan, C.pink, C.purple1, C.gold][Math.floor(hash(i, 4) * 4)] });
        }
      }
      if (Math.abs(S.t - 1.6) < dt / 2 + 1e-6) app.audio.play('explosion', { gain: 0.3 });
      S.parts = S.parts.filter((p) => p.age < 4.5);
      for (const p of S.parts) { p.age += dt; p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.y > GROUND_Y - 3) { p.y = GROUND_Y - 3; p.vy *= -0.35; p.vx *= 0.7; } }
      const lift = clamp(S.t / 1.4, 0, 1), lv = Math.round(lift * clamp(total() / 100 + 0.25, 0.4, 1) * 20) / 20;
      if (lv !== S.envLevel) { S.envLevel = lv; app.renderer.setEnvironment(worldEnv(lv)); }
      if (S.going || S.t < 2) return;
      const i = app.input, p = i.pointer;
      if (i.pressed('left') || i.pressed('right')) { S.sel = 1 - S.sel; app.audio.play('ui_move'); }
      if (p && p.x >= 0 && p.y >= 246 && p.y < 264) { S.sel = p.x < W / 2 ? 0 : 1; if (p.pressed) choose(); }
      if (i.pressed('confirm')) choose();
    },
    time(/** @type {number} */ t) { S.t = 0; S.parts = []; for (let k = 0, n = Math.round(t / STEP); k < n; k++) scene.update(STEP); },
    render(/** @type {any} */ r) {
      const lv = S.envLevel;
      const beat = pulse((S.t / (60 / 112)) % 1);
      // the aurora fills the sky
      drawAurora(r, 0, lv, S.t, 1.6);
      // the chest: obsidian with a rune seam, the lid thrown open
      const b = r.batch, cx = CHEST.x, gy = CHEST.y, open = clamp((S.t - 1.4) / 0.3, 0, 1);
      b.style({ z: 0.4, occ: 120, emis: 0, shade: 'flat', outline: null });
      b.rect(cx - 28, gy - 24, 56, 24, C.obs2);                       // the body
      b.rect(cx - 28, gy - 24, 56, 2, C.obs5);
      b.rect(cx - 28, gy - 24, 3, 24, C.obs4);
      b.rect(cx + 25, gy - 24, 3, 24, C.obs1);
      for (const dx of [-16, 14]) b.rect(cx + dx, gy - 24, 3, 24, C.steel1);   // iron bands
      b.rect(cx - 4, gy - 18, 8, 9, C.steel2);                        // the lock
      b.rect(cx - 2, gy - 15, 4, 3, C.obs0);
      const lidY = gy - 24 - open * 14, tilt = open * 4;
      b.quad(cx - 29, lidY, cx + 29, lidY - tilt, cx + 29, lidY - 9 - tilt, cx - 29, lidY - 9, C.obs3);
      b.rect(cx - 29, Math.round(lidY - 9), 58, 1, C.obs5);
      b.style({ emis: 150 });
      b.rect(cx - 25, gy - 6, 50, 1, C.cyan2);                         // a rune seam
      for (let k = -3; k <= 3; k++) b.pixel(cx + k * 7, gy - 12, k & 1 ? C.pink : C.cyan);
      if (open > 0) {
        b.style({ emis: 200 });
        b.rect(cx - 25, gy - 26, 50, 2, mix(C.cyan, C.gold, beat));
        r.addLight({ x: cx, y: gy - 30, color: LIN.gold, intensity: 1.4 * open, radius: 100, kind: 'glow', name: 'chest' });
        r.fx.style({ blend: 'add', lit: false, z: 0 });
        r.fx.band(cx, gy - 26, cx, gy - 60, 40, 60, C.gold, 0.06 * open);
      }
      // the four: the knight and three soul allies stand round the chest
      drawOrb(r, cx - 78, GROUND_Y - 16, { sword: true, core: beat, roll: 0.2, hue: 0.2, light: 0.8 });
      const allies = [[-128, 0], [74, 0.6], [120, 1]];
      allies.forEach(([dx, hue], k) => drawOrb(r, cx + dx, GROUND_Y - 12 + Math.round(Math.sin(S.t * 2 + k) * 2), { sword: false, core: beat * 0.7, scale: 0.7, roll: S.t * 0.3 + k, hue, light: 0.5 }));
      // the poured reward
      r.fx.style({ blend: 'add', lit: false, z: 0 });
      for (const p of S.parts) {
        const fa = clamp((4.5 - p.age) / 1.5, 0, 1);
        if (fa <= 0) continue;
        if (p.kind === 'shard') r.fx.tri(p.x, p.y - 2, p.x + 2, p.y + 1, p.x - 2, p.y + 1, p.c, 0.9 * fa);
        else if (p.kind === 'rune') r.fx.ring(p.x, p.y, 2, 1, p.c, 0.9 * fa, 1);
        else r.fx.star(Math.round(p.x), Math.round(p.y), 3, C.gold1, fa, 1);
      }
    },
    drawUi(/** @type {any} */ ui) {
      const t = S.t, g = grade(), rw = rewards();
      const a = clamp((t - 0.6) / 0.5, 0, 1);
      if (a > 0) {
        // the grade badge, top centre
        const bx = W / 2, by = 30;
        for (let yy = -16; yy <= 16; yy++) { const w = 34 - Math.abs(yy) * 1; ui.rect(bx - (w >> 1), by + yy, w, 1, yy < -14 || yy > 14 ? C.cyan1 : C.purpleDeep, 0.95); }
        uiRing(ui, bx, by, 19, g === 'S' ? C.gold : C.cyan, 1, 0, 1, 1);
        text(ui, g, bx + 1, by - 6, C.cyan3, { font: F.big, align: 'center' });
        text(ui, g, bx, by - 7, g === 'S' ? C.gold1 : C.white, { font: F.big, align: 'center' });
        text(ui, 'RESONANCE GRADE', bx, by + 21, C.smoke4, { font: F.tiny, align: 'center' });
      }
      // contribution bars: the knight and the three allies
      const bars = [['SONIC KNIGHT', G.run.gauge, C.cyan], ['LUMEN', G.mini[0], C.cyan1], ['PRISM', G.mini[1], C.pink], ['ECHO', G.mini[2], C.purple1]];
      const sum = bars.reduce((s, b) => s + /** @type {number} */ (b[1]), 0) || 1;
      bars.forEach(([name, v, col], k) => {
        const y = 72 + k * 14, fill = clamp((t - 0.9 - k * 0.15) / 0.8, 0, 1) * /** @type {number} */ (v) / 100;
        text(ui, /** @type {string} */ (name), 22, y, C.smoke4, { font: F.tiny });
        ui.rect(80, y + 1, 90, 4, C.obs2, 0.95);
        ui.rect(80, y + 1, Math.round(90 * fill), 4, /** @type {number} */ (col), 1);
        text(ui, `${Math.round(/** @type {number} */ (v) / sum * 100)}%`, 176, y, /** @type {number} */ (col), { font: F.tiny });
      });
      // the reward list
      if (t > 2.4) {
        const x = W - 150;
        ui.rect(x - 6, 66, 134, 62, C.obs0, 0.85);
        ui.rect(x - 6, 66, 134, 1, C.gold, 1);
        text(ui, 'REWARD', x, 71, C.gold1, { font: F.ui });
        text(ui, `SOUL SHARDS  x${rw.shards}`, x, 84, C.cyan1, { font: F.tiny });
        text(ui, `RUNE PIECES  x${rw.runes}`, x, 96, C.purple1, { font: F.tiny });
        text(ui, `TRAIT  ${rw.trait}`, x, 108, C.pink1, { font: F.tiny });
      }
      if (t > 2) {
        drawButton(ui, W / 2 - 104, 246, 96, 18, 'RUN AGAIN', S.sel === 0, app.tick);
        drawButton(ui, W / 2 + 8, 246, 96, 18, 'TITLE', S.sel === 1, app.tick);
      }
      veil(ui, clamp(1 - t * 2, 0, 1), C.white);
      filmFrame(ui, app.tick, 0.5);
    },
    inspect: () => ({ t: +S.t.toFixed(2), grade: grade(), total: Math.round(total()), parts: S.parts.length }),
  };
  function choose() {
    S.going = true; app.audio.play('ui_select');
    if (S.sel === 0) { G.reset(); app.switchTo('run'); } else app.switchTo('title');
  }
  void lerp;
  return scene;
}
