// The Chess passport (/passport): one stamp for each opening you have won with. This is the one list of the stamps, and the
// rule for which stamp a won game gets. The server (passport-server.js) looks at the games, passport.js draws the book.
import { Chess } from 'chessops/chess';
import { parseSan } from 'chessops/san';
import { makeUci } from 'chessops/util';

// A stamp belongs to the player who chooses the opening, so each one has a side.
// line: the opening's first moves, also what the bot steers towards. also: other orders of moves that are the same opening.
// opening: its longer lines in openings.js, where there are some. place and why: what is on the stamp, and what the opening
// has to do with that place. New stamps go anywhere in the list: a stamp is worked out from the games and never stored.
export const STAMPS = [
  // ---------------- as White
  { id: 'italian', name: 'Italian Game', side: 'white', place: 'Rome', opening: 'italian', line: 'e4 e5 Nf3 Nc6 Bc4',
    why: 'Italian masters who played in Rome studied this opening more than 400 years ago.' },
  { id: 'ruy', name: 'Ruy Lopez', side: 'white', place: 'Zafra', opening: 'ruy', line: 'e4 e5 Nf3 Nc6 Bb5',
    why: 'Named after Ruy López, a priest from Zafra in Spain who wrote about it in 1561.' },
  { id: 'scotch', name: 'Scotch Game', side: 'white', place: 'Edinburgh', opening: 'scotch', line: 'e4 e5 Nf3 Nc6 d4',
    why: 'Edinburgh played it against London in a match by post that began in 1824.' },
  { id: 'vienna', name: 'Vienna Game', side: 'white', place: 'Vienna', line: 'e4 e5 Nc3',
    why: 'Players in Vienna, above all Carl Hamppe, worked it out in the 1800s.' },
  { id: 'kingsgambit', name: "King's Gambit", side: 'white', place: 'Mar del Plata', line: 'e4 e5 f4',
    why: 'In this Argentine seaside town Boris Spassky beat the young Bobby Fischer with it in 1960.' },
  { id: 'danish', name: 'Danish Gambit', side: 'white', place: 'Denmark', line: 'e4 e5 d4 exd4 c3',
    why: 'The Danish player Martin Severin From made it known in 1867.' },
  { id: 'qg', name: "Queen's Gambit", side: 'white', place: 'Göttingen', opening: 'qg', line: 'd4 d5 c4',
    also: ['d4 Nf6 c4 e6 Nc3 d5', 'd4 Nf6 c4 e6 Nf3 d5', 'd4 Nf6 c4 c6 Nc3 d5', 'd4 Nf6 c4 c6 Nf3 d5', ...['Nf6', 'e6', 'c6', 'c5', 'Nc6', 'Bf5', 'Bg4'].map(m => `d4 d5 Nf3 ${m} c4`)],
    why: 'One of the oldest chess manuscripts, kept in Göttingen in Germany, already has this opening.' },
  { id: 'london', name: 'London System', side: 'white', place: 'London', opening: 'london', line: 'd4 d5 Bf4',
    also: ['d4 Nf6 Bf4', 'd4 e6 Bf4', ...['Nf6', 'e6', 'c6', 'c5', 'Nc6', 'Bf5', 'Bg4'].map(m => `d4 d5 Nf3 ${m} Bf4`), ...['e6', 'g6', 'd6', 'c5', 'b6'].map(m => `d4 Nf6 Nf3 ${m} Bf4`)],
    why: 'It got its name from the London tournament of 1922, where it was played several times.' },
  { id: 'catalan', name: 'Catalan Opening', side: 'white', place: 'Barcelona', line: 'd4 Nf6 c4 e6 g3',
    also: ['d4 d5 c4 e6 g3', 'd4 d5 c4 e6 Nf3 Nf6 g3', 'd4 d5 c4 e6 Nf3 Be7 g3', 'd4 Nf6 c4 e6 Nf3 d5 g3'],
    why: 'Savielly Tartakower played it at the Barcelona tournament of 1929, in honour of Catalonia.' },
  { id: 'english', name: 'English Opening', side: 'white', place: 'England', opening: 'english', line: 'c4',
    why: 'The English champion Howard Staunton played it in the match against Saint-Amant in 1843.' },
  { id: 'reti', name: 'Réti Opening', side: 'white', place: 'New York', line: 'Nf3 d5 c4',
    why: 'At New York in 1924 Richard Réti beat the world champion Capablanca, who hadn’t lost for eight years, with it.' },
  { id: 'trompowsky', name: 'Trompowsky Attack', side: 'white', place: 'Rio de Janeiro', line: 'd4 Nf6 Bg5',
    why: 'Named after Octávio Trompowsky, a champion of Brazil, who was born in Rio.' },
  // ---------------- as Black
  { id: 'open', name: 'Open Game', side: 'black', place: 'Salamanca', opening: 'e5black', line: 'e4 e5',
    why: 'Lucena’s chess book, printed in Salamanca in Spain in 1497, already shows openings that begin this way.' },
  { id: 'sicilian', name: 'Sicilian Defence', side: 'black', place: 'Sicily', opening: 'najdorf', line: 'e4 c5',
    why: 'Pietro Carrera, a priest from Sicily, wrote about it in 1617.' },
  { id: 'french', name: 'French Defence', side: 'black', place: 'Paris', opening: 'french', line: 'e4 e6', also: ['e4 e6 d4'],
    why: 'Paris played it against London in a match by post in 1834, and won.' },
  { id: 'caro', name: 'Caro-Kann Defence', side: 'black', place: 'Berlin', opening: 'caro', line: 'e4 c6', also: ['e4 c6 d4'],
    why: 'Horatio Caro of Berlin and Marcus Kann of Vienna wrote about it in 1886.' },
  { id: 'scandi', name: 'Scandinavian Defence', side: 'black', place: 'Valencia', opening: 'scandi', line: 'e4 d5',
    why: 'Whatever its name says, it was first written down in Valencia in Spain, in a poem about a chess game from about 1475.' },
  { id: 'alekhine', name: "Alekhine's Defence", side: 'black', place: 'Budapest', line: 'e4 Nf6',
    why: 'Alexander Alekhine surprised everyone with it at Budapest in 1921.' },
  { id: 'petrov', name: "Petrov's Defence", side: 'black', place: 'St Petersburg', line: 'e4 e5 Nf3 Nf6',
    why: 'Alexander Petrov, the best Russian player of the time, studied it in St Petersburg in the 1800s.' },
  { id: 'qgd', name: "Queen's Gambit Declined", side: 'black', place: 'Buenos Aires', opening: 'qgd', line: 'd4 d5 c4 e6',
    also: ['d4 Nf6 c4 e6 Nc3 d5', 'd4 Nf6 c4 e6 Nf3 d5', 'd4 d5 Nf3 Nf6 c4 e6', 'd4 d5 Nf3 e6 c4'],
    why: 'Capablanca and Alekhine played it in 32 of the 34 games of their world championship match here in 1927.' },
  { id: 'slav', name: 'Slav Defence', side: 'black', place: 'Amsterdam', line: 'd4 d5 c4 c6', also: ['d4 Nf6 c4 c6 Nc3 d5', 'd4 Nf6 c4 c6 Nf3 d5', 'd4 d5 Nf3 Nf6 c4 c6', 'd4 d5 Nf3 c6 c4'],
    why: 'Alekhine and Euwe fought over it in their world championship matches in the Netherlands in 1935 and 1937.' },
  { id: 'kid', name: "King's Indian Defence", side: 'black', place: 'Kyiv', opening: 'kid', line: 'd4 Nf6 c4 g6', also: ['d4 Nf6 Nf3 g6', 'd4 Nf6 Bf4 g6'],
    why: 'Three players who grew strong in Ukraine, Konstantinopolsky, Boleslavsky and Bronstein, made it popular.' },
  { id: 'nimzo', name: 'Nimzo-Indian Defence', side: 'black', place: 'Riga', line: 'd4 Nf6 c4 e6 Nc3 Bb4',
    why: 'Named after Aron Nimzowitsch, who was born in Riga.' },
  { id: 'dutch', name: 'Dutch Defence', side: 'black', place: 'The Hague', line: 'd4 f5', also: ['d4 e6 c4 f5', 'd4 e6 Nf3 f5'],
    why: 'Elias Stein, who lived in The Hague, recommended it in a book of 1789.' },
];
export const stampById = id => STAMPS.find(s => s.id === id) || null;
// Well-known openings without a stamp that begin like one with a stamp: White's play against the Indian defences is no longer an
// English Opening, and the Grünfeld is not a King's Indian.
const NO_STAMP = { white: ['d4 Nf6 c4'], black: ['d4 Nf6 c4 g6 Nc3 d5', 'd4 Nf6 c4 g6 Nf3 Bg7 Nc3 d5', 'd4 Nf6 c4 g6 g3 Bg7 Bg2 d5'] };

