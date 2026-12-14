// main.js — MIRRORFALL game state, input, ability resolution and turn flow.
// The one rule lives in resolveStrike(): every attack lands on its target
// tile AND reflected across the mirror seam at 60%, friend or foe.

import { BOARD_W, BOARD_H, CLASSES, FOES, MISSIONS, ENDINGS, UNIVERSAL } from './data.js';
import { buildTerrain, seamForRound, reflectTile, reachableTiles, targetTiles, passable, dist, key } from './board.js';
import { forecastAttack, missReason } from './forecast.js';
import { planIntents, enemyDestination } from './ai.js';
import { draw, VIEW_W, VIEW_H, TILE, BOARD_X, BOARD_Y } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W; canvas.height = VIEW_H;
const statusEl = document.getElementById('status');

const HERO_NAMES = { duelist: 'Mira', arbalist: 'Bex', pyrebrand: 'Sola', warden: 'Odo', mistcaller: 'Wren', riftwalker: 'Ilya', cannoneer: 'Pell', thornwarden: 'Hazel' };

const state = {
  screen: 'campaign', tiles: buildTerrain(0), units: [], round: 1,
  seam: 5.5, seamNext: 4.5, phase: 'player', mission: null, missionIndex: 0,
  log: [], floaters: [], beams: [], buttons: [],
  completed: new Set(), shardsTotal: 0, shardsThisMission: 0, heroesFallen: 0,
  objectiveText: '', endTitle: '', endText: '', endWin: false, endButton: 'CONTINUE',
};
const ui = {
  screen: 'campaign', missionIndex: 0,
  squad: CLASSES.slice(0, 6).map(c => c.id),
  selectedId: null, mode: 'move', abilityIndex: 0,
  reachable: null, targets: null, hover: null, cursor: { x: 1, y: 4 }, forecast: null,
  abilitiesOf: (u) => abilitiesOf(u),
};
let nextId = 1;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const unitAt = (x, y) => state.units.find(u => u.hp > 0 && u.x === x && u.y === y) || null;
const heroes = () => state.units.filter(u => u.side === 'hero' && u.hp > 0);
const foes = () => state.units.filter(u => u.side === 'foe' && u.hp > 0);
const selected = () => state.units.find(u => u.id === ui.selectedId && u.hp > 0) || null;

function log(msg) {
  state.log.push(msg.length > 54 ? msg.slice(0, 53) + '…' : msg);
  if (state.log.length > 30) state.log.shift();
  if (statusEl) statusEl.textContent = msg;
}
function floater(x, y, str, color = '#fff', size = 17) {
  state.floaters.push({ x: BOARD_X + x * TILE + 32, y: BOARD_Y + y * TILE + 6, str, color, size, ttl: 1.4 });
}
function beam(a, b, color) {
  state.beams.push({ x1: BOARD_X + a.x * TILE + 32, y1: BOARD_Y + a.y * TILE + 32,
    x2: BOARD_X + b.x * TILE + 32, y2: BOARD_Y + b.y * TILE + 32, color, ttl: 0.55 });
}

function abilitiesOf(u) {
  const cls = CLASSES.find(c => c.id === u.classId);
  return [
    { name: 'Strike', kind: 'damage', rng: u.rng, dmg: u.dmg, desc: `Basic attack, range ${u.rng}, ${u.dmg} dmg + echo` },
    ...cls.abilities,
    ...UNIVERSAL,
  ];
}

function freeTileNear(x, y) {
  for (let r = 0; r < 6; r++)
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy;
      if (passable(state.tiles, nx, ny) && !unitAt(nx, ny) && state.tiles[ny][nx] !== '*') return { x: nx, y: ny };
    }
  return { x, y };
}

