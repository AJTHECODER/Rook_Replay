// Lets people play on a board with the keyboard or a screen reader: arrow keys go from square to square, Enter or Space
// picks a piece up and puts it down. The pages draw their squares anew all the time, which would lose the place, so
// this is a see-through layer over them with 64 named squares that stay. The mouse and fingers go straight through it.
import { makeSquare, opposite } from 'chessops/util';

const CSS = `.bk-on { position:relative; }
.bk { position:absolute; inset:0; z-index:4; display:grid; grid-template:repeat(8,1fr) / repeat(8,1fr); pointer-events:none; }
.bk [role=button]:focus { outline:none; } .bk [role=button]:focus-visible { outline:3px solid #0c2f4d; outline-offset:-3px; box-shadow:inset 0 0 0 5px #fff; }
.bk > p, .bk-news { position:absolute; width:1px; height:1px; margin:0; overflow:hidden; clip-path:inset(50%); }`;
let made = 0; // boards on this page
const STEP = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

// What a screen reader says for a square, such as "g8 black king".
export const squareName = (sq, piece) => makeSquare(sq) + (piece ? ` ${piece.color} ${piece.role}` : '');

// The pieces on a board in words: "White: king g1, rooks a1 and f1. Black: king g8." names: squareName of every square.
function piecesIn(names) {
  const lists = { white: {}, black: {} };
  for (const n of names) { const m = /^([a-h][1-8]) (white|black) (\w+)/.exec(n); if (m) (lists[m[2]][m[3]] ||= []).push(m[1]); }
  for (const c in lists) for (const r in lists[c]) lists[c][r].sort();
  const side = c => ROLES.filter(r => lists[c][r]).map(r => { const at = lists[c][r]; return at.length === 1 ? `${r} ${at[0]}` : `${r}s ${at.slice(0, -1).join(', ')} and ${at[at.length - 1]}`; }).join(', ');
  // In another language: the name of each square, which has its words already, instead of a sentence.
  if (window.cbWords && !/^en/.test(document.documentElement.lang)) return names.filter(n => /^([a-h][1-8]) (white|black)/.test(n)).map(n => window.cbWords(n)).join(', ') || window.cbWords('There are no pieces to see.');
  const out = [['White', side('white')], ['Black', side('black')]].filter(x => x[1]).map(x => `${x[0]}: ${x[1]}.`).join(' ');
  return out || 'There are no pieces to see.';
}
const ROLES = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'], LETTER = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' };

