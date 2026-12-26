// A puzzle that a player made and sent to a friend (/p/<id>). src/player-puzzles.js fills in the page; this makes the
// board work, counts whether the puzzle was solved, and sends reports.
import { mountPuzzle, MINI_CSS } from './minipuzzle.js';
import { esc } from './school-drill.js';

const $ = id => document.getElementById(id);
const V = $('pp-data') && JSON.parse($('pp-data').textContent);
async function send(url, data) {
  const r = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'That didn’t work. Please try again.');
  return j;
}
if (V) {
  document.head.insertAdjacentHTML('beforeend', `<style>${MINI_CSS}</style>`);
  // Each browser counts once, with its first try.
  const KEY = 'cb-tried-' + V.id;
  const count = solved => { if (V.own) return; try { if (localStorage.getItem(KEY)) return; localStorage.setItem(KEY, '1'); } catch (e) { return; } send(`/api/player-puzzles/${V.id}/tried`, { solved }).catch(() => {}); };
  const status = (t, kind = '') => { $('status').textContent = t; $('status').className = 'status ' + kind; };
  let ctl;
  const start = () => {
    $('after').hidden = true; $('help').hidden = false;
    ctl = mountPuzzle($('board'), { id: V.id, fen: V.fen, moves: V.moves }, {
      solverFirst: true, drag: true, goal: V.goal, onStatus: (t, kind) => status(t.replace(/^(White|Black) to play\. /, ''), kind),
      onDone: r => {
        const clean = r.solved && !r.helped; count(clean);
        status(clean ? '🎉 You solved it!' : r.solved ? 'Solved, with a hint.' : r.shown ? 'That’s the answer. Want to try it again?' : 'Solved, but not on the first try. Well done for finding it!', clean ? 'good' : '');
        $('help').hidden = true; $('after').hidden = false;
        $('after').innerHTML = `<a class="btn primary" href="/puzzle-maker">${V.own ? 'Make another puzzle' : 'Make your own puzzle'}</a><button type="button" id="b-again">Again</button>`;
        $('b-again').onclick = start;
      },
    });
    window.__pp = { get state() { return ctl.state; } };
  };
  start();
  $('b-hint').onclick = () => ctl.hint(); $('b-answer').onclick = () => ctl.showAnswer();

  $('foot').innerHTML = [V.own ? '<a href="/puzzle-maker">All your puzzles</a>' : V.member ? '<button class="link" type="button" id="b-report">Report this puzzle</button>' : '<a href="/contact?topic=other&amp;about=' + encodeURIComponent(location.pathname) + '">Report this puzzle</a>',
    V.admin ? '<button class="link" type="button" id="b-off">Take it off the site</button>' : ''].filter(Boolean).join(' &nbsp; ');
  if ($('b-report')) $('b-report').onclick = reportDialog;
  if ($('b-off')) $('b-off').onclick = async () => { try { await send('/api/admin/player-puzzles', { id: V.id, hidden: true }); location.reload(); } catch (e) { status(e.message, 'bad'); } };
}
function reportDialog() {
  const d = document.createElement('dialog'); d.setAttribute('aria-label', 'Report this puzzle');
  d.innerHTML = `<form><h2>Report this puzzle</h2>
    <label for="d-why">What’s wrong?</label><select id="d-why"><option value="behaviour">It’s rude or unkind</option><option value="username">The player’s username isn’t OK</option><option value="other">Something else</option></select>
    <label for="d-note">Anything else we should know? (optional)</label><textarea id="d-note" rows="2" maxlength="500"></textarea>
    <label class="check"><input type="checkbox" id="d-block"> Also block ${esc(V.maker)}</label>
    <p class="small muted" style="margin:8px 0 0">The people who run CheckBlitz will look at it. ${esc(V.maker)} isn’t told.</p>
    <div class="row"><button class="primary" type="submit">Send report</button><button type="button" data-close>Cancel</button></div><div class="msg" role="alert"></div></form>`;
  const close = () => d.close();
  d.querySelector('[data-close]').onclick = close; d.addEventListener('close', () => d.remove());
  d.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const b = d.querySelector('[type=submit]'); b.disabled = true;
    try {
      const j = await send(`/api/player-puzzles/${V.id}/report`, { reason: $('d-why').value, note: $('d-note').value, block: $('d-block').checked });
      d.innerHTML = `<h2>Thank you</h2><p style="white-space:pre-line">${esc(j.reply)}${j.blocked ? ` You also blocked ${esc(V.maker)}.` : ''}</p><button class="primary" type="button">OK</button>`; d.querySelector('button').onclick = close;
    } catch (er) { d.querySelector('.msg').textContent = er.message; b.disabled = false; }
  };
  document.body.appendChild(d); d.showModal();
}
