// How strong the bots below 2000 really play. Each pair plays N games; every move from the 6th on is judged as in Find my Elo.
//   node bots.mjs <games> old:400 new:600 ... > games.jsonl     (pairs; old: pickWeakMove, new: pickHumanMove in weak-play.js,
//   soft: the same as it was from 24 to 28 December 2026, before playsAt in elo-find.js,
//   tal, capablanca, morphy: src/legends.js, sf: Stockfish's own limit,
//   free: how the levels from 2000 up played before 28 December 2026, passing over that limit). Then: node facts.mjs games.jsonl
import { readFileSync } from 'fs';
import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { parseUci, makeUci } from 'chessops/util';
import { makeSan, parseSan } from 'chessops/san';
import { Engine } from './engine.mjs';
import { S, src } from './site.mjs';
import { loadSrc } from '../load-src.mjs';

const W = await loadSrc('weak-play.js'), L = await loadSrc('legends.js'), [N, ...pairs] = process.argv.slice(2);
const legendBook = JSON.parse(readFileSync(src('legend-openings.json'), 'utf8'));
const book = JSON.parse(readFileSync(src('human-book.json'), 'utf8'));
const engine = new Engine(); await engine.init({ MultiPV: S.SCAN.multipv });
const strong = pairs.some(p => /^(sf|free):/.test(p)) ? new Engine() : null; if (strong) await strong.init({ UCI_LimitStrength: true });
function bookMove(sans, elo) {
  const entry = sans.length < Math.min(16, book.maxPly) && book.pos[sans.join(' ')];
  if (!entry) return null;
  const parts = entry.split('|'), band = book.bands.findLastIndex(lo => elo >= lo);
  const part = [band, band - 1, band + 1, band - 2, band + 2].map(i => parts[i]).find(Boolean);
  if (!part) return null;
  const moves = part.split(' ').map(x => { const k = x.lastIndexOf(':'); return [x.slice(0, k), +x.slice(k + 1)]; });
  let r = Math.random() * moves.reduce((a, m) => a + m[1], 0);
  return (moves.find(m => (r -= m[1]) <= 0) || moves[0])[0];
}
// The label that now plays as this level did then.
const nowCalled = level => { let lo = -200, hi = 2800; while (hi - lo > 1) { const mid = (lo + hi) / 2; if (S.playsAt(mid) < level) lo = mid; else hi = mid; } return hi; };
const allMoves = pos => [...pos.allDests()].flatMap(([from, to]) => [...to].map(t => makeUci({ from, to: t, promotion: pos.board.get(from).role === 'pawn' && (t >> 3 === 7 || t >> 3 === 0) ? 'queen' : undefined })));
const look = async g => g.look || (g.look = await engine.search(makeFen(g.pos.toSetup()), 'depth ' + S.SCAN.depth));
async function choose(g, { kind, elo }) {
  const pos = g.pos, legend = L.LEGENDS[kind], san = legend ? L.legendBookMove(legendBook, kind, pos, g.sans.length) : bookMove(g.sans, elo), m = san && parseSan(pos, san);
  if (m) return makeUci(m);
  const finish = S.finishMode(pos, elo);
  if ((kind === 'sf' || kind === 'free') && finish !== 'finish') { // as strengthFor in app.js has it from 2000 up
    strong.send('setoption name UCI_Elo value ' + elo); strong.send('setoption name MultiPV value 3');
    const r = await strong.search(makeFen(pos.toSetup()), 'movetime ' + Math.round(Math.min(1000, 250 + (elo - 1320) * 0.4)));
    if (kind === 'sf') return r.bestmove;
    const cp = l => l.score.type === 'mate' ? Math.sign(l.score.value) * 10000 - l.score.value * 10 : l.score.value, top = Math.max(...r.lines.map(cp));
    const near = r.lines.filter(l => top - cp(l) <= 40), w = near.map(l => Math.exp((cp(l) - top) / 25));
    let x = Math.random() * w.reduce((a, b) => a + b, 0);
    return (near.find((l, i) => (x -= w[i]) <= 0) || near[0]).pv[0];
  }
  if (finish === 'no-mate') { const u = S.nonMatingMove(pos); if (u) return u; }
  const l = await look(g), obvious = S.obviousMoves(pos, g.history);
  if (finish === 'finish') return l.bestmove;
  if (kind === 'old') return W.pickWeakMove(l.lines, () => allMoves(pos), W.weakParams(elo), Math.random, pos.fullmoves, S.isEndgame(pos), obvious) || l.bestmove;
  const parse = u => normalizeMove(pos, parseUci(u)), hangs = u => { const after = pos.clone(); after.play(normalizeMove(pos, parseUci(u))); return S.hanging(after, pos.turn) >= 2; };
  return (legend ? L.pickLegendMove(kind, l.lines, allMoves(pos), elo, pos, parse, obvious, hangs) : W.pickHumanMove(l.lines, allMoves(pos), kind === 'soft' ? nowCalled(elo) : elo, obvious, hangs)) || l.bestmove;
}
async function play(a, b, aWhite) {
  const g = { pos: Chess.default(), sans: [], history: [] }, seen = {};
  for (;;) {
    g.look = null;
    const uci = await choose(g, (g.pos.turn === 'white') === aWhite ? a : b), move = normalizeMove(g.pos, parseUci(uci)), san = makeSan(g.pos, move);
    g.sans.push(san); g.history.push({ san, uci }); g.pos.play(move);
    const o = g.pos.outcome(), key = makeFen(g.pos.toSetup()).split(' ').slice(0, 4).join(' ');
    seen[key] = (seen[key] || 0) + 1;
    if (o || seen[key] === 3 || g.pos.halfmoves >= 100 || g.sans.length > 300) return { aWhite, score: !o || !o.winner ? 0.5 : (o.winner === 'white') === aWhite ? 1 : 0, sans: g.sans };
  }
}
const parse = s => { const [kind, elo] = s.split(':'); return { kind, elo: +elo }; };
for (let i = 0; i < +N; i++) for (let k = 0; k < pairs.length; k += 2) console.log(JSON.stringify({ a: pairs[k], b: pairs[k + 1], ...await play(parse(pairs[k]), parse(pairs[k + 1]), i % 2 === 0) }));
engine.quit(); if (strong) strong.quit();
