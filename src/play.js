// CheckBlitz: play a friend online (invite link). The server checks every move; this page polls for updates.
import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { parseUci, makeUci, makeSquare, opposite, parseSquare } from 'chessops/util';
import { glide, pieceImg, readSettings, applyBoardTheme, maybeAnimate, markDragDrop } from './style.js';
import { destsFor } from './moves.js';
import { moveSound, moveKind, tone } from './move-sounds.js';
import { PAUSE, REACTIONS, reaction } from './reactions.js';
import { openWinCard } from './win-card.js';
import { boardWith, confirmBar, confirmOn, confirmSwitch, isAsked } from './confirm-move.js';
import { boardAfter, premoveTargets, makePremove, promotes, playable, markPremoves, premoveNote } from './premoves.js';
import { BLOCKED, clearTurn, noQuestion, turnQuestion, turnsOn } from './turn-alerts.js';
import { gameEnded, showRest } from './rest-note.js';
import { boardKeys, promoKeys, spoken, squareName } from './board-keys.js';

const $ = id => document.getElementById(id);
// Only when the words change: Safari drops a click if the words on a button are replaced during it.
const setLabel = (el, text) => { if (el.textContent !== text) el.textContent = text; };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
applyBoardTheme(readSettings().theme);
const TCS = [['0+0', 'No clock'], ['1+0', '1 min'], ['3+0', '3 min'], ['3+2', '3 + 2'], ['5+0', '5 min'], ['5+3', '5 + 3'], ['10+0', '10 min'], ['10+5', '10 + 5'], ['15+10', '15 + 10'], ['30+0', '30 min']];
let S = null, got = 0, positions = [], sans = [], mvs = [], flipped = false, selected = null, targets = new Map(), pollT = null, sending = false;

