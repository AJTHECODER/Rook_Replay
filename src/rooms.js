// CheckBlitz: rooms for a group of friends, with a group chat, challenges, tournaments and battles against other rooms. /rooms lists yours and makes new
// ones; /room/<code> is the link people share; /rooms/<id> is the room. Games are ordinary online games (/play/<id>).
// Clubs are rooms that last, with a badge and helpers: /clubs, /club/<code> and /clubs/<id> are this same page.
import { COLOURS, ICONS, badge } from './clubs.js';
import { justChanged, secondTap } from './second-tap.js';
import { glide } from './style.js';
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAY = 86400000;
let club = /^\/clubs?(\/|$)/.test(location.pathname), word = club ? 'club' : 'room';
const homeOf = (c, id) => (c ? '/clubs/' : '/rooms/') + id;
const TCS = [['3+2', '3 + 2'], ['5+0', '5 min'], ['5+3', '5 + 3'], ['10+0', '10 min'], ['10+5', '10 + 5'], ['15+10', '15 + 10'], ['30+0', '30 min'], ['0+0', 'No clock']];
const REASONS = [['behaviour', 'Being unkind or bothering someone'], ['pretending', 'Pretending to be someone else'], ['cheating', 'Cheating'], ['username', 'Rude or unsafe username'], ['other', 'Something else']];
const gameText = g => (g.base ? `${g.base / 60000}+${g.inc / 1000}` : 'no clock') + (g.variant === 'chess960' ? ' · Chess960' : '');
const dateText = t => new Date(t).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
const timeText = t => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const whenText = t => t - Date.now() < 2 * DAY ? `${dateText(t)}, ${timeText(t)}` : dateText(t);
const niceCode = c => c.slice(0, 4) + '-' + c.slice(4);

