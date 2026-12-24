// Checks the daily quests: every quest is found in a game that does it, and not in games that only look like it.
// Run after changing src/quests-core.js or src/quests-server.js: node check-quests.mjs
import assert from 'assert/strict';
import { gameFor } from '../tests/quests-games.mjs';
import { loadSrc } from './load-src.mjs';

const { questsIn } = await loadSrc('quests-server.js'), { MOVES, PLACES, STICKERS, WINS, nextStickers, questsFor } = await loadSrc('quests-core.js');
const row = g => ({ ...g, moves: g.moves.join(' '), ...JSON.parse(g.extra) }), found = g => questsIn(row(g));
const play = (player_color, moves, result = 'loss', more = {}) => [...found({ ...gameFor('variant'), variant: 'standard', player_color, moves: moves.split(' '), result, ...more })].sort();

for (const q of [...MOVES, ...WINS, ...PLACES]) if (q.id !== 'daily') assert(found(gameFor(q.id)).has(q.id), q.id);
// Nothing for the other side, and nothing for winning when the game was lost.
for (const q of [...MOVES, ...WINS]) { const g = gameFor(q.id); assert(!found({ ...g, player_color: g.player_color === 'white' ? 'black' : 'white', result: 'loss' }).has(q.id), 'the other side: ' + q.id); }
for (const q of WINS) assert(!found({ ...gameFor(q.id), result: 'loss' }).has(q.id), 'lost: ' + q.id);
assert.deepEqual(play('white', 'e2e4 e7e5'), []);
// A knight that only uncovers a check doesn't give it; castling isn't a walk or a rook on the seventh row.
assert.deepEqual(play('white', 'e2e4 e7e5 d1e2 a7a6 g1f3 a6a5 f3e5 a5a4 e5c6'), []);
assert.deepEqual(play('white', 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1 g8f6'), []);
// Chess960 writes castling as the king taking its own rook: that is not a capture.
assert.deepEqual(play('white', 'd2d4 d7d5 b1c3 g8f6 c1f4 e7e6 d1d2 f8e7 e1a1', 'loss', { variant: 'chess960' }), ['castle-long', 'chess960']);
// Winning when the other side gives up is not a checkmate, and 31 moves are too many.
assert(!play('white', 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6', 'win').some(id => id.startsWith('mate')));
const dance = n => Array.from({ length: n }, (_, i) => (i % 2 ? 'f3g1 f6g8' : 'g1f3 g8f6')).join(' ');
assert(play('white', dance(30), 'win').includes('win-short')); assert(!play('white', dance(31), 'win').includes('win-short'));
// Strange rules and broken games never stop it.
assert.deepEqual(play('white', 'P@e4 e7e5', 'win', { variant: 'crazyhouse' }), ['variant']);
play('white', 'e2e5 e7e5', 'win'); play('white', 'e2e4', 'win', { start_fen: 'nonsense' });

// Every day has three quests, and the same three only come back after 504 days.
const days = Array.from({ length: 504 }, (_, i) => questsFor(20000 + i).map(q => q.id).join());
assert.equal(new Set(days).size, 504); assert.equal(questsFor(20504).map(q => q.id).join(), days[0]);
// No sticker twice before the album is full.
assert.deepEqual(nextStickers(STICKERS.map((_, i) => (i === 3 ? 0 : 1))), [3]);
assert.equal(nextStickers(STICKERS.map(() => 1)).length, STICKERS.length);
let t = performance.now(); for (let i = 0; i < 40; i++) found({ ...gameFor('win-short'), moves: dance(40).split(' ') });
console.log(`All ${MOVES.length + WINS.length + PLACES.length} quests are found. 40 games of 80 moves by each side took ${(performance.now() - t).toFixed(0)} ms.`);
