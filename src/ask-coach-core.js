// "Ask your coach" (/coach/ask): the answers, worked out by counting a player's own saved games. No AI service. Everything the coach
// may say about a mistake is in KINDS. The mistakes themselves come from Stockfish (src/coach-check.js); src/ask-coach.js shows the answers.
export const NEED_CHECKED = 20;  // checked games needed before the coach speaks about repeated mistakes
export const REPEATED = 3;       // different games with the same kind of mistake...
const SHARE = 0.1;               // ...and at least this part of the checked games, or somebody with many games repeats everything
export const NEED_OPENING = 3;   // games with an opening before it is judged
export const LOOK = 100;         // the latest games that are checked with Stockfish
const NEED_COLOUR = 5;           // games with each colour before they are compared
export const FIRST_PLIES = 30;   // the server sends this much of each game: enough to name the opening

// ------------------------------------------------------------ kinds of mistakes
// go: what to practise, the best match first. A puzzle set is only named when it trains the same thing.
const puzzles = (theme, words) => [`/puzzles?mode=themes&theme=${theme}`, words];
const into = (word, theme, lesson) => ({ title: `Walking into ${word}`, text: `Your opponent had ${word} that won something.`, tip: 'Before you move, look at the checks and captures your opponent would have.', go: [puzzles(theme, `Solve puzzles with ${word}`), [`/lessons?l=${lesson}`, 'Open the lesson']] });
const missed = (word, theme, lesson) => ({ title: `Missing ${word}`, text: `You had ${word} that won something, and played another move.`, tip: 'When it is your move, look at every check and capture first.', go: [puzzles(theme, `Solve puzzles with ${word}`), [`/lessons?l=${lesson}`, 'Open the lesson']] });
export const KINDS = {
  loose: { title: 'Leaving pieces where they can be taken', text: 'Your opponent could simply take something.', tip: 'Before each move, look at what your opponent could take.', go: [['/vision?drill=safe', 'Practise: safe or not?'], ['/lessons?l=hanging', 'Open the lesson']] },
  'into-fork': into('forks', 'fork', 'fork'), 'into-pin': into('pins', 'pin', 'pin'), 'into-skewer': into('skewers', 'skewer', 'skewer'), 'into-discovered': into('discovered attacks', 'discoveredAttack', 'discovered'),
  answer: { title: 'Not seeing a strong answer', text: 'Your move looked safe, but there was a strong answer to it.', tip: 'Before you let go of a piece, ask: what would I play against this?', go: [puzzles('defensiveMove', 'Solve defending puzzles')] },
  'let-mate': { title: 'Letting your king be checkmated', text: 'Your move let your opponent force checkmate.', tip: 'Look at every check your opponent has, and where your king could go.', go: [['/mates', 'Learn the checkmate patterns'], puzzles('mateIn2', 'Solve mate-in-2 puzzles')] },
  'missed-mate': { title: 'Missing a checkmate', text: 'You could force checkmate, and played another move.', tip: 'When the enemy king has few squares, look at every check first.', go: [puzzles('mateIn2', 'Solve mate-in-2 puzzles'), puzzles('mateIn1', 'Mate-in-1 puzzles')] },
  'missed-fork': missed('forks', 'fork', 'fork'), 'missed-pin': missed('pins', 'pin', 'pin'), 'missed-skewer': missed('skewers', 'skewer', 'skewer'), 'missed-discovered': missed('discovered attacks', 'discoveredAttack', 'discovered'),
  'missed-piece': { title: 'Not taking a free piece', text: 'Your opponent left something you could win.', tip: 'After each move of your opponent, look at what it left without a guard.', go: [puzzles('hangingPiece', 'Solve free-piece puzzles'), ['/lessons?l=hanging', 'Open the lesson']] },
  'missed-win': { title: 'Missing a way to win something', text: 'A few good moves in a row would have won a piece or a pawn.', tip: 'When you see a good move, look one move further.', go: [['/puzzles', 'Solve mixed puzzles']] },
  'take-back': { title: 'Not taking back', text: 'Something of yours was taken, and you didn’t take back.', tip: 'When something is taken, first look at every way to take back.', go: [puzzles('hangingPiece', 'Solve free-piece puzzles')] },
  stalemate: { title: 'Stalemate when you were winning', text: 'Your opponent had no legal move left, so the game was a draw.', tip: 'When you are winning, check that your opponent still has a move.', go: [['/lessons?l=mate-stalemate', 'Open the lesson']] },
  opening: { title: 'Going wrong in the first moves', text: 'No piece was lost, but your position got clearly worse within the first 12 moves.', tip: 'Bring out your knights and bishops first, then castle.', go: [['/opening-study', 'Learn an opening'], ['/lessons?l=opening-develop', 'Lesson: a good start']] },
  'rook-endgame': { title: 'Rook endgames', text: 'With only rooks and pawns left, one move made it clearly worse.', tip: 'Keep your rook active, and bring your king closer.', go: [puzzles('rookEndgame', 'Solve rook endgame puzzles'), ['/endgames', 'Practise endgames']] },
  'pawn-endgame': { title: 'Pawn endgames', text: 'With only kings and pawns left, one move made it clearly worse.', tip: 'Bring your king to the middle, in front of your pawns.', go: [puzzles('pawnEndgame', 'Solve pawn endgame puzzles'), ['/endgames', 'Practise endgames']] },
  endgame: { title: 'Endgames', text: 'With few pieces left, one move made it clearly worse.', tip: 'Bring your king into the game when few pieces are left.', go: [puzzles('endgame', 'Solve endgame puzzles'), ['/endgames', 'Practise endgames']] },
  position: { title: 'Quiet moves that don’t help', text: 'No piece was lost, but the position got clearly worse.', tip: 'When nothing is attacked, give your least useful piece a better square.', go: [['/games/guess', 'Guess the moves of great players']] },
};

