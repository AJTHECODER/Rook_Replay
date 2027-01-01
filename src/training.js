// Today's practice: one short session a day that ties together the player's own mistakes, puzzles they missed,
// their weakest tactic (with its lesson) and their openings or endgames. The steps are chosen here the first time
// the page is opened on a day and saved when the player presses Start; the server says what to choose from.
import { Chess } from 'chessops/chess';
import { parseFen, makeFen } from 'chessops/fen';
import { parseUci, makeUci } from 'chessops/util';
import { mountPuzzle, loadBand, puzzleBand, todayKey, MINI_CSS } from './minipuzzle.js';
import { REPORT_THEMES } from './tactic-names.js';
import { lessonOpenFor } from './lesson-access.js';
import { answersIn, replay, nextCardState } from './repertoire-core.js';
import LESSONS from './lesson-data.json';
import { stepWords } from './board-keys.js';
import { cardQuestion, comesBack } from './mistake-cards.js';
import { secondTap } from './second-tap.js';
import { saveOrWait, sendWaitingHere, waitingHere } from './waiting.js';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const REVIEW = 3, TACTIC = 4, FINISH = 2; // steps in each part
// For players who haven't done enough puzzles to have a weakest tactic: one of these a day, easiest first.
const BASICS = ['hangingPiece', 'mateIn1', 'fork', 'backRankMate', 'pin', 'mateIn2', 'skewer', 'discoveredAttack'];

const today = todayKey(), dayNo = Math.floor(Date.parse(today) / 86400000);
let D = null;              // what the server knows about this player (see trainingData in worker.js)
let plan = null, results = {}, rep = null, repBase = 0, ctl = null, current = null; // current: the step on the board

document.head.insertAdjacentHTML('beforeend', `<style>${MINI_CSS}</style>`);

async function api(url, body, method = 'POST') {
  const r = await fetch(url, Object.assign({ credentials: 'same-origin' }, body ? { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}));
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error || 'Something went wrong.');
  return j;
}

// ---------------------------------------------------------------- choosing the steps
const shuffled = list => list.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
// Puzzles near a rating, looking further away until there are enough.
async function puzzlesNear(target, n, theme, avoid) {
  const found = [];
  for (const d of [0, -100, 100, -200, 200, -300, 300, -400, 400, 500, 600, 700, 800]) {
    if (found.length >= n || target + d < 400 || target + d >= 3000) continue;
    const list = (await loadBand(target + d)).filter(p => p.moves.length >= 2 && (!theme || p.themes.includes(theme)) && !avoid.has(p.id));
    found.push(...shuffled(list).slice(0, n - found.length));
  }
  for (const p of found) avoid.add(p.id);
  return found;
}
// The puzzle files a missed puzzle can be in: it was picked near the player's rating at the time.
async function findMissed(list, n) {
  const out = [];
  for (const m of list) {
    if (out.length >= n) break;
    const near = m.near || 1200;
    for (const b of new Set([0, -100, 100, -200, 200].map(d => puzzleBand(near + d)))) {
      const p = (await loadBand(b)).find(x => x.id === m.id);
      if (p) { out.push(p); break; }
    }
  }
  return out;
}
const lessonFor = theme => { const id = (REPORT_THEMES[theme] || [])[1], l = LESSONS.find(x => x.id === id); return l && lessonOpenFor(l, D.pro ? 'pro' : 'free') ? l : null; };
const isNew = () => !D.played && D.rating === 1200; // no puzzles and no level test yet

