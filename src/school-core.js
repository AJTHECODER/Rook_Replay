// The chess school (/school): the course, what each player may open, and how progress changes. Used by the page and
// by the server, so a visitor's progress (kept in the browser) and a player's (kept in the database) follow the same rules.
//
// Three lands with 7, 6 and 6 topics. A topic has lessons (ids from lesson-data.json) and, except the first one,
// 5 homework exercises (`<topic>-1` to `<topic>-5` in school-exercises.json): 50 tactics, 20 openings, 20 endgames.
export const KINDS = { Tactics: 50, Openings: 20, Endgames: 20 };
const T = 'Tactics', O = 'Openings', E = 'Endgames';
const topic = (key, name, kind, lessons) => ({ key, name, kind, lessons });
export const COURSE = [
  { name: 'Beginner', about: 'How every piece moves, simple checkmates and a safe start.', from: 0, bot: 'rio',
    test: [['hangingPiece', 600, 'free-pieces'], ['mateIn1', 500, 'mate-in-one'], ['hangingPiece', 700, 'free-pieces'], ['mateIn1', 700, 'mate-in-one'], ['backRankMate', 700, 'see-the-danger']],
    topics: [
      topic('pieces', 'How the pieces move', null, ['board-king', 'rook', 'bishop', 'queen', 'knight', 'pawn']),
      topic('free-pieces', 'Free pieces', T, ['hanging']),
      topic('mate-in-one', 'Checkmate in one', T, ['mate-stalemate', 'ladder']),
      topic('see-the-danger', 'See the danger', T, ['check']),
      topic('take-the-middle', 'Take the middle', O, ['opening-center', 'opening-develop']),
      topic('a-safe-king', 'A safe king', O, ['castling', 'opening-castle']),
      topic('king-and-pawn', 'King and pawn', E, ['promotion', 'en-passant'])] },
  { name: 'Improver', about: 'Win pieces with simple tricks, and stop the traps other players set.', from: 800, bot: 'sam',
    test: [['fork', 1000, 'forks'], ['pin', 1000, 'pins-and-skewers'], ['backRankMate', 1100, 'quick-mates'], ['discoveredAttack', 1100, 'hidden-attacks'], ['mateIn2', 1200, 'quick-mates']],
    topics: [
      topic('forks', 'Forks', T, ['fork']),
      topic('pins-and-skewers', 'Pins and skewers', T, ['pin', 'skewer']),
      topic('stop-the-early-traps', 'Stop the early traps', O, ['scholars', 'f7']),
      topic('quick-mates', 'Quick mates', T, ['back-rank']),
      topic('hidden-attacks', 'Hidden attacks', T, ['discovered', 'double-check']),
      topic('whose-move-is-it', 'Whose move is it?', E, ['zugzwang'])] },
  { name: 'Advanced', about: 'Sacrifices, surprise moves and the endgames that decide close games.', from: 1300, bot: 'fio',
    test: [['deflection', 1400, 'pull-a-defender-away'], ['mateIn2', 1500, 'famous-mates'], ['discoveredAttack', 1500, 'surprise-moves'], ['fork', 1600, 'surprise-moves'], ['mateIn2', 1700, 'famous-mates']],
    topics: [
      topic('pull-a-defender-away', 'Pull a defender away', T, ['deflection', 'remove-defender']),
      topic('surprise-moves', 'Surprise moves', T, ['zwischenzug', 'overload']),
      topic('famous-mates', 'Famous mates', T, ['smothered', 'boden', 'greco']),
      topic('opening-traps', 'Opening traps', O, ['legal', 'blackburne']),
      topic('rook-endgames', 'Rook endgames', E, []),
      topic('pawn-breakthroughs', 'Pawn breakthroughs', E, [])] },
];
export const LANDS = COURSE.length, PER_TOPIC = 5, TEST_SIZE = 5, TEST_NEED = 4, WARM_UP = 3;
const KEEP_DAYS = 60;

