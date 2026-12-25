// Fix my game: finds the move that lost a game, so it can be played on from there (src/app.js).
// ws: the player's winning chances (0 to 100) in every position of the game, the start and the end included; undefined where Stockfish
// has not looked yet. mine: the numbers of the positions in which it was the player's move.
// Gives { need: i } while a position is missing. After that { at, kind }, at: the position to start again from.
//   'move': the move played there lost the game.   'slow': no single move did, this was the best chance left.
//   'end':  the game was still open when it ended (on time, or given up).
export const OPEN = 40;   // from here on there is still a game to win
const SLIP = 10;          // a move that costs this much is the one to blame
const CLEAR = 15;         // ... and another one has to cost this much more to be blamed instead
const LATE = 30;          // a later, bigger mistake is only a place to start from if this much was left
const AGAIN = 5;          // chances that went up by this much in between: the earlier mistake had been made good
const BACK = 8;           // the player's moves looked at before the last good moment

export function turningPoint(ws, mine) {
  const missing = is => { const need = is.find(i => ws[i] === undefined); return need === undefined ? null : { need }; };
  const last = ws.length - 1, drop = i => ws[i] - ws[i + 1];
  if (!mine.length) return null;
  let gap = missing([last]); if (gap) return gap;
  if (ws[last] >= OPEN) return { at: last, kind: 'end' };
  // From the end back to the last time the player still had a game.
  let k = mine.length - 1;
  for (; k >= 0; k--) { if ((gap = missing([mine[k]]))) return gap; if (ws[mine[k]] >= OPEN) break; }
  if (k < 0) return { at: mine.reduce((a, b) => (ws[b] > ws[a] ? b : a)), kind: 'slow' };
  if ((gap = missing([mine[k] + 1]))) return gap;
  let best = mine[k];
  // A bigger mistake just before counts instead, unless the chances had come back after it.
  for (let j = k - 1; j >= 0 && j >= k - BACK; j--) {
    const i = mine[j];
    if ((gap = missing([i, i + 1]))) return gap;
    if (ws[i] < ws[mine[j + 1]] - AGAIN) break;
    if (drop(i) > drop(best) + CLEAR) best = i;
  }
  // So does a bigger one just after, while there was still something to save.
  const later = mine.slice(k + 1).filter(i => ws[i] >= LATE);
  if ((gap = missing(later.map(i => i + 1)))) return gap;
  for (const i of later) if (drop(i) > drop(best) + CLEAR) best = i;
  return { at: best, kind: drop(best) >= SLIP ? 'move' : 'slow' };
}