async function choose() {
  const seen = new Set();
  try { for (const r of (await api('/api/puzzles/me')).recent) seen.add(r.id); } catch (e) {}
  const level = isNew() ? 700 : D.rating, items = [];
  const add = (part, kind, id, n = 0) => items.push({ part, kind, id: String(id), n });

  // 1. Mistakes: from the player's games, then puzzles missed on earlier days, then (for new players) a warm-up.
  for (const m of D.mistakes.slice(0, REVIEW)) add('review', 'mistake', m.id);
  for (const p of await findMissed(D.missed, REVIEW - items.length)) add('review', 'again', p.id, p.band);
  if (items.length < REVIEW) for (const p of await puzzlesNear(level - 150, REVIEW - items.length, null, seen)) add('review', 'puzzle', p.id, p.band);

  // 2. One tactic: an exercise from its lesson, then puzzles on it. The three weakest take turns.
  const weak = D.weakest.length ? D.weakest[dayNo % D.weakest.length] : null;
  const basics = level < 900 ? BASICS.slice(0, 5) : BASICS;
  const theme = weak ? weak.theme : basics[dayNo % basics.length], lesson = lessonFor(theme);
  if (lesson) add('tactic', 'lesson', lesson.id, dayNo % lesson.exercises.length);
  for (const p of await puzzlesNear(level - 50, TACTIC - (lesson ? 1 : 0), theme, seen)) add('tactic', 'puzzle', p.id, p.band);

  // 3. The player's own openings when some are due, otherwise endgames.
  const due = dueOpenings().slice(0, FINISH);
  for (const k of due) add('finish', 'opening', k);
  if (due.length < FINISH) for (const p of await puzzlesNear(level - 50, FINISH - due.length, 'endgame', seen)) add('finish', 'puzzle', p.id, p.band);
  return { items, tactic: { theme, pct: weak ? weak.pct : null, overall: weak ? D.overall : null } };
}

async function loadRepertoire() {
  try { const j = await api('/api/repertoire'); rep = j.data; repBase = j.updated || 0; } catch (e) { rep = null; }
  if (rep && !rep.cards) rep.cards = {};
}
const openings = () => rep ? new Map([...answersIn(rep, 'white'), ...answersIn(rep, 'black')]) : new Map();
function dueOpenings() {
  const map = openings(), t = Date.now();
  return [...map.keys()].filter(k => !rep.cards[k] || rep.cards[k].due <= t).sort((a, b) => map.get(a).prefix.length - map.get(b).prefix.length);
}

