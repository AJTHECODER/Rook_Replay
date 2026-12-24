// The checkmate patterns (/mates): which ones a player may open. Used by the page and by the server.
// The well-known ones come first and are free for everybody, visitors included; the rare ones are part of Pro.
import MATES from './mates-data.json';

export { MATES };
export const FREE = 8;
export const mateById = id => MATES.find(m => m.id === id);
export const mateOpen = (m, pro) => pro || MATES.indexOf(m) < FREE;
