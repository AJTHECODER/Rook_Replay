// Plays the bots of src/legends.js against the normal bot of the same level and measures how differently they play.
//   node legend-match.mjs tal,normal 1000,1600 40 out.json     (who, levels, games of each, where to save the games)
// Every bot moves as it does on the board page (src/app.js); only the search has a fixed depth instead of a fixed time.
import { spawn } from 'child_process';
import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { attacks } from 'chessops/attacks';
import { makeSan, parseSan } from 'chessops/san';
import { makeUci, parseUci } from 'chessops/util';
import { loadSrc } from './load-src.mjs';

const [WHO = 'normal,tal,capablanca,morphy', LEVELS = '1000', N = '20', OUT] = process.argv.slice(2), DEPTH = 8;
const L = await loadSrc('legends.js'), W = await loadSrc('weak-play.js'), { hanging } = await loadSrc('sacrifice.js');
const json = f => JSON.parse(readFileSync(new URL('../src/' + f, import.meta.url), 'utf8'));
const human = json('human-book.json'), book = json('legend-openings.json');
// This one lives in the board page's script: take it from there, so this always tests what players get.
const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'), fn = name => app.match(new RegExp(`\\nfunction ${name}\\([\\s\\S]*?\\n}\\n`))[0];
const { obviousMoves } = new Function('VALUES', 'makeUci', 'parseUci', fn('obviousMoves') + 'return { obviousMoves };')({ pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 }, makeUci, parseUci);

