// CheckBlitz puzzles page: rated puzzles, Puzzle Sprint, Puzzle Survival, daily puzzle and themes (Lichess puzzle set, CC0).
import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { parseUci, makeUci, makeSquare, parseSquare, squareFile, squareRank, opposite } from 'chessops/util';
import { glide, pieceImg, THEME_PAIRS, maybeAnimate, markDragDrop } from './style.js';
import { useQuota, limitHtml, limitPopup, proLockHtml, resetTime } from './plan.js';
import { CARDS_A_DAY, cardQuestion, comesBack, inDays } from './mistake-cards.js';
import { setupReminder } from './remind.js';
import { addWaiting, ask, dropWaiting, oneTab, rememberMe, rememberedMe, waiting, withAge } from './waiting.js';
import { moveSound, moveKind, tone } from './move-sounds.js';
import { countUse } from './count-use.js';
import { addDays, dayKey, hasBegun, puzzleOf } from './daily.js';
import { carryOver } from './visitor.js';
import { secondTap } from './second-tap.js';
import { boardKeys, promoKeys, spoken, squareName } from './board-keys.js';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const THEMES = [
  ['mateIn1', 'Mate in 1'], ['mateIn2', 'Mate in 2'], ['mateIn3', 'Mate in 3'], ['fork', 'Fork'], ['pin', 'Pin'], ['skewer', 'Skewer'],
  ['discoveredAttack', 'Discovered attack'], ['sacrifice', 'Sacrifice'], ['hangingPiece', 'Hanging piece'], ['deflection', 'Deflection'],
  ['attraction', 'Attraction'], ['backRankMate', 'Back-rank mate'], ['promotion', 'Promotion'], ['quietMove', 'Quiet move'],
  ['defensiveMove', 'Defence'], ['zugzwang', 'Zugzwang'], ['kingsideAttack', 'Kingside attack'], ['exposedKing', 'Exposed king'],
  ['advancedPawn', 'Advanced pawn'], ['opening', 'Opening'], ['middlegame', 'Middlegame'], ['endgame', 'Endgame'],
  ['rookEndgame', 'Rook endgame'], ['pawnEndgame', 'Pawn endgame'],
  ['doubleCheck', 'Double check'], ['discoveredCheck', 'Discovered check'], ['capturingDefender', 'Remove the defender'],
  ['intermezzo', 'In-between move'], ['trappedPiece', 'Trapped piece'], ['xRayAttack', 'X-ray'], ['interference', 'Interference'],
  ['clearance', 'Clearance'], ['attackingF2F7', 'Attack on f2/f7'], ['smotheredMate', 'Smothered mate'], ['arabianMate', 'Arabian mate'],
  ['anastasiaMate', "Anastasia's mate"], ['bodenMate', "Boden's mate"], ['hookMate', 'Hook mate'], ['operaMate', 'Opera mate'],
  ['pillsburysMate', "Pillsbury's mate"], ['epauletteMate', 'Epaulette mate'], ['underPromotion', 'Underpromotion'],
  ['enPassant', 'En passant'], ['castling', 'Castling'],
];
const THEME_NAME = Object.assign(Object.fromEntries(THEMES), {
  mate: 'Checkmate', mateIn4: 'Mate in 4', mateIn5: 'Mate in 5+', crushing: 'Crushing', advantage: 'Advantage', equality: 'Equality',
  short: 'Short', long: 'Long', veryLong: 'Very long', oneMove: 'One move', master: 'Master game', masterVsMaster: 'Master vs master',
  superGM: 'Super GM game', bishopEndgame: 'Bishop endgame', knightEndgame: 'Knight endgame', queenEndgame: 'Queen endgame',
  queenRookEndgame: 'Queen and rook', clearance: 'Clearance', intermezzo: 'In-between move', discoveredCheck: 'Discovered check',
  doubleCheck: 'Double check', trappedPiece: 'Trapped piece', attackingF2F7: 'Attack on f2/f7', capturingDefender: 'Remove the defender',
  queensideAttack: 'Queenside attack', interference: 'Interference', xRayAttack: 'X-ray', smotheredMate: 'Smothered mate',
  anastasiaMate: "Anastasia's mate", arabianMate: 'Arabian mate', bodenMate: "Boden's mate", doubleBishopMate: 'Two-bishop mate',
  dovetailMate: 'Dovetail mate', hookMate: 'Hook mate', castling: 'Castling', enPassant: 'En passant', underPromotion: 'Underpromotion',
});
const SETTINGS_KEY = 'rook-replay-settings';
const DAILY_KEY = 'rook-replay-daily';

// ---------------------------------------------------------------- settings & sound
let settings = { theme: 'club', sound: true };
try { settings = Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) {}
{
  const T = THEME_PAIRS[settings.theme];
  if (T) { document.documentElement.style.setProperty('--light', T[0]); document.documentElement.style.setProperty('--dark', T[1]); }
}
const sound = {
  good: () => { tone(523, 0.12, 'sine'); tone(784, 0.18, 'sine', 0.09, 0.1); },
  bad: () => tone(140, 0.25, 'sawtooth', 0.05),
};

// ---------------------------------------------------------------- data
const bandFiles = new Map(), here = new Map(); // here: the files that have arrived
const puzzleBand = r => Math.min(2900, Math.max(400, Math.floor(r / 100) * 100));
function loadBand(b) {
  b = puzzleBand(b);
  if (!bandFiles.has(b)) bandFiles.set(b, fetch(`/data/puzzles/r${String(b).padStart(4, '0')}.json`).then(r => r.json()).then(list => list.map(p => ({ id: p[0], fen: p[1], moves: p[2].split(' '), rating: p[3], themes: p[4] ? p[4].split(' ') : [], game: p[5], band: b }))).then(list => { here.set(b, list); return list; }).catch(() => { bandFiles.delete(b); return []; })); // not loaded: try again next time
  return bandFiles.get(b);
}
// Puzzle files that will be wanted soon, fetched one at a time once the puzzle on the board has had time to appear.
let later = [], fetching = 0;
function fetchLater(bands) {
  later = bands.filter(b => !bandFiles.has(puzzleBand(b)));
  if (!fetching && later.length) fetching = setTimeout(async () => { while (later.length) await loadBand(later.shift()); fetching = 0; }, 1500);
}
async function api(url, opt) {
  const r = await ask(url, opt);
  if (r.status === 401) throw new Error('login'); // playing as a guest: nothing is saved
  return r;
}
const post = (url, body) => api(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
// Results wait in this browser (src/waiting.js) until the server has them, so one failed save doesn't lose a puzzle or a best
// score. save() returns the answer, or null when it is still waiting.
let waitTimer = 0, sending = false, waitWhy = '';
let stale = false; // the account could not be loaded: the numbers on the page are not the player's
let lastKnown = false; // ... or they are the player's, from the last time it could be
const onTheWay = new Set();
function showWaiting() {
  const n = guest ? 0 : waiting(stats.user_id).filter(x => !onTheWay.has(x.id) && x.url !== '/api/quota').length;
  $('unsaved').hidden = !n;
  if (n) $('unsaved').textContent = navigator.onLine
    ? `Your last ${n === 1 ? 'result is' : n + ' results are'} not saved yet. ${waitWhy}`
    : `No internet: your last ${n === 1 ? 'result is' : n + ' results are'} kept on this device and saved when you’re back online.`;
}
async function save(url, body) {
  const item = { url, body, t: Date.now(), id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8) };
  addWaiting(stats.user_id, item);
  const r = await sendItem(item);
  if (r) sendWaiting(); // it works again: also the ones from before
  showWaiting();
  return r;
}
async function sendItem(item) {
  let r = null;
  onTheWay.add(item.id);
  try { r = await post(item.url, withAge(item.body, item.t)); } catch (e) { waitWhy = e.message === 'login' ? 'You are logged out: log in again and it will be saved.' : 'Check your internet connection. Trying again…'; }
  onTheWay.delete(item.id);
  if (r && r.status >= 500) { r = null; waitWhy = 'Something went wrong on the server. Trying again…'; }
  if (r) dropWaiting(stats.user_id, item.id);
  else if (!waitWhy.startsWith('You are logged out')) { clearTimeout(waitTimer); waitTimer = setTimeout(sendWaiting, 10000); }
  return r;
}
async function sendWaiting() {
  if (sending || guest) return;
  sending = true;
  let some = stale;
  try { await oneTab('cb-results', async () => { for (const item of waiting(stats.user_id)) if (!onTheWay.has(item.id)) { if (!await sendItem(item)) break; some = true; } }); } finally { sending = false; }
  showWaiting();
  if (some && $('my-delta').textContent === 'not saved yet') $('my-delta').textContent = '';
  if (some) try { await loadMe(); renderStats(); survivalTop(); loadDailyStreak(); } catch (e) { if (stale) { clearTimeout(waitTimer); waitTimer = setTimeout(sendWaiting, 10000); } }
}
for (const back of ['online', 'cb-back-online']) window.addEventListener(back, () => { if (stats && !guest) sendWaiting(); });
window.addEventListener('offline', () => { if (stats) showWaiting(); });
async function loadMe() {
  const r = await api('/api/puzzles/me'); if (!r.ok) throw new Error('not loaded');
  const j = await r.json();
  stats = j.stats; stale = false; for (const r of j.recent || []) recent.add(r.id);
  rememberMe(j);
}
// The player as the server last knew them, for opening the page without internet: puzzles near their rating, none they have done.
function lastMe(id) {
  const j = rememberedMe(id); if (!j) return null;
  for (const p of j.recent.concat(waiting(id).map(x => x.body.id))) if (p) recent.add(p);
  return j.stats;
}


// ---------------------------------------------------------------- state
let mode = 'rated';
let theme = 'mateIn2';
let stats = null;
let guest = false; // no account: puzzle rating kept in this browser
let recent = new Set();
let P = null;            // the puzzle on the board
let selected = null, targets = new Map(), wrongSqs = null, hintSq = null, flipped = false, busy = false;
let rush = null;         // { mode, end, score, strikes, used:Set, timer, over }
let daily = null;
let mkQueue = [];        // your mistakes waiting to be practised this session
let mkCounts = null;

