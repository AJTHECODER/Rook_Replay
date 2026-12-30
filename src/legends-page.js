// Play a legend (/legends): pick one of three, pick a level, play. The game is on the board (/board?legend=tal&level=800).
import { LEGENDS, LEVELS, savedLegend, saveLegend } from './legends.js';
import { legendPicture } from './legend-art.js';
import { pastPicture } from './past-art.js';

const $ = id => document.getElementById(id), last = name => name.split(' ').pop();
let { id, level } = savedLegend();
$('three').innerHTML = Object.entries(LEGENDS).map(([k, l]) => `<button type="button" class="who" role="radio" data-id="${k}"><span class="pic">${legendPicture(k)}</span><b>${last(l.name)}</b><i>${l.style}</i></button>`).join('');
const cards = [...document.querySelectorAll('.who')];
function show() {
  const l = LEGENDS[id], i = LEVELS.indexOf(level);
  for (const c of cards) { const on = c.dataset.id === id; c.setAttribute('aria-checked', on); c.tabIndex = on ? 0 : -1; }
  $('text').textContent = l.text;
  $('fact').textContent = `A bot in the style of ${l.name}. ${l.fact}`;
  $('level').textContent = `Level ${level}`;
  $('down').disabled = !i; $('up').disabled = i === LEVELS.length - 1;
  $('play').href = `/board?legend=${id}&level=${level}`;
  saveLegend(id, level);
}
const step = d => { level = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, LEVELS.indexOf(level) + d))]; show(); };
$('down').onclick = () => step(-1); $('up').onclick = () => step(1);
cards.forEach((c, i) => {
  c.onclick = () => { id = c.dataset.id; show(); };
  c.onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const n = cards[(i + d + 3) % 3]; n.click(); n.focus(); };
});
if ($('you-pic')) $('you-pic').innerHTML = pastPicture('start', 52);
show();
