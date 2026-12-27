// Two players, one device (/two-players): a game between two people who share a phone, tablet or computer.
// Everything happens in this browser: no account, no server, and nothing counts for ratings, badges or goals.
// Players are 0 and 1. They keep their seat, their name and their time when they swap colours for the next game.
import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeSan, makeSanAndPlay } from 'chessops/san';
import { parseUci, makeUci } from 'chessops/util';
import { Board } from './school-board.js';
import { pieceImg } from './style.js';
import { promoKeys } from './board-keys.js';
import { moveSound, moveKind } from './move-sounds.js';
import { confirmCss, confirmOn, confirmSwitch, tooSoon } from './confirm-move.js';
import { countUse } from './count-use.js';
import { secondTap } from './school-drill.js';
import { spoken } from './board-keys.js';

const $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const other = c => (c === 'white' ? 'black' : 'white'), label = c => (c === 'white' ? 'White' : 'Black');
const load = (key, or) => { try { return JSON.parse(localStorage.getItem(key)) || or; } catch (e) { return or; } };
const store = (key, v) => { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch (e) {} };
// These belong to the device, not to the player who is logged in, so they are not in the list in src/pwa-head.html.
const CHOICES = 'cb-two-choices', GAME = 'cb-two-game', PLAYED = 'cb-two-played', KEEP = 20;
const TIMES = [0, 1, 3, 5, 10, 15, 30], EXTRA = [0, 1, 2, 3, 5, 10, 30]; // minutes, 0: no clock; seconds added after each move
// facing: the device lies flat between the players and the far one reads everything the other way up.
// turn: the board turns to whoever is to move. still: White stays at the bottom.
const SEATS = ['facing', 'turn', 'still'];
const TURN_AFTER = 450; // ms to see the move before the board turns

// ---------------------------------------------------------------- the choices before a game
const touch = matchMedia('(pointer: coarse)').matches;
const C = Object.assign({ names: ['', ''], seat: touch ? 'facing' : 'turn', min: 10, min2: null, extra: 0 }, load(CHOICES, {}));
if (!SEATS.includes(C.seat)) C.seat = 'turn';
if (!TIMES.includes(C.min)) C.min = 10;
if (!TIMES.includes(C.min2) || !C.min2) C.min2 = null;
if (!EXTRA.includes(C.extra)) C.extra = 0;
if (!Array.isArray(C.names)) C.names = ['', ''];

function setup() {
  document.body.classList.remove('playing'); keepAwake(false);
  $('game').hidden = true; $('setup').hidden = false;
  [0, 1].forEach(i => { $('name-' + i).value = C.names[i] || ''; });
  document.querySelector(`[name="seat"][value="${C.seat}"]`).checked = true;
  $('times').innerHTML = TIMES.map(m => `<label class="chip"><input type="radio" name="min" value="${m}"${m === C.min ? ' checked' : ''}><span>${m ? m + ' min' : 'No clock'}</span></label>`).join('');
  $('extra').innerHTML = EXTRA.map(s => `<option value="${s}">${s ? `${s} second${s > 1 ? 's' : ''}` : 'None'}</option>`).join(''); $('extra').value = C.extra;
  $('min2').innerHTML = '<option value="">The same as White</option>' + TIMES.filter(Boolean).map(m => `<option value="${m}">${m} minute${m > 1 ? 's' : ''}</option>`).join(''); $('min2').value = C.min2 || '';
  $('more').open = !!(C.min2 || C.extra);
  clockChoices();
  $('carry-on').hidden = !G || !!G.result;
  if (G && !G.result) $('carry-on').textContent = `Carry on: ${name(G.white)} – ${name(1 - G.white)}, move ${(G.moves.length >> 1) + 1}`;
  const played = load(PLAYED, []);
  $('played').hidden = !played.length;
  $('played-list').innerHTML = played.map((g, i) => `<button type="button" data-game="${i}"><b>${esc(g.white)} – ${esc(g.black)}</b><span>${g.result.replace('1/2-1/2', '½–½').replace('-', '–')} · ${new Date(g.t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span></button>`).join('');
}
const clockChoices = () => { $('more').hidden = !C.min; };
function readChoices() {
  C.names = [0, 1].map(i => $('name-' + i).value.trim().slice(0, 20));
  C.seat = document.querySelector('[name="seat"]:checked').value;
  C.min = +document.querySelector('[name="min"]:checked').value;
  C.extra = +$('extra').value; C.min2 = +$('min2').value || null;
  store(CHOICES, C); clockChoices();
}

