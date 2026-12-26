// Public replay page for a shared game: /g/<token>.
import { normalizeMove } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { setupPosition } from 'chessops/variant';
import { parseUci, makeSquare } from 'chessops/util';
import { pieceImg, readSettings, applyBoardTheme } from './style.js';
import { boardImage } from './board-keys.js';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RULES = { crazyhouse: 'crazyhouse', crazyhouse960: 'crazyhouse', kingofthehill: 'kingofthehill', kingofthehill960: 'kingofthehill', threecheck: '3check', threecheck960: '3check',
  atomic: 'atomic', atomic960: 'atomic', antichess: 'antichess', antichess960: 'antichess', horde: 'horde', racingkings: 'racingkings' };
const NAMES = { standard: 'Normal chess', chess960: 'Chess960', crazyhouse: 'Crazyhouse', kingofthehill: 'King of the Hill', threecheck: 'Three-check', atomic: 'Atomic', antichess: 'Antichess',
  horde: 'Horde', racingkings: 'Racing Kings', crazyhouse960: 'Crazyhouse 960', threecheck960: 'Three-check 960', kingofthehill960: 'King of the Hill 960', atomic960: 'Atomic 960', antichess960: 'Antichess 960',
  pawnsonly: 'Pawns only', noqueens: 'No queens', rooksonly: 'Rooks and pawns', minorsonly: 'Minor pieces only', nocastling: 'No castling' };
applyBoardTheme(readSettings().theme);
let G = null, positions = [], sans = [], moves = [], idx = 0, flipped = false, notes = {};

function render() {
  const pos = positions[idx], last = idx ? moves[idx - 1] : null;
  const frag = document.createDocumentFragment();
  const checkSq = pos.isCheck() ? pos.board.kingOf(pos.turn) : undefined;
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = flipped ? vr : 7 - vr, file = flipped ? 7 - vf : vf, sq = rank * 8 + file;
    const d = document.createElement('div');
    d.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark');
    if (last && (sq === last.from || sq === last.to)) d.classList.add('last');
    if (sq === checkSq) d.classList.add('check');
    const p = pos.board.get(sq);
    if (p) { const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${pieceImg(p.color, p.role)}")`; d.appendChild(pc); }
    if (vf === 0) { const s = document.createElement('span'); s.className = 'coord r'; s.textContent = rank + 1; d.appendChild(s); }
    if (vr === 7) { const s = document.createElement('span'); s.className = 'coord f'; s.textContent = 'abcdefgh'[file]; d.appendChild(s); }
    frag.appendChild(d);
  }
  $('board').replaceChildren(frag);
  boardImage($('board'), pos.board);
  const start = positions[0];
  let html = '', num = start.fullmoves; const blackFirst = start.turn === 'black';
  sans.forEach((s, i) => {
    const white = blackFirst ? i % 2 === 1 : i % 2 === 0;
    const cls = `mv${i + 1 === idx ? ' at' : ''}${notes[i + 1] ? ' has' : ''}`;
    if (white) html += `<span class="num">${num}.</span><span class="${cls}" data-i="${i + 1}">${esc(s)}</span> `;
    else { html += (i === 0 ? `<span class="num">${num}…</span>` : '') + `<span class="${cls}" data-i="${i + 1}">${esc(s)}</span> `; num++; }
  });
  $('moves').innerHTML = html || '<span class="muted small">No moves.</span>';
  for (const el of $('moves').querySelectorAll('[data-i]')) el.onclick = () => go(+el.dataset.i);
  const at = $('moves').querySelector('.at'); if (at) at.scrollIntoView({ block: 'nearest' });
  $('note').hidden = !notes[idx];
  $('note').textContent = notes[idx] ? '📝 ' + notes[idx] : '';
  $('status-text').textContent = idx === 0 ? 'Start position' : `Move ${Math.ceil(idx / 2)}: ${sans[idx - 1]}${idx === sans.length ? ' · end of game' : ''}`;
}
function go(i) { idx = Math.max(0, Math.min(sans.length, i)); render(); }