// Where a topic is: [land, index], or null.
export const placeOf = key => { for (let c = 0; c < LANDS; c++) { const t = COURSE[c].topics.findIndex(x => x.key === key); if (t >= 0) return [c, t]; } return null; };
export const placeOfLesson = id => { for (let c = 0; c < LANDS; c++) { const t = COURSE[c].topics.findIndex(x => x.lessons.includes(id)); if (t >= 0) return [c, t]; } return null; };
export const topicOfExercise = id => { const m = /^([a-z-]+)-([1-5])$/.exec(id || ''), p = m && placeOf(m[1]); return p && COURSE[p[0]].topics[p[1]].kind ? { key: m[1], n: +m[2] - 1 } : null; };

// ---------------------------------------------------------------- who may open what
// who: { guest, pro }. Without an account: the level test and the first two topics. With a free account: all of
// Beginner and the first half of Improver. Pro: everything. Tests need no Pro.
// Returns null when it is open, 'signup' or 'pro' when it is not.
export function topicLock(who, c, t) {
  if (who.guest) return c === 0 && t < 2 ? null : 'signup';
  return who.pro || c === 0 || (c === 1 && t < 3) ? null : 'pro';
}
export const botLock = (who, c) => who.guest ? 'signup' : who.pro || c === 0 ? null : 'pro';
export const testLock = who => who.guest ? 'signup' : null;

