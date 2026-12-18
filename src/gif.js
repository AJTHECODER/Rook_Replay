// CheckBlitz GIF maker: turns a PGN into an animated GIF, entirely in the browser (gifenc, MIT licence).
import { parsePgn, startingPosition } from 'chessops/pgn';
import { parseSan, makeSan } from 'chessops/san';
import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import { pieceImg, readSettings, THEME_PAIRS } from './style.js';

const $ = id => document.getElementById(id);
const ROLES = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'];

// ---------------------------------------------------------------- reading the game
function readGame(text) {
  const games = parsePgn(text);
  if (!games.length) return { error: 'No game found. Paste a PGN with moves like 1. e4 e5 2. Nf3.' };
  const g = games[0], h = g.headers;
  const start = startingPosition(h);
  if (start.isErr) return { error: 'This game starts from a position I can’t read.' };
  const pos = start.value, frames = [{ pos: pos.clone(), last: null, label: '' }];
  let ply = 0, bad = null;
  for (const node of g.moves.mainline()) {
    const m = parseSan(pos, node.san);
    if (!m) { bad = node.san; break; }
    const san = makeSan(pos, m), num = Math.floor(pos.fullmoves);
    const label = pos.turn === 'white' ? `${num}. ${san}` : `${num}… ${san}`;
    pos.play(m); ply++;
    frames.push({ pos: pos.clone(), last: m, label });
    if (ply >= 400) break;
  }
  if (frames.length < 2) return { error: bad ? `I couldn’t read the move “${bad}”.` : 'That game has no moves.' };
  const name = k => { const v = (h.get(k) || '').trim(); return v && v !== '?' ? v : ''; };
  return { frames, white: name('White') || 'White', black: name('Black') || 'Black', result: name('Result'), event: name('Event'), year: (name('Date') || '').slice(0, 4), bad };
}

