// Puzzle duels: /duel makes a link, /duel/<id> plays one. The server (src/duels.js) keeps the time and checks the moves;
// the clock on this page only shows what the server measures.
import { mountPuzzle, MINI_CSS } from './minipuzzle.js';
import { esc } from './school-drill.js';
import { DAYS, LEVELS, LIMIT, PENALTY, PUZZLES, clockText } from './duel-core.js';

const $ = id => document.getElementById(id), root = $('root');
const D = $('du-data') ? JSON.parse($('du-data').textContent) : { gone: true };
let V = D, ctl = null, tick = 0, poll = 0;

async function api(path, data) {
  const stop = new AbortController(), limit = setTimeout(() => stop.abort(), 20000); // a connection can go silent without ending
  let r;
  try { r = await fetch('/api/duels' + path, { credentials: 'same-origin', signal: stop.signal, ...(data ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : {}) }); }
  catch (e) { throw new Error('No connection. Please try again.'); }
  finally { clearTimeout(limit); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'That didn’t work. Please try again.'), { out: !!j.out });
  return j;
}
// Shows a screen. focus: after pressing a button, so a screen reader and the keyboard start at its heading.
function screen(html, focus) {
  clearInterval(tick); clearTimeout(poll); ctl = null; root.innerHTML = html;
  if (focus) { const h = root.querySelector('h1'); h.tabIndex = -1; h.focus({ preventScroll: true }); scrollTo(0, 0); }
}
// What went wrong. The login can run out between two puzzles: then with the way back in.
function tell(box, e) {
  box.textContent = e.message;
  if (e.out) box.insertAdjacentHTML('beforeend', ` <a href="/login?login=1&next=/duel/${V.id}">Log in to go on</a>`);
}
// Runs what a button does: once at a time, with the problem written next to it.
function press(id, run) {
  $(id).onclick = async () => {
    const b = $(id), msg = $('msg'); b.disabled = true; if (msg) msg.textContent = '';
    try { await run(); } catch (e) { if (msg) tell(msg, e); } finally { b.disabled = false; }
  };
}
const RULES = `Everyone gets the same ${PUZZLES} puzzles and has one go, whenever they like. The least time wins. A wrong move costs ${PENALTY} seconds, so look before you move.`;

// ---------------------------------------------------------------- /duel
async function home() {
  screen(`<div class="one"><section class="panel"><h1>Puzzle duel</h1><p>${RULES}</p>
    <fieldset class="levels"><legend>How hard?</legend>${Object.entries(LEVELS).map(([id, name]) => `<label><input type="radio" name="level" value="${id}"${id === 'easy' ? ' checked' : ''}>${name}</label>`).join('')}</fieldset>
    ${D.member ? '<button class="primary" type="button" id="b-make">Make a duel</button>' : '<a class="btn primary" href="/login?signup=1&next=/duel">Sign up or log in</a><p class="small muted" style="margin:10px 0 0">You need a free account to make a duel. Friends who open your link don’t.</p>'}
    <p class="bad" id="msg" role="alert" style="margin:10px 0 0"></p></section><section class="panel list" id="list" hidden></section></div>`);
  if (!D.member) { root.querySelector('.levels').hidden = true; return; }
  press('b-make', async () => { const { id } = await api('', { level: root.querySelector('.levels :checked').value }); location.href = '/duel/' + id; });
  const { duels } = await api('').catch(() => ({ duels: [] }));
  if (!duels.length || !$('list')) return;
  $('list').hidden = false;
  $('list').innerHTML = '<h2>Your duels</h2>' + duels.map(d => `<a href="/duel/${d.id}"><b>${LEVELS[d.level]}${d.own ? '' : ` <span class="muted">from ${esc(d.maker)}</span>`}</b>
    <span class="small muted">${new Date(d.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · ${!d.played ? 'you haven’t finished' : d.others ? `${d.others} other${d.others === 1 ? '' : 's'} finished` : 'waiting for friends'}</span></a>`).join('');
}

// ---------------------------------------------------------------- the link
const shareBox = first => {
  const url = `${location.origin}/duel/${V.id}`, text = `Puzzle duel! ${PUZZLES} chess puzzles, the same for both of us. Who is faster? You don’t need an account: ${url}`;
  return `<section class="panel"><h2>${first ? 'Send this link to your friends' : 'The link'}</h2><input class="link" id="url" readonly aria-label="Link to the duel" value="${esc(url)}">
    <div class="row"><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">Send on WhatsApp</a><button type="button" id="b-copy">Copy link</button>${navigator.share ? '<button type="button" id="b-share">Share…</button>' : ''}</div></section>`;
};
function shareButtons() {
  const url = $('url').value;
  $('b-copy').onclick = async () => { try { await navigator.clipboard.writeText(url); $('b-copy').textContent = 'Copied ✓'; } catch (e) { $('url').select(); } };
  if ($('b-share')) $('b-share').onclick = () => navigator.share({ title: 'Puzzle duel', text: `${PUZZLES} chess puzzles, the same for both of us. Who is faster?`, url }).catch(() => {});
}