// Pick a puzzle near a rating that you haven't done recently (optionally with a theme).
async function pickPuzzle(target, opts = {}) {
  const center = puzzleBand(target);
  const spread = opts.theme ? [0, -100, 100, -200, 200, -300, 300] : [0, -100, 100];
  // The files that are here already are enough. If there are none, one is: at a random place near the rating. The files
  // around it come later, one by one, for the puzzles after this one.
  const near = opts.near || (opts.theme ? 350 : 150);
  const fits = p => (!opts.theme || p.themes.includes(opts.theme)) && !(opts.avoid || recent).has(p.id) && Math.abs(p.rating - target) <= near;
  let one = [...here.values()].flat().filter(fits);
  if (!one.length) one = (await loadBand(target + (Math.random() * 2 - 1) * near)).filter(fits);
  if (one.length) { fetchLater(spread.map(d => center + d)); return one[Math.floor(Math.random() * one.length)]; }
  for (let widen = 0; widen < (opts.avoid ? 2 : 4); widen++) {
    const lists = await Promise.all(spread.concat(widen ? [-400 * widen, 400 * widen] : []).map(d => loadBand(center + d)));
    const pool = lists.flat().filter(p => (!opts.theme || p.themes.includes(opts.theme)) && !(opts.avoid || recent).has(p.id)
      && Math.abs(p.rating - target) <= near + widen * 250);
    if (pool.length) return pool[Math.floor(Math.random() * pool.length)];
  }
  if (opts.avoid) return null; // Sprint and Survival: never one that is much too easy because the right file isn't here
  const any = (await loadBand(center)).filter(p => !opts.theme || p.themes.includes(opts.theme));
  return any.length ? any[Math.floor(Math.random() * any.length)] : (await loadBand(center))[0];
}

// ---------------------------------------------------------------- puzzle flow
// Daily limits (Free and Pro): returns false and shows a message when today's allowance is used up.
// look: only look whether there is room for one more, without using it.
async function gate(kind, ref, look) {
  const m = mode, q = await useQuota(kind, ref, look);
  if (q.ok) return true;
  if (mode === m) atLimit(kind, q);
  return false;
}
// A rated puzzle counts from the first move or hint, not when it is only opened. Resolves to false if it is one too many.
function countPuzzle() {
  if (P.counted || (P.kind !== 'rated' && P.kind !== 'theme')) return;
  const pz = P;
  pz.counted = (async () => {
    for (const [kind, ref] of [pz.tactic && ['weak', pz.tactic], ['puzzle', pz.id]].filter(Boolean)) {
      const q = await useQuota(kind, ref);
      if (!q.ok) { if (P === pz) atLimit(kind, q); return false; }
      if (kind === 'weak') try { localStorage.setItem('cb-theme-today', JSON.stringify({ day: todayKey(), theme: ref })); } catch (e) {}
    }
    return true;
  })();
}
// The puzzle that is open, for rated puzzles and for each theme: the same one is there again after a refresh.
const openKey = () => 'cb-puzzles-open-' + (guest ? 'guest' : stats.user_id);
function openPuzzles() { try { return JSON.parse(localStorage.getItem(openKey()) || '{}') || {}; } catch (e) { return {}; } }
function keepOpen(name, pz) {
  const o = openPuzzles();
  if (pz) o[name] = [pz.id, pz.band]; else delete o[name];
  try { localStorage.setItem(openKey(), JSON.stringify(o)); } catch (e) {}
}
async function openOrNew(name, opts) {
  const [id, band] = openPuzzles()[name] || [];
  return (id && !recent.has(id) && (await loadBand(band)).find(p => p.id === id)) || pickPuzzle(stats.rating + (Math.random() * 160 - 70), opts);
}
// These runs go from easy to very hard puzzles, and their scores are on the leaderboard. Without internet only some of the
// puzzle files are there, so a run would be easier than everybody else's: a new one waits for the internet.
function needsInternet(what) {
  if (navigator.onLine) return false;
  setStatus('neutral', `${what} needs internet. Rated puzzles work without it.`);
  return true;
}
// Goes up whenever another puzzle or tab is asked for, so a puzzle that loads slowly isn't put over it.
let asked = 0;
function noPuzzle() {
  P = null; render();
  setStatus('bad', 'The puzzle could not be loaded. Check your internet and try again.');
  $('b-next').hidden = false; $('b-next').textContent = 'Try again';
}
// The pop-up is for a player who asks for more. When the page itself has just opened, a message in the page is enough.
let acted = false;
for (const type of ['pointerdown', 'keydown', 'click']) addEventListener(type, () => { acted = true; }, { capture: true, once: true });
function atLimit(kind, q) {
  showLimit(acted ? '' : limitHtml(kind, q), q.signup);
  if (acted) limitPopup(kind, q);
}
function showLimit(html, signup) {
  P = null; render();
  setStatus('neutral', signup ? 'You need a free account for this.' : `Daily limit reached. It resets at ${resetTime()}.`);
  $('limit-box').innerHTML = html;
  $('b-next').hidden = true;
  if (!html) return;
  const b = $('limit-box').getBoundingClientRect(); if (b.top < 60 || b.bottom > innerHeight) $('limit-box').scrollIntoView({ block: 'center' }); // on a phone the button is far from it
}
function startPuzzle(pz, kind) {
  $('limit-box').innerHTML = '';
  const setup = parseFen(pz.fen).unwrap();
  const pos = Chess.fromSetup(setup).unwrap();
  P = { ...pz, kind, pos, idx: 0, color: pz.noSetup ? pos.turn : opposite(pos.turn), failed: false, helped: false, done: false, last: null, reported: false, ratingBefore: stats ? stats.rating : null };
  flipped = P.color === 'black';
  selected = null; targets = new Map(); wrongSqs = null; hintSq = null; busy = false;
  $('my-delta').textContent = '';
  const yourTurn = kind === 'mistake'
    ? cardQuestion(P, P.color === 'white' ? 'White' : 'Black')
    : `Your turn: find the best move for ${P.color === 'white' ? 'White' : 'Black'}.`;
  if (pz.noSetup) { setStatus('neutral', yourTurn); render(); return; }
  setStatus('neutral', `${P.color === 'white' ? 'White' : 'Black'} to play after the opponent's move…`);
  render();
  busy = true;
  const mine = P;
  setTimeout(() => {
    if (P !== mine) return;
    playUci(P.moves[0]); P.idx = 1; busy = false;
    setStatus('neutral', yourTurn);
    render();
  }, 650);
}
function playUci(u) {
  const m = normalizeMove(P.pos, parseUci(u));
  const cap = !!P.pos.board.get(m.to) && !isCastle(P.pos, m);
  P.said = P.pos.turn === P.color ? '' : 'The other side played ' + spoken(makeSan(P.pos, m)); // for screen readers
  P.pos.play(m); P.last = m;
  const last = P.idx + 1 >= P.moves.length; // then the sound for solving it comes with it
  moveSound(last ? cap ? 'capture' : 'move' : moveKind(P.pos, cap));
}
function isCastle(pos, m) {
  const p = pos.board.get(m.from), t = pos.board.get(m.to);
  return !!(p && p.role === 'king' && t && t.role === 'rook' && t.color === p.color);
}
function sameMove(a, b) { return a.from === b.from && a.to === b.to && (a.promotion || null) === (b.promotion || null); }