async function api(url, body) {
  let r, text;
  // A phone in a tunnel can leave a question without any answer: after a while that is no connection either.
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 15000);
  try {
    r = await fetch(url, { credentials: 'same-origin', signal: stop.signal, ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
    text = await r.text();
  } catch (e) { throw Object.assign(new Error('No connection. Trying again…'), { offline: true }); } finally { clearTimeout(timer); }
  if (r.status === 401) { location.href = '/login?next=' + encodeURIComponent(location.pathname); throw new Error('login'); }
  let j = null; try { j = JSON.parse(text); } catch (e) {}
  // A server in trouble for a moment is the same as no connection: what was sent is sent again.
  if (r.status >= 500) throw Object.assign(new Error('The server isn’t answering. Trying again…'), { offline: true });
  if (!r.ok || !j) throw Object.assign(new Error((j && j.error) || 'Something went wrong.'), { gone: !!(j && j.gone), why: j && j.why });
  return j;
}

// ---------------------------------------------------------------- pre-moves (premoves.js)
let premoves = [], sent = null, sends = 0; // sent: the move the server is being told about
let unsent = null; // a move that couldn't be sent because the connection was lost
let leaving = null; // the same for giving up: { abort, tries }
const canPremove = () => !!S && S.status === 'active' && !!S.you && pos().turn !== S.you && readSettings().premove !== false;
const shownBoard = () => (asked && !asked.premove ? boardWith(pos(), asked.move) : premoves.length ? boardAfter(pos(), S.you, premoves) : pos().board);
// Where the picked-up piece can go: now, or as a pre-move.
function pick(sq) {
  const p = sq === null ? null : shownBoard().get(sq);
  selected = p && p.color === S.you && (myTurn() || canPremove()) ? sq : null;
  targets = selected === null ? new Map() : myTurn() ? destsFor(pos(), sq) : new Map([...premoveTargets(pos(), S.you, premoves, sq)].map(to => [to, to]));
}
async function go(from, to) {
  if (myTurn()) { moveTo(from, targets.get(to), to); return; }
  let role;
  if (promotes(pos(), S.you, premoves, from, to)) {
    role = await askPromotion(S.you);
    // The opponent may have moved while the choice was open.
    const p = shownBoard().get(from), still = role && p && p.color === S.you && p.role === 'pawn';
    if (still && myTurn() && !sending && !premoves.length) { const now = destsFor(pos(), from).get(to); if (now !== undefined) { pick(null); chooseMove(normalizeMove(pos(), { from, to: now, promotion: role }), to); return; } }
    if (!still || !canPremove()) { pick(null); render(); return; }
  }
  premoves.push(makePremove(pos(), S.you, premoves, from, to, role)); quiet = 0;
  pick(null); render();
}
// On your turn: play the first queued move if it is legal now, or else drop them all.
function playPremove() {
  if (!premoves.length || sending || !myTurn() || asked) return;
  const [first, ...rest] = premoves, found = playable(pos(), S.you, first, destsFor(pos(), first.from));
  if (!found) { premoves = []; pick(selected); render(); return; }
  const move = normalizeMove(pos(), { from: first.from, to: found.move, promotion: found.promotion });
  if (confirmOn()) { pick(null); chooseMove(move, first.to, first); return; }
  premoves = rest;
  markDragDrop(); // it already stands there: no sliding
  commit(move, first);
}

// ---------------------------------------------------------------- confirm every move (confirm-move.js)
// The move that was chosen and waits for a yes: { move, at, premove, ply }. at: the square that was tapped. premove: the pre-move it was, still first in the queue.
let asked = null, showConfirm = null;
const waiting = () => !!asked && myTurn() && asked.ply === S.moves.length;
function chooseMove(move, at, premove = null) {
  if (!confirmOn()) { commit(move); return; }
  asked = { move, at, premove, ply: S.moves.length };
  render();
}
function dropAsked() { if (asked && asked.premove) premoves = []; asked = null; }
function confirmYes() {
  if (!waiting() || sending) return;
  const { move, premove } = asked;
  asked = null;
  if (premove) premoves = premoves.slice(1);
  markDragDrop(); // it already stands there: no sliding
  commit(move, premove || undefined);
}

// ---------------------------------------------------------------- lobby
async function lobby() {
  // Back from the next page, which some browsers keep in memory: the buttons work again and the page looks afresh.
  addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  $('lobby').hidden = false;
  $('c-tc').innerHTML = TCS.map(([v, l]) => `<option value="${v}"${v === '5+3' ? ' selected' : ''}>${l}</option>`).join('');
  $('c-go').onclick = async () => {
    const [m, i] = $('c-tc').value.split('+').map(Number);
    $('c-go').disabled = true;
    try { const j = await api('/api/online', { minutes: m, increment: i, variant: $('c-variant').value, color: $('c-color').value }); location.href = '/play/' + j.id; }
    catch (e) { alert(e.message); $('c-go').disabled = false; }
  };
  await listGames();
}
const cancelLink = async id => confirm('Cancel this game? Its link will stop working.') && !!(await api(`/api/online/${id}/cancel`, {}));
async function listGames() {
  try {
    const j = await api('/api/online');
    $('mygames').innerHTML = j.games.map(g => `<div class="g"><span>${g.status === 'waiting' ? '⏳ Waiting for a friend' : `♟ ${esc(g.white || '?')} vs ${esc(g.black || '?')}`} · ${g.base ? g.base / 60000 + '+' + g.inc / 1000 : 'no clock'}${g.variant === 'chess960' ? ' · 960' : ''}</span><span class="row" style="margin:0;flex-wrap:nowrap">${g.status === 'waiting' ? `<button data-cancel="${g.id}">Cancel</button>` : ''}<a class="btn" href="/play/${g.id}">Open</a></span></div>`).join('')
      || '<span class="muted small">No games in progress.</span>';
    // A game that is going on comes before starting another one.
    const card = $('mygames-card'), all = card.parentElement;
    if (j.games.length ? all.firstElementChild !== card : all.lastElementChild !== card) all[j.games.length ? 'prepend' : 'append'](card);
    for (const b of $('mygames').querySelectorAll('[data-cancel]')) b.onclick = async () => { try { if (!(await cancelLink(b.dataset.cancel))) return; } catch (e) { alert(e.message); } listGames(); };
  } catch (e) { $('mygames').textContent = e.message; }
}

// ---------------------------------------------------------------- game
function rebuild() {
  let pos = Chess.fromSetup(parseFen(S.startFen).unwrap()).unwrap();
  positions = [pos.clone()]; sans = []; mvs = [];
  for (const u of S.moves) { const n = normalizeMove(pos, parseUci(u)); if (!pos.isLegal(n)) break; sans.push(makeSan(pos, n)); mvs.push(n); pos.play(n); positions.push(pos.clone()); }
}
// trouble: the status line says there is no connection.
let trouble = false, startedAt = 0, acceptedAt = -1e9;
const them = () => (S.you === 'white' ? 'black' : 'white');
const seat = c => (S.you !== c ? S[c] || 'Waiting…' : S.guest ? 'You' : S[c] + ' (you)');
const loginLink = extra => '/login?' + extra + 'next=' + encodeURIComponent(location.pathname);
const pos = () => positions[positions.length - 1];
// A game that has hardly begun can be called off, but not one of a tournament or team battle: there it would dodge an opponent.
const inCup = () => !!S.tournament && !S.tournament.arena;
const canAbort = () => S.moves.length < 2 && !inCup();
function lastMoveSound() {
  const n = positions.length - 1; if (!n) return;
  moveSound(moveKind(positions[n], positions[n].board.occupied.size() < positions[n - 1].board.occupied.size()));
}
const myTurn = () => S && S.status === 'active' && S.you && pos().turn === S.you;
function apply(j) {
  if (j.watch) { watch = j.watch; watchAt = performance.now(); if (j.same) drawWatch(); }
  if (j.same) { if (trouble) { trouble = false; render(); } return; } // the connection is back
  trouble = false;
  const prevMoves = S ? S.moves.length : 0, prevStatus = S ? S.status : null, prevYou = S ? S.you : null, prevChat = S ? S.chatN || 0 : null;
  const prevSaid = S && S.chat && S.chat.length ? S.chat[S.chat.length - 1].t : 0;
  S = j; got = performance.now();
  rebuild();
  if (prevStatus !== null && S.status === 'active' && S.moves.length > prevMoves && (!S.you || pos().turn === S.you)) lastMoveSound();
  if (prevStatus === 'active' && S.status !== 'active') moveSound('end');
  // Only a game that ends while it is open here counts, not an old one that is looked at again (rest-note.js).
  if (prevStatus === 'active' && S.status === 'finished' && S.you && gameEnded({ id: S.id, result: S.result === '1/2-1/2' ? 'draw' : (S.result === '1-0') === (S.you === 'white') ? 'win' : 'loss',
    termination: S.termination, moves: Math.floor((S.moves.length + (S.you === 'white' ? 1 : 0)) / 2) }, { later: !!S.tournament })) showRest($('rest-note'));
  if (prevStatus === 'waiting' && S.status === 'active') { tone(660, 0.2); startedAt = performance.now(); if (document.hidden) document.title = '♟ Your friend is here!'; }
  if (prevChat !== null && S.chatN > prevChat) chatNew((S.chat || []).filter(c => c.t > prevSaid)); // not by counting: messages of a blocked player are counted but not in the list
  if (prevStatus === null || (!prevYou && S.you)) flipped = S.you ? S.you === 'black' : S.watching ? S.watching.side === 'black' : S.status === 'waiting' && !!S.white; // an invited friend sees the side they will play
  chatUpdate();
  if (S.status !== 'active') premoves = [];
  if (asked && !waiting()) asked = null;
  if (sendAgain()) return;
  pick(selected);
  if (myTurn() && premoves.length && mvs.length && shownBoard().get(mvs[mvs.length - 1].to)?.color === S.you) markDragDrop(); // their piece is covered by yours
  render();
  playPremove();
}
function fmt(ms) {
  if (ms < 10000) return (Math.max(0, ms) / 1000).toFixed(1);
  const t = Math.ceil(ms / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
const ticking = () => (unsent ? S.you : pos().turn); // your clock runs until your move has arrived
function clockVal(color) {
  if (!S) return 0;
  let v = S.clock[color];
  if (S.clock.running && ticking() === color) v -= performance.now() - got;
  return Math.max(0, v);
}
function renderClocks() {
  if (!S) return;
  for (const [el, color] of [['top', flipped ? 'white' : 'black'], ['bot', flipped ? 'black' : 'white']]) {
    const c = $('clk-' + el);
    c.hidden = !S.base;
    const v = clockVal(color);
    c.textContent = fmt(v);
    c.className = 'clk' + (S.clock.running && ticking() === color ? (v < 20000 ? ' low' : ' run') : '') + (v <= 0 && S.base ? ' out' : '');
  }
}
let wasOn = false; // the game was going on when it was last drawn
function render() {
  if (!S) return;
  const p = pos(), last = mvs.length ? mvs[mvs.length - 1] : null;
  const shown = shownBoard(), pre = premoves.length || !myTurn();
  const frag = document.createDocumentFragment();
  const checkSq = p.isCheck() && !asked ? p.board.kingOf(p.turn) : undefined;
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = flipped ? vr : 7 - vr, file = flipped ? 7 - vf : vf, sq = rank * 8 + file;
    const d = document.createElement('div');
    d.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark');
    d.dataset.sq = makeSquare(sq);
    if (last && (sq === last.from || sq === last.to)) d.classList.add('last');
    if (sq === selected) d.classList.add(pre ? 'pre' : 'sel');
    markPremoves(d, sq, premoves);
    if (asked && isAsked(asked.move, sq)) d.classList.add('chosen');
    if (sq === checkSq) d.classList.add('check');
    const pc0 = shown.get(sq);
    if (pc0) { const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${pieceImg(pc0.color, pc0.role)}")`; if (press && press.ghost && press.sq === sq) pc.style.opacity = '0.25'; d.appendChild(pc); }
    if (targets.has(sq)) d.classList.add(pre ? 'pdot' : pc0 && pc0.color !== p.turn ? 'cap' : 'dot');
    if (vf === 0) { const s = document.createElement('span'); s.className = 'coord r'; s.textContent = rank + 1; d.appendChild(s); }
    if (vr === 7) { const s = document.createElement('span'); s.className = 'coord f'; s.textContent = 'abcdefgh'[file]; d.appendChild(s); }
    frag.appendChild(d);
  }
  keys.draw(frag, flipped, sq => squareName(sq, shown.get(sq)) + (sq === selected ? ' · picked up' : targets.has(sq) ? ' · can move here' : premoves.some(m => m.from === sq || m.to === sq) ? ' · pre-move' : ''));
  showConfirm(confirmOn() && S.status === 'active' && !!S.you, asked, asked && makeSan(p, asked.move));
  $('confirm-row').hidden = !(S.status === 'active' && S.you);
  const mover = opposite(p.turn); // who made the last move
  keys.say(last && mover !== S.you ? `${S[mover] || 'Your friend'} played ${spoken(sans[sans.length - 1])}` : '', S.moves.length);
  maybeAnimate($('board'), last, flipped, S.id + ':' + S.moves.length);
  const top = flipped ? 'white' : 'black', bot = flipped ? 'black' : 'white';
  $('name-top').textContent = seat(top);
  $('name-bot').textContent = seat(bot);
  drawBubbles();
  $('g-layout').classList.toggle('waiting', S.status === 'waiting');
  $('moves-card').hidden = S.status === 'waiting';
  $('dot-top').style.background = top === 'white' ? '#f2f2f2' : '#222'; $('dot-bot').style.background = bot === 'white' ? '#f2f2f2' : '#222';
  renderClocks();
  const url = location.origin + '/play/' + S.id;
  $('invite').hidden = !(S.status === 'waiting' && S.creator); $('invite-url').value = url;
  $('join').hidden = !(S.status === 'waiting' && !S.creator);
  $('b-whatsapp').href = 'https://wa.me/?text=' + encodeURIComponent(`Play chess with me! You don’t need an account: ${url}`);
  $('join-text').textContent = `${S.white || S.black || 'A friend'} wants to play chess with you`;
  $('join-how').textContent = [S.variant === 'chess960' ? 'Chess960' : '', `You play ${S.white ? 'black' : 'white'}`, S.base ? `${S.base / 60000} min each${S.inc ? ` + ${S.inc / 1000} sec a move` : ''}` : 'No clock'].filter(Boolean).join(' · ');
  $('join-login').hidden = !S.guest; $('join-login-a').href = loginLink('login=1&');
  const offered = $('offer').hidden;
  $('offer').hidden = !(S.status === 'active' && S.drawOffer && S.you && S.drawOffer !== S.you);
  if (offered && !$('offer').hidden) setTimeout(() => $('offer').scrollIntoView({ block: 'nearest', behavior: glide() }), 50); // on a small phone it is below the screen
  const over = S.status === 'finished' || S.status === 'aborted';
  $('over').hidden = !over;
  $('tour-link').hidden = !S.tournament;
  if (S.tournament && S.tournament.arena) $('tour-link').innerHTML = `⛄ <a href="/holiday">${esc(S.tournament.name)}</a>`;
  else if (S.tournament) $('tour-link').innerHTML = `${S.tournament.battle ? '⚔ Team battle' : '🏆 Tournament'} game: <a href="/tournaments/${esc(S.tournament.id)}">${esc(S.tournament.name)}</a>${over ? ` · <b>see the ${S.tournament.battle ? 'score' : 'standings'}</b>` : ''}`;
  // A room challenge is answered in the room, so its link isn't for sending to others.
  if (S.room) {
    $('invite').hidden = true;
    if (S.room.id) { $('tour-link').hidden = false; $('tour-link').innerHTML = `${S.room.club ? '🛡 Club' : '💬 Room'} game: <a href="/${S.room.club ? 'clubs' : 'rooms'}/${esc(S.room.id)}">${esc(S.room.name)}</a>`; } else $('join').hidden = true;
  }
  // A challenge sent from the friends list is only for that friend.
  if (S.challenge) { $('invite').hidden = true; if (!S.challenge.forYou) $('join').hidden = true; }
  if (over) {
    const r = S.result, me = S.you;
    $('over-text').textContent = S.status === 'aborted' ? (S.termination === 'Cancelled' ? 'This game was cancelled.' : 'Game aborted.') :
      `${r === '1/2-1/2' ? 'Draw' : (r === '1-0') === (me === 'white') && me ? 'You won! 🎉' : me ? 'You lost.' : `${(r === '1-0' ? S.white : S.black) || (r === '1-0' ? 'White' : 'Black')} won`} — ${S.termination}${S.status === 'finished' && S.you && !S.guest && S.moves.length > 1 ? ' · saved to your Stats' : ''}`;
    // One quiet offer of an account, only once a game has been played.
    $('keep').hidden = !(S.guest && S.status === 'finished' && S.moves.length > 1);
    $('keep-a').href = loginLink(`signup=1&${/^[A-Za-z0-9_-]{3,20}$/.test(S[them()] || '') ? `ref=${S[them()]}&` : ''}`);
    $('b-win').hidden = !won();
    $('b-next').hidden = !(S.you && S.tournament && S.tournament.arena); $('b-new').hidden = S.guest || !$('b-next').hidden;
    $('b-rematch').hidden = !(S.you || S.rematch) || !!S.tournament || !S.white || !S.black; setLabel($('b-rematch'), !S.you ? 'Watch the rematch' : S.rematch ? 'Join the rematch' : 'Rematch');
  }
  // Once the game is over only the messages are left here, to say "Good game!".
  $('g-btns').hidden = !(S.watching || (S.status !== 'waiting' && S.you)); $('g-btns').classList.toggle('over', over);
  $('b-resign').hidden = $('b-draw').hidden = !S.you || over; $('b-flip').hidden = over && !S.watching;
  drawWatch();
  setLabel($('b-resign'), canAbort() ? 'Abort' : 'Resign');
  $('b-draw').disabled = S.moves.length < 2 || S.drawOffer === S.you || S.drawWait;
  $('b-draw').title = S.drawWait ? 'You can offer a draw again after your next move.' : '';
  setLabel($('b-draw'), S.drawOffer === S.you ? '½ Draw offered' : '½ Offer draw');
  let st;
  if (S.status === 'waiting') st = S.challenge && S.challenge.to ? `Waiting for ${S.challenge.to}…` : S.challenge && !S.challenge.forYou ? 'This challenge is for someone else' : S.creator ? 'Waiting for your friend to join…' : S.room && !S.room.id ? `This challenge is for people in a ${S.room.club ? 'club' : 'room'}` : 'You have been invited';
  else if (S.status === 'active') st = !S.you ? `👁 Watching live, ${S.watching.delay} seconds behind` : myTurn() ? (p.isCheck() ? 'Your move — you are in check!' : 'Your move') : `Waiting for ${S[S.you === 'white' ? 'black' : 'white']}…${premoveNote(premoves)}`;
  else st = 'Game over';
  $('status-text').textContent = st;
  // On a phone the result of a game that just ended would come up below the screen.
  if (over && wasOn && window.innerWidth < 860) $('over').scrollIntoView({ block: 'nearest', behavior: glide() });
  if (!wasOn && S.status === 'active' && S.you && innerHeight < 480) window.scrollTo(0, $('board').getBoundingClientRect().top + scrollY - 56); // a phone on its side: the board just fits
  if (over) closePromotion();
  wasOn = S.status === 'active';
  let html = '', num = 1;
  sans.forEach((s, i) => { if (i % 2 === 0) html += `<span class="num">${num}.</span>${esc(s)} `; else { html += esc(s) + ' '; num++; } });
  $('moves').innerHTML = html || '<span class="muted small">No moves yet.</span>';
  $('moves').scrollTop = 1e6;
}

// ---------------------------------------------------------------- quick chat (ready-made messages only)
let sayLang = 'en';
try { sayLang = localStorage.getItem('cb-lang') || 'en'; } catch (e) {} // chosen on the pages that are translated
const say = m => reaction(m, sayLang);
let chatMuted = false;
try { chatMuted = localStorage.getItem('cb-chat-muted') === '1'; } catch (e) {}
function chatUpdate() {
  const box = $('chat'); if (!box || !S) return;
  const playing = !!S.you && S.status !== 'waiting';
  box.hidden = !playing;
  $('b-say').hidden = !playing; if (!playing) sayOpen(false);
  if (!playing) return;
  const name = S[them()] || '';
  $('chat-who').hidden = S.guest || S.guests[them()]; // guests have no profile
  $('chat-who').textContent = `Add, block or report ${name}`; $('chat-who').href = '/profile?u=' + encodeURIComponent(name);
  for (const b of [$('chat-mute'), $('say-mute')]) setLabel(b, chatMuted ? '🔈 Show chat' : '🔇 Hide chat');
  $('chat-log').hidden = $('chat-btns').hidden = $('say-btns').hidden = chatMuted;
  if (chatMuted) { bubble(S.you, ''); bubble(them(), ''); return; }
  const names = { white: S.white, black: S.black };
  const log = (S.chat || []).slice(-8);
  $('chat-log').innerHTML = log.length ? log.map(c => `<div class="cmsg ${c.who === S.you ? 'me' : ''}"><b>${c.who === S.you ? 'You' : esc(names[c.who] || 'Friend')}:</b> ${esc(say(c.m))}</div>`).join('')
    : '<span class="muted small">Say something nice to your opponent:</span>';
  $('chat-log').scrollTop = 1e6;
}
// A new message also shows next to the name of the player who sent it, for a few seconds.
const saying = { white: { text: '' }, black: { text: '' } };
function bubble(color, text) {
  const b = saying[color];
  clearTimeout(b.timer); b.text = text;
  if (text) b.timer = setTimeout(() => bubble(color, ''), 7000);
  drawBubbles();
}
function drawBubbles() {
  for (const [el, color] of [['top', flipped ? 'white' : 'black'], ['bot', flipped ? 'black' : 'white']]) {
    const { text } = saying[color];
    $('say-' + el).hidden = !text; setLabel($('say-' + el), text);
  }
}
function chatNew(list) {
  if (chatMuted) return;
  for (const c of list) bubble(c.who, say(c.m));
  const last = list.filter(c => c.who !== S.you).pop();
  if (!last) return;
  tone(880, 0.08);
  $('say-aloud').textContent = `${S[last.who] || 'Friend'}: ${say(last.m)}`;
}
// On a phone the chat is a long way below the board, so there the messages also open from a button under it.
// Opening it can move the page; closing it moves the page back to the board, unless the player has scrolled since.
let sayFrom = null;
function sayOpen(on) {
  if (on === !$('say').hidden) return;
  $('say').hidden = !on; $('b-say').setAttribute('aria-expanded', on); $('say-note').textContent = '';
  if (on) { const from = scrollY; $('say').scrollIntoView({ block: 'nearest' }); sayFrom = { from, to: scrollY }; }
  else if (Math.abs(scrollY - sayFrom.to) < 5) scrollTo(0, sayFrom.from);
}
function chatSetup() {
  const lists = [$('chat-btns'), $('say-btns')];
  const rest = on => { for (const l of lists) for (const x of l.children) x.disabled = on; };
  for (const l of lists) {
    l.innerHTML = Array.from({ length: REACTIONS }, (_, i) => `<button class="cbtn" data-m="${i}">${esc(say(i))}</button>`).join('');
    l.addEventListener('click', async e => {
      const b = e.target.closest('button[data-m]'); if (!b || !S) return;
      rest(true);
      try {
        const before = sends, j = await api(`/api/online/${S.id}/chat`, { m: +b.dataset.m });
        if (before === sends) apply(j);
        sayOpen(false);
      } catch (err) { $('status-text').textContent = $('say-note').textContent = err.message; setTimeout(render, 5000); } // then whose move it is again
      setTimeout(() => rest(false), PAUSE);
    });
  }
  $('b-say').onclick = () => sayOpen($('say').hidden);
  $('chat-mute').onclick = $('say-mute').onclick = () => { chatMuted = !chatMuted; try { localStorage.setItem('cb-chat-muted', chatMuted ? '1' : '0'); } catch (e) {} chatUpdate(); };
}
// ---------------------------------------------------------------- friends watching (the rules are in worker.js, "watching a friend's game")
let watch = null, watchAt = -1e9; // what the server last said about people watching this player's game, and when
function drawWatch() {
  const w = watch, show = !!w && !!S.you && S.status === 'active' && (w.open || w.mine);
  $('watch').hidden = !show;
  if (!show) return;
  const who = S.tournament ? 'Friends and the other players in this tournament' : S.room && S.room.id ? `Friends and people in this ${S.room.club ? 'club' : 'room'}` : 'Friends';
  $('watch-text').textContent = !w.open ? 'Nobody can watch this game.' : w.n ? `👁 ${w.n} ${w.n === 1 ? 'person is' : 'people are'} watching, a few seconds behind.` : `👁 ${who} can watch this game.`;
  setLabel($('b-watch'), w.mine ? 'Let friends watch' : 'Turn off');
}
async function watchToggle() {
  $('b-watch').disabled = true;
  try { apply({ same: true, ...await api(`/api/online/${S.id}/watch`, { on: watch.mine }) }); } catch (e) { $('status-text').textContent = e.message; }
  $('b-watch').disabled = false;
}
// ---------------------------------------------------------------- "it's your move" alerts (turn-alerts.js)
// The question comes when it is useful: while waiting for a friend to join, or to move in a game without a clock, or when
// they take their time in one with a clock. question: undefined = not looked up yet, null = nothing to ask.
let question, waitingSince = 0, waitingAt = -1, turnedOn = false;
function drawAlerts() {
  const theirs = !!S && !!S.you && !S.guest && ((S.status === 'waiting' && S.creator) || (S.status === 'active' && !myTurn()));
  if (!theirs) { if (turnedOn) { question = null; turnedOn = false; } waitingAt = -1; $('alerts').hidden = true; return; }
  if (waitingAt !== S.moves.length) { waitingAt = S.moves.length; waitingSince = performance.now(); }
  const now = turnedOn || S.status === 'waiting' || (S.moves.length > 0 && (!S.base || performance.now() - waitingSince > 20000));
  if (now && question === undefined) { question = null; turnQuestion().then(q => { question = q; drawAlerts(); }, () => {}); }
  const home = question === 'home';
  if (!turnedOn && question) {
    setLabel($('alerts-title'), home ? 'Get an alert when it’s your move' : 'Get an alert when it’s your move?');
    if (!$('alerts-text').textContent) setLabel($('alerts-text'), home ? 'On an iPhone or iPad this only works from your Home Screen. Add CheckBlitz there, open it from there, and turn on alerts in Settings.' : 'You can close CheckBlitz while you wait. This device will tell you when it’s your turn.');
    setLabel($('alerts-yes'), home ? 'Show me how' : 'Turn on alerts');
  }
  $('alerts').hidden = !(now && (question || turnedOn));
}
async function alertsYes() {
  if (question === 'home') { window.rrInstall(); return; }
  const b = $('alerts-yes');
  b.disabled = true; $('alerts-text').textContent = 'Turning on…';
  try {
    if (await turnsOn()) {
      turnedOn = true;
      $('alerts-title').textContent = 'Alerts are on'; $('alerts-text').innerHTML = 'You can close CheckBlitz now. To turn them off, go to <a href="/settings#alerts">Settings</a>.'; $('alerts-btns').hidden = true;
    } else $('alerts-text').textContent = Notification.permission === 'denied' ? BLOCKED : 'Your browser needs your OK first. Press the button again and choose “Allow”.';
  } catch (e) { $('alerts-text').textContent = 'That didn’t work. Please try again. ' + (e.message || ''); }
  b.disabled = false; drawAlerts();
}
function alertsNo() { noQuestion(); question = null; drawAlerts(); }
// While the page is being looked at, the server hears so every few seconds and sends no alerts about this game.
let seenAt = -1e9;
const seenNow = () => { if (document.hidden || performance.now() - seenAt < 8000) return ''; seenAt = performance.now(); return '&s=1'; };
function gameShown() {
  if (document.hidden) { seenAt = -1e9; if (S && S.you && !S.guest && navigator.sendBeacon) navigator.sendBeacon(`/api/online/${S.id}/away`); }
  else clearTurn(gameId());
}
let quiet = 0, lastVer = null; // polls in a row with no change
async function poll() {
  clearTimeout(pollT);
  const before = sends;
  try {
    if (!sending) { const j = await api(`/api/online/${S ? S.id : gameId()}?ver=${S ? S.ver : -1}&chat=${S ? S.chatN || 0 : 0}${(!S || S.you) && performance.now() - watchAt > 10000 ? '&w=1' : ''}${seenNow()}`); if (before === sends) apply(j); } // an answer from before your move is out of date
  } catch (e) {
    if (e.gone && !e.why && S && !S.guest && (S.you || S.watching)) { location.href = loginLink(''); return; } // the login ran out during the game
    if (e.gone && !(S && S.you)) { showGone(e.message, e.why); return; }
    if (e.message !== 'login') { trouble = true; $('status-text').textContent = e.message; }
  }
  nudge(); drawAlerts();
  // How often to check for the other player's move. Each check is one request to the server, and the free
  // plan allows 100,000 a day, so: quick while waiting for their move (slowing down from 1.2 s to 3 s while
  // nothing changes), every second while pre-moves are waiting, every 4 s on your own move, every 3 s in the lobby and every 10 s in a hidden tab.
  // After the game only a rematch can still come: less and less often, up to every 10 minutes.
  if (S && S.ver + ':' + S.chatN === lastVer) quiet++; else quiet = 0;
  lastVer = S ? S.ver + ':' + S.chatN : null;
  const theirMove = S && S.status === 'active' && !myTurn();
  const over = S && S.status !== 'active' && S.status !== 'waiting';
  // Someone watching stops asking while they look at something else, and asks less often once nothing has moved for some minutes.
  if (S && S.watching && document.hidden) return;
  const wait = S && S.watching && !over ? Math.min(30000, 3000 * Math.pow(1.05, Math.max(0, quiet - 100))) : over ? Math.min(600000, 3000 * Math.pow(1.1, quiet)) : document.hidden ? 10000 : theirMove && premoves.length ? 1000 : theirMove ? Math.min(3000, 1200 * Math.pow(1.15, quiet)) : S && S.status === 'active' ? 4000 : 3000;
  if (!S || S.status === 'waiting' || S.status === 'active' || (S.status !== 'active' && !S.rematch)) pollT = setTimeout(poll, wait);
}
// The link was already used, or the game was cancelled.
function showGone(text, why) {
  $('game').hidden = true; $('gone').hidden = false;
  if (why) $('gone-why').textContent = why;
  $('gone-mine').hidden = !!why; // they are logged in already
  $('gone-text').textContent = text; $('gone-login').href = loginLink('login=1&');
}
// The player who sent the link may have closed the page: say what to do instead of waiting in silence.
function nudge() {
  const away = !!S && S.guest && S.status === 'active' && !myTurn() && S.moves.length < 2 && performance.now() - startedAt > 20000;
  $('nudge').hidden = !away;
  if (away) $('nudge').textContent = `${S[them()] || 'Your friend'} may not be looking at the game. Send them a message to say you’re here.`;
}
const gameId = () => location.pathname.split('/')[2];
async function send(action, body = {}) {
  sending = true; sends++; const was = S.status;
  let oops = ''; // what went wrong, so that drawing the board again doesn't wipe it
  let known = true; // whether the server has said how the game stands
  try { apply(await api(`/api/online/${S.id}/${action}`, body)); if (action === 'resign') leaving = null; } catch (e) {
    if (action === 'move' && e.offline && sent && sent.tries < 5) unsent = { ...sent, before: S.moves.slice(0, -1).join(' ') };
    if (e.offline && action === 'resign') { const tries = leaving ? leaving.tries + 1 : 0; leaving = tries < 5 ? { abort: !!body.abort, tries } : null; }
    else if (e.offline && action === 'draw') e.message = e.message.replace('Trying again…', 'Press the button again when it is back.');
    // Waits longer each time, with the move still on the board, before looking how the game stands and sending it again.
    const again = action === 'move' ? unsent : leaving, stuck = e.offline && (action === 'move' || action === 'resign');
    if (again && e.offline) { $('status-text').textContent = e.message; await new Promise(r => setTimeout(r, 500 * 2 ** again.tries)); }
    try { apply(await api(`/api/online/${S.id}`)); } catch (e2) { if (e2.gone) { sending = false; showGone(e2.message); return; } known = false; S.ver = -1; if (!unsent) premoves = []; sent = null; } trouble = !!e.offline;
    if (stuck && S.status === 'active' && !unsent && !leaving) e.message = action === 'move' ? 'The server isn’t answering, so your move wasn’t played. Please try again.' : 'The server isn’t answering, so you are still in the game. Please try again.';
    if (was !== 'active' || S.status === 'active') $('status-text').textContent = oops = e.message; // over by now: it says how it ended, not that the button came too late
  }
  sending = false;
  if (known && sendAgain()) return;
  if (action === 'move') moveAnswered();
  if (oops && S.status === 'active') $('status-text').textContent = oops;
  playPremove();
  // What went wrong stays to be read: the next look at the game would write over it.
  if (oops && known && S.status === 'active') { clearTimeout(pollT); pollT = setTimeout(poll, 4000); } else poll();
}
// The move is still on the board. Once the connection is back it is sent again, if the game stands as it did before it;
// if it did arrive, or the game is over, there is nothing to send.
function sendAgain() {
  if (leaving && !sending) {
    if (S.status === 'active' && canAbort() === leaving.abort) { send('resign', leaving.abort ? { abort: true } : {}); return true; }
    leaving = null;
  }
  const m = unsent;
  if (!m || sending) return false;
  unsent = null;
  if (S.status !== 'active' || S.moves.join(' ') !== m.before) return false;
  commit(m.move, m.premove, m.tries + 1);
  return true;
}
// The server can turn a move down, for example when the connection drops: try a pre-move
// again a few times. Pre-moves lined up after a move that wasn't played no longer make sense.
function moveAnswered() {
  const m = sent; sent = null;
  if (!m || S.moves.length >= m.plies) return;
  premoves = m.premove && m.turned < 3 ? [Object.assign(m.premove, { tries: m.turned + 1 }), ...premoves] : [];
  pick(selected); render();
}
async function moveTo(from, to, at = to) {
  const p = pos(), pc = p.board.get(from);
  let promotion;
  if (pc && pc.role === 'pawn' && (to >> 3 === 7 || to >> 3 === 0)) { promotion = await askPromotion(pc.color); if (!promotion) { render(); return; } }
  const n = normalizeMove(p, { from, to, promotion });
  if (!p.isLegal(n)) return;
  pick(null);
  chooseMove(n, at);
}
function commit(n, premove, tries = 0) {
  // Show the move straight away, then confirm with the server.
  const u = makeUci(n), ver = S.ver, ply = S.moves.length;
  S.moves = S.moves.concat([u]); rebuild(); pick(selected); render(); lastMoveSound();
  sent = { plies: S.moves.length, move: n, premove, turned: premove && premove.tries || 0, tries }; // turned: times turned down
  send('move', { uci: u, ver, ply });
}
let closePromotion = () => {}; // when the game ends while choosing
function askPromotion(c) {
  return new Promise(ok => {
    const row = $('promo-row');
    row.innerHTML = ['queen', 'rook', 'bishop', 'knight'].map(r => `<button class="promo-btn" data-r="${r}" style="background-image:url('${pieceImg(c, r)}')" aria-label="${r}"></button>`).join('');
    $('promo').hidden = false;
    const res = promoKeys(keys, $('promo'), ok);
    const fin = r => { $('promo').hidden = true; closePromotion = () => {}; res(r); };
    closePromotion = () => fin(null);
    for (const b of row.querySelectorAll('button')) b.onclick = () => fin(b.dataset.r);
    $('promo-cancel').onclick = () => fin(null);
  });
}
function sqAt(x, y) { const el = document.elementFromPoint(x, y); const s = el && el.closest && el.closest('#board .sq'); return s ? parseSquare(s.dataset.sq) : undefined; }
let press = null;
let keys = null; // the board for the keyboard and screen readers (board-keys.js)
const canPick = () => canPremove() || (myTurn() && !sending);
// A square was tapped or chosen with the keyboard. Returns true if it picked a piece up.
function choose(sq) {
  if (asked) { if (sq === asked.at) return false; dropAsked(); } // the same square again is a double click; any other calls the move off
  if (selected !== null && targets.has(sq)) { go(selected, sq); return false; }
  const pc = shownBoard().get(sq);
  if (!pc || pc.color !== S.you) { if (selected === null) premoves = []; pick(null); render(); return false; } // a second tap elsewhere calls the pre-moves off
  pick(sq); render();
  return true;
}
function setupInput() {
  const board = $('board');
  keys = boardKeys(board, sq => { if (canPick()) choose(sq); });
  showConfirm = confirmBar($('pl-bot'), keys, confirmYes, () => { dropAsked(); render(); });
  confirmSwitch($('confirm-moves'), () => { if (!confirmOn()) dropAsked(); render(); });
  board.addEventListener('pointerdown', e => {
    if (press && press.ghost && press.id !== e.pointerId) return; // another finger, while a piece is being dragged
    if (e.button > 0 || !canPick()) return;
    const sq = sqAt(e.clientX, e.clientY); if (sq === undefined) return;
    if (targets.has(sq) || (shownBoard().get(sq) || {}).color === S.you) e.preventDefault();
    if (!choose(sq)) return;
    const pcEl = board.querySelector(`.sq[data-sq="${makeSquare(sq)}"] .pc`);
    press = { id: e.pointerId, sq, x: e.clientX, y: e.clientY, ghost: null, size: board.getBoundingClientRect().width / 8, img: pcEl && pcEl.style.backgroundImage };
    board.setPointerCapture && board.setPointerCapture(e.pointerId);
  });
  board.addEventListener('pointermove', e => {
    if (!press || press.id !== e.pointerId) return;
    if (!press.ghost && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6 && press.img) {
      press.ghost = document.createElement('div'); press.ghost.className = 'ghost';
      press.ghost.style.width = press.ghost.style.height = press.size + 'px'; press.ghost.style.backgroundImage = press.img;
      document.body.appendChild(press.ghost);
    }
    if (press.ghost) { press.ghost.style.left = (e.clientX - press.size / 2) + 'px'; press.ghost.style.top = (e.clientY - press.size / 2) + 'px'; }
  });
  board.addEventListener('pointerup', e => {
    if (!press || press.id !== e.pointerId) return;
    const p = press; press = null;
    if (p.ghost) { p.ghost.remove(); const to = sqAt(e.clientX, e.clientY); if (to !== undefined && selected === p.sq && targets.has(to)) { markDragDrop(); go(p.sq, to); } else render(); }
  });  board.addEventListener('pointercancel', e => { if (press && press.id !== e.pointerId) return; if (press && press.ghost) press.ghost.remove(); press = null; render(); });
  // The right mouse button calls the pre-moves off.
  board.addEventListener('contextmenu', e => { if (e.pointerType !== 'touch' && (premoves.length || asked)) { e.preventDefault(); premoves = []; asked = null; pick(null); render(); } });
}
// Share a win as a picture (win-card.js). It can go anywhere, so it doesn't name the friend who lost.
const won = () => S.status === 'finished' && !!S.you && S.result === (S.you === 'white' ? '1-0' : '0-1') && mvs.length > 0;
function shareWin() {
  openWinCard({ pos: pos(), player: S.you, last: S.moves[S.moves.length - 1], you: S.guest ? 'I' : S[S.you], opponent: 'a friend', note: '', moves: mvs.filter((_, i) => positions[i].turn === S.you).length,
    termination: S.termination, variant: S.variant === 'chess960' ? 'Chess960' : '', accuracy: null },
  { addAccuracy: S.moves.length < 2 || S.guest ? null : async () => { // the accuracy comes from a game review, on the main page
    try { location.href = `/board?review=${(await api(`/api/online/${S.id}/saved`)).id}&win=1`; } catch (e) { $('status-text').textContent = e.message; }
  } });
}
function game() {
  $('game').hidden = false;
  setupInput();
  chatSetup();
  $('b-flip').onclick = () => { flipped = !flipped; render(); };
  $('b-resign').onclick = () => { const abort = canAbort(); if (confirm(abort ? 'Abort this game?' : 'Resign this game?' + (inCup() ? ` It counts as a loss in the ${S.tournament.battle ? 'team battle' : 'tournament'}.` : ''))) send('resign', abort ? { abort } : {}); }; // the other player may move while the question is open
  $('b-draw').onclick = () => send('draw', { action: 'offer' });
  $('b-accept').onclick = async () => { $('b-accept').disabled = true; acceptedAt = performance.now(); await send('draw', { action: 'accept' }); $('b-accept').disabled = false; };
  $('b-decline').onclick = () => send('draw', { action: 'decline' });
  $('b-join').onclick = async () => { $('b-join').disabled = true; await send('join'); $('b-join').disabled = false; };
  $('b-copy').onclick = async () => { try { await navigator.clipboard.writeText($('invite-url').value); $('b-copy').textContent = 'Copied!'; } catch (e) { $('invite-url').select(); } };
  $('b-share').onclick = () => { if (navigator.share) navigator.share({ title: 'Play chess with me on CheckBlitz', url: $('invite-url').value }).catch(() => {}); else $('b-copy').click(); };
  $('b-cancel').onclick = async () => { try { if (await cancelLink(S.id)) location.href = '/play'; } catch (e) { alert(e.message); poll(); } };
  $('b-win').onclick = shareWin;
  $('alerts-yes').onclick = alertsYes; $('alerts-no').onclick = alertsNo; gameShown();
  $('b-watch').onclick = watchToggle;
  $('b-rematch').onclick = async () => { if (performance.now() - acceptedAt < 900) return; /* the second half of a double click on Accept, which stood here */ try { const j = S.rematch ? { id: S.rematch } : await api(`/api/online/${S.id}/rematch`, {}); location.href = '/play/' + j.id; } catch (e) { alert(e.message); } };
  setInterval(renderClocks, 100);
  const title = document.title;
  document.addEventListener('visibilitychange', () => { gameShown(); if (!document.hidden) { document.title = title; quiet = 0; poll(); } });
  poll();
  window.__play = { get S() { return S; }, moveUci: u => { const m = parseUci(u); return moveTo(m.from, m.to); }, poll };
}
document.addEventListener('DOMContentLoaded', () => { if (gameId()) game(); else lobby(); });