async function api(url, body) {
  const r = await fetch(url, body ? { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { credentials: 'same-origin' }).catch(() => { throw new Error('No internet connection. Please check it and try again.'); });
  if (r.status === 401) { keepDraft(); location.href = '/login?signup=1&next=' + encodeURIComponent(location.pathname); throw new Error('login'); }
  const j = await r.json().catch(() => (r.ok ? null : {}));
  if (!j) throw new Error('The answer got lost on the way. Please try again.');
  if (!r.ok) { const e = new Error(j.error || 'Something went wrong. Please try again.'); e.status = r.status; throw e; }
  return j;
}
// A message that was being written when the login ran out is there again after logging in.
// Only for the same player: on a shared computer somebody else may log in.
const DRAFT = 'cb-room-draft', whose = () => { try { return localStorage.getItem('cb-owner') || ''; } catch (e) { return ''; } };
function keepDraft() { try { const el = $('say'); if (el && el.value.trim()) sessionStorage.setItem(DRAFT, JSON.stringify({ at: location.pathname, who: whose(), text: el.value })); } catch (e) {} }
function takeDraft() { try { const d = JSON.parse(sessionStorage.getItem(DRAFT) || 'null'); if (d) sessionStorage.removeItem(DRAFT); if (d && d.at === location.pathname && d.who === whose()) $('say').value = d.text; } catch (e) {} }
function say(id, text, ok) { $(id).textContent = text === 'login' ? '' : text; $(id).classList.toggle('ok', !!ok); }

// ---------------------------------------------------------------- choosing an end date
const ENDS = [['1', '1 day'], ['7', '1 week'], ['30', '1 month'], ['90', '3 months'], ['date', 'Choose a date…']];
const localDay = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function setupEnd(sel, date) {
  sel.innerHTML = ENDS.map(([v, l]) => `<option value="${v}"${v === '30' ? ' selected' : ''}>${l}</option>`).join('');
  date.min = localDay(Date.now()); date.max = localDay(Date.now() + 364 * DAY); date.value = localDay(Date.now() + 30 * DAY);
  sel.onchange = () => { date.hidden = sel.value !== 'date'; };
}
function readEnd(sel, date) {
  if (sel.value !== 'date') return Date.now() + +sel.value * DAY;
  const [y, m, d] = date.value.split('-').map(Number);
  if (!y) throw new Error('Please choose an end date.');
  return new Date(y, m - 1, d, 23, 59, 59).getTime(); // the whole of that day, where you are
}

// ---------------------------------------------------------------- list, make, join
// By account too (cb-owner, see src/pwa-head.html): on a shared computer everyone has their own "New messages".
const seenKey = id => { let who = ''; try { who = localStorage.getItem('cb-owner') || ''; } catch (e) {} return `cb-room-${who}-${id}`; };
const seen = id => { try { return +localStorage.getItem(seenKey(id)) || 0; } catch (e) { return 0; } };
const setSeen = (id, n) => { try { if (n > seen(id)) localStorage.setItem(seenKey(id), String(n)); } catch (e) {} };
// Pressing the button again after a lost answer doesn't make a second one: the server looks if it already made it.
let unmade = false;
async function make(body) {
  try { return await api('/api/rooms', { ...body, again: unmade }); }
  catch (e) { unmade = !e.status || e.status >= 500; throw e; }
}
async function home() {
  $('home').hidden = false;
  if (club) {
    $('h-title').textContent = 'Clubs'; $('h-text').textContent = 'A club is yours to keep: your own badge, a chat, tournaments, and battles against other clubs.';
    $('mine-h').textContent = 'Your clubs'; $('j-code').setAttribute('aria-label', 'Club code');
    $('f-new').hidden = true; $('f-club').hidden = false; $('to-other').innerHTML = 'Only need it for a few days? <a href="/rooms">Make a room</a>';
    clubFields($('n-club'), { name: '', about: '', icon: ICONS[Math.floor(Math.random() * ICONS.length)], colour: Object.keys(COLOURS)[Math.floor(Math.random() * 8)] });
    $('f-club').onsubmit = async e => {
      e.preventDefault(); say('c-msg', '');
      const b = $('f-club').querySelector('[type=submit]'), { name, ...details } = readClub($('n-club')); b.disabled = true;
      try { location.href = '/clubs/' + (await make({ name, club: details })).id; }
      catch (er) { say('c-msg', er.message); b.disabled = false; }
    };
  }
  setupEnd($('n-end'), $('n-date'));
  $('f-new').onsubmit = async e => {
    e.preventDefault(); say('n-msg', '');
    const b = $('f-new').querySelector('[type=submit]'); b.disabled = true;
    try { location.href = '/rooms/' + (await make({ name: $('n-name').value, expires: readEnd($('n-end'), $('n-date')) })).id; }
    catch (er) { say('n-msg', er.message); b.disabled = false; }
  };
  $('f-code').onsubmit = async e => {
    e.preventDefault(); say('j-msg', '');
    const code = $('j-code').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 8) { say('j-msg', `A ${word} code has 8 letters and numbers.`); return; }
    location.href = `/${word}/${niceCode(code)}`;
  };
  try {
    const all = await api('/api/rooms'), rooms = all.rooms.filter(r => !!r.club === club), asked = club ? all.asked : [];
    $('mine-card').hidden = !rooms.length && !asked.length;
    $('mine').innerHTML = rooms.map(r => `<div class="item">${club ? badge(r.club, 40) : ''}<span class="t"><b>${esc(r.name)}</b><br><span class="muted small">${r.members} ${r.members === 1 ? 'person' : 'people'}${club ? '' : ` · ${r.open ? 'open until ' + whenText(r.expires) : 'ended'}`}</span>
      ${r.asking ? `<span class="tag new">${r.asking === 1 ? 'Someone wants' : r.asking + ' people want'} to join</span>` : ''}
      ${r.challenges ? `<span class="tag new">${r.challenges === 1 ? 'A challenge' : r.challenges + ' challenges'} for you</span>` : ''}${r.last > seen(r.id) ? ' <span class="tag new">New messages</span>' : ''}</span><a class="btn" href="${homeOf(club, r.id)}">Open</a></div>`).join('')
      + asked.map(r => `<div class="item">${badge(r.club, 40)}<span class="t"><b>${esc(r.name)}</b><br><span class="muted small">You asked to join. Waiting for a yes.</span></span><a class="btn" href="/club/${niceCode(r.code)}">See</a></div>`).join('');
  } catch (e) { say(club ? 'c-msg' : 'n-msg', e.message); }
}
async function invite(code) {
  $('invite').hidden = false;
  try {
    const r = await api('/api/rooms/code/' + encodeURIComponent(code));
    if (r.id) { location.replace(homeOf(r.club, r.id)); return; }
    const body = $('i-body'); body.className = '';
    if (r.club) {
      body.innerHTML = `<div class="hero">${badge(r.club, 84)}<div><div class="muted small">You’re invited to a club</div><h1>${esc(r.name)}</h1><div class="muted small">Led by <a href="/profile?u=${encodeURIComponent(r.creator)}">${esc(r.creator)}</a> · ${r.members} ${r.members === 1 ? 'person' : 'people'} in it</div></div></div>
        ${r.club.about ? `<p style="margin:12px 0 0">${esc(r.club.about)}</p>` : ''}<div id="i-do"></div>`;
      const waiting = () => { $('i-do').innerHTML = '<div class="note" style="margin:14px 0 0"><b>You’ve asked to join.</b> When the club says yes, it shows under <a href="/clubs">your clubs</a>.</div>'; };
      if (r.waiting) { waiting(); return; }
      $('i-do').innerHTML = `<div class="muted small" style="margin-top:8px">People in the club will see your username, your league points and what you write.</div><div class="row"><button class="primary" id="i-join">${r.club.ask ? 'Ask to join' : 'Join the club'}</button></div>`;
      $('i-join').onclick = async () => {
        $('i-join').disabled = true; say('i-msg', '');
        try { const j = await api('/api/rooms/join', { code }); if (j.waiting) waiting(); else location.replace('/clubs/' + j.id); } catch (e) { say('i-msg', e.message); $('i-join').disabled = false; }
      };
      return;
    }
    if (!r.open) { body.innerHTML = `<b>${esc(r.name)}</b> has ended, so nobody can join it now.`; return; }
    body.innerHTML = `<div class="muted small">You’re invited to a room</div><h1>${esc(r.name)}</h1><div class="muted">Made by ${esc(r.creator)} · ${r.members} ${r.members === 1 ? 'person' : 'people'} in it · open until ${whenText(r.expires)}</div>
      <div class="muted small" style="margin-top:8px">People in the room will see your username and what you write.</div><div class="row"><button class="primary" id="i-join">Join the room</button></div>`;
    $('i-join').onclick = async () => {
      $('i-join').disabled = true; say('i-msg', '');
      try { location.replace('/rooms/' + (await api('/api/rooms/join', { code })).id); } catch (e) { say('i-msg', e.message); $('i-join').disabled = false; }
    };
  } catch (e) { $('i-body').textContent = e.message === 'login' ? '' : e.message; }
}

