// The choice between Training and Just play, a picture for each (Other is only in the menu bar,
// once you are inside): on the home page for visitors (src/welcome.html) and for players (src/home.html). The pictures, the Classic pieces with the rook in front, are drawn by tools/club-pictures/draw.mjs; the looks are in src/look.css.
const picture = name => `<picture><source media="(max-width:640px), (max-width:1000px) and (orientation:portrait)" srcset="/landing/${name}-phone.webp"><img src="/landing/${name}.webp" width="1500" height="860" alt=""></picture>`;
const choice = (id, drawing, name, text, href, button, more = '') => `<div class="choice" id="to-${id}">${drawing}
  <div class="say"><h2>${name}</h2><p>${text}</p><a class="btn primary" href="${href}">${button}</a>${more}</div></div>`;
// Only while a chest of the daily quests is waiting to be opened (src/home.html).
const questChest = '<a id="quest-chest" href="/quests" hidden>Open your chest</a>';
// Visitors log in or make an account first, and then go on to the side they picked (src/login.html).
export const choices = visitor => `<div class="choices">
${choice('school', picture('club-school'), 'Training', 'Lessons, practice, and help with your mistakes.', (visitor ? '/login?next=' : '') + '/learning', 'Start training')}
${choice('play', picture('club-play'), 'Just play', 'Games against bots and friends, and puzzles for fun.', (visitor ? '/login?next=' : '') + '/playing', 'Start playing', '<a id="last-game" href="/board" hidden>Back to your last game</a>' + questChest)}
</div>`;
