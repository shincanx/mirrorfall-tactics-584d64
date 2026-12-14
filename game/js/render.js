// render.js — all canvas drawing: board, terrain, unit silhouettes, overlays,
// telegraphs, forecast panel, turn order, campaign screen and endings.
// Layout is fixed at 1280x800 logical pixels; main.js scales to the window.

import { BOARD_W, BOARD_H, CLASSES, MISSIONS, STATUS_INFO } from './data.js';
import { key, reflectTile } from './board.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
export const TILE = 64;
export const BOARD_X = 24;
export const BOARD_Y = 104;
export const PANEL_X = 824;

const INK = '#eef2ff';
const DIM = '#9aa7c7';
const MAGENTA = '#f0abfc';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function panel(ctx, x, y, w, h, fill = 'rgba(18,24,48,0.92)', stroke = 'rgba(148,170,255,0.35)') {
  rr(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke();
}
function text(ctx, str, x, y, size = 15, color = INK, weight = 600, align = 'left') {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function wrap(ctx, str, x, y, maxW, size = 14, color = DIM, lh = 19) {
  ctx.font = `500 ${size}px "Segoe UI", system-ui, sans-serif`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + ' ' + w).width > maxW && line) {
      text(ctx, line, x, yy, size, color, 500); line = w; yy += lh;
    } else line = line ? line + ' ' + w : w;
  }
  if (line) text(ctx, line, x, yy, size, color, 500);
  return yy + lh;
}

function background(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, VIEW_W, VIEW_H);
  g.addColorStop(0, '#0b1026'); g.addColorStop(0.55, '#141b3d'); g.addColorStop(1, '#241436');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Drifting mirror shards in the backdrop.
  for (let i = 0; i < 26; i++) {
    const x = (i * 173 + Math.sin(t / 2400 + i) * 14) % VIEW_W;
    const y = (i * 97 + Math.cos(t / 3000 + i * 2) * 10) % VIEW_H;
    ctx.save(); ctx.translate(x, y); ctx.rotate(i * 0.7 + t / 9000);
    ctx.fillStyle = i % 3 ? 'rgba(148,197,255,0.10)' : 'rgba(240,171,252,0.13)';
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(5, 6); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

// Distinct silhouette per class / foe kind, drawn inside the unit token.
function drawShape(ctx, shape, cx, cy, s, color) {
  ctx.save(); ctx.translate(cx, cy);
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.lineCap = 'round';
  const P = (pts, close = true) => {
    ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x * s, y * s) : ctx.moveTo(x * s, y * s));
    if (close) ctx.closePath(); ctx.fill();
  };
  switch (shape) {
    case 'rapier': P([[-0.1, 0.55], [0.05, -0.1], [0.5, -0.6], [0.18, 0.05], [0.35, 0.55]]); break;
    case 'crossbow': ctx.beginPath(); ctx.moveTo(-0.55 * s, -0.25 * s); ctx.quadraticCurveTo(0, 0.15 * s, 0.55 * s, -0.25 * s); ctx.stroke();
      P([[-0.07, -0.5], [0.07, -0.5], [0.07, 0.55], [-0.07, 0.55]]); break;
    case 'flame': P([[0, -0.65], [0.3, -0.1], [0.45, 0.25], [0.2, 0.55], [-0.2, 0.55], [-0.45, 0.2], [-0.25, -0.15]]); break;
    case 'shield': P([[0, -0.6], [0.45, -0.4], [0.45, 0.1], [0, 0.62], [-0.45, 0.1], [-0.45, -0.4]]); break;
    case 'wave': ctx.beginPath(); ctx.arc(0, 0.05 * s, 0.42 * s, Math.PI * 0.9, Math.PI * 2.05); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0.35 * s, 0.3 * s, Math.PI * 1.05, Math.PI * 2.1); ctx.stroke(); break;
    case 'diamond': P([[0, -0.62], [0.42, 0], [0, 0.62], [-0.42, 0]]); break;
    case 'cannon': ctx.beginPath(); ctx.arc(-0.12 * s, 0.18 * s, 0.34 * s, 0, 7); ctx.fill();
      P([[0.05, -0.05], [0.62, -0.42], [0.72, -0.2], [0.2, 0.22]]); break;
    case 'thorn': P([[0, -0.65], [0.14, -0.1], [0.55, -0.3], [0.25, 0.12], [0.5, 0.5], [0.08, 0.3], [0, 0.62], [-0.1, 0.28], [-0.5, 0.5], [-0.25, 0.1], [-0.55, -0.3], [-0.14, -0.12]]); break;
    case 'husk': P([[-0.4, 0.55], [-0.45, -0.2], [-0.15, -0.55], [0.3, -0.4], [0.45, 0.1], [0.3, 0.55]]); break;
    case 'hound': P([[-0.6, 0.1], [-0.25, -0.35], [0.25, -0.3], [0.62, -0.05], [0.3, 0.15], [0.35, 0.55], [0.1, 0.55], [0, 0.2], [-0.3, 0.2], [-0.4, 0.55], [-0.6, 0.55]]); break;
    case 'imp': P([[0, -0.2], [0.55, -0.6], [0.3, 0], [0.45, 0.55], [0, 0.25], [-0.45, 0.55], [-0.3, 0], [-0.55, -0.6]]); break;
    case 'brute': case 'golem': P([[-0.5, 0.55], [-0.55, -0.3], [-0.25, -0.6], [0.3, -0.55], [0.55, -0.15], [0.45, 0.55]]); break;
    case 'hexer': P([[0, -0.68], [0.5, 0.25], [0.18, 0.25], [0.3, 0.6], [-0.3, 0.6], [-0.18, 0.25], [-0.5, 0.25]]); break;
    case 'knight': P([[0, -0.65], [0.4, -0.35], [0.35, 0.3], [0.55, 0.6], [-0.55, 0.6], [-0.35, 0.3], [-0.4, -0.35]]); break;
    case 'boss': P([[0, -0.72], [0.25, -0.3], [0.68, -0.45], [0.42, 0.05], [0.6, 0.6], [0, 0.32], [-0.6, 0.6], [-0.42, 0.05], [-0.68, -0.45], [-0.25, -0.3]]); break;
    default: ctx.beginPath(); ctx.arc(0, 0, 0.42 * s, 0, 7); ctx.fill();
  }
  ctx.restore();
}

