// Board colours and piece sets, shared by every page. The choice is saved in the browser (rook-replay-settings).
import { classicPiece } from './classic-piece.js';

export const SETTINGS_KEY = 'rook-replay-settings';
export const BOARD_THEMES = {
  club:     { label: 'Club', light: '#d9bd93', dark: '#8a5638' },
  islands:  { label: 'Islands', light: '#e3f5f1', dark: '#4fb0bf' },
  // These three also have a pattern on the squares, see "Boards with a pattern" in look.css.
  deck:     { label: 'Ship deck', light: '#f2d6a2', dark: '#8a4f2d' },
  beach:    { label: 'Beach',  light: '#fdf1d6', dark: '#35a3b3' },
  storm:    { label: 'Storm',  light: '#d5dcee', dark: '#6674a8' },
  green:    { label: 'Green',  light: '#eeeed2', dark: '#769656' },
  brown:    { label: 'Brown',  light: '#f0d9b5', dark: '#b58863' },
  blue:     { label: 'Blue',   light: '#dee3e6', dark: '#8ca2ad' },
  grey:     { label: 'Grey',   light: '#e3e3e3', dark: '#a3a3a3' },
  purple:   { label: 'Purple', light: '#ece4f7', dark: '#9f87c4' },
  coral:    { label: 'Coral',  light: '#f6e4d8', dark: '#d58a6e' },
  night:    { label: 'Night',  light: '#a5adb8', dark: '#4f5966' },
  sand:     { label: 'Sand',   light: '#f3e6c4', dark: '#c9a46b' },
  wood:     { label: 'Wood',   light: '#e9cc9e', dark: '#a5703f' },
  ocean:    { label: 'Ocean',  light: '#d8eaf4', dark: '#4f8db8' },
  mint:     { label: 'Mint',   light: '#e4f4ea', dark: '#6fae8f' },
  rose:     { label: 'Rose',   light: '#f6dfe5', dark: '#c47a8e' },
  contrast: { label: 'High contrast', light: '#ffffff', dark: '#5e5e5e' },
};
export const THEME_PAIRS = Object.fromEntries(Object.entries(BOARD_THEMES).map(([k, t]) => [k, [t.light, t.dark]]));
// Piece sets and their licences (all free to use with credit). Files live in /pieces/<set>/.
export const PIECE_SETS = {
  cburnett:     { label: 'Classic',   credit: 'Colin M.L. Burnett (GPLv2+)' },
  // Brass, Pirates, Reef and Origami are drawn by tools/draw-pieces.mjs.
  brass:        { label: 'Brass',     credit: 'CheckBlitz' },
  islands:      { label: 'Islands',   credit: 'RhosGFX (CC0 1.0), king and queen by CheckBlitz' },
  pirates:      { label: 'Pirates',   credit: 'CheckBlitz' },
  reef:         { label: 'Reef',      credit: 'CheckBlitz' },
  origami:      { label: 'Origami',   credit: 'CheckBlitz' },
  merida:       { label: 'Merida',    credit: 'Armando Hernandez Marroquin (GPLv2+)' },
  chessnut:     { label: 'Chessnut',  credit: 'Alexis Luengas (Apache 2.0)' },
  fantasy:      { label: 'Fantasy',   credit: 'Maurizio Monge (MIT)' },
  spatial:      { label: 'Spatial',   credit: 'Maurizio Monge (MIT)' },
  celtic:       { label: 'Celtic',    credit: 'Maurizio Monge (MIT)' },
  shapes:       { label: 'Shapes',    credit: 'flugsio (CC BY-SA 4.0)' },
  papercut:     { label: 'Papercut',  credit: 'Nikolay Anzarov (CC BY 4.0)' },
  totoy:        { label: 'Totoy',     credit: 'Kosal Sen (CC BY 4.0)' },
  firi:         { label: 'Firi',      credit: 'James Faure (CC BY 4.0)' },
  rhosgfx:      { label: 'Pixel art', credit: 'RhosGFX (CC0 1.0)' },
  'kiwen-suwi': { label: 'Kiwen Suwi', credit: 'neverRare (CC BY 4.0)' },
};
export function readSettings() { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {}; } catch (e) { return {}; } }
let pieceSet = readSettings().pieces;
if (!PIECE_SETS[pieceSet]) pieceSet = 'cburnett';
// How the page moves to something: not in a glide for somebody who has asked their device for less movement.
export const glide = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
export const currentPieceSet = () => pieceSet;
export function setPieceSet(name) { pieceSet = PIECE_SETS[name] ? name : 'cburnett'; }
// The Classic pieces, the ones most players have, come with the page, so they are there as soon as the board is.
const classic = {};
const LETTER = { king: 'K', queen: 'Q', rook: 'R', bishop: 'B', knight: 'N', pawn: 'P' };
export function pieceImg(color, role) {
  const c = color === 'white' ? 'w' : 'b';
  if (pieceSet === 'cburnett') return classic[c + role] || (classic[c + role] = classicPiece(c + role));
  return `/pieces/${pieceSet}/${c}${LETTER[role]}.svg`;
}
// Another set picked in the account menu: change the pieces that are on the page now. The page draws the next ones itself.
function showPieceSet(name) {
  const all = () => ['white', 'black'].flatMap(c => Object.keys(LETTER).map(r => pieceImg(c, r)));
  const old = all(); setPieceSet(name);
  const now = new Map(all().map((url, i) => [old[i], url]));
  for (const el of document.querySelectorAll('img, [style*="background-image"]')) {
    if (el.closest('#cb-nav')) continue;
    const img = el.tagName === 'IMG', url = now.get(img ? el.getAttribute('src') : (el.style.backgroundImage.match(/^url\("(.*)"\)$/) || [])[1]);
    if (!url) continue;
    if (img) el.src = url; else el.style.backgroundImage = `url("${url}")`;
  }
  const credit = document.getElementById('piece-credit');
  if (credit && credit.firstChild) credit.firstChild.textContent = `Pieces: ${PIECE_SETS[pieceSet].label} by ${PIECE_SETS[pieceSet].credit}${credit.children.length ? ' · ' : ''}`;
}
if (typeof window !== 'undefined') {
  let wanted = pieceSet;
  // Pieces that aren't on this device can't come without internet: the Classic ones, which every page has, stand in for them.
  const here = url => new Promise(ok => { const i = new Image(); i.onload = () => ok(true); i.onerror = () => ok(false); i.src = url; });
  const standIn = async () => {
    const set = pieceSet;
    if (set === 'cburnett' || navigator.onLine) return;
    const got = await Promise.all(['white', 'black'].flatMap(c => Object.keys(LETTER).map(r => here(pieceImg(c, r)))));
    if (got.includes(false) && pieceSet === set) showPieceSet('cburnett');
  };
  window.addEventListener('cb-piece-set', e => { wanted = e.detail; showPieceSet(wanted); standIn(); });
  window.addEventListener('online', () => { if (pieceSet !== wanted) showPieceSet(wanted); });
  if (document.readyState === 'complete') standIn(); else window.addEventListener('load', standIn);
}
// Some piece sets don't say how big their pictures are, and Firefox then squashes them on a canvas: add a square size.
export async function pieceSource(url) {
  if (url.startsWith('data:')) return url;
  try {
    const r = await fetch(url); if (!r.ok) return url;
    const svg = await r.text(), tag = (svg.match(/<svg\b[^>]*>/) || [''])[0];
    if (!tag || /\swidth=/.test(tag)) return url;
    return 'data:image/svg+xml,' + encodeURIComponent(svg.replace('<svg', '<svg width="512" height="512"'));
  } catch (e) { return url; }
}
// The pattern on the squares (look.css) follows the board that is picked.
export function showBoardPattern(key) { document.documentElement.dataset.board = BOARD_THEMES[key] ? key : 'club'; }
if (typeof document !== 'undefined') { showBoardPattern(readSettings().theme); window.addEventListener('cb-board-theme', e => showBoardPattern(e.detail)); }
export function applyBoardTheme(key) {
  const t = BOARD_THEMES[key] || BOARD_THEMES.club;
  document.documentElement.style.setProperty('--light', t.light);
  document.documentElement.style.setProperty('--dark', t.dark);
}
// A small credit line for the piece set, on every page that shows pieces (the main page has its own in the footer).
if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('piece-credit')) return;
  const d = document.createElement('div');
  d.id = 'piece-credit';
  d.style.cssText = 'text-align:center;font-size:11px;color:var(--muted);margin:16px 0 20px';
  d.innerHTML = `Pieces: ${PIECE_SETS[pieceSet].label} by ${PIECE_SETS[pieceSet].credit} · <a href="/credits" style="color:inherit">Credits and licences</a>`;
  document.body.appendChild(d);
});

