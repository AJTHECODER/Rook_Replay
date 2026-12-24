// CheckBlitz: the holiday tournament. One page for before, during and after it. The rules and the pairing are in
// src/worker.js ("the holiday tournament"); the games are ordinary online games (/play/<id>).
import { mountPuzzle, pickNear, MINI_CSS } from './minipuzzle.js';
import { openWinCard, loadImage, write } from './win-card.js';
import { scene, back, front, pieces, W, H } from './holiday-art.js';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const half = x => (Math.floor(x) || (x % 1 ? '' : '0')) + (x % 1 ? '½' : '');
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const pts = n => `${half(n)} ${n > 1 || n === 0 ? 'points' : 'point'}`;
const place = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const and = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
const LINK = location.origin + '/holiday';
const old = new URLSearchParams(location.search).get('t'); // an earlier one, opened from the list of tournaments
let D = null, skew = 0, looking = false, busy = false, pollT = null, lookT = null, drawn = null;

document.head.insertAdjacentHTML('beforeend', `<style>${MINI_CSS}</style>`);
$('snow').innerHTML = Array.from({ length: 34 }, (_, i) => { const s = 3 + i * 7 % 6, d = 14 + i * 5 % 13; return `<i style="left:${(i * 37 + 5) % 100}%;width:${s}px;height:${s}px;animation-duration:${d}s;animation-delay:-${i * 11 % d}s;--y:${i * 29 % 100}%"></i>`; }).join('');