// ---------------------------------------------------------------- the game
// G is saved after every move: { names, mins, extra, seat, white (player), wins, moves (uci), left (ms, or null without a clock), result, paused }
// sure: a move that waits for a yes, when every move is confirmed: { uci, since }. answered: when the last one got its yes.
let G = null, line = [], board = null, bottom = 'white', turning = 0, ask = null, promo = null, promoClose = null, sure = null, answered = -1e9, facingUp = 'bottom', since = 0;
const colourOf = i => (i === G.white ? 'white' : 'black'), playerOf = c => (c === 'white' ? G.white : 1 - G.white);
const name = i => G.names[i] || label(colourOf(i));
const pos = () => line[line.length - 1].pos;
const running = () => !!G.left && G.moves.length > 0 && !G.result && !G.paused; // the clocks start after White's first move
const key = p => makeFen(p.toSetup()).split(' ').slice(0, 4).join(' ');

// Every position of the game with the move that led to it.
function replay() {
  const p = Chess.default(); line = [{ pos: p.clone(), san: '', key: key(p) }];
  for (const uci of G.moves) { const san = makeSanAndPlay(p, parseUci(uci)); line.push({ pos: p.clone(), san, key: key(p) }); }
}
function newGame(names, mins, white, wins) {
  G = { names, mins, extra: C.extra, seat: C.seat, white, wins, moves: [], left: mins[0] ? mins.map(m => m * 60000) : null, result: null, paused: false };
  open();
}
function open() {
  replay(); ask = promo = sure = null; since = performance.now(); clearTimeout(turning); turning = 0;
  document.body.classList.add('playing'); $('setup').hidden = true; $('game').hidden = false; $('game').dataset.seat = G.seat;
  if (!board) board = Board($('board'), { onMove, quiet: true });
  scrollTo(0, 0); bottom = seatView(); keepAwake(!G.paused && !G.result); save(); draw();
}
// The colour at the bottom of the screen.
const seatView = () => (G.seat === 'facing' ? colourOf(0) : G.seat === 'turn' ? pos().turn : 'white');
const save = () => store(GAME, G);

function onMove(uci) {
  if (uci.length === 5) { promo = uci.slice(0, 4); draw(); promoClose = promoKeys(board.keys, $('over'), () => {}); return; }
  choose(uci);
}
function choose(uci) {
  if (!confirmOn()) { play(uci); return; }
  tick(); if (G.result || G.paused) return;
  const keyboard = board.keys.active();
  sure = { uci, since: performance.now() }; promo = null; draw();
  $('live').textContent = `Play ${spoken(sureSan())}?`;
  if (keyboard) $('game').querySelector('[data-act="sure"]').focus();
}
const sureSan = () => makeSan(pos(), normalizeMove(pos(), parseUci(sure.uci)));
function play(uci) {
  tick(); if (G.result || G.paused) return;
  const mover = playerOf(pos().turn), was = pos(), move = normalizeMove(was, parseUci(uci)), pieces = was.board.occupied.size();
  if (running()) G.left[mover] += G.extra * 1000;
  G.moves.push(makeUci(move)); replay(); ask = promo = sure = null; since = performance.now();
  $('live').textContent = `${spoken(line[line.length - 1].san)}. ${label(pos().turn)} to move.`;
  over(); save();
  if (!G.result) moveSound(moveKind(pos(), pos().board.occupied.size() < pieces));
  if (seatView() !== bottom && !G.result) { clearTimeout(turning); turning = setTimeout(() => { turning = 0; bottom = seatView(); draw(); }, TURN_AFTER); }
  draw();
}
// Ends the game when the position on the board says so.
function over() {
  const p = pos(), end = p.outcome();
  if (end) finish(end.winner || null, end.winner ? 'checkmate' : p.isStalemate() ? 'stalemate' : 'not enough pieces left to win');
  else if (line.filter(l => l.key === line[line.length - 1].key).length >= 3) finish(null, 'the same position three times');
  else if (p.halfmoves >= 100) finish(null, '50 moves without a capture or a pawn move');
}
function finish(winner, why) {
  if (G.result) return;
  if (promo) promoClose();
  G.result = { winner, why }; ask = promo = sure = null; clearTimeout(turning); turning = 0;
  const w = winner && playerOf(winner);
  if (winner) G.wins[w]++; else { G.wins[0] += .5; G.wins[1] += .5; }
  if (G.moves.length > 1) {
    const g = { t: Date.now(), white: name(G.white), black: name(1 - G.white), result: winner ? winner === 'white' ? '1-0' : '0-1' : '1/2-1/2', why, clock: G.left ? `${G.mins[G.white] * 60}+${G.extra}` : '-', san: line.slice(1).map(l => l.san) };
    store(PLAYED, [g, ...load(PLAYED, [])].slice(0, KEEP));
    countUse('two-players');
  }
  $('live').textContent = winner ? `${label(winner)} won: ${why}.` : `Draw: ${why}.`;
  keepAwake(false); save(); moveSound('end');
}

