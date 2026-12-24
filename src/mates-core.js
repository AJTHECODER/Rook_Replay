// The checkmate patterns (/mates). Used by the page and by the server.
import MATES from './mates-data.json';

export { MATES };
export const mateById = id => MATES.find(m => m.id === id);
