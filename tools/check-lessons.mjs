// Checks the two-minute lessons with Stockfish and writes src/short-lessons.json for the page.
//   node check-lessons.mjs       checks all of them (a few minutes) and writes the file
//   node check-lessons.mjs 12    checks one, shows more, and writes nothing
// What Stockfish checks is in check-exercises.mjs. On top of that: a text that says "your rook on d1" is only right if that
// piece stands there at some point of the lesson, and no position may be in the training map or the lessons already.
import { readFileSync } from 'fs';
import { parseSquare } from 'chessops/util';
import LESSONS from './short-lessons.mjs';
import { checkAll } from './check-exercises.mjs';
import { makeFen } from 'chessops/fen';

const only = process.argv[2], read = f => JSON.parse(readFileSync(new URL('../src/' + f, import.meta.url), 'utf8'));
const board = fen => fen.split(' ')[0], used = new Set([...read('school-exercises.json'), ...read('lesson-data.json').flatMap(l => l.exercises)].map(x => board(x.fen)));
const ROLE = 'king|queen|rook|bishop|knight|pawn', MAX = { title: 45, idea: 260, q: 130, hint: 120, why: 330 };

function words(pos, line, x, bang) {
  const at = [pos.clone()], p = pos.clone(), me = pos.turn; for (const m of line) { p.play(m); at.push(p.clone()); }
  for (const [k, max] of Object.entries(MAX)) if (!x[k] || x[k].length > max) bang(`${k} is ${x[k] ? 'too long: ' + x[k].length : 'missing'}`);
  for (const k of ['q', 'hint', 'why']) for (const [text, whose = '', role, sq] of x[k].matchAll(new RegExp(`\\b(?:(your|white|black|White’s|Black’s) )?(?:own |other )?(${ROLE}) on ([a-h][1-8])`, 'gi'))) {
    const colour = /your/i.test(whose) ? me : /white/i.test(whose) ? 'white' : /black/i.test(whose) ? 'black' : null;
    if (!at.some(q => { const y = q.board.get(parseSquare(sq)); return y && y.role === role.toLowerCase() && (!colour || y.color === colour); })) bang(`${k}: "${text}" is not on the board`);
  }
  if (used.has(board(makeFen(pos.toSetup())))) bang('this position is used already'); used.add(board(makeFen(pos.toSetup())));
}
checkAll({ jobs: LESSONS.map((x, i) => [String(i + 1), x]).filter(([id]) => !only || id === only), only, file: 'short-lessons.json', more: words, extra: ({ title, idea, bad }) => ({ title, idea, ...(bad && { bad }) }) });
