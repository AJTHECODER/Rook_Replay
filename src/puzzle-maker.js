// The puzzle maker (/puzzle-maker): put pieces on the board, or take a position from one of your games; Stockfish checks
// that the goal you chose is possible, with one clear answer (src/puzzle-check.js); then the puzzle gets a link to send (src/player-puzzles.js).
import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { SquareSet } from 'chessops/squareSet';
import { parseSquare, parseUci } from 'chessops/util';
import { Board } from './school-board.js';
import { esc } from './school-drill.js';
import { pieceImg } from './style.js';
import { checkPuzzle, readPosition, taskText } from './puzzle-check.js';
import { findPuzzle, keyOf, positionsOf } from './puzzle-find.js';
import { browserEngine } from './puzzle-engine.js';
import { secondTap } from './second-tap.js';

const $ = id => document.getElementById(id), panel = $('panel'), el = $('board'), KEY = 'cb-puzzle-draft';
const KINGS = '4k3/8/8/8/8/8/8/4K3 w - - 0 1', LETTER = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };
// exact: the position's whole text when it came from a game, until a piece is moved (it knows about castling and en passant).
const S = { board: null, turn: 'white', goal: 'mate', exact: null, tool: 'wQ', title: '', result: null, editing: false, from: '' }; // from: the game an automatic puzzle was found in
const GOALS = { material: 'win material', mate: 'checkmate', stalemate: 'stalemate' };
const bd = Board(el, { onMove() {}, onPick: sq => { if (S.editing) tap(sq); }, how: 'Enter puts the picked piece there, or takes it away.', quiet: true }); // it only shows the pieces; the pointer events below do the editing
let member = false;

async function api(url, data, method = data ? 'POST' : 'GET') {
  const r = await fetch(url, { method, credentials: 'same-origin', ...(data ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : {}) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'That didn’t work. Please try again.'), { status: r.status });
  return j;
}

// ---------------------------------------------------------------- the position
function castling(board) { // a king and a rook on their first squares may castle
  const has = (sq, color, role) => { const p = board.get(sq); return p && p.color === color && p.role === role; };
  let set = SquareSet.empty();
  for (const [king, rooks, color] of [[4, [0, 7], 'white'], [60, [56, 63], 'black']]) if (has(king, color, 'king')) for (const r of rooks) if (has(r, color, 'rook')) set = set.with(r);
  return set;
}
const fenNow = () => S.exact || makeFen({ board: S.board, pockets: undefined, turn: S.turn, castlingRights: castling(S.board), epSquare: undefined, remainingChecks: undefined, halfmoves: 0, fullmoves: 1 });
function load(fen) {
  const r = parseFen(fen); if (r.isErr) return false;
  S.board = r.value.board.clone(); S.turn = r.value.turn; S.exact = fen; return true;
}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ fen: fenNow(), goal: S.goal, title: S.title, result: S.result, from: S.from })); } catch (e) {} };
const draw = (arrows = []) => { bd.set({ board: S.board, turn: S.turn }, S.turn === 'black'); bd.arrows(arrows); };
const editing = on => { S.editing = on; el.classList.toggle('fixed', !on); };
function changed() { S.exact = null; S.result = null; S.from = ''; keep(); draw(); }

