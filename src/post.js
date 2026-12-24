// The puzzle to post (/admin/puzzle, admins only): the puzzle of the day as a picture and a text for YouTube, and
// the answer to the day before. Nothing is posted from here: the owner saves the picture, copies the text and posts.
import { loadBand } from './minipuzzle.js';
import { dayKey, addDays, isDay, puzzleOf } from './daily.js';
import { readPuzzle, puzzleText, answerText } from './post-text.js';
import { drawPost } from './post-picture.js';
import FACTS from './daily-facts.json';

const $ = id => document.getElementById(id);
const days = Object.keys(FACTS).sort(), FIRST = addDays(days[0], 1);
const say = (key, opts = { weekday: 'long', day: 'numeric', month: 'long' }) => new Date(key + 'T12:00:00').toLocaleDateString('en-GB', opts);
let day = new URLSearchParams(location.search).get('day'), turn = 0;
if (!isDay(day) || day < FIRST) day = dayKey();

function card(id, name) {
  const box = $(id), q = s => box.querySelector(s), pic = q('img'), text = q('textarea'), note = q('.note');
  let blob = null, file = null;
  const tell = t => { note.textContent = t; };
  text.oninput = () => tell('');
  q('.save').onclick = () => {
    const a = document.createElement('a'); a.href = pic.src; a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove(); tell('Picture saved.');
  };
  q('.copy').onclick = async () => {
    try { await navigator.clipboard.writeText(text.value); tell('Text copied. Now paste it on YouTube.'); }
    catch (e) { text.focus(); text.select(); tell('Copying did not work. The text is selected, so copy it by hand.'); }
  };
  // On a phone, the share sheet is the way to get a picture into the photos.
  q('.share').onclick = async () => { try { await navigator.share({ files: [file] }); } catch (e) { if (!e || e.name !== 'AbortError') tell('Sharing did not work. Save the picture instead.'); } };
  const lock = on => { for (const b of box.querySelectorAll('button')) b.disabled = on; };
  return {
    clear() { lock(true); tell('Making the picture…'); text.value = ''; },
    async show(canvas, words, key, mine) {
      const made = await new Promise(res => canvas.toBlob(res, 'image/png'));
      if (mine !== turn) return;
      if (!made) throw new Error('no picture');
      if (blob) URL.revokeObjectURL(pic.src);
      blob = made; file = new File([blob], `checkblitz-${name}-${key}.png`, { type: 'image/png' });
      pic.src = URL.createObjectURL(blob); pic.alt = words.split('\n')[0]; text.value = words;
      q('.share').hidden = !(matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] }));
      lock(false); tell('');
    },
    fail() { tell('The picture could not be made. Reload the page to try again.'); },
  };
}
const puzzle = card('puzzle', 'puzzle'), answer = card('answer', 'answer');

async function show() {
  const mine = ++turn, today = dayKey(), before = addDays(day, -1);
  $('day').textContent = day === today ? 'Today' : day === addDays(today, 1) ? 'Tomorrow' : day === addDays(today, -1) ? 'Yesterday' : say(day, { weekday: 'long' });
  $('date').textContent = say(day, { day: 'numeric', month: 'long', year: 'numeric' });
  $('prev').disabled = day <= FIRST; $('to-today').hidden = day === today;
  $('early').hidden = day <= today; $('early').textContent = `You can schedule this post. Its link opens this puzzle from ${say(day)} on.`;
  history.replaceState(null, '', day === today ? location.pathname : `${location.pathname}?day=${day}`);
  $('solution').textContent = ''; $('peek').open = false; $('unchecked').hidden = true;
  puzzle.clear(); answer.clear();
  try {
    const [now, old] = await Promise.all([day, before].map(async k => readPuzzle(await puzzleOf(k, loadBand), FACTS[k])));
    if (mine !== turn) return;
    $('solution').textContent = now.line; $('unchecked').hidden = !!now.facts;
    await puzzle.show(await drawPost(now, day), puzzleText(now, day), day, mine);
    await answer.show(await drawPost(old, before, { answer: true }), answerText(old, day), before, mine);
  } catch (e) { if (mine === turn) { puzzle.fail(); answer.fail(); } }
}
const go = d => { day = d; show(); };
$('prev').onclick = () => go(addDays(day, -1));
$('next').onclick = () => go(addDays(day, 1));
$('to-today').onclick = () => go(dayKey());
show();