// ---------------------------------------------------------------- progress
// open: the highest open land; cur: the land shown; placed: where the player started; lvl: the level the first test
// found; hw[topic]: one mark per exercise (1 = right first time, 0 = with help, null = not done); test[land];
// miss: exercises to repeat; days[day]: [right first time, with help]; warm: today's warm-up; key: the last thing that was counted (applyEvent).
export const newState = (land = 0, lvl = null) => ({ open: land, cur: land, placed: land, lvl, hw: {}, test: {}, miss: [], days: {}, warm: null });
// The land for a puzzle level (null: has never played).
export const landFor = lvl => COURSE.filter(k => (lvl || 0) >= k.from).length - 1;
const int = (v, lo, hi, or) => Number.isInteger(v) && v >= lo && v <= hi ? v : or;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
// Progress that comes from outside (the browser of a visitor who signs up), with anything odd left out.
export function cleanState(x) {
  if (!x || typeof x !== 'object') return null;
  const land = int(x.open, 0, LANDS - 1, 0), S = newState(land, int(x.lvl, 100, 3000, null)), obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  S.cur = int(x.cur, 0, land, land); S.placed = int(x.placed, 0, land, land);
  for (const c of COURSE) for (const t of c.topics) { const m = obj(x.hw)[t.key]; if (t.kind && Array.isArray(m)) S.hw[t.key] = Array.from({ length: PER_TOPIC }, (_, i) => int(m[i], 0, 1, null)); }
  S.miss = (Array.isArray(x.miss) ? x.miss : []).filter(id => typeof id === 'string' && topicOfExercise(id)).slice(0, 90);
  for (const d of Object.keys(obj(x.days)).filter(d => DAY.test(d)).sort().slice(-KEEP_DAYS)) { const m = x.days[d]; if (Array.isArray(m)) S.days[d] = [int(m[0], 0, 999, 0), int(m[1], 0, 999, 0)]; }
  const w = obj(x.warm); // today's warm-up
  if (DAY.test(w.day) && int(w.n, 1, WARM_UP, 0)) S.warm = { day: w.day, n: w.n, right: int(w.right, 0, w.n, 0), marks: (Array.isArray(w.marks) ? w.marks : []).slice(0, w.n).map(m => (m === 1 ? 1 : 0)) };
  return S;
}
function mark(S, today, ok) {
  const d = S.days[today] || (S.days[today] = [0, 0]); d[ok ? 0 : 1]++;
  for (const old of Object.keys(S.days).sort().slice(0, -KEEP_DAYS)) delete S.days[old];
}
// ev.key: a different one for each thing. The same one again is the same thing, sent again because the answer to it got
// lost on the way: it must not count twice.
// Changes S for one thing the player did. Returns a message when it isn't allowed, otherwise null.
//   { kind: 'go', land }              show another open land
//   { kind: 'lower' }                 start one land lower than the level test said
//   { kind: 'mark', id, ok }          a homework exercise is finished
//   { kind: 'warm', id?, ok }         a warm-up exercise is finished (id: one of the school's own)
//   { kind: 'test', land, marks }     a land's test is finished
export function applyEvent(S, ev, who, today) {
  const ok = ev.ok ? 1 : 0;
  if (typeof ev.key === 'string' && ev.key) { if (S.key === ev.key) return null; S.key = ev.key.slice(0, 20); }
  if (ev.kind === 'go') {
    if (int(ev.land, 0, S.open, null) === null) return 'That land is not open yet.';
    S.cur = ev.land;
  } else if (ev.kind === 'lower') {
    if (!S.cur) return 'This is the first land.';
    S.cur--; S.placed = Math.min(S.placed, S.cur);
  } else if (ev.kind === 'mark') {
    const x = topicOfExercise(ev.id); if (!x) return 'Unknown exercise.';
    const [c, t] = placeOf(x.key);
    if (c > S.open) return 'That land is not open yet.';
    if (topicLock(who, c, t)) return 'That topic is not open.';
    (S.hw[x.key] || (S.hw[x.key] = Array(PER_TOPIC).fill(null)))[x.n] = ok;
    S.miss = S.miss.filter(id => id !== ev.id); if (!ok) S.miss.push(ev.id);
    mark(S, today, ok);
  } else if (ev.kind === 'warm') {
    if (!S.warm || S.warm.day !== today || S.warm.n >= WARM_UP) S.warm = { day: today, n: 0, right: 0, marks: [] };
    S.warm.n++; S.warm.right += ok; if (S.warm.marks) S.warm.marks.push(ok);
    if (ok && ev.id) S.miss = S.miss.filter(id => id !== ev.id);
    mark(S, today, ok);
  } else if (ev.kind === 'test') {
    if (testLock(who)) return 'Log in to take the test.';
    if (int(ev.land, 0, LANDS - 1, null) === null || !Array.isArray(ev.marks) || ev.marks.length !== TEST_SIZE) return 'Unknown test.';
    const score = ev.marks.filter(x => x === 1).length, before = S.test[ev.land] || { score: 0, pass: 0, tries: 0 };
    S.test[ev.land] = { score: Math.max(score, before.score), pass: before.pass || score >= TEST_NEED ? 1 : 0, tries: before.tries + 1 };
    if (score >= TEST_NEED) S.open = Math.max(S.open, Math.min(LANDS - 1, ev.land + 1));
  } else return 'Unknown step.';
  return null;
}

// ---------------------------------------------------------------- grades
// Right first time counts 1, solved with help counts a half. The Chess GPA is the average of the last 10 school days.
const LETTERS = [[90, 'A', 4], [75, 'B', 3], [60, 'C', 2], [0, 'D', 1]];
export const percent = ([right, helped]) => right + helped ? Math.round((right + helped / 2) / (right + helped) * 100) : null;
export const letter = p => p == null ? '–' : LETTERS.find(x => p >= x[0])[1];
export const lastDays = (S, n = 10) => Object.keys(S.days).sort().slice(-n).map(day => ({ day, pct: percent(S.days[day]) })).filter(d => d.pct != null);
export function gpa(S) {
  const d = lastDays(S);
  return d.length ? (d.reduce((sum, x) => sum + LETTERS.find(l => x.pct >= l[0])[2], 0) / d.length).toFixed(1) : null;
}
export const homeworkDone = (S, key) => { const m = S.hw[key]; return !!m && m.every(x => x != null); };