// ---------------------------------------------------------------- the room
let R = null, log = [], pollT = null, quiet = 0, busy = 0, gone = false;
const rid = () => location.pathname.split('/')[2];
const state = () => R ? `?ver=${R.ver}&redo=${R.redo}&open=${R.open ? 1 : 0}&after=${log.length ? log[log.length - 1].id : 0}` : '?ver=-1&redo=-1';
function apply(j, again = false) { // again: everything is drawn anew, but what is being typed stays
  if (j.same) return false;
  if (j.left) { gone = true; location.href = `/${word}s`; return true; }
  const first = !R && !again;
  if (R && j.ver < R.ver) return false; // an older answer that arrived late
  if (j.fresh) log = j.messages; else { const last = log.length ? log[log.length - 1].id : 0; log = log.concat(j.messages.filter(m => m.id > last)).slice(-300); }
  R = j;
  if (unsure && log.some(m => m.mine && m.id > unsure.after && m.text === unsure.text)) { if ($('say').value.trim() === unsure.text) $('say').value = ''; say('s-msg', ''); unsure = null; } // it did arrive
  if (!!j.club !== club) { club = !!j.club; word = club ? 'club' : 'room'; history.replaceState(null, '', homeOf(club, j.id)); $('r-back').innerHTML = `<a href="/${word}s">← Your ${word}s</a>`; }
  render(first, j.fresh || j.messages.length > 0);
  return true;
}
// Everything again, for when who you have blocked may have changed.
async function reload() { try { const j = await api(`/api/rooms/${rid()}?ver=-1&redo=-1`), drawn = !!R; R = null; apply(j, drawn); } catch (e) { failed(e); } }
function failed(e) {
  if (e.message === 'login') return;
  if (e.status === 404) { gone = true; closeDialog(); // it would hide the reason
    $('r-all').hidden = true; $('r-name').textContent = club ? 'Club' : 'Room'; $('r-sub').textContent = e.message; return; }
  if (!R) { $('r-name').textContent = club ? 'Club' : 'Room'; $('r-sub').textContent = e.message; }
}
let lost = false; // the last action got no answer, so it may have arrived or not
async function act(action, body, msgId) {
  busy++; lost = false;
  try { apply(await api(`/api/rooms/${rid()}/${action}${state()}`, body || {})); quiet = 0; schedule(); return true; }
  catch (e) { lost = !e.status && e.message !== 'login'; if (e.status === 404 && /isn’t there any more/.test(e.message)) failed(e); else if (msgId) say(msgId, e.message); else if (e.message !== 'login') alert(e.message); return false; }
  finally { busy--; }
}
// How often to ask for news. Each time is one request, and the free plan allows 100,000 a day, so: every 3 s
// while people are talking, slowing to 15 s when nothing happens, and once a minute in a hidden tab.
const wait = () => document.hidden ? 60000 : Math.min(15000, 3000 * Math.pow(1.12, Math.max(0, quiet - 10)));
function schedule() { clearTimeout(pollT); if (!gone) pollT = setTimeout(poll, wait()); }
async function poll() {
  clearTimeout(pollT);
  if (!busy) { try { if (apply(await api(`/api/rooms/${rid()}${state()}`))) quiet = 0; else quiet++; } catch (e) { failed(e); quiet++; } }
  schedule();
}

