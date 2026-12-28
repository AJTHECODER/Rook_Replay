import { pickMove, chance, playsAt } from './elo-find.js';

// How the bots play below 2000 Elo. (From 2000 up, Stockfish's own strength limit is used.)
//
// Games by the normal rules use pickHumanMove, at the end of this file. Variants and Bughouse still use the older way,
// pickWeakMove, which is described from here on. In normal chess the easy ones were too strong (tools/elo/README.md):
// the 400 to 1000 bots all played like 1000, because they nearly never missed a chance to punish a mistake.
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
// Calibrated on real chess.com games (Dec 2026): 14 rated rapid games in every 100-point band from 100 to
// 1999 (266 games, about 11,500 moves), where both players were in the band. Stockfish (depth 11, top 10
// moves, as the bot sees them) measured how much each human move lost. The numbers below were then fitted so
// that the bot's mix of normal moves, slips, mistakes, blunders and huge blunders matches the humans at each
// rating, with the chances only ever falling as the rating rises. Real players also often play a move that
// isn't among Stockfish's top 10 at all (about 29% of moves at 100, 15% at 1000, 6% at 1900): that's the
// "wild" chance, a random legal move outside the top 10.
//
// The chances apply when such a move is among the top 10 (the "wild" one whenever there are other moves).
// In the first 10 moves they are halved, because every level plays the opening more carefully.
const TABLE = [ // [elo, temp, mistake, blunder, huge, wild]
  [100, 110, 0.410, 0.345, 0.438, 0.115],
  [200, 108, 0.394, 0.327, 0.418, 0.105],
  [300, 105, 0.377, 0.308, 0.398, 0.094],
  [400, 101, 0.361, 0.290, 0.378, 0.084],
  [500, 97, 0.345, 0.271, 0.358, 0.073],
  [600, 94, 0.329, 0.253, 0.339, 0.063],
  [700, 90, 0.313, 0.234, 0.319, 0.056],
  [800, 87, 0.297, 0.216, 0.298, 0.054],
  [900, 83, 0.281, 0.198, 0.279, 0.051],
  [1000, 79, 0.264, 0.179, 0.259, 0.049],
  [1100, 76, 0.248, 0.161, 0.239, 0.046],
  [1200, 72, 0.232, 0.142, 0.219, 0.044],
  [1300, 68, 0.216, 0.124, 0.199, 0.042],
  [1400, 65, 0.200, 0.105, 0.179, 0.039],
  [1500, 61, 0.183, 0.087, 0.159, 0.037],
  [1600, 58, 0.167, 0.068, 0.139, 0.034],
  [1700, 54, 0.151, 0.050, 0.119, 0.032],
  [1800, 50, 0.135, 0.031, 0.099, 0.029],
  [1900, 47, 0.119, 0.013, 0.079, 0.027],
  [2000, 45, 0.111, 0.004, 0.069, 0.025],
];
// Obvious moves: taking back after a capture, grabbing a piece left hanging, saving an attacked queen and
// mate in one. Players of every level see these nearly every time, so when one is a good move (within one
// pawn of the best) the bot plays it, apart from the small chance below of overlooking it.
const MISS = [[100, 0.2], [400, 0.1], [800, 0.04], [1100, 0.02], [1320, 0.01], [2000, 0.005]]; // [elo, chance to overlook]
export const WEAK_LIMIT = 2000;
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
  const keys = ['temp', 'mistake', 'blunder', 'huge', 'wild'];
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
// like: how much the bot likes a move (uci -> centipawns), for bots with a style of their own (src/legends.js). It
// only decides between moves of the same kind, so a bot with a taste goes wrong as often as one without.
export function pickWeakMove(lines, legal, p, rnd = Math.random, fullmove = 99, endgame = false, obvious = [], like = null) {
  const opening = fullmove <= 10;
  if (obvious.length) {
    const good = lines.filter(l => l && l.pv && l.pv.length && l.score).map(l => ({ uci: l.pv[0], cp: cpOf(l.score, endgame) }));
    const top = good.length ? Math.max(...good.map(s => s.cp)) : 0;
    const seen = good.filter(s => obvious.includes(s.uci) && top - s.cp < 100).sort((a, b) => b.cp - a.cp);
    if (seen.length && rnd() >= (p.miss == null ? 0.05 : p.miss)) return seen[0].uci;
  }
  const scored = lines.filter(l => l && l.pv && l.pv.length && l.score).map(l => ({ uci: l.pv[0], cp: cpOf(l.score, endgame) }));
  if (!scored.length) return null;
  const best = Math.max(...scored.map(s => s.cp));
  for (const s of scored) s.loss = best - s.cp;
  const choose = (list, weight) => {
    const w = list.map(weight);
    let x = rnd() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) { x -= w[i]; if (x <= 0) return list[i].uci; }
    return list[list.length - 1].uci;
  };
  const pick = list => like ? choose(list, s => Math.exp(like(s.uci) / 25)) : list[Math.floor(rnd() * list.length)].uci;
  const f = opening ? 0.5 : 1;
  const r = rnd();
  const huge = scored.filter(s => s.loss > 800);
  const blunder = scored.filter(s => s.loss > 350 && s.loss <= 800);
  const mistake = scored.filter(s => s.loss >= 150 && s.loss <= 350);
  let edge = (p.huge || 0) * f;
  if (r < edge) { if (huge.length) return pick(huge); }
  else if (r < (edge += (p.blunder || 0) * f)) { if (blunder.length) return pick(blunder); }
  else if (r < (edge += (p.mistake || 0) * f)) { if (mistake.length) return pick(mistake); }
  else if (r < (edge += (p.wild || 0) * f)) {
    // A move Stockfish didn't even consider: what real players do surprisingly often at lower levels.
    const top = new Set(scored.map(s => s.uci));
    const others = legal().filter(u => !top.has(u));
    if (others.length) return others[Math.floor(rnd() * others.length)];
  }
  // A normal move, sometimes a small inaccuracy: never one that loses more than 1.5 pawns.
  const ok = scored.filter(s => s.loss < 150);
  return choose(ok, s => Math.exp((like ? like(s.uci) / 25 : 0) - s.loss / p.temp));
}

