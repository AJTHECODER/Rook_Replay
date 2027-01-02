// The chess school (/school, called Pawn to Queen on the site): a course for one player, drawn as a map of three lands. Lessons and homework that explain
// why a move is good, a grade for the day, and a test that opens the next land. The rules are in school-core.js; the
// server keeps a player's progress, the browser a visitor's.
import { sendUnsaved } from './unsaved.js';
import { COURSE, KINDS, LANDS, PER_TOPIC, TEST_NEED, TEST_SIZE, WARM_UP, applyEvent, botLock, cleanState, gpa, homeworkDone, landFor, lastDays, letter, newState, percent, placeOf, testLock, topicLock, topicOfExercise } from './school-core.js';
import { SCENES, lockIcon, mapOf, medal, pax, scenery } from './school-art.js';
import { Board } from './school-board.js';
import { drill, esc, fromLesson, fromPuzzle, secondTap, setup, stopDrill } from './school-drill.js';
import { loadBand, pickNear, todayKey } from './minipuzzle.js';
import { BOTS } from './bots.js';
import LESSON_DATA from './lesson-data.json';
import EXERCISES from './school-exercises.json';

const $ = id => document.getElementById(id), main = $('main');
const lessonOf = id => LESSON_DATA.find(l => l.id === id), exerciseOf = id => EXERCISES.find(x => x.id === id);
const lower = s => s[0].toLowerCase() + s.slice(1), plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const sum = m => m.filter(x => x === 1).length;

