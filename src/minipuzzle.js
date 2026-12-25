// A small, self-contained puzzle board (tap a piece, then a square), used by the level quiz and the
// embeddable daily puzzle. Puzzles are in the Lichess format: the first move is the opponent's, then you
// and the opponent take turns. Any move that gives checkmate counts as correct.
import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { parseUci, makeUci, opposite } from 'chessops/util';
import { pieceImg, readSettings, THEME_PAIRS } from './style.js';
import { destsFor } from './moves.js';

// ---------------------------------------------------------------- puzzle data (same files as the Puzzles page)
const bandFiles = new Map(), here = new Map(); // here: the files that have arrived
export const puzzleBand = r => Math.min(2900, Math.max(400, Math.floor(r / 100) * 100));
export function loadBand(b) {
  b = puzzleBand(b);
  if (!bandFiles.has(b)) bandFiles.set(b, fetch(`/data/puzzles/r${String(b).padStart(4, '0')}.json`).then(r => r.json())
    .then(list => list.map(p => ({ id: p[0], fen: p[1], moves: p[2].split(' '), rating: p[3], themes: p[4] ? p[4].split(' ') : [], band: b }))).then(list => { here.set(b, list); return list; }).catch(() => { bandFiles.delete(b); return []; })); // not loaded: try again next time
  return bandFiles.get(b);
}
export async function pickNear(target, avoid = new Set()) {
  // The files that are here already are enough. If there are none, one is, at a random place near the rating.
  const fits = p => !avoid.has(p.id) && Math.abs(p.rating - target) <= 100 && p.moves.length >= 2;
  let one = [...here.values()].flat().filter(fits);
  if (!one.length) one = (await loadBand(target + Math.random() * 200 - 100)).filter(fits);
  if (one.length) return one[Math.floor(Math.random() * one.length)];
  for (const spread of [100, 200, 400]) {
    const lists = await Promise.all([-spread, 0, spread].map(d => loadBand(target + d)));
    const pool = lists.flat().filter(p => !avoid.has(p.id) && Math.abs(p.rating - target) <= spread && p.moves.length >= 2);
    if (pool.length) return pool[Math.floor(Math.random() * pool.length)];
  }
  return (await loadBand(target))[0];
}
// Today's puzzle: the same one for everyone on CheckBlitz (same rule as the Puzzles page).
export function todayKey() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export async function dailyPuzzle() {
  const key = todayKey();
  let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const list = (await loadBand(1300 + (h % 6) * 100)).filter(p => p.moves.length >= 4);
  return list[h % list.length];
}

