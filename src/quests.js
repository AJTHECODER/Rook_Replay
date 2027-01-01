// Daily quests (/quests): today's three quests, the chest and the sticker album. What the quests are is in quests-core.js;
// the server finds out from the player's saved games which ones are done (quests-server.js).
import { ALL_DONE, STICKERS, dayOf, questsFor } from './quests-core.js';
import { chestStage, place, sticker } from './quests-art.js';

const $ = id => document.getElementById(id), tz = new Date().getTimezoneOffset();
let D = null;    // what the server said; { guest: true } without an account
let got = null;  // the sticker that was just found: { sticker, copies }
let error = '';

const dayName = day => new Date(day * 86400000).toLocaleDateString('en', { weekday: 'long', timeZone: 'UTC' });
const count = done => [0, 1, 2].filter(i => done >> i & 1).length;
function render() {
  const today = D && D.today != null ? D.today : dayOf(Date.now(), tz), done = (D && D.done) || 0, chests = (D && D.chests) || [], stickers = (D && D.stickers) || [];
  $('quests').innerHTML = questsFor(today).map((q, i) => `<li><span class="ic" aria-hidden="true">${q.icon}</span><div class="t"><b>${q.title}</b><span>${q.how}</span></div>${done >> i & 1 ? '<span class="ok">✓ Done</span>' : `<a class="go" href="${q.go}" aria-label="Play: ${q.title}">Play</a>`}</li>`).join('');
  // A chest from an earlier day comes first, then today's.
  const next = chests[0], waiting = next != null, open = got || (!waiting && D && D.sticker != null);
  $('chest').innerHTML = got ? '' : chestStage(waiting ? ALL_DONE : done, open);
  const button = waiting ? `<button class="btn primary" id="open" type="button">${got ? 'Open the next one' : next === today ? 'Open the chest' : `Open ${dayName(next)}’s chest`}</button>` : '';
  $('under').innerHTML = (error ? `<p>${error}</p>` : got ? `<div id="got">${sticker(got.sticker, got.copies > 1)}</div><p>${got.copies > 1 ? `A golden ${STICKERS[got.sticker].toLowerCase()}!` : `${STICKERS[got.sticker]}! It’s in your album.`}</p>`
    : D && D.guest ? '<p><a href="/login?signup=1&amp;next=/quests">Make a free account</a> to fill the chest</p>' : waiting || !D ? '' : open ? '<p>Done for today. New quests tomorrow!</p>' : `<p>${count(done)} of 3 done</p>`) + button;
  if (waiting) $('open').onclick = openNext;
  $('n').textContent = `${stickers.filter(Boolean).length} of ${STICKERS.length}`;
  $('album').innerHTML = STICKERS.map((name, i) => stickers[i] ? `<li>${sticker(i, stickers[i] > 1)}${name}</li>` : `<li class="no" aria-label="Not found yet">${place(i)}&nbsp;</li>`).join('');
}
async function load() {
  const r = await fetch('/api/quests?tz=' + tz, { credentials: 'same-origin' });
  if (!r.ok) throw new Error('quests');
  D = await r.json(); error = '';
}
const failed = e => { error = /^(quests|open)$/.test(e.message) ? 'That didn’t work. Nothing is lost. Please try again in a few minutes.' : 'That didn’t work. Check your internet connection.'; render(); };
async function openNext() {
  const day = D.chests[0], still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  $('open').disabled = true; $('chest').classList.add('shake');
  try {
    const [r] = await Promise.all([fetch('/api/quests/open', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ day }) }), new Promise(ok => setTimeout(ok, still ? 0 : 500))]);
    const j = await r.json();
    if (!r.ok && r.status !== 400) throw new Error('open'); // 400: it was opened in another window
    await load();
    got = r.ok ? j : null;
    render();
  } catch (e) { failed(e); }
  $('chest').classList.remove('shake');
}
const refresh = () => load().then(render, e => { if (!D) failed(e); });
render();
refresh();
// Back from a game: it may have done a quest.
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('chest').classList.contains('shake')) refresh(); });
addEventListener('pageshow', e => { if (e.persisted) refresh(); });