function drawTerrain(ctx, state, t) {
  for (let y = 0; y < BOARD_H; y++) for (let x = 0; x < BOARD_W; x++) {
    const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
    const tile = state.tiles[y][x];
    const checker = (x + y) % 2 === 0;
    let fill = checker ? '#232c52' : '#1c2447';
    if (tile === '^') fill = checker ? '#3d4a7a' : '#35426e';
    if (tile === 'g') fill = '#3a2140';
    ctx.fillStyle = fill;
    rr(ctx, px + 1, py + 1, TILE - 2, TILE - 2, 7); ctx.fill();
    if (tile === '^') { // high ground chevrons
      ctx.strokeStyle = 'rgba(186,230,253,0.75)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (const dy of [22, 36]) {
        ctx.beginPath(); ctx.moveTo(px + 18, py + dy); ctx.lineTo(px + 32, py + dy - 10); ctx.lineTo(px + 46, py + dy); ctx.stroke();
      }
      text(ctx, 'HIGH', px + 32, py + 54, 9, 'rgba(186,230,253,0.8)', 700, 'center');
    }
    if (tile === 'g') { // glass hazard shards
      ctx.fillStyle = 'rgba(244,114,182,0.8)';
      for (const [ox, oy, s] of [[18, 40, 13], [34, 26, 17], [46, 44, 11]]) {
        ctx.beginPath(); ctx.moveTo(px + ox, py + oy - s); ctx.lineTo(px + ox + 6, py + oy); ctx.lineTo(px + ox - 6, py + oy); ctx.closePath(); ctx.fill();
      }
    }
    if (tile === '#') { // cover wall
      const g = ctx.createLinearGradient(px, py, px, py + TILE);
      g.addColorStop(0, '#8a6a45'); g.addColorStop(1, '#5d452b');
      ctx.fillStyle = g; rr(ctx, px + 5, py + 10, TILE - 10, TILE - 16, 6); ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,170,0.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px + 8, py + 28); ctx.lineTo(px + TILE - 8, py + 28);
      ctx.moveTo(px + 8, py + 44); ctx.lineTo(px + TILE - 8, py + 44); ctx.stroke();
      text(ctx, 'COVER', px + 32, py + 18, 9, '#ffe2b0', 800, 'center');
    }
    if (tile === 'P') { // mirror pillar
      const g = ctx.createLinearGradient(px, py, px + TILE, py + TILE);
      g.addColorStop(0, '#a5f3fc'); g.addColorStop(0.5, '#e0e7ff'); g.addColorStop(1, '#f0abfc');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(px + 32, py + 6); ctx.lineTo(px + 43, py + 32); ctx.lineTo(px + 32, py + 58); ctx.lineTo(px + 21, py + 32); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2; ctx.stroke();
    }
    if (tile === '*') { // mirror shard objective
      const bob = Math.sin(t / 350 + x) * 3;
      ctx.save(); ctx.shadowColor = MAGENTA; ctx.shadowBlur = 16;
      ctx.fillStyle = '#e879f9';
      ctx.beginPath(); ctx.moveTo(px + 32, py + 16 + bob); ctx.lineTo(px + 41, py + 34 + bob);
      ctx.lineTo(px + 32, py + 50 + bob); ctx.lineTo(px + 23, py + 34 + bob); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  // The mirror seam itself: a glowing vertical fault line.
  const sx = BOARD_X + state.seam * TILE;
  ctx.save();
  ctx.shadowColor = MAGENTA; ctx.shadowBlur = 18;
  const g = ctx.createLinearGradient(0, BOARD_Y, 0, BOARD_Y + BOARD_H * TILE);
  g.addColorStop(0, 'rgba(240,171,252,0.15)'); g.addColorStop(0.5, '#f0abfc'); g.addColorStop(1, 'rgba(240,171,252,0.15)');
  ctx.fillStyle = g; ctx.fillRect(sx - 2.5, BOARD_Y - 6, 5, BOARD_H * TILE + 12);
  ctx.restore();
  text(ctx, 'MIRROR SEAM', sx, BOARD_Y - 16, 11, MAGENTA, 800, 'center');
}

