// Typed questions for "Ask your coach". No language model: a question is understood only when every word of it is known here (or is part of
// the name of an opening, a player or a set of pieces). One word too many could change what was asked, so then the answer is null: "Invalid question".
import { Chess } from 'chessops/chess';
import { makeSan, parseSan } from 'chessops/san';

export const plain = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’‘]s\b/g, '').replace(/['’‘]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export const polite = s => String(s).replace(/\b(can|could|would) you\b/i, ' ');
const set = s => new Set(s.split(' '));
export const GLUE = set('a an the i me my mine myself do does did have has had is are was were am be been in on of to at for from with by and or it that this these those what which where when how please tell show give coach hey hi hello so far ever all time total list see want know would like');

// ------------------------------------------------------------ my games
const GAME = 'game games match matches chess play played playing checkblitz';
const ASKS = [ // [answer, words of which one of each group must be there, other words that may be there]
  ['many', ['many much number count', 'game games match matches chess play played'], `${GAME} many much number count vsbots vsfriends`],
  ['results', ['result results score scores record win wins won winning lose loses lost losing draw draws drew drawn percent percentage doing do did'], `${GAME} result results score scores record win wins won winning lose loses lost losing draw draws drew drawn percent percentage rate many often number well good doing go going white black or more as usually`],
  ['best', ['best strongest favourite favorite', 'opening openings'], `${GAME} best strongest favourite favorite opening openings work works`],
  ['worst', ['worst weakest bad', 'opening openings'], `${GAME} worst weakest bad opening openings`],
  ['book', ['leave leaving left forget different', 'book theory usual known normal opening openings'], `${GAME} leave leaving left forget different book theory usual known normal opening openings move moves`],
  ['mistakes', ['mistake mistakes blunder blunders error errors wrong'], `${GAME} mistake mistakes blunder blunders error errors wrong repeat repeated repeating keep making make made often most common commonly usually biggest main doing always again lot many go goes going kind kinds type types`],
  ['endgames', ['miss missed throw thrown threw gave give away spoil spoiled spoilt', 'endgame endgames ending endings'], `${GAME} miss missed throw thrown threw gave away spoil spoiled spoilt endgame endgames ending endings won win winning drawn draw any many`],
  ['practise', ['practise practice train training improve better work learn study'], 'practise practice train training improve better work learn study should need must get next now on today chess game become player puzzle puzzles'],
].map(([id, need, may]) => ({ id, need: need.map(set), may: set(may) }));

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// The time in a question: { when, from, to, rest }. rest: the question without it.
export function timeIn(text, now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate(), own = (a, b) => ({ when: 'own', from: iso(a), to: iso(b) }), day = n => new Date(y, m, d - n);
  const month = String.raw`(${MONTHS.map(x => `${x}|${x.slice(0, 3)}`).join('|')}|sept)`, at = s => MONTHS.findIndex(x => x.startsWith(s.slice(0, 3)));
  const RULES = [
    [/\bthis week\b/, () => ({ when: 'week' })], [/\bthis month\b/, () => ({ when: 'month' })],
    [/\btoday\b/, () => own(day(0), day(0))], [/\byesterday\b/, () => own(day(1), day(1))],
    [/\blast week\b/, () => own(day(now.getDay() + 7), day(now.getDay() + 1))], [/\blast month\b/, () => own(new Date(y, m - 1, 1), new Date(y, m, 0))],
    [/\bthis year\b/, () => own(new Date(y, 0, 1), day(0))], [/\blast year\b/, () => own(new Date(y - 1, 0, 1), new Date(y - 1, 11, 31))],
    [/\b(?:last|past) (\d{1,3}) days?\b/, x => (+x[1] ? own(day(+x[1] - 1), day(0)) : null)], [/\b(?:last|past) (\d{1,2}) weeks?\b/, x => (+x[1] ? own(day(7 * x[1] - 1), day(0)) : null)],
    [new RegExp(`\\b(?:in|during|for) ${month}(?: (20\\d\\d))?\\b`), x => { const k = at(x[1]), year = x[2] ? +x[2] : k > m ? y - 1 : y; return own(new Date(year, k, 1), new Date(year, k + 1, 0)); }],
    [/\b(?:in|during|for) (20\d\d)\b/, x => own(new Date(+x[1], 0, 1), new Date(+x[1], 11, 31))],
  ];
  for (const [re, of] of RULES) { const x = re.exec(text), t = x && of(x); if (t) return { ...t, rest: text.replace(re, ' ').replace(/ +/g, ' ').trim() }; }
  return { when: null, rest: text };
}
export function aboutMine(typed, now) {
  const text = plain(polite(typed)).replace(/\bagainst (?:my |the )?(friends|bots)\b/, 'vs$1');
  const { rest, ...time } = timeIn(text, now), words = rest.split(' ').filter(Boolean);
  if (words.some(w => /^(are|is|was|were)$/.test(w)) && !words.some(w => /^(i|my|mine)$/.test(w))) return null; // not about the player: "How many games are there?"
  const fits = ASKS.filter(a => a.need.every(n => words.some(w => n.has(w))) && words.every(w => a.may.has(w) || GLUE.has(w)));
  // "How many games did I win?" is about results: "do" and "did" alone only count when nothing else fits.
  const sure = fits.filter(a => a.id !== 'results' || words.some(w => a.need[0].has(w) && w !== 'do' && w !== 'did') || /^(so )?how (did|do) i do$/.test(rest));
  const pick = sure.find(a => a.id === 'endgames') || sure.find(a => a.id === 'practise') || sure.find(a => a.id === 'mistakes') || sure.find(a => a.id === 'results' && words.some(w => /^(win|won|lose|lost|draw|drew|drawn)/.test(w))) || (sure.length === 1 ? sure[0] : null);
  return pick ? { ask: pick.id, ...time } : null;
}

// ------------------------------------------------------------ openings
const NICK = { 'london system': ['d4', 'd5', 'Bf4'], london: ['d4', 'd5', 'Bf4'], spanish: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'spanish opening': ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'spanish game': ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'] };
const OPENING = set('play played plays playing people players player usually usual most common normal move moves next after opening openings game games master masters famous go goes start starts begin begins against name called database who');
const VAGUE = set('defense defence gambit attack variation system line lines counterattack');
const SPELL = { defence: 'defense', centre: 'center', gambits: 'gambit' };
// Openings whose name has every one of these words: [[name, moves]], the shortest names first. half: the last word may be unfinished.
export function openingsNamed(words, list, half) {
  const want = words.map(w => SPELL[w] || w), found = new Map();
  if (!want.length) return [];
  for (const [, name, moves] of list) {
    const have = plain(name).split(' ');
    if (want.every((w, i) => have.some(h => h === w || (half && i === want.length - 1 && h.startsWith(w)))) && !(found.has(name) && found.get(name).length <= moves.length)) found.set(name, moves);
  }
  return [...found].sort((a, b) => a[0].length - b[0].length);
}
export const openingWords = typed => plain(polite(typed)).split(' ').filter(w => w && !GLUE.has(w) && !OPENING.has(w));
// { line: [san] }: moves in the question ("after 1. e4 e5"), or the opening it names.
export function aboutOpening(typed, list) {
  const pos = Chess.default(), line = []; let other = false;
  for (const w of polite(typed).replace(/(\d+)\.+/g, ' ').split(/[\s,?!]+/).filter(Boolean)) {
    const m = /[1-8O]/.test(w) && parseSan(pos, w.replace(/0-0-0/, 'O-O-O').replace(/0-0/, 'O-O'));
    if (m) { line.push(makeSan(pos, m)); pos.play(m); } else if (w.split(/[^A-Za-z0-9]+/).some(x => plain(x) && !GLUE.has(plain(x)) && !OPENING.has(plain(x)))) other = true;
  }
  if (line.length) return other ? null : { line };
  const words = openingWords(typed); if (words.every(w => VAGUE.has(w))) return null;
  if (NICK[words.join(' ')]) return { line: NICK[words.join(' ')] };
  // "Italian Game": the word "game" is dropped above, but the shortest name with the others is the one that is meant.
  const [best] = openingsNamed(words, list); return best ? { line: best[1].split(' ') } : null;
}

// ------------------------------------------------------------ players
const PLAYER = set('game games match matches played play plays player famous master masters find search look up any some database many');
const NOT_A_NAME = set('best better strongest greatest good worst who whom whose why won win wins winner champion champions championship world rating elo old age born country beat beats beaten vs versus against than more most opening openings endgame not no number one latest last first today year chess possibilities possible rules king queen rook bishop knight pawn checkmate stalemate');
export function aboutPlayer(typed) {
  const all = plain(polite(typed)).split(' ').filter(Boolean);
  if (all.some(w => NOT_A_NAME.has(w) || /\d/.test(w))) return null;
  const name = all.filter(w => !GLUE.has(w) && !PLAYER.has(w));
  return name.length && name.length <= 4 && name.join('').length > 1 ? { player: name.join(' ') } : null;
}

// ------------------------------------------------------------ endgames
export const ENDINGS = [['King and pawn against king', '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1'], ['Queen against king', '8/8/8/4k3/8/8/8/4K2Q w - - 0 1'], ['Rook against king', '8/8/8/4k3/8/8/8/R3K3 w - - 0 1'],
  ['Two bishops against king', '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1'], ['Bishop and knight against king', '8/8/8/4k3/8/8/8/1N2KB2 w - - 0 1'], ['Two knights against king', '8/8/8/4k3/8/8/8/1N2K1N1 w - - 0 1'],
  ['Queen against rook', '8/2k5/3r4/8/8/8/8/1Q2K3 w - - 0 1'], ['Rook against bishop', '8/8/3k4/3b4/8/3K4/8/4R3 w - - 0 1'], ['Rook against knight', '8/8/3k4/3n4/8/3K4/8/4R3 w - - 0 1'],
  ['Rook and pawn against rook', '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1']];
const PIECES = { queen: 'q', queens: 'q', rook: 'r', rooks: 'r', bishop: 'b', bishops: 'b', knight: 'n', knights: 'n', pawn: 'p', pawns: 'p' };
const ENDGAME = set('who whos wins win winning won draw drawn position endgame ending board move best result how checkmate mate lone only just alone');
const pieces = side => {
  let n = 1, out = '';
  for (const w of side.split(' ').filter(Boolean)) {
    if (w === 'two' || w === '2') n = 2; else if (PIECES[w]) { out += PIECES[w].repeat(n); n = 1; } else if (w !== 'king' && !GLUE.has(w) && !ENDGAME.has(w)) return null;
  }
  return n > 1 ? null : [...out].sort().join('');
};
// { ending: its number in ENDINGS } for pieces with an example here, { board: true } for "Who wins?" about the board.
export function aboutEndgame(typed) {
  const sides = plain(polite(typed)).split(/ (?:vs|v|versus|against) /);
  if (sides.length === 1) return /\bwho\b/.test(sides[0]) && pieces(sides[0]) === '' && !/\bking\b/.test(sides[0]) ? { board: true } : null;
  const got = sides.map(pieces); if (sides.length > 2 || got.includes(null)) return null;
  const i = ENDINGS.findIndex(([name]) => { const x = plain(name).split(' against ').map(pieces); return (x[0] === got[0] && x[1] === got[1]) || (x[0] === got[1] && x[1] === got[0]); });
  return i < 0 ? null : { ending: i };
}

// What to type instead, for each category.
export const EXAMPLES = {
  mine: ['How many games did I play this week?', 'Did I win more with White or Black?', 'What are my best openings?', 'What mistakes do I repeat?'],
  opening: ['What is played in the Caro-Kann?', 'What do people play after 1. e4 e5 2. Nf3?', 'Show me the Vienna Game'],
  player: ['Show me games by Magnus Carlsen', 'Kasparov', 'Games of Mikhail Tal'],
  endgame: ['Who wins with rook against bishop?', 'King and pawn against king', 'Who wins this position?'],
};
