// "Your year in chess" (/year): a few screens about one player's year and a picture to share. It is only for the player:
// nobody else can open it. A screen is left out when there is nothing nice to say (no wins, no puzzles), so it
// suits 3 games as well as 300. The numbers come from src/year-data.js.
import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { parseSan, makeSan } from 'chessops/san';
import { parseUci } from 'chessops/util';
import { BOTS } from './bots.js';
import { countUse } from './count-use.js';
import { loadOpenings, openingFor } from './opening-names.js';
import { Board } from './school-board.js';
import { STORY } from './story-data.js';
import { cardText, count, drawYearCard, islandSvg, num } from './year-card.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// In December the year is this one; after New Year it stays the one that just ended.
const today = new Date(), december = today.getMonth() === 11, year = today.getFullYear() - (december ? 0 : 1);

// ------------------------------------------------------------ the games
const NORMAL_RULES = ['standard', 'chess960', 'pawnsonly', 'noqueens', 'rooksonly', 'minorsonly', 'nocastling'];
// The last position of a game: { pos, last, flip }, or null for variants with other rules.
function ending(game) {
  if (!NORMAL_RULES.includes(game.variant)) return null;
  try {
    const pos = Chess.fromSetup(parseFen(game.start_fen).unwrap()).unwrap(), moves = game.moves.split(' ');
    for (const m of moves) pos.play(normalizeMove(pos, parseUci(m)));
    const last = moves[moves.length - 1];
    return { pos, last: [last.slice(0, 2), last.slice(2, 4)], flip: game.player_color === 'black' };
  } catch (e) { return null; }
}
const level = g => g.preset === 'max' ? 3200 : /^e\d+$/.test(g.preset || '') ? +g.preset.slice(1) : 0;
const special = g => STORY[g.story] || BOTS[g.bot];
const rival = (g, named = true) => g.friend ? (named ? g.friend : 'a friend') : g.variant === 'bughouse' ? 'Stockfish' : special(g) ? special(g).name
  : g.bot === 'coach' ? 'your coach' : g.preset === 'max' ? 'Stockfish Max' : level(g) ? `Stockfish ${level(g)}` : 'Stockfish';
const moves = g => Math.ceil(g.ply_count / 2);

// Italian Game: Giuoco Piano -> Italian Game. The London is filed under Queen's Pawn Game, but players call it the London.
const familyOf = name => /London System/.test(name) ? 'London System' : name.split(':')[0];
// The opening family played most, such as Italian Game: { name, n, tried, pos }.
async function favourite(starts) {
  const list = starts.length && await loadOpenings(), families = new Map();
  if (!list) return null;
  for (const [line, n] of starts) {
    const pos = Chess.default(), sans = [];
    // The line is cut at a number of letters, so its last move can be half a move.
    for (const m of line.split(' ')) { const move = m.length >= 4 && parseUci(m); if (!move || !pos.isLegal(normalizeMove(pos, move))) break; const mv = normalizeMove(pos, move); sans.push(makeSan(pos, mv)); pos.play(mv); }
    const found = openingFor(sans); if (!found) continue;
    const name = familyOf(found.name); families.set(name, (families.get(name) || 0) + n);
  }
  if (!families.size) return null;
  const [name, n] = [...families].reduce((a, b) => b[1] > a[1] ? b : a); // the newest one when several are level
  // Its board: the shortest line with exactly this name, or else the shortest one in the family.
  const line = list.filter(o => familyOf(o[1]) === name).sort((a, b) => (b[1] === name) - (a[1] === name) || a[2].length - b[2].length)[0], pos = Chess.default();
  for (const san of line[2].split(' ')) pos.play(parseSan(pos, san));
  return { name, n, tried: families.size, pos };
}