function drawOverlays(ctx, state, ui, t) {
  const pulse = 0.55 + Math.sin(t / 260) * 0.2;
  if (ui.reachable && ui.mode === 'move') {
    for (const k of ui.reachable.keys()) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = 'rgba(96,165,250,0.30)';
      rr(ctx, BOARD_X + x * TILE + 4, BOARD_Y + y * TILE + 4, TILE - 8, TILE - 8, 9); ctx.fill();
      ctx.fillStyle = 'rgba(191,219,254,0.9)';
      ctx.beginPath(); ctx.arc(BOARD_X + x * TILE + 32, BOARD_Y + y * TILE + 32, 4, 0, 7); ctx.fill();
    }
  }
  if (ui.targets && ui.mode === 'target') {
    for (const k of ui.targets) {
      const [x, y] = k.split(',').map(Number);
      ctx.strokeStyle = `rgba(248,113,113,${pulse * 0.75})`; ctx.lineWidth = 2;
      rr(ctx, BOARD_X + x * TILE + 3, BOARD_Y + y * TILE + 3, TILE - 6, TILE - 6, 9); ctx.stroke();
    }
  }
  // Enemy telegraphs: dashed line foe -> target tile, red diamond, echo ghost.
  for (const foe of state.units.filter(u => u.side === 'foe' && u.hp > 0 && u.intent)) {
    const fx = BOARD_X + foe.x * TILE + 32, fy = BOARD_Y + foe.y * TILE + 32;
    const tx = BOARD_X + foe.intent.x * TILE + 32, ty = BOARD_Y + foe.intent.y * TILE + 32;
    ctx.strokeStyle = foe.intent.heal ? 'rgba(74,222,128,0.55)' : 'rgba(248,113,113,0.55)';
    ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
    ctx.save(); ctx.translate(tx, ty); ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = foe.intent.heal ? '#4ade80' : '#f87171'; ctx.lineWidth = 3;
    const s = 13 + Math.sin(t / 220) * 2;
    ctx.strokeRect(-s / 2, -s / 2, s, s); ctx.restore();
    const rt = reflectTile(foe.intent.x, foe.intent.y, state.seam);
    if (rt && !foe.intent.heal) {
      ctx.strokeStyle = 'rgba(240,171,252,0.65)'; ctx.lineWidth = 2; ctx.setLineDash([4, 5]);
      rr(ctx, BOARD_X + rt.x * TILE + 6, BOARD_Y + rt.y * TILE + 6, TILE - 12, TILE - 12, 8); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  // Hovered target + its reflection, big and unmistakable.
  if (ui.hover && ui.mode === 'target') {
    const { x, y } = ui.hover;
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 4;
    rr(ctx, BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4, 10); ctx.stroke();
    const rt = reflectTile(x, y, state.seam);
    if (rt && (rt.x !== x)) {
      ctx.strokeStyle = MAGENTA; ctx.lineWidth = 4; ctx.setLineDash([8, 5]);
      rr(ctx, BOARD_X + rt.x * TILE + 2, BOARD_Y + rt.y * TILE + 2, TILE - 4, TILE - 4, 10); ctx.stroke();
      ctx.setLineDash([]);
      text(ctx, 'ECHO 60%', BOARD_X + rt.x * TILE + 32, BOARD_Y + rt.y * TILE + TILE + 10, 11, MAGENTA, 800, 'center');
      ctx.strokeStyle = 'rgba(240,171,252,0.7)'; ctx.lineWidth = 2; ctx.setLineDash([3, 6]);
      ctx.beginPath();
      ctx.moveTo(BOARD_X + x * TILE + 32, BOARD_Y + y * TILE + 32);
      ctx.lineTo(BOARD_X + rt.x * TILE + 32, BOARD_Y + rt.y * TILE + 32);
      ctx.stroke(); ctx.setLineDash([]);
    }
  }
  if (ui.cursor) {
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
    rr(ctx, BOARD_X + ui.cursor.x * TILE + 1, BOARD_Y + ui.cursor.y * TILE + 1, TILE - 2, TILE - 2, 10); ctx.stroke();
  }
}

function drawUnits(ctx, state, ui, t) {
  const sorted = [...state.units].filter(u => u.hp > 0).sort((a, b) => a.y - b.y);
  for (const u of sorted) {
    const cx = BOARD_X + u.x * TILE + 32, cy = BOARD_Y + u.y * TILE + 34;
    const hero = u.side === 'hero';
    const spent = hero && u.ap <= 0 && state.phase === 'player';
    ctx.save();
    if (spent) ctx.globalAlpha = 0.45;
    // Shadow + token
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(cx, cy + 22, 22, 7, 0, 0, 7); ctx.fill();
    const g = ctx.createRadialGradient(cx - 8, cy - 12, 4, cx, cy, 27);
    g.addColorStop(0, hero ? '#2e3a6e' : '#4a2438');
    g.addColorStop(1, hero ? '#18204a' : '#2b1220');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, u.boss ? 29 : 25, 0, 7); ctx.fill();
    ctx.lineWidth = ui.selectedId === u.id ? 4 : 2.5;
    ctx.strokeStyle = ui.selectedId === u.id ? '#fbbf24' : u.color;
    ctx.stroke();
    if (u.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${u.flash})`; ctx.beginPath(); ctx.arc(cx, cy, 25, 0, 7); ctx.fill(); }
    drawShape(ctx, u.shape, cx, cy - 1, u.boss ? 34 : 28, u.color);
    // Name tag
    text(ctx, u.short, cx, cy - 33, 10.5, hero ? '#dbeafe' : '#fecdd3', 800, 'center');
    // HP bar + shield
    const bw = 46, frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; rr(ctx, cx - bw / 2, cy + 24, bw, 7, 3); ctx.fill();
    ctx.fillStyle = frac > 0.5 ? '#4ade80' : frac > 0.25 ? '#fbbf24' : '#f87171';
    if (frac > 0) { rr(ctx, cx - bw / 2, cy + 24, bw * frac, 7, 3); ctx.fill(); }
    text(ctx, `${u.hp}`, cx, cy + 27.5, 9, '#0b1026', 900, 'center');
    if (u.shield > 0) text(ctx, '⛨' + u.shield, cx + 26, cy + 14, 11, '#7dd3fc', 800, 'left');
    // AP pips for heroes
    if (hero) for (let i = 0; i < 2; i++) {
      ctx.fillStyle = i < u.ap ? '#fbbf24' : 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(cx - 8 + i * 16, cy + 38, 4, 0, 7); ctx.fill();
    }
    // Status tags
    const tags = Object.keys(u.status).filter(k => u.status[k]);
    tags.forEach((k, i) => text(ctx, STATUS_INFO[k].label, cx - 24, cy - 18 + i * 12, 8.5, STATUS_INFO[k].color, 800, 'left'));
    ctx.restore();
  }
  // Floating combat text + beams
  for (const b of state.beams) {
    ctx.strokeStyle = b.color; ctx.lineWidth = 3.5; ctx.globalAlpha = Math.max(0, b.ttl);
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke(); ctx.globalAlpha = 1;
  }
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.min(1, f.ttl);
    text(ctx, f.str, f.x, f.y, f.size || 17, f.color, 900, 'center');
    ctx.globalAlpha = 1;
  }
}

function drawTopBar(ctx, state) {
  panel(ctx, 16, 12, VIEW_W - 32, 66);
  text(ctx, 'MIRRORFALL', 36, 36, 30, MAGENTA, 900);
  text(ctx, 'every strike lands twice', 36, 62, 13, DIM, 600);
  const m = state.mission;
  text(ctx, m ? m.name : '', 330, 34, 19, INK, 800);
  text(ctx, m ? m.act : '', 330, 58, 13, DIM, 600);
  const obj = state.objectiveText || '';
  text(ctx, obj, 700, 34, 15, '#fbbf24', 800);
  text(ctx, `Round ${state.round}   •   Seam shifts ${state.seamNext > state.seam ? '→' : state.seamNext < state.seam ? '←' : '·'} next round   •   Shards ◆ ${state.shardsTotal}`, 700, 58, 13, DIM, 600);
  const phase = state.phase === 'player' ? 'YOUR TURN' : state.phase === 'enemy' ? 'FOE TURN' : '';
  if (phase) text(ctx, phase, VIEW_W - 40, 45, 17, state.phase === 'player' ? '#4ade80' : '#f87171', 900, 'right');
}

function drawSidePanel(ctx, state, ui) {
  const x = PANEL_X, w = VIEW_W - PANEL_X - 16;
  panel(ctx, x, BOARD_Y, w, BOARD_H * TILE);
  let y = BOARD_Y + 24;
  // Turn order chips
  text(ctx, 'TURN ORDER', x + 16, y, 12, DIM, 800); y += 26;
  const order = [...state.units].filter(u => u.hp > 0)
    .sort((a, b) => (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1));
  order.forEach((u, i) => {
    const cx = x + 24 + (i % 10) * 41, cy = y + Math.floor(i / 10) * 44;
    ctx.save();
    if (u.side === 'hero' && u.ap <= 0) ctx.globalAlpha = 0.35;
    ctx.fillStyle = u.side === 'hero' ? '#24305f' : '#452036';
    ctx.beginPath(); ctx.arc(cx, cy, 17, 0, 7); ctx.fill();
    ctx.strokeStyle = ui.selectedId === u.id ? '#fbbf24' : u.color; ctx.lineWidth = ui.selectedId === u.id ? 3.5 : 2; ctx.stroke();
    drawShape(ctx, u.shape, cx, cy, 17, u.color);
    ctx.restore();
  });
  y += order.length > 10 ? 92 : 48;
  // Selected unit card
  const sel = state.units.find(u => u.id === ui.selectedId && u.hp > 0);
  if (sel) {
    text(ctx, `${sel.name}  —  ${sel.className || 'foe'}`, x + 16, y, 18, sel.color, 900); y += 24;
    text(ctx, `HP ${sel.hp}/${sel.maxHp}${sel.shield ? '  ⛨' + sel.shield : ''}   Move ${sel.move}   Range ${sel.rng}   Damage ${sel.dmg}   AP ${sel.ap ?? '-'}`, x + 16, y, 14, INK, 600); y += 20;
    if (sel.blurb) y = wrap(ctx, sel.blurb, x + 16, y, w - 32, 13, DIM, 17) + 2;
    if (sel.intent) { text(ctx, '⚠ ' + sel.intent.label, x + 16, y, 14, '#f87171', 800); y += 22; }
  } else {
    text(ctx, 'Select a hero', x + 16, y, 17, INK, 800); y += 24;
    y = wrap(ctx, 'Blue tiles = move. Red outlines = ability range. The magenta dashed tile is where the echo lands.', x + 16, y, w - 32, 13, DIM, 17) + 2;
  }
  // Ability buttons
  if (sel && sel.side === 'hero' && state.phase === 'player') {
    const abilities = ui.abilitiesOf(sel);
    abilities.forEach((ab, i) => {
      const by = y + i * 40;
      const active = ui.mode === 'target' && ui.abilityIndex === i;
      const disabled = sel.ap <= 0;
      rr(ctx, x + 14, by, w - 28, 36, 10);
      ctx.fillStyle = active ? '#7c3aed' : disabled ? 'rgba(40,48,84,0.5)' : '#26315f'; ctx.fill();
      ctx.strokeStyle = active ? MAGENTA : 'rgba(148,170,255,0.4)'; ctx.lineWidth = active ? 2.5 : 1.2; ctx.stroke();
      text(ctx, `${i + 1}  ${ab.name}`, x + 26, by + 12, 14.5, disabled ? DIM : INK, 800);
      text(ctx, ab.desc, x + 26, by + 27, 11, disabled ? DIM : '#c7d2fe', 500);
      state.buttons.push({ x: x + 14, y: by, w: w - 28, h: 36, action: 'ability', index: i });
    });
    y += abilities.length * 40 + 6;
  }
  // Forecast panel
  const fc = ui.forecast;
  panel(ctx, x + 14, y, w - 28, 104, fc ? 'rgba(66,32,86,0.95)' : 'rgba(24,30,58,0.9)', fc ? MAGENTA : 'rgba(148,170,255,0.3)');
  text(ctx, 'FORECAST — before you commit', x + 28, y + 18, 12, fc ? MAGENTA : DIM, 800);
  if (fc && sel) {
    const tgt = fc.target ? (fc.target.side === 'foe' ? fc.target.short : fc.target.name) : 'empty tile';
    text(ctx, `${sel.name} → ${tgt}:  ${fc.hit}% hit  •  ${fc.dmg} dmg${fc.lethal ? '  ☠ LETHAL' : ''}`,
      x + 28, y + 40, 15.5, INK, 800);
    if (fc.reflect) {
      const rn = fc.reflect.unit ? fc.reflect.unit.name + (fc.reflect.unit.side === 'hero' ? ' (ALLY!)' : '') : 'empty tile';
      text(ctx, `↪ echo → ${rn}: ${fc.reflect.dmg} damage${fc.reflectLethal ? '  ☠ LETHAL' : ''}`,
        x + 28, y + 60, 14.5, fc.reflect.unit?.side === 'hero' ? '#f87171' : MAGENTA, 800);
    }
    wrap(ctx, 'Why: ' + fc.reasons.join('  •  '), x + 28, y + 80, w - 56, 12.5, DIM, 16);
  } else {
    wrap(ctx, 'Hover a target in range: hit %, damage, the reflected echo, and exactly why a shot might miss — cover, high ground, long shot.', x + 28, y + 44, w - 56, 13, DIM, 18);
  }
  y += 112;
  // End turn button
  const ey = BOARD_Y + BOARD_H * TILE - 56;
  rr(ctx, x + 14, ey, w - 28, 44, 11);
  ctx.fillStyle = state.phase === 'player' ? '#b45309' : 'rgba(40,48,84,0.6)'; ctx.fill();
  ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, state.phase === 'player' ? 'END TURN  (E)  —  foes strike their telegraphs' : 'FOES ARE MOVING…',
    x + w / 2, ey + 22, 15, '#fff7ed', 900, 'center');
  if (state.phase === 'player') state.buttons.push({ x: x + 14, y: ey, w: w - 28, h: 44, action: 'end-turn' });
}

function drawCampaign(ctx, state, ui) {
  text(ctx, 'MIRRORFALL', VIEW_W / 2, 58, 54, MAGENTA, 900, 'center');
  text(ctx, 'every strike lands twice — once where you aim, once reflected across the shifting seam',
    VIEW_W / 2, 96, 17, INK, 600, 'center');
  text(ctx, '12 missions  •  8 classes  •  18 abilities  •  14 foe kinds  •  telegraphed attacks  •  forecast  •  Mirror Warden boss  •  3 endings',
    VIEW_W / 2, 122, 14, '#fbbf24', 700, 'center');
  // Mission cards 4x3
  MISSIONS.forEach((m, i) => {
    const cx = 36 + (i % 4) * 304, cy = 146 + Math.floor(i / 4) * 108;
    const chosen = ui.missionIndex === i;
    const done = state.completed.has(i);
    panel(ctx, cx, cy, 288, 96, chosen ? 'rgba(76,40,110,0.95)' : 'rgba(18,24,48,0.92)', chosen ? MAGENTA : 'rgba(148,170,255,0.3)');
    text(ctx, (done ? '✓ ' : '') + m.name, cx + 14, cy + 20, 15, chosen ? '#fff' : INK, 800);
    text(ctx, m.act, cx + 14, cy + 40, 11.5, DIM, 600);
    const obj = { rout: 'Rout all foes', shards: 'Recover 3 shards', survive: `Survive ${m.rounds} rounds`, boss: 'Slay the Warden' }[m.objective];
    text(ctx, `${obj}  •  ${m.foes.length} foes`, cx + 14, cy + 58, 12.5, '#fbbf24', 700);
    wrap(ctx, m.intro, cx + 14, cy + 76, 260, 11, DIM, 13);
    state.buttons.push({ x: cx, y: cy, w: 288, h: 96, action: 'mission', index: i });
  });
  // Roster: pick 6 of 8
  text(ctx, `YOUR SQUAD — click to swap (${ui.squad.length}/6 chosen)`, 36, 492, 15, INK, 800);
  CLASSES.forEach((c, i) => {
    const cx = 36 + i * 152, cy = 512;
    const inSquad = ui.squad.includes(c.id);
    panel(ctx, cx, cy, 140, 150, inSquad ? 'rgba(36,48,95,0.97)' : 'rgba(18,24,48,0.75)', inSquad ? c.color : 'rgba(148,170,255,0.25)');
    ctx.save(); if (!inSquad) ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#18204a'; ctx.beginPath(); ctx.arc(cx + 70, cy + 38, 26, 0, 7); ctx.fill();
    ctx.strokeStyle = c.color; ctx.lineWidth = 2.5; ctx.stroke();
    drawShape(ctx, c.shape, cx + 70, cy + 37, 30, c.color);
    text(ctx, c.name, cx + 70, cy + 78, 14, c.color, 900, 'center');
    text(ctx, `HP${c.hp} MV${c.move} R${c.rng} D${c.dmg}`, cx + 70, cy + 96, 11, DIM, 700, 'center');
    text(ctx, c.abilities[0].name, cx + 70, cy + 114, 11, INK, 600, 'center');
    text(ctx, c.abilities[1].name, cx + 70, cy + 130, 11, INK, 600, 'center');
    ctx.restore();
    state.buttons.push({ x: cx, y: cy, w: 140, h: 150, action: 'class', index: i });
  });
  const by = 686;
  rr(ctx, VIEW_W / 2 - 220, by, 440, 54, 13);
  ctx.fillStyle = '#7c3aed'; ctx.fill(); ctx.strokeStyle = MAGENTA; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, `▶  BEGIN: ${MISSIONS[ui.missionIndex].name}`, VIEW_W / 2, by + 27, 19, '#fff', 900, 'center');
  state.buttons.push({ x: VIEW_W / 2 - 220, y: by, w: 440, h: 54, action: 'begin' });
  text(ctx, 'Click hero → blue tile moves • keys 1-5 abilities • red diamond = foe telegraph • magenta dashed = your echo • E end turn • M mute',
    VIEW_W / 2, 766, 13, DIM, 600, 'center');
}

function drawEnd(ctx, state, ui) {
  ctx.fillStyle = 'rgba(6,8,20,0.72)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 380, 170, 760, 420, 'rgba(20,26,56,0.98)', MAGENTA);
  text(ctx, state.endTitle, VIEW_W / 2, 240, 38, state.endWin ? '#4ade80' : '#f87171', 900, 'center');
  wrap(ctx, state.endText, VIEW_W / 2 - 320, 300, 640, 17, INK, 25);
  text(ctx, `Shards recovered ◆ ${state.shardsTotal}    •    Heroes fallen ${state.heroesFallen}    •    Missions cleared ${state.completed.size}/12`,
    VIEW_W / 2, 452, 16, '#fbbf24', 800, 'center');
  const by = 492;
  rr(ctx, VIEW_W / 2 - 180, by, 360, 50, 12);
  ctx.fillStyle = '#7c3aed'; ctx.fill(); ctx.strokeStyle = MAGENTA; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, state.endButton, VIEW_W / 2, by + 25, 18, '#fff', 900, 'center');
  state.buttons.push({ x: VIEW_W / 2 - 180, y: by, w: 360, h: 50, action: 'end-continue' });
}

export function draw(ctx, state, ui, t) {
  state.buttons = [];
  background(ctx, t);
  if (ui.screen === 'campaign') { drawCampaign(ctx, state, ui); return; }
  drawTopBar(ctx, state);
  drawTerrain(ctx, state, t);
  drawOverlays(ctx, state, ui, t);
  drawUnits(ctx, state, ui, t);
  drawSidePanel(ctx, state, ui);
  panel(ctx, BOARD_X, BOARD_Y + BOARD_H * TILE + 12, BOARD_W * TILE, 52, 'rgba(18,24,48,0.92)');
  text(ctx, 'LOG', BOARD_X + 14, BOARD_Y + BOARD_H * TILE + 38, 11, DIM, 800);
  state.log.slice(-2).forEach((line, i) =>
    text(ctx, line, BOARD_X + 52, BOARD_Y + BOARD_H * TILE + 27 + i * 20, 13, '#c7d2fe', 500));
  text(ctx, 'Tab hero • 1-5 ability • E end turn • Esc cancel • M mute',
    PANEL_X + 16, BOARD_Y + BOARD_H * TILE + 38, 13, DIM, 600);
  if (ui.screen === 'end') drawEnd(ctx, state, ui);
}
