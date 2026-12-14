// data.js — every roster, ability, foe and mission in MIRRORFALL, as plain tables.
// 8 hero classes x 2 abilities + universal Shove and Brace = 18 abilities.
// 14 foe kinds. 12 missions in 3 acts. Shapes name the silhouette render.js draws.

export const BOARD_W = 12;
export const BOARD_H = 9;

// Ability fields: kind decides resolution in main.js; rng = range in tiles;
// dmg/heal/shield are flat numbers; fx applies a status; push/pull move the target.
export const CLASSES = [
  { id: 'duelist', name: 'Duelist', shape: 'rapier', color: '#ffd166', hp: 18, move: 5, rng: 1, dmg: 7,
    blurb: 'Fencer who duels both sides of the seam at once.',
    abilities: [
      { name: 'Lunge', kind: 'damage', rng: 2, dmg: 6, push: 1, desc: 'Strike at range 2, shove 1' },
      { name: 'Mirror Step', kind: 'swap-reflect', rng: 0, desc: 'Swap places with your reflection tile' },
    ] },
  { id: 'arbalist', name: 'Arbalist', shape: 'crossbow', color: '#7bd88f', hp: 14, move: 4, rng: 4, dmg: 6,
    blurb: 'Heavy crossbow. Cover means little to her.',
    abilities: [
      { name: 'Piercing Bolt', kind: 'damage', rng: 5, dmg: 5, pierce: true, desc: 'Range 5, ignores cover' },
      { name: 'Pinning Shot', kind: 'damage', rng: 4, dmg: 3, fx: 'root', desc: 'Damage + root (no move)' },
    ] },
  { id: 'pyrebrand', name: 'Pyrebrand', shape: 'flame', color: '#ff7b54', hp: 15, move: 4, rng: 3, dmg: 5,
    blurb: 'Sets the battlefield, and its reflection, alight.',
    abilities: [
      { name: 'Ember Arc', kind: 'aoe', rng: 3, dmg: 4, fx: 'burn', desc: 'Splash 4 + burn around target' },
      { name: 'Glassfire', kind: 'damage', rng: 3, dmg: 5, fx: 'burn', glass: true, desc: 'Burn; tile becomes glass hazard' },
    ] },
  { id: 'warden', name: 'Warden', shape: 'shield', color: '#6ec3ff', hp: 26, move: 3, rng: 1, dmg: 6,
    blurb: 'A walking wall with a grudge against geography.',
    abilities: [
      { name: 'Bulwark', kind: 'shield-allies', rng: 0, shield: 6, desc: 'Shield self + adjacent allies 6' },
      { name: 'Quake', kind: 'quake', rng: 0, dmg: 4, push: 1, desc: 'Hit + shove all adjacent foes' },
    ] },
  { id: 'mistcaller', name: 'Mistcaller', shape: 'wave', color: '#b8f1ff', hp: 14, move: 5, rng: 3, dmg: 4,
    blurb: 'Mends wounds; slows whatever hunts the squad.',
    abilities: [
      { name: 'Mend', kind: 'heal', rng: 3, heal: 8, desc: 'Heal an ally 8 (reflection heals too)' },
      { name: 'Chill Mist', kind: 'damage', rng: 3, dmg: 3, fx: 'slow', desc: 'Damage + slow (move -2)' },
    ] },
  { id: 'riftwalker', name: 'Riftwalker', shape: 'diamond', color: '#c792ff', hp: 15, move: 6, rng: 2, dmg: 5,
    blurb: 'Steps through cracks; drags foes through after her.',
    abilities: [
      { name: 'Blink', kind: 'teleport', rng: 4, desc: 'Teleport to an empty tile in 4' },
      { name: 'Rift Pull', kind: 'damage', rng: 3, dmg: 3, pull: 2, desc: 'Damage + pull target 2 toward you' },
    ] },
  { id: 'cannoneer', name: 'Cannoneer', shape: 'cannon', color: '#ffb3c7', hp: 16, move: 3, rng: 5, dmg: 8,
    blurb: 'Lobs shells. The echo lands somewhere. Check where.',
    abilities: [
      { name: 'Mortar', kind: 'aoe', rng: 5, dmg: 6, desc: 'Big splash at long range' },
      { name: 'Scattershot', kind: 'damage', rng: 2, dmg: 5, fx: 'marked', desc: 'Damage + mark (+2 taken)' },
    ] },
  { id: 'thornwarden', name: 'Thornwarden', shape: 'thorn', color: '#a3e635', hp: 20, move: 4, rng: 2, dmg: 5,
    blurb: 'Grows cover and roots where the fight needs them.',
    abilities: [
      { name: 'Briar Root', kind: 'damage', rng: 3, dmg: 4, fx: 'root', desc: 'Damage + root' },
      { name: 'Thornwall', kind: 'wall', rng: 2, desc: 'Grow a cover wall on empty tile' },
    ] },
];