// ---------------------------------------------------------------- progress
const allFree = !!$('pro-free'); // Pro is free for everyone with an account, for now (src/free-pro.js): nothing here says "Pro" then
const LOCAL = 'cb-school';
let who = { guest: true, pro: false }, S = null, lessons = new Set(), bots = [];
const today = () => todayKey();
const todayMarks = () => (S.days[today()] || [0, 0]);
const localCopy = () => { try { const x = JSON.parse(localStorage.getItem(LOCAL) || 'null'); return x && x.state ? { state: x.state, lessons: Array.isArray(x.lessons) ? x.lessons : [] } : null; } catch (e) { return null; } };
const keepLocal = () => { try { localStorage.setItem(LOCAL, JSON.stringify({ state: S, lessons: [...lessons] })); } catch (e) {} };
async function api(body) {
  const r = await fetch('/api/school', { credentials: 'same-origin', ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Something went wrong.'); e.status = r.status; throw e; }
  return j;
}
function take(j) { who = { guest: false, pro: j.pro }; S = j.state; lessons = new Set(j.lessons); bots = j.bots; }
let queue = [], sending = false; // what the server doesn't have yet
async function start() {
  await sendUnsaved(); // a win against a bot of Pawn to Queen that could not be saved at the time
  try { take(await api()); }
  catch (e) {
    if (e.status !== 401) throw e;
    const x = localCopy(); who = { guest: true, pro: false }; S = x ? cleanState(x.state) : null; lessons = new Set(x ? x.lessons : []);
    return;
  }
  // Someone who tried the school first and then made an account keeps what they did.
  const x = localCopy();
  if (x && (!S || (!Object.keys(S.hw).length && (Object.keys(x.state.hw || {}).length || x.lessons.length)))) take(await api({ today: today(), ev: { kind: 'adopt', ...x } }));
  if (x) localStorage.removeItem(LOCAL);
  // What was done after the login had run out.
  const late = waiting(); if (!late.length) return;
  for (const { ev } of late) if (ev.kind === 'lesson') lessons.add(ev.id); else if (S && ev.kind !== 'start') applyEvent(S, ev, who, today());
  queue = late; send();
}
// Steps that wait in this browser until the player has logged in again. src/pwa-head.html keeps them apart for each player.
const WAITING = 'cb-school-waiting';
function waiting() { try { const l = JSON.parse(localStorage.getItem(WAITING) || '[]'); return Array.isArray(l) ? l.filter(x => x && x.ev) : []; } catch (e) { return []; } }
const wait = list => { try { if (list.length) localStorage.setItem(WAITING, JSON.stringify(list)); else localStorage.removeItem(WAITING); return true; } catch (e) { return false; } };
// Everything the player does goes through here: it changes the page at once and is then saved, in order.
function did(ev) {
  ev = { ...ev, key: Math.random().toString(36).slice(2, 12) };
  if (ev.kind === 'lesson') lessons.add(ev.id);
  else if (ev.kind === 'start') S = newState(landFor(ev.lvl), ev.lvl);
  else { const no = applyEvent(S, ev, who, today()); if (no) { toast(no); return; } }
  if (who.guest) keepLocal(); else { queue.push({ today: today(), ev }); send(); }
}
let loggedOut = false;
async function send() {
  if (loggedOut) { wait(queue); toast(''); return; }
  if (sending) return; sending = true;
  while (queue.length) {
    try { await api(queue[0]); queue.shift(); wait([]); }
    catch (e) {
      if (e.status === 401 && wait(queue)) { loggedOut = true; toast(''); break; }
      if (e.status && e.status < 500) { queue.shift(); wait([]); toast(e.message); continue; } // turned down for good: it isn't tried again on every visit
      toast('Not saved yet. Check your internet connection.'); setTimeout(send, 8000); break;
    }
  }
  sending = false;
}
window.addEventListener('online', send);
window.addEventListener('beforeunload', e => { if (queue.length && !loggedOut) e.preventDefault(); });

// ---------------------------------------------------------------- the way through a land
const topicDone = t => t.lessons.every(l => lessons.has(l)) && (!t.kind || homeworkDone(S, t.key));
const passed = c => !!(S.test[c] || {}).pass;
const botOf = c => BOTS[COURSE[c].bot];
const testName = c => c < LANDS - 1 ? `Test for ${COURSE[c + 1].name}` : 'Final test';
// Every step of a land, in order. stop: its place on the map; lock: null, 'signup' or 'pro'.
function steps(c) {
  const k = COURSE[c], n = k.topics.length;
  return [
    ...k.topics.flatMap((t, i) => {
      const lock = topicLock(who, c, i), all = t.lessons.map((l, j) => ({ to: `lesson-${c + 1}-${i + 1}-${j + 1}`, name: lessonOf(l).title, kind: 'Lesson', done: lessons.has(l), stop: i, lock }));
      if (t.kind) all.push({ to: `homework-${c + 1}-${i + 1}`, name: `Homework: ${lower(t.name)}`, kind: 'Homework', done: homeworkDone(S, t.key), stop: i, lock });
      return all;
    }),
    { to: `game-${c + 1}`, name: `Beat ${botOf(c).name}`, kind: 'Game', done: !!bots[c], stop: n, lock: botLock(who, c) },
    { to: `test-${c + 1}`, name: testName(c), kind: 'Test', done: passed(c), stop: n + 1, lock: testLock(who) },
  ];
}
const nextStep = c => steps(c).find(s => !s.done);
const stateOf = c => { const left = steps(c).some(s => !s.done); return passed(c) ? (left ? 'Passed by test' : 'Finished') : c > S.open ? 'Locked' : c < S.placed ? 'Below your level' : c === S.cur ? 'You are here' : 'Open'; };
const landNo = a => COURSE[a - 1] ? a - 1 : null;

// ---------------------------------------------------------------- pieces of a page
const go = r => { if (location.hash === '#' + r) render(); else location.hash = r; };
let toastTimer; function toast(t) {
  clearTimeout(toastTimer);
  // Logged out: this one stays until they have logged in again.
  if (!t && loggedOut) { $('toast').innerHTML = `You are logged out. <a href="${logIn}" style="color:inherit">Log in again</a> to save what you do here.`; return; }
  $('toast').textContent = t; toastTimer = setTimeout(() => { $('toast').textContent = ''; if (loggedOut) toast(''); }, 4200);
}
const bar = (n, of) => `<div class="bar"><i style="width:${n / of * 100}%"></i></div>`;
const teacher = t => `<div class="teach"><div class="face">${pax()}</div><div><b>Professor Pax</b><br>${t}</div></div>`;
const view = c => `<svg class="sc" viewBox="0 95 1240 470" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${scenery(c, 1240, 690, true)}</svg>`;
const landCard = (c, inside, on = '') => `<div class="card landcard"><div class="view">${view(c)}${on}</div><div class="txt">${inside}</div></div>`;
const BIG_PAX = `<div class="vpax">${pax(1)}</div>`, BIG_LOCK = `<div class="lk">${lockIcon}</div>`;
const head = (back, name, title) => `<div class="head"><button class="link small" data-go="${back}">← ${name}</button><h1>${esc(title)}</h1></div>`;
const cert = c => `<div class="cert">${medal('★')}<p>CheckBlitz training</p><h2>${SCENES[c].name}</h2><p>Test passed with ${S.test[c].score} of ${TEST_SIZE}</p></div>`;
const signUp = '/login?signup=1&amp;next=/school', logIn = '/login?login=1&amp;next=/school';
// The button for what comes next, after something is finished.
function nextButton(c) { const n = nextStep(c); return n && !n.lock ? `<button class="primary" data-go="${n.to}">Next: ${esc(n.name)}</button>` : '<button class="primary" data-go="home">Back to the map</button>'; }

// ---------------------------------------------------------------- pages
const V = {};
const missing = () => '<div class="card"><h1>There is nothing here</h1><button class="primary" data-go="home">Back to the map</button></div>';
V.start = () => `<div class="two"><div><h1>Pawn to Queen</h1><p>Learn chess on your own, one stop at a time.</p>
  <div class="crowd"><div class="big-pax">${pax(1)}</div><p class="bubble">Hello! I’m Professor Pax. I will show you why a move is good, not only that it is good.</p></div>
  <section class="card"><h2>First, let’s find your land</h2><p>Solve 5 puzzles. They get harder when you are right and easier when you are not. There is no clock.</p>
    <div class="row"><button class="primary" data-go="level">Find my land</button><button data-a="zero">I have never played chess</button></div>${who.guest ? `<p class="small muted mt" style="margin-bottom:0">Been here before? <a href="${logIn}">Log in</a> to go on where you stopped.</p>` : ''}</section></div>
  <section class="card"><h2>A day of training</h2>${[['Warm-up', '3 quick puzzles. Skip it if you like.'], ['Lesson and homework', 'Learn one idea, then use it. After every answer you see why the move is good, or what goes wrong.'], ['Report card', 'A grade for the day, and your Chess GPA, up to 4.0.'], ['Test', `Get ${TEST_NEED} of ${TEST_SIZE} right and the next land opens.`]].map(([a, b], i) => `<div class="item flat"><span class="num">${i + 1}</span><span class="t"><b>${a}</b><br><span class="muted">${b}</span></span></div>`).join('')}
  <p class="small muted mt" style="margin-bottom:0">3 lands and ${EXERCISES.length} exercises: ${KINDS.Tactics} tactics, ${KINDS.Openings} openings and ${KINDS.Endgames} endgames. ${allFree ? 'All of it is free with an account.' : 'The level test, all of Beginner and half of Improver are free.'}</p></section></div>`;
V.level = () => boardPage('start', 'Start page', 'Find my land', '<section class="card"><p style="margin:0">One try for each puzzle. If you have no idea, press “I don’t know”.</p></section>');
V.placed = () => {
  const c = S.cur, k = COURSE[c];
  return landCard(c, `<span class="muted">${S.lvl ? `Your puzzle level is about ${S.lvl}` : 'Everybody starts somewhere'}</span><h1>Welcome to ${SCENES[c].name}</h1><p class="mt">${k.about}</p>
  <p>${plural(k.topics.length, 'topic')}, ${plural(k.topics.reduce((n, t) => n + t.lessons.length, 0), 'lesson')} and 30 exercises, then a test${c < LANDS - 1 ? ` that opens ${COURSE[c + 1].name}` : ''}.</p>
  <div class="row"><button class="primary" data-go="home">Go to the map</button>${c ? '<button data-a="lower">Start one land lower</button>' : ''}</div>
  ${c < LANDS - 1 ? '<p class="small muted mt" style="margin-bottom:0">Too easy? You can jump to a higher land any time by passing its test.</p>' : ''}`);
};
const DO = { Lesson: ['Start the lesson', 'Read a little, then try it on the board.'], Homework: ['Do the homework', 'Exercises that explain why each move is good.'], Game: ['Play', 'Win a game against the bot to finish this stop.'], Test: ['Take the test', `${TEST_SIZE} puzzles, one try each. Get ${TEST_NEED} right.`] };
const LOCKED = { signup: ['Make a free account to go on', 'This stop needs a free account, so your progress is safe.'], pro: ['See what Pro gives', 'This stop is part of Pro.'] };
V.home = () => {
  const c = S.cur, k = COURSE[c], all = steps(c), n = nextStep(c), T = todayMarks(), done = T[0] + T[1], days = lastDays(S), lock = n && n.lock, w = S.warm && S.warm.day === today() ? S.warm : null;
  const count = k.topics.length + 2;
  const stops = Array.from({ length: count }, (_, i) => {
    const mine = all.filter(s => s.stop === i), t = k.topics[i];
    return { name: t ? t.name : mine[0].name, done: mine.every(s => s.done), lock: mine[0].lock, gate: i === count - 1, to: t ? `topic-${c + 1}-${i + 1}` : mine[0].to };
  });
  const at = n ? n.stop : count - 1, screen = document.documentElement.clientWidth, M = mapOf(c, count, at, screen), [hx, hy] = M.pt[at], X = v => v / M.W * 100 + '%', Y = v => v / M.H * 100 + '%';
  const free = !allFree && topicLock({ guest: false, pro: false }, c, 0) === 'pro'; // a free account is not enough for this land
  const hello = !n ? 'You did it! This land is finished.' : lock === 'pro' && all[0].lock ? 'This is your land! It is part of Pro. Beginner and the first half of Improver are free.' : lock === 'pro' ? 'You finished the free half. The rest of the path is part of Pro.' : lock ? (free ? 'This is your land! It is part of Pro. A free account opens Beginner and the first half of Improver.' : c ? 'This is your land! Make a free account and we can start.' : 'Good start! Make a free account and we go on from here.')
    : done && !w ? 'Good work today. Your report card is ready.' : done ? 'Nice work. Now let’s learn something new.' : days.length || all.some(s => s.done) ? `Welcome back! Next: ${lower(n.name)}.` : 'Welcome to your training! Let’s start with your first lesson.';
  const bw = M.wide ? 240 : Math.min(220, Math.max(hx, M.W - hx) - 78), right = M.wide ? hx + 340 < M.W : hx < M.W / 2, bx = right ? hx + (M.wide ? 84 : 62) : hx - (M.wide ? 84 : 66) - bw * (M.wide ? M.W / screen : 1), by = hy - (M.wide ? 205 : 112);
  const topicNow = k.topics[n && n.stop < k.topics.length ? n.stop : 1], show = exerciseOf(`${topicNow.kind ? topicNow.key : k.topics[1].key}-1`), grade = letter(done ? percent(T) : days.length ? days[days.length - 1].pct : null);
  return `<div class="land">${M.svg}<div class="ttl"><h1>${SCENES[c].name}</h1><p>${all.filter(s => s.done).length} of ${all.length} steps done</p><div class="row"><button data-go="lands">See all lands</button></div></div>
    <button class="badge" data-go="report"><i>${grade}</i><span><b>${gpa(S) || '–'}</b>Chess GPA</span></button>
    ${stops.map((s, i) => `<button class="stop ${s.done ? 'done' : i === at ? 'now' : s.lock ? 'lock' : ''} ${s.gate ? 'gate' : ''}" data-go="${s.lock && !s.done ? s.lock : s.to}" style="left:${X(M.pt[i][0])};top:${Y(M.pt[i][1])}" aria-label="${esc(s.name)}, ${s.done ? 'finished' : s.lock === 'pro' ? 'part of Pro' : s.lock ? 'needs a free account' : i === at ? 'you are here' : 'open'}">${s.done ? '✓' : s.lock ? lockIcon : s.gate ? '★' : i + 1}<span>${esc(s.name)}</span></button>`).join('')}
    <div class="hero" style="left:${X(hx)};top:${Y(hy - (M.wide ? 40 : 30))}">${pax(1)}</div><p class="bubble" style="left:${X(bx)};top:${Y(by)};width:${bw}px">${esc(hello)}</p></div>
  <section class="quest"><div class="in"><h2>Today’s journey</h2>
    <div class="q"><div><h3>Warm-up</h3><p>${w && w.n >= WARM_UP ? `Done: ${w.right} of ${w.n} right first time.` : `${WARM_UP} quick puzzles.${S.miss.length ? ' Some are ones you missed before.' : ''} You can skip them.`}</p></div><div id="peek" data-fen="${show.fen}"></div><button data-go="warmup">${w && w.n >= WARM_UP ? 'Warm up again' : 'Warm up'}</button></div>
    ${n ? `<div class="q"><div><h3>${esc(n.name)}</h3><p>${lock === 'signup' && !allFree && (free || topicLock({ guest: false, pro: false }, c, n.stop) === 'pro') ? 'This stop is part of Pro. You need a free account first.' : lock ? LOCKED[lock][1] : DO[n.kind][1]}</p></div><div>${pax()}</div><button class="primary" data-go="${lock || n.to}">${lock ? LOCKED[lock][0] : DO[n.kind][0]}</button></div>`
      : `<div class="q"><div><h3>${SCENES[c].name} is finished</h3><p>${c < LANDS - 1 ? 'The next land is open.' : 'You finished the whole map.'}</p></div><div>${pax()}</div>${c < LANDS - 1 ? `<button class="primary" data-a="land" data-c="${c + 1}">Go to ${SCENES[c + 1].name}</button>` : '<button class="primary" data-go="report">See your report card</button>'}</div>`}
    <div class="q"><div><h3>Report card</h3><p>${done ? `Today so far: ${T[0]} of ${done} right first time.` : 'Your grade for today comes after your first exercise.'}</p></div><div>${medal(letter(percent(T)))}</div><button data-go="report">Open it</button></div>
    ${c < LANDS - 1 && !passed(c) ? `<div class="wide row end"><div class="t"><h3>Is this land too easy?</h3>Pass the test and ${SCENES[c + 1].name} opens straight away.</div><button data-go="${testLock(who) || `test-${c + 1}`}">Take the test</button></div>` : ''}</div></section>`;
};
V.lands = () => `${head('home', 'Map', 'All lands')}<p>A locked land opens when you pass its test. Strong players can take the test straight away.</p>
  <div class="stack">${COURSE.map((k, c) => {
    const all = steps(c), lock = c > S.open;
    return landCard(c, `<div class="row end"><div><h2 class="name">${SCENES[c].name}</h2><span class="small ${lock ? 'warn' : passed(c) || c === S.cur ? 'good' : 'muted'}">${stateOf(c)}</span> ${who.pro || allFree ? '' : `<span class="small muted">· ${['Free', 'First half free, the rest is Pro', 'Pro'][c]}</span>`}</div>${lock ? `<button class="primary" data-go="${testLock(who) || 'test-' + c}">Take the test to open it</button>` : `<button class="${c === S.cur ? 'primary' : ''}" data-a="land" data-c="${c}">${c === S.cur ? 'Go on' : 'Open this land'}</button>`}</div>
    <p class="mt" style="margin-bottom:8px">${k.about}</p><p class="small muted" style="margin-bottom:${lock ? 0 : 12}px">${k.topics.map(t => t.name).join(' · ')}</p>${lock ? '' : bar(all.filter(s => s.done).length, all.length)}`, lock ? BIG_LOCK : '');
  }).join('')}</div>`;
const twoLines = list => `<div class="mt">${list.map(([a, b]) => `<div class="item"><span class="t"><b>${a}</b><br><span class="muted">${b}</span></span></div>`).join('')}</div>`;
V.pro = () => who.pro ? V.home() : landCard(2, `<h1>This part is in CheckBlitz Pro</h1>${twoLines([['Free for everyone', 'The level test, all of Beginner, the first half of Improver, the tests and your report card.'], ['With Pro', 'The second half of Improver and all of Advanced.']])}<div class="row mt"><a class="btn primary" href="/pro">See what Pro gives</a><button data-go="home">Back to the map</button></div>`, BIG_PAX);
V.signup = () => landCard(S.cur, `<h1>Go on with a free account</h1><p class="mt">Your progress moves with you, and you can go on from any phone or computer.</p>${twoLines([['Free', allFree ? 'All three lands, the tests and your report card.' : 'All of Beginner, the first half of Improver, the tests and your report card.']])}<div class="row mt"><a class="btn primary" href="${signUp}">Sign up free</a><a class="btn" href="${logIn}">Log in</a><button class="link" data-go="home">Back to the map</button></div>`, BIG_PAX);
const locked = c => landCard(c, `<h1>${SCENES[c].name} is locked</h1><p>Pass its test to open it: ${TEST_SIZE} puzzles, ${TEST_NEED} right. You don’t have to finish the land before it.</p><div class="row"><button class="primary" data-go="${testLock(who) || 'test-' + c}">Take the test</button><button data-go="lands">All lands</button></div>`, BIG_LOCK);
// Shows `page` only when that topic is open to this player.
const inside = (a, b, page) => { const c = landNo(a), t = c != null && COURSE[c].topics[b - 1]; if (!t) return missing(); if (c > S.open) return locked(c); const lock = topicLock(who, c, b - 1); return lock ? V[lock]() : page(c, t); };
V.topic = (a, b) => inside(a, b, (c, t) => {
  const list = steps(c).filter(s => s.stop === b - 1), first = list.find(s => !s.done), h = S.hw[t.key] || [], n = h.filter(x => x != null).length;
  const about = (s, i) => s.kind === 'Homework' ? (n ? `${sum(h)} of ${n} right first time${n < PER_TOPIC ? `, ${PER_TOPIC - n} to go` : ''}` : `${PER_TOPIC} exercises. Each one explains why the move is good.`) : lessonOf(t.lessons[i]).text[0].split(/(?<=[.!?]) /)[0];
  return head('home', 'Map', t.name) + landCard(c, list.map((s, i) => `<div class="item"><span class="num ${s.done ? 'ok' : ''}">${s.done ? '✓' : i + 1}</span><span class="t"><b>${esc(s.name)}</b><br><span class="small muted">${esc(about(s, i))}</span></span><button class="${s === first ? 'primary' : ''}" data-go="${s.to}">${s.done ? 'Do it again' : s.kind === 'Homework' && n ? 'Go on' : 'Start'}</button></div>`).join(''), BIG_PAX);
});
const topicOfMiss = id => { const [c, t] = placeOf(topicOfExercise(id).key); return COURSE[c].topics[t].name; };
V.report = () => {
  const T = todayMarks(), done = T[0] + T[1], g = letter(percent(T)), days = lastDays(S), best = COURSE.map((_, c) => c).filter(passed).pop(), month = today().slice(0, 7), schoolDays = Object.keys(S.days).filter(d => d.startsWith(month)).length;
  const kinds = Object.keys(KINDS).map(k => { const m = COURSE.flatMap(l => l.topics).filter(t => t.kind === k).flatMap(t => S.hw[t.key] || []).filter(x => x != null); return [k, m.length, m.length ? Math.round(sum(m) / m.length * 100) : null]; });
  const total = kinds.reduce((n, k) => n + k[1], 0);
  return `${head('home', 'Map', 'Report card')}
  <div class="stack"><section class="card grades"><div>${medal(g)}<div><span class="muted">Today</span><span>${done ? `${T[0]} of ${done} right first time` : 'No exercises yet today'}</span></div></div><div><div><span class="muted">Chess GPA</span><b class="big">${gpa(S) || '–'}</b><span>out of 4.0, from your last 10 training days</span></div></div><div><div><span class="muted">Training days this month</span><b class="big">${schoolDays}</b><span>A day off never takes anything away</span></div></div></section>
  ${teacher(!days.length ? 'Your first grade comes after your first exercise.' : !done ? 'Do one exercise and I will grade your day.' : g === 'A' ? 'Excellent. You looked before you moved.' : g === 'B' ? 'Good work.' + (S.miss.length ? ' The ones you missed will be in your next warm-up.' : '') : 'A hard day teaches the most.' + (S.miss.length ? ' We will go over the missed ones in your next warm-up.' : ''))}
  <div class="two even"><div class="stack"><section class="card"><h2>Progress and accuracy</h2><p class="small muted">${total} of ${EXERCISES.length} exercises done. Accuracy is how many you got right first time.</p>${kinds.map(([k, n, a]) => `<div style="padding:8px 0"><div class="row end"><b>${k}</b><span>${a == null ? '<span class="muted">Not started</span>' : `<b>${a}%</b> right`}</span></div>${bar(n, KINDS[k])}<span class="small muted">${n} of ${KINDS[k]} done</span></div>`).join('')}</section>
    <section class="card"><h2>To look at again</h2>${S.miss.length ? `<p>${[...new Set(S.miss.map(topicOfMiss))].join(', ')}</p><button data-go="warmup">Try them again</button>` : `<p style="margin:0">${total ? 'Nothing. You have repeated everything you missed.' : 'Exercises you miss will wait for you here.'}</p>`}${who.guest ? '' : '<p class="small mt" style="margin-bottom:0">Puzzles and mistakes from outside this map are in <a href="/training">Today’s practice</a>.</p>'}</section></div>
  <div class="stack"><section class="card"><h2>Your last training days</h2>${days.length ? `<div class="dayz">${days.map(d => `<div><b>${letter(d.pct)}</b><i style="height:${d.pct * .9}px"></i><span class="small muted">${d.day === today() ? 'Today' : +d.day.slice(8) + '/' + +d.day.slice(5, 7)}</span></div>`).join('')}</div>` : '<p class="muted">Nothing yet.</p>'}<p class="small muted mt" style="margin-bottom:0">Right first time counts 1. Solved with help counts a half. A is 90% or more, B 75%, C 60%, and D below that.</p></section>
    ${best != null ? cert(best) : '<section class="card"><h2>Your certificate goes here</h2><p style="margin:0">Pass your first test to get one.</p></section>'}</div></div></div>`;
};
V.game = a => {
  const c = landNo(a); if (c == null) return missing(); if (c > S.open) return locked(c);
  const lock = botLock(who, c); if (lock) return V[lock]();
  const b = botOf(c);
  return head('home', 'Map', `Beat ${b.name}`) + landCard(c, `<div class="item flat"><span class="bot">${b.icon}</span><span class="t"><b>${b.name}</b><br><span class="muted">Plays at about ${b.elo}. ${esc(b.desc)}</span></span></div>
    <p class="mt">${bots[c] ? `You beat ${b.name}. You can play again any time.` : 'Win one game to finish this stop. Taking moves back is fine, but hints are not. There is no clock.'}</p><div class="row"><a class="btn primary" href="/board?school=${c + 1}">${bots[c] ? 'Play again' : 'Play'}</a>${bots[c] ? nextButton(c) : ''}</div>`, BIG_PAX);
};
const boardPage = (back, name, title, extra = '', cls = '') => `${head(back, name, title)}<div class="play ${cls}"><div><div class="status" id="st" role="status" aria-live="polite"></div><div id="board"></div></div><div class="stack"><section class="card"><div id="prog"></div><div id="say" role="status" aria-live="polite"></div><div class="row mt" id="btns"></div></section>${extra}</div></div>`;
V.lesson = (a, b, n) => inside(a, b, (c, t) => { const l = lessonOf(t.lessons[n - 1]); return l ? boardPage(`topic-${a}-${b}`, t.name, l.title, `<section class="card reading"><h2>Read this first</h2>${l.text.map(p => `<p>${esc(p)}</p>`).join('')}</section>`, a + b + n === 3 ? 'read-first' : '') : missing(); });
V.homework = (a, b) => inside(a, b, (c, t) => t.kind ? boardPage(`topic-${a}-${b}`, t.name, `Homework: ${lower(t.name)}`) : missing());
V.warmup = () => boardPage('home', 'Map', 'Warm-up');
V.test = a => {
  const c = landNo(a); if (c == null) return missing(); if (testLock(who)) return V.signup();
  return boardPage(c === S.cur ? 'home' : 'lands', c === S.cur ? 'Map' : 'All lands', testName(c), `<section class="card"><h2>The rules</h2><p style="margin:0">${TEST_SIZE} puzzles, one try each and no hints. Get ${TEST_NEED} right to pass. If you don’t pass, you can try again with other puzzles.${!who.pro && c < LANDS - 1 ? ` The test is free. ${c ? 'Advanced is part of Pro.' : 'The first half of Improver is free too.'}` : ''}</p></section>`);
};

// ---------------------------------------------------------------- what happens on the board
const shuffled = list => list.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
const SHORT = p => p.moves.length >= 2 && p.moves.length <= 8;
const seen = new Set(); // puzzles shown since the page was opened
async function themed(theme, rating) {
  for (const d of [0, 100, -100, 200, -200]) {
    const p = shuffled((await loadBand(rating + d)).filter(x => x.themes.includes(theme) && SHORT(x) && !seen.has(x.id)))[0];
    if (p) { seen.add(p.id); return fromPuzzle(p); }
  }
  return null;
}
const say = html => { $('say').innerHTML = html; }, finish = html => { $('btns').innerHTML = html; };
const run = {
  lesson(a, b, n) {
    const c = a - 1, l = lessonOf(COURSE[c].topics[b - 1].lessons[n - 1]);
    // An exercise that is also homework is left for the homework.
    const own = l.exercises.filter(x => !EXERCISES.some(e => e.fen.split(' ')[0] === x.fen.split(' ')[0])), items = (own.length ? own : l.exercises).map(fromLesson);
    return drill({ items, word: 'Exercise', onDone: () => did({ kind: 'lesson', id: l.id }), onEnd(marks, status) {
      status('Lesson finished', 'good');
      say(`<h2>You know ${esc(l.title.replace(/^The /, 'the '))}</h2><p style="margin:0">${COURSE[c].topics[b - 1].kind ? 'The homework will check if it stuck.' : 'On to the next one.'}</p>`);
      finish(nextButton(c) + `<button data-go="topic-${a}-${b}">Back to the topic</button>`);
    } });
  },
  homework(a, b) {
    const c = a - 1, t = COURSE[c].topics[b - 1], items = Array.from({ length: PER_TOPIC }, (_, i) => exerciseOf(`${t.key}-${i + 1}`)), before = S.hw[t.key], gap = before ? before.findIndex(x => x == null) : 0;
    return drill({ items, word: 'Exercise', from: Math.max(0, gap), had: gap > 0 ? before : [], onMark: (it, ok) => did({ kind: 'mark', id: it.id, ok }), onEnd(marks, status) {
      const m = S.hw[t.key], n = sum(m); status('Homework checked', 'good');
      say(`<h2>${n} of ${PER_TOPIC} right first time</h2>${teacher(n === PER_TOPIC ? 'You found the idea yourself every time. Ready for the next step?' : 'You solved some with help, and that is how you learn. They will come back in a warm-up.')}<div class="item mt"><span class="t">Your grade today</span><b class="gr">${letter(percent(todayMarks()))}</b></div>`);
      finish(nextButton(c) + '<button data-go="report">Report card</button>');
    } });
  },
  warmup() {
    const w = S.warm && S.warm.day === today() && S.warm.n < WARM_UP ? S.warm.n : 0; // started before the page was opened again: go on from there
    const again = S.miss.slice(0, WARM_UP).map(exerciseOf).filter(Boolean), level = (S.lvl || [600, 1000, 1500][S.cur]) - 100;
    const pick = n => again[n - w] || themed(['hangingPiece', 'mateIn1', 'fork'][n], Math.max(500, Math.min(level, 1500)));
    return drill({ count: WARM_UP, from: w, had: w ? S.warm.marks : [], pick, onMark: (it, ok) => did({ kind: 'warm', ok, ...(it.id ? { id: it.id } : {}) }), onEnd(marks, status) {
      status('Warm-up finished', 'good'); say(`<h2>${S.warm.right} of ${WARM_UP} right first time</h2>${teacher('You are warm. Now let’s learn something new.')}`); finish(nextButton(S.cur) + '<button data-go="home">Map</button>');
    } });
  },
  test(a) {
    const c = a - 1, T = COURSE[c].test, up = c + 1, wasOpen = S.open >= up;
    return drill({ count: TEST_SIZE, strict: true, pick: n => themed(T[n][0], T[n][1]), onDone: marks => did({ kind: 'test', land: c, marks: [...marks] }), onEnd(marks, status) {
      const n = sum(marks), ok = n >= TEST_NEED;
      status(ok ? 'You passed' : 'Not this time', ok ? 'good' : 'bad');
      if (ok) {
        say(`${cert(c)}<p class="mt" style="margin-bottom:0">${up < LANDS ? `${SCENES[up].name} is ${wasOpen ? 'open' : 'open now'}.` : 'That was the last test. You finished the whole map.'}</p>`);
        finish(up < LANDS ? `<button class="primary" data-a="land" data-c="${up}">Go to ${SCENES[up].name}</button><button data-go="report">Report card</button>` : '<button class="primary" data-go="report">Report card</button>');
      } else {
        const weak = [...new Set(marks.map((x, i) => x ? null : T[i][2]).filter(Boolean))].map(k => placeOf(k)), names = weak.map(([l, t]) => COURSE[l].topics[t].name), can = weak.find(([l, t]) => l <= S.open && !topicLock(who, l, t)), study = can && `topic-${can[0] + 1}-${can[1] + 1}`;
        say(`<h2>${n} of ${TEST_SIZE} right</h2><p>You need ${TEST_NEED}. Look at these topics again:</p><p style="margin:0"><b>${names.join(', ')}</b></p>`);
        finish(`<button class="primary" data-a="again">Try again with other puzzles</button><button data-go="${study || 'home'}">${study ? 'Study: ' + COURSE[can[0]].topics[can[1]].name : 'Back to the map'}</button>`);
      }
    } });
  },
  level() { // each answer moves the guess, by less and less
    const D = [300, 250, 200, 150, 100], guess = m => m.reduce((g, x, i) => g + (x ? D[i] : -D[i]), 800);
    return drill({ count: TEST_SIZE, strict: true, async pick(n, marks) { const p = await pickNear(Math.max(400, guess(marks.slice(0, n))), seen); if (!p) return null; seen.add(p.id); return fromPuzzle(p); },
      onDone(marks) { did({ kind: 'start', lvl: Math.max(400, guess(marks)) }); }, onEnd() { go('placed'); } });
  },
};

// ---------------------------------------------------------------- the page itself
let ctl = null;
const A = {
  zero() { did({ kind: 'start', lvl: null }); go('placed'); },
  lower() { did({ kind: 'lower' }); render(); },
  land(d) { did({ kind: 'go', land: +d.c }); go('home'); },
  again: () => render(),
};
const first = ['start', 'level'];
function render() {
  stopDrill(); ctl = null;
  let [name, ...a] = (location.hash.slice(1) || 'home').split('-'); a = a.map(Number);
  if (!Object.prototype.hasOwnProperty.call(V, name)) name = 'home';
  if (!S && !first.includes(name)) name = 'start'; // nobody can skip choosing a land
  if (S && first.includes(name)) name = 'home';
  main.innerHTML = V[name](...a);
  main.className = main.querySelector('.land') ? 'onmap' : 'wrap';
  const peek = $('peek'); if (peek) { const pos = setup(peek.dataset.fen); Board(peek).set(pos, pos.turn === 'black'); }
  if (run[name] && $('board')) ctl = run[name](...a);
  window.__school = { get state() { return S; }, get who() { return who; }, get lessons() { return [...lessons]; }, get ctl() { return ctl; }, get saving() { return queue.length > 0; }, EXERCISES, COURSE };
  window.scrollTo(0, 0);
  // The way through a land starts at the bottom of a long picture: on a phone, go to where the player is.
  const at = main.querySelector('.land .stop.now'), y = at ? at.getBoundingClientRect() : null;
  if (y && innerWidth <= 760 && y.bottom > innerHeight - 40) window.scrollTo(0, y.top - innerHeight * .55);
}
$('school').addEventListener('click', e => {
  if (secondTap(e)) return; // asked for every tap: a move on the board in between means that the next button is meant
  const b = e.target.closest('[data-a],[data-go]'); if (!b) return;
  if (b.dataset.go) return go(b.dataset.go);
  if (ctl && ctl[b.dataset.a]) ctl[b.dataset.a](); else if (A[b.dataset.a]) A[b.dataset.a](b.dataset);
});
let width = innerWidth;
window.addEventListener('resize', () => { if (innerWidth === width || main.className !== 'onmap') return; width = innerWidth; const y = scrollY; render(); window.scrollTo(0, y); });
window.addEventListener('hashchange', render);
window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); }); // back from a game: the win may count now
start().then(render, e => { main.innerHTML = `<div class="card"><h1>Pawn to Queen</h1><p>Your map is not loading. ${e.status ? 'Nothing is lost. Please try again in a few minutes.' : 'Check your internet connection and open the page again.'}</p></div>`; });