// Reports go to the admin page. Someone without an account writes to us instead.
function reportDialog(token) {
  const d = document.createElement('dialog'); d.setAttribute('aria-label', 'Report this game');
  d.innerHTML = `<form><h2>Report this game</h2>
    <label for="d-why">What’s wrong?</label><select id="d-why"><option value="behaviour">It’s rude or unkind</option><option value="username">The player’s username isn’t OK</option><option value="other">Something else</option></select>
    <label for="d-note">Anything else we should know? (optional)</label><textarea id="d-note" rows="2" maxlength="500"></textarea>
    <label class="check"><input type="checkbox" id="d-block"> Also block ${esc(G.username)}</label>
    <p class="small muted" style="margin:8px 0 0">The people who run CheckBlitz will look at it. ${esc(G.username)} isn’t told.</p>
    <div class="row"><button class="primary" type="submit">Send report</button><button type="button" data-close>Cancel</button></div><div class="msg" role="alert"></div></form>`;
  const close = () => d.close();
  d.querySelector('[data-close]').onclick = close; d.addEventListener('close', () => d.remove());
  d.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const b = d.querySelector('[type=submit]'); b.disabled = true;
    try {
      const r = await fetch(`/api/shared/${token}/report`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reason: $('d-why').value, note: $('d-note').value, block: $('d-block').checked }) })
        .catch(() => { throw new Error('No internet connection. Please check it and try again.'); });
      if (r.status === 401) { location.href = '/contact?topic=other&about=' + encodeURIComponent(location.pathname); return; }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Something went wrong. Please try again.');
      d.innerHTML = `<h2>Thank you</h2><p style="white-space:pre-line">${esc(j.reply)}${j.blocked ? ` You also blocked ${esc(G.username)}.` : ''}</p><button class="primary" type="button">OK</button>`; d.querySelector('button').onclick = close;
    } catch (er) { d.querySelector('.msg').textContent = er.message; b.disabled = false; }
  };
  document.body.appendChild(d); d.showModal();
}

async function boot() {
  const token = location.pathname.split('/').pop();
  let j = null;
  try { const r = await fetch('/api/shared/' + encodeURIComponent(token)); j = await r.json(); if (!r.ok) throw new Error(j.error); }
  catch (e) { $('status-text').textContent = (e && e.message) || 'Could not load this game.'; return; }
  G = j.game;
  const rules = RULES[G.variant] || 'chess';
  let pos = setupPosition(rules, parseFen(G.start_fen).unwrap()).unwrap();
  positions = [pos.clone()];
  for (const u of G.moves) {
    const m = parseUci(u); if (!m) break;
    const n = m.from !== undefined ? normalizeMove(pos, m) : m;
    if (!pos.isLegal(n)) break;
    sans.push(makeSan(pos, n)); moves.push(n); pos.play(n); positions.push(pos.clone());
  }
  notes = Object.fromEntries((G.notes || []).map(n => [n.ply, n.text]));
  const other = G.opponent || G.against || (G.preset === 'max' ? 'Stockfish Max' : /^e\d+$/.test(G.preset || '') ? `Stockfish ${G.preset.slice(1)}` : 'Stockfish');
  const white = G.player_color === 'white' ? G.username : other, black = G.player_color === 'white' ? other : G.username;
  const res = G.result === 'draw' ? '½–½' : (G.result === 'win') === (G.player_color === 'white') ? '1–0' : '0–1';
  $('title').textContent = G.name || `${white} vs ${black}  ${res}`;
  $('sub').textContent = [G.name ? `${white} vs ${black}  ${res}` : '', NAMES[G.variant] || G.variant, G.opening, G.time_control, G.termination, new Date(Number(G.created_at)).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })].filter(Boolean).join(' · ');
  document.title = `${G.name ? G.name + ' · ' : ''}${white} vs ${black} · CheckBlitz`;
  flipped = G.player_color === 'black';
  $('foot').hidden = false;
  $('b-report').onclick = async () => {
    const me = await fetch('/api/me', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : null).catch(() => null);
    if (me && me.user) reportDialog(token); else location.href = '/contact?topic=other&about=' + encodeURIComponent(location.pathname);
  };
  idx = notes[0] ? 0 : 0;
  render();
  $('b-first').onclick = () => go(0); $('b-prev').onclick = () => go(idx - 1); $('b-next').onclick = () => go(idx + 1); $('b-last').onclick = () => go(sans.length);
  $('b-flip').onclick = () => { flipped = !flipped; render(); };
  document.addEventListener('keydown', e => { if (e.key === 'ArrowRight') go(idx + 1); if (e.key === 'ArrowLeft') go(idx - 1); });
  window.__share = { get idx() { return idx; }, go, get sans() { return sans; } };
}
document.addEventListener('DOMContentLoaded', boot);