const piece = k => ({ color: k[0] === 'w' ? 'white' : 'black', role: LETTER[k[1]] });
const tell = text => { if ($('say')) $('say').textContent = text; };
// Puts a piece on a square. Each side always has exactly one king, so a king moves there and nothing can take its place.
function put(p, sq) {
  const there = S.board.get(sq);
  if (there && there.role === 'king' && !(p.role === 'king' && p.color === there.color)) return tell('The kings have to stay. Drag a king to move it.');
  if (p.role === 'pawn' && (sq < 8 || sq > 55)) return tell('Pawns can’t stand on the first or the last row.');
  if (p.role === 'king') S.board.take(S.board.kingOf(p.color));
  S.board.set(sq, p); tell(''); changed(); return true;
}
function tap(sq) {
  const there = S.board.get(sq);
  if (S.tool === 'x') { if (there && there.role === 'king') tell('The kings have to stay.'); else if (there) { S.board.take(sq); tell(''); changed(); } return; }
  const p = piece(S.tool);
  if (there && there.role !== 'king' && there.color === p.color && there.role === p.role) { S.board.take(sq); tell(''); changed(); } else put(p, sq);
}
const squareAt = e => { const t = document.elementFromPoint(e.clientX, e.clientY), c = t && t.closest('.sq'); return c && el.contains(c) ? parseSquare(c.dataset.sq) : null; };
// One finger or the mouse: a tap uses the picked piece; a drag moves a piece on the board, or brings a new one to it.
function follow(e, img, onEnd, onTap) {
  const x = e.clientX, y = e.clientY, size = el.offsetWidth / 8; let ghost = null;
  const place = ev => { ghost.style.left = ev.clientX - size / 2 + 'px'; ghost.style.top = ev.clientY - size / 2 + 'px'; };
  const move = ev => {
    if (ev.pointerId !== e.pointerId) return;
    if (!ghost && img && Math.hypot(ev.clientX - x, ev.clientY - y) > 6) { ghost = Object.assign(document.createElement('img'), { src: img, className: 'ghost', alt: '' }); ghost.style.width = ghost.style.height = size + 'px'; document.body.appendChild(ghost); }
    if (ghost) place(ev);
  };
  const end = ev => {
    if (ev.pointerId !== e.pointerId) return;
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
    const dragged = !!ghost; if (ghost) ghost.remove();
    if (ev.type === 'pointercancel') return;
    if (dragged) onEnd(squareAt(ev)); else if (onTap) onTap();
  };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
}
el.addEventListener('pointerdown', e => {
  if (!S.editing || e.button > 0 || !e.isPrimary) return;
  const from = squareAt(e); if (from === null) return; e.preventDefault();
  const p = S.board.get(from);
  follow(e, p && pieceImg(p.color, p.role), to => {
    if (to === from) return;
    if (to === null) { if (p.role === 'king') tell('The kings have to stay.'); else { S.board.take(from); tell(''); changed(); } return; }
    if (put(p, to) && p.role !== 'king') { S.board.take(from); changed(); }
  }, () => tap(from));
});

// ---------------------------------------------------------------- screen 1: the pieces
function editScreen() {
  editing(true); draw();
  const buttons = [...'KQRBNP'].map(l => 'w' + l).concat([...'KQRBNP'].map(l => 'b' + l));
  panel.innerHTML = `<button type="button" class="wide auto" data-a="auto">✨ Make one for me</button><div class="pal" role="group" aria-label="Pieces">${buttons.map(k => { const p = piece(k); return `<button type="button" data-tool="${k}" aria-label="${p.color} ${p.role}"><img alt="" draggable="false" src="${pieceImg(p.color, p.role)}"></button>`; }).join('')}</div>
    <div class="tools"><button type="button" data-tool="x">Remove</button><button type="button" data-a="clear">Start again</button></div>
    <p class="muted small">Pick a piece, then tap the board. You can also drag pieces.</p>
    <p class="say bad" id="say" role="status"></p>
    <h3>The goal</h3>
    <div class="turn" role="group" aria-label="Who has to do it">${['white', 'black'].map(c => `<button type="button" data-turn="${c}">${c === 'white' ? 'White' : 'Black'} to…</button>`).join('')}</div>
    <div class="turn" role="group" aria-label="What they have to do">${Object.entries(GOALS).map(([k, t]) => `<button type="button" data-goal="${k}">${t}</button>`).join('')}</div>
    <p class="muted small" id="goal"></p>
    <div class="row"><button type="button" class="primary" data-a="check">Check my puzzle</button><button type="button" data-a="games">Use one of my games</button></div>`;
  marks();
}
function marks() {
  for (const b of panel.querySelectorAll('[data-tool]')) { const on = b.dataset.tool === S.tool; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
  for (const b of panel.querySelectorAll('[data-goal]')) { const on = b.dataset.goal === S.goal; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
  const who = S.turn === 'white' ? 'White' : 'Black';
  if ($('goal')) $('goal').textContent = `${who} plays first and has to ${{ mate: 'give checkmate', material: 'win a piece or a pawn', stalemate: 'reach a stalemate, so the game is a draw' }[S.goal]}.`;
  for (const b of panel.querySelectorAll('[data-turn]')) { const on = b.dataset.turn === S.turn; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
}
panel.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-tool]'); if (!b || e.button > 0 || b.dataset.tool === 'x') return;
  S.tool = b.dataset.tool; marks(); const p = piece(S.tool);
  follow(e, pieceImg(p.color, p.role), to => { if (to !== null) put(p, to); });
});

