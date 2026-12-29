// The private test page (src/beta.js has the secret address and the reports): a game against CheckBlitz Spark. The game stays in this browser.
// It isn't sent to /api/games, so it can't count for ratings, badges or goals, or end up among the games that train Spark.
import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeSanAndPlay } from 'chessops/san';
import { parseUci } from 'chessops/util';
import { Board } from './school-board.js';
import { pieceImg } from './style.js';
import { promoKeys } from './board-keys.js';
import { moveSound, moveKind } from './move-sounds.js';

const $ = id => document.getElementById(id);
// It belongs to the device, not to the player who is logged in, so it is not in the list in src/pwa-head.html.
const KEEP = 'cb-beta-game', SIDES = { white: 'White', black: 'Black', any: 'Either' }, TIMES = { 0.3: 'A moment', 1: '1 second', 3: '3 seconds', 10: '10 seconds' };
// Spark's own choices (UCI_Elo and Style). 0: as strong as it can.
const LEVELS = { 400: '400', 800: '800', 1200: '1200', 1600: '1600', 2000: '2000', 2400: '2400', 0: 'Full strength' }, STYLES = { normal: 'Normal', gambit: 'Gambits', suicidal: 'Reckless', solid: 'Solid', passive: 'Quiet' };
const PATIENCE = 20000; // ms on top of its thinking time before Spark counts as stuck
const load = () => { try { return JSON.parse(localStorage.getItem(KEEP)) || {}; } catch (e) { return {}; } };

// G: { moves (as Spark writes them: castling is e1g1), side, seconds, level, style, result, trouble }. want: what is picked for the next game.
let G = null, want = { side: 'white', seconds: 1, level: 1200, style: 'normal' }, board, line = [], promo = null, promoClose = null;
const save = () => { try { localStorage.setItem(KEEP, JSON.stringify({ G, want })); } catch (e) {} };
const pos = () => line[line.length - 1].pos, key = p => makeFen(p.toSetup()).split(' ').slice(0, 4).join(' ');
function replay() {
  const p = Chess.default(); line = [{ pos: p.clone(), key: key(p), san: '' }];
  for (const uci of G.moves) { const san = makeSanAndPlay(p, normalizeMove(p, parseUci(uci))); line.push({ pos: p.clone(), key: key(p), san }); }
}
const legal = (p, uci) => { const m = parseUci(uci), n = m && normalizeMove(p, m); return !!n && p.isLegal(n) && (!!n.promotion === (p.board.get(n.from).role === 'pawn' && (n.to >> 3 === 0 || n.to >> 3 === 7))); };

// ---------------------------------------------------------------- Spark: a worker that is spoken to in UCI, a line of text at a time
let spark = null, engine = 'Spark', up = false, asked = null, timer = 0;
function start() {
  stop(); up = false; clearTimeout(timer);
  const w = spark = new Worker('/beta/spark.js');
  w.onmessage = e => { if (w === spark) String(e.data).split('\n').forEach(heard); };
  w.onerror = e => { if (w === spark) { e.preventDefault(); stuck('Spark stopped working' + (e.message ? `: ${e.message}` : '')); } };
  timer = setTimeout(() => { if (!up) stuck('Spark did not start'); }, 60000);
  w.postMessage('uci');
}
function stop() { if (spark) spark.terminate(); spark = asked = null; clearTimeout(timer); }
function heard(text) {
  const [word, ...rest] = text.trim().split(/\s+/);
  if (word === 'id' && rest[0] === 'name') engine = rest.slice(1).join(' ');
  else if (word === 'uciok') spark.postMessage('isready');
  else if (word === 'readyok' && !up) { up = true; clearTimeout(timer); prepare(); draw(); think(); }
  else if (word === 'bestmove' && asked) {
    const from = asked; asked = null; clearTimeout(timer);
    if (from.left) { think(); return; } // the answer to a position that is no longer on the board
    if (!legal(pos(), rest[0] || '')) { stuck(`Spark answered with a move that can’t be played: ${rest[0] || 'none'}`); return; }
    play(rest[0]);
  }
}
function prepare() {
  if (!G) return;
  for (const o of [`UCI_LimitStrength value ${G.level > 0}`, ...(G.level ? [`UCI_Elo value ${G.level}`] : []), `Style value ${G.style}`]) spark.postMessage('setoption name ' + o);
  spark.postMessage('ucinewgame');
}
const sparksTurn = () => G && !G.result && pos().turn !== G.side;
function think() {
  if (!up || !spark || asked || !sparksTurn() || G.trouble) return;
  asked = { left: false };
  spark.postMessage(`position startpos${G.moves.length ? ' moves ' + G.moves.join(' ') : ''}`);
  spark.postMessage(`go movetime ${Math.round(G.seconds * 1000)}`);
  timer = setTimeout(() => stuck('Spark took too long to answer'), G.seconds * 1000 + PATIENCE);
}
// The position on the board changed under it: its answer, when it comes, is for nothing.
function leave() { if (asked && !asked.left) { asked.left = true; spark.postMessage('stop'); } }
function stuck(why) { stop(); up = false; if (G && !G.result) { G.trouble = why; save(); } draw(why); }

