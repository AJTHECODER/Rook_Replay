// The bot board in more than one tab. localStorage holds the game played last (KEY), which other pages and a new tab open.
// Each tab also remembers its own game (sessionStorage), so going back to that tab or reloading it finds that game again,
// whatever was played elsewhere. When another tab takes KEY over, a tab with an unfinished game puts it on the list of
// OTHERS, so it can be gone on with even after that tab is closed.
import { isDone } from './unsaved.js';
export const KEY = 'chess960-vs-stockfish-v1';
const MINE = 'cb-board-mine', OTHERS = 'cb-board-others';
const parse = text => { try { return JSON.parse(text || 'null'); } catch (e) { return null; } };
const owner = () => { try { return localStorage.getItem('cb-owner') || ''; } catch (e) { return ''; } }; // whose browser this is (src/pwa-head.html)
let openedBy = owner(); // empty for a visitor, and until a page knows who is logged in
// The same question as on the home page.
const unfinished = s => !!s && s.mode !== 'explore' && Array.isArray(s.moves) && s.moves.length > 0 && !s.saved && !s.resigned && !s.flag;

const others = () => { const l = parse(localStorage.getItem(OTHERS)); return Array.isArray(l) ? l.filter(unfinished) : []; };
// A rated game with a clock in another tab isn't on the list, but until its time is up the coach doesn't help (ratedGoing).
const RATED = 'cb-board-rated';
const fair = s => unfinished(s) && s.mode === 'engine' && !s.fix && !s.find && !s.past && !s.opening && (!s.odds || s.odds === 'none') && !s.takebacks && !s.hintsUsed && !s.coached && !s.evalUsed;
function keepRated(g) { if (g.clock.white > 0 && g.clock.black > 0) localStorage.setItem(RATED, JSON.stringify({ gid: g.gid, until: Date.now() + g.clock.white + g.clock.black })); }
// Not games with a clock: that goes on running, so there would be no time left.
const setOthers = list => { for (const g of list) if (g.clock && fair(g)) keepRated(g); list = list.filter(g => !g.clock); if (list.length) localStorage.setItem(OTHERS, JSON.stringify(list.slice(-3))); else localStorage.removeItem(OTHERS); };

const listed = shared => (unfinished(shared) && shared.gid ? [...others().filter(g => g.gid !== shared.gid), shared] : others());
let last = null; // the id of the game this tab had last
export function keepBoard(game) {
  try {
    const before = parse(localStorage.getItem(KEY));
    localStorage.setItem(KEY, JSON.stringify(game));
    sessionStorage.setItem(MINE, JSON.stringify({ who: owner(), game }));
    // This game is the one in KEY now, and one that this tab has left for a new game is over with. A game of another tab is not.
    if (localStorage.getItem(OTHERS) || (before && before.gid && before.gid !== game.gid)) setOthers(listed(before).filter(g => g.gid !== game.gid && g.gid !== last));
    if (!fair(game) && (parse(localStorage.getItem(RATED)) || {}).gid === game.gid) localStorage.removeItem(RATED); // it is over
    last = game.gid;
  } catch (e) { /* storage unavailable */ }
}
// The game on this board isn't over yet and another one is about to start for some other reason than "Start new game": keep it on the list.
export function keepForLater() { last = null; }
// A fair game against a bot that is going on in this browser (ratedGame in src/app.js).
export function ratedGoing() {
  const shared = parse(localStorage.getItem(KEY)), timed = parse(localStorage.getItem(RATED));
  return [shared, ...others()].some(fair) || !!timed && timed.until > Date.now() && !(shared && shared.gid === timed.gid);
}
export function readBoard() {
  const shared = parse(localStorage.getItem(KEY));
  let mine = null; try { mine = parse(sessionStorage.getItem(MINE)); } catch (e) {}
  // Nobody's: played in this tab just before logging in. If it is saved already, it may be in someone else's games.
  const own = mine && (mine.who === owner() || !mine.who && !(mine.game && isDone(mine.game.saveKey))) && mine.game;
  const game = own && (unfinished(own) || !mine.who && owner() && !own.savedId && own.mode === 'engine' && own.moves.length > 0) && (!shared || shared.gid !== own.gid) ? own : shared;
  last = game && game.gid;
  return game;
}

// Tells this tab what another one did. mine(): this tab's game, as it is saved. same(game): the other tab played on in this very game.
export function watchTabs(mine, same) {
  addEventListener('storage', e => {
    if (e.key !== KEY || !e.newValue || owner() !== (openedBy = openedBy || owner())) return;
    const theirs = parse(e.newValue), my = mine();
    if (!theirs || !theirs.gid) return;
    if (theirs.gid === my.gid) {
      const now = g => JSON.stringify([g.moves, g.saved, g.savedId, g.resigned, g.flag]);
      if (now(theirs) !== now(my)) same(theirs);
    } else if (unfinished(my)) try { setOthers([...others().filter(g => g.gid !== my.gid), my]); } catch (err) {}
  });
}

// An unfinished game from another tab, to go on with here.
export function otherGame(gid) {
  try { return listed(parse(localStorage.getItem(KEY))).filter(g => g.gid !== gid && !g.clock).pop() || null; } catch (e) { return null; }
}
export function forgetOther(gid, here) { last = gid; keepBoard(here); }
// Against a bot that has only made its first move, nothing would be lost.
const begun = g => unfinished(g) && (g.mode !== 'engine' || g.moves.length > (String(g.startFen).split(' ')[1] === (g.player === 'black' ? 'b' : 'w') ? 0 : 1));
// Opens it. The game that was here takes its place on the list, if the player has made a move in it.
export function goOnWith(game, here) {
  try {
    setOthers([...listed(parse(localStorage.getItem(KEY))).filter(g => g.gid !== game.gid && g.gid !== here.gid), ...(begun(here) ? [here] : [])]);
    localStorage.setItem(KEY, JSON.stringify(game));
    sessionStorage.removeItem(MINE);
  } catch (e) { return; }
  location.href = '/board';
}
