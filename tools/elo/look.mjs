// Stockfish's look at positions real people had (from people.py), for calibrate.mjs: what each legal move loses, and what
// the bots know about the position.   node look.mjs <part> <parts> people.jsonl > look-<part>.jsonl
import { readFileSync } from 'fs';
import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeSan, parseSan } from 'chessops/san';
import { makeUci, parseUci } from 'chessops/util';
import { Engine } from './engine.mjs';
import { S } from './site.mjs';

const [part, parts] = process.argv.slice(2, 4).map(Number), engine = new Engine(); await engine.init({ MultiPV: 10 });
const games = readFileSync(process.argv[4], 'utf8').trim().split('\n').map(l => JSON.parse(l));
for (const [k, g] of games.entries()) {
  if (k % parts !== part) continue;
  const pos = Chess.default(), history = [];
  let mine = 0, over = 0; // over: how many looks in a row the game was decided
  for (const [ply, san] of g.sans.entries()) {
    const move = parseSan(pos, san); if (!move || over >= 3) break;
    const legal = [...pos.allDests()].flatMap(([from, to]) => [...to].map(t => makeUci({ from, to: t, promotion: pos.board.get(from).role === 'pawn' && (t >> 3 === 7 || t >> 3 === 0) ? 'queen' : undefined })));
    // From the 6th move on, every second move.
    if (pos.turn[0] === g.color && ply >= 10 && legal.length > 1 && mine++ % 2 === 0) {
      const fen = makeFen(pos.toSetup()), key = u => makeUci(normalizeMove(pos, parseUci(u)));
      const { lines } = await engine.search(fen, 'depth 11'), top = S.chance(lines[0].score);
      if (top > 0.9 || top < 0.1) over++; else {
        over = 0;
        const loss = {}; for (const l of lines) loss[key(l.pv[0])] = top - S.chance(l.score);
        engine.send('setoption name MultiPV value 80');
        for (const l of (await engine.search(fen, 'depth 9')).lines) loss[key(l.pv[0])] ??= Math.max(0, top - S.chance(l.score));
        engine.send('setoption name MultiPV value 10');
        const hangs = legal.filter(u => { const after = pos.clone(); after.play(normalizeMove(pos, parseUci(u))); return S.hanging(after, pos.turn) >= 2; });
        console.log(JSON.stringify({ who: g.who, game: k, lines: lines.map(l => ({ score: l.score, pv: [l.pv[0]] })), loss: legal.map(u => +(loss[key(u)] ?? 0).toFixed(3)), legal, hangs,
          obvious: S.obviousMoves(pos, history), played: legal.findIndex(u => key(u) === makeUci(move)), fullmove: pos.fullmoves, endgame: S.isEndgame(pos) }));
      }
    }
    history.push({ san: makeSan(pos, move), uci: makeUci(move) }); pos.play(move);
  }
}
engine.quit();
