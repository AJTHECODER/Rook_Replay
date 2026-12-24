// "Share this win": a picture of the final position (1080×1350, the shape Instagram and WhatsApp show in full) with
// the player's accuracy and the site's address. The picture is made in the browser and shown first; nothing is sent
// anywhere until the player chooses to.
import { parseUci } from 'chessops/util';
import { countUse } from './count-use.js';
import { pieceImg, pieceSource, readSettings, BOARD_THEMES } from './style.js';

export const SITE = 'checkblitz.com', W = 1080, H = 1350; // the year picture (src/year-card.js) uses these too
const X = 90, B = 900, Y = 236, SQ = B / 8;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export const loadImage = async src => {
  const im = new Image();
  im.src = src;
  try { await im.decode(); return im; } catch (e) { return null; }
};
// The largest font (up to `size`) that fits the text in `room`; very long text is cut short.
export function write(g, text, x, y, room, weight, size, min = 26) {
  for (; ; size -= 2) {
    g.font = `${weight} ${size}px ${FONT}`;
    if (g.measureText(text).width <= room || size <= min) break;
  }
  if (g.measureText(text).width > room) {
    while (text.length > 1 && g.measureText(text + '…').width > room) text = text.slice(0, -1);
    text += '…';
  }
  g.fillText(text, x, y);
}
const isMate = w => /checkmate/i.test(w.termination || '');
const movesText = w => `${w.moves} ${w.moves === 1 ? 'move' : 'moves'}`;

// w: { pos, player, last (uci), you, opponent, note, moves, termination, variant, accuracy (0–100 or null) }
export async function drawWinCard(w) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const theme = BOARD_THEMES[readSettings().theme] || BOARD_THEMES.islands, flip = w.player === 'black';
  const at = s => { const f = s & 7, r = s >> 3; return [X + (flip ? 7 - f : f) * SQ, Y + (flip ? r : 7 - r) * SQ]; };
  const pieces = [...w.pos.board.occupied].map(s => [s, w.pos.board.get(s)]);
  const urls = [...new Set(pieces.map(([, p]) => pieceImg(p.color, p.role)))];
  const [icon, ...loaded] = await Promise.all([loadImage('/icons/icon-192.png'), ...urls.map(async u => loadImage(await pieceSource(u)))]);
  if (loaded.some(im => !im)) throw new Error('a piece could not be loaded'); // never share a board with pieces missing
  const images = new Map(urls.map((u, i) => [u, loaded[i]]));

  g.fillStyle = '#0c2f4d'; g.fillRect(0, 0, W, H);

  // Who won, against whom and how.
  const hasAcc = w.accuracy != null, room = hasAcc ? B - 190 : B;
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#ffc93c'; write(g, isMate(w) ? 'Checkmate!' : 'Victory!', X, 98, room, 800, 72);
  g.fillStyle = '#eaf6f5'; write(g, `${w.you} beat ${w.opponent}`, X, 154, room, 700, 42);
  g.fillStyle = '#a6c3d1'; write(g, [`${movesText(w)}`, isMate(w) ? '' : w.termination, w.note, w.variant].filter(Boolean).join(' · '), X, 204, room, 500, 32);

  if (hasAcc) {
    const cx = X + B - 78, cy = 116, r = 72, pct = Math.round(w.accuracy);
    g.lineWidth = 13; g.strokeStyle = '#2f5d7c'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#6ed3dc'; g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct / 100); g.stroke();
    g.textAlign = 'center'; g.fillStyle = '#ffffff'; g.font = `800 ${pct === 100 ? 38 : 44}px ${FONT}`; g.fillText(pct + '%', cx, cy + 10);
    g.fillStyle = '#a6c3d1'; g.font = `600 21px ${FONT}`; g.fillText('accuracy', cx, cy + 37);
    g.textAlign = 'left';
  }

  // The final position, from the winner's side, with the last move marked.
  const last = w.last ? parseUci(w.last) : null, marked = new Set(last ? [last.from, last.to] : []);
  const loser = w.player === 'white' ? 'black' : 'white', mated = isMate(w) ? w.pos.board.kingOf(loser) : undefined;
  for (let s = 0; s < 64; s++) {
    const [x, y] = at(s);
    g.fillStyle = ((s >> 3) + (s & 7)) % 2 ? theme.light : theme.dark; g.fillRect(x, y, SQ + 0.5, SQ + 0.5);
    if (marked.has(s)) { g.fillStyle = 'rgba(255, 201, 60, .75)'; g.fillRect(x, y, SQ + 0.5, SQ + 0.5); }
    if (s === mated) {
      const red = g.createRadialGradient(x + SQ / 2, y + SQ / 2, 0, x + SQ / 2, y + SQ / 2, SQ * 0.7);
      red.addColorStop(0, '#ff3b30'); red.addColorStop(0.45, 'rgba(255,59,48,.6)'); red.addColorStop(1, 'rgba(255,59,48,0)');
      g.fillStyle = red; g.fillRect(x, y, SQ, SQ);
    }
  }
  g.imageSmoothingQuality = 'high';
  for (const [s, p] of pieces) { const [x, y] = at(s); g.drawImage(images.get(pieceImg(p.color, p.role)), x, y, SQ, SQ); }

  // Where it was played.
  const top = Y + B + 34;
  g.fillStyle = '#ff6b4a'; g.fillRect(0, top, W, H - top);
  const mid = (top + H) / 2, size = 116;
  if (icon) { g.save(); g.beginPath(); g.roundRect(X, mid - size / 2, size, size, 24); g.clip(); g.drawImage(icon, X, mid - size / 2, size, size); g.restore(); }
  const tx = icon ? X + size + 30 : X;
  g.fillStyle = '#3b0f05'; write(g, SITE, tx, mid + 8, W - X - tx, 800, 70);
  write(g, 'Play chess and review your games for free', tx, mid + 52, W - X - tx, 600, 32);
  return c;
}

