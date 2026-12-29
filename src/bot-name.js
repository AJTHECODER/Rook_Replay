// The name of the bot in a saved game: "Stockfish (1200)", "Echo (900)" or a named one such as a boss of story mode.
import { BOTS } from './bots.js';
import { STORY } from './story-data.js';
import { LEGENDS } from './legends.js';
import { RUNGS } from './ladder-data.js';
import { PAST } from './past-names.js';

// Who was beaten, from what a saved game remembers (its extra field) or the game on the board.
export function beatenName(preset, ex = {}) {
  const n = /^e(\d+)$/.exec(preset || ''), elo = n ? ` (${n[1]})` : '';
  if (ex.find) return `Echo${preset === 'max' ? ' (3500)' : elo}`;
  if (PAST[ex.past]) return 'my past self' + elo;
  if (ex.opponent) return 'a friend'; // a picture can go anywhere, so it doesn't name the other player
  const rung = Number.isInteger(ex.ladder) ? RUNGS[ex.ladder] : null;
  const name = ex.bot === 'coach' ? ex.coachName : BOTS[ex.bot] ? BOTS[ex.bot].name : rung && !rung.bot ? rung.name : STORY[ex.story] ? STORY[ex.story].name : LEGENDS[ex.legend] ? 'the ' + LEGENDS[ex.legend].bot : null;
  return name ? name + elo : preset === 'max' ? 'Stockfish Max' : elo ? 'Stockfish' + elo : 'Stockfish';
}
// The same without brackets, for a picture, a film or a list.
export const rivalOf = (preset, ex) => { const s = beatenName(preset, ex || {}).replace(/^the /, ''); return /^Stockfish/.test(s) ? s.replace(/[()]/g, '') : s; };