// ---------------------------------------------------------------- drawing
const images = {};
function loadPieces() {
  const all = [];
  for (const color of ['white', 'black']) for (const role of ROLES) {
    const img = new Image(); img.src = pieceImg(color, role); images[color + role] = img;
    all.push(img.decode ? img.decode().catch(() => {}) : Promise.resolve());
  }
  return Promise.all(all);
}
function colors() {
  const T = THEME_PAIRS[readSettings().theme] || ['#eeeed2', '#769656'];
  return { light: T[0], dark: T[1] };
}
function drawFrame(ctx, f, o, G) {
  const N = o.size, sq = N / 8, strip = o.names ? Math.round(N * 0.075) : 0, foot = Math.round(N * 0.06);
  const C = colors();
  ctx.fillStyle = '#1b1e23'; ctx.fillRect(0, 0, N, N + strip * 2 + foot);
  const top = strip;
  const hl = new Set(o.last && f.last && f.last.from !== undefined ? [f.last.from, f.last.to] : []);
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = o.flip ? vr : 7 - vr, file = o.flip ? 7 - vf : vf, s = rank * 8 + file;
    const x = vf * sq, y = top + vr * sq, light = (rank + file) % 2 === 1;
    ctx.fillStyle = light ? C.light : C.dark; ctx.fillRect(x, y, Math.ceil(sq), Math.ceil(sq));
    if (hl.has(s)) { ctx.fillStyle = 'rgba(255, 235, 59, 0.42)'; ctx.fillRect(x, y, Math.ceil(sq), Math.ceil(sq)); }
    if (o.coords) {
      ctx.fillStyle = light ? C.dark : C.light; ctx.font = `bold ${Math.round(sq * 0.18)}px sans-serif`;
      if (vf === 0) { ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(String(rank + 1), x + 2, y + 2); }
      if (vr === 7) { ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText('abcdefgh'[file], x + sq - 2, y + sq - 1); }
    }
    const p = f.pos.board.get(s);
    if (p) { const img = images[p.color + p.role]; if (img && img.complete) ctx.drawImage(img, x, y, sq, sq); }
  }
  const font = px => `600 ${px}px -apple-system, Segoe UI, Roboto, sans-serif`;
  if (o.names) {
    const topName = o.flip ? G.white : G.black, botName = o.flip ? G.black : G.white;
    ctx.fillStyle = '#e8e6e3'; ctx.font = font(Math.round(strip * 0.5)); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillText(fit(ctx, (o.flip ? '♔ ' : '♚ ') + topName, N * 0.62), 8, strip / 2);
    ctx.fillText(fit(ctx, (o.flip ? '♚ ' : '♔ ') + botName, N * 0.62), 8, top + N + strip / 2);
    ctx.textAlign = 'right'; ctx.fillStyle = '#f2c94c'; ctx.fillText(f.label, N - 8, strip / 2);
  }
  // The checkblitz.com mark.
  const fy = top + N + strip;
  ctx.fillStyle = '#7fb069'; ctx.font = font(Math.round(foot * 0.55)); ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.fillText('♜ checkblitz.com', N - 8, fy + foot / 2);
  if (!o.names) { ctx.textAlign = 'left'; ctx.fillStyle = '#f2c94c'; ctx.fillText(f.label, 8, fy + foot / 2); }
  return { w: N, h: N + strip * 2 + foot };
}
function fit(ctx, t, max) { if (ctx.measureText(t).width <= max) return t; while (t.length > 3 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; }

// ---------------------------------------------------------------- making the GIF
let lastUrl = null;
async function make() {
  const G = readGame($('pgn').value);
  $('msg').className = 'msg'; $('msg').textContent = '';
  if (G.error) { $('msg').className = 'msg bad'; $('msg').textContent = G.error; return; }
  const o = { size: +$('size').value, flip: $('flip').checked, names: $('names').checked, coords: $('coords').checked, last: $('last').checked };
  const delay = +$('speed').value;
  const from = Math.max(0, parseInt($('from').value, 10) || 0), toMove = parseInt($('to').value, 10) || 0;
  // "From move 10" starts just before White's 10th move; "to move 20" ends after Black's 20th.
  const startPly = Math.min(G.frames.length - 1, Math.max(0, (from - 1) * 2));
  const endPly = toMove > 0 ? Math.min(G.frames.length - 1, toMove * 2) : G.frames.length - 1;
  const frames = G.frames.slice(startPly, endPly + 1);
  if (frames.length < 2) { $('msg').className = 'msg bad'; $('msg').textContent = 'Those move numbers leave nothing to show.'; return; }
  $('make').disabled = true; $('bar').hidden = false; $('bar-i').style.width = '0';
  await loadPieces();
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  const strip = o.names ? Math.round(o.size * 0.075) : 0, w = o.size, h = o.size + strip * 2 + Math.round(o.size * 0.06);
  canvas.width = w; canvas.height = h;
  // One palette for the whole GIF, from the first and last pictures (so colours don't flicker).
  drawFrame(ctx, frames[0], o, G); const a = ctx.getImageData(0, 0, w, h).data;
  drawFrame(ctx, frames[frames.length - 1], o, G); const b = ctx.getImageData(0, 0, w, h).data;
  const both = new Uint8ClampedArray(a.length + b.length); both.set(a); both.set(b, a.length);
  const palette = quantize(both, 256);
  const gif = GIFEncoder();
  for (let i = 0; i < frames.length; i++) {
    drawFrame(ctx, frames[i], o, G);
    const data = ctx.getImageData(0, 0, w, h).data;
    gif.writeFrame(applyPalette(data, palette), w, h, { palette: i === 0 ? palette : undefined, delay: i === 0 ? Math.max(1000, delay) : i === frames.length - 1 ? 3000 : delay });
    if (i % 4 === 3) { $('bar-i').style.width = Math.round(100 * i / frames.length) + '%'; await new Promise(r => setTimeout(r)); }
  }
  gif.finish();
  const blob = new Blob([gif.bytes()], { type: 'image/gif' });
  if (lastUrl) URL.revokeObjectURL(lastUrl);
  lastUrl = URL.createObjectURL(blob);
  const fname = (`${G.white}-vs-${G.black}${G.year ? '-' + G.year : ''}`).replace(/[^A-Za-z0-9 _.-]+/g, '').replace(/\s+/g, '-').slice(0, 60) + '.gif';
  $('result').innerHTML = `<img id="gif-img" src="${lastUrl}" alt="Animated chess game"><div class="dl"><a id="gif-dl" href="${lastUrl}" download="${fname}">⬇ Download GIF</a><button id="gif-share" hidden>Share</button></div>
    <div class="muted small" style="margin-top:6px">${frames.length - 1} moves · ${(blob.size / 1048576).toFixed(1)} MB</div>`;
  const file = new File([blob], fname, { type: 'image/gif' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    $('gif-share').hidden = false;
    $('gif-share').onclick = () => navigator.share({ files: [file], title: 'Chess GIF', text: 'Made with checkblitz.com' }).catch(() => {});
  }
  $('bar-i').style.width = '100%'; setTimeout(() => { $('bar').hidden = true; }, 400);
  $('make').disabled = false;
  if (G.bad) { $('msg').className = 'msg bad'; $('msg').textContent = `Stopped at “${G.bad}”: I couldn’t read that move.`; }
  window.__gif = { size: blob.size, frames: frames.length, w, h };
}

function describe() {
  const G = readGame($('pgn').value);
  $('info').textContent = !$('pgn').value.trim() ? '' : G.error ? G.error : `${G.white} vs ${G.black}${G.year ? ' (' + G.year + ')' : ''} · ${Math.ceil((G.frames.length - 1) / 2)} moves`;
}

async function boot() {
  $('make').onclick = make;
  $('pgn').oninput = describe;
  const q = new URLSearchParams(location.search);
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
        describe();
      }
    } catch (e) {}
  }
  window.__gifMake = make;
}
boot();
