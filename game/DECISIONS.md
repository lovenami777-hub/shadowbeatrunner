# Shadow Beat Runner — frame spec

Deliverable: game
Anchor: none

```
FRAME      480×270, shown at whole-number scales. The smallest thing that must read is a beat rune (7 px) and a
           floor spike (20×17 px); the sphere is 22 px (8 % of the short side). Side view, camera locked on the sphere.
OPENING VIEW  intro: the sphere resting on the ground at the centre of the ruin, shards round it, title above.
INPUT      words only (the user's brief: LIMBO-like obsidian ruin, cyan #00FFFF + aurora pink/purple accents, five screens).
PLANES     far ×.25 pale towers/arches · mid ×.5 columns, walls, a giant's hand · near ×.75 dead trees, rubble ·
           play ×1 obsidian ground (the darkest dark) · fore ×1.25 black chains/roots (flat ink).
           By design (the brief: LIMBO silhouettes in fog) the planes behind the play plane are FLAT silhouettes:
           value steps by depth, no modelled forms. The round's FLAT PLANE warnings are this choice, not an accident.
SHAPES     towers, arches, fluted columns, broken walls, a colossus hand, branching dead trees, rubble, chains;
           obstacles: floor spikes (single/double), low/high pillars, chained spiked blocks, speed/colour portals.
FORMS      the hero: obsidian chips (Voronoi facets turning with the roll) with a sheen from the upper left.
MATERIALS  obsidian 0c0d10 → 5e6574, smoke 24272d → 7d838c; cyan veins and the soul core are emissive.
LIGHT      dim cool key from the upper left (.22); the soul core is a cyan glow light that pulses on the beat;
           portals and colour waves carry their own lights; bloom on emissives.
           Colour revival: grade saturation .45 → 1.25, fog/sky teal-violet and a tint follow the resonance gauge.
MOTION     run scrolls with period 2048 (every plane repeats after period × parallax, so the camera wraps);
           the core, veins, rings and HUD pulse on the 128 BPM sequencer clock; aurora drifts.
PALETTE    no palette snap (palette: null): the colour revival needs every in-between tone.
FORMAT     game, one page (index.html + main.js + src/ + engine/), synth music, keyboard/pad/touch.
           BANNED: sprite sheets, copied art. QA: hero reads at 1×; every obstacle is passable (autopilot clears the
           stage with no item and no hit); the whole flow intro → title → run → 3 minigames → result runs.
```