// ------------------------------------------------------------ which games
// from: a time or null; to: a time (not included) or null.
export const inPeriod = (games, { from = null, to = null } = {}) => games.filter(g => (from === null || g.t >= from) && (to === null || g.t < to));
// The periods, on the player's own calendar. Weeks begin on Sunday, like the weekly challenge.
export function period(id, now = new Date(), own = {}) {
  const day = (y, m, d) => new Date(y, m, d).getTime(), y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  if (id === 'week') return { from: day(y, m, d - now.getDay()), to: null };
  if (id === 'month') return { from: day(y, m, 1), to: null };
  if (id !== 'own') return { from: null, to: null };
  const at = (s, more) => { const p = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return p ? day(+p[1], p[2] - 1, +p[3] + more) : null; };
  return { from: at(own.from, 0), to: at(own.to, 1) };
}

// ------------------------------------------------------------ counting
export function score(games) {
  const of = r => games.filter(g => g.result === r).length, n = games.length, win = of('win'), draw = of('draw'), loss = of('loss');
  return { n, win, draw, loss, pct: n ? Math.round(100 * (win + draw / 2) / n) : null };
}
export function howMany(games) {
  const days = new Map();
  for (const g of games) { const k = new Date(g.t).toDateString(); days.set(k, (days.get(k) || 0) + 1); }
  const [busy, most] = [...days].sort((a, b) => b[1] - a[1])[0] || [null, 0];
  return { n: games.length, friends: games.filter(g => g.friend).length, normal: games.filter(g => g.variant === 'standard').length, days: days.size, busy: busy && most > 1 ? { t: new Date(busy).getTime(), n: most } : null };
}
export function results(games) {
  const white = score(games.filter(g => g.color === 'white')), black = score(games.filter(g => g.color === 'black'));
  const fair = white.n >= NEED_COLOUR && black.n >= NEED_COLOUR && Math.abs(white.pct - black.pct) >= 15;
  const beaten = games.filter(g => g.result === 'win' && g.level && !g.helped && !g.uneven).sort((a, b) => b.level - a.level || b.t - a.t)[0] || null;
  return { all: score(games), white, black, better: fair ? (white.pct > black.pct ? 'white' : 'black') : null, beaten, time: games.filter(g => g.result === 'loss' && /^time( out)?$/i.test(g.end || '')).length };
}

