// Win the won game (/won-game): every day the same winning position for everybody, to be played to checkmate against
// Stockfish. When the win slips away, the page shows which move did it and what was better.
// Save the draw (/won-game?save) is its mirror on the same page: a position that looks lost, to be held to a draw.
// Nothing here is saved as a game, so it never touches ratings, badges or the count of brilliant moves.
import { normalizeMove } from 'chessops/chess';
import { makeSan } from 'chessops/san';
import { parseUci } from 'chessops/util';
import { Board } from './school-board.js';
import { secondTap } from './school-drill.js';
import { pieceImg } from './style.js';
import { promoKeys } from './board-keys.js';
import { winPct } from './review.js';
import { dayKey, addDays } from './daily.js';
import { countUse } from './count-use.js';
import { wonGameOf, savedDrawOf, weekday, setup, keyOf, ending, offersDraw, aheadText } from './won-core.js';

const $ = id => document.getElementById(id);
const SAVE = new URLSearchParams(location.search).has('save'), dayOf = SAVE ? savedDrawOf : wonGameOf;
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], WEEK = 7;
const REPLY = 250000, LOOK = 700000; // positions Stockfish looks at: for its own move, and to find what was better
const GONE = 60; // the win is gone when Stockfish sees less than this for the player (in hundredths of a pawn), twice in a row
const LOST = -400; // and the draw is gone when it sees less than this. Lower than it could be: a fortress can look worse than it is

// ---------------------------------------------------------------- Stockfish
// It gets a fixed number of positions to look at, not a time, so that everyone meets the same defender on any device.
const engine = {
  w: null, waiting: null, queue: Promise.resolve(),
  start() {
    this.w = new Worker('/engine/stockfish-19-lite-single.js');
    this.w.onerror = () => this.fail();
    this.w.onmessage = e => {
      const l = String(e.data), x = this.waiting; if (!x) return;
      const m = l.match(/ score (cp|mate) (-?\d+) (?!lowerbound|upperbound)/); if (m) x.cp = m[1] === 'cp' ? +m[2] : m[2] > 0 ? 10000 - m[2] : -10000 - m[2];
      if (l.startsWith('bestmove')) { this.waiting = null; clearTimeout(x.timer); x.ok({ move: l.split(' ')[1], cp: x.cp }); }
    };
    this.w.postMessage('uci');
  },
  fail() { const x = this.waiting; this.waiting = null; if (this.w) this.w.terminate(); this.w = null; if (x) { clearTimeout(x.timer); x.no(new Error('Stockfish stopped')); } },
  // The best move after these moves, and its score for the side to move.
  ask(fen, moves, nodes) {
    const run = () => new Promise((ok, no) => {
      if (!this.w) this.start();
      this.waiting = { ok, no, cp: 0, timer: setTimeout(() => this.fail(), 60000) }; // the first time it also has to load
      this.w.postMessage('ucinewgame'); this.w.postMessage(`position fen ${fen}${moves.length ? ' moves ' + moves.join(' ') : ''}`); this.w.postMessage(`go nodes ${nodes}`);
    });
    const p = this.queue.then(run, run); this.queue = p.catch(() => {}); return p;
  },
};