// ---------------------------------------------------------------- before and between the puzzles
const names = list => list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0];
function lobby(focus) {
  const n = V.you ? V.you.results.length : 0, done = (V.players || []).filter(p => p.done && !p.you).map(p => esc(p.name));
  screen(`<div class="one"><section class="panel"><h1>${V.own ? 'Your puzzle duel' : `${esc(V.maker)} wants a puzzle duel with you`}</h1>
    <p>${n ? `You have done ${n} of ${PUZZLES} puzzles. The clock is standing still.` : RULES}</p>
    <p class="muted">${LEVELS[V.level]} puzzles.${done.length ? ` Finished already: ${done.length > 4 ? `${done.length} players` : names(done)}.` : ''}</p>
    <button class="primary" type="button" id="b-start">${n ? 'Next puzzle' : 'Start'}</button>
    <p class="small muted" style="margin:10px 0 0">The clock starts when you see the puzzle, and it goes on if you close the page.</p><p class="bad" id="msg" role="alert" style="margin:0"></p></section>${V.own ? shareBox(true) : ''}</div>`, focus);
  press('b-start', next);
  if (V.own) shareButtons();
}
const show = focus => V.puzzle ? puzzle(focus) : V.you && V.you.done ? results(focus) : lobby(focus);
async function next() { V = await api(`/${V.id}/start`, { going: !!(V.you && V.you.results.length) }); if (V.answer) V.answer = null; show(true); }

// ---------------------------------------------------------------- a puzzle
const chips = (list, now) => `<ol class="set">${Array.from({ length: PUZZLES }, (_, i) => {
  const r = list[i];
  return r ? `<li class="${r[0] ? 'ok' : 'no'}" aria-label="Puzzle ${i + 1}: ${r[0] ? 'solved in' : 'not solved,'} ${clockText(r[1])}">${r[0] ? '✓' : '✗'} ${clockText(r[1])}</li>` : `<li${i === now ? ' class="now"' : ''} aria-label="Puzzle ${i + 1}">${i + 1}</li>`;
}).join('')}</ol>`;
function puzzle(focus) {
  const n = V.you.results.length;
  screen(`<div class="play"><div id="board"></div><section class="panel"><div class="top"><h1>Puzzle ${n + 1} of ${PUZZLES}</h1><div class="clock" id="clock" role="timer"></div></div>
    <div id="chips">${chips(V.you.results, n)}</div><p id="status" class="status" role="status"></p><div class="row" id="acts"><button type="button" id="b-giveup">Give up</button></div></section></div>`, focus);
  const status = (t, kind = '') => { $('status').textContent = t; $('status').className = 'status ' + kind; }, wrong = e => { status('', 'bad'); tell($('status'), e); };
  let ver = V.you.ver, from = 0, over = false, asking = false;
  const sync = used => { from = performance.now() - used * 1000; }, used = () => Math.min(LIMIT, (performance.now() - from) / 1000);
  const draw = () => { $('clock').textContent = clockText(used()); if (used() >= LIMIT && !over && !asking) timeUp(); };
  sync(V.puzzle.used);

  function end(v, solved, answer) {
    over = true; clearInterval(tick); V = v; V.answer = null;
    const mine = V.you.results[n];
    $('clock').textContent = clockText(mine[1]); $('chips').innerHTML = chips(V.you.results, -1);
    if (!solved) { if (answer && !ctl.state.busy) ctl.stop(answer[0]); else ctl.stop(); }
    status(solved ? `Solved in ${clockText(mine[1])}!` : `Not solved, so it counts as ${clockText(LIMIT)}.${answer && !ctl.state.busy ? ' The board shows the right move.' : ''}`, solved ? 'good' : 'bad');
    $('acts').innerHTML = `<button class="primary" type="button" id="b-next">${V.you.done ? 'See the results' : 'Next puzzle'}</button><span class="small muted">${V.you.done ? '' : 'The clock is standing still.'}</span><p class="bad" id="msg" role="alert" style="margin:0"></p>`;
    press('b-next', async () => { if (V.you.done) show(true); else await next(); });
  }
  // The server knows more than this page does: another tab, or a move whose answer got lost.
  const stale = v => { V = v; show(false); };
  async function timeUp() {
    asking = true;
    try { const v = await api('/' + V.id); if (v.puzzle) sync(v.puzzle.used); else if (!v.you) throw Object.assign(new Error('You are logged out. Your puzzles so far are kept.'), { out: true }); else if (v.you.results.length === n + 1) { const won = !!v.you.results[n][0]; if (won) ctl.stop(); end(v, won, v.answer); } // solved in another tab, or the answer got lost
       else stale(v); }
    catch (e) { wrong(e); await new Promise(r => setTimeout(r, 2000)); } finally { asking = false; }
  }
  ctl = mountPuzzle($('board'), { fen: V.puzzle.fen, moves: [V.puzzle.last] }, {
    drag: true, onStatus: status,
    async check(uci) {
      if (over) return null;
      asking = true;
      try {
        const r = await api(`/${V.id}/move`, { uci, ver });
        if (r.stale) { over = true; setTimeout(() => stale(r.view), 0); return null; }
        ver = r.view.you.ver;
        if (r.view.puzzle) sync(r.view.puzzle.used);
        if (r.right && r.end) setTimeout(() => end(r.view, true), 0);
        else if (!r.right && r.answer) { over = true; setTimeout(() => end(r.view, false, r.answer), 750); }
        else if (!r.right) { status(`Not the best move: ${PENALTY} seconds more. Try again.`, 'bad'); $('clock').classList.add('hit'); setTimeout(() => $('clock') && $('clock').classList.remove('hit'), 900); }
        return r;
      } catch (e) { wrong(e); return null; } finally { asking = false; }
    },
  });
  window.__du = { get state() { return ctl.state; } };
  $('b-giveup').onclick = async () => {
    const b = $('b-giveup');
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = `Give up? It counts as ${clockText(LIMIT)}`; return; }
    if (asking) return;
    asking = true; b.disabled = true;
    try { const r = await api(`/${V.id}/giveup`, { ver }); if (r.stale) stale(r.view); else end(r.view, false, r.answer); }
    catch (e) { wrong(e); b.disabled = false; } finally { asking = false; }
  };
  draw(); tick = setInterval(draw, 200);
}