// ---------------------------------------------------------------- screen 2: the check
let engine = null, run = 0;
async function check() {
  const my = ++run, fen = fenNow();
  const quick = readPosition(fen); if (quick.problem) return problem(quick.problem, '', []);
  editing(false); draw();
  panel.innerHTML = '<h2>Checking your puzzle</h2><p id="step"></p><div class="wait" aria-hidden="true"><i></i></div><p class="muted small">This can take up to half a minute.</p><button type="button" data-a="stop">Stop</button>';
  engine = engine || browserEngine();
  // The pause lets the browser show each step before the next one starts.
  const step = text => { if (my === run) $('step').textContent = text; };
  await new Promise(r => setTimeout(r, 60));
  try {
    const r = await checkPuzzle(fen, async (f, o) => { if (my !== run) throw new Error('stopped'); return engine.ask(f, o); }, step, S.goal);
    if (my !== run) return;
    if (r.ok) { S.result = r; keep(); goodScreen(); } else problem(r.problem, r.tip, r.arrows);
  } catch (e) { if (my === run) problem('The checker didn’t work this time.', 'Check your internet connection and try again.', []); }
}
// "Make one for me": the player's own newest games first, then famous games (all of them for visitors).
const SEEN = 'cb-puzzle-seen', OWN_GAMES = 5, FAMOUS_GAMES = 12;
const dateOf = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
async function* gamesToSearch() {
  if (member) {
    let own = []; try { own = (await api('/api/games')).games.filter(g => g.variant === 'standard' && g.ply_count > 8).slice(0, OWN_GAMES); } catch (e) {}
    for (const g of own) { let game; try { game = (await api('/api/games/' + g.id)).game; } catch (e) { continue; } yield { from: `your game on ${dateOf(g.created_at)}`, look: 'Looking through your games…', positions: () => positionsOf(game.start_fen, game.moves) }; }
  }
  const all = await api('/data/famous.json');
  for (let i = 0; i < FAMOUS_GAMES; i++) { const g = all[Math.floor(Math.random() * all.length)]; yield { from: `${g.white} against ${g.black}, ${g.year}`, look: 'Looking through famous games…', positions: () => positionsOf(null, g.moves.split(' ')) }; }
}
async function auto() {
  const my = ++run; editing(false);
  panel.innerHTML = '<h2>Making a puzzle for you</h2><p id="step"></p><div class="wait" aria-hidden="true"><i></i></div><p class="muted small">This can take a minute or two.</p><button type="button" data-a="stop">Stop</button>';
  engine = engine || browserEngine();
  let seen = []; try { seen = JSON.parse(localStorage.getItem(SEEN) || '[]'); if (!Array.isArray(seen)) seen = []; } catch (e) {}
  const ask = async (f, o) => { if (my !== run) throw new Error('stopped'); return engine.ask(f, o); };
  try {
    for await (const g of gamesToSearch()) {
      if (my !== run) return;
      $('step').textContent = g.look;
      const r = await findPuzzle(g.positions(), ask, new Set(seen));
      if (my !== run) return;
      if (!r) continue;
      try { localStorage.setItem(SEEN, JSON.stringify([...seen, keyOf(r.fen)].slice(-200))); } catch (e) {}
      load(r.fen); S.result = r; S.goal = r.goal === 'mate' ? 'mate' : 'material'; S.from = g.from; S.title = ''; keep(); goodScreen(); return;
    }
    problem('No good moment turned up this time.', 'Try again, or put the pieces on the board yourself.', []);
  } catch (e) { if (my === run) problem('The puzzle finder didn’t work this time.', 'Check your internet connection and try again.', []); }
}
function problem(text, tip, arrows) {
  editing(false); draw(arrows);
  panel.innerHTML = `<h2>Not a puzzle yet</h2><p>${esc(text)}</p>${tip ? `<p class="muted">${esc(tip)}</p>` : ''}<button type="button" class="primary" data-a="edit">Change the board or the goal</button>`;
}