// ---------------------------------------------------------------- overview
const tacticName = () => (REPORT_THEMES[plan.tactic.theme] || ['Tactics'])[0];
const left = () => plan.items.findIndex((_, i) => !(i in results));
function parts() {
  const of = part => plan.items.filter(x => x.part === part), kinds = (list, k) => list.filter(x => x.kind === k).length;
  const rv = of('review'), fin = of('finish'), T = plan.tactic;
  const mine = kinds(rv, 'mistake'), again = kinds(rv, 'again'), warm = kinds(rv, 'puzzle'), op = kinds(fin, 'opening'), eg = fin.length - op;
  const from = [mine && `${count(mine, 'position')} from your own games`, again && `${count(again, 'puzzle')} you missed before`, warm && `${count(warm, 'puzzle')} to warm up`].filter(Boolean);
  const list = from.length > 1 ? from.slice(0, -1).join(', ') + ' and ' + from[from.length - 1] : from[0] || '';
  return [
    { part: 'review', icon: '🧠', title: mine || again ? 'Your mistakes' : 'Warm-up', why: list + '.' },
    { part: 'tactic', icon: '🎯', title: tacticName(), why: T.pct == null ? 'One of the tactics every player needs.' : `You solve ${T.pct}% of these, and ${T.overall}% of all puzzles.` },
    { part: 'finish', icon: op ? '📚' : '♔', title: op && eg ? 'Openings and endgames' : op ? 'Your openings' : 'Endgames', why: op ? 'Moves from your own repertoire that are ready to practise' + (eg ? ', and an endgame puzzle.' : '.') : 'Puzzles with only a few pieces left.' },
  ].map(p => ({ ...p, items: of(p.part) })).filter(p => p.items.length);
}
function overview() {
  $('session').hidden = true; $('overview').hidden = false;
  const started = Object.keys(results).length, finished = left() < 0;
  if (finished) return summary();
  const rows = parts().map(p => {
    const done = p.items.filter(x => plan.items.indexOf(x) in results).length;
    return `<div class="part"><div class="ic">${p.icon}</div><div><b>${esc(p.title)}</b><span class="muted small">${esc(p.why)}</span></div><div class="n">${done ? `${done} of ${p.items.length} done` : count(p.items.length, 'step')}</div></div>`;
  }).join('');
  const note = started ? '' : isNew() ? '<p class="muted small" style="margin:12px 0 0">New to puzzles? This one starts easy. The <a href="/level">2-minute level test</a> makes it fit you better.</p>'
    : D.pro && !D.reviewed ? '<p class="muted small" style="margin:12px 0 0">When you review a game you played, the mistakes in it become part of your practice.</p>'
    : !D.pro && D.waiting ? `<p class="muted small" style="margin:12px 0 0">Mistakes from your own games are part of this with <a href="/pro">Pro</a>. You have ${count(D.waiting, 'saved position')}.</p>` : '';
  $('overview').innerHTML = `${rows}<div class="row"><button class="go" id="b-start">${started ? 'Continue' : 'Start'}</button></div>${note}
    <p class="muted small" style="margin:12px 0 0">New puzzles here count towards your puzzle rating, as on the Puzzles page.</p>`;
  $('b-start').onclick = start;
}
async function start() {
  const b = $('b-start'); b.disabled = true;
  try {
    if (!D.plan) { const j = await api('/api/training', { today, ...plan }); D = { ...j, mistakes: j.mistakes || [] }; plan = D.plan; results = D.results; } // another device may have started first
  } catch (e) {
    b.disabled = false; b.textContent = 'Try again';
    return;
  }
  next();
}
function summary() {
  const right = list => list.filter(x => results[plan.items.indexOf(x)] === 1).length, shown = list => list.filter(x => results[plan.items.indexOf(x)] !== 2);
  const all = shown(plan.items), lesson = plan.items.find(x => x.kind === 'lesson'), l = lesson && LESSONS.find(x => x.id === lesson.id);
  $('intro').textContent = 'That’s everything for today. There’s a new one tomorrow, whenever you feel like it.';
  $('overview').innerHTML = `<h2 style="margin-bottom:12px">Done! 🎉 ${right(all)} of ${all.length} right first time</h2>`
    + parts().map(p => `<div class="part"><div class="ic">${p.icon}</div><div><b>${esc(p.title)}</b></div><div class="n">${right(shown(p.items))} of ${shown(p.items).length}</div></div>`).join('')
    + (right(all) < all.length ? '<p style="margin:14px 0 0">Puzzles and positions you missed will come back on another day.</p>' : '')
    + `<p class="muted small" style="margin:8px 0 0">Want more? ${l ? `Do <a href="/lessons?l=${esc(l.id)}">the whole lesson: ${esc(l.title)}</a>, or solve` : 'Solve'} <a href="/puzzles?mode=themes&amp;theme=${esc(plan.tactic.theme)}">more puzzles like today’s</a>.</p>`;
}