// Normal chess: the move is drawn from chances fitted on real people's games, MODEL in elo-find.js.
// hangs: says if a move leaves a piece to be taken. like: as above. It swaps the move only for one that loses about as much
// winning chance, so a bot with a taste goes wrong as often as one without.
// AIM: [the bot's rating, the level in MODEL that loses as much per move as people of that rating do]. Measured at 400, 1000 and
// 1600 on 1,104 positions from 96 rapid games (tools/elo/calibrate.mjs); the ends are carried on from there.
const AIM = [[100, 100], [400, 420], [1000, 1220], [1600, 2070], [2200, 2700]];
// Echo goes on to 2800. From 1900 up it is set by games against Stockfish's own limit, which the site's bots use from 2000:
// at 2200 it scored 76% aiming at 2700 and 63% at 2540 (37 and 36 games). Above 2200 it is not measured.
const ECHO_AIM = [...AIM.slice(0, -1), [1900, 2385], [2200, 2460], [2800, 2900]];
const between = (table, elo) => { let k = 1; while (k < table.length - 1 && elo > table[k][0]) k++; const [a, b] = table[k - 1], [c, d] = table[k]; return b + (d - b) * (elo - a) / (c - a); };
// The numbers on the left of both tables are levels as they were measured; playsAt says which of them a bot's label stands for now.
const aimFor = elo => between(AIM, playsAt(elo));
// Echo's move (/find-my-elo), at the level it says it plays at.
export const pickEchoMove = (lines, legal, elo, obvious, hangs, rnd) => pickMove(lines, legal, between(ECHO_AIM, playsAt(elo)), obvious, hangs, rnd);
export function pickHumanMove(lines, legal, elo, obvious = [], hangs = () => false, like = null, rnd = Math.random) {
  const uci = pickMove(lines, legal, aimFor(elo), obvious, hangs, rnd);
  const seen = like && uci ? lines.filter(l => l && l.score && l.pv && l.pv.length) : [], mine = seen.find(l => l.pv[0] === uci);
  if (!mine) return uci;
  const top = Math.max(...seen.map(l => chance(l.score))), band = l => { const d = top - chance(l.score); return SAME.findIndex(x => d < x); };
  const list = seen.filter(l => band(l) === band(mine)), w = list.map(l => Math.exp(like(l.pv[0]) / 25 - 20 * (top - chance(l.score))));
  let r = rnd() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i].pv[0]; }
  return uci;
}
// Moves of the same kind lose about as much winning chance: up to 0.03 is hardly a loss, from 0.3 on it's a disaster.
const SAME = [0.03, 0.08, 0.16, 0.3, Infinity];