function makeHero(classId, x, y) {
  const c = CLASSES.find(k => k.id === classId);
  const p = freeTileNear(x, y);
  return { id: nextId++, side: 'hero', classId, name: HERO_NAMES[classId], short: c.name.toUpperCase(),
    className: c.name, shape: c.shape, color: c.color, blurb: c.blurb,
    x: p.x, y: p.y, hp: c.hp, maxHp: c.hp, move: c.move, rng: c.rng, dmg: c.dmg,
    ap: 2, shield: 0, status: {}, flash: 0, intent: null };
}
function makeFoe(kind, x, y) {
  const f = FOES[kind];
  const p = freeTileNear(x, y);
  return { id: nextId++, side: 'foe', kind, name: f.name, short: f.boss ? 'WARDEN' : f.name.split(' ').pop().toUpperCase(),
    className: f.name, shape: f.shape, color: f.color, blurb: '',
    x: p.x, y: p.y, hp: f.hp, maxHp: f.hp, move: f.move, rng: f.rng, dmg: f.dmg,
    ap: 0, shield: 0, status: {}, flash: 0, intent: null,
    fx: f.fx, push: f.push, heals: f.heals, shieldSelf: f.shieldSelf, splits: f.splits, boss: f.boss, hasSplit: false };
}

function objectiveText() {
  const m = state.mission;
  if (!m) return '';
  if (m.objective === 'shards') return `◆ Recover shards ${state.shardsThisMission}/3  •  foes ${foes().length}`;
  if (m.objective === 'survive') return `⛨ Survive round ${Math.min(state.round, m.rounds)}/${m.rounds}  •  foes ${foes().length}`;
  if (m.objective === 'boss') return `☠ Slay the Mirror Warden  •  foes ${foes().length}`;
  return `⚔ Rout all foes — ${foes().length} remain`;
}

function startMission(index) {
  state.missionIndex = index;
  state.mission = MISSIONS[index];
  state.tiles = buildTerrain(state.mission.layout);
  state.units = []; state.round = 1; state.phase = 'player';
  state.shardsThisMission = 0; state.log = []; state.floaters = []; state.beams = [];
  state.seam = seamForRound(1); state.seamNext = seamForRound(2);
  const heroSpots = [[1, 1], [1, 3], [1, 5], [1, 7], [2, 2], [2, 6]];
  ui.squad.forEach((id, i) => state.units.push(makeHero(id, heroSpots[i][0], heroSpots[i][1])));
  const foeSpots = [[10, 1], [10, 3], [10, 5], [10, 7], [9, 2], [9, 6], [11, 4], [9, 4]];
  state.mission.foes.forEach((kind, i) => state.units.push(makeFoe(kind, foeSpots[i][0], foeSpots[i][1])));
  ui.screen = 'battle';
  log(state.mission.intro);
  log('Red diamonds: foe telegraphs. Magenta: echo tiles.');
  beginPlayerPhase(true);
}

function beginPlayerPhase(first = false) {
  state.phase = 'player';
  state.seam = seamForRound(state.round);
  state.seamNext = seamForRound(state.round + 1);
  for (const u of state.units) {
    if (u.hp <= 0) continue;
    if (u.status.burn) damageUnit(u, 3, 'burn');
    if (u.side === 'hero') u.ap = 2;
    if (u.shieldSelf) u.shield = Math.max(u.shield, u.shieldSelf);
    if (u.boss) u.shield = Math.max(u.shield, 4);
  }
  const boss = foes().find(u => u.boss);
  if (boss && !first && state.round % 3 === 0) {
    const imp = makeFoe('imp', boss.x - 1, boss.y + 1);
    state.units.push(imp);
    log('The Warden sheds a Seam Imp from its reflection!');
  }
  planIntents(state);
  state.objectiveText = objectiveText();
  const firstHero = heroes().find(h => h.ap > 0);
  if (firstHero) selectUnit(firstHero);
  if (checkEnd()) return;
  if (!first) { sfx.turn(); log(`— Round ${state.round}: seam at column ${state.seam} —`); }
}