async function tryMove(move) {
  if (!P || P.done || busy || P.pos.turn !== P.color || P.idx >= P.moves.length) return;
  const piece = P.pos.board.get(move.from);
  if (piece && piece.role === 'pawn' && (squareRank(move.to) === 7 || squareRank(move.to) === 0) && !move.promotion) {
    const pz = P, role = await askPromotion(piece.color);
    if (P !== pz || P.done || busy) return; // the time ran out while choosing
    if (!role) { selected = null; targets = new Map(); render(); return; }
    move = { ...move, promotion: role };
  }
  countPuzzle();
  const expected = normalizeMove(P.pos, parseUci(P.moves[P.idx]));
  const after = P.pos.clone(); after.play(move);
  selected = null; targets = new Map(); hintSq = null; wrongSqs = null;
  // In your mistakes, another move that is about as good as the best also counts.
  if (P.kind === 'mistake' && P.idx === (P.noSetup ? 0 : 1) && !after.isCheckmate()) {
    if (P.alts.some(u => sameMove(move, normalizeMove(P.pos, parseUci(u))))) { playUci(makeUci(move)); P.idx = P.moves.length; P.viaAlt = true; return solved(); }
  }
  if (sameMove(move, expected) || after.isCheckmate()) {
    playUci(makeUci(move)); P.idx++;
    if (P.idx >= P.moves.length || P.pos.isCheckmate()) return solved();
    setStatus('good', 'Best move! Keep going…');
    render(); busy = true;
    const pz = P;
    setTimeout(() => {
      if (P !== pz || P.done) return;
      playUci(P.moves[P.idx]); P.idx++; busy = false;
      setStatus('neutral', `Your turn again: find the best move for ${P.color === 'white' ? 'White' : 'Black'}.`);
      render();
    }, 450);
    return;
  }
  // Wrong move: the position stays, you can try again.
  sound.bad();
  wrongSqs = [move.from, move.to];
  fail();
  if (P.kind === 'rush') { rushMiss(); render(); return; }
  if (P.kind === 'battle') { battleMiss(); render(); return; }
  if (P.kind === 'survival') { survivalMiss(); render(); return; }
  setStatus('bad', 'Not the right move. Try again, or tap Show solution.');
  render();
}
function fail() {
  if (P.failed) return;
  P.failed = true;
  report(false);
  if (P.kind === 'mistake') mistakeReport(false);
}
function solved() {
  P.done = true; busy = false;
  sound.good();
  if (P.kind === 'rush') { rushHit(); render(); return; }
  if (P.kind === 'battle') { battleHit(); render(); return; }
  if (P.kind === 'survival') { survivalHit(); render(); return; }
  if (P.kind === 'mistake') {
    if (!P.failed) mistakeReport(true);
    else setStatus('good', 'That’s the move. It counted as a miss, so you’ll see it again tomorrow.');
    render(); return;
  }
  if (!P.failed) report(true);
  if (P.kind === 'daily' && P.day) { dailySeen(P.shown ? ':helped' : ':solved'); if (!P.shown) dailySolved(P.day); }
  setStatus('good', P.failed && (P.kind !== 'daily' || P.shown) ? 'Solved — but it counted as a miss.' : 'Puzzle solved! 🎉');
  render();
  const next = $('b-next'), at = next.getBoundingClientRect(); if (!next.hidden && at.bottom > innerHeight && innerWidth <= 600) next.scrollIntoView({ block: 'end', behavior: glide() }); // on a phone it is below the board
}
async function report(ok) {
  if (!P || P.reported || (P.kind !== 'rated' && P.kind !== 'theme')) return;
  P.reported = true;
  const pz = P;
  recent.add(pz.id); keepOpen(pz.tactic || 'rated', null);
  if (!await pz.counted) return;
  if (guest) {
    // Guests get a puzzle rating kept in this browser only.
    countUse('guest-puzzle');
    const exp = 1 / (1 + Math.pow(10, ((pz.rating || 1200) - stats.rating) / 400)), delta = Math.round(24 * ((ok ? 1 : 0) - exp));
    stats.rating += delta; stats.played++; if (ok) stats.solved++; stats.streak = ok ? stats.streak + 1 : 0; stats.best_streak = Math.max(stats.best_streak, stats.streak);
    try { localStorage.setItem('cb-guest-puzzles', JSON.stringify(stats)); } catch (e) {}
    const d = $('my-delta'); d.textContent = (delta >= 0 ? '+' : '') + delta; d.className = 'delta ' + (delta >= 0 ? 'up' : 'down');
    renderStats();
    return;
  }
  try {
    const r = await save('/api/puzzles/result', { id: pz.id, band: pz.band, ok });
    if (!r) { const d = $('my-delta'); d.textContent = 'not saved yet'; d.className = 'delta muted small'; return; }
    const j = await r.json();
    if (r.status === 402) { $('limit-box').innerHTML = limitHtml('puzzle', { used: j.used, limit: j.max }); return; }
    if (!r.ok) return;
    if (j.rated) {
      stats.rating = j.rating; stats.played++; if (ok) stats.solved++; stats.streak = ok ? stats.streak + 1 : 0; stats.best_streak = Math.max(stats.best_streak, stats.streak);
      const d = $('my-delta'); d.textContent = (j.delta >= 0 ? '+' : '') + j.delta; d.className = 'delta ' + (j.delta >= 0 ? 'up' : 'down');
    } else { const d = $('my-delta'); d.textContent = 'already done (no change)'; d.className = 'delta muted small'; }
    renderStats();
    loadLeaderboard();
  } catch (e) {}
}
function hint() {
  if (!P || P.done || busy || P.pos.turn !== P.color) return;
  P.helped = true;
  countPuzzle();
  fail();
  hintSq = normalizeMove(P.pos, parseUci(P.moves[P.idx])).from;
  setStatus('neutral', 'Hint: move the highlighted piece.' + (P.kind === 'daily' ? '' : ' (Using a hint counts as a miss.)'));
  render();
}
async function showSolution() {
  if (!P || P.done || busy) return;
  countPuzzle();
  fail(); P.helped = true; P.shown = true; busy = true; hintSq = null; wrongSqs = null; selected = null; targets = new Map();
  setStatus('neutral', 'Solution…');
  const pz = P;
  while (P.idx < P.moves.length) {
    playUci(P.moves[P.idx]); P.idx++; render();
    await new Promise(r => setTimeout(r, 650));
    if (P !== pz) return;
  }
  P.done = true; busy = false;
  if (P.kind === 'daily' && P.day) dailySeen(':helped');
  setStatus('neutral', P.kind === 'daily' ? 'That was the solution.' : 'That was the solution. Try the next one!');
  render();
}
// ---------------------------------------------------------------- learn from your mistakes
function mistakePuzzle(it) {
  return { ...it, moves: it.setup ? [it.setup, ...it.moves] : it.moves.slice(), noSetup: !it.setup, themes: [], rating: null, viaAlt: false };
}
async function loadMistakes(more) {
  try {
    const r = await api(`/api/mistakes?today=${todayKey()}${more ? '&more=1' : ''}`);
    const j = await r.json();
    mkFailed = false;
    if (r.status === 402) { mkLocked = true; mkCounts = mkCounts || { total: 0, due: 0, today: 0, learned: 0 }; renderMistakeCounts(); return; }
    if (!r.ok || !j.counts) throw new Error('not loaded');
    mkCounts = j.counts;
    const seen = new Set(mkQueue.map(x => x.id).concat(P && P.kind === 'mistake' ? [P.id] : []));
    for (const it of j.items || []) if (!seen.has(it.id)) mkQueue.push(it);
  } catch (e) { mkFailed = true; }
  renderMistakeCounts();
}
function renderMistakeCounts() {
  const c = mkCounts || { total: 0, due: 0, today: 0, learned: 0 };
  const unknown = mkLocked || !mkCounts; // the server doesn't tell without Pro
  $('mk-due').textContent = unknown ? '–' : c.today || 0; $('mk-total').textContent = unknown ? '–' : c.total; $('mk-learned').textContent = unknown ? '–' : c.learned;
  $('mk-tabcount').hidden = !c.today; $('mk-tabcount').textContent = c.today;
}
let mkLocked = false; // Free plan: your mistakes as puzzles is a Pro feature
let mkFailed = false; // the server gave no answer
let mkMore = false; // today's cards are done, and there are others for a player who wants them
async function mistakeNext() {
  if (guest) { showLimit(proLockHtml('Seeing your mistakes again as puzzles', 'New accounts start with Pro for free, and every account saves the mistakes from your games.', true), true); return; }
  const n = ++asked;
  if (!mkQueue.length) await loadMistakes(mkMore);
  if (n !== asked) return;
  if (mkLocked) { showLimit(proLockHtml('Seeing your mistakes again as puzzles', 'The mistakes you made in your games come back as puzzles after a day, a week and a month, until you get them right. Your mistakes are still being saved, so they’ll be waiting for you.')); setStatus('neutral', 'Part of Pro.'); return; }
  const it = mkQueue.shift();
  if (!it && mkFailed) { P = null; render(); setStatus('bad', 'Your mistakes could not be loaded. Check your internet and try again.'); $('b-next').hidden = false; $('b-next').textContent = 'Try again'; return; }
  mkMore = !it && !!(mkCounts && mkCounts.due);
  if (!it) {
    P = null; render();
    const c = mkCounts || {};
    if (!c.total) setStatus('neutral', 'No mistakes saved yet. Play a game against Stockfish, then tap "Review game": your mistakes and blunders will show up here, starting the next day.');
    else setStatus('good', mkMore ? 'That’s all for today. 🎉 The next ones come tomorrow.'
      : c.nextDays ? `Nothing to practise right now. The next one comes back ${inDays(c.nextDays)}.` : 'Every saved mistake is learned. 🎓');
    return;
  }
  startPuzzle(mistakePuzzle(it), 'mistake');
}
async function mistakeReport(ok) {
  if (!P || P.kind !== 'mistake' || P.reported) return;
  P.reported = true;
  const pz = P;
  try {
    const r = await post(`/api/mistakes/${pz.id}/result`, { ok, today: todayKey() });
    if (r.status === 404) { if (P === pz) setStatus('neutral', 'This card was taken off your list in another tab.'); await loadMistakes(); return; }
    if (!r.ok) throw new Error('not saved');
    const j = await r.json();
    if (mkCounts) { mkCounts.due = Math.max(0, mkCounts.due - 1); mkCounts.today = Math.max(0, mkCounts.today - 1); if (j.learned) mkCounts.learned++; }
    renderMistakeCounts();
    if (ok && P === pz) {
      setStatus('good', (pz.viaAlt ? `That works too! (Stockfish's top move was ${pz.bestSan}.) ` : 'Correct! ') + comesBack(j));
    }
  } catch (e) { if (P === pz) setStatus('neutral', e.message === 'login' ? 'You are logged out, so this one is not saved. It comes back when you have logged in again.' : 'This one could not be saved, so it will come back. Check your internet connection.'); }
}
async function mistakeDelete() {
  if (!P || P.kind !== 'mistake' || P.removing) return;
  const pz = P, id = P.id;
  P.removing = true;
  try { await api(`/api/mistakes/${id}`, { method: 'DELETE' }); } catch (e) {}
  mkQueue = mkQueue.filter(x => x.id !== id);
  if (mkCounts) { mkCounts.total = Math.max(0, mkCounts.total - 1); if (!pz.reported) { mkCounts.due = Math.max(0, mkCounts.due - 1); mkCounts.today = Math.min(mkCounts.today, mkCounts.due); } }
  renderMistakeCounts();
  if (P === pz) mistakeNext();
}

async function nextPuzzle() {
  $('limit-box').innerHTML = '';
  const n = ++asked;
  if (mode === 'rated') {
    const pz = await openOrNew('rated');
    if (n !== asked) return;
    if (!pz) return noPuzzle();
    if (await gate('puzzle', pz.id, true) && n === asked) { keepOpen('rated', pz); startPuzzle(pz, 'rated'); }
  } else if (mode === 'themes') {
    // Training a weak tactic: Free accounts get one tactic a day; each puzzle also counts as a rated puzzle.
    const tactic = theme;
    if (!await gate('weak', tactic, true) || n !== asked) return;
    const pz = await openOrNew(tactic, { theme: tactic });
    if (n !== asked) return;
    if (!pz) return noPuzzle();
    if (await gate('puzzle', pz.id, true) && n === asked) { keepOpen(tactic, pz); startPuzzle({ ...pz, tactic }, 'theme'); }
  }
  else if (mode === 'daily') { startDaily(); loadDailyStreak(); }
  else if (mode === 'rush') rushStart();
  else if (mode === 'survival') { if (survival && !survival.over) survivalNext(); else survivalStart(); }
  else if (mode === 'mistakes') { if (mkQueue.length || !needsInternet('This')) mistakeNext(); }
}

