// The Chess passport (/passport): the book with its stamps, and a closer look at each. Which stamps there are is in
// passport-core.js; the server finds out from the player's saved games which ones are won (passport-server.js).
import { BELOW, STAMPS, stampById } from './passport-core.js';
import { gap, stamp, worn } from './passport-art.js';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const numbered = line => line.split(' ').map((san, i) => (i % 2 ? san : `${i / 2 + 1}.${san}`)).join(' ');
const fresh = new URLSearchParams(location.search).get('new'); // the stamp that was just won: it is pressed onto the page
let D = null; // what the server said: { stamps, least }, or { guest: true } without an account
let error = '', opened = 0;

const won = s => (D && D.stamps && D.stamps[s.id]) || null;
const least = () => (D && D.least) || 0;
const against = w => (w.friend ? esc(w.friend) : w.bot >= 3200 ? 'Stockfish Max' : `the ${w.bot} bot`);
function render() {
  const held = document.activeElement && document.activeElement.closest('#book [data-s]'); // the keyboard stays where it was
  for (const side of ['white', 'black']) $(side).innerHTML = STAMPS.map((s, i) => {
    if (s.side !== side) return '';
    const w = won(s);
    return `<li${w ? s.id === fresh ? ' class="new"' : '' : ' class="no"'}><button type="button" data-s="${s.id}" aria-label="${esc(s.name)}, ${w ? 'stamp from ' + s.place : D ? 'no stamp yet' : 'not loaded yet'}">${w ? stamp(s, i, w.t) : gap(i)}${esc(s.name)}</button></li>`;
  }).join('');
  if (held) document.querySelector(`#book [data-s="${held.dataset.s}"]`).focus({ preventScroll: true });
  const n = STAMPS.filter(won).length;
  $('state').innerHTML = error ? error
    : !D ? 'Looking for your stamps…' : D.guest ? '<a class="btn primary" href="/login?signup=1&amp;next=/passport">Make a free account</a> to collect stamps.'
    : n === STAMPS.length ? `<b>Your book is full!</b> All ${n} stamps are yours.` : `<b>${n} of ${STAMPS.length}</b> stamps`;
  $('least').textContent = least() ? `A bot counts if it is at most ${BELOW} points below your rating: for you now, bots from ${least()}.` : `Once you have a settled rating, a bot counts if it is at most ${BELOW} points below it. Until then every bot does.`;
}
function open(s) {
  const w = won(s), i = STAMPS.indexOf(s);
  $('one').innerHTML = `<div class="top">${w ? stamp(s, i, w.t) : gap(i)}</div><div class="in"><h2 id="one-name">${esc(s.name)}</h2>
    <p class="mv">${numbered(s.line)} · as ${s.side === 'white' ? 'White' : 'Black'}</p><p><b>${s.place}.</b> ${s.why}</p>${w ? `<p>You won this stamp against ${against(w)}.</p>` : ''}
    <div class="do"><a class="btn primary" href="${w ? '/board?review=' + w.game : `/board?stamp=${s.id}${least() ? '&amp;least=' + least() : ''}`}">${w ? 'See the game' : 'Play it against a bot'}</a><button type="button" class="close">Close</button></div></div>`;
  $('one').querySelector('.close').onclick = () => $('one').close();
  $('one').showModal(); opened = performance.now();
}
$('book').onclick = e => { const b = e.target.closest('[data-s]'); if (b) open(stampById(b.dataset.s)); };
$('one').onclick = e => { if (e.target === $('one') && performance.now() - opened > 500) $('one').close(); }; // a click beside it, but not the second tap of a double tap on the stamp
async function load() {
  try {
    const r = await fetch('/api/passport', { credentials: 'same-origin' });
    if (!r.ok) throw new Error('passport');
    D = await r.json(); error = '';
  } catch (e) { error = D ? '' : e.message === 'passport' ? 'The stamps are not loading. Nothing is lost. Please try again in a few minutes.' : 'That didn’t work. Check your internet connection.'; }
  render();
}
document.body.insertAdjacentHTML('beforeend', worn());
render();
load().then(() => { const el = fresh && document.querySelector('#book .new'); if (el) { el.scrollIntoView({ block: 'center' }); history.replaceState(null, '', '/passport'); } });
addEventListener('pageshow', e => { if (e.persisted) load(); });