function selectUnit(u) {
  ui.selectedId = u.id;
  ui.mode = 'move'; ui.forecast = null; ui.targets = null;
  refreshReachable();
  sfx.select();
}
function refreshReachable() {
  const u = selected();
  if (!u || u.side !== 'hero' || u.ap <= 0 || u.status.root) { ui.reachable = new Map(); return; }
  const budget = Math.max(1, u.move - (u.status.slow ? 2 : 0));
  ui.reachable = reachableTiles(state.tiles, u, state.units, budget);
  for (const k of [...ui.reachable.keys()]) {
    const [x, y] = k.split(',').map(Number);
    if (unitAt(x, y) && !(x === u.x && y === u.y)) ui.reachable.delete(k);
  }
}

function damageUnit(u, amount, source = '') {
  if (u.hp <= 0 || amount <= 0) return;
  const absorbed = Math.min(u.shield || 0, amount);
  u.shield -= absorbed;
  const dealt = amount - absorbed;
  u.hp -= dealt;
  u.flash = 0.85;
  floater(u.x, u.y, absorbed && !dealt ? '⛨ BLOCKED' : `-${dealt}${absorbed ? ' ⛨' : ''}`,
    u.side === 'hero' ? '#fca5a5' : '#fde68a', dealt >= 8 ? 22 : 17);
  if (u.side === 'hero') sfx.hurt();
  if (u.splits && !u.hasSplit && u.hp > 0 && source !== 'burn') {
    u.hasSplit = true;
    const child = makeFoe('husk', u.x, u.y + 1);
    child.hp = 8; child.maxHp = 8;
    state.units.push(child);
    floater(u.x, u.y, 'SPLIT!', '#f472b6', 18);
    log(`${u.name} splits into a Shard Husk!`);
  }
  if (u.hp <= 0) {
    floater(u.x, u.y, '☠ DOWN', '#fff', 20);
    log(`${u.name} is down.`);
    if (u.side === 'hero') state.heroesFallen++;
  }
}

function pushUnit(u, fromX, fromY, tiles, pull = false) {
  if (!u || u.hp <= 0 || !tiles) return;
  let dx = Math.sign(u.x - fromX), dy = Math.sign(u.y - fromY);
  if (Math.abs(u.x - fromX) >= Math.abs(u.y - fromY)) dy = 0; else dx = 0;
  if (pull) { dx = -dx; dy = -dy; }
  if (!dx && !dy) dx = 1;
  for (let i = 0; i < tiles; i++) {
    const nx = u.x + dx, ny = u.y + dy;
    if (!passable(state.tiles, nx, ny) || unitAt(nx, ny)) {
      damageUnit(u, 2, 'slam');
      floater(u.x, u.y, 'SLAM -2', '#fbbf24', 15);
      break;
    }
    u.x = nx; u.y = ny;
    if (state.tiles[ny][nx] === 'g') { damageUnit(u, 2, 'glass'); floater(nx, ny, 'GLASS -2', '#f472b6', 14); }
    collectShard(u);
  }
}

function collectShard(u) {
  if (u.side !== 'hero' || state.tiles[u.y][u.x] !== '*') return;
  state.tiles[u.y][u.x] = '.';
  state.shardsThisMission++;
  floater(u.x, u.y, '◆ SHARD!', MAGENTA_FX, 20);
  log(`${u.name} recovers a mirror shard (${state.shardsThisMission}/3).`);
  sfx.shard();
  state.objectiveText = objectiveText();
}
const MAGENTA_FX = '#f0abfc';

