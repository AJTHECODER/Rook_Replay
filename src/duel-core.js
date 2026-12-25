// The rules of a puzzle duel (/duel/<id>), for the server (src/duels.js) and the page (src/duel.js).
export const PUZZLES = 5;
export const PENALTY = 15; // seconds a wrong move costs
export const LIMIT = 180; // a puzzle that isn't solved counts as this many seconds, and the clock, wrong moves included, stops here
export const DAYS = 30; // how long a duel's link works
export const LEVELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

export const clockText = secs => { const s = Math.max(0, Math.floor(secs)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
// The least time in all wins, and the same time is the same place. players: [{ total }], every one of them finished.
export function places(players) {
  const sorted = [...players].sort((a, b) => a.total - b.total);
  return sorted.map(p => ({ ...p, place: sorted.findIndex(x => x.total === p.total) + 1 }));
}