export const UNIVERSAL = [
  { name: 'Shove', kind: 'shove', rng: 1, dmg: 1, push: 2, desc: 'Push a foe 2 tiles (into hazards!)' },
  { name: 'Brace', kind: 'brace', rng: 0, shield: 4, desc: 'Shield 4, end this hero' },
];

// 14 foe kinds: shape, stats, and the trick their telegraphed strike carries.
export const FOES = {
  husk:     { name: 'Shard Husk',      shape: 'husk',   color: '#e05252', hp: 12, move: 3, rng: 1, dmg: 5 },
  hound:    { name: 'Glasshound',      shape: 'hound',  color: '#ff8fab', hp: 10, move: 6, rng: 1, dmg: 4 },
  imp:      { name: 'Seam Imp',        shape: 'imp',    color: '#c792ff', hp: 9,  move: 5, rng: 2, dmg: 4, fx: 'slow' },
  brute:    { name: 'Pale Brute',      shape: 'brute',  color: '#d9d9d9', hp: 24, move: 2, rng: 1, dmg: 8, push: 1 },
  hexer:    { name: 'Hex Acolyte',     shape: 'hexer',  color: '#9d6bff', hp: 11, move: 3, rng: 3, dmg: 4, fx: 'marked' },
  revenant: { name: 'Thorn Revenant',  shape: 'thorn',  color: '#65a30d', hp: 16, move: 3, rng: 2, dmg: 5, fx: 'root' },
  knight:   { name: 'Mirror Knight',   shape: 'knight', color: '#93c5fd', hp: 20, move: 4, rng: 1, dmg: 7, shieldSelf: 3 },
  wisp:     { name: 'Cinder Wisp',     shape: 'flame',  color: '#fb923c', hp: 8,  move: 5, rng: 3, dmg: 4, fx: 'burn' },
  cantor:   { name: 'Drowned Cantor',  shape: 'wave',   color: '#38bdf8', hp: 13, move: 3, rng: 3, dmg: 4, heals: true },
  confessor:{ name: 'Iron Confessor',  shape: 'shield', color: '#facc15', hp: 22, move: 2, rng: 2, dmg: 6, push: 1 },
  archer:   { name: 'Void Archer',     shape: 'crossbow', color: '#a78bfa', hp: 11, move: 4, rng: 5, dmg: 5 },
  splitter: { name: 'Splitter',        shape: 'diamond', color: '#f472b6', hp: 14, move: 4, rng: 1, dmg: 5, splits: true },
  golem:    { name: 'Prism Golem',     shape: 'golem',  color: '#67e8f9', hp: 30, move: 2, rng: 2, dmg: 7 },
  warden:   { name: 'THE MIRROR WARDEN', shape: 'boss', color: '#f0abfc', hp: 64, move: 3, rng: 3, dmg: 9, push: 1, boss: true },
};

