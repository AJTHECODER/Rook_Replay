// Story mode (/story): the Storm King stole the player's crew, and each of the six bosses holds one piece of it.
// Shared by the story page, the board (/board?story=1) and the server, which counts the islands won.
//   elo: how strong the boss plays; style: see src/bots.js; hi, won, lost: what the boss says before the game, after
//   losing it and after winning it; free: what the piece says when it is back on the ship.
export const STORY = [
  { piece: 'pawn', letter: 'P', name: 'One-Eyed Pip', place: 'Pawn Beach', elo: 300, style: 'none',
    hi: 'Arr! One eye is all I need to beat you.', won: 'Arr! How did you see that?', lost: 'Ha! Try again if you dare.', free: 'You found me, captain! Now let’s get the others.' },
  { piece: 'knight', letter: 'N', name: 'Captain Gallop', place: 'Gallop Hills', elo: 600, style: 'none',
    hi: 'I jump, you fall. Keep up if you can!', won: 'You jumped higher than me.', lost: 'Too slow! Another race?', free: 'I knew you would jump in for me!' },
  { piece: 'bishop', letter: 'B', name: 'Bishop Murk', place: 'Foggy Marsh', elo: 900, style: 'none',
    hi: 'Your bishop belongs to the fog now. Win, and I let it go.', won: 'The fog lifts. Your bishop is free.', lost: 'You got lost in the fog. Come back in.', free: 'I can see the sun again. Thank you!' },
  { piece: 'rook', letter: 'R', name: 'Old Stonewall', place: 'Crumble Keep', elo: 1200, style: 'none',
    hi: 'Nobody gets past me. Nobody.', won: 'Crack! My wall is down.', lost: 'Still standing. Want another go?', free: 'Solid work, captain. I missed the sea.' },
  { piece: 'queen', letter: 'Q', name: 'Queen Ember', place: 'Ember Peak', elo: 1500, style: 'gambit',
    hi: 'Careful, captain. I play with fire.', won: 'My fire is out. Take your queen and go.', lost: 'Burned! Cool down and try again.', free: 'Well played! Only our king is missing now.' },
  { piece: 'king', letter: 'K', name: 'The Storm King', place: 'Storm Rock', elo: 1800, style: 'none',
    hi: 'You came all this way to lose? Let it thunder!', won: 'The storm is over. The sea is yours.', lost: 'I win. But no storm lasts forever.', free: 'The whole crew is back. Thank you, captain!' },
];
// After a loss the player can ask for an easier game: 200 weaker each time, down to 100. A win still counts.
export const bossElo = (i, easier = 0) => Math.max(100, STORY[i].elo - 200 * Math.max(0, easier | 0));
export const easierBy = (i, elo) => Math.ceil((STORY[i].elo - elo) / 200);
// Counts the islands won, in order. wins: [{ i, elo }], one for each kind of won game; have: islands already counted.
export function islandsWon(wins, have = 0) {
  let n = Math.max(0, Math.min(STORY.length, have | 0));
  while (n < STORY.length && wins.some(w => w.i === n && w.elo === bossElo(n, easierBy(n, w.elo)))) n++;
  return n;
}
// Visitors without an account keep their progress in the browser.
const KEY = 'cb-story';
export function localStory() { try { return Math.max(0, Math.min(STORY.length, parseInt(localStorage.getItem(KEY), 10) || 0)); } catch (e) { return 0; } }
export function setLocalStory(n) { try { if (n) localStorage.setItem(KEY, String(n)); else localStorage.removeItem(KEY); } catch (e) {} }
