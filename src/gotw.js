// CheckBlitz game of the week: shows the featured game (from /api/gotw) with a move-by-move replay.
import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen, makeFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { parseUci, makeUci } from 'chessops/util';
import { glide, pieceImg, readSettings, applyBoardTheme } from './style.js';
import { boardImage, spoken } from './board-keys.js';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let W = [], cur = 0, positions = [], moves = [], sans = [], idx = 0, timer = null, flip = false;
const fmtWeek = s => { const a = new Date(s + 5.5 * 3600000), b = new Date(s + 6 * 86400000 + 5.5 * 3600000), o = { day: 'numeric', month: 'short', timeZone: 'UTC' }; return `${a.toLocaleDateString(undefined, o)} – ${b.toLocaleDateString(undefined, { ...o, year: 'numeric' })}`; };
function load(i) {
  cur = i; stop();
  const g = W[i].game;
  const pos = Chess.fromSetup(parseFen(g.startFen).unwrap()).unwrap();
  positions = [pos.clone()]; moves = []; sans = [];
  for (const u of g.moves) { const m = parseUci(u); if (!m) break; const n = normalizeMove(pos, m); if (!pos.isLegal(n)) break; sans.push(makeSan(pos, n)); moves.push(n); pos.play(n); positions.push(pos.clone()); }
  flip = g.you === 'black'; idx = 0;
  const youWhite = g.you === 'white';
  $('who').textContent = `${g.player} beat ${g.bot}`;
  $('when').textContent = `Week of ${fmtWeek(W[i].start)} · ${g.player} played ${youWhite ? 'White' : 'Black'}`;
  $('tags').innerHTML = [`${Math.ceil(g.plies / 2)} moves`, esc(g.termination || 'Win'), g.brilliant ? `<b style="color:var(--good)">!!</b> ${g.brilliant} brilliant move${g.brilliant === 1 ? '' : 's'}` : '', g.opening ? esc(g.opening) : '']
    .filter(Boolean).map(t => `<span class="tag">${t}</span>`).join('');
  $('analyse').href = `/analysis?fen=${encodeURIComponent(g.startFen)}&moves=${moves.map(makeUci).join(',')}&ply=0`;
  $('arch').innerHTML = W.map((w, k) => `<a href="#" data-k="${k}" class="${k === i ? 'on' : ''}"><span>${esc(fmtWeek(w.start))}</span><span class="muted">${esc(w.game.player)}</span></a>`).join('');
  for (const a of $('arch').querySelectorAll('a')) a.onclick = e => { e.preventDefault(); load(+a.dataset.k); window.scrollTo({ top: 0, behavior: glide() }); };
  render();
}
function render() {
  const pos = positions[idx], last = idx ? moves[idx - 1] : null, frag = document.createDocumentFragment();
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = flip ? vr : 7 - vr, file = flip ? 7 - vf : vf, sq = rank * 8 + file;
    const d = document.createElement('div'); d.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark');
    if (last && (sq === last.from || sq === last.to)) d.classList.add('last');
    const p = pos.board.get(sq);
    if (p) { const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${pieceImg(p.color, p.role)}")`; d.appendChild(pc); }
    if (vf === 0) { const s = document.createElement('span'); s.className = 'coord r'; s.textContent = rank + 1; d.appendChild(s); }
    if (vr === 7) { const s = document.createElement('span'); s.className = 'coord f'; s.textContent = 'abcdefgh'[file]; d.appendChild(s); }
    frag.appendChild(d);
  }
  $('board').replaceChildren(frag);
  boardImage($('board'), pos.board, idx && !timer ? spoken(sans[idx - 1]) : '');
  const start = positions[0]; let num = start.fullmoves, html = '';
  sans.forEach((s, i) => {
    const white = (start.turn === 'white') ? i % 2 === 0 : i % 2 === 1;
    if (white) html += `<span class="num">${num}.</span>`; else if (i === 0) html += `<span class="num">${num}...</span>`;
    html += `<span data-i="${i + 1}" class="${i + 1 === idx ? 'at' : ''}">${esc(s)}</span> `;
    if (!white) num++;
  });
  $('moves').innerHTML = html;
  for (const el of $('moves').querySelectorAll('[data-i]')) el.onclick = () => { stop(); idx = +el.dataset.i; render(); };
  const at = $('moves').querySelector('.at'); if (at) at.scrollIntoView({ block: 'nearest' });
  $('c-play').textContent = timer ? '⏸ Pause' : '▶ Play';
}
function stop() { if (timer) { clearInterval(timer); timer = null; } }
function go(i) { idx = Math.max(0, Math.min(positions.length - 1, i)); render(); }
async function boot() {
  applyBoardTheme(readSettings().theme);
  $('c-first').onclick = () => { stop(); go(0); }; $('c-last').onclick = () => { stop(); go(positions.length - 1); };
  $('c-prev').onclick = () => { stop(); go(idx - 1); }; $('c-next').onclick = () => { stop(); go(idx + 1); };
  $('c-play').onclick = () => { if (timer) { stop(); render(); return; } if (idx >= positions.length - 1) idx = 0; timer = setInterval(() => { if (idx >= positions.length - 1) { stop(); render(); return; } go(idx + 1); }, 900); render(); };
  document.addEventListener('keydown', e => { if (e.key === 'ArrowRight') { stop(); go(idx + 1); } if (e.key === 'ArrowLeft') { stop(); go(idx - 1); } });
  try {
    const j = await fetch('/api/gotw').then(r => r.json());
    W = j.weeks || [];
  } catch (e) { W = []; }
  if (!W.length) { $('empty').hidden = false; return; }
  $('main').hidden = false; $('arch-box').hidden = W.length < 2;
  load(0);
  window.__gotw = { get W() { return W; }, get idx() { return idx; }, go };
}
document.addEventListener('DOMContentLoaded', boot);
