// The window that lists a player's games with brilliant moves, or speculative ones (data-brilliant="speculative"). It opens
// from anything marked data-brilliant on Stats and Profile, and is put into those pages by tools/build.mjs. variants: the page's own names for the kinds of game.
const CSS = `.bg-w { width:min(480px, calc(100vw - 24px)); max-height:min(640px, calc(100dvh - 32px)); box-sizing:border-box; border:1px solid var(--line); border-radius:18px; padding:18px; background:var(--panel); color:var(--text); font:15px/1.4 var(--body); }
.bg-w[open] { display:flex; flex-direction:column; }
.bg-w::backdrop { background:rgba(0,0,0,.55); }
.bg-w h2 { margin:0 0 4px; font-size:20px; color:var(--text); }
.bg-w p { margin:0 0 12px; color:var(--muted); font-size:14px; }
.bg-w ul { list-style:none; margin:0; padding:0; overflow-y:auto; display:grid; gap:8px; }
.bg-w li a { display:flex; align-items:center; gap:12px; padding:10px 12px; border-radius:12px; border:1px solid var(--line); background:var(--panel2); color:var(--text); text-decoration:none; }
.bg-w li a:hover { border-color:var(--accent); }
.bg-w li .bg-t { flex:1; min-width:0; overflow-wrap:anywhere; } .bg-w li b, .bg-w li small { display:block; } .bg-w li small { color:var(--muted); font-size:13px; }
.bg-w .bg-n { flex:none; display:inline-flex; align-items:center; gap:6px; font-weight:800; font-size:17px; } .bg-w .bg-n .bril { font-size:13px !important; }
.bg-w button { align-self:flex-start; margin-top:14px; font:inherit; font-weight:700; padding:9px 16px; border-radius:6px; border:1px solid var(--line); background:var(--panel2); color:var(--text); cursor:pointer; }`;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = t => new Date(Number(t)).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const against = g => g.opponent || (g.preset === 'max' ? 'Stockfish Max' : /^e\d+$/.test(g.preset || '') ? 'Stockfish ' + g.preset.slice(1) : 'Stockfish');
const RESULT = { win: 'Won', loss: 'Lost', draw: 'Draw' };
const KINDS = {
  brilliant: { sym: '<span class="bril">!!</span>', none: 'None yet. Review your games to find them: a brilliant move gives up material and is still one of the best moves.' },
  speculative: { sym: '🎲', none: 'None yet. Review your games to find them: a speculative move is a gamble that sets the other side a real problem.' },
};
function row(g, variants, kind) {
  const title = `${RESULT[g.result] || 'Played'} against ${against(g)}`, chess = variants[g.variant] || g.variant;
  const small = [g.name ? title : '', chess, g.opening, day(g.created_at)].filter(Boolean).join(' · ');
  return `<li><a href="/board?review=${g.id}&show=${kind}"><span class="bg-t"><b>${esc(g.name || title)}</b><small>${esc(small)}</small></span>
    <span class="bg-n" title="${g.n} ${kind} move${g.n === 1 ? '' : 's'}">${KINDS[kind].sym}${g.n}</span></a></li>`;
}
async function open(variants, kind) {
  if (document.querySelector('.bg-w')) return;
  const d = document.createElement('dialog');
  d.className = 'bg-w'; d.setAttribute('aria-labelledby', 'bg-title');
  d.innerHTML = `<style>${CSS}</style><h2 id="bg-title">Your ${kind} moves</h2><p role="status">Loading…</p><ul></ul><button type="button">Close</button>`;
  d.querySelector('button').onclick = () => d.close();
  d.onclick = e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } };
  d.addEventListener('close', () => d.remove());
  document.body.appendChild(d); d.showModal();
  const say = d.querySelector('p');
  try {
    const r = await fetch('/api/brilliant-games?kind=' + kind, { credentials: 'same-origin' });
    if (!r.ok) throw new Error();
    const { games } = await r.json();
    say.textContent = games.length ? 'Pick a game to see the move. Only games that have been reviewed are here.'
      : KINDS[kind].none;
    d.querySelector('ul').innerHTML = games.map(g => row(g, variants, kind)).join('');
  } catch (e) { say.textContent = 'Could not load your games. Please try again.'; }
}
export function listen(variants) {
  document.addEventListener('click', e => { const b = e.target.closest('[data-brilliant]'); if (b) open(variants, b.dataset.brilliant || 'brilliant'); });
}