class Engine {
  constructor() {
    this.p = spawn('node', [fileURLToPath(new URL('../public/engine/stockfish-19-lite-single.js', import.meta.url))], { stdio: ['pipe', 'pipe', 'inherit'] });
    let buf = '';
    this.p.stdout.on('data', d => { buf += d; for (let i; (i = buf.indexOf('\n')) >= 0; buf = buf.slice(i + 1)) if (this.line) this.line(buf.slice(0, i)); });
  }
  send(s) { this.p.stdin.write(s + '\n'); }
  ready() { return new Promise(res => { this.line = l => { if (l.startsWith('readyok')) res(this); }; this.send('uci'); this.send(`setoption name MultiPV value ${W.WEAK_MULTIPV}`); this.send('isready'); }); }
  lines(fen) {
    return new Promise(res => {
      const out = [];
      this.line = l => {
        const m = l.match(/multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)/);
        if (m && !l.includes('bound')) out[m[1] - 1] = { score: { type: m[2], value: +m[3] }, pv: m[4].trim().split(' ') };
        if (l.startsWith('bestmove')) res(out.filter(Boolean));
      };
      this.send('position fen ' + fen); this.send('go depth ' + DEPTH);
    });
  }
}
const cp = s => s.type === 'mate' ? (s.value > 0 ? 2000 : -2000) : Math.max(-2000, Math.min(2000, s.value));
function humanMove(sans, elo) {
  const e = sans.length < human.maxPly && human.pos[sans.join(' ')];
  if (!e) return null;
  let bi = 0; human.bands.forEach((lo, i) => { if (elo >= lo) bi = i; });
  for (const i of [bi, bi - 1, bi + 1, bi - 2, bi + 2]) {
    const part = e.split('|')[i]; if (!part) continue;
    const ms = part.split(' ').map(x => [x.slice(0, x.lastIndexOf(':')), +x.slice(x.lastIndexOf(':') + 1)]);
    let r = Math.random() * ms.reduce((a, m) => a + m[1], 0);
    for (const m of ms) if ((r -= m[1]) <= 0) return m[0];
  }
  return null;
}
const sliders = b => b.occupied.diff(b.pawn).diff(b.king).size();
async function game(engine, who, elo, white) {
  const pos = Chess.default(), sans = [], hist = [], seen = {}, me = white ? 'white' : 'black';
  const S = { sac: 0, bigsac: 0, badsac: 0, offer: 0, checks: 0, swaps: 0, moves: 0, loss: 0, scored: 0, book: 0, can: 0, did: 0, devel: null, castled: 99, pieces25: null, queens25: null, pawns15: null, first: null };
  let result = '1/2-1/2';
  for (let ply = 0; ply < 240; ply++) {
    const o = pos.outcome();
    if (o) { result = o.winner ? (o.winner === 'white' ? '1-0' : '0-1') : result; break; }
    const key = makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ');
    if ((seen[key] = (seen[key] || 0) + 1) >= 3 || pos.halfmoves >= 100) break;
    if (pos.fullmoves === 9 && pos.turn === 'white') S.devel = 4 - [...pos.board[me]].filter(s => ['knight', 'bishop'].includes(pos.board.get(s).role) && s >> 3 === (white ? 0 : 7)).length;
    if (pos.fullmoves === 16 && pos.turn === 'white') S.pawns15 = pos.board.pawn.size();
    if (pos.fullmoves === 26 && pos.turn === 'white') { S.pieces25 = sliders(pos.board); S.queens25 = pos.board.queen.size() >= 2 ? 1 : 0; }
    const mine = pos.turn === me, style = mine && who !== 'normal' ? who : null;
    let move = null, lines = null;
    const san = style ? L.legendBookMove(book, style, pos, ply) : humanMove(sans, elo);
    if (san) { move = parseSan(pos, san); if (mine) S.book++; }
    if (!move) {
      lines = await engine.lines(makeFen(pos.toSetup()));
      const legal = () => [...pos.allDests()].flatMap(([from, ds]) => [...ds].map(to => makeUci({ from, to, promotion: pos.board.get(from).role === 'pawn' && (to >> 3 === 7 || to >> 3 === 0) ? 'queen' : undefined })));
      const parse = u => normalizeMove(pos, parseUci(u)), ob = obviousMoves(pos, hist), hangs = u => { const after = pos.clone(); after.play(parse(u)); return hanging(after, pos.turn) >= 2; };
      const uci = style ? L.pickLegendMove(style, lines, legal(), elo, pos, parse, ob, hangs) : W.pickHumanMove(lines, legal(), elo, ob, hangs);
      move = parse(uci);
      if (mine) {
        const hit = lines.find(l => makeUci(parse(l.pv[0])) === makeUci(move)), loss = hit ? cp(lines[0].score) - cp(hit.score) : null;
        if (loss != null) { S.loss += Math.min(500, loss); S.scored++; }
        // Trades it could start (not a recapture) without losing much, and how often it did.
        const last = hist[hist.length - 1], lastTo = last && last.san.includes('x') ? parseUci(last.uci).to : null;
        const starts = lines.filter(l => cp(lines[0].score) - cp(l.score) < 150 && parseUci(l.pv[0]).to !== lastTo && L.describe(pos, parse(l.pv[0])).swap).map(l => l.pv[0]);
        if (starts.length) { S.can++; if (starts.includes(uci)) S.did++; }
        const d = L.describe(pos, move);
        const offers = d.gives >= 1 && (d.now > d.before || d.takes);
        if (offers && loss != null && loss < 150) { S.offer++; if (d.gives >= 2) S.sac++; if (d.gives >= 3) S.bigsac++; }
        if (offers && d.gives >= 2 && (loss == null || loss >= 150)) S.badsac++;
      }
    }
    const d = L.describe(pos, move), s = makeSan(pos, move);
    if (mine) { S.moves++; if (d.check) S.checks++; if (d.swap) S.swaps++; if (d.castle) S.castled = pos.fullmoves; }
    hist.push({ san: s, uci: makeUci(move) }); sans.push(s); pos.play(move);
  }
  return { who, elo, white, result, score: result === '1/2-1/2' ? .5 : (result === '1-0') === white ? 1 : 0, sans, ...S };
}
const jobs = [];
for (const elo of LEVELS.split(',')) for (let i = 0; i < +N; i++) for (const who of WHO.split(',')) jobs.push([who, +elo, i % 2 === 0]);
const games = [], t0 = Date.now();
await Promise.all([0, 1, 2, 3].map(async () => {
  const e = await new Engine().ready();
  for (let j; (j = jobs.shift());) games.push(await game(e, ...j));
  e.p.kill();
}));
if (OUT) writeFileSync(OUT, JSON.stringify(games));
const avg = (g, k) => { const v = g.map(x => x[k]).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN; };
console.log(`${games.length} games, ${Math.round((Date.now() - t0) / 1000)} s`);
const cols = ['score', 'loss/move', 'sac', 'bigsac', 'offer', 'badsac', 'checks', 'swaps', 'can', 'did%', 'book', 'devel', 'castled%', 'pawns15', 'pieces25', 'queens25%', 'moves'];
console.log(['level', 'bot'.padEnd(11), ...cols.map(c => c.padStart(9))].join(' '));
for (const elo of LEVELS.split(',')) for (const who of WHO.split(',')) {
  const g = games.filter(x => x.who === who && x.elo === +elo);
  const per40 = k => 40 * g.reduce((a, x) => a + x[k], 0) / g.reduce((a, x) => a + x.moves, 0);
  const v = [avg(g, 'score') * 100, g.reduce((a, x) => a + x.loss, 0) / g.reduce((a, x) => a + x.scored, 0), per40('sac'), per40('bigsac'), per40('offer'), per40('badsac'), per40('checks'), per40('swaps'), per40('can'), 100 * avg(g, 'did') / avg(g, 'can'), avg(g, 'book'), avg(g, 'devel'), 100 * g.filter(x => x.castled <= 10).length / g.length, avg(g, 'pawns15'), avg(g, 'pieces25'), 100 * avg(g, 'queens25'), avg(g, 'moves')];
  console.log([String(elo).padEnd(5), who.padEnd(11), ...v.map(x => x.toFixed(2).padStart(9))].join(' '));
}
