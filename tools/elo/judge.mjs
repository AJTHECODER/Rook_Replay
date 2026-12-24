// Stockfish's look at every judged move in games.json, written to judged-<part>.jsonl.   node judge.mjs <part> <parts>
// l: how the 10 best moves score (+ or - for a mate), i: which of them was played (-1: none), n: how many legal moves,
// o: which of them are obvious, like taking back (see obviousMoves in app.js).
import { readFileSync, appendFileSync } from 'fs';
import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeSan, parseSan } from 'chessops/san';
import { makeUci } from 'chessops/util';
import { Engine } from './engine.mjs';
import { S } from './site.mjs';

const [part, parts] = process.argv.slice(2).map(Number), SKIP = 5;
const engine = new Engine(); await engine.init({ MultiPV: 10 });
const games = JSON.parse(readFileSync('games.json', 'utf8'));
for (let g = part; g < games.length; g += parts) {
  const { sans, ...game } = games[g], pos = Chess.default(), mv = [], history = [];
  for (const [ply, san] of sans.entries()) {
    const move = parseSan(pos, san); if (!move) break;
    const n = [...pos.allDests().values()].reduce((a, d) => a + d.size(), 0);
    if (pos.turn[0] === game.color && ply >= 2 * SKIP && n > 1) {
      const { lines } = await engine.search(makeFen(pos.toSetup()), 'depth 11'), uci = makeUci(move), clear = S.obviousMoves(pos, history);
      mv.push({ n, l: lines.map(x => (x.score.type === 'mate' ? (x.score.value > 0 ? '+' : '-') : x.score.value)), i: lines.findIndex(x => x.pv[0] === uci), o: lines.flatMap((x, k) => (clear.includes(x.pv[0]) ? [k] : [])) });
    }
    history.push({ san: makeSan(pos, move), uci: makeUci(move) });
    pos.play(move);
  }
  appendFileSync(`judged-${part}.jsonl`, JSON.stringify({ ...game, mv }) + '\n');
}
engine.quit();
