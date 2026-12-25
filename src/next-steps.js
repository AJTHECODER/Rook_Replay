// "What to work on next" on Stats: the one or two things that cost the player the most games, and the page of the site that
// helps with each. The reasons come from src/lost-games.js. tools/build.mjs puts this into the page.
import { NEED, whatToWorkOn } from './lost-games.js';

const CSS = `.wn { display:flex; gap:12px; padding:14px 0; border-top:1px solid var(--line); } .wn:first-of-type { padding-top:2px; border-top:0; }
.wn .ic { flex:none; width:30px; font-size:24px; line-height:1.2; text-align:center; color:var(--accent); } .wn h3 { margin:0 0 4px; font-size:19px; line-height:1.2; }
.wn p { margin:0 0 6px; max-width:62ch; } .wn .do { display:flex; flex-wrap:wrap; align-items:center; gap:10px 18px; margin-top:10px; }
.wn .do a.go { padding:9px 16px; border-radius:6px; background:var(--go); color:var(--on-go); font-weight:700; text-decoration:none; }
#next .foot { margin:4px 0 0; font-size:12px; }`;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = x => x.move ? ` It usually went wrong around move ${x.move}.` : '';
// what: follows "In 8 of your last 18 lost games, ". tip: what to do in the next game. go: the page that helps, open on every plan.
export const STEPS = {
  hanging: { icon: '🛡', title: 'Keep your pieces safe', what: x => `a piece stood where your opponent could simply take it.${when(x)}`,
    tip: 'Before each move, look at what your opponent could take.', go: ['/vision?drill=safe', 'Practise: safe or not?'] },
  tactic: { icon: '🎯', title: 'Watch out for double threats', what: x => `your opponent won a piece with a check or by attacking two things at once.${when(x)}`,
    tip: 'When a piece comes close, count everything it attacks.', go: ['/lessons?l=fork', 'Open the lesson on forks'] },
  mate: { icon: '♚', title: 'Keep your king safe', what: x => `you were checkmated before you had really fallen behind in pieces.`,
    tip: 'Castle early, and look at every check your opponent has.', go: ['/mates', 'Learn the checkmate patterns'] },
  opening: { icon: '📚', title: 'Start your games more safely', what: x => `you were in trouble within the first 12 moves.${x.opening ? ` ${x.opening.n} of them were in the ${esc(x.opening.name)}.` : ''}`,
    tip: 'Bring out your knights and bishops first, then castle.', go: ['/lessons?l=opening-develop', 'Open the lesson on good starts'] },
  endgame: { icon: '♔', title: 'Practise your endgames', what: x => `you were still in the game when only a few pieces were left, and lost it from there.`,
    tip: 'With few pieces left, bring your king to the middle and look after your pawns.', go: ['/endgames', 'Practise endgames'] },
  time: { icon: '⏱', title: 'Leave yourself more time', what: x => `your clock ran out although you had not fallen behind in pieces.${x.ahead ? ` In ${x.ahead} of them you were ahead.` : ''}`,
    tip: 'A clock that adds seconds for each move, such as 5+3, helps too.', go: ['/puzzles?mode=rush', 'Get faster with Puzzle Sprint'] },
};
function row(x, lost) {
  const s = STEPS[x.why], at = x.game.ply ? '&at=' + x.game.ply : '';
  return `<div class="wn" data-why="${x.why}"><div class="ic" aria-hidden="true">${s.icon}</div><div><h3>${s.title}</h3>
    <p>In <b>${x.n} of your last ${lost} lost games</b>, ${s.what(x)}</p><p class="muted">${s.tip}</p>
    <div class="do"><a class="go" href="${s.go[0]}">${s.go[1]} →</a><a href="/board?review=${x.game.id}${at}">See the latest one</a></div></div></div>`;
}
export function html({ lost, enough, found }) {
  if (!enough) return `<div class="muted">${lost ? `You have ${lost} lost game${lost === 1 ? '' : 's'} to learn from so far. From ${NEED} on, this shows` : `After ${NEED} lost games, this shows`} what costs you the most. Fewer than that could just be bad luck.</div>`;
  if (!found.length) return `<div class="wn" data-why="none"><div class="ic" aria-hidden="true">👍</div><div><h3>No single weak spot</h3><p>Your last ${lost} lost games went wrong in different ways, so there is no one thing to fix.</p>
    <div class="do"><a class="go" href="/training">Do today’s practice →</a></div></div></div>`;
  return found.map(x => row(x, lost)).join('') + '<p class="muted foot">Worked out from the moves and the clock of your normal chess and Chess960 games. It can miss things that a game review finds.</p>';
}
// Fills the card. It stays hidden when the games can't be loaded.
export async function fill(card) {
  const r = await fetch('/api/lost-games', { credentials: 'same-origin' });
  if (!r.ok) return;
  const { games } = await r.json();
  document.head.insertAdjacentHTML('beforeend', `<style>${CSS}</style>`);
  card.querySelector('div').innerHTML = html(whatToWorkOn(games));
  card.hidden = false;
}