// No room left in a tournament, or in every one of your teams of a team battle.
const isFull = t => t.teams ? !t.teams.some(x => x.member && x.players.length < t.teamMax) : t.players.length >= t.maxPlayers;
function render(first, newMessages) {
  const r = R;
  document.title = r.name + ' · CheckBlitz';
  $('r-all').hidden = false;
  $('r-name').textContent = r.name;
  $('r-badge').hidden = $('r-about').hidden = $('c-points').hidden = !club;
  if (club) { $('r-badge').innerHTML = badge(r.club, 72); $('r-about').textContent = r.club.about; if (first) { $('left').append($('c-players')); points(); } }
  $('r-sub').textContent = club ? `Led by ${r.isCreator ? 'you' : r.creator} · ${r.players.length} ${r.players.length === 1 ? 'person' : 'people'}` : `Made by ${r.isCreator ? 'you' : r.creator} · ${r.open ? 'open until ' + whenText(r.expires) : 'ended'}`;
  $('r-ended').hidden = r.open;
  $('r-ended').innerHTML = `<b>This room has ended.</b> You can still read the chat until ${dateText(r.deleted)}. Then the room and its chat are deleted. Your finished games stay in your Stats.${r.isCreator ? ' You can open it again with a new end date in Room settings.' : ''}`;
  $('c-ask').hidden = !r.asking.length;
  $('ask').innerHTML = r.asking.map(n => `<div class="item"><span class="t"><a href="/profile?u=${encodeURIComponent(n)}" style="color:inherit;font-weight:600">${esc(n)}</a></span><button class="primary" data-act="accept-in" data-name="${esc(n)}" aria-label="Let ${esc(n)} in">Let in</button><button data-act="decline" data-name="${esc(n)}" aria-label="Say no to ${esc(n)}">No</button></div>`).join('');
  $('f-say').hidden = $('c-invite').hidden = $('any-row').hidden = !r.open;
  if ($('any-row')) $('any-row').hidden = !r.open || r.players.length < 2;
  const mute = club && r.club.quiet && !r.leads;
  if (mute) $('f-say').hidden = true;
  $('s-quiet').hidden = !mute; $('i-how').textContent = club && r.club.ask ? 'Send the link, or tell them the code. They ask to join, and a leader lets them in.' : 'Send the link, or tell them the code. Anyone who has it can join.';
  const url = `${location.origin}/${word}/${niceCode(r.code)}`;
  $('r-url').value = url; $('r-url').setAttribute('aria-label', club ? 'Club link' : 'Room link'); $('b-any').textContent = `Challenge anyone in the ${word}`; $('r-code').textContent = niceCode(r.code);

  // Challenges and your games that are going on
  const calls = r.challenges.map(c => `<div class="item"><span class="t">${c.mine ? `You challenged <b>${c.to ? esc(c.to) : 'anyone in the ' + word}</b>` : `<b>${esc(c.from)}</b> challenges ${c.to ? 'you' : 'anyone'}`} <span class="small">(${gameText(c)})</span></span>
      ${c.mine ? `<button data-act="cancel" data-game="${c.id}">Cancel</button>` : `<button class="primary" data-act="accept" data-game="${c.id}">Play</button>${c.to ? `<button data-act="cancel" data-game="${c.id}">No thanks</button>` : ''}`}</div>`)
    .concat(r.games.filter(g => g.mine && g.status === 'active').map(g => `<div class="item"><span class="t">Your game with <b>${esc(g.white === r.you ? g.black : g.white)}</b> <span class="small">(${gameText(g)})</span></span><a class="btn primary" href="/play/${g.id}">Open game</a></div>`));
  for (const [t, what] of [[r.tournament, 'tournament'], [r.battle, 'team battle']]) {
    if (t && t.next) calls.push(`<div class="item"><span class="t">Your ${what} game with <b>${esc(t.next.against)}</b></span><a class="btn primary" href="/play/${t.next.id}">Open game</a></div>`);
    else if (r.open && t && t.status === 'joining' && !t.joined && !isFull(t)) calls.push(`<div class="item"><span class="t">${what === 'tournament' ? `Join the tournament <b>${esc(t.name)}</b>` : `Your ${word} has a <b>team battle</b>. Play for your team!`}</span><button class="primary" data-tour="join" data-id="${t.id}">Join</button></div>`);
  }
  $('r-calls').hidden = !calls.length; $('r-calls').innerHTML = calls.join('');

  tournamentCard(); battleCard();

  // Players
  $('h-players').textContent = `${club ? 'Members' : 'Players'} (${r.players.length})`;
  $('players').innerHTML = r.players.map(p => `<div class="item"><span class="t"><a href="/profile?u=${encodeURIComponent(p.name)}" style="color:inherit;font-weight:600">${esc(p.name)}</a>${p.name === r.you ? ' <span class="muted small">(you)</span>' : ''} ${p.creator ? `<span class="tag">${club ? 'leader' : 'made the room'}</span>` : ''}${p.helper ? '<span class="tag">helper</span>' : ''}${p.blocked ? '<span class="tag">blocked</span>' : ''}</span>
    ${p.name !== r.you && r.open && !p.blocked ? `<button data-act="challenge" data-name="${esc(p.name)}">Challenge</button>` : ''}${p.name === r.you ? '' : club ? r.isCreator || (r.leads && !p.creator && !p.helper) ? `<button data-act="member" data-name="${esc(p.name)}" aria-label="More for ${esc(p.name)}">⋯</button>` : '' : r.isCreator ? `<button data-act="remove" data-name="${esc(p.name)}" class="danger" aria-label="Remove ${esc(p.name)}">Remove</button>` : ''}</div>`).join('');

  // Games
  $('c-games').hidden = !r.games.length;
  $('games').innerHTML = r.games.map(g => `<div class="item"><span class="t">${esc(g.white)} – ${esc(g.black)}<br><span class="muted small">${g.status === 'active' ? 'playing now' : g.result === '1/2-1/2' ? 'draw' : esc(g.result === '1-0' ? g.white : g.black) + ' won'} · ${gameText(g)}</span></span><a class="btn" href="/play/${g.id}">${g.status === 'active' && !g.mine ? 'Watch' : 'Open'}</a></div>`).join('');

  if (first || !$('settings').contains(document.activeElement)) settings(first);
  if (newMessages || first) chat(first);
}
// ---------------------------------------------------------------- tournament and team battle
const half = x => (Math.floor(x) || (x % 1 ? '' : '0')) + (x % 1 ? '½' : '');
const people = n => n === 1 ? '1 player' : n + ' players';
const cupInfo = t => gameText({ base: t.base, inc: t.inc, variant: t.variant });
const tourBtn = (action, t, label, cls = '', off = false) => `<button class="${cls}" data-tour="${action}" data-id="${t.id}"${off ? ' disabled' : ''}>${label}</button>`;
function tournamentCard() {
  const r = R, t = r.tournament, start = r.open && (!t || t.status === 'finished') ? `<div class="row"><button data-act="tournament">Start a ${t ? 'new ' : ''}tournament</button></div>` : '';
  $('c-tour').hidden = !t && !r.open; $('h-tour').textContent = club ? 'Club tournament' : 'Room tournament'; $('h-battle').textContent = club ? 'Club battle' : 'Team battle';
  let h = '';
  if (!t) h = '<div class="small muted">Everyone plays everyone, and the table shows who wins. It needs at least 3 players.</div>';
  else {
    h = `<b>${esc(t.name)}</b><div class="small muted">${cupInfo(t)}${t.double ? ' · everyone twice' : ''} · ${t.status === 'joining' ? `${t.players.length} of ${t.maxPlayers} players` : t.status === 'playing' ? `${t.over} of ${t.total} games played` : 'finished'}</div>`;
    if (t.status === 'joining') {
      h += `<div class="small" style="margin-top:6px">In so far: ${t.players.map(esc).join(', ')}</div>`;
      const few = t.players.length < 3, b = [];
      if (!t.joined && r.open) b.push(tourBtn('join', t, 'Join', 'primary', t.players.length >= t.maxPlayers));
      if (t.canRun) b.push(tourBtn('start', t, 'Start', t.joined ? 'primary' : '', few || !r.open));
      if (t.joined && !t.isCreator) b.push(tourBtn('leave', t, 'Step out'));
      if (t.canRun) b.push(tourBtn('finish', t, 'Cancel it', 'danger'));
      h += `<div class="row">${b.join('')}</div><div class="small muted" style="margin-top:6px">${few ? 'It needs at least 3 players to start.' : t.canRun ? '' : `It begins when ${esc(t.runner)} starts it.`}</div>`;
    } else {
      const top = t.standings.filter(p => p.rank === 1 && p.played);
      if (t.status === 'finished' && top.length) h += `<div class="win">🥇 ${top.map(p => esc(p.name)).join(' and ')} won with ${half(top[0].pts)} ${top[0].pts > 1 || top[0].pts === 0 ? 'points' : 'point'}</div>`;
      h += `<table class="tbl"><thead><tr><th>#</th><th>Player</th><th class="n">Played</th><th class="n">Points</th></tr></thead><tbody>${t.standings.map(p => `<tr class="${p.name === r.you ? 'me' : ''}"><td>${p.rank}</td><td>${esc(p.name)}</td><td class="n">${p.played}</td><td class="n pts">${half(p.pts)}</td></tr>`).join('')}</tbody></table>
        <div class="row"><a class="btn" href="/tournaments/${t.id}">All games</a>${t.canRun && t.status === 'playing' ? tourBtn('finish', t, 'End it now', 'danger') : ''}</div>`;
    }
  }
  h += start;
  if (r.past.length) h += `<label>Earlier winners</label>${r.past.map(p => `<div class="item"><span class="t">${p.winners.length ? '🥇 ' + p.winners.map(esc).join(' and ') : 'No winner'}<br><span class="muted small">${esc(p.name)}</span></span><a class="btn" href="/tournaments/${p.id}">Table</a></div>`).join('')}`;
  $('tour').innerHTML = h;
}
function battleCard() {
  const r = R, t = r.battle, may = r.open && r.isCreator && (!t || t.status === 'finished');
  $('c-battle').hidden = !t && !r.open;
  let h = '';
  if (!t) h = `<div class="small muted">Your ${word} plays against another ${word}. Every win adds a point for your team.${r.isCreator ? '' : ` ${esc(r.creator)} can start one.`}</div>`;
  else if (t.waiting) {
    h = `<b>Waiting for another ${word}</b><div class="small muted">${cupInfo(t)} · ${t.teams[0].players.length} on your team so far: ${t.teams[0].players.map(p => esc(p.name)).join(', ') || 'nobody yet'}</div>`;
    if (r.isCreator) h += `<div class="small" style="margin-top:8px">Send this link to someone who has made another ${word}. They choose their ${word}, and the battle is on. It doesn’t let anyone into your ${word}.</div>
      <input id="b-url" aria-label="Team battle link" readonly value="${location.origin}/tournaments/${t.id}" style="margin-top:8px"><div class="row"><button class="primary" data-act="copy-battle">Copy link</button></div>`;
  } else {
    const [a, b] = t.teams;
    h = `<div class="score"><span>${esc(a.name)}</span><b>${t.status === 'joining' ? 'vs' : `${half(a.score)} – ${half(b.score)}`}</b><span>${esc(b.name)}</span></div>
      <div class="small muted" style="text-align:center;margin-top:4px">${t.status === 'joining' ? `${people(a.players.length)} against ${people(b.players.length)}` : t.status === 'playing' ? `${t.over} of ${t.total} games played · until ${whenText(t.ends)}` : 'finished'}</div>`;
    if (t.status === 'finished') h += `<div class="win" style="text-align:center">${a.score === b.score ? 'It’s a draw!' : `🏆 ${esc((a.score > b.score ? a : b).name)} won!`}</div>`;
  }
  if (t) {
    const b = [];
    if (t.status === 'joining') {
      const mine = t.teams.filter(x => x.yours), few = mine.some(x => x.players.length < t.teamMin);
      if (!t.joined && r.open) b.push(tourBtn('join', t, 'Play for your team', 'primary', isFull(t)));
      if (!t.waiting && mine.some(x => !x.ready)) b.push(tourBtn('ready', t, 'Our team is ready', 'primary', few));
      if (t.joined) b.push(tourBtn('leave', t, 'Step out'));
      if (mine.length) b.push(tourBtn('finish', t, 'Cancel it', 'danger'));
      if (!t.waiting) h += `<div class="small muted" style="margin-top:8px">${few ? `Your team needs at least ${t.teamMin} players. ` : ''}${t.teams.some(x => x.ready) ? t.teams.filter(x => x.ready).map(x => esc(x.name)).join(' and ') + ' is ready. ' : ''}The games begin when both teams are ready.</div>`;
    }
    if (!t.waiting) b.push(`<a class="btn" href="/tournaments/${t.id}">${t.status === 'joining' ? 'See the teams' : 'Teams and games'}</a>`);
    h += `<div class="row">${b.join('')}</div>`;
    if (!t.joined && t.status === 'joining') h += `<div class="small muted" style="margin-top:6px">The other ${word} will see your username.</div>`;
  }
  if (may) h += `<div class="row"><button data-act="battle">${t ? 'Start a new team battle' : 'Play against another ' + word}</button></div>`;
  $('battle').innerHTML = h;
}
const TC_OPTIONS = (pick, clock) => TCS.filter(([v]) => !clock || v !== '0+0').map(([v, l]) => `<option value="${v}"${v === pick ? ' selected' : ''}>${l}</option>`).join('');
const VARIANT_OPTIONS = '<option value="standard">Normal chess</option><option value="chess960">Chess960</option>';
function tournamentDialog() {
  dialog(`<form id="d-tr"><h3>Start a tournament</h3><div class="small muted">Everyone plays everyone. Games can be played on different days.</div>
    <label for="d-name">Name</label><input id="d-name" maxlength="50" autocomplete="off" placeholder="${esc(R.name)} tournament">
    <label for="d-tc">Clock</label><select id="d-tc">${TC_OPTIONS('10+0')}</select>
    <label for="d-var">Variant</label><select id="d-var">${VARIANT_OPTIONS}</select>
    <label for="d-max">Most players</label><select id="d-max">${[3, 4, 5, 6, 7, 8, 9, 10].map(n => `<option${n === 8 ? ' selected' : ''}>${n}</option>`).join('')}</select>
    <label class="check"><input type="checkbox" id="d-double"> Play everyone twice</label>
    <div class="row"><button class="primary" type="submit">Make the tournament</button><button type="button" data-close>Cancel</button></div><div class="msg" id="d-msg" role="status"></div></form>`);
  submitDialog('d-tr', 'tournament', () => ({ name: $('d-name').value, maxPlayers: +$('d-max').value, double: $('d-double').checked }));
}
function battleDialog() {
  dialog(`<form id="d-bt"><h3>Play against another ${word}</h3><div class="small muted">A win is 1 point for the team, a draw is ½ for both.</div>
    <label for="d-tc">Clock</label><select id="d-tc">${TC_OPTIONS('10+0', true)}</select>
    <label for="d-var">Variant</label><select id="d-var">${VARIANT_OPTIONS}</select>
    <label for="d-games">Games for each player</label><select id="d-games"><option>1</option><option selected>2</option><option>3</option></select>
    <div class="small muted" style="margin-top:4px">If one team is smaller, its players share out the extra games.</div>
    <label for="d-days">Time to play them all</label><select id="d-days"><option value="1">1 day</option><option value="3">3 days</option><option value="7" selected>1 week</option><option value="14">2 weeks</option></select>
    <div class="row"><button class="primary" type="submit">Make the team battle</button><button type="button" data-close>Cancel</button></div><div class="msg" id="d-msg" role="status"></div></form>`);
  submitDialog('d-bt', 'battle', () => ({ games: +$('d-games').value, days: +$('d-days').value }));
}
function submitDialog(form, action, more) {
  $(form).onsubmit = async e => {
    e.preventDefault();
    const [minutes, increment] = $('d-tc').value.split('+').map(Number), b = $(form).querySelector('[type=submit]'); b.disabled = true;
    if (await act(action, { minutes, increment, variant: $('d-var').value, ...more() }, 'd-msg')) closeDialog(); else b.disabled = false;
  };
}
async function tourAct(b) {
  const { tour: action, id } = b.dataset, battle = R.battle && R.battle.id === id, what = battle ? 'team battle' : 'tournament', going = !battle && R.tournament && R.tournament.status === 'playing';
  if (action === 'finish' && !confirm(going ? 'End the tournament now? Games that haven’t started are cancelled.' : `Cancel this ${what}?`)) return;
  let team;
  if (action === 'join' && battle) team = R.battle.teams[1].member && R.battle.room.id !== R.id ? 1 : 0;
  b.disabled = true;
  try { await api(`/api/tournaments/${id}/${action}`, { team }); } catch (e) { if (e.message !== 'login') alert(e.message); }
  quiet = 0; await poll(); b.disabled = false; justChanged();
}
function chat(first) {
  const box = $('log'), atEnd = first || box.scrollHeight - box.scrollTop - box.clientHeight < 60, keep = box.scrollTop;
  let day = '';
  box.innerHTML = log.map(m => {
    const d = new Date(m.t).toDateString(), head = d !== day ? `<div class="day">${d === new Date().toDateString() ? 'Today' : dateText(m.t)}</div>` : ''; day = d;
    return head + `<div class="m ${m.mine ? 'me' : ''}"><div class="b"><span class="who">${m.mine ? 'You' : esc(m.who)}</span><time>${timeText(m.t)}</time><br>${esc(m.text)}</div><button class="x" data-act="msg" data-id="${m.id}" aria-label="Message options">⋯</button></div>`;
  }).join('') || '<div class="muted small" style="margin:auto">No messages yet. Say hi!</div>';
  box.scrollTop = atEnd || (log.length && log[log.length - 1].mine) ? box.scrollHeight : keep;
  if (log.length) setSeen(R.id, log[log.length - 1].id);
}
// A club's name, badge and choices: the same boxes for a new club and in its settings.
function clubFields(box, c, more) {
  const pick = (kind, list, chosen, show) => `<div class="picks" role="radiogroup" aria-label="${kind === 'icon' ? 'Picture on the badge' : 'Colour of the badge'}">${list.map(v => `<label class="pick"><input type="radio" name="${box.id}-${kind}" value="${v}" aria-label="${v}"${v === chosen ? ' checked' : ''}>${show(v)}</label>`).join('')}</div>`;
  box.innerHTML = `<div class="hero"><span data-badge>${badge(c, 84)}</span><div style="flex:1;min-width:0"><label style="margin-top:0" for="${box.id}-name">Name of the club</label><input id="${box.id}-name" data-f="name" maxlength="40" required autocomplete="off" placeholder="e.g. Midnight Knights" value="${esc(c.name)}"></div></div>
    <label>Badge</label>${pick('icon', ICONS, c.icon, v => badge({ icon: v, colour: 'navy' }, 34))}${pick('colour', Object.keys(COLOURS), c.colour, v => `<i style="background:${COLOURS[v][0]}"></i>`)}
    <label for="${box.id}-about">What is it about? (optional)</label><input id="${box.id}-about" data-f="about" maxlength="120" autocomplete="off" placeholder="e.g. We love knights and late games" value="${esc(c.about)}">
    ${more ? `<label for="${box.id}-ask">When someone opens the link</label><select id="${box.id}-ask" data-f="ask"><option value="1">They ask, and I say yes or no</option><option value="0"${c.ask ? '' : ' selected'}>They join straight away</option></select>
    <label for="${box.id}-quiet">Who can write in the chat?</label><select id="${box.id}-quiet" data-f="quiet"><option value="0">Everyone in the club</option><option value="1"${c.quiet ? ' selected' : ''}>Only me and my helpers</option></select>` : '<div class="small muted" style="margin-top:10px">People with your link ask to join, and you say yes or no. You can change this later.</div>'}`;
  box.onchange = e => { if (e.target.type === 'radio') box.querySelector('[data-badge]').innerHTML = badge(readClub(box), 84); };
}
function readClub(box) {
  const f = k => box.querySelector(`[data-f="${k}"]`).value, picked = k => box.querySelector(`[name="${box.id}-${k}"]:checked`).value;
  return { name: f('name'), about: f('about'), icon: picked('icon'), colour: picked('colour'), ...(box.querySelector('[data-f="ask"]') ? { ask: f('ask') === '1', quiet: f('quiet') === '1' } : {}) };
}
// What its members earned for their season leagues this month, together. Read once: it doesn't change fast.
async function points() {
  try {
    const p = await api(`/api/rooms/${rid()}/points`);
    $('points').innerHTML = `<div class="total"><b>${p.total}</b> ${p.total === 1 ? 'point' : 'points'} together in ${esc(p.month)}</div>
      ${p.top.length ? `<table class="tbl"><tbody>${p.top.map(x => `<tr class="${x.me ? 'me' : ''}"><td>${esc(x.name)}</td><td class="n pts">${x.points}</td></tr>`).join('')}</tbody></table>` : ''}
      <div class="small muted" style="margin-top:8px">Every game you finish and puzzle you solve adds <a href="/leagues">league points</a> for your club too.</div>`;
  } catch (e) { $('c-points').hidden = true; }
}
const removedList = r => r.removed.length ? `<label>${club ? 'People you said no to or removed' : 'People you removed'}</label>${r.removed.map(n => `<div class="item"><span class="t">${esc(n)}</span><button data-act="allow" data-name="${esc(n)}">Let them ${club ? 'try' : 'join'} again</button></div>`).join('')}` : '';
function clubSettings(first) {
  const r = R;
  $('more-t').textContent = r.isCreator ? 'Club settings' : 'Leave or report this club';
  const news = '<div class="row"><button data-act="code">Make a new link and code</button></div><div class="small muted" style="margin-top:4px">The old link and code stop working. People already in the club stay.</div>';
  if (!r.isCreator) {
    $('settings').innerHTML = `<div class="row"><button class="danger" data-act="leave">Leave the club</button><button data-act="report-club">Report the club</button></div>${removedList(r)}`;
    return;
  }
  // What the leader is typing isn't thrown away when news arrives.
  const typed = !first && $('e-club') ? readClub($('e-club')) : { ...r.club, name: r.name };
  $('settings').innerHTML = `<form id="f-edit" style="margin-top:10px"><div id="e-club"></div><div class="row"><button class="primary" type="submit">Save</button></div><div class="msg" id="e-msg" role="status"></div></form>
    ${news}${removedList(r)}<div class="row"><button class="danger" data-act="delete">Delete the club</button></div>`;
  clubFields($('e-club'), typed, true);
  $('f-edit').onsubmit = async e => { e.preventDefault(); if (await act('club', readClub($('e-club')), 'e-msg')) say('e-msg', 'Saved.', true); };
}
function memberDialog(name) {
  const p = R.players.find(x => x.name === name); if (!p) return;
  dialog(`<h3>${esc(name)}</h3><div class="small muted">${R.isCreator ? 'Helpers can let people in, take people out and delete messages.' : ''}</div>
    <div class="row">${R.isCreator ? `<button data-do="helper">${p.helper ? 'Stop being a helper' : 'Make a helper'}</button>${p.helper ? '<button data-do="lead">Make the leader</button>' : ''}` : ''}<button class="danger" data-do="remove">Remove from the club</button><button data-close>Close</button></div><div class="msg" id="d-msg" role="status"></div>`);
  $('dlg').querySelectorAll('[data-do]').forEach(b => b.onclick = async () => {
    const a = b.dataset.do;
    if (a === 'lead' && !confirm(`Make ${name} the leader? You become a helper, and only ${name} can change this back.`)) return;
    if (a === 'remove' && !confirm(`Remove ${name} from the club? They can’t come back unless you let them.`)) return;
    b.disabled = true;
    if (await act(a, { name, on: !p.helper }, 'd-msg')) closeDialog(); else b.disabled = false;
  });
}
function settings(first) {
  if (club) return clubSettings(first);
  const r = R;
  $('more-t').textContent = r.isCreator ? 'Room settings' : 'Leave this room';
  if (!r.isCreator) {
    $('settings').innerHTML = '<div class="small muted" style="margin-top:8px">You can come back with the same link.</div><div class="row"><button class="danger" data-act="leave">Leave the room</button></div>';
    return;
  }
  // What is being typed or chosen isn't thrown away when news arrives.
  const was = !first && $('e-name') ? { name: $('e-name').value, saved: $('e-name').defaultValue, end: $('e-end').value, date: $('e-date').value } : null;
  $('settings').innerHTML = `<form id="f-name"><label for="e-name">Name of the room or group</label><div class="line"><input id="e-name" maxlength="40" required value="${esc(r.name)}"><button type="submit">Save</button></div></form>
    <form id="f-end"><label for="e-end">${r.open ? 'Change the end date: open for' : 'Open it again for'}</label><div class="line"><select id="e-end"></select><button type="submit">Save</button></div><input type="date" id="e-date" aria-label="End date" style="margin-top:8px" hidden></form>
    <div class="msg" id="e-msg" role="status"></div>
    <div class="row"><button data-act="code">Make a new link and code</button></div><div class="small muted" style="margin-top:4px">The old link and code stop working. People already in the room stay.</div>
    ${removedList(r)}
    <div class="row"><button class="danger" data-act="delete">Delete the room</button></div>`;
  setupEnd($('e-end'), $('e-date'));
  if (was) {
    if (was.name !== was.saved) $('e-name').value = was.name;
    $('e-end').value = was.end; $('e-end').dispatchEvent(new Event('change')); if (was.date) $('e-date').value = was.date;
  }
  $('f-name').onsubmit = async e => { e.preventDefault(); if (await act('rename', { name: $('e-name').value }, 'e-msg')) say('e-msg', 'Name saved.', true); };
  $('f-end').onsubmit = async e => {
    e.preventDefault();
    let expires; try { expires = readEnd($('e-end'), $('e-date')); } catch (er) { say('e-msg', er.message); return; }
    if (await act('expiry', { expires }, 'e-msg')) say('e-msg', 'Open until ' + whenText(R.expires) + '.', true);
  };
}