// THE CORE: resolve a strike on tile (tx,ty) plus its reflection.
function resolveStrike(attacker, ability, tx, ty) {
  const fc = forecastAttack(state, attacker, ability, tx, ty);
  beam(attacker, { x: tx, y: ty }, attacker.side === 'hero' ? '#fbbf24' : '#f87171');
  const roll = Math.random() * 100;
  if (roll > fc.hit) {
    floater(tx, ty, 'MISS', '#e2e8f0', 19);
    log(`${attacker.name} ${missReason(fc)} (${fc.hit}%).`);
    sfx.miss();
    return false;
  }
  sfx.strike();
  const target = fc.target;
  if (target) {
    damageUnit(target, fc.dmg);
    if (ability.fx && target.hp > 0) { target.status[ability.fx] = 2; floater(target.x, target.y, ability.fx.toUpperCase(), '#fbbf24', 14); }
    if (ability.push) pushUnit(target, attacker.x, attacker.y, ability.push);
    if (ability.pull) pushUnit(target, attacker.x, attacker.y, ability.pull, true);
  } else floater(tx, ty, '✦', '#fbbf24', 18);
  if (ability.kind === 'aoe') {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const splash = unitAt(tx + dx, ty + dy);
      if (splash && splash !== attacker && splash !== target) damageUnit(splash, Math.ceil(fc.dmg / 2), 'splash');
    }
  }
  if (ability.glass && passable(state.tiles, tx, ty)) state.tiles[ty][tx] = 'g';
  // The echo lands, whoever stands there.
  if (fc.reflect) {
    beam({ x: tx, y: ty }, fc.reflect, MAGENTA_FX);
    const ru = unitAt(fc.reflect.x, fc.reflect.y);
    if (ru && ru !== target) {
      sfx.echo();
      floater(fc.reflect.x, fc.reflect.y, 'ECHO', MAGENTA_FX, 14);
      damageUnit(ru, fc.reflect.dmg, 'echo');
      log(`↪ Echo hits ${ru.name} for ${fc.reflect.dmg}${ru.side === attacker.side ? ' (friendly fire!)' : ''}.`);
    }
  }
  return true;
}

function spendAp(u) {
  u.ap = Math.max(0, u.ap - 1);
  ui.mode = 'move'; ui.targets = null; ui.forecast = null;
  state.objectiveText = objectiveText();
  if (checkEnd()) return;
  if (u.ap > 0) refreshReachable();
  else {
    const next = heroes().find(h => h.ap > 0);
    if (next) selectUnit(next); else refreshReachable();
  }
}

function useAbility(u, ability, tx, ty) {
  if (ability.kind === 'damage' || ability.kind === 'aoe' || ability.kind === 'shove') {
    resolveStrike(u, ability, tx, ty);
  } else if (ability.kind === 'heal') {
    const t = unitAt(tx, ty);
    if (t) { t.hp = Math.min(t.maxHp, t.hp + ability.heal); floater(tx, ty, `+${ability.heal}`, '#4ade80', 19); }
    const rt = reflectTile(tx, ty, state.seam);
    const ru = rt && unitAt(rt.x, rt.y);
    if (ru && ru !== t) { ru.hp = Math.min(ru.maxHp, ru.hp + Math.ceil(ability.heal * 0.6)); floater(rt.x, rt.y, 'ECHO +', MAGENTA_FX, 15); }
    beam(u, { x: tx, y: ty }, '#4ade80'); sfx.heal();
    log(`${u.name} mends ${t ? t.name : 'the air'} — the echo mends too.`);
  } else if (ability.kind === 'teleport') {
    beam(u, { x: tx, y: ty }, u.color);
    u.x = tx; u.y = ty; collectShard(u); sfx.echo();
    log(`${u.name} blinks through a crack in the seam.`);
  } else if (ability.kind === 'wall') {
    state.tiles[ty][tx] = '#'; sfx.move();
    log(`${u.name} grows a thornwall — fresh cover.`);
  }
  spendAp(u);
}