// ---------------------------------------------------------------- screen 3: it works, give it a name
function answerText(r) {
  let n = 1, black = r.fen.split(' ')[1] === 'b';
  return r.sans.map((s, i) => { const t = black ? (i ? '' : n + '… ') + s : `${n}. ${s}`; if (black) n++; black = !black; return t; }).join(' ');
}
function goodScreen() {
  const r = S.result; editing(false); draw([r.moves[0].slice(0, 4)]);
  panel.innerHTML = `<h2 class="good">It works!</h2><p>${esc(taskText(S.turn, r.goal, r.n))}. There is one clear answer:</p><p class="answer">${esc(answerText(r))}</p>${S.from ? `<p class="muted small">From ${esc(S.from)}.</p>` : ''}
    <form id="f"><label for="title">Give it a name</label><input class="wide" id="title" maxlength="50" autocomplete="off" placeholder="Can you solve this?" value="${esc(S.title)}">
    <p class="say bad" id="say" role="alert"></p>
    ${member ? '' : '<p class="muted small">You need a free account to send a puzzle. Yours is kept here while you make one.</p>'}
    <div class="row">${member ? '<button class="primary" type="submit">Get the link</button>' : '<a class="btn primary" href="/login?signup=1&next=/puzzle-maker">Sign up or log in</a>'}${S.from ? '<button type="button" data-a="auto">Another one</button>' : ''}<button type="button" data-a="edit">Change the board</button></div></form>`;
  $('title').oninput = e => { S.title = e.target.value; keep(); };
  $('f').onsubmit = async e => {
    e.preventDefault(); if (!member) return;
    const b = panel.querySelector('[type=submit]'); b.disabled = true; tell('');
    try {
      const j = await api('/api/player-puzzles', { title: S.title, fen: r.fen, moves: r.moves, goal: r.goal });
      try { localStorage.removeItem(KEY); } catch (er) {}
      doneScreen(j); mine();
    } catch (er) { tell(er.message); b.disabled = false; }
  };
}
const linkOf = id => `${location.origin}/p/${id}`;
async function copy(b, id) {
  try { await navigator.clipboard.writeText(linkOf(id)); const t = b.textContent; b.textContent = 'Copied ✓'; setTimeout(() => { b.textContent = t; }, 1800); }
  catch (e) { if ($('url')) $('url').select(); else prompt('Copy this link:', linkOf(id)); }
}
function doneScreen({ id, title }) {
  draw();
  panel.innerHTML = `<h2 class="good">Your puzzle is ready</h2><p>Send this link to a friend. They don’t need an account.</p><input class="wide" id="url" readonly aria-label="Link to your puzzle" value="${esc(linkOf(id))}">
    <div class="row"><button type="button" class="primary" id="copy">Copy link</button>${navigator.share ? '<button type="button" id="share">Send…</button>' : ''}<a class="btn" href="/p/${id}">Try it</a><button type="button" data-a="new">Make another</button></div>`;
  $('copy').onclick = e => copy(e.currentTarget, id);
  if ($('share')) $('share').onclick = () => navigator.share({ title, text: title, url: linkOf(id) }).catch(() => {});
}

// ---------------------------------------------------------------- a position from one of your games
const back = '<button type="button" data-a="edit">Back</button>';
async function gamesScreen() {
  editing(false);
  if (!member) { panel.innerHTML = `<h2>Use one of your games</h2><p>Log in to see the games you played.</p><div class="row"><a class="btn primary" href="/login?next=/puzzle-maker">Log in</a>${back}</div>`; return; }
  panel.innerHTML = `<h2>Pick a game</h2><p class="muted">One moment…</p>${back}`;
  const here = panel.firstChild, gone = () => panel.firstChild !== here; // "Back" was pressed while the list was on its way
  let games; try { games = (await api('/api/games')).games.filter(g => g.variant === 'standard' && g.ply_count > 1); } catch (e) { if (!gone()) panel.innerHTML = `<h2>Pick a game</h2><p>${esc(e.message)}</p>${back}`; return; }
  if (gone()) return;
  const name = g => g.name || `${{ win: 'Won', loss: 'Lost', draw: 'Drew' }[g.result] || 'Played'} against ${g.opponent || (/^e\d+$/.test(g.preset || '') ? 'the ' + g.preset.slice(1) + ' bot' : 'a bot')}`;
  panel.innerHTML = `<h2>Pick a game</h2>${games.length ? `<div class="games">${games.map(g => `<button type="button" data-game="${g.id}">${esc(name(g))}<span>${esc(dateOf(g.created_at))}</span></button>`).join('')}</div>` : '<p>You have no finished games of normal chess yet.</p>'}${back}`;
}
async function pickScreen(id) {
  const here = panel.firstChild;
  let g; try { g = (await api('/api/games/' + id)).game; } catch (e) { if (panel.firstChild === here) problem(e.message, '', []); return; }
  if (panel.firstChild !== here) return;
  const pos = Chess.fromSetup(parseFen(g.start_fen).unwrap()).unwrap(), all = [pos.clone()];
  for (const u of g.moves) { const m = parseUci(u), n = m && normalizeMove(pos, m); if (!n || !pos.isLegal(n)) break; pos.play(n); all.push(pos.clone()); }
  let at = Math.max(0, all.length - 2);
  panel.innerHTML = `<h2>Find the position</h2><p>Go to the moment before the good move.</p><div class="step"><button type="button" data-by="-1" aria-label="One move back">◀</button><input type="range" min="0" max="${all.length - 1}" aria-label="Move"><button type="button" data-by="1" aria-label="One move on">▶</button></div>
    <p id="who" role="status"></p><div class="row"><button type="button" class="primary" id="use">Use this position</button><button type="button" data-a="games">Another game</button></div>`;
  const slider = panel.querySelector('input'), show = i => { at = Math.max(0, Math.min(all.length - 1, i)); slider.value = at; bd.set(all[at], g.player_color === 'black'); bd.arrows([]); $('who').textContent = `${all[at].turn === 'white' ? 'White' : 'Black'} plays next.`; };
  slider.oninput = () => show(+slider.value);
  for (const b of panel.querySelectorAll('[data-by]')) b.onclick = () => show(at + +b.dataset.by);
  $('use').onclick = () => { load(makeFen(all[at].toSetup())); S.result = null; S.from = ''; keep(); editScreen(); };
  show(at);
}

