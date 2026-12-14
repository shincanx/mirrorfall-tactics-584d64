// board.js — terrain, the shifting mirror seam, pathing and line of sight.
// Terrain codes: '.' floor  '^' high ground  '#' cover wall (impassable, grants cover)
// 'P' mirror pillar (impassable, blocks sight)  'g' glass hazard  '*' mirror shard

import { BOARD_W, BOARD_H } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// The seam sits between columns and drifts one column each round, then back.
// seamForRound returns its x in tile units (5.5 = between columns 5 and 6).
export function seamForRound(round) {
  const cycle = [5.5, 4.5, 5.5, 6.5];
  return cycle[(round - 1) % cycle.length];
}

// Where a strike on (x, y) echoes to, reflected across the seam.
export function reflectTile(x, y, seam) {
  const rx = Math.round(2 * seam - x);
  return inBoard(rx, y) ? { x: rx, y } : null;
}

// Twelve hand-shaped terrain patterns, one per mission, mirrored variants included.
const PATTERNS = [
  ['............', '..#......#..', '....^^......', '.P...gg...P.', '....#..#....', '......^^....', '..#......#..', '....g..g....', '............'],
  ['............', '.gg....#....', '....P....^^.', '..#....gg...', '.....##.....', '.^^....P....', '...gg....#..', '....#.......', '............'],
  ['....*.......', '..#....P....', '.....^^..*..', '.P...##.....', '....g..g....', '.....##...P.', '..*...^^....', '....P....#..', '............'],
  ['............', '....####....', '..P......P..', '....^^^^....', '.#..gggg..#.', '....^^^^....', '..P......P..', '....####....', '............'],
  ['..#......#..', '....P..P....', '.^^..##..^^.', '....g..g....', '#....^^....#', '....g..g....', '.^^..##..^^.', '....P..P....', '..#......#..'],
  ['............', '.P..#..#..P.', '....^^^^....', '..#......#..', '....P..P....', '..#......#..', '....^^^^....', '.P..#..#..P.', '............'],
  ['..*.........', '....##..P...', '.^^....gg...', '....P....*..', '..g..##.....', '.....^^..P..', '...gg.......', '.P....##....', '........*...'],
  ['............', '...#....#...', '.P...^^...P.', '....gggg....', '..#..##..#..', '....gggg....', '.P...^^...P.', '...#....#...', '............'],
  ['.g..#..#..g.', '....P..P....', '..^^....^^..', '#....gg....#', '....####....', '#....gg....#', '..^^....^^..', '....P..P....', '.g..#..#..g.'],
  ['............', '..P..##..P..', '....g..g....', '.#..^^^^..#.', '....P..P....', '.#..^^^^..#.', '....g..g....', '..P..##..P..', '............'],
  ['*...........', '..#..P......', '....^^..#...', '.P....gg..*.', '....####....', '.*..gg....P.', '...#..^^....', '......P..#..', '...........*'],
  ['............', '.P..#..#..P.', '....^^^^....', '..#..gg..#..', '....P..P....', '..#..gg..#..', '....^^^^....', '.P..#..#..P.', '............'],
];

export function buildTerrain(layoutIndex) {
  const rows = PATTERNS[layoutIndex % PATTERNS.length];
  const tiles = [];
  for (let y = 0; y < BOARD_H; y++) {
    tiles.push([]);
    for (let x = 0; x < BOARD_W; x++) tiles[y].push(rows[y][x]);
  }
  return tiles;
}

export const terrainAt = (tiles, x, y) => (inBoard(x, y) ? tiles[y][x] : '#');
export const passable = (tiles, x, y) => inBoard(x, y) && tiles[y][x] !== '#' && tiles[y][x] !== 'P';
export const isHigh = (tiles, x, y) => terrainAt(tiles, x, y) === '^';
export const isGlass = (tiles, x, y) => terrainAt(tiles, x, y) === 'g';

// Standing next to a cover wall or pillar means cover: -25% to be hit.
export function hasCover(tiles, x, y) {
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
    const t = terrainAt(tiles, x + dx, y + dy);
    return t === '#' || t === 'P';
  });
}

// Bresenham sight line; pillars block, cover walls block only beyond adjacency.
export function lineOfSight(tiles, a, b) {
  let x = a.x, y = a.y;
  const dx = Math.abs(b.x - x), dy = Math.abs(b.y - y);
  const sx = x < b.x ? 1 : -1, sy = y < b.y ? 1 : -1;
  let err = dx - dy, guard = 0;
  while ((x !== b.x || y !== b.y) && guard++ < 40) {
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if (x === b.x && y === b.y) break;
    if (terrainAt(tiles, x, y) === 'P') return false;
  }
  return true;
}

// Dijkstra over the grid: glass and high ground cost 2, units block passage
// (allies may be passed through, foes may not). Returns Map key -> {cost, from}.
export function reachableTiles(tiles, unit, units, budget) {
  const occupied = new Map(units.filter(u => u.hp > 0).map(u => [key(u.x, u.y), u]));
  const seen = new Map([[key(unit.x, unit.y), { cost: 0, from: null }]]);
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!passable(tiles, nx, ny)) continue;
      const occ = occupied.get(key(nx, ny));
      if (occ && occ.side !== unit.side) continue;
      const step = isGlass(tiles, nx, ny) || isHigh(tiles, nx, ny) ? 2 : 1;
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (!seen.has(k) || seen.get(k).cost > cost) {
        seen.set(k, { cost, from: key(cur.x, cur.y) });
        queue.push({ x: nx, y: ny, cost });
      }
    }
  }
  return seen;
}

export function pathTo(seen, x, y) {
  const path = [];
  let k = key(x, y);
  while (k) {
    const [px, py] = k.split(',').map(Number);
    path.unshift({ x: px, y: py });
    k = seen.get(k)?.from;
  }
  return path;
}

// Tiles an ability of range rng can target from (x, y): Manhattan ring, sight-checked
// for ranged attacks (rng > 1) so pillars genuinely protect what hides behind them.
export function targetTiles(tiles, x, y, rng, needsSight) {
  const out = [];
  for (let ty = 0; ty < BOARD_H; ty++) for (let tx = 0; tx < BOARD_W; tx++) {
    const d = Math.abs(tx - x) + Math.abs(ty - y);
    if (d === 0 || d > rng) continue;
    if (needsSight && !lineOfSight(tiles, { x, y }, { x: tx, y: ty })) continue;
    out.push({ x: tx, y: ty });
  }
  return out;
}