// ---------------------------------------------------------------- the board
const sq = s => 'abcdefgh'[s & 7] + ((s >> 3) + 1);
export function mountPuzzle(el, pz, opts = {}) {
  const T = THEME_PAIRS[readSettings().theme] || ['#e3f5f1', '#4fb0bf'];
  const pos = Chess.fromSetup(parseFen(pz.fen).unwrap()).unwrap();
  // opts.solverFirst: the solver moves first (puzzles made from a position, like the video puzzles).
  // opts.alts: { index: [uci, ...] } other moves that also solve the puzzle at that point.
  // opts.goal: 'stalemate' when the puzzle asks for a stalemate: then any stalemate counts as correct, and a checkmate doesn't.
  // opts.drag: pieces can be dragged too (touching the board then moves pieces instead of scrolling the page).
  const S = { pos, idx: 0, color: opts.solverFirst ? pos.turn : opposite(pos.turn), sel: null, last: null, wrong: null, hint: null, done: false, failed: false, busy: !opts.solverFirst };
  const flip = S.color === 'black';
  const status = (t, kind = '') => opts.onStatus && opts.onStatus(t, kind);

  function render() {
    const legal = S.sel !== null ? [...destsFor(S.pos, S.sel).keys()] : [];
    let h = '';
    for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
      const rank = flip ? vr : 7 - vr, file = flip ? 7 - vf : vf, s = rank * 8 + file;
      const p = S.pos.board.get(s), light = (rank + file) % 2 === 1;
      let bg = light ? T[0] : T[1], mark = '';
      if (S.last && (S.last.from === s || S.last.to === s)) mark = 'rgba(255,201,60,.75)';
      if (S.sel === s) mark = 'rgba(122,63,242,.45)';
      if (S.wrong === s) mark = 'rgba(224,80,60,.6)';
      if (S.hint === s) mark = 'rgba(122,63,242,.6)';
      h += `<button type="button" class="mp-sq" data-s="${s}" aria-label="${sq(s)}${p ? ' ' + p.color + ' ' + p.role : ''}" style="background:${bg};${mark ? `box-shadow:inset 0 0 0 999px ${mark};` : ''}">`
        + (p ? `<img src="${pieceImg(p.color, p.role)}" alt="" draggable="false">` : '')
        + (legal.includes(s) ? `<span class="mp-dot${p ? ' cap' : ''}"></span>` : '')
        + (vf === 0 ? `<span class="mp-c r" style="color:${light ? T[1] : T[0]}">${rank + 1}</span>` : '')
        + (vr === 7 ? `<span class="mp-c f" style="color:${light ? T[1] : T[0]}">${'abcdefgh'[file]}</span>` : '') + '</button>';
    }
    el.innerHTML = `<div class="mp-board${opts.drag ? ' mp-drag' : ''}">${h}</div>`;
  }
  function play(m) { S.pos.play(m); S.last = m; }
  function opponent() {
    S.busy = true;
    setTimeout(() => {
      if (S.idx < pz.moves.length) { play(parseUci(pz.moves[S.idx])); S.idx++; }
      S.busy = false; render();
      if (S.idx >= pz.moves.length) finish();
      else status(`Your move: find the best move for ${S.color === 'white' ? 'White' : 'Black'}.`);
    }, 450);
  }
  function finish() { S.done = true; render(); opts.onDone && opts.onDone({ solved: !S.failed, helped: S.helped || false }); }
  function tryMove(from, to) {
    const expected = parseUci(pz.moves[S.idx]);
    const p = S.pos.board.get(from);
    let m = { from, to };
    if (p && p.role === 'pawn' && (to >> 3 === 7 || to >> 3 === 0)) m.promotion = expected.from === from && expected.to === to && expected.promotion ? expected.promotion : 'queen';
    if (!S.pos.isLegal(m)) return false;
    const after = S.pos.clone(); after.play(m);
    const uci = u => makeUci(normalizeMove(S.pos, u)), mine = uci(m);
    const best = mine === uci(expected) || (opts.goal === 'stalemate' ? after.isStalemate() : after.isCheckmate());
    const alt = !best && ((opts.alts && opts.alts[S.idx]) || []).some(u => uci(parseUci(u)) === mine);
    if (best || alt) {
      play(m); S.idx = alt ? pz.moves.length : S.idx + 1; S.viaAlt = alt; S.sel = null; S.hint = null; render();
      if (S.idx >= pz.moves.length || S.pos.isCheckmate() || S.pos.isStalemate()) { status(S.failed ? 'Solved, with help.' : 'Correct! Puzzle solved.', 'good'); finish(); }
      else { status('Good move! Keep going…', 'good'); opponent(); }
    } else {
      S.failed = true; S.wrong = to; S.sel = null; render();
      status('Not the best move. Try again, or show the answer.', 'bad');
      opts.onMiss && opts.onMiss();
      setTimeout(() => { S.wrong = null; render(); }, 700);
    }
    return true;
  }
  el.onpointerdown = el.onpointermove = el.onpointerup = el.onpointercancel = null;
  if (opts.drag) setupDrag();
  function setupDrag() {
    let press = null;
    const at = e => { const t = document.elementFromPoint(e.clientX, e.clientY), b = t && t.closest('.mp-sq'); return b && el.contains(b) ? +b.dataset.s : null; };
    const drop = () => { if (press && press.ghost) press.ghost.remove(); press = null; };
    el.onpointerdown = e => {
      const s = at(e); if (s === null || S.done || S.busy || e.button > 0) return;
      e.preventDefault(); drop();
      if (S.sel !== null && destsFor(S.pos, S.sel).has(s)) { tryMove(S.sel, s); return; }
      const p = S.pos.board.get(s), own = p && p.color === S.color && S.pos.turn === S.color;
      S.sel = own ? s : null; S.hint = null; render();
      if (own) { press = { s, x: e.clientX, y: e.clientY, img: pieceImg(p.color, p.role), size: el.firstChild.offsetWidth / 8 }; try { el.setPointerCapture(e.pointerId); } catch (err) {} }
    };
    el.onpointermove = e => {
      if (!press) return;
      if (!press.ghost && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) {
        const g = press.ghost = document.createElement('img'); g.src = press.img; g.className = 'mp-ghost'; g.style.width = g.style.height = press.size + 'px'; document.body.appendChild(g);
        const img = el.querySelector(`[data-s="${press.s}"] img`); if (img) img.style.opacity = '.3';
      }
      if (press.ghost) { press.ghost.style.left = (e.clientX - press.size / 2) + 'px'; press.ghost.style.top = (e.clientY - press.size / 2) + 'px'; }
    };
    el.onpointerup = e => {
      const p = press; if (!p) return;
      const moved = !!p.ghost; drop(); if (!moved) return;
      const to = at(e);
      if (S.done || S.busy || to === null || to === p.s || !tryMove(p.s, to)) render();
    };
    el.onpointercancel = () => { if (press) { drop(); render(); } };
  }
  el.onclick = e => {
    if (opts.drag && e.detail) return; // the pointer events above did it; this is for the keyboard
    const b = e.target.closest('.mp-sq'); if (!b || S.done || S.busy) return;
    const s = +b.dataset.s, p = S.pos.board.get(s);
    if (S.sel !== null && S.sel !== s && (!(p && p.color === S.color) || destsFor(S.pos, S.sel).has(s))) { tryMove(S.sel, s); return; }
    S.sel = p && p.color === S.color && S.pos.turn === S.color ? (S.sel === s ? null : s) : null; S.hint = null; render();
  };
  if (opts.solverFirst) { status(`${S.color === 'white' ? 'White' : 'Black'} to play. Find the best move!`); render(); }
  else { status(`${S.color === 'white' ? 'White' : 'Black'} to play, after the opponent’s move…`); render(); opponent(); }
  return {
    hint() { if (S.done || S.busy) return; S.helped = true; S.hint = parseUci(pz.moves[S.idx]).from; render(); status('The purple square shows which piece to move.'); },
    showAnswer() {
      if (S.done || S.busy) return;
      S.failed = true; S.helped = true; const m = parseUci(pz.moves[S.idx]); play(m); S.idx++; render();
      status('That was the answer.', 'bad');
      if (S.idx >= pz.moves.length) finish(); else opponent();
    },
    get state() { return S; },
  };
}

// Styles for the board (inject once).
export const MINI_CSS = `.mp-board{display:grid;grid-template-columns:repeat(8,1fr);aspect-ratio:1;border-radius:8px;overflow:hidden;user-select:none;width:100%}
.mp-sq{position:relative;border:0;padding:0;margin:0;aspect-ratio:1;cursor:pointer;display:block}
.mp-sq img{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.mp-dot{position:absolute;left:36%;top:36%;width:28%;height:28%;border-radius:50%;background:rgba(0,0,0,.25);pointer-events:none}
.mp-c{position:absolute;font:700 11px/1 sans-serif;pointer-events:none}.mp-c.r{left:3px;top:3px}.mp-c.f{right:3px;bottom:2px}
.mp-drag{touch-action:none}.mp-ghost{position:fixed;z-index:60;pointer-events:none}
.mp-dot.cap{left:4%;top:4%;width:92%;height:92%;background:none;box-shadow:inset 0 0 0 5px rgba(0,0,0,.25)}`;