async function api(what, body) {
  const r = await fetch('/api/holiday' + what, body ? { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { credentials: 'same-origin' }).catch(() => { throw new Error('No internet connection. Please check it and try again.'); });
  if (r.status === 401) { location.href = '/login?signup=1&next=/holiday'; throw new Error(''); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong. Please try again.');
  return j;
}
const clock = () => Date.now() + skew;
const day = t => new Date(t).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const time = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const length = m => m === 90 ? '1½ hours' : m % 60 ? count(m, 'minute') : count(m / 60, 'hour');
function left(ms) {
  const m = Math.max(0, Math.ceil(ms / 60000));
  return m >= 2880 ? count(Math.round(m / 1440), 'day') : m >= 120 ? count(Math.round(m / 60), 'hour') : count(m, 'minute');
}

// ---------------------------------------------------------------- what the page says
const me = () => D.you && D.standings.find(p => p.name === D.you.name);
const winners = () => D.standings.filter(p => p.rank === 1);
function box() {
  const y = D.you, joined = y && y.joined, btn = (id, text, cls = 'primary') => `<button class="${cls}" data-a="${id}">${text}</button>`;
  const link = btn('link', navigator.share ? 'Tell a friend' : 'Copy the link', '');
  if (D.phase === 'none') return '<div class="big">Coming soon</div><p>The day isn’t chosen yet. Look here again later.</p>';
  if (D.phase === 'soon') {
    const when = `<div class="big"><span>${day(D.starts)},</span> <span>${time(D.starts)}</span></div>`;
    return joined ? `${when}<p><b>You’re in!</b> Open this page again at ${time(D.starts)}. It starts in <span data-left="${D.starts}"></span>.</p><div class="btns">${link}${btn('leave', 'I can’t come', '')}</div>`
      : `${when}<p>${length((D.ends - D.starts) / 60000)} of quick games. Play as many as you like.</p><div class="btns">${btn('join', 'I’m in!')}</div>`;
  }
  if (D.phase === 'live') {
    const rest = `<span data-left="${D.ends}"></span> left`, m = me();
    if (y && y.game) return `<div class="big">Your game is on</div><p>${rest}</p><div class="btns"><a class="btn primary" href="/play/${y.game}">Go to your game</a></div>`;
    if (looking) return `<div class="big">Looking for a game…</div><p>You play as soon as somebody is free. Here is a puzzle while you wait.</p>`;
    return `<div class="big">${m ? `You have ${pts(m.pts)}` : 'It’s on!'}</div><p>${rest}</p><div class="btns">${btn('look', m ? 'Next game' : 'Find me a game')}${link}</div>`;
  }
  if (D.phase === 'ending') return y && y.game ? `<div class="big">Time is up</div><p>Your last game still counts.</p><div class="btns"><a class="btn primary" href="/play/${y.game}">Go to your game</a></div>`
    : `<div class="big">Time is up</div><p>${count(D.playing.length, 'last game is', 'last games are')} still being played.</p>`;
  const w = winners(), m = me();
  if (!w.length) return '<div class="big">It’s over</div><p>No games were played this time.</p>';
  return `<div class="big">${esc(and(w.map(p => p.name)))} won!</div><p>${w.length > 1 ? 'They share first place, with' : 'With'} ${pts(w[0].pts)} from ${w.length > 1 ? 'their' : ''} ${w.length > 1 ? 'games' : count(w[0].played, 'game')}. Thank you all for playing!</p>
    ${m ? `<div class="btns">${btn('picture', m.rank === 1 ? 'Share my win' : 'Share my result')}</div>` : ''}`;
}
// Texts are only replaced when they change, so a button doesn't disappear under a finger.
const put = (id, html) => { const el = $(id); if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; } };
function render() {
  put('box', box()); tick();
  if (D.phase !== 'live' || (D.you && D.you.game)) looking = false;
  $('pz-box').hidden = !looking; if (looking && !drawn) puzzle();
  const top = D.phase === 'done' ? D.standings.slice(0, 3) : [];
  put('scene', scene(top)); $('scene').hidden = looking;
  const before = D.phase === 'soon', mine = D.you && D.you.name, person = n => `<a href="/profile?u=${encodeURIComponent(n)}">${esc(n)}</a>`;
  $('names').hidden = !(before && D.players.length);
  if (before) { $('names-h').textContent = count(D.players.length, 'player is in', 'players are in'); put('names-l', D.players.map(n => `<li${n === mine ? ' class="me"' : ''}>${esc(n)}</li>`).join('')); }
  $('table').hidden = before || !D.standings || !D.standings.length;
  if (!$('table').hidden) put('rows', D.standings.map(p => `<tr${p.name === mine ? ' class="me"' : ''}><td><span class="pl p${p.rank}">${p.rank}</span></td><td class="u">${person(p.name)}</td><td class="n">${p.played}</td><td class="n pts">${half(p.pts)}</td></tr>`).join(''));
  $('now').hidden = !(D.playing && D.playing.length);
  if (!$('now').hidden) put('now-l', D.playing.map(g => `<li><span><b>${esc(g.white)}</b> and <b>${esc(g.black)}</b></span>${D.you ? `<a class="btn" href="/play/${g.id}"${looking ? ' target="_blank"' : ''}>Watch</a>` : ''}</li>`).join(''));
  $('how').hidden = D.phase === 'none' || D.phase === 'done' || D.phase === 'ending';
  owner();
}
function tick() { document.querySelectorAll('[data-left]').forEach(el => { el.textContent = left(+el.dataset.left - clock()); }); }

// ---------------------------------------------------------------- keeping up to date
function take(j) { D = j; skew = j.now - Date.now(); render(); }
async function load() {
  clearTimeout(pollT);
  try { take(await api(old ? '?t=' + encodeURIComponent(old) : '')); $('oops').textContent = ''; }
  catch (e) { if (!D) put('box', '<div class="big">No connection</div><p>Please reload the page.</p>'); }
  if (D && (D.phase === 'none' || D.phase === 'done')) return;
  // Before the start there is little to see; the page wakes up by itself when it begins and when it ends.
  const next = D ? (D.phase === 'soon' ? D.starts : D.phase === 'live' ? D.ends : 0) - clock() : 0;
  const calm = D && D.phase === 'soon' ? 60000 : 12000;
  pollT = setTimeout(load, next > 0 ? Math.min(calm, next + 500) : calm);
}
async function look() {
  clearTimeout(lookT);
  if (!looking) return;
  try {
    const j = await api('/ready', {});
    if (!looking) return;
    if (j.game) { looking = false; document.title = 'Your game is ready!'; location.href = '/play/' + j.game; return; }
    $('oops').textContent = '';
  } catch (e) { $('oops').textContent = e.message; if (D && clock() >= D.ends) { looking = false; load(); return; } }
  lookT = setTimeout(look, 3000);
}
async function puzzle() {
  drawn = await pickNear(700 + Math.floor(Math.random() * 500));
  if (!drawn) return; // no connection, or the page is already on its way to the game
  mountPuzzle($('pz'), drawn, { onStatus: t => { $('pz-text').textContent = t.replace(' Try again, or show the answer.', ' Try again!'); } });
}

const ACTIONS = {
  join: async () => { if (!D.you) { location.href = '/login?signup=1&next=/holiday'; return; } take(await api('/join', {})); },
  leave: async () => take(await api('/leave', {})),
  look: async () => { if (!D.you) { location.href = '/login?signup=1&next=/holiday'; return; } looking = true; render(); await look(); },
  link: async b => {
    if (navigator.share) { try { await navigator.share({ title: 'Holiday tournament', text: 'Play in the CheckBlitz holiday tournament with me!', url: LINK }); } catch (e) { /* closed */ } return; }
    await navigator.clipboard.writeText(LINK); b.textContent = 'Copied!'; setTimeout(() => { b.textContent = 'Copy the link'; }, 2000);
  },
  picture: () => picture(me()),
};
$('box').onclick = async e => {
  const b = e.target.closest('[data-a]'); if (!b || busy) return;
  busy = true; $('oops').textContent = '';
  try { await ACTIONS[b.dataset.a](b); } catch (err) { $('oops').textContent = err.message; }
  busy = false;
};
$('pz-next').onclick = puzzle;
$('rest').onclick = async () => { looking = false; clearTimeout(lookT); render(); try { take(await api('/rest', {})); } catch (e) { /* the server forgets us in a few seconds anyway */ } };

// ---------------------------------------------------------------- the picture to share (1080 x 1350, as in src/win-card.js)
const svgImage = inside => loadImage('data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W * 2}" height="${H * 2}" viewBox="0 0 ${W} ${H}">${inside}</svg>`));
async function drawCard(p) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
  const g = c.getContext('2d'), won = p.rank === 1, PW = 1080, PH = PW * H / W, top = 630, k = PW / W;
  // The player stands on the podium alone, on their own step.
  const alone = [{ name: '', rank: p.rank }], men = won || p.rank <= 3 ? alone : [];
  const [a, b, icon, ...imgs] = await Promise.all([svgImage(back(men, false)), svgImage(front(men)), loadImage('/icons/icon-192.png'), ...pieces(men).map(x => loadImage(x.url))]);
  if (!a || !b || imgs.some(i => !i)) throw new Error('a drawing could not be loaded');
  try { await Promise.all([document.fonts.load('800 60px "Baloo 2"'), document.fonts.load('700 40px Nunito')]); } catch (e) { /* the system letters will do */ }
  const sky = g.createLinearGradient(0, 0, 0, 1010);
  for (const [at, col] of [[0, '#17386b'], [0.55, '#33609f'], [0.82, '#8f8fc4'], [1, '#ffb9a0']]) sky.addColorStop(at, col);
  g.fillStyle = sky; g.fillRect(0, 0, 1080, 1010); g.fillStyle = '#4f97bf'; g.fillRect(0, 1010, 1080, 340);
  g.fillStyle = 'rgba(255,255,255,.85)';
  const any = n => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); }; // scattered, but the same every time
  for (let i = 1; i < 160; i++) {
    const x = any(i) * 1080, y = any(i + 500) * 1000;
    if (x > 60 && x < 1020 && y > 70 && y < 490) continue; // not over the words
    g.beginPath(); g.arc(x, y, 2 + any(i + 900) * 5, 0, 7); g.fill();
  }
  g.drawImage(a, 0, top, PW, PH);
  pieces(men).forEach((x, i) => g.drawImage(imgs[i], x.x * k, top + x.y * k, x.size * k, x.size * k));
  g.drawImage(b, 0, top, PW, PH);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#ffe7a3'; write(g, 'CheckBlitz holiday tournament', 540, 130, 940, 700, 46);
  g.fillStyle = '#ffffff'; write(g, p.name, 540, 280, 940, 800, 128, 40);
  g.fillStyle = '#ffc93c'; write(g, won ? (winners().length > 1 ? 'shared first place!' : 'won the tournament!') : `came ${place(p.rank)} of ${D.standings.length}`, 540, 390, 940, 800, 76);
  g.fillStyle = '#ffffff'; write(g, `${p.pts ? pts(p.pts) + ' from ' : ''}${count(p.played, 'game')} · ${new Date(D.starts).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`, 540, 460, 940, 600, 38);
  g.fillStyle = '#ff6b4a'; g.fillRect(0, 1214, 1080, 136);
  if (icon) { g.save(); g.beginPath(); g.roundRect(240, 1232, 100, 100, 22); g.clip(); g.drawImage(icon, 240, 1232, 100, 100); g.restore(); }
  g.textAlign = 'left'; g.fillStyle = '#3b0f05'; write(g, 'checkblitz.com', 366, 1305, 600, 800, 66);
  return c;
}
const cardText = p => `${p.rank === 1 ? (winners().length > 1 ? 'I shared first place in' : 'I won') : `I came ${place(p.rank)} in`} the CheckBlitz holiday tournament${p.pts ? ' with ' + pts(p.pts) : ''}! ♟ https://checkblitz.com`;
const picture = (p, mine = true) => openWinCard(p, { draw: drawCard, text: mine ? cardText : x => cardText(x).replace(/^I /, x.name + ' '), title: mine ? (p.rank === 1 ? 'Share my win' : 'Share my result') : 'The winner’s picture', name: 'checkblitz-holiday-tournament.png' });

