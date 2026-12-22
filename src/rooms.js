// CheckBlitz: rooms for a group of friends, with a group chat and challenges. /rooms lists yours and makes new
// ones; /room/<code> is the link people share; /rooms/<id> is the room. Games are ordinary online games (/play/<id>).
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAY = 86400000;
const TCS = [['3+2', '3 + 2'], ['5+0', '5 min'], ['5+3', '5 + 3'], ['10+0', '10 min'], ['10+5', '10 + 5'], ['15+10', '15 + 10'], ['30+0', '30 min'], ['0+0', 'No clock']];
const REASONS = [['behaviour', 'Being unkind or bothering someone'], ['pretending', 'Pretending to be someone else'], ['cheating', 'Cheating'], ['username', 'Rude or unsafe username'], ['other', 'Something else']];
const gameText = g => (g.base ? `${g.base / 60000}+${g.inc / 1000}` : 'no clock') + (g.variant === 'chess960' ? ' · Chess960' : '');
const dateText = t => new Date(t).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
const timeText = t => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const whenText = t => t - Date.now() < 2 * DAY ? `${dateText(t)}, ${timeText(t)}` : dateText(t);
const niceCode = c => c.slice(0, 4) + '-' + c.slice(4);

async function api(url, body) {
  const r = await fetch(url, body ? { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { credentials: 'same-origin' });
  if (r.status === 401) { location.href = '/login?signup=1&next=' + encodeURIComponent(location.pathname); throw new Error('login'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Something went wrong. Please try again.'); e.status = r.status; throw e; }
  return j;
}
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
const seenKey = id => 'cb-room-' + id;
const seen = id => { try { return +localStorage.getItem(seenKey(id)) || 0; } catch (e) { return 0; } };
const setSeen = (id, n) => { try { if (n > seen(id)) localStorage.setItem(seenKey(id), String(n)); } catch (e) {} };
async function home() {
  $('home').hidden = false;
  setupEnd($('n-end'), $('n-date'));
  $('f-new').onsubmit = async e => {
    e.preventDefault(); say('n-msg', '');
    const b = $('f-new').querySelector('[type=submit]'); b.disabled = true;
    try { location.href = '/rooms/' + (await api('/api/rooms', { name: $('n-name').value, expires: readEnd($('n-end'), $('n-date')) })).id; }
    catch (er) { say('n-msg', er.message); b.disabled = false; }
  };
  $('f-code').onsubmit = async e => {
    e.preventDefault(); say('j-msg', '');
    const code = $('j-code').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 8) { say('j-msg', 'A room code has 8 letters and numbers.'); return; }
    location.href = '/room/' + niceCode(code);
  };
  try {
    const { rooms } = await api('/api/rooms');
    $('mine-card').hidden = !rooms.length;
    $('mine').innerHTML = rooms.map(r => `<div class="item"><span class="t"><b>${esc(r.name)}</b><br><span class="muted small">${r.members} ${r.members === 1 ? 'person' : 'people'} · ${r.open ? 'open until ' + whenText(r.expires) : 'ended'}</span>
      ${r.challenges ? `<span class="tag new">${r.challenges === 1 ? 'A challenge' : r.challenges + ' challenges'} for you</span>` : ''}${r.last > seen(r.id) ? ' <span class="tag new">New messages</span>' : ''}</span><a class="btn" href="/rooms/${r.id}">Open</a></div>`).join('');
  } catch (e) { say('n-msg', e.message); }
}
async function invite(code) {
  $('invite').hidden = false;
  try {
    const r = await api('/api/rooms/code/' + encodeURIComponent(code));
    if (r.id) { location.replace('/rooms/' + r.id); return; }
    const body = $('i-body'); body.className = '';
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
function apply(j) {
  if (j.same) return false;
  if (j.left) { gone = true; location.href = '/rooms'; return true; }
  const first = !R;
  if (R && j.ver < R.ver) return false; // an older answer that arrived late
  if (j.fresh) log = j.messages; else { const last = log.length ? log[log.length - 1].id : 0; log = log.concat(j.messages.filter(m => m.id > last)).slice(-300); }
  R = j;
  render(first, j.fresh || j.messages.length > 0);
  return true;
}
// Everything again, for when who you have blocked may have changed.
async function reload() { try { const j = await api(`/api/rooms/${rid()}?ver=-1&redo=-1`); R = null; apply(j); } catch (e) { failed(e); } }
function failed(e) {
  if (e.message === 'login') return;
  if (e.status === 404) { gone = true; $('r-all').hidden = true; $('r-name').textContent = 'Room'; $('r-sub').textContent = e.message; return; }
  if (!R) { $('r-name').textContent = 'Room'; $('r-sub').textContent = e.message; }
}
async function act(action, body, msgId) {
  busy++;
  try { apply(await api(`/api/rooms/${rid()}/${action}${state()}`, body || {})); quiet = 0; schedule(); return true; }
  catch (e) { if (e.status === 404 && /isn’t there any more/.test(e.message)) failed(e); else if (msgId) say(msgId, e.message); else if (e.message !== 'login') alert(e.message); return false; }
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

function render(first, newMessages) {
  const r = R;
  document.title = r.name + ' · CheckBlitz';
  $('r-all').hidden = false;
  $('r-name').textContent = r.name;
  $('r-sub').textContent = `Made by ${r.isCreator ? 'you' : r.creator} · ${r.open ? 'open until ' + whenText(r.expires) : 'ended'}`;
  $('r-ended').hidden = r.open;
  $('r-ended').innerHTML = `<b>This room has ended.</b> You can still read the chat until ${dateText(r.deleted)}. Then the room and its chat are deleted. Your finished games stay in your Stats.${r.isCreator ? ' You can open it again with a new end date in Room settings.' : ''}`;
  $('f-say').hidden = $('c-invite').hidden = $('any-row').hidden = !r.open;
  if ($('any-row')) $('any-row').hidden = !r.open || r.players.length < 2;
  const url = location.origin + '/room/' + niceCode(r.code);
  $('r-url').value = url; $('r-code').textContent = niceCode(r.code);

  // Challenges and your games that are going on
  const calls = r.challenges.map(c => `<div class="item"><span class="t">${c.mine ? `You challenged <b>${c.to ? esc(c.to) : 'anyone in the room'}</b>` : `<b>${esc(c.from)}</b> challenges ${c.to ? 'you' : 'anyone'}`} <span class="small">(${gameText(c)})</span></span>
      ${c.mine ? `<button data-act="cancel" data-game="${c.id}">Cancel</button>` : `<button class="primary" data-act="accept" data-game="${c.id}">Play</button>${c.to ? `<button data-act="cancel" data-game="${c.id}">No thanks</button>` : ''}`}</div>`)
    .concat(r.games.filter(g => g.mine && g.status === 'active').map(g => `<div class="item"><span class="t">Your game with <b>${esc(g.white === r.you ? g.black : g.white)}</b> <span class="small">(${gameText(g)})</span></span><a class="btn primary" href="/play/${g.id}">Open game</a></div>`));
  $('r-calls').hidden = !calls.length; $('r-calls').innerHTML = calls.join('');

  // Players
  $('h-players').textContent = `Players (${r.players.length})`;
  $('players').innerHTML = r.players.map(p => `<div class="item"><span class="t"><a href="/profile?u=${encodeURIComponent(p.name)}" style="color:inherit;font-weight:600">${esc(p.name)}</a>${p.name === r.you ? ' <span class="muted small">(you)</span>' : ''} ${p.creator ? '<span class="tag">made the room</span>' : ''}${p.blocked ? '<span class="tag">blocked</span>' : ''}</span>
    ${p.name !== r.you && r.open && !p.blocked ? `<button data-act="challenge" data-name="${esc(p.name)}">Challenge</button>` : ''}${r.isCreator && p.name !== r.you ? `<button data-act="remove" data-name="${esc(p.name)}" class="danger" aria-label="Remove ${esc(p.name)}">Remove</button>` : ''}</div>`).join('');

  // Games
  $('c-games').hidden = !r.games.length;
  $('games').innerHTML = r.games.map(g => `<div class="item"><span class="t">${esc(g.white)} – ${esc(g.black)}<br><span class="muted small">${g.status === 'active' ? 'playing now' : g.result === '1/2-1/2' ? 'draw' : esc(g.result === '1-0' ? g.white : g.black) + ' won'} · ${gameText(g)}</span></span><a class="btn" href="/play/${g.id}">${g.status === 'active' && !g.mine ? 'Watch' : 'Open'}</a></div>`).join('');

  if (first || !$('settings').contains(document.activeElement)) settings();
  if (newMessages || first) chat(first);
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
function settings() {
  const r = R;
  $('more-t').textContent = r.isCreator ? 'Room settings' : 'Leave this room';
  if (!r.isCreator) {
    $('settings').innerHTML = '<div class="small muted" style="margin-top:8px">You can come back with the same link.</div><div class="row"><button class="danger" data-act="leave">Leave the room</button></div>';
    return;
  }
  $('settings').innerHTML = `<form id="f-name"><label for="e-name">Name of the room or group</label><div class="line"><input id="e-name" maxlength="40" required value="${esc(r.name)}"><button type="submit">Save</button></div></form>
    <form id="f-end"><label for="e-end">${r.open ? 'Change the end date: open for' : 'Open it again for'}</label><div class="line"><select id="e-end"></select><button type="submit">Save</button></div><input type="date" id="e-date" aria-label="End date" style="margin-top:8px" hidden></form>
    <div class="msg" id="e-msg" role="status"></div>
    <div class="row"><button data-act="code">Make a new link and code</button></div><div class="small muted" style="margin-top:4px">The old link and code stop working. People already in the room stay.</div>
    ${r.removed.length ? `<label>People you removed</label>${r.removed.map(n => `<div class="item"><span class="t">${esc(n)}</span><button data-act="allow" data-name="${esc(n)}">Let them join again</button></div>`).join('')}` : ''}
    <div class="row"><button class="danger" data-act="delete">Delete the room</button></div>`;
  setupEnd($('e-end'), $('e-date'));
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
  dialog(`<form id="d-ch"><h3>Challenge ${name ? esc(name) : 'anyone in the room'}</h3>
    <label for="d-tc">Clock</label><select id="d-tc">${TCS.map(([v, l]) => `<option value="${v}"${v === '10+0' ? ' selected' : ''}>${l}</option>`).join('')}</select>
    <label for="d-var">Variant</label><select id="d-var"><option value="standard">Normal chess</option><option value="chess960">Chess960</option></select>
    <label for="d-col">You play</label><select id="d-col"><option value="random">Random</option><option value="white">White</option><option value="black">Black</option></select>
    <div class="row"><button class="primary" type="submit">Send challenge</button><button type="button" data-close>Cancel</button></div><div class="msg" id="d-msg" role="status"></div></form>`);
  $('d-ch').onsubmit = async e => {
    e.preventDefault();
    const [minutes, increment] = $('d-tc').value.split('+').map(Number), b = $('d-ch').querySelector('[type=submit]'); b.disabled = true;
    if (await act('challenge', { to: name || null, minutes, increment, variant: $('d-var').value, color: $('d-col').value }, 'd-msg')) closeDialog(); else b.disabled = false;
  };
}
function messageDialog(id) {
  const m = log.find(x => x.id === id); if (!m) return;
  const mayDelete = m.mine || R.isCreator;
  dialog(`<h3>${m.mine ? 'Your message' : 'Message from ' + esc(m.who)}</h3><div class="quote">${esc(m.text)}</div>
    <div class="row">${m.mine ? '' : '<button id="d-report">Report</button>'}${mayDelete ? '<button class="danger" id="d-unsend">Delete for everyone</button>' : ''}<button data-close>Close</button></div>
    ${m.mine ? '' : `<div class="small" style="margin-top:10px"><a href="/profile?u=${encodeURIComponent(m.who)}">Add or block ${esc(m.who)}</a></div>`}<div class="msg" id="d-msg" role="status"></div>`);
  if (mayDelete) $('d-unsend').onclick = async () => { if (await act('unsend', { message: id }, 'd-msg')) closeDialog(); };
  if (!m.mine) $('d-report').onclick = () => reportDialog(m);
}
function reportDialog(m) {
  dialog(`<form id="d-rp"><h3>Report ${esc(m.who)}</h3><div class="quote">${esc(m.text)}</div>
    <label for="d-why">What’s wrong?</label><select id="d-why">${REASONS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
    <label for="d-note">Anything else we should know? (optional)</label><textarea id="d-note" rows="2" maxlength="500"></textarea>
    <label class="check"><input type="checkbox" id="d-block" checked> Also block ${esc(m.who)}, so I don’t see their messages</label>
    <div class="small muted">The people who run CheckBlitz will see this message and the few before it. ${esc(m.who)} isn’t told.</div>
    <div class="row"><button class="primary" type="submit">Send report</button><button type="button" data-close>Cancel</button></div><div class="msg" id="d-msg" role="status"></div></form>`);
  $('d-rp').onsubmit = async e => {
    e.preventDefault();
    const b = $('d-rp').querySelector('[type=submit]'); b.disabled = true;
    try {
      const j = await api(`/api/rooms/${rid()}/report`, { message: m.id, reason: $('d-why').value, note: $('d-note').value, block: $('d-block').checked });
      dialog(`<h3>Thank you</h3><p style="margin:0">Your report was sent.${j.blocked ? ` You also blocked ${esc(m.who)}, so you won’t see their messages.` : ''}</p><div class="row"><button class="primary" data-close>OK</button></div>`);
      if (j.blocked) reload();
    } catch (er) { say('d-msg', er.message); b.disabled = false; }
  };
}
async function room() {
  $('room').hidden = false;
  $('f-say').onsubmit = async e => {
    e.preventDefault();
    const text = $('say').value.trim(), b = $('f-say').querySelector('button'); if (!text || b.disabled) return;
    say('s-msg', ''); b.disabled = true;
    if (await act('say', { text }, 's-msg')) $('say').value = '';
    b.disabled = false; $('say').focus();
  };
  $('b-copy').onclick = async () => { try { await navigator.clipboard.writeText($('r-url').value); $('b-copy').textContent = 'Copied ✓'; setTimeout(() => { $('b-copy').textContent = 'Copy link'; }, 2000); } catch (e) { $('r-url').select(); } };
  if (navigator.share) $('b-share').onclick = () => navigator.share({ title: R.name, text: `Join my room “${R.name}” on CheckBlitz!`, url: $('r-url').value }).catch(() => {}); else $('b-share').hidden = true;
  $('b-any').onclick = () => challengeDialog(null);
  $('room').addEventListener('click', async e => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const { act: a, name, game, id } = b.dataset;
    if (a === 'challenge') return challengeDialog(name);
    if (a === 'msg') return messageDialog(+id);
    if (a === 'accept') { b.disabled = true; try { await api(`/api/online/${game}/join`, {}); location.href = '/play/' + game; } catch (er) { alert(er.message); poll(); } return; }
    if (a === 'remove' && !confirm(`Remove ${name} from the room? They can’t come back unless you let them.`)) return;
    if (a === 'leave' && !confirm('Leave this room?')) return;
    if (a === 'delete' && !confirm('Delete this room and its chat for everyone? This can’t be undone.')) return;
    if (a === 'code' && !confirm('Make a new link and code? The old ones stop working.')) return;
    b.disabled = true; await act(a, { name, game }); b.disabled = false;
  });
  $('over').addEventListener('click', e => { if (e.target === $('over') || e.target.closest('[data-close]')) closeDialog(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDialog(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden || gone) schedule(); else { quiet = 0; reload().then(schedule); } });
  await poll();
}
const link = location.pathname.match(/^\/room\/([^/]+)$/);
if (link) invite(link[1]); else if (rid()) room(); else home();
