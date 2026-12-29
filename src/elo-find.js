// "Find my Elo": works out a player's rating from how they play against Echo, a bot that follows their level.
//
// Two kinds of evidence, both turned into "how likely is this if the player were rated R?" for every R in GRID:
//   1. Every move from the 6th on. Before you move, Stockfish scores its 10 best moves (depth 11, the same look
//      the weak bots use). Strong players pick moves that lose little winning chance, weaker ones lose more, more
//      often. JUDGE says how often players of each rating choose a move that loses that much. It was fitted on
//      real rapid games by people of known rating (tools/elo/README.md says which, and how close it gets).
//   2. The result, against the average level Echo played at. Below about 1000 this says more than the moves do.
// One game says little: the moves of a 600 and of a 1000 look nearly the same. So the guess starts from where most players
// are (PRIOR), and no number is shown before NUMBER_AFTER games. Some players' style reads a bit high or low however long
// they play (STYLE_SD). tools/elo/README.md says how close it gets.
//
// Ratings are on the scale of the site's bots: about Chess.com rapid. The fitted games come from Lichess, whose
// numbers run higher, so they are converted with SCALE.

export const GRID = Array.from({ length: 28 }, (_, i) => 100 + 100 * i); // 100 to 2800
export const SKIP_MOVES = 5;      // your first moves are mostly opening knowledge: not judged
export const MIN_MOVES = 8;       // judged moves a game needs to count, unless it ends in checkmate
export const NUMBER_AFTER = 3;   // games before the player sees a number; until then only the range
export const LAST_GAMES = 12;     // older games no longer count: people get better
export const SCAN = { multipv: 10, depth: 11, ms: 2500 };
export const START_LEVELS = [400, 800, 1200, 1700];

// [Chess.com rapid, Lichess rapid]
const SCALE = [[100, 755], [400, 980], [815, 1290], [995, 1425], [1170, 1555], [1340, 1680], [1500, 1795], [1655, 1905], [1800, 2015], [1995, 2165], [2215, 2355], [2375, 2530], [2800, 2990]];
export function toLichess(elo) {
  let k = 1; while (k < SCALE.length - 1 && elo > SCALE[k][0]) k++;
  const [a, b] = SCALE[k - 1], [c, d] = SCALE[k];
  return b + (d - b) * (elo - a) / (c - a);
}

const MODEL = [-3.648, -0.369, -0.463, -0.777, 0.124, 0.049, -0.349, -3.729, -2.64, 2.374, -0.535];
// MODEL is what the bots play by (weak-play.js), and their levels were measured with it: leave it alone. JUDGE judges people. Its
// last five numbers are for how decided the position already is: when far ahead or behind, good moves are easier to find and
// matter less. Without that, a player who won a piece early was taken for a master.
const JUDGE = [-3.608, -0.683, -0.18, -0.759, 0.041, 0.251, -0.403, -3.994, -3.253, 2.109, -0.499, -0.606, 0.554, -0.438, 0.426, 0.334];
const STYLE_SD = 200;
// Games judged before 28 December 2026 (v: 1) used MODEL, which reads people below about 900 some 200 points too high: they count for less.
const OLD_WEIGHT = 0.6;
// Before the first game: most likely around 700, about the middle of Chess.com's rapid players, with more room above than below.
// It was 1100 with 1000 both ways, and players of 400 to 800 came out hundreds of points too high.
const PRIOR = { mean: 700, below: 350, above: 1000 };
// Results: Echo's mistakes come at random, so upsets are common: levels 400 apart in MODEL score 71 to 29 against each other, not
// the 91 to 9 of real ratings (spread 1000 instead of Elo's 400). A person is steadier than that, so somewhere between.
const RESULT_SPREAD = 600;

// decided: 0 in a level position, 1 in one that is won or lost.
const paramsFor = (elo, p = MODEL, decided = 0) => {
  const x = (toLichess(elo) - 1500) / 1000, d = decided, [ds = 0, dsx = 0, dother = 0, dotherx = 0, dclear = 0] = p.slice(11);
  return { s: Math.exp(p[0] + p[1] * x + p[2] * x * x + d * (ds + dsx * x)), c: Math.exp(p[3] + p[4] * x), other: p[5] + p[6] * x + d * (dother + dotherx * x), clear: Math.exp(p[9] + p[10] * x + d * dclear), slip: 1 / (1 + Math.exp(-(p[7] + p[8] * x))) };
};
// Winning chances (0 to 1) for the side to move. A mate counts like being ten pawns up.
export const chance = s => 1 / (1 + Math.exp(-0.00368208 * (s.type === 'mate' ? (s.value > 0 ? 1000 : -1000) : Math.max(-1000, Math.min(1000, s.value)))));

