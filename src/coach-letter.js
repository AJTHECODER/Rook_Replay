// The coach's Sunday letter (/report): turns the facts that src/letter-server.js counted into a letter in the voice of the player's
// own coach. A sentence with a fact in it is the same for every coach and is only written when the number is there. What differs from
// coach to coach (VOICES) says nothing about the player's week. tools/build.mjs puts this into the page.
import { DEFAULT_COACH, coachSvg, waitingCoach } from './coach-avatar.js';
import { whatToWorkOn } from './lost-games.js';
import { STEPS } from './next-steps.js';

const BIG = 10; // a rating that moved less than this is not worth a sentence
const FEW = 10; // puzzles in each week before the share that was solved says anything
const POINTS = 5; // ... and how many percent more it has to be
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const some = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const list = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
const DAY = 86400000, date = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

// open: a normal week. quiet: nothing saved. done, some, none: how the last goal went. bye: above the name.
export const VOICES = {
  friendly: { open: 'I sat down with your week, and here is what I saw.', quiet: 'That’s fine. Everyone needs a break now and then, and the board will wait for you.',
    done: 'Well done, I’m proud of you!', some: 'That’s a good start.', none: 'No problem, some weeks are full.', bye: 'See you at the board,' },
  strict: { open: 'I have looked at your week. Here are the facts.', quiet: 'Rest is part of training. Now come back to the board.',
    done: 'Good. That is how it is done.', some: 'A start. Now finish what you begin.', none: 'It happens. We go on.', bye: 'Until next Sunday,' },
  funny: { open: 'I put on my reading glasses and studied your week. Very serious business.', quiet: 'The pieces send their regards. The knights are getting a little jumpy.',
    done: 'Somebody call the newspapers!', some: 'Halfway heroes are still heroes.', none: 'We shall never speak of it again.', bye: 'Yours, until the last pawn,' },
  calm: { open: 'Take a quiet moment. This was your week.', quiet: 'A pause is good too. There is no hurry.',
    done: 'Very nicely done.', some: 'Step by step.', none: 'Let it go. A new week begins.', bye: 'With a calm mind,' },
  hype: { open: 'Letter time! Let’s look at your week!', quiet: 'Batteries recharged? The board is ready when you are!',
    done: 'YES! That’s what I’m talking about!', some: 'You’re on the way, keep it rolling!', none: 'New week, new chance!', bye: 'Let’s go!' },
};

const bot = elo => elo >= 3200 ? 'Stockfish at full strength' : `the ${elo} bot`;
const pct = p => Math.round(100 * p.ok / p.n);

// Up to three things that got better, the ones that say the most first.
export function better(d) {
  const out = [], b = d.before;
  if (d.rating && d.rating.from !== null && d.rating.to - d.rating.from >= BIG) out.push(`Your rating against the bots went up from <b>${d.rating.from}</b> to <b>${d.rating.to}</b>.`);
  if (d.beat) out.push(d.beat.first ? `You won your first rated game, against ${bot(d.beat.bot)}.` : `You beat <b>${bot(d.beat.bot)}</b>, the strongest one you have beaten in a rated game so far.`);
  if (d.puzzleRating && d.puzzleRating.from !== null && d.puzzleRating.to - d.puzzleRating.from >= BIG) out.push(`Your puzzle rating went up from <b>${d.puzzleRating.from}</b> to <b>${d.puzzleRating.to}</b>.`);
  if (b && b.puzzles.n >= FEW && d.puzzles.n >= FEW && pct(d.puzzles) - pct(b.puzzles) >= POINTS) out.push(`You solved <b>${pct(d.puzzles)}%</b> of your puzzles. The week before, it was ${pct(b.puzzles)}%.`);
  if (d.lessons) out.push(d.lesson ? `You finished the lesson “${esc(d.lesson)}”.` : `You finished <b>${d.lessons} lessons</b>.`);
  if (d.mates) out.push(`You learned <b>${some(d.mates, 'checkmate pattern')}</b>.`);
  if (b && b.days && d.days > b.days) out.push(`You were here on <b>${d.days} days</b> for a game or a puzzle. The week before, it was ${b.days}.`);
  return out.slice(0, 3);
}
function week(d) {
  const { n, w, d: draws, l } = d.games, did = [];
  if (n) did.push(`played ${some(n, 'game')} (${list([w && some(w, 'win'), draws && some(draws, 'draw'), l && some(l, 'loss', 'losses')].filter(Boolean))})`);
  if (d.puzzles.n) did.push(`solved ${d.puzzles.ok} of ${some(d.puzzles.n, 'puzzle')}`);
  if (d.daily) did.push(d.daily === 1 ? 'did a daily puzzle' : `did ${d.daily} daily puzzles`);
  if (d.reviews) did.push(`reviewed ${some(d.reviews, 'game')}`);
  return did.length ? `This week you ${list(did)}.` : '';
}

