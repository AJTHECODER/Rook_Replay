// The first puzzle: a button under Play offers new visitors one easy checkmate (src/welcome.html).
// Only after solving it are they asked, once, whether they want an account. Once it has been solved, or once this
// browser has been used to play (src/nav.html), the boat stays away.
import { mountPuzzle, MINI_CSS } from './minipuzzle.js';
import { countUse } from './count-use.js';

const KEY = 'cb-first-puzzle';
const PUZZLE = { fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', moves: ['d1d8'] };
const $ = id => document.getElementById(id);
const boat = $('boat'), box = $('first-puzzle'), say = $('fp-say');
let done = false;
try { done = !!localStorage.getItem(KEY); } catch (e) {}

if (!done && box.showModal) {
  document.head.insertAdjacentHTML('beforeend', `<style>${MINI_CSS}</style>`);
  document.querySelector('#to-play .say').append(boat); // its place is measured from there
  boat.hidden = false;
  let board = null, misses = 0;
  boat.onclick = () => {
    if (!board) {
      countUse('first-puzzle-open');
      board = mountPuzzle($('fp-board'), PUZZLE, { solverFirst: true, drag: true, onMiss, onDone });
    }
    box.showModal();
    box.focus(); // not on the first square of the board: a frame there looks like a hint
  };
  const onMiss = () => {
    misses++;
    say.textContent = misses === 1 ? 'Not that one: the king is still safe. Try another move.' : 'Here’s a hint: the rook can go as far as it likes in a straight line.';
    if (misses > 1) setTimeout(() => board.hint(), 750); // after the wrong square has stopped being red
  };
  // The second tap on the last move may land on what has just appeared under the finger: that one doesn't count.
  let at = null, last = null;
  box.addEventListener('pointerdown', e => { at = { t: performance.now(), x: e.clientX, y: e.clientY }; }, true);
  const second = e => !!last && !!e.detail && performance.now() - last.t < 600 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 40;
  const onDone = () => {
    last = at;
    countUse('first-puzzle');
    try { localStorage.setItem(KEY, 'solved'); } catch (e) {}
    $('fp-title').textContent = 'Checkmate! You did it.';
    say.textContent = 'The rook attacks the whole back row, and the king’s own pawns block his way out.';
    $('fp-later').hidden = true;
    $('fp-account').hidden = false;
    boat.hidden = true;
  };
  $('fp-later').onclick = () => box.close();
  $('fp-no').onclick = e => { if (!second(e)) box.close(); };
  box.onclick = e => { if (e.target === box && !second(e)) box.close(); }; // a tap beside the box
}
