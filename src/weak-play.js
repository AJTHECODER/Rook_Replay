// How the bots play below 1320 Elo (the lowest rating Stockfish's own strength limit supports).
//
// Stockfish looks at its 10 best moves. Most of the time the bot picks among them with a "softmax"
// (moves close to the best are likely, clearly worse ones less so: `temp` is in centipawns). With
// probability `mistake` it instead picks one of the clearly worse moves on that list (80+ centipawns
// worse) — a plausible-looking move that drops something, the way real players go wrong. Only the very
// lowest levels also play an occasional completely random move (`random`).
//
// Calibrated in engine-vs-engine matches (40 games each, Stockfish 19 lite, 150 ms a move):
//   1300 ≈ even with Stockfish's own UCI_Elo 1320; 1100 and 1000 measured against UCI_Elo 1320;
//   700 and 600 against the 1000 level; 300 against the 600 level. 200 and 100 extend the same curve.
const TABLE = [ // [elo, temp, mistake, random]
  [100, 360, 0.70, 0.26],
  [200, 320, 0.64, 0.20],
  [300, 280, 0.58, 0.14],
  [600, 195, 0.46, 0.04],
  [700, 170, 0.40, 0.02],
  [1000, 125, 0.30, 0],
  [1100, 110, 0.25, 0],
  [1300, 80, 0.16, 0],
  [1320, 75, 0.15, 0],
];
export const WEAK_LIMIT = 1320;
export const WEAK_MULTIPV = 10;
export const WEAK_MS = 150;

export function weakParams(elo) {
  const e = Math.max(TABLE[0][0], Math.min(WEAK_LIMIT, elo));
  for (let k = 1; k < TABLE.length; k++) {
    const [e1, t1, m1, r1] = TABLE[k - 1], [e2, t2, m2, r2] = TABLE[k];
    if (e <= e2) {
      const f = (e - e1) / (e2 - e1);
      return { temp: t1 + (t2 - t1) * f, mistake: m1 + (m2 - m1) * f, random: r1 + (r2 - r1) * f };
    }
  }
  const last = TABLE[TABLE.length - 1];
  return { temp: last[1], mistake: last[2], random: last[3] };
}

const cpOf = score => score.type === 'mate' ? (score.value > 0 ? 10000 - score.value * 10 : -10000 - score.value * 10) : score.value;

// lines: [{ score: {type, value}, pv: [uci, ...] }]; legal: () => [uci]. Returns a uci move or null.
export function pickWeakMove(lines, legal, p, rnd = Math.random) {
  if (p.random && rnd() < p.random) {
    const all = legal();
    if (all.length) return all[Math.floor(rnd() * all.length)];
  }
  const scored = lines.filter(l => l && l.pv && l.pv.length && l.score).map(l => ({ uci: l.pv[0], cp: cpOf(l.score) }));
  if (!scored.length) return null;
  const best = Math.max(...scored.map(s => s.cp));
  if (p.mistake && rnd() < p.mistake) {
    const bad = scored.filter(s => best - s.cp >= 80);
    if (bad.length) return bad[Math.floor(rnd() * bad.length)].uci;
  }
  const w = scored.map(s => Math.exp(Math.max(-30, (s.cp - best) / p.temp)));
  let r = rnd() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < scored.length; i++) { r -= w[i]; if (r <= 0) return scored[i].uci; }
  return scored[scored.length - 1].uci;
}