// ---------------------------------------------------------------- the results
function results(focus, looks = 0) {
  const done = V.players.filter(p => p.done), busy = V.players.filter(p => !p.done), me = done.find(p => p.you), first = done.filter(p => p.place === 1);
  const title = done.length < 2 ? `Your time: ${clockText(me.total)}` : me.place > 1 ? `${names(first.map(p => esc(p.name)))} ${first.length > 1 ? 'were' : 'was'} faster` : first.length > 1 ? 'The same time!' : done.length > 2 ? '🏆 You are the fastest!' : '🏆 You won!';
  screen(`<div class="one"><section class="panel"><h1>${title}</h1>${done.length < 2 ? `<p>Nobody else has finished yet. ${V.own ? 'Send your friends the link, then' : 'Come back to'} see your times next to each other here.</p>` : ''}
    ${done.map(p => `<div class="who${p.you ? ' you' : ''}"><div class="name"><span class="place">${done.length > 1 ? p.place + '.' : ''}</span><b>${p.you ? 'You' : esc(p.name)}</b><span class="total">${clockText(p.total)}</span></div>${chips(p.results, -1)}</div>`).join('')}
    ${busy.length ? `<p class="muted small" style="margin:10px 0 0">Not finished yet: ${busy.length > 4 ? `${busy.length} players` : names(busy.map(p => esc(p.name)))}.</p>` : ''}
    ${V.member ? '<div class="row" style="margin-top:16px"><a class="btn primary" href="/duel">New duel</a></div>' : `<p class="small" style="margin:14px 0 0">Want to keep this and make your own duel? <a href="/login?signup=1&ref=${encodeURIComponent(V.maker)}&next=/duel/${V.id}">Make a free account</a>.</p>`}</section>${shareBox(V.own && done.length < 2)}</div>`, focus);
  shareButtons();
  // New results come in by themselves for a while.
  const look = () => { poll = setTimeout(async () => {
    if (document.hidden) return look();
    const v = await api('/' + V.id).catch(() => null);
    if (v && v.players && JSON.stringify(v.players) !== JSON.stringify(V.players)) { V = v; return results(false, looks); }
    if (++looks < 60) look();
  }, 10000); };
  look();
}

document.head.insertAdjacentHTML('beforeend', `<style>${MINI_CSS}</style>`);
if (D.gone) screen(`<div class="one"><section class="panel"><h1>This duel isn’t here any more</h1><p>A duel’s link works for ${DAYS} days.</p><a class="btn primary" href="/duel">Make a duel</a></section></div>`);
else if (D.home) home();
else show();