// ---------------------------------------------------------------- what a player has done
// P[day]: { tries, won (which try, 0: not yet), moves (the shortest win), line (that win), now: { moves, cps }, sent }
const LOCAL = SAVE ? 'cb-saved-draw' : 'cb-won-game', today = dayKey(), week = Array.from({ length: WEEK }, (_, i) => addDays(today, i - WEEK + 1));
let P = {}, guest = true, crowd = null;
try { const x = JSON.parse(localStorage.getItem(LOCAL) || '{}'); for (const d of week) if (x && x[d] && x[d].tries >= 0) P[d] = x[d]; } catch (e) {}
const mine = d => P[d] || (P[d] = { tries: 0, won: 0, moves: 0, line: null, now: null, sent: true });
// Another tab may have won meanwhile: what it saved counts too.
const keep = () => { try {
  const x = JSON.parse(localStorage.getItem(LOCAL) || '{}') || {};
  for (const d of week) if (x[d] && x[d].tries > 0) {
    const m = mine(d), o = x[d]; if (o.tries > m.tries) { m.tries = o.tries; m.sent = o.sent; }
    if (o.won) { m.won = m.won ? Math.min(m.won, o.won) : o.won; if (!m.moves || o.moves < m.moves) { m.moves = o.moves; m.line = o.line; } }
  }
  localStorage.setItem(LOCAL, JSON.stringify(P));
} catch (e) {} };
async function api(d, body) {
  const r = await fetch(`/api/won-game?day=${d}${SAVE ? '&save=1' : ''}`, { credentials: 'same-origin', ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  if (r.status === 401) return null;
  if (!r.ok) throw new Error('not saved');
  return r.json();
}
// The server's days and the ones in this browser: the most tries, the earliest win and the shortest one count.
function take(j) {
  if (!j) return;
  guest = false; if (j.day === D) crowd = j.crowd;
  for (const s of j.days) if (week.includes(s.day)) {
    const m = mine(s.day); m.tries = Math.max(m.tries, s.tries);
    if (s.won) { m.won = m.won ? Math.min(m.won, s.won) : s.won; m.moves = m.moves ? Math.min(m.moves, s.moves) : s.moves; }
  }
}
// A result that couldn't be sent (no internet, no account yet) goes the next time the page opens.
async function send(d) {
  const m = mine(d); m.sent = false; keep();
  try { const j = await api(d, { tries: m.tries, won: m.won, line: m.line || [] }); if (j) { m.sent = true; take(j); keep(); crowdText(); } } catch (e) {}
}

// ---------------------------------------------------------------- the game
// T: the try that is being played. moves: like "e2e4"; sans; cps: how good each of the player's moves was, for the player.
let D = today, T = null, pos, start, me, seen, bd, turn = 0, promo = null, sure = false;
const side = c => (c === 'white' ? 'White' : 'Black');
const status = (text, kind = '') => { $('st').textContent = text; $('st').className = kind; };
const later = ms => new Promise(ok => setTimeout(ok, ms));
const number = i => { const n = start.fullmoves + Math.floor((i + (me === 'black' ? 1 : 0)) / 2); return `${n}${(i % 2 === 0) === (me === 'white') ? '.' : '…'}`; };

function push(u) {
  const m = normalizeMove(pos, parseUci(u)), san = makeSan(pos, m);
  pos.play(m); seen.set(keyOf(pos), (seen.get(keyOf(pos)) || 0) + 1);
  T.moves.push(u); T.sans.push(san);
}
function put(moves, cps) {
  turn++; promo = null; sure = false;
  pos = start.clone(); seen = new Map([[keyOf(pos), 1]]); T = { moves: [], sans: [], cps: cps.slice(), end: null };
  for (const u of moves) push(u);
  bd.set(pos, me === 'black'); show();
}
function show() {
  const last = T.moves[T.moves.length - 1]; bd.S.pos = pos; bd.S.last = last ? [last.slice(0, 2), last.slice(2, 4)] : [];
  bd.S.live = !T.end && pos.turn === me && !promo; bd.draw(); bd.arrows([]);
  $('moves').innerHTML = T.sans.map((s, i) => `${i % 2 === 0 || i === 0 ? `<i>${number(i)}</i> ` : ''}${s}`).join(' '); $('moves').scrollTop = 1e6;
  $('promo').hidden = !promo;
  if (promo) $('promo').innerHTML = `<h2>Turn the pawn into a</h2><div class="promo">${['queen', 'rook', 'bishop', 'knight'].map(r => `<button data-promo="${r === 'knight' ? 'n' : r[0]}" aria-label="${r}"><img alt="" src="${pieceImg(me, r)}"></button>`).join('')}</div><button data-a="unpromo">Cancel</button>`;
}
const say = (...texts) => { $('say').replaceChildren(...texts.filter(Boolean).map((t, i) => Object.assign(document.createElement('p'), { textContent: t, className: i ? 'muted' : '' }))); };
const buttons = list => { $('btns').innerHTML = list.filter(Boolean).map(([k, name, first]) => k.startsWith('/') ? `<a class="btn" href="${k}">${name}</a>` : `<button data-a="${k}" class="${first ? 'primary' : ''}">${name}</button>`).join(''); };

function open(d) {
  D = d; crowd = null; const g = dayOf(d), m = mine(d); start = setup(g.fen); me = start.turn;
  $('day').textContent = d === today ? 'Today' : DAYS[weekday(d)];
  put(m.now ? m.now.moves : [], m.now ? m.now.cps : []);
  if (T.moves.length) { goal(); T.from = m.now.from || 0; }
  chips(); ready(); if (pos.turn !== me) answer(); // the page was closed before Stockfish's move
}
function chips() {
  $('week').innerHTML = week.map(d => { const m = P[d] || {}, name = DAYS[weekday(d)]; return `<button data-day="${d}" class="${d === D ? 'on ' : ''}${m.won ? 'ok' : m.tries ? 'try' : ''}" aria-label="${d === today ? 'Today' : name}${m.won ? (SAVE ? ', saved' : ', won') : m.tries ? (SAVE ? ', not saved yet' : ', not won yet') : ''}"${d === D ? ' aria-current="true"' : ''}><b>${m.won ? '✓' : m.tries ? '–' : ''}</b>${name.slice(0, 3)}</button>`; }).join('');
}
const goal = () => SAVE ? say('Hold on until it is a draw.', 'Look for checks that never end, for stalemate, and for ways to swap off the last pawns. There is no clock.') : say('Finish it with checkmate.', 'Take your time, there is no clock.');
const real = () => { const m = normalizeMove(start, parseUci(dayOf(D).played)); return `${number(0)} ${makeSan(start, m)}`; }; // what was played in the real game
function ready() {
  const m = mine(D);
  status(pos.turn === me ? `Your move. You are ${side(me)}.` : 'Stockfish is thinking…');
  if (sure) return; // "Start again?" is still waiting for an answer
  if (!T.moves.length && SAVE) say(`${aheadText(start, me)}. It looks lost, but it can still be a draw. Save it.`, m.won ? `You saved this one on try ${m.won}. The real game went ${real()}, and that lost.` : m.tries ? `Try ${m.tries + 1}.` : 'In the real game the very next move lost. Everyone gets the same position.');
  else if (!T.moves.length) say(`${aheadText(start, me)}, and this game is won. Finish it with checkmate.`, m.won ? `You won this one on try ${m.won}, in ${m.moves} moves.` : m.tries ? `Try ${m.tries + 1}.` : 'Stockfish defends as well as it can. Everyone gets the same position.');
  buttons([T.moves.length > 0 && ['restart', 'Start again'], m.tries > 0 && ['hint', 'Hint']]);
}

async function moved(u) {
  const p = pos.board.get(parseUci(u).from);
  if (p.role === 'pawn' && u.length === 5 && !(promo && promo.sure)) { promo = { u: u.slice(0, 4) }; show(); promo.close = promoKeys(bd.keys, $('promo'), () => {}); return; }
  if (sure) say(); // they play on instead: the question goes
  promo = null; sure = false; if (!T.moves.length) goal();
  push(u); store(); show(); await answer();
}
function store() { mine(D).now = T.end ? null : { moves: T.moves, cps: T.cps, ...(T.from ? { from: T.from } : {}) }; keep(); }
async function answer() {
  const my = turn, over = ending(pos, me, seen);
  if (over) { T.cps.push(over.won ? 10000 : 0); return finish(over); }
  ready(); const t = performance.now(); let r;
  try { r = await engine.ask(dayOf(D).fen, T.moves, REPLY); } catch (e) {
    if (my === turn) { status('Stockfish didn’t answer.', 'bad'); buttons([['again', 'Ask it again', 1]]); } return;
  }
  await later(Math.max(0, 550 - (performance.now() - t))); if (my !== turn) return;
  T.cps.push(-r.cp);
  if (SAVE && offersDraw(pos, T.cps)) return finish({ won: false, why: 'agreed' });
  push(r.move);
  const end = ending(pos, me, seen), n = T.cps.length;
  if (end) { show(); return finish(end); }
  const gone = SAVE ? LOST : GONE;
  if (n > 1 && T.cps[n - 1] < gone && T.cps[n - 2] < gone) { show(); return finish({ won: false, why: 'gone' }); }
  store(); show(); ready();
}

// ---------------------------------------------------------------- the end of a try
const WHY = {
  checkmate: 'Stockfish checkmated you.', stalemate: 'Stalemate: a draw. The king has no move, but it isn’t in check.', material: 'A draw: there aren’t enough pieces left for checkmate.',
  repetition: 'A draw: the same position came up three times.', fifty: 'A draw: 50 moves without a capture or a pawn move.', gone: 'The win is gone. Stockfish can hold this now.',
};
const SAVED = {
  stalemate: 'Stalemate, so it’s a draw. You saved it!', material: 'Not enough pieces left for checkmate. It’s a draw, you saved it!', repetition: 'The same position came up three times. It’s a draw, you saved it!',
  fifty: '50 moves without a capture or a pawn move. It’s a draw, you saved it!', agreed: 'Stockfish can’t get any further and offers a draw. You saved it!', gone: 'The draw is gone. Stockfish is winning now.',
};
// Did this end do what was asked: a win, or in Save the draw at least a draw?
const done = end => end.won || (SAVE && end.why !== 'checkmate' && end.why !== 'gone');
// The player's move that cost the most, if one cost a lot: { i: its place in T.moves, k: which of the player's moves }.
// In a game that was won all the same, only one that nearly spoiled it.
function slip() {
  let worst = null;
  // In Save the draw a better chance than a draw that was missed is no slip.
  const most = cp => SAVE ? Math.min(0, cp) : cp, before = SAVE ? 0 : 400;
  T.cps.forEach((cp, k) => { if (done(T.end) && cp > (SAVE ? -120 : 200)) return; const drop = winPct({ type: 'cp', value: k ? most(T.cps[k - 1]) : before }) - winPct({ type: 'cp', value: most(cp) }); if (drop > (worst ? worst.drop : 12)) worst = { drop, k, i: k * 2 }; });
  return worst;
}
async function finish(end) {
  T.end = end; sure = false; const m = mine(D), my = turn, first = !m.tries && !m.won; m.tries++;
  const n = (T.moves.length + 1) >> 1, par = dayOf(D).length, bad = slip(), ok = done(end);
  if (ok) { if (!m.won) m.won = m.tries; if (!m.moves || n < m.moves) { m.moves = n; m.line = T.moves.slice(); } }
  store(); show(); chips();
  status(end.won ? (SAVE ? 'Checkmate. You didn’t just save it, you won!' : 'Checkmate. You won the won game!') : (SAVE && SAVED[end.why]) || WHY[end.why], ok ? 'good' : 'bad');
  const well = ok ? `${n} moves, ${m.tries === 1 ? 'on your first try' : `on try ${m.tries}`}. ${SAVE ? `The real game went ${real()}, and that lost.` : n <= par ? `Stockfish needed ${par} itself.` : `Stockfish can do it in ${par}.`}` : '';
  const choices = back => buttons([back && ['back', `Try again from move ${parseInt(number(back.i), 10)}`, 1], ['restart', 'Start again', !back && !ok], ['review', 'Review the game']]);
  say(well || 'Looking for the move that let it slip…'); choices(null); T.bad = null;
  if (ok && guest && first) countUse(SAVE ? 'guest-saved-draw' : 'guest-won-game');
  send(D);
  if (!bad) { if (!ok) say(SAVE ? 'When you are behind, look for checks, swap off pawns, and watch for stalemate.' : 'Be patient: swap pieces when you are ahead, and keep your king safe.'); return; }
  // What was better there?
  let better = ''; const before = start.clone(); for (const u of T.moves.slice(0, bad.i)) before.play(normalizeMove(before, parseUci(u)));
  try { const r = await engine.ask(dayOf(D).fen, T.moves.slice(0, bad.i), LOOK); if (r.move !== T.moves[bad.i] && (!SAVE || r.cp > -120)) better = makeSan(before, normalizeMove(before, parseUci(r.move))); } catch (e) {}
  if (my !== turn) return;
  const played = `${number(bad.i)} ${T.sans[bad.i]}`;
  if (ok) { say(well, `It nearly slipped with ${played}${better ? `. ${better} was safer` : ''}.`); return; }
  T.bad = bad; say(`The ${SAVE ? 'draw' : 'win'} slipped with ${played}.${better ? ` ${better} would have kept it.` : ''}`); choices(bad);
}
// How everyone else did. Only once the player's own try is over, and only when there are a few players to talk about.
function crowdText() {
  const old = $('crowd'); old.hidden = !(T && T.end && crowd && crowd.players >= 3);
  if (!old.hidden) old.textContent = `${crowd.players} players tried this one. ${crowd.won} ${SAVE ? 'saved' : 'won'} it, ${crowd.first} on the first try.`;
}

const ACT = {
  restart() {
    // Leaving a game that is still going counts as a try, so ask once.
    const going = !T.end && T.moves.length > (T.from || 0); // just taken back to the slip: that try is counted already
    if (going && !sure) { sure = true; say('Start again? This one then counts as a try.'); buttons([['restart', 'Yes, start again', 1], ['stay', 'Keep playing']]); return; }
    const m = mine(D); if (going) { m.tries++; send(D); }
    m.now = null; keep(); $('crowd').hidden = true; put([], []); chips(); ready();
  },
  stay() { sure = false; goal(); ready(); },
  back() { const { i, k } = T.bad; $('crowd').hidden = true; put(T.moves.slice(0, i), T.cps.slice(0, k)); T.from = i; store(); ready(); say('Same position, one more chance. Take your time here.'); },
  again: () => answer(),
  unpromo() { promo.close(); promo = null; show(); },
  async hint() {
    const my = turn, n = T.moves.length; if (T.end || pos.turn !== me) return; status('Looking for a good move…');
    try { const r = await engine.ask(dayOf(D).fen, T.moves, LOOK); if (my !== turn || n !== T.moves.length || T.end) return; bd.arrows([r.move]); status(`Hint: ${makeSan(pos, normalizeMove(pos, parseUci(r.move)))}`); } catch (e) { status('No hint this time.'); }
  },
  review() {
    const s = c => (c === me ? 'You' : 'Stockfish'), result = T.end.won ? (me === 'white' ? '1-0' : '0-1') : T.end.why === 'checkmate' ? (me === 'white' ? '0-1' : '1-0') : T.end.why === 'gone' ? '*' : '1/2-1/2';
    const text = T.sans.map((x, i) => `${(i % 2 === 0) === (me === 'white') || !i ? number(i).replace('…', '...') + ' ' : ''}${x}`).join(' ');
    try { localStorage.setItem('rook-replay-import-pgn', `[Event "${SAVE ? 'Save the draw' : 'Win the won game'}"]\n[White "${s('white')}"]\n[Black "${s('black')}"]\n[Result "${result}"]\n[SetUp "1"]\n[FEN "${dayOf(D).fen}"]\n\n${text} ${result}\n`); } catch (e) { return; }
    location.href = '/board?import=review';
  },
};
document.querySelector('main').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.promo) { const u = promo.u + d.promo; promo.sure = true; promo.close(); moved(u); }
  else if (d.day) { if (d.day !== D) { $('crowd').hidden = true; open(d.day); if (!guest) api(d.day).then(take, () => {}); } }
  else if (d.a && ACT[d.a] && !secondTap(e)) ACT[d.a]();
};

if (SAVE) { $('name').textContent = 'Save the draw'; $('sub').textContent = 'It looks lost. Can you escape with a draw?'; document.title = 'CheckBlitz · Save the draw'; }
$(SAVE ? 'go-save' : 'go-win').setAttribute('aria-current', 'page');
bd = Board($('board'), { onMove: moved });
open(D);
// Left open overnight: the new day has a new one. A game that is under way goes on.
document.addEventListener('visibilitychange', () => { if (!document.hidden && dayKey() !== today && (T.end || !T.moves.length)) location.reload(); });
(async () => {
  try {
    const j = await api(D); if (!j) return;
    take(j); for (const d of week) if (P[d] && P[d].tries && !P[d].sent) await send(d);
    keep(); chips(); if (!T.moves.length && !T.end) ready();
  } catch (e) { /* no internet: go on with what the browser knows */ }
})();
// For the tests.
window.__won = { act: ACT, engine, get now() { return { day: D, turn: pos.turn, me, moves: [...T.moves], cps: [...T.cps], end: T.end, bad: T.bad, mine: { ...mine(D) }, fen: dayOf(D).fen }; }, load(moves, cps) { put(moves, cps); store(); ready(); } };
