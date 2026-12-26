// The choice between Training and Just play, on one wide board (Other is only in the menu bar,
// once you are inside): on the home page for visitors (src/welcome.html) and for players (src/home.html). The board, with the Classic rooks, is drawn by tools/club-pictures/draw.mjs; the looks are in src/look.css.
// One picture behind both choices: with a picture for each, a line showed where they met.
const BOARD = '<picture><source media="(max-width:640px), (max-width:1200px) and (orientation:portrait)" srcset="/landing/opening-board-phone.webp"><img src="/landing/opening-board.webp" width="2448" height="1700" alt=""></picture>';
const choice = (id, text, href, button, more = '') => `<div class="choice" id="to-${id}">
  <div class="say"><p>${text}</p><a class="btn primary" href="${href}">${button}</a>${more}</div></div>`;
// Ganesh's own words, on two lines, the second one further to the right.
const headline = '<h1><span>Learn Chess...</span> <span>The Right Way</span></h1>';
// Only while a chest of the daily quests is waiting to be opened (src/home.html).
const questChest = '<a id="quest-chest" href="/quests" hidden>Open your chest</a>';
// Visitors go straight in, without an account: /guest (src/worker.js) remembers that and opens the side they picked.
export const choices = visitor => `${headline}
<div class="choices">${BOARD}
${choice('school', 'Lessons, practice, and help with your mistakes.', (visitor ? '/guest?to=' : '') + '/learning', 'Training')}
${choice('play', 'Games against bots and friends, and puzzles for fun.', (visitor ? '/guest?to=' : '') + '/playing', 'Play', '<a id="last-game" href="/board" hidden>Back to your last game</a>' + questChest)}
</div>`;
