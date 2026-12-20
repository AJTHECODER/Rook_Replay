// The bot ladder: 15 bots from 200 to 2800. Beat one (a clean win: no take-backs, hints, coach or evaluation)
// to unlock the next. Shared by the ladder page, the play page and the server (which checks each win).
export const RUNGS = [
  { elo: 200, icon: '🐛', name: 'Wiggly Worm', desc: 'Still learning how the pieces move.' },
  { elo: 400, bot: 'rio', desc: 'Often leaves pieces hanging. Punish every mistake!' },
  { elo: 600, icon: '🐢', name: 'Steady Shelly', desc: 'Slow and careful, but misses tactics.' },
  { elo: 800, icon: '🦊', name: 'Foxy Finn', desc: 'Sets little traps. Watch for forks.' },
  { elo: 1000, bot: 'sam', desc: 'Moves instantly. Keep your nerve.' },
  { elo: 1200, icon: '🦉', name: 'Wise Willow', desc: 'Knows the openings and develops well.' },
  { elo: 1300, bot: 'gabi', desc: 'Loves gambits and sacrifices.' },
  { elo: 1500, bot: 'fio', desc: 'Castles early and waits for your mistakes.' },
  { elo: 1700, bot: 'ash', desc: 'Throws everything at your king.' },
  { elo: 1800, bot: 'edie', desc: 'Trades down and grinds endgames.' },
  { elo: 2000, icon: '🐺', name: 'Lone Wolf', desc: 'A strong club player. Few mistakes.' },
  { elo: 2200, icon: '🦅', name: 'Eagle Eye', desc: 'Sees tactics from far away.' },
  { elo: 2400, bot: 'pax', desc: 'Very strong, calm and principled.' },
  { elo: 2600, icon: '🐉', name: 'The Dragon', desc: 'Grandmaster strength.' },
  { elo: 2800, icon: '👑', name: 'The Champion', desc: 'The top of the ladder. Beat this and you’ve climbed it all.' },
];
export const LADDER_KEY = 'cb-ladder';
// Highest rung beaten in this browser (-1 = none): for visitors without an account.
export function localLadder() { try { const v = parseInt(localStorage.getItem(LADDER_KEY), 10); return Number.isFinite(v) ? Math.max(-1, Math.min(RUNGS.length - 1, v)) : -1; } catch (e) { return -1; } }
export function setLocalLadder(v) { try { localStorage.setItem(LADDER_KEY, String(v)); } catch (e) {} }