// ---------------------------------------------------------------- Puzzle Sprint
let rushBusy = false, rushAsk = 0, rushBegan = 0;
async function rushStart() {
  if (rushBusy || Date.now() - rushBegan < 700 || (!(rush && !rush.over) && needsInternet('Puzzle Sprint'))) return; // the second tap of a double tap would use another of today's goes
  // "Restart" ends a run, so it asks for a second tap.
  if (rush && !rush.over && !rushAsk) { rushAsk = setTimeout(() => { rushAsk = 0; render(); }, 4000); rushBegan = Date.now(); render(); return; }
  rushBusy = true;
  rushLeave();
  try {
    if (!await gate('rush', Date.now().toString(36) + Math.random().toString(36).slice(2, 6))) { rush = null; $('rush-top').hidden = true; return; }
  } finally { rushBusy = false; }
  if (mode !== 'rush') return;
  $('limit-box').innerHTML = '';
  const mins = $('rush-mode').value === '5' ? 5 : 3;
  rush = { mode: String(mins), end: Date.now() + mins * 60000, score: 0, strikes: 0, used: new Set(), over: false, timer: null };
  rushBegan = Date.now();
  rush.timer = setInterval(rushTick, 100);
  $('rush-marks').innerHTML = '';
  rushTick(); render();
  // On a phone Start is far below the board.
  const on = $('status').getBoundingClientRect(), low = $('board').getBoundingClientRect().bottom;
  if (innerHeight < 480) window.scrollTo(0, $('board').getBoundingClientRect().top + scrollY - 56); // on its side only the board fits
  else if (on.top < 50 || low > window.innerHeight) window.scrollTo(0, on.top + window.scrollY - 60);
  rushNext(rush);
}
// Stops a run that is still going (another tab, or Restart): what was reached still counts.
function rushLeave() {
  clearTimeout(rushAsk); rushAsk = 0;
  if (!rush || rush.over) return;
  clearInterval(rush.timer); rush.timer = null; rush.over = true;
  if (P && P.kind === 'rush') P.done = true;
  rushSave(rush);
}
// Leaving the page or loading it again ends a run too. The score waits in this browser until the server has it.
addEventListener('pagehide', () => { if (rush && !rush.over) { rushLeave(); rush.left = true; } });
addEventListener('pageshow', e => { if (e.persisted && mode === 'rush' && rush && rush.left) setMode('rush'); });
// Saves the score of a run that ended. Returns true if it is the player's best one.
async function rushSave(run) {
  countUse('sprint');
  const col = run.mode === '5' ? 'rush5_best' : 'rush3_best', best = !stale;
  if (!(run.score > (stats[col] || 0))) return false; // nothing would change
  stats[col] = run.score; renderStats();
  if (guest) { try { localStorage.setItem('cb-guest-puzzles', JSON.stringify(stats)); } catch (e) {} return true; }
  const r = await save('/api/puzzles/rush', { mode: run.mode, score: run.score });
  if (r) loadLeaderboard();
  return best;
}
// run: the Sprint this puzzle is for. It may have been restarted since.
async function rushNext(run) {
  if (rush !== run || run.over) return;
  const target = Math.min(2900, 600 + run.score * 75);
  const pz = await pickPuzzle(target, { avoid: run.used });
  if (rush !== run || run.over) return;
  if (!pz) { setStatus('bad', 'The next puzzle could not be loaded. Trying again…'); setTimeout(() => rushNext(run), 1500); return; }
  run.used.add(pz.id);
  startPuzzle(pz, 'rush');
}
function rushTick() {
  if (!rush) return;
  const left = Math.max(0, rush.end - Date.now());
  const s = Math.ceil(left / 1000);
  $('rush-clock').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  $('rush-score').textContent = rush.score;
  $('rush-strikes').textContent = '♥'.repeat(3 - rush.strikes) + '♡'.repeat(rush.strikes);
  $('rush-top').hidden = mode !== 'rush';
  $('rush-top').innerHTML = `<span>⏱ ${$('rush-clock').textContent}</span><span>Score ${rush.score}</span><span>${$('rush-strikes').textContent}</span>`;
  if (!left && !rush.over) rushEnd("Time's up!");
}
function rushHit() {
  rush.score++;
  $('rush-marks').insertAdjacentHTML('beforeend', '<i class="ok">✓</i>');
  rushTick();
  setStatus('good', 'Correct!');
  const run = rush; setTimeout(() => rushNext(run), 350);
}
function rushMiss() {
  rush.strikes++;
  P.done = true;
  $('rush-marks').insertAdjacentHTML('beforeend', '<i class="no">✗</i>');
  rushTick();
  if (rush.strikes >= 3) return rushEnd('Three mistakes!');
  setStatus('bad', 'Wrong — next puzzle…');
  const run = rush; setTimeout(() => rushNext(run), 700);
}
async function rushEnd(why) {
  const run = rush;
  rush.over = true; clearInterval(rush.timer); rush.timer = null; clearTimeout(rushAsk); rushAsk = 0;
  closePromotion();
  if (P) P.done = true;
  busy = false;
  rushTick();
  setStatus('neutral', `${why} You scored ${rush.score}.`);
  render();
  if (await rushSave(run) && rush === run && mode === 'rush') setStatus('good', `${why} You scored ${run.score} — a new personal best! 🏆`);
}

// ---------------------------------------------------------------- Puzzle Survival
// No clock: every puzzle solved makes the next one harder, a mistake shows the right answer, and three end the run.
// The run is kept in this browser after every puzzle, so closing the page or opening another tab doesn't lose it.
let survival = null; // { score, strikes, used: [ids], marks: '110…', current: { id, band } | null, over }
let survivalBusy = false, survivalAsk = 0;
const survivalKey = () => 'cb-survival-' + (guest ? 'guest' : stats.user_id);
const survivalRating = score => Math.min(2900, 600 + score * 50);
function survivalSave() {
  try { if (survival.over) localStorage.removeItem(survivalKey()); else localStorage.setItem(survivalKey(), JSON.stringify(survival)); } catch (e) {}
}
// The run went on in another tab: this one takes it over, or it would save its older one over it.
addEventListener('storage', e => {
  if (!stats || e.key !== survivalKey() || (survival && survival.over)) return;
  survival = survivalLoad();
  if (mode === 'survival') { asked++; survivalOpen(); setStatus('neutral', survival ? `This run went on in another tab: ${survival.score} solved. Carry on here when you are ready.` : 'This run ended in another tab.'); }
});
function survivalLoad() {
  try {
    const s = JSON.parse(localStorage.getItem(survivalKey()) || 'null');
    if (s && Number.isInteger(s.score) && s.strikes < 3 && Array.isArray(s.used)) return s;
  } catch (e) {}
  return null;
}
function survivalTop() {
  const s = survival, on = mode === 'survival' && !!s;
  $('survival-top').hidden = !on;
  if (on) $('survival-top').innerHTML = `<span>Solved ${s.score}</span><span>Level ${survivalRating(s.score)}</span><span aria-label="${3 - s.strikes} of 3 lives left">${'♥'.repeat(3 - s.strikes)}${'♡'.repeat(s.strikes)}</span>`;
  $('sv-marks').innerHTML = s ? [...s.marks].map(m => m === '1' ? '<i class="ok">✓</i>' : '<i class="no">✗</i>').join('') : '';
  $('sv-best').textContent = stats ? stats.survival_best || 0 : 0;
  $('sv-restart').hidden = !s || s.over;
}
// Opening the tab: wait for the player, whether the run is new or a saved one.
function survivalOpen() {
  P = null;
  if (!survival || survival.over) survival = survivalLoad();
  setStatus('neutral', survival ? `Your run is saved: ${survival.score} solved. Carry on when you are ready.` : 'Solve puzzles until you make three mistakes. No clock.');
  render(); survivalTop();
}
async function survivalStart() {
  if (survivalBusy || needsInternet('Puzzle Survival')) return;
  if ((!survival || survival.over) && survivalLoad()) { survivalOpen(); return; } // a run that another tab began goes on; it is never written over
  survivalBusy = true;
  try {
    if (!await gate('survival', Date.now().toString(36) + Math.random().toString(36).slice(2, 6))) { if (mode === 'survival' && survival && !survival.over) survivalOpen(); return; } // no more runs today: the one that is going on stays
    if (survival && !survival.over) survivalFinish(survival); // starting over: what was reached still counts
    survival = { score: 0, strikes: 0, used: [], marks: '', current: null, over: false };
    survivalSave();
  } finally { survivalBusy = false; }
  if (mode === 'survival') survivalNext();
}
async function survivalNext() {
  const s = survival;
  if (survivalBusy || mode !== 'survival' || !s || s.over) return;
  survivalBusy = true;
  let pz = null;
  try {
    if (s.current) pz = (await loadBand(s.current.band)).find(p => p.id === s.current.id);
    if (!pz) pz = await pickPuzzle(survivalRating(s.score), { avoid: new Set(s.used), near: 60 });
  } finally { survivalBusy = false; }
  if (mode !== 'survival' || survival !== s) return;
  if (!pz) { bandFiles.clear(); P = null; render(); setStatus('bad', 'The next puzzle could not be loaded. Check your internet and try again.'); return; }
  if (!s.used.includes(pz.id)) s.used.push(pz.id);
  s.current = { id: pz.id, band: pz.band };
  survivalSave(); survivalTop();
  startPuzzle(pz, 'survival');
}
function survivalHit() {
  const s = survival, pz = P;
  s.score++; s.marks += '1'; s.current = null;
  survivalSave(); survivalTop();
  setStatus('good', 'Correct! The next one is harder.');
  setTimeout(() => { if (P === pz) survivalNext(); }, 600);
}
async function survivalMiss() {
  const s = survival, pz = P;
  s.strikes++; s.marks += '0'; s.current = null; s.over = s.strikes >= 3;
  survivalSave(); survivalTop();
  P.done = true;
  const best = s.score > (stats.survival_best || 0);
  const why = s.over ? `Three mistakes! You solved ${s.score} and reached level ${survivalRating(s.score)}${best ? ', a new personal best! 🏆' : '.'}` : `Not that one. ${3 - s.strikes === 1 ? 'One life' : 'Two lives'} left.`;
  setStatus(s.over && best ? 'good' : 'bad', why + ' Here is the right answer…');
  if (s.over) survivalFinish(s);
  await new Promise(r => setTimeout(r, 900));
  if (P === pz) wrongSqs = null;
  while (P === pz && P.idx < P.moves.length) {
    playUci(P.moves[P.idx]); P.idx++; render();
    await new Promise(r => setTimeout(r, 650));
  }
}
// Saves the score of a run that ended, if it is the best one so far.
async function survivalFinish(s) {
  countUse('survival');
  s.over = true;
  if (s.score <= (stats.survival_best || 0)) return;
  stats.survival_best = s.score;
  survivalTop();
  if (guest) { try { localStorage.setItem('cb-guest-puzzles', JSON.stringify(stats)); } catch (e) {} return; }
  if (await save('/api/puzzles/survival', { score: s.score })) loadLeaderboard();
}
// "Start over" ends a run, so it asks for a second tap.
function survivalRestart() {
  const b = $('sv-restart');
  const reset = () => { clearTimeout(survivalAsk); survivalAsk = 0; b.textContent = 'Start over'; };
  if (survivalAsk) { reset(); survivalStart(); return; }
  b.textContent = 'Tap again to start over';
  survivalAsk = setTimeout(reset, 4000);
}

