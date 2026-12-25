// "What's your level?": an adaptive puzzle test for new players. Each answer moves the estimate up or down,
// by less each time. At the end it suggests a bot, a puzzle level and lessons, and (for new puzzle players)
// starts their puzzle rating there.
import { mountPuzzle, pickNear, MINI_CSS } from './minipuzzle.js';
import { stepWords } from './board-keys.js';

const $ = id => document.getElementById(id);
const STEPS = [300, 250, 200, 150, 120, 100, 80, 60];
let est = 800, n = 0, results = [], used = new Set(), cur = null, ctl = null;

document.head.insertAdjacentHTML('beforeend', `<style>${MINI_CSS}</style>`);

function drawSteps() {
  $('steps').innerHTML = STEPS.map((_, i) => `<i class="${i < results.length ? (results[i] ? 'ok' : 'no') : i === n ? 'now' : ''}"></i>`).join('');
  stepWords($('steps'), results);
  $('qnum').textContent = `Puzzle ${Math.min(n + 1, STEPS.length)} of ${STEPS.length}`;
}
function setStatus(t, kind = '') { $('status').textContent = t; $('status').className = 'status ' + kind; }

async function next() {
  if (n >= STEPS.length) return finish();
  $('b-next').hidden = true; $('b-hint').hidden = false; $('b-skip').hidden = false;
  drawSteps();
  setStatus('Loading a puzzle…');
  cur = await pickNear(est, used);
  used.add(cur.id);
  let missed = false;
  ctl = mountPuzzle($('board'), cur, {
    onStatus: setStatus,
    onMiss: () => { missed = true; },
    onDone: r => answered(r.solved && !r.helped && !missed),
  });
  window.__levelCur = { pz: cur, ctl };
}
function answered(ok) {
  if (results.length > n) return; // already counted (skip)
  results.push(ok);
  est = Math.max(400, Math.min(2600, est + (ok ? STEPS[n] : -STEPS[n])));
  n++;
  drawSteps();
  $('b-hint').hidden = true; $('b-skip').hidden = true;
  $('b-next').hidden = false;
  $('b-next').textContent = n >= STEPS.length ? 'See my level →' : 'Next puzzle →';
  if (ok) setStatus('Correct! The next one will be harder.', 'good');
  else setStatus('Not this time. The next one will be a little easier.', 'bad');
  window.__level = { est, n, results: results.slice() };
}

const words = l => l < 800 ? ['Beginner', 'You’re learning how the pieces work together. Lots of fun progress ahead!']
  : l < 1200 ? ['Improving', 'You spot simple tactics. Forks, pins and quick mates are your next step.']
  : l < 1600 ? ['Club player', 'You find most two-move tactics. Deeper combinations and endgames will make you stronger.']
  : l < 2000 ? ['Strong', 'You see deep tactics quickly. Endgame technique and long plans are where to grow.']
  : ['Expert', 'Impressive puzzle vision! Try the strongest bots and the hardest puzzles.'];

async function finish() {
  const level = Math.round(est / 50) * 50;
  // Puzzle levels run higher than playing strength, so the suggested bot is a little lower.
  const bot = Math.max(100, Math.min(2000, Math.round((level - 300) / 100) * 100));
  const lesson = level < 900 ? ['The pieces and special rules', '/lessons'] : level < 1400 ? ['Tactics: forks, pins and skewers', '/lessons?l=fork'] : ['Checkmate patterns and endgames', '/lessons?l=back-rank'];
  $('quiz').hidden = true; $('result').hidden = false;
  $('r-level').textContent = level;
  const [title, text] = words(level);
  $('r-words').innerHTML = `<b>${title}.</b> ${text}`;
  $('recs').innerHTML = `
    <div class="rec"><div><b>Play the ${bot} bot</b><div class="muted small">A good bot to start with. Move up when you beat it.</div></div><a class="go" href="/guest?strength=e${bot}">Play</a></div>
    <div class="rec"><div><b>Puzzles at about ${level}</b><div class="muted small">Your puzzle rating starts here if you’re new to puzzles.</div></div><a class="go" href="/puzzles">Puzzles</a></div>
    <div class="rec"><div><b>${lesson[0]}</b><div class="muted small">Lessons that fit your level.</div></div><a class="go" href="${lesson[1]}">Learn</a></div>`;
  try { localStorage.setItem('cb-level', JSON.stringify({ level, bot, at: Date.now() })); } catch (e) {}
  // Start the puzzle rating here, for accounts (the server only does it for new puzzle players) and guests.
  let saved = false;
  try {
    const r = await fetch('/api/puzzles/seed', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rating: level }) });
    saved = r.ok;
  } catch (e) {}
  if (!saved) {
    try {
      const g = JSON.parse(localStorage.getItem('cb-guest-puzzles') || '{}');
      if (!g.played || g.played < 10) localStorage.setItem('cb-guest-puzzles', JSON.stringify(Object.assign(g, { rating: level })));
    } catch (e) {}
  }
  $('b-share').onclick = () => {
    const text = `My chess puzzle level is about ${level} on CheckBlitz. What’s yours?`, url = 'https://checkblitz.com/level';
    if (navigator.share) navigator.share({ title: 'My chess level', text, url }).catch(() => {});
    else navigator.clipboard.writeText(text + ' ' + url).then(() => { $('b-share').textContent = 'Copied!'; });
  };
  window.__level = { est, n, results: results.slice(), level, bot, done: true };
}

$('b-start').onclick = () => { $('start-card').hidden = true; $('quiz').hidden = false; next(); };
$('b-next').onclick = next;
$('b-hint').onclick = () => ctl && ctl.hint();
$('b-skip').onclick = () => { if (ctl) ctl.state.done = true; answered(false); setStatus('Skipped. The next one will be a little easier.'); };
$('b-again').onclick = () => { est = 800; n = 0; results = []; $('result').hidden = true; $('quiz').hidden = false; next(); };
