// /offline: what can be played without internet, and "Get ready for a trip". See src/offline-kit.js and src/sw.js.
import { canKeep, getKit, listKit } from './offline-kit.js';
import { waiting } from './waiting.js';
import { unsavedCount } from './unsaved.js';

const $ = id => document.getElementById(id);
const instead = location.pathname !== '/offline'; // shown in the place of another page
const mb = kb => (Math.max(.1, kb / 1024)).toFixed(1);
let busy = false;

function say(text, cls = '') { $('say').textContent = text; $('say').className = cls; }
function showWaiting() {
  let me = ''; try { me = localStorage.getItem('cb-owner') || ''; } catch (e) {}
  $('mine').hidden = !me; if (!me) return;
  const n = unsavedCount(me) + waiting(me).filter(x => x.url !== '/api/quota').length, was = !$('waiting').hidden;
  if (n) $('waiting').textContent = `Waiting to be saved: ${n}`; else if (was) $('waiting').textContent = 'Everything is saved.';
  $('waiting').hidden = !n && !was;
}
async function show() {
  const off = !navigator.onLine;
  document.body.classList.toggle('offline', off);
  $('title').textContent = off ? 'You have no internet' : 'Play without internet';
  $('lead').textContent = !off ? 'Get this device ready while you have internet.' : instead ? 'That page needs internet. This is what you can play now:' : 'This is what you can play now:';
  showWaiting();
  $('ready').hidden = off;
  if (!canKeep()) { $('go').hidden = true; say('This browser can’t keep the site for later.'); return; }
  const list = await listKit(true), have = p => !!list && list.some(x => x.path === p && x.have), some = re => !!list && list.some(x => re.test(x.path) && x.have);
  const here = { '/board': have('/board') && have('/engine/stockfish-19-lite-single.js') && have('/engine/stockfish-19-lite-single.wasm'), '/puzzles': have('/puzzles') && some(/^\/data\/puzzles\//), '/two-players': have('/two-players') };
  for (const a of document.querySelectorAll('.games a')) {
    const yes = here[a.dataset.page];
    a.classList.toggle('yes', yes);
    if (yes || !off) a.href = a.dataset.page; else a.removeAttribute('href');
    a.querySelector('i').textContent = yes ? (off ? 'Play' : 'Ready') : 'Not on this device';
  }
  if (off || busy) return;
  const missing = list ? list.filter(x => !x.have) : null;
  $('go').hidden = !!missing && !missing.length;
  if (!missing) say('The site is still being set up on this device. Try again in a minute.');
  else if (!missing.length) say('This device is ready. You can go offline now.', 'ok');
  else say(`About ${mb(missing.reduce((n, x) => n + x.kb, 0))} MB, once. Best on Wi-Fi.`);
}
$('go').onclick = async () => {
  busy = true; $('go').disabled = true; say('Getting ready…');
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {} // asks the browser not to clear it when space runs low
  const ok = await getKit(true, (n, of) => say(`Getting ready: ${Math.round(100 * n / of)}%`)).catch(() => false);
  busy = false; $('go').disabled = false;
  await show();
  if (!ok) say('That didn’t work. Check your internet and try again.', 'bad');
};
// The page that was asked for, once there is internet. Not when "online" was a false start, and not for a player who has just
// tapped one of the games: loading this page again would take them back here.
let leaving = false;
document.querySelector('.games').addEventListener('click', e => { if (e.target.closest('a[href]')) leaving = true; });
addEventListener('pageshow', () => { leaving = false; });
addEventListener('online', () => { if (!instead) show(); else setTimeout(() => { if (navigator.onLine && !leaving) location.reload(); }, 500); });
addEventListener('offline', show);
addEventListener('cb-all-sent', showWaiting);
const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
$('iphone').hidden = !apple || navigator.standalone === true;
show();
if (instead && navigator.onLine) $('lead').textContent = 'The page didn’t open. Check your internet and try again.';
