// The choice between Training, Just play and Other, a picture for each: on the home page for visitors (src/welcome.html) and for
// players (src/home.html). The pictures are 3D drawings made for CheckBlitz by tools/club-pictures; the looks are in src/look.css.
const picture = name => `<img src="/landing/${name}.webp" width="960" height="1122" alt="">`;
const choice = (id, drawing, name, text, href, button, more = '') => `<div class="choice" id="to-${id}">${drawing}
  <div class="say"><h2>${name}</h2><p>${text}</p><a class="btn primary" href="${href}">${button}</a>${more}</div></div>`;
// Only while a chest of the daily quests is waiting to be opened (src/home.html).
const questChest = '<a id="quest-chest" href="/quests" hidden>Open your chest</a>';
export const choices = () => `<div class="choices">
${choice('school', picture('club-school'), 'Training', 'Lessons, practice, and help with your mistakes.', '/learning', 'Start training')}
${choice('play', picture('club-play'), 'Just play', 'Games against bots and friends, and puzzles for fun.', '/playing', 'Start playing', '<a id="last-game" href="/board" hidden>Back to your last game</a>' + questChest)}
${choice('other', picture('club-other'), 'Other', 'Your stats, settings, leaderboards and the GIF maker.', '/other', 'Take a look')}
</div>`;
