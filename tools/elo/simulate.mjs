// Lets simulated players of known strength play Echo, who go wrong like people of that rating, and prints what
// Find my Elo makes of them.   node simulate.mjs 400,800,1200 5 2   (levels, games each, players per level)
import { readFileSync } from 'fs';
import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { parseUci, makeUci } from 'chessops/util';
import { makeSan, parseSan } from 'chessops/san';
import { Engine } from './engine.mjs';
import { S, src } from './site.mjs';
import { loadSrc } from '../load-src.mjs';

const { pickEchoMove } = await loadSrc('weak-play.js');
const book = JSON.parse(readFileSync(src('human-book.json'), 'utf8'));

const engine = new Engine(); await engine.init({ MultiPV: S.SCAN.multipv });
const LOOK = 'depth ' + S.SCAN.depth;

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
// A move. pick: how Echo chooses on the site (pickEchoMove, see maybeEngineMove in app.js), or as MODEL has it (the player).
async function botMove(g, elo, pick) {
  const san = bookMove(g.sans, elo), m = san && parseSan(g.pos, san);
  if (m) return makeUci(m);
  const fen = makeFen(g.pos.toSetup()), finish = S.finishMode(g.pos, elo);
  if (finish === 'no-mate') { const u = S.nonMatingMove(g.pos); if (u) return u; }
  g.look = g.look || await engine.search(fen, LOOK);
  if (finish === 'finish') return g.look.bestmove;
  const all = () => [...g.pos.allDests()].flatMap(([from, to]) => [...to].map(t => makeUci({ from, to: t, promotion: g.pos.board.get(from).role === 'pawn' && (t >> 3 === 7 || t >> 3 === 0) ? 'queen' : undefined })));
  return pick(g.look.lines, all(), elo, S.obviousMoves(g.pos, g.history), u => { const after = g.pos.clone(); after.play(normalizeMove(g.pos, parseUci(u))); return S.hanging(after, g.pos.turn) >= 2; }) || g.look.bestmove;
}
async function playGame(strength, past, start) {
  const g = { pos: Chess.default(), sans: [], history: [] }, me = Math.random() < 0.5 ? 'white' : 'black', seen = {};
  let echo = past.length ? Math.round(S.aim(past) / 100) * 100 : start, rec = S.newRecord(start);
  for (let ply = 0; ; ply++) {
    const mine = g.pos.turn === me; g.look = null;
    const uci = await botMove(g, mine ? strength : echo, mine ? S.pickMove : pickEchoMove), move = normalizeMove(g.pos, parseUci(uci));
    if (mine && ply >= 2 * S.SKIP_MOVES) {
      const look = g.look || await engine.search(makeFen(g.pos.toSetup()), LOOK);
      const ll = S.judgeMove(look.lines, uci, [...g.pos.allDests().values()].reduce((a, d) => a + d.size(), 0), S.obviousMoves(g.pos, g.history));
      if (ll) rec = S.addMove(rec, ll);
      if (ll && rec.n % 3 === 0) echo = S.nextLevel(echo, S.aim([...past, { find: rec, result: null }]));
      rec = { ...rec, lv: rec.lv + echo, k: rec.k + 1 };
    }
    const san = makeSan(g.pos, move); g.sans.push(san); g.history.push({ san, uci }); g.pos.play(move);
    const o = g.pos.outcome(), key = makeFen(g.pos.toSetup()).split(' ').slice(0, 4).join(' ');
    seen[key] = (seen[key] || 0) + 1;
    if (o || seen[key] === 3 || g.pos.halfmoves >= 100 || ply > 300) return { find: rec, result: !o || !o.winner ? 'draw' : o.winner === me ? 'win' : 'loss', termination: g.pos.isCheckmate() ? 'Checkmate' : 'Draw' };
  }
}

const [levels, games, players] = [process.argv[2].split(',').map(Number), +process.argv[3] || 5, +process.argv[4] || 1];
for (let i = 0; i < players; i++) for (const strength of levels) {
  const past = [], after = [], start = S.START_LEVELS.reduce((a, b) => (Math.abs(b - strength) < Math.abs(a - strength) ? b : a));
  for (let n = 0; n < games; n++) {
    const g = await playGame(strength, past, start);
    if (S.counts(g.find, g.termination)) past.push(g);
    const e = S.estimate(past); after.push([e.elo, e.lo, e.hi, g.result, Math.round(S.averageLevel(g.find) || 0)]);
  }
  console.log(JSON.stringify({ strength, after }));
}
engine.quit();