const losses = seen => { const w = seen.map(l => chance(l.score)), best = Math.max(...w); return w.map(x => best - x); };
// How hard the bots below 2000 and Echo really play. [the level on the label, the level it plays at as measured on 24 December 2026,
// see AIM in weak-play.js]. Those levels lost as much per move as people of the rating on the label, and were still too easy: players
// won most games against bots well above their own level. So on 28 December each got harder, most of all from 400 to 1000.
// tools/elo/README.md has the numbers behind it.
const HARDER = [[100, 200], [200, 390], [400, 650], [600, 850], [800, 1030], [1000, 1200], [1200, 1370], [1400, 1540], [1600, 1710], [1800, 1845], [1900, 1900], [2000, 2000], [2800, 2800]];
const along = (table, x, from, to) => { let k = 1; while (k < table.length - 1 && x > table[k][from]) k++; const a = table[k - 1], b = table[k]; return a[to] + (b[to] - a[to]) * (x - a[from]) / (b[from] - a[from]); };
export const playsAt = label => along(HARDER, label, 0, 1);
const labelNow = level => Math.max(GRID[0], along(HARDER, level, 1, 0));

// How much a player is drawn to each of Stockfish's moves, and to all the other legal moves together (rest).
// plain: which moves anyone sees, like taking back.
function weights({ s, c, other, clear }, loss, plain, others) {
  return { say: loss.map((d, i) => (plain[i] ? clear : 1) * Math.exp(-Math.pow((d + 1e-9) / s, c))), rest: others ? Math.exp(other - Math.pow(Math.max(...loss) / s, c)) * Math.sqrt(others) : 0 };
}

// A bot's move, drawn at random with the same chances. Drawn like this it loses more than people of that rating do from
// about 1000 up, so the bots, Echo too, aim higher than their label (AIM in weak-play.js). legal: every legal move; obvious: the moves anyone sees (see obviousMoves in app.js); hangs: says if a move
// leaves a piece to be taken. Off Stockfish's list people pick such moves less often than chance would (28% of the time
// around 100, 14% around 1100, 7% around 2100, against 37% for any move): KEEP is how often a bot sticks to one.
const KEEP = elo => 0.68 * Math.exp(-elo / 1250);
export function pickMove(lines, legal, elo, obvious = [], hangs = () => false, rnd = Math.random) {
  const seen = (lines || []).filter(l => l && l.score && l.pv && l.pv.length);
  if (!seen.length) return null;
  const loss = losses(seen), params = paramsFor(elo), known = seen.map(l => l.pv[0]), rest = legal.filter(u => !known.includes(u));
  const offList = () => { let u; for (let i = 0; i < 12; i++) { u = rest[Math.floor(rnd() * rest.length)]; if (!hangs(u) || rnd() < KEEP(elo)) break; } return u; };
  if (rnd() < params.slip) { const i = Math.floor(rnd() * (known.length + rest.length)); return i < known.length ? known[i] : offList(); }
  const w = weights(params, loss, known.map(u => obvious.includes(u)), rest.length);
  let r = rnd() * (w.say.reduce((a, b) => a + b, 0) + w.rest);
  for (let i = 0; i < known.length; i++) { r -= w.say[i]; if (r <= 0) return known[i]; }
  return rest.length ? offList() : known[0];
}

// One move. lines: Stockfish's lines before it; uci: the move played; legal: how many legal moves there were
// (promotions to different pieces count as one); obvious: as above. Returns a log-likelihood for each rating in GRID, or null.
export function judgeMove(lines, uci, legal, obvious = []) {
  const seen = (lines || []).filter(l => l && l.score && l.pv && l.pv.length);
  if (seen.length < 2 || legal < 2) return null; // nothing to choose from
  const loss = losses(seen), plain = seen.map(l => obvious.includes(l.pv[0])), i = seen.findIndex(l => l.pv[0] === uci), others = Math.max(0, legal - seen.length);
  if (i < 0 && !others) return null;
  const decided = (2 * Math.max(...seen.map(l => chance(l.score))) - 1) ** 2;
  return GRID.map(elo => {
    const params = paramsFor(elo, JUDGE, decided), { say, rest } = weights(params, loss, plain, others), slip = params.slip;
    const p = (i < 0 ? rest : say[i]) / (say.reduce((a, b) => a + b, 0) + rest);
    return Math.log((1 - slip) * p + slip * (i < 0 ? others : 1) / (seen.length + others));
  });
}