// ---------------------------------------------------------------- one step
// Turns a step into a puzzle for the board: { pz, opts, title, why, prompt, text, after(), save(ok) }, or null if it's gone.
async function load(item) {
  if (item.kind === 'mistake') {
    const m = D.mistakes.find(x => String(x.id) === item.id); if (!m || m.day === today) return null; // gone, or answered under My mistakes today
    const date = new Date(m.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    return {
      pz: { fen: m.fen, moves: m.setup ? [m.setup, ...m.moves] : m.moves },
      opts: { solverFirst: !m.setup, alts: { [m.setup ? 1 : 0]: m.alts } },
      title: 'From your own game', why: [m.label, date, 'move ' + m.moveNo].filter(Boolean).join(' · '),
      prompt: cardQuestion(m, m.color === 'black' ? 'Black' : 'White'),
      after: () => `In the game you played <b>${esc(m.playedSan)}</b>. Best was <b>${esc(m.bestSan)}</b>.`,
      save: async ok => { const a = await saveOrWait(`/api/mistakes/${m.id}/result`, { ok, today }), r = a && a.ok && await a.json(); if (r && current === item) $('s-back').textContent = comesBack(r); },
    };
  }
  if (item.kind === 'lesson') {
    const l = LESSONS.find(x => x.id === item.id), x = l && l.exercises[item.n % l.exercises.length]; if (!x) return null;
    return { pz: exercisePuzzle(x), opts: { solverFirst: true, alts: exerciseAlts(x) }, title: l.title, why: 'From the lesson', prompt: x.prompt, text: l.text, after: () => esc(x.after) };
  }
  if (item.kind === 'opening') {
    const a = openings().get(item.id); if (!a) return null;
    const { positions, sans } = replay(a.prefix);
    const line = sans.map((s, i) => (i % 2 ? '' : `${i / 2 + 1}.`) + s).join(' ');
    return {
      pz: { fen: makeFen(positions[positions.length - 1].toSetup()), moves: [a.answer] }, opts: { solverFirst: true },
      title: a.name || 'Your opening', why: line || 'The first move', prompt: 'Which move is in your repertoire?', after: () => '',
      save: ok => saveCard(item.id, ok),
    };
  }
  const p = (await loadBand(item.n)).find(x => x.id === item.id); if (!p) return null;
  const again = item.kind === 'again', names = p.themes.map(t => (REPORT_THEMES[t] || [])[0]).filter(Boolean);
  return {
    pz: p, opts: {}, title: again ? 'A puzzle you missed before' : item.part === 'tactic' ? tacticName() : item.part === 'finish' ? 'Endgame' : 'Warm-up',
    why: `Puzzle rated ${p.rating}`, after: () => names.length ? 'In this puzzle: ' + esc(names.join(', ').toLowerCase()) + '.' : '',
    // Over the Free plan's daily number of rated puzzles, a step still works: it just doesn't change the rating.
    save: ok => again ? null : saveOrWait('/api/puzzles/result', { id: p.id, band: p.band, ok }),
  };
}
// An answer in the player's repertoire. Without the server it waits with the changes of the Repertoire page (`todo` in repertoire.js).
async function saveCard(key, ok) {
  const had = rep;
  await loadRepertoire();
  if (rep) try { rep.cards[key] = nextCardState(rep.cards[key], ok); await api('/api/repertoire', { data: rep, base: repBase }, 'PUT'); return; } catch (e) {}
  rep = rep || had; if (!rep) return;
  const card = rep.cards[key] = nextCardState((had || rep).cards[key], ok);
  try { const KEY = 'rook-replay-repertoire', l = JSON.parse(localStorage.getItem(KEY) || 'null') || { ...rep }; localStorage.setItem(KEY, JSON.stringify({ ...l, todo: [...(l.todo || []), { card: [key, card] }] })); } catch (e) {}
}
// A lesson exercise as a list of moves. "Find any checkmate" exercises get one of the mating moves as the answer.
function matingMove(pos) {
  for (const [from, dests] of pos.allDests()) for (const to of dests) {
    const m = { from, to }; if (pos.board.get(from).role === 'pawn' && (to >> 3 === 7 || to >> 3 === 0)) m.promotion = 'queen';
    const q = pos.clone(); q.play(m); if (q.isCheckmate()) return makeUci(m);
  }
  return null;
}
function exercisePuzzle(x) {
  const pos = Chess.fromSetup(parseFen(x.fen).unwrap()).unwrap();
  let moves = x.goal === 'line' ? x.moves.slice() : x.goal === 'mate' ? [] : [x.accept[0]];
  if (x.goal === 'mate' || x.then === 'mate') { for (const u of moves) pos.play(parseUci(u)); moves.push(matingMove(pos)); }
  return { fen: x.fen, moves };
}
const exerciseAlts = x => !x.accept ? null : { [x.goal === 'line' ? x.moves.length - 1 - ((x.moves.length - 1) % 2) : 0]: x.accept };

function setStatus(t, kind = '') { $('status').textContent = t; $('status').className = 'status ' + kind; }
function drawSteps(i) {
  $('steps').innerHTML = plan.items.map((_, k) => `<i class="${results[k] === 1 ? 'ok' : results[k] === 0 ? 'no' : k === i ? 'now' : ''}"></i>`).join('');
  stepWords($('steps'), results);
  $('s-count').textContent = `Step ${i + 1} of ${plan.items.length}`;
}
async function next() {
  const i = left();
  if (i < 0) { overview(); window.scrollTo({ top: 0 }); return; }
  const step = await load(plan.items[i]);
  if (!step) { record(i, 2); return next(); }
  current = plan.items[i];
  $('overview').hidden = true; $('session').hidden = false;
  $('b-next').hidden = true; $('b-hint').hidden = $('b-answer').hidden = false;
  $('s-title').textContent = step.title; $('s-why').textContent = step.why; $('s-after').innerHTML = $('s-back').textContent = '';
  $('s-prompt').textContent = step.prompt || ''; $('s-prompt').hidden = !step.prompt;
  $('s-text').innerHTML = (step.text || []).map(t => `<p>${esc(t)}</p>`).join('');
  drawSteps(i);
  // The first answer counts, so a wrong move or a hint is saved straight away, even if the page is closed after it.
  const count = ok => {
    if (i in results) return;
    record(i, ok ? 1 : 0); drawSteps(i);
    if (step.save) Promise.resolve(step.save(ok)).catch(() => {});
  };
  ctl = mountPuzzle($('board'), step.pz, {
    ...step.opts, drag: true, onStatus: setStatus,
    onMiss: () => count(false),
    onDone: r => {
      count(r.solved && !r.helped);
      if (ctl && ctl.state.viaAlt) setStatus('That works too!', 'good');
      $('s-after').innerHTML = step.after();
      $('b-hint').hidden = $('b-answer').hidden = true;
      $('b-next').hidden = false; $('b-next').textContent = left() < 0 ? 'Finish →' : 'Next →';
    },
  });
  $('b-hint').onclick = e => { if (secondTap(e)) return; if (ctl.state.done || ctl.state.busy) return; ctl.hint(); count(false); };
  $('b-answer').onclick = e => { if (secondTap(e)) return; if (ctl.state.done || ctl.state.busy) return; count(false); ctl.showAnswer(); };
  window.__training = { i, step, plan, results, ctl, exercisePuzzle, exerciseAlts, LESSONS };
  if (window.innerWidth <= 760) $('board').scrollIntoView({ block: 'start' }); else window.scrollTo({ top: 0 });
}
function record(i, r) {
  results[i] = r;
  saveOrWait('/api/training/step', { today, i, r }).then(showUnsaved);
}
// Says so when the server doesn't have everything yet. What waits is sent when the internet is back (back-online.js).
async function showUnsaved(r) {
  const el = $('unsaved'), some = waitingHere().some(x => x.url !== '/api/quota');
  if (!some && (r || !el.hidden)) { el.hidden = true; return; }
  if (r || !some) return;
  const out = navigator.onLine && await fetch('/api/me', { credentials: 'same-origin' }).then(x => x.status === 401, () => false);
  el.innerHTML = out ? 'You are logged out. <a href="/login?login=1&next=/training">Log in again</a> and today’s results are saved.' : 'Your last results are not saved yet. They are kept on this device and saved when you’re back online.';
  el.hidden = false;
}
addEventListener('cb-all-sent', () => showUnsaved(null));
$('b-next').onclick = e => { if (!secondTap(e)) next(); };
// Left open overnight: the new day has a new one. A session that is under way goes on.
document.addEventListener('visibilitychange', () => { if (!document.hidden && todayKey() !== today && $('session').hidden) location.reload(); });

(async () => {
  try {
    await sendWaitingHere();
    [D] = await Promise.all([api('/api/training?today=' + today), loadRepertoire()]);
    results = D.results || {};
    for (const x of waitingHere()) if (x.url === '/api/training/step' && x.body.today === today && !(x.body.i in results)) results[x.body.i] = x.body.r;
    plan = D.plan || await choose();
    if (!plan.items.length) throw new Error('nothing');
    overview();
  } catch (e) {
    $('overview').innerHTML = '<div>Your practice couldn’t be loaded. Check your connection and open the page again.</div>';
  }
})();
