// forecast.js — hit math shared by the forecast panel and actual resolution,
// so the preview never lies: same numbers, same reasons, before and after.

import { hasCover, isHigh, reflectTile } from './board.js';

// forecastAttack(state, attacker, ability, tx, ty)
// Returns { hit, dmg, reasons[], reflect: {x,y,unit,dmg} | null, lethal }
export function forecastAttack(state, attacker, ability, tx, ty) {
  const target = state.units.find(u => u.hp > 0 && u.x === tx && u.y === ty) || null;
  const reasons = [];
  let hit = 85;
  reasons.push('base 85%');
  if (ability.pierce) reasons.push('piercing: cover ignored');
  else if (target && hasCover(state.tiles, tx, ty)) { hit -= 25; reasons.push('target in cover -25%'); }
  if (isHigh(state.tiles, attacker.x, attacker.y) && !isHigh(state.tiles, tx, ty)) {
    hit += 10; reasons.push('high ground +10%');
  }
  if (!isHigh(state.tiles, attacker.x, attacker.y) && isHigh(state.tiles, tx, ty)) {
    hit -= 10; reasons.push('shooting uphill -10%');
  }
  const d = Math.abs(tx - attacker.x) + Math.abs(ty - attacker.y);
  if (d >= 4) { hit -= 10; reasons.push('long shot -10%'); }
  hit = Math.max(35, Math.min(98, hit));

  let dmg = ability.dmg || 0;
  if (isHigh(state.tiles, attacker.x, attacker.y)) dmg += 1;
  if (target && target.status.marked) dmg += 2;

  // The echo: reflected tile takes 60% (rounded up), whoever stands there.
  const rt = reflectTile(tx, ty, state.seam);
  let reflect = null;
  if (rt && (rt.x !== tx || rt.y !== ty)) {
    const ru = state.units.find(u => u.hp > 0 && u.x === rt.x && u.y === rt.y) || null;
    reflect = { x: rt.x, y: rt.y, unit: ru, dmg: Math.max(1, Math.ceil(dmg * 0.6)) };
  }
  return {
    hit, dmg, reasons, reflect, target,
    lethal: !!(target && dmg >= target.hp + (target.shield || 0)),
    reflectLethal: !!(reflect?.unit && reflect.dmg >= reflect.unit.hp + (reflect.unit.shield || 0)),
  };
}

// Why a shot missed, in words the log and floating text can show.
export function missReason(forecast) {
  const bad = forecast.reasons.filter(r => r.includes('-'));
  return bad.length ? 'missed: ' + bad.join(', ') : 'missed: the seam shimmered';
}
