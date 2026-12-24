// Lets people play on a board with the keyboard or a screen reader: arrow keys go from square to square, Enter or Space
// picks a piece up and puts it down. The pages draw their squares anew all the time, which would lose the place, so
// this is a see-through layer over them with 64 named squares that stay. The mouse and fingers go straight through it.
import { makeSquare } from 'chessops/util';

const CSS = `.bk-on { position:relative; }
.bk { position:absolute; inset:0; z-index:4; display:grid; grid-template:repeat(8,1fr) / repeat(8,1fr); pointer-events:none; }
.bk [role=button]:focus { outline:none; } .bk [role=button]:focus-visible { outline:3px solid #0c2f4d; outline-offset:-3px; box-shadow:inset 0 0 0 5px #fff; }
.bk [role=status] { position:absolute; width:1px; height:1px; margin:0; overflow:hidden; clip-path:inset(50%); }`;
const STEP = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

// What a screen reader says for a square, such as "g8 black king".
export const squareName = (sq, piece) => makeSquare(sq) + (piece ? ` ${piece.color} ${piece.role}` : '');

// board: the element that holds the squares. pick(sq): a square was chosen.
export function boardKeys(board, pick) {
  if (!document.getElementById('bk-css')) document.head.insertAdjacentHTML('beforeend', `<style id="bk-css">${CSS}</style>`);
  const layer = document.createElement('div');
  layer.className = 'bk';
  layer.setAttribute('role', 'group'); layer.setAttribute('aria-label', 'Chess board');
  layer.innerHTML = '<div role="button" tabindex="-1"></div>'.repeat(64) + '<p role="status"></p>';
  const cells = [...layer.children].slice(0, 64), news = layer.lastChild, named = [];
  board.classList.add('bk-on'); board.append(layer);
  let said = '', at = 60, flipped = false; // counted from the top left, as the board is seen
  const squareOf = i => { const s = (7 - (i >> 3)) * 8 + (i & 7); return flipped ? 63 - s : s; };
  const active = () => layer.contains(document.activeElement);
  // Only one square is a stop for the Tab key.
  function go(i, focus) { cells[at].tabIndex = -1; at = i; cells[at].tabIndex = 0; if (focus) cells[at].focus(); }
  go(at);
  layer.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const step = STEP[e.key];
    if (!step && e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault(); e.stopPropagation(); // the arrows also step through a game on some pages
    if (step) go(Math.max(0, Math.min(7, (at & 7) + step[0])) + 8 * Math.max(0, Math.min(7, (at >> 3) + step[1])), true);
    else if (!e.repeat) pick(squareOf(at));
  });
  layer.addEventListener('click', e => { const i = cells.indexOf(e.target); if (i >= 0) { go(i); pick(squareOf(i)); } }); // a screen reader's own "press"
  return {
    // Puts the newly drawn squares (a fragment) under the layer. name(sq): what to call each square.
    draw(squares, flip, name) {
      const old = document.createRange();
      old.setStart(board, 0); old.setEndBefore(layer); old.deleteContents();
      board.prepend(squares);
      if (!!flip !== flipped) { flipped = !!flip; if (active()) go(63 - at, true); } // stay on the same square
      cells.forEach((c, i) => { const t = name(squareOf(i)); if (named[i] !== t) c.setAttribute('aria-label', named[i] = t); });
    },
    // Read out by a screen reader, for example the opponent's move.
    say(text) { if (said !== text) news.textContent = said = text; },
    active, focus: () => cells[at].focus(),
  };
}
