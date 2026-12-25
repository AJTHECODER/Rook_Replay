// The endgame ladder (/endgames/ladder): ten endgames that are proven wins, each played out against the computer. Winning one opens
// the next. With so few pieces every position is solved, so the endgame tablebase answers for Black with the move that holds out
// longest, and tells at once when a move gives the win away. When it can't be reached, Stockfish defends.
// Nothing here is saved as a game, so it never touches ratings, badges or the count of brilliant moves.
import { normalizeMove } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { parseUci } from 'chessops/util';
import { Board } from './school-board.js';
import { promoKeys } from './board-keys.js';
import { pieceImg } from './style.js';
import { countUse } from './count-use.js';
import { setup, keyOf, ending } from './won-core.js';
import { STEPS, stepById, reached, isLost, isWon, toughest, winners } from './endgame-ladder-core.js';

const $ = id => document.getElementById(id);
const REPLY = 250000; // positions Stockfish looks at for its move
const GONE = 60; // without the tablebase: the win is gone when Stockfish sees less than this for the player, twice in a row

// ---------------------------------------------------------------- the defender
const tables = new Map();
// The tablebase's answer for a position, or null when there is none.
async function table(pos) {
  const fen = makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ') + ' 0 1';
  if (tables.has(fen)) return tables.get(fen);
  for (let i = 0; i < 2; i++) {
    try {
      const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 6000);
      const r = await fetch('/api/tablebase?fen=' + encodeURIComponent(fen), { credentials: 'same-origin', signal: stop.signal }).finally(() => clearTimeout(timer));
      if (r.ok) { const t = await r.json(); if (!t.moves || !t.moves.length) return null; tables.set(fen, t); return t; }
      if (r.status !== 503) return null;
    } catch (e) { return null; }
    await later(1200);
  }
  return null;
}
const engine = {
  w: null, waiting: null,
  // The best move after these moves, and its score for the side to move.
  ask(fen, moves) {
    return new Promise((ok, no) => {
      if (!this.w) {
        this.w = new Worker('/engine/stockfish-19-lite-single.js'); this.w.onerror = () => this.fail(); this.w.postMessage('uci');
        this.w.onmessage = e => {
          const l = String(e.data), x = this.waiting; if (!x) return;
          const m = l.match(/ score (cp|mate) (-?\d+) (?!lowerbound|upperbound)/); if (m) x.cp = m[1] === 'cp' ? +m[2] : m[2] > 0 ? 10000 : -10000;
          if (l.startsWith('bestmove')) { this.waiting = null; clearTimeout(x.timer); x.ok({ move: l.split(' ')[1], cp: x.cp }); }
        };
      }
      if (this.waiting) this.fail(false); // an answer nobody waits for any more
      if (!this.w) { this.ask(fen, moves).then(ok, no); return; }
      this.waiting = { ok, no, cp: 0, timer: setTimeout(() => this.fail(), 60000) }; // the first time it also has to load
      this.w.postMessage('ucinewgame'); this.w.postMessage(`position fen ${fen} moves ${moves.join(' ')}`); this.w.postMessage(`go nodes ${REPLY}`);
    });
  },
  fail() { const x = this.waiting; this.waiting = null; if (this.w) this.w.terminate(); this.w = null; if (x) { clearTimeout(x.timer); x.no(new Error('Stockfish stopped')); } },
};
// Black's answer: { move }, or { gone: true } when the player's last move gave the win away.
async function defend() {
  const t = await table(pos);
  if (t) { if (!isLost(t)) return { gone: true, lost: isWon(t) }; const move = toughest(t); if (move) return { move }; }
  const r = await engine.ask(S.fen, T.moves);
  if (!t) { T.low = -r.cp < GONE ? (T.low || 0) + 1 : 0; if (T.low > 1) return { gone: true }; }
  return { move: r.move };
}

