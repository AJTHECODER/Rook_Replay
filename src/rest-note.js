// After three quick losses in a row: one kind card next to the board (on phones: under it) that suggests a puzzle or a break. It shows only when a game
// is over, never stops the next one, comes at most once in a sitting, and one tap switches it off for good.
// Games against the bots (app.js) and against friends (play.js) count together. Everything stays in this browser.
const KEY = 'cb-rest', OFF = 'cb-rest-off'; // both belong to the player: see src/pwa-head.html
const QUICK = 60 * 60e3;        // three losses within an hour: room for three 10-minute games, not for long ones spread over an evening
const SITTING = 2 * 60 * 60e3;  // two hours without finishing a game, and the next one begins a new sitting
const FEW_MOVES = 5;            // a game given up or left before this many own moves was hardly a game: it doesn't count at all

export const restOff = () => { try { return !!localStorage.getItem(OFF); } catch (e) { return false; } };
export const setRestOff = off => { try { if (off) localStorage.setItem(OFF, '1'); else localStorage.removeItem(OFF); } catch (e) {} };

// Call it once when a game ends. g: { id, result: 'win' | 'draw' | 'loss', termination, moves: the player's own }.
// later: this is no moment for the card (the next tournament game is waiting), so it can still come after another loss.
// Returns true if the card should show now.
export function gameEnded(g, { later = false, now = Date.now() } = {}) {
  if (g.result === 'loss' && g.moves < FEW_MOVES && /^(Resignation|Time)/.test(g.termination || '')) return false;
  try {
    let s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!s || !Array.isArray(s.lost) || !(now >= s.last && now - s.last < SITTING)) s = { lost: [], shown: false };
    s.last = now;
    // The same game can end twice, when the last move is taken back: only its last ending counts.
    s.lost = g.result === 'loss' ? [...s.lost.filter(x => x.id !== g.id), { id: g.id, t: now }].slice(-3) : [];
    const due = s.lost.length === 3 && now - s.lost[0].t <= QUICK && !s.shown && !later && !restOff();
    if (due) s.shown = true;
    localStorage.setItem(KEY, JSON.stringify(s));
    return due;
  } catch (e) { return false; }
}

const CSS = `.rest-card { background:var(--panel); border:1px solid var(--line); border-left:3px solid var(--accent); border-radius:8px; padding:12px 14px; margin:12px 0; font-size:14px; line-height:1.45; color:var(--text); }
.rest-card b { display:block; font-size:16px; } .rest-card p { margin:4px 0 0; }
.rest-card div { display:flex; flex-wrap:wrap; align-items:center; gap:8px 10px; margin-top:10px; }
.rest-card a { background:var(--go); color:var(--on-go); font-weight:700; text-decoration:none; padding:9px 14px; border-radius:8px; }
.rest-card .rest-off { background:none; border:0; padding:9px 4px; color:var(--muted); text-decoration:underline; font-size:13px; }`;

// el: an empty box on the page with aria-live, so that a screen reader reads the card out.
export function showRest(el) {
  if (!document.getElementById('rest-css')) { const s = document.createElement('style'); s.id = 'rest-css'; s.textContent = CSS; document.head.appendChild(s); }
  el.innerHTML = `<section class="rest-card"><b>🧘 Time for a little break?</b><p>Tough games happen to everyone, champions too. A short break or a quick puzzle can feel good, and the board will still be here.</p>
<div><a href="/puzzles">Try a puzzle</a><button type="button" class="rest-no">Not now</button><button type="button" class="rest-off">Don’t suggest breaks</button></div></section>`;
  el.querySelector('.rest-no').onclick = () => hideRest(el);
  el.querySelector('.rest-off').onclick = () => {
    setRestOff(true);
    el.innerHTML = '<section class="rest-card">OK, no more break suggestions on this device.<div><button type="button" class="rest-back">Undo</button></div></section>';
    el.querySelector('.rest-back').onclick = () => { setRestOff(false); hideRest(el); };
  };
}
export const hideRest = el => { if (el.firstChild) el.replaceChildren(); };
