// Checks the puzzles of the day with Stockfish and writes src/daily-facts.json: what the owner's page /admin/puzzle may
// say about each one in the picture and the text to post. A day that is missing there gets a text without any claim.
//   node check-daily.mjs 2028-12-31              checks the days up to then that are not in the file yet
//   node check-daily.mjs 2028-12-31 2026-12-01   checks all days again from the second date on
import { spawn } from 'child_process';
import { readFileSync, writeFileSync } from 'fs';
import { cpus } from 'os';
import { fileURLToPath } from 'url';
import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen, makeFen } from 'chessops/fen';
import { parseUci, makeUci, opposite } from 'chessops/util';
import { addDays, isDay, puzzleOf } from '../src/daily.js';

const here = fileURLToPath(new URL('.', import.meta.url)), FILE = here + '../src/daily-facts.json';
const [until, from] = process.argv.slice(2);
if (!isDay(until) || (from && !isDay(from))) { console.error('Usage: node check-daily.mjs <last day> [<first day>]'); process.exit(1); }
let facts = {}; try { facts = JSON.parse(readFileSync(FILE, 'utf8')); } catch (e) {}

class Engine {
  constructor() {
    this.p = spawn('node', [here + 'node_modules/stockfish/bin/stockfish-19-lite-single.js'], { stdio: ['pipe', 'pipe', 'inherit'] });
    let buf = '';
    this.p.stdout.on('data', d => { buf += d; for (let i; (i = buf.indexOf('\n')) >= 0; buf = buf.slice(i + 1)) if (this.line) this.line(buf.slice(0, i)); });
  }
  send(s) { this.p.stdin.write(s + '\n'); }
  ready() { return new Promise(res => { this.line = l => { if (l.startsWith('readyok')) res(this); }; this.send('uci'); this.send('setoption name Hash value 64'); this.send('isready'); }); }
  // The best `lines` moves for the side to move: [{ cp, mate, pv }].
  look(pos, depth, lines = 1) {
    return new Promise(res => {
      const out = [];
      this.line = l => {
        const m = l.match(/ multipv (\d+) score (cp|mate) (-?\d+) (?!lowerbound|upperbound).*? pv (.+)/);
        if (m) out[m[1] - 1] = { cp: m[2] === 'cp' ? +m[3] : m[3] > 0 ? 10000 : -10000, mate: m[2] === 'mate' ? +m[3] : 0, pv: m[4].trim().split(' ') };
        if (l.startsWith('bestmove')) res(out);
      };
      this.send('ucinewgame'); this.send('setoption name MultiPV value ' + lines);
      this.send('position fen ' + makeFen(pos.toSetup())); this.send(`go depth ${depth} movetime 8000`);
    });
  }
}
const win = cp => 100 / (1 + Math.exp(-0.00368208 * cp)); // chances out of 100, as in the game review
const WINNING = 250, LEVEL = 100;
const ROLES = ['queen', 'rook', 'bishop', 'knight', 'pawn'], COUNT = ['', 'a', 'two', 'three', 'four'];
const ahead = (pos, side) => ROLES.map(r => pos.board.pieces(side, r).size() - pos.board.pieces(opposite(side), r).size());
// "a rook ahead", or '' when it takes more words than that.
function aheadText([q, r, b, n, p]) {
  const some = (k, name) => `${COUNT[k]} ${name}${k > 1 ? 's' : ''} ahead`;
  const uneven = [q, r, b, n, p].filter(Boolean).length;
  if (uneven === 1) { const i = [q, r, b, n, p].findIndex(Boolean), k = [q, r, b, n, p][i]; return k > 0 && k <= 4 ? some(k, ROLES[i]) : ''; }
  return !q && !r && !p && b + n === 1 ? 'a piece ahead' : '';
}