// ---------------------------------------------------------------- daily puzzle
const todayKey = () => dayKey();
let dailyKey = todayKey();   // the day whose puzzle is shown
let linkedDay = null;        // another day, from a link like /puzzles?day=2026-12-24: it doesn't count for the streak
async function startDaily() {
  const n = ++asked, key = dailyKey = linkedDay || todayKey();
  const pz = await puzzleOf(key, loadBand);
  if (n !== asked) return;
  if (!pz) return noPuzzle();
  daily = pz;
  $('daily-date').textContent = dayName(key, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  $('daily-share').textContent = linkedDay ? '📤 Share this puzzle' : "📤 Share today's puzzle";
  startPuzzle({ ...daily, day: linkedDay ? null : key }, 'daily'); // day: the day it counts for, also when it is finished after midnight
  if (linkedDay) return;
  let done = null; try { done = localStorage.getItem(DAILY_KEY); } catch (e) {}
  if (done && done.startsWith(key)) setTimeout(() => { if (P && P.kind === 'daily' && !P.done) setStatus('neutral', `You already ${done.endsWith('solved') ? 'solved' : 'saw'} today's puzzle — play it again if you like.`); }, 700);
}
function dailySeen(how) { if (P.day === todayKey()) try { if (how === ':helped' && localStorage.getItem(DAILY_KEY) === P.day + ':solved') return; localStorage.setItem(DAILY_KEY, P.day + how); } catch (e) {} }
const dayName = (key, opts) => new Date(key + 'T12:00:00').toLocaleDateString(undefined, opts);


// ---------------------------------------------------------------- daily puzzle streak
// Finishing the daily puzzle without "Show solution" keeps the streak going (wrong tries and hints are fine).
// Accounts: kept on the server. Guests: kept in this browser.
const GUEST_DAILY = 'cb-guest-daily';
function guestDailyDays() { try { return JSON.parse(localStorage.getItem(GUEST_DAILY) || '[]'); } catch (e) { return []; } }
function localStreak(days, today) {
  const n = k => Math.floor(Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10)) / 86400000), set = new Set(days.map(n)), t = n(today);
  let best = 0, run = 0, prev = null;
  for (const d of [...set].sort((a, b) => a - b)) { run = prev !== null && d === prev + 1 ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  let streak = 0, d = set.has(t) ? t : t - 1; while (set.has(d)) { streak++; d--; }
  return { streak, best, doneToday: set.has(t), total: set.size };
}
let dailyInfo = null;
function renderDailyStreak(justSolved) {
  const D = dailyInfo, el = $('daily-streak'), tab = $('t-daily');
  if (!D) return;
  tab.textContent = '📅 Daily puzzle' + (D.streak ? ` 🔥${D.streak}` : '');
  el.hidden = false;
  el.innerHTML = D.streak
    ? `<b class="fire">🔥 ${D.streak}-day streak</b><span>${D.doneToday ? (justSolved ? 'Solved! Come back tomorrow to make it ' + (D.streak + 1) + '.' : 'Done for today. Come back tomorrow!') : 'Solve today’s puzzle to keep it going!'}</span><span class="muted">Best: ${D.best} day${D.best === 1 ? '' : 's'}${guest ? ' · saved in this browser' : ''}</span>`
    : `<b class="fire">🔥 Start a streak</b><span>Solve the daily puzzle every day to build a streak.</span>${D.best ? `<span class="muted">Best: ${D.best} day${D.best === 1 ? '' : 's'}</span>` : ''}`;
}
async function loadDailyStreak() {
  const today = todayKey();
  if (guest) { dailyInfo = localStreak(guestDailyDays(), today); renderDailyStreak(); return; }
  try { const r = await api('/api/puzzles/daily?today=' + today); if (r.ok) { dailyInfo = await r.json(); renderDailyStreak(); } } catch (e) {}
}
async function dailySolved(day) {
  const today = todayKey();
  if (day < addDays(today, -1)) return; // the page was open for days
  if (guest) {
    const days = guestDailyDays(); if (!days.includes(day)) { days.push(day); countUse('guest-daily'); }
    try { localStorage.setItem(GUEST_DAILY, JSON.stringify(days.slice(-400))); } catch (e) {}
    dailyInfo = localStreak(days, today); renderDailyStreak(day === today); return;
  }
  try { const r = await save('/api/puzzles/daily', { today: day, solved: true }); if (r && r.ok && day !== today) loadDailyStreak(); else if (r && r.ok) { dailyInfo = await r.json(); renderDailyStreak(true); } } catch (e) {}
}



