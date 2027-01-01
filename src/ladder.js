// CheckBlitz bot ladder (/ladder): 15 bots, each unlocked by beating the one below. Games are played on the
// main page (/board?ladder=<rung>); the server checks each win (see ladderWin in worker.js).
import { RUNGS, localLadder } from './ladder-data.js';
import { BOTS } from './bots.js';
import { carryOver } from './visitor.js';
import { sendUnsaved } from './unsaved.js';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const rungInfo = r => r.bot && BOTS[r.bot] ? { icon: BOTS[r.bot].icon, name: BOTS[r.bot].name } : { icon: r.icon, name: r.name };

function render(beaten, guest) {
  const n = RUNGS.length, next = Math.min(beaten + 1, n - 1), all = beaten >= n - 1;
  $('prog-t').textContent = all ? '🏆 You climbed the whole ladder!' : beaten < 0 ? 'Rung 1 of ' + n : `Rung ${beaten + 2} of ${n}`;
  $('prog-d').textContent = all ? 'Every bot beaten. You can still replay any of them.' : `Next: ${rungInfo(RUNGS[next]).name} (${RUNGS[next].elo})`;
  $('prog-bar').style.width = Math.round(100 * (beaten + 1) / n) + '%';
  $('guest-note').hidden = !guest;
  $('ladder').innerHTML = RUNGS.map((r, i) => ({ r, i })).reverse().map(({ r, i }) => {
    const info = rungInfo(r), done = i <= beaten, now = i === beaten + 1, locked = i > beaten + 1;
    const st = locked ? '<span class="lock" title="Beat the bot below to unlock">🔒</span>' : `<button data-play="${i}">${done ? 'Play again' : '▶ Play'}</button>`;
    return `<div class="rung${done ? ' done' : ''}${now ? ' now' : ''}${locked ? ' locked' : ''}" id="rung-${i}"><span class="ic">${info.icon}</span>
      <div class="t"><b>${i + 1}. ${esc(info.name)}</b><span class="elo">${r.elo}</span><div class="d">${esc(r.desc)}</div></div><div class="st">${st}</div></div>`;
  }).join('');
  const cur = document.getElementById('rung-' + next);
  if (cur && !window.__ladderScrolled) { window.__ladderScrolled = true; cur.scrollIntoView({ block: 'center' }); }
}
async function boot() {
  $('ladder').addEventListener('click', e => { const b = e.target.closest('[data-play]'); if (b) location.href = '/board?ladder=' + b.dataset.play; });
  // A player's place comes from the server. Until it says so, this must not look like a ladder that starts again.
  let player = ''; try { player = localStorage.getItem('cb-owner') || ''; } catch (e) {}
  const lost = () => { window.__ladder = localLadder(); if (!player) return; $('prog-t').textContent = 'Your place on the ladder is not loading'; $('prog-d').textContent = 'Nothing is lost. Please open the page again in a few minutes.'; };
  if (player) $('prog-t').textContent = 'Loading…'; else render(localLadder(), true);
  try {
    await sendUnsaved(); // a win that could not be saved at the time
    let r = await fetch('/api/ladder', { credentials: 'same-origin' });
    if (r.ok && await carryOver()) r = await fetch('/api/ladder', { credentials: 'same-origin' });
    if (r.ok) { const j = await r.json(); render(j.beaten, false); window.__ladder = j.beaten; }
    else if (r.status === 401) { window.__ladder = localLadder(); render(localLadder(), true); }
    else lost();
  } catch (e) { lost(); }
}
document.addEventListener('DOMContentLoaded', boot);
