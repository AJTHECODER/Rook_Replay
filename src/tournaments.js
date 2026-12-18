// CheckBlitz: friend tournaments (round robin). /tournaments lists yours and makes new ones;
// /tournaments/<id> shows the players, standings and games. Games are ordinary online games (/play/<id>).
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TCS = [['3+2', '3 + 2'], ['5+0', '5 min'], ['5+3', '5 + 3'], ['10+0', '10 min'], ['10+5', '10 + 5'], ['15+10', '15 + 10'], ['30+0', '30 min'], ['0+0', 'No clock']];
const tcText = (base, inc) => base ? `${base / 60000}+${inc / 1000}` : 'no clock';
const half = x => (Math.floor(x) || (x % 1 ? '' : '0')) + (x % 1 ? '½' : '');

async function api(url, body) {
  const r = await fetch(url, body ? { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { credentials: 'same-origin' });
  if (r.status === 401) { location.href = '/login?signup=1&next=' + encodeURIComponent(location.pathname); throw new Error('login'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong.');
  return j;
}

// ---------------------------------------------------------------- list + create
async function home() {
  $('home').hidden = false;
  $('n-tc').innerHTML = TCS.map(([v, l]) => `<option value="${v}"${v === '5+3' ? ' selected' : ''}>${l}</option>`).join('');
  $('n-max').innerHTML = [3, 4, 5, 6, 7, 8, 9, 10].map(n => `<option${n === 8 ? ' selected' : ''}>${n}</option>`).join('');
  $('n-go').onclick = async () => {
    const [m, i] = $('n-tc').value.split('+').map(Number);
    $('n-go').disabled = true;
    try {
      const j = await api('/api/tournaments', { name: $('n-name').value, minutes: m, increment: i, maxPlayers: +$('n-max').value, variant: $('n-variant').value, double: $('n-double').checked });
      location.href = '/tournaments/' + j.id;
    } catch (e) { alert(e.message); $('n-go').disabled = false; }
  };
  try {
    const j = await api('/api/tournaments');
    const label = { joining: 'Waiting for players', playing: 'In progress', finished: 'Finished' };
    $('mine').innerHTML = j.tournaments.map(t => `<div class="t"><span><b>${esc(t.name)}</b><br><span class="muted small">${t.players} players · ${tcText(t.base, t.inc)}${t.variant === 'chess960' ? ' · 960' : ''}</span></span>
      <span class="row" style="margin:0"><span class="tag ${t.status}">${label[t.status]}</span><a class="btn" href="/tournaments/${t.id}">Open</a></span></div>`).join('')
      || '<span class="muted small">No tournaments yet. Make one above, or ask a friend for their tournament link.</span>';
  } catch (e) { $('mine').textContent = e.message; }
}

// ---------------------------------------------------------------- one tournament
let T = null, pollT = null;
const tid = () => location.pathname.split('/')[2];
function render() {
  const t = T;
  document.title = t.name + ' · CheckBlitz';
  $('t-name').textContent = '🏆 ' + t.name;
  const label = { joining: 'Waiting for players to join', playing: 'In progress', finished: 'Finished' }[t.status];
  $('t-sub').textContent = `${label} · ${t.players.length} of ${t.maxPlayers} players · ${tcText(t.base, t.inc)}${t.variant === 'chess960' ? ' · Chess960' : ''}${t.double ? ' · everyone twice' : ''} · made by ${t.creator}`;
  const top = t.standings[0];
  $('t-winner').hidden = !(t.status === 'finished' && top && top.played);
  if (top) $('t-winner').textContent = `🥇 Winner: ${t.standings.filter(p => p.rank === 1).map(p => p.name).join(' and ')} with ${half(top.pts)} points`;

  // Join / leave
  const jb = $('t-joinbox');
  if (t.status === 'joining' && !t.joined) {
    jb.hidden = false;
    jb.innerHTML = t.players.length >= t.maxPlayers ? '<b>This tournament is full.</b>'
      : `<b>${esc(t.creator)} invited you to this tournament.</b><div class="row"><button class="primary" id="b-join">Join the tournament</button></div>`;
    const b = $('b-join'); if (b) b.onclick = () => act('join');
  } else if (t.status === 'joining' && t.joined && !t.isCreator) {
    jb.hidden = false; jb.innerHTML = `<b>You're in! ✅</b><div class="small muted">The games start when ${esc(t.creator)} starts the tournament. Keep this page open or come back later.</div><div class="row"><button class="danger" id="b-leave">Leave</button></div>`;
    $('b-leave').onclick = () => act('leave');
  } else jb.hidden = true;

  $('t-invite').hidden = t.status !== 'joining';
  $('t-url').value = location.origin + '/tournaments/' + t.id;

  // Standings
  $('t-table').innerHTML = t.standings.map(p => `<tr class="${p.name === t.you ? 'me' : ''}"><td>${p.rank}</td><td><a href="/profile?u=${encodeURIComponent(p.name)}">${esc(p.name)}</a>${p.rank === 1 && t.status === 'finished' && p.played ? ' 🥇' : ''}</td><td class="n">${p.played}</td><td class="n">${p.w}</td><td class="n">${p.d}</td><td class="n">${p.l}</td><td class="n pts">${half(p.pts)}</td><td class="n">${half(p.sb)}</td></tr>`).join('');

  // Creator controls
  const ad = $('t-admin');
  if (t.isCreator && t.status !== 'finished') {
    ad.hidden = false;
    ad.innerHTML = t.status === 'joining'
      ? `<h2>Start</h2><div class="small">When everyone has joined, start the tournament. It needs at least 3 players.${t.players.length >= 3 ? ` There will be ${games(t.players.length, t.double)} games.` : ''}</div>
         <div class="row"><button class="primary" id="b-start"${t.players.length < 3 ? ' disabled' : ''}>Start the tournament</button><button class="danger" id="b-cancel">Cancel tournament</button></div>`
      : `<h2>Finish early</h2><div class="small">The tournament finishes by itself when all games are over. You can also end it now: games that haven't started are cancelled.</div><div class="row"><button class="danger" id="b-finish">End the tournament now</button></div>`;
    if ($('b-start')) $('b-start').onclick = () => act('start');
    if ($('b-cancel')) $('b-cancel').onclick = async () => { if (!confirm('Cancel this tournament? Everyone who joined is removed.')) return; await api(`/api/tournaments/${t.id}/finish`, {}); location.href = '/tournaments'; };
    if ($('b-finish')) $('b-finish').onclick = () => { if (confirm('End the tournament now?')) act('finish'); };
  } else ad.hidden = true;

  // Games by round
  if (!t.games.length) {
    $('t-games').innerHTML = `<span class="muted small">${t.status === 'joining' ? 'The games appear here when the tournament starts. Players: ' + t.players.map(esc).join(', ') : 'No games.'}</span>`;
  } else {
    const rounds = [...new Set(t.games.map(g => g.round))].sort((a, b) => a - b);
    const myNext = t.games.find(g => g.mine && g.status === 'active');
    $('t-games').innerHTML = (myNext ? `<div class="row" style="margin:0 0 6px"><a class="btn primary" href="/play/${myNext.id}">▶ Play your next game: ${esc(myNext.white === t.you ? myNext.black : myNext.white)}</a></div>` : '')
      + rounds.map(r => `<div class="round">Round ${r}</div>` + t.games.filter(g => g.round === r).map(g => {
        const res = g.status === 'finished' ? (g.result === '1/2-1/2' ? '½–½' : g.result.replace('-', '–')) : g.status === 'aborted' ? '—' : g.plies >= 2 ? '…' : 'vs';
        const link = g.status === 'active' ? (g.mine ? `<a class="btn${g.plies < 2 ? ' primary' : ''}" href="/play/${g.id}">${g.plies < 2 ? 'Play' : 'Continue'}</a>` : g.plies >= 2 ? `<a class="btn" href="/play/${g.id}">Watch</a>` : '<span class="muted small">Not started</span>')
          : g.status === 'aborted' ? '<span class="muted small">Not played</span>' : `<a class="btn" href="/play/${g.id}">View</a>`;
        return `<div class="g ${g.mine ? 'mine' : ''}"><span>⚪ ${esc(g.white)}</span><span class="res">${res}</span><span>⚫ ${esc(g.black)}</span><span style="margin-left:auto">${link}</span></div>`;
      }).join('')).join('');
  }
}
const games = (n, dbl) => n * (n - 1) / 2 * (dbl ? 2 : 1);
async function act(action) {
  try {
    const j = await api(`/api/tournaments/${tid()}/${action}`, {});
    if (j.deleted) { location.href = '/tournaments'; return; }
    T = j; render();
  } catch (e) { alert(e.message); }
}
async function load() {
  try { T = await api(`/api/tournaments/${tid()}`); render(); }
  catch (e) { if (e.message !== 'login') { $('t-name').textContent = e.message; } }
  clearTimeout(pollT);
  if (!T || T.status !== 'finished') pollT = setTimeout(() => { if (!document.hidden) load(); else pollT = setTimeout(load, 15000); }, 10000);
}
async function tour() {
  $('tour').hidden = false;
  $('t-copy').onclick = async () => { try { await navigator.clipboard.writeText($('t-url').value); $('t-copy').textContent = 'Copied ✓'; setTimeout(() => $('t-copy').textContent = 'Copy link', 2000); } catch (e) { $('t-url').select(); } };
  $('t-share').onclick = async () => { try { await navigator.share({ title: T ? T.name : 'Chess tournament', text: 'Join my chess tournament on CheckBlitz!', url: $('t-url').value }); } catch (e) {} };
  if (!navigator.share) $('t-share').hidden = true;
  document.addEventListener('visibilitychange', () => { if (!document.hidden && T && T.status !== 'finished') load(); });
  await load();
}
if (/^\/tournaments\/[A-Za-z0-9_-]+$/.test(location.pathname)) tour(); else home();
