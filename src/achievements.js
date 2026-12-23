// CheckBlitz achievements: every badge, grouped, with progress. Data comes from /api/progress.
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CATS = [
  ['Games', /^(first-game|games-)/, '/board'], ['Wins and rating', /^(first-win|beat-|rating-)/, '/board'], ['Streaks and goals', /^(streak-|perfect-)/, '/stats'],
  ['Puzzles', /^(puzzles-|daily-|fork-|pin-|mate-)/, '/puzzles'], ['Lessons and training', /^(lesson|blind-|review-|brilliant-|vision-|quiz-)/, '/lessons'],
  ['Endgame challenges', /^stars-/, '/endgames?l=c-queen'], ['Friends', /^(invite-|battle-|tour-)/, '/play'],
];
let B = [], filter = 'all';
function card(b) {
  const pct = Math.round(100 * b.have / b.need);
  const ic = b.icon === '!!' ? '<span class="ic bang">!!</span>' : `<span class="ic">${b.icon}</span>`;
  return `<div class="b ${b.earned ? 'on' : ''}">${ic}<div style="flex:1;min-width:0"><b>${esc(b.name)}</b><div class="d">${esc(b.desc)}</div>
    ${b.earned ? '<div class="got">✓ Earned</div>' : `<div class="pr"><i style="width:${pct}%"></i></div><div class="pn">${b.have} / ${b.need}</div>`}</div></div>`;
}
function render() {
  const got = B.filter(b => b.earned).length, pct = B.length ? Math.round(100 * got / B.length) : 0;
  $('ring').style.background = `conic-gradient(var(--gold) ${pct * 3.6}deg, var(--panel2) 0)`;
  $('ring-n').textContent = pct + '%';
  $('sum').textContent = `${got} of ${B.length} badges earned`;
  $('sum2').textContent = got === B.length ? 'You have every badge. Amazing! 🎉' : `${B.length - got} still to get. Here's what you're closest to:`;
  const near = B.filter(b => !b.earned && b.have > 0).sort((a, b) => b.have / b.need - a.have / a.need).slice(0, 3);
  const pick = near.length ? near : B.filter(b => !b.earned && b.need === 1).slice(0, 3);
  $('next-box').hidden = !pick.length || filter === 'got';
  $('next').innerHTML = pick.map(card).join('');
  const show = b => filter === 'all' || (filter === 'got' ? b.earned : !b.earned);
  const used = new Set();
  $('cats').innerHTML = CATS.map(([name, re, link]) => {
    const list = B.filter(b => re.test(b.id)); list.forEach(b => used.add(b.id));
    const vis = list.filter(show);
    return vis.length ? `<h2>${esc(name)} <span style="text-transform:none;letter-spacing:0">· ${list.filter(b => b.earned).length} of ${list.length}</span> <a class="small" href="${link}" style="text-transform:none;letter-spacing:0;margin-left:6px">Go →</a></h2><div class="grid">${vis.map(card).join('')}</div>` : '';
  }).join('') + (() => { const rest = B.filter(b => !used.has(b.id) && show(b)); return rest.length ? `<h2>Other</h2><div class="grid">${rest.map(card).join('')}</div>` : ''; })()
    || '<p class="muted">Nothing here yet.</p>';
}
async function boot() {
  for (const b of $('filters').querySelectorAll('button')) b.onclick = () => { filter = b.dataset.f; for (const x of $('filters').querySelectorAll('button')) x.classList.toggle('on', x === b); render(); };
  try {
    const r = await fetch('/api/progress?tz=' + new Date().getTimezoneOffset(), { credentials: 'same-origin' });
    if (r.status === 401) { location.href = '/login?next=/achievements'; return; }
    const P = await r.json(); B = P.badges || [];
    render();
  } catch (e) { $('sum').textContent = 'Could not load your badges. Please refresh.'; }
}
document.addEventListener('DOMContentLoaded', boot);
