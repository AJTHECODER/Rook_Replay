// Rivals (/rivals?u=<friend>), opened from the friends list: the score between two friends, the longest winning run, the best
// game, and a button to challenge them again. The numbers come from src/rivals-core.js on the server.
// Whoever is behind reads this too, so it never says "you are losing".
import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { makeSquare, parseUci } from 'chessops/util';
import { Board } from './school-board.js';

const $ = id => document.getElementById(id);
const who = new URLSearchParams(location.search).get('u') || '';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
async function api(url, data) {
  const r = await fetch(url, { credentials: 'same-origin', ...(data ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : {}) })
    .catch(() => { throw new Error('No internet connection. Please check it and try again.'); });
  if (r.status === 401) { location.href = '/login?next=' + encodeURIComponent('/rivals?u=' + who); throw new Error(''); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong. Please try again.'), { gone: j.gone });
  return j;
}

// ---------------------------------------------------------------- the words
function scoreLine(d) {
  const ahead = d.won - d.lost;
  if (!(d.won + d.drawn + d.lost)) return 'No finished games yet. The first one starts your score!';
  if (ahead === 1) return 'You’re one win ahead.';
  if (ahead > 1) return `You’re ${ahead} wins ahead. ${d.name} will want another game!`;
  if (!ahead) return 'All square. The next win puts one of you in front.';
  if (ahead === -1) return 'One win and you’re level!';
  return d.last === 'win' ? 'You won the last one. Keep going!' : 'Every game makes you stronger. Ready for another?';
}
function runWords(d) {
  const { longest, now } = d.run;
  if (!longest) return ['Still to come', `Your first win against ${d.name} starts it.`];
  if (longest === 1) return ['1 win', now ? 'Win the next one too and it’s a run!' : 'Two in a row beats it.'];
  return [`${longest} wins in a row`, now === longest ? 'And it’s still going!' : now ? `You’re on ${now} right now.` : `Can you make it ${longest + 1}?`];
}
function bestWords(b, name) {
  const moves = count(Math.ceil(b.plies / 2), 'move');
  if (b.why === 'mate') return ['Your best game', `Checkmate in ${moves}, your quickest against ${name}.`];
  if (b.why === 'win') return ['Your best game', `A win in ${moves}, your longest against ${name}.`];
  return ['Your longest game', `You kept going for ${moves}. That takes real focus.`];
}

// ---------------------------------------------------------------- the page
let last = '', sent = new Set(), quiet = 0, busy = false, asked = 0, timer = null, shown = null;
const saved = (key, or) => { try { return localStorage.getItem(key) || or; } catch (e) { return or; } }; // chosen on the friends page
const clock = () => { const [m, i] = saved('cb-ch-clock', '10+0').split('+').map(Number); return { minutes: m || 0, increment: i || 0 }; };
const gameText = (base, inc, variant) => (base ? (inc ? `${base} + ${inc}` : `${base} min`) : 'No clock') + (variant === 'chess960' ? ' · Chess960' : '');
function play(d) {
  const c = d.challenge, of = c && gameText(c.base / 60000, c.inc / 1000, c.variant), name = esc(d.name);
  if (d.playing) return `<p>Your game is on.</p><a class="btn primary" href="/play/${d.playing}">Open game</a>`;
  if (c && c.mine) return `<p>Waiting for ${name} · ${of}</p><button type="button" data-act="end" data-game="${c.id}">Cancel</button>`;
  if (c) return `<p>${name} wants to play · ${of}</p><button type="button" class="primary" data-act="play" data-game="${c.id}">Play</button><button type="button" data-act="end" data-game="${c.id}">Not now</button>`;
  const { minutes, increment } = clock();
  return `<button type="button" class="primary" data-act="challenge">Challenge ${name}</button><p>${gameText(minutes, increment, saved('cb-ch-variant', 'standard'))} · <a href="/friends">Change</a></p>`;
}
function drawBest(b, name) {
  $('best').hidden = !b;
  if (!b || shown === b.id) return;
  const [title, text] = bestWords(b, name);
  $('b-title').textContent = title; $('b-text').textContent = text;
  $('b-day').textContent = new Date(b.t).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  $('b-see').hidden = !b.saved; if (b.saved) $('b-see').href = '/board?review=' + b.saved;
  const pos = Chess.fromSetup(parseFen(b.startFen).unwrap()).unwrap(), moves = b.moves.split(' ');
  for (const u of moves) pos.play(normalizeMove(pos, parseUci(u)));
  const board = Board($('board')), end = parseUci(moves[moves.length - 1]);
  board.set(pos, !b.white); board.S.last = [makeSquare(end.from), makeSquare(end.to)]; board.draw();
  shown = b.id;
}
let failed = ''; // how the two stood when a button's answer didn't come
function draw(d) {
  // They said yes while this page was open: straight to the board. In a hidden tab, when you come back.
  if (d.playing && sent.has(d.playing) && !document.hidden) { sent.delete(d.playing); location.href = '/play/' + d.playing; return; }
  if (d.challenge && d.challenge.mine) sent.add(d.challenge.id);
  $('load').hidden = true; $('all').hidden = false;
  const now = JSON.stringify(d); if (now === last) return;
  // The answer to a button got lost, but it did work.
  if (failed && JSON.stringify([d.challenge, d.playing]) !== failed) { failed = ''; $('msg').textContent = ''; }
  last = now; quiet = 0;
  document.title = `CheckBlitz · You and ${d.name}`;
  $('name').textContent = $('their').textContent = d.name;
  $('won').textContent = d.won; $('lost').textContent = d.lost;
  const n = d.won + d.drawn + d.lost;
  $('games').textContent = n ? count(n, 'game') + (d.drawn ? `, ${count(d.drawn, 'draw')}` : '') : '';
  $('line').textContent = scoreLine(d);
  $('run').hidden = !n; [$('r-n').textContent, $('r-text').textContent] = runWords(d);
  drawBest(d.best, d.name);
  const kept = $('play').contains(document.activeElement);
  $('play').innerHTML = play(d);
  if (kept) $('play').querySelector('button, a').focus(); // the keyboard stays where it was
}
function fail(e) {
  if (e.gone) { clearTimeout(timer); timer = 'gone'; $('all').hidden = true; } // no longer friends, or never were
  else if (last) return; // a look that failed: the page stays as it is, and looks again
  $('load').hidden = false; $('l-text').textContent = e.message;
}
// Looks for an answer every 4 s after a challenge, slowing to 20 s, and otherwise once a minute.
function schedule() {
  if (timer === 'gone') return;
  clearTimeout(timer);
  timer = setTimeout(look, document.hidden || !last || !JSON.parse(last).challenge ? 60000 : Math.min(20000, 4000 * Math.pow(1.1, Math.max(0, quiet - 15))));
}
async function look() {
  const n = asked; quiet++;
  if (!busy) try { const d = await api('/api/friends/rival?u=' + encodeURIComponent(who)); if (n === asked) draw(d); } catch (e) { if (n === asked) fail(e); }
  schedule();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && timer !== 'gone') { quiet = 0; look(); } });
$('play').addEventListener('click', async e => {
  const b = e.target.closest('button[data-act]'); if (!b || busy) return;
  const { act, game } = b.dataset;
  busy = true; asked++; failed = ''; b.disabled = true; $('msg').textContent = '';
  try {
    if (act === 'play') { await api(`/api/online/${game}/join`, {}); location.href = '/play/' + game; return; }
    if (act === 'end') { sent.delete(game); await api('/api/friends/challenge/end', { game }); }
    else {
      const j = await api('/api/friends/challenge', { name: who, ...clock(), variant: saved('cb-ch-variant', 'standard') });
      if (j.startFen) { location.href = '/play/' + j.id; return; } // they had just challenged you: that game is on
    }
  } catch (er) { const was = last ? JSON.parse(last) : {}; failed = JSON.stringify([was.challenge, was.playing]); $('msg').textContent = er.message; b.disabled = false; last = last && last + ' '; }
  busy = false; quiet = 0; look();
});
look();
// Back from the next page, which some browsers keep in memory: the buttons work again and the page looks afresh.
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
