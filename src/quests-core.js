// Daily quests (/quests): three small, playful things to do in a game, and a sticker in a chest when all three are done.
// Shared by the page and the server. They are about how you play, not how much: the daily goals on /stats count games and
// puzzles, badges are kept for good, and Today's practice teaches. Nothing is lost when a day is skipped, and a chest
// that was earned waits until it is opened.
const DAY = 86400000;
// The player's own day, as a number. tz: minutes, as from Date.getTimezoneOffset().
export const dayOf = (t, tz) => Math.floor((Number(t) - tz * 60000) / DAY);

// Every day has one quest of each kind: a move (win or lose), a way to win, and a place to play.
// Each id is checked in src/quests-server.js. how: a tip for players who don't know how; go: where the button leads.
export const MOVES = [
  { id: 'castle-long', icon: '🏰', title: 'Castle on the queen’s side', how: 'Move the king two squares towards the rook that is further away.' },
  { id: 'promote', icon: '👑', title: 'Turn a pawn into a new piece', how: 'Walk a pawn all the way to the other end.' },
  { id: 'knight-check', icon: '🐴', title: 'Give check with a knight', how: 'Jump to a square from where the knight attacks the king.' },
  { id: 'king-takes', icon: '🤴', title: 'Take a piece with your king', how: 'The king may take anything next to it that isn’t protected.' },
  { id: 'three-checks', icon: '⚡', title: 'Give check three times in one game', how: 'Any three checks will do.' },
  { id: 'take-queen', icon: '🎣', title: 'Catch a queen', how: 'Take the other queen with any piece. A swap counts.' },
  { id: 'rook-seventh', icon: '🚀', title: 'Send a rook to the seventh row', how: 'That is the row where the other side’s pawns start.' },
  { id: 'pawn-check', icon: '🐜', title: 'Give check with a pawn', how: 'A pawn attacks one step forward to the left and right.' },
  { id: 'king-middle', icon: '🚶', title: 'Walk your king to the middle', how: 'To d4, d5, e4 or e5. It’s safest when the queens are gone.' },
];
export const WINS = [
  { id: 'mate-queen', icon: '👸', title: 'Checkmate with a queen', how: 'The queen gives the last check.' },
  { id: 'mate-rook', icon: '🗼', title: 'Checkmate with a rook', how: 'The rook gives the last check. Look along the back row.' },
  { id: 'win-castled', icon: '🛖', title: 'Castle, then win', how: 'Either side is fine.' },
  { id: 'win-short', icon: '⏩', title: 'Win in 30 moves or fewer', how: 'Bring all your pieces out quickly.' },
  { id: 'win-knight', icon: '🎠', title: 'Win with a knight still on the board', how: 'Keep at least one of your knights to the end.' },
  { id: 'win-black', icon: '⚫', title: 'Win with the black pieces', how: 'Choose Black next to “Play as”.' },
  { id: 'win-rooks', icon: '🧱', title: 'Win with both rooks still standing', how: 'Don’t swap or lose a rook.' },
  { id: 'win-queen', icon: '💃', title: 'Win and keep your queen', how: 'Your queen is still there at the end.' },
];
export const PLACES = [
  { id: 'legend', icon: '🎩', title: 'Play a game against a legend', how: 'Tal, Capablanca or Morphy. Win or lose, it counts.', go: '/legends' },
  { id: 'daily', icon: '📅', title: 'Solve the daily puzzle', how: 'Everybody gets the same one.', go: '/puzzles?mode=daily' },
  { id: 'story', icon: '⛵', title: 'Play a pirate boss in story mode', how: 'Win or lose, it counts.', go: '/story' },
  { id: 'chess960', icon: '🔀', title: 'Finish a game of Chess960', how: 'The back row is shuffled. Pick it next to “Variant”.', go: '/board?variant=chess960' },
  { id: 'find-elo', icon: '🪞', title: 'Play Echo, the bot that adapts to you', how: 'One game is enough.', go: '/find-my-elo' },
  { id: 'variant', icon: '💥', title: 'Finish a game with strange rules', how: 'Atomic, Crazyhouse, Antichess… Pick one next to “Variant”.', go: '/board?variant=atomic' },
  { id: 'ladder', icon: '🪜', title: 'Play a game on the bot ladder', how: 'Win or lose, it counts.', go: '/ladder' },
];
// The three quests of a day. The lists have 9, 8 and 7 quests, so the same three only come back after 504 days.
export const questsFor = day => [MOVES, WINS, PLACES].map(list => ({ go: '/board', ...list[day % list.length] }));
export const ALL_DONE = 7; // one bit for each of the three

// The stickers, drawn in src/quests-art.js. A chest holds one the player doesn't have; when the album is full, it holds
// a golden one. Chests remember a sticker by its place in this list, so only add new ones at the end.
export const STICKERS = ['Party pawn', 'Diver pawn', 'Wizard pawn', 'Cowboy knight', 'Unicorn knight', 'Sleepy knight', 'Chef bishop', 'Sailor bishop', 'Ninja bishop',
  'Cool rook', 'Holiday rook', 'Snowy rook', 'Pop star queen', 'Ice cream queen', 'Bee queen', 'Pirate king', 'Surfer king', 'Space king'];
// copies: how many of each the player has. Returns the ones that can be in the next chest.
export function nextStickers(copies) {
  const have = STICKERS.map((_, i) => copies[i] || 0), few = Math.min(...have);
  return have.map((n, i) => (n === few ? i : -1)).filter(i => i >= 0);
}