function useInstant(u, ability) {
  if (ability.kind === 'brace') {
    u.shield += ability.shield; floater(u.x, u.y, '⛨ BRACED', '#7dd3fc', 16);
    log(`${u.name} braces behind the seam-light.`);
    u.ap = 1; spendAp(u); return;
  }
  if (ability.kind === 'shield-allies') {
    for (const h of heroes()) if (dist(u, h) <= 1) { h.shield += ability.shield; floater(h.x, h.y, '⛨+' + ability.shield, '#7dd3fc', 15); }
    log(`${u.name}'s Bulwark shields the line.`);
  } else if (ability.kind === 'quake') {
    for (const f of foes()) if (dist(u, f) <= 1) { damageUnit(f, ability.dmg); pushUnit(f, u.x, u.y, ability.push); }
    const rt = reflectTile(u.x, u.y, state.seam);
    const ru = rt && unitAt(rt.x, rt.y);
    if (ru && ru !== u) { damageUnit(ru, Math.ceil(ability.dmg * 0.6), 'echo'); floater(rt.x, rt.y, 'ECHO QUAKE', MAGENTA_FX, 14); }
    sfx.strike(); log(`${u.name}'s Quake cracks both sides of the seam.`);
  } else if (ability.kind === 'swap-reflect') {
    const rt = reflectTile(u.x, u.y, state.seam);
    if (!rt || !passable(state.tiles, rt.x, rt.y)) { log('No reflection to step to.'); return; }
    const other = unitAt(rt.x, rt.y);
    beam(u, rt, MAGENTA_FX);
    if (other) { other.x = u.x; other.y = u.y; }
    u.x = rt.x; u.y = rt.y; collectShard(u); sfx.echo();
    log(`${u.name} swaps with ${other ? other.name : 'her reflection'}.`);
  }
  spendAp(u);
}

function armAbility(index) {
  const u = selected();
  if (!u || u.side !== 'hero' || u.ap <= 0 || state.phase !== 'player') return;
  const ability = abilitiesOf(u)[index];
  ui.abilityIndex = index;
  if (ability.rng === 0) { useInstant(u, ability); return; }
  ui.mode = 'target';
  const needsSight = ability.rng > 1 && ability.kind !== 'teleport';
  ui.targets = new Set(targetTiles(state.tiles, u.x, u.y, ability.rng, needsSight).map(t => key(t.x, t.y)));
  updateForecast();
  sfx.select();
}

function validTarget(u, ability, x, y) {
  if (!ui.targets?.has(key(x, y))) return false;
  const t = unitAt(x, y);
  if (ability.kind === 'heal') return t && t.side === 'hero';
  if (ability.kind === 'teleport' || ability.kind === 'wall') return !t && passable(state.tiles, x, y) && state.tiles[y][x] !== '*';
  if (ability.kind === 'shove') return t && t.side === 'foe';
  return true; // damage: any tile — aiming at empty ground to echo-hit is the whole game
}

function updateForecast() {
  const u = selected();
  if (!u || ui.mode !== 'target' || !ui.hover) { ui.forecast = null; return; }
  const ability = abilitiesOf(u)[ui.abilityIndex];
  if (ability.kind === 'heal' || ability.kind === 'teleport' || ability.kind === 'wall') { ui.forecast = null; return; }
  ui.forecast = forecastAttack(state, u, ability, ui.hover.x, ui.hover.y);
}

