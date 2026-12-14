# MIRRORFALL — every strike lands twice

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/shincanx/mirrorfall-tactics-584d64/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/shincanx/mirrorfall-tactics-584d64/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

**MIRRORFALL: every strike lands twice across a shifting mirror seam — 12 missions, 8 classes, 18 abilities, 14 foe kinds, cover + elevation + glass hazards, telegraphed attacks, hit forecast, Mirror Warden boss, 3 endings.**

A turn-based tactics game built for the [make.fun bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600) "Make the best turn-based tactics game".

## The one rule

A glowing **mirror seam** splits the 12×9 battlefield and shifts one column every round. Every attack — yours and the enemy's — lands **twice**: once on the tile you aimed at, and once reflected across the seam at 60% damage. Friend or foe, whatever stands on the reflected tile takes the second hit. So every shot is two positioning puzzles at once: line up a foe with its own reflection, shove enemies into the path of their telegraphed shots, and never leave your healer standing where your cannon's echo will land.

## What's inside

- **12 missions** across 3 acts (rout, shard recovery, survive-the-rounds, and the Mirror Warden boss), **3 endings** based on shards recovered and heroes lost
- **8 hero classes** with distinct silhouettes — Duelist, Arbalist, Pyrebrand, Warden, Mistcaller, Riftwalker, Cannoneer, Thornwarden — pick any 6 for your squad
- **18 abilities** (2 per class + universal Shove and Brace): lunges, mirror-step swaps, piercing bolts, glassfire, quakes, mends, blinks, rift-pulls, mortars, briar roots…
- **14 foe kinds**, from Glasshounds and Seam Imps to Prism Golems and the Mirror Warden, each with its own shape, range and trick (burn, root, push, shield, heal)
- **Terrain that changes plans**: cover walls (−25% to be hit), high ground (+10% hit, +1 damage), glass hazards, LOS-blocking mirror pillars, collectible shards
- **Telegraphed enemy intents**: red diamonds mark exactly where each foe will strike — move out, shove the attacker, or bait the reflection
- **Damage forecast panel**: hit %, damage, reflected damage, kill marker, and *why* a shot might miss, before you commit
- Turn-order bar, action points, status effects (burn / root / shield / marked / slow), combat log, floating damage, WebAudio sound, keyboard + mouse

## Play

Open `game/index.html` in desktop Chrome (no network, no build step), or serve the folder with any static server.

- Click a hero, click a blue tile to move, pick an ability (or keys 1–5), click a target
- `Tab` cycles heroes, arrows/WASD move the cursor, `Enter` confirms, `E` ends the turn, `Esc` cancels, `M` mutes

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `$MAKEFUN_OUTPUT_DIR` (fallback `/output`) and writes `dossier.json` via `buildDossier` from `vendor/makefun-game.ts`.

Source layout: `game/js/data.js` (classes, foes, missions), `board.js` (terrain, pathing, reflection), `forecast.js` (hit math), `ai.js` (enemy intents), `render.js` (canvas drawing), `audio.js` (WebAudio), `main.js` (state and input).