// ---------------------------------------------------------------- clocks
function tick() {
  if (!G || !running()) return;
  const now = performance.now(), i = playerOf(pos().turn);
  G.left[i] -= now - since; since = now;
  if (G.left[i] > 0) { times(); return; }
  G.left[i] = 0;
  const rival = other(colourOf(i));
  if (pos().hasInsufficientMaterial(rival)) finish(null, `out of time, but ${name(playerOf(rival))} can’t checkmate`); else finish(rival, 'out of time');
  draw();
}
const shown = ms => { const s = ms < 10000 ? Math.floor(ms / 100) / 10 : Math.ceil(ms / 1000); return ms < 10000 ? s.toFixed(1) : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function times() {
  if (!G.left) return;
  for (const el of document.querySelectorAll('.seat')) {
    const i = +el.dataset.player, t = el.querySelector('.time'), text = shown(G.left[i]);
    if (t.textContent !== text) t.textContent = text;
    el.classList.toggle('low', G.left[i] < 10000);
  }
}
function pause(from) { tick(); if (G.result || G.paused) return; if (promo) promoClose(); G.paused = true; ask = promo = sure = null; facingUp = from; keepAwake(false); save(); draw(); }
function resume() { G.paused = false; since = performance.now(); keepAwake(true); save(); draw(); }

// The screen stays on during a game, where the browser can do that.
let wake = null, wanted = false;
async function keepAwake(on) {
  wanted = on;
  try {
    if (on && !wake && navigator.wakeLock) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); }
    if (!wanted && wake) { const w = wake; wake = null; await w.release(); }
  } catch (e) {}
}