// ---------------------------------------------------------------- puzzle battle (race a friend)
// Both players get the same puzzles, picked from the battle's shared seed (same files, same order), getting
// harder as they go. Each player moves through the list at their own speed; the score goes to the server
// after every puzzle and the other player's score comes back by polling.
let leftBattle = null; // the battle that was on when another tab was pressed: it goes on, so its own tab brings it back
let battle = null; // { id, view, idx, score, misses, out, seq: [], poll, tick }
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
async function battlePuzzle(i) {
  const B = battle;
  while (battle === B && battle.seq.length <= i) {
    const n = battle.seq.length, target = Math.min(2600, 600 + n * 70);
    const list = (await loadBand(target)).filter(p => p.moves.length >= 2);
    if (!list.length) return null;
    if (battle !== B || battle.seq.length !== n) continue;
    const rnd = battle.rng();
    let pz = list[Math.floor(rnd * list.length)];
    for (let k = 0; k < 5 && battle.seq.some(x => x.id === pz.id); k++) pz = list[Math.floor(battle.rng() * list.length)];
    battle.seq.push(pz);
  }
  return B.seq[i];
}
async function battleApi(path, body) {
  const r = await (body ? post(path, body) : api(path));
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong.');
  return j;
}
const battleMe = () => battle && battle.view ? battle.view[battle.view.you] : null;
const battleThem = () => battle && battle.view ? battle.view[battle.view.you === 'c' ? 'o' : 'c'] : null;
function battleTop() {
  const v = battle && battle.view, el = $('battle-top');
  if (!v || mode !== 'battle' || v.status === 'waiting' || !v.you) { el.hidden = true; return; }
  el.hidden = false;
  const clockOffset = battle.offset || 0, t = Date.now() + clockOffset;
  let clock = '';
  if (v.status === 'countdown' || t < v.startsAt) clock = 'Starts in ' + Math.max(1, Math.ceil((v.startsAt - t) / 1000));
  else { const left = Math.max(0, Math.ceil((v.endsAt - t) / 1000)); clock = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'); }
  const me = { score: battle.score, misses: battle.misses }, them = battleThem() || { name: '?', score: 0, misses: 0 };
  const hearts = m => '♥'.repeat(Math.max(0, v.strikes - m)) + '♡'.repeat(Math.min(v.strikes, m));
  el.innerHTML = `<div class="who ${me.score > them.score ? 'lead' : ''}"><b>${me.score}</b><span>You ${hearts(me.misses)}</span></div><div class="clockb">${clock}</div>
    <div class="who ${them.score > me.score ? 'lead' : ''}"><b>${them.score}</b><span>${esc(them.name || 'Friend')} ${hearts(them.misses)}</span></div>`;
}
function battleSide() {
  const v = battle && battle.view, box = $('bt-body');
  if (!v) return;
  if (v.status === 'waiting') {
    const url = location.origin + '/battle/' + v.id;
    box.innerHTML = v.you === 'c' ? `<b>Send this link to a friend</b><input class="bt-link" id="bt-url" readonly value="${esc(url)}">
      <div class="row"><button class="primary" id="bt-copy">Copy link</button>${navigator.share ? '<button id="bt-share">Share…</button>' : ''}</div>
      <div class="muted small" style="margin-top:6px">⏳ Waiting for your friend. The battle starts 5 seconds after they open the link. Keep this page open.</div>`
      : `<b>${esc(v.c.name)} wants a ${v.minutes}-minute puzzle battle!</b><div class="row"><button class="primary" id="bt-join">Join the battle</button></div>`;
    if ($('bt-copy')) $('bt-copy').onclick = async () => { try { await navigator.clipboard.writeText(url); $('bt-copy').textContent = 'Copied ✓'; } catch (e) { $('bt-url').select(); } };
    if ($('bt-share')) $('bt-share').onclick = () => navigator.share({ title: 'Puzzle battle', text: 'Race me through chess puzzles on CheckBlitz!', url }).catch(() => {});
    if ($('bt-join')) $('bt-join').onclick = async () => { try { battleSet(await battleApi(`/api/battles/${v.id}/join`, {})); } catch (e) { alert(e.message); } };
    return;
  }
  // The link was opened by someone else: two people are in this battle already.
  if (!v.you) {
    box.innerHTML = `<b>${v.status === 'finished' ? 'This battle is over.' : 'Two people are already playing this battle.'}</b><div class="row"><button class="primary" id="bt-new">Make a battle of your own</button></div>`;
    $('bt-new').onclick = () => { location.href = '/puzzles?mode=battle'; };
    setStatus('neutral', 'You can make a battle and send the link to a friend.');
    return;
  }
  if (v.status === 'finished') {
    const me = battleMe(), them = battleThem();
    const res = v.winner === 'draw' ? '🤝 It’s a draw!' : v.winner === v.you ? '🏆 You win!' : `${esc(them.name || 'Your opponent')} wins!`;
    const gone = !them.name; // their account is deleted: nobody to play again or to report
    box.innerHTML = `<div class="bt-result">${res}</div><div>You <b>${me.score}</b> — <b>${them.score}</b> ${gone ? '<span class="muted">(not on CheckBlitz any more)</span>' : esc(them.name)}</div>
      <div class="row"><button class="primary" id="bt-rematch">${v.rematch ? 'Join the rematch' : 'Rematch'}</button><button id="bt-new">New battle</button></div>
      ${gone ? '' : `<div class="small" style="margin-top:10px"><a href="/profile?u=${encodeURIComponent(them.name)}">Add, block or report ${esc(them.name)}</a></div>`}`;
    $('bt-rematch').onclick = async () => { try { const j = v.rematch ? { id: v.rematch } : await battleApi(`/api/battles/${v.id}/rematch`, {}); location.href = '/puzzles?battle=' + j.id; } catch (e) { alert(e.message); } };
    $('bt-new').onclick = () => { location.href = '/puzzles?mode=battle'; };
    return;
  }
  box.innerHTML = `<div class="muted small">Battle against <b>${esc((battleThem() || {}).name || 'your friend')}</b> · ${v.minutes} minutes. Solve as many as you can; three mistakes and you're out.</div>`
    + (battle.out ? '<div style="margin-top:8px"><b>You’re out of hearts.</b> Waiting for the battle to end…</div>' : '');
}
function battleSet(v) {
  const prev = battle.view ? battle.view.status : null;
  battle.view = v; battle.offset = v.now - Date.now();
  if (!battle.rng) battle.rng = seeded(v.seed);
  if (v.you && v[v.you]) { battle.known = v[v.you].score + v[v.you].misses; battle.score = Math.max(battle.score, v[v.you].score); battle.misses = Math.max(battle.misses, v[v.you].misses); }
  battleSide(); battleTop();
  if (!v.you) return;
  if (v.status === 'finished' && prev !== 'finished') { closePromotion(); if (P) P.done = true; busy = false; setStatus('neutral', 'Battle over!'); render(); }
  if (v.rematch && v.status === 'finished' && !battle.toldRematch) { battle.toldRematch = true; setStatus('good', `${esc((battleThem() || {}).name || 'Your friend')} wants a rematch! Press "Join the rematch".`); }
}
async function battlePoll() {
  if (!battle || mode !== 'battle') return;
  const B = battle;
  try { const v = await battleApi('/api/battles/' + B.id); if (battle === B) battleSet(v); } catch (e) {}
  if (battle !== B || mode !== 'battle') return;
  // A result that got lost on the way is sent again.
  if (B.view && B.view.you && B.view.status === 'playing' && B.score + B.misses > (B.known || 0) && !B.sending) battleSend(B.out || B.ended);
  const st = battle.view && battle.view.status;
  if (st && st !== 'waiting' && !battle.view.you) return; // nothing more to hear about someone else's battle
  battle.poll = setTimeout(battlePoll, st === 'playing' || st === 'countdown' ? 2000 : st === 'finished' ? 6000 : 2500);
}
function battleClock() {
  if (!battle || !battle.view) return;
  battleTop();
  const v = battle.view, t = Date.now() + (battle.offset || 0);
  if (v.you && v.status !== 'finished' && !battle.started && v.startsAt && t >= v.startsAt && t < v.endsAt) { battle.started = true; battle.view.status = 'playing'; battleSide(); battleNext(); }
  if (battle.started && !battle.ended && t >= v.endsAt) { battle.ended = true; closePromotion(); battleSend(true); if (P) { P.done = true; busy = false; } setStatus('neutral', "Time's up! Waiting for the result…"); render(); }
}
async function battleNext() {
  if (!battle || battle.out || battle.ended || mode !== 'battle') return;
  const B = battle, pz = await battlePuzzle(B.idx);
  if (battle !== B || B.ended || mode !== 'battle') return;
  if (!pz) { setStatus('bad', 'The next puzzle could not be loaded. Trying again…'); setTimeout(() => { if (battle === B) battleNext(); }, 1500); return; }
  startPuzzle(pz, 'battle');
}
// Also kept in this tab, so opening the page again without internet doesn't lose what wasn't sent yet.
const battleKey = id => 'cb-battle-' + id;
async function battleSend(done) {
  const B = battle;
  try { sessionStorage.setItem(battleKey(B.id), JSON.stringify([B.score, B.misses])); } catch (e) {}
  B.sending = (B.sending || 0) + 1;
  try { const v = await battleApi(`/api/battles/${B.id}/score`, { score: B.score, misses: B.misses, done: !!done }); if (battle === B) battleSet(v); }
  catch (e) { if (B.ended && battle === B && (B.tries = (B.tries || 0) + 1) < 5) setTimeout(() => { if (battle === B) battleSend(true); }, 900); } // time is up: the last result is only taken for a few seconds
  finally { B.sending--; }
}
function battleHit() {
  battle.score++; battle.idx++; battleTop();
  battleSend(false);
  setTimeout(battleNext, 300);
}
function battleMiss() {
  battle.misses++; battle.idx++; battleTop();
  if (battle.misses >= battle.view.strikes) { battle.out = true; P.done = true; busy = false; battleSend(true); battleSide(); setStatus('bad', 'Three mistakes — you’re out! Waiting for your friend to finish…'); return; }
  battleSend(false);
  setStatus('bad', 'Wrong move! Next puzzle…');
  setTimeout(battleNext, 700);
}
async function battleOpen(id) {
  if (battle) { clearTimeout(battle.poll); clearInterval(battle.tick); }
  const B = battle = { id, view: null, idx: 0, score: 0, misses: 0, out: false, seq: [], rng: null, started: false, ended: false };
  P = null; render();
  try { const v = await battleApi('/api/battles/' + id); if (battle !== B) return; battleSet(v); }
  catch (e) { if (battle !== B) return; setStatus('bad', e.message === 'login' ? 'Log in to battle a friend.' : e.message); return; }
  const v = battle.view;
  if (v.status === 'playing') try { const [s, m] = JSON.parse(sessionStorage.getItem(battleKey(id)) || '[0,0]'); battle.score = Math.max(battle.score, s); battle.misses = Math.max(battle.misses, m); } catch (e) {}
  // Coming back after a refresh: go on with the next puzzle, not from the first one again.
  battle.idx = battle.score + battle.misses; battle.out = battle.misses >= v.strikes;
  if (v.status === 'playing' && v.you) { battle.started = true; if (battle.out) { battleSide(); setStatus('neutral', 'You’re out of hearts. Waiting for the battle to end…'); } else battleNext(); }
  else if (v.status === 'waiting') setStatus('neutral', v.you === 'c' ? 'Waiting for your friend to join…' : 'Join the battle when you’re ready!');
  else if (v.status === 'countdown' && v.you) setStatus('neutral', 'Get ready…');
  battle.tick = setInterval(battleClock, 200);
  battlePoll();
}
async function battleCreate() {
  if (guest) { location.href = '/login?signup=1'; return; }
  $('bt-create').disabled = true;
  try { const j = await battleApi('/api/battles', { minutes: +$('bt-minutes').value }); history.replaceState(null, '', '/puzzles?battle=' + j.id); battleOpen(j.id); }
  catch (e) { alert(e.message); $('bt-create').disabled = false; }
}

// ---------------------------------------------------------------- share the daily puzzle
// A picture of today's puzzle (the position the solver starts from) with a link to solve it, for WhatsApp etc.
async function shareDaily() {
  if (!daily) return;
  const btn = $('daily-share'); btn.disabled = true;
  try {
    const pos = Chess.fromSetup(parseFen(daily.fen).unwrap()).unwrap();
    const first = normalizeMove(pos, parseUci(daily.moves[0])); pos.play(first);
    const side = pos.turn, flip = side === 'black';
    const W = 1080, H = 1350, B = 880, x0 = 100, y0 = 300, sq = B / 8;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const css = getComputedStyle(document.documentElement);
    const light = css.getPropertyValue('--light').trim() || '#d9bd93', dark = css.getPropertyValue('--dark').trim() || '#8a5638';
    g.fillStyle = '#24121a'; g.fillRect(0, 0, W, H);
    const xy = s => { const f = s & 7, r = s >> 3; return [x0 + (flip ? 7 - f : f) * sq, y0 + (flip ? r : 7 - r) * sq]; };
    const load = src => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
    for (let s = 0; s < 64; s++) {
      const [x, y] = xy(s);
      g.fillStyle = ((s >> 3) + (s & 7)) % 2 ? light : dark; g.fillRect(x, y, sq, sq);
      if (s === first.to || s === first.from) { g.fillStyle = 'rgba(255,201,60,.75)'; g.fillRect(x, y, sq, sq); }
    }
    for (let s = 0; s < 64; s++) { const p = pos.board.get(s); if (!p) continue; const im = await load(pieceImg(p.color, p.role)); const [x, y] = xy(s); if (im) g.drawImage(im, x, y, sq, sq); }
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = '#dba85a'; g.font = '700 36px Gloock, "Hanken Grotesk", Georgia, serif'; g.fillText('CheckBlitz', x0, 80);
    g.fillStyle = '#f3e7da'; g.font = '800 66px Gloock, "Hanken Grotesk", Georgia, serif'; g.fillText('Daily puzzle', x0, 175);
    g.fillStyle = '#c9b0aa'; g.font = '500 34px Gloock, "Hanken Grotesk", Georgia, serif';
    g.fillText(dayName(dailyKey, { weekday: 'long', day: 'numeric', month: 'long' }), x0, 232);
    g.fillStyle = side === 'white' ? '#f2f2f2' : '#111'; g.strokeStyle = '#c9b0aa'; g.lineWidth = 3;
    g.beginPath(); g.arc(x0 + 22, y0 + B + 62, 18, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#f3e7da'; { const msg = `${side === 'white' ? 'White' : 'Black'} to move. Can you find the best move?`; let fs = 44; do { g.font = `700 ${fs}px system-ui, sans-serif`; fs -= 2; } while (g.measureText(msg).width > W - x0 - 56 - 40 && fs > 24); g.fillText(msg, x0 + 56, y0 + B + 77); }
    g.fillStyle = '#c9b0aa'; g.font = '500 32px Gloock, "Hanken Grotesk", Georgia, serif'; g.fillText('Solve it free at checkblitz.com/puzzles', x0, y0 + B + 132);
    const blob = await new Promise(res => c.toBlob(res, 'image/png'));
    if (!blob) throw new Error('no image');
    const url = location.origin + `/puzzles?day=${dailyKey}&utm_source=share`; // the puzzle in the picture, also after today
    const text = `🧩 ${linkedDay ? 'A' : "Today's"} chess puzzle on CheckBlitz: ${side === 'white' ? 'White' : 'Black'} to move. Can you solve it?`;
    const file = new File([blob], 'checkblitz-daily-puzzle.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: text + ' ' + url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    try { await navigator.clipboard.writeText(text + ' ' + url); setStatus('good', 'Picture saved and the link copied. Paste it with the picture on WhatsApp!'); }
    catch (e) { setStatus('good', 'Picture saved. Share it with this link: ' + url); }
  } catch (e) { setStatus('bad', 'Could not make the picture.'); }
  finally { btn.disabled = false; }
}

// ---------------------------------------------------------------- analyse in the Explorer
function analyse() {
  if (!P) return;
  const pos = Chess.fromSetup(parseFen(P.fen).unwrap()).unwrap();
  const sans = [];
  for (const u of P.moves) { const m = normalizeMove(pos, parseUci(u)); sans.push(makeSan(pos, m)); pos.play(m); }
  const n = parseInt(P.fen.split(' ')[5], 10) || 1;
  const black = P.fen.split(' ')[1] === 'b';
  let txt = '', num = n;
  sans.forEach((s, i) => {
    const white = black ? i % 2 === 1 : i % 2 === 0;
    if (white) txt += `${num}. ${s} `; else { txt += (i === 0 ? `${num}... ` : '') + s + ' '; num++; }
  });
  const pgn = `[Event "Puzzle ${P.id}"]\n[White "${P.color === 'white' ? 'You (puzzle)' : 'Opponent'}"]\n[Black "${P.color === 'black' ? 'You (puzzle)' : 'Opponent'}"]\n[SetUp "1"]\n[FEN "${P.fen}"]\n\n${txt.trim()} *\n`;
  try { localStorage.setItem('rook-replay-import-pgn', pgn); } catch (e) {}
  location.href = '/board?import=1';
}

// ---------------------------------------------------------------- rendering
function setStatus(kind, text) {
  $('status').className = 'status' + (kind === 'good' ? ' good' : kind === 'bad' ? ' bad' : '');
  $('status-text').textContent = text;
}
function render() {
  const board = $('board');
  const frag = document.createDocumentFragment();
  const pos = P ? P.pos : null;
  const checkSq = pos && pos.isCheck() ? pos.board.kingOf(pos.turn) : undefined;
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = flipped ? vr : 7 - vr, file = flipped ? 7 - vf : vf, sq = rank * 8 + file;
    const d = document.createElement('div');
    d.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark');
    d.dataset.sq = makeSquare(sq);
    if (P && P.last && (sq === P.last.from || sq === P.last.to)) d.classList.add('last');
    if (sq === selected) d.classList.add('sel');
    if (sq === hintSq) d.classList.add('hint');
    if (wrongSqs && wrongSqs.includes(sq)) d.classList.add('wrong');
    if (sq === checkSq) d.classList.add('check');
    const p = pos && pos.board.get(sq);
    if (p) { const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${pieceImg(p.color, p.role)}")`; d.appendChild(pc); }
    if (targets.has(sq)) d.classList.add(p && p.color !== pos.turn ? 'cap' : 'dot');
    if (vf === 0) { const s = document.createElement('span'); s.className = 'coord r'; s.textContent = rank + 1; d.appendChild(s); }
    if (vr === 7) { const s = document.createElement('span'); s.className = 'coord f'; s.textContent = 'abcdefgh'[file]; d.appendChild(s); }
    frag.appendChild(d);
  }
  keys.draw(frag, flipped, sq => squareName(sq, pos && pos.board.get(sq)) + (sq === selected ? ' · picked up' : targets.has(sq) ? ' · can move here' : sq === hintSq ? ' · hint' : ''));
  keys.say(P && P.said || '', P && P.idx);
  if (P) maybeAnimate(board, P.last, flipped, (P.id || '') + ':' + (P.idx || 0) + ':' + (P.last ? P.last.from + '-' + P.last.to : ''));
  $('side-dot').style.background = P ? (P.color === 'white' ? '#f2f2f2' : '#222') : 'transparent';
  const live = P && !P.done;
  const run = P && (P.kind === 'rush' || P.kind === 'battle' || P.kind === 'survival'); // no help in these
  $('b-hint').hidden = $('b-solution').hidden = !P || run;
  $('b-hint').disabled = $('b-solution').disabled = !live || busy;
  $('b-next').hidden = !P || P.kind === 'rush' || P.kind === 'battle' || (!P.done && !P.failed);
  $('b-next').textContent = P && P.kind === 'daily' ? (linkedDay ? 'Today’s puzzle →' : 'Back to rated puzzles →') : P && P.kind === 'mistake' ? 'Next mistake →' : 'Next puzzle →';
  if (mode === 'survival') {
    const on = survival && !survival.over;
    $('b-next').hidden = !!P && !P.failed;
    $('b-next').textContent = P ? (on ? 'Next puzzle →' : 'Play again') : on ? 'Carry on →' : 'Start';
  }
  if (mode === 'mistakes' && !P && mkMore) { $('b-next').hidden = false; $('b-next').textContent = `${Math.min(CARDS_A_DAY, mkCounts.due)} more →`; }
  $('mk-delete').hidden = !P || P.kind !== 'mistake';
  $('b-analyse').hidden = !P || !P.done || (run && !(P.kind === 'survival' && P.failed));
  $('rush-start').textContent = rushAsk ? 'Tap again to restart' : rush && !rush.over ? 'Restart' : 'Start';
  let info = '';
  if (P && P.kind === 'mistake') {
    const d = new Date(P.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    info = `From your game · ${esc(P.label || '')} · ${esc(d)} · move ${P.moveNo}`;
    if (P.repeats > 1) info += ` · you've made this mistake ${P.repeats} times`;
    if (P.done || P.failed) info += `<br>In the game you played <b>${esc(P.playedSan)}</b> (${P.cls === 'blunder' ? 'a blunder ??' : 'a mistake ?'}). Best was <b>${esc(P.bestSan)}</b>.`;
  } else if (P) {
    info = `Puzzle ${esc(P.id)} · rated ${P.rating}`;
    if (P.done || P.failed) {
      const names = P.themes.map(t => THEME_NAME[t]).filter(Boolean);
      if (names.length) info += ` · ${esc(names.join(', '))}`;
    }
  }
  $('pz-info').innerHTML = info;
}
function renderStats() {
  if (!stats) return;
  $('my-rating').textContent = stale && !lastKnown ? '—' : Math.round(stats.rating);
  $('s-played').textContent = stats.played;
  $('s-solved').textContent = stats.played ? Math.round(100 * stats.solved / stats.played) + '%' : '—';
  $('s-streak').textContent = stats.streak;
  $('s-best').textContent = stats.best_streak;
  $('rush3-best').textContent = stats.rush3_best;
  $('rush5-best').textContent = stats.rush5_best;
}
async function loadLeaderboard() {
  try {
    const j = await (await api('/api/puzzles/leaderboard')).json();
    if (!j.players) throw new Error('lb');
    $('lb').innerHTML = (j.players || []).map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.username)}</td><td>${p.played ? p.rating : '—'}</td><td>${p.rush3_best || 0} / ${p.rush5_best || 0}</td><td>${p.survival_best || 0}</td></tr>`).join('')
      || '<tr><td colspan="5" class="muted">No one has played yet.</td></tr>';
  } catch (e) { $('lb').innerHTML = `<tr><td colspan="5" class="muted">${guest ? '<a href="/login?signup=1&next=/puzzles">Make a free account</a> to see the leaderboard.' : 'The leaderboard could not be loaded.'}</td></tr>`; }
  try {
    const r = await api('/api/leaderboard/week'); if (!r.ok) throw new Error();
    const W = await r.json();
    $('wlb').innerHTML = W.puzzles.map((p, i) => `<tr><td>${i + 1}${i < 3 ? ' ' + ['🥇', '🥈', '🥉'][i] : ''}</td><td>${esc(p.username)}</td><td><b>${p.solved}</b></td><td>${p.tried}</td></tr>`).join('')
      || '<tr><td colspan="4" class="muted">Nobody has solved a rated puzzle this week yet. Be the first!</td></tr>';
    const left = Math.max(0, W.end - Date.now()), d = Math.floor(left / 86400000), h = Math.floor(left / 3600000) % 24;
    $('wlb-note').textContent = `Rated puzzles solved since Monday. Starts again in ${d ? d + 'd ' : ''}${h}h.`;
  } catch (e) { lbTab(false); }
}
function lbTab(w) { $('lb-week').classList.toggle('on', w); $('lb-all').classList.toggle('on', !w); $('lb-weekbox').hidden = !w; $('lb-allbox').hidden = w; }
let closePromotion = () => {}; // when the time runs out while choosing
function askPromotion(color) {
  return new Promise(fin => {
    const row = $('promo-row');
    row.innerHTML = ['queen', 'rook', 'bishop', 'knight'].map(r => `<button class="promo-btn" data-r="${r}" style="background-image:url('${pieceImg(color, r)}')" aria-label="${r}"></button>`).join('');
    $('promo').hidden = false;
    const res = promoKeys(keys, $('promo'), fin);
    const done = r => { $('promo').hidden = true; closePromotion = () => {}; res(r); };
    closePromotion = () => done(null);
    for (const b of row.querySelectorAll('button')) b.onclick = () => done(b.dataset.r);
    $('promo-cancel').onclick = () => done(null);
  });
}

// ---------------------------------------------------------------- board input (tap or drag)
function computeTargets(sq) {
  const map = new Map();
  for (const to of P.pos.dests(sq)) map.set(to, { from: sq, to });
  const piece = P.pos.board.get(sq);
  if (piece && piece.role === 'king') for (const [to, m] of [...map]) if (isCastle(P.pos, m)) {
    const landing = (squareFile(to) > squareFile(sq) ? 6 : 2) + squareRank(sq) * 8;
    if (!map.has(landing)) map.set(landing, m);
  }
  return map;
}
const canMove = () => P && !P.done && !busy && P.pos.turn === P.color && P.idx < P.moves.length;
function squareAt(x, y) {
  const el = document.elementFromPoint(x, y);
  const s = el && el.closest && el.closest('#board .sq');
  return s ? parseSquare(s.dataset.sq) : undefined;
}
let press = null;
let keys = null; // the board for the keyboard and screen readers (board-keys.js)
// A square was tapped or chosen with the keyboard. Returns true if it picked a piece up.
function choose(sq) {
  if (selected !== null && targets.has(sq)) { tryMove(targets.get(sq)); return false; }
  const p = P.pos.board.get(sq);
  if (!p || p.color !== P.color) { selected = null; targets = new Map(); render(); return false; }
  selected = sq; targets = computeTargets(sq); wrongSqs = null;
  render();
  return true;
}
function setupInput() {
  const board = $('board');
  keys = boardKeys(board, sq => { if (canMove()) choose(sq); });
  board.addEventListener('pointerdown', e => {
    if (press && press.ghost && press.id !== e.pointerId) return; // another finger, while a piece is being dragged
    if (!canMove()) return;
    const sq = squareAt(e.clientX, e.clientY);
    if (sq === undefined) return;
    if (targets.has(sq) || (P.pos.board.get(sq) || {}).color === P.color) e.preventDefault();
    if (!choose(sq)) return;
    const pcEl = board.querySelector(`.sq[data-sq="${makeSquare(sq)}"] .pc`);
    const size = board.getBoundingClientRect().width / 8;
    press = { id: e.pointerId, sq, x: e.clientX, y: e.clientY, ghost: null, size, img: pcEl && pcEl.style.backgroundImage };
    board.setPointerCapture && board.setPointerCapture(e.pointerId);
  });
  board.addEventListener('pointermove', e => {
    if (!press || press.id !== e.pointerId) return;
    if (!press.ghost && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6 && press.img) {
      press.ghost = document.createElement('div'); press.ghost.className = 'ghost';
      press.ghost.style.width = press.ghost.style.height = press.size + 'px';
      press.ghost.style.backgroundImage = press.img;
      document.body.appendChild(press.ghost);
      const el = board.querySelector(`.sq[data-sq="${makeSquare(press.sq)}"] .pc`); if (el) el.classList.add('drag');
    }
    if (press.ghost) { press.ghost.style.left = (e.clientX - press.size / 2) + 'px'; press.ghost.style.top = (e.clientY - press.size / 2) + 'px'; }
  });
  const end = e => {
    if (!press || press.id !== e.pointerId) return;
    const p = press; press = null;
    if (p.ghost) {
      p.ghost.remove();
      const to = squareAt(e.clientX, e.clientY);
      if (to !== undefined && targets.has(to)) { markDragDrop(); tryMove(targets.get(to)); } else render();
    }
  };
  board.addEventListener('pointerup', end);
  board.addEventListener('pointercancel', e => { if (press && press.id !== e.pointerId) return; if (press && press.ghost) press.ghost.remove(); press = null; render(); });
}

// ---------------------------------------------------------------- tabs & boot
const TABS = ['rated', 'rush', 'survival', 'daily', 'themes', 'mistakes', 'battle'];
function setMode(m) {
  if (m === 'mistakes' && mode === m && P && P.kind === 'mistake' && !P.done) return; // its own tab again: the same card stays
  mode = m; asked++; closePromotion(); mkMore = false; wrongSqs = hintSq = selected = null; targets = new Map();
  $('limit-box').innerHTML = '';
  for (const t of ['rated', 'rush', 'survival', 'daily', 'themes', 'mistakes', 'battle']) {
    $('t-' + t).classList.toggle('on', t === m);
    $('side-' + t).hidden = t !== m;
  }
  const left = m !== 'rush' && rush && !rush.over ? rush : null;
  if (left) { rushLeave(); left.left = true; }
  $('rush-top').hidden = m !== 'rush' || !rush;
  if (m !== 'survival') $('survival-top').hidden = true;
  if (m === 'rush') {
    if (rush && !rush.over) return; // its own tab again: the run goes on
    P = null; setStatus('neutral', (rush && rush.left ? `You left your last Sprint with ${rush.score} solved. ` : '') + 'Press Start when you are ready.'); render(); return;
  }
  if (m !== 'battle') { $('battle-top').hidden = true; if (battle) { clearTimeout(battle.poll); clearInterval(battle.tick); leftBattle = battle.id; battle = null; } }
  if (m === 'battle') { if (!battle && leftBattle) battleOpen(leftBattle); else if (!battle) { P = null; setStatus('neutral', guest ? 'Sign up free to battle a friend.' : 'Make a battle link and send it to a friend.'); render(); } return; }
  if (m === 'survival') { survivalOpen(); return; }
  nextPuzzle();
}
// Left open overnight: the new day's puzzle comes. One that isn't solved yet stays for half an hour after the page was last used: somebody
// may be thinking, and until then it counts for its own day. A solved one stays for two quiet minutes, or until the player comes back to the page.
let usedAt = Date.now();
const usedNow = () => { usedAt = Date.now(); };
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, usedNow, true);
function newDay(back) {
  if (document.hidden || mode !== 'daily' || linkedDay || dailyKey === todayKey() || !P || P.kind !== 'daily') return;
  if (Date.now() - usedAt < (!P.done ? 30 : back ? 0 : 2) * 60000) return;
  startDaily(); loadDailyStreak();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) usedNow(); else newDay(true); });
addEventListener('pageshow', () => newDay(true));
setInterval(() => newDay(), 30000);
let early = null; // a tab pressed before the page was ready
async function boot() {
  for (const t of TABS) $('t-' + t).onclick = () => { early = t; for (const x of TABS) $('t-' + x).classList.toggle('on', x === t); };
  setupInput();
  render();
  try {
    await loadMe();
    if (await carryOver()) await loadMe();
    sendWaiting();
  } catch (e) {
    // No internet or a server error: a player stays a player, so what they do now waits for their account and isn't
    // mixed up with a visitor's.
    let me = ''; try { me = localStorage.getItem('cb-owner') || ''; } catch (e2) {}
    guest = e.message === 'login' || !me;
    stats = { rating: 1200, played: 0, solved: 0, streak: 0, best_streak: 0, rush3_best: 0, rush5_best: 0, survival_best: 0 };
    if (!guest) { const last = lastMe(me); if (last) stats = last; lastKnown = !!last; stats.user_id = +me; stale = true; waitTimer = setTimeout(sendWaiting, 10000); }
    else try { Object.assign(stats, JSON.parse(localStorage.getItem('cb-guest-puzzles') || '{}')); } catch (e2) {}
    if (e.message === 'login' && window.cbNoLogin) window.cbNoLogin();
  }
  renderStats();
  loadLeaderboard();
  loadDailyStreak();
  const wantTheme = new URLSearchParams(location.search).get('theme');
  let lastTheme = null; try { lastTheme = JSON.parse(localStorage.getItem('cb-theme-today') || 'null'); } catch (e) {} // on the Free plan it is the one for today
  if (wantTheme && THEMES.some(([k]) => k === wantTheme)) theme = wantTheme;
  else if (lastTheme && lastTheme.day === todayKey() && THEMES.some(([k]) => k === lastTheme.theme)) theme = lastTheme.theme;
  $('theme-list').innerHTML = THEMES.map(([k, n]) => `<button data-t="${k}" class="${k === theme ? 'on' : ''}">${esc(n)}</button>`).join('');
  for (const b of $('theme-list').querySelectorAll('button')) b.onclick = () => {
    theme = b.dataset.t;
    for (const o of $('theme-list').querySelectorAll('button')) o.classList.toggle('on', o === b);
    nextPuzzle();
    if (innerHeight < 480) window.scrollTo(0, $('board').getBoundingClientRect().top + scrollY - 56); // on its side only the board fits
    else if ($('status').getBoundingClientRect().top < 50) window.scrollTo(0, $('status').getBoundingClientRect().top + scrollY - 60); // on a phone the list is far below the board
  };
  for (const t of TABS) $('t-' + t).onclick = () => { linkedDay = null; setMode(t); };
  $('bt-create').onclick = battleCreate;
  $('daily-share').onclick = shareDaily;
  $('lb-week').onclick = () => lbTab(true); $('lb-all').onclick = () => lbTab(false);
  $('mk-delete').onclick = e => { if (!secondTap(e)) mistakeDelete(); }; // the next card has the same button in the same place
  loadMistakes();
  $('b-hint').onclick = hint;
  $('b-solution').onclick = showSolution;
  $('b-next').onclick = () => { if (!P && mode === 'daily') { startDaily(); loadDailyStreak(); } else if (mode === 'daily' && !linkedDay) setMode('rated'); else { linkedDay = null; nextPuzzle(); } };
  $('b-flip').onclick = () => { flipped = !flipped; render(); };
  $('b-analyse').onclick = analyse;
  $('rush-start').onclick = rushStart;
  $('sv-restart').onclick = survivalRestart;
  setupReminder($('remind-btn'), $('remind-note')).catch(() => {});
  const q = new URLSearchParams(location.search).get('mode');
  const day = new URLSearchParams(location.search).get('day');
  const wantBattle = new URLSearchParams(location.search).get('battle');
  if (early) setMode(early);
  else if (wantBattle && /^[A-Za-z0-9_-]{6,20}$/.test(wantBattle)) { setMode('battle'); battleOpen(wantBattle); }
  else if (day) { linkedDay = hasBegun(day) && day !== todayKey() ? day : null; setMode('daily'); }
  else setMode(['rush', 'survival', 'daily', 'themes', 'mistakes', 'battle'].includes(q) ? q : 'rated');
  window.__pz = { get P() { return P; }, get stats() { return stats; }, get rush() { return rush; }, get survival() { return survival; }, tryMove, startPuzzle, loadBand, pickPuzzle, setMode, solutionMove: () => P && normalizeMove(P.pos, parseUci(P.moves[P.idx])),
    legalMoves: () => { const out = []; if (P) for (const [from, d] of P.pos.allDests()) for (const to of d) out.push({ from, to }); return out; },
    sq: n => makeSquare(n) };
}
document.addEventListener('DOMContentLoaded', boot);