// ---------------------------------------------------------------- sound volume and move animation
export const ANIM_SPEEDS = {
  off:    { label: 'Off',    ms: 0 },
  fast:   { label: 'Fast',   ms: 110 },
  normal: { label: 'Normal', ms: 200 },
  slow:   { label: 'Slow',   ms: 360 },
};
export function volume() { const v = readSettings().volume; return v == null ? 1 : Math.max(0, Math.min(1, Number(v) / 100)); }
export function animMs() { const s = readSettings().anim; return (ANIM_SPEEDS[s] || ANIM_SPEEDS.normal).ms; }
let dragDrop = false;
export function markDragDrop() { dragDrop = true; }
const lastToken = new WeakMap(), running = new WeakMap();
const sqName = n => 'abcdefgh'[n & 7] + ((n >> 3) + 1);
function slide(board, a, remaining) {
  const pc = board.querySelector(`.sq[data-sq="${sqName(a.to)}"] .pc`);
  if (!pc) return;
  const f = remaining / a.ms;
  pc.style.transition = 'none';
  pc.style.transform = `translate(${a.dx * f}px, ${a.dy * f}px)`;
  pc.style.zIndex = 5;
  pc.getBoundingClientRect(); // apply the start position before animating
  pc.style.transition = `transform ${Math.round(remaining)}ms ease-out`;
  pc.style.transform = '';
  setTimeout(() => { if (pc.isConnected) { pc.style.zIndex = ''; pc.style.transition = ''; } }, remaining + 30);
}
// Slide the piece that just moved from its old square to its new one. `token` changes once per move.
// If the board is redrawn while a piece is still sliding, the slide continues on the new board.
export function maybeAnimate(board, last, flipped, token) {
  const skip = dragDrop; dragDrop = false;
  if (!board) return;
  if (lastToken.get(board) === token) {
    const a = running.get(board);
    if (a) { const left = a.ms - (performance.now() - a.t0); if (left > 15) slide(board, a, left); else running.delete(board); }
    return;
  }
  const first = !lastToken.has(board);
  lastToken.set(board, token);
  running.delete(board);
  if (!last || last.from === undefined || last.to === undefined) return;
  const ms = animMs();
  if (first || skip || !ms) return;
  const size = board.getBoundingClientRect().width / 8;
  const df = (last.from & 7) - (last.to & 7), dr = (last.from >> 3) - (last.to >> 3);
  const a = { to: last.to, ms, t0: performance.now(), dx: (flipped ? -df : df) * size, dy: (flipped ? dr : -dr) * size };
  if (!a.dx && !a.dy) return;
  running.set(board, a);
  slide(board, a, ms);
}