// 12 missions: objective rout | shards (collect) | survive (rounds) | boss.
// foes lists foe-kind keys; layout picks a terrain pattern in board.js.
export const MISSIONS = [
  { name: '1. First Reflection', act: 'Act I — The Cracked Court', objective: 'rout', layout: 0,
    foes: ['husk', 'husk', 'hound', 'imp'], intro: 'The seam appeared overnight. Every strike now lands twice.' },
  { name: '2. Glass Kennels', act: 'Act I — The Cracked Court', objective: 'rout', layout: 1,
    foes: ['hound', 'hound', 'husk', 'wisp', 'imp'], intro: 'Glasshounds hunt in pairs. So does your cannon.' },
  { name: '3. Shards of the Court', act: 'Act I — The Cracked Court', objective: 'shards', layout: 2,
    foes: ['husk', 'hexer', 'hound', 'imp', 'wisp'], intro: 'Recover 3 mirror shards. Step on them to claim them.' },
  { name: '4. The Pale Toll', act: 'Act I — The Cracked Court', objective: 'rout', layout: 3,
    foes: ['brute', 'husk', 'archer', 'imp', 'hound'], intro: 'A Pale Brute holds the toll bridge. Shove it off.' },
  { name: '5. Thorn Chapel', act: 'Act II — The Thorn March', objective: 'survive', rounds: 6, layout: 4,
    foes: ['revenant', 'hexer', 'wisp', 'hound', 'husk', 'imp'], intro: 'Hold the chapel for 6 rounds. Reinforcements are coming.' },
  { name: '6. Knights of the Seam', act: 'Act II — The Thorn March', objective: 'rout', layout: 5,
    foes: ['knight', 'knight', 'archer', 'hexer', 'hound'], intro: 'Mirror Knights shield themselves every round.' },
  { name: '7. The Drowned Choir', act: 'Act II — The Thorn March', objective: 'shards', layout: 6,
    foes: ['cantor', 'cantor', 'revenant', 'wisp', 'archer', 'imp'], intro: 'Cantors mend their flock. Recover 3 shards anyway.' },
  { name: '8. Iron Confession', act: 'Act II — The Thorn March', objective: 'rout', layout: 7,
    foes: ['confessor', 'brute', 'hexer', 'splitter', 'hound', 'wisp'], intro: 'Confess, says the iron. Shove, says the seam.' },
  { name: '9. Split Decision', act: 'Act III — The Mirror Deep', objective: 'survive', rounds: 7, layout: 8,
    foes: ['splitter', 'splitter', 'knight', 'archer', 'hexer', 'hound'], intro: 'Splitters divide when struck. Survive 7 rounds.' },
  { name: '10. Prism Foundry', act: 'Act III — The Mirror Deep', objective: 'rout', layout: 9,
    foes: ['golem', 'wisp', 'wisp', 'confessor', 'archer', 'imp'], intro: 'Prism Golems shrug off small hits. Bring big echoes.' },
  { name: '11. The Last Shards', act: 'Act III — The Mirror Deep', objective: 'shards', layout: 10,
    foes: ['knight', 'golem', 'cantor', 'hexer', 'splitter', 'archer'], intro: 'Three shards between you and the Warden.' },
  { name: '12. THE MIRROR WARDEN', act: 'Act III — The Mirror Deep', objective: 'boss', layout: 11,
    foes: ['warden', 'knight', 'hexer', 'wisp', 'imp'], intro: 'It wears your reflection like armour. Break it.' },
];

export const ENDINGS = [
  { title: 'ENDING — THE SEAM HOLDS', text: 'The Warden shatters, but too few shards remain to mend the court. The seam stays, narrower now, and the squad learns to fight in stereo. Some nights, your reflection waves first.' },
  { title: 'ENDING — THE COURT MENDED', text: 'Shard by shard the mirror closes. The last echo lands softly, like a door shut with care. The squad walks home in single file, each shadow exactly one.' },
  { title: 'ENDING — THE PERFECT REFLECTION', text: 'Every shard recovered, every hero standing. The court mends flawless — and keeps one gift: a seam you can open at will, and a squad that strikes twice, forever, on purpose.' },
];

export const STATUS_INFO = {
  burn:   { label: 'BURN', color: '#fb923c', desc: '3 damage at round start' },
  root:   { label: 'ROOT', color: '#a3e635', desc: 'cannot move' },
  slow:   { label: 'SLOW', color: '#7dd3fc', desc: 'move -2' },
  marked: { label: 'MARK', color: '#f472b6', desc: '+2 damage taken' },
};
