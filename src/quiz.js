// CheckBlitz opening quiz: see the position after an opening's moves and pick its name from four.
// Easy: the opening family (Sicilian Defense, Ruy Lopez…). Hard: the exact variation within a family.
// Names and moves come from /data/openings.json (Lichess chess-openings, CC0). 60 seconds; wrong = −5 s.
import { Chess } from 'chessops/chess';
import { parseSan, makeSan } from 'chessops/san';
import { pieceImg, readSettings, applyBoardTheme } from './style.js';
import { boardImage } from './board-keys.js';
import { saveOrWait, sendWaitingHere } from './waiting.js';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Well-known families for the easy level (each has at least a few lines in the data).
const FAMILIES = ['Sicilian Defense', 'French Defense', 'Caro-Kann Defense', 'Italian Game', 'Ruy Lopez', 'Scandinavian Defense', 'Pirc Defense', 'Alekhine Defense',
  "King's Gambit Accepted", "King's Gambit Declined", "Queen's Gambit Declined", "Queen's Gambit Accepted", 'Slav Defense', 'Semi-Slav Defense', "King's Indian Defense",
  'Nimzo-Indian Defense', "Queen's Indian Defense", 'Grünfeld Defense', 'Dutch Defense', 'English Opening', 'Réti Opening', 'London System', 'Scotch Game',
  "Petrov's Defense", 'Vienna Game', 'Philidor Defense', 'Bird Opening', 'Catalan Opening', 'Benoni Defense', 'Bogo-Indian Defense', 'Modern Defense', 'Four Knights Game',
  "Bishop's Opening", 'Center Game', 'Benko Gambit', 'Trompowsky Attack', 'Owen Defense', 'Nimzo-Larsen Attack', "King's Indian Attack", 'Polish Opening',
  'Ponziani Opening', 'Latvian Gambit', 'Englund Gambit', 'Old Indian Defense', 'Blackmar-Diemer Gambit'];
const LEVELS = { easy: { icon: '🌱', name: 'Families', desc: 'Sicilian, French, Ruy Lopez…', key: 'open-easy' }, hard: { icon: '🔥', name: 'Variations', desc: 'Najdorf, Winawer, Marshall Attack…', key: 'open-hard' } };
const BEST_KEY = 'cb-quiz-best';
let best = {}; try { best = JSON.parse(localStorage.getItem(BEST_KEY) || '{}') || {}; } catch (e) {}
let level = 'easy', DATA = null, byFam = new Map(), byMoves = new Map(), Q = null, run = null, loggedIn = false, unsure = false; // unsure: the server gave no answer, so this may be a player all the same
const fam = name => name.split(':')[0].trim();
const rnd = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