// ---------------------------------------------------------------- drawing
const btn = (act, text, cls = '', off = false) => `<button type="button" data-act="${act}" class="${cls}"${off ? ' disabled' : ''}>${text}</button>`;
const lastPly = i => { for (let n = G.moves.length - 1; n >= 0; n--) if ((n % 2 ? 'black' : 'white') === colourOf(i)) return n; return -1; };
const points = n => (n % 1 ? (n > 1 ? Math.floor(n) : '') + '½' : String(n));
function seat(el, i) {
  const r = G.result, c = colourOf(i), mine = !r && !G.paused && pos().turn === c;
  let say = '', row;
  const confirming = sure && mine;
  if (r) {
    say = r.winner === null ? `Draw: ${r.why}` : r.winner === c ? `You won: ${r.why}!` : `${name(1 - i)} won: ${r.why}`;
    row = btn('again', 'Play again', 'primary') + (G.moves.length > 1 ? btn('review', 'Review') : '') + btn('leave', 'New game');
  } else if (confirming) { say = `Play ${sureSan()}?`; row = btn('sure', 'Confirm', 'primary') + btn('unsure', 'Cancel'); }
  else if (ask && ask.kind === 'resign' && ask.from === i) { say = 'Give up this game?'; row = btn('resign-yes', 'Yes, resign') + btn('no', 'No', 'primary'); }
  else if (ask && ask.kind !== 'resign' && ask.from !== i) {
    say = ask.kind === 'draw' ? `${name(ask.from)} offers a draw` : `${name(ask.from)} wants a move back`;
    row = btn('yes', ask.kind === 'draw' ? 'Agree' : 'Allow', 'primary') + btn('no', 'No');
  } else {
    say = ask && ask.from === i ? `Waiting for ${name(1 - i)}` : mine ? (pos().isCheck() ? 'Check! Your move' : 'Your move') : '';
    const off = G.paused;
    row = btn('back', 'Take back', '', off || lastPly(i) < 0) + btn('draw', 'Draw', '', off || !G.moves.length) + btn('resign', 'Resign', '', off || !G.moves.length) + btn('pause', 'Pause', '', off);
  }
  const on = el.contains(document.activeElement) && document.activeElement.dataset.act; // drawn again under someone who uses the keyboard: they stay on their button
  el.dataset.player = i; el.classList.toggle('on', mine);
  el.innerHTML = `<div class="who"><i class="dot ${c}"></i><div><b>${esc(name(i))}</b>${G.wins[0] + G.wins[1] ? `<em aria-label="Points: ${G.wins[i]}">${points(G.wins[i])}</em>` : ''}<span class="say">${esc(say)}</span></div></div>
    ${G.left ? '<div class="time"></div>' : ''}<div class="acts">${row}</div>`;
  const same = on && el.querySelector(`[data-act="${on}"]:enabled`); if (same) same.focus();
}
function draw() {
  const top = other(bottom), p = pos(), last = G.moves[G.moves.length - 1];
  seat($('seat-top'), playerOf(top)); seat($('seat-bottom'), playerOf(bottom)); times();
  const next = sure && p.clone(); if (next) next.play(normalizeMove(p, parseUci(sure.uci)));
  board.set(next || p, bottom === 'black');
  board.S.upside = G.seat === 'facing' ? top : null;
  board.S.last = last ? landing(last) : [];
  board.S.chosen = sure ? [sure.uci.slice(0, 2), sure.uci.slice(2, 4)] : [];
  board.S.live = !G.result && !G.paused && !promo && !turning && !sure;
  board.draw();
  const card = $('over'), up = promo ? (bottom === p.turn ? 'bottom' : 'top') : facingUp;
  card.hidden = !(promo || G.paused); card.dataset.from = up;
  if (promo) card.innerHTML = `<h2>Turn the pawn into a</h2><div class="promo">${['queen', 'rook', 'bishop', 'knight'].map(r => `<button type="button" data-promo="${r === 'knight' ? 'n' : r[0]}" aria-label="${r[0].toUpperCase() + r.slice(1)}"><img alt="" src="${pieceImg(p.turn, r)}"></button>`).join('')}</div>${btn('unpromo', 'Another move')}`;
  else if (G.paused) card.innerHTML = `<h2>Paused</h2><div class="col">${btn('resume', 'Carry on', 'primary')}${btn('leave', 'Leave the game')}</div><p>It is saved on this device, so you can come back to it.</p>`;
}
// The two squares to colour. Castling is saved as "king takes rook": show where the king went.
function landing(uci) {
  const before = line[line.length - 2].pos, m = parseUci(uci), rook = before.board.get(m.to), from = uci.slice(0, 2);
  return [from, rook && rook.color === before.turn ? (uci[2] > uci[0] ? 'g' : 'c') + uci[3] : uci.slice(2, 4)];
}