export function winText(w, withAccuracy) {
  const acc = withAccuracy && w.accuracy != null ? ` with ${Math.round(w.accuracy)}% accuracy` : '';
  return `I beat ${w.opponent}${acc}! ♟ Play chess for free at https://${SITE}`;
}

const CSS = `
.wc-back { position:fixed; inset:0; z-index:150; background:rgba(0,0,0,.65); display:flex; align-items:center; justify-content:center; padding:12px; }
.wc { background:var(--panel); color:var(--text); border-radius:14px; padding:14px; width:100%; max-width:400px; max-height:calc(100vh - 24px); max-height:calc(100dvh - 24px); overflow-y:auto; box-sizing:border-box; }
.wc-top { display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px; } .wc-top b { font-size:17px; }
.wc-pic { display:block; margin:0 auto; width:auto; max-width:100%; height:auto; max-height:58vh; aspect-ratio:4/5; border-radius:8px; background:#0c2f4d; }
.wc-acts { display:flex; flex-wrap:wrap; gap:8px; margin-top:12px; } .wc-acts button { flex:1 1 130px; min-height:44px; }
.wc label { display:flex; gap:8px; align-items:center; margin-top:10px; font-size:14px; }
.wc-msg { min-height:20px; margin-top:8px; font-size:13px; color:var(--muted); }
.wc [hidden] { display:none !important; }`;