export const FIRST_MOVES = 14; // half-moves that are looked at: after that a game no longer changes its opening

// Positions are compared by where the pieces stand and who moves. The games were checked when they were saved, so this only has
// to move the pieces, which is much quicker than playing by the rules: a player can have many hundreds of games.
const START = 'RNBQKBNRPPPPPPPP' + '.'.repeat(32) + 'pppppppprnbqkbnr';
const at = (s, i) => 'abcdefgh'.indexOf(s[i]) + 8 * (s[i + 1] - 1);
function move(board, uci) {
  const from = at(uci, 0), to = at(uci, 2), piece = board[from], there = board[to];
  board[from] = '.';
  if (/k/i.test(piece) && (Math.abs(from - to) === 2 || (/r/i.test(there) && (piece === 'K') === (there === 'R')))) { // castling: also written as the king taking its rook
    const row = from - from % 8, short = to > from;
    board[row + (short ? 7 : 0)] = '.';
    board[row + (short ? 6 : 2)] = piece; board[row + (short ? 5 : 3)] = piece === 'K' ? 'R' : 'r';
    return;
  }
  if (/p/i.test(piece) && there === '.' && (from - to) % 8) board[from - from % 8 + to % 8] = '.'; // en passant
  board[to] = uci[4] ? (piece === 'P' ? uci[4].toUpperCase() : uci[4]) : piece;
}
// The positions after each of the moves, as text.
function positions(moves) {
  const board = [...START];
  return moves.map((m, i) => { move(board, m); return board.join('') + (i % 2 ? 'w' : 'b'); });
}
const uciOf = line => { const pos = Chess.default(); return line.split(' ').map(san => { const m = parseSan(pos, san); if (!m) throw new Error('Not a move: ' + san + ' in ' + line); pos.play(m); return makeUci(m); }); };

