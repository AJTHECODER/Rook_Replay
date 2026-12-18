// CheckBlitz puzzles page: rated puzzles, Puzzle Sprint, daily puzzle and themes (Lichess puzzle set, CC0).
import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { parseUci, makeUci, makeSquare, parseSquare, squareFile, squareRank, opposite } from 'chessops/util';
import { pieceImg, THEME_PAIRS, volume, maybeAnimate, markDragDrop } from './style.js';
import { useQuota, limitHtml, proLockHtml } from './plan.js';
import { setupReminder } from './remind.js';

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
let settings = { theme: 'green', sound: true };
try { settings = Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) {}
{
  const T = THEME_PAIRS[settings.theme];
  if (T) { document.documentElement.style.setProperty('--light', T[0]); document.documentElement.style.setProperty('--dark', T[1]); }
}
let actx = null;
function tone(f, d, type = 'triangle', g = 0.1, delay = 0) {
  if (!settings.sound || !volume()) return;
  try {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime + delay, o = actx.createOscillator(), gn = actx.createGain();
    o.type = type; o.frequency.value = f; gn.gain.setValueAtTime(Math.max(0.0001, g * volume()), t); gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(gn).connect(actx.destination); o.start(t); o.stop(t + d + 0.02);
  } catch (e) {}
}
const sound = {
  move: () => tone(330, 0.06), capture: () => tone(160, 0.1, 'square', 0.07),
  good: () => { tone(523, 0.12, 'sine'); tone(784, 0.18, 'sine', 0.09, 0.1); },
  bad: () => tone(140, 0.25, 'sawtooth', 0.05),
};

// ---------------------------------------------------------------- data
const bandFiles = new Map();
const puzzleBand = r => Math.min(2900, Math.max(400, Math.floor(r / 100) * 100));
function loadBand(b) {
  b = puzzleBand(b);
  if (!bandFiles.has(b)) bandFiles.set(b, fetch(`/data/puzzles/r${String(b).padStart(4, '0')}.json`).then(r => r.json()).then(list => list.map(p => ({ id: p[0], fen: p[1], moves: p[2].split(' '), rating: p[3], themes: p[4] ? p[4].split(' ') : [], game: p[5], band: b }))).catch(() => []));
  return bandFiles.get(b);
}
async function api(url, opt) {
  const r = await fetch(url, Object.assign({ credentials: 'same-origin' }, opt || {}));
  if (r.status === 401) throw new Error('login'); // playing as a guest: nothing is saved
  return r;
}
const post = (url, body) => api(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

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
  for (let widen = 0; widen < 4; widen++) {
    const lists = await Promise.all(spread.concat(widen ? [-400 * widen, 400 * widen] : []).map(d => loadBand(center + d)));
    const pool = lists.flat().filter(p => (!opts.theme || p.themes.includes(opts.theme)) && !(opts.avoid || recent).has(p.id)
      && Math.abs(p.rating - target) <= (opts.theme ? 350 : 150) + widen * 250);
    if (pool.length) return pool[Math.floor(Math.random() * pool.length)];
  }
  const any = (await loadBand(center)).filter(p => !opts.theme || p.themes.includes(opts.theme));
  return any.length ? any[Math.floor(Math.random() * any.length)] : (await loadBand(center))[0];
}

