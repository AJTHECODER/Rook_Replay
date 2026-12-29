// Finished games against the bots, kept in the browser until the server has them: a game is put here before it is sent
// and goes only when the answer has come. So a lost connection, or the next game, loses nothing. Each has its own key
// (save-key.js), so the server keeps a game once however often it is sent.
// A game of a visitor waits here too, without a name (who: ''). It goes by itself to an account made within a day after it.
// Anyone else is asked first (visitor-games.js), because more than one person may use this browser. The server keeps
// it, but not for the rating and the like (visitorGame in worker.js).
import { oneTab, post, withAge } from './waiting.js';

const KEY = 'cb-unsaved-games';
const DAY = 86400000, KEEP_VISITOR = 30 * DAY, VISITOR_GAMES = 20;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]').filter(g => g.who || !(Date.now() - g.t > KEEP_VISITOR)); } catch (e) { return []; } };
const write = list => { try { if (list.length) localStorage.setItem(KEY, JSON.stringify(list.slice(-200))); else localStorage.removeItem(KEY); } catch (e) {} };
const owner = () => { try { return localStorage.getItem('cb-owner') || ''; } catch (e) { return ''; } }; // whose browser this is (src/pwa-head.html)

// g: { key, data: what /api/games gets, ladder: true for a win that counts for the bot ladder, win: its id once it is saved,
// found: true for a game that was found on the board, so nobody knows when it was played }.
export function keepGame(g) {
  const list = read(), old = list.find(x => x.key === g.key);
  const now = [...list.filter(x => x !== old), { who: owner(), t: Date.now(), ...old, ...g }], visitors = now.filter(x => !x.who);
  write(now.filter(x => x.who || visitors.indexOf(x) >= visitors.length - VISITOR_GAMES));
}
// What /api/games gets, with how long ago the game ended.
export function gameBody(key, data) {
  const g = read().find(x => x.key === key) || {};
  return withAge({ ...JSON.parse(data), ...(!g.who || g.visitor ? { visitor: true } : {}) }, g.t);
}
export const unsavedCount = id => read().filter(g => g.who === String(id)).length;
// The games that are done with (saved, or never to be saved). An old copy of the board can still have one of them on it: it is
// not a visitor's game that nobody saved (findUnsaved in app.js, readBoard in board-tabs.js), whoever is logged in by then.
const DONE = 'cb-games-done';
const doneKeys = () => { try { return JSON.parse(localStorage.getItem(DONE) || '[]'); } catch (e) { return []; } };
export const isDone = key => doneKeys().includes(key);
export const dropGame = key => {
  write(read().filter(x => x.key !== key));
  try { localStorage.setItem(DONE, JSON.stringify([...doneKeys().filter(k => k !== key), key].slice(-100))); } catch (e) {}
};
export const isWaiting = key => read().some(g => g.key === key);
export const sending = new Set(); // the keys of games this page is sending now

// The visitor's games in this browser that this player has not been asked about, or has not answered for.
const newHere = (g, me) => !g.found && me.joined >= g.t && me.joined - g.t < DAY;
export const ofVisitor = key => read().some(g => g.key === key && !g.who);
export const visitorGames = me => (owner() && owner() !== String(me.id) ? [] : read().filter(g => !g.who && !g.win && !newHere(g, me) && !sending.has(g.key) && !(g.not || []).includes(me.id)));
// The answer: theirs, or not. Someone else's game stays for that person.
export function answerVisitorGames(keys, me, yes) {
  write(read().map(g => (g.who || !keys.includes(g.key) ? g : yes ? { ...g, who: String(me.id), visitor: true } : { ...g, not: [...(g.not || []), me.id] })));
}

// Tells the server about a saved ladder win. Returns its answer; throws when there is none, and the win stays here.
export async function countLadderWin(key, id) {
  keepGame({ key, win: id });
  const r = await post('/api/ladder/win', { id });
  if (!r.ok && r.status !== 400 && r.status !== 404) throw new Error('ladder ' + r.status);
  const j = await r.json();
  dropGame(key);
  return j;
}

// Sends what is still here for the player who is logged in. me: their account; left out, the server is asked.
// Returns the games that are saved now: [{ key, id, refused: the ladder didn't count it }].
let busy = null;
export const sendUnsaved = me => busy || (busy = oneTab('cb-games', () => send(me)).catch(() => []).finally(() => { busy = null; }).then(done => {
  if (done.length) dispatchEvent(new Event('cb-games-sent')); // for visitor-games.js
  return done;
}));
async function send(me) {
  const done = [];
  if (!read().length) return done;
  if (!me) {
    const r = await fetch('/api/me', { credentials: 'same-origin' });
    if (!r.ok) return done;
    me = (await r.json()).user;
  }
  const id = me.id;
  if (owner() && owner() !== String(id)) return done; // someone else has logged in since
  for (const g of read()) {
    if ((g.who && g.who !== String(id)) || sending.has(g.key)) continue;
    if (!g.who && !g.win && !newHere(g, me)) continue; // played by a visitor: they are asked first
    try {
      if (!g.win) {
        const r = await post('/api/games', gameBody(g.key, g.data));
        if (r.status === 400) { dropGame(g.key); continue; } // the server will never take this one
        if (!r.ok) continue;
        g.win = (await r.json()).id;
        if (!g.ladder) dropGame(g.key);
      }
      const answer = g.ladder ? await countLadderWin(g.key, g.win) : null;
      done.push({ key: g.key, id: g.win, refused: !!answer && !answer.ok });
    } catch (e) { break; } // no connection: the rest later
  }
  return done;
}
