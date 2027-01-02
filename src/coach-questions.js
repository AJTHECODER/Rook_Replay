// Typed questions for "Ask your coach". No language model: a question is understood only when every word of it is known here (or is part of
// the name of an opening, a player or a set of pieces). One word too many could change what was asked, so then the answer is null: "Invalid question".
import { Chess } from 'chessops/chess';
import { makeSan, parseSan } from 'chessops/san';

const plainWords = o => Object.assign(Object.create(null), o); // so that "constructor" is a word like any other

export const plain = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’‘]s\b/g, '').replace(/['’‘]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/\b(king|queen|bishop)s (?=(?:indian|gambit|fianchetto|opening)\b)/g, '$1 ').trim();
export const polite = s => String(s).replace(/\b(can|could|would) you\b/i, ' ');
const set = s => new Set(s.split(' '));
export const GLUE = set('a an the i me my mine myself do does did have has had is are was were am be been in on of to at for from with by and or it that this these those what which where when how please tell show give coach hey hi hello so far ever all time total list see want know would like');

// ------------------------------------------------------------ my games
const GAME = 'game games match matches chess play played playing checkblitz';
const ASKS = [ // [answer, words of which one of each group must be there, other words that may be there]
  ['many', ['many much number count often busiest most', 'game games match matches chess play played day days'], `${GAME} many much number count often times busiest most day days`],
  ['results', ['result results score scores record win wins won winning lose loses lost losing draw draws drew drawn beat beaten percent percentage doing do did'], `${GAME} beat beaten times average result results score scores record win wins won winning lose loses lost losing draw draws drew drawn percent percentage rate end ended usually many often number well good doing go going white black or more as usually`],
  ['best', ['best strongest', 'opening openings'], `${GAME} best strongest opening openings work works`],
  ['worst', ['worst weakest bad', 'opening openings'], `${GAME} worst weakest bad opening openings`],
  ['book', ['leave leaving left forget different', 'book theory usual known normal opening openings'], `${GAME} leave leaving left forget different book theory usual known normal opening openings move moves`],
  ['mistakes', ['mistake mistakes blunder blunders error errors wrong weakness weaknesses weak'], `${GAME} weakness weaknesses weak spots points mistake mistakes blunder blunders error errors wrong repeat repeated repeating keep making make made often most common commonly usually biggest main doing always again lot many go goes going kind kinds type types`],
  ['endgames', ['miss missed throw thrown threw gave give away spoil spoiled spoilt', 'endgame endgames ending endings'], `${GAME} miss missed throw thrown threw gave away spoil spoiled spoilt endgame endgames ending endings won win winning drawn draw any many`],
  ['practise', ['practise practice train training improve better work learn study stop avoid fewer less'], 'stop avoid fewer less making make mistake mistakes blunder blunders blundering losing lose games move moves good practise practice train training improve better work learn study should need must get next now on today chess game become player puzzle puzzles'],
].map(([id, need, may]) => ({ id, need: need.map(set), may: set(may) }));

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// The time in a question: { when, from, to, rest }. rest: the question without it.
export function timeIn(text, now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate(), own = (a, b) => ({ when: 'own', from: iso(a), to: iso(b) }), day = n => new Date(y, m, d - n);
  const month = String.raw`(${MONTHS.map(x => `${x}|${x.slice(0, 3)}`).join('|')}|sept)`, at = s => MONTHS.findIndex(x => x.startsWith(s.slice(0, 3)));
  const RULES = [
    // "In the last month" is the 30 days up to today, "last month" the month before this one.
    [/\b(?:(?:in|over|during|within|for) the last|(?:(?:in|over|during|within|for) )?(?:the )?past) (week|month|year)\b/, x => own(day({ week: 6, month: 29, year: 364 }[x[1]]), day(0))],
    [/\bthis week\b/, () => ({ when: 'week' })], [/\bthis month\b/, () => ({ when: 'month' })],
    [/\b(?:recently|lately)\b/, () => own(day(29), day(0))], [/\btoday\b/, () => own(day(0), day(0))], [/\byesterday\b/, () => own(day(1), day(1))],
    [/\blast week\b/, () => own(day(now.getDay() + 7), day(now.getDay() + 1))], [/\blast month\b/, () => own(new Date(y, m - 1, 1), new Date(y, m, 0))],
    [/\bthis year\b/, () => own(new Date(y, 0, 1), day(0))], [/\blast year\b/, () => own(new Date(y - 1, 0, 1), new Date(y - 1, 11, 31))],
    [/\b(?:last|past) (\d{1,3}) days?\b/, x => (+x[1] ? own(day(+x[1] - 1), day(0)) : null)], [/\b(?:last|past) (\d{1,2}) weeks?\b/, x => (+x[1] ? own(day(7 * x[1] - 1), day(0)) : null)],
    [new RegExp(`\\b(?:in|during|for) ${month}(?: (20\\d\\d))?\\b`), x => { const k = at(x[1]), year = x[2] ? +x[2] : k > m ? y - 1 : y; return own(new Date(year, k, 1), new Date(year, k + 1, 0)); }],
    [/\b(?:in|during|for) (20\d\d)\b/, x => own(new Date(+x[1], 0, 1), new Date(+x[1], 11, 31))],
  ];
  for (const [re, of] of RULES) { const x = re.exec(text), t = x && of(x); if (t) return { ...t, rest: text.replace(re, ' ').replace(/ +/g, ' ').trim() }; }
  return { when: null, rest: text };
}
// ---- what the player did: labels of moves, castling, captures...
const LABEL = { brilliant: 'brilliant brilliants brilliancy brilliancies', great: 'great', speculative: 'speculative speculatives speculation gamble gambles', best: 'best', excellent: 'excellent', good: 'good', book: 'book', forced: 'forced',
  inaccuracy: 'inaccuracy inaccuracies inaccurate', mistake: 'mistake mistakes', miss: 'miss misses missed', blunder: 'blunder blunders blundered blundering' };
const LABEL_OF = new Map(Object.entries(LABEL).flatMap(([k, w]) => w.split(' ').map(x => [x, k])));
const NEEDS_MOVE = new Set(['best', 'good', 'great', 'book', 'forced', 'excellent', 'miss']); // "good" alone says little, "good moves" is a label
const COUNTING = 'many much often number count counts times time average per each every most more make makes made making play played plays playing find found get got have move moves game games match matches chess checkbliz checkblitz last latest first there any some kind';
const LABEL_MAY = set(`${COUNTING} called labelled labeled reviewed review without no zero`);
const ACT = { castle: 'castle castled castles castling castel', take: 'capture captures captured capturing take took taken takes taking', check: 'check checks', promote: 'promote promoted promotes promotion promotions promoting', passant: 'passant' };
const ACT_OF = new Map(Object.entries(ACT).flatMap(([k, w]) => w.split(' ').map(x => [x, k])));
const MAN = plainWords({ pawn: 'p', pawns: 'p', knight: 'n', knights: 'n', horse: 'n', horses: 'n', bishop: 'b', bishops: 'b', rook: 'r', rooks: 'r', queen: 'q', queens: 'q', king: 'k', kings: 'k' });
const ACT_MAY = set(`${COUNTING} en piece pieces give gave gives given giving kingside queenside side long short lot favourite favorite usually opponent opponents total use used moved moving lose lost losing trade traded`);
const RESULT_WORDS = 'win wins won winning lose loses lost losing draw draws drew drawn beat beaten result results score scores';
const MORE = [ // [answer, a word of each group must be there, words that may be there]
  ['ends', ['checkmate checkmates checkmated mate mated mates stalemate stalemates stalemated resign resigned resigns resignation resignations flagged repetition'], `${GAME} ${RESULT_WORDS} checkmate checkmates checkmated mate mated mates stalemate stalemates stalemated resign resigned resigns resignation flagged repetition many much often number count times get got opponent opponents did end ended somebody someone anybody anyone`],
  ['streak', ['streak streaks row'], `${GAME} ${RESULT_WORDS} streak streaks row longest best biggest highest current unbeaten most many number long`],
  ['long', ['longest shortest quickest fastest slowest length long fast quickly'], `${GAME} ${RESULT_WORDS} longest shortest quickest fastest slowest length long fast quickly average usual usually last move moves many`],
  ['moves', ['good bad accurate accuracy accurately quality wrong error errors well', 'move moves accurate accuracy accurately error errors'], `${GAME} ${COUNTING} good bad accurate accuracy accurately quality wrong error errors well average`],
  ['moves', ['kind kinds type types label labels', 'move moves'], `${GAME} ${COUNTING} kinds type types label labels`],
  ['bestwin', ['best strongest hardest toughest greatest highest biggest', 'win wins beat beaten won victory'], `${GAME} best strongest hardest toughest greatest highest biggest win wins beat beaten won victory bot bots opponent opponents player level`],
  ['bestwin', ['best strongest', 'game match'], 'best strongest game match played play chess'],
  ['who', ['who opponent opponents'], `${GAME} ${RESULT_WORDS} who opponent opponents most often many much usual usually against different vs bot bots friend friends`],
  ['who', ['many', 'bots friends opponents people players', 'beat beaten play played won'], `${GAME} ${RESULT_WORDS} many different bots friends opponents people players`],
  ['speeds', ['control controls clock blitz bullet rapid'], `${GAME} ${RESULT_WORDS} time times control controls clock blitz bullet rapid classical most often usual usually favourite favorite best many or more`],
  ['first', ['first', 'move moves'], `${GAME} first move moves usual usually most often favourite favorite common start open opening with`],
  ['openings', ['opening openings', 'most often usual usually favourite favorite common commonly play played list which'], `${GAME} opening openings most often usual usually favourite favorite common commonly list different kinds win with`],
  ['started', ['start started join joined'], 'start started playing play chess checkblitz join joined game'],
  ['rating', ['getting improving improved gotten', 'better improving improved i'], 'getting better improving improved gotten at chess playing worse stronger lately'],
  ['started', ['first', 'game match'], 'first game match play played ever chess'],
  ['rating', ['rating ratings elo'], 'rating ratings elo current chess checkblitz now high good level blitz much many points'],
  ['puzzles', ['puzzle puzzles', 'solve solved solving did done many'], 'puzzle puzzles solve solved solving did done many much number count right correctly'],
].map(([id, need, may]) => ({ id, need: need.map(set), may: set(may) }));
const SMALL = set('ive im whats hows whos wheres any some overall altogether yet already actually just really there exactly roughly about as you');
const known = w => GLUE.has(w) || SMALL.has(w);
const NUMBER = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20, thirty: 30, fifty: 50, hundred: 100 };
const KINDS_OF_CHESS = [[/\b(chess960|chess 960|960|fischer ?random)\b/, 'chess960'], [/\bcrazyhouse\b/, 'crazyhouse'], [/\bking of the hill\b/, 'kingofthehill'], [/\b(three|3) ?checks?\b/, 'threecheck'], [/\batomic\b/, 'atomic'], [/\banti ?chess\b/, 'antichess'], [/\bhorde\b/, 'horde'], [/\bracing kings\b/, 'racingkings'], [/\bnormal chess\b/, 'standard']];
// One letter wrong, missing, too many or swapped ("speculitive", "brillaint"): only for the long words of a label or castling.
const near = (a, b) => {
  if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
};
const LONG = [...LABEL_OF.keys(), ...ACT_OF.keys(), 'checkmate', 'checkmated', 'stalemate', 'openings', 'opening'].filter(w => w.length > 6);
const spell = w => (w.length > 5 && !LONG.includes(w) && LONG.find(x => near(w, x))) || w;

// Which games: { color, vs, last, speed, variant } and the question without those words.
function which(text) {
  const only = {}, take = (re, f) => { const x = re.exec(text); if (x) { f(x); text = text.replace(re, ' ').replace(/ +/g, ' ').trim(); } return !!x; };
  take(/\b(?:(?:in|over|from|of|for|during) )?(?:(?:my|the) )?(?:very )?(?:last|latest|past|previous|recent|most recent) (?:(\d{1,3}|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|fifty|hundred) )?(games?|match(?:es)?|opponent)\b/, x => { only.last = x[1] ? +x[1] || NUMBER[x[1]] || 1 : /(games|matches)$/.test(x[2]) ? 10 : 1; });
  take(/\b(?:against|vs|versus) (?:my |the |a )?(friends?|bots?|computers?)\b/, x => { only.vs = /^f/.test(x[1]) ? 'friends' : 'bots'; });
  if (!(/\bwhite\b/.test(text) && /\bblack\b/.test(text))) take(/\b(?:against|vs|versus) (?:the )?(white|black)(?: pieces)?\b/, x => { only.color = x[1] === 'white' ? 'black' : 'white'; }) || take(/\b(?:(?:as|with|playing|for) )?(?:the )?(white|black)(?: pieces)?\b/, x => { only.color = x[1]; });
  for (const [re, id] of KINDS_OF_CHESS) if (take(re, () => { only.variant = id; })) break;
  if (/\b(games?|win|won|lose|lost|do|did|play|played|moves?|mistakes?|blunders?)\b/.test(text) && !/\b(rating|elo|bullet or|blitz or|rapid or)\b/.test(text)) take(/\b(?:in |at )?(bullet|blitz|rapid|classical)\b(?: chess)?/, x => { only.speed = x[1]; });
  return [text, Object.keys(only).length ? only : null];
}
function find(words, rest, filter, own) {
  const start = words.filter(w => !/^(so|the|in|with|as|on|at|for|of|and|to|against|my|a|chess|usually|normally|games|when|playing)$/.test(w)).join(' ');
  if (words.some(w => /^(are|is|was|were)$/.test(w)) && !own && !/^how many moves (are|were) \w+$/.test(rest)) return null; // not about the player: "How many games are there?"
  if (filter && filter.last === 1 && words.every(w => known(w) || set(`${GAME} ${RESULT_WORDS} did opponent who`).has(w))) return { ask: 'last' };
  if (/^how long (have|had) i (been )?(playing|played)\b/.test(rest) && words.every(w => known(w) || /^(long|playing|played|chess|checkblitz)$/.test(w))) return { ask: 'started' };
  // "How do I castle?" wants a lesson, not a number.
  const lesson = /\bhow (?:(?:do|can|could|should|would) i|to) (?!do\b)/.test(rest), few = words.filter(w => !GLUE.has(w)).length <= 2 && !words.some(w => /^(what|how|who|which|is|are)$/.test(w));
  if (/\b(miss|missed|missing) (?:a |any |the )?(?:wins?|chances?)\b/.test(rest) && own && words.every(w => known(w) || /^(miss|missed|missing|wins?|chances?|many|often|times|games?)$/.test(w))) return { ask: 'label', kinds: ['miss'] };
  const kinds = [...new Set(words.map(w => LABEL_OF.get(w)).filter(Boolean))], moves = words.some(w => /^moves?$/.test(w));
  const labels = kinds.length && !lesson && !(words.includes('what') && !own) && words.every(w => LABEL_OF.has(w) || LABEL_MAY.has(w) || known(w)) && kinds.every(k => moves || words.includes('misses') || !NEEDS_MOVE.has(k));
  if (labels && !/^(what|which) (mistakes?|blunders?)\b/.test(rest) && !/\bgood (are|were|is) my moves?\b/.test(rest) && !/^(what|which) (are|is|was|were) my (best|good) moves?$/.test(rest)) return { ask: 'label', kinds };
  const act = words.map(w => ACT_OF.get(w)).find(Boolean), man = words.map(w => MAN[w]).find(Boolean), lost = words.some(w => /^(lose|lost|losing)$/.test(w));
  const what = act || (man || words.includes('piece') || words.includes('pieces') ? lost ? 'lost' : words.some(w => /^(move|moved|moves|moving|use|used|play|played|favourite|favorite)$/.test(w)) ? 'moved' : null : /\bmany moves\b/.test(rest) ? 'moves' : null);
  if (what && !lesson && (own || few) && words.every(w => ACT_OF.has(w) || MAN[w] || ACT_MAY.has(w) || known(w)) && words.some(w => /^(many|much|often|number|count|most|times|did|have|which|any|average|lot|favourite|favorite)$/.test(w)) + (few && !!act)) return { ask: 'did', act: what, man };
  const fit = list => list.filter(a => a.need.every(n => words.some(w => n.has(w))) && words.every(w => a.may.has(w) || known(w)));
  if (own && /\b(against|after|to|vs) (1 )?(e4|d4|c4|nf3)$/.test(rest) && words.every(w => known(w) || /^(against|after|vs|1|e4|d4|c4|nf3|play|played|usually|usual|answer|reply|move|moves|most|often)$/.test(w))) return { ask: 'first' };
  if (own && /\b(show|list|see|open|find|where)\b.*\bgames$/.test(rest) && words.every(w => known(w) || /^(list|open|find|played|games|saved)$/.test(w))) return { ask: 'last' };
  if (own && /^(?:what|which|show|list|see)?\b.*\bmoves?\b/.test(rest) && words.includes('moves') && words.every(w => known(w) || /^(moves|make|made|play|played|games?|chess|list|most|often|did)$/.test(w))) return { ask: 'moves' };
  if (/^when did i (last )?play( last)?$/.test(rest)) return { ask: 'last' };
  if (/^(did|do|have|was|am) i (play |played |playing |doing |do )?(well|good|bad|badly|better)\b/.test(rest) && words.every(w => known(w) || /^(play|played|playing|doing|do|well|good|bad|badly|games?)$/.test(w))) return { ask: 'results' };
  if (/^(so )?how (did|do|have|am) i (do|doing|done|perform)$/.test(start) || /^(so )?how (did|have) i (play|played)$/.test(start)) return { ask: 'results' };
  if (words.includes('white') && words.includes('black') || words.some(w => /^colou?rs?$/.test(w))) return own && words.every(w => known(w) || set(`${GAME} ${RESULT_WORDS} white black color colour colors colours better best worse worst stronger strongest more often most favourite favorite or good`).has(w)) ? { ask: 'results' } : null;
  const more = fit(MORE)[0], fits = fit(ASKS);
  // "How many games did I win?" is about results: "do" and "did" alone only count when nothing else fits.
  const sure = fits.filter(a => a.id !== 'results' || words.some(w => a.need[0].has(w) && !/^(do|did|doing)$/.test(w)) || /\bhow (am|was) i doing\b/.test(rest));
  const pick = sure.find(a => a.id === 'endgames') || sure.find(a => a.id === 'practise') || sure.find(a => a.id === 'mistakes') || (more && !lesson && (own || more.id === 'who') ? more : null)
    || sure.find(a => a.id === 'results' && !lesson && words.some(w => /^(win|won|lose|lost|draw|drew|drawn|beat|beaten)/.test(w))) || (sure.length === 1 && !lesson ? sure[0] : null);
  if (pick && pick.id === 'mistakes' && filter && filter.last && filter.last < 20) return { ask: 'label', kinds: ['blunder', 'mistake', 'miss', 'inaccuracy'] }; // too few games for a habit
  return pick ? { ask: pick.id } : null;
}
const ALL_KNOWN = new Set([...ASKS, ...MORE].flatMap(a => [...a.may]).concat([...LABEL_OF.keys(), ...ACT_OF.keys(), ...Object.keys(MAN), ...LABEL_MAY, ...ACT_MAY]));
// Questions about what somebody else did, or about one move or game that the counts don't tell apart: a wrong number would be worse than no answer.
const HOW_IT_ENDED = /\b(resign\w*|flagged|checkmated?s?|mated?s?|stalemated?s?)\b/;
function notMine(text) {
  if (/\bagainst me\b/.test(text) || /\b(was|were|am) i (?:ever |often )?in check\b/.test(text) || /\btimes (was|were) i in check\b/.test(text)) return true;
  if (/\b(opponents?|computers?|bots?) (?:\w+ )?(castled?s?|captured?s?|took|takes?|gave|gives?|promoted?s?|lost|loses?|wins?|won|made|makes?|moved?s?|played?s?|blundered|checked)\b/.test(text) && /\b(did|do|does|has|have) (?:my |the |an )?(opponents?|computers?|bots?)\b/.test(text) && !HOW_IT_ENDED.test(text)) return true;
  if (/\bfirst (?:\w+ )?(games?|match|matches|moves?)\b/.test(text) && /\b(blunder\w*|mistakes?|inaccurac\w+|brilliant\w*|great|best|miss\w*|captur\w+|take|took|castl\w+|checks?|promot\w+|lose|lost|pieces?|pawns?|accura\w+)\b/.test(text)) return true;
  if (/\b(captur\w+|take|took|taken|checks?)\b.*\bwith (?:my |the |a |an )?(pawns?|knights?|bishops?|rooks?|queens?|kings?)\b/.test(text)) return true;
  if (/\bpromot\w+\b.*\b(?:to|into) (?:a |an )?(knights?|bishops?|rooks?|queens?)\b/.test(text)) return true;
  return false;
}
const TOO_SHORT = set('open closed modern old line lines double main attack variation system opening game early new declined accepted no not without me you offer offered offers accept refuse refused endgame ending');
// { ask, when, from, to, only, kinds, act, man } or null. names: { openings: the list of names, opponents: [names] }, to understand "with the Caro-Kann" and "against Rishi".
export function aboutMine(typed, now, names = {}) {
  const text = plain(polite(typed)).replace(/\b(on|out of|by) time\b/, 'flagged').replace(/\bran out of time\b/, 'flagged').split(' ').map(spell).join(' ');
  const { rest: timed, ...time } = timeIn(text, now), [rest, filter] = which(timed);
  const words = rest.split(' ').filter(Boolean), done = (q, more) => { const only = { ...filter, ...more }; return q && { ...q, ...time, ...(Object.keys(only).length ? { only } : {}) }; };
  if (!words.length && !filter) return null;
  if (notMine(text)) return null;
  // "The King's Indian" is an opening, not a king.
  const royal = /\b(king|queen|bishop) (indian|gambit|fianchetto|opening)\b/.exec(rest);
  if (royal && names.openings) {
    const extra = words.filter(w => !known(w) && !ALL_KNOWN.has(w) && !royal[0].split(' ').includes(w)), open = [...royal[0].split(' '), ...extra], found = openingsNamed(open, names.openings);
    const left = rest.replace(royal[0], ' ').split(' ').filter(w => w && !extra.includes(w) && !/^(against|vs|versus|defen[cs]e|attack|accepted|declined)$/.test(w));
    const q = found.length && /\b(i|my|mine|me)\b/.test(text) && (find(left, left.join(' '), filter, true) || (/\bplay(ed)?\b/.test(rest) && /\b(many|often)\b/.test(rest) ? { ask: 'many' } : null));
    return q ? done(q, { open, called: found[0][0] }) : null;
  }
  if (royal) return null; // the names aren't here yet: src/ask-coach.js asks again with them
  const own = /\b(i|my|mine|me|ive|im)\b/.test(text), q = find(words, rest, filter, own); if (q) return done(q);
  // Words that aren't known here may be an opening or somebody the player has played.
  const other = words.filter(w => !known(w) && !ALL_KNOWN.has(w)), left = words.filter(w => !other.includes(w) && !/^(against|vs|versus)$/.test(w));
  if (!other.length || other.length > 5 || !own || /\bhow (?:(?:do|can|could|should|would) i|to) (?!do\b)/.test(rest)) return null;
  const again = () => find(left, left.join(' '), filter, own) || (/\bplay(ed)?\b/.test(rest) && /\b(many|often)\b/.test(rest) ? { ask: 'many' } : null);
  if (/\b(against|vs|versus|play|played|beat|beaten)\b/.test(rest) && (names.opponents || []).some(n => other.every(w => plain(n).split(' ').includes(w)))) return done(again(), { against: other });
  if (!other.every(w => TOO_SHORT.has(w) || VAGUE.has(w)) && names.openings) { const found = openingsNamed(other, names.openings); if (found.length) return done(again(), { open: other.map(w => SPELL[w] || w), called: found[0][0] }); }
  return null;
}

// ------------------------------------------------------------ openings
const NICK = plainWords({ 'two knights': ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'], 'two knights defense': ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'], alapin: ['e4', 'c5', 'c3'], 'london system': ['d4', 'd5', 'Bf4'], london: ['d4', 'd5', 'Bf4'], spanish: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'spanish opening': ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'spanish game': ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'] });
const OPENING = set('play played plays playing people players player usually usual most common normal move moves next after opening openings game games master masters famous go goes start starts begin begins against name called database who');
const VAGUE = set('defense defence gambit attack variation system line lines counterattack');
const SPELL = plainWords({ defence: 'defense', centre: 'center', gambits: 'gambit' });
// Openings whose name has every one of these words: [[name, moves]], the shortest names first. half: the last word may be unfinished.
export function openingsNamed(words, list, half) {
  const want = words.map(w => SPELL[w] || w), found = new Map();
  if (!want.length) return [];
  for (const [, name, moves] of list) {
    const have = plain(name).split(' ');
    if (want.every((w, i) => have.some(h => h === w || (half && i === want.length - 1 && h.startsWith(w)))) && !(found.has(name) && found.get(name).length <= moves.length)) found.set(name, moves);
  }
  // "Slav" is the Slav Defense before the Slav Indian: the words with only a general one after them come first, and an "Anti-…" last.
  const phrase = want.join(' '), rank = name => {
    const n = ' ' + plain(name) + ' ', at = n.indexOf(` ${phrase} `);
    if (at < 0) return 3;
    if (n.slice(0, at + 1).endsWith(' anti ')) return 4;
    const after = n.slice(at + phrase.length + 2).split(' ')[0];
    return at > 0 ? 2.5 : /^(|defense|game|opening)$/.test(after) ? 0 : VAGUE.has(after) ? 1 : 2;
  };
  return [...found].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].length - b[0].length);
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
const PIECES = plainWords({ queen: 'q', queens: 'q', rook: 'r', rooks: 'r', bishop: 'b', bishops: 'b', knight: 'n', knights: 'n', pawn: 'p', pawns: 'p' });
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
  mine: ['How many games did I play this week?', 'How many brilliant moves did I make?', 'How often did I castle?', 'How did I do in my last 10 games?', 'What are my best openings?', 'What mistakes do I repeat?'],
  opening: ['What is played in the Caro-Kann?', 'What do people play after 1. e4 e5 2. Nf3?', 'Show me the Vienna Game'],
  player: ['Show me games by Magnus Carlsen', 'Kasparov', 'Games of Mikhail Tal'],
  endgame: ['Who wins with rook against bishop?', 'King and pawn against king', 'Who wins this position?'],
};
