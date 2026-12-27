// The "Find my Elo" page (/find-my-elo): your estimate so far and your games against Echo. The games are played on
// the main page (/board?findelo=...); the sums are in elo-find.js.
import { GRID, NUMBER_AFTER, estimate, averageLevel, loadGames, toLichess } from './elo-find.js';

const $ = id => document.getElementById(id);
const RESULT = { win: 'Won', draw: 'Draw', loss: 'Lost' };
const place = elo => 100 * (elo - GRID[0]) / (GRID[GRID.length - 1] - GRID[0]);

function render({ member, games, rating }) {
  $('guest').hidden = member;
  $('start').hidden = games.length > 0;
  $('result').hidden = $('games-card').hidden = !games.length;
  if (rating) {
    $('rating').hidden = false;
    $('rating').innerHTML = `Your <b>CheckBlitz rating</b> (${rating.rating}${rating.provisional ? '?' : ''}) is a different number. It starts at 1000 and moves only when you win or lose rated games against the bots, so it can take many games to catch up. Games with Echo don’t change it.`;
  }
  if (!games.length) return;
  const E = estimate(games), n = games.length;
  // Too few games for a number: only the range.
  $('about').textContent = E.sure ? 'Your Elo is about' : `${n} of ${NUMBER_AFTER} games played`;
  $('elo').textContent = E.sure ? E.elo : 'Not sure yet'; $('elo').classList.toggle('words', !E.sure); $('dot').hidden = !E.sure;
  $('range').innerHTML = `${E.sure ? 'Most likely' : 'It could be anywhere'} between <b>${E.lo}</b> and <b>${E.hi}</b>`;
  $('bar').style.left = place(E.lo) + '%'; $('bar').style.width = place(E.hi) - place(E.lo) + '%'; $('dot').style.left = place(E.elo) + '%';
  const left = NUMBER_AFTER - n;
  $('sure').textContent = left > 0 ? `${n === 1 ? 'One game says' : 'Two games say'} too little about your Elo. Play ${left === 1 ? 'one more' : `${left} more`} to see a number.` : n < 6 ? `From ${n} games. The next few will make it surer.` : `From ${n} games. More games keep it up to date as you improve.`;
  if (E.sure) $('other').textContent = `on Lichess, about ${Math.round(toLichess(E.elo) / 50) * 50} would be the same strength.`;
  $('games').replaceChildren(...games.map((g, i) => {
    const tr = document.createElement('tr'), now = estimate(games.slice(0, i + 1));
    for (const t of [RESULT[g.result], Math.round(averageLevel(g.find) / 50) * 50, `${now.sure ? now.elo + ' ' : ''}(${now.lo}–${now.hi})`]) { const td = document.createElement('td'); td.textContent = t; tr.append(td); }
    return tr;
  }).reverse());
}
async function boot() {
  try { render(await loadGames()); }
  catch (e) { $('failed').hidden = false; $('failed').innerHTML = 'Your games could not be loaded. Check your internet connection and <a href="/find-my-elo">try again</a>.'; }
}
document.addEventListener('DOMContentLoaded', boot);
// A game that waited in this browser has just been saved (back-online.js): show it too.
addEventListener('cb-all-sent', e => { if (e.detail) boot(); });