// ---------------------------------------------------------------- the game
function newGame() {
  leave();
  const side = want.side === 'any' ? (Math.random() < .5 ? 'white' : 'black') : want.side;
  G = { moves: [], side, seconds: want.seconds, level: want.level, style: want.style, result: null, trouble: null };
  closePromo(); replay(); save();
  if (spark && up) prepare(); else start();
  draw(); think();
}
function play(uci) {
  const pieces = pos().board.occupied.size();
  G.moves.push(uci); replay(); over(); save();
  moveSound(G.result ? 'end' : moveKind(pos(), pos().board.occupied.size() < pieces));
  draw(); think();
}
function over() {
  const p = pos(), end = p.outcome();
  if (end) G.result = end.winner ? `${end.winner === G.side ? 'You won' : 'Spark won'} by checkmate` : p.isStalemate() ? 'Draw: stalemate' : 'Draw: not enough pieces left to win';
  else if (line.filter(l => l.key === line[line.length - 1].key).length >= 3) G.result = 'Draw: the same position three times';
  else if (p.halfmoves >= 100) G.result = 'Draw: 50 moves without a capture or a pawn move';
}
// The board also lets the king go to its own rook. Spark reads castling only as the king's two steps.
function plain(uci) {
  const p = pos(), rook = p.board.get(parseUci(uci).to);
  return rook && rook.color === p.turn ? uci.slice(0, 2) + (uci[2] > uci[0] ? 'g' : 'c') + uci[3] : uci;
}
function onMove(uci) {
  if (uci.length < 5) { play(plain(uci)); return; }
  promo = uci.slice(0, 4); board.S.live = false; board.draw();
  $('promo').innerHTML = `<h2>Turn the pawn into a</h2><div class="pieces">${['queen', 'rook', 'bishop', 'knight'].map(r => `<button type="button" data-promo="${r === 'knight' ? 'n' : r[0]}" aria-label="${r[0].toUpperCase() + r.slice(1)}"><img alt="" src="${pieceImg(G.side, r)}"></button>`).join('')}</div><button type="button" data-promo="">Another move</button>`;
  $('promo').hidden = false; promoClose = promoKeys(board.keys, $('promo'), () => {});
}
function closePromo() { if (promo) promoClose(); promo = null; $('promo').hidden = true; }

