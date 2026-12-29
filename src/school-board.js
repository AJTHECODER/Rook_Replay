// The chess school's board: tap a piece and then a square, drag it, or use the keyboard (board-keys.js). It only shows a position and
// says which move was made; school.js decides what the move means.
import { parseUci, makeUci, makeSquare, parseSquare } from 'chessops/util';
import { normalizeMove } from 'chessops/chess';
import { pieceImg, readSettings, THEME_PAIRS } from './style.js';
import { destsFor } from './moves.js';
import { boardImage, boardKeys, saidMove, squareName } from './board-keys.js';

// The same move written the same way, whichever way castling was written.
export const sameMove = (pos, a, b) => makeUci(normalizeMove(pos, parseUci(a))) === makeUci(normalizeMove(pos, parseUci(b)));
const isLast = s => s >> 3 === 0 || s >> 3 === 7;

// onPick: gets the squares chosen with the keyboard, on a board that doesn't move pieces (with how: what Enter does there).
// quiet: the page itself says the moves to a screen reader.
export function Board(el, { onMove, onPick, how, quiet } = {}) {
  // upside: the colour whose pieces stand the other way up, for a player on the far side (two-players.js).
  // sel, hint and wrong are square names; last and chosen (a move that waits for a yes, see confirm-move.js) are lists of them. live: the player may move.
  const S = { pos: null, flip: false, upside: null, sel: null, last: [], hint: null, wrong: null, chosen: [], live: false };
  el.className = 'board' + (onMove ? ' live' : '');
  el.innerHTML = Array.from({ length: 64 }, () => onMove ? '<span class="sq"></span>' : '<div class="sq"></div>').join('');
  const cells = [...el.children], drawn = [], keys = onMove && boardKeys(el, n => (onPick ? onPick(n) : S.live && choose(makeSquare(n))), how);
  let own = null, before = null, told = ''; // the player's own move, the pieces before the last move, and that move
  const colours = () => { const [light, dark] = THEME_PAIRS[readSettings().theme] || THEME_PAIRS.club; el.style.setProperty('--light', light); el.style.setProperty('--dark', dark); };
  colours();
  const at = i => { const r = i >> 3, f = i & 7; return makeSquare(S.flip ? r * 8 + 7 - f : (7 - r) * 8 + f); };
  // Landing square -> the square chessops wants (the rook's, for castling).
  const dests = s => destsFor(S.pos, parseSquare(s));
  const canGo = (from, to) => dests(from).has(parseSquare(to));
  function draw() {
    const to = S.sel ? dests(S.sel) : new Map();
    cells.forEach((c, i) => {
      const s = at(i), n = parseSquare(s), p = S.pos.board.get(n), f = i & 7, r = i >> 3;
      c.className = 'sq' + ((f + r) % 2 ? ' d' : '') + (S.last.includes(s) ? ' last' : '') + (S.sel === s ? ' sel' : '') + (S.hint === s ? ' hint' : '') + (S.wrong === s ? ' wrong' : '') + (S.chosen.includes(s) ? ' chosen' : '') + (to.has(n) ? ' to' + (p ? ' cap' : '') : '');
      c.dataset.sq = s;
      const h = (p ? `<img alt=""${p.color === S.upside ? ' class="upside"' : ''} draggable="false" src="${pieceImg(p.color, p.role)}">` : '') + (f === 0 ? `<i class="r">${s[1]}</i>` : '') + (r === 7 ? `<i class="f">${s[0]}</i>` : '');
      // Only what changed is written, so pieces that stay don't blink.
      if (drawn[i] !== h) c.innerHTML = drawn[i] = h;
      else if (p) c.firstChild.style.transform = ''; // it may have been dragged
    });
    if (!keys) { boardImage(el, S.pos.board); return; }
    keys.draw(null, S.flip, n => { const s = makeSquare(n); return squareName(n, S.pos.board.get(n)) + (S.sel === s ? ' · picked up' : to.has(n) ? ' · can move here' : S.hint === s ? ' · hint' : S.wrong === s ? ' · wrong' : ''); });
    // The other side's move is read out; the player's own isn't.
    const [from, last] = S.last, move = S.last.join('');
    if (quiet || move === told) return;
    if (S.last.length === 2 && from !== own) keys.say(saidMove(S.pos, parseSquare(from), parseSquare(last), before), {});
    told = move; own = null; before = S.pos.board.clone();
  }
  const mine = s => { const p = S.pos.board.get(parseSquare(s)); return !!p && p.color === S.pos.turn; };
  // onMove gets the move as people write it: castling is the king's two steps (e1g1), a pawn becomes a queen.
  function go(from, to) {
    const p = S.pos.board.get(parseSquare(from)), last = parseSquare(to);
    S.sel = null; own = from; onMove(from + to + (p.role === 'pawn' && isLast(last) ? 'q' : '')); draw();
  }
  // A square chosen with the keyboard.
  function choose(s) {
    if (S.sel && S.sel !== s && canGo(S.sel, s)) go(S.sel, s); else { S.sel = mine(s) && S.sel !== s ? s : null; S.hint = null; draw(); }
  }
  if (onMove) {
    let down = null;
    const cell = e => e.target.closest && e.target.closest('.sq');
    el.onpointerdown = e => {
      if (down && down.moved && down.id !== e.pointerId) return; // another finger, while a piece is being dragged
      const c = cell(e); if (!c || !S.live || e.button > 0) return; e.preventDefault();
      const s = c.dataset.sq; S.hint = null;
      if (S.sel && S.sel !== s && canGo(S.sel, s)) { go(S.sel, s); return; }
      const again = S.sel === s; S.sel = mine(s) ? s : null; draw();
      if (S.sel) { down = { id: e.pointerId, s, c, x: e.clientX, y: e.clientY, again }; try { el.setPointerCapture(e.pointerId); } catch (err) {} }
    };
    el.onpointermove = e => {
      if (!down || down.id !== e.pointerId) return; const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!down.moved && Math.hypot(dx, dy) < 6) return; down.moved = true;
      down.c.classList.add('drag'); const im = down.c.querySelector('img'); if (im) im.style.transform = `translate(${dx}px,${dy}px)${im.className ? ' rotate(180deg)' : ''}`;
    };
    el.onpointerup = el.onpointercancel = e => {
      if (!down || down.id !== e.pointerId) return; const d = down; down = null;
      const t = document.elementFromPoint(e.clientX, e.clientY), c = t && t.closest('.sq'), s = c && el.contains(c) ? c.dataset.sq : null;
      if (e.type === 'pointerup' && S.live && d.moved && s && s !== d.s && canGo(d.s, s)) { go(d.s, s); return; }
      if (d.again && !d.moved) S.sel = null;
      draw();
    };
    // The colour menu at the top of the page changes the board straight away.
    const recolour = () => { if (el.isConnected) colours(); else window.removeEventListener('cb-board-theme', recolour); };
    window.addEventListener('cb-board-theme', recolour);
  }
  const XY = s => { const f = s.charCodeAt(0) - 97, r = +s[1]; return S.flip ? [7.5 - f, r - .5] : [f + .5, 8.5 - r]; };
  return {
    S, draw, keys,
    set(pos, flip) { S.pos = pos; S.flip = flip; S.sel = S.hint = S.wrong = null; S.last = []; S.chosen = []; draw(); },
    // list: arrows such as 'e2e4'. An empty list takes them away.
    arrows(list) {
      const old = el.querySelector('.arr'); if (old) old.remove(); if (!list.length) return;
      const line = a => { const [x, y] = XY(a.slice(0, 2)), [X, Y] = XY(a.slice(2, 4)), d = Math.hypot(X - x, Y - y); return `<line x1="${x}" y1="${y}" x2="${X - (X - x) / d * .25}" y2="${Y - (Y - y) / d * .25}" stroke="#ff6b4a" stroke-width=".16" marker-end="url(#ah)" opacity=".9"/>`; };
      el.insertAdjacentHTML('beforeend', `<svg class="arr" viewBox="0 0 8 8" aria-hidden="true"><defs><marker id="ah" viewBox="0 0 4 4" refX="2.2" refY="2" markerWidth="2.6" markerHeight="2.6" orient="auto"><path d="M0 0 4 2 0 4z" fill="#ff6b4a"/></marker></defs>${list.map(line).join('')}</svg>`);
    },
  };
}