// ------------------------------------------------------------ the goal
const GOALS = {
  theme: { what: g => `solve ${g.need} new puzzles on “${esc(g.name)}”`, did: n => `${some(n, 'puzzle')} solved`, go: g => ['/puzzles?mode=themes&theme=' + g.theme, 'Start the puzzles'] },
  puzzles: { what: g => `solve ${g.need} new puzzles`, did: n => `${some(n, 'puzzle')} solved`, go: () => ['/puzzles', 'Start the puzzles'] },
  review: { what: () => 'review one of your games', did: n => `${some(n, 'game')} reviewed`, go: () => ['/stats', 'Pick a game'] },
  lesson: { what: () => 'finish one lesson', did: n => `${some(n, 'lesson')} finished`, go: () => ['/lessons', 'Open the lessons'] },
  clock: { what: g => `play ${g.need} games on a clock that adds seconds for each move, such as 5+3`, did: n => `${some(n, 'game')} played`, go: () => ['/board', 'Play a game'] },
  games: { what: g => `play ${g.need} games`, did: n => `${some(n, 'game')} played`, go: () => ['/board', 'Play a game'] },
  back: { what: () => 'play one game, of any kind', did: n => `${some(n, 'game')} played`, go: () => ['/board', 'Play a game'] },
};
function because(g) {
  if (g.kept) return 'It is the goal from my last letter, and what you have done for it still counts.';
  if (g.because) return `In ${g.because.n} of your last ${g.because.lost} lost games, ${STEPS[g.because.why].what(g.because)}`;
  if (g.id === 'review') return `You played ${some(g.games, 'game')} this week and didn’t review ${g.games === 1 ? 'it' : 'any'}. A review shows you where a game turned.`;
  if (g.id === 'theme') return `So far you have solved ${g.pct}% of those, against ${g.overall}% of all your puzzles.`;
  return { lesson: 'One new idea is enough for a week.', puzzles: 'A few a day is the easiest way.', games: 'That is where you use what you practise.', back: 'One is enough.' }[g.id];
}
function lastGoal(x, V) {
  const G = GOALS[x.goal.id], done = x.have >= x.goal.need;
  const asked = `In my last letter I asked you to ${G.what(x.goal)}.`;
  if (done) return `${asked} You did it${x.goal.need > 1 || x.have > 1 ? `: ${G.did(x.have)}` : ''}. ${V.done}`;
  if (!x.have) return `${asked} ${x.keep ? 'You have only had that letter for a short while, so the goal stays.' : `That didn’t happen. ${V.none}`}`;
  return `${asked} So far that is ${G.did(x.have)}, of ${x.goal.need}. ${x.late ? '' : V.some + ' '}${x.keep ? 'Let’s finish it this week.' : 'This week we try something else.'}`;
}

// The letter as parts: { dates, hello, text: [html], better: [html], goal: { title, why, have, need, go }, bye, name }.
export function compose(d, coach, username, have = null) {
  const c = coach || DEFAULT_COACH, V = VOICES[c.personality] || VOICES.friendly, to = Date.parse(d.week + 'T00:00:00Z'), up = better(d), text = [], more = [];
  if (d.quiet) text.push(`I have no saved games or rated puzzles from you this week. ${V.quiet}`);
  else text.push([V.open, week(d)].filter(Boolean).join(' '));
  if (d.last) text.push(lastGoal(d.last, V));
  if (!d.quiet && !up.length) text.push('There is no big step up to tell you about this week. That is normal: in chess, progress comes in jumps, not every seven days.');
  // The first rating and a rating that went down are told as they are.
  const r = d.rating;
  if (r && r.from === null) more.push(`Your rating against the bots now stands at <b>${r.to}</b>, after your first ${r.n === 1 ? 'rated game' : r.n + ' rated games'}.`);
  if (r && r.from !== null && r.from - r.to >= BIG) more.push(`Your rating against the bots went from ${r.from} to ${r.to}. Ratings go up and down, and one week says little.`);
  const g = d.goal, what = GOALS[g.id].what(g);
  const from = date(to - 7 * DAY), until = date(to - DAY), month = from.split(' ')[1];
  return { dates: `${until.endsWith(month) ? from.split(' ')[0] : from} to ${until}`, sunday: date(to), hello: `Dear ${esc(username)},`, text, better: up, more,
    goal: { title: what[0].toUpperCase() + what.slice(1), why: because(g), have: have === null ? null : Math.min(have, g.need), need: g.need, did: have === null ? '' : GOALS[g.id].did(have), go: GOALS[g.id].go(g) }, bye: V.bye, name: esc(c.name) };
}

