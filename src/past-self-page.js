// Play your past self (/legends/you): pick which you, and play. The game is on the board (/board?past=start).
import { PAST_MIN, habit, loadPast, pastDates } from './past-self.js';
import { pastPicture } from './past-art.js';

const $ = id => document.getElementById(id);
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// "Opens with e4. Answers e4 with c5 and d4 with d5."
function habits(s) {
  const first = habit(s.book, []), e4 = habit(s.book, ['e2e4']), d4 = habit(s.book, ['d2d4']);
  const answers = [e4 && `e4 with ${e4}`, d4 && `d4 with ${d4}`].filter(Boolean).join(' and ');
  return [first && `Opens with ${first}.`, answers && `Answers ${answers}.`].filter(Boolean).join(' ');
}
function render({ member, games, selves, met }) {
  if (!selves.length) {
    $('few').hidden = false;
    if (!member) {
      $('need').textContent = 'Your past self is made from your saved games, so you need an account first.';
      $('few-go').href = '/login?signup=1&next=/legends/you'; $('few-go').textContent = 'Make a free account';
      $('few-more').innerHTML = 'Already have one? <a href="/login?next=/legends/you">Log in</a>';
      return;
    }
    $('dots').innerHTML = Array.from({ length: PAST_MIN }, (_, i) => `<span${i < games ? ' class="on"' : ''}>${pastPicture('now')}</span>`).join('');
    $('need').innerHTML = `<b>${count(PAST_MIN - games, 'more game')}</b> and your past self is ready to play.`;
    $('few-more').textContent = 'Games of normal chess count, against bots or friends, with at least 5 moves each.';
    return;
  }
  $('selves').hidden = $('bar').hidden = false;
  // With few games there is one you, and it can't be called the one of today yet.
  const name = s => (selves.length === 1 ? 'You so far' : s.name);
  $('selves').innerHTML = selves.map(s => `<button type="button" class="who" role="radio" data-who="${s.who}">${pastPicture(s.who)}<b>${name(s)}</b><i>Level ${s.level}</i></button>`).join('');
  const cards = [...document.querySelectorAll('.who')];
  const show = s => {
    for (const c of cards) { const on = c.dataset.who === s.who; c.setAttribute('aria-checked', on); c.tabIndex = on ? 0 : -1; }
    $('habits').textContent = habits(s);
    $('play').href = '/board?past=' + s.who;
    $('from').textContent = `Made from ${count(s.games.length, 'game')}, ${pastDates(s.from, s.to)}.${selves.length === 1 ? ` After ${count(2 * PAST_MIN - games, 'more game')} you can also play the you of your first ones.` : ''}`;
    const m = met[s.who];
    $('met').hidden = !m;
    $('met').textContent = m ? `You against this you: ${count(m.win, 'win')}, ${count(m.draw, 'draw')}, ${m.loss} ${m.loss === 1 ? 'loss' : 'losses'}.` : '';
  };
  cards.forEach((c, i) => {
    c.onclick = () => show(selves[i]);
    c.onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const n = cards[(i + d + cards.length) % cards.length]; n.click(); n.focus(); };
  });
  show(selves[0]);
}
loadPast().then(render, () => { $('failed').hidden = false; $('failed').innerHTML = 'Your games could not be loaded. Check your internet connection and <a href="/legends/you">try again</a>.'; });
