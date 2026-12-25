// The choice between School and Just play, a picture for each: on the home page for visitors (src/welcome.html) and for
// players (src/home.html). The pictures are 3D drawings made for CheckBlitz by tools/club-pictures; the looks are in src/look.css.
const picture = (name, phone) => `<picture>${phone ? `<source media="(max-width: 640px)" srcset="/landing/${phone}.webp">` : ''}<img src="/landing/${name}.webp" width="960" height="1122" alt=""></picture>`;
const choice = (id, drawing, name, text, href, button, more = '') => `<div class="choice" id="to-${id}">${drawing}
  <div class="say"><h2>${name}</h2><p>${text}</p><a class="btn primary" href="${href}">${button}</a>${more}</div></div>`;
// Only while a chest of the daily quests is waiting to be opened (src/home.html).
const questChest = '<a id="quest-chest" href="/quests" hidden>Open your chest</a>';
export const choices = () => `<div class="choices">
${choice('school', picture('club-school'), 'School', 'Lessons, practice, and help with your mistakes.', '/learning', 'Go to school')}
${choice('play', picture('club-play', 'club-play-phone'), 'Just play', 'Games against bots and friends, and puzzles for fun.', '/playing', 'Start playing', '<a id="last-game" href="/board" hidden>Back to your last game</a>' + questChest)}
</div>`;
