// How the bots play below 1320 Elo (the lowest rating Stockfish's own strength limit supports).
//
// Stockfish looks at its 10 best moves, and each move is sorted by how much it loses compared with the
// best one (in centipawns, 100 = one pawn):
//   ok      under 60     – a normal move
//   slip    60 to 150    – a small inaccuracy
//   mistake 150 to 350   – drops a pawn or two, or a bad exchange
//   blunder 350 to 800   – hangs a piece
//   huge    over 800     – hangs the queen or a rook, or walks into mate
// Every move, the bot first rolls for a mistake, a blunder or a huge blunder, with chances that depend on
// its rating. Otherwise it plays a normal or slightly inaccurate move (a "softmax": moves close to the best
// are likely, worse ones less so, `temp` in centipawns).
//
// Real players make mistakes of every size, but small ones much more often than big ones, and they keep
// trying when they are losing. So the chances stay the same whatever the score: a bot that is behind
// doesn't start throwing everything away. In the first 10 moves the chances are halved, because players of
// every level play the opening more carefully. Only the very lowest levels sometimes play a random move.
//
// The chances are for when such a move is among Stockfish's top 10; often none is, so the real rates are
// lower. Measured at 800 against Stockfish set to 1350 (bot moves checked at depth 13): about 3-4 mistakes,
// one hung piece and one hung queen/rook every two or three games, per 40-move game.
const TABLE = [ // [elo, temp, mistake, blunder, huge, random]
  [100, 110, 0.22, 0.12, 0.035, 0.02],
  [400, 95, 0.19, 0.10, 0.024, 0.008],
  [800, 75, 0.15, 0.075, 0.014, 0],
  [1100, 60, 0.12, 0.05, 0.008, 0],
  [1320, 50, 0.10, 0.035, 0.005, 0],
];
// Obvious moves: taking back after a capture, grabbing a piece left hanging, saving an attacked queen and
// mate in one. Players of every level see these nearly every time, so when one is a good move (within one
// pawn of the best) the bot plays it, apart from the small chance below of overlooking it.
const MISS = [[100, 0.2], [400, 0.1], [800, 0.04], [1100, 0.02], [1320, 0.01]]; // [elo, chance to overlook]
export const WEAK_LIMIT = 1320;
export function missChance(elo) {
  const e = Math.max(MISS[0][0], Math.min(WEAK_LIMIT, elo));
  for (let k = 1; k < MISS.length; k++) {
    const [ea, a] = MISS[k - 1], [eb, b] = MISS[k];
    if (e <= eb) return a + (b - a) * (e - ea) / (eb - ea);
  }
  return MISS[MISS.length - 1][1];
}
export const WEAK_MULTIPV = 10;
export const WEAK_MS = 350;

export function weakParams(elo) {
  const e = Math.max(TABLE[0][0], Math.min(WEAK_LIMIT, elo));
  const keys = ['temp', 'mistake', 'blunder', 'huge', 'random'];
  for (let k = 1; k < TABLE.length; k++) {
    const a = TABLE[k - 1], b = TABLE[k];
    if (e <= b[0]) {
      const f = (e - a[0]) / (b[0] - a[0]);
      const out = { miss: missChance(e) };
      keys.forEach((key, i) => { out[key] = a[i + 1] + (b[i + 1] - a[i + 1]) * f; });
      return out;
    }
  }
  const last = TABLE[TABLE.length - 1];
  const out = { miss: missChance(e) };
  keys.forEach((key, i) => { out[key] = last[i + 1]; });
  return out;
}

// Scores in centipawns, capped so that "winning by a lot" and "winning by a huge amount" don't look
// different, and mates counted as more than any material. In the endgame a longer mate counts 40 less per
// extra move, so a bot that has found a mate usually heads for the quicker one instead of drifting between them.
const cpOf = (score, endgame) => score.type === 'mate'
  ? (endgame ? (score.value > 0 ? Math.max(2100, 3000 - 40 * score.value) : Math.min(-2100, -3000 - 40 * score.value))
    : (score.value > 0 ? 3000 - score.value : -3000 - score.value))
  : Math.max(-2000, Math.min(2000, score.value));

// lines: [{ score: {type, value}, pv: [uci, ...] }]; legal: () => [uci]; fullmove: the move number;
// obvious: uci moves that are obvious in the position (see above). Returns a uci move or null.
export function pickWeakMove(lines, legal, p, rnd = Math.random, fullmove = 99, endgame = false, obvious = []) {
  const opening = fullmove <= 10;
  if (obvious.length) {
    const good = lines.filter(l => l && l.pv && l.pv.length && l.score).map(l => ({ uci: l.pv[0], cp: cpOf(l.score, endgame) }));
    const top = good.length ? Math.max(...good.map(s => s.cp)) : 0;
    const seen = good.filter(s => obvious.includes(s.uci) && top - s.cp < 100).sort((a, b) => b.cp - a.cp);
    if (seen.length && rnd() >= (p.miss == null ? 0.05 : p.miss)) return seen[0].uci;
  }
  if (!opening && p.random && rnd() < p.random) {
    const all = legal();
    if (all.length) return all[Math.floor(rnd() * all.length)];
  }
  const scored = lines.filter(l => l && l.pv && l.pv.length && l.score).map(l => ({ uci: l.pv[0], cp: cpOf(l.score, endgame) }));
  if (!scored.length) return null;
  const best = Math.max(...scored.map(s => s.cp));
  for (const s of scored) s.loss = best - s.cp;
  const pick = list => list[Math.floor(rnd() * list.length)].uci;
  const f = opening ? 0.5 : 1;
  const r = rnd();
  const huge = scored.filter(s => s.loss > 800);
  const blunder = scored.filter(s => s.loss > 350 && s.loss <= 800);
  const mistake = scored.filter(s => s.loss >= 150 && s.loss <= 350);
  let edge = (p.huge || 0) * f;
  if (r < edge) { if (huge.length) return pick(huge); }
  else if (r < (edge += (p.blunder || 0) * f)) { if (blunder.length) return pick(blunder); }
  else if (r < (edge += (p.mistake || 0) * f)) { if (mistake.length) return pick(mistake); }
  // A normal move, sometimes a small inaccuracy: never one that loses more than 1.5 pawns.
  const ok = scored.filter(s => s.loss < 150);
  const w = ok.map(s => Math.exp(-s.loss / p.temp));
  let x = rnd() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < ok.length; i++) { x -= w[i]; if (x <= 0) return ok[i].uci; }
  return ok[ok.length - 1].uci;
}
