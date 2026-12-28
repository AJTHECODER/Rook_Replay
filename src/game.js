// CheckBlitz public game pages (/games and /games/<id>-<name>): the page is filled in by the server so search engines
// can read it; this script makes the board and move list work, and the filter on the list of games.
import { Chess } from 'chessops/chess';
import { parseSan } from 'chessops/san';
import { makeSquare } from 'chessops/util';
import { pieceImg, readSettings, THEME_PAIRS } from './style.js';
import { boardImage, spoken } from './board-keys.js';

const $ = id => document.getElementById(id);

function boardTheme() {
  const T = THEME_PAIRS[readSettings().theme];
  if (T) { document.documentElement.style.setProperty('--light', T[0]); document.documentElement.style.setProperty('--dark', T[1]); }
}

function viewer(G) {
  const sans = G.moves ? G.moves.split(' ') : [];
  const pos = Chess.default(), positions = [pos.clone()], lasts = [null];
  for (const s of sans) { const m = parseSan(pos, s); if (!m) break; pos.play(m); positions.push(pos.clone()); lasts.push(m); }
  let idx = positions.length - 1 > 0 ? 0 : 0, flipped = false;
  const moveEls = [...document.querySelectorAll('#moves .m')];
  function render() {
    const p = positions[idx], last = lasts[idx];
    const hl = new Set(last && last.from !== undefined ? [last.from, last.to] : []);
    let html = '';
    for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
      const rank = flipped ? vr : 7 - vr, file = flipped ? 7 - vf : vf, sq = rank * 8 + file;
      const pc = p.board.get(sq);
      html += `<div class="sq ${(rank + file) % 2 ? 'l' : 'd'}${hl.has(sq) ? ' hl' : ''}">`
        + (pc ? `<div class="pc" style="background-image:url('${pieceImg(pc.color, pc.role)}')"></div>` : '')
        + (vf === 0 ? `<span class="coord r">${rank + 1}</span>` : '') + (vr === 7 ? `<span class="coord f">${'abcdefgh'[file]}</span>` : '') + '</div>';
    }
    $('board').innerHTML = html;
    boardImage($('board'), p.board, idx ? spoken(sans[idx - 1]) : '');
    $('pl-top').innerHTML = flipped ? $('pl-white-src').innerHTML : $('pl-black-src').innerHTML;
    $('pl-bot').innerHTML = flipped ? $('pl-black-src').innerHTML : $('pl-white-src').innerHTML;
    moveEls.forEach((el, i) => el.classList.toggle('on', i + 1 === idx));
    const on = moveEls[idx - 1];
    if (on) { const box = $('moves'); const t = on.offsetTop - box.offsetTop; if (t < box.scrollTop || t > box.scrollTop + box.clientHeight - 30) box.scrollTop = t - 60; }
  }
  const go = i => { idx = Math.max(0, Math.min(positions.length - 1, i)); render(); };
  moveEls.forEach((el, i) => el.onclick = () => go(i + 1));
  $('b-first').onclick = () => go(0); $('b-prev').onclick = () => go(idx - 1);
  $('b-next').onclick = () => go(idx + 1); $('b-last').onclick = () => go(positions.length - 1);
  $('b-flip').onclick = () => { flipped = !flipped; render(); };
  document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'ArrowLeft') go(idx - 1); else if (e.key === 'ArrowRight') go(idx + 1);
    else if (e.key === 'Home') go(0); else if (e.key === 'End') go(positions.length - 1);
  });
  render();
  window.__game = { go, get idx() { return idx; }, positions: positions.length };
  void makeSquare;
}

// Réti is found with Reti, and the other way round (as in database.js).
const plain = t => String(t || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\./g, ' ').trim();
function list() {
  const f = $('filter'); if (!f) return;
  const rows = [...document.querySelectorAll('.list a')], heads = [...document.querySelectorAll('.list h3')];
  const texts = rows.map(a => plain(a.textContent + ' ' + (a.dataset.e || '')));
  f.oninput = () => {
    const q = plain(f.value), words = q.split(/\s+/);
    rows.forEach((a, i) => { a.hidden = !!q && !words.every(w => texts[i].includes(w)); });
    for (const h of heads) { let n = h.nextElementSibling, any = false; while (n && n.tagName === 'A') { if (!n.hidden) any = true; n = n.nextElementSibling; } h.hidden = !any; }
    $('shown').textContent = q ? rows.filter(a => !a.hidden).length + ' found' : '';
  };
}

boardTheme();
const data = $('game-data');
if (data) viewer(JSON.parse(data.textContent));
list();