// A move as it is said out loud: "Nxf3+" is "knight takes on f3, check".
export function spoken(san) {
  const m = /^(?:(O-O-O|O-O)|([QRBNP]?)@([a-h][1-8])|([KQRBN]?)([a-h]?[1-8]?)(x?)([a-h][1-8])(?:=([KQRBN]))?)([+#]?)/.exec(san);
  if (!m) return san;
  const end = m[9] === '#' ? ', checkmate' : m[9] ? ', check' : '';
  if (m[1]) return `castles ${m[1] === 'O-O' ? 'kingside' : 'queenside'}${end}`;
  if (m[3]) return `puts a ${LETTER[m[2]] || 'pawn'} on ${m[3]}${end}`;
  return `${LETTER[m[4]] || 'pawn'}${m[5] ? ' from ' + m[5] : ''} ${m[6] ? 'takes on' : 'to'} ${m[7]}${m[8] ? `, becomes a ${LETTER[m[8]]}` : ''}${end}`;
}
// The same for a board that only knows the position after the move. before: the pieces as they stood, if known.
export function saidMove(pos, from, to, before) {
  const color = opposite(pos.turn), p = pos.board.get(to), end = pos.isCheckmate() ? ', checkmate' : pos.isCheck() ? ', check' : '';
  const was = before && before.get(from), who = color === 'white' ? 'White' : 'Black', king = pos.board.kingOf(color);
  const castled = was ? was.role === 'king' && Math.abs((king & 7) - (from & 7)) > 1 : !p || p.color !== color || (p.role === 'king' && Math.abs((to & 7) - (from & 7)) > 1);
  if (castled) return `${who} castles ${(to & 7) > (from & 7) ? 'kingside' : 'queenside'}${end}`;
  if (!p) return '';
  const role = was && was.color === color ? was.role : p.role, taken = was && before.get(to), enPassant = was && role === 'pawn' && !taken && (from & 7) !== (to & 7);
  return `${who} ${role} from ${makeSquare(from)} ${taken || enPassant ? 'takes on' : 'to'} ${makeSquare(to)}${role !== p.role ? `, becomes a ${p.role}` : ''}${end}`;
}
function addCss() { if (!document.getElementById('bk-css')) document.head.insertAdjacentHTML('beforeend', `<style id="bk-css">${CSS}</style>`); }

// A board that is only looked at is one picture for a screen reader, with all its pieces in words.
// said: the move that led to it, on boards that step through a game; it is read out when it changes.
export function boardImage(el, board, said) {
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', piecesIn([...board.occupied].map(sq => squareName(sq, board.get(sq)))));
  if (said === undefined) return;
  addCss();
  let news = el.nextElementSibling;
  if (!news || !news.classList.contains('bk-news')) { news = document.createElement('p'); news.className = 'bk-news'; news.setAttribute('role', 'status'); el.after(news); }
  if (news.textContent !== said) news.textContent = said;
}

// The row of small bars that shows how the puzzles of a set went. results: 1 or true for right, 0 or false for wrong.
export function stepWords(el, results) {
  const got = Object.values(results).filter(r => r !== undefined && r !== null), right = got.filter(Boolean).length;
  el.setAttribute('role', 'img'); el.setAttribute('aria-label', got.length ? `So far: ${right} right, ${got.length - right} wrong` : 'None done yet');
}

// The window opens under the finger that moved the pawn. On an iPhone the end of that same tap would press the piece that
// comes to lie there, so only taps that begin in the window count.
export function onlyOwnTaps(win) {
  win.dataset.fresh = '1';
  if (win.ownTaps) return;
  win.ownTaps = true;
  win.addEventListener('pointerdown', () => { delete win.dataset.fresh; }, true);
  win.addEventListener('click', e => { if (win.dataset.fresh && e.detail && e.isTrusted) { e.preventDefault(); e.stopPropagation(); } }, true);
}

// A pawn reaches the last row. Chosen with the keyboard: go to the window with it, and back to the board afterwards.
export function promoKeys(keys, win, done) {
  onlyOwnTaps(win);
  if (!keys.active()) return done;
  win.querySelector('.promo-btn, [data-promo]').focus();
  const list = [...win.querySelectorAll('.promo-btn, [data-promo]')];
  win.onkeydown = e => {
    if (e.key === 'Escape') { const x = win.querySelector('#promo-cancel, [data-a="unpromo"], [data-act="unpromo"]'); if (x) x.click(); return; }
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], i = list.indexOf(document.activeElement);
    if (!step) return;
    e.preventDefault(); e.stopPropagation(); // from piece to piece, not through the game behind the window
    list[(i + step + list.length) % list.length].focus();
  };
  return r => { win.onkeydown = null; keys.focus(); done(r); };
}

// "Next puzzle", "Start" and the like go away when they are pressed. With a mouse or a finger that is fine, but someone who
// uses the keyboard would be sent to the top of the page: put them on the board instead.
const boards = [];
if (typeof document !== 'undefined') document.addEventListener('click', e => {
  if (e.detail || !e.isTrusted || !e.target.closest || !e.target.closest('button')) return;
  const look = () => {
    const on = document.activeElement;
    if (on && on !== document.body && on.offsetParent !== null) return;
    const b = boards.find(x => x.layer.isConnected && x.layer.offsetParent !== null);
    if (b && !document.querySelector('dialog[open]')) b.focus();
  };
  for (const ms of [50, 400, 1200]) setTimeout(look, ms);
});

// board: the element that holds the squares. pick(sq): a square was chosen. how: what Enter does, for boards that don't move pieces.
export function boardKeys(board, pick, how = 'Enter picks a piece up and puts it down.') {
  addCss();
  const layer = document.createElement('div');
  layer.className = 'bk';
  layer.setAttribute('role', 'group'); layer.setAttribute('aria-label', 'Chess board');
  layer.innerHTML = '<div role="button" tabindex="-1"></div>'.repeat(64) + `<p id="bk-how-${++made}">Arrow keys go from square to square. ${how} P reads out all the pieces.</p><p role="status"></p>`;
  layer.setAttribute('aria-describedby', 'bk-how-' + made);
  const cells = [...layer.children].slice(0, 64), news = layer.lastChild, named = [];
  board.classList.add('bk-on'); board.append(layer);
  let said = '', saidAt, at = 60, flipped = false; // counted from the top left, as the board is seen
  const squareOf = i => { const s = (7 - (i >> 3)) * 8 + (i & 7); return flipped ? 63 - s : s; };
  const active = () => layer.contains(document.activeElement);
  // Only one square is a stop for the Tab key.
  function go(i, focus) { cells[at].tabIndex = -1; at = i; cells[at].tabIndex = 0; if (focus) cells[at].focus(); }
  go(at);
  // The same words twice are only read out if they look different to the browser.
  const read = text => { news.textContent = news.textContent === text ? text + '\u00a0' : text; };
  layer.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'p' || e.key === 'P') { e.preventDefault(); e.stopPropagation(); read(piecesIn(named)); return; }
    const step = STEP[e.key];
    if (!step && e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault(); e.stopPropagation(); // the arrows also step through a game on some pages
    if (step) go(Math.max(0, Math.min(7, (at & 7) + step[0])) + 8 * Math.max(0, Math.min(7, (at >> 3) + step[1])), true);
    else if (!e.repeat) pick(squareOf(at));
  });
  layer.addEventListener('click', e => { const i = cells.indexOf(e.target); if (i >= 0) { go(i); pick(squareOf(i)); } }); // a screen reader's own "press"
  boards.push({ layer, focus: () => cells[at].focus({ preventScroll: true }) });
  return {
    // Puts the newly drawn squares (a fragment, or null if the page keeps its squares) under the layer. name(sq): what to call each square.
    draw(squares, flip, name) {
      if (squares) {
        const old = document.createRange();
        old.setStart(board, 0); old.setEndBefore(layer); old.deleteContents();
        board.prepend(squares);
      }
      if (!!flip !== flipped) { flipped = !!flip; if (active()) go(63 - at, true); } // stay on the same square
      cells.forEach((c, i) => { const t = name(squareOf(i)); if (named[i] !== t) c.setAttribute('aria-label', named[i] = t); });
    },
    // Read out by a screen reader, for example the opponent's move. n: which move it is, for when the same words come twice.
    say(text, n) { if (said === text && saidAt === n) return; said = text; saidAt = n; read(text); },
    active, focus: () => cells[at].focus(),
  };
}
