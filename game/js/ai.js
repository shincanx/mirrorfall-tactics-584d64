// ai.js — enemy intent planning. At the start of the player phase every foe
// telegraphs the tile it will strike (red diamond). The strike is locked to
// that TILE, not the hero: step away, shove the foe out of range, or bait
// the reflection, and the telegraphed shot whiffs — visibly, with a reason.

import { dist, reachableTiles, reflectTile } from './board.js';

// planIntents(state): assign each living foe a telegraphed target tile.
// Cantors prefer mending a wounded ally; everyone else hunts the hero they
// can hurt most (weakest reachable, else nearest), preferring kills.
export function planIntents(state) {
  const heroes = state.units.filter(u => u.side === 'hero' && u.hp > 0);
  for (const foe of state.units.filter(u => u.side === 'foe' && u.hp > 0)) {
    if (foe.heals) {
      const wounded = state.units
        .filter(u => u.side === 'foe' && u.hp > 0 && u.hp < u.maxHp && dist(foe, u) <= foe.rng + foe.move)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (wounded) {
        foe.intent = { x: wounded.x, y: wounded.y, heal: true, label: 'MEND ' + wounded.name };
        continue;
      }
    }
    if (!heroes.length) { foe.intent = null; continue; }
    const scored = heroes.map(h => {
      const d = dist(foe, h);
      const reach = foe.move + foe.rng;
      let score = -d * 2 - h.hp * 0.4;
      if (d <= reach) score += 30;
      if (h.hp <= foe.dmg) score += 25; // smells a kill
      // Bonus if the reflection of that tile also catches a hero: foes love echoes.
      const rt = reflectTile(h.x, h.y, state.seam);
      if (rt && heroes.some(o => o !== h && o.x === rt.x && o.y === rt.y)) score += 12;
      return { h, score };
    }).sort((a, b) => b.score - a.score);
    const t = scored[0].h;
    foe.intent = { x: t.x, y: t.y, heal: false, label: 'STRIKE ' + t.name };
  }
}

// enemyDestination(state, foe): where the foe walks during its phase —
// the reachable tile that puts its telegraphed tile in range, preferring
// high ground and cover, avoiding glass and reflected danger.
export function enemyDestination(state, foe) {
  if (!foe.intent) return { x: foe.x, y: foe.y };
  const budget = foe.status.root ? 0 : Math.max(1, foe.move - (foe.status.slow ? 2 : 0));
  const reach = reachableTiles(state.tiles, foe, state.units, budget);
  const occupied = new Set(state.units.filter(u => u.hp > 0 && u !== foe).map(u => u.x + ',' + u.y));
  let best = { x: foe.x, y: foe.y }, bestScore = -Infinity;
  for (const k of reach.keys()) {
    const [x, y] = k.split(',').map(Number);
    if (occupied.has(k)) continue;
    const d = Math.abs(x - foe.intent.x) + Math.abs(y - foe.intent.y);
    let score = -d * 3;
    if (d <= foe.rng && d > 0) score += 40;
    if (state.tiles[y][x] === '^') score += 6;
    if (state.tiles[y][x] === 'g') score -= 10;
    if (d === 0) score -= 50; // never stand on the tile you are about to hit
    if (score > bestScore) { bestScore = score; best = { x, y }; }
  }
  return best;
}
