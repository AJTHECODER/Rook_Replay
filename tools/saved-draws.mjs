// Finds the positions for "Save the draw" (/won-game?save) and writes src/saved-draws.json.
//   node saved-draws.mjs <candidates.json> [weeks]     26 weeks if left out; one position for every day
// They come from real games between people: the Lichess puzzles (CC0, huggingface.co/datasets/Lichess/chess-puzzles), as they
// stood BEFORE the mistake that made the puzzle. So the player in the real game was behind, could still hold, and lost with
// the next move. <candidates.json> is a list of [puzzle id, FEN, that move], in any order, where the side to move is behind.
// A position is kept if Stockfish sees a dead draw even after a long look, the move of the real game loses, the player is
// still behind a few moves later, and Stockfish against itself, the attacker as strong as on the page and the
// defender weaker, really reaches the draw.
// A weaker player (Stockfish held back to 1500 and to 1800) tries it too: the easier ones land on Monday, the hardest on Sunday.
import { readFileSync, writeFileSync } from 'fs';
import { cpus } from 'os';
import { fileURLToPath } from 'url';
import { normalizeMove } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { parseUci, opposite } from 'chessops/util';
import { Engine } from './engine.mjs';
import { loadSrc } from './load-src.mjs';

const { setup, keyOf, ending, offersDraw } = await loadSrc('won-core.js');
const [file, weeks] = process.argv.slice(2), WEEKS = +weeks || 26, NEED = WEEKS * 7;
const WEAKER = [1500, 1500, 1800, 1800], LONGEST = 45, SHORTEST = 4;
const WORTH = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9 };
const lead = (pos, side) => Object.entries(WORTH).reduce((n, [r, v]) => n + v * (pos.board.pieces(side, r).size() - pos.board.pieces(opposite(side), r).size()), 0);
const play = (pos, uci) => { const m = normalizeMove(pos, parseUci(uci)); if (!pos.isLegal(m)) throw new Error('illegal move ' + uci); pos.play(m); };

class Player extends Engine {
  // elo: play like someone of that rating. Answers the move and its score for the side to move.
  look(pos, go, elo = 0) {
    return new Promise(res => {
      let cp = 0;
      this.line = l => {
        const m = l.match(/ score (cp|mate) (-?\d+) (?!lowerbound|upperbound)/);
        if (m) cp = m[1] === 'cp' ? +m[2] : m[2] > 0 ? 10000 - m[2] : -10000 - m[2];
        if (l.startsWith('bestmove')) res({ move: l.split(' ')[1], cp });
      };
      this.send('ucinewgame'); this.send('setoption name MultiPV value 1');
      this.send('setoption name UCI_LimitStrength value ' + !!elo); if (elo) this.send('setoption name UCI_Elo value ' + elo);
      this.send('position fen ' + makeFen(pos.toSetup())); this.send('go ' + go);
    });
  }
}
// Plays the position out as the page does. mine, its: how many positions the defender and the attacker look at.
// Answers { why, moves } for a draw that was held, or null.
async function game(engine, start, mine, its, elo, most) {
  const pos = start.clone(), me = pos.turn, seen = new Map([[keyOf(pos), 1]]), cps = []; let behind = 0, moves = 0, ply = 0;
  const go = u => { play(pos, u); seen.set(keyOf(pos), (seen.get(keyOf(pos)) || 0) + 1); if (++ply === 6) behind = lead(pos, me); return ending(pos, me, seen); };
  const held = why => ({ why, moves, behind: ply < 6 ? lead(pos, me) : behind });
  while (true) {
    if (moves++ >= most) return null;
    let end = go((await engine.look(pos, 'nodes ' + mine, elo)).move);
    if (!end) {
      const { move, cp } = await engine.look(pos, 'nodes ' + its); cps.push(-cp);
      if (elo ? cps.length > 1 && cps.slice(-2).every(x => x < -400) : cp > 100) return null;
      if (offersDraw(pos, cps)) return held('agreed');
      end = go(move);
    }
    if (end) return end.why === 'checkmate' ? null : held(end.why);
  }
}
async function check(engine, [id, fen, played]) {
  const pos = setup(fen); pos.halfmoves = 0; // the 50 moves are counted from here
  const me = pos.turn, few = pos.board.occupied.size() <= 10;
  if (pos.isEnd() || pos.isCheck() || lead(pos, me) > (few ? -1 : -2)) return null;
  if (Math.abs((await engine.look(pos, 'depth 11')).cp) > 40) return null;
  if (Math.abs((await engine.look(pos, 'nodes 100000')).cp) > 25) return null;
  let held = 0; for (const elo of WEAKER) if (await game(engine, pos, 30000, 30000, elo, 70)) held++;
  if (!held) return null; // too hard for most people
  if (Math.abs((await engine.look(pos, 'nodes 600000')).cp) > 15) return null;
  const real = pos.clone(); play(real, played);
  if (real.isEnd() || (await engine.look(real, 'nodes 600000')).cp < 200) return null;
  const best = await game(engine, pos, 60000, 250000, 0, LONGEST);
  if (!best || best.moves < SHORTEST || best.behind > (few ? -1 : -2)) return null;
  if (Math.abs((await engine.look(pos, 'nodes 6000000')).cp) > 15) return null;
  return { id, fen: makeFen(pos.toSetup()), played, held, ...best };
}

const pool = JSON.parse(readFileSync(file, 'utf8')), found = []; let looked = 0; const t0 = Date.now(), per = {};
await Promise.all(Array.from({ length: Math.max(1, cpus().length) }, async () => {
  const engine = await new Player().ready();
  while (found.length < NEED && pool.length) {
    const r = await check(engine, pool.shift()); looked++;
    // Not too many of one kind: at most two in five.
    if (!r || found.length >= NEED || (per[r.why] || 0) >= NEED * 0.4) continue;
    per[r.why] = (per[r.why] || 0) + 1;
    if (found.push(r) % 10 === 0) console.log(`${found.length} of ${NEED}, ${looked} looked at, ${Math.round((Date.now() - t0) / 1000)} s`, JSON.stringify(per));
    if (process.env.KEEP) writeFileSync(process.env.KEEP, JSON.stringify(found));
  }
  engine.p.kill();
}));
if (found.length < NEED) throw new Error(`only ${found.length} of ${NEED}`);
// The easiest seventh is for the Mondays, and so on. Within a weekday the order is mixed.
found.sort((a, b) => b.held - a.held || a.moves - b.moves);
const days = found.map((f, i) => ({ ...f, day: Math.floor(i / WEEKS) })), rows = [];
for (let w = 0; w < WEEKS; w++) for (let d = 0; d < 7; d++) { const list = days.filter(f => f.day === d); rows.push(list[(w * 11 + d) % WEEKS]); }
if (new Set(rows).size !== NEED) throw new Error('a position is in the list twice');
writeFileSync(fileURLToPath(new URL('../src/saved-draws.json', import.meta.url)), '[\n' + rows.map(r => JSON.stringify([r.fen, r.played])).join(',\n') + '\n]\n');
for (let d = 0; d < 7; d++) { const list = days.filter(f => f.day === d); console.log(`day ${d + 1}: held ${Math.round(100 * list.reduce((n, f) => n + f.held, 0) / list.length / WEAKER.length)}% by the weaker player, ${Math.round(list.reduce((n, f) => n + f.moves, 0) / list.length)} moves`); }
