// CheckBlitz — chess, Chess960 and variants vs Stockfish (browser port of chess_service.py)
import { readTextFile } from './text-file.js';
import { normalizeMove } from 'chessops/chess';
import { parseFen, makeFen } from 'chessops/fen';
import { makeSan, parseSan } from 'chessops/san';
import { parsePgn, startingPosition } from 'chessops/pgn';
import { defaultPosition, setupPosition } from 'chessops/variant';
import { makeSquare, parseSquare, parseUci, makeUci, opposite, squareFile, squareRank } from 'chessops/util';
import { glide, BOARD_THEMES, PIECE_SETS, ANIM_SPEEDS, pieceImg, currentPieceSet, readSettings, showBoardPattern, maybeAnimate, markDragDrop } from './style.js';
import { OPENINGS, bookNode, cleanSan, openingById, addCustomOpening } from './openings.js';
import { STAMPS, stampById } from './passport-core.js';
import STUDY_LINES from './opening-study-lines.json';
import { loadOpenings, openingFor, openingsList, namedBookPositions, positionKey } from './opening-names.js';
import { winPct, classify, moveAccuracy, CLASSES, CLASS_ORDER, GOOD_CLASSES, BAD_CLASSES } from './review.js';
import { isPro, useQuota, limitPopup } from './plan.js';
import { clearAnswer } from './mistake-cards.js';
import { askTable, endgameMiss, mistakesIn } from './coach-check.js';
import { toCheck } from './ask-coach-core.js';
import { coachData, coachOn, keepCheck } from './coach-on.js';
import { showExplain } from './explain.js';
import { describeTactic } from './tactics.js';
import { hangingMap, hanging, pieceValue, see } from './sacrifice.js';
import { attacks } from 'chessops/attacks';
import { loadFairy, loadSimpleVariantEngine } from './fairy-loader.js';
import { weakParams, pickWeakMove, pickHumanMove, pickEchoMove, WEAK_LIMIT, WEAK_MULTIPV, WEAK_MS } from './weak-play.js';
import { BOTS, asGoodAs, bookMove, pickStyled } from './bots.js';
import { followOpening, openingReply } from './opening-play.js';
import { STORY, bossElo, easierBy, localStory, setLocalStory } from './story-data.js';
import { boss } from './story-bosses.js';
import { LEGENDS, LEVELS, BOOK_PLIES, legendBookMove, pickLegendMove, saveLegend } from './legends.js';
import { legendPicture } from './legend-art.js';
import { PAST, PAST_PLIES, loadPast, pastDates, pastMove } from './past-self.js';
import { pastPicture } from './past-art.js';
import { RUNGS, localLadder, setLocalLadder } from './ladder-data.js';
import { beatenName, rivalOf } from './bot-name.js';
import { SCAN, SKIP_MOVES, NUMBER_AFTER, START_LEVELS, judgeMove, newRecord, addMove, averageLevel, validRecord, counts, estimate, aim, nextLevel, loadGames, addLocalGame } from './elo-find.js';
import { COURSE } from './school-core.js';
import { loadCoach, syncCoachFromServer, coachSvg, coachLine, PERSONALITIES, STYLES } from './coach-avatar.js';
import { moveSound, tone } from './move-sounds.js';
import { SOUND_SETS, soundSet } from './sound-sets.js';
import { countUse } from './count-use.js';
import { renameGame } from './rename-game.js';
import { openWinCard } from './win-card.js';
import { tooManyPieces } from './moves.js';
import { newSaveKey, saveKeyFor } from './save-key.js';
import { offeredBefore } from './brilliant-count.js';
import { keepBoard, readBoard, watchTabs, otherGame, forgetOther, goOnWith, keepForLater } from './board-tabs.js';
import { keepGame, dropGame, gameBody, sending, countLadderWin, sendUnsaved, ofVisitor, isDone, isWaiting } from './unsaved.js';
import { askVisitorGames } from './visitor-games.js';
import { turningPoint } from './fix-game.js';
import { boardKeys, promoKeys, spoken, squareName } from './board-keys.js';
import { pgnLetters } from './pgn-letters.js';
import { gameEnded, hideRest, showRest } from './rest-note.js';
import { boardWith, confirmBar, confirmSwitch, isAsked } from './confirm-move.js';
import { boardAfter, premoveTargets, makePremove, promotes, playable, markPremoves, premoveNote } from './premoves.js';

// ---------------------------------------------------------------- presets
// Same presets as DIFFICULTY_PRESETS in chess_service.py.
// Strength by rating, 100 to 3100. Below 2000 the bots play like real chess.com players of that rating
// (see weak-play.js); from 2000 up Stockfish's own UCI_Elo limit is used. Ratings are approximate.
const DIFFICULTY = {};
for (let e = 100; e <= 3100; e += 100) DIFFICULTY['e' + e] = { label: e + ' Elo', elo: e };
DIFFICULTY.max = { label: 'Stockfish Max (full strength)', elo: 3500 };
const OLD_PRESETS = { beginner: 'e900', casual: 'e1300', intermediate: 'e1600', club: 'e1900', master: 'e2300', grandmaster: 'e2700' };
// Engine settings for a rating. engineKind: 'sf' (Stockfish 19) or 'fairy' (variants).
function strengthFor(key, engineKind) {
  if (key === 'max' || !DIFFICULTY[key]) return { limit: false, elo: 3190, skill: 20, ms: 1100, depth: null, blunder: 0, temp: 0 };
  const e = DIFFICULTY[key].elo;
  const weak = e < WEAK_LIMIT;
  // Normal chess looks a fixed depth deep, so a bot is as strong on a phone as on a fast computer.
  if (weak && engineKind === 'sf') return { limit: false, elo: e, skill: 20, ms: 1200, depth: SCAN.depth, human: true, blunder: 0, temp: 0 };
  if (weak) return { limit: false, elo: e, skill: 20, ms: WEAK_MS, depth: null, weak: weakParams(e), blunder: 0, temp: 0 };
  if (engineKind === 'sf') return { limit: true, elo: Math.min(3190, e), skill: 20, ms: Math.round(Math.min(1000, 250 + (e - 1320) * 0.4)), depth: null, blunder: 0, temp: 0 };
  const skill = engineKind === 'sf' ? 0 : Math.max(0, Math.min(20, Math.round((e - 1100) / 90)));
  return { limit: false, elo: e, skill, ms: Math.round(200 + (e - 1000) * 0.3), depth: null, blunder: 0, temp: 0 };
}
const VARIETY = {
  strict:   { label: 'Best Only (Strict)',   multipv: 1, maxCpDrop: 0,   temperature: 1 },
  balanced: { label: 'Balanced Variety',     multipv: 3, maxCpDrop: 40,  temperature: 25 },
  creative: { label: 'Creative Lines',       multipv: 4, maxCpDrop: 95,  temperature: 55 },
  wild:     { label: 'Wild / Unpredictable', multipv: 5, maxCpDrop: 180, temperature: 100 },
};
const TIME_CONTROLS = {
  none: { label: 'No clock' },
  '1+0': { label: '1 min (bullet)', base: 60, inc: 0 },
  '3+0': { label: '3 min (blitz)', base: 180, inc: 0 },
  '3+2': { label: '3 min + 2 sec', base: 180, inc: 2 },
  '5+0': { label: '5 min', base: 300, inc: 0 },
  '5+3': { label: '5 min + 3 sec', base: 300, inc: 3 },
  '10+0': { label: '10 min (rapid)', base: 600, inc: 0 },
  '10+5': { label: '10 min + 5 sec', base: 600, inc: 5 },
  '15+10': { label: '15 min + 10 sec', base: 900, inc: 10 },
  '30+0': { label: '30 min (classical)', base: 1800, inc: 0 },
  '30+20': { label: '30 min + 20 sec (classical)', base: 1800, inc: 20 },
  '45+15': { label: '45 min + 15 sec (classical)', base: 2700, inc: 15 },
  '60+0': { label: '60 min (classical)', base: 3600, inc: 0 },
  '90+30': { label: '90 min + 30 sec (classical)', base: 5400, inc: 30 },
  custom: { label: 'Custom…', base: 600, inc: 0 },
};
const tcName = tc => (tc === 'custom' ? `${Math.round(TIME_CONTROLS.custom.base / 0.6) / 100}+${TIME_CONTROLS.custom.inc}` : tc);
// Stockfish gives odds: the piece it plays without.
const ODDS = {
  none: { label: 'No odds' }, pawn: { label: 'Stockfish without its f-pawn', w: 'f2', b: 'f7' },
  knight: { label: 'Stockfish without a knight', w: 'b1', b: 'b8' }, bishop: { label: 'Stockfish without a bishop', w: 'c1', b: 'c8' },
  rook: { label: 'Stockfish without a rook', w: 'a1', b: 'a8' }, queen: { label: 'Stockfish without its queen', w: 'd1', b: 'd8' },
};

// Normal chess and Chess960 use Stockfish 19; the other variants use Fairy-Stockfish.
const VARIANTS = {
  standard:      { label: 'Normal chess',     rules: 'chess',         engine: 'sf' },
  chess960:      { label: 'Chess960',         rules: 'chess',         engine: 'sf' },
  crazyhouse:    { label: 'Crazyhouse',       rules: 'crazyhouse',    engine: 'fairy', uci: 'crazyhouse',    pgn: 'Crazyhouse',
    goal: 'Pieces you capture go into your pocket. Tap one, then tap an empty square to drop it as your own.' },
  kingofthehill: { label: 'King of the Hill', rules: 'kingofthehill', engine: 'fairy', uci: 'kingofthehill', pgn: 'King of the Hill',
    goal: 'Win by checkmate or by getting your king onto one of the four centre squares (d4, e4, d5, e5).' },
  threecheck:    { label: 'Three-check',      rules: '3check',        engine: 'fairy', uci: '3check',        pgn: 'Three-check',
    goal: 'Win by checkmate or by giving check three times.' },
  atomic:        { label: 'Atomic',           rules: 'atomic',        engine: 'fairy', uci: 'atomic',        pgn: 'Atomic',
    goal: 'Every capture explodes: the capturing piece and all non-pawn pieces around it are removed. Blow up the enemy king to win.' },
  antichess:     { label: 'Antichess',        rules: 'antichess',     engine: 'fairy', uci: 'antichess',     pgn: 'Antichess',
    goal: 'Captures are compulsory and the king is an ordinary piece. Lose all your pieces, or have no moves, to win.' },
  horde:         { label: 'Horde',            rules: 'horde',         engine: 'fairy', uci: 'horde',         pgn: 'Horde',
    goal: 'White has 36 pawns and no king. Black wins by capturing every white piece; White wins by checkmate.' },
  racingkings:   { label: 'Racing Kings',     rules: 'racingkings',   engine: 'fairy', uci: 'racingkings',   pgn: 'Racing Kings',
    goal: 'Race your king to the 8th rank. Checks are not allowed. If Black reaches it right after White, it is a draw.' },
  crazyhouse960: { label: 'Crazyhouse 960',   rules: 'crazyhouse',    engine: 'fairy', uci: 'crazyhouse',    pgn: 'Crazyhouse', c960: true,
    goal: 'Crazyhouse from a shuffled back row (Chess960): captured pieces go into your pocket to drop later.' },
  threecheck960: { label: 'Three-check 960',  rules: '3check',        engine: 'fairy', uci: '3check',        pgn: 'Three-check', c960: true,
    goal: 'Three-check from a shuffled back row: win by checkmate or by giving check three times.' },
  kingofthehill960: { label: 'King of the Hill 960', rules: 'kingofthehill', engine: 'fairy', uci: 'kingofthehill', pgn: 'King of the Hill', c960: true,
    goal: 'King of the Hill from a shuffled back row: checkmate, or get your king to d4, e4, d5 or e5.' },
  atomic960:     { label: 'Atomic 960',       rules: 'atomic',        engine: 'fairy', uci: 'atomic',        pgn: 'Atomic', c960: true,
    goal: 'Atomic from a shuffled back row: every capture explodes. Blow up the enemy king to win.' },
  antichess960:  { label: 'Antichess 960',    rules: 'antichess',     engine: 'fairy', uci: 'antichess',     pgn: 'Antichess', c960: true,
    goal: 'Antichess from a shuffled back row: captures are compulsory. Lose all your pieces to win.' },
  pawnsonly:     { label: 'Pawns only',       rules: 'chess',         engine: 'sf', fen: '4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1',
    goal: 'Only kings and pawns. Race to make a queen!' },
  noqueens:      { label: 'No queens',        rules: 'chess',         engine: 'sf', fen: 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1',
    goal: 'Normal chess with both queens removed.' },
  rooksonly:     { label: 'Rooks and pawns',  rules: 'chess',         engine: 'sf', fen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1',
    goal: 'Only kings, rooks and pawns. Rook endgames from move one!' },
  minorsonly:    { label: 'Minor pieces only', rules: 'chess',        engine: 'sf', fen: '1nb1kbn1/pppppppp/8/8/8/8/PPPPPPPP/1NB1KBN1 w - - 0 1',
    goal: 'No queens and no rooks: just knights, bishops and pawns.' },
  nocastling:    { label: 'No castling',      rules: 'chess',         engine: 'sf', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1',
    goal: 'Normal chess, but neither side may castle.' },
};
const ENGINES = {
  sf:    { kind: 'worker', url: '/engine/stockfish-19-lite-single.js', chess960: true },
  fairy: { kind: 'emscripten', chess960: false },
};
const VARIANT_END = {
  kingofthehill: 'King reached the centre', '3check': 'Third check', atomic: 'King exploded',
  antichess: 'No pieces or moves left', horde: 'All of White’s pieces captured', racingkings: 'King reached the 8th rank',
};
const VALUES = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 };
const ROLE_ORDER = ['queen', 'rook', 'bishop', 'knight', 'pawn', 'king'];
const SETTINGS_KEY = 'rook-replay-settings';
const THEMES = BOARD_THEMES;
const settings = { theme: 'club', sound: true, autoFlip: false };
function loadSettings() { try { Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) {} if (!THEMES[settings.theme]) settings.theme = 'club'; }
function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {} }
function renderPieceCredit() { const el = $('piece-credit'); if (el) el.textContent = `Pieces: ${PIECE_SETS[currentPieceSet()].label} by ${PIECE_SETS[currentPieceSet()].credit}`; }
function applyTheme() { const t = THEMES[settings.theme]; document.documentElement.style.setProperty('--light', t.light); document.documentElement.style.setProperty('--dark', t.dark); showBoardPattern(settings.theme); }

const playSound = kind => (kind === 'wrong' ? tone(150, .16, 'sawtooth', .06) : moveSound(kind));
const REVIEW_MS = 350;

// ---------------------------------------------------------------- Chess960 start positions
// Scharnagl numbering (same as python-chess Board.from_chess960_pos; 518 = standard chess).
const KNIGHTS = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]];
export function chess960BackRank(id) {
  const rank = Array(8).fill(null);
  let n = id;
  rank[(n % 4) * 2 + 1] = 'b'; n = Math.floor(n / 4);
  rank[(n % 4) * 2] = 'b'; n = Math.floor(n / 4);
  const free = () => rank.map((p, i) => (p ? -1 : i)).filter(i => i >= 0);
  rank[free()[n % 6]] = 'q'; n = Math.floor(n / 6);
  const [a, b] = KNIGHTS[n];
  const f = free();
  rank[f[a]] = 'n'; rank[f[b]] = 'n';
  const rest = free();
  rank[rest[0]] = 'r'; rank[rest[1]] = 'k'; rank[rest[2]] = 'r';
  return rank.join('');
}
export function chess960Fen(id) {
  const r = chess960BackRank(id);
  return `${r}/pppppppp/8/8/8/8/PPPPPPPP/${r.toUpperCase()} w KQkq - 0 1`;
}
const rulesStartFen = v => makeFen(defaultPosition(VARIANTS[v].rules).toSetup());
const variantStartFen = v => VARIANTS[v].fen || rulesStartFen(v);
// A shuffled-back-row (960) start position for a variant.
function variant960Fen(v, id) {
  const setup = parseFen(chess960Fen(id)).unwrap();
  return makeFen(setupPosition(VARIANTS[v].rules, setup).unwrap().toSetup());
}
function oddsFen(odds, engineColor) {
  const o = ODDS[odds];
  const setup = parseFen(STANDARD_FEN).unwrap();
  const sq = parseSquare(engineColor === 'white' ? o.w : o.b);
  setup.board.take(sq);
  setup.castlingRights = setup.castlingRights.without(sq);
  return makeFen(setup);
}
const STANDARD_FEN = chess960Fen(518);

// ---------------------------------------------------------------- game model
function positionFromFen(fen, rules) {
  return setupPosition(rules, parseFen(fen).unwrap()).unwrap();
}
function repetitionKey(pos) {
  return makeFen(pos.toSetup()).split(' ').slice(0, pos.remainingChecks ? 5 : 4).join(' '); // three-check: with fewer checks left it is another position
}
function isCastle(pos, move) {
  if (move.from === undefined) return false;
  const p = pos.board.get(move.from);
  const t = pos.board.get(move.to);
  return !!(p && p.role === 'king' && t && t.role === 'rook' && t.color === p.color);
}
// Castling written as "king to g/c file" (what engines expect when UCI_Chess960 is off).
function standardUci(pos, move) {
  if (!isCastle(pos, move)) return makeUci(move);
  const rank = squareRank(move.from);
  const kingTo = (squareFile(move.to) > squareFile(move.from) ? 6 : 2) + rank * 8;
  return makeSquare(move.from) + makeSquare(kingTo);
}
// Engine move (either castling style) -> legal chessops move, or null.
function engineMove(pos, uci) {
  const m = uci && parseUci(uci);
  if (!m) return null;
  const n = normalizeMove(pos, m);
  return pos.isLegal(n) ? n : null;
}
function sanOf(pos, move) {
  const san = makeSan(pos, move);
  return san.startsWith('@') ? 'P' + san : san; // pawn drops read better as P@e4
}

// Replays a game and returns positions, SAN history and repetition info.
function replay(startFen, ucis, rules) {
  let pos = positionFromFen(startFen, rules);
  const positions = [pos];
  const history = [];
  const reps = new Map();
  const bump = p => { const k = repetitionKey(p); reps.set(k, (reps.get(k) || 0) + 1); return reps.get(k); };
  bump(pos);
  let lastRep = 1;
  for (const raw of ucis) {
    const parsed = parseUci(raw);
    // Saved or imported games may write castling as e1g1; the engines here run in Chess960 mode and need e1h1.
    const move = parsed && normalizeMove(pos, parsed);
    if (!move || !pos.isLegal(move)) break;
    const uci = makeUci(move);
    const color = pos.turn;
    const moveNumber = pos.fullmoves;
    const san = sanOf(pos, move);
    const std = standardUci(pos, move);
    pos = pos.clone();
    pos.play(move);
    positions.push(pos);
    lastRep = bump(pos);
    history.push({ uci, std, san, color, moveNumber, from: move.from, to: move.to });
  }
  return { pos, positions, history, lastRep };
}

// Finishing off a lone king. Mating with a queen or rook (or pawns to promote) is easy, so every bot does it
// quickly. Mating with only bishops and knights (bishop + knight, two bishops) is hard: only bots rated 1500 or
// above can do it, and weaker ones never deliver mate there (the game ends in a draw by the fifty-move rule).
const HARD_MATE_ELO = 1500;
function finishMode(pos, elo) {
  if (!opponentBareKing(pos)) return null;
  const me = pos.board[pos.turn], b = pos.board;
  const easy = me.intersect(b.queen.union(b.rook).union(b.pawn)).nonEmpty();
  return easy || elo >= HARD_MATE_ELO ? 'finish' : 'no-mate';
}
// A move for a bot that can't do the hard minor-piece mate: any move that doesn't mate, stalemate, or leave a
// piece where the lone king can take it for free.
function nonMatingMove(pos) {
  const moves = [];
  for (const [from, dests] of pos.allDests()) for (const to of dests) moves.push({ from, to });
  const safe = moves.filter(m => {
    const p = pos.clone(); p.play(m);
    if (p.isCheckmate() || p.isStalemate()) return false;
    const king = p.board.kingOf(p.turn), me = pos.turn;
    for (const sq of p.board[me].diff(p.board.king)) {
      if (attacks({ role: 'king', color: p.turn }, king, p.board.occupied).has(sq) && p.kingAttackers(sq, me, p.board.occupied.without(sq)).isEmpty()) return false;
    }
    return true;
  });
  const list = safe.length ? safe : moves.filter(m => { const p = pos.clone(); p.play(m); return !p.isCheckmate(); });
  const m = list.length ? list[Math.floor(Math.random() * list.length)] : null;
  return m ? makeUci(m) : null;
}
// Moves any player would see (the weak bots nearly always play them when they're good, see weak-play.js):
// taking back on the square where the opponent just captured, taking a piece that is left hanging (or worth
// more than the piece taking it), moving an attacked queen, and mate in one.
function obviousMoves(pos, history) {
  const out = new Set(), me = pos.turn, opp = me === 'white' ? 'black' : 'white';
  const last = history.length ? history[history.length - 1] : null;
  const lastTo = last && last.san && last.san.includes('x') ? parseUci(last.uci).to : null;
  const queenAttacked = [...pos.board.pieces(me, 'queen')].some(q => pos.kingAttackers(q, opp, pos.board.occupied).nonEmpty());
  for (const [from, dests] of pos.allDests()) for (const to of dests) {
    const pc = pos.board.get(from), victim = pos.board.get(to);
    const m = { from, to, promotion: pc.role === 'pawn' && (to >> 3 === 7 || to >> 3 === 0) ? 'queen' : undefined };
    const after = pos.clone(); after.play(m);
    let obvious = after.isCheckmate();
    if (victim && victim.color === opp) {
      if (to === lastTo) obvious = true; // taking back
      const defended = after.kingAttackers(to, opp, after.board.occupied).nonEmpty();
      if (VALUES[victim.role] >= 3 && (!defended || VALUES[victim.role] > VALUES[pc.role])) obvious = true; // a free or cheap piece
    }
    if (queenAttacked && pc.role === 'queen') obvious = true; // getting the queen out of danger
    if (obvious) out.add(makeUci(m));
  }
  return [...out];
}
// Endgame: at most 4 pieces left besides kings and pawns (for example a rook each and a minor piece each).
function isEndgame(pos) {
  return pos.board.occupied.diff(pos.board.king).diff(pos.board.pawn).size() <= 4;
}
// True when the side to move's opponent has nothing left but their king (and nothing in hand to drop).
function opponentBareKing(pos) {
  const opp = pos.turn === 'white' ? 'black' : 'white';
  if (state.variant !== 'standard' && state.variant !== 'chess960') return false;
  if (pos.pockets && pos.pockets[opp] && pos.pockets[opp].nonEmpty()) return false;
  return pos.board[opp].diff(pos.board.king).isEmpty();
}
// True when the side to move has exactly one legal move (a promotion with four choices doesn't count).
function onlyMove(pos) {
  if (pos.outcome()) return false;
  if (pos.pockets && pos.pockets[pos.turn] && pos.pockets[pos.turn].nonEmpty()) return false; // drops are possible
  let n = 0, last = null;
  for (const [from, ds] of pos.allDests()) { n += ds.size(); if (n > 1) return false; if (ds.size()) last = [from, ds.first()]; }
  if (n !== 1) return false;
  const p = pos.board.get(last[0]);
  return !(p && p.role === 'pawn' && (last[1] >> 3 === 0 || last[1] >> 3 === 7));
}
function rulesOutcome(pos, lastRep, rules) {
  const o = pos.outcome();
  if (o) {
    let termination;
    if (pos.isVariantEnd()) termination = VARIANT_END[rules] || 'Variant win';
    else if (pos.isCheckmate()) termination = 'Checkmate';
    else if (pos.isStalemate()) termination = rules === 'antichess' ? 'No moves left' : 'Stalemate';
    else if (pos.isInsufficientMaterial()) termination = 'Insufficient material';
    else termination = rules === 'antichess' ? 'No moves left' : 'Game over';
    return { winner: o.winner || null, termination };
  }
  if (pos.halfmoves >= 100) return { winner: null, termination: 'Fifty-move rule' };
  if (lastRep >= 3) return { winner: null, termination: 'Threefold repetition' };
  return null;
}
const resultString = o => (!o ? '*' : o.winner === 'white' ? '1-0' : o.winner === 'black' ? '0-1' : '1/2-1/2');

function countPieces(pos) {
  const count = { white: {}, black: {} };
  for (const sq of pos.board.occupied) {
    const p = pos.board.get(sq);
    count[p.color][p.role] = (count[p.color][p.role] || 0) + 1;
  }
  return count;
}
function materialInfo(pos, startCount) {
  const count = countPieces(pos);
  let diff = 0;
  for (const c of ['white', 'black']) for (const r in count[c]) diff += (c === 'white' ? 1 : -1) * VALUES[r] * count[c][r];
  const missing = color => {
    const out = [];
    for (const role of ROLE_ORDER) {
      const n = Math.max(0, (startCount[color][role] || 0) - (count[color][role] || 0));
      for (let i = 0; i < n; i++) out.push(role);
    }
    return out;
  };
  return { byWhite: missing('black'), byBlack: missing('white'), diff };
}
// Material balance from `color`'s point of view (pockets count in Crazyhouse).
function balance(pos, color) {
  let b = 0;
  for (const sq of pos.board.occupied) { const p = pos.board.get(sq); b += (p.color === color ? 1 : -1) * VALUES[p.role]; }
  if (pos.pockets) for (const c of ['white', 'black']) for (const r of ['pawn', 'knight', 'bishop', 'rook', 'queen']) b += (c === color ? 1 : -1) * VALUES[r] * pos.pockets[c][r];
  return b;
}

function describeEval(ev) {
  if (!ev) return 'Balanced';
  if (ev.type === 'mate') {
    if (ev.value > 0) return `White wins in ${ev.value}`;
    if (ev.value < 0) return `Black wins in ${Math.abs(ev.value)}`;
    return 'Game over';
  }
  const cp = ev.value, a = Math.abs(cp), side = cp > 0 ? 'White' : 'Black';
  if (a < 25) return 'Equal';
  if (a < 75) return `Slight ${side} edge`;
  if (a < 175) return `${side} is better`;
  if (a < 350) return `Clear ${side} advantage`;
  return `Winning for ${side}`;
}
function formatEval(ev) {
  if (!ev) return '0.00';
  if (ev.type === 'mate') return ev.value === 0 ? '#' : (ev.value > 0 ? '#' : '#-') + Math.abs(ev.value);
  const v = ev.value / 100;
  return (v > 0 ? '+' : '') + v.toFixed(2);
}

function sanLine(pos, ucis, max = 6) {
  const p = pos.clone();
  const out = [];
  for (const u of ucis.slice(0, max)) {
    const m = engineMove(p, u);
    if (!m) break;
    out.push(sanOf(p, m));
    p.play(m);
  }
  return out;
}

// ---------------------------------------------------------------- engines (UCI over postMessage)
class Engine {
  constructor(cfg) {
    this.cfg = cfg;
    this.name = 'Stockfish';
    this.listener = null;
    this.chain = Promise.resolve();
    this.gen = 0;
    this.busy = false;
    this.variant = null;
    this.ready = false;
    this.failed = false;
  }
  onLine(line) { if (this.listener) this.listener(String(line)); }
  async start() {
    if (this.cfg.kind === 'worker') {
      this.worker = new Worker(this.cfg.url);
      this.worker.onmessage = e => this.onLine(e.data);
      this.worker.onerror = () => { this.failed = true; render(); };
      this.post = cmd => this.worker.postMessage(cmd);
    } else {
      try {
        this.mod = await loadFairy();
        this.mod.addMessageListener(line => this.onLine(line));
        this.post = cmd => this.mod.postMessage(cmd);
      } catch (e) {
        // Fairy-Stockfish needs threads, which some browsers (or add-ons) switch off for the page.
        // Multi-variant Stockfish needs none, so the variants still work.
        this.worker = await loadSimpleVariantEngine();
        this.worker.onmessage = ev => this.onLine(ev.data);
        this.worker.onerror = () => { this.failed = true; render(); };
        // It calls antichess "giveaway", and its own start position for it allows castling, which antichess doesn't.
        let anti = false;
        this.post = cmd => {
          if (cmd.startsWith('setoption name UCI_Variant value ')) { anti = cmd.endsWith(' antichess'); if (anti) cmd = cmd.replace(/antichess$/, 'giveaway'); }
          else if (anti && cmd.startsWith('position startpos')) cmd = cmd.replace('startpos', 'fen ' + rulesStartFen('antichess'));
          this.worker.postMessage(cmd);
        };
      }
    }
    const ok = new Promise(res => {
      this.listener = line => {
        if (line.startsWith('id name ')) this.name = line.slice(8).trim();
        if (line.startsWith('uciok')) { this.listener = null; res(); }
      };
    });
    this.post('uci');
    // A worker says nothing when its .wasm can't be loaded: ask now and then whether that file is there at all.
    const file = this.cfg.kind === 'worker' && this.cfg.url.replace(/\.js(\?.*)?$/, '.wasm');
    let watch = 0;
    const gone = new Promise((_, no) => { if (file) watch = setInterval(() => fetch(file, { method: 'HEAD' }).then(r => { if (!r.ok) throw new Error(); }).catch(() => no(new Error('engine file'))), 15000); });
    try { await Promise.race([ok, gone]); } catch (e) { if (this.worker) this.worker.terminate(); throw e; } finally { clearInterval(watch); }
    this.post('setoption name UCI_Chess960 value ' + (this.cfg.chess960 ? 'true' : 'false'));
    await this.isReady();
    this.ready = true;
  }
  isReady() {
    const p = new Promise(res => { this.listener = line => { if (line.startsWith('readyok')) { this.listener = null; res(); } }; });
    this.post('isready');
    return p;
  }
  // Cancel whatever is running or queued; running search stops and its result is discarded.
  cancelAll() { this.gen++; if (this.busy) this.post('stop'); }
  // job: { variant, position, skill, limit, elo, multipv, ms, depth }
  // -> { bestmove, lines: [{ multipv, depth, score: {type, value} (side to move), pv: [uci] }] } or null if cancelled
  search(job) {
    const myGen = this.gen;
    const run = async () => {
      if (myGen !== this.gen) return null;
      const want960 = !!(this.cfg.chess960 || job.c960);
      if (this.c960 === undefined) this.c960 = !!this.cfg.chess960;
      if (want960 !== this.c960) {
        this.post('setoption name UCI_Chess960 value ' + want960);
        this.c960 = want960;
        await this.isReady();
      }
      if (job.variant && job.variant !== this.variant) {
        this.post('setoption name UCI_Variant value ' + job.variant);
        this.post('ucinewgame');
        await this.isReady();
        this.variant = job.variant;
      }
      if (job.fresh) { this.post('ucinewgame'); await this.isReady(); } // clear the hash so the result doesn't depend on earlier searches
      if (myGen !== this.gen) return null;
      return new Promise(resolve => {
        this.busy = true;
        const lines = new Map();
        this.listener = line => {
          if (line.startsWith('info') && line.includes(' pv ') && !line.includes('bound')) {
            const t = line.split(' ');
            const get = k => { const i = t.indexOf(k); return i >= 0 ? t[i + 1] : undefined; };
            const mpv = parseInt(get('multipv') || '1', 10);
            const depth = parseInt(get('depth') || '0', 10);
            const si = t.indexOf('score');
            const score = si >= 0 ? { type: t[si + 1], value: parseInt(t[si + 2], 10) } : null;
            const pv = t.slice(t.indexOf('pv') + 1);
            lines.set(mpv, { multipv: mpv, depth, score, pv });
          } else if (line.startsWith('bestmove')) {
            this.listener = null;
            this.busy = false;
            const best = line.split(' ')[1];
            const sorted = [...lines.values()].sort((a, b) => a.multipv - b.multipv);
            resolve(myGen === this.gen ? { bestmove: best && best !== '(none)' ? best : null, lines: sorted } : null);
          }
        };
        this.post('setoption name Skill Level value ' + job.skill);
        if (job.limit) {
          this.post('setoption name UCI_LimitStrength value true');
          this.post('setoption name UCI_Elo value ' + job.elo);
        } else {
          this.post('setoption name UCI_LimitStrength value false');
        }
        this.post('setoption name MultiPV value ' + job.multipv);
        this.post('position ' + job.position);
        this.post('go movetime ' + job.ms + (job.depth ? ' depth ' + job.depth : ''));
      });
    };
    const p = this.chain.then(run);
    this.chain = p.catch(() => null);
    return p;
  }
}

const engines = {};
const engineKeyFor = variant => VARIANTS[variant].engine;
// The engine that matters right now: the reviewed game's, or the live game's.
const activeVariant = () => (review ? review.variant : state.variant);
function currentEngine() { return engines[engineKeyFor(activeVariant())]; }
function engineIsReady() { const e = currentEngine(); return !!(e && e.ready); }
function ensureEngine(variant = activeVariant()) {
  const key = engineKeyFor(variant);
  if (!engines[key] || engines[key].failed) { // a failed engine gets another try
    const e = new Engine(ENGINES[key]);
    engines[key] = e;
    e.startPromise = e.start().then(() => {
      render();
      if (!review && engineKeyFor(state.variant) === key) kick();
    }).catch(() => { e.failed = true; render(); });
    render();
  }
  return engines[key];
}
// UCI "position ..." for a game: start FEN + moves, in the castling style the engine expects.
function enginePositionFor(variant, startFen, history) {
  if (ENGINES[engineKeyFor(variant)].chess960 || VARIANTS[variant].c960) {
    const u = history.map(h => h.uci);
    return 'fen ' + startFen + (u.length ? ' moves ' + u.join(' ') : '');
  }
  const std = history.map(h => h.std);
  const fromStart = startFen === rulesStartFen(variant);
  return (fromStart ? 'startpos' : 'fen ' + startFen) + (std.length ? ' moves ' + std.join(' ') : '');
}
// How long a person would take for this move (ms). left = clock time left (ms) or null for untimed games.
function humanThinkMs(pos, move, res, left, inc) {
  const hist = derived.history;
  const ply = hist.length;
  let legal = 0;
  for (const [, d] of pos.allDests()) legal += d.size();
  const san = makeSan(pos, move);
  // Known opening move?
  let inBook = false;
  if (VARIANTS[state.variant].rules === 'chess' && state.startFen === STANDARD_FEN) {
    const on = openingFor(hist.map(h => h.san).concat(san));
    inBook = !!on && on.plies === ply + 1;
  }
  const last = hist[ply - 1];
  const recapture = !!(last && last.san.includes('x') && move.to === parseSquare(last.uci.slice(2, 4)) && san.includes('x'));
  // How clear the best move is (gap between the top two lines, in centipawns).
  let gap = null;
  const sc = l => (l && l.score ? (l.score.type === 'mate' ? (l.score.value > 0 ? 10000 : -10000) : l.score.value) : null);
  if (res && res.lines && res.lines.length > 1 && sc(res.lines[0]) !== null && sc(res.lines[1]) !== null) gap = sc(res.lines[0]) - sc(res.lines[1]);
  let pieces = 0;
  for (const sq of pos.board.occupied) { const p = pos.board.get(sq); if (p.role !== 'pawn' && p.role !== 'king') pieces++; }
  let f = 1;
  if (legal === 1) f = 0.08;
  else if (inBook) f = 0.06 + Math.random() * 0.1;
  else {
    if (ply < 12) f *= 0.14;          // first six moves: people play the opening quickly
    else if (ply < 24) f *= 0.6;      // early middlegame
    if (recapture) f *= 0.35;
    if (pos.isCheck() && legal <= 3) f *= 0.4;
    if (gap !== null) f *= gap >= 200 ? 0.45 : gap >= 80 ? 0.75 : gap < 25 && ply >= 12 ? 1.35 : 1;
    if (pieces <= 4) f *= 0.8;
  }
  f *= 0.7 + Math.random() * 0.6;
  if (left == null) return Math.max(250, Math.min(3500, 1800 * f)) * (inBook || legal === 1 ? 0.5 : 1);
  const fullmove = Math.floor(ply / 2) + 1;
  const budget = left / Math.max(18, 45 - fullmove * 0.5) + inc * 0.75;
  let want = budget * f;
  want = Math.min(want, left * 0.15, budget * 3);
  if (left < 20000) want = Math.min(want, left / 25);
  return Math.max(inBook || legal === 1 ? 200 : 300, want);
}
let moveToken = 0; // bumped whenever the game changes under a pending engine move
function stopEngines() { moveToken++; for (const k in engines) engines[k].cancelAll(); }

// ---------------------------------------------------------------- app state
const FIX_KINDS = ['move', 'slow', 'end'];
const $ = id => document.getElementById(id);
const state = {
  gid: newSaveKey(),
  variant: 'standard', posId: 518, startFen: STANDARD_FEN, moves: [], player: 'white',
  preset: 'e1200', variety: 'balanced', showEval: true, flipped: false,
  tc: 'none', clock: null, flag: null, resigned: null, opening: null, openingHow: 'strict', bookMistakes: 0, saved: false,
  mode: 'engine', customOpening: null, explore: null, odds: 'none', think: 'human', customTc: { min: 10, inc: 5 }, humanOpenings: true, bf: null,
};
// Explorer: state.explore = { names, event, result, game: [uci], notes: [text], line: [uci], idx }
// state.moves is always explore.line.slice(0, explore.idx). Both sides move freely, no engine replies, nothing saved to stats.
const exploring = () => state.mode === 'explore' && !!state.explore;
const human = () => state.mode === 'human' || exploring();
const sideName = c => (c === 'white' ? 'White' : 'Black');
let derived = null;      // { pos, positions, history, lastRep, outcome, book }
let selected = null;     // square number
let selectedDrop = null; // crazyhouse pocket role
let targets = new Map(); // target square -> move
let thinking = false;
let analysis = null;     // { forPly, eval, lines, best }
let hintMove = null, hintStage = 0; // hint coach: 1 = which piece + idea, 2 = the whole move
let review = null;       // game review in progress (see startReview)
// The words on a button that is drawn again and again. Only when they change: Safari drops a click if the words are replaced during it.
// The words last given are remembered, because the page may show them in Hindi or Tamil.
const labels = new Map();
const setLabel = (el, text) => { if (labels.get(el) !== text) { labels.set(el, text); el.textContent = text; } };
let me = null;           // logged-in user
let meUnknown = true;    // not known yet: still loading, or the page was opened without internet, so it can't tell a player from a visitor

// The game as it is kept in the browser (board-tabs.js). gid: which game it is, so two tabs can tell theirs apart.
function boardGame() {
  const { gid, variant, posId, startFen, moves, player, preset, variety, showEval, tc, clock, flag, resigned, opening, openingHow, bookMistakes, saved, mode, customOpening, explore, odds, think, customTc, humanOpenings, bf, takebacks, hintsUsed, coached, evalUsed, bot, ladder, school, story, legend, past, find, bookOff, savedId, saveKey, saveFailed, endedAs, resumedAt, ratings, fix, ladderNo, begun, begunBy } = state;
  return { gid, variant, posId, startFen, moves, player, preset, variety, showEval, tc, clock, flag, resigned, opening, openingHow, bookMistakes, saved, mode, customOpening, explore, odds, think, customTc, humanOpenings, bf, takebacks, hintsUsed, coached, evalUsed, bot, ladder, school, story, legend, past, find, bookOff, savedId, saveKey, saveFailed, endedAs, resumedAt, ratings, fix, ladderNo, begun, begunBy };
}
const save = () => { if (!missed || missed !== state.gid) keepBoard(boardGame()); }; // not over what another tab has played since
function load() {
  try {
    const s = readBoard();
    if (!s || typeof s.startFen !== 'string') return false;
    const variant = VARIANTS[s.variant] ? s.variant : (s.posId === 518 ? 'standard' : 'chess960');
    if (tooManyPieces(positionFromFen(s.startFen, VARIANTS[variant].rules).board) && VARIANTS[variant].engine === 'sf') return false; // Stockfish can't start from it
    if (s.customOpening && s.customOpening.id) addCustomOpening(s.customOpening);
    Object.assign(state, {
      gid: typeof s.gid === 'string' ? s.gid : newSaveKey(), variant, posId: s.posId, startFen: s.startFen, moves: Array.isArray(s.moves) ? s.moves : [],
      begun: Array.isArray(s.moves) && s.moves.length ? s.begun || 0 : Date.now(), // when this game began; 0: from before this was kept
      begunBy: Array.isArray(s.moves) && s.moves.length ? String(s.begunBy || '') : lastPlayer(), // the account it began with, '' for a visitor
      player: s.player === 'black' ? 'black' : 'white',
      preset: DIFFICULTY[s.preset] ? s.preset : OLD_PRESETS[s.preset] || (s.preset === 'max' ? 'max' : 'e1200'),
      variety: VARIETY[s.variety] ? s.variety : 'balanced',
      showEval: s.showEval !== false,
      tc: TIME_CONTROLS[s.tc] ? s.tc : 'none',
      clock: s.clock && typeof s.clock.white === 'number' ? s.clock : null,
      flag: s.flag === 'white' || s.flag === 'black' ? s.flag : null,
      resigned: s.resigned === 'white' || s.resigned === 'black' ? s.resigned : null,
      opening: openingById(s.opening) ? s.opening : null,
      openingHow: s.openingHow === 'play' ? 'play' : 'strict',
      bookMistakes: s.bookMistakes | 0,
      saved: !!s.saved, savedId: Number.isInteger(s.savedId) ? s.savedId : null, saveKey: typeof s.saveKey === 'string' ? s.saveKey : null, ladderNo: typeof s.ladderNo === 'string' ? s.ladderNo : null, saveFailed: !!s.saveFailed, endedAs: s.endedAs || null, resumedAt: s.resumedAt | 0, bookOff: !!s.bookOff,
      mode: s.mode === 'human' ? 'human' : s.mode === 'explore' && s.explore && Array.isArray(s.explore.line) ? 'explore' : 'engine',
      customOpening: s.customOpening || null,
      explore: s.mode === 'explore' && s.explore && Array.isArray(s.explore.line) ? s.explore : null,
      odds: ODDS[s.odds] ? s.odds : 'none',
      takebacks: s.takebacks | 0, hintsUsed: s.hintsUsed | 0, coached: !!s.coached, evalUsed: !!s.evalUsed, bot: s.bot && (BOTS[s.bot] || s.bot === 'coach') ? s.bot : null,
      ladder: Number.isInteger(s.ladder) && RUNGS[s.ladder] ? s.ladder : null,
      school: s.school === true,
      story: STORY[s.story] ? s.story : null,
      legend: LEGENDS[s.legend] ? s.legend : null,
      past: PAST[s.past] ? s.past : null,
      find: s.find && validRecord(s.find.rec) ? s.find : null,
      fix: s.fix && FIX_KINDS.includes(s.fix.kind) ? { kind: s.fix.kind, move: String(s.fix.move || ''), story: STORY[s.fix.story] ? s.fix.story : null } : null,
      think: s.think === 'instant' ? 'instant' : 'human',
      ratings: s.ratings && typeof s.ratings === 'object' ? s.ratings : {},
      humanOpenings: s.humanOpenings !== false,
      bf: s.bf && s.bf.level >= 1 && s.bf.level <= 5 ? { level: s.bf.level | 0, peeks: Math.max(0, s.bf.peeks | 0), recorded: !!s.bf.recorded } : null,
      customTc: s.customTc && s.customTc.min > 0 ? { min: +s.customTc.min, inc: +s.customTc.inc || 0 } : { min: 10, inc: 5 },
    });
    TIME_CONTROLS.custom.base = Math.round(state.customTc.min * 60); TIME_CONTROLS.custom.inc = state.customTc.inc;
    if (state.explore) state.moves = state.explore.line.slice(0, state.explore.idx);
    state.flipped = state.player === 'black';
    // A game against a bot saved before the evaluation rule: keep it hidden unless it was already shown.
    if (state.mode === 'engine' && state.showEval && !state.evalUsed) state.showEval = false;
    return true;
  } catch (e) { return false; }
}

function recompute() {
  const rules = VARIANTS[state.variant].rules;
  const r = replay(state.startFen, state.moves, rules);
  state.moves = r.history.map(h => h.uci); // drop anything illegal
  if (exploring() && state.explore.idx > state.moves.length) { state.explore.idx = state.moves.length; state.explore.line = state.explore.line.slice(0, state.moves.length); }
  let outcome = rulesOutcome(r.pos, r.lastRep, rules);
  if (exploring() && outcome && /^(Fifty-move rule|Threefold repetition)$/.test(outcome.termination)) outcome = null; // a player has to claim these: the game may go on
  if (!outcome && state.resigned) outcome = { winner: opposite(state.resigned), termination: 'Resignation' };
  if (!outcome && state.flag) {
    const other = opposite(state.flag);
    outcome = r.pos.hasInsufficientMaterial(other)
      ? { winner: null, termination: 'Time out vs insufficient material' }
      : { winner: other, termination: 'Time out' };
  }
  const book = state.opening ? bookNode(state.opening, r.history.map(h => h.san)) : null;
  const open = openingPlay() && humanBookTried ? followOpening(state.opening, r.history.map(h => h.san), r.positions, humanBook) : null;
  derived = { ...r, outcome, book, open };
}

// Another tab played on in the game that is on this board too: show it as it is there. That tab asks for the bot's move,
// so this one only does if it is looked at while the bot still has to move (kickIfWaiting).
let followed = false, missed = null; // missed: the game another tab played on in while a review was open here
function followTab() {
  if (review) { missed = state.gid; return; }
  followed = true; missed = null;
  stopEngines(); thinking = false; gameNo++; coachPending = null; $('coach').hidden = true;
  clearPremoves(); load(); recompute(); turnBoard();
  analysis = null; hintMove = null; clearSelection(); render();
  if (derived.outcome || human() || derived.pos.turn === state.player) runAnalysis();
}
function kickIfWaiting() {
  if (followed && !thinking && !human() && !derived.outcome && derived.pos.turn !== state.player && engineIsReady()) kick();
}
function offerOther() {
  $('other-game').hidden = !otherGame(state.gid);
  // Looked up again when it is pressed: another tab may have played on in it, or finished it.
  $('other-go').onclick = () => { const g = otherGame(state.gid); if (g) goOnWith(g, boardGame()); else offerOther(); };
  $('other-no').onclick = () => { const g = otherGame(state.gid); if (g) forgetOther(g.gid, boardGame()); offerOther(); };
}

function clearSelection() { selected = null; selectedDrop = null; targets = new Map(); }
// After any change of position: let the engine move if it's its turn, otherwise analyse.
function kick() {
  if (review) return;
  followed = false;
  if (!human() && !derived.outcome && derived.pos.turn !== state.player) maybeEngineMove().then(() => runAnalysis());
  else { rateBotMove(); runAnalysis(); }
}
// Called whenever the live game may have just finished.
function afterChange() {
  if (derived.outcome) { clearPremoves(); hintMove = null; }
  if (derived.outcome && !state.saved && state.moves.length) {
    state.saved = true;
    coachEndLine();
    ladderOnEnd(); storyOnEnd(); findOnEnd();
    if (state.fix && derived.outcome.winner === state.player) countUse('fix-game');
    save();
    const o = derived.outcome, better = !state.endedAs || o.winner === state.player || (!o.winner && state.endedAs === 'loss');
    if (!human() && better && !state.fix) { saveGameToServer(); bfRecord(); } // two-player games aren't added to stats
    restOnEnd();
  }
}
// After three quick losses in a row: a kind word about a break or a puzzle (rest-note.js). Finding your Elo, fixing a lost game and
// practising from a position of your own are not counted: there a loss is part of the exercise.
let restFor = null; // the finished game the card stands under
function restOnEnd() {
  if (human() || state.find || state.fix || (state.variant === 'standard' && (state.odds || 'none') === 'none' && state.startFen !== STANDARD_FEN)) return;
  const o = derived.outcome;
  if (gameEnded({ id: state.gid, result: !o.winner ? 'draw' : o.winner === state.player ? 'win' : 'loss', termination: o.termination,
    moves: derived.history.filter((_, i) => derived.positions[i].turn === state.player).length })) { restFor = state.gid; showRest($('rest-note')); }
}
// Two ways to play an opening against a bot. 'strict': only the book move is accepted. 'play': you may play anything, and hear
// when somebody leaves the opening (opening-play.js; derived.open says how the game stands in it).
const openingPlay = () => !human() && !!state.opening && state.openingHow === 'play';
const inPractice = () => !human() && state.openingHow !== 'play' && !state.bookOff && !!(state.opening && derived.book && derived.book.children.size);

// ---------------------------------------------------------------- clocks
const clockOn = () => !!(state.clock && TIME_CONTROLS[state.tc] && TIME_CONTROLS[state.tc].base);
function clockRunning() {
  if (!clockOn() || !state.clock.started || derived.outcome || review) return null;
  return derived.pos.turn;
}
function timeLeft(color) {
  if (!clockOn()) return null;
  const run = clockRunning();
  return state.clock[color] - (run === color && state.clock.lastTs ? (held && run === state.player ? held.t : Date.now()) - state.clock.lastTs : 0);
}
// Your clock stands still while the coach looks at a move you have made: that time is the computer's, not yours.
let held = null; // { t: when the move was made, no: in which game }
const holdClock = () => { held = { t: Date.now(), no: gameNo }; };
function releaseClock() {
  if (held && held.no === gameNo && clockRunning() === state.player && state.clock.lastTs) state.clock.lastTs = Math.min(Date.now(), state.clock.lastTs + Date.now() - held.t);
  held = null;
}
function clockOnMove(mover) {
  if (!clockOn()) return;
  checkAsleep();
  const c = state.clock;
  const now = Date.now();
  if (c.started && c.lastTs) c[mover] = Math.max(0, c[mover] - (now - c.lastTs)) + TIME_CONTROLS[state.tc].inc * 1000;
  else if (!c.started && mover === 'white') { c.started = true; c.white += TIME_CONTROLS[state.tc].inc * 1000; } // clocks start after White's first move
  c.lastTs = now;
}
let pausedAt = null; // reviewing pauses the live clock
// The bot can't think while this page is closed or asleep (a phone in a pocket), so its clock waits. Yours runs on.
let lastTick = Date.now();
function botClockWaits(ms) {
  if (!human() && clockRunning() === opposite(state.player) && state.clock.lastTs) state.clock.lastTs = Math.min(Date.now(), state.clock.lastTs + ms);
}
function checkAsleep() {
  const gap = Date.now() - lastTick;
  lastTick += gap;
  if (gap > 3000) botClockWaits(gap);
}
function tick() {
  checkAsleep();
  if (!clockOn()) return;
  if (review) { if (!pausedAt) pausedAt = Date.now(); return; }
  if (pausedAt) { if (state.clock.lastTs) state.clock.lastTs += Date.now() - pausedAt; pausedAt = null; }
  const run = clockRunning();
  if (run && timeLeft(run) <= 0) {
    state.clock[run] = 0;
    state.flag = run;
    stopEngines(); thinking = false; dropWarning(); closePromotion();
    recompute(); afterChange(); save(); render(); runAnalysis();
    return;
  }
  renderClocks();
}
const fmtClock = ms => {
  ms = Math.max(0, ms);
  if (ms < 10000) return '0:' + (ms / 1000).toFixed(1).padStart(4, '0');
  const s = Math.floor(ms / 1000);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};
function renderClocks() {
  const on = clockOn() && !review;
  const topColor = state.flipped ? 'white' : 'black';
  for (const [id, color] of [['clock-top', topColor], ['clock-bot', opposite(topColor)]]) {
    const el = $(id);
    el.hidden = !on;
    if (!on) continue;
    const t = timeLeft(color);
    el.textContent = fmtClock(t);
    el.classList.toggle('run', clockRunning() === color);
    el.classList.toggle('low', t < 10000 && state.clock.started);
  }
}

// ---------------------------------------------------------------- human openings
// In normal chess, Stockfish opens like real people of its rating: for the first moves it plays a move
// that players at that level actually chose, weighted by how often (2.5 million rated blitz, rapid and
// classical games from September 2025; bullet left out). Once the game leaves those lines, Stockfish takes over.
let humanBook = null, humanBookLoading = null, humanBookTried = false;
function loadHumanBook() {
  if (!humanBookLoading) humanBookLoading = fetch('/data/human-book.json').then(r => r.json()).then(j => (humanBook = j)).catch(() => null).then(j => {
    humanBookTried = true;
    if (openingPlay()) { recompute(); render(); }
    return j;
  });
  return humanBookLoading;
}
const humanBookApplies = () => state.humanOpenings && state.variant === 'standard' && state.startFen === STANDARD_FEN &&
  (!state.opening || openingPlay()) && (!state.odds || state.odds === 'none') && derived.history.length < 16;
function humanBookMove() {
  if (!humanBook || !humanBookApplies() || derived.history.length >= humanBook.maxPly) return null;
  const entry = humanBook.pos[derived.history.map(h => h.san).join(' ')];
  if (!entry) return null;
  const parts = entry.split('|');
  const elo = state.preset === 'max' ? 3500 : (DIFFICULTY[state.preset] || { elo: 1500 }).elo;
  let bi = 0;
  humanBook.bands.forEach((lo, i) => { if (elo >= lo) bi = i; });
  // This rating band first, then the nearest bands if it has no data for the position.
  for (const i of [bi, bi - 1, bi + 1, bi - 2, bi + 2]) {
    const part = parts[i];
    if (!part) continue;
    const moves = part.split(' ').map(x => { const k = x.lastIndexOf(':'); return { san: x.slice(0, k), n: +x.slice(k + 1) }; });
    if (state.variety === 'strict') return moves.reduce((a, b) => (b.n > a.n ? b : a)).san;
    let r = Math.random() * moves.reduce((a, b) => a + b.n, 0);
    for (const mv of moves) { r -= mv.n; if (r <= 0) return mv.san; }
    return moves[0].san;
  }
  return null;
}

// The openings of the three legends (src/legends.js), from their own games.
let legendBook = null;
const loadLegendBook = () => fetch('/data/legend-openings.json').then(r => r.json()).then(j => (legendBook = j)).catch(() => null);

// The moves of your past selves (past-self.js), from your own saved games.
let pastSelves = null;
const loadPastSelves = () => loadPast().then(j => (pastSelves = j), () => null);

// ---------------------------------------------------------------- engine turns
async function maybeEngineMove() {
  const { pos, outcome } = derived;
  const engine = currentEngine();
  if (review || human() || outcome || pos.turn === state.player || thinking) return;
  cancelBackgroundReview();
  if (state.find && !(await findJudge())) return; // Echo first looks at your move, and may change its level
  stopEngines(); // stop any analysis
  // Opening practice: Stockfish plays a book reply while the line lasts.
  if (inPractice()) {
    const kids = [...derived.book.children.values()];
    const san = kids[Math.floor(Math.random() * kids.length)].san;
    const m = parseSan(pos, san);
    thinking = true; render();
    const ply = state.moves.length, token = moveToken;
    await new Promise(r => setTimeout(r, 450));
    thinking = false;
    if (token !== moveToken || state.moves.length !== ply || review || derived.outcome) { render(); return; }
    if (m) { applyMove(makeUci(m)); return; }
  }
  // The opening you picked: the bot goes into it and answers like players of its level, until somebody leaves it.
  if (openingPlay() && (!humanBookTried || derived.open.now === 'in')) {
    const ply = state.moves.length, token = moveToken, now = () => token === moveToken && state.moves.length === ply && !review && !derived.outcome;
    thinking = true; render();
    await loadHumanBook();
    const san = now() && openingReply(derived.open, derived.history.map(h => h.san), humanBook, state.preset === 'max' ? 3500 : DIFFICULTY[state.preset].elo, state.variety === 'strict');
    const m = san ? parseSan(derived.pos, san) : null;
    if (m) await new Promise(r => setTimeout(r, botThink() === 'instant' ? 120 : 350 + Math.random() * (clockOn() ? Math.min(1500, timeLeft(pos.turn) / 60) : 900)));
    thinking = false;
    if (!now()) { render(); return; }
    if (m) { applyMove(makeUci(m)); return; }
  }
  // Bot personality: favourite openings first.
  const bot = currentBot();
  if (bot && state.variant === 'standard' && state.startFen === STANDARD_FEN && state.moves.length < 12) {
    const san = bookMove(bot.style, opposite(state.player), derived.history.map(h => h.san));
    const m = san ? parseSan(pos, san) : null;
    if (m) {
      const ply = state.moves.length, token = moveToken;
      thinking = true; render();
      await new Promise(r => setTimeout(r, botThink() === 'instant' ? 120 : 400 + Math.random() * 700));
      thinking = false;
      if (token === moveToken && state.moves.length === ply && !review && !derived.outcome) { applyMove(makeUci(m)); return; }
      render(); return;
    }
  }
  const legend = legendOn();
  // Human openings: a move real players at this rating play here. A legend plays its own, and your past self what you played.
  const past = pastOn() && derived.history.length < PAST_PLIES;
  if (legend ? derived.history.length < BOOK_PLIES : past || humanBookApplies()) {
    const ply = state.moves.length, token = moveToken;
    if (legend ? !legendBook : !humanBook) { thinking = true; render(); await (legend ? loadLegendBook() : loadHumanBook()); thinking = false; }
    if (past && !pastSelves) { thinking = true; render(); await loadPastSelves(); thinking = false; }
    const san = legend ? legendBookMove(legendBook, legend, derived.pos, derived.history.length) : past && pastBookMove() || humanBookMove();
    const m = san && state.moves.length === ply && token === moveToken ? parseSan(derived.pos, san) : null;
    if (m) {
      thinking = true; render();
      await new Promise(r => setTimeout(r, state.think === 'instant' ? 120 : 350 + Math.random() * (clockOn() ? Math.min(1500, timeLeft(pos.turn) / 60) : 900)));
      thinking = false;
      if (token === moveToken && state.moves.length === ply && !review && !derived.outcome) { applyMove(makeUci(m)); return; }
      render(); return;
    }
    if (state.moves.length !== ply || token !== moveToken) { render(); return; }
  }
  // Stockfish Max plays perfect endgames: with 7 pieces or fewer it takes the tablebase's best move.
  if (state.preset === 'max' && VARIANTS[state.variant].rules === 'chess' && [...pos.board.occupied].length <= 7 && pos.castles.castlingRights.isEmpty()) {
    const ply = state.moves.length, token = moveToken;
    thinking = true; render();
    let m = null;
    try {
      const r = await fetch('/api/tablebase?fen=' + encodeURIComponent(makeFen(pos.toSetup())), { credentials: 'same-origin' });
      const j = r.ok ? await r.json() : null;
      if (j && j.moves && j.moves.length) m = engineMove(derived.pos, j.moves[0].uci);
    } catch (e) {}
    if (m) await new Promise(r => setTimeout(r, state.think === 'instant' ? 100 : 400 + Math.random() * 600));
    thinking = false;
    if (token !== moveToken || state.moves.length !== ply || review || derived.outcome) { render(); return; }
    if (m) { applyMove(makeUci(m)); return; }
  }
  if (!engineIsReady()) return;
  thinking = true; render();
  const preset = state.find ? { limit: false, elo: DIFFICULTY[state.preset].elo, skill: 20, ms: SCAN.ms, depth: SCAN.depth } : strengthFor(state.preset, VARIANTS[state.variant].engine);
  if (legend) Object.assign(preset, { limit: false, ms: 1200, depth: SCAN.depth, human: true }); // also at 2000
  const variety = VARIETY[state.variety];
  // Held back by the engine itself (from 2000 up, not Max): then its answer counts, not its best lines.
  const held = !preset.weak && !preset.human && !state.find && (preset.limit || preset.skill < 20);
  const plyAtStart = state.moves.length;
  const variantAtStart = state.variant;
  let ms = preset.ms;
  if (clockOn()) {
    const left = timeLeft(pos.turn);
    ms = Math.max(50, Math.min(preset.ms, left / 40 + TIME_CONTROLS[state.tc].inc * 600));
  }
  // Against a lone king, a bot that can mate searches at full strength (a bit longer when there's no clock).
  const finish = finishMode(pos, preset.elo);
  if (finish === 'finish' && !clockOn()) ms = Math.max(ms, 800);
  if (finish === 'finish' && preset.human) { ms = Math.min(ms, 800); preset.depth = null; }
  const t0 = Date.now();
  const res = await engine.search({
    variant: VARIANTS[state.variant].uci, c960: !!VARIANTS[state.variant].c960, position: enginePositionFor(state.variant, state.startFen, derived.history),
    skill: finish === 'finish' ? 20 : preset.skill, limit: finish === 'finish' ? false : preset.limit, elo: preset.elo,
    multipv: Math.max(preset.weak ? WEAK_MULTIPV : preset.human || state.find ? SCAN.multipv : 1, held ? 4 : variety.multipv, bot && bot.style !== 'none' && !held ? 6 : 1), ms, depth: preset.depth,
  });
  thinking = false;
  if (!res || review || derived.outcome || state.moves.length !== plyAtStart || state.variant !== variantAtStart) { render(); return; }
  let choice = res.bestmove;
  const legalAll = () => {
    const all = [];
    for (const [from, dests] of derived.pos.allDests()) for (const to of dests) {
      const p = derived.pos.board.get(from);
      all.push(makeUci({ from, to, promotion: p && p.role === 'pawn' && (to >> 3 === 7 || to >> 3 === 0) ? 'queen' : undefined }));
    }
    return all;
  };
  const hangs = u => { const after = derived.pos.clone(); after.play(engineMove(derived.pos, u)); return hanging(after, derived.pos.turn) >= 2; };
  if (finish === 'finish') {
    // Finishing off a lone king: play Stockfish's best move (the quickest mate) instead of wandering around.
    choice = res.bestmove;
  } else if (finish === 'no-mate') {
    choice = nonMatingMove(derived.pos) || res.bestmove;
  } else if (state.find) {
    // Echo: goes wrong like real people of its level (see weak-play.js).
    choice = pickEchoMove(res.lines, legalAll(), preset.elo, obviousMoves(derived.pos, derived.history), hangs) || res.bestmove;
  } else if (bot && bot.style !== 'none' && !preset.weak && !preset.human) {
    // Bot personality: among the good moves, the one that suits its style.
    const lines = held ? asGoodAs(res.lines, res.bestmove) : res.lines;
    choice = pickStyled(lines, derived.pos, bot.style, derived.pos.turn, u => engineMove(derived.pos, u)) || res.bestmove;
  } else if (legend) {
    choice = pickLegendMove(legend, res.lines, legalAll(), preset.elo, derived.pos, u => engineMove(derived.pos, u), obviousMoves(derived.pos, derived.history), hangs) || res.bestmove;
  } else if (preset.human) {
    // Below 2000: goes wrong like real people of that rating (see weak-play.js).
    choice = pickHumanMove(res.lines, legalAll(), preset.elo, obviousMoves(derived.pos, derived.history), hangs) || res.bestmove;
  } else if (preset.weak) {
    // The same in variants, in the older way.
    choice = pickWeakMove(res.lines, legalAll, preset.weak, Math.random, derived.pos.fullmoves, isEndgame(derived.pos), obviousMoves(derived.pos, derived.history)) || res.bestmove;
  } else if (preset.blunder && Math.random() < preset.blunder) {
    // A human-style mistake: any legal move.
    const all = legalAll();
    if (all.length) choice = all[Math.floor(Math.random() * all.length)];
  } else if (preset.temp) {
    // A loose choice among the top lines (lower ratings pick worse moves more often).
    const scored = res.lines.filter(l => l.pv.length && l.score).map(l => {
      const v = l.score.value;
      return { uci: l.pv[0], cp: l.score.type === 'mate' ? (v > 0 ? 10000 - v * 10 : -10000 - v * 10) : v };
    });
    if (scored.length > 1) {
      const bestCp = Math.max(...scored.map(s => s.cp));
      const w = scored.map(s => Math.exp(Math.max(-30, (s.cp - bestCp) / preset.temp)));
      let r = Math.random() * w.reduce((a, b) => a + b, 0);
      for (let i = 0; i < scored.length; i++) { r -= w[i]; if (r <= 0) { choice = scored[i].uci; break; } }
    }
  } else if (!held && variety.multipv > 1) {
    const scored = res.lines.slice(0, variety.multipv).filter(l => l.pv.length && l.score).map(l => {
      const v = l.score.value;
      const cp = l.score.type === 'mate' ? (v > 0 ? 10000 - v * 10 : -10000 - v * 10) : v;
      return { uci: l.pv[0], cp };
    });
    if (scored.length) {
      const bestCp = Math.max(...scored.map(s => s.cp));
      const eligible = scored.filter(s => bestCp - s.cp <= variety.maxCpDrop);
      if (eligible.length === 1) choice = eligible[0].uci;
      else {
        const temp = Math.max(1, variety.temperature);
        const w = eligible.map(s => Math.exp((s.cp - bestCp) / temp));
        let r = Math.random() * w.reduce((a, b) => a + b, 0);
        choice = eligible[eligible.length - 1].uci;
        for (let i = 0; i < eligible.length; i++) { r -= w[i]; if (r <= 0) { choice = eligible[i].uci; break; } }
      }
    }
  }
  let m = engineMove(derived.pos, choice);
  if (!m && choice !== res.bestmove) m = engineMove(derived.pos, res.bestmove);
  if (!m) { render(); return; }
  // Think like a person: quick in known openings and obvious moves, longer in tricky positions.
  if (botThink() !== 'instant') {
    const token = moveToken;
    const want = humanThinkMs(pos, m, res, clockOn() ? timeLeft(pos.turn) : null, clockOn() ? TIME_CONTROLS[state.tc].inc * 1000 : 0);
    const rest = want - (Date.now() - t0);
    if (rest > 0) {
      thinking = true; render();
      await new Promise(r => setTimeout(r, rest));
      thinking = false;
      if (token !== moveToken || review || derived.outcome || state.moves.length !== plyAtStart || state.variant !== variantAtStart) { render(); return; }
    }
  }
  applyMove(makeUci(m));
}

async function runAnalysis() {
  const ply = state.moves.length;
  const key = state.moves.join(' ');
  const engine = currentEngine();
  if (review || !engineIsReady() || thinking) return;
  if (state.find && !derived.outcome) { findScan(); return; }
  if (derived.outcome) { analysis = { forPly: ply, eval: gameOverEval(), lines: [], best: null }; render(); return; }
  if (!state.showEval && !hintMove) return;
  if (clockOn() && !hintMove) return; // no engine help shown during timed games
  const pos = derived.pos;
  const variantAtStart = state.variant;
  if (bgJob) cancelBackgroundReview();
  const res = await engine.search({
    variant: VARIANTS[state.variant].uci, c960: !!VARIANTS[state.variant].c960, position: enginePositionFor(state.variant, state.startFen, derived.history),
    skill: 20, limit: false, multipv: 3, ms: 700, depth: null,
  });
  if (!res || review || state.moves.join(' ') !== key || state.variant !== variantAtStart) return;
  const sign = pos.turn === 'white' ? 1 : -1;
  const lines = res.lines.filter(l => l.score && l.pv.length).map((l, i) => {
    const ev = { type: l.score.type, value: l.score.value * sign };
    const first = engineMove(pos, l.pv[0]);
    return { rank: i + 1, eval: ev, assessment: describeEval(ev), pv: sanLine(pos, l.pv), first: first ? makeUci(first) : null, depth: l.depth };
  }).filter(l => l.pv.length);
  const bm = engineMove(pos, res.bestmove);
  analysis = { forPly: ply, eval: lines[0] ? lines[0].eval : null, lines, best: lines[0] ? lines[0].first : (bm ? makeUci(bm) : null) };
  render();
}
function gameOverEval() {
  const o = derived.outcome;
  if (o && o.winner) return { type: 'mate', value: 0, winner: o.winner };
  return { type: 'cp', value: 0 };
}

// ---------------------------------------------------------------- moves
// Two players: the side to move sits at the bottom, if they want that.
function turnBoard() { if (state.mode === 'human' && settings.autoFlip && !derived.outcome) state.flipped = derived.pos.turn === 'black'; }
function applyMove(uci) {
  const before = derived.pos;
  const mv = parseUci(uci);
  const capture = !!(mv && mv.from !== undefined && (before.board.get(mv.to) && !isCastle(before, mv) ||
    (before.board.get(mv.from) && before.board.get(mv.from).role === 'pawn' && squareFile(mv.from) !== squareFile(mv.to))));
  clockOnMove(before.turn);
  if (asked && asked.going) markDragDrop(); // it already stands there: no sliding
  asked = null;
  if (!human() && before.turn === state.player) {
    if (premoveFiring) { premoves.shift(); premoveFiring = false; markDragDrop(); } // it already stands there: no sliding
    else clearPremoves();
  }
  if (exploring()) {
    const ex = state.explore;
    if (ex.line[ex.idx] !== uci) ex.line = ex.line.slice(0, ex.idx).concat([uci]);
    ex.idx++;
    analysis = null;
  }
  state.moves.push(uci);
  clearSelection(); hintMove = null;
  recompute();
  if (coachGame() && !exploring() && before.turn !== state.player && !derived.outcome) { try { coachExplainMove(before, mv); } catch (e) {} }
  afterChange();
  if (!human() && !derived.outcome) {
    if (premoves.length && derived.pos.turn === state.player) {
      if (boardAfter(derived.pos, state.player, premoves).get(mv.to)?.color === state.player) markDragDrop(); // the bot's piece is covered by yours
      setTimeout(playPremove, 0);
    } else keepPicked();
  }
  turnBoard();
  save(); render();
  playSound(derived.outcome ? 'end' : derived.pos.isCheck() && VARIANTS[state.variant].rules !== 'antichess' ? 'check' : capture ? 'capture' : 'move');
  kick();
}

// Did the game really reach the picked opening? Somebody may have left it before it began.
const playedIt = () => !openingPlay() || !derived.open || derived.open.now !== 'out' || derived.open.begun;
// The line above the board while you play an opening ('play'). It stays all game, so the board doesn't move under your finger.
function openingWords(name) {
  const at = derived.open;
  if (derived.outcome && (!at || at.now === 'in')) return `${name}.`;
  if (!at || at.now === 'in') return `${name}: play on, you are in the opening.`;
  if (at.now === 'done') { const n = Math.ceil(at.ply / 2); return `✓ You stayed in the ${name} for ${n} ${n === 1 ? 'move' : 'moves'}. Now play on with your own ideas.`; }
  const no = `${(at.ply >> 1) + 1}${at.ply % 2 ? '…' : '.'}`;
  if ((at.ply % 2 ? 'black' : 'white') !== state.player) return `${currentBot() ? currentBot().name : 'Stockfish'} left the ${name} with ${no}${at.san}. Now play on with your own ideas.`;
  return `You left the ${name} with ${no}${at.san}. The usual move is ${no}${at.usual}.`;
}
// Your move: in opening practice it must be a book move.
function tryPlayerMove(move) {
  if (inPractice()) {
    const san = sanOf(derived.pos, move);
    if (!derived.book.children.has(cleanSan(san))) {
      state.bookMistakes++;
      save();
      clearPremoves(); clearSelection(); render(); playSound('wrong');
      flash(`${san} is not the book move — try again (tap Hint to see it).`);
      return;
    }
  }
  dropWarning(); // another move instead of an answer to the coach's question
  if (coachActive() && coachNeedsEval()) { if (!state.coached) { state.coached = true; save(); } coachCheck(move); return; }
  applyMove(makeUci(move));
}

// ---------------------------------------------------------------- coach mode
// Against the bots, the coach looks at your move before it is played. If it throws away a lot (a piece, a
// mate, or a winning position), it says why and lets you take it back. Coach games don't count for rating.
let endNo = 0; // goes up when a finished game is played on with a take-back: the ending being saved isn't this game's any more
let gameNo = 0; // which game is on the board (coachCheck must not finish a move in another game)
let coachBusy = false, coachPending = null;
const coachActive = () => !state.find && (!!settings.coach || coachGame()) && !human() && !review && !inPractice() && !state.bf && !derived.outcome;
// The generic coach (🎓 button) always checks your moves; your own coach only if one of its helps needs it.
const coachNeedsEval = () => !!settings.coach || (coachGame() && myCoach.talk !== 'quiet' && (myCoach.help.after || myCoach.help.praise)) || (coachGame() && (myCoach.help.warn || myCoach.help.rate));
const scoreOf = (l, sign) => l && l.score ? { type: l.score.type, value: l.score.value * sign } : null;
// The position after one side's move is also the one before the other side's, so each is only looked at once.
const coachSeen = new Map(); // variant and position -> promise of the reading
async function coachEval(pos, ms = REVIEW_MS) {
  if (ms !== REVIEW_MS) return coachSearch(pos, ms);
  const key = state.variant + ' ' + makeFen(pos.toSetup());
  const seen = coachSeen.get(key) && await coachSeen.get(key);
  if (seen) return seen;
  const p = coachSearch(pos, ms);
  coachSeen.set(key, p);
  if (coachSeen.size > 6) coachSeen.delete(coachSeen.keys().next().value);
  const res = await p.catch(() => null);
  if (!res && coachSeen.get(key) === p) coachSeen.delete(key); // it was stopped
  return res;
}
async function coachSearch(pos, ms) {
  const engine = currentEngine();
  if (!engineIsReady()) return null;
  if (bgJob) cancelBackgroundReview();
  const fen = makeFen(pos.toSetup());
  const res = await engine.search({ variant: VARIANTS[state.variant].uci, c960: !!VARIANTS[state.variant].c960, position: 'fen ' + fen,
    skill: 20, limit: false, multipv: 2, ms, depth: null });
  return res && res.lines && res.lines[0] ? res : null;
}
// Rates a move in a coach game (yours before it is played, the opponent's after it), with the same labels and rules as the game review (which
// looks longer, so it can still change its mind). b, a: the engine's readings before and after the move.
async function rateMove(before, after, move, b, a, ply = state.moves.length) {
  const rules = VARIANTS[state.variant].rules, uci = makeUci(move), no = gameNo;
  let w = 100 - a.w;
  const sans = [...derived.history.slice(0, ply).map(h => h.san), sanOf(before, move)], positions = [...derived.positions.slice(0, ply + 1), after];
  let book = false;
  if (state.variant === 'standard' && state.startFen === STANDARD_FEN) {
    await Promise.all([loadOpenings(), loadHumanBook()]);
    book = b.w - w < 10 && bookFlagsOf(positions, sans)[ply];
  }
  // The mover's chances before the other side's last move, if their move before it was rated too.
  const prev = (state.ratings || {})[ply - 2], gain = prev ? b.w - prev.w : 0;
  const mating = !!(b.sc && b.sc.type === 'mate' && b.sc.value > 0);
  const chance = !!(prev && gain >= 10 && b.w >= 60 && w >= prev.w - 3 && w - prev.w < gain / 2) || (mating && w >= 50);
  const judge = unreal => {
    const { sac, target } = sacrificeIn(rules, before, after, uci, a.pv, unreal);
    return { target, cls: classify({
      forced: onlyMove(before), book, chance, isBest: b.best === uci || a.end === before.turn, wBest: b.w, wAfter: w, wSecond: b.w2, sacrifice: sac >= 2, allowsMate: walksIntoMate(b, a),
      forcesMate: !!(a.sc && a.sc.type === 'mate' && a.sc.value < 0) || a.end === before.turn,
      allowBrilliant: !NO_SACRIFICE_RULES.includes(rules), sets: problemSet(rules, before, after, uci, a),
    }).cls };
  };
  let { cls, target } = judge(false);
  if (cls === 'brilliant' && !(await sacrificeHolds(currentEngine(), state.variant, before, after, target, REVIEW_MS))) cls = judge(true).cls;
  // Speculative is rare and hangs on small differences, so look again for longer before saying so.
  if (cls === 'speculative') {
    const b2 = await coachEval(before, REVIEW_MS * 3), a2 = b2 && gameNo === no ? await coachEval(after, REVIEW_MS * 3) : null;
    if (a2) { b = readSearch(before, b2); a = readSearch(after, a2); w = 100 - a.w; cls = judge(false).cls; }
  }
  const best = b.best && b.best !== uci ? engineMove(before, b.best) : null;
  return { cls, w: Math.round(w * 10) / 10, best: best ? sanOf(before, best) : null };
}
// The opponent's move (your coach's, or the bot's with the 🎓 button on) is rated right after it is played, while you think.
let botRating = null; // { key, done }: the one being worked out
function rateBotMove() {
  const ply = state.moves.length - 1, last = derived.history[ply], no = gameNo, line = state.moves.join(' '), key = no + ':' + line;
  if (!last || last.color === state.player || !(settings.coach || coachGame()) || (coachGame() && !myCoach.help.rate)) return;
  if (state.find || human() || review || inPractice() || state.bf || exploring() || (state.ratings || {})[ply] || (botRating && botRating.key === key)) return;
  const before = derived.positions[ply], after = derived.positions[ply + 1], move = parseUci(state.moves[ply]), over = after.outcome();
  const still = () => gameNo === no && !review && state.moves.slice(0, ply + 1).join(' ') === line;
  const work = async () => {
    if (over && over.winner === before.turn) { state.ratings = { ...state.ratings, [ply]: { cls: 'best', w: 100, best: null } }; save(); render(); return; } // as for yours
    for (let i = 0; i < 3 && still() && engineIsReady(); i++) { // a hint stops the engine: then look again
      const b = await coachEval(before), a = !b || !still() ? null : over ? readEnd(after, over) : await coachEval(after);
      if (!a || !still()) continue;
      const token = moveToken, rated = await rateMove(before, after, move, readSearch(before, b), over ? a : readSearch(after, a), ply);
      if (token !== moveToken || !still()) continue;
      state.ratings = { ...state.ratings, [ply]: rated };
      save(); render(); return;
    }
  };
  const job = { key };
  botRating = job;
  job.done = work().catch(() => {}).then(() => { if (botRating === job) botRating = null; });
}
// The latest rated move of you or of the opponent, for the badge on the board and the coach's words: { ply, cls, best } or null.
function lastRating(color = state.player) {
  if (review || human() || exploring() || !state.ratings) return null;
  const ply = state.moves.length - (derived.history.length && derived.history[derived.history.length - 1].color === color ? 1 : 2);
  const rated = state.ratings[ply];
  return rated && CLASSES[rated.cls] ? { ply, ...rated } : null;
}
const ratingBadge = cls => `<span class="badge" style="background:${CLASSES[cls].color}">${CLASSES[cls].sym}</span>`;
const ratingHtml = (who, R) => `<span class="ct-who">${who}</span> ${ratingBadge(R.cls)} <span class="ct-san">${escHtml(derived.history[R.ply].san)} · </span>${CLASSES[R.cls].label}`;
async function coachCheck(move) {
  if (coachBusy) return;
  const before = derived.pos, ply = state.moves.length, me = before.turn;
  const after = before.clone(); after.play(move);
  const mine = coachGame(), C = myCoach, no = gameNo;
  const same = () => gameNo === no && state.moves.length === ply && !derived.outcome; // still the same move to make
  // The third time the same position comes, or the fiftieth quiet move, is a draw too. The engine doesn't know the moves before.
  const ends = after.outcome() ? null : rulesOutcome(after, 1 + derived.positions.filter(p => repetitionKey(p) === repetitionKey(after)).length, VARIANTS[state.variant].rules), draw = ends && /^(Threefold|Fifty)/.test(ends.termination) ? ends : null;
  const over = after.outcome() || draw;
  const rateOn = !mine || C.help.rate;
  if (over && over.winner === me) {
    if (rateOn) state.ratings = { ...state.ratings, [ply]: { cls: 'best', w: 100, best: null } };
    if (mine && C.help.praise && C.talk !== 'quiet') coachSay(coachLine(C.personality, 'great', {}), 'you');
    applyMove(makeUci(move)); return;
  }
  coachBusy = true; holdClock(); clearSelection(); render();
  const el = $('coach');
  if (mine) coachThinking(true); else { el.hidden = false; el.textContent = '🎓 Coach is looking at your move…'; }
  const done = () => { coachBusy = false; releaseClock(); if (mine) coachThinking(false); };
  try {
    const [b, a] = [await coachEval(before), over ? { lines: [{ score: over.winner ? { type: 'mate', value: 1 } : { type: 'cp', value: 0 }, pv: [] }] } : await coachEval(after)];
    if (!same() || !b || !a) { done(); if (same()) applyMove(makeUci(move)); else el.hidden = true; return; }
    if (botRating) await botRating.done; // the opponent's move first: playing yours would stop it
    if (!same()) { done(); el.hidden = true; return; }
    const rated = rateOn ? await rateMove(before, after, move, readSearch(before, b), over ? readEnd(after, over) : readSearch(after, a)).catch(() => null) : null;
    if (!same()) { done(); el.hidden = true; return; }
    const play = () => { if (rated) state.ratings = { ...state.ratings, [ply]: rated }; applyMove(makeUci(move)); };
    const best = scoreOf(b.lines[0], 1), got = scoreOf(a.lines[0], -1); // both from my side
    const drop = winPct(best) - winPct(got);
    const reason = draw ? `This ends the game in a draw: ${draw.termination === 'Threefold repetition' ? 'the same position comes for the third time' : 'fifty moves without a capture or a pawn move'}.` : coachReason(before, after, move, best, got);
    const san = sanOf(before, move);
    const warnOn = !!settings.coach || !mine || C.help.warn;
    if (drop < 22 || !reason || !warnOn) {
      done(); el.hidden = true;
      if (mine) coachAfterYourMove(before, move, b, drop, reason);
      play();
      return;
    }
    coachPending = move;
    if (premoves.length || asked) { asked = null; clearPremoves(); render(); }
    const buttons = `<div class="row" style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">
      <button class="primary" id="coach-back">↩ Choose another move</button><button id="coach-go">Play ${escHtml(san)} anyway</button><button id="coach-hint">💡 Hint</button></div>`;
    if (mine) { coachThinking(false); coachSay(`<b>${escHtml(coachLine(C.personality, 'warn', {}))}</b> ${escHtml(reason)}${buttons}`, 'warn', true); }
    else el.innerHTML = `<b>🎓 Coach: careful with ${escHtml(san)}!</b> ${escHtml(reason)}${buttons}`;
    if (!mine && settings.confirmMoves) el.scrollIntoView({ block: 'nearest', behavior: glide() }); // the line for confirming moves pushes it down
    const close = () => { if (mine) coachSay('', 'you'); else el.hidden = true; };
    $('coach-back').onclick = () => { coachPending = null; state.coachSaves = (state.coachSaves || 0) + 1; save(); close(); render(); };
    $('coach-go').onclick = () => { const m = coachPending; coachPending = null; close(); if (m && same()) play(); };
    $('coach-hint').onclick = () => { coachPending = null; close(); hint(); };
    playSound('wrong');
  } catch (e) { done(); el.hidden = true; if (same()) applyMove(makeUci(move)); }
  done();
}
const escHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Why the move is bad, in plain words.
function coachReason(before, after, move, best, got) {
  const me = before.turn, them = opposite(me);
  // Opponent can mate soon?
  if (got && got.type === 'mate' && got.value < 0) return got.value === -1 ? 'Your opponent can checkmate you straight away.' : `Your opponent can force checkmate in ${-got.value} moves.`;
  // Missed a mate of our own?
  if (best && best.type === 'mate' && best.value > 0 && !(got && got.type === 'mate' && got.value > 0)) return 'You have a checkmate here — look again!';
  // A piece left hanging (or the moved piece itself)?
  const hang = hangingMap(after, me);
  let worst = null; for (const [sq, h] of hang) if (!worst || h.gain > worst.gain) worst = { sq, gain: h.gain };
  if (worst && worst.gain >= 2) {
    const p = after.board.get(worst.sq);
    return worst.sq === move.to ? `Your ${ROLE_WORD[p.role]} on ${makeSquare(worst.sq)} can be taken for free (or for less than it's worth).`
      : `This leaves your ${ROLE_WORD[p.role]} on ${makeSquare(worst.sq)} unprotected — it can be taken.`;
  }
  // Did we miss winning something?
  const theirHang = hangingMap(before, them);
  let missed = null; for (const [sq, h] of theirHang) if (!missed || h.gain > missed.gain) missed = { sq, gain: h.gain };
  if (missed && missed.gain >= 2) { const p = before.board.get(missed.sq); return `You can win the ${ROLE_WORD[p.role]} on ${makeSquare(missed.sq)} instead.`; }
  const cp = v => v ? (v.type === 'mate' ? (v.value > 0 ? 10000 : -10000) : v.value) : 0;
  const loss = Math.round((cp(best) - cp(got)) / 100);
  if (loss >= 2) return `This move gives away about ${loss} pawns' worth of advantage. There's a much better move.`;
  return 'There is a much better move. Your opponent gets a strong reply after this.';
}
// ---------------------------------------------------------------- your coach (built on /coach)
// The coach is the opponent: it plays at its chosen strength and style, explains its own moves, warns you
// before big mistakes, says what went wrong, and praises good moves, in its own personality.
let myCoach = loadCoach();
const coachGame = () => !human() && state.bot === 'coach' && !!myCoach;
let coachAvCache = { key: '', big: '', mini: '' };
function coachAv() {
  const key = JSON.stringify(myCoach.look);
  if (coachAvCache.key !== key) coachAvCache = { key, big: coachSvg(myCoach.look, 56), mini: coachSvg(myCoach.look, 22) };
  return coachAvCache;
}
function coachBot() {
  if (!myCoach) return null;
  // The strength is the game's own: the coach may have been changed since it started.
  return { name: myCoach.name, icon: `<span class="mini-av">${coachAv().mini}</span>`, elo: state.bot === 'coach' && DIFFICULTY[state.preset] ? DIFFICULTY[state.preset].elo : myCoach.elo, style: myCoach.style,
    desc: `${PERSONALITIES[myCoach.personality].icon} ${PERSONALITIES[myCoach.personality].name} · ${STYLES[myCoach.style].name}` };
}
const coachTalk = { you: '', me: '', warn: '', thinking: false, hello: '' };
const cl = (key, vars) => escHtml(coachLine(myCoach.personality, key, Object.assign({ name: myCoach.name }, vars || {})));
// slot: 'you' (about your move: clears the coach's own line), 'me' (its own move), 'warn' (a warning with buttons), 'end'.
function coachSay(html, slot, isHtml) {
  if (slot === 'warn') { coachTalk.warn = html; }
  else if (slot === 'you') { coachTalk.you = html; coachTalk.me = ''; coachTalk.warn = ''; coachTalk.hello = ''; }
  else if (slot === 'end') { coachTalk.me = html; coachTalk.warn = ''; }
  else { coachTalk.me = html; coachTalk.warn = ''; }
  renderCoachTalk();
}
function coachThinking(on) { coachTalk.thinking = on; renderCoachTalk(); }
function renderCoachTalk() {
  const box = $('coach-talk');
  if (!box) return;
  const show = coachGame() && !review && !exploring();
  box.hidden = !show;
  if (!show) return;
  const av = coachAv();
  if (box.dataset.av !== av.key) { $('ct-av').innerHTML = av.big; box.dataset.av = av.key; }
  $('ct-name').textContent = myCoach.name;
  const rated = coachTalk.warn || coachTalk.thinking ? null : lastRating();
  const its = lastRating(opposite(state.player));
  $('ct-rates').hidden = !myCoach.help.rate && !rated && !its; // otherwise always there, so the board doesn't move when a rating comes
  $('ct-rate').hidden = !rated;
  if (rated) $('ct-rate').innerHTML = ratingHtml('You', rated);
  $('ct-rate-bot').hidden = !its;
  if (its) $('ct-rate-bot').innerHTML = ratingHtml('Coach', its);
  const bub = box.querySelector('.ct-bub');
  bub.classList.toggle('warn', !!coachTalk.warn);
  let html;
  if (coachTalk.warn) html = coachTalk.warn;
  else if (coachTalk.thinking) html = '<span class="ct-dots"><i></i><i></i><i></i></span>';
  else {
    const lines = [coachTalk.you, coachTalk.me].filter(Boolean);
    html = lines.length ? lines.map(l => `<div>${l}</div>`).join('')
      : `<span class="muted">${derived.outcome ? 'Good game.' : derived.pos.turn === state.player ? 'Your move.' : 'Thinking…'}</span>`;
  }
  const say = $('ct-say');
  if (say.dataset.html !== html) { say.innerHTML = html; say.dataset.html = html; }
}
function coachHello() {
  Object.assign(coachTalk, { you: '', me: '', warn: '', thinking: false, hello: '' });
  if (myCoach) { coachTalk.hello = cl('hello'); coachSay(coachTalk.hello, 'me'); }
}
// After your move (the engine has looked at it in coachCheck): what went wrong, or praise.
function coachAfterYourMove(before, move, b, drop, reason) {
  const C = myCoach, H = C.help;
  if (C.talk === 'quiet') { coachSay('', 'you'); return; }
  const san = sanOf(before, move);
  const bestUci = b.lines[0] && b.lines[0].pv && b.lines[0].pv[0];
  let bestSan = null;
  try { const bm = bestUci ? parseUci(bestUci) : null; if (bm) bestSan = sanOf(before, normalizeMove(before, bm)); } catch (e) {}
  if (H.after && drop >= 22 && reason) { coachSay(`${cl('after')} ${escHtml(reason)}${bestSan && bestSan !== san ? ` <span class="muted">Better was <b>${escHtml(bestSan)}</b>.</span>` : ''}`, 'you'); return; }
  if (H.after && drop >= 10 && bestSan && bestSan !== san) { coachSay(`Not the best. <b>${escHtml(bestSan)}</b> was stronger.`, 'you'); return; }
  if (H.praise && bestSan && bestSan === san) {
    const target = move.from !== undefined ? before.board.get(move.to) : null;
    const big = (target && target.color !== before.turn && target.role !== 'pawn' && !isCastle(before, move)) || /[+#]/.test(san);
    if (big) { coachSay(cl('great'), 'you'); return; }
    if (C.talk === 'lots' || Math.random() < 0.35) { coachSay(cl('praise'), 'you'); return; }
  }
  coachSay('', 'you');
}
// After the coach's own move: say what it is doing.
function coachExplainMove(before, mv) {
  const C = myCoach;
  const first = state.moves.length <= 1 && coachTalk.hello; // the coach's first move as White: keep its hello
  const sayMe = t => coachSay(first ? coachTalk.hello + (t ? ' ' + t : '') : t, 'me');
  if (!C.help.explain || C.talk === 'quiet' || !mv || mv.from === undefined) { sayMe(''); return; }
  const me = before.turn, you = opposite(me), after = derived.pos;
  const p = before.board.get(mv.from);
  if (!p) return;
  const target = before.board.get(mv.to);
  const castle = isCastle(before, mv);
  const parts = []; let important = false;
  if (mv.promotion) { parts.push(cl('promote')); important = true; }
  else if (!castle && target && target.color === you) { parts.push(cl('capture', { piece: ROLE_WORD[target.role] })); important = true; }
  else if (p.role === 'pawn' && squareFile(mv.from) !== squareFile(mv.to) && !target) { parts.push(cl('capture', { piece: 'pawn' })); important = true; }
  if (after.isCheck()) { parts.push(cl('check')); important = true; }
  else if (castle) { parts.push(cl('castle')); important = true; }
  if (!after.isCheck()) {
    const hang = hangingMap(after, you);
    let worst = null; for (const [sq, h] of hang) if (!worst || h.gain > worst.gain) worst = { sq, gain: h.gain };
    if (worst && worst.gain >= 2) { const wp = after.board.get(worst.sq); if (wp) { parts.push(cl('threat', { piece: ROLE_WORD[wp.role], sq: makeSquare(worst.sq) })); important = true; } }
  }
  if (!parts.length && before.fullmoves <= 12) {
    const backRank = me === 'white' ? 0 : 7;
    if ((p.role === 'knight' || p.role === 'bishop') && squareRank(mv.from) === backRank) parts.push(cl('develop', { piece: ROLE_WORD[p.role] }));
    else if (p.role === 'pawn' && [27, 28, 35, 36].includes(mv.to)) parts.push(cl('centre'));
  }
  if (!important && C.talk === 'some' && Math.random() < 0.5) parts.length = 0;
  sayMe(parts.slice(0, 2).join(' '));
}
function coachEndLine() {
  if (!coachGame()) return;
  const o = derived.outcome;
  coachSay(cl(!o.winner ? 'draw' : o.winner === state.player ? 'win' : 'lose'), 'end');
}
// Left on from an earlier game, coach mode would spoil a game that only counts without help. True if it was on.
function coachOff() {
  if (!settings.coach) return false;
  settings.coach = false; saveSettings();
  return true;
}
function toggleCoach() {
  settings.coach = !settings.coach; saveSettings();
  if (settings.coach && !human() && state.moves.length && !derived.outcome && !state.coached) {
    state.coached = true; save();
    flash('🎓 Coach is on. This game no longer counts for your rating.');
  } else flash(settings.coach ? '🎓 Coach is on: it rates your moves and warns you before big mistakes. Coach games don’t count for your rating.' : 'Coach is off.');
  render();
}

function computeTargets(sq) {
  const pos = derived.pos;
  const map = new Map();
  for (const to of pos.dests(sq)) map.set(to, { from: sq, to });
  // Castling is stored as king -> own rook. Also allow tapping the king's landing square.
  const piece = pos.board.get(sq);
  if (piece && piece.role === 'king') {
    for (const [to, move] of [...map]) {
      if (isCastle(pos, move)) {
        const landing = (squareFile(to) > squareFile(sq) ? 6 : 2) + squareRank(sq) * 8;
        if (landing !== sq && !map.has(landing)) map.set(landing, move); // in Chess960 the king can already be there: then only the rook
      }
    }
  }
  return map;
}
function computeDropTargets(role) {
  const pos = derived.pos;
  const map = new Map();
  for (let sq = 0; sq < 64; sq++) {
    const move = { role, to: sq };
    if (pos.isLegal(move)) map.set(sq, move);
  }
  return map;
}

function myTurn() { return !review && !derived.outcome && !thinking && (human() || derived.pos.turn === state.player); }

// ---------------------------------------------------------------- bot personalities
const currentBot = () => (human() ? null : state.bot === 'coach' ? coachBot() : (state.bot && BOTS[state.bot]) || ladderBot() || storyBot() || legendBot() || pastBot() || echoBot());
// A ladder rung with its own name (not one of the personality bots): plays like the normal bot of that rating.
const ladderBot = () => { const r = Number.isInteger(state.ladder) ? RUNGS[state.ladder] : null; return r && !r.bot ? { name: r.name, icon: r.icon, elo: r.elo, style: 'none', desc: r.desc } : null; };
// A boss of story mode (/story). The strength is the game's own, because the player can ask for an easier game.
const bossPicture = (i, px) => `<svg viewBox="-10 -14 220 236" width="${px}" height="${px}" aria-hidden="true">${boss(STORY[i].piece)}</svg>`;
// Fix my game goes on against the same boss, but winning there opens no island: that game isn't one of the story (state.story).
const storyBot = () => { const i = STORY[state.story] ? state.story : state.fix ? state.fix.story : null, s = STORY[i]; return s ? { name: s.name, icon: `<span class="mini-av boss">${bossPicture(i, 24)}</span>`, elo: DIFFICULTY[state.preset].elo, style: s.style, desc: s.place } : null; };
// A bot in the style of a great player (/legends), at the level the player picked.
const legendOn = () => (!human() && LEGENDS[state.legend] && state.variant === 'standard' ? state.legend : null);
const legendBot = () => { const id = legendOn(), l = LEGENDS[id]; return l ? { name: l.bot, icon: `<span class="mini-av boss">${legendPicture(id, 24)}</span>`, elo: DIFFICULTY[state.preset].elo, style: 'none', desc: l.style } : null; };
// You, some time ago (/legends/you): plays your own first moves, at the strength you had.
const pastOn = () => (!human() && PAST[state.past] && state.variant === 'standard' ? state.past : null);
const pastBot = () => { const id = pastOn(); return id ? { name: PAST[id].bot, icon: `<span class="mini-av boss">${pastPicture(id, 24)}</span>`, elo: DIFFICULTY[state.preset].elo, style: 'none', desc: 'Opens like you did, at your strength of that time.' } : null; };
const pastSelfNow = () => { const id = pastOn(); return pastSelves && pastSelves.selves.find(s => s.who === id); };
const pastBookMove = () => { const s = pastSelfNow(); return s ? pastMove(s.book, derived.pos, derived.history.length) : null; };
const coachOption = () => `<option value="coach">🧑 Your coach${myCoach ? ': ' + escHtml(myCoach.name) + ' (' + myCoach.elo + ')' : ' (build one)'}</option>`;
const botThink = () => { const b = currentBot(); return b && b.think ? b.think : state.think; };
// ---- the choice of opponent in "New game"
// A game that belongs to a page of its own (story mode, the ladder, the school, find my Elo): the same opponent again is a choice too.
const OWN = 'same';
const ownGame = () => (human() ? null : STORY[state.story] ? 'Story mode' : Number.isInteger(state.ladder) ? 'Bot ladder' : state.school && BOTS[state.bot] ? 'Pawn to Queen' : state.find ? 'Find my Elo' : pastOn() ? 'Past self' : null);
const pickedLegend = () => { const id = $('bot').value.replace('legend:', ''); return $('mode').value === 'engine' && $('bot').value === 'legend:' + id && LEGENDS[id] ? id : null; };
const pickedOwn = () => ($('mode').value === 'engine' && $('bot').value === OWN ? ownGame() : null);
const opponentNow = () => (ownGame() ? OWN : legendOn() ? 'legend:' + legendOn() : state.bot && (BOTS[state.bot] || state.bot === 'coach') ? state.bot : '');
function fillBots(value) {
  const own = ownGame();
  $('bot').innerHTML = (own ? `<option value="${OWN}">${escHtml(currentBot().name)} · ${own}</option>` : '') + '<option value="">— Any level (choose Strength below) —</option>' + coachOption() +
    Object.entries(BOTS).map(([k, b]) => `<option value="${k}">${b.icon} ${b.name} (${b.elo})</option>`).join('') +
    `<optgroup label="Legends">${Object.entries(LEGENDS).map(([k, l]) => `<option value="legend:${k}">${l.bot}</option>`).join('')}</optgroup>`;
  $('bot').value = value;
  if ($('bot').selectedIndex < 0) $('bot').value = '';
}
// The opponent of the game that just started stays picked, so "Start new game" plays them again.
function showOpponent() {
  $('mode').value = 'engine';
  fillBots(opponentNow());
  fillStrengths(state.preset); syncNew();
}
// Legends play at ten levels, the ordinary bot at any.
function fillStrengths(value) {
  const legend = pickedLegend();
  if (legend && !LEVELS.includes(+value.slice(1))) value = 'e' + Math.max(LEVELS[0], Math.min(LEVELS[LEVELS.length - 1], Math.round(DIFFICULTY[value].elo / 200) * 200));
  fillSelect($('difficulty'), legend ? Object.fromEntries(LEVELS.map(l => ['e' + l, DIFFICULTY['e' + l]])) : DIFFICULTY, value);
}
// Shows only the choices that go with the picked opponent and variant.
function syncNew() {
  const two = $('mode').value === 'human', own = pickedOwn(), legend = pickedLegend();
  $('bot-row').hidden = two;
  if (two) { $('bot-card').hidden = true; $('difficulty').disabled = false; } else renderBotCard();
  const op = two || own || legend ? null : openingById($('opening').value);
  if (op) { $('variant').value = 'standard'; $('color').value = op.side; }
  if (own || legend) $('variant').value = 'standard'; // they only play normal chess
  $('variant').disabled = !!(op || own || legend); $('color').disabled = !!op;
  $('pos-row').hidden = !($('variant').value === 'chess960' || (VARIANTS[$('variant').value] || {}).c960);
  $('fen-row').hidden = !!op; // an opening begins at the normal start
  $('odds-row').hidden = two || !!op || $('variant').value !== 'standard';
  $('tc-row').hidden = own === 'Find my Elo'; // Echo needs its time to judge your moves
  $('tc-custom-row').hidden = $('tc-row').hidden || $('tc').value !== 'custom';
  $('color-row').hidden = two;
  $('opening-row').hidden = two || !!own || !!legend;
  $('opening-how-row').hidden = !op;
  $('more-opts').hidden = !!own;
  $('autoflip-row').hidden = !two;
}
function renderBotCard() {
  const id = $('bot').value, b = BOTS[id], legend = pickedLegend();
  if (pickedOwn()) {
    const o = currentBot();
    $('bot-card').hidden = false; $('difficulty').value = state.preset; $('difficulty').disabled = true;
    $('bot-card').innerHTML = `<span class="bot-ic">${o.icon}</span><div><b>${escHtml(o.name)}</b> <span class="muted">· ${o.elo}</span><div class="muted small">${escHtml(o.desc)}</div></div>`;
    return;
  }
  if (legend) {
    $('bot-card').hidden = false; $('difficulty').disabled = false;
    $('bot-card').innerHTML = `<span class="bot-av">${legendPicture(legend, 44)}</span><div><b>${LEGENDS[legend].bot}</b><div class="muted small">${LEGENDS[legend].style}. <a href="/legends">All legends</a></div></div>`;
    return;
  }
  if (id === 'coach') {
    $('bot-card').hidden = false; $('difficulty').disabled = !!myCoach;
    $('bot-card').innerHTML = myCoach
      ? `<span class="bot-av">${coachSvg(myCoach.look, 44)}</span><div><b>${escHtml(myCoach.name)}</b> <span class="muted">· ${myCoach.elo}</span><div class="muted small">${coachBot().desc} · coaches you as you play (practice game). <a href="/coach">Edit coach</a></div></div>`
      : `<span class="bot-ic">🧑</span><div><b>Your coach</b><div class="muted small">You haven’t built a coach yet. <a href="/coach">Build your coach →</a></div></div>`;
    return;
  }
  $('bot-card').hidden = !b;
  $('difficulty').disabled = !!b;
  if (b && DIFFICULTY['e' + b.elo]) $('difficulty').value = 'e' + b.elo;
  if (b) { $('bot-card').innerHTML = `<span class="bot-ic">${b.icon}</span><div><b>${b.name}</b> <span class="muted">· ${b.elo}</span><div class="muted small">${b.desc}</div></div>`; }
}

// ---------------------------------------------------------------- blindfold mode
let peek = false, peekTimer = null;
// Blindfold training (the /blindfold page): five levels.
const BF_LEVELS = {
  1: { name: 'Pawns only', peeks: 5, show: p => p.role === 'pawn' },
  2: { name: 'Queens and rooks only', peeks: 3, show: p => p.role === 'queen' || p.role === 'rook' },
  3: { name: 'Empty board, 2 peeks', peeks: 2, show: () => false },
  4: { name: 'Empty board, 1 peek', peeks: 1, show: () => false },
  5: { name: 'Pure blindfold', peeks: 0, show: () => false },
};
const PEEK_MS = 3000;
const bfActive = () => !!state.bf && !review && !exploring();
const bfHidesMoves = () => false; // every level shows the move list
const blindOn = () => ((settings.blind === 'opp' || settings.blind === 'all') || !!state.bf) && !review;
function blindHides(p, rv) {
  if (rv || peek || !blindOn()) return false;
  if (state.bf) return !derived.outcome && !BF_LEVELS[state.bf.level].show(p);
  if (settings.blind === 'all') return true;
  return human() ? false : p.color !== state.player;
}
// Type a move (SAN like Nf3, exd5, O-O, e8=Q, or UCI like g1f3).
function typedMove(text) {
  const pos = derived.pos, t = text.trim().replace(/0/g, 'O');
  if (!t) return null;
  const tries = [t, t[0].toUpperCase() + t.slice(1), t.toLowerCase(), t.toUpperCase()]; // the last one for o-o
  if (/^[nbrqk]/i.test(t) && t.length > 2) tries.push(t[0].toUpperCase() + t.slice(1).toLowerCase());
  for (const x of tries) { const m = parseSan(pos, x); if (m) return m; }
  const u = parseUci(t.toLowerCase());
  if (u && u.from !== undefined) { const n = normalizeMove(pos, u); if (pos.isLegal(n)) return n; }
  return null;
}
function submitTyped() {
  const box = $('san-input');
  if (!myTurn()) { flash("It's not your move yet."); return; }
  const m = typedMove(box.value);
  if (!m) { flash(`"${box.value}" isn't a legal move here.`); playSound('wrong'); return; }
  box.value = '';
  chooseMove(m, m.to);
}
function renderBlind() {
  const on = blindOn() && !derived.outcome;
  $('blind-bar').hidden = !on;
  const b = $('blind-btn');
  if (b) { const set = settings.blind === 'opp' || settings.blind === 'all'; setLabel(b, set ? '👁 Show pieces' : '🙈 Blindfold'); b.classList.toggle('primary', set); b.hidden = !!state.bf; }
  const lab = $('blind-label'), pk = $('peek');
  if (state.bf) {
    const L = BF_LEVELS[state.bf.level], p = state.bf.peeks;
    lab.textContent = `🙈 Level ${state.bf.level}: ${L.name}` + (p === Infinity || p === null || state.bf.level === 5 ? '' : p > 0 ? ` · ${p} peek${p === 1 ? '' : 's'} left` : ' · no peeks left');
    pk.hidden = state.bf.level === 5;
    pk.disabled = !peek && Number.isFinite(state.bf.peeks) && state.bf.peeks <= 0;
    setLabel(pk, `👁 Peek (${PEEK_MS / 1000}s)`);
  } else { lab.textContent = '🙈 Blindfold'; pk.hidden = false; pk.disabled = false; setLabel(pk, '👁 Peek'); }
}
// Peeking in blindfold training (levels 1-4): a tap shows the board for 3 seconds and uses up one peek.
function bfPeek() {
  if (!state.bf || peek || derived.outcome) return;
  if (state.bf.level === 5) return;
  if (Number.isFinite(state.bf.peeks)) {
    if (state.bf.peeks <= 0) { flash('No peeks left in this game.'); return; }
    state.bf.peeks--; save();
  }
  peek = true; render();
  if ($('board').getBoundingClientRect().top < $('cb-nav').getBoundingClientRect().bottom) window.scrollTo(0, $('board').getBoundingClientRect().top + scrollY - $('cb-nav').getBoundingClientRect().height - 4); // on a phone the button is far below it
  clearTimeout(peekTimer);
  peekTimer = setTimeout(() => { peek = false; render(); }, PEEK_MS);
}
// The result is counted by the server when it saves the game (saveGame in worker.js), so it can't get lost or count twice.
function bfRecord() {
  if (!state.bf || state.bf.recorded || !derived.outcome || human()) return;
  state.bf.recorded = true; save();
  const o = derived.outcome, result = !o.winner ? 'draw' : o.winner === state.player ? 'win' : 'loss';
  flash(result === 'win' ? `⭐ You beat blindfold level ${state.bf.level}!` : `Blindfold level ${state.bf.level}: ${result === 'draw' ? 'draw' : 'lost'}. Here is the real board.`);
}
// The Blindfold button: one tap hides every piece and opens the move box; tap again to see the board.
function toggleBlindfold() {
  const set = settings.blind === 'opp' || settings.blind === 'all';
  settings.blind = set ? 'off' : 'all';
  $('blind').value = settings.blind;
  saveSettings(); render();
  if (!set) setTimeout(() => { const box = $('san-input'); if (box && !$('blind-bar').hidden) box.focus(); }, 60);
}

// ---------------------------------------------------------------- premoves (line up moves while the bot thinks: premoves.js)
let premoves = [], premoveFiring = false, preSel = null, preTargets = new Set();
const canPremove = () => settings.premove !== false && !review && !derived.outcome && !human() && derived.pos.turn !== state.player && !exploring();
const pickPremove = sq => { preSel = sq; preTargets = sq === null ? new Set() : premoveTargets(derived.pos, state.player, premoves, sq); };
function clearPremoves() { premoves = []; premoveFiring = false; pickPremove(null); }
// The board on the screen: with the queued moves already made on it.
const shownBoard = () => (asked && !asked.premove && waiting() ? boardWith(derived.pos, asked.move) : premoves.length ? boardAfter(derived.pos, state.player, premoves) : derived.pos.board);
function onPremoveSquare(sq) {
  const p = shownBoard().get(sq);
  if (preSel !== null && preTargets.has(sq)) {
    const from = preSel, no = gameNo;
    if (promotes(derived.pos, state.player, premoves, from, sq)) {
      askPromotion(state.player, VARIANTS[state.variant].rules === 'antichess').then(role => { if (gameNo === no) promoteTo(role, from, sq); });
      return;
    }
    premoves.push(makePremove(derived.pos, state.player, premoves, from, sq)); pickPremove(null);
  }
  else if (p && p.color === state.player && preSel !== sq) pickPremove(sq);
  else if (preSel !== null) pickPremove(null);
  else clearPremoves(); // a tap on any other square calls them off
  render();
}
// The piece for a pre-moved pawn was chosen. The opponent may have moved while the choice was open.
function promoteTo(role, from, to) {
  const p = shownBoard().get(from), still = role && p && p.color === state.player && p.role === 'pawn';
  if (still && canPremove()) premoves.push(makePremove(derived.pos, state.player, premoves, from, to, role));
  else if (still && myTurn() && !human() && !premoves.length && !coachBusy) {
    const move = computeTargets(from).get(to);
    if (move) { chooseMove({ ...move, promotion: role }, to); return; }
  }
  if (canPremove()) pickPremove(null); else clearSelection();
  render();
}
// A piece that was picked up stays picked up when the position changes under it.
function keepPicked() {
  if (preSel === null) return;
  const sq = preSel, p = shownBoard().get(sq), mine = p && p.color === state.player;
  if (derived.pos.turn !== state.player) { pickPremove(mine ? sq : null); return; }
  pickPremove(null);
  if (mine) { selected = sq; targets = computeTargets(sq); }
}
// Called once it is the player's move again: play the first queued move if it is legal now, or else drop them all.
function playPremove() {
  if (!premoves.length || premoveFiring) return;
  if (coachBusy) { setTimeout(playPremove, 100); return; } // the coach is still finishing with the game before this one
  const found = myTurn() && !human() && playable(derived.pos, state.player, premoves[0], computeTargets(premoves[0].from));
  if (!found) { premoves = []; if (myTurn()) keepPicked(); else clearPremoves(); render(); return; }
  const move = found.promotion ? { ...found.move, promotion: found.promotion } : found.move;
  if (settings.confirmMoves) { pickPremove(null); chooseMove(move, premoves[0].to, true); return; }
  premoveFiring = true;
  tryPlayerMove(move);
}

// ---------------------------------------------------------------- confirm every move (confirm-move.js)
// The move that was chosen and waits for a yes: { move, at, premove, line, going }. at: the square that was tapped. premove: it was lined up before, and is
// still first in the queue. going: confirmed, while the coach looks at it.
let asked = null, showConfirm = null;
const lineNow = () => gameNo + ':' + state.moves.join(' ');
const waiting = () => !!asked && asked.line === lineNow() && !review && !derived.outcome && !exploring();
// Every move a player makes goes through here. In the explorer nothing is at stake, so there it is played at once.
function chooseMove(move, at, premove = false) {
  if (!settings.confirmMoves || exploring()) { tryPlayerMove(move); return; }
  asked = { move, at, premove, line: lineNow() };
  clearSelection(); render();
}
function dropAsked() { if (asked && asked.premove) clearPremoves(); asked = null; }
function confirmYes() {
  if (!waiting() || asked.going || coachBusy) return;
  const { move, premove } = asked;
  if (premove) { asked = null; premoveFiring = true; } else asked.going = true;
  tryPlayerMove(move);
  if (asked && !coachBusy) { asked = null; render(); } // turned down in opening practice
}
// A square was chosen while a move waits. Its own square again does nothing (a double click); any other square calls the move off. Returns true if that is all.
function whileAsked(sq) {
  if (!waiting()) return false;
  if (asked.going || sq === asked.at) return true;
  dropAsked(); render();
  return false;
}
function onSquare(sq) {
  if (premoveFiring || whileAsked(sq)) return; // the coach is still looking at it, or it is the same square again
  if (!myTurn()) { if (canPremove()) { clearSelection(); onPremoveSquare(sq); return; } clearSelection(); render(); return; }
  const pos = derived.pos;
  const piece = pos.board.get(sq);
  if ((selected !== null || selectedDrop) && targets.has(sq)) {
    const move = targets.get(sq);
    if (move.role) { chooseMove(move, sq); return; }
    const mover = pos.board.get(move.from);
    if (mover.role === 'pawn' && (squareRank(move.to) === 7 || squareRank(move.to) === 0)) {
      askPromotion(mover.color, VARIANTS[state.variant].rules === 'antichess').then(role => {
        if (!role || !myTurn()) return;
        chooseMove({ ...move, promotion: role }, sq);
      });
      return;
    }
    chooseMove(move, sq);
    return;
  }
  if (piece && piece.color === pos.turn && selected !== sq) {
    clearSelection(); selected = sq; targets = computeTargets(sq);
  } else clearSelection();
  render();
}

function onPocket(role) {
  if (!myTurn() || (asked && asked.going)) return;
  dropAsked();
  if (selectedDrop === role) clearSelection();
  else { clearSelection(); selectedDrop = role; targets = computeDropTargets(role); }
  render();
}

let closePromotion = () => {}; // when the time runs out while choosing
function askPromotion(color, allowKing) {
  return new Promise(done => {
    let resolve = done;
    const box = $('promo');
    const row = $('promo-row');
    row.innerHTML = '';
    const roles = ['queen', 'rook', 'bishop', 'knight'].concat(allowKing ? ['king'] : []);
    for (const role of roles) {
      const b = document.createElement('button');
      b.className = 'promo-btn';
      b.style.backgroundImage = `url("${pieceImg(color, role)}")`;
      b.setAttribute('aria-label', role);
      b.onclick = () => { box.hidden = true; resolve(role); };
      row.appendChild(b);
    }
    $('promo-cancel').onclick = closePromotion = () => { box.hidden = true; closePromotion = () => {}; resolve(null); };
    box.hidden = false;
    resolve = promoKeys(keys, box, done);
  });
}

// ---------------------------------------------------------------- controls
// A FEN typed or pasted by the player: a legal normal-chess position that isn't already over -> cleaned FEN, or an error.
function customFen(text) {
  try {
    const setup = parseFen(String(text || '').trim()).unwrap();
    const pos = setupPosition('chess', setup).unwrap();
    if (tooManyPieces(pos.board)) return { error: 'That position has too many pieces: a side can only have more queens, rooks, bishops or knights than at the start by promoting pawns.' };
    if (pos.isEnd()) return { error: 'That position is already over (checkmate, stalemate or no pieces to mate with).' };
    return { fen: makeFen(pos.toSetup()), turn: pos.turn };
  } catch (e) { return { error: 'That FEN isn’t a legal chess position. Check it and try again.' }; }
}
function startGame(variant, id, color, opts = {}) {
  cancelBackgroundReview();
  clearPremoves();
  if (review) exitReview(true);
  stopEngines();
  thinking = false;
  let startFen = opts.fen || (variant === 'standard' || variant === 'chess960' ? chess960Fen(id) : VARIANTS[variant].c960 ? variant960Fen(variant, id) : variantStartFen(variant)); // opts.fen: a custom position (already checked by customFen)
  const odds = variant === 'standard' && opts.mode !== 'human' && ODDS[opts.odds] && opts.odds !== 'none' ? opts.odds : 'none';
  if (odds !== 'none') startFen = oddsFen(odds, color === 'white' ? 'black' : 'white');
  if (opts.fen) startFen = opts.fen;
  const tc = TIME_CONTROLS[opts.tc] ? opts.tc : 'none';
  const base = TIME_CONTROLS[tc].base;
  Object.assign(state, {
    gid: newSaveKey(), variant, posId: id, startFen, moves: [], player: color, flipped: color === 'black',
    begun: Date.now(), begunBy: lastPlayer(), // see src/spark.js
    tc, clock: base ? { white: base * 1000, black: base * 1000, started: false, lastTs: null } : null,
    flag: null, resigned: null, opening: opts.opening || null, openingHow: opts.openingHow === 'play' ? 'play' : 'strict', bookMistakes: 0, bookOff: false, saved: false, savedId: null, saveKey: null, saveFailed: false, endedAs: null, resumedAt: 0, takebacks: 0, hintsUsed: 0, coached: (!!settings.coach && !Number.isInteger(opts.ladder) && !opts.find || opts.bot === 'coach') && opts.mode !== 'human', coachSaves: 0, ratings: {}, ladder: Number.isInteger(opts.ladder) ? opts.ladder : null, school: !!opts.school, story: STORY[opts.story] ? opts.story : null, legend: LEGENDS[opts.legend] ? opts.legend : null, past: PAST[opts.past] ? opts.past : null, find: opts.find || null, fix: opts.fix || null, evalUsed: false,
    showEval: opts.mode === 'human' ? state.showEval : false, // hidden at the start of every game against the bots
    mode: opts.mode === 'human' ? 'human' : 'engine', customOpening: opts.customOpening || null, explore: null, odds, bot: opts.bot || null,
    bf: opts.bf ? { level: opts.bf, peeks: BF_LEVELS[opts.bf].peeks, recorded: false } : null,
  });
  gameNo++; coachPending = null; $('coach').hidden = true;
  // A message about the game before would lie over the new board, and a tap on it could open its link. News comes back later.
  if (newsShown && !$('flash').hidden) { news.unshift(newsShown); keepNews(); nextNews(); }
  $('flash').hidden = true;
  closeExplorerDialog();
  $('show-eval').checked = state.showEval;
  if (state.mode === 'human') { state.player = 'white'; state.flipped = false; state.opening = null; }
  analysis = null; hintMove = null; clearSelection();
  if (state.bot === 'coach') coachHello();
  if (openingPlay()) loadHumanBook();
  if (state.mode === 'engine') showOpponent(); else fillBots($('bot').value);
  recompute(); save(); render();
  ensureEngine(variant);
  kick();
}

// On a phone the board is far above the New game form: go to it, so the new game is seen (its clock may be running).
function showBoard() {
  const nav = $('cb-nav').getBoundingClientRect(), b = $('board').getBoundingClientRect();
  // A phone on its side: the board just fits under the menu bar, so the words above it have to go.
  if (innerHeight < 480) { window.scrollTo({ top: b.top + scrollY - nav.height - 4, behavior: glide() }); return; }
  if ($('status').getBoundingClientRect().top < nav.bottom) window.scrollTo({ top: 0, behavior: glide() });
}
// "Play a bot" opens the board with ?pick: first the bot's Elo, then a new game against it. Closing it leaves the board as it was.
const PICK_LEVELS = [['Easy', [200, 400, 600, 800]], ['Medium', [1000, 1200, 1400, 1600]], ['Hard', [1800, 2000, 2300, 2600]]];
function pickElo() {
  const box = $('pick-elo'), last = currentBot() ? '' : state.preset;
  const play = preset => {
    box.close();
    state.preset = preset;
    startGame('standard', 518, state.player === 'black' && !human() ? 'black' : 'white', { tc: 'none', mode: 'engine' });
    showBoard();
  };
  $('pe-levels').innerHTML = PICK_LEVELS.map(([name, elos]) => `<h3>${name}</h3><div>${elos.map(e => `<button type="button" data-e="e${e}"${last === 'e' + e ? ' class="on"' : ''}>${e}</button>`).join('')}</div>`).join('');
  $('pe-levels').onclick = e => { const b = e.target.closest('button'); if (b) play(b.dataset.e); };
  fillSelect($('pe-elo'), DIFFICULTY, state.preset);
  $('pe-other').onsubmit = e => { e.preventDefault(); play($('pe-elo').value); };
  $('pe-on').hidden = !!derived.outcome || !derived.history.some(h => h.color === state.player);
  $('pe-on').onclick = () => box.close();
  box.onclick = e => { if (e.target === box) box.close(); };
  box.showModal(); box.focus(); // on no button yet: a frame there looks like a choice
}
function newGame() {
  const mode = $('mode').value === 'human' ? 'human' : 'engine';
  const own = pickedOwn(), legend = pickedLegend();
  const opening = mode === 'engine' && !own && !legend ? openingById($('opening').value) : null;
  let variant = VARIANTS[$('variant').value] ? $('variant').value : 'standard';
  let color = mode === 'human' ? 'white' : $('color').value;
  if (opening) { variant = 'standard'; color = opening.side; }
  const raw = $('pos-id').value.trim();
  let id = 518;
  if (variant === 'chess960') {
    if (raw === '') id = Math.floor(Math.random() * 960);
    else {
      id = parseInt(raw, 10);
      if (!(id >= 0 && id <= 959)) { flash('Position number must be between 0 and 959.'); return; }
    }
  }
  if (color === 'random') color = Math.random() < 0.5 ? 'white' : 'black';
  if (VARIANTS[variant].c960) {
    if (raw === '') id = Math.floor(Math.random() * 960);
    else { id = parseInt(raw, 10); if (!(id >= 0 && id <= 959)) { flash('Position number must be between 0 and 959.'); return; } }
  }
  // Checked before anything changes: the game on the board goes on when a new one is refused.
  const fenText = $('start-fen') && !own && !opening ? $('start-fen').value.trim() : '', fromFen = fenText ? customFen(fenText) : null;
  if (fromFen && fromFen.error) { flash(fromFen.error); return; }
  if (!own && mode === 'engine' && $('bot').value === 'coach' && !myCoach) { location.href = '/coach'; return; }
  if ($('tc').value === 'custom') {
    const min = parseFloat($('tc-min').value), inc = parseInt($('tc-inc').value, 10) || 0;
    if (!(min >= 0.5 && min <= 180) || inc < 0 || inc > 60) { flash('Custom clock: 0.5–180 minutes and 0–60 seconds increment.'); return; }
    state.customTc = { min, inc };
    TIME_CONTROLS.custom.base = Math.round(min * 60); TIME_CONTROLS.custom.inc = inc;
  }
  $('pos-id').value = '';
  if (own) {
    const opts = { color, tc: $('tc').value };
    if (STORY[state.story]) startStory(state.story, easierBy(state.story, DIFFICULTY[state.preset].elo), opts);
    else if (Number.isInteger(state.ladder)) startLadder(state.ladder, opts);
    else if (state.school) startSchool(COURSE.findIndex(k => k.bot === state.bot), opts);
    else if (state.find) return startFind(state.find.rec.start, { color });
    else return startPast(state.past, opts);
    return;
  }
  const botId = mode === 'engine' && (BOTS[$('bot').value] || $('bot').value === 'coach') ? $('bot').value : null;
  if (botId) { state.preset = 'e' + (botId === 'coach' ? myCoach.elo : BOTS[botId].elo); $('difficulty').value = state.preset; }
  else state.preset = $('difficulty').value;
  if (fromFen) {
    const c = fromFen;
    if ($('color').value === 'random' || mode === 'human') color = c.turn; // play the side to move unless a colour was picked
    if (legend) startLegend(legend, DIFFICULTY[state.preset].elo, { color, tc: $('tc').value, fen: c.fen });
    else startGame('standard', 518, color, { tc: $('tc').value, mode, odds: 'none', bot: botId, fen: c.fen });
    $('start-fen').value = ''; // or it would beat the kind of chess picked for the game after this one
    if (variant !== 'standard' || $('odds').value !== 'none') flash('A game from a pasted position is normal chess, without odds.', false, 6000);
    return;
  }
  if (legend) { startLegend(legend, DIFFICULTY[state.preset].elo, { color, tc: $('tc').value, odds: $('odds').value }); return; }
  startGame(variant, id, color, { tc: $('tc').value, opening: opening ? opening.id : null, openingHow: $('opening-how').value, mode, odds: opening ? 'none' : $('odds').value, bot: botId });
}

// The coach's question about a move belongs to the position it was asked in.
function dropWarning() { if (coachPending) { coachPending = null; $('coach').hidden = true; if (coachTalk.warn) { coachTalk.warn = ''; renderCoachTalk(); } } }
function undo() {
  clearPremoves();
  if (!state.moves.length || clockOn() || state.resigned || state.flag || state.find) return;
  if (!human() && !derived.history.some(h => h.color === state.player)) return; // only the bot has moved
  dropWarning();
  stopEngines();
  thinking = false;
  // Going on after a loss or a draw: if it ends better now, that is saved as a game of its own (not rated, a move was taken back).
  // After a win that is saved, nothing more of this game is.
  // A loss or a draw that waits for the internet counts like a saved one: it stays, or taking a move back without internet would undo it.
  const waits = state.saveFailed && !!derived.outcome && derived.outcome.winner !== state.player, failedWin = state.saveFailed && !waits;
  const counted = !!(derived.outcome && !human() && state.saveKey && (waits || !failedWin && (me || ofVisitor(state.saveKey)))); // the moves up to here are in a saved game
  if (derived.outcome && !human()) {
    const won = derived.outcome.winner === state.player;
    $('flash').hidden = true;
    if (won && !failedWin) state.endedAs = 'win';
    else if (failedWin || state.endedAs !== 'win') {
      endNo++;
      if (failedWin && state.saveKey) dropGame(state.saveKey);
      state.endedAs = failedWin ? null : derived.outcome.winner ? 'loss' : 'draw';
      state.saved = state.saveFailed = false; state.savedId = null;
      if (!won) state.saveKey = null; // a win that may have reached the server after all keeps its key, so it can't count twice
      if (state.bf && !won) state.bf.recorded = false;
    }
  }
  if (human()) { state.moves.pop(); recompute(); }
  else { state.takebacks = (state.takebacks || 0) + 1; do { state.moves.pop(); recompute(); } while (state.moves.length && derived.pos.turn !== state.player); }
  for (const ply of Object.keys(state.ratings || {})) if (+ply >= state.moves.length) delete state.ratings[ply];
  state.resumedAt = counted ? state.moves.length : Math.min(state.resumedAt || 0, state.moves.length);
  turnBoard();
  analysis = null; hintMove = null; clearSelection();
  save(); render();
  kick();
}

function resign() {
  if (derived.outcome || review || !state.moves.length) return;
  const who = human() ? derived.pos.turn : state.player;
  if (!confirm(human() ? `${sideName(who)} resigns?` : 'Resign this game?')) return;
  stopEngines(); thinking = false; dropWarning();
  const run = clockRunning(); if (run) { state.clock[run] = Math.max(0, timeLeft(run)); state.clock.lastTs = Date.now(); } // the clock stops where it is
  state.resigned = who;
  recompute(); afterChange(); save(); render(); runAnalysis();
}

// Hint coach: the first tap points at the piece and gives the idea, the second shows the whole move.
const ROLE_WORD = { pawn: 'pawn', knight: 'knight', bishop: 'bishop', rook: 'rook', queen: 'queen', king: 'king' };
function coachIdea(uci) {
  const pos = derived.pos, m = parseUci(uci);
  if (!m || m.from === undefined) return 'Look for a good move.';
  const p = pos.board.get(m.from), target = pos.board.get(m.to);
  const after = pos.clone(); after.play(normalizeMove(pos, m));
  const piece = ROLE_WORD[p ? p.role : 'pawn'];
  const rules = VARIANTS[state.variant].rules, end = after.outcome();
  if (after.isCheckmate()) return `There's a checkmate! Look at your ${piece}.`;
  if (end && end.winner === pos.turn) return `You can win right now! Look at your ${piece}.`;
  if (rules === 'antichess') return target || p && p.role === 'pawn' && squareFile(m.from) !== squareFile(m.to) ? `You have to take when you can. Look for a capture with your ${piece}.`
    : `You win by losing all your pieces. Think about a move with your ${piece}.`;
  if (target && target.color !== pos.turn && p && !(p.role === 'king' && target.role === 'rook')) return `You can win material — look for a capture with your ${piece}.`;
  if (after.isCheck()) return `Look for a check with your ${piece}.`;
  if (p && p.role === 'king' && !target) {
    const far = sq => Math.max(Math.abs(squareFile(sq) - 3.5), Math.abs(squareRank(sq) - 3.5));
    if (rules === 'racingkings' && squareRank(m.to) > squareRank(m.from)) return 'It is a race: bring your king closer to the 8th rank.';
    if (rules === 'kingofthehill' && far(m.to) < far(m.from)) return 'Bring your king closer to the centre.';
  }
  const hang = hangingMap(pos, pos.turn);
  if (hang.size) {
    let worst = null; for (const [sq, h] of hang) if (!worst || h.gain > worst.gain) worst = { sq, gain: h.gain };
    const wp = pos.board.get(worst.sq);
    if (worst.sq === m.from) return `Your ${ROLE_WORD[wp.role]} on ${makeSquare(worst.sq)} is under attack — find it a safe square.`;
    return `Your ${ROLE_WORD[wp.role]} on ${makeSquare(worst.sq)} is under attack. The best answer uses your ${piece}.`;
  }
  if (p && p.role === 'pawn' && (m.to >> 3 === 7 || m.to >> 3 === 0)) return 'A pawn can promote!';
  if (p && p.role === 'king' && target && target.role === 'rook' && target.color === pos.turn) return 'Think about your king\'s safety — can you castle?';
  return `Improve your position: think about a good square for your ${piece}.`;
}
function showCoach() {
  const el = $('coach');
  if (!el) return;
  if (coachBusy || coachPending) return; // the coach's own warning is showing
  if (!hintMove || hintMove === 'pending' || hintStage === 0) {
    const rated = coachGame() ? null : lastRating(), its = coachGame() ? null : lastRating(opposite(state.player));
    el.hidden = !rated && !its;
    if (!el.hidden) el.innerHTML = '🎓 ' + [
      rated && `<span class="ct-rate">${ratingHtml('You', rated)}</span>${rated.best && BAD_CLASSES.includes(rated.cls) ? ` <span class="muted">Better was <b>${escHtml(rated.best)}</b>.</span>` : ''}`,
      its && `<span class="ct-rate">${ratingHtml('Opponent', its)}</span>`].filter(Boolean).join(' &nbsp; ');
    return;
  }
  el.hidden = false;
  if (hintStage === 1) el.textContent = '💡 ' + coachIdea(hintMove) + ' Tap “Show move” to see the answer.';
  else { const m = parseUci(hintMove); el.textContent = '💡 Best move: ' + (m ? sanOf(derived.pos, normalizeMove(derived.pos, m)) : hintMove); }
}
async function hint() {
  if (!myTurn() || state.find || coachBusy) return;
  if (hintMove && hintMove !== 'pending' && hintStage === 1) { hintStage = 2; render(); return; }
  if (!human()) { state.hintsUsed = (state.hintsUsed || 0) + 1; save(); }
  setTimeout(() => { if (!$('coach').hidden && innerHeight > 480) $('coach').scrollIntoView({ block: 'nearest', behavior: glide() }); }, 400); // on a small phone it is below the screen
  if (inPractice()) {
    const san = [...derived.book.children.values()][0].san;
    const m = parseSan(derived.pos, san);
    if (m) { hintMove = makeUci(m); hintStage = 1; render(); }
    return;
  }
  if (derived.open && derived.open.now === 'in') { hintMove = makeUci(parseSan(derived.pos, derived.open.moves[0].san)); hintStage = 1; render(); return; }
  if (analysis && analysis.forPly === state.moves.length && analysis.best) { hintMove = analysis.best; hintStage = 1; render(); return; }
  hintMove = 'pending'; render();
  stopEngines();
  await runAnalysis();
  hintMove = analysis && analysis.forPly === state.moves.length ? analysis.best : null;
  hintStage = hintMove ? 1 : 0;
  render();
}

// g.date: when it was played, as a time or as a PGN date ('1992.??.??'). Left out: now.
function pgnFor(g) {
  const d = new Date(typeof g.date === 'number' ? g.date : Date.now());
  const date = typeof g.date === 'string' ? g.date : `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  const sf = `Stockfish (${DIFFICULTY[g.preset] ? DIFFICULTY[g.preset].label : 'Stockfish'})`;
  const res = resultString(g.outcome);
  const headers = [
    ['Event', g.event || (g.names ? 'Casual game' : 'Casual Game vs Stockfish')], ['Site', 'CheckBlitz'], ['Date', date], ['Round', '?'],
    ['White', g.names ? g.names.white : g.player === 'white' ? g.you : sf], ['Black', g.names ? g.names.black : g.player === 'black' ? g.you : sf],
    ['Result', res],
  ];
  const tcDef = TIME_CONTROLS[g.tc], own = /^(\d+(?:\.\d+)?)\+(\d+)$/.exec(g.tc || ''); // own: a saved custom clock, such as 7.5+4
  if (tcDef && tcDef.base) headers.push(['TimeControl', `${tcDef.base}+${tcDef.inc}`]);
  else if (own && +own[1]) headers.push(['TimeControl', `${Math.round(own[1] * 60)}+${own[2]}`]);
  if (g.outcome && g.outcome.termination) headers.push(['Termination', g.outcome.termination]);
  if (g.variant === 'chess960') headers.push(['Variant', 'Chess960']);
  else if (VARIANTS[g.variant].pgn) headers.push(['Variant', VARIANTS[g.variant].pgn]);
  // Odds games, set-up positions and shuffled starts can't be replayed without their start position.
  if (g.variant === 'chess960' || g.startFen !== rulesStartFen(g.variant)) headers.push(['SetUp', '1'], ['FEN', g.startFen]);
  if (g.opening) headers.push(['Opening', g.opening]);
  let body = '';
  g.history.forEach((h, i) => {
    if (h.color === 'white') body += `${h.moveNumber}. `;
    else if (i === 0) body += `${h.moveNumber}... `;
    body += h.san + ' ';
  });
  return headers.map(([k, v]) => `[${k} "${String(v).replace(/["\\]/g, '\\$&')}"]`).join('\n') + '\n\n' + (body + res).trim() + '\n';
}
function pgnText() {
  if (exploring()) {
    const ex = state.explore;
    const lr = replay(state.startFen, ex.line, VARIANTS[state.variant].rules);
    const whole = exploreSplit() === ex.line.length && ex.line.length === ex.game.length;
    const outcome = whole && ex.result ? { winner: ex.result === '1-0' ? 'white' : ex.result === '0-1' ? 'black' : null } : null;
    return pgnFor({ variant: state.variant, startFen: state.startFen, player: 'white', preset: null, tc: 'none', outcome, history: lr.history,
      opening: null, names: ex.names, event: ex.event || 'Explorer', date: ex.date || NO_DATE });
  }
  const op = openingById(state.opening);
  return pgnFor({ variant: state.variant, startFen: state.startFen, player: state.player, preset: state.preset, tc: state.tc,
    outcome: derived.outcome, history: derived.history, opening: op && playedIt() ? op.name : null, you: me ? me.username : 'You',
    names: human() ? { white: 'White', black: 'Black' } : null });
}

async function copyPgn() {
  const text = review ? review.pgn : pgnText();
  try { await navigator.clipboard.writeText(text); flash('PGN copied.'); }
  catch (e) {
    const ta = $('pgn-box'); ta.hidden = false; ta.value = text; ta.select();
    flash('Select and copy the PGN below.');
  }
}

// A game counts for your CheckBlitz rating when it's a fair game against a Stockfish level.
function ratedGame() {
  return !human() && !state.fix && !state.find && !pastOn() && !state.opening && (!state.odds || state.odds === 'none') && !state.takebacks && !state.hintsUsed && !state.coached && !state.evalUsed &&
    (state.preset === 'max' || !!DIFFICULTY[state.preset]) &&
    ((state.variant === 'standard' && state.startFen === STANDARD_FEN) || state.variant === 'chess960');
}
// Fair games in any variant count for that variant's own rating.
function variantRatedGame() {
  return !human() && !state.fix && !state.find && !pastOn() && !state.opening && (!state.odds || state.odds === 'none') && !state.takebacks && !state.hintsUsed && !state.coached && !state.evalUsed &&
    (state.preset === 'max' || !!DIFFICULTY[state.preset]) &&
    (state.variant !== 'standard' || state.startFen === STANDARD_FEN); // not from a set-up position
}
function unratedReason() {
  if (human() || review) return null;
  if (state.fix) return 'fixing a lost game';
  if (state.find) return 'finding your Elo';
  if (pastOn()) return 'playing your past self';
  if (state.opening) return 'opening practice';
  if (state.odds && state.odds !== 'none') return 'odds game';
  if (state.variant === 'standard' && state.startFen !== STANDARD_FEN) return 'custom position';
  if (state.takebacks) return 'take-back used';
  if (state.hintsUsed) return 'hint used';
  if (state.coached) return state.bot === 'coach' ? 'practice game with your coach' : 'coach mode';
  if (state.evalUsed) return 'evaluation shown';
  return null;
}
let myProgress = null;
async function loadProgress() {
  try {
    const r = await fetch('/api/progress?tz=' + new Date().getTimezoneOffset(), { credentials: 'same-origin' });
    if (!r.ok) return;
    const prev = myProgress; myProgress = await r.json();
    const el = $('ub-streak');
    el.hidden = false;
    el.textContent = `🔥 ${myProgress.streak}`;
    el.classList.toggle('cold', !myProgress.todayDone);
    const g = myProgress.goals.filter(x => x.done).length;
    el.title = `${myProgress.streak}-day streak${myProgress.todayDone ? '' : ' — play today to keep it going'} · Daily goals ${g}/${myProgress.goals.length}`;
    if (prev) {
      const was = new Set(prev.goals.filter(x => x.done).map(x => x.id)), now = myProgress.goals.filter(x => x.done && !was.has(x.id));
      const newBadges = myProgress.badges.filter(b => b.earned && !prev.badges.find(o => o.id === b.id && o.earned));
      if (newBadges.length) tell(3000, `${newBadges[0].icon} Badge earned: ${newBadges[0].name}!`);
      else if (now.length) tell(3000, `✅ Daily goal done: ${now[0].label}${g === myProgress.goals.length ? ' — all goals done today!' : ''}`);
    }
  } catch (e) {}
}
// Says so when the game that was just saved did one of today's quests (/quests), after the messages about rating and goals.
async function questNews() {
  try {
    const r = await fetch('/api/quests?tz=' + new Date().getTimezoneOffset(), { credentials: 'same-origin' });
    if (r.ok && ((await r.json()).fresh || []).length) { tell(6000, '🧰 Quest done! <a href="/quests">See your quests</a>', true, 5000); return true; }
  } catch (e) {}
  return false;
}
// The same when the game brought a new stamp for the Chess passport (/passport). wait: until the other messages are gone.
async function stampNews(gameId, wait) {
  try {
    const r = await fetch('/api/passport', { credentials: 'same-origin' }), { stamps } = r.ok ? await r.json() : {};
    const s = stamps && STAMPS.find(x => stamps[x.id] && stamps[x.id].game === gameId);
    if (s) tell(wait, `🎉 New stamp in your passport: ${s.name}! <a href="/passport?new=${s.id}">See your passport</a>`, true, 6000);
  } catch (e) {}
}
let myRating = null;
async function loadMyRating() {
  try { const r = await fetch('/api/rating', { credentials: 'same-origin' }); if (r.ok) { myRating = await r.json(); renderMyRating(); render(); } } catch (e) {}
}
function renderMyRating() {
  const el = $('ub-rating'); if (!el || !myRating) return;
  el.hidden = false;
  el.textContent = myRating.games ? `${myRating.rating}${myRating.provisional ? '?' : ''}` : 'No rating yet';
  el.title = myRating.games ? `Your CheckBlitz rating vs the bots (${myRating.games} rated game${myRating.games === 1 ? '' : 's'}${myRating.provisional ? ', provisional' : ''})` : 'Play a rated game against Stockfish to get a rating';
}
let autoReviewing = false;
// ---------------------------------------------------------------- counting brilliant moves in past games
// While you're not playing or reviewing (also when the tab or app is minimised or in the background), older saved games are reviewed quietly, one at a time, with the same
// checks as a normal review, and their brilliant and great moves are added to your totals.
let bgJob = null, bgTimer = null, bgDone = new Set();
const bgIdle = () => !!me && !review && !fixing && !thinking && !exploring() && (!!derived.outcome || state.moves.length === 0);
function cancelBackgroundReview() {
  if (!bgJob) return;
  bgJob = null;
  try { stopEngines(); } catch (e) {}
  scheduleBackgroundReview(30000);
}
function scheduleBackgroundReview(ms = 15000) { clearTimeout(bgTimer); bgTimer = setTimeout(runBackgroundReview, ms); }
async function runBackgroundReview() {
  if (bgJob || settings.countPast === false) return;
  if (!bgIdle()) { scheduleBackgroundReview(30000); return; }
  try {
    const [rl, gl] = await Promise.all([fetch('/api/reviewed', { credentials: 'same-origin' }).then(r => r.json()), fetch('/api/games', { credentials: 'same-origin' }).then(r => r.json())]);
    const reviewed = new Set(rl.full || rl.ids || []); // games whose move totals are already counted
    const todo = (gl.games || []).filter(g => !reviewed.has(g.id) && !bgDone.has(g.id) && VARIANTS[g.variant] && g.variant !== 'bughouse' && g.ply_count >= 2);
    // Then the games the coach still has to look at (/coach/ask), for a player who asks the coach.
    const coach = !todo.length && coachOn() ? await coachData().then(j => (j ? toCheck(j.games).filter(g => !g.check && !bgDone.has(g.id)) : [])).catch(() => []) : [];
    if (!todo.length && !coach.length) return; // everything is counted
    const pick = todo[0] || coach[0];
    bgDone.add(pick.id);
    const full = await fetch(`/api/games/${pick.id}`, { credentials: 'same-origin' }).then(r => r.json());
    const g = full.game;
    if (!g || !bgIdle()) { bgDone.delete(pick.id); scheduleBackgroundReview(30000); return; }
    bgJob = { id: g.id, gen: null, date: g.created_at, left: todo.length - 1, coach: !todo.length };
    const ending = g.termination ? { winner: g.result === 'draw' ? null : (g.result === 'win' ? g.player_color : opposite(g.player_color)), termination: g.termination } : null;
    await startReview({ variant: g.variant, startFen: g.start_fen, moves: g.moves, player: g.player_color, preset: g.preset, tc: g.time_control || 'none',
      opening: g.opening, outcome: ending, you: g.username, gameId: g.id, mine: true, notes: [], share: null, extra: parseExtra(g.extra) }, { headless: true });
  } catch (e) { bgJob = null; }
  if (bgJob) { bgJob = null; } // finished (or gave up on) this game
  scheduleBackgroundReview(4000);
}
const parseExtra = t => { try { return JSON.parse(t || '{}') || {}; } catch (e) { return {}; } };
// Adds my moves in a reviewed game to my totals, by label. When the game went on after a take-back from an ending that
// was saved, the moves before that are in the other saved game already. Brilliant moves from a set-up position are left
// out by the server (counted: false).
function countReview(R) {
  const from = (R.extra && R.extra.resumedAt) | 0;
  const mineOf = cls => R.history.filter((h, i) => i >= from && h.color === R.player && R.moves[i] && R.moves[i].cls === cls).length;
  const brilliant = mineOf('brilliant'), great = mineOf('great'), counts = Object.fromEntries(CLASS_ORDER.map(c => [c, mineOf(c)]));
  return fetch('/api/reviewed', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: R.gameId, brilliant, great, counts }) })
    .then(r => r.json()).then(j => ({ brilliant, j }));
}
function finishBackgroundReview(R) {
  const job = bgJob;
  checkForCoach(R);
  if (job && job.coach) { bgJob = null; return; } // its moves are counted already
  countReview(R).then(({ brilliant, j }) => {
      if (brilliant && j && j.totals && j.counted !== false && !review) {
        const when = job && job.date ? new Date(Number(job.date)).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : 'an older game';
        tell(0, `<span class="bril" title="Brilliant">!!</span> Found ${brilliant === 1 ? 'a brilliant move' : brilliant + ' brilliant moves'} in your game from ${escH(when)}${j.totals.locked ? '' : ` — ${j.totals.brilliant} in total`}!`, true);
      }
    }).catch(() => {});
  bgJob = null;
}
// What a review of the player's own finished game tells their coach (/coach/ask).
async function checkForCoach(R) {
  const x = R.extra || {};
  if (!coachOn() || !me || !R.gameId || !reviewIsMine(R) || R.variant !== 'standard' || R.startFen !== STANDARD_FEN || R.history.length < 10 || x.bf || x.fix) return;
  try { const game = { ...R, from: x.resumedAt | 0 }, m = mistakesIn(game); await keepCheck(R.gameId, { m, tb: await endgameMiss(game, askTable) }); } catch (e) { /* the coach's own page checks it later */ }
}
// After a review: count my moves by label and show a short summary.
function reviewSummary(rv, side = rv.player) {
  const mine = rv.history.map((h, i) => h.color === side && rv.moves[i] ? rv.moves[i].cls : null).filter(Boolean);
  const n = c => mine.filter(x => x === c).length;
  const plural = (c, k) => k === 1 ? c : c === 'inaccuracy' ? 'inaccuracies' : ['best', 'book', 'forced', 'speculative'].includes(c) ? c : c === 'miss' ? 'misses' : c + 's';
  const parts = CLASS_ORDER.map(c => [n(c), CLASSES[c].sym, c]).filter(([k]) => k);
  const sum = list => list.reduce((t, c) => t + n(c), 0);
  return { good: sum(GOOD_CLASSES), bad: sum(BAD_CLASSES), counts: Object.fromEntries(CLASS_ORDER.map(c => [c, n(c)])),
    text: parts.map(([k, i, l]) => `${i} ${k} ${plural(l, k)}`).join(' · '), acc: rv.acc && rv.acc[side] };
}
// Playing without an account: show the sign-up chip in the menu bar; games aren't saved.
function guestMode() {
  if (window.cbNoLogin) window.cbNoLogin();
}
const lastPlayer = () => { try { return localStorage.getItem('cb-owner') || ''; } catch (e) { return ''; } }; // see src/pwa-head.html
const openedBy = lastPlayer(); // whose page this was when it was opened, '' for a visitor
// The finished game on the board, as /api/games gets it.
function gameToSave(o) {
  const op = openingById(state.opening);
  return {
    key: state.saveKey, took: state.begun && state.begunBy && state.begunBy === (me ? String(me.id) : lastPlayer()) ? Math.max(0, Date.now() - state.begun) : undefined, variant: state.variant, pos_id: state.variant === 'chess960' ? state.posId : null, start_fen: state.startFen,
    moves: state.moves, player_color: state.player, preset: state.preset, variety: state.variety,
    result: !o.winner ? 'draw' : o.winner === state.player ? 'win' : 'loss', termination: o.termination,
    time_control: state.tc === 'none' ? null : tcName(state.tc), opening: op && playedIt() ? op.name : null, pgn: pgnText(),
    extra: JSON.stringify({ bot: currentBot() ? state.bot : undefined, coachName: state.bot === 'coach' && myCoach ? myCoach.name : undefined, rated: ratedGame(), vrated: variantRatedGame(), odds: state.odds || 'none', takebacks: state.takebacks || 0, resumedAt: state.resumedAt || undefined, hints: state.hintsUsed || 0, coach: !!state.coached, evalShown: !!state.evalUsed, ladder: Number.isInteger(state.ladder) ? state.ladder : undefined, story: STORY[state.story] ? state.story : undefined, legend: legendOn() || undefined, past: pastOn() || undefined, find: state.find ? state.find.rec : undefined, bf: state.bf ? state.bf.level : undefined, fix: state.fix ? true : undefined }),
  };
}
let endedHere = null; // a game that ended on this page while it couldn't tell who is playing. Whoever turns out to be logged in played it.
async function saveGameToServer() {
  const o = derived.outcome, won = o.winner === state.player, no = gameNo, end = endNo, here = () => gameNo === no && endNo === end;
  // The same for the same game: when it is open in two tabs, both save it, and the server keeps it once.
  if (!state.saveKey) { state.saveKey = saveKeyFor(state.gid, state.takebacks || 0, state.moves.join(' ')); save(); }
  const key = state.saveKey, ladder = !!ladderCleanWin();
  // Not saved: say so and offer another try. The game is kept (unsaved.js) and tried again when the page opens.
  const failed = why => {
    sending.delete(key);
    if (gameNo === no && !derived.outcome && won) { // taken back meanwhile: the next ending is saved
      dropGame(key); state.saved = state.saveFailed = false; state.endedAs = null; state.resumedAt = 0; save();
      flash(`Your last game was not saved. ${why}`, true, 6000); return;
    }
    if (!here()) { flash(`Your last game is not saved yet. ${why}`, true, 6000); return; }
    state.saveFailed = true; save(); render();
    if (!navigator.onLine) { flash('No internet: this game is kept on this device and saved when you’re back online.', false, 6000); return; }
    flash(`This game is not saved yet. ${why} <button id="save-again" style="margin-left:6px">Try again</button>`, true, 20000);
    $('save-again').onclick = () => { $('flash').hidden = true; if (here() && derived.outcome) saveGameToServer(); };
  };
  // Read now: by the time we know who is playing, another game may be on the board.
  const gameNow = () => gameToSave(o);
  let body = gameNow();
  sending.add(key);
  if (me || meUnknown) keepGame({ key, ladder, data: JSON.stringify(body) });
  if (meUnknown) endedHere = key;
  if (meUnknown) {
    const again = state.saveFailed;
    await setupUserBar(); // this also saves a game that could not be saved before
    if (meUnknown) { failed('Check your internet connection.'); return; }
    if (me && again) return;
    if (here() && derived.outcome) body = gameNow(); // now with the player's name
  }
  // This page was opened by a visitor, and someone has logged in meanwhile in another tab: a visitor's game like any other.
  if (!me && lastPlayer() && !openedBy) {
    keepGame({ key, ladder, data: JSON.stringify(body), who: '' }); sending.delete(key);
    await setupUserBar(); // finds out who it is, and sends the game or asks whether it is theirs
    if (me) return;
  }
  // The same tab may also have been without a login for a while, and have it back by now.
  if (!me && lastPlayer() && openedBy) {
    const again = state.saveFailed;
    await setupUserBar();
    if (me && again) return; // done there
    if (me && here() && derived.outcome) body = gameNow();
  }
  // Their login ran out (after 30 days): the browser still knows whose it is, so the game waits for them. Logging out clears that.
  if (!me && lastPlayer()) {
    keepGame({ key, ladder, data: JSON.stringify(body), who: lastPlayer() });
    if (state.find) { sending.delete(key); return; }
    failed(`You are logged out: <a href="/login?login=1&next=${encodeURIComponent(location.pathname + location.search)}">log in</a> and it will be saved.`); return;
  }
  if (!me) { keepGame({ key, ladder, data: JSON.stringify(body) }); sending.delete(key); countUse('guest-game'); if (state.find) return; if (state.school) render(); flash('Nice game! <a href="/login?signup=1&next=/board">Make a free account</a> or <a href="/login?login=1&next=/board">log in</a> to save it.', true, 10000); $('flash').classList.add('up'); return; }
  try {
    keepGame({ key, data: JSON.stringify(body), who: String(me.id) });
    const data = JSON.stringify(gameBody(key, JSON.stringify(body)));
    const r = await fetch('/api/games', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: data, keepalive: data.length < 60000 }); // keepalive: also when the page is closed right after the last move (browsers allow it up to 64 KB)
    if (r.ok) {
      const j = await r.json().catch(() => ({}));
      sending.delete(key);
      if (j.id && ladder) keepGame({ key, win: j.id }); else dropGame(key);
      if (here()) { state.savedId = j.id || null; state.saveFailed = false; save(); }
      if (j.id && ladder) ladderReport(key, j.id, here);
      if (here() && (state.school || STORY[state.story])) render();
      if (j.id && settings.autoReview !== false && !state.find && derived.outcome && !review && !STORY[state.story]) setTimeout(() => { if (!review && !fixing && state.savedId === j.id && derived.outcome === o) { // not if the last move was taken back
         autoReviewing = true; $('review-btn').click(); } }, 1600);
      if (j.variantRating && j.variantRating.locked) flash(`Game saved. The ${VARIANTS[j.variantRating.variant] ? VARIANTS[j.variantRating.variant].label : j.variantRating.variant} rating is part of <a href="/pro">Pro</a>.`, true);
      else if (j.variantRating && !['standard', 'chess960'].includes(j.variantRating.variant)) {
        const v = j.variantRating, d = v.after - v.before;
        flash(`${VARIANTS[v.variant] ? VARIANTS[v.variant].label : v.variant} rating ${v.before} → ${v.after}${v.provisional ? '?' : ''} (${d >= 0 ? '+' : ''}${d})`);
      } else if (j.rating) {
        const d = j.rating.after - j.rating.before;
        flash(`Rating ${j.rating.before} → ${j.rating.after}${j.rating.provisional ? '?' : ''} (${d >= 0 ? '+' : ''}${d})`);
        myRating = Object.assign(myRating || {}, { rating: j.rating.after, games: j.rating.games, provisional: j.rating.provisional });
        renderMyRating();
      } else if (!state.find) flash('Game saved to your stats.');
      loadProgress();
      const mayStamp = j.id && body.result === 'win' && body.variant === 'standard';
      questNews().then(quest => { if (mayStamp) stampNews(j.id, quest ? 11500 : 6000); });
    } else failed(r.status === 401 ? `You are logged out: <a href="/login?login=1&next=${encodeURIComponent(location.pathname + location.search)}">log in</a> and it will be saved.` : r.status === 429 ? 'You’ve saved a lot of games today. Please try again tomorrow.' : 'Something went wrong on the server.');
  } catch (e) { failed('Check your internet connection.'); }
}

// Games that couldn't be saved before, from this page or an earlier one.
async function sendKept() {
  await findUnsaved();
  const done = await sendUnsaved(me);
  if (!playing()) askVisitorGames(me, saved => { if (saved.length) keptSaved(saved, false); });
  if (done.length) keptSaved(done, true);
}
// A finished game on the board that says nothing about being saved: the answer was lost, or it was played before logging in and
// the browser didn't keep it for that yet (until 28 December 2026). The server knows. Looked up once.
async function findUnsaved() {
  if (human() || state.fix || !derived.outcome || !state.saved || state.savedId !== null || state.saveFailed || state.endedAs || !state.saveKey || !state.moves.length || sending.has(state.saveKey) || ofVisitor(state.saveKey)) return;
  const key = state.saveKey, data = JSON.stringify(gameToSave(derived.outcome));
  if (isWaiting(key)) return; // it is known whose it is, and it is sent when it can be
  try {
    const r = await fetch('/api/games?key=' + key, { credentials: 'same-origin' }); if (!r.ok) return;
    const { id } = await r.json();
    if (!id && !isWaiting(key) && !isDone(key)) keepGame({ key, data, who: '', found: true });
    if (state.saveKey === key) { state.savedId = id || 0; save(); render(); }
  } catch (e) {} // no internet: next time
}
function keptSaved(done, say) {
  const mine = done.find(g => g.key === state.saveKey);
  if (mine && derived.outcome) {
    state.savedId = mine.id; state.saveFailed = false; save();
    if (ladderCleanWin() && !mine.refused) ladderClimbed(state.ladder);
  }
  if (say) flash(done.length === 1 ? 'Your unsaved game is saved now.' : 'Your unsaved games are saved now.');
  loadMyRating(); loadProgress(); render();
}

// Good news about a game that is over (a badge, a quest, a stamp) and about older games. If the next game has begun by then,
// it waits until that one is over too. Before the first move of a game that was started here, it has begun as well.
const playing = () => !!derived && !derived.outcome && !review && !exploring() && (state.moves.length > 0 || gameNo > 0);
// It is kept for this tab, so that it isn't lost when the page is left before that.
const NEWS = 'cb-board-news';
let news = [], newsTimer = null, newsShown = null; // { at: not before, message: for flash() }
const keepNews = () => { try { if (me && news.length) sessionStorage.setItem(NEWS, JSON.stringify({ who: me.id, news })); else sessionStorage.removeItem(NEWS); } catch (e) {} };
function tell(wait, ...message) { news.push({ at: Date.now() + wait, message }); keepNews(); nextNews(); }
function loadNews() {
  let kept = null; try { kept = JSON.parse(sessionStorage.getItem(NEWS)); } catch (e) {}
  if (kept && me && kept.who === me.id && !news.length) { news = kept.news; nextNews(); }
}
function nextNews() {
  clearTimeout(newsTimer);
  const next = playing() || !$('flash').hidden ? -1 : news.findIndex(n => n.at <= Date.now());
  if (next >= 0) { const [n] = news.splice(next, 1); keepNews(); flash(...n.message); newsShown = n; }
  if (news.length) newsTimer = setTimeout(nextNews, 500);
}
let flashTimer = null;
function flash(msg, html = false, ms = 2800) {
  const el = $('flash'); newsShown = null; el.classList.remove('up'); if (html) el.innerHTML = msg; else el.textContent = msg; el.hidden = false;
  clearTimeout(flashTimer); flashTimer = setTimeout(() => { el.hidden = true; }, ms);
}

// ---------------------------------------------------------------- explorer (import a PGN and explore it)
let pgnChoices = [];
const NO_DATE = '????.??.??', yearDate = y => (y ? NO_DATE.replace('????', y) : NO_DATE);
const cleanComment = c => c.replace(/\[%[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
const hasSideLines = node => { for (let n = node; n.children.length; n = n.children[0]) if (n.children.length > 1) return true; return false; };
// PGN text -> [{ variant, startFen, moves, notes, names, event, result, error? }]
function gamesFromPgn(text) {
  const out = [];
  for (const game of parsePgn(pgnLetters(text))) {
    const h = game.headers;
    const names = { white: h.get('White') && h.get('White') !== '?' ? h.get('White') : 'White', black: h.get('Black') && h.get('Black') !== '?' ? h.get('Black') : 'Black' };
    const date = (h.get('UTCDate') || h.get('Date') || '').replace(/\?/g, '').replace(/\.+$/, '');
    const event = [h.get('Event') && h.get('Event') !== '?' ? h.get('Event') : '', (h.get('Event') || '').includes(date.slice(0, 4)) ? '' : date.slice(0, 4)].filter(Boolean).join(' ');
    const result = ['1-0', '0-1', '1/2-1/2'].includes(h.get('Result')) ? h.get('Result') : null;
    const start = startingPosition(h);
    if (start.isErr) { out.push({ names, event, error: 'this variant or starting position is not supported' }); continue; }
    const pos = start.value;
    if (pos.rules === 'chess' && tooManyPieces(pos.board)) { out.push({ names, event, error: 'its starting position has too many pieces' }); continue; }
    const vh = (h.get('Variant') || '').toLowerCase();
    let variant = pos.rules === 'chess' ? (vh.includes('960') || vh.includes('fischer') ? 'chess960' : 'standard')
      : Object.keys(VARIANTS).find(k => VARIANTS[k].rules === pos.rules);
    if (!variant) { out.push({ names, event, error: 'this variant is not supported' }); continue; }
    const startFen = makeFen(pos.toSetup());
    // The header has no "960" (other sites would not know the variant), but the shuffled back row shows it.
    const rows = startFen.split(' ')[0].split('/'), shuffled = /^[rnbqk]{8}$/.test(rows[0]) && rows[7].toLowerCase() === rows[0] && rows[0] !== 'rnbqkbnr';
    if (shuffled && VARIANTS[variant + '960']) variant += '960';
    const moves = [], notes = [];
    const pre = (game.comments || []).map(cleanComment).filter(Boolean).join(' ');
    let bad = null;
    for (const node of game.moves.mainline()) {
      const m = parseSan(pos, node.san);
      if (!m) { bad = node.san; break; }
      moves.push(makeUci(m));
      notes.push((node.comments || []).map(cleanComment).filter(Boolean).join(' '));
      pos.play(m);
    }
    if (!moves.length && !h.get('FEN')) { out.push({ names, event, error: bad ? `“${bad}” is not a legal move` : 'no moves found' }); continue; }
    const day = h.get('UTCDate') || h.get('Date');
    out.push({ variant, startFen, moves, notes, intro: pre, names, event, date: /^[\d?]{4}\.[\d?]{2}\.[\d?]{2}$/.test(day || '') ? day : yearDate(parseInt(day, 10)), result, warning: bad ? `stopped at an illegal move (${bad})` : null, sideLines: hasSideLines(game.moves) });
  }
  return out;
}
function openExplorer(g) {
  // A game with a clock can't be kept for later: its time goes on running.
  if (!exploring() && state.moves.length && !derived.outcome && clockOn() && !confirm('Your game with a clock can’t wait, so opening this ends it and it won’t be saved. Open it?')) { ensureEngine(); closeExplorerDialog(); return; }
  if (!exploring() && state.moves.length && !derived.outcome) keepForLater(); // a game that isn't over yet: offered again next to the board
  if (review) exitReview(true);
  stopEngines(); thinking = false;
  Object.assign(state, {
    gid: newSaveKey(), variant: g.variant, posId: g.variant === 'chess960' ? -1 : 518, startFen: g.startFen, moves: [], player: 'white', flipped: false,
    tc: 'none', clock: null, flag: null, resigned: null, opening: null, bookMistakes: 0, saved: true, savedId: null, saveKey: null, saveFailed: false, endedAs: null, resumedAt: 0, mode: 'explore', customOpening: null,
    bf: null, odds: 'none', bot: null, ladder: null, school: false, story: null, legend: null, past: null, find: null, fix: null,
    explore: { names: g.names, event: g.event || '', date: g.date || null, result: g.result || null, game: g.moves.slice(), notes: (g.notes || []).slice(), intro: g.intro || '', line: g.moves.slice(), idx: 0 },
  });
  gameNo++; coachPending = null; $('coach').hidden = true;
  fillBots($('bot').value); syncNew(); // the game that was on is gone, and with it the choice to play the same boss again
  analysis = null; hintMove = null; clearSelection();
  recompute(); save(); offerOther();
  closeExplorerDialog();
  render();
  ensureEngine(g.variant);
  kick();
  window.scrollTo({ top: 0, behavior: glide() });
}
function exploreGo(i) {
  if (!exploring() || review) return;
  const ex = state.explore;
  const n = Math.max(0, Math.min(ex.line.length, i));
  if (n === ex.idx) return;
  stopEngines(); thinking = false;
  ex.idx = n;
  state.moves = ex.line.slice(0, n);
  analysis = null; hintMove = null; clearSelection();
  recompute(); save(); render();
  kick();
}
// How far the current line follows the imported game.
function exploreSplit() {
  const ex = state.explore;
  let k = 0;
  while (k < ex.line.length && k < ex.game.length && ex.line[k] === ex.game[k]) k++;
  return k;
}
function exploreBackToGame() {
  if (!exploring()) return;
  const ex = state.explore;
  const k = exploreSplit();
  ex.line = ex.game.slice();
  ex.idx = -1; // force exploreGo to refresh
  exploreGo(Math.min(k, ex.game.length));
}
function closeExplorer() {
  if (!exploring()) return;
  if (review) exitReview(true);
  startGame(state.variant === 'chess960' || state.variant === 'standard' ? 'standard' : state.variant, 518, 'white', { mode: 'engine' });
}
let exFrom = null; // where the keyboard was before the import window opened
function showExplorerDialog() {
  exFrom = document.activeElement;
  $('ex-dialog').hidden = false;
  $('ex-games').hidden = true; $('ex-msg').textContent = '';
  $('ex-text').focus();
}
function closeExplorerDialog() {
  const d = document.getElementById('ex-dialog'); if (!d || d.hidden) return;
  d.hidden = true;
  if (exFrom && exFrom.isConnected) exFrom.focus({ preventScroll: true });
}
// The keyboard stays in the import window while it is open, and Escape closes it.
function explorerKeys(e) {
  if (e.key === 'Escape') { e.preventDefault(); closeExplorerDialog(); return; }
  if (e.key !== 'Tab') return;
  const stops = [...$('ex-dialog').querySelectorAll('textarea, input, button')].filter(x => x.getClientRects().length), last = stops[stops.length - 1];
  if (!stops.includes(document.activeElement)) { e.preventDefault(); stops[0].focus(); }
  else if (e.shiftKey && document.activeElement === stops[0]) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); stops[0].focus(); }
}
function loadPgnText(text) {
  const msg = $('ex-msg');
  let list;
  try { list = gamesFromPgn(text || ''); } catch (e) { list = []; }
  const ok = list.filter(g => !g.error && g.moves.length + 0 >= 0 && (g.moves.length || g.startFen));
  if (!list.length) { msg.textContent = 'No games found. Paste a PGN (it starts with tags like [White "..."] or with moves like 1. e4 e5).'; return; }
  if (!ok.length) { msg.textContent = 'Could not open this PGN: ' + list[0].error + '. Paste moves like 1. e4 e5 2. Nf3, or a full PGN with tags.'; return; }
  const open = g => { openExplorer(g); if (g.warning) flash('Note: the PGN ' + g.warning + '.'); else if (g.sideLines) flash('The side lines in this PGN are left out. Only the moves of the game are shown.', false, 5000); };
  if (ok.length === 1) { open(ok[0]); return; }
  pgnChoices = ok;
  msg.textContent = `${ok.length} games in this PGN${list.length > ok.length ? ` (${list.length - ok.length} skipped)` : ''} — pick one:`;
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const PART = 500, rows = from => ok.slice(from, from + PART).map((g, k) => [g, from + k]).map(([g, i]) =>
    `<button class="exg" data-i="${i}"><b>${esc(g.names.white)} – ${esc(g.names.black)}</b><span>${esc([g.event, g.result ? g.result.replace('1/2-1/2', '½-½') : '', Math.ceil(g.moves.length / 2) + ' moves', g.variant !== 'standard' ? VARIANTS[g.variant].label : ''].filter(Boolean).join(' · '))}</span></button>`).join('') + (ok.length > from + PART ? `<button class="exg" data-more="${from + PART}"><b>Show more games</b><span>${ok.length - from - PART} more</span></button>` : '');
  $('ex-games').innerHTML = rows(0);
  $('ex-games').hidden = false;
  $('ex-games').onclick = e => {
    const b = e.target.closest('.exg'); if (!b) return;
    if (b.dataset.i) { open(pgnChoices[+b.dataset.i]); return; }
    const at = $('ex-games').children.length - 1; b.remove(); $('ex-games').insertAdjacentHTML('beforeend', rows(+b.dataset.more)); $('ex-games').children[at].focus({ preventScroll: true });
  };
}
async function exploreDbGame(id) {
  try {
    const r = await fetch('/api/db/games/' + encodeURIComponent(id), { credentials: 'same-origin' });
    if (!r.ok) { flash('Could not open that game.'); ensureEngine(); return; }
    const g = (await r.json()).game;
    const pos = positionFromFen(STANDARD_FEN, 'chess');
    const ucis = [];
    for (const san of g.moves.split(' ')) { const m = parseSan(pos, san); if (!m) break; ucis.push(makeUci(m)); pos.play(m); }
    history.replaceState(null, '', '/board');
    openExplorer({ variant: 'standard', startFen: STANDARD_FEN, moves: ucis, notes: [], names: { white: (g.white || 'White') + (g.white_elo ? ` (${g.white_elo})` : ''), black: (g.black || 'Black') + (g.black_elo ? ` (${g.black_elo})` : '') },
      event: [g.event, g.year].filter(Boolean).join(' '), date: yearDate(g.year), result: ['1-0', '0-1', '1/2-1/2'].includes(g.result) ? g.result : null });
  } catch (e) { flash('Could not open that game.'); }
}

async function exploreLichessGame(id, db) {
  history.replaceState(null, '', '/board');
  try {
    const r = await fetch(`/api/db/lichess-pgn?db=${db === 'lichess' ? 'lichess' : 'masters'}&id=${encodeURIComponent(id)}`, { credentials: 'same-origin' });
    if (!r.ok) { const j = await r.json().catch(() => ({})); flash(j.error || 'Could not open that game.'); ensureEngine(); return; }
    const list = gamesFromPgn(await r.text()).filter(g => !g.error);
    if (!list.length) { flash('Could not read that game.'); ensureEngine(); return; }
    openExplorer(list[0]);
  } catch (e) { flash('Could not open that game.'); ensureEngine(); }
}

// Evaluation bar beside the board while reviewing (filled in as the review analyses each position).
function renderReviewBar() {
  const bar = $('rv-evbar');
  const rv = review;
  bar.hidden = !rv;
  if (!rv) return;
  const pos = rv.positions[rv.idx];
  const r = rv.results[rv.idx];
  bar.classList.toggle('flip', !!rv.flipped);
  bar.classList.toggle('pending', !r);
  let white = 50, label = '…';
  if (r) {
    white = pos.turn === 'white' ? r.w : 100 - r.w;
    if (r.end) label = r.end === 'white' ? '1-0' : r.end === 'black' ? '0-1' : '½';
    else if (r.sc) {
      const v = r.sc.value * (pos.turn === 'white' ? 1 : -1);
      label = r.sc.type === 'mate' ? 'M' + Math.abs(v) : (Math.abs(v) / 100).toFixed(1);
    }
  }
  bar.querySelector('i').style.height = white + '%';
  bar.classList.toggle('blackfav', white < 50);
  bar.querySelector('span').textContent = label;
  bar.title = r ? `White's winning chances: ${Math.round(white)}%` : 'Analysing…';
}

// ---------------------------------------------------------------- game review
// g: { variant, startFen, moves, player, preset, tc, opening, outcome?, you? }
// A plain-English explanation of why a move got its label.
const ROLE_NAME = { pawn: 'pawn', knight: 'knight', bishop: 'bishop', rook: 'rook', queen: 'queen', king: 'king' };
const withArticle = w => (/^[aeiou]/.test(w) ? 'an ' : 'a ') + w;
const pointsWord = n => n + (n === 1 ? ' point' : ' points');
// Where a game is won in another way than by checkmate, the engine's "mate" is a win.
const winWords = (pos, text) => (!text || ['chess', 'crazyhouse'].includes(pos.rules) ? text : text.replace(/forced (check)?mate/g, 'forced win').replace(/(forces?|leads to) (check)?mate/g, '$1 a win').replace(/which (is|was) checkmate/g, 'which $1 the end of the game'));
const explainMove = q => winWords(q.positions[q.i], moveWords(q));
function moveWords({ i, h, a, b, cls, bestSan, mateChance, forcesMate, target, captured, lineSac, positions }) {
  const before = positions[i], after = positions[i + 1];
  const side = h.color === 'white' ? 'White' : 'Black', opp = h.color === 'white' ? 'Black' : 'White';
  const wB = Math.round(a.w), wA = Math.round(100 - b.w);
  let reply = null, replyTo = null;
  if (b.pv && b.pv[0]) { const m = engineMove(after, b.pv[0]); if (m) { reply = sanOf(after, m); replyTo = m.to; } }
  const mateN = b.sc && b.sc.type === 'mate' ? Math.abs(b.sc.value) : null;
  const chances = `${side}'s winning chances went from ${wB}% to ${wA}%.`;
  switch (cls) {
    case 'book': return 'A known opening move — it is in the opening book.';
    case 'forced': return 'Forced — it was the only legal move in this position.';
    case 'brilliant': {
      let t = '';
      if (target) {
        const pc = after.board.get(target.sq);
        const sqName = makeSquare(target.sq), piece = pc ? ROLE_NAME[pc.role] : 'piece';
        const moved = target.sq === engineMove(before, h.uci).to;
        const takers = [];
        for (const from of after.board[opposite(h.color)]) {
          const x = after.board.get(from);
          if (x.role !== 'king' && attacks(x, from, after.board.occupied).has(target.sq)) takers.push([pieceValue(x.role), `the ${ROLE_NAME[x.role]} on ${makeSquare(from)}`]);
        }
        takers.sort((x, y) => x[0] - y[0]);
        const names = takers.map(x => x[1]);
        const by = names.length ? names.length === 1 ? names[0] : names.slice(0, -1).join(', ') + ' or ' + names[names.length - 1] : `${opp}`;
        t = moved ? `${side} puts the ${piece} on ${sqName}, where it can be taken by ${by}`
                  : `${side} leaves the ${piece} on ${sqName} hanging — it can be taken by ${by}`;
        t += captured ? ` (it only captured ${pointsWord(captured)} on the way).` : '.';
        if (reply && replyTo === target.sq) t += ` Stockfish's best reply is to take it, ${reply}, but ${side} gets more back than was given.`;
        else if (reply) t += ` Taking it is bad for ${opp} — Stockfish's best reply is ${reply} instead.`;
      } else {
        t = `${side} gives up ${pointsWord(lineSac || 2)} of material on purpose — it is not won back in the next few moves.`;
        if (reply) t += ` Stockfish's best reply is ${reply}.`;
      }
      t += forcesMate ? ` The sacrifice leads to a forced mate${mateN ? ' in ' + mateN : ''}.` : ` Even after giving up material, ${side}'s winning chances are ${wA}% — the attack or position is worth more than the material.`;
      return 'Brilliant sacrifice! ' + t;
    }
    case 'great': {
      let t = 'Great move — the only good move in this position.';
      if (a.alt && a.w2 != null) { const sm = engineMove(before, a.alt); t += ` The next best try, ${sm ? sanOf(before, sm) : 'another move'}, would have dropped ${side}'s winning chances from ${wB}% to ${Math.round(a.w2)}%.`; }
      return t;
    }
    case 'speculative': return `A gamble that sets a real problem. Stockfish prefers ${bestSan || 'another move'}, but now ${opp} has only one good answer${reply ? ', ' + reply : ''}. `
      + `If ${opp} misses it, ${side}'s winning chances rise to about ${Math.round(100 - b.w2)}%; if not, they are ${wA}% (${wB}% before the move).`;
    case 'best': return forcesMate ? `The best move — it forces mate${mateN ? ' in ' + mateN : ''}.` : `The best move — Stockfish would play it too. ${side}'s winning chances: ${wA}%.`;
    case 'excellent': return `Almost as good as the best move${bestSan ? ', ' + bestSan : ''}. ${chances}`;
    case 'good': return `A decent move, a little weaker than ${bestSan || 'the best move'}. ${chances}`;
    default: {
      const label = cls === 'inaccuracy' ? 'An inaccuracy' : cls === 'mistake' ? 'A mistake' : cls === 'miss' ? 'A miss' : cls === 'blunder' ? 'A blunder' : 'This move';
      let t = `${label}. ${chances}`;
      if (cls === 'miss') t = mateChance && a.sc ? `A miss — ${side} had a forced mate in ${a.sc.value} and let it go. ${chances}`
        : `A miss — ${opp}'s last move was a mistake, and this move didn't punish it. ${chances}`;
      if (bestSan) t += ` Better was ${bestSan}.`;
      if (b.sc && b.sc.type === 'mate' && b.sc.value > 0) t += ` Now ${opp} has a forced mate in ${b.sc.value}${reply ? ', starting with ' + reply : ''}.`;
      else if (reply) {
        const cap = after.board.get(replyTo), winsIt = cap && see(after.board, replyTo, after.turn, engineMove(after, b.pv[0]).from) >= pieceValue(cap.role); // not in a swap or a sacrifice
        t += ` ${opp}'s best reply is ${reply}${cap && cap.color === h.color ? (winsIt ? ', winning the ' : ', taking the ') + ROLE_NAME[cap.role] + ' on ' + makeSquare(replyTo) : ''}.`; }
      return t;
    }
  }
}
// "Why was this a mistake?" in tactical words (a Pro feature): the opponent's best reply and the better move, if either is a tactic.
const tacticIdea = (i, h, a, b, positions) => winWords(positions[i], tacticWords(i, h, a, b, positions));
function tacticWords(i, h, a, b, positions) {
  const before = positions[i], after = positions[i + 1];
  const side = h.color === 'white' ? 'White' : 'Black', opp = h.color === 'white' ? 'Black' : 'White';
  const out = [];
  const reply = b && b.pv && b.pv[0] ? engineMove(after, b.pv[0]) : null;
  const rt = reply ? describeTactic(after, reply) : null;
  const mateIn = r => r && r.sc && r.sc.type === 'mate' && r.sc.value > 1 ? r.sc.value : 0; // forced mate in N for the side to move
  const oppMate = mateIn(b), myMate = mateIn(a);
  if (rt) out.push(rt.kind === 'mate' ? `After this, ${opp} has ${sanOf(after, reply)}, which is checkmate.` : `After this, ${opp} has ${sanOf(after, reply)}: ${rt.text}${oppMate ? `, and it leads to checkmate in ${oppMate}` : ''}.`);
  else if (reply && oppMate) out.push(`After this, ${opp} can force checkmate in ${oppMate} moves, starting with ${sanOf(after, reply)}.`);
  const best = a && a.best && a.best !== h.uci ? engineMove(before, a.best) : null;
  const bt = best ? describeTactic(before, best) : null;
  if (bt) out.push(bt.kind === 'mate' ? `${side} had ${sanOf(before, best)}, which was checkmate!` : `${side} could have played ${sanOf(before, best)}: ${bt.text}${myMate ? `, starting a forced checkmate in ${myMate}` : ''}.`);
  else if (best && myMate) out.push(`${side} had a forced checkmate in ${myMate} moves, starting with ${sanOf(before, best)}.`);
  return out.length ? out.join(' ') : null;
}
// After-game report on one player (me: their colour): accuracy by phase, biggest mistakes, missed chances and, when the reader
// played the game, what to practise. An imported game is someone else's, so it has a report on each side and no advice.
function phaseOf(pos, moveNumber) {
  let pieces = 0;
  for (const sq of pos.board.occupied) { const p = pos.board.get(sq); if (p.role !== 'pawn' && p.role !== 'king') pieces++; }
  if (pieces <= 6) return 'endgame';
  return moveNumber <= 10 ? 'opening' : 'middlegame';
}
function buildReport(rv, me, own) {
  const mine = [];
  rv.history.forEach((h, i) => { if (h.color === me && rv.moves[i] && rv.moves[i].cls !== 'book') mine.push(i); });
  if (!mine.length) return null;
  const phases = { opening: [], middlegame: [], endgame: [] };
  for (const i of mine) if (rv.moves[i].acc != null) phases[phaseOf(rv.positions[i], rv.history[i].moveNumber)].push(rv.moves[i].acc);
  const phaseAcc = Object.fromEntries(Object.entries(phases).map(([k, v]) => [k, v.length ? { acc: v.reduce((a, b) => a + b, 0) / v.length, n: v.length } : null]));
  const bad = mine.filter(i => ['blunder', 'mistake', 'inaccuracy'].includes(rv.moves[i].cls)).sort((a, b) => rv.moves[b].loss - rv.moves[a].loss).slice(0, 3);
  const missed = mine.filter(i => rv.moves[i].cls === 'miss' || (i > 0 && ['blunder', 'mistake'].includes((rv.moves[i - 1] || {}).cls) && rv.moves[i].loss >= 8)).slice(0, 3);
  if (!own) return { side: me, phaseAcc, bad, missed, tips: [] };
  // Patterns behind the mistakes.
  let hanging = 0, tactic = 0, mate = 0;
  for (const i of mine) {
    const m = rv.moves[i];
    if (m.loss < 10) continue;
    const a = rv.results[i], b = rv.results[i + 1];
    if (a && a.sc && a.sc.type === 'mate' && a.sc.value > 0) { mate++; continue; }
    if (m.bestSan && /[x+]/.test(m.bestSan)) tactic++;
    const after = rv.positions[i + 1];
    if (after && b && b.pv && b.pv[0]) {
      const reply = engineMove(after, b.pv[0]);
      const hang = hangingMap(after, me);
      if (reply && hang.has(reply.to) && hang.get(reply.to).gain >= 2) hanging++;
    }
  }
  const tips = [];
  if (hanging) tips.push({ icon: '🛡', text: `You left a piece unprotected ${hanging} ${hanging === 1 ? 'time' : 'times'}. Before every move, check: can any of my pieces be taken for free?`, link: '/puzzles?mode=themes&theme=hangingPiece', label: 'Hanging-piece puzzles' });
  if (mate) tips.push({ icon: '♚', text: `You missed a forced checkmate ${mate} ${mate === 1 ? 'time' : 'times'}. Always look at checks first.`, link: '/puzzles?mode=themes&theme=mateIn2', label: 'Mate-in-2 puzzles' });
  if (tactic) tips.push({ icon: '⚔', text: `${tactic} of your mistakes missed a capture or check that won something. Train spotting tactics like forks and pins.`, link: '/puzzles?mode=themes&theme=fork', label: 'Fork puzzles' });
  if (missed.length) tips.push({ icon: '🎯', text: `Your opponent blundered ${missed.length === 1 ? 'once' : missed.length + ' times'} and you didn't punish it. After every opponent move, ask: what did that move leave undefended?`, link: '/lessons?l=fork', label: 'Tactics lessons' });
  if (phaseAcc.opening && phaseAcc.opening.n >= 3 && phaseAcc.opening.acc < 75) tips.push({ icon: '📖', text: 'Your opening was shaky. Stick to the basics: take the centre, develop knights and bishops, castle early.', link: '/lessons?l=opening-center', label: 'Opening lessons' });
  if (phaseAcc.endgame && phaseAcc.endgame.n >= 4 && phaseAcc.endgame.acc < 75) tips.push({ icon: '♔', text: 'The endgame cost you points. The basic endings are worth learning by heart.', link: '/endgames', label: 'Endgame studies' });
  const score = rv.acc[me];
  if (!tips.length) tips.push(score != null && score >= 85
    ? { icon: '🚀', text: 'A clean game! Time to try a stronger Stockfish level.', link: null }
    : { icon: '🧩', text: 'Keep your tactics sharp with a few rated puzzles every day.', link: '/puzzles', label: 'Puzzles' });
  return { side: me, phaseAcc, bad, missed, tips: tips.slice(0, 3) };
}
// The player's own name for the game (for games saved to the account), and the button to change it.
function renderReviewName(rv) {
  const can = !!(rv.gameId && rv.mine && me && rv.name !== undefined);
  $('rv-name').hidden = !can;
  if (!can) return;
  $('rv-name-text').textContent = rv.name || '';
  setLabel($('rv-rename'), rv.name ? '✏ Rename' : '✏ Name this game');
  $('rv-rename').onclick = () => renameGame(rv.gameId, rv.name, name => { rv.name = name; if (review === rv) renderReviewName(rv); });
}
// Share link and the player's notes on moves (for games saved to the account).
let noteTimer = null, notePending = null; // { rv, ply, save }
function renderReviewTools(rv) {
  const can = !!(rv.gameId && rv.mine && me);
  $('rv-tools').hidden = !can;
  const ta = $('rv-notes');
  ta.hidden = !can;
  if (can) {
    if (document.activeElement !== ta) ta.value = rv.noteMap[rv.idx] || '';
    ta.placeholder = rv.idx === 0 ? 'Your note on this game…' : `Your note on ${rv.history[rv.idx - 1].moveNumber}${rv.history[rv.idx - 1].color === 'black' ? '…' : '.'} ${rv.history[rv.idx - 1].san}…`;
    $('rv-share-out').innerHTML = rv.share ? `<input readonly id="rv-share-url" value="${escH(location.origin + '/g/' + rv.share)}"><button id="rv-share-copy">Copy</button><button id="rv-share-stop" class="link">Stop sharing</button>` : '';
    $('rv-share').hidden = !!rv.share;
    if (rv.share) {
      $('rv-share-copy').onclick = async () => { try { await navigator.clipboard.writeText($('rv-share-url').value); flash('Link copied.'); } catch (e) { $('rv-share-url').select(); } };
      $('rv-share-stop').onclick = () => setShare(false);
    }
  } else if (rv.noteMap && rv.noteMap[rv.idx]) {
    const el = $('rv-note'); el.innerHTML += `<div class="why">📝 ${escH(rv.noteMap[rv.idx])}</div>`;
  }
}
// A picture card of one brilliant move (1080×1350, the shape Instagram and WhatsApp Status use): the position
// after the move from the mover's side, the move highlighted with the !! badge, the players and the site.
async function shareBrilliantCard(rv, i) {
  const h = rv.history[i], pos = rv.positions[i + 1], mover = h.color;
  const W = 1080, H = 1350, B = 880, x0 = 100, y0 = 280, sq = B / 8, flip = mover === 'black';
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const css = getComputedStyle(document.documentElement);
  const light = css.getPropertyValue('--light').trim() || '#d9bd93', dark = css.getPropertyValue('--dark').trim() || '#8a5638';
  g.fillStyle = '#24121a'; g.fillRect(0, 0, W, H);
  const mv = parseUci(h.uci), xy = s => { const f = s & 7, r = s >> 3; return [x0 + (flip ? 7 - f : f) * sq, y0 + (flip ? r : 7 - r) * sq]; };
  const load = src => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  for (let s = 0; s < 64; s++) {
    const [x, y] = xy(s);
    g.fillStyle = ((s >> 3) + (s & 7)) % 2 ? light : dark; g.fillRect(x, y, sq, sq);
    if (mv && (s === mv.to || s === mv.from)) { g.fillStyle = 'rgba(255,201,60,.75)'; g.fillRect(x, y, sq, sq); }
  }
  for (let s = 0; s < 64; s++) { const p = pos.board.get(s); if (!p) continue; const im = await load(pieceImg(p.color, p.role)); const [x, y] = xy(s); if (im) g.drawImage(im, x, y, sq, sq); }
  if (mv) { // the !! badge on the destination square
    const [x, y] = xy(mv.to);
    g.fillStyle = '#b79cff'; g.beginPath(); g.arc(x + sq - 6, y + 6, 30, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#24121a'; g.lineWidth = 4; g.stroke();
    g.fillStyle = '#1d1440'; g.font = '900 30px Gloock, "Hanken Grotesk", Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!!', x + sq - 6, y + 8);
  }
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#dba85a'; g.font = '700 36px Gloock, "Hanken Grotesk", Georgia, serif'; g.fillText('CheckBlitz', x0, 80);
  g.fillStyle = '#b79cff'; g.beginPath(); g.arc(x0 + 38, 168, 38, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1d1440'; g.font = '900 40px Gloock, "Hanken Grotesk", Georgia, serif'; g.textAlign = 'center'; g.fillText('!!', x0 + 38, 182); g.textAlign = 'left';
  g.fillStyle = '#f3e7da'; g.font = '800 64px Gloock, "Hanken Grotesk", Georgia, serif'; g.fillText(`${h.moveNumber}${mover === 'black' ? '…' : '.'} ${h.san}`, x0 + 100, 190);
  g.fillStyle = '#c9b0aa'; g.font = '500 34px Gloock, "Hanken Grotesk", Georgia, serif'; g.fillText('Brilliant move', x0 + 100, 236);
  // Variant games: say which variant (so "impossible" positions make sense), and show pieces in hand in Crazyhouse.
  if (rv.variant && rv.variant !== 'standard' && VARIANTS[rv.variant]) {
    const label = VARIANTS[rv.variant].label;
    g.font = '700 30px Gloock, "Hanken Grotesk", Georgia, serif';
    const tw = g.measureText(label).width, px = W - x0 - tw - 36;
    g.fillStyle = '#ffc93c'; g.beginPath(); g.roundRect(px, 46, tw + 36, 50, 25); g.fill();
    g.fillStyle = '#2a2000'; g.textBaseline = 'middle'; g.fillText(label, px + 18, 72); g.textBaseline = 'alphabetic';
    if (pos.pockets) {
      let y = 130;
      for (const col of ['white', 'black']) {
        const roles = ['queen', 'rook', 'bishop', 'knight', 'pawn'].filter(r => pos.pockets[col][r] > 0);
        g.textAlign = 'right'; g.fillStyle = '#c9b0aa'; g.font = '500 26px Gloock, "Hanken Grotesk", Georgia, serif';
        let x = W - x0;
        if (!roles.length) { g.fillText(`${col === 'white' ? 'White' : 'Black'} in hand: nothing`, x, y + 34); y += 56; g.textAlign = 'left'; continue; }
        for (const r of roles.reverse()) {
          const n = pos.pockets[col][r];
          if (n > 1) { g.fillStyle = '#f3e7da'; g.font = '700 26px Gloock, "Hanken Grotesk", Georgia, serif'; g.fillText('×' + n, x, y + 34); x -= g.measureText('×' + n).width + 4; }
          const im = await load(pieceImg(col, r)); if (im) g.drawImage(im, x - 46, y, 46, 46);
          x -= 50;
        }
        g.fillStyle = '#c9b0aa'; g.font = '500 26px Gloock, "Hanken Grotesk", Georgia, serif'; g.fillText(`${col === 'white' ? 'White' : 'Black'} in hand:`, x - 6, y + 34);
        g.textAlign = 'left'; y += 56;
      }
    }
  }
  const bot = rivalName(rv);
  const you = rv.you || (me ? me.username : 'You');
  const nameOf = col => rv.names ? rv.names[col] : col === rv.player ? you : bot;
  g.fillStyle = '#f3e7da'; g.font = '600 38px Gloock, "Hanken Grotesk", Georgia, serif';
  g.fillText(`${nameOf('white')} vs ${nameOf('black')}`.slice(0, 40), x0, y0 + B + 75);
  g.fillStyle = '#c9b0aa'; g.font = '500 32px Gloock, "Hanken Grotesk", Georgia, serif'; g.fillText('Play and review your games free at checkblitz.com', x0, y0 + B + 125);
  const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  if (!blob) throw new Error('no image');
  const file = new File([blob], 'checkblitz-brilliant-move.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], text: `!! Brilliant move: ${h.san} — checkblitz.com` }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  flash('Picture saved. Post it anywhere!');
}
// The picture chat apps show for a shared game link (1200×630): the final position, the players, the result
// and the player's brilliant moves. Drawn here with the board colours and piece set in use, then uploaded.
async function uploadShareImage(rv) {
  const W = 1200, H = 630, B = 560, x0 = 35, y0 = 35, sq = B / 8;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const css = getComputedStyle(document.documentElement);
  const light = css.getPropertyValue('--light').trim() || '#d9bd93', dark = css.getPropertyValue('--dark').trim() || '#8a5638';
  g.fillStyle = '#24121a'; g.fillRect(0, 0, W, H);
  const pos = rv.positions[rv.positions.length - 1], flip = rv.player === 'black';
  const imgs = new Map();
  const load = src => imgs.get(src) || imgs.set(src, new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; })).get(src);
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const file = flip ? 7 - f : f, rank = flip ? r : 7 - r, s = rank * 8 + file;
    g.fillStyle = (rank + file) % 2 ? light : dark; g.fillRect(x0 + f * sq, y0 + r * sq, sq, sq);
    const pc = pos.board.get(s);
    if (pc) { const im = await load(pieceImg(pc.color, pc.role)); if (im) g.drawImage(im, x0 + f * sq, y0 + r * sq, sq, sq); }
  }
  const mine = i => rv.history[i].color === rv.player;
  const brilliant = rv.moves.filter((m, i) => m && m.cls === 'brilliant' && mine(i)).length;
  const o = rv.outcome, result = !o ? 'Unfinished' : !o.winner ? 'Draw' : o.winner === 'white' ? 'White won' : 'Black won';
  const tx = 640;
  g.fillStyle = '#dba85a'; g.font = '700 30px Gloock, "Hanken Grotesk", Georgia, serif'; g.fillText('CheckBlitz', tx, 85);
  if (rv.variant && rv.variant !== 'standard' && VARIANTS[rv.variant]) { // which variant, so odd positions make sense
    const label = VARIANTS[rv.variant].label, bx = tx + g.measureText('CheckBlitz').width + 18;
    g.font = '700 24px Gloock, "Hanken Grotesk", Georgia, serif'; const tw = g.measureText(label).width;
    g.fillStyle = '#ffc93c'; g.beginPath(); g.roundRect(bx, 58, tw + 28, 38, 19); g.fill();
    g.fillStyle = '#2a2000'; g.textBaseline = 'middle'; g.fillText(label, bx + 14, 78); g.textBaseline = 'alphabetic';
  }
  g.fillStyle = '#f3e7da'; g.font = '700 46px Gloock, "Hanken Grotesk", Georgia, serif';
  const bot = rivalName(rv);
  const you = rv.you || (me ? me.username : 'You');
  // A friend isn't named: the picture is for anyone with the link.
  const names = rv.names ? (rv.player === 'black' ? ['Friend', rv.names.black] : [rv.names.white, 'Friend']) : rv.player === 'black' ? [bot, you] : [you, bot];
  g.fillText(String(names[0]).slice(0, 18), tx, 190); g.font = '400 28px Gloock, "Hanken Grotesk", Georgia, serif'; g.fillStyle = '#c9b0aa'; g.fillText('vs', tx, 240);
  g.fillStyle = '#f3e7da'; g.font = '700 46px Gloock, "Hanken Grotesk", Georgia, serif'; g.fillText(String(names[1]).slice(0, 18), tx, 300);
  g.font = '600 34px Gloock, "Hanken Grotesk", Georgia, serif'; g.fillText(result + (o && o.termination ? ' · ' + o.termination : ''), tx, 380, 1200 - tx - 30);
  if (brilliant) {
    g.fillStyle = '#b79cff'; g.beginPath(); g.arc(tx + 28, 450, 28, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1d1440'; g.font = '900 28px Gloock, "Hanken Grotesk", Georgia, serif'; g.textAlign = 'center'; g.fillText('!!', tx + 28, 460); g.textAlign = 'left';
    g.fillStyle = '#f3e7da'; g.font = '600 32px Gloock, "Hanken Grotesk", Georgia, serif'; g.fillText(`${brilliant} brilliant move${brilliant === 1 ? '' : 's'}`, tx + 72, 461);
  }
  g.fillStyle = '#c9b0aa'; g.font = '400 26px Gloock, "Hanken Grotesk", Georgia, serif'; g.fillText('Replay it on checkblitz.com', tx, 580);
  const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
  if (!blob) return;
  await fetch(`/api/games/${rv.gameId}/share/image`, { method: 'PUT', credentials: 'same-origin', headers: { 'content-type': 'image/jpeg' }, body: blob });
}
async function setShare(on) {
  const rv = review; if (!rv || !rv.gameId) return;
  try {
    const r = await fetch(`/api/games/${rv.gameId}/share`, { method: on ? 'POST' : 'DELETE', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: '{}' });
    const j = await r.json();
    if (!r.ok) { flash(j.error || 'Could not change sharing.'); return; }
    rv.share = j.token; renderReviewPanel();
    if (on) { flash('Share link created — anyone with the link can replay this game.'); uploadShareImage(rv).catch(() => {}); }
  } catch (e) { flash('Could not reach the server.'); }
}
function noteInput() {
  const rv = review; if (!rv || !rv.gameId) return;
  const ply = rv.idx, text = $('rv-notes').value;
  if (text.trim()) rv.noteMap[ply] = text.trim(); else delete rv.noteMap[ply];
  clearTimeout(noteTimer);
  if (notePending && (notePending.rv !== rv || notePending.ply !== ply)) notePending.save(); // a note on another move is still waiting: save it first
  const send = async leaving => {
    notePending = null;
    let hidden = false;
    try {
      const r = await fetch(`/api/games/${rv.gameId}/notes`, { method: 'PUT', credentials: 'same-origin', keepalive: leaving === true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ply, text }) });
      hidden = r.ok && (await r.json()).hidden;
      $('rv-notes-status').textContent = hidden ? 'Saved for you. If you share this game, others won’t see this note: it looks like it has a rude word, a link or a phone number in it.' : r.ok ? 'Saved' : 'Could not save';
    } catch (e) { $('rv-notes-status').textContent = 'Offline — not saved'; }
    setTimeout(() => { $('rv-notes-status').textContent = ''; }, hidden ? 8000 : 1500);
  };
  notePending = { rv, ply, save: send };
  noteTimer = setTimeout(send, 600);
}
addEventListener('pagehide', () => { if (notePending) { clearTimeout(noteTimer); notePending.save(true); } });
const escH = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function renderReport(rv) {
  const el = $('rv-report');
  if (!el) return;
  const own = reviewIsMine(rv), sides = rv.report || [];
  el.hidden = !sides.length;
  if (!sides.length) return;
  const moveName = i => `${rv.history[i].moveNumber}${rv.history[i].color === 'black' ? '…' : '.'} ${rv.history[i].san}`;
  const pct = x => (x ? Math.round(x.acc) + '%' : '—');
  const names = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' };
  const nameOf = c => rv.names ? rv.names[c] : c === rv.player ? rv.you || sideName(c) : rivalName(rv);
  let html = '<div class="rp-h">📋 Game report</div>';
  for (const R of sides) {
    if (!own) html += `<div class="rp-who">${escH(nameOf(R.side) === sideName(R.side) ? sideName(R.side) : `${nameOf(R.side)} (${sideName(R.side)})`)}</div>`;
    html += '<div class="rp-phases">' +
      Object.keys(names).map(k => `<div><b>${pct(R.phaseAcc[k])}</b><span>${names[k]}${R.phaseAcc[k] ? ` · ${R.phaseAcc[k].n} ${R.phaseAcc[k].n === 1 ? 'move' : 'moves'}` : ''}</span></div>`).join('') + '</div>';
    if (R.bad.length) html += '<div class="rp-s">Biggest mistakes</div>' + R.bad.map(i => {
      const m = rv.moves[i], c = CLASSES[m.cls];
      return `<button class="rp-row" data-ply="${i}"><span class="badge" style="background:${c.color}">${c.sym}</span> <b>${escH(moveName(i))}</b> <span class="muted">— ${c.label.toLowerCase()}${m.bestSan ? `, best was ${escH(m.bestSan)}` : ''}</span></button>`;
    }).join('');
    if (R.missed.length) html += '<div class="rp-s">Missed chances</div>' + R.missed.map(i => {
      const m = rv.moves[i];
      return `<button class="rp-row" data-ply="${i}">🎯 ${i ? `After ${escH(moveName(i - 1))}, <b>${escH(m.bestSan || 'a stronger move')}</b> would have punished it` : `At the start, <b>${escH(m.bestSan || 'another move')}</b> was much stronger`} <span class="muted">(${own ? 'you' : sideName(R.side)} played ${escH(rv.history[i].san)})</span></button>`;
    }).join('');
    if (R.tips.length) html += '<div class="rp-s">What to practise</div>' + R.tips.map(t => `<div class="rp-tip"><span>${t.icon}</span><div>${escH(t.text)}${t.link ? ` <a href="${t.link}">${escH(t.label)} →</a>` : ''}</div></div>`).join('');
  }
  el.innerHTML = html;
  for (const b of el.querySelectorAll('[data-ply]')) b.onclick = () => reviewGo(+b.dataset.ply + 1);
}
// Game reviews count against the daily allowance (5 a day on Free, none for guests, unlimited on Pro).
// The same game opened again on the same day doesn't count twice. Background reviews (for stats) never count.
function reviewRef(g) {
  if (g.gameId) return 'g' + g.gameId;
  const t = String(g.startFen) + '|' + (Array.isArray(g.moves) ? g.moves.join(' ') : String(g.moves));
  let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return 'm' + h.toString(36);
}
// One engine search as the review uses it: winning chances for the side to move after the best and second-best moves.
function readSearch(pos, res) {
  const l1 = res.lines[0];
  // When the time runs out, line 2 can be left over from the depth before, with the move that is line 1 now.
  const l2 = res.lines[1] && l1 && l1.pv[0] === res.lines[1].pv[0] ? null : res.lines[1];
  const bm = engineMove(pos, (l1 && l1.pv[0]) || res.bestmove);
  const am = l2 && l2.pv && l2.pv[0] ? engineMove(pos, l2.pv[0]) : null;
  return { w: l1 ? winPct(l1.score) : 50, w2: l2 && l2.score ? winPct(l2.score) : null, best: bm ? makeUci(bm) : null, alt: am ? makeUci(am) : null, pv: l1 ? l1.pv : [], sc: l1 ? l1.score : null };
}
// The move played between these two searches lets the other side force mate, and before it they couldn't.
const walksIntoMate = (before, after) => !!(after.sc && after.sc.type === 'mate' && after.sc.value > 0 && !(before.sc && before.sc.type === 'mate' && before.sc.value < 0));
const readEnd = (pos, over) => ({ w: !over.winner ? 50 : over.winner === pos.turn ? 100 : 0, w2: null, best: null, pv: [], end: over.winner || 'draw' });
// Book moves: a move is "book" while the game is still in opening theory, which means one of:
//  - the position after it is on one of the 3,865 named opening lines (any move order),
//  - at least 4% of players chose it there in the human opening book (2.5 million games, first 16 half-moves),
//  - it's in one of the opening practice lines.
// Book stops at the first move that isn't, and never goes past move 32.
// (Needs loadOpenings and loadHumanBook to have finished.)
function bookFlagsOf(positions, sans) {
  const named = namedBookPositions();
  const flags = []; let still = true;
  for (let i = 0; i < sans.length; i++) {
    if (still && i < 64) {   // up to move 32
      const inNamed = !!(named && named.has(positionKey(positions[i + 1])));
      const entry = humanBook && i < humanBook.maxPly ? humanBook.pos[sans.slice(0, i).join(' ')] : null;
      const inHuman = !!(entry && entry.split('|').some(b => b.split(' ').some(x => x.slice(0, x.lastIndexOf(':')) === sans[i])));
      still = inNamed || inHuman || !!bookNode(null, sans.slice(0, i + 1));
    } else still = false;
    flags.push(still);
  }
  return flags;
}
const NO_SACRIFICE_RULES = ['antichess', 'horde', 'racingkings', 'atomic'];
// Material the mover leaves hanging with this move (a sacrifice), net of anything just captured.
// pv: Stockfish's best line after the move. unreal: a check showed that the hanging piece isn't really given up.
function sacrificeIn(rules, before, after, uci, pv, unreal) {
  const me = before.turn;
  if (!['chess', 'crazyhouse', 'kingofthehill', '3check'].includes(rules)) return { sac: 0, target: null, captured: 0, lineSac: 0 };
  const moved = engineMove(before, uci);
  const captured = moved && moved.to !== undefined && before.board.get(moved.to) && before.board.get(moved.to).color !== me ? pieceValue(before.board.get(moved.to).role) : 0;
  // Material left en prise after the move. A threatened piece that captures on its way out (a desperado)
  // doesn't count; a piece left hanging, or moved onto a square where it can be taken, does.
  const wasMoved = moved && moved.from !== undefined ? ((hangingMap(before, me).get(moved.from) || {}).gain || 0) : 0;
  let sac = 0, target = null, lineSac = 0;
  for (const [sq, { gain, from }] of hangingMap(after, me)) {
    const dest = moved && sq === moved.to;
    if (dest && wasMoved >= 2 && captured > 0) continue; // desperado: a lost piece grabbing what it can
    const v = dest ? gain - captured : gain;
    if (v > sac) { sac = v; target = { sq, from }; }
  }
  if (unreal) { sac = 0; target = null; }
  // Also count material actually given up in Stockfish's best line (opponent takes, we can't take back).
  // Compare after the opponent's reply and our answer (2 plies) and two more (4 plies): material that is
  // still missing at both points was really given up, not just traded.
  if (pv && pv.length >= 2) {
    const p = after.clone(); const losses = [];
    for (let k = 0; k < Math.min(4, pv.length); k++) {
      const m = engineMove(p, pv[k]); if (!m) break; p.play(m);
      if (k === 1 || k === 3) losses.push(balance(before, me) - balance(p, me));
    }
    if (losses.length) { const pvSac = Math.min(...losses); if (pvSac >= 2 && pvSac >= sac && !(captured > 0 && wasMoved >= 2 && isTrapped(before, moved, me))) { sac = pvSac; target = null; lineSac = pvSac; } }
  }
  return { sac, target, captured, lineSac };
}
// Would the piece that moved have been lost on every other square too? Then what it took on its way out is no sacrifice.
function isTrapped(before, moved, me) {
  for (const to of before.dests(moved.from)) {
    if (to === moved.to) continue;
    const taken = before.board.get(to), p = before.clone(); p.play({ from: moved.from, to });
    if (((hangingMap(p, me).get(to) || {}).gain || 0) - (taken ? pieceValue(taken.role) : 0) < 2) return false;
  }
  return true;
}
// Is a sacrifice real? Let the opponent take, ask Stockfish for our best answer, and see whether the
// material is still given up afterwards (or we mate). Rxd5 in the Gold Coins game fails this: after
// ...exd5 White simply wins the rook back with Qxe8+.
async function sacrificeHolds(engine, variant, before, after, t, ms) {
  if (!t) return true; // the material was really given up in Stockfish's own line
  const me = before.turn, p = after.clone();
  const a = p.board.get(t.from);
  const cap = { from: t.from, to: t.sq, promotion: a && a.role === 'pawn' && (t.sq >> 3 === 0 || t.sq >> 3 === 7) ? 'queen' : undefined };
  if (!p.isLegal(cap)) return true;
  p.play(cap);
  if (p.outcome()) return true;
  const res = await engine.search({ variant: VARIANTS[variant].uci, c960: !!VARIANTS[variant].c960, position: 'fen ' + makeFen(p.toSetup()),
    skill: 20, limit: false, multipv: 1, ms, depth: null, fresh: true });
  if (!res) return true;
  const pv = res.lines[0] && res.lines[0].pv.length ? res.lines[0].pv : [res.bestmove];
  const q = p.clone(), losses = [];
  for (let k = 0; k < Math.min(3, pv.length); k++) {
    const m = engineMove(q, pv[k]); if (!m) break; q.play(m);
    if (q.isCheckmate()) return true;
    if (k === 0 || k === 2) losses.push(balance(before, me) - balance(q, me));
  }
  return !losses.length || Math.min(...losses) >= 2;
}
// What a move asks of the opponent, for the Speculative label: your winning chances if they miss their best
// reply, and whether that reply is one anybody would see (taking back, taking a piece that is hanging or worth
// at least as much as the taker, promoting, or choosing between very few legal moves). b: the engine's reading after the move.
function problemSet(rules, before, after, uci, b) {
  if (NO_SACRIFICE_RULES.includes(rules) || !b || b.w2 == null || !b.best) return null;
  const moved = engineMove(before, uci), reply = engineMove(after, b.best);
  if (!moved || !reply) return null;
  let legal = 0;
  for (const ds of after.allDests().values()) legal += ds.size();
  const victim = reply.from !== undefined && after.board.get(reply.to);
  const takes = victim && victim.color === before.turn;
  const obvious = legal <= 3 || !!reply.promotion || !!(takes && (reply.to === moved.to
    || pieceValue(victim.role) >= pieceValue(after.board.get(reply.from).role) || see(after.board, reply.to, after.turn, reply.from) >= 2));
  return { wIfMissed: 100 - b.w2, obvious };
}
// A review that can't be opened: the game on the board goes on.
function backToBoard() {
  if (location.search.includes('review=')) history.replaceState(null, '', '/board');
  if (review || exploring()) return;
  ensureEngine(state.variant);
  if (engineIsReady()) kick();
}
async function startReview(g, opts = {}) {
  const headless = !!opts.headless;
  if (!headless) {
    const q = await useQuota('review', reviewRef(g));
    if (!q.ok && opts.auto) { winAfterReview = autoReviewing = false; return; } // nobody asked for this one
    if (!q.ok) { winAfterReview = gifAfterReview = false; limitPopup('review', q); backToBoard(); return; }
  }
  if (!headless) { cancelBackgroundReview(); clearPremoves(); stopEngines(); thinking = false; clearSelection(); hintMove = null; }
  const rules = VARIANTS[g.variant].rules;
  const r = replay(g.startFen, g.moves, rules);
  const outcome = g.outcome || rulesOutcome(r.pos, r.lastRep, rules);
  const useBook = (g.variant === 'standard' || g.variant === 'chess960') && g.startFen === STANDARD_FEN;
  const myGen = Math.random();
  const R = {
    ...g, rules, positions: r.positions, history: r.history, outcome, idx: g.at > 0 ? Math.min(g.at, r.history.length) : r.history.length,
    flipped: g.player === 'black', results: [], moves: [], targets: [], captured: [], lineSac: [], unreal: null, done: false, gen: myGen, progress: 0,
    useBook, pgn: pgnFor({ ...g, outcome, history: r.history, you: g.you || (me ? me.username : 'You') }),
    noteMap: Object.fromEntries((g.notes || []).map(n => [n.ply, n.text])),
  };
  if (headless) bgJob.gen = myGen; else { review = R; render(); }
  // A game reviewed straight from the board may have been given a name before.
  if (!headless && R.gameId && R.mine && R.name === undefined) fetch('/api/games/' + R.gameId, { credentials: 'same-origin' }).then(r => r.ok ? r.json() : null)
    .then(j => { if (j) { R.name = j.game.name; if (review === R) renderReviewName(R); } }).catch(() => {});
  const alive = () => headless ? !!(bgJob && bgJob.gen === myGen) : !!(review && review === R && R.gen === myGen);
  const engine = ensureEngine(g.variant);
  await engine.startPromise;
  if (!alive() || engine.failed) { if (!headless) render(); return; }
  const n = r.positions.length;
  // Analyse one position (scores from the side to move's point of view). Returns null if interrupted.
  const analysePos = async (i, ms) => {
    const pos = r.positions[i];
    const over = pos.outcome();
    if (over) return readEnd(pos, over);
    const res = await engine.search({
      variant: VARIANTS[g.variant].uci, c960: !!VARIANTS[g.variant].c960, position: enginePositionFor(g.variant, g.startFen, r.history.slice(0, i)),
      skill: 20, limit: false, multipv: 2, ms, depth: null,
    });
    if (!res) return null;
    return readSearch(pos, res);
  };
  // Quick pass over every position.
  for (let i = 0; i < n; i++) {
    if (!alive()) return;
    const item = await analysePos(i, settings.reviewDepth === 'full' ? REVIEW_MS * 4 : REVIEW_MS);
    if (!alive()) return;
    if (!item) { i--; continue; } // an engine search was interrupted; retry this position
    R.results[i] = item;
    R.progress = (i + 1) / n * 0.8;
    if (headless && bgJob) bgJob.progress = R.progress;
    if (!headless) { renderReviewPanel(); if (i === R.idx) renderReviewBar(); }
  }
  if (!headless && lostReview(R)) { R.fix = fixInReview(R); renderReviewPanel(); }
  const sans = r.history.map(h => h.san);
  R.bookFlags = null;
  if (useBook && g.variant === 'standard') {
    await Promise.all([loadOpenings(), loadHumanBook()]);
    const named = namedBookPositions();
    R.bookFlags = bookFlagsOf(r.positions, sans);
  }
  // Material the mover leaves hanging with this move (a sacrifice), net of anything just captured.
  const sacrificeOf = i => {
    const b = R.results[i + 1];
    const { sac, target, captured, lineSac } = sacrificeIn(rules, r.positions[i], r.positions[i + 1], r.history[i].uci, b && b.pv, !!(R.unreal && R.unreal.has(i)));
    if (lineSac) R.lineSac[i] = lineSac;
    R.targets[i] = target;
    R.captured[i] = captured;
    return sac;
  };
  const sacrificeIsReal = i => sacrificeHolds(engine, g.variant, r.positions[i], r.positions[i + 1], R.targets[i], 1000);
  const classifyAll = () => {
    for (let i = 0; i < r.history.length; i++) {
      const h = r.history[i];
      const a = R.results[i], b = R.results[i + 1];
      // A well-known move still isn't "book" if it throws the game away (2.g4?? in the Fool's Mate is popular, but a blunder).
      const mates = !!b && b.end === h.color; // any checkmate is the best move there is
      const book = !mates && (R.bookFlags ? R.bookFlags[i] : R.useBook && !!bookNode(null, sans.slice(0, i + 1))) && !(a && b && a.w - (100 - b.w) >= 10);
      const sac = book ? 0 : sacrificeOf(i);
      const forced = onlyMove(r.positions[i]);
      // A missed chance: the opponent's last move handed you a big opportunity (your best chances rose by 10%+, to 60%+),
      // and this move threw most of it away without leaving you worse than before their error. Or a forced mate
      // was on the board, and you let it go but are still at least level.
      const mineBefore = i > 0 && R.results[i - 1] ? 100 - R.results[i - 1].w : null, wAfter = 100 - b.w;
      const gain = mineBefore == null ? 0 : a.w - mineBefore;
      const chance = !!(gain >= 10 && a.w >= 60 && wAfter >= mineBefore - 3 && wAfter - mineBefore < gain / 2)
        || !!(a.sc && a.sc.type === 'mate' && a.sc.value > 0 && wAfter >= 50);
      const judge = sacrifice => classify({
        forced, chance, book, isBest: a.best === h.uci || mates, wBest: a.w, wAfter: 100 - b.w, wSecond: a.w2, sacrifice, allowsMate: walksIntoMate(a, b),
        forcesMate: !!(b.sc && b.sc.type === 'mate' && b.sc.value < 0) || (b.end && b.end === h.color),
        allowBrilliant: !NO_SACRIFICE_RULES.includes(rules), sets: problemSet(rules, r.positions[i], r.positions[i + 1], h.uci, b),
      });
      let { cls, loss } = judge(sac >= 2);
      if (cls === 'brilliant' && offeredBefore(i, r.positions, r.history, R.moves, R.targets)) ({ cls, loss } = judge(false));
      let bestSan = null;
      if (a.best && a.best !== h.uci && !mates) { const bm = engineMove(r.positions[i], a.best); if (bm) bestSan = sanOf(r.positions[i], bm); }
      R.moves[i] = { cls, loss, acc: cls === 'forced' || cls === 'book' ? null : moveAccuracy(loss), best: a.best, bestSan, sac, mateChance: !!(a.sc && a.sc.type === 'mate' && a.sc.value > 0) };
      try { R.moves[i].why = explainMove({ i, h, a, b, cls, bestSan, mateChance: R.moves[i].mateChance, forcesMate: !!(b.sc && b.sc.type === 'mate' && b.sc.value < 0) || (b.end && b.end === h.color),
        target: R.targets[i], captured: R.captured[i] || 0, lineSac: R.lineSac[i] || 0, positions: r.positions }); } catch (e) { R.moves[i].why = null; }
      // Pro: the tactic behind a weak move (what the opponent can now do, and what was missed).
      if (['inaccuracy', 'mistake', 'blunder', 'miss'].includes(cls) && ['standard', 'chess960', 'crazyhouse'].includes(g.variant)) {
        try { R.moves[i].idea = tacticIdea(i, h, a, b, r.positions); } catch (e) { R.moves[i].idea = null; }
      }
    }
  };
  classifyAll();
  // Double-check the key moves with a longer search: possible brilliancies, speculative and great moves, mistakes and blunders.
  const key = [];
  R.moves.forEach((m, i) => {
    if (m.cls === 'book') return;
    const pr = m.sac >= 2 ? 0 : m.cls === 'blunder' || m.cls === 'speculative' ? 1 : m.cls === 'mistake' || m.cls === 'miss' ? 2 : m.cls === 'great' ? 3 : m.cls === 'brilliant' ? 0 : 9;
    if (pr < 9) key.push([pr, i]);
  });
  key.sort((x, y) => x[0] - y[0]);
  const toCheck = [...new Set(key.slice(0, 14).flatMap(([, i]) => [i, i + 1]))].sort((x, y) => x - y);
  R.phase = 'verify';
  for (let k = 0; k < toCheck.length; k++) {
    const i = toCheck[k];
    if (!alive()) return;
    if (R.results[i] && R.results[i].end) continue;
    const item = await analysePos(i, settings.reviewDepth === 'full' ? REVIEW_MS * 10 : REVIEW_MS * 4);
    if (!alive()) return;
    if (item) R.results[i] = item;
    R.progress = 0.8 + 0.2 * (k + 1) / toCheck.length;
    if (!headless) { renderReviewPanel(); if (i === R.idx) renderReviewBar(); }
  }
  classifyAll();
  // Make sure every Brilliant really is a sacrifice. (Without the first one, a later offer of the same piece can become the first.)
  R.unreal = new Set();
  const real = new Set();
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < R.moves.length; i++) {
      if (!alive()) return;
      if (R.moves[i].cls !== 'brilliant' || real.has(i) || R.unreal.has(i)) continue;
      if (await sacrificeIsReal(i)) real.add(i); else { R.unreal.add(i); again = true; }
    }
    if (!alive()) return;
    if (again) classifyAll();
  }
  // Which of the player's mistakes have one clear answer, and so can come back as cards.
  if (!headless && me && reviewIsMine(R) && rules === 'chess') {
    R.cards = new Map();
    const bad = R.moves.map((m, i) => i).filter(i => isCardMistake(R, i)).sort((a, b) => R.moves[b].loss - R.moves[a].loss).slice(0, CARDS_A_GAME);
    for (const i of bad) {
      const res = await engine.search({ variant: VARIANTS[g.variant].uci, c960: !!VARIANTS[g.variant].c960, position: enginePositionFor(g.variant, g.startFen, r.history.slice(0, i)),
        skill: 20, limit: false, multipv: 3, ms: settings.reviewDepth === 'full' ? REVIEW_MS * 8 : REVIEW_MS * 3, depth: null });
      if (!alive()) return;
      const card = res && cardFrom(r.positions[i], res, r.history[i].uci);
      if (card) R.cards.set(i, card);
    }
  }
  const acc = color => {
    const mine = R.moves.filter((m, i) => r.history[i].color === color);
    let v = mine.filter(m => m.acc != null).map(m => m.acc);
    if (!v.length) v = mine.filter(m => m.cls === 'book').map(m => moveAccuracy(m.loss)); // a short game with book moves only
    return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null;
  };
  R.acc = { white: acc('white'), black: acc('black') };
  try {
    const own = reviewIsMine(R);
    R.report = (own ? [R.player] : ['white', 'black']).map(c => buildReport(R, c, own)).filter(Boolean);
  } catch (e) { R.report = []; }
  if (R.fix) R.fix = fixInReview(R);
  R.done = true;
  // Opened from the list of brilliant or speculative moves: go to the first one, unless the player is already looking around.
  const firstShown = R.show ? R.moves.findIndex((m, i) => m.cls === R.show && r.history[i].color === R.player && i >= ((R.extra && R.extra.resumedAt) | 0)) : -1; // the moves before that belong to another saved game (countReview)
  if (firstShown >= 0 && R.idx === r.history.length) R.idx = firstShown + 1;
  // Opened where a lost game went wrong (Stats): now Stockfish knows which of the player's last three moves up to there was the bad one.
  if (R.at > 0 && R.idx === R.at) {
    const bad = [1, 2, 3, 4, 5, 6].map(d => R.at - d).filter(i => i >= 0 && r.history[i] && r.history[i].color === R.player && ['mistake', 'miss', 'blunder'].includes(R.moves[i].cls));
    if (bad.length) R.idx = bad.reduce((a, b) => R.moves[b].loss > R.moves[a].loss ? b : a) + 1;
  }
  const lostShown = R.show && firstShown < 0;
  if (headless) return finishBackgroundReview(R);
  render();
  if (wonReview(R)) lastWin = { key: gameKey(R.startFen, R.history), rv: R };
  if (winAfterReview) { winAfterReview = false; if (wonReview(R)) shareReviewedWin(R); }
  if (gifAfterReview) { gifAfterReview = false; setTimeout(() => gifHandoff(R), 300); }
  saveMistakes(R);
  checkForCoach(R);
  // (A close call can come out differently the second time. Looking at a move must not take it off the list.)
  if (R.gameId && R.mine && !lostShown) {
    // Count my brilliant and great moves in this game toward my lifetime totals.
    const wait = autoReviewing ? 3500 : 0;
    countReview(R).then(({ brilliant, j }) => {
      if (!brilliant || !j || !j.totals) return;
      const found = `<span class="bril" title="Brilliant">!!</span> ${brilliant === 1 ? 'A brilliant move' : brilliant + ' brilliant moves'} in this game`;
      setTimeout(() => j.counted === false ? flash(`${found}. Games from a set-up position don’t add to your total.`, true, 6000) : flash(`${found}${j.totals.locked ? '' : ` — ${j.totals.brilliant} in total`}!`, true), wait);
    }).catch(() => {});
  }
  // The move count summary, shown after every review (and right after the game when the review starts by itself).
  { const S = reviewSummary(R), words = s => `${s.good} good, ${s.bad} bad moves${s.acc != null ? ` · accuracy ${Math.round(s.acc)}%` : ''}`;
    if (S.text) R.summaryText = S;
    // An imported game has no "you": what both players did, by name.
    if (!reviewIsMine(R) && R.names) flash(['white', 'black'].map(c => [c, reviewSummary(R, c)]).filter(([, s]) => s.text).map(([c, s]) => `${escH(R.names[c])}: ${words(s)}`).join('<br>'), true, 6000);
    else if (S.text) flash(`${autoReviewing ? 'Game reviewed: ' : ''}${words(S)}`); }
  if (lostShown) flash(R.show === 'speculative' ? 'This time no move came out as speculative. It was a close call, and each review can differ a little.' : `This time Stockfish did not call a move ${R.show === 'brilliant' ? 'brilliant' : `“${CLASSES[R.show].label}”`}. It was a close call, and each review can differ a little.`, false, 8000);
  autoReviewing = false;
  renderReviewPanel();
}

// ---------------------------------------------------------------- fix my game
// After a lost game: play on from the move that lost it (fix-game.js finds it), against the same bot. Such a game is only practice. It is
// not saved by itself, so it can't change ratings, badges or quests. After a win the player can add it to their games.
// state.fix = { kind: what turningPoint() found, move: "23. Qxb7", the move that was played there }.
let fixing = null; // the search for the move, while it is going on
const lostGame = () => !review && !human() && !!derived.outcome && derived.outcome.winner === opposite(state.player) && state.moves.length > 1;
const lostReview = rv => !!(rv && rv.mine && (rv.gameId || !rv.names) && rv.history.length > 1 && rv.outcome && rv.outcome.winner === opposite(rv.player));
const myTurns = (positions, player) => positions.map((p, i) => i).filter(i => i < positions.length - 1 && positions[i].turn === player);
const chancesOf = (pos, item, player) => (pos.turn === player ? item.w : 100 - item.w);
const fixInReview = rv => turningPoint(rv.results.map((x, i) => chancesOf(rv.positions[i], x, rv.player)), myTurns(rv.positions, rv.player));
const fixMove = (g, t) => { const h = g.history[t.at]; return h && t.kind === 'move' ? `${h.moveNumber}${h.color === 'black' ? '…' : '.'} ${h.san}` : ''; };
// A lost game against a friend goes on against a bot of about the player's own level.
const myLevel = () => 'e' + (myRating && myRating.games ? Math.max(100, Math.min(3100, Math.round(myRating.rating / 100) * 100)) : 1000);
// g: { variant, positions, history, player, preset, bot, legend }
function startFix(g, t, byKey) {
  const leaving = !!review && !human() && state.moves.length > 0 && !derived.outcome; // another game is still going on on the board
  if (leaving) keepForLater();
  state.preset = DIFFICULTY[g.preset] ? g.preset : OLD_PRESETS[g.preset] || myLevel();
  if (LEGENDS[g.legend]) loadLegendBook();
  countUse('fix-game-open');
  startGame(g.variant, /960$/.test(g.variant) ? -1 : 518, g.player, { tc: 'none', mode: 'engine', fen: makeFen(g.positions[t.at].toSetup()),
    bot: BOTS[g.bot] || (g.bot === 'coach' && myCoach) ? g.bot : null, legend: g.legend, fix: { kind: t.kind, move: fixMove(g, t), story: STORY[g.story] ? g.story : null } });
  if (leaving) offerOther();
  showBoard();
  if (byKey) keys.focus();
}
// "Try again" under a game that was being fixed: the same position once more.
function fixAgain(byKey) {
  const { variant, posId, startFen, player, bot, legend, fix } = state;
  startGame(variant, posId, player, { tc: 'none', mode: 'engine', fen: startFen, bot, legend, fix });
  showBoard();
  if (byKey) keys.focus();
}
// From the button under the board, without a review: Stockfish looks back from the end until it has found the move.
async function fixMyGame(byKey) {
  if (!lostGame() || fixing) return;
  cancelBackgroundReview(); stopEngines();
  const run = fixing = {}, no = gameNo, over = derived.outcome, d = derived;
  const g = { variant: state.variant, startFen: state.startFen, positions: d.positions, history: d.history, player: state.player, preset: state.preset, ...gameExtra() };
  const alive = () => fixing === run && gameNo === no && derived.outcome === over && !review;
  const engine = ensureEngine(g.variant), ws = Array(g.positions.length), mine = myTurns(g.positions, g.player), sure = new Set();
  const look = async (i, ms) => {
    const pos = g.positions[i], end = pos.outcome();
    if (end) { ws[i] = chancesOf(pos, readEnd(pos, end), g.player); return; }
    const res = await engine.search({ variant: VARIANTS[g.variant].uci, c960: !!VARIANTS[g.variant].c960, position: enginePositionFor(g.variant, g.startFen, g.history.slice(0, i)), skill: 20, limit: false, multipv: 1, ms, depth: null });
    if (res) ws[i] = chancesOf(pos, readSearch(pos, res), g.player); // null: something stopped the search, so it is asked again
  };
  render();
  await engine.startPromise;
  let t = null;
  while (alive() && !engine.failed && (t = turningPoint(ws, mine))) {
    if (t.need !== undefined) { await look(t.need, 120); continue; }
    // A longer look at the move that was found, which can still change the answer.
    const check = [t.at, t.at + 1].find(i => i < ws.length && !sure.has(i));
    if (check === undefined || sure.size > 7) break;
    sure.add(check); await look(check, 500);
  }
  const ok = alive() && !engine.failed && t && t.need === undefined;
  if (fixing === run) fixing = null;
  if (ok) startFix(g, t, byKey);
  else { render(); if (engine.failed) flash('Could not load Stockfish. Please try again.'); }
}
// In the review of a lost game: which move it was, and the same button.
function renderFixOffer(rv) {
  const el = $('rv-fix'), t = rv.fix; el.hidden = !t; if (!t) return;
  const html = (t.kind === 'move' ? `It went wrong with <b>${escHtml(fixMove(rv, t))}</b>. Start again from there and try to win this time.`
    : t.kind === 'end' ? 'You were still in this game when it ended. Play on from there and try to win this time.'
    : 'There was no single big mistake. Start again from your best chance and try to win this time.') + ' <button class="primary" id="rv-fix-go">🛠 Fix my game</button>';
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
  $('rv-fix-go').onclick = e => startFix({ ...rv, bot: (rv.extra || {}).bot, legend: (rv.extra || {}).legend, story: (rv.extra || {}).story }, rv.fix, !e.detail);
}
// Above the board while a game is being fixed, and how it went.
function renderFixNote() {
  const el = $('fix-note'), f = state.fix, show = !!f && !human() && !review; el.hidden = !show; if (!show) return;
  const o = derived.outcome, won = !!o && o.winner === state.player;
  const html = won ? '🎉 <b>You fixed it!</b> <span>This time you won.</span>' + (state.savedId ? ' <a href="/stats">See your games</a>' : me ? ' <button id="fix-save">Save this game</button>' : '')
    : o ? `<span>${o.winner ? 'Not this time.' : 'A draw this time. That is already better than a loss.'}</span> <button id="fix-again">Try again</button>`
    : '🛠 <b>Fix my game</b><br>' + (f.kind === 'move' ? `Your move here was <b>${escHtml(f.move)}</b>, and it lost the game. Find something better and win this time.`
      : f.kind === 'end' ? 'You were still in this game when it ended. Play on and win this time.'
      : 'There was no single big mistake. This was your best chance: win it this time.');
  el.classList.toggle('win', won);
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; const b = $('fix-again'); if (b) b.onclick = e => fixAgain(!e.detail); const s = $('fix-save'); if (s) s.onclick = saveFixed; }
}
// "Save this game" after a win: it goes to the player's games, and counts for nothing else (saveGame in worker.js).
async function saveFixed() {
  if (!me || !derived.outcome || state.savedId) return;
  const key = state.saveKey = saveKeyFor(state.gid, state.takebacks || 0, state.moves.join(' '));
  $('fix-save').disabled = true; save();
  keepGame({ key, data: JSON.stringify(gameToSave(derived.outcome)), who: String(me.id) });
  const done = await sendUnsaved(me);
  if (done.length) keptSaved(done, false);
  if (done.some(g => g.key === key)) flash('Game saved to your stats.');
  else { flash('Not saved yet. This device keeps it and tries again later.', false, 6000); if ($('fix-save')) $('fix-save').disabled = false; }
}

// ---------------------------------------------------------------- bot ladder (/ladder)
const ladderName = i => { const r = RUNGS[i]; return r.bot && BOTS[r.bot] ? BOTS[r.bot].name : r.name; };
const ladderCleanWin = () => Number.isInteger(state.ladder) && derived.outcome && derived.outcome.winner === state.player &&
  !state.takebacks && !state.hintsUsed && !state.coached && !state.evalUsed && (state.odds || 'none') === 'none' && state.variant === 'standard';
// The ladder note above the board: the goal during the game, the result after it (stays until the next game).
let ladderResult = null; // { ply, kind: 'climbed' | 'top' | 'lost' | 'unclean' | 'refused' | 'waiting' }
function renderLadderNote() {
  const el = $('ladder-note'); if (!el) return;
  el.classList.remove('story');
  const i = state.ladder;
  const show = (Number.isInteger(i) || state.school && !!BOTS[state.bot] || !!STORY[state.story] || !!legendOn() || !!pastOn() || !!state.find) && !state.fix && !human() && !review && !exploring();
  el.hidden = !show; if (!show) return;
  if (STORY[state.story]) return renderStoryNote(el);
  if (legendOn()) return renderLegendNote(el);
  if (pastOn()) return renderPastNote(el);
  if (state.find) return renderFindNote(el);
  if (!Number.isInteger(i)) return renderSchoolNote(el);
  const r = RUNGS[i], next = RUNGS[i + 1];
  // After a reload the result is worked out again from the game.
  const known = !derived.outcome ? null : ladderCleanWin() ? (state.ladderNo && state.ladderNo === state.saveKey ? 'refused' : !me && !meUnknown ? (localLadder() >= i ? 'won' : 'refused') : state.savedId && !sending.has(state.saveKey) ? 'won' : null) : derived.outcome.winner === state.player ? 'unclean' : 'lost';
  const res = ladderResult && ladderResult.ply === state.moves.length && derived.outcome ? ladderResult.kind : ladderResult ? null : known;
  let html;
  if (res === 'climbed') html = `🎉 <b>You beat ${escHtml(ladderName(i))}!</b> ${escHtml(ladderName(i + 1))} (${next.elo}) is unlocked. <a href="/board?ladder=${i + 1}">Play the next bot →</a>`;
  else if (res === 'won') html = `🎉 <b>You beat ${escHtml(ladderName(i))}!</b> <a href="/ladder">See the ladder →</a>`;
  else if (res === 'top') html = `🏆 <b>You beat ${escHtml(ladderName(i))} and climbed the whole ladder!</b> <a href="/ladder">See the ladder →</a>`;
  else if (res === 'unclean') html = `🪜 You won, but take-backs, hints, the coach or the evaluation were used, so it doesn’t count for the ladder. <a href="/board?ladder=${i}">Try again →</a>`;
  else if (res === 'refused') html = `🪜 You won, but this win doesn’t count for the ladder. <a href="/ladder">Ladder</a>`;
  else if (derived.outcome && (res === 'waiting' || state.saveFailed && ladderCleanWin())) html = `🪜 <b>You beat ${escHtml(ladderName(i))}!</b> It is not saved yet: this device keeps it and sends it again later. <a href="/ladder">Ladder</a>`;
  else if (res === 'lost') html = `🪜 Not this time. <a href="/board?ladder=${i}">Try ${escHtml(ladderName(i))} again →</a> <a href="/ladder">Ladder</a>`;
  else if (derived.outcome) html = `🪜 ${notTheirs() ? `<b>You won!</b> ${savingNow()} <a href="/ladder">Ladder</a>` : 'Checking your win…'}`;
  else html = `🪜 <b>Ladder rung ${i + 1} of ${RUNGS.length}:</b> beat ${escHtml(ladderName(i))} (${r.elo})${next ? ` to unlock ${escHtml(ladderName(i + 1))}` : ''}. No take-backs, hints, coach or evaluation. <a href="/ladder">Ladder</a>`;
  el.classList.toggle('win', res === 'climbed' || res === 'top' || res === 'won');
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
}
// A visitor's game that the player who is logged in now has not said yes to (visitor-games.js).
const notTheirs = () => !!me && (state.savedId === 0 || !state.savedId && !!state.saveKey && ofVisitor(state.saveKey));
const savingNow = () => (notTheirs() ? 'This win is not saved to your account.' : state.saveFailed ? 'It is not saved yet: this device keeps it and sends it again later.' : 'Saving your game…');
// The same note for a game that belongs to the chess school (/school): beat the land's bot, without hints.
function renderSchoolNote(el) {
  const name = escHtml(BOTS[state.bot].name), o = derived.outcome, won = o && o.winner === state.player, back = t => `<a href="/school">${t}</a>`;
  const html = !o ? `🏫 <b>Pawn to Queen:</b> beat ${name}. Taking moves back is fine, but hints are not. ${back('Map')}`
    : won && state.hintsUsed ? `🏫 You won, but with hints, so it doesn’t count in Pawn to Queen. <a href="/board?school=${1 + COURSE.findIndex(k => k.bot === state.bot)}">Play again →</a> ${back('Map')}`
    : won && !me && !meUnknown ? `🎉 <b>You beat ${name}!</b> <a href="/login?signup=1&next=/school">Make a free account</a> to save your wins. ${back('Map')}`
    : won && !state.savedId ? `🏫 <b>You won!</b> ${savingNow()}`
    : won ? `🎉 <b>You beat ${name}!</b> ${back('Back to Pawn to Queen →')}`
    : `🏫 ${o.winner ? 'Not this time.' : 'A draw. You need a win for this stop.'} <a href="/board?school=${1 + COURSE.findIndex(k => k.bot === state.bot)}">Play again →</a> ${back('Map')}`;
  el.classList.toggle('win', !!won && !state.hintsUsed);
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
}
// opts of these: color, tc and so on, when "Start new game" asks for them. Otherwise a random colour and no clock.
const randomSide = () => (Math.random() < 0.5 ? 'white' : 'black');
function startSchool(c, { color = randomSide(), ...opts } = {}) {
  const id = COURSE[c].bot;
  state.preset = 'e' + BOTS[id].elo;
  startGame('standard', 518, color, { tc: 'none', ...opts, mode: 'engine', bot: id, school: true });
}
// And for a game of story mode: the boss, and what it says. Any win counts, also with take-backs and hints.
function renderStoryNote(el) {
  const i = state.story, s = STORY[i], elo = DIFFICULTY[state.preset].elo, easier = easierBy(i, elo), o = derived.outcome, won = !!o && o.winner === state.player;
  const again = (n, t) => `<a href="/board?story=${i + 1}${n ? '&easier=' + n : ''}">${t}</a>`;
  const [says, then] = !o ? [s.hi, '']
    : won && !me && !meUnknown && i > localStory() ? ['You won! But this island isn’t open yet, so the win doesn’t count.', '<a href="/story">See the map →</a>']
    : won ? [s.won, me && !state.savedId ? savingNow() : `<a href="/story">${i + 1 < STORY.length ? `Bring your ${s.piece} on board →` : 'Bring your king home →'}</a>`]
    : [o.winner ? s.lost : 'A draw? Nobody sails away with a draw.', again(easier, 'Play again →') + (elo > 100 ? again(easier + 1, 'Play an easier game') : '')];
  const html = `${bossPicture(i, 52)}<div><b>${escHtml(s.name)}</b><br>${says}${then ? `<div class="then">${then}</div>` : ''}</div>`;
  el.classList.toggle('win', won); el.classList.add('story');
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
}
function startStory(i, easier, { color = randomSide(), ...opts } = {}) {
  state.preset = 'e' + bossElo(i, easier);
  startGame('standard', 518, color, { tc: 'none', ...opts, mode: 'engine', story: i });
}
// And for a game against a legend: who it is, and after the game an easier or harder one.
function renderLegendNote(el) {
  const id = state.legend, l = LEGENDS[id], elo = DIFFICULTY[state.preset].elo, at = LEVELS.indexOf(elo), o = derived.outcome, won = !!o && o.winner === state.player;
  const play = (level, t) => level ? `<a href="/board?legend=${id}&level=${level}">${t}</a>` : '';
  const says = !o ? `In the style of ${l.name}. ${l.text}` : won ? `You beat the ${l.bot} at level ${elo}!` : o.winner ? 'Not this time.' : 'A draw!';
  const then = !o ? '' : (won ? play(LEVELS[at + 1], `Try level ${LEVELS[at + 1]} →`) + play(elo, 'Play again') : play(elo, 'Play again →') + (o.winner ? play(LEVELS[at - 1], 'Play an easier game') : '')) + '<a href="/legends">All legends</a>';
  const html = `${legendPicture(id, 52)}<div><b>${l.bot} · level ${elo}</b><br>${says}${then ? `<div class="then">${then}</div>` : ''}</div>`;
  el.classList.toggle('win', won); el.classList.add('story');
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
}
function startLegend(id, level, { color = randomSide(), ...opts } = {}) {
  state.preset = 'e' + level;
  saveLegend(id, level); loadLegendBook();
  startGame('standard', 518, color, { tc: 'none', ...opts, mode: 'engine', legend: id });
}
// And for a game against your past self: which one it is, and after the game another go or another time.
function renderPastNote(el) {
  const id = pastOn(), s = pastSelfNow(), o = derived.outcome, won = !!o && o.winner === state.player;
  const next = pastSelves && pastSelves.selves[pastSelves.selves.findIndex(x => x.who === id) + 1];
  const says = !o ? 'Opens like you did, at about the strength you had. What would you do differently?'
    : won ? (id === 'now' ? 'You beat yourself!' : 'You beat your old self. That is progress!') : o.winner ? 'Your past self wins this one.' : 'A draw. You know each other too well.';
  const then = !o ? '' : `<a href="/board?past=${id}">Play again →</a>${won && next && next.who !== id ? `<a href="/board?past=${next.who}">Now try: ${PAST[next.who].name.toLowerCase()}</a>` : ''}<a href="/legends/you">All your past selves</a>`;
  const html = `${pastPicture(id, 52)}<div><b>${PAST[id].bot} · level ${DIFFICULTY[state.preset].elo}</b><br>${s && !o ? `From ${s.games.length} of your games, ${pastDates(s.from, s.to)}. ` : ''}${says}${then ? `<div class="then">${then}</div>` : ''}</div>`;
  el.classList.toggle('win', won); el.classList.add('story');
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
}
async function startPast(id, { color = randomSide(), ...opts } = {}) {
  const j = await loadPastSelves(), s = j && j.selves.find(x => x.who === id); // again for every game: the last one counts too
  if (!s) {
    if (j) { location.href = '/legends/you'; return; } // logged out, or not enough games yet
    flash('Your games could not be loaded. Check your internet connection and try again.'); ensureEngine(); if (engineIsReady()) kick();
    return;
  }
  state.preset = 'e' + s.level;
  startGame('standard', 518, color, { tc: 'none', ...opts, mode: 'engine', past: id });
}
// Without an account the browser counts the islands; with one, the server does, from the saved games.
function storyOnEnd() {
  if (!me && STORY[state.story] && derived.outcome.winner === state.player && state.story === localStory()) setLocalStory(state.story + 1);
}
function ladderClimbed(i) {
  ladderResult = { ply: state.moves.length, kind: RUNGS[i + 1] ? 'climbed' : 'top' };
  render(); playSound('end');
}
function ladderOnEnd() {
  if (!Number.isInteger(state.ladder)) return;
  const i = state.ladder;
  if (!ladderCleanWin()) { ladderResult = { ply: state.moves.length, kind: derived.outcome.winner === state.player ? 'unclean' : 'lost' }; return; }
  if (!me && i > localLadder() + 1) { ladderResult = { ply: state.moves.length, kind: 'refused' }; return; } // a rung that isn't open yet
  if (!me) { if (i > localLadder()) setLocalLadder(i); ladderClimbed(i); }
}
// here(): is that game still on the board?
async function ladderReport(key, id, here) {
  const i = state.ladder, say = kind => { if (here() && derived.outcome) { ladderResult = { ply: state.moves.length, kind }; render(); } };
  sending.add(key);
  try {
    const j = await countLadderWin(key, id);
    if (j.ok) { if (here() && derived.outcome) ladderClimbed(i); }
    else { if (j.error && here()) { state.ladderNo = key; save(); } say(j.error ? 'refused' : 'unclean'); if (j.error) flash('🪜 ' + j.error); }
  } catch (e) { say('waiting'); }
  sending.delete(key);
}
function startLadder(i, { color = randomSide(), ...opts } = {}) {
  const r = RUNGS[i], off = coachOff();
  state.preset = 'e' + r.elo;
  ladderResult = null;
  startGame('standard', 518, color, { tc: 'none', ...opts, mode: 'engine', bot: r.bot || null, ladder: i });
  if (off) flash('🎓 The coach is off now: a ladder game is won without help.', false, 6000);
}

// ---------------------------------------------------------------- find my Elo (/find-my-elo)
// Echo follows your level: after every third move it judges, it moves towards what your play so far looks like.
// The sums are in elo-find.js. state.find = { rec: this game's evidence, seen: the last ply judged }.
const FIND_STEP = 3;
const echoBot = () => (state.find ? { name: 'Echo', icon: '🪞', elo: DIFFICULTY[state.preset].elo, style: 'none', desc: 'Plays at your level, and works out your Elo.' } : null);
let findGames = null;     // your earlier games, or null if they aren't loaded (or couldn't be)
let findLoading = null;
let findLook = null;      // Stockfish's look at the position before your move: { key, done: promise of lines }
let findResult = null;    // after the game: { ply, text, member }
const findPast = () => (findGames || []).slice();
const findLoad = () => (findLoading = loadGames().then(j => j.games, () => null).then(g => (findGames = g)));
const findKey = moves => state.startFen + ' ' + moves.join(' ');
// Runs while you think, so Echo doesn't keep you waiting afterwards.
function findScan() {
  if (derived.pos.turn !== state.player || state.moves.length < 2 * SKIP_MOVES) return;
  findSearch(state.moves, enginePositionFor('standard', state.startFen, derived.history));
}
function findSearch(moves, position) {
  const key = findKey(moves);
  if (findLook && findLook.key === key) return findLook.done;
  const look = { key, done: currentEngine().search({ variant: VARIANTS.standard.uci, c960: false, position, skill: 20, limit: false, multipv: SCAN.multipv, ms: SCAN.ms, depth: SCAN.depth })
    .then(res => { if (!res && findLook === look) findLook = null; return res && res.lines; }) }; // cancelled: look again when needed
  findLook = look;
  return look.done;
}
// Judges your last move, once. Returns false if the game changed meanwhile.
async function findJudge() {
  const ply = state.moves.length, F = state.find, no = gameNo;
  if (ply - 1 < 2 * SKIP_MOVES || F.seen >= ply) return true;
  if (!engineIsReady()) return false; // it starts again when the engine is ready
  const before = derived.positions[ply - 1], history = derived.history.slice(0, -1), uci = derived.history[ply - 1].std;
  const position = enginePositionFor('standard', state.startFen, history), moves = state.moves.slice(0, -1);
  const same = () => gameNo === no && state.moves.length === ply && !derived.outcome && !review;
  thinking = true; render();
  if (!findGames && findLoading) await findLoading;
  let lines = await findSearch(moves, position);
  if (!lines && same()) lines = await findSearch(moves, position);
  if (gameNo === no) thinking = false;
  if (!same()) { render(); return false; }
  let legal = 0; for (const [, to] of before.allDests()) legal += to.size();
  const ll = judgeMove(lines, uci, legal, obviousMoves(before, history));
  if (ll) F.rec = addMove(F.rec, ll);
  F.seen = ply;
  if (ll && F.rec.n % FIND_STEP === 0) setEcho(nextLevel(DIFFICULTY[state.preset].elo, aim([...findPast(), { find: F.rec, result: null }])));
  F.rec = { ...F.rec, lv: F.rec.lv + DIFFICULTY[state.preset].elo, k: F.rec.k + 1 };
  save();
  return true;
}
function setEcho(elo) { state.preset = 'e' + elo; if (pickedOwn()) renderBotCard(); }
async function startFind(level, { color = randomSide() } = {}) {
  findResult = null;
  // It can take a while: the board waits, so no move gets lost when the game starts.
  thinking = true; flash('Looking at your earlier games…', false, 60000);
  await findLoad(); if (!findGames && navigator.onLine) await findLoad();
  thinking = false; $('flash').hidden = true;
  if (!findGames && me) flash('Your earlier games could not be loaded, so Echo doesn’t know your level yet. To try again, press “Start new game”.', false, 9000);
  const past = findPast(), start = past.length ? past[past.length - 1].find.start : level || START_LEVELS[1];
  setEcho(past.length ? Math.round(aim(past) / 100) * 100 : start);
  startGame('standard', 518, color, { tc: 'none', mode: 'engine', find: { rec: newRecord(start), seen: 0 } });
}
function findOnEnd() {
  if (!state.find) return;
  const o = derived.outcome, F = state.find, result = !o.winner ? 'draw' : o.winner === state.player ? 'win' : 'loss';
  const level = averageLevel(F.rec);
  if (level) setEcho(Math.round(level / 100) * 100); // the game is remembered at the average level Echo played at
  if (!counts(F.rec, o.termination)) { findResult = { ply: state.moves.length, short: true }; return; }
  const was = findPast(), game = { find: F.rec, result, t: Date.now() };
  if (!me) addLocalGame(game);
  if (!findGames) return; // the page with your Elo has the full count
  findResult = { ply: state.moves.length, now: estimate([...was, game]) };
  findGames = [...was, game];
}
function renderFindNote(el) {
  const again = t => `<a href="/board?findelo=next">${t}</a>`, more = t => `<a href="/find-my-elo">${t}</a>`;
  const R = findResult && findResult.ply === state.moves.length && derived.outcome ? findResult : null;
  let html;
  if (R && R.short) html = `🪞 That game was too short to say anything about your Elo, so it doesn’t count. ${again('Play again →')}`;
  else if (R && !R.now.sure) html = `🪞 <b>${R.now.games} of ${NUMBER_AFTER} games played.</b> Echo can’t tell your Elo yet: it could be anywhere between ${R.now.lo} and ${R.now.hi}. ${again('Play the next game →')} ${more('What does this mean?')}`;
  else if (R) html = `🪞 <b>Your Elo is about ${R.now.elo}</b>, most likely between ${R.now.lo} and ${R.now.hi} (${R.now.games} games). ${R.now.games < 6 ? 'Each game makes this surer.' : ''} ${again('Play the next game →')} ${more('What does this mean?')}`;
  else if (derived.outcome) html = `🪞 This game is over. ${more('See your Elo →')}`;
  else html = `🪞 <b>Echo is playing at ${DIFFICULTY[state.preset].elo}.</b> ${state.find.rec.n < FIND_STEP ? 'After a few moves it starts to follow your level.' : 'It goes up or down with how well you play.'} No take-backs, hints or evaluation. ${more('How it works')}`;
  el.classList.toggle('win', !!R && !R.short);
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
}

// ---------------------------------------------------------------- learn from your mistakes
// After reviewing one of your own games, your mistakes and blunders come back as cards (Puzzles → My mistakes, and
// Today's practice). Only those with one clear answer: see mistake-cards.js.
const CARDS_A_GAME = 6; // the worst ones
const reviewIsMine = rv => !!rv && (rv.gameId || !rv.names) && (!rv.you || (me && rv.you === me.username));
const isCardMistake = (rv, i) => rv.history[i].color === rv.player && ['mistake', 'miss', 'blunder'].includes(rv.moves[i].cls);
// What a card asks for, from a search with three lines: { moves, alts, bestSan }, or null when there is no clear answer.
function cardFrom(pos, res, played) {
  const lines = res.lines.filter(l => l.score && l.pv.length).map(l => {
    const m = engineMove(pos, l.pv[0]);
    return m && { uci: makeUci(m), w: winPct(l.score), mate: l.score.type === 'mate' && l.score.value > 0 ? l.score.value : 0, pv: l.pv };
  }).filter(Boolean);
  const a = clearAnswer(lines, played);
  if (!a) return null;
  // A mate in two is played to the end. In a longer one, later moves can have several right answers, so only the first counts.
  let moves = [a.best];
  if (lines[0].mate === 2 && lines[0].pv.length >= 3) {
    const p = pos.clone(), line = [];
    for (const u of lines[0].pv.slice(0, 3)) { const mv = engineMove(p, u); if (!mv) break; line.push(makeUci(mv)); p.play(mv); }
    if (line.length === 3 && p.isCheckmate()) moves = line;
  }
  return { moves, alts: a.alts, bestSan: sanOf(pos, engineMove(pos, a.best)) };
}
function mistakesFrom(rv) {
  const who = rv.preset ? (DIFFICULTY[OLD_PRESETS[rv.preset] || rv.preset] || {}).label : null;
  const label = [VARIANTS[rv.variant].label, who ? 'vs Stockfish ' + who : 'vs Stockfish', rv.tc && rv.tc !== 'none' ? tcName(rv.tc) : null].filter(Boolean).join(' · ');
  return [...rv.cards].map(([i, card]) => {
    const m = rv.moves[i], h = rv.history[i], before = rv.positions[i];
    return {
      fen: makeFen((i > 0 ? rv.positions[i - 1] : before).toSetup()), setup: i > 0 ? rv.history[i - 1].uci : null, ...card, posKey: makeFen(before.toSetup()),
      played: h.uci, playedSan: h.san, cls: m.cls, loss: m.loss, moveNo: h.moveNumber, color: h.color,
      label, date: Date.now(), variant: rv.variant,
    };
  });
}
async function saveMistakes(rv) {
  if (!rv.cards) return;
  const items = mistakesFrom(rv), d = new Date();
  rv.learn = { state: items.length ? 'saving' : 'none', count: items.length, mistakes: rv.moves.filter((m, i) => isCardMistake(rv, i)).length };
  renderReviewPanel();
  if (!items.length) return;
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  try {
    const r = await fetch('/api/mistakes', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ items, game: reviewRef(rv), today }) });
    const j = await r.json();
    Object.assign(rv.learn, r.ok ? { state: 'saved', added: j.added, repeated: j.repeated } : { state: 'error' });
  } catch (e) { rv.learn.state = 'error'; }
  if (review === rv) renderReviewPanel();
}
function exitReview(quiet) {
  if (!review) return;
  winAfterReview = false;
  review.gen = null;
  review = null;
  stopEngines();
  if (location.search.includes('review=')) history.replaceState(null, '', '/board');
  if (quiet) return;
  if (missed && missed === state.gid) followTab(); else render();
  ensureEngine(state.variant);
  if (engineIsReady()) kick();
}
function reviewGo(i) {
  if (!review) return;
  review.idx = Math.max(0, Math.min(review.history.length, i));
  render();
}
async function openDbGame(id) {
  try {
    const r = await fetch('/api/db/games/' + encodeURIComponent(id), { credentials: 'same-origin' });
    if (!r.ok) { flash('Could not open that game.'); ensureEngine(); return; }
    const g = (await r.json()).game;
    const pos = positionFromFen(STANDARD_FEN, 'chess');
    const ucis = [];
    for (const san of g.moves.split(' ')) { const m = parseSan(pos, san); if (!m) break; ucis.push(makeUci(m)); pos.play(m); }
    const winner = g.result === '1-0' ? 'white' : g.result === '0-1' ? 'black' : null;
    const ending = g.result && g.result !== '*' ? { winner, termination: [g.event, g.year].filter(Boolean).join(' ') || 'Result' } : null;
    startReview({ variant: 'standard', startFen: STANDARD_FEN, moves: ucis, player: 'white', preset: null, tc: 'none',
      opening: g.opening, outcome: ending, event: g.event || 'Game from the database', date: yearDate(g.year), names: { white: (g.white || 'White') + (g.white_elo ? ` (${g.white_elo})` : ''), black: (g.black || 'Black') + (g.black_elo ? ` (${g.black_elo})` : '') } });
  } catch (e) { flash('Could not open that game.'); }
}
async function startPracticeFromDb(index, side) {
  const list = await loadOpenings();
  const o = list && list[index];
  if (!o) { flash('Opening not found.'); return; }
  const custom = { id: 'db-' + index, name: `${o[0]} ${o[1]}`, side: side === 'black' ? 'black' : 'white', line: o[2] };
  addCustomOpening(custom);
  history.replaceState(null, '', '/board');
  startGame('standard', 518, custom.side, { opening: custom.id, customOpening: custom });
}
// ?stamp=<id>&least=<elo> (from the Chess passport): a game against a bot that goes into that opening, where any move is allowed.
// least: the weakest bot that a stamp can be won from. A stronger one that was picked before stays.
function startForStamp(s, least) {
  const name = s.name, id = s.opening || 'stamp-' + s.id;
  let custom = null;
  if (!s.opening) addCustomOpening(custom = { id, name, side: s.side, line: s.line });
  if (state.preset !== 'max') {
    const levels = Object.keys(DIFFICULTY).filter(k => /^e\d+$/.test(k)).sort((a, b) => DIFFICULTY[a].elo - DIFFICULTY[b].elo);
    const enough = levels.find(k => DIFFICULTY[k].elo >= Math.max(least || 0, DIFFICULTY[state.preset] ? DIFFICULTY[state.preset].elo : 0));
    state.preset = enough || 'max'; $('difficulty').value = state.preset;
  }
  coachOff(); // a stamp is won without help
  startGame('standard', 518, s.side, { opening: id, openingHow: 'play', customOpening: custom });
  flash(`Win with the ${name} to get its stamp, without hints, take-backs, evaluation or coach mode.`, false, 6000);
}
// ?study=<id> (from the opening study): a game that goes into the opening the player has learned. Any move is allowed.
function startForStudy(s) {
  const custom = { id: 'study-' + s.id, name: s.name, side: s.side, start: s.start, lines: s.lines };
  addCustomOpening(custom);
  startGame('standard', 518, s.side, { opening: custom.id, openingHow: 'play', customOpening: custom });
}
// ---------------------------------------------------------------- share a win as a picture (win-card.js)
// The other player in a review, for its pictures and films: a named bot by its name.
const rivalName = rv => rivalOf(rv.preset, rv.extra);
const gameExtra = () => ({ resumedAt: state.resumedAt || undefined, bot: state.bot, coachName: state.bot === 'coach' && myCoach ? myCoach.name : undefined, ladder: state.ladder, story: state.story, legend: state.legend, past: state.past, odds: state.odds, find: !!state.find });
let lastWin = null; // the reviewed game on the board, so its accuracy is still there after closing the review
let winAfterReview = false;
const wonReview = rv => !!(rv && rv.done && rv.mine && !rv.fixing && (rv.gameId || !rv.names) && rv.outcome && rv.outcome.winner === rv.player);
const wonGame = () => !state.fix && !review && !exploring() && !human() && !!derived.outcome && derived.outcome.winner === state.player && state.moves.length > 0;
function winOf(g, history, pos, outcome, ex, accuracy) {
  return { pos, player: g.player, last: history.length ? history[history.length - 1].uci : null, you: g.you || (me ? me.username : 'I'), opponent: beatenName(g.preset, ex),
    note: ex.odds && ex.odds !== 'none' && ODDS[ex.odds] ? ODDS[ex.odds].label.replace('Stockfish', 'bot started') : '', moves: history.filter(h => h.color === g.player).length,
    termination: outcome.termination, variant: g.variant === 'standard' ? '' : VARIANTS[g.variant].label, accuracy };
}
function shareReviewedWin(rv) {
  openWinCard(winOf(rv, rv.history, rv.positions[rv.positions.length - 1], rv.outcome, rv.extra || {}, rv.acc[rv.player]));
}
const gameKey = (startFen, history) => startFen + '|' + history.map(h => h.uci).join(' ');
// The game review may already have started by itself: then its accuracy is on the way, or there.
function addAccuracy() {
  if (wonReview(review)) return shareReviewedWin(review);
  winAfterReview = true;
  if (!review) $('review-btn').click();
}
function shareWin() {
  if (!wonGame()) return;
  if (lastWin && lastWin.key === gameKey(state.startFen, derived.history)) { shareReviewedWin(lastWin.rv); return; }
  openWinCard(winOf(state, derived.history, derived.pos, derived.outcome, gameExtra(), null),
    { addAccuracy: me ? addAccuracy : null }); // reviews need an account
}
// Hand a finished review to the GIF maker: the positions, each move's label (brilliant, book…) and the evaluation.
let gifAfterReview = false;
function gifHandoff(rv) {
  const bot = rivalName(rv);
  const you = rv.you || (me ? me.username : 'You');
  const names = rv.names ? [rv.names.white, rv.names.black] : rv.player === 'black' ? [bot, you] : [you, bot];
  const o = rv.outcome;
  const result = o ? (o.winner === 'white' ? '1-0' : o.winner === 'black' ? '0-1' : '½-½') : '';
  // Evaluation from White's side for every position: win chance (0-100) and a short score like +1.4 or M3.
  const evals = rv.positions.map((p, i) => {
    const r = rv.results[i]; if (!r) return null;
    const flip = p.turn === 'white' ? 1 : -1, w = p.turn === 'white' ? r.w : 100 - r.w;
    let txt = '';
    if (r.end) txt = r.end === 'draw' ? '½' : r.end === 'white' ? '1-0' : '0-1';
    else if (r.sc && r.sc.type === 'mate') txt = (r.sc.value * flip > 0 ? '' : '-') + 'M' + Math.abs(r.sc.value);
    else if (r.sc) { const v = r.sc.value * flip / 100; txt = (v > 0 ? '+' : '') + (Math.abs(v) >= 10 ? Math.round(v) : v.toFixed(1)); }
    return { w: Math.round(w * 10) / 10, txt };
  });
  const data = { v: 1, t: Date.now(), white: names[0], black: names[1], name: rv.name || '', result, variant: rv.variant || 'standard',
    flip: rv.player === 'black' && !rv.names, fens: rv.positions.map(p => makeFen(p.toSetup())), last: rv.history.map(h => h.uci),
    labels: rv.history.map(h => `${h.moveNumber}${h.color === 'black' ? '…' : '.'} ${h.san}`), sans: rv.history.map(h => h.san),
    cls: rv.moves.map(m => m ? m.cls : null), evals };
  try { localStorage.setItem('cb-gif-review', JSON.stringify(data)); } catch (e) { flash('Could not pass the game to the GIF maker (storage is full or blocked).'); return; }
  // From "With review" on /gif: Back goes to the GIF maker again, not to this review, which would send them here once more.
  if (new URLSearchParams(location.search).get('gif') === '1') location.replace('/gif?from=review'); else location.href = '/gif?from=review';
}
// at: the move to start at (how many half-moves have been played), instead of the end of the game.
async function openSavedGame(id, show = null, at = null) {
  try {
    const r = await fetch('/api/games/' + encodeURIComponent(id), { credentials: 'same-origin' });
    if (!r.ok) { flash('Could not open that game.'); ensureEngine(); return; }
    const g = (await r.json()).game;
    if (!VARIANTS[g.variant]) { flash('Review is not available for this game type.'); history.replaceState(null, '', '/board'); ensureEngine(); return; }
    const ending = g.termination ? { winner: g.result === 'draw' ? null : (g.result === 'win' ? g.player_color : opposite(g.player_color)), termination: g.termination } : null;
    const ex = parseExtra(g.extra);
    startReview({ variant: VARIANTS[g.variant] ? g.variant : 'standard', startFen: g.start_fen, moves: g.moves, player: g.player_color, names: ex.names || null,
      preset: g.preset, tc: g.time_control || 'none', opening: g.opening, outcome: ending, you: g.username,
      gameId: g.id, date: Number(g.created_at), mine: !!g.mine, notes: g.notes || [], share: g.share || null, name: g.name || null, extra: ex, show: g.mine ? show : null, at });
  } catch (e) { flash('Could not open that game.'); ensureEngine(); }
}

function renderReviewPanel() {
  const rv = review;
  $('review-wrap').hidden = !rv;
  if (!rv) return;
  renderReviewName(rv);
  renderFixOffer(rv);
  const engine = currentEngine();
  $('rv-progress-wrap').hidden = rv.done;
  $('rv-progress').style.width = Math.round((rv.progress || 0) * 100) + '%';
  $('rv-progress-text').textContent = engine && engine.failed ? 'Could not load the engine for review. Please refresh.'
    : !engineIsReady() ? 'Loading Stockfish…' : rv.phase === 'verify' ? `Double-checking the key moves… ${Math.round((rv.progress || 0) * 100)}%` : `Analysing every move… ${Math.round((rv.progress || 0) * 100)}%`;
  $('rv-summary').hidden = !rv.done;
  if (!rv.done) return;
  $('rv-gif').onclick = () => gifHandoff(rv);
  $('rv-win').hidden = !wonReview(rv);
  $('rv-win').onclick = () => shareReviewedWin(rv);
  renderReport(rv);
  renderReviewTools(rv);
  const L = rv.learn, le = $('rv-learn');
  le.hidden = !L;
  if (L) {
    const n = L.count, s = n === 1 ? '' : 's';
    le.innerHTML = L.state === 'none' ? (L.mistakes ? '🧠 Your mistakes in this game had no single clear answer, so none of them is saved to practise.' : '🧠 No mistakes or blunders to practise from this game. Well played!')
      : L.state === 'saving' ? `🧠 Saving your ${n} mistake${s} to practise…`
      : L.state === 'error' ? `🧠 Couldn't save your mistake${s} right now (are you online?).`
      : `🧠 <b>${n} mistake${s}</b> from this game saved${L.repeated ? ` (${L.repeated} you'd made before)` : ''}. ${me && me.pro
        ? `<a href="/puzzles?mode=mistakes">My mistakes</a> asks you again tomorrow, then after a week and a month.`
        : `With <a href="/pro">⭐ Pro</a> ${n === 1 ? 'it comes' : 'they come'} back as ${n === 1 ? 'a puzzle' : 'puzzles'} until you get ${n === 1 ? 'it' : 'them'} right.`}`;
  }
  const you = rv.player, sf = opposite(rv.player);
  const f = v => (v == null ? '–' : v.toFixed(1) + '%');
  $('rv-acc-you').textContent = f(rv.acc[you]);
  $('rv-acc-sf').textContent = f(rv.acc[sf]);
  const bot = rivalName(rv).replace(/ \d+$| \(\d+\)$/, '');
  const nm = c => (rv.names ? rv.names[c] : c === rv.player ? 'Your' : bot);
  const accLabel = c => (rv.names[c] === sideName(c) ? `${sideName(c)} accuracy` : `${rv.names[c]} (${sideName(c)}) accuracy`);
  $('rv-acc-you-l').textContent = rv.names ? accLabel(you) : 'Your accuracy';
  $('rv-acc-sf-l').textContent = rv.names ? accLabel(sf) : bot + ' accuracy';
  $('rv-h-you').textContent = rv.names ? 'White' : 'You';
  $('rv-h-sf').textContent = rv.names ? 'Black' : bot;
  const counts = { white: {}, black: {} };
  rv.moves.forEach((m, i) => { const c = rv.history[i].color; counts[c][m.cls] = (counts[c][m.cls] || 0) + 1; });
  $('rv-counts').innerHTML = CLASS_ORDER.map(k => `<tr><td><span class="badge" style="background:${CLASSES[k].color}">${CLASSES[k].sym}</span> ${CLASSES[k].label}</td>
    <td class="n">${counts[you][k] || 0}</td><td class="n">${counts[sf][k] || 0}</td></tr>`).join('');
  // Evaluation graph: White's winning chances over the game.
  const n = rv.results.length;
  const pts = rv.results.map((r, i) => {
    const wWhite = rv.positions[i].turn === 'white' ? r.w : 100 - r.w;
    return [(n > 1 ? (i / (n - 1)) * 100 : 50), 40 - (wWhite / 100) * 40];
  });
  const line = pts.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' ');
  const cur = pts[rv.idx] || pts[pts.length - 1];
  $('rv-graph').innerHTML = `<polygon points="0,40 ${line} 100,40" fill="#f2f2f2" opacity=".9"/>
    <line x1="0" y1="20" x2="100" y2="20" stroke="#888" stroke-width=".3"/>
    ${cur ? `<line x1="${cur[0]}" y1="0" x2="${cur[0]}" y2="40" stroke="var(--hint)" stroke-width=".8"/>` : ''}`;
  let note;
  if (rv.idx > 0) {
    const h = rv.history[rv.idx - 1], m = rv.moves[rv.idx - 1];
    const who = rv.names ? rv.names[h.color] : h.color === rv.player ? 'You' : bot;
    const c = CLASSES[m.cls];
    note = `<b>${h.moveNumber}${h.color === 'black' ? '…' : '.'} ${h.san}</b> <span class="badge" style="background:${c.color}">${c.sym}</span> ${who}: <b>${c.label}</b>`;
    if (m.bestSan && !['best', 'brilliant', 'great', 'book'].includes(m.cls)) note += ` · Best was <b>${m.bestSan}</b> (marked on the board)`;
    if (m.why) note += `<div class="why">${m.why.replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]))}</div>`;
    if (m.idea) note += me && me.pro ? `<div class="why idea">💡 ${escH(m.idea)}</div>`
      : `<div class="why idea locked">💡 There’s a tactic behind this move. <a href="/pro">⭐ Pro</a> explains it.</div>`;
    if (m.cls === 'brilliant') note += `<button class="card-btn" data-card="${rv.idx - 1}">📸 Share this brilliant move as a picture</button>`;
  } else note = 'Start position. Use ▶ or tap a move.';
  $('rv-note').innerHTML = note;
  renderExplain(rv);
  $('rv-note').onclick = e => { const b = e.target.closest('[data-card]'); if (b) shareBrilliantCard(rv, +b.dataset.card).catch(() => flash('Could not make the picture.')); };
}

// The questions under a move of normal chess ("Why was my move bad?"), see explain.js.
function renderExplain(rv) {
  const i = rv.idx - 1, on = i >= 0 && rv.rules === 'chess', you = reviewIsMine(rv) ? rv.player : null;
  showExplain($('rv-explain'), on ? [rv.gen, i, rv.flipped, !!(me && me.pro)].join() : '', on ? { ...rv, i, you, pro: !!(me && me.pro) } : null, async pos => {
    const res = await ensureEngine(rv.variant).search({ variant: VARIANTS[rv.variant].uci, c960: !!VARIANTS[rv.variant].c960, position: 'fen ' + makeFen(pos.toSetup()), skill: 20, limit: false, multipv: 1, ms: 700, depth: null });
    return res && readSearch(pos, res);
  });
}

// ---------------------------------------------------------------- rendering

function render() {
  const rv = review;
  const variantKey = rv ? rv.variant : state.variant;
  const v = VARIANTS[variantKey];
  const pos = rv ? rv.positions[rv.idx] : derived.pos;
  if (asked && !waiting()) asked = null; // the game went on, or another one began
  const history = rv ? rv.history : derived.history;
  const outcome = rv ? (rv.idx === rv.history.length ? rv.outcome : null) : derived.outcome;
  const flipped = rv ? rv.flipped : state.flipped;
  const player = rv ? rv.player : state.player;
  const engine = currentEngine();
  const board = $('board');
  board.classList.toggle('flipped', flipped);
  const last = rv ? (rv.idx > 0 ? history[rv.idx - 1] : null) : (history.length ? history[history.length - 1] : null);
  const checkSq = v.rules !== 'antichess' && !asked && pos.isCheck() ? pos.board.kingOf(pos.turn) : undefined;
  const hm = !rv && hintMove && hintMove !== 'pending' ? parseUci(hintMove) : null;
  let bestSq = null;
  if (rv && rv.done && rv.idx > 0) {
    const m = rv.moves[rv.idx - 1];
    if (m && m.best && m.bestSan && !['best', 'brilliant', 'great', 'book'].includes(m.cls)) bestSq = parseUci(m.best);
  }
  const shown = rv ? pos.board : shownBoard();
  // The ratings of your last move and the opponent's, on the pieces that moved (gone once that piece is taken).
  const badges = new Map();
  for (const R of rv ? [] : [lastRating(), lastRating(opposite(state.player))].filter(Boolean).sort((x, y) => x.ply - y.ply)) { // a recapture's badge wins
    const at = parseUci(history[R.ply].std).to;
    if (!premoves.some(m => m.from === at || m.to === at)) badges.set(at, { color: history[R.ply].color, c: CLASSES[R.cls] });
  }
  const frag = document.createDocumentFragment();
  for (let vr = 0; vr < 8; vr++) {
    for (let vf = 0; vf < 8; vf++) {
      const rank = flipped ? vr : 7 - vr;
      const file = flipped ? 7 - vf : vf;
      const sq = rank * 8 + file;
      const el = document.createElement('div');
      el.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark');
      el.dataset.sq = makeSquare(sq);
      if (last && (sq === last.from || sq === last.to) && !bfHidesMoves()) el.classList.add('last');
      if (sq === selected && !rv) el.classList.add('sel');
      if (!rv) { if (sq === preSel) el.classList.add('pre'); markPremoves(el, sq, premoves); if (asked && isAsked(asked.move, sq)) el.classList.add('chosen'); }
      if (!rv && preTargets.has(sq) && !(state.bf && !peek && !derived.outcome)) el.classList.add('pdot');
      if (sq === checkSq) el.classList.add('check');
      if (hm && (sq === hm.from || (hintStage === 2 && sq === hm.to))) el.classList.add('hint');
      if (bestSq && (sq === bestSq.from || sq === bestSq.to)) el.classList.add('best');
      if (v.rules === 'kingofthehill' && (sq === 27 || sq === 28 || sq === 35 || sq === 36)) el.classList.add('hill');
      const p = shown.get(sq);
      if (p && !blindHides(p, rv)) {
        const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${pieceImg(p.color, p.role)}")`; el.appendChild(pc);
        if (press && press.ghost && press.sq === sq) pc.style.opacity = '0.25'; // it is being dragged
      }
      if (!rv && targets.has(sq) && !(state.bf && !peek && !derived.outcome)) el.classList.add(p && p.color !== pos.turn ? 'cap' : 'dot');
      const mark = badges.get(sq);
      if (mark && p && p.color === mark.color && !blindHides(p, rv)) { const s = document.createElement('span'); s.className = 'sq-rate'; s.style.background = mark.c.color; s.textContent = mark.c.sym; s.title = mark.c.label; el.appendChild(s); }
      if (vf === 0) { const s = document.createElement('span'); s.className = 'coord r'; s.textContent = rank + 1; el.appendChild(s); }
      if (vr === 7) { const s = document.createElement('span'); s.className = 'coord f'; s.textContent = 'abcdefgh'[file]; el.appendChild(s); }
      frag.appendChild(el);
    }
  }
  const ask = asked && !asked.going ? asked : null;
  if (showConfirm) showConfirm(!!settings.confirmMoves && !rv && !outcome && !exploring(), ask, ask && sanOf(pos, ask.move));
  // Hidden pieces (blindfold) are not named either.
  keys.draw(frag, flipped, sq => {
    const p = shown.get(sq), to = !rv && !(state.bf && !peek && !derived.outcome) && (targets.has(sq) || preTargets.has(sq));
    return squareName(sq, p && !blindHides(p, rv) ? p : null) + (!rv && (sq === selected || sq === preSel) ? ' · picked up' : to ? ' · can move here' : '');
  });
  maybeAnimate(board, last, flipped, rv ? 'r' + rv.idx : history.length + ':' + state.moves.join(''));

  // status line
  let status;
  const rival = rv ? (rv.extra && !/^Stockfish/.test(rivalName(rv)) ? rivalName(rv).replace(/ \(\d+\)$/, '') : 'Stockfish') : currentBot() ? currentBot().name : 'Stockfish'; // in a review: who that game was against
  const twoNames = rv ? !!rv.names : human();
  if (rv) {
    const won = w => (rv.names ? `${rv.names[w]} won` : w === player ? 'You won' : `${rival} won`);
    status = !rv.done ? 'Game review — analysing…'
      : 'Game review' + (rv.outcome ? ` — ${rv.outcome.winner ? won(rv.outcome.winner) : 'Draw'} (${rv.outcome.termination})` : '');
  } else if (outcome) {
    const who = outcome.winner ? (exploring() ? `${state.explore.names[outcome.winner]} wins` : human() ? `${sideName(outcome.winner)} wins` : outcome.winner === player ? 'You win' : `${rival} wins`) : 'Draw';
    status = `${who} — ${outcome.termination} (${resultString(outcome)})`;
  } else if (engine && engine.failed) status = 'Could not load the engine for ' + v.label + '. Press “Start new game” to try again, or refresh the page.';
  else if (!engineIsReady() && !inPractice()) status = v.engine === 'fairy' ? 'Loading the ' + v.label + ' engine…' : 'Loading Stockfish…';
  else if (thinking) status = inPractice() ? 'Stockfish plays a book move…' : `${rival} is thinking…`;
  else status = (human() ? `${sideName(pos.turn)} to move` : pos.turn === player ? 'Your move' : `${rival}'s move`) + (checkSq !== undefined ? ' — check!' : '');
  if (!rv && !outcome) status += premoveNote(premoves);
  if (!rv && exploring()) {
    const ex = state.explore;
    const onGame = exploreSplit() >= ex.idx;
    if (!outcome && onGame && ex.idx === ex.game.length && ex.result) status = `Game over — ${ex.result === '1-0' ? ex.names.white + ' won' : ex.result === '0-1' ? ex.names.black + ' won' : 'Draw'} (${ex.result.replace('1/2-1/2', '½-½')})`;
    status = 'Explorer · ' + status;
  }
  $('status').textContent = status;
  keys.say(rv || human() ? '' : outcome ? status : last && last.color !== player ? `${rival} played ${/^en/.test(document.documentElement.lang) ? spoken(last.san) : last.san}` : '', history.length);
  $('status').classList.toggle('over', !!outcome && !rv);
  let label = (rv ? 'Reviewing: ' : '') + (variantKey === 'chess960' && !rv && state.posId >= 0 ? `Chess960 #${state.posId} · ${chess960BackRank(state.posId).toUpperCase()}`
    : v.c960 && !rv && state.posId >= 0 ? `${v.label} #${state.posId}` : v.label);
  if (!rv && state.odds && state.odds !== 'none' && state.variant === 'standard') label += ' · ' + ODDS[state.odds].label;
  if (v.rules === '3check' && pos.remainingChecks) {
    const rc = pos.remainingChecks;
    label += twoNames ? ` · Checks left: White ${rc.white}, Black ${rc.black}` : ` · Checks left: You ${rc[player]}, ${rival} ${rc[opposite(player)]}`;
  }
  if (!rv && clockOn()) label += ` · ${tcName(state.tc)}`;
  if (!rv && !human() && Number.isInteger(state.ladder)) label += ` · 🪜 Ladder rung ${state.ladder + 1}`;
  if (!rv && state.find) label += ' · 🪞 Find my Elo';
  if (!rv && !human() && me) { const why = unratedReason(); label += why ? ` · Unrated (${why})` : ['standard', 'chess960'].includes(state.variant) ? ' · Rated' : ` · Rated (${v.label} rating)`; }
  const startFenNow = rv ? rv.startFen : state.startFen;
  if (v.rules === 'chess' && startFenNow === STANDARD_FEN) {
    const on = openingFor(history.slice(0, rv ? rv.idx : history.length).map(h => h.san));
    if (on && !bfHidesMoves()) label += ` · ${on.eco} ${on.name}`;
  }
  $('pos-label').textContent = label + (rv && rv.names ? ` · ${rv.names.white} – ${rv.names.black}`
    : !rv && exploring() ? ` · ${state.explore.names.white} – ${state.explore.names.black}${state.explore.event ? ' · ' + state.explore.event : ''}`
    : twoNames ? ' · Two players' : ` · You play ${player}`);
  const op = !rv && openingById(state.opening);
  let goalText = v.goal || '';
  if (op && state.openingHow === 'play') goalText = openingWords(op.name);
  else if (op) {
    goalText = state.bookOff ? `Book moves stopped${state.moves.length ? ` after ${Math.ceil(state.moves.length / 2)} ${Math.ceil(state.moves.length / 2) === 1 ? 'move' : 'moves'} of the ${op.name}` : ''}. Now play on against Stockfish.`
      : derived.book && derived.book.children.size
      ? `Opening practice: ${op.name} — find the book move for ${op.side === 'white' ? 'White' : 'Black'}. Mistakes: ${state.bookMistakes}`
      : `✓ ${op.name} complete with ${state.bookMistakes} mistake${state.bookMistakes === 1 ? '' : 's'}. Now play on against Stockfish.`;
  }
  $('goal').hidden = !goalText || !!rv;
  $('goal').textContent = goalText;
  $('goal').classList.toggle('two', !!op && state.openingHow === 'play');
  $('stop-book').hidden = !(!rv && inPractice() && !derived.outcome);

  // captured pieces / crazyhouse pockets
  const topColor = flipped ? 'white' : 'black';
  const botColor = opposite(topColor);
  // Ratings next to the names while playing: yours (CheckBlitz rating) and the bot's Elo.
  const myTag = () => !myRating ? '' : myRating.games ? ` <span class="elo" title="Your CheckBlitz rating">${myRating.rating}${myRating.provisional ? '?' : ''}</span>`
    : ' <span class="elo" title="Finish a rated game against Stockfish to get a rating">No rating yet</span>';
  const botTag = () => ` <span class="elo" title="Bot strength (Elo)">${state.preset === 'max' ? 'Max' : DIFFICULTY[state.preset] ? DIFFICULTY[state.preset].elo : ''}</span>`;
  const name = c => (rv && rv.names ? escH(rv.names[c]) : !rv && exploring() ? escH(state.explore.names[c]) : !rv && human() ? escH(sideName(c))
    : c === player ? (me ? escH(me.username) : 'You') + (!rv ? myTag() : '')
    : rv ? escH(rival) : (currentBot() ? `${currentBot().icon} ${escH(currentBot().name)} <span class="elo">${currentBot().elo}</span>` : 'Stockfish' + botTag()));
  if (pos.pockets) {
    const pocketHtml = c => {
      const side = pos.pockets[c];
      let h = '';
      for (const role of ['queen', 'rook', 'bishop', 'knight', 'pawn']) {
        const n = side[role];
        if (!n) continue;
        const mine = !rv && (human() || c === state.player) && c === pos.turn;
        h += `<button class="pk${selectedDrop === role && mine ? ' on' : ''}" data-role="${role}" ${mine ? '' : 'disabled'} style="background-image:url('${pieceImg(c, role)}')" aria-label="${role}">${n > 1 ? `<i>${n}</i>` : ''}</button>`;
      }
      return `<span class="who">${name(c)}</span>` + (h || '<span class="muted">pocket empty</span>');
    };
    $('cap-top').innerHTML = pocketHtml(topColor);
    $('cap-bot').innerHTML = pocketHtml(botColor);
    for (const b of document.querySelectorAll('.pk:not([disabled])')) b.onclick = e => { onPocket(b.dataset.role); if (!e.detail && selectedDrop) keys.focus(); }; // pressed with the keyboard: on to the board
  } else {
    const mat = materialInfo(pos, countPieces(rv ? rv.positions[0] : derived.positions[0]));
    const capRow = (roles, color) => roles.map(r => `<span class="cp" style="background-image:url('${pieceImg(color, r)}')"></span>`).join('');
    const capBy = c => (c === 'white' ? capRow(mat.byWhite, 'black') : capRow(mat.byBlack, 'white'));
    const adv = c => { const d = c === 'white' ? mat.diff : -mat.diff; return d > 0 && v.rules !== 'antichess' ? `<b>+${d}</b>` : ''; };
    $('cap-top').innerHTML = `<span class="who">${name(topColor)}</span>${capBy(topColor)}${adv(topColor)}`;
    $('cap-bot').innerHTML = `<span class="who">${name(botColor)}</span>${capBy(botColor)}${adv(botColor)}`;
  }
  renderClocks();

  // move list (with review badges)
  const ml = $('moves');
  ml.classList.toggle('reviewing', !!rv);
  let html = '';
  for (let i = 0; i < history.length; i++) {
    const h = history[i];
    if (h.color === 'white' || i === 0) html += `<span class="num">${h.moveNumber}.${h.color === 'black' ? '..' : ''}</span>`;
    let badge = '';
    if (rv && rv.done && rv.moves[i]) { const c = CLASSES[rv.moves[i].cls]; badge = `<span class="badge" style="background:${c.color}" title="${c.label}">${c.sym}</span>`; }
    else if (!rv && !human() && state.ratings && state.ratings[i] && CLASSES[state.ratings[i].cls]) badge = ratingBadge(state.ratings[i].cls);
    const cls = rv ? (i === rv.idx - 1 ? ' at' : '') : (i === history.length - 1 ? ' cur' : '');
    html += `<span class="mv${cls}" data-i="${i}">${h.san}${badge}</span>`;
  }
  if (!rv && exploring()) {
    // whole line, with moves ahead of the board dimmed and your own moves marked
    const ex = state.explore;
    const lr = replay(state.startFen, ex.line, VARIANTS[state.variant].rules);
    const split = exploreSplit();
    html = '';
    lr.history.forEach((h, i) => {
      if (h.color === 'white' || i === 0) html += `<span class="num">${h.moveNumber}.${h.color === 'black' ? '..' : ''}</span>`;
      html += `<span class="mv${i === ex.idx - 1 ? ' at' : ''}${i >= ex.idx ? ' ahead' : ''}${i >= split ? ' own' : ''}" data-i="${i}">${h.san}</span>`;
    });
  }
  if (!rv && bfHidesMoves()) html = `<span class="muted">Moves are hidden at level 5 (${history.length} played). Keep the game in your head!</span>`;
  ml.innerHTML = html || '<span class="muted">No moves yet.</span>';
  ml.classList.toggle('exploring', !rv && exploring());
  if (!rv && exploring()) {
    for (const el of ml.querySelectorAll('.mv')) el.onclick = () => exploreGo(+el.dataset.i + 1);
    const at = ml.querySelector('.mv.at');
    ml.scrollTop = at ? at.offsetTop - ml.offsetTop - 40 : 0;
  } else if (rv) {
    for (const el of ml.querySelectorAll('.mv')) el.onclick = () => reviewGo(+el.dataset.i + 1);
    const at = ml.querySelector('.mv.at');
    if (at) ml.scrollTop = at.offsetTop - ml.offsetTop - 40;
  } else ml.scrollTop = ml.scrollHeight;

  // evaluation (hidden in review and in timed games)
  const showEval = state.showEval && !rv && !clockOn();
  $('eval-wrap').hidden = !showEval;
  // During a game its moves come first and the form for another game after them; before and after a game it is the other way round.
  { const m = $('moves-card'), first = playing() && !!state.moves.length;
    if (first !== (m.nextElementSibling === $('new-card'))) { if (first) $('new-card').before(m); else $('eval-wrap').after(m); } }
  if (showEval) {
    const a = analysis && analysis.forPly === state.moves.length ? analysis : null;
    let whiteShare = 50, txt = '…', desc = thinking ? 'Waiting for Stockfish…' : 'Analysing…';
    if (a && a.eval) {
      const ev = a.eval;
      if (ev.type === 'mate') {
        const winner = ev.winner || (ev.value > 0 ? 'white' : ev.value < 0 ? 'black' : null);
        whiteShare = winner === 'white' ? 100 : winner === 'black' ? 0 : 50;
        txt = ev.value === 0 ? (winner ? (winner === 'white' ? '1-0' : '0-1') : '½-½') : formatEval(ev);
        desc = ev.value === 0 ? (outcome ? outcome.termination : 'Game over') : describeEval(ev);
      } else {
        whiteShare = 50 + 50 * (2 / (1 + Math.exp(-0.004 * ev.value)) - 1);
        txt = formatEval(ev); desc = outcome ? outcome.termination : describeEval(ev);
      }
    }
    $('eval-fill').style.width = whiteShare.toFixed(1) + '%';
    $('eval-num').textContent = txt;
    $('eval-desc').textContent = desc;
    $('lines').innerHTML = a && a.lines.length
      ? a.lines.map(l => `<div class="line"><span class="ev">${formatEval(l.eval)}</span><span class="pv">${l.pv.join(' ')}</span></div>`).join('')
      : '';
  }
  renderReviewPanel();
  renderReviewBar();

  // buttons
  const ex = !rv && exploring() ? state.explore : null;
  $('game-btns').hidden = !!rv || !!ex;
  $('tb-btn').hidden = VARIANTS[state.variant].rules !== 'chess' || [...derived.pos.board.occupied].length > 7;
  $('rv-nav').hidden = !rv;
  $('ex-nav').hidden = !ex;
  $('ex-note').hidden = true;
  if (ex) {
    const split = exploreSplit();
    $('ex-prev').disabled = $('ex-first').disabled = ex.idx === 0;
    $('ex-next').disabled = $('ex-last').disabled = ex.idx === ex.line.length;
    $('ex-back').hidden = split >= ex.line.length && ex.line.length === ex.game.length;
    setLabel($('ex-review'), split === ex.line.length && ex.line.length === ex.game.length ? 'Review game' : 'Review this line');
    $('ex-review').disabled = !ex.line.length;
    let note = '';
    if (ex.idx === 0 && ex.intro) note = ex.intro;
    else if (ex.idx > 0 && split >= ex.idx && ex.notes[ex.idx - 1]) note = ex.notes[ex.idx - 1];
    if (split < ex.idx) note = `You're exploring your own moves from move ${Math.floor(split / 2) + 1}. Tap “Back to game” to return to the game.`;
    if (note) { $('ex-note').textContent = note; $('ex-note').hidden = false; }
  }
  $('hint').disabled = coachBusy || !myTurn() || !!state.find || (!engineIsReady() && !inPractice());
  renderBlind();
  setLabel($('hint'), hintMove === 'pending' ? 'Thinking…' : hintMove && hintStage === 1 ? 'Show move' : 'Hint');
  showCoach();
  renderCoachTalk();
  renderLadderNote();
  renderFixNote();
  $('undo').disabled = !state.moves.length || clockOn() || !!state.resigned || !!state.flag || !!state.find;
  { const cb = $('coach-btn'); if (cb) { cb.classList.toggle('on', !!settings.coach); setLabel(cb, settings.coach ? '🎓 Coach: on' : '🎓 Coach'); cb.hidden = human() || !!review || coachGame() || !!state.find; } }
  $('resign').hidden = !!derived.outcome;
  $('resign').disabled = !state.moves.length;
  $('review-btn').hidden = !derived.outcome || !state.moves.length;
  $('win-btn').hidden = !wonGame();
  $('fix-btn').hidden = !lostGame() || !!state.fix; // in a game that is being fixed, the note above the board has "Try again"
  $('fix-btn').disabled = !!fixing;
  setLabel($('fix-btn'), fixing ? 'Looking for the move…' : '🛠 Fix my game');
  if (restFor && (restFor !== state.gid || !derived.outcome || exploring())) { restFor = null; hideRest($('rest-note')); }
  if (rv) {
    $('rv-prev').disabled = $('rv-first').disabled = rv.idx === 0;
    $('rv-next').disabled = $('rv-last').disabled = rv.idx === rv.history.length;
  }
}

// ---------------------------------------------------------------- tap & drag input on the board
let keys = null; // the board for the keyboard and screen readers (board-keys.js)
let press = null; // { sq, x, y, ghost, wasSelected, id }
function squareAt(x, y) {
  const el = document.elementFromPoint(x, y);
  const sqEl = el && el.closest && el.closest('#board .sq');
  return sqEl ? parseSquare(sqEl.dataset.sq) : undefined;
}
function setupBoardInput() {
  const board = $('board');
  keys = boardKeys(board, sq => { if (!review) onSquare(sq); });
  showConfirm = confirmBar($('cap-bot').parentElement, keys, confirmYes, () => { dropAsked(); render(); });
  board.addEventListener('pointerdown', e => {
    if (review || e.button > 0) return;
    const sq = squareAt(e.clientX, e.clientY);
    if (sq === undefined) return;
    press = { sq, x: e.clientX, y: e.clientY, ghost: null, wasSelected: selected === sq || preSel === sq, id: e.pointerId, picked: false };
    if (premoveFiring || whileAsked(sq)) { press = null; return; }
    if (canPremove()) { // picking up a piece for a pre-move
      const mine = shownBoard().get(sq);
      if (!mine || mine.color !== state.player || (preSel !== null && preTargets.has(sq))) return;
      if (preSel !== sq) { clearSelection(); pickPremove(sq); render(); }
      press.picked = true;
      try { board.setPointerCapture(e.pointerId); } catch (err) {}
      return;
    }
    const p = derived.pos.board.get(sq);
    if (myTurn() && p && p.color === derived.pos.turn && !(selected !== null && targets.has(sq) && sq !== selected)) {
      if (selected !== sq) { clearSelection(); selected = sq; targets = computeTargets(sq); render(); }
      press.picked = true;
      try { board.setPointerCapture(e.pointerId); } catch (err) {}
    }
  });
  board.addEventListener('pointermove', e => {
    if (!press || !press.picked || press.id !== e.pointerId) return;
    if (!press.ghost && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) {
      const p = shownBoard().get(press.sq);
      if (!p) return;
      const size = board.getBoundingClientRect().width / 8;
      const g = document.createElement('div');
      g.className = 'drag-ghost';
      g.style.width = g.style.height = size + 'px';
      g.style.backgroundImage = `url("${pieceImg(p.color, p.role)}")`;
      document.body.appendChild(g);
      press.ghost = g;
      const from = board.querySelector(`.sq[data-sq="${makeSquare(press.sq)}"] .pc`);
      if (from) from.style.opacity = '0.25';
    }
    if (press.ghost) {
      const size = parseFloat(press.ghost.style.width);
      press.ghost.style.transform = `translate(${e.clientX - size / 2}px, ${e.clientY - size / 2}px)`;
    }
  });
  const finish = e => {
    if (!press || press.id !== e.pointerId) return;
    const pr = press; press = null;
    try { board.releasePointerCapture(e.pointerId); } catch (err) {}
    const target = squareAt(e.clientX, e.clientY);
    if (pr.ghost) {
      pr.ghost.remove();
      if (target !== undefined && target !== pr.sq && (canPremove() ? preTargets : targets).has(target)) { markDragDrop(); onSquare(target); }
      else render();
      return;
    }
    if (target !== pr.sq) return;
    if (pr.picked && !pr.wasSelected) return; // first tap just picks the piece up
    onSquare(target);
  };
  board.addEventListener('pointerup', finish);
  // The right mouse button calls the pre-moves off.
  board.addEventListener('contextmenu', e => { if (e.pointerType === 'touch') return; if (waiting() && !asked.going) { e.preventDefault(); dropAsked(); render(); } else if (premoves.length && canPremove()) { e.preventDefault(); clearPremoves(); render(); } });
  board.addEventListener('pointercancel', e => { if (press && press.ghost) press.ghost.remove(); press = null; render(); });
}

// ---------------------------------------------------------------- account bar (only when served by the CheckBlitz server)
let askingMe = null;
const setupUserBar = () => askingMe || (askingMe = askWhoPlays().finally(() => { askingMe = null; }));
async function askWhoPlays() {
  try {
    const r = await fetch('/api/me', { credentials: 'same-origin' });
    if (!r.ok && r.status !== 401) { meUnknown = true; return; } // a server error says nothing about who this is
    if (!r.ok) { meUnknown = false; guestMode(); return; }
    me = (await r.json()).user; meUnknown = false;
    // The first page after logging in opens before it knows who this is. No move of theirs yet: the game begins with this account.
    if (state.begunBy !== String(me.id) && !derived.history.some(h => h.color === state.player)) state.begunBy = String(me.id);
  } catch (e) { meUnknown = true; return; }
  if (!me) return;
  // The menu bar at the top (src/nav.html) shows the account menu; the rating and streak chips are filled in here.
  if (window.cbNavReady) window.cbNavReady(me);
  loadMyRating(); loadProgress(); loadNews();
  if (state.saveFailed && !human() && derived.outcome && (!ofVisitor(state.saveKey) || endedHere === state.saveKey)) saveGameToServer(); // a finished game that could not be saved last time
  sendKept();
  scheduleBackgroundReview(20000);
  render();
}

// ---------------------------------------------------------------- boot
function fillSelect(sel, obj, value) {
  sel.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
  sel.value = value;
}

async function boot() {
  loadSettings();
  applyTheme();
  load();
  recompute();
  turnBoard();
  if (clockOn()) botClockWaits(Date.now());
  setupBoardInput();
  // The opening names (50 KB) wait until the engine has downloaded or 4 seconds have passed, so on a slow
  // phone connection the engine (needed for the bot's first move) gets the bandwidth first.
  { const t0 = Date.now(); const later = () => { if (engineIsReady() || Date.now() - t0 > 4000) loadOpenings().then(() => render()); else setTimeout(later, 250); }; later(); }
  fillSelect($('theme'), THEMES, settings.theme);
  $('theme').onchange = e => { settings.theme = e.target.value; saveSettings(); applyTheme(); };
  window.addEventListener('cb-board-theme', e => { if (THEMES[e.detail]) { settings.theme = e.detail; saveSettings(); applyTheme(); $('theme').value = e.detail; } });
  fillSelect($('pieces'), Object.fromEntries(Object.entries(PIECE_SETS).map(([k, v]) => [k, { label: v.label }])), currentPieceSet());
  $('pieces').onchange = e => window.dispatchEvent(new CustomEvent('cb-piece-set', { detail: e.target.value })); // see below and src/style.js
  window.addEventListener('cb-piece-set', e => { settings.pieces = e.detail; saveSettings(); $('pieces').value = e.detail; render(); renderPieceCredit(); });
  renderPieceCredit();
  { // the same day, night or automatic choice as the 🎨 menu (kept in cb-theme)
    let site = 'dark'; try { site = localStorage.getItem('cb-theme') || 'dark'; } catch (e) {}
    fillSelect($('site-theme'), { dark: { label: 'Night' }, light: { label: 'Day' }, auto: { label: 'Same as this device' } }, site);
    $('site-theme').onchange = e => {
      const v = e.target.value; try { localStorage.setItem('cb-theme', v); } catch (err) {}
      document.documentElement.setAttribute('data-theme', v === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : v);
    };
  }
  fillSelect($('anim'), ANIM_SPEEDS, ANIM_SPEEDS[settings.anim] ? settings.anim : 'normal');
  $('anim').onchange = e => { settings.anim = e.target.value; saveSettings(); };
  fillSelect($('blind'), { off: { label: 'Off' }, opp: { label: "Hide the opponent's pieces" }, all: { label: 'Hide all pieces' } }, settings.blind || 'off');
  $('blind').onchange = e => { settings.blind = e.target.value; saveSettings(); render(); };
  $('blind-btn').onclick = toggleBlindfold;
  $('san-input').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submitTyped(); } });
  $('san-go').onclick = submitTyped;
  const peekOn = e => { e.preventDefault(); if (state.bf) { bfPeek(); return; } peek = true; render(); },
    peekOff = () => { if (state.bf) return; if (peek) { peek = false; render(); } };
  $('peek').addEventListener('pointerdown', peekOn);
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) $('peek').addEventListener(ev, peekOff);
  $('count-past').checked = settings.countPast !== false;
  $('count-past').onchange = e => { settings.countPast = e.target.checked; saveSettings(); if (!settings.countPast) cancelBackgroundReview(); else scheduleBackgroundReview(5000); };
  $('auto-review').checked = settings.autoReview !== false;
  $('auto-review').onchange = e => { settings.autoReview = e.target.checked; saveSettings(); };
  fillSelect($('review-depth'), { quick: { label: 'Quick (about 30 seconds)' }, full: { label: 'Full depth (slower, more accurate)' } }, settings.reviewDepth === 'full' ? 'full' : 'quick');
  $('review-depth').onchange = e => { settings.reviewDepth = e.target.value; saveSettings(); };
  $('premove').checked = settings.premove !== false;
  $('premove').onchange = e => { settings.premove = e.target.checked; saveSettings(); if (!settings.premove) { clearPremoves(); render(); } };
  confirmSwitch($('confirm-moves'), () => { settings.confirmMoves = readSettings().confirmMoves; if (!settings.confirmMoves && asked && !asked.going) dropAsked(); render(); });
  $('volume').value = settings.volume == null ? 100 : settings.volume;
  $('volume').oninput = e => { settings.volume = +e.target.value; saveSettings(); };
  $('volume').onchange = () => playSound('move');
  fillSelect($('sound-set'), SOUND_SETS, soundSet(settings.soundSet));
  $('sound-set').onchange = e => window.cbPickSounds(e.target.value);
  // Picked here or in the account menu, which saves it and lets you hear it.
  const soundsAgain = () => { Object.assign(settings, readSettings()); $('sound').checked = settings.sound !== false; $('volume').value = settings.volume == null ? 100 : settings.volume; $('sound-set').value = soundSet(settings.soundSet); };
  window.addEventListener('cb-sound-set', soundsAgain);
  window.addEventListener('storage', e => { if (e.key === SETTINGS_KEY) soundsAgain(); }); // chosen in another tab: this one must not put the old choice back
  $('sound').checked = settings.sound;
  $('sound').onchange = e => { settings.sound = e.target.checked; saveSettings(); if (settings.sound) playSound('move'); };
  $('autoflip').checked = settings.autoFlip;
  $('autoflip').onchange = e => { settings.autoFlip = e.target.checked; saveSettings(); };
  $('mode').value = state.mode === 'human' ? 'human' : 'engine';
  fillSelect($('difficulty'), DIFFICULTY, state.preset);
  fillSelect($('variety'), VARIETY, state.variety);
  fillSelect($('variant'), VARIANTS, state.variant);
  fillSelect($('tc'), TIME_CONTROLS, state.tc);
  const og = side => OPENINGS.filter(o => o.side === side).map(o => `<option value="${o.id}">${o.name}</option>`).join('');
  $('opening').innerHTML = `<option value="">Any opening</option><optgroup label="As White">${og('white')}</optgroup><optgroup label="As Black">${og('black')}</optgroup>`;
  $('opening').value = state.opening || '';
  $('opening-how').value = state.opening ? state.openingHow : 'play';
  if (openingPlay()) loadHumanBook();
  $('show-eval').checked = state.showEval;
  $('color').value = state.player;
  fillSelect($('odds'), ODDS, state.odds);
  $('tc-min').value = state.customTc.min; $('tc-inc').value = state.customTc.inc;
  $('think').value = state.think;
  $('tb-btn').onclick = () => {
    // It names the best move, like the evaluation: a game against a bot that is still going is unrated after it.
    if (!human() && !review && !derived.outcome) {
      if (state.find) { flash('No tablebase while Echo is finding your Elo: it would give you help.'); return; }
      if ((ratedGame() || variantRatedGame()) && !confirm('The tablebase shows the best move, so it makes this game unrated' + (Number.isInteger(state.ladder) ? ' and a win won’t count for the bot ladder' : '') + '. Open it?')) return;
      state.evalUsed = true; save();
    }
    location.href = '/endgames/tablebase?fen=' + encodeURIComponent(makeFen(derived.pos.toSetup())).replace(/%20/g, '_');
  };
  $('think').onchange = e => { state.think = e.target.value === 'instant' ? 'instant' : 'human'; save(); };
  $('human-openings').checked = state.humanOpenings;
  $('human-openings').onchange = e => { state.humanOpenings = e.target.checked; save(); };
  $('variant').onchange = syncNew; $('opening').onchange = syncNew; $('mode').onchange = syncNew; $('tc').onchange = syncNew;
  // Straight away against the ordinary bot if you haven't moved yet. Otherwise it is the level of the next game: this one is saved, and rated, at the level it was played at.
  $('difficulty').onchange = e => {
    if (currentBot() || human()) return;
    if (!derived.outcome && !state.takebacks && derived.history.every(h => h.color !== state.player)) { state.preset = e.target.value; save(); render(); }
    else if (e.target.value !== state.preset) flash('This is the strength of your next game.');
  };
  fillBots(opponentNow());
  $('bot').onchange = () => { fillStrengths($('difficulty').value); syncNew(); };
  fillStrengths(state.preset); syncNew();
  $('variety').onchange = e => { state.variety = e.target.value; save(); };
  $('show-eval').onchange = e => {
    if (e.target.checked && clockOn() && !review) { e.target.checked = state.showEval = false; save(); flash('No evaluation in a game with a clock. You can see it in the review afterwards.'); return; }
    if (e.target.checked && state.find && !derived.outcome) { e.target.checked = false; flash('No evaluation while Echo is finding your Elo: it would give you help.'); return; }
    // Showing the engine's evaluation during a rated game against a bot makes that game unrated.
    if (e.target.checked && !human() && !review && !derived.outcome && ratedGame() && !state.evalUsed) {
      if (!confirm('Showing the evaluation makes this game unrated (it won’t count for your rating or the weekly challenge). Show it?')) { e.target.checked = false; return; }
    }
    state.showEval = e.target.checked;
    if (state.showEval && !human() && !review && !derived.outcome) state.evalUsed = true;
    save(); render(); if (state.showEval) runAnalysis();
  };
  $('new-game').onclick = async () => { const no = gameNo; await newGame(); if (gameNo !== no) showBoard(); };
  $('random-id').onclick = () => { $('pos-id').value = Math.floor(Math.random() * 960); };
  $('undo').onclick = undo;
  $('resign').onclick = resign;
  $('flip').onclick = () => { state.flipped = !state.flipped; render(); };
  $('hint').onclick = hint;
  $('coach-btn').onclick = toggleCoach;
  $('pgn').onclick = copyPgn;
  $('rv-share').onclick = () => setShare(true);
  $('rv-analyse').onclick = () => {
    const rv = review; if (!rv) return;
    if (VARIANTS[rv.variant] && VARIANTS[rv.variant].rules !== 'chess') { flash('The analysis board is for normal chess and Chess960 positions.'); return; }
    location.href = `/analysis?fen=${encodeURIComponent(rv.startFen)}&moves=${rv.history.map(h => h.uci).join(',')}&ply=${rv.idx}`;
  };
  $('rv-notes').oninput = noteInput;
  $('stop-book').onclick = () => {
    if (!inPractice()) return;
    state.bookOff = true; save(); flash('Book moves stopped — Stockfish plays freely from here.'); render();
    if (!derived.outcome && derived.pos.turn !== state.player) maybeEngineMove().then(() => runAnalysis());
  };
  $('win-btn').onclick = shareWin;
  $('fix-btn').onclick = e => fixMyGame(!e.detail);
  $('review-btn').onclick = () => {
    const op = openingById(state.opening);
    startReview({ variant: state.variant, startFen: state.startFen, moves: state.moves.slice(), player: state.player,
      preset: state.preset, tc: state.tc, opening: op ? op.name : null, outcome: derived.outcome,
      names: human() ? { white: 'White', black: 'Black' } : null, gameId: !human() && state.savedId ? state.savedId : null, mine: true, notes: [], share: null, fixing: !!state.fix, extra: gameExtra() }, { auto: autoReviewing });
  };
  $('open-explorer').onclick = showExplorerDialog;
  // Fold-out settings sections remember whether they were open; "More options" opens by itself when one is in use.
  for (const id of ['fold-engine', 'fold-board']) {
    const el = $(id); if (!el) continue;
    try { el.open = localStorage.getItem('rook-replay-' + id) === 'open'; } catch (e) {}
    el.addEventListener('toggle', () => { try { localStorage.setItem('rook-replay-' + id, el.open ? 'open' : 'closed'); } catch (e) {} });
  }
  // ?practice=<opening id> (from an opening page): pick that opening for the next game.
  { const pr = new URLSearchParams(location.search).get('practice');
    if (pr && openingById(pr)) { $('mode').value = 'engine'; $('bot').value = ''; $('opening').value = pr; fillStrengths(state.preset); syncNew(); history.replaceState(null, '', '/board');
      // Nothing on the board to lose: it begins at once.
      if (!state.moves.length || derived.outcome) setTimeout(() => $('new-game').click()); else flash(`Press “Start new game” to practise the ${openingById(pr).name}.`, false, 12000); } }
  if ($('more-opts') && $('odds').selectedIndex > 0) $('more-opts').open = true;
  if (new URLSearchParams(location.search).get('explorer')) { history.replaceState(null, '', '/board'); setTimeout(showExplorerDialog, 300); }
  $('ex-cancel').onclick = closeExplorerDialog;
  document.addEventListener('keydown', e => { if (!$('ex-dialog').hidden) explorerKeys(e); });
  $('ex-open').onclick = () => loadPgnText($('ex-text').value);
  $('ex-blank').onclick = () => openExplorer({ variant: 'standard', startFen: STANDARD_FEN, moves: [], names: { white: 'White', black: 'Black' }, event: '' });
  $('ex-file').onchange = e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) { $('ex-msg').textContent = 'That file is too big (over 20 MB).'; return; }
    readTextFile(f).then(text => { $('ex-text').value = text.slice(0, 200000); loadPgnText(text); }, () => { $('ex-msg').textContent = 'That file could not be read.'; });
    e.target.value = '';
  };
  $('ex-first').onclick = () => exploreGo(0);
  $('ex-prev').onclick = () => exploring() && exploreGo(state.explore.idx - 1);
  $('ex-next').onclick = () => exploring() && exploreGo(state.explore.idx + 1);
  $('ex-last').onclick = () => exploring() && exploreGo(state.explore.line.length);
  $('ex-flip').onclick = () => { state.flipped = !state.flipped; render(); };
  $('ex-back').onclick = exploreBackToGame;
  $('ex-close').onclick = closeExplorer;
  $('ex-pgn').onclick = copyPgn;
  $('ex-review').onclick = () => {
    if (!exploring()) return;
    const ex = state.explore;
    const whole = exploreSplit() === ex.line.length && ex.line.length === ex.game.length;
    const res = whole && ex.result ? { winner: ex.result === '1-0' ? 'white' : ex.result === '0-1' ? 'black' : null, termination: ex.event || 'Result' } : null;
    startReview({ variant: state.variant, startFen: state.startFen, moves: ex.line.slice(), player: 'white', preset: null, tc: 'none',
      opening: null, outcome: res, event: ex.event || 'Explorer', date: ex.date || NO_DATE, names: { ...ex.names } });
  };
  $('rv-first').onclick = () => reviewGo(0);
  $('rv-prev').onclick = () => review && reviewGo(review.idx - 1);
  $('rv-next').onclick = () => review && reviewGo(review.idx + 1);
  $('rv-last').onclick = () => review && reviewGo(review.history.length);
  $('rv-flip').onclick = () => { if (review) { review.flipped = !review.flipped; render(); } };
  $('rv-exit').onclick = () => exitReview();
  $('rv-graph').onclick = e => {
    if (!review || !review.done) return;
    const rect = e.currentTarget.getBoundingClientRect();
    reviewGo(Math.round(((e.clientX - rect.left) / rect.width) * review.history.length));
  };
  document.addEventListener('keydown', e => {
    if (/input|select|textarea/i.test(e.target.tagName)) return;
    if (!review && exploring()) {
      if (e.key === 'ArrowLeft') exploreGo(state.explore.idx - 1);
      if (e.key === 'ArrowRight') exploreGo(state.explore.idx + 1);
      return;
    }
    if (!review) return;
    if (e.key === 'ArrowLeft') reviewGo(review.idx - 1);
    if (e.key === 'ArrowRight') reviewGo(review.idx + 1);
  });
  setInterval(tick, 200);
  watchTabs(boardGame, followTab);
  addEventListener('focus', kickIfWaiting);
  offerOther();
  for (const back of ['online', 'cb-back-online']) addEventListener(back, () => { if (meUnknown) setupUserBar(); else if (me) sendKept(); });
  render();
  setupUserBar();
  // A coach saved on another device: use it here too.
  syncCoachFromServer().then(c => {
    if (!c || JSON.stringify(c) === JSON.stringify(myCoach)) return;
    myCoach = c; const v = $('bot').value;
    fillBots(v); syncNew(); render();
  });
  const q = new URLSearchParams(location.search);
  // The player went back in the middle of this same game and pressed Play again: go on with it. One that can't count any more starts afresh.
  const goOn = same => same && !human() && !derived.outcome && derived.history.some(h => h.color === state.player);
  const carryOn = () => {
    ensureEngine(); if (engineIsReady()) kick();
    flash('Here is your game again. To start over, press “Start new game”.', false, 5000);
  };
  // A legend, or a position from the analysis board and other pages: a bot game that isn't over yet is offered next to the new one.
  const startBeside = start => {
    const going = !exploring() && !derived.outcome && (human() ? state.moves.length > 0 : derived.history.some(h => h.color === state.player));
    if (going) { save(); keepForLater(); }
    const began = start(); // a game against your past self has to ask the server first
    if (going) { if (began && began.then) began.then(offerOther); else offerOther(); }
  };
  if (q.get('bf')) {
    const level = Math.max(1, Math.min(5, parseInt(q.get('bf'), 10) || 1));
    const side = q.get('color') === 'white' || q.get('color') === 'black' ? q.get('color') : null, strength = DIFFICULTY[q.get('strength')] ? q.get('strength') : null;
    history.replaceState(null, '', '/board');
    if (goOn(!!state.bf && state.bf.level === level && (!side || side === state.player) && (!strength || strength === state.preset))) carryOn();
    else startBeside(() => {
      if (strength) { state.preset = strength; $('difficulty').value = state.preset; }
      startGame('standard', 518, side || (Math.random() < 0.5 ? 'white' : 'black'), { tc: 'none', mode: 'engine', bf: level });
    });
  }
  else if (q.get('challenge') && DIFFICULTY[q.get('challenge')]) {
    // The weekly challenge: a rated game of normal chess against this week's bot, random colour.
    state.preset = q.get('challenge'); $('difficulty').value = state.preset;
    history.replaceState(null, '', '/board');
    const off = coachOff();
    startGame('standard', 518, Math.random() < 0.5 ? 'white' : 'black', { tc: 'none', mode: 'engine' });
    flash(`🏁 Weekly challenge: beat the ${DIFFICULTY[state.preset].elo} bot in as few moves as you can. No takebacks, hints or coach, or it won’t count.${off ? ' The coach is off now.' : ''}`, false, 7000);
  }
  else if (q.get('strength') && DIFFICULTY[q.get('strength')]) {
    // From the level test: set the suggested bot and start a game against it.
    state.preset = q.get('strength'); $('difficulty').value = state.preset;
    history.replaceState(null, '', '/board');
    startGame('standard', 518, Math.random() < 0.5 ? 'white' : 'black', { tc: 'none', mode: 'engine' });
    flash(`🎯 Playing the ${DIFFICULTY[state.preset].elo} bot, the level the test suggested. Good luck!`, false, 6000);
  }
  else if (q.get('ladder') !== null && /^\d+$/.test(q.get('ladder')) && RUNGS[+q.get('ladder')]) {
    history.replaceState(null, '', '/board');
    if (goOn(state.ladder === +q.get('ladder') && !unratedReason())) carryOn(); else startLadder(+q.get('ladder'));
  }
  else if (STORY[q.get('story') - 1]) {
    history.replaceState(null, '', '/board');
    const i = q.get('story') - 1;
    if (goOn(state.story === i && (q.get('easier') === null || state.preset === 'e' + bossElo(i, +q.get('easier'))))) carryOn(); else startStory(i, +q.get('easier'));
  }
  else if (stampById(q.get('stamp'))) {
    history.replaceState(null, '', '/board');
    const s = stampById(q.get('stamp'));
    if (goOn((state.opening === s.opening || state.opening === 'stamp-' + s.id) && openingPlay() && state.player === s.side && !state.takebacks && !state.hintsUsed && !state.coached && !state.evalUsed)) carryOn(); else startForStamp(s, +q.get('least'));
  }
  else if (STUDY_LINES.some(s => s.id === q.get('study'))) {
    history.replaceState(null, '', '/board');
    const s = STUDY_LINES.find(x => x.id === q.get('study'));
    if (goOn(state.opening === 'study-' + s.id && openingPlay())) carryOn();
    else if (STUDY_LINES.filter(x => x.side === s.side).indexOf(s) >= 5 /* FREE_PER_SIDE in opening-study-core.js */ && !(await isPro())) location.replace('/opening-study#' + s.id);
    else startForStudy(s);
  }
  else if (LEGENDS[q.get('legend')]) {
    history.replaceState(null, '', '/board');
    const level = LEVELS.includes(+q.get('level')) ? +q.get('level') : 600;
    if (goOn(state.legend === q.get('legend') && state.preset === 'e' + level)) carryOn(); else startBeside(() => startLegend(q.get('legend'), level));
  }
  else if (PAST[q.get('past')]) {
    history.replaceState(null, '', '/board');
    if (goOn(state.past === q.get('past'))) carryOn(); else startBeside(() => startPast(q.get('past')));
  }
  else if (START_LEVELS.includes(+q.get('findelo')) || q.get('findelo') === 'next') {
    history.replaceState(null, '', '/board');
    if (goOn(!!state.find)) carryOn(); else startBeside(() => startFind(+q.get('findelo') || null));
  }
  else if (COURSE[q.get('school') - 1]) {
    history.replaceState(null, '', '/board');
    if (goOn(state.school && state.bot === COURSE[q.get('school') - 1].bot && !state.hintsUsed)) carryOn(); else startSchool(q.get('school') - 1);
  }
  else if (q.get('coach') !== null) {
    // From the coach builder: play your coach.
    history.replaceState(null, '', '/board');
    if (!myCoach) myCoach = await syncCoachFromServer().catch(() => null) || null; // made on another device
    if (!myCoach) location.href = '/coach';
    else {
      let color = q.get('coach'); const any = color !== 'white' && color !== 'black';
      // Changed since: a game with the new strength or colour. The old one is offered next to it.
      if (goOn(state.bot === 'coach' && state.preset === 'e' + myCoach.elo && (any || state.player === color))) carryOn();
      else startBeside(() => {
        if (any) color = Math.random() < 0.5 ? 'white' : 'black';
        state.preset = 'e' + myCoach.elo; $('difficulty').value = state.preset;
        startGame('standard', 518, color, { tc: 'none', mode: 'engine', bot: 'coach' });
      });
    }
  }
  else if (q.get('review')) { if (q.get('win') === '1') winAfterReview = true; if (q.get('gif') === '1') { gifAfterReview = true; flash('🎞 Reviewing your game first, then the GIF maker opens with move labels and the evaluation bar.', false, 6000); } const show = CLASS_ORDER.find(k => k === q.get('show')) || null; if (show) flash(`Finding your ${show === 'inaccuracy' || show === 'mistake' || show === 'miss' || show === 'blunder' ? show : show + ' move'}. The review takes a moment.`, false, 6000); openSavedGame(q.get('review'), show, parseInt(q.get('at'), 10)); }
  else if (q.get('dbgame')) openDbGame(q.get('dbgame'));
  else if (q.get('explore')) exploreDbGame(q.get('explore'));
  else if (q.get('lichess')) exploreLichessGame(q.get('lichess'), q.get('db'));
  else if (q.get('import')) {
    let text = '';
    try { text = localStorage.getItem('rook-replay-import-pgn') || ''; localStorage.removeItem('rook-replay-import-pgn'); } catch (e) {}
    history.replaceState(null, '', '/board');
    const list = gamesFromPgn(text).filter(g => !g.error);
    if (list.length) {
      openExplorer(list[0]); if (q.get('import') === 'review') $('ex-review').click(); } else { flash('Nothing to open.'); ensureEngine(); }
  }
  else if (q.get('practice') !== null && q.get('practice') !== '') startPracticeFromDb(parseInt(q.get('practice'), 10), q.get('side'));
  else if (q.get('fen')) {
    const c = customFen(q.get('fen'));
    history.replaceState(null, '', '/board');
    if (c.error) { flash(c.error); ensureEngine(); }
    else {
      const side = q.get('side') === 'white' || q.get('side') === 'black' ? q.get('side') : c.turn;
      startBeside(() => startGame('standard', 518, side, { tc: 'none', mode: 'engine', odds: 'none', fen: c.fen }));
      flash(`Playing this position as ${side === 'white' ? 'White' : 'Black'} against Stockfish (${state.preset === 'max' ? 'full strength' : state.preset.replace('e', '') + ' Elo'}). Custom positions are unrated.`);
    }
  }
  else {
    if (state.find && !derived.outcome) findLoad(); ensureEngine(); if (engineIsReady()) kick();
    // From a quest: that variant is chosen under "New game", and the form is in view.
    if (VARIANTS[q.get('variant')]) { history.replaceState(null, '', '/board'); $('mode').value = 'engine'; $('bot').value = ''; $('opening').value = ''; fillStrengths(state.preset); syncNew(); /* a legend or a boss plays only normal chess */ $('variant').value = q.get('variant'); syncNew(); $('new-card').scrollIntoView({ block: 'start' }); $('variant').focus({ preventScroll: true }); }
    if (q.get('pick') !== null) { history.replaceState(null, '', '/board'); if (!review) pickElo(); }
  }
  if (innerHeight < 480 && ['strength', 'challenge', 'ladder', 'story', 'stamp', 'study', 'legend', 'findelo', 'school', 'coach', 'odds', 'fen'].some(k => q.has(k))) showBoard(); // a phone on its side: the game that was opened is in view

  // Test/automation hooks.
  const setPosition = (fen, player, variant) => {
    if (review) exitReview(true);
    stopEngines(); thinking = false;
    const vk = variant || (fen === STANDARD_FEN ? 'standard' : 'chess960');
    Object.assign(state, { gid: newSaveKey(), variant: vk, startFen: fen, moves: [], player, flipped: player === 'black',
      tc: 'none', clock: null, flag: null, resigned: null, opening: null, bookMistakes: 0, saved: false, savedId: null, saveKey: null, saveFailed: false, endedAs: null, resumedAt: 0, mode: 'engine', fix: null });
    analysis = null; hintMove = null; clearSelection();
    recompute(); render();
    ensureEngine(vk);
    kick();
  };
  window.__chessApp = { get bgJob() { return bgJob; }, state, strengthFor, openExplorer, exploreGo, gamesFromPgn, loadPgnText, get derived() { return derived; }, applyMove, setPosition, startGame, startReview, reviewGo, chess960BackRank, chess960Fen, pgnText,
    variantStartFen, get thinking() { return thinking; }, get engineReady() { return engineIsReady(); }, get review() { return review; },
    get engineName() { const e = currentEngine(); return e && e.name; }, get engine() { return currentEngine(); }, get analysis() { return analysis; }, settings, openingFor, tryMove: m => tryPlayerMove(m), unratedReason };
}

document.addEventListener('DOMContentLoaded', boot);