async function check(engine, pz) {
  const pos = Chess.fromSetup(parseFen(pz.fen).unwrap()).unwrap(), moves = pz.moves.map(parseUci), side = opposite(pos.turn), notes = [];
  const [before] = await engine.look(pos, 20);
  pos.play(normalizeMove(pos, moves[0]));
  const start = pos.clone(), [best, second] = await engine.look(start, 20, 2);
  const line = moves.slice(1); let end = '';
  for (const m of line) { const k = normalizeMove(pos, m); if (!pos.isLegal(k)) throw new Error(pz.id + ': illegal move'); pos.play(k); }
  const f = { id: pz.id };
  // The answer has to be as good as the engine's own choice.
  const key = m => makeUci(normalizeMove(start, m));
  let mine = best;
  if (key(line[0]) !== key(parseUci(best.pv[0]))) {
    if (second && key(line[0]) === key(parseUci(second.pv[0]))) mine = second;
    else { const q = start.clone(); q.play(normalizeMove(q, line[0])); const [r] = await engine.look(q, 19); mine = { cp: -r.cp, mate: r.mate < 0 ? -r.mate + 1 : 0, pv: [] }; }
  }
  if (win(best.cp) - win(mine.cp) > 3) { notes.push(`another move is better: ${best.pv[0]} ${best.cp} against ${mine.cp}`); return { f, notes }; }

  const n = (line.length + 1) / 2;
  if (pos.isCheckmate()) {
    if (best.mate === n && mine.mate === n) f.mate = n; else notes.push(`mate in ${n} not confirmed: the engine says ${best.mate || best.cp}, the answer ${mine.mate || mine.cp}`);
    end = 'checkmate';
  } else if (!pos.isEnd()) {
    const [last] = await engine.look(pos, 16), cp = -last.cp;
    if (cp >= WINNING) {
      // "a rook ahead" only if it stays that way for the next moves.
      const q = pos.clone(), all = [ahead(q, side)];
      for (const u of last.pv.slice(0, 4)) { q.play(normalizeMove(q, parseUci(u))); all.push(ahead(q, side)); }
      end = (last.pv.length >= 4 && all.every(a => String(a) === String(all[0])) && aheadText(all[0])) || 'winning';
    } else if (Math.abs(cp) <= LEVEL) end = 'level';
  } else if (pos.isStalemate() || pos.isInsufficientMaterial()) end = 'draw';
  if (end) f.end = end;
  // Is the game still won at the end of the answer? If the engine has doubts there, claim nothing about winning.
  const won = end && end !== 'level' && end !== 'draw';
  // The move before the puzzle threw away a game that was not lost yet, by the same measure as the game review.
  if (won && before.cp >= -150 && best.cp >= WINNING && win(before.cp) - win(-best.cp) > 20) f.blunder = 1;
  if (won && best.cp >= WINNING && second && second.cp <= LEVEL) f.only = 1; // no other move wins
  if (!f.only && Math.abs(best.cp) <= LEVEL && second && second.cp <= -WINNING) f.hold = 1; // every other move loses
  return { f, notes };
}

const files = new Map();
const loadBand = b => { if (!files.has(b)) files.set(b, JSON.parse(readFileSync(`${here}../src/puzzle-data/r${b}.json`, 'utf8')).map(p => ({ id: p[0], fen: p[1], moves: p[2].split(' ') }))); return files.get(b); };
const days = [];
for (let d = from || addDays(Object.keys(facts).sort().pop() || '2026-11-30', 1); d <= until; d = addDays(d, 1)) days.push(d);
const done = new Map(), todo = days.slice(), t0 = Date.now(); let n = 0;
await Promise.all(Array.from({ length: Math.max(1, Math.min(4, cpus().length)) }, async () => {
  const engine = await new Engine().ready();
  for (let day; (day = todo.shift());) {
    const pz = await puzzleOf(day, loadBand);
    if (!done.has(pz.id)) done.set(pz.id, check(engine, pz).then(r => { for (const x of r.notes) console.log(day, pz.id, x); return r.f; }));
    facts[day] = await done.get(pz.id);
    if (++n % 50 === 0) console.log(`${n} of ${days.length} days, ${Math.round((Date.now() - t0) / 1000)} s`);
  }
  engine.p.kill();
}));
writeFileSync(FILE, '{\n' + Object.keys(facts).sort().map(d => `${JSON.stringify(d)}:${JSON.stringify(facts[d])}`).join(',\n') + '\n}\n');
const all = Object.values(facts), count = f => all.filter(f).length;
console.log(`${all.length} days: mate ${count(f => f.mate)}, blunder ${count(f => f.blunder)}, only move ${count(f => f.only)}, holds ${count(f => f.hold)}, no claim ${count(f => !f.mate && !f.blunder && !f.only && !f.hold)}`);
