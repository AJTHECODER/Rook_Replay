// The opening traps (/traps): which ones a player may open. Used by the page and by the server.
// The first few with White and with Black are free for everybody, visitors included; the rest are part of Pro.
import TRAPS from './traps-data.json';

export { TRAPS };
export const FREE_PER_SIDE = 5;
export const trapById = id => TRAPS.find(t => t.id === id);
export const trapsOf = side => TRAPS.filter(t => t.side === side);
export const trapOpen = (t, pro) => pro || trapsOf(t.side).indexOf(t) < FREE_PER_SIDE;