// What a game remembers. ll: the moves' evidence so far (a number for each rating in GRID), n: moves judged,
// lv and k: the levels Echo made its moves at, added up, and how many there were; start: the level the player picked
// before their first game.
export const newRecord = start => ({ v: 3, start, ll: GRID.map(() => 0), n: 0, lv: 0, k: 0 });
// Before version 3 Echo played easier at the same number: what it was then is called something lower now.
export const averageLevel = r => (!r.k ? null : r.v === 3 ? r.lv / r.k : labelNow(r.lv / r.k));
export function addMove(record, ll) {
  const sum = record.ll.map((x, i) => x + ll[i]), top = Math.max(...sum);
  return { ...record, n: record.n + 1, ll: sum.map(x => Math.round((x - top) * 100) / 100) };
}
export const validRecord = r => !!r && [1, 2, 3].includes(r.v) && Array.isArray(r.ll) && r.ll.length === GRID.length && r.ll.every(Number.isFinite) && [r.n, r.lv, r.k].every(Number.isFinite);
export const counts = (record, termination) => validRecord(record) && record.k > 0 && (record.n >= MIN_MOVES || termination === 'Checkmate');

// games: [{ find: record, result: 'win' | 'draw' | 'loss' | null (still going) }]
// last: how many of the latest games count. -> { elo, lo, hi, games, sure }: the best guess (as likely too high as too low), and the range that should hold the real
// number 8 times in 10. sure: enough games to show the player a number.
export function estimate(games, prior = PRIOR, last = LAST_GAMES) {
  const list = games.filter(g => validRecord(g.find)).slice(-last);
  let log = GRID.map(r => -0.5 * ((r - prior.mean) / (r < prior.mean ? prior.below : prior.above)) ** 2);
  for (const g of list) {
    const level = averageLevel(g.find), score = { win: 1, draw: 0.5, loss: 0 }[g.result];
    log = log.map((x, i) => {
      const e = level === null ? 0.5 : 1 / (1 + Math.pow(10, (level - GRID[i]) / RESULT_SPREAD));
      return x + (g.find.v === 1 ? OLD_WEIGHT : 1) * g.find.ll[i] + (score === undefined || level === null ? 0 : score * Math.log(e) + (1 - score) * Math.log(1 - e));
    });
  }
  const top = Math.max(...log), raw = log.map(x => Math.exp(x - top));
  // Blur it by how much style alone can mislead.
  const p = GRID.map(r => GRID.reduce((a, q, j) => a + raw[j] * Math.exp(-0.5 * ((r - q) / STYLE_SD) ** 2), 0));
  const all = p.reduce((a, b) => a + b, 0);
  // The point below which a share q of the probability lies, between the grid's points.
  const point = q => { let c = 0; for (let i = 0; i < p.length; i++) { const s = p[i] / all; if (c + s >= q) return GRID[i] - 50 + 100 * (q - c) / s; c += s; } return GRID[GRID.length - 1]; };
  const tidy = (x, step) => Math.max(GRID[0], Math.min(GRID[GRID.length - 1], Math.round(x / step) * step));
  const played = list.filter(g => g.result).length;
  return { elo: tidy(point(0.5), 10), lo: tidy(point(0.1), 50), hi: tidy(point(0.9), 50), games: played, sure: played >= NUMBER_AFTER };
}
// Where Echo should play: the estimate, leaning on the start the player picked while there is little else to go on
// (one game alone says so little that Echo would jump about). The number shown to the player never leans on it.
export function aim(games) {
  const start = games.length && games[games.length - 1].find.start;
  return estimate(games, start ? { mean: start, below: 400, above: 400 } : PRIOR).elo;
}
// Echo's next level: towards that, at most 200 at a time, in steps of 100.
export function nextLevel(now, elo) {
  const want = Math.max(GRID[0], Math.min(GRID[GRID.length - 1], Math.round(elo / 100) * 100));
  return now + Math.max(-200, Math.min(200, want - now));
}

// Without an account the games are kept on this device.
const KEY = 'cb-elo-find';
export function localGames() { try { const g = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(g) ? g.filter(x => x && validRecord(x.find)) : []; } catch (e) { return []; } }
export function addLocalGame(g) { try { localStorage.setItem(KEY, JSON.stringify([...localGames(), g].slice(-LAST_GAMES))); } catch (e) {} }
// The counted games, oldest first: from the account, or from this device for visitors.
export async function loadGames() {
  const r = await fetch('/api/find-elo', { credentials: 'same-origin' });
  if (r.status === 401) return { member: false, games: localGames() };
  if (!r.ok) throw new Error('Something went wrong on the server.');
  const j = await r.json();
  return { member: true, games: j.games, rating: j.rating };
}
