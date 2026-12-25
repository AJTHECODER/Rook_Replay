// The three sides of the site: Training (everything that teaches), Just play (everything that is a game or a contest) and
// Other (the player's own pages, the winners and the tools).
// This list makes the three pages that show a whole side (/learning, /playing and /other, from src/side.html), and tells the menu
// bar (src/nav.html) which side a page is on. To add a page to the site, add it here, once, on one side.
// Each item: [address, icon, name]. The first one of a side is its big button.
// The account menu in src/nav.html has the player's own pages too, and the ones that are on no side, such as friends.
export const SIDES = {
  school: {
    path: '/learning', name: 'Training', text: 'Pick something to learn or practise.',
    groups: [
      ['Learn', [
        ['/school', '🏫', 'Pawn to Queen'],
        ['/lessons', '🎓', 'Lessons'],
        ['/mates', '♚', 'Checkmate patterns'],
        ['/coach', '🧑', 'Your coach'],
        ['/level', '📏', 'What’s my level?'],
      ]],
      ['Practise', [
        ['/two-minute-lesson', '💡', 'Two-minute lesson'],
        ['/training', '🗓', 'Today’s practice'],
        ['/puzzles?mode=mistakes', '🧠', 'My mistakes'],
        ['/puzzles?mode=themes', '🎯', 'Puzzles by theme'],
        ['/blindfold', '🙈', 'Blindfold training'],
        ['/vision', '👀', 'Vision trainer'],
        ['/coords', '📍', 'Coordinates trainer'],
      ]],
      ['Openings and endgames', [
        ['/opening-study', '📘', 'Opening study'],
        ['/traps', '🪤', 'Opening traps'],
        ['/repertoire', '📚', 'Opening repertoire'],
        ['/opening-quiz', '❓', 'Opening quiz'],
        ['/endgames', '♔', 'Endgames'],
        ['/endgames/tablebase', '📖', 'Perfect endgames'],
      ]],
      ['Study', [
        ['/analysis', '🔬', 'Analysis board'],
        ['/board?explorer=1', '📂', 'Import a game'],
        ['/games', '🏛', 'Famous games'],
        ['/games/guess', '🤔', 'Guess the move'],
        ['/database', '🗄', 'Database'],
      ]],
    ],
  },
  play: {
    path: '/playing', name: 'Just play', text: 'Pick a game.',
    groups: [
      ['Play', [
        ['/board?pick', '🤖', 'Play a bot'],
        ['/find-my-elo', '🪞', 'Find my Elo'],
        ['/story', '⛵', 'Story mode'],
        ['/quests', '🧰', 'Daily quests'],
        ['/legends', '🎩', 'Play a legend'],
        ['/ladder', '🪜', 'Bot ladder'],
        ['/challenge', '🏁', 'Weekly challenge'],
        ['/bughouse', '♞', 'Bughouse'],
      ]],
      ['Friends', [
        ['/play', '👥', 'Play a friend online'],
        ['/two-players', '📱', 'Two players, one device'],
        ['/clubs', '🛡', 'Clubs'],
        ['/rooms', '💬', 'Rooms'],
        ['/tournaments', '🏆', 'Friend tournaments'],
        ['/holiday', '⛄', 'Holiday tournament'],
      ]],
      ['Puzzles', [
        ['/puzzles', '🧩', 'Rated puzzles'],
        ['/puzzles?mode=rush', '⚡', 'Puzzle Sprint'],
        ['/puzzles?mode=survival', '♥', 'Puzzle Survival'],
        ['/puzzles?mode=battle', '⚔', 'Puzzle battle'],
        ['/puzzles?mode=daily', '📅', 'Daily puzzle'],
        ['/won-game', '💪', 'Win the won game'],
      ]],
    ],
  },
  other: {
    path: '/other', name: 'Other', text: 'Your stats, the winners and handy tools.',
    groups: [
      ['Your account', [
        ['/stats', '📈', 'Stats and badges'],
        ['/report', '✉', 'Coach’s letter'],
        ['/profile', '👤', 'My profile'],
        ['/settings', '⚙', 'Settings'],
        ['/whats-new', '✨', 'What’s new'],
      ]],
      ['Winners', [
        ['/leaderboard', '🏅', 'Leaderboards'],
        ['/leagues', '🎖', 'Season leagues'],
        ['/game-of-the-week', '🌟', 'Game of the week'],
      ]],
      ['Tools', [
        ['/gif', '🎞', 'GIF maker'],
        ['/puzzle-maker', '✏', 'Make a puzzle'],
        ['/clock', '⏱', 'Chess clock'],
        ['/offline', '📲', 'Play without internet'],
      ]],
    ],
  },
};
const link = ([href, icon, name]) => `<a href="${href}"><span class="ic">${icon}</span>${name}</a>`;

// For src/nav.html: the Training / Just play / Other switch, and which side each page is on.
export const sideSwitch = () => `<div class="nv-switch">${Object.entries(SIDES).map(([id, s]) => `<a href="${s.path}" data-to="${id}">${s.name}</a>`).join('')}</div>`;
// A page below /games/ is on the side of /games already, so it isn't listed again (this list is in every page of the site).
export const sidePages = () => JSON.stringify(Object.fromEntries(Object.entries(SIDES).map(([id, s]) => [id, [s.path, ...s.groups.flatMap(g => g[1].map(i => i[0])).map(p => p === '/board?pick' ? '/board' : p).filter(p => !p.startsWith('/games/')), ...(id === 'play' ? ['/duel'] : [])]]))); // a duel starts from the Puzzle battle
// For src/side.html: everything on one side.
export const sidePage = id => {
  const { name, text, groups: [[first, [big, ...rest]], ...more] } = SIDES[id];
  return `<header><div><h1>${name}</h1><p class="lead">${text}</p></div><a class="btn primary ${id}" href="${big[0]}">${big[1]} ${big[2]}</a></header>
<div class="groups${more.length === 2 ? ' three' : ''}">${[[first, rest], ...more].map(([name, items]) => `<section><h2>${name}</h2>${items.map(link).join('')}</section>`).join('\n')}</div>`;
};