// ---------------------------------------------------------------- choosing the day (admins only)
let filled = false;
function owner() {
  const on = !!(D.you && D.you.admin) && !old;
  $('owner').hidden = !on; if (!on) return;
  const soon = D.phase === 'soon', running = D.phase === 'live' || D.phase === 'ending', w = D.phase === 'done' ? winners() : [];
  $('o-text').textContent = { none: 'Choose the day. A Sunday evening is a good time, because most of your friends are free. Nobody gets a message about it: you tell people yourself.',
    soon: 'You can still change the day. Players see the new time on this page.', live: 'If you stop it now, games that are being played can still finish.', ending: 'It ends by itself when the last games are over.',
    done: 'You can set up another one. This one stays under Friend tournaments for the people who played.' }[D.phase];
  for (const l of $('o-form').querySelectorAll('label')) l.hidden = running;
  $('o-save').hidden = running; $('o-save').textContent = soon ? 'Change it' : 'Set the day';
  $('o-stop').hidden = !(soon || D.phase === 'live'); $('o-stop').textContent = soon ? 'Call it off' : 'Stop it now';
  $('o-pic').hidden = !w.length;
  if (filled || running) return;
  filled = true;
  // The suggestion: 6 PM on the first Sunday that is at least three days away.
  const d = new Date(clock());
  if (soon) d.setTime(D.starts); else { d.setDate(d.getDate() + 3); d.setDate(d.getDate() + (7 - d.getDay()) % 7); d.setHours(18, 0, 0, 0); }
  const two = n => String(n).padStart(2, '0');
  $('o-day').value = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; $('o-time').value = `${two(d.getHours())}:${two(d.getMinutes())}`;
  $('o-len').value = soon ? String((D.ends - D.starts) / 60000) : '90'; $('o-clock').value = soon ? `${D.base / 60000}+${D.inc / 1000}` : '5+0';
}
async function ownerDo(what, body, done) {
  $('o-msg').textContent = '';
  try { take(await api(what, body)); filled = false; owner(); load(); $('o-msg').textContent = done; } catch (e) { $('o-msg').textContent = e.message; }
}
$('o-form').onsubmit = e => {
  e.preventDefault();
  const at = new Date(`${$('o-day').value}T${$('o-time').value}`).getTime();
  ownerDo('/set', { at, minutes: +$('o-len').value, clock: $('o-clock').value }, 'Saved.');
};
$('o-stop').onclick = () => { const soon = D.phase === 'soon'; if (confirm(soon ? 'Call off the tournament? Everyone who joined is taken out.' : 'Stop the tournament now?')) ownerDo('/stop', {}, soon ? 'Called off.' : 'Stopped.'); };
$('o-pic').onclick = () => picture(winners()[0], false);

setInterval(() => { if (D) tick(); }, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { load(); if (looking) look(); } });
(async () => {
  await load();
  // "Next game" at the end of a game leads here and starts looking straight away.
  if (location.hash === '#next') { history.replaceState(null, '', '/holiday'); if (D && D.phase === 'live' && D.you && !D.you.game) { looking = true; render(); look(); } }
})();
