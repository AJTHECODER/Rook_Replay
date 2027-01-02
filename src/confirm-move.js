// "Confirm every move": a move is shown on the board first, and only played after a press on Confirm. For players whose mouse,
// finger or key slips now and then. Off until it is switched on, and kept in the browser with the other board settings.
// Used where a game is played (app.js, play.js, two-players.js, bughouse.js), not for puzzles and lessons.
import { boardAfter, makePremove } from './premoves.js';
import { readSettings, SETTINGS_KEY } from './style.js';

export const confirmOn = () => readSettings().confirmMoves === true;
// The checkbox that switches it. changed: called after a change, here or in another tab.
export function confirmSwitch(box, changed = () => {}) {
  box.checked = confirmOn();
  box.addEventListener('change', () => {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...readSettings(), confirmMoves: box.checked })); } catch (e) {}
    changed();
  });
  window.addEventListener('storage', e => { if (e.key !== SETTINGS_KEY) return; box.checked = confirmOn(); changed(); });
}

// The board as it looks with this move made on it.
export function boardWith(pos, move) {
  if (move.role) { const board = pos.board.clone(); board.set(move.to, { role: move.role, color: pos.turn }); return board; } // a piece from the pocket
  if (pos.rules === 'atomic' && pos.isLegal(move)) { const after = pos.clone(); after.play(move); return after.board; } // with what explodes
  const board = boardAfter(pos, pos.turn, [makePremove(pos, pos.turn, [], move.from, move.to, move.promotion)]);
  if (pos.board.get(move.from).role === 'pawn' && move.to === pos.epSquare && (move.from & 7) !== (move.to & 7)) board.take(move.to + (pos.turn === 'white' ? -8 : 8));
  return board;
}
export const isAsked = (move, sq) => !!move && (sq === move.from || sq === move.to);

// The second half of a double click, or a key that bounces, is the kind of slip this is for: it must not say yes.
const SLIP = 500; // ms
export const tooSoon = since => performance.now() - since < SLIP;

// --cfm: its height, so the pages with a board next to a column keep board and line on the screen together.
const CSS = `:root:has(.cfm:not([hidden])) { --cfm:78px; }
.cfm { display:flex; align-items:center; gap:8px; min-height:60px; margin:8px 0; padding:8px 10px; border-radius:8px; background:var(--panel); }
.cfm[hidden] { display:none; } .cfm > span { flex:1; min-width:0; font-size:14px; line-height:1.25; color:var(--muted); }
.cfm.on { position:sticky; bottom:calc(6px + env(safe-area-inset-bottom)); z-index:15; box-shadow:0 0 0 3px var(--accent), 0 6px 20px rgba(0,0,0,.4); } .cfm.on > span { font-size:17px; font-weight:700; color:var(--text); }
.cfm button { flex:none; min-height:44px; min-width:92px; touch-action:manipulation; } .cfm button[hidden] { display:none; }
.sq.chosen { box-shadow:inset 0 0 0 4px var(--mark); }`;
export function confirmCss() { if (!document.getElementById('cfm-css')) document.head.insertAdjacentHTML('beforeend', `<style id="cfm-css">${CSS}</style>`); }

// The line under a board. keys: that board's keyboard layer (board-keys.js).
export function confirmBar(under, keys, yes, no) {
  confirmCss();
  const bar = document.createElement('div');
  bar.className = 'cfm'; bar.hidden = true;
  bar.innerHTML = '<span role="status"></span><button type="button" class="cfm-yes primary" hidden>Confirm</button><button type="button" class="cfm-no" hidden>Cancel</button>';
  under.after(bar);
  const [words, ok, back] = bar.children;
  let asked = null, since = 0, home = null; // home: where someone who uses the keyboard was
  ok.onclick = () => { if (asked && !tooSoon(since)) yes(); };
  back.onclick = () => { if (asked) no(); };
  bar.addEventListener('keydown', e => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); }); // held down since the move was chosen
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && asked && !e.defaultPrevented) no(); });
  // on: the choice is switched on and a game is going. ask: the move waiting for an answer (any object, a new one each time) or null. san: how it is written.
  return function show(on, ask, san) {
    bar.hidden = !on;
    bar.classList.toggle('on', !!ask);
    const text = ask ? `Play ${san}?` : 'Choose a move, then confirm it here.';
    if (bar.dataset.text !== text) { bar.dataset.text = text; words.textContent = text; } // the page may show the words in another language
    if (ask === asked) return;
    const typing = document.activeElement && document.activeElement.matches('input:not([type=checkbox])');
    const held = bar.contains(document.activeElement);
    asked = ask;
    if (ask) {
      since = performance.now();
      ok.hidden = back.hidden = false;
      if (typing) { const box = document.activeElement; home = () => box.focus(); } else if (keys.active()) home = () => keys.focus();
      if (home) ok.focus({ preventScroll: true });
    } else {
      if (held) (home || (() => keys.focus()))();
      home = null; ok.hidden = back.hidden = true;
    }
  };
}