// ------------------------------------------------------------ openings
export const family = name => name.split(/[:,]/)[0].trim();
// name(game) gives the opening of a game, or null. The same opening with White and with Black are two different things to learn.
export function openings(games, name) {
  const by = new Map();
  for (const g of games) {
    const o = g.opens && name(g); if (!o) continue;
    const key = family(o) + '|' + g.color;
    if (!by.has(key)) by.set(key, { name: family(o), color: g.color, games: [] });
    by.get(key).games.push(g);
  }
  const all = [...by.values()].map(o => ({ ...o, ...score(o.games) })), judged = all.filter(o => o.n >= NEED_OPENING);
  return { named: all.reduce((a, o) => a + o.n, 0), most: Math.max(0, ...all.map(o => o.n)), judged,
    best: judged.filter(o => o.pct >= 50).sort((a, b) => b.pct - a.pct || b.n - a.n).slice(0, 3),
    worst: judged.filter(o => o.pct < 50).sort((a, b) => a.pct - b.pct || b.n - a.n).slice(0, 3) };
}

// Where the player leaves the usual moves: the same own move, in the same position, in several games, that few people play there.
// book: data/human-book.json. sans(game): its first moves.
const FEW = 0.04, KNOWN = 200; // under 4% of the moves played there, in a position that was reached at least this often
export function bookMoves(book, line) {
  const entry = book.pos[line.join(' ')], n = new Map();
  if (entry) for (const part of entry.split('|')) for (const x of part.split(' ')) { const k = x.lastIndexOf(':'); if (k > 0) n.set(x.slice(0, k), (n.get(x.slice(0, k)) || 0) + +x.slice(k + 1)); }
  const total = [...n.values()].reduce((a, b) => a + b, 0);
  return { total, moves: [...n].map(([san, c]) => ({ san, share: c / total })).sort((a, b) => b.share - a.share) };
}
export function leaves(games, sans, book) {
  const by = new Map(); let looked = 0;
  for (const g of games) {
    if (!g.opens) continue;
    const list = sans(g).map(s => s.replace(/[+#!?]/g, '')); looked++;
    for (let i = 0; i < Math.min(list.length, book.maxPly); i++) {
      const here = bookMoves(book, list.slice(0, i));
      if (here.total < KNOWN) break;
      const own = here.moves.find(m => m.san === list[i]);
      if (own && own.share >= FEW) continue;
      if ((i % 2 === 0) !== (g.color === 'white')) break; // the opponent left first
      const key = list.slice(0, i + 1).join(' ');
      if (!by.has(key)) by.set(key, { line: list.slice(0, i), played: list[i], usual: here.moves.filter((m, k) => !k || (k === 1 && m.share >= 0.1)), color: g.color, games: [] });
      by.get(key).games.push(g); break;
    }
  }
  return { looked, found: [...by.values()].filter(x => x.games.length >= 2).sort((a, b) => b.games.length - a.games.length).slice(0, 3) };
}
// "1. e4 e5 2. Nf3"
export const lineText = line => line.map((s, i) => (i % 2 ? '' : `${i / 2 + 1}. `) + s).join(' ');

// ------------------------------------------------------------ mistakes
// { checked, enough, found: [{ kind, n, latest: { id, ply }, ...KINDS }] }. n counts games, not moves.
export function repeated(games) {
  const checked = games.filter(g => g.check).sort((a, b) => b.t - a.t), by = new Map();
  for (const g of checked) {
    const seen = new Set();
    for (const [ply, kind] of g.check.m) {
      if (!KINDS[kind] || seen.has(kind)) continue;
      seen.add(kind);
      if (!by.has(kind)) by.set(kind, { kind, n: 0, latest: { id: g.id, ply, t: g.t } });
      by.get(kind).n++;
    }
  }
  const enough = checked.length >= NEED_CHECKED;
  return { checked: checked.length, enough, found: enough ? [...by.values()].filter(x => x.n >= REPEATED && x.n >= checked.length * SHARE).sort((a, b) => b.n - a.n).slice(0, 3).map(x => ({ ...KINDS[x.kind], ...x })) : [] };
}
// Finished endgames with 7 pieces or fewer, looked up in the tablebase.
export function endgames(games) {
  const checked = games.filter(g => g.check), there = checked.filter(g => g.check.tb && g.check.tb !== 'later');
  return { checked: checked.length, reached: there.length, later: checked.filter(g => g.check.tb === 'later').length,
    missed: there.filter(g => g.check.tb.had).sort((a, b) => b.t - a.t).map(g => ({ game: g, ...g.check.tb })) };
}
// The games still to check with Stockfish, newest first.
export const toCheck = games => games.filter(g => g.can).sort((a, b) => b.t - a.t).slice(0, LOOK).filter(g => !g.check || g.check.tb === 'later').sort((a, b) => !!a.check - !!b.check);