async function enemyPhase() {
  state.phase = 'enemy';
  ui.mode = 'move'; ui.targets = null; ui.forecast = null;
  log('— Foes strike their telegraphs —');
  await sleep(450);
  for (const foe of foes()) {
    if (foe.hp <= 0 || !foe.intent) continue;
    const dest = enemyDestination(state, foe);
    if (dest.x !== foe.x || dest.y !== foe.y) {
      beam(foe, dest, 'rgba(248,113,113,0.6)');
      foe.x = dest.x; foe.y = dest.y;
      if (state.tiles[dest.y][dest.x] === 'g') damageUnit(foe, 2, 'glass');
      await sleep(260);
    }
    if (foe.hp <= 0) continue;
    const { x: tx, y: ty, heal } = foe.intent;
    const d = Math.abs(foe.x - tx) + Math.abs(foe.y - ty);
    if (heal) {
      const t = unitAt(tx, ty);
      if (t && t.side === 'foe' && d <= foe.rng) {
        t.hp = Math.min(t.maxHp, t.hp + 7);
        floater(tx, ty, '+7 MEND', '#4ade80', 16); beam(foe, { x: tx, y: ty }, '#4ade80');
        log(`${foe.name} mends ${t.name}.`);
      } else log(`${foe.name}'s mend finds nobody — telegraph dodged.`);
    } else if (d > 0 && d <= foe.rng) {
      resolveStrike(foe, { dmg: foe.dmg, fx: foe.fx, push: foe.push, kind: 'damage' }, tx, ty);
    } else {
      floater(tx, ty, 'WHIFF', '#e2e8f0', 16);
      log(`${foe.name}'s telegraphed strike whiffs — out of range.`);
      sfx.miss();
    }
    state.objectiveText = objectiveText();
    if (checkEnd()) return;
    await sleep(420);
  }
  // Statuses tick down at round end.
  for (const u of state.units) for (const k of Object.keys(u.status)) if (--u.status[k] <= 0) delete u.status[k];
  if (state.mission.objective === 'survive' && state.round >= state.mission.rounds) return missionWon();
  state.round++;
  beginPlayerPhase();
}

function checkEnd() {
  if (ui.screen !== 'battle') return true;
  if (!heroes().length) { missionLost(); return true; }
  const m = state.mission;
  if (m.objective === 'shards' && state.shardsThisMission >= 3) { missionWon(); return true; }
  if (!foes().length) { missionWon(); return true; }
  return false;
}

function missionWon() {
  const firstClear = !state.completed.has(state.missionIndex);
  state.completed.add(state.missionIndex);
  if (firstClear) state.shardsTotal += state.shardsThisMission;
  ui.screen = 'end'; state.endWin = true; sfx.win();
  if (state.mission.objective === 'boss') {
    const idx = state.shardsTotal >= 8 && state.heroesFallen === 0 ? 2 : state.shardsTotal >= 5 ? 1 : 0;
    state.endTitle = ENDINGS[idx].title;
    state.endText = ENDINGS[idx].text;
    state.endButton = '↺  PLAY AGAIN';
  } else {
    state.endTitle = 'MISSION COMPLETE';
    state.endText = `${state.mission.name} is yours. The seam drifts on, and every strike still lands twice. Choose the next mission — or replay this one with a different squad of six.`;
    state.endButton = '→  CAMPAIGN MAP';
    if (state.missionIndex < MISSIONS.length - 1) ui.missionIndex = state.missionIndex + 1;
  }
  saveProgress();
}
function missionLost() {
  ui.screen = 'end'; state.endWin = false; sfx.lose();
  state.endTitle = 'THE SQUAD FALLS';
  state.endText = 'The last echo fades. But the seam remembers every attempt: reposition so reflections catch foes, shove attackers off their telegraphs, and never end a turn on a magenta tile.';
  state.endButton = '↺  TRY AGAIN';
}

function saveProgress() {
  try {
    localStorage.setItem('mirrorfall', JSON.stringify({
      completed: [...state.completed], shardsTotal: state.shardsTotal,
      heroesFallen: state.heroesFallen, squad: ui.squad,
    }));
  } catch { /* private mode */ }
}
function loadProgress() {
  try {
    const raw = localStorage.getItem('mirrorfall');
    if (!raw) return;
    const data = JSON.parse(raw);
    state.completed = new Set(data.completed || []);
    state.shardsTotal = data.shardsTotal || 0;
    state.heroesFallen = data.heroesFallen || 0;
    if (Array.isArray(data.squad) && data.squad.length === 6) ui.squad = data.squad;
  } catch { /* fresh start */ }
}