// ---------------------------------------------------------------- what a player has done
// P[step]: { tries, won (which try, 0: not yet), moves (the shortest win), line (that win), now (the moves so far), sent }
const LOCAL = 'cb-endgame-ladder';
let P = {}, guest = true;
try { const x = JSON.parse(localStorage.getItem(LOCAL) || '{}'); for (const s of STEPS) if (x && x[s.id] && x[s.id].tries >= 0) P[s.id] = x[s.id]; } catch (e) {}
const mine = id => P[id] || (P[id] = { tries: 0, won: 0, moves: 0, line: null, now: null, sent: true });
// Another tab may have won meanwhile: what it saved counts too.
const keep = () => { try {
  const x = JSON.parse(localStorage.getItem(LOCAL) || '{}') || {};
  for (const s of STEPS) if (x[s.id] && x[s.id].tries > 0) {
    const m = mine(s.id), o = x[s.id]; if (o.tries > m.tries) { m.tries = o.tries; m.sent = o.sent; }
    if (o.won) { m.won = m.won ? Math.min(m.won, o.won) : o.won; if (!m.moves || o.moves < m.moves) { m.moves = o.moves; m.line = o.line; } }
  }
  localStorage.setItem(LOCAL, JSON.stringify(P));
} catch (e) {} };
const won = id => !!(P[id] && P[id].won);
// How many steps can be played: all that are won, and the one after them.
const open = () => { const i = STEPS.findIndex(s => !won(s.id)); return i < 0 ? STEPS.length : i + 1; };
async function api(body) {
  const r = await fetch('/api/endgame-ladder', { credentials: 'same-origin', ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  if (r.status === 401) return null;
  if (!r.ok) throw new Error('not saved');
  return r.json();
}
// The server's steps and the ones in this browser: the most tries, the earliest win and the shortest one count.
function take(j) {
  guest = false;
  for (const s of j.steps) {
    const m = mine(s.step); m.tries = Math.max(m.tries, s.tries);
    if (s.won) { m.won = m.won ? Math.min(m.won, s.won) : s.won; m.moves = m.moves ? Math.min(m.moves, s.moves) : s.moves; }
  }
}
// A result that couldn't be sent (no internet, no account yet) goes the next time the page opens.
async function send(id) {
  const m = mine(id); m.sent = false; keep();
  try { const j = await api({ step: id, tries: m.tries, won: m.won, line: m.line || [] }); if (j) { m.sent = true; take(j); keep(); } } catch (e) {}
}

// ---------------------------------------------------------------- the game
// S: the step. T: the try that is being played (moves: like "e2e4"). turn: goes up when a try starts, so that a late answer is ignored.
let S = null, T = null, pos, start, me, seen, bd, turn = 0, promo = null;
const later = ms => new Promise(ok => setTimeout(ok, ms));
const status = (text, kind = '') => { $('st').textContent = text; $('st').className = kind; };
const number = i => `${(i >> 1) + 1}${i % 2 ? '…' : '.'}`; // White, the player, always starts
const place = () => STEPS.indexOf(S);
const hint = () => { const n = mine(S.id).tries; return n && !won(S.id) ? 'Hint: ' + S.hints[Math.min(n, S.hints.length) - 1] : ''; };

function push(u) {
  const m = normalizeMove(pos, parseUci(u)), san = makeSan(pos, m);
  pos.play(m); seen.set(keyOf(pos), (seen.get(keyOf(pos)) || 0) + 1);
  T.moves.push(u); T.sans.push(san);
}
function put(moves) {
  turn++; promo = null; pos = start.clone(); seen = new Map([[keyOf(pos), 1]]); T = { moves: [], sans: [], end: null };
  for (const u of moves) push(u);
  bd.set(pos, me === 'black'); show();
}
function show() {
  const last = T.moves[T.moves.length - 1]; bd.S.pos = pos; bd.S.last = last ? [last.slice(0, 2), last.slice(2, 4)] : [];
  bd.S.live = !T.end && pos.turn === me && !promo; bd.draw();
  $('moves').innerHTML = T.sans.map((s, i) => `${i % 2 ? '' : `<i>${number(i)}</i> `}${s}`).join(' '); $('moves').scrollTop = 1e6;
  $('promo').hidden = !promo;
  if (promo) $('promo').innerHTML = `<h2>Turn the pawn into a</h2><div class="promo">${['queen', 'rook', 'bishop', 'knight'].map(r => `<button data-promo="${r === 'knight' ? 'n' : r[0]}" aria-label="${r}"><img alt="" src="${pieceImg(me, r)}"></button>`).join('')}</div><button data-a="unpromo">Cancel</button>`;
}
// The last text may be a hint, which gets a line in front of it.
const say = (...texts) => { $('say').replaceChildren(...texts.filter(Boolean).map((t, i) => Object.assign(document.createElement('p'), { textContent: t, className: t.startsWith('Hint: ') ? 'tip' : i ? 'muted' : '' }))); };
const buttons = list => { $('btns').innerHTML = list.filter(Boolean).map(([k, name, first]) => (k.startsWith('/') ? `<a class="btn" href="${k}">${name}</a>` : `<button data-a="${k}" class="${first ? 'primary' : ''}">${name}</button>`)).join(''); };

function ladder() {
  const n = open();
  $('ladder').innerHTML = STEPS.map((s, i) => { const m = P[s.id] || {}, shut = i >= n; return `<li class="${s === S ? 'on ' : ''}${m.won ? 'ok' : ''}"><button data-step="${s.id}"${shut ? ' disabled' : ''}${s === S ? ' aria-current="step"' : ''}><b aria-hidden="true">${m.won ? '✓' : i + 1}</b>${s.name}<span>${m.won ? `${m.moves} moves` : shut ? '<i aria-label="locked" role="img">🔒</i>' : ''}</span></button></li>`; }).reverse().join('');
}
function openStep(id) {
  S = stepById(id); start = setup(S.fen); me = start.turn; const m = mine(id);
  $('name').textContent = `${place() + 1}. ${S.name}`;
  put(m.now || []); ladder(); ready(); if (pos.turn !== me) answer(); // the page was closed before Black's move
}
function ready() {
  const m = mine(S.id);
  status(pos.turn === me ? 'Your move. You are White.' : 'The computer is thinking…');
  say(S.task, m.won ? `You won this one on try ${m.won}. Your best: ${m.moves} moves.` : hint() || (place() ? '' : 'It’s a proven win, and the computer defends as well as it can.'));
  buttons([T.moves.length > 0 && ['restart', 'Start again']]);
}
async function moved(u) {
  const p = pos.board.get(parseUci(u).from);
  if (p.role === 'pawn' && u.length === 5 && !(promo && promo.sure)) { promo = { u: u.slice(0, 4) }; show(); promo.close = promoKeys(bd.keys, $('promo'), () => {}); return; }
  promo = null; push(u); store(); show(); await answer();
}
function store() { mine(S.id).now = T.end || !T.moves.length ? null : T.moves; keep(); }
async function answer() {
  const my = turn, over = ending(pos, me, seen);
  if (over) return finish(over);
  ready(); const t = performance.now(); let r;
  try { r = await defend(); } catch (e) {
    if (my === turn) { status('The computer didn’t answer.', 'bad'); buttons([['again', 'Ask it again', 1], ['restart', 'Start again']]); } return;
  }
  if (my !== turn) return;
  if (r.gone) return finish({ won: false, why: r.lost ? 'lost' : 'gone' });
  await later(Math.max(0, 550 - (performance.now() - t))); if (my !== turn) return;
  push(r.move);
  const end = ending(pos, me, seen) || (reached(pos, me, S.goal) ? { won: true, why: 'goal' } : null);
  if (end) { show(); return finish(end); }
  store(); show(); ready();
}

// ---------------------------------------------------------------- the end of a try
const WHY = {
  checkmate: 'Black checkmated you.', stalemate: 'Stalemate: a draw. The king has no move, but it isn’t in check.', material: 'A draw: there aren’t enough pieces left for checkmate.',
  repetition: 'A draw: the same position came up three times.', fifty: 'A draw: 50 moves without a capture or a pawn move.', gone: 'The win is gone. Black can hold a draw now.', lost: 'The win is gone. Now Black is winning.',
};
async function finish(end) {
  T.end = end; const m = mine(S.id), my = turn, new_ = end.won && !m.won, n = Math.ceil(T.moves.length / 2), i = place(); m.tries++;
  if (end.won) { if (!m.won) m.won = m.tries; if (!m.moves || n < m.moves) { m.moves = n; m.line = T.moves.slice(); } }
  store(); show(); ladder(); if (new_ && guest) countUse('guest-endgame-ladder');
  if (end.won) {
    const top = open() === STEPS.length && won(STEPS[STEPS.length - 1].id), next = STEPS[i + 1];
    status(end.why === 'checkmate' ? 'Checkmate!' : 'That’s a win!', 'good');
    say(top && (new_ || !next) ? 'You are at the top of the ladder. All ten are won!' : new_ ? `You climbed to step ${i + 2}.` : 'Won again.', `${n} moves, ${m.tries === 1 ? 'on your first try' : `on try ${m.tries}`}.`);
    buttons([next && ['next', 'Next step', 1], ['restart', 'Play it again', !next]]); send(S.id); return;
  }
  status(WHY[end.why], 'bad'); say(hint());
  buttons([['restart', 'Try again', 1], S.learn && ['/endgames?l=' + S.learn, 'Learn the idea']]); send(S.id);
  // Which move did it, and what would have kept the win? Only the tablebase knows for sure.
  if (end.why === 'repetition' || end.why === 'fifty' || end.why === 'checkmate') return;
  const k = T.moves.length - 1 - (T.moves.length % 2 ? 0 : 1), before = start.clone(); for (const u of T.moves.slice(0, k)) before.play(normalizeMove(before, parseUci(u)));
  const t = await table(before), good = t && winners(t); if (my !== turn || !good || !good.length || good.some(w => w.uci === T.moves[k])) return;
  say(`${number(k)} ${T.sans[k]} let it slip. ${makeSan(before, normalizeMove(before, parseUci(good[0].uci)))} ${good.length === 1 ? 'was the only move that kept' : 'would have kept'} the win.`, hint());
}

const ACT = {
  // Giving up a game that is still going counts as a try, so the next one comes with a hint.
  restart() { const m = mine(S.id); if (!T.end && T.moves.length) { m.tries++; send(S.id); } m.now = null; keep(); put([]); ladder(); ready(); },
  next() { openStep(STEPS[place() + 1].id); },
  again: () => answer(),
  unpromo() { promo.close(); promo = null; show(); },
};
if (matchMedia('(max-width:920px)').matches) document.querySelector('.mid').before($('st')); // one column: what to do stands above the board
document.querySelector('main').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.promo) { const u = promo.u + d.promo; promo.sure = true; promo.close(); moved(u); }
  else if (d.step) { if (d.step !== S.id) { openStep(d.step); if (matchMedia('(max-width:760px)').matches) $('board').scrollIntoView({ block: 'center' }); } }
  else if (d.a) ACT[d.a]();
};

bd = Board($('board'), { onMove: moved });
const first = () => STEPS[Math.min(open(), STEPS.length) - 1].id;
openStep(first());
(async () => {
  try {
    const j = await api(); if (!j) return;
    take(j); for (const s of STEPS) if (P[s.id] && P[s.id].tries && !P[s.id].sent) await send(s.id);
    // Another device may have climbed higher.
    keep(); if (!T.moves.length && !T.end && S.id !== first()) openStep(first()); else ladder();
  } catch (e) { /* no internet: go on with what the browser knows */ }
})();
// For the tests.
window.__ladder = { STEPS, get now() { return { step: S.id, turn: pos.turn, me, moves: [...T.moves], end: T.end, mine: { ...mine(S.id) }, open: open() }; }, load(moves) { put(moves); store(); ready(); } };