// ---------------------------------------------------------------- pop-ups: challenge, message options, report
function dialog(html) { $('dlg').innerHTML = html; $('over').hidden = false; const f = $('dlg').querySelector('select, button'); if (f) f.focus(); }
const closeDialog = () => { $('over').hidden = true; $('dlg').innerHTML = ''; };
function challengeDialog(name) {
  dialog(`<form id="d-ch"><h3>Challenge ${name ? esc(name) : 'anyone in the ' + word}</h3>
    <label for="d-tc">Clock</label><select id="d-tc">${TCS.map(([v, l]) => `<option value="${v}"${v === '10+0' ? ' selected' : ''}>${l}</option>`).join('')}</select>
    <label for="d-var">Variant</label><select id="d-var"><option value="standard">Normal chess</option><option value="chess960">Chess960</option></select>
    <label for="d-col">You play</label><select id="d-col"><option value="random">Random</option><option value="white">White</option><option value="black">Black</option></select>
    <div class="row"><button class="primary" type="submit">Send challenge</button><button type="button" data-close>Cancel</button></div><div class="msg" id="d-msg" role="status"></div></form>`);
  $('d-ch').onsubmit = async e => {
    e.preventDefault();
    const [minutes, increment] = $('d-tc').value.split('+').map(Number), b = $('d-ch').querySelector('[type=submit]'); b.disabled = true;
    if (await act('challenge', { to: name || null, minutes, increment, variant: $('d-var').value, color: $('d-col').value }, 'd-msg')) { closeDialog(); $('r-calls').scrollIntoView({ block: 'center', behavior: glide() }); } else b.disabled = false; // what was sent stands at the top
  };
}
function messageDialog(id) {
  const m = log.find(x => x.id === id); if (!m) return;
  const mayDelete = m.mine || R.leads;
  dialog(`<h3>${m.mine ? 'Your message' : 'Message from ' + esc(m.who)}</h3><div class="quote">${esc(m.text)}</div>
    <div class="row">${m.mine ? '' : '<button id="d-report">Report</button>'}${mayDelete ? '<button class="danger" id="d-unsend">Delete for everyone</button>' : ''}<button data-close>Close</button></div>
    ${m.mine ? '' : `<div class="small" style="margin-top:10px"><a href="/profile?u=${encodeURIComponent(m.who)}">Add or block ${esc(m.who)}</a></div>`}<div class="msg" id="d-msg" role="status"></div>`);
  if (mayDelete) $('d-unsend').onclick = async () => { if (await act('unsend', { message: id }, 'd-msg')) closeDialog(); };
  if (!m.mine) $('d-report').onclick = () => reportDialog(m);
}
// m: a message, or null to report the club itself.
function reportDialog(m) {
  dialog(`<form id="d-rp"><h3>Report ${m ? esc(m.who) : 'this club'}</h3>${m ? `<div class="quote">${esc(m.text)}</div>` : ''}
    <label for="d-why">What’s wrong?</label><select id="d-why">${REASONS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
    <label for="d-note">Anything else we should know? (optional)</label><textarea id="d-note" rows="2" maxlength="500"></textarea>
    ${m ? `<label class="check"><input type="checkbox" id="d-block" checked> Also block ${esc(m.who)}, so I don’t see their messages</label>
    <div class="small muted">The people who run CheckBlitz will see this message and the few before it. ${esc(m.who)} isn’t told.</div>` : '<div class="small muted" style="margin-top:8px">The people who run CheckBlitz will look at the club. Nobody in the club is told.</div>'}
    <div class="row"><button class="primary" type="submit">Send report</button><button type="button" data-close>Cancel</button></div><div class="msg" id="d-msg" role="status"></div></form>`);
  $('d-rp').onsubmit = async e => {
    e.preventDefault();
    const b = $('d-rp').querySelector('[type=submit]'); b.disabled = true;
    try {
      const j = await api(`/api/rooms/${rid()}/report`, { message: m ? m.id : null, reason: $('d-why').value, note: $('d-note').value, block: !!m && $('d-block').checked });
      dialog(`<h3>Thank you</h3><p style="margin:0;white-space:pre-line">${esc(j.reply)}${j.blocked ? ` You also blocked ${esc(m.who)}, so you won’t see their messages.` : ''}</p><div class="row"><button class="primary" data-close>OK</button></div>`);
      if (j.blocked) reload();
    } catch (er) { say('d-msg', er.message); b.disabled = false; }
  };
}
let unsure = null; // a chat message whose answer got lost: { text, after: the last message seen before it }
async function room() {
  $('room').hidden = false; takeDraft();
  $('f-say').onsubmit = async e => {
    e.preventDefault();
    const text = $('say').value.trim(), b = $('f-say').querySelector('button'); if (!text || b.disabled) return;
    say('s-msg', ''); b.disabled = true;
    // The same text again after a lost answer: the server checks if it already has it, so it isn't posted twice.
    const again = unsure && unsure.text === text, after = again ? unsure.after : log.length ? log[log.length - 1].id : 0;
    if (await act('say', again ? { text, again, after } : { text }, 's-msg')) { if ($('say').value.trim() === text) $('say').value = ''; unsure = null; }
    else unsure = lost ? { text, after } : null;
    b.disabled = false; $('say').focus();
  };
  $('b-copy').onclick = async () => { try { await navigator.clipboard.writeText($('r-url').value); $('b-copy').textContent = 'Copied ✓'; setTimeout(() => { $('b-copy').textContent = 'Copy link'; }, 2000); } catch (e) { $('r-url').select(); } };
  if (navigator.share) $('b-share').onclick = () => navigator.share({ title: R.name, text: `Join my ${word} “${R.name}” on CheckBlitz!`, url: $('r-url').value }).catch(() => {}); else $('b-share').hidden = true;
  $('b-any').onclick = () => challengeDialog(null);
  $('room').addEventListener('click', async e => {
    const b = e.target.closest('button[data-act], button[data-tour]'); if (!b || secondTap(e)) return; // the first tap may have put another person, or "Step out", under the finger
    if (b.dataset.tour) return tourAct(b);
    const { act: a, name, game, id } = b.dataset;
    if (a === 'tournament') return tournamentDialog();
    if (a === 'battle') return battleDialog();
    if (a === 'copy-battle') { try { await navigator.clipboard.writeText($('b-url').value); b.textContent = 'Copied ✓'; } catch (er) { $('b-url').select(); } return; }
    if (a === 'challenge') return challengeDialog(name);
    if (a === 'member') return memberDialog(name);
    if (a === 'report-club') return reportDialog(null);
    if (a === 'msg') return messageDialog(+id);
    if (a === 'accept') { b.disabled = true; try { await api(`/api/online/${game}/join`, {}); location.href = '/play/' + game; } catch (er) { alert(er.message); poll(); } return; }
    if (a === 'remove' && !confirm(`Remove ${name} from the room? They can’t come back unless you let them.`)) return;
    if (a === 'leave' && !confirm(`Leave this ${word}?`)) return;
    if (a === 'delete' && !confirm(`Delete this ${word} and its chat for everyone? This can’t be undone.`)) return;
    if (a === 'code' && !confirm('Make a new link and code? The old ones stop working.')) return;
    b.disabled = true; await act(a === 'accept-in' ? 'accept' : a, { name, game }); b.disabled = false; justChanged();
  });
  $('over').addEventListener('click', e => { if (e.target === $('over') || e.target.closest('[data-close]')) closeDialog(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDialog(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden || gone) schedule(); else { quiet = 0; reload().then(schedule); } });
  await poll();
}
if (club) { document.title = 'CheckBlitz · Clubs'; for (const id of ['i-back', 'r-back']) $(id).innerHTML = '<a href="/clubs">← Your clubs</a>'; }
// Back from the next page, which some browsers keep in memory: the buttons work again and the page looks afresh.
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
const link = location.pathname.match(/^\/(?:room|club)\/([^/]+)$/);
if (link) invite(link[1]); else if (rid()) room(); else home();