let begins = null; // for each side: position -> the stamp it begins, or null
function beginnings() {
  if (begins) return begins;
  begins = { white: new Map(), black: new Map() };
  const add = (side, line, id) => begins[side].set(positions(uciOf(line)).pop(), id);
  for (const s of STAMPS) for (const line of [s.line, ...(s.also || [])]) add(s.side, line, s.id);
  for (const side of ['white', 'black']) for (const line of NO_STAMP[side]) add(side, line, null);
  return begins;
}
// The stamp for a game won by `side` that began with these moves (UCI): the last opening on the list that it came through, so that
// a Queen's Gambit that became a Catalan is a Catalan. Null if there was none.
export function stampFor(side, moves) {
  const map = beginnings()[side];
  let id = null;
  for (const key of positions(moves.slice(0, FIRST_MOVES))) if (map.has(key)) id = map.get(key);
  return id;
}

// ------------------------------------------------------------ which wins count
// A bot may be this much below the player's own rating. Without this the weakest bot would fill the whole book.
export const BELOW = 300;
export const RATED_ENOUGH = 10; // before this many rated games nobody knows the player's level, so every bot counts
export const SHORT = 20;        // half-moves: a sooner win only counts if it was checkmate, not if a friend just gave up
// The weakest bot that counts for a player with this rating (null: every bot does).
export const weakestBot = (rating, games) => (games >= RATED_ENOUGH ? Math.max(0, rating - BELOW) : null);