// ---- input ---------------------------------------------------------------
function canvasPos(evt) {
  const r = canvas.getBoundingClientRect();
  return { x: (evt.clientX - r.left) * VIEW_W / r.width, y: (evt.clientY - r.top) * VIEW_H / r.height };
}
function tileAtPos(p) {
  const x = Math.floor((p.x - BOARD_X) / TILE), y = Math.floor((p.y - BOARD_Y) / TILE);
  return x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H ? { x, y } : null;
}

function clickTile(x, y) {
  if (ui.screen !== 'battle' || state.phase !== 'player') return;
  const u = selected();
  const clicked = unitAt(x, y);
  if (ui.mode === 'target' && u) {
    const ability = abilitiesOf(u)[ui.abilityIndex];
    if (validTarget(u, ability, x, y)) { useAbility(u, ability, x, y); return; }
    if (clicked && clicked.side === 'hero') { selectUnit(clicked); return; }
    log('Out of range — red outlines show where it can land.');
    return;
  }
  if (clicked && clicked.side === 'hero') { selectUnit(clicked); return; }
  if (clicked && clicked.side === 'foe') { ui.selectedId = clicked.id; ui.mode = 'move'; ui.reachable = new Map(); return; }
  if (u && u.side === 'hero' && u.ap > 0 && ui.reachable?.has(key(x, y)) && !clicked) {
    beam(u, { x, y }, 'rgba(96,165,250,0.7)');
    u.x = x; u.y = y; sfx.move();
    if (state.tiles[y][x] === 'g') { damageUnit(u, 2, 'glass'); log(`${u.name} crosses broken glass (-2).`); }
    collectShard(u);
    spendAp(u);
  }
}

canvas.addEventListener('pointermove', (evt) => {
  const t = tileAtPos(canvasPos(evt));
  ui.hover = t;
  if (t) ui.cursor = t;
  updateForecast();
});
canvas.addEventListener('pointerdown', (evt) => {
  const p = canvasPos(evt);
  for (const b of state.buttons) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { handleButton(b); return; }
  }
  const t = tileAtPos(p);
  if (t) { ui.hover = t; ui.cursor = t; clickTile(t.x, t.y); }
});

function handleButton(b) {
  if (b.action === 'mission') { ui.missionIndex = b.index; sfx.select(); }
  else if (b.action === 'class') {
    const id = CLASSES[b.index].id;
    if (ui.squad.includes(id)) { if (ui.squad.length > 1) ui.squad = ui.squad.filter(s => s !== id); }
    else if (ui.squad.length < 6) ui.squad.push(id);
    else log('Squad is full — click a chosen class to bench it.');
    sfx.select();
  } else if (b.action === 'begin') {
    if (ui.squad.length !== 6) { log('Pick exactly 6 heroes first.'); return; }
    startMission(ui.missionIndex);
  } else if (b.action === 'ability') armAbility(b.index);
  else if (b.action === 'end-turn') enemyPhase();
  else if (b.action === 'end-continue') { ui.screen = 'campaign'; saveProgress(); }
}

window.addEventListener('keydown', (evt) => {
  const k = evt.key.toLowerCase();
  if (k === 'm') { setMuted(!isMuted()); log(isMuted() ? 'Sound off.' : 'Sound on.'); return; }
  if (ui.screen !== 'battle') return;
  if (k === 'tab') {
    evt.preventDefault();
    const ready = heroes().filter(h => h.ap > 0);
    if (ready.length) {
      const i = ready.findIndex(h => h.id === ui.selectedId);
      selectUnit(ready[(i + 1) % ready.length]);
    }
  } else if (k >= '1' && k <= '5') armAbility(Number(k) - 1);
  else if (k === 'e' && state.phase === 'player') enemyPhase();
  else if (k === 'escape') { ui.mode = 'move'; ui.targets = null; ui.forecast = null; refreshReachable(); }
  else if (k === 'enter') { ui.hover = { ...ui.cursor }; clickTile(ui.cursor.x, ui.cursor.y); }
  else {
    const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
    if (moves[k]) {
      evt.preventDefault();
      ui.cursor.x = Math.max(0, Math.min(BOARD_W - 1, ui.cursor.x + moves[k][0]));
      ui.cursor.y = Math.max(0, Math.min(BOARD_H - 1, ui.cursor.y + moves[k][1]));
      ui.hover = { ...ui.cursor };
      updateForecast();
    }
  }
});

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = VIEW_W * scale + 'px';
  canvas.style.height = VIEW_H * scale + 'px';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// ---- screenshot staging (?shot=cover|campaign|boss|ending) ----------------