// ---------------------------------------------------------------- after the game
function pgn(g) {
  const clean = t => String(t).replace(/["\\[\]\n]/g, ''), d = new Date(g.t), two = n => String(n).padStart(2, '0');
  const tags = { Event: 'Two players, one device', Site: 'https://checkblitz.com', Date: `${d.getFullYear()}.${two(d.getMonth() + 1)}.${two(d.getDate())}`, Round: '-', White: g.white, Black: g.black, Result: g.result, TimeControl: g.clock, Termination: g.why };
  return Object.entries(tags).map(([k, v]) => `[${k} "${clean(v)}"]`).join('\n') + '\n\n' + g.san.map((s, i) => (i % 2 ? '' : `${i / 2 + 1}. `) + s).join(' ') + ` ${g.result}\n`;
}
// The board page reads the game from here, the same way it does for endgames and puzzles.
async function review(g) {
  if (!g) return;
  if (!navigator.onLine && !(window.caches && await caches.match(location.origin + '/board').catch(() => null))) { flash('The review needs internet the first time. Your game is saved here for later.'); return; }
  try { localStorage.setItem('rook-replay-import-pgn', pgn(g)); } catch (e) { flash('This browser doesn’t let the site save, so the review can’t open.'); return; }
  location.href = '/board?import=review';
}
let flashing = 0;
function flash(text) { $('flash').textContent = text; $('flash').hidden = false; clearTimeout(flashing); flashing = setTimeout(() => { $('flash').hidden = true; }, 5000); }

const markDone = () => { answered = performance.now(); };
const ACTS = {
  back: i => { ask = { kind: 'back', from: i }; },
  draw: i => { ask = { kind: 'draw', from: i }; },
  resign: i => { ask = { kind: 'resign', from: i }; },
  no: () => { ask = null; },
  'resign-yes': i => finish(other(colourOf(i)), `${name(i)} resigned`),
  yes: () => {
    if (ask.kind === 'draw') { finish(null, 'you both agreed'); return; }
    G.moves.length = lastPly(ask.from); ask = promo = sure = null; replay(); clearTimeout(turning); turning = 0; bottom = seatView(); save();
  },
  sure: () => { if (tooSoon(sure.since)) return; const { uci } = sure; markDone(); play(uci); },
  unsure: () => { sure = null; },
  unpromo: () => { promoClose(); promo = null; },
};
function act(what, i, from) {
  if (what === 'pause') return pause(from);
  if (what === 'resume') return resume();
  if (what === 'again') return newGame(G.names, G.mins, 1 - G.white, G.wins);
  if (what === 'review') return review(load(PLAYED, [])[0]);
  if (what === 'leave') { if (G.result) { G = null; store(GAME, null); } return setup(); }
  tick(); if (G.result) return; // the time ran out just before the tap
  if (tooSoon(answered)) return; // a double tap on Confirm: "Take back" stands there now
  if (what === 'sure' && !sure) return;
  ACTS[what](i); draw();
}

document.addEventListener('DOMContentLoaded', () => {
  for (const e of ['input', 'change']) $('setup-form').addEventListener(e, readChoices);
  $('setup-form').addEventListener('submit', e => {
    e.preventDefault(); readChoices();
    newGame(C.names, C.min ? [C.min, C.min2 || C.min] : [0, 0], 0, [0, 0]);
  });
  $('carry-on').onclick = () => { open(); resume(); };
  $('played-list').onclick = e => { const b = e.target.closest('[data-game]'); if (b) review(load(PLAYED, [])[+b.dataset.game]); };
  $('game').addEventListener('click', e => {
    const p = e.target.closest('[data-promo]'); if (p && promo) { const uci = promo + p.dataset.promo; promoClose(); choose(uci); return; }
    const b = e.target.closest('[data-act]'); if (!b || secondTap(e)) return; // a double tap on "Yes, resign": "Play again" stands there now
    const s = b.closest('.seat'), what = b.dataset.act; act(what, s && +s.dataset.player, s && s.id === 'seat-top' ? 'top' : 'bottom');
    // With the keyboard: on to the question that took the button's place.
    if (!e.detail && !sure && (what === 'sure' || what === 'unsure')) { board.keys.focus(); return; }
    if (!e.detail) { const next = $('game').querySelector({ resign: '[data-act="resign-yes"]', draw: '[data-act="yes"]', back: '[data-act="yes"]', pause: '[data-act="resume"]' }[what] || 'none'); if (next) next.focus(); }
  });
  confirmCss(); confirmSwitch($('confirm-moves'), () => { if (G && sure && !confirmOn()) { sure = null; draw(); } });
  // While a move waits for its yes, a tap on any other square calls it off, and may pick up another piece. The same square again is a double tap.
  $('board').addEventListener('pointerdown', e => {
    const c = sure && e.button < 1 && e.target.closest('.sq'); if (!c || c.dataset.sq === sure.uci.slice(2, 4)) return;
    sure = null; draw();
  }, true);
  document.addEventListener('keydown', e => {
    if (!sure) return;
    if (e.key === 'Escape') { const held = $('game').contains(document.activeElement); sure = null; draw(); if (held) board.keys.focus(); }
    else if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); // held down since the move was chosen
  });
  setInterval(tick, 100);
  // Nobody can play while the page is out of sight (a call, a locked phone), so the clocks wait.
  document.addEventListener('visibilitychange', () => { if (document.hidden && G && !G.result && !$('game').hidden && G.moves.length) pause('bottom'); });
  G = load(GAME, null);
  try { if (G) replay(); } catch (e) { G = null; }
  if (G && !G.result) { G.paused = G.moves.length > 0; open(); } else if (G) open(); else setup();
  // Keep this page for later without internet. The service worker does that from the second visit on; this is for the first.
  if (window.caches && navigator.serviceWorker) navigator.serviceWorker.ready.then(async () => {
    const c = await caches.open('rr-pages-v1'), at = location.origin + '/two-players'; // PAGES in sw.js
    if (await c.match(at)) return;
    const r = await fetch('/two-players'); if (r.ok && !r.redirected) await c.put(at, r);
  }).catch(() => {});
  window.__two = { get G() { return G; }, get line() { return line; }, pgn, tick };
});