// ------------------------------------------------------------ the screens
// Each: { sky (a colour in year.html), pre, big, post, pieces (on the island) or board: { pos, last, flip } }
function screensFor(d, opening) {
  const list = [{ sky: 'evening', pre: `Hello, ${d.name}!`, big: `Your ${d.year} in chess`, post: 'Let’s look back at it.', pieces: ['knight', 'king', 'queen'], party: true }];
  const add = s => list.push(s), days = `on ${count(d.days, 'different day')}`;
  if (d.games) add({ sky: 'coral', pre: 'You finished', big: count(d.games, 'game'), post: `You made ${count(d.moves, 'move')}${d.days > 1 ? ` and came to play ${days}` : ''}.`, pieces: ['knight'] });
  if (d.wins) add({ sky: 'sun', pre: 'You won', big: count(d.wins, 'game'), post: !d.mates ? 'Well played!' : d.mates === d.wins ? (d.wins === 1 ? 'And it was checkmate!' : 'All of them by checkmate!') : `${num(d.mates)} of them by checkmate.`, pieces: ['king', 'queen'] });
  if (opening) add({ sky: 'teal', board: { pos: opening.pos, last: [], flip: false },
    ...(opening.n > 1 ? { pre: 'Your favourite opening', big: opening.name, post: `You played it ${num(opening.n)} times.` }
      : opening.tried > 1 ? { pre: 'You tried', big: `${opening.tried} openings`, post: `The newest one is the ${opening.name}.` } : { pre: 'Your first opening', big: opening.name, post: 'Every opening starts with one game.' }) });
  if (d.best) {
    const g = d.best, mate = /checkmate/i.test(g.termination || '');
    add({ sky: 'purple', pre: g.fair ? 'Your best win' : 'A win to remember', big: `You beat ${rival(g)}`,
      post: `${special(g) && level(g) ? `Level ${level(g)}. ` : ''}${mate ? 'Checkmate' : 'You won'} in ${count(moves(g), 'move')}.`, board: ending(g), pieces: ['queen'] });
  }
  if (d.solved) add({ sky: 'green', pre: 'You solved', big: count(d.solved, 'puzzle'), post: d.games || d.days < 2 ? 'Each one makes the next one easier to see.' : `You came to solve them ${days}.`, pieces: ['bishop'] });
  if (d.games > 1 && d.longest && moves(d.longest) >= 20) add({ sky: 'blue', pre: 'Your longest game', big: count(moves(d.longest), 'move'), post: `It was against ${rival(d.longest)}.`, pieces: ['rook', 'king'] });
  add({ sky: 'evening', card: true });
  return list;
}
// What goes on the picture. Friends are not named on it, and a win with hints or take-backs is left out.
function cardFor(d, opening) {
  const tiles = [[d.games, d.games === 1 ? 'game' : 'games'], [d.wins, d.wins === 1 ? 'win' : 'wins'], [d.solved, d.solved === 1 ? 'puzzle solved' : 'puzzles solved'], [d.days, d.days === 1 ? 'day of chess' : 'days of chess'], [d.moves, 'moves']];
  const lines = [];
  if (opening) lines.push([opening.n > 1 ? 'Favourite opening' : 'Newest opening', opening.name]);
  if (d.best && d.best.fair) lines.push(['Best win', `Beat ${rival(d.best, false)}${special(d.best) && level(d.best) ? ` (level ${level(d.best)})` : ''}`]);
  return { name: d.name, year: d.year, tiles: tiles.filter(t => t[0]).slice(0, 4), lines };
}

// ------------------------------------------------------------ showing them
const root = $('#year');
function show(html, sky) { root.dataset.sky = sky; $('#screen').innerHTML = html; }
const words = s => `<div class="words"><p class="pre">${esc(s.pre)}</p><h1 tabindex="-1">${esc(s.big)}</h1><p class="post">${esc(s.post)}</p></div>`;

function nothingYet(d) {
  show(words({ pre: `Hello, ${d.name}!`, big: december ? `Your ${year} can still start` : `See you in ${year + 1}`, post: december ? 'Finish a game or solve a puzzle, and your year will be here.' : `You have no games or puzzles from ${year}. Your ${year + 1} will be here in December.` })
    + islandSvg(['pawn']) + '<div class="acts"><a class="btn primary" href="/board">Play a game</a><a class="btn" href="/puzzles">Solve a puzzle</a></div>', 'evening');
}

