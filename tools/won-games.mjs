// Finds the positions for "Win the won game" (/won-game) and writes src/won-games.json.
//   node won-games.mjs [weeks]     26 weeks if left out; one position for every day
// They come from real games between people: the puzzles in src/puzzle-data (Lichess, CC0), after the answer has been
// played. A position is kept if Stockfish says that it is clearly won, more than one move keeps the win, and Stockfish
// against itself wins it in a number of moves that a person can sit through. Then a weaker player (Stockfish held back
// to 1500) tries it a few times: that is how the easier ones land on Monday and the hardest on Sunday.
import { spawn } from 'child_process';
import { readFileSync, writeFileSync } from 'fs';
import { cpus } from 'os';
import { fileURLToPath } from 'url';
import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen, makeFen } from 'chessops/fen';
import { parseUci, opposite } from 'chessops/util';

const here = fileURLToPath(new URL('.', import.meta.url)), WEEKS = +process.argv[2] || 26, NEED = WEEKS * 7;
const BANDS = [900, 1000, 1100, 1200, 1300, 1400, 1500, 1600];
const TRIES = 3, LONGEST = 40, SHORTEST = 10; // games of the weaker player, and moves until mate with best play

class Engine {
  constructor() {
    this.p = spawn('node', [here + 'node_modules/stockfish/bin/stockfish-19-lite-single.js'], { stdio: ['pipe', 'pipe', 'inherit'] });
    let buf = '';
    this.p.stdout.on('data', d => { buf += d; for (let i; (i = buf.indexOf('\n')) >= 0; buf = buf.slice(i + 1)) if (this.line) this.line(buf.slice(0, i)); });
  }
  send(s) { this.p.stdin.write(s + '\n'); }
  ready() { return new Promise(res => { this.line = l => { if (l.startsWith('readyok')) res(this); }; this.send('uci'); this.send('isready'); }); }
  // elo: play like someone of that rating. Answers the move and the score of each of the best `lines` moves.
  look(pos, go, { lines = 1, elo = 0 } = {}) {
    return new Promise(res => {
      const out = [];
      this.line = l => {
        const m = l.match(/ multipv (\d+) score (cp|mate) (-?\d+) (?!lowerbound|upperbound)/);
        if (m) out[m[1] - 1] = m[2] === 'cp' ? +m[3] : m[3] > 0 ? 10000 - m[3] : -10000 - m[3];
        if (l.startsWith('bestmove')) res({ move: l.split(' ')[1], scores: out });
      };
      this.send('setoption name MultiPV value ' + lines);
      this.send('setoption name UCI_LimitStrength value ' + !!elo); if (elo) this.send('setoption name UCI_Elo value ' + elo);
      this.send('position fen ' + makeFen(pos.toSetup())); this.send('go ' + go);
    });
  }
}
const play = (pos, uci) => { const m = normalizeMove(pos, parseUci(uci)); if (!pos.isLegal(m)) throw new Error('illegal move ' + uci); pos.play(m); };
const WORTH = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9 };
const lead = (pos, side) => Object.entries(WORTH).reduce((n, [r, v]) => n + v * (pos.board.pieces(side, r).size() - pos.board.pieces(opposite(side), r).size()), 0);

// Plays the position out. Answers the number of moves until the player mates, or 0 if it isn't won.
async function game(engine, start, elo, most) {
  const pos = start.clone(), me = pos.turn, seen = new Map(); let moves = 0;
  while (true) {
    if (pos.isCheckmate()) return pos.turn === me ? 0 : moves;
    const key = makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' '); seen.set(key, (seen.get(key) || 0) + 1);
    if (pos.isEnd() || pos.halfmoves >= 100 || seen.get(key) >= 3) return 0;
    if (pos.turn === me && moves++ >= most) return 0;
    const { move, scores } = await engine.look(pos, 'nodes 30000', pos.turn === me ? { elo } : {});
    if (pos.turn !== me && scores[0] >= 100 && elo) return 0; // the other side is winning now: that try is over
    play(pos, move);
  }
}
async function check(engine, [id, fen, line]) {
  const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap(), me = opposite(pos.turn);
  for (const u of line.split(' ')) play(pos, u);
  if (pos.isEnd()) return null;
  play(pos, (await engine.look(pos, 'depth 14')).move);
  const ahead = lead(pos, me);
  if (pos.isEnd() || pos.isCheck() || ahead < 2 || ahead > 9) return null;
  const easy = (await engine.look(pos, 'depth 12', { lines: 3 })).scores;
  if (easy.length < 3 || easy[0] < 300 || easy[0] > 900 || easy[2] < 250) return null;
  const length = await game(engine, pos, 0, LONGEST);
  if (length < SHORTEST) return null;
  const { scores } = await engine.look(pos, 'depth 20', { lines: 3 });
  if (scores[0] < 300 || scores[2] < 250 || scores[0] > 2000) return null;
  let wins = 0; for (let i = 0; i < TRIES; i++) if (await game(engine, pos, 1500, 70)) wins++;
  if (!wins) return null; // too hard for most people
  return { id, fen: makeFen(pos.toSetup()), cp: scores[0], length, wins };
}

const seeded = s => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }, random = seeded(7);
const pool = BANDS.flatMap(b => JSON.parse(readFileSync(`${here}../src/puzzle-data/r${String(b).padStart(4, '0')}.json`, 'utf8')))
  .filter(p => !/mate/i.test(p[4]) && /crushing|advantage/.test(p[4])).map(p => [random(), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
const found = []; let looked = 0; const t0 = Date.now();
await Promise.all(Array.from({ length: Math.max(1, cpus().length) }, async () => {
  const engine = await new Engine().ready();
  while (found.length < NEED && pool.length) {
    const r = await check(engine, pool.shift()); looked++;
    if (r && found.length < NEED && found.push(r) % 10 === 0) console.log(`${found.length} of ${NEED}, ${looked} looked at, ${Math.round((Date.now() - t0) / 1000)} s`);
  }
  engine.p.kill();
}));
// The easiest seventh is for the Mondays, and so on. Within a weekday the order is mixed.
found.sort((a, b) => b.wins - a.wins || a.length - b.length);
const days = found.map((f, i) => ({ ...f, day: Math.floor(i / WEEKS) })), rows = [];
for (let w = 0; w < WEEKS; w++) for (let d = 0; d < 7; d++) { const list = days.filter(f => f.day === d); rows.push(list[(w * 11 + d) % WEEKS]); }
if (new Set(rows).size !== NEED) throw new Error('a position is in the list twice');
writeFileSync(here + '../src/won-games.json', '[\n' + rows.map(r => JSON.stringify([r.fen, r.length])).join(',\n') + '\n]\n');
for (let d = 0; d < 7; d++) { const list = days.filter(f => f.day === d); console.log(`day ${d + 1}: won ${Math.round(100 * list.reduce((n, f) => n + f.wins, 0) / list.length / TRIES)}% by the weaker player, ${Math.round(list.reduce((n, f) => n + f.length, 0) / list.length)} moves`); }
