// A round of exercises in the chess school, one after the other on one board. Homework exercises explain why the
// right move is good, and show what the other side answers to a wrong one (school-exercises.json, checked with
// Stockfish by tools/check-school.mjs).
import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { parseUci, makeUci } from 'chessops/util';
import { makeSan } from 'chessops/san';
import { Board, sameMove } from './school-board.js';
import { REPORT_THEMES } from './tactic-names.js';
import { stepWords } from './board-keys.js';

export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// The second tap of a double tap, which lands on the button that has just appeared under the finger. The keyboard has no taps.
let lastTap = { t: -1e4 };
export function secondTap(e) {
  if (!e.detail) return false;
  const t = performance.now();
  if (t - lastTap.t < 400 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40) return true;
  lastTap = { t, x: e.clientX, y: e.clientY };
  return false;
}
const $ = id => document.getElementById(id);
export const setup = fen => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
const side = c => c === 'white' ? 'White' : 'Black', other = c => c === 'white' ? 'Black' : 'White';

// What an exercise can be:
//   { fen, moves, accept?, then? }  a line: the player's moves and the answers, one after the other. accept: other
//                                   last moves that work too; then 'mate': the line ends with any checkmate
//   { fen, accept }                 any of these moves
//   { fen, mate: true }             any checkmate
// opp: the first move is the other side's (puzzles). Any checkmate is always right.
export function fromPuzzle(p) { return { fen: p.fen, moves: p.moves, opp: true, themes: p.themes }; }
export function fromLesson(x) {
  const say = { q: x.prompt, hint: x.hint, after: x.after };
  return x.goal === 'line' ? { fen: x.fen, moves: x.moves, accept: x.accept, then: x.then, ...say } : x.goal === 'mate' ? { fen: x.fen, mate: true, ...say } : { fen: x.fen, accept: x.accept, ...say };
}
function matingMove(pos) {
  for (const [from, dests] of pos.allDests()) for (const to of dests) {
    const m = { from, to }; if (pos.board.get(from).role === 'pawn' && (to >> 3 === 7 || to >> 3 === 0)) m.promotion = 'queen';
    const q = pos.clone(); q.play(m); if (q.isCheckmate()) return makeUci(m);
  }
  return null;
}
// The moves that are right at this point of the exercise, best first.
export function answers(it, pos, step) {
  const L = it.moves ? it.moves.length : 0;
  if (step < L) return [it.moves[step], ...(step === L - 1 && !it.then && it.accept || [])];
  if (it.mate || it.then) { const m = matingMove(pos); return m ? [m] : []; }
  return it.moves || step ? [] : it.accept;
}
const over = (it, pos, step) => pos.isCheckmate() || (it.moves ? step >= it.moves.length && !it.then : step > 0);

// Why puzzles from the puzzle collection work: they have no explanation of their own, only a theme.
const IDEA = {
  fork: 'One piece attacks two things at once.', pin: 'A piece could not move without losing something behind it.', skewer: 'A piece had to move away, and something behind it was lost.',
  discoveredAttack: 'Moving one piece opened an attack from another.', hangingPiece: 'A piece was not protected well enough.', deflection: 'A piece was pulled away from its job.',
  mateIn1: 'The king was in check and had no safe square.', backRankMate: 'The king was stuck on its last row.', mateIn2: 'A strong first move led to checkmate.',
};
function afterPuzzle(it) {
  const theme = Object.keys(IDEA).find(t => it.themes.includes(t)), pos = setup(it.fen);
  const sans = it.moves.map(u => { const m = parseUci(u), s = makeSan(pos, m); pos.play(m); return s; }).slice(1);
  return `${theme ? `<h2>${esc(REPORT_THEMES[theme][0])}</h2><p>${IDEA[theme]}</p>` : '<h2>The answer</h2>'}<p style="margin:0" class="muted">The moves: ${esc(sans.join(' '))}</p>`;
}

let round = 0; // a new round, or stopDrill, ends the one before
export const stopDrill = () => { round++; };