// Opens the picture with ways to send or keep it. addAccuracy: called if the player asks for their accuracy when
// the game has not been reviewed yet.
// draw, text, title and name: for another picture in the same box (src/holiday.js).
export function openWinCard(w, { addAccuracy = null, draw = drawWinCard, text = winText, title = 'Share this win', name = 'checkblitz-win.png' } = {}) {
  if (document.querySelector('.wc-back')) return;
  if (!document.getElementById('wc-css')) { const s = document.createElement('style'); s.id = 'wc-css'; s.textContent = CSS; document.head.appendChild(s); }
  const back = document.createElement('div'), opener = document.activeElement;
  back.className = 'wc-back';
  back.innerHTML = `<div class="wc" role="dialog" aria-modal="true" aria-labelledby="wc-title">
    <div class="wc-top"><b id="wc-title">${title}</b><button type="button" data-a="close" aria-label="Close">✕</button></div>
    <img class="wc-pic" alt="">
    <label hidden><input type="checkbox" checked> Show my accuracy</label>
    <div class="wc-acts"><button type="button" class="primary" data-a="share" disabled hidden>Share…</button><button type="button" data-a="save" disabled>Save picture</button>
      <button type="button" data-a="copy" disabled hidden>Copy picture</button><button type="button" data-a="accuracy" hidden>Add my accuracy</button></div>
    <div class="wc-msg" role="status">Making your picture…</div></div>`;
  const $ = s => back.querySelector(s), btn = a => $(`[data-a="${a}"]`), pic = $('.wc-pic'), tick = $('label input'), say = t => { $('.wc-msg').textContent = t; };
  let blob = null, url = null, turn = 0, used = false;
  const count = () => { if (!used) { used = true; countUse('win-picture'); } }; // once, however often it is shared or saved
  const file = () => new File([blob], name, { type: 'image/png' });
  $('label').hidden = w.accuracy == null;
  btn('accuracy').hidden = w.accuracy != null || !addAccuracy;

  // Made ready before any button is pressed: iPhones only open the share sheet straight after a tap.
  async function make() {
    const mine = ++turn;
    for (const a of ['share', 'save', 'copy']) btn(a).disabled = true;
    try {
      const canvas = await draw(tick.checked ? w : { ...w, accuracy: null });
      const made = await new Promise(res => canvas.toBlob(res, 'image/png'));
      if (mine !== turn) return;
      if (!made) throw new Error('no picture');
      blob = made;
      if (url) URL.revokeObjectURL(url);
      url = pic.src = URL.createObjectURL(blob);
      pic.alt = `${draw === drawWinCard ? 'The final position. ' : ''}${text(w, tick.checked)}`;
      btn('share').hidden = !(navigator.canShare && navigator.canShare({ files: [file()] }));
      btn('copy').hidden = !(window.ClipboardItem && navigator.clipboard && navigator.clipboard.write);
      for (const a of ['share', 'save', 'copy']) btn(a).disabled = false;
      say('');
    } catch (e) { if (mine === turn) say('Could not make the picture. Close this and try again.'); }
  }
  function close() {
    turn++;
    document.removeEventListener('keydown', keys, true);
    back.remove();
    if (url) URL.revokeObjectURL(url);
    if (opener && opener.isConnected) opener.focus();
  }
  // While it is open, the keyboard belongs to this box and not to the board behind it.
  function keys(e) {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key !== 'Tab') return;
    const all = [...back.querySelectorAll('button, input')].filter(x => !x.disabled && x.offsetParent), i = all.indexOf(document.activeElement);
    if (e.shiftKey ? i <= 0 : i === all.length - 1) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
  }
  back.onclick = e => { if (e.target === back) close(); };
  tick.onchange = make;
  btn('close').onclick = close;
  btn('accuracy').onclick = () => { close(); addAccuracy(); };
  btn('share').onclick = async () => {
    try { await navigator.share({ files: [file()], text: text(w, tick.checked) }); count(); }
    catch (e) { if (!e || e.name !== 'AbortError') say('Sharing did not work here. You can save the picture instead.'); }
  };
  btn('save').onclick = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    count();
    say('Picture saved.');
  };
  btn('copy').onclick = async () => {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); count(); say('Copied. Paste it into WhatsApp or any chat.'); }
    catch (e) { say('Copying did not work here. You can save the picture instead.'); }
  };
  document.addEventListener('keydown', keys, true);
  document.body.appendChild(back);
  btn('close').focus();
  make();
}