// ------------------------------------------------------------ the page
const face = c => coachSvg((c || DEFAULT_COACH).look, 84);
export function html(L, coach, { older, newest } = {}) {
  const g = L.goal, done = g.have !== null && g.have >= g.need;
  return `<div class="top">${face(coach)}<div><div class="when">Sunday ${L.sunday} · about ${L.dates}</div><h2>${L.hello}</h2></div></div>
    ${L.text.map(p => `<p>${p}</p>`).join('')}
    ${L.better.length ? `<h3>What got better</h3><ul>${L.better.map(b => `<li>${b}</li>`).join('')}</ul>` : ''}${L.more.map(p => `<p>${p}</p>`).join('')}
    <div class="goal"><div class="when">${newest === false ? 'The goal I gave you' : 'Your goal until next Sunday'}</div><h3>${g.title}</h3><p>${g.why}</p>
      ${newest === false ? '' : done ? '<p class="got">✅ Done. The rest of the week is yours.</p>' : `<div class="do"><a class="go" href="${g.go[0]}">${g.go[1]} →</a>${g.have ? `<span>${g.did}, of ${g.need}</span>` : ''}</div>`}</div>
    <p class="bye">${L.bye}<br><span>${L.name}</span></p>
    <div class="foot">${older ? `<a href="/report?week=${older}">Read the letter before this one</a>` : ''}${newest === false ? '<a href="/report">This week’s letter</a>' : ''}${coach ? '' : '<a href="/coach">Make your own coach</a>'}</div>`;
}
export function firstOne(coach, username, soon) {
  const c = coach || DEFAULT_COACH;
  return `<div class="top">${face(coach)}<div><h2>Dear ${esc(username)},</h2></div></div>
    <p>I’m ${esc(c.name)}, your coach. Every Sunday I write you a letter: what got better in your week, and one goal for the next.</p>
    <p>Your first letter comes on Sunday ${date(Date.parse(soon + 'T00:00:00Z'))}. Until then, play a few games and solve a few puzzles, so I have something to write about.</p>
    <p class="bye">${(VOICES[c.personality] || VOICES.friendly).bye}<br><span>${esc(c.name)}</span></p>${coach ? '' : '<div class="foot"><a href="/coach">Make your own coach</a></div>'}`;
}
const api = async (url, data) => {
  const r = await fetch(url, { credentials: 'same-origin', ...(data ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : {}) });
  if (!r.ok) throw Object.assign(new Error('letter'), { status: r.status });
  return r.json();
};
export async function fill(el) {
  try {
    const week = new URLSearchParams(location.search).get('week');
    const me = api('/api/me');
    let got = await api('/api/letter' + (week ? '?week=' + encodeURIComponent(week) : ''));
    if (got.write) {
      // Why games were lost is worked out here. Without it the letter still gets written, with another goal.
      const why = await api('/api/lost-games').then(j => whatToWorkOn(j.games)).then(w => ({ lost: w.lost, found: w.found.map(x => ({ why: x.why, n: x.n, move: x.move, ahead: x.ahead })) })).catch(() => ({}));
      got = await api('/api/letter', why);
    }
    const { username } = (await me).user, coach = waitingCoach() || got.coach;
    el.innerHTML = got.soon ? firstOne(coach, username, got.soon) : html(compose(got.letter, coach, username, got.have), coach, got);
  } catch (e) {
    el.innerHTML = `<p>${e.status === 404 ? 'There is no letter from that week. <a href="/report">Open this week’s letter</a>' : 'Your letter could not be loaded. Please check your internet and open this page again.'}</p>`;
  }
}