const words = () => G.result ? G.result + '.' : G.trouble ? 'The game has stopped.' : !up ? 'Loading Spark…' : sparksTurn() ? 'Spark is thinking…' : pos().isCheck() ? 'Check! Your move.' : 'Your move.';
function draw(why) {
  const mine = G && !G.result && !G.trouble && !sparksTurn(), last = G && G.moves[G.moves.length - 1];
  board.set(G ? pos() : Chess.default(), !!G && G.side === 'black');
  board.S.last = last ? [last.slice(0, 2), last.slice(2, 4)] : []; board.S.live = !!mine && !promo; board.draw();
  $('say').textContent = G ? words() : why ? 'Spark isn’t working.' : up ? 'Press New game to start.' : 'Loading Spark…';
  const trouble = (G && G.trouble) || why; $('trouble').hidden = !trouble; if (trouble) $('trouble').textContent = `${trouble}. Please send a report below.`;
  $('wake').hidden = !trouble;
  $('back').disabled = !G || !!promo || G.moves.length < (G.side === 'white' ? 1 : 2); $('resign').disabled = !G || !!G.result || !G.moves.length;
  $('moves').textContent = G ? line.slice(1).map((l, i) => (i % 2 ? '' : `${i / 2 + 1}. `) + l.san).join(' ') : ''; $('moves').scrollTop = 1e6;
  $('with-game').closest('.tick').hidden = !(G && G.moves.length);
}
// Back to before the player's own last move.
function back() {
  leave(); if (G.trouble && !spark) start();
  G.result = G.trouble = null;
  do G.moves.pop(); while (G.moves.length && (G.moves.length % 2 ? 'black' : 'white') !== G.side);
  replay(); save(); draw(); think();
}

const chips = (el, name, list, on) => { el.innerHTML = Object.entries(list).sort(([a], [b]) => a - b).map(([v, t]) => `<label class="chip"><input type="radio" name="${name}" value="${v}"${String(on) === v ? ' checked' : ''}><span>${t}</span></label>`).join(''); };

const options = (el, list, on) => { el.innerHTML = Object.entries(list).sort(([a], [b]) => (a === '0') - (b === '0')).map(([v, t]) => `<option value="${v}"${String(on) === v ? ' selected' : ''}>${t}</option>`).join(''); };

document.addEventListener('DOMContentLoaded', async () => {
  const was = load(); if (was.want && SIDES[was.want.side] && TIMES[was.want.seconds] && LEVELS[was.want.level] && STYLES[was.want.style]) want = was.want;
  G = was.G || null; try { if (G) { replay(); if (!G.result) G.trouble = null; } } catch (e) { G = null; }
  chips($('sides'), 'side', SIDES, want.side); chips($('times'), 'seconds', TIMES, want.seconds);
  options($('level'), LEVELS, want.level); options($('style'), STYLES, want.style);
  board = Board($('board'), { onMove });
  $('setup').onchange = () => { want = { side: document.querySelector('[name=side]:checked').value, seconds: +document.querySelector('[name=seconds]:checked').value, level: +$('level').value, style: $('style').value }; save(); };
  $('setup').onsubmit = e => { e.preventDefault(); newGame(); };
  $('back').onclick = back;
  $('resign').onclick = () => { leave(); closePromo(); G.result = 'You resigned'; G.trouble = null; save(); draw(); };
  $('wake').onclick = () => { if (G) G.trouble = null; start(); draw(); };
  $('promo').onclick = e => { const b = e.target.closest('[data-promo]'); if (!b) return; const uci = promo + b.dataset.promo; closePromo(); if (b.dataset.promo) play(uci); else draw(); };
  $('report').onsubmit = send;
  draw();
  const me = await fetch('/api/beta', { credentials: 'same-origin' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  $('who').hidden = !me || !!me.name;
  if (me && !me.spark) { $('say').textContent = 'Spark isn’t here yet. Please come back later.'; $('new').disabled = true; $('acts').hidden = true; return; }
  start();
});

async function send(e) {
  e.preventDefault();
  const b = $('send'), out = $('sent'), say = (text, ok) => { out.hidden = false; out.className = ok ? 'good' : 'bad'; out.textContent = text; };
  b.disabled = true; out.hidden = true;
  try {
    const game = $('with-game').checked && G && G.moves.length ? { ...G, engine } : null;
    const r = await fetch('/api/beta/report', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: $('message').value, name: $('name').value, game }) });
    if (r.ok) { $('message').value = ''; say('Thank you! We got your report.', true); } else if (r.status === 404) say('This page was closed for you. Copy your message, then open your secret link again.'); else say((await r.json()).error);
  } catch (err) { say('That didn’t work. Check your internet and press Send again.'); }
  b.disabled = false;
}