// ---------------------------------------------------------------- the puzzles you made
async function mine() {
  if (!member) return;
  let list; try { list = (await api('/api/player-puzzles')).puzzles; } catch (e) { return; }
  if (!list) return; // the page was left before the answer came
  const box = $('mine'); box.hidden = !list.length;
  const line = p => p.hidden ? 'Taken off by CheckBlitz' : p.tries ? `${p.task} · tried ${p.tries === 1 ? 'once' : p.tries + ' times'}, solved ${p.solves === 1 ? 'once' : p.solves ? p.solves + ' times' : 'by nobody yet'}` : `${p.task} · nobody has tried it yet`;
  box.innerHTML = '<h2>Your puzzles</h2>' + list.map(p => `<div class="mine"><div>${p.hidden ? `<b>${esc(p.title)}</b>` : `<a href="/p/${p.id}"><b>${esc(p.title)}</b></a>`}<br><span class="muted small">${esc(line(p))}</span></div>${p.hidden ? '' : `<button type="button" data-copy="${p.id}">Copy link</button><button type="button" data-del="${p.id}">Delete</button>`}</div>`).join('');
}
$('mine').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.copy) return copy(b, b.dataset.copy);
  if (secondTap(e)) return; // a double tap is not a yes
  if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Really delete?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Delete'; } }, 4000); return; }
  b.disabled = true; try { await api('/api/player-puzzles/' + b.dataset.del, null, 'DELETE'); } catch (er) {} mine();
});

panel.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.tool) { S.tool = b.dataset.tool; marks(); }
  else if (b.dataset.turn) { if (S.turn !== b.dataset.turn) { S.turn = b.dataset.turn; changed(); marks(); } }
  else if (b.dataset.goal) { S.goal = b.dataset.goal; S.result = null; keep(); marks(); }
  else if (b.dataset.game) pickScreen(b.dataset.game);
  else if (b.dataset.a === 'check') check();
  else if (b.dataset.a === 'auto') auto();
  else if (b.dataset.a === 'games') gamesScreen();
  else if (b.dataset.a === 'edit') editScreen();
  else if (b.dataset.a === 'stop') { run++; engine.stop(); editScreen(); }
  else if (b.dataset.a === 'clear' || b.dataset.a === 'new') { load(KINGS); S.exact = null; S.title = ''; S.result = null; S.from = ''; keep(); editScreen(); }
});

(async () => {
  try { await api('/api/player-puzzles'); member = true; } catch (e) { member = e.status !== 401 && member; }
  let d = null; try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  if (!d || typeof d.fen !== 'string' || !load(d.fen) || S.board.white.intersect(S.board.king).size() !== 1 || S.board.black.intersect(S.board.king).size() !== 1) { load(KINGS); S.exact = null; d = null; }
  if (d) { if (Object.hasOwn(GOALS, d.goal)) S.goal = d.goal; S.title = String(d.title || '').slice(0, 50); S.result = d.result && d.result.ok ? d.result : null; S.from = S.result ? String(d.from || '').slice(0, 120) : ''; }
  if (S.result) goodScreen(); else editScreen();
  mine();
})();
