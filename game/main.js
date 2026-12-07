// @ts-check
// Shadow Beat Runner (쉐도우 비트 러너) — a pixel-art rhythm runner on the pixelcore engine.
//   intro    the silence and the heartbeat: the soul core wakes in the grey ruin
//   title    the altar of tuning: START / TRAITS / SETTINGS
//   run      stage 1: a side-scrolling run, obstacles on the beat, beat runes falling from the top
//   mini1-3  three focused tuning minigames
//   result   full resonance: the grade, the four contributions, the chest
// URL: ?scene=run (or title, mini1 …) starts there · ?demo=1 lets the autopilot play · ?mute=1
import { createApp } from './engine/pixelcore.js';
import { W, H, INPUT, filmFrame } from './src/common.js';
import { introScene, titleScene, resultScene } from './src/scenes/screens.js';
import { runScene } from './src/scenes/run.js';
import { mini1, mini2, mini3 } from './src/scenes/minis.js';
import { worldEnv } from './src/world.js';

const scenes = { intro: introScene, title: titleScene, run: runScene, mini1, mini2, mini3, result: resultScene };
// ?clean=1: the backgrounds alone, for judging the mood (no HUD, menus or text; the film grain and vignette stay)
if (new URLSearchParams(location.search).get('clean')) {
  for (const [k, make] of Object.entries(scenes)) /** @type {any} */ (scenes)[k] = (/** @type {any} */ a) => { const sc = make(a); sc.drawUi = (/** @type {any} */ ui) => filmFrame(ui, a.tick, 1); return sc; };
}
const want = new URLSearchParams(location.search).get('scene') || 'intro';
const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('view'));
const app = await createApp({
  canvas, width: W, height: H, seed: 7, scenes, initial: want in scenes ? want : 'intro',
  input: { preset: INPUT }, audio: { manifest: {}, storageKey: 'sbr.audio' },
});
app.renderer.setEnvironment(worldEnv(0));
// weak GPUs (phones, software GL) step the light down to a cheaper tier instead of dropping frames
if (!new URLSearchParams(location.search).get('q')) app.renderer.setAutoQuality({ floor: 'low' });
app.start();
canvas.focus();