function start(d, opening) {
  const screens = screensFor(d, opening), card = cardFor(d, opening);
  let at = 0, blob = null, used = false;
  const file = () => new File([blob], `checkblitz-${year}.png`, { type: 'image/png' });
  const counted = () => { if (!used) { used = true; countUse('year-picture'); } }; // once, however often it is shared or saved
  // Made before the last screen opens: iPhones only open the share sheet straight after a tap.
  const picture = drawYearCard(card).then(c => new Promise(res => c.toBlob(res, 'image/png'))).then(b => { if (!b) throw new Error('no picture'); blob = b; return URL.createObjectURL(b); });
  picture.catch(() => {});

  function showCard() {
    show(`<div class="words"><h1 tabindex="-1">That was your ${year}!</h1></div><img class="pic" alt="${esc(cardText(card))}">
      <div class="acts"><button type="button" class="primary" id="y-share" hidden>Share…</button><button type="button" class="btn" id="y-save" disabled>Save picture</button><button type="button" class="btn" id="y-copy" hidden>Copy picture</button></div>
      <p class="note" id="y-note" role="status">Only you can see these pages.${december ? ` Games you finish before New Year still count.` : ''}</p>`, 'evening');
    const say = t => { const n = $('#y-note'); if (n) n.textContent = t; };
    picture.then(url => {
      if (!$('.pic')) return; // already on another screen
      $('.pic').src = url;
      $('#y-save').disabled = false;
      $('#y-share').hidden = !(navigator.canShare && navigator.canShare({ files: [file()] }));
      $('#y-copy').hidden = !(window.ClipboardItem && navigator.clipboard && navigator.clipboard.write);
      $('#y-share').onclick = async () => {
        try { await navigator.share({ files: [file()], text: cardText(card) }); counted(); }
        catch (e) { if (!e || e.name !== 'AbortError') say('Sharing did not work here. You can save the picture instead.'); }
      };
      $('#y-save').onclick = () => {
        const a = document.createElement('a'); a.href = url; a.download = file().name; document.body.appendChild(a); a.click(); a.remove();
        counted(); say('Picture saved.');
      };
      $('#y-copy').onclick = async () => {
        try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); counted(); say('Copied. Paste it into WhatsApp or any chat.'); }
        catch (e) { say('Copying did not work here. You can save the picture instead.'); }
      };
    }).catch(() => say('Could not make the picture. Open this page again to try once more.'));
  }
  function go(to, focus = true) {
    if (to < 0 || to >= screens.length) return;
    at = to;
    const s = screens[at];
    if (s.card) showCard();
    else {
      show(words(s) + (s.board ? '<div id="board"></div>' : islandSvg(s.pieces, s.party)), s.sky);
      if (s.board) { const b = Board($('#board')); b.set(s.board.pos, s.board.flip); b.S.last = s.board.last; b.draw(); }
    }
    $('#back').disabled = at === 0;
    $('#next').hidden = at === screens.length - 1; $('#again').hidden = !$('#next').hidden;
    $('#next').textContent = at ? 'Next' : 'Start';
    $('#dots').innerHTML = screens.map((_, i) => `<i${i === at ? ' class="on"' : ''}></i>`).join('');
    $('#dots').setAttribute('aria-label', `Screen ${at + 1} of ${screens.length}`);
    if (focus) $('#screen h1').focus({ preventScroll: true }); // so that screen readers read the new screen
  }
  $('#bar').hidden = false;
  $('#back').onclick = () => go(at - 1); $('#next').onclick = () => go(at + 1); $('#again').onclick = () => go(0);
  document.addEventListener('keydown', e => { if (e.altKey || e.ctrlKey || e.metaKey) return; if (e.key === 'ArrowRight') go(at + 1); if (e.key === 'ArrowLeft') go(at - 1); });
  let touch = null;
  root.addEventListener('touchstart', e => { touch = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  root.addEventListener('touchend', e => {
    if (!touch) return; const x = e.changedTouches[0].clientX - touch[0], y = e.changedTouches[0].clientY - touch[1]; touch = null;
    if (Math.abs(x) > 50 && Math.abs(x) > 2 * Math.abs(y)) go(at + (x < 0 ? 1 : -1));
  }, { passive: true });
  go(0, false);
}

(async () => {
  try {
    const r = await fetch(`/api/year?year=${year}&tz=${today.getTimezoneOffset()}`, { credentials: 'same-origin' });
    if (r.status === 401) { location.href = '/login?next=/year'; return; }
    if (!r.ok) throw new Error('no answer');
    const d = await r.json();
    if (d.games || d.solved) start(d, await favourite(d.starts)); else nothingYet(d);
  } catch (e) { show(words({ pre: 'Sorry!', big: 'That did not load', post: 'Check your internet and open this page again.' }), 'evening'); }
})();
