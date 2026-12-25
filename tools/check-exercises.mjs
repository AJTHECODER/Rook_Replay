// Checks exercises with Stockfish: the ones of the chess school (check-school.mjs) and the two-minute lessons (check-lessons.mjs).
// A line that starts with !! is a problem: an illegal move, a better move than the one asked for, or an accepted
// move that is much worse than the best one.
import { spawn } from 'child_process';
import { writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { Chess, normalizeMove } from 'chessops/chess';
import { INITIAL_FEN, parseFen, makeFen } from 'chessops/fen';
import { parseSan, makeSan, makeSanVariation } from 'chessops/san';
import { parseUci, makeUci } from 'chessops/util';

const ENGINES = 4, here = fileURLToPath(new URL('.', import.meta.url));
const posOf = fen => Chess.fromSetup(parseFen(fen).unwrap()).unwrap(), fenOf = pos => makeFen(pos.toSetup());
const after = (pos, m) => { const q = pos.clone(); q.play(m); return q; };
let problems = 0;

class Engine {
  constructor() {
    this.p = spawn('node', [here + '../public/engine/stockfish-19-lite-single.js'], { stdio: ['pipe', 'pipe', 'inherit'] });
    let buf = '';
    this.p.stdout.on('data', d => { buf += d; for (let i; (i = buf.indexOf('\n')) >= 0; buf = buf.slice(i + 1)) if (this.line) this.line(buf.slice(0, i)); });
  }
  send(s) { this.p.stdin.write(s + '\n'); }
  ready() { return new Promise(res => { this.line = l => { if (l.startsWith('readyok')) res(this); }; this.send('uci'); this.send('isready'); }); }
  // Centipawns for the side to move (a mate is 10000 minus the moves to it), the best move and the line.
  eval(fen, depth) {
    return new Promise(res => {
      let score = 0, pv = [];
      this.line = l => {
        const m = l.match(/score (cp|mate) (-?\d+).* pv (.+)/), b = l.match(/^bestmove (\S+)/);
        if (m) { score = m[1] === 'cp' ? +m[2] : m[2] > 0 ? 10000 - m[2] : -10000 - m[2]; pv = m[3].trim().split(' '); }
        if (b) res({ score, best: b[1], pv });
      };
      this.send('position fen ' + fen); this.send(`go depth ${depth} movetime 20000`);
    });
  }
}

const sanList = (pos, text) => { const p = pos.clone(); return text.split(' ').map(s => { const m = parseSan(p, s); if (!m) throw new Error('illegal move ' + s); p.play(m); return m; }); };
// chessops writes castling as king takes rook; the page uses e1g1.
const uciOf = (pos, m) => { const u = makeUci(m), k = pos.board.get(m.from); const t = k.role === 'king' && pos.board.get(m.to); return t && t.color === k.color ? u.slice(0, 2) + (m.to > m.from ? 'g' : 'c') + u[1] : u; };
function uciLine(pos, moves) { const p = pos.clone(); return moves.map(m => { const u = uciOf(p, m); p.play(m); return u; }); }

async function check(engine, id, x, only, more) {
  const out = [], bang = t => { problems++; out.push('!! ' + t); };
  const pos = posOf(x.fen || INITIAL_FEN); if (x.after) for (const m of sanList(pos, x.after)) pos.play(m);
  const line = x.line ? sanList(pos, x.line) : null, good = new Set();
  const key = m => makeUci(normalizeMove(pos, m));
  if (line) good.add(key(line[0])); else if (x.any) for (const s of x.any.split(' ')) { const m = parseSan(pos, s); if (!m) throw new Error('illegal move ' + s); good.add(key(m)); }
  const few = [...pos.board.occupied].length <= 8, deep = few ? 26 : 18, quick = few ? 22 : 14;
  const top = await engine.eval(fenOf(pos), deep), best = top.score, rows = [], bad = [];
  for (const [from, dests] of pos.allDests()) for (const to of dests) {
    const pawn = pos.board.get(from).role === 'pawn' && (to >> 3 === 7 || to >> 3 === 0), m = { from, to, promotion: pawn ? 'queen' : undefined };
    const san = makeSan(pos, m), u = uciOf(pos, m), q = after(pos, m), ok = good.has(key(m));
    if (q.isCheckmate()) { rows.push([san, 9999]); if (x.mate) good.add(key(m)); else if (!ok) bang(`${san} is checkmate too`); continue; }
    if (q.isEnd()) { rows.push([san, 0]); bad.push(u + ':draw'); continue; }
    const r = await engine.eval(fenOf(q), ok ? deep - 1 : quick), s = -r.score; rows.push([san, s, ok]);
    if (ok) { if (s < best - 100 && s < 1000) bang(`${san} is accepted (${s}), but the best is ${best}`); continue; }
    const reply = parseUci(r.best), kind = after(q, reply).isCheckmate() ? 'mate' : s < -9000 ? 'matesoon' : s < -150 && best > -100 ? 'lose' : best >= 150 && s < Math.min(150, best / 2) ? 'slip' : best >= 150 && s >= 150 ? 'still' : best < 150 && s >= best - 25 ? 'fine' : 'soft';
    bad.push(`${u}:${kind}:${uciOf(q, reply)}`);
  }
  rows.sort((a, b) => b[1] - a[1]);
  const mine = Math.max(...rows.filter(r => r[2]).map(r => r[1]));
  if (!x.mate && mine < 1000) for (const [san, s, ok] of rows) if (!ok && s > Math.max(100, mine / 2)) out.push(`?  ${san} (${s}) is good too`);
  if (x.mate && !good.size) bang('no checkmate');
  const say = pv => makeSanVariation(pos, pv.slice(0, 9).map(parseUci));
  if (line) {
    let p = pos.clone(); line.forEach((m, i) => { p.play(m); });
    const end = p.isCheckmate() ? 'checkmate' : p.isEnd() ? 'game over' : (await engine.eval(fenOf(p), deep)).score * (p.turn === pos.turn ? 1 : -1);
    if (typeof end === 'number' && end < best - 150 && end < 600) bang(`the line ends at ${end}, but the best is ${best}`);
    // Later moves of the player should be the best ones too, or at least as good.
    p = pos.clone();
    for (let i = 0; i < line.length; i++) {
      if (i && i % 2 === 0) { const b = await engine.eval(fenOf(p), deep), mine = after(p, line[i]); if (!mine.isEnd()) { const v = -(await engine.eval(fenOf(mine), deep - 1)).score; if (v < b.score - 150 && v < 600) bang(`move ${i + 1} of the line (${v}) is worse than ${b.best} (${b.score})`); } }
      p.play(line[i]);
    }
    out.push(`   line: ${x.line} → ${end}`);
  }
  for (const a of x.arrows) if (!/^([a-h][1-8]){2}$/.test(a)) bang('bad arrow ' + a);
  for (const k of ['q', 'hint', 'why', 'soft']) if (!x[k]) bang('no ' + k);
  if (more) more(pos, line || [], bang);
  const head = `${id} ${fenOf(pos)}\n   best ${best}: ${say(top.pv)}\n   ${rows.slice(0, only ? 99 : 6).map(r => (r[2] ? '*' : '') + r[0] + ' ' + r[1]).join(', ')}`;
  console.log([head, ...out].join('\n'));
  if (only) console.log('   ' + bad.join(' '));
  return { id, fen: fenOf(pos), ...(line ? { moves: uciLine(pos, line) } : x.any ? { accept: x.any.split(' ').map(s => uciOf(pos, parseSan(pos, s))) } : { mate: true }), q: x.q, hint: x.hint, why: x.why, soft: x.soft, arrows: x.arrows, bad: bad.join(' ') };
}

// jobs: [[id, exercise], ...]. only: show more and write nothing. file: where the results go, in src. more(pos, line, x, bang): checks
// of its own. extra(x): what else to write down of an exercise.
export async function checkAll({ jobs, only, file, more, extra = () => ({}) }) {
  const results = new Array(jobs.length); let n = 0;
  await Promise.all(Array.from({ length: Math.min(ENGINES, jobs.length) }, async () => {
    const engine = await new Engine().ready();
    while (n < jobs.length) { const i = n++, [id, x] = jobs[i]; try { results[i] = { ...await check(engine, id, x, only, more && ((pos, line, bang) => more(pos, line, x, bang))), ...extra(x) }; } catch (e) { problems++; console.log(`!! ${id}: ${e.message}`); } }
    engine.p.kill();
  }));
  console.log(`${jobs.length} exercises, ${problems} problems`);
  if (!only && !problems) writeFileSync(here + '../src/' + file, '[\n' + results.map(r => JSON.stringify(r)).join(',\n') + '\n]\n');
  process.exit(problems ? 1 : 0);
}