async function load() {
  if (DATA) return;
  DATA = await fetch('/data/openings.json').then(r => r.json());
  for (const [eco, name, line] of DATA) {
    const f = fam(name), plies = line.split(' ').length;
    if (!byFam.has(f)) byFam.set(f, []);
    byFam.get(f).push({ eco, name, line, plies });
    const key = keyOf(line.split(' ')); if (!byMoves.has(key)) byMoves.set(key, []);
    byMoves.get(key).push(name);
  }
}
// The same moves by the same players, in any order, give the same position. For every position on the way of a line: the names it has.
const keyOf = sans => sans.filter((s, i) => i % 2 === 0).sort().join() + '|' + sans.filter((s, i) => i % 2).sort().join();
function namesOnTheWay(line) {
  const sans = line.split(' '), names = new Set();
  for (let n = 1; n <= sans.length; n++) for (const name of byMoves.get(keyOf(sans.slice(0, n))) || []) names.add(name);
  return names;
}
function play(line) {
  const pos = Chess.default(), sans = [];
  for (const s of line.split(' ')) { const m = parseSan(pos, s); if (!m) return null; sans.push(makeSan(pos, m)); pos.play(m); }
  return { pos, sans };
}
function question() {
  for (let tries = 0; tries < 50; tries++) {
    if (level === 'easy') {
      const f = rnd(FAMILIES), list = (byFam.get(f) || []).filter(o => o.plies >= 3 && o.plies <= 10);
      if (!list.length) continue;
      const o = rnd(list), r = play(o.line); if (!r) continue;
      const also = new Set([...namesOnTheWay(o.line)].map(fam)); // true as well, so not a wrong answer
      const wrong = shuffle(FAMILIES.filter(x => x !== f && byFam.has(x) && !also.has(x))).slice(0, 3);
      return { pos: r.pos, sans: r.sans, answer: f, options: shuffle([f, ...wrong]) };
    }
    const f = rnd(FAMILIES), list = (byFam.get(f) || []).filter(o => o.name.includes(':') && o.plies >= 4 && o.plies <= 16);
    const names = [...new Set(list.map(o => o.name))];
    if (names.length < 4) continue;
    const o = rnd(list), r = play(o.line); if (!r) continue;
    const also = namesOnTheWay(o.line);
    const wrong = shuffle(names.filter(n => n !== o.name && !also.has(n) && !o.name.startsWith(n) && !n.startsWith(o.name))).slice(0, 3);
    if (wrong.length < 3) continue;
    return { pos: r.pos, sans: r.sans, answer: o.name, options: shuffle([o.name, ...wrong]) };
  }
  return null;
}
function render() {
  const frag = document.createDocumentFragment(), pos = Q ? Q.pos : Chess.default();
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = 7 - vr, file = vf, sq = rank * 8 + file;
    const d = document.createElement('div'); d.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark');
    const p = pos.board.get(sq);
    if (p) { const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${pieceImg(p.color, p.role)}")`; d.appendChild(pc); }
    if (vf === 0) { const s = document.createElement('span'); s.className = 'coord r'; s.textContent = rank + 1; d.appendChild(s); }
    if (vr === 7) { const s = document.createElement('span'); s.className = 'coord f'; s.textContent = 'abcdefgh'[file]; d.appendChild(s); }
    frag.appendChild(d);
  }
  $('board').replaceChildren(frag);
  boardImage($('board'), pos.board);
  const mvTxt = Q ? Q.sans.map((s, i) => (i % 2 ? '' : (i / 2 + 1) + '. ') + s).join(' ') : '';
  $('moves').textContent = Q && ($('show-moves').checked || Q.done) ? mvTxt : '';
}
function setStatus(kind, text) { $('status').className = 'status' + (kind ? ' ' + kind : ''); $('status-text').textContent = text; }
function showOptions() {
  $('opts').hidden = !Q;
  if (!Q) return;
  $('opts').innerHTML = Q.options.map((o, i) => `<button data-i="${i}">${esc(level === 'hard' ? o.slice(o.indexOf(':') + 1).trim() : o)}</button>`).join('');
  for (const b of $('opts').querySelectorAll('button')) b.onclick = () => answer(+b.dataset.i);
}
function answer(i) {
  if (!run || !Q || Q.done) return;
  Q.done = true;
  const ok = Q.options[i] === Q.answer;
  const btns = $('opts').querySelectorAll('button');
  btns.forEach((b, k) => { b.disabled = true; if (Q.options[k] === Q.answer) b.classList.add('right'); else if (k === i) b.classList.add('wrong'); });
  if (ok) { run.score++; run.streak++; setStatus('good', run.streak >= 3 ? `✓ Right! ${run.streak} in a row 🔥` : '✓ Right!'); }
  else { run.streak = 0; run.ends -= 5000; setStatus('bad', `✕ It was ${Q.answer}. (−5 seconds)`); }
  render(); hud();
  setTimeout(next, ok ? 600 : 1800);
}
function next() {
  if (!run) return;
  if (Date.now() >= run.ends) return finish();
  Q = question();
  if (!Q) { setStatus('bad', 'Could not make a question.'); return finish(); }
  $('question').textContent = level === 'easy' ? 'Which opening is this?' : `Which ${Q.answer.split(':')[0]} line is this?`;
  render(); showOptions();
}
function hud() {
  if (!run) return;
  const left = Math.max(0, run.ends - Date.now()), secs = Math.ceil(left / 1000);
  $('h-score').textContent = run.score;
  $('h-clock').textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  $('h-streak').textContent = run.streak >= 2 ? `🔥 ${run.streak}` : '';
  if (left <= 0 && Q && !Q.done) finish();
}
function finish() {
  if (!run) return;
  clearInterval(run.timer);
  const score = run.score; run = null; Q = null;
  const key = LEVELS[level].key, prev = best[key] || 0;
  if (score > prev) { best[key] = score; try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch (e) {} }
  if (loggedIn || unsure || !navigator.onLine) saveOrWait('/api/vision/best', { drill: key, score });
  $('end').hidden = false; $('e-score').textContent = score;
  $('e-note').textContent = score > prev ? (prev ? `New best! (was ${prev})` : 'Your first score!') : `Your best: ${prev}`;
  $('hud').hidden = true; $('opts').hidden = true; $('b-start').disabled = false; $('b-start').textContent = '▶ Play again';
  $('question').textContent = 'Time’s up!'; setStatus('', 'Press Play again, or try the other level.');
  renderLevels(); render();
}
async function start() {
  $('b-start').disabled = true;
  try { await load(); } catch (e) { setStatus('bad', 'Could not load the openings. Check your connection.'); $('b-start').disabled = false; return; }
  $('end').hidden = true; $('hud').hidden = false;
  run = { score: 0, ends: Date.now() + 60000, streak: 0, timer: setInterval(hud, 200) };
  setStatus('', 'Go! A wrong answer costs 5 seconds.');
  // On a phone the Start button is far below the board: bring the clock and the question on the screen first.
  if (window.innerWidth < 860) $('hud').scrollIntoView({ block: 'start' });
  hud(); next();
}
function renderLevels() {
  $('levels').innerHTML = Object.entries(LEVELS).map(([k, d]) => `<button class="drill${k === level ? ' on' : ''}" data-l="${k}"><span class="ic">${d.icon}</span><span><b>${d.name}</b><span>${d.desc}</span></span><span class="best">${best[d.key] ? 'Best ' + best[d.key] : ''}</span></button>`).join('');
  for (const b of $('levels').querySelectorAll('.drill')) b.onclick = () => { if (run) return; level = b.dataset.l; renderLevels(); };
}
function boot() {
  applyBoardTheme(readSettings().theme);
  renderLevels(); render();
  $('b-start').onclick = start;
  $('show-moves').onchange = render;
  document.addEventListener('keydown', e => { if (run && Q && !Q.done && /^[1-4]$/.test(e.key)) answer(+e.key - 1); });
  Promise.resolve(sendWaitingHere()).catch(() => {}).then(() => fetch('/api/vision/best', { credentials: 'same-origin' })).then(r => { unsure = !r.ok && r.status !== 401; return r.ok ? r.json() : null; }, e => { unsure = true; throw e; }).then(j => {
    if (!j) return; loggedIn = true;
    for (const [k, v] of Object.entries(j.best || {})) best[k] = Math.max(best[k] || 0, v);
    renderLevels();
  }).catch(() => {});
  window.__quiz = { make: async l => { level = l; await load(); return question(); }, get Q() { return Q; }, get run() { return run; }, answer, setLevel: l => { level = l; renderLevels(); } };
}
document.addEventListener('DOMContentLoaded', boot);
