// "Explain this move" in game review: the questions under a move, their answers, and a small board that plays the moves.
// The answers come from explain-core.js. Everything runs in the browser; no AI service is asked.
import { makeSquare } from 'chessops/util';
import { answer, questionsFor, threatAt } from './explain-core.js';
import { pieceImg } from './style.js';

const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

function drawBoard(el, pos, move, flipped) {
  el.textContent = '';
  for (let k = 0; k < 64; k++) {
    const row = k >> 3, col = k & 7, sq = (flipped ? row : 7 - row) * 8 + (flipped ? 7 - col : col);
    const s = make('div', `sq ${((sq >> 3) + (sq & 7)) % 2 ? 'light' : 'dark'}${move && (move.from === sq || move.to === sq) ? ' last' : ''}`), p = pos.board.get(sq);
    s.dataset.at = makeSquare(sq);
    if (p) { const pc = make('div', 'pc'); pc.style.backgroundImage = `url("${pieceImg(p.color, p.role)}")`; s.append(pc); }
    el.append(s);
  }
}

// The moves of an answer, one at a time.
function player(steps, flipped) {
  const box = make('div', 'xp-play'), board = make('div', 'xp-board'), side = make('div', 'xp-side');
  const say = make('p', 'xp-say'), nav = make('div', 'xp-nav'), back = make('button', '', '◀'), count = make('span', 'muted'), next = make('button', '', '▶');
  back.type = next.type = 'button';
  back.setAttribute('aria-label', 'Previous move'); next.setAttribute('aria-label', 'Next move');
  board.setAttribute('role', 'img');
  say.setAttribute('aria-live', 'polite');
  let at = 1;
  const draw = () => {
    const s = steps[Math.max(0, at - 1)];
    drawBoard(board, at ? s.after : s.before, at ? s.move : null, flipped);
    say.textContent = '';
    if (at) say.append(make('b', '', s.san), ' ' + s.say); else say.append('The position before this.');
    board.setAttribute('aria-label', say.textContent);
    count.textContent = `${at} / ${steps.length}`;
    back.disabled = at === 0; next.disabled = at === steps.length;
  };
  back.onclick = () => { at--; draw(); };
  next.onclick = () => { at++; draw(); };
  nav.append(back, count, next); side.append(say, nav); box.append(board, side);
  draw();
  return box;
}

// el: where it goes. c: the review as explain-core.js wants it, with `flipped`. look(pos): asks Stockfish for { w, pv, sc }, or null if it was interrupted.
// Drawn again only when another move is shown, so an open answer stays open while the page redraws.
export function showExplain(el, key, c, look) {
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.textContent = '';
  const list = c ? questionsFor(c) : [];
  el.hidden = !list.length;
  if (!list.length) return;
  const row = make('div', 'xp-qs'), out = make('div', 'xp-out');
  out.hidden = true;
  let asked = null;
  const ask = async (id, btn) => {
    const same = asked === id;
    asked = same ? null : id;
    for (const b of row.children) b.setAttribute('aria-expanded', String(b === btn && !same));
    out.hidden = same; out.textContent = '';
    if (same) return;
    let found = null;
    if (id === 'threat') {
      const t = threatAt(c);
      if (t.free) {
        out.append(make('p', 'muted', 'Looking…'));
        found = await look(t.free);
        if (asked !== id || el.dataset.key !== key) return;
        out.textContent = '';
        if (!found) { asked = null; btn.setAttribute('aria-expanded', 'false'); out.append(make('p', '', 'Stockfish was interrupted. Please ask again.')); return; }
      }
    }
    const a = answer(id, c, found);
    out.append(make('p', '', a.text.join(' ')));
    if (a.link) { const l = make('a', '', a.link[1] + ' →'); l.href = a.link[0]; out.append(l); }
    if (a.locked) { const p = make('p', 'xp-pro', '💡 There’s a tactic here. '), l = make('a', '', '⭐ Pro'); l.href = '/pro'; p.append(l, ' names it.'); out.append(p); }
    if (a.steps.length) out.append(player(a.steps, c.flipped));
  };
  for (const [id, words] of list) {
    const b = make('button', '', words);
    b.type = 'button'; b.dataset.ask = id; b.setAttribute('aria-expanded', 'false');
    b.onclick = () => ask(id, b);
    row.append(b);
  }
  el.append(make('div', 'xp-h', 'Explain this move'), row, out);
}
