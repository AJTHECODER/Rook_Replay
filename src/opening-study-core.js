// The opening study (/opening-study): 10 openings with White and 10 with Black. Used by the page and by the server.
// The first few with each colour are free for everybody, visitors included: they all start with 1.e4 e5. The rest are part of Pro.
import STUDIES from './opening-study-data.json';

export { STUDIES };
export const FREE_PER_SIDE = 5;
export const studyById = id => STUDIES.find(s => s.id === id);
export const studiesOf = side => STUDIES.filter(s => s.side === side);
export const studyOpen = (s, pro) => pro || studiesOf(s.side).indexOf(s) < FREE_PER_SIDE;
// What a player has learned is a list of parts: 'italian:0' is its first line, and 'italian:all' is all of them from memory.
export const partsOf = s => [...s.lines.map((l, i) => `${s.id}:${i}`), `${s.id}:all`];
export const studyOfPart = part => { const s = typeof part === 'string' && studyById(part.split(':')[0]); return s && partsOf(s).includes(part) ? s : null; };
