// CheckBlitz: friend tournaments (round robin). /tournaments lists yours and makes new ones;
// /tournaments/<id> shows the players, standings and games, or a team battle between two rooms or two clubs. Games are ordinary online games (/play/<id>).
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TCS = [['3+2', '3 + 2'], ['5+0', '5 min'], ['5+3', '5 + 3'], ['10+0', '10 min'], ['10+5', '10 + 5'], ['15+10', '15 + 10'], ['30+0', '30 min'], ['0+0', 'No clock']];
const tcText = (base, inc) => base ? `${base / 60000}+${inc / 1000}` : 'no clock';
const pts = n => `${half(n)} ${n > 1 || n === 0 ? 'points' : 'point'}`;
const half = x => (Math.floor(x) || (x % 1 ? '' : '0')) + (x % 1 ? '½' : '');

async function api(url, body) {
  const r = await fetch(url, body ? { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { credentials: 'same-origin' }).catch(() => { throw new Error('No internet connection. Please check it and try again.'); });
  if (r.status === 401) { location.href = '/login?signup=1&next=' + encodeURIComponent(location.pathname); throw new Error('login'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong.'), { status: r.status });
  return j;
}

// ---------------------------------------------------------------- list + create
async function home() {
  // Back from the next page, which some browsers keep in memory: the buttons work again and the page looks afresh.
  addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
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
    $('mine').innerHTML = j.tournaments.map(t => `<div class="t"><span><b>${t.battle ? '⚔ ' : ''}${esc(t.name)}</b><br><span class="muted small">${t.battle ? 'Team battle · ' : ''}${t.players} players · ${tcText(t.base, t.inc)}${t.variant === 'chess960' ? ' · 960' : ''}</span></span>
      <span class="row" style="margin:0"><span class="tag ${t.status}">${label[t.status]}</span><a class="btn" href="/tournaments/${t.id}">Open</a></span></div>`).join('')
      || '<span class="muted small">No tournaments yet. Make one above, or ask a friend for their tournament link.</span>';
  } catch (e) { $('mine').textContent = e.message; }
}

// ---------------------------------------------------------------- one tournament
let T = null, pollT = null;
const homeOf = r => (r.club ? '/clubs/' : '/rooms/') + r.id;
const tid = () => location.pathname.split('/')[2];
// Drawn again every few seconds: someone who uses the keyboard keeps their place.
function render() {
  const id = document.activeElement && document.activeElement.id;
  draw();
  if (id && document.activeElement === document.body && $(id)) $(id).focus({ preventScroll: true });
}
function draw() {
  const t = T;
  $('tour').hidden = !!t.battle; $('battle').hidden = !t.battle;
  if (t.battle) return renderBattle();
  if (t.room) $('t-back').innerHTML = `<a href="${homeOf(t.room)}">← ${esc(t.room.name)}</a>`;
  document.title = t.name + ' · CheckBlitz';
  $('t-name').textContent = '🏆 ' + t.name;
  const label = { joining: 'Waiting for players to join', playing: 'In progress', finished: 'Finished' }[t.status];
  $('t-sub').textContent = `${label} · ${t.players.length} of ${t.maxPlayers} players · ${tcText(t.base, t.inc)}${t.variant === 'chess960' ? ' · Chess960' : ''}${t.double ? ' · everyone twice' : ''} · made by ${t.creator}`;
  const top = t.standings[0];
  $('t-winner').hidden = !(t.status === 'finished' && top && top.played);
  if (top) $('t-winner').textContent = `🥇 Winner: ${t.standings.filter(p => p.rank === 1).map(p => p.name).join(' and ')} with ${pts(top.pts)}`;

  // Join / leave
  const jb = $('t-joinbox');
  if (t.status === 'joining' && !t.joined) {
    jb.hidden = false;
    jb.innerHTML = t.players.length >= t.maxPlayers ? '<b>This tournament is full.</b>'
      : `<b>${esc(t.creator)} invited you to this tournament.</b><div class="row"><button class="primary" id="b-join">Join the tournament</button></div>`;
    const b = $('b-join'); if (b) b.onclick = () => act('join');
  } else if (t.status === 'joining' && t.joined && !t.isCreator) {
    jb.hidden = false; jb.innerHTML = `<b>You're in! ✅</b><div class="small muted">The games start when ${esc(t.runner)} starts the tournament. Keep this page open or come back later.</div><div class="row"><button class="danger" id="b-leave">Leave</button></div>`;
    $('b-leave').onclick = () => act('leave');
  } else jb.hidden = true;

  $('t-invite').hidden = t.status !== 'joining' || t.inRoom; // a room's tournament is for the people in the room
  $('t-url').value = location.origin + '/tournaments/' + t.id;

  // Standings
  $('t-table').innerHTML = t.standings.map(p => `<tr class="${p.name === t.you ? 'me' : ''}"><td>${p.rank}</td><td><a href="/profile?u=${encodeURIComponent(p.name)}">${esc(p.name)}</a>${p.rank === 1 && t.status === 'finished' && p.played ? ' 🥇' : ''}</td><td class="n">${p.played}</td><td class="n">${p.w}</td><td class="n">${p.d}</td><td class="n">${p.l}</td><td class="n pts">${half(p.pts)}</td><td class="n">${half(p.sb)}</td></tr>`).join('');

  // Creator controls
  const ad = $('t-admin');
  if (t.canRun && t.status !== 'finished') {
    ad.hidden = false;
    ad.innerHTML = t.status === 'joining'
      ? `<h2>Start</h2><div class="small">When everyone has joined, start the tournament. It needs at least 3 players.${t.players.length >= 3 ? ` There will be ${games(t.players.length, t.double)} games.` : ''}</div>
         <div class="row"><button class="primary" id="b-start"${t.players.length < 3 ? ' disabled' : ''}>Start the tournament</button><button class="danger" id="b-cancel">Cancel tournament</button></div>`
      : `<h2>Finish early</h2><div class="small">The tournament finishes by itself when all games are over. You can also end it now: games that haven't started are cancelled, and games still being played no longer count.</div><div class="row"><button class="danger" id="b-finish">End the tournament now</button></div>`;
    if ($('b-start')) $('b-start').onclick = () => act('start');
    if ($('b-cancel')) $('b-cancel').onclick = async () => { if (!confirm('Cancel this tournament? Everyone who joined is removed.')) return; act('finish'); };
    if ($('b-finish')) $('b-finish').onclick = () => { if (confirm('End the tournament now?')) act('finish'); };
  } else ad.hidden = true;

  // Games by round
  if (!t.games.length) {
    $('t-games').innerHTML = `<span class="muted small">${t.status === 'joining' ? 'The games appear here when the tournament starts. Players: ' + t.players.map(esc).join(', ') : 'No games.'}</span>`;
  } else {
    $('t-games').innerHTML = gamesHtml(t);
  }
}
function gamesHtml(t) {
  const rounds = [...new Set(t.games.map(g => g.round))].sort((a, b) => a - b);
  const myNext = t.games.find(g => g.mine && g.status === 'active');
  return (myNext ? `<div class="row" style="margin:0 0 6px"><a class="btn primary" href="/play/${myNext.id}">▶ Play your next game: ${esc(myNext.white === t.you ? myNext.black : myNext.white)}</a></div>` : '')
    + rounds.map(r => `<div class="round">Round ${r}</div>` + t.games.filter(g => g.round === r).map(g => {
      const res = g.status === 'finished' ? (g.result === '1/2-1/2' ? '½–½' : g.result.replace('-', '–')) : g.status === 'aborted' ? '—' : g.plies >= 2 ? '…' : 'vs';
      const link = g.status === 'active' ? (g.mine ? `<a class="btn${g.plies < 2 ? ' primary' : ''}" href="/play/${g.id}">${g.plies < 2 ? 'Play' : 'Continue'}</a>` : g.plies >= 2 ? `<a class="btn" href="/play/${g.id}">Watch</a>` : '<span class="muted small">Not started</span>')
        : g.late ? `<span class="muted small">Finished after the end: doesn’t count</span> <a class="btn" href="/play/${g.id}">View</a>`
        : g.status === 'aborted' ? '<span class="muted small">Not played</span>' : `<a class="btn" href="/play/${g.id}">View</a>`;
      return `<div class="g ${g.mine ? 'mine' : ''}"><span>⚪ ${esc(g.white)}</span><span class="res">${res}</span><span>⚫ ${esc(g.black)}</span><span style="margin-left:auto">${link}</span></div>`;
    }).join('')).join('');
}
const games = (n, dbl) => n * (n - 1) / 2 * (dbl ? 2 : 1);
// ---------------------------------------------------------------- a team battle between two rooms or two clubs
function renderBattle() {
  const t = T, [a, b] = t.teams, going = t.status !== 'joining', w = t.club ? 'club' : 'room';
  document.title = t.name + ' · CheckBlitz';
  $('b-back').innerHTML = t.room ? `<a href="${homeOf(t.room)}">← ${esc(t.room.name)}</a>` : '<a href="/tournaments">← All tournaments</a>';
  $('b-a').textContent = a.name; $('b-b').textContent = b.name || `Your ${w}?`;
  $('b-score').textContent = going ? `${half(a.score)} – ${half(b.score)}` : 'vs';
  $('b-sub').textContent = `Team battle · ${tcText(t.base, t.inc)}${t.variant === 'chess960' ? ' · Chess960' : ''} · ${t.perPlayer === 1 ? '1 game' : t.perPlayer + ' games'} each`
    + (t.status === 'playing' ? ` · until ${new Date(t.ends).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : '');
  $('b-winner').hidden = t.status !== 'finished';
  $('b-winner').textContent = a.score === b.score ? 'It’s a draw!' : `🏆 ${(a.score > b.score ? a : b).name} won!`;

  const box = $('b-box'), typing = $('b-room') && $('b-room').value;
  box.hidden = going;
  if (!going) {
    const mine = t.teams.filter(x => x.yours), few = mine.some(x => x.players.length < t.teamMin);
    let h = '';
    if (t.waiting && t.choices.length) h += `<h2>Do you want to play?</h2><div>Choose your ${w} to play against <b>${esc(a.name)}</b>${a.owner ? ` (${t.club ? 'led' : 'made'} by ${esc(a.owner)})` : ''}. Then people in your ${w} can join your team. The two teams see each other’s usernames, but not each other’s chat.</div>
      <div class="row"><select id="b-room" aria-label="Your ${w}" style="width:auto;max-width:100%">${t.choices.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select><button class="primary" data-b="accept">Play with this ${w}</button></div>`;
    else if (t.waiting && t.outside) h += `<h2>A team battle</h2><div><b>${esc(a.name)}</b> is looking for another ${w} to play against. Only someone who has made a ${w} can say yes: send them this link, or make a ${w} and then open this link again.</div><div class="row"><a class="btn primary" href="/${w}s">Make a ${w}</a></div>`;
    else if (t.waiting) h += `<h2>Waiting for another ${w}</h2><div>Send the link to this page to someone who has made another ${w}.</div>`;
    else h += `<h2>Getting ready</h2><div>${t.teams.some(x => x.ready) ? t.teams.filter(x => x.ready).map(x => esc(x.name)).join(' and ') + ' is ready. ' : ''}The games begin when both teams are ready. Each team needs at least ${t.teamMin} players.</div>`;
    const btn = [];
    if (!t.joined) for (const [i, x] of t.teams.entries()) if (x.member) btn.push(`<button class="primary" data-b="join" data-team="${i}">Play for ${esc(x.name)}</button>`);
    if (!t.waiting && mine.some(x => !x.ready)) btn.push(`<button class="primary" data-b="ready"${few ? ' disabled' : ''}>Our team is ready</button>`);
    if (t.joined) btn.push('<button data-b="leave">Step out</button>');
    if (mine.length) btn.push('<button class="danger" data-b="finish">Cancel the battle</button>');
    box.innerHTML = h + (btn.length ? `<div class="row">${btn.join('')}</div>` : '');
    if (typing && $('b-room')) $('b-room').value = typing;
    box.querySelectorAll('[data-b]').forEach(x => x.onclick = () => {
      if (x.dataset.b === 'finish' && !confirm('Cancel this team battle?')) return;
      act(x.dataset.b, { team: +x.dataset.team || 0, room: $('b-room') ? $('b-room').value : undefined });
    });
  }
  $('b-more').hidden = !!t.outside;
  $('b-teams').innerHTML = t.teams.filter(x => x.name).map(x => `<section class="card"><h2>${esc(x.name)}${going ? ` · ${half(x.score)}` : x.ready ? ' · ready ✓' : ''}</h2>${x.players.length ? `<table class="tbl"><thead><tr><th>Player</th><th class="n">Played</th><th class="n">W</th><th class="n">D</th><th class="n">L</th><th class="n">Points</th></tr></thead><tbody>${x.players.map(p => `<tr class="${p.name === t.you ? 'me' : ''}"><td><a href="/profile?u=${encodeURIComponent(p.name)}">${esc(p.name)}</a></td><td class="n">${p.played}</td><td class="n">${p.w}</td><td class="n">${p.d}</td><td class="n">${p.l}</td><td class="n pts">${half(p.pts)}</td></tr>`).join('')}</tbody></table>` : '<span class="muted small">Nobody has joined yet.</span>'}</section>`).join('');
  $('b-games').innerHTML = t.games.length ? gamesHtml(t) : '<span class="muted small">The games appear here when both teams are ready.</span>';
}
async function act(action, body) {
  try {
    const j = await api(`/api/tournaments/${tid()}/${action}`, body || {});
    if (j.deleted) { location.href = T.room ? homeOf(T.room) : '/tournaments'; return; }
    T = j; render();
  } catch (e) { alert(e.message); }
}
async function load() {
  try {
    T = await api(`/api/tournaments/${tid()}`);
    if (T.arena) { location.replace('/holiday?t=' + tid()); return; }
    render();
  }
  catch (e) {
    if (e.message === 'login') return;
    if (e.status === 404) { // cancelled, or never there
      const was = T; clearTimeout(pollT); T = null; $('battle').hidden = true; $('tour').hidden = false;
      for (const el of $('tour').children) if (el.id !== 't-back' && !el.contains($('t-name'))) el.hidden = true;
      $('t-name').textContent = was ? 'This tournament was cancelled.' : e.message; return;
    }
    if (e.status === 403) { // taken out of its club or room while the page was open
      clearTimeout(pollT); T = null; $('battle').hidden = true; $('tour').hidden = false;
      for (const el of $('tour').children) if (el.id !== 't-back' && !el.contains($('t-name'))) el.hidden = true;
      $('t-name').textContent = e.message; return;
    }
    if (!T) $('t-name').textContent = e.message;
  }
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