// Real game states, arranged mid-battle so the cover shows the actual board,
// overlays, telegraphs and forecast a player sees.
function stageShot(name) {
  if (name === 'campaign') {
    ui.screen = 'campaign'; ui.missionIndex = 6;
    state.completed = new Set([0, 1, 2, 3, 4, 5]); state.shardsTotal = 6;
    return;
  }
  if (name === 'boss' || name === 'ending') {
    ui.squad = ['duelist', 'arbalist', 'pyrebrand', 'warden', 'cannoneer', 'thornwarden'];
    startMission(11);
    state.round = 4; state.seam = seamForRound(4); state.seamNext = seamForRound(5);
    const spots = [[3, 2], [2, 4], [4, 6], [5, 4], [2, 6], [4, 1]];
    heroes().forEach((h, i) => { h.x = spots[i][0]; h.y = spots[i][1]; });
    const boss = foes().find(f => f.boss);
    boss.x = 8; boss.y = 4; boss.hp = 38; boss.shield = 4;
    foes().filter(f => !f.boss).forEach((f, i) => { f.x = [9, 7, 10, 7][i]; f.y = [2, 6, 6, 1][i]; });
    planIntents(state);
    state.objectiveText = objectiveText();
    log('The Warden wears your reflection like armour.');
    const cannon = heroes().find(h => h.classId === 'cannoneer');
    selectUnit(cannon);
    armAbility(1); // Mortar
    ui.hover = { x: boss.x, y: boss.y }; ui.cursor = { ...ui.hover };
    updateForecast();
    if (name === 'ending') {
      state.shardsTotal = 9; state.heroesFallen = 0;
      state.completed = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
      missionWon();
    }
    return;
  }
  // cover: mission 7 mid-battle, Arbalist lining up a shot whose echo kills
  startMission(6);
  state.round = 3; state.seam = seamForRound(3); state.seamNext = seamForRound(4);
  const heroSpots = [[4, 2], [5, 3], [3, 6], [5, 5], [2, 4], [4, 7]];
  heroes().forEach((h, i) => { h.x = heroSpots[i][0]; h.y = heroSpots[i][1]; });
  heroes()[0].hp = 13; heroes()[3].shield = 6; heroes()[2].status.burn = 1;
  const foeSpots = [[8, 3], [3, 3], [9, 6], [8, 1], [10, 4], [7, 7]];
  foes().forEach((f, i) => { f.x = foeSpots[i][0]; f.y = foeSpots[i][1]; });
  foes()[1].hp = 3; // the echo will finish this one
  state.shardsThisMission = 1;
  planIntents(state);
  state.objectiveText = objectiveText();
  log('Bex lines up the Cantor — and its echo.');
  const arbalist = heroes().find(h => h.classId === 'arbalist');
  selectUnit(arbalist);
  armAbility(1); // Piercing Bolt
  ui.hover = { x: 8, y: 3 }; ui.cursor = { x: 8, y: 3 };
  updateForecast();
}

loadProgress();
const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const f of state.floaters) { f.y -= 34 * dt; f.ttl -= dt; }
  state.floaters = state.floaters.filter(f => f.ttl > 0);
  for (const b of state.beams) b.ttl -= dt;
  state.beams = state.beams.filter(b => b.ttl > 0);
  for (const u of state.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 2.2);
  draw(ctx, state, ui, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