// ---------------------------------------------------------------- puzzle flow
// Daily limits (Free and Pro): returns false and shows a message when today's allowance is used up.
async function gate(kind, ref) {
  const q = await useQuota(kind, ref);
  if (q.ok) return true;
  showLimit(limitHtml(kind, q));
  return false;
}
function showLimit(html) {
  P = null; render();
  setStatus('neutral', 'Daily limit reached.');
  $('limit-box').innerHTML = html;
  $('b-next').hidden = true;
}
function startPuzzle(pz, kind) {
  $('limit-box').innerHTML = '';
  const setup = parseFen(pz.fen).unwrap();
  const pos = Chess.fromSetup(setup).unwrap();
  P = { ...pz, kind, pos, idx: 0, color: pz.noSetup ? pos.turn : opposite(pos.turn), failed: false, helped: false, done: false, last: null, reported: false, ratingBefore: stats ? stats.rating : null };
  flipped = P.color === 'black';
  selected = null; targets = new Map(); wrongSqs = null; hintSq = null;
  $('my-delta').textContent = '';
  const yourTurn = kind === 'mistake'
    ? `You went wrong here in your game. Find a better move for ${P.color === 'white' ? 'White' : 'Black'}.`
    : `Your turn: find the best move for ${P.color === 'white' ? 'White' : 'Black'}.`;
  if (pz.noSetup) { setStatus('neutral', yourTurn); render(); return; }
  setStatus('neutral', `${P.color === 'white' ? 'White' : 'Black'} to play after the opponent's move…`);
  render();
  busy = true;
  setTimeout(() => {
    if (!P || P.id !== pz.id || P.kind !== kind) return;
    playUci(P.moves[0]); P.idx = 1; busy = false;
    setStatus('neutral', yourTurn);
    render();
  }, 650);
}
function playUci(u) {
  const m = normalizeMove(P.pos, parseUci(u));
  const cap = !!P.pos.board.get(m.to) && !isCastle(P.pos, m);
  P.pos.play(m); P.last = m;
  (cap ? sound.capture : sound.move)();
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
    const role = await askPromotion(piece.color);
    if (!role) { selected = null; targets = new Map(); render(); return; }
    move = { ...move, promotion: role };
  }
  const expected = normalizeMove(P.pos, parseUci(P.moves[P.idx]));
  const after = P.pos.clone(); after.play(move);
  selected = null; targets = new Map(); hintSq = null; wrongSqs = null;
  // In your mistakes, a second move that is about as good as the best also counts.
  if (P.kind === 'mistake' && P.alt && P.idx === (P.noSetup ? 0 : 1) && !after.isCheckmate()) {
    const alt = normalizeMove(P.pos, parseUci(P.alt));
    if (sameMove(move, alt)) { playUci(makeUci(move)); P.idx = P.moves.length; P.viaAlt = true; return solved(); }
  }
  if (sameMove(move, expected) || after.isCheckmate()) {
    playUci(makeUci(move)); P.idx++;
    if (P.idx >= P.moves.length || P.pos.isCheckmate()) return solved();
    setStatus('good', 'Best move! Keep going…');
    render(); busy = true;
    setTimeout(() => {
      if (!P || P.done) return;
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
  if (P.kind === 'mistake') {
    if (!P.failed) mistakeReport(true);
    else setStatus('good', "Solved, but it counted as a miss. You'll see it again in a few minutes.");
    render(); return;
  }
  if (!P.failed) report(true);
  if (P.kind === 'daily') { try { localStorage.setItem(DAILY_KEY, todayKey() + (P.failed ? ':helped' : ':solved')); } catch (e) {} if (!P.shown) dailySolved(); }
  setStatus('good', P.failed ? 'Solved — but it counted as a miss.' : 'Puzzle solved! 🎉');
  render();
}
async function report(ok) {
  if (!P || P.reported || (P.kind !== 'rated' && P.kind !== 'theme')) return;
  P.reported = true;
  recent.add(P.id);
  if (guest) {
    // Guests get a puzzle rating kept in this browser only.
    const exp = 1 / (1 + Math.pow(10, ((P.rating || 1200) - stats.rating) / 400)), delta = Math.round(24 * ((ok ? 1 : 0) - exp));
    stats.rating += delta; stats.played++; if (ok) stats.solved++; stats.streak = ok ? stats.streak + 1 : 0; stats.best_streak = Math.max(stats.best_streak, stats.streak);
    try { localStorage.setItem('cb-guest-puzzles', JSON.stringify(stats)); } catch (e) {}
    const d = $('my-delta'); d.textContent = (delta >= 0 ? '+' : '') + delta; d.className = 'delta ' + (delta >= 0 ? 'up' : 'down');
    renderStats();
    return;
  }
  try {
    const r = await post('/api/puzzles/result', { id: P.id, band: P.band, ok });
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
  fail();
  hintSq = normalizeMove(P.pos, parseUci(P.moves[P.idx])).from;
  setStatus('neutral', 'Hint: move the highlighted piece. (Using a hint counts as a miss.)');
  render();
}
async function showSolution() {
  if (!P || P.done || busy) return;
  fail(); P.helped = true; P.shown = true; busy = true; hintSq = null; wrongSqs = null; selected = null; targets = new Map();
  setStatus('neutral', 'Solution…');
  while (P.idx < P.moves.length) {
    playUci(P.moves[P.idx]); P.idx++; render();
    await new Promise(r => setTimeout(r, 650));
    if (!P) return;
  }
  P.done = true; busy = false;
  if (P.kind === 'daily') { try { localStorage.setItem(DAILY_KEY, todayKey() + ':helped'); } catch (e) {} }
  setStatus('neutral', 'That was the solution. Try the next one!');
  render();
}
// ---------------------------------------------------------------- learn from your mistakes
function mistakePuzzle(it) {
  return { ...it, src: it, moves: it.setup ? [it.setup, ...it.moves] : it.moves.slice(), noSetup: !it.setup, themes: [], rating: null, viaAlt: false };
}
async function loadMistakes() {
  try {
    const r = await api('/api/mistakes');
    const j = await r.json();
    if (r.status === 402) { mkLocked = true; mkCounts = mkCounts || { total: 0, due: 0, learned: 0 }; renderMistakeCounts(); return; }
    mkCounts = j.counts;
    const seen = new Set(mkQueue.map(x => x.id).concat(P && P.kind === 'mistake' ? [P.id] : []));
    for (const it of j.items || []) if (!seen.has(it.id)) mkQueue.push(it);
  } catch (e) { mkCounts = mkCounts || { total: 0, due: 0, learned: 0 }; }
  renderMistakeCounts();
}
function renderMistakeCounts() {
  const c = mkCounts || { total: 0, due: 0, learned: 0 };
  $('mk-due').textContent = c.due; $('mk-total').textContent = c.total; $('mk-learned').textContent = c.learned;
  $('mk-tabcount').hidden = !c.due; $('mk-tabcount').textContent = c.due;
}
function whenText(ms) {
  const m = Math.max(1, Math.round((ms - Date.now()) / 60000));
  if (m < 60) return `in ${m} minute${m === 1 ? '' : 's'}`;
  const h = Math.round(m / 60); if (h < 36) return `in ${h} hour${h === 1 ? '' : 's'}`;
  const d = Math.round(h / 24); return `in ${d} day${d === 1 ? '' : 's'}`;
}
let mkLocked = false; // Free plan: your mistakes as puzzles is a Pro feature
async function mistakeNext() {
  if (guest) { showLimit(limitHtml('mistakes', { signup: true })); return; }
  if (!mkQueue.length) await loadMistakes();
  if (mkLocked) { showLimit(proLockHtml('Your mistakes as puzzles', 'After each game, the mistakes you made come back as puzzles until you’ve learned them. Your mistakes are still being saved, so they’ll be waiting for you.')); setStatus('neutral', 'A Pro feature.'); return; }
  const it = mkQueue.shift();
  if (!it) {
    P = null; render();
    const c = mkCounts || {};
    if (!c.total) setStatus('neutral', 'No mistakes saved yet. Play a game against Stockfish, then tap "Review game": your mistakes and blunders will show up here.');
    else setStatus('good', `All caught up! 🎉 ${c.nextDue ? 'The next one comes back ' + whenText(c.nextDue) + '.' : 'Every saved mistake is learned.'}`);
    $('b-next').hidden = true;
    return;
  }
  startPuzzle(mistakePuzzle(it), 'mistake');
}
async function mistakeReport(ok) {
  if (!P || P.kind !== 'mistake' || P.reported) return;
  P.reported = true;
  const pz = P;
  if (!ok && !mkQueue.some(x => x.id === pz.id)) mkQueue.push(pz.src); // try it again later in this session
  try {
    const j = await (await post(`/api/mistakes/${pz.id}/result`, { ok })).json();
    if (mkCounts) { if (mkCounts.due > 0) mkCounts.due--; if (j.learned) mkCounts.learned++; }
    if (!ok && mkCounts) mkCounts.due++;
    renderMistakeCounts();
    if (ok && P === pz) {
      setStatus('good', (pz.viaAlt ? `That works too! (Stockfish's top move was ${pz.bestSan}.) ` : 'Correct! ') +
        (j.learned ? 'Five in a row: this one is learned. 🎓' : `You'll see it again in ${j.days} day${j.days === 1 ? '' : 's'}.`));
    }
  } catch (e) {}
}
async function mistakeDelete() {
  if (!P || P.kind !== 'mistake') return;
  const id = P.id;
  try { await api(`/api/mistakes/${id}`, { method: 'DELETE' }); } catch (e) {}
  mkQueue = mkQueue.filter(x => x.id !== id);
  if (mkCounts) { mkCounts.total = Math.max(0, mkCounts.total - 1); if (!P.reported && mkCounts.due > 0) mkCounts.due--; }
  renderMistakeCounts();
  mistakeNext();
}

async function nextPuzzle() {
  $('limit-box').innerHTML = '';
  if (mode === 'rated') {
    const pz = await pickPuzzle(stats.rating + (Math.random() * 160 - 70));
    if (mode === 'rated' && await gate('puzzle', pz.id)) startPuzzle(pz, 'rated');
  } else if (mode === 'themes') {
    // Training a weak tactic: Free accounts get one tactic a day; each puzzle also counts as a rated puzzle.
    if (!await gate('weak', theme)) return;
    const pz = await pickPuzzle(stats.rating + (Math.random() * 160 - 70), { theme });
    if (mode === 'themes' && await gate('puzzle', pz.id)) startPuzzle(pz, 'theme');
  }
  else if (mode === 'daily') startDaily();
  else if (mode === 'rush') rushStart();
  else if (mode === 'mistakes') mistakeNext();
}

// ---------------------------------------------------------------- Puzzle Sprint
async function rushStart() {
  if (rush && rush.timer) clearInterval(rush.timer);
  if (!await gate('rush', Date.now().toString(36) + Math.random().toString(36).slice(2, 6))) { rush = null; $('rush-top').hidden = true; return; }
  $('limit-box').innerHTML = '';
  const mins = $('rush-mode').value === '5' ? 5 : 3;
  rush = { mode: String(mins), end: Date.now() + mins * 60000, score: 0, strikes: 0, used: new Set(), over: false, timer: null };
  rush.timer = setInterval(rushTick, 100);
  $('rush-marks').innerHTML = '';
  rushTick();
  rushNext();
}
async function rushNext() {
  if (!rush || rush.over) return;
  const target = Math.min(2900, 600 + rush.score * 75);
  const pz = await pickPuzzle(target, { avoid: rush.used });
  rush.used.add(pz.id);
  if (rush && !rush.over) startPuzzle(pz, 'rush');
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
  setTimeout(rushNext, 350);
}
function rushMiss() {
  rush.strikes++;
  P.done = true;
  $('rush-marks').insertAdjacentHTML('beforeend', '<i class="no">✗</i>');
  rushTick();
  if (rush.strikes >= 3) return rushEnd('Three mistakes!');
  setStatus('bad', 'Wrong — next puzzle…');
  setTimeout(rushNext, 700);
}
async function rushEnd(why) {
  rush.over = true; clearInterval(rush.timer); rush.timer = null;
  if (P) P.done = true;
  busy = false;
  rushTick();
  setStatus('neutral', `${why} You scored ${rush.score}.`);
  render();
  try {
    const r = await post('/api/puzzles/rush', { mode: rush.mode, score: rush.score });
    const j = await r.json();
    if (r.ok) { stats.rush3_best = j.stats.rush3_best; stats.rush5_best = j.stats.rush5_best; renderStats(); loadLeaderboard(); if (j.best === rush.score && rush.score > 0) setStatus('good', `${why} You scored ${rush.score} — a new personal best! 🏆`); }
  } catch (e) {}
}

// ---------------------------------------------------------------- daily puzzle
function todayKey() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
async function startDaily() {
  const key = todayKey();
  let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const band = 1300 + (h % 6) * 100; // 1300–1800
  const list = (await loadBand(band)).filter(p => p.moves.length >= 4);
  daily = list[h % list.length];
  $('daily-date').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  startPuzzle(daily, 'daily');
  let done = null; try { done = localStorage.getItem(DAILY_KEY); } catch (e) {}
  if (done && done.startsWith(key)) setTimeout(() => { if (P && P.kind === 'daily' && !P.done) setStatus('neutral', `You already ${done.endsWith('solved') ? 'solved' : 'saw'} today's puzzle — play it again if you like.`); }, 700);
}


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
async function dailySolved() {
  const today = todayKey();
  if (guest) {
    const days = guestDailyDays(); if (!days.includes(today)) days.push(today);
    try { localStorage.setItem(GUEST_DAILY, JSON.stringify(days.slice(-400))); } catch (e) {}
    dailyInfo = localStreak(days, today); renderDailyStreak(true); return;
  }
  try { const r = await post('/api/puzzles/daily', { today, solved: true }); if (r.ok) { dailyInfo = await r.json(); renderDailyStreak(true); } } catch (e) {}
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
  location.href = '/?import=1';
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
  board.replaceChildren(frag);
  if (P) maybeAnimate(board, P.last, flipped, (P.id || '') + ':' + (P.idx || 0) + ':' + (P.last ? P.last.from + '-' + P.last.to : ''));
  $('side-dot').style.background = P ? (P.color === 'white' ? '#f2f2f2' : '#222') : 'transparent';
  const live = P && !P.done;
  $('b-hint').hidden = !P || P.kind === 'rush';
  $('b-solution').hidden = !P || P.kind === 'rush';
  $('b-hint').disabled = $('b-solution').disabled = !live || busy;
  $('b-next').hidden = !P || P.kind === 'rush' || (!P.done && !P.failed);
  $('b-next').textContent = P && P.kind === 'daily' ? 'Back to rated puzzles →' : P && P.kind === 'mistake' ? 'Next mistake →' : 'Next puzzle →';
  $('mk-delete').hidden = !P || P.kind !== 'mistake';
  $('b-analyse').hidden = !P || !P.done || P.kind === 'rush';
  $('rush-start').textContent = rush && !rush.over ? 'Restart' : 'Start';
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
  $('my-rating').textContent = Math.round(stats.rating);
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
    $('lb').innerHTML = (j.players || []).map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.username)}</td><td>${p.played ? p.rating : '—'}</td><td>${p.rush3_best || 0} / ${p.rush5_best || 0}</td></tr>`).join('')
      || '<tr><td colspan="4" class="muted">No one has played yet.</td></tr>';
  } catch (e) {}
}
function askPromotion(color) {
  return new Promise(res => {
    const row = $('promo-row');
    row.innerHTML = ['queen', 'rook', 'bishop', 'knight'].map(r => `<button class="promo-btn" data-r="${r}" style="background-image:url('${pieceImg(color, r)}')" aria-label="${r}"></button>`).join('');
    $('promo').hidden = false;
    const done = r => { $('promo').hidden = true; res(r); };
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
function setupInput() {
  const board = $('board');
  board.addEventListener('pointerdown', e => {
    if (!canMove()) return;
    const sq = squareAt(e.clientX, e.clientY);
    if (sq === undefined) return;
    if (selected !== null && targets.has(sq)) { e.preventDefault(); tryMove(targets.get(sq)); return; }
    const p = P.pos.board.get(sq);
    if (!p || p.color !== P.color) { selected = null; targets = new Map(); render(); return; }
    e.preventDefault();
    selected = sq; targets = computeTargets(sq); wrongSqs = null;
    render();
    const pcEl = board.querySelector(`.sq[data-sq="${makeSquare(sq)}"] .pc`);
    const size = board.getBoundingClientRect().width / 8;
    press = { sq, x: e.clientX, y: e.clientY, ghost: null, size, img: pcEl && pcEl.style.backgroundImage };
    board.setPointerCapture && board.setPointerCapture(e.pointerId);
  });
  board.addEventListener('pointermove', e => {
    if (!press) return;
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
    if (!press) return;
    const p = press; press = null;
    if (p.ghost) {
      p.ghost.remove();
      const to = squareAt(e.clientX, e.clientY);
      if (to !== undefined && targets.has(to)) { markDragDrop(); tryMove(targets.get(to)); } else render();
    }
  };
  board.addEventListener('pointerup', end);
  board.addEventListener('pointercancel', () => { if (press && press.ghost) press.ghost.remove(); press = null; render(); });
}

// ---------------------------------------------------------------- tabs & boot
function setMode(m) {
  mode = m;
  $('limit-box').innerHTML = '';
  for (const t of ['rated', 'rush', 'daily', 'themes', 'mistakes']) {
    $('t-' + t).classList.toggle('on', t === m);
    $('side-' + t).hidden = t !== m;
  }
  if (m !== 'rush' && rush && rush.timer) { clearInterval(rush.timer); rush.over = true; }
  $('rush-top').hidden = m !== 'rush' || !rush;
  if (m === 'rush') { P = null; setStatus('neutral', 'Press Start when you are ready.'); render(); return; }
  nextPuzzle();
}
async function boot() {
  setupInput();
  render();
  try {
    const j = await (await api('/api/puzzles/me')).json();
    stats = j.stats; recent = new Set((j.recent || []).map(r => r.id));
  } catch (e) {
    guest = true;
    stats = { rating: 1200, played: 0, solved: 0, streak: 0, best_streak: 0, rush3_best: 0, rush5_best: 0 };
    try { Object.assign(stats, JSON.parse(localStorage.getItem('cb-guest-puzzles') || '{}')); } catch (e2) {}
    const l = document.getElementById('nv-login'); if (l) l.hidden = false;
  }
  renderStats();
  loadLeaderboard();
  loadDailyStreak();
  const wantTheme = new URLSearchParams(location.search).get('theme');
  if (wantTheme && THEMES.some(([k]) => k === wantTheme)) theme = wantTheme;
  $('theme-list').innerHTML = THEMES.map(([k, n]) => `<button data-t="${k}" class="${k === theme ? 'on' : ''}">${esc(n)}</button>`).join('');
  for (const b of $('theme-list').querySelectorAll('button')) b.onclick = () => {
    theme = b.dataset.t;
    for (const o of $('theme-list').querySelectorAll('button')) o.classList.toggle('on', o === b);
    nextPuzzle();
  };
  for (const t of ['rated', 'rush', 'daily', 'themes', 'mistakes']) $('t-' + t).onclick = () => setMode(t);
  $('mk-delete').onclick = mistakeDelete;
  loadMistakes();
  $('b-hint').onclick = hint;
  $('b-solution').onclick = showSolution;
  $('b-next').onclick = () => { if (mode === 'daily') setMode('rated'); else nextPuzzle(); };
  $('b-flip').onclick = () => { flipped = !flipped; render(); };
  $('b-analyse').onclick = analyse;
  $('rush-start').onclick = rushStart;
  setupReminder($('remind-btn'), $('remind-note')).catch(() => {});
  const q = new URLSearchParams(location.search).get('mode');
  setMode(['rush', 'daily', 'themes', 'mistakes'].includes(q) ? q : 'rated');
  window.__pz = { get P() { return P; }, get stats() { return stats; }, get rush() { return rush; }, tryMove, startPuzzle, loadBand, pickPuzzle, setMode, solutionMove: () => P && normalizeMove(P.pos, parseUci(P.moves[P.idx])),
    legalMoves: () => { const out = []; if (P) for (const [from, d] of P.pos.allDests()) for (const to of d) out.push({ from, to }); return out; },
    sq: n => makeSquare(n) };
}
document.addEventListener('DOMContentLoaded', boot);
