// CheckBlitz's GIF and video maker: turns a game into a video (MP4) or an animated GIF, entirely in the browser.
import { parsePgn, startingPosition } from 'chessops/pgn';
import { parseSan, makeSan } from 'chessops/san';
import { parseFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';
import { normalizeMove } from 'chessops/chess';
import { setupPosition } from 'chessops/variant';
import { CLASSES } from './review.js';
import { rivalOf } from './bot-name.js';
import { countUse } from './count-use.js';
import { limitHtml, limitPopup, useQuota } from './plan.js';
import { glide, readSettings } from './style.js';
import { pgnLetters } from './pgn-letters.js';
import { loadArt, makeFilm } from './film.js';
import { filmToGif } from './film-gif.js';
import { canMakeVideo, canMake4K, filmToVideo } from './film-video.js';

const $ = id => document.getElementById(id);

// ---------------------------------------------------------------- reading the game
function readGame(text) {
  const games = parsePgn(pgnLetters(text));
  if (!games.length) return { error: 'No game found. Paste a PGN with moves like 1. e4 e5 2. Nf3.' };
  const g = games[0], h = g.headers;
  const start = startingPosition(h);
  if (start.isErr) return { error: 'This game starts from a position I can’t read.' };
  const pos = start.value, frames = [{ pos: pos.clone(), last: null, label: '' }];
  let bad = null;
  for (const node of g.moves.mainline()) {
    const m = parseSan(pos, node.san);
    if (!m) { bad = node.san; break; }
    const san = makeSan(pos, m), num = Math.floor(pos.fullmoves);
    const label = pos.turn === 'white' ? `${num}. ${san}` : `${num}… ${san}`;
    pos.play(m);
    frames.push({ pos: pos.clone(), last: m, label });
  }
  if (frames.length < 2) return { error: bad ? `I couldn’t read the move “${bad}”.` : 'That game has no moves.' };
  const name = k => { const v = (h.get(k) || '').trim(); return v && v !== '?' ? v : ''; };
  return { frames, white: name('White') || 'White', black: name('Black') || 'Black', result: name('Result'), event: name('Event'), year: (/^\d{4}/.exec(name('Date')) || [''])[0], bad, of: games.length };
}

// A game handed over from a game review: positions plus each move's label and the evaluation.
let reviewed = null;
function readReviewed() {
  try {
    const d = JSON.parse(localStorage.getItem('cb-gif-review') || 'null');
    if (!d || d.v !== 1 || !Array.isArray(d.fens) || d.fens.length < 2) return null;
    const frames = [];
    for (let i = 0; i < d.fens.length; i++) {
      const st = parseFen(d.fens[i]); if (st.isErr) return null;
      const last = i ? parseUci(d.last[i - 1]) : null;
      frames.push({ pos: { board: st.value.board }, last, label: i ? d.labels[i - 1] : '', cls: i ? d.cls[i - 1] : null, ev: d.evals ? d.evals[i] : null });
    }
    return { frames, white: d.white || 'White', black: d.black || 'Black', result: d.result || '', event: '', year: new Date(d.t).getFullYear() + '', flip: !!d.flip, sans: d.sans || [], title: d.name || '', reviewed: true };
  } catch (e) { return null; }
}
// One of your saved games without a review: just the moves, ready straight away (no daily review used).
async function loadPlain(id) {
  const r = await fetch('/api/games/' + encodeURIComponent(id), { credentials: 'same-origin' });
  if (!r.ok) throw Object.assign(new Error('Could not open that game.'), { out: r.status === 401 });
  const g = (await r.json()).game;
  const kind = g.variant.replace(/960$/, '').replace('threecheck', '3check'); // the others, such as "No castling", are normal chess from another start
  const rules = ['crazyhouse', 'kingofthehill', '3check', 'atomic', 'antichess', 'horde', 'racingkings'].includes(kind) ? kind : 'chess';
  const st = parseFen(g.start_fen); if (st.isErr) throw new Error('This game starts from a position I can’t read.');
  const p0 = setupPosition(rules, st.value); if (p0.isErr) throw new Error('This game starts from a position I can’t read.');
  const pos = p0.value, frames = [{ pos: pos.clone(), last: null, label: '' }];
  for (const u of g.moves) {
    const raw = parseUci(u); if (!raw) break;
    const m = normalizeMove(pos, raw); if (!pos.isLegal(m)) break;
    const san = makeSan(pos, m), num = Math.floor(pos.fullmoves);
    const label = pos.turn === 'white' ? `${num}. ${san}` : `${num}… ${san}`;
    pos.play(m); frames.push({ pos: pos.clone(), last: m.from === undefined ? m : raw, label });
  }
  let ex = {}; try { ex = JSON.parse(g.extra || '{}') || {}; } catch (e) {}
  const bot = ex.opponent || rivalOf(g.preset, ex);
  const names = ex.names ? [ex.names.white, ex.names.black] : g.player_color === 'black' ? [bot, g.username] : [g.username, bot];
  const winner = g.result === 'draw' ? null : g.result === 'win' ? g.player_color : g.player_color === 'white' ? 'black' : 'white';
  return { frames, white: names[0], black: names[1], result: winner ? (winner === 'white' ? '1-0' : '0-1') : '½-½', event: '', year: new Date(g.created_at).getFullYear() + '',
    flip: g.player_color === 'black' && !ex.names, title: g.name || '', reviewed: false, plain: true };
}
// Shown until there is a game: Morphy's Opera game (Paris, 1858).
const EXAMPLE = '[White "Paul Morphy"]\n[Black "Duke & Count"]\n[Date "1858"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0';
const useReviewed = () => reviewed && !$('use-pgn').checked;
const about = G => `${G.title ? G.title + ' · ' : ''}${G.white} vs ${G.black}`;
const currentGame = () => useReviewed() ? reviewed : readGame($('pgn').value);

// ---------------------------------------------------------------- the choices on the page
function options(G) {
  const from = Math.max(0, parseInt($('from').value, 10) || 0), to = parseInt($('to').value, 10) || 0, end = G.frames.length - 1;
  // A game from a set-up position can begin at a later move, and with Black's.
  const at = /^(\d+)(\.|…)/.exec((G.frames[1] || {}).label || ''), before = at ? (at[1] - 1) * 2 + (at[2] === '…' ? 1 : 0) : 0;
  return {
    shape: document.querySelector('input[name=shape]:checked').value, night: $('night').value === 'night',
    flip: $('flip').checked, names: $('names').checked, title: (G.title && $('game-name').checked && G.title) || undefined, coords: $('coords').checked, last: $('last').checked, smooth: $('smooth').checked,
    labels: G.reviewed ? $('labels').value : 'off', evalbar: !!G.reviewed && $('evalbar').checked, speed: +$('speed').value,
    // "From move 10" starts just before White's 10th move; "to move 20" ends after Black's 20th.
    from: Math.min(end, Math.max(0, (from - 1) * 2 - before)), to: to > 0 ? Math.max(0, Math.min(end, to * 2 - before)) : end,
  };
}
const clock = ms => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function say(text, bad = false) { $('msg').className = bad ? 'msg bad' : 'msg'; $('msg').textContent = text; }

// ---------------------------------------------------------------- the preview
// It shows the film itself, so what you see is what you get.
const show = { film: null, at: 0, playing: !matchMedia('(prefers-reduced-motion: reduce)').matches, tick: 0, turn: 0 };
const stage = $('stage'), stageCtx = stage.getContext('2d');
function sizeStage() {
  if (!show.film) return;
  const { w, h } = show.film.shape, width = Math.min(w, Math.round(stage.clientWidth * Math.min(3, devicePixelRatio || 1))) || w;
  if (stage.width !== width || stage.height !== Math.round(h * width / w)) { stage.width = width; stage.height = Math.round(h * width / w); }
}
function drawStage() {
  if (!show.film) return;
  show.film.draw(stageCtx, show.at);
  $('seek').value = Math.round(1000 * show.at / show.film.duration);
  $('clock').textContent = `${clock(show.at)} / ${clock(show.film.duration)}`;
}
function play(on) {
  show.playing = on; show.tick = 0;
  $('play').textContent = on ? '❚❚' : '▶'; $('play').setAttribute('aria-label', on ? 'Pause' : 'Play');
}
let lastDrawn = -1;
function loop(now) {
  requestAnimationFrame(loop);
  if (!show.film || !show.playing || busy || $('preview').hidden || document.hidden) { show.tick = 0; return; }
  if (show.tick) show.at = (show.at + Math.min(100, now - show.tick)) % show.film.duration;
  show.tick = now;
  if (Math.abs(show.at - lastDrawn) < 12) return;
  lastDrawn = show.at; drawStage();
}
// Makes the film again after every change on the page. The preview goes on from the same move.
async function refresh() {
  const turn = ++show.turn;
  describe();
  const mine = currentGame(), G = mine.error ? readGame(EXAMPLE) : mine, o = options(G);
  if (o.from >= o.to) { say('Those move numbers leave nothing to show.', true); return; }
  if ($('msg').classList.contains('bad')) say('');
  let art;
  try { art = await loadArt(G.white + G.black + (G.title || '')); } catch (e) { say('The pieces could not be loaded. Check your connection and reload the page.', true); return; }
  if (turn !== show.turn) return;
  const old = show.film, film = makeFilm(G, o, art);
  if (!old || old.G.white !== G.white || old.frames[0].pos !== film.frames[0].pos && old.G !== G) show.at = 0;
  else { const i = old.frames.findIndex(f => f.stop > show.at), same = film.frames.find(f => f.pos === old.frames[i]?.pos); show.at = same ? same.start + same.slide + same.settle : 0; }
  show.film = film; show.example = !!mine.error;
  $('example').hidden = !show.example;
  stage.setAttribute('aria-label', `Preview: ${o.title ? o.title + ', ' : ''}${G.white} against ${G.black}`);
  $('film-card').classList.toggle('post', o.shape === 'post');
  backToPreview(); sizeStage(); drawStage();
}
function backToPreview() { $('preview').hidden = false; $('result').hidden = true; $('step3').textContent = 'Preview'; $('video-row').hidden = false; }

// ---------------------------------------------------------------- how many files a day
// Without Pro: 3 GIFs and videos a day (src/plan.js, and FREE_LIMITS in src/worker.js). Only a finished file counts, and
// making exactly the same one again is free: its name for the count is made from everything that decides how it looks.
function fileRef(kind, G, o) {
  const st = readSettings(), size = $(kind === 'gif' ? 'size' : 'video-size').value;
  const text = JSON.stringify([kind, size, o, G.white, G.black, G.result, st.theme, st.pieces, G.frames.map(f => [f.label, f.cls || '', f.ev ? f.ev.txt : ''])]);
  let a = 0x811c9dc5, b = 0x1b873593;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995) ^ b >>> 15; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
function showLeft(q) {
  const counted = !q.pro && q.limit != null && q.used != null, left = counted ? Math.max(0, q.limit - q.used) : 0;
  $('left').hidden = !counted || !left;
  $('left').textContent = `${left} of today’s ${q.limit} free GIFs and videos left.`;
  $('limit-box').innerHTML = counted && !left ? limitHtml('gif', q) : '';
}
const checkLeft = async () => showLeft(await useQuota('gif', 'look', true));

// ---------------------------------------------------------------- making the file
let busy = false, stop = false, lastUrl = null, typing = 0;
// The game's own name when it is on the picture, else the two players. Letters of every language stay.
const clean = t => [...String(t).replace(/[^\p{L}\p{M}\p{N} _.-]+/gu, '').trim().replace(/\s+/g, '-').replace(/^[.-]+/, '')].slice(0, 55).join('');
const fileName = (G, title, ext) => (clean(title || '') || clean(`${G.white}-vs-${G.black}`)) + (G.year ? '-' + G.year : '') + '.' + ext;
async function make(kind) {
  if (busy) return;
  const G = currentGame();
  if (G.error) { say($('pgn').value.trim() ? G.error : 'Paste a game first, or pick one of your games.', true); $('pgn').focus(); return; }
  const o = options(G);
  if (o.from >= o.to) { say('Those move numbers leave nothing to show.', true); return; }
  busy = true; stop = false;
  const ref = fileRef(kind, G, o), room = await useQuota('gif', ref, true);
  if (!room.ok) { busy = false; say(''); showLeft(room); limitPopup('gif', room); return; }
  // The preview of a game pasted just now is still to come. Made later, it would take the place of the finished file.
  if (typing) { clearTimeout(typing); typing = 0; await refresh(); }
  say(kind === 'gif' ? 'Making your GIF…' : 'Making your video… keep this page open.');
  for (const id of ['make', 'make-video']) $(id).disabled = true;
  $('bar').hidden = $('stop').hidden = false; $('bar-i').style.width = '0';
  const work = { progress: p => { $('bar-i').style.width = Math.round(100 * p) + '%'; }, stopped: () => stop };
  let blob = null, note = '';
  try {
    const film = makeFilm(G, o, await loadArt(G.white + G.black + (G.title || '')), { endHold: kind === 'gif' ? 3000 : 1500 });
    if (kind === 'gif') blob = await filmToGif(film, +$('size').value, work);
    else {
      const uhd = $('video-size').value === '4k', video = await filmToVideo(film, { ...work, uhd });
      if (video) { blob = video.blob; note = uhd && !video.uhd ? 'This device could not make a 4K video, so this one is Full HD.' : ''; }
    }
    // Counted before it is handed over: another tab may have made today's last one meanwhile.
    const got = blob && await useQuota('gif', ref);
    if (got) showLeft(got);
    if (got && !got.ok) { say(''); limitPopup('gif', got); } else if (blob) { finished(blob, kind, G, film, o.title); say(G.bad ? `Stopped at “${G.bad}”: I couldn’t read that move.` : note, !!G.bad); } else say('');
  } catch (e) {
    console.warn(e);
    say(kind === 'gif' ? 'Something went wrong while making the GIF. A smaller size may work.' : 'This browser could not make the video. Try Chrome or Safari, or make a GIF instead.', true);
  }
  $('bar').hidden = $('stop').hidden = true;
  busy = false; $('make').disabled = false; $('make-video').disabled = !videoWorks;
}
function finished(blob, kind, G, film, title) {
  countUse('gif');
  if (lastUrl) URL.revokeObjectURL(lastUrl);
  lastUrl = URL.createObjectURL(blob);
  const gif = kind === 'gif', name = fileName(G, title, gif ? 'gif' : 'mp4'), what = gif ? 'GIF' : 'video';
  $('made').innerHTML = gif ? `<img id="gif-img" src="${lastUrl}" alt="Animated chess game">` : `<video id="video" src="${lastUrl}" controls autoplay muted loop playsinline></video>`;
  $('dl').href = lastUrl; $('dl').download = name; $('dl').textContent = `⬇ Download ${what}`;
  $('facts').textContent = `${clock(film.duration)} long · ${(blob.size / 1048576).toFixed(1)} MB`;
  const file = new File([blob], name, { type: blob.type });
  $('share').hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
  $('share').onclick = () => navigator.share({ files: [file] }).catch(() => {});
  $('preview').hidden = true; $('result').hidden = false; $('step3').textContent = `Your ${what}`; $('video-row').hidden = !gif;
  // Only once the picture is there and has its height: before that the page still grows, and the phone would end up beside it.
  // The top of the card, or a little further down where that is needed for the whole Download button.
  const show = () => {
    const top = $('film-card').getBoundingClientRect().top, end = $('dl').getBoundingClientRect().bottom;
    if (top < 0 || top > innerHeight * 0.6 || end > innerHeight) scrollBy({ top: Math.max(top - 64, end - innerHeight + 10), behavior: glide() });
  };
  $('made').firstElementChild.addEventListener(gif ? 'load' : 'loadedmetadata', () => requestAnimationFrame(show), { once: true });
}

function describe() {
  const useRv = useReviewed(), full = !!(useRv && reviewed.reviewed);
  $('rv-box').hidden = !reviewed; $('pgn-box').hidden = !!useRv;
  for (const id of ['labels', 'evalbar']) $(id).disabled = !full;
  $('game-name-row').hidden = !(useRv && reviewed.title);
  $('rv-need').hidden = full;
  if (useRv) { $('info').textContent = ''; return; }
  const G = readGame($('pgn').value);
  $('info').textContent = !$('pgn').value.trim() ? '' : G.error ? G.error : `${G.white} vs ${G.black}${G.year ? ' (' + G.year + ')' : ''} · ${moveCount(G.frames.length - 1)}${G.bad ? ` · stops at “${G.bad}”, which I couldn’t read` : ''}${G.of > 1 ? ` · the first of ${G.of} games in this text` : ''}`;
}
// Your own saved games: picking one reviews it, then comes back here with labels and the evaluation bar.
// The move numbers were meant for the game before this one.
const allMoves = () => { $('from').value = $('to').value = ''; };
// A pasted game is still there after making an account on the way, or when the page is opened again in this tab.
const PASTED = 'cb-gif-pasted', owner = () => { try { return localStorage.getItem('cb-owner') || ''; } catch (e) { return ''; } }; // whose browser this is (src/pwa-head.html)
function keepPasted() { try { const pgn = $('pgn').value; if (pgn.trim()) sessionStorage.setItem(PASTED, JSON.stringify({ who: owner(), pgn })); else sessionStorage.removeItem(PASTED); } catch (e) {} }
function takePasted() { try { const d = JSON.parse(sessionStorage.getItem(PASTED) || 'null'); if (d && (!d.who || d.who === owner())) $('pgn').value = d.pgn; } catch (e) {} }
async function loadMyGames() {
  const box = $('my-games');
  let r;
  try { r = await fetch('/api/games', { credentials: 'same-origin' }); } catch (e) { box.innerHTML = '<p class="muted small">Could not load your games.</p>'; return; }
  if (r.status === 401) { box.innerHTML = '<p class="muted small"><a href="/login?login=1&next=/gif">Log in</a> to use your own games, with move labels and the evaluation bar.</p>'; return; }
  if (!r.ok) { box.innerHTML = '<p class="muted small">Could not load your games.</p>'; return; }
  const games = ((await r.json()).games || []).filter(g => g.variant !== 'bughouse' && g.ply_count >= 2).slice(0, 20);
  if (!games.length) { box.innerHTML = '<p class="muted small">You have no saved games yet. <a href="/board">Play a game</a> and it will show up here.</p>'; return; }
  const opp = g => g.opponent || rivalOf(g.preset, g.bot);
  const res = { win: '🏆 Win', loss: 'Loss', draw: 'Draw' };
  const day = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  box.innerHTML = games.map(g => `<div class="mg"><span><b>${esc(g.name || 'vs ' + opp(g))}</b><span class="muted small">${g.name ? ' · vs ' + esc(opp(g)) : ''} · ${res[g.result] || g.result} · ${moveCount(g.ply_count)}${g.variant !== 'standard' ? ' · ' + esc(g.variant) : ''} · ${day(g.created_at)}</span></span>
    <span class="mgb"><a class="go2" href="/board?review=${g.id}&gif=1" title="Stockfish reviews the game first: move labels and the evaluation bar">With review</a><button type="button" class="plain" data-plain="${g.id}" title="Just the moves, straight away">Without review</button></span></div>`).join('');
  for (const b of box.querySelectorAll('[data-plain]')) b.onclick = async () => {
    b.disabled = true; b.textContent = 'Loading…';
    try {
      reviewed = await loadPlain(b.dataset.plain);
      $('use-pgn').checked = false; $('flip').checked = reviewed.flip; allMoves();
      $('rv-title').textContent = `${about(reviewed)} · ${reviewed.result} · ${moveCount(reviewed.frames.length - 1)}`;
      $('rv-sub').textContent = 'Without review: no move labels or evaluation bar';
      await refresh(); $('film-card').scrollIntoView({ behavior: glide() });
    } catch (e) {
      $('msg').className = 'msg bad';
      if (e.out) $('msg').innerHTML = 'You are logged out. <a href="/login?login=1&next=/gif">Log in again</a> to use your games.'; else $('msg').textContent = e.message || 'Could not open that game.';
    }
    b.disabled = false; b.textContent = 'Without review';
  };
}
const moveCount = plies => { const n = Math.ceil(plies / 2); return n + (n === 1 ? ' move' : ' moves'); };
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let videoWorks = true;
async function boot() {
  $('make').onclick = () => make('gif'); $('make-video').onclick = () => make('video');
  checkLeft();
  $('stop').onclick = () => { stop = true; };
  $('again').onclick = backToPreview;
  $('play').onclick = stage.onclick = () => play(!show.playing);
  $('seek').oninput = () => { if (!show.film) return; play(false); show.at = Math.min(show.film.duration - 1, show.film.duration * $('seek').value / 1000); drawStage(); };
  takePasted(); addEventListener('pagehide', keepPasted);
  $('pgn').onpaste = allMoves;
  $('pgn').oninput = () => { clearTimeout(typing); typing = setTimeout(() => { typing = 0; refresh(); }, 250); };
  $('choices').onchange = refresh; $('use-pgn').onchange = refresh; // the size changes only the file
  addEventListener('resize', () => { sizeStage(); drawStage(); });
  for (const e of ['cb-piece-set', 'cb-board-theme']) addEventListener(e, () => setTimeout(refresh));
  play(show.playing);
  canMakeVideo().then(ok => { videoWorks = ok; $('make-video').disabled = !ok; $('no-video').hidden = ok; $('video-size').disabled = !ok; });
  canMake4K().then(ok => { if (!ok) { $('uhd').disabled = true; $('uhd').textContent = '4K (not on this device)'; $('video-size').value = 'hd'; } });
  const q = new URLSearchParams(location.search);
  if (q.get('from') === 'review') {
    reviewed = readReviewed();
    if (reviewed) {
      $('rv-title').textContent = `${about(reviewed)}${reviewed.result ? ' · ' + reviewed.result : ''} · ${moveCount(reviewed.frames.length - 1)}`;
      $('flip').checked = reviewed.flip;
      const n = c => reviewed.frames.filter(f => f.cls === c).length;
      const bits = [['brilliant', '!!'], ['great', '!'], ['book', '📖']].filter(([c]) => n(c)).map(([c, sym]) => `${n(c)} ${CLASSES[c].label.toLowerCase()}`);
      $('rv-sub').textContent = 'Reviewed by Stockfish' + (bits.length ? ' · ' + bits.join(', ') : '');
    }
  }
  await refresh();
  requestAnimationFrame(loop);
  loadMyGames();
  const id = q.get('game');
  if (id && /^\d+$/.test(id)) {
    try {
      const r = await fetch('/api/public/game/' + id);
      if (r.ok) {
        const g = await r.json();
        const tags = [['Event', g.event], ['Date', g.year], ['White', g.white], ['Black', g.black], ['Result', g.result || '*']].filter(([, v]) => v);
        const sans = (g.moves || '').split(' ').filter(Boolean);
        let mv = ''; sans.forEach((s, i) => { mv += (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + s + ' '; });
        $('pgn').value = tags.map(([k, v]) => `[${k} "${String(v).replace(/"/g, "'")}"]`).join('\n') + '\n\n' + mv + (g.result || '');
        await refresh();
      }
    } catch (e) {}
  }
  window.__gifReady = true; window.__gifOptions = () => options(currentGame()); // for the tests
}
boot();
