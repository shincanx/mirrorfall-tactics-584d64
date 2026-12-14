// audio.js — tiny WebAudio synth: no files, no network, starts on first click.

let ctx = null;
let muted = false;

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function ensure() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.08, slide = 0) {
  if (muted || !ensure()) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur);
}

// Named cues the game logic fires; each is a small two-note figure.
export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.05),
  move: () => tone(330, 0.09, 'sine', 0.05, 120),
  strike: () => { tone(180, 0.14, 'sawtooth', 0.07, -90); tone(720, 0.08, 'square', 0.03); },
  echo: () => { tone(1080, 0.18, 'sine', 0.06, -500); },
  miss: () => tone(240, 0.16, 'sine', 0.05, -140),
  heal: () => { tone(523, 0.12, 'sine', 0.06); setTimeout(() => tone(784, 0.16, 'sine', 0.06), 90); },
  shard: () => { tone(880, 0.1, 'triangle', 0.07); setTimeout(() => tone(1320, 0.2, 'triangle', 0.07), 80); },
  hurt: () => tone(140, 0.18, 'sawtooth', 0.08, -60),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.07), i * 130)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.26, 'triangle', 0.07), i * 160)),
  turn: () => tone(440, 0.1, 'triangle', 0.05, 220),
};