// o: { items } or { pick(n, marks) } (may be a promise), count, from (start at this exercise), had (the marks of the ones before it), strict (one try and no
// help), word, onMark(item, ok, n), onEnd(marks), onIdea(ok): the first move of an exercise with a `why` was found,
// near: the task stands right below the status already,
// closing: the buttons after an exercise, in place of Next or Finish. Returns what the buttons do, by name.
export function drill(o) {
  const my = ++round, here = () => my === round;
  let turnNo = 0; // starting a position again drops whatever was still about to happen on the board
  const later = (f, ms) => { const t = turnNo; setTimeout(() => { if (here() && t === turnNo) f(); }, ms); };
  const count = o.count || o.items.length, marks = (o.had || []).slice(0, o.from || 0);
  let p = o.from || 0, it, pos, step, missed, saved, loading = false;
  const bd = Board($('board'), { onMove: move });
  const status = (text, kind = '') => { $('st').textContent = text; $('st').className = 'status ' + kind; };
  const buttons = list => { $('btns').innerHTML = list.map(([k, name, main]) => `<button data-a="${k}" class="${main ? 'primary' : ''}">${name}</button>`).join(''); };
  const HELP = [['hint', 'Hint'], ['show', 'Show me']];
  const play = u => { const m = parseUci(u); const to = u.slice(2, 4); pos.play(sameKind(m)); bd.S.last = [u.slice(0, 2), to]; bd.draw(); };
  // 'e1g1' as a king's two steps is not how chessops writes castling, but it takes the rook's square.
  const sameKind = m => { const k = pos.board.get(m.from); if (k && k.role === 'king' && Math.abs((m.from & 7) - (m.to & 7)) === 2 && !pos.dests(m.from).has(m.to)) return { from: m.from, to: (m.to & 7) > (m.from & 7) ? m.to + 1 : m.to - 2 }; return m; };
  const sanOf = (at, u) => { const keep = pos; pos = at; const s = makeSan(at, sameKind(parseUci(u))); pos = keep; return s; };
  const askText = () => esc(it.q || 'Find the best move. Tap a piece, then a square, or drag it.');

  // On a phone the card with the task is below the board, so the bar above the board says it.
  const task = () => !o.near && window.innerWidth < 820 && it.q;

  function dots() {
    $('prog').innerHTML = `<b>${o.word || 'Puzzle'} ${Math.min(p + 1, count)} of ${count}</b><div class="dots">${Array.from({ length: count }, (_, i) => `<i class="${marks[i] === 1 || i < (o.from || 0) && marks[i] == null ? 'ok' : marks[i] === 0 ? 'no' : i === p ? 'now' : ''}"></i>`).join('')}</div>`;
    stepWords($('prog').lastChild, marks);
  }
  function begin() { // the position, ready for the player
    turnNo++; pos = setup(it.fen); step = 0; bd.arrows([]);
    const me = it.opp ? (pos.turn === 'white' ? 'black' : 'white') : pos.turn;
    bd.set(pos, me === 'black');
    $('say').innerHTML = `<p style="margin:0">${askText()}</p>`;
    buttons(o.strict ? [['pass', 'I don’t know']] : HELP);
    const turn = () => { bd.S.live = true; status(task() || `Your move. You are ${side(me)}.`); };
    bd.S.live = false;
    if (it.opp) { status('Watch the other side move…'); later(() => { play(it.moves[step++]); turn(); }, 700); } else turn();
  }
  async function load() {
    if (loading) return;
    if (p >= count) return end();
    loading = true; bd.S.live = false; $('btns').innerHTML = '';
    const n = p, x = o.pick ? await o.pick(n, marks) : o.items[n];
    if (!here()) return;
    loading = false;
    if (!x) { status('The puzzles could not be loaded. Check your connection.', 'bad'); buttons([['next', 'Try again', 1]]); return; }
    it = x; missed = saved = false; dots(); begin();
  }
  function close(ok) { // this exercise is finished
    if (saved) return; saved = true;
    bd.S.live = false; bd.S.hint = bd.S.sel = null; marks[p] = ok ? 1 : 0; dots();
    if (o.onMark) o.onMark(it, marks[p], p);
    p++;
    if (it.themes) $('say').innerHTML = afterPuzzle(it); else if (it.after) $('say').innerHTML = `<p style="margin:0">${esc(it.after)}</p>`;
    buttons(o.closing || [['next', p < count ? 'Next' : 'Finish', 1]]); bd.draw();
  }
  function solved() { status(missed ? 'Solved, with some help' : 'Correct!', 'good'); close(!missed); }
  const GOOD = ['Good eye.', 'Yes, that’s the move.', 'Well seen.', 'Exactly.'];
  function explain() { // after the first move of a homework exercise
    bd.S.live = false; bd.S.hint = null; bd.draw();
    status(missed ? 'Now you know the idea.' : GOOD[p % GOOD.length], 'good'); bd.arrows(it.arrows || []);
    $('say').innerHTML = `<h2>Why it works</h2><p style="margin:0">${esc(it.why)}</p>`;
    if (o.onIdea) o.onIdea(!missed);
    if (over(it, pos, step)) close(!missed); else buttons([['goon', 'Play it out', 1]]);
  }
  function reply(ms) { // the other side answers inside a line
    bd.S.live = false;
    later(() => { bd.arrows([]); play(it.moves[step++]); if (over(it, pos, step)) return solved(); bd.S.live = true; status('Your move again'); }, ms);
  }
  function right() {
    step++;
    if (it.why && step === 1) return explain();
    if (over(it, pos, step)) return solved();
    status('Good move', 'good'); reply(650);
  }
  function move(u) {
    const list = answers(it, pos, step), piece = u.length === 5 && list.find(a => a.slice(0, 4) === u.slice(0, 4));
    if (piece) u = piece; // the board always makes a queen; a few puzzles need another piece
    const before = pos.clone(), m = sameKind(parseUci(u));
    const after = before.clone(); after.play(m);
    if (after.isCheckmate() || list.some(a => sameMove(before, makeUci(m), a))) { play(u); bd.arrows([]); return right(); }
    if (o.strict) return fail('Not that one');
    if (it.why && !step) return wrong(u, before);
    missed = true; bd.S.wrong = u.slice(2, 4); status(`Not that one. ${task() || 'Try again.'}`, 'bad');
    later(() => { bd.S.wrong = null; bd.draw(); }, 700);
  }
  function wrong(u, before) { // show what the other side answers, and why the move is not the one
    const [, kind = 'soft', best] = (it.bad.split(' ').find(b => b.split(':')[0] === u) || u).split(':');
    const me = before.turn, foe = other(me), san = sanOf(before, u); play(u);
    const ans = best && sanOf(pos, best), again = `Look again: ${it.hint}`, good = kind === 'still' || kind === 'fine';
    if (!good) missed = true;
    const text = {
      draw: `After ${san} the game is a draw: ${pos.isStalemate() ? 'the king is not in check but has no move. That is stalemate' : 'nobody can win any more'}. ${again}`,
      mate: `After ${san}, ${foe} plays ${ans} and it is checkmate.`,
      matesoon: `After ${san}, ${foe} answers ${ans} and checkmate follows soon.`,
      lose: `After ${san}, ${foe}’s best answer is ${ans}. Now ${foe} is clearly ahead. ${again}`,
      slip: `After ${san}, ${foe} answers ${ans}. Your big chance is gone. ${again}`,
      still: `${san} is good for you too, so it doesn’t count as a miss. But there is a better move. ${again}`,
      fine: `${san} is fine too, so it doesn’t count as a miss. But this exercise is about something else. ${again}`,
      soft: `${san} is not a big mistake, but ${it.soft}.`,
    }[kind];
    bd.S.live = false; status(good ? 'Good, but look for another move' : 'Not that one', good ? '' : 'bad');
    $('say').innerHTML = `<h2>${good ? 'Almost' : 'What goes wrong'}</h2><p style="margin:0">${esc(text)}</p>`;
    buttons([['back', 'Try again', 1]]); bd.draw();
    if (best && !good && kind !== 'soft') later(() => { play(best); bd.arrows([best]); }, 600);
  }
  function fail(text) { const a = answers(it, pos, step)[0]; status(text, 'bad'); if (a) play(a); close(false); }
  function end() { bd.arrows([]); bd.S.live = false; $('prog').innerHTML = ''; $('btns').innerHTML = ''; o.onEnd(marks, status); }
  const free = () => bd.S.live && !saved;

  load();
  return {
    next: load,
    goon() { buttons(HELP); reply(300); },
    back: begin,
    pass() { if (free()) fail('That’s fine'); },
    hint() {
      const a = free() && answers(it, pos, step)[0]; if (!a) return;
      missed = true; bd.S.sel = null; bd.S.hint = a.slice(0, 2); bd.draw();
      if (it.hint) $('say').innerHTML = `<p>${askText()}</p><p style="margin:0" class="good">${esc(it.hint)}</p>`;
      status('Move the piece on the blue square');
    },
    show() { const a = free() && answers(it, pos, step)[0]; if (!a) return; missed = true; bd.S.sel = bd.S.hint = null; play(a); right(); },
    // For the tests: the exercise on the board and what it wants now.
    get now() { return { item: it, step, answer: it && !saved ? answers(it, pos, step)[0] : null, live: free(), n: p }; },
  };
}
