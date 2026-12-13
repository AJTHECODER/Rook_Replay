// Board colours and piece sets, shared by every page. The choice is saved in the browser (rook-replay-settings).
import PIECES from './pieces.json';

export const SETTINGS_KEY = 'rook-replay-settings';
export const BOARD_THEMES = {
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
  cburnett:     { label: 'Classic',   credit: 'Colin M.L. Burnett (CC BY-SA 3.0)' },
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
export const currentPieceSet = () => pieceSet;
export function setPieceSet(name) { pieceSet = PIECE_SETS[name] ? name : 'cburnett'; }
const LETTER = { king: 'K', queen: 'Q', rook: 'R', bishop: 'B', knight: 'N', pawn: 'P' };
export function pieceImg(color, role) {
  const c = color === 'white' ? 'w' : 'b';
  if (pieceSet === 'cburnett') return PIECES[c + role];
  return `/pieces/${pieceSet}/${c}${LETTER[role]}.svg`;
}
export function applyBoardTheme(key) {
  const t = BOARD_THEMES[key] || BOARD_THEMES.green;
  document.documentElement.style.setProperty('--light', t.light);
  document.documentElement.style.setProperty('--dark', t.dark);
}
// A small credit line for the piece set, on every page that shows pieces (the main page has its own in the footer).
if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('piece-credit')) return;
  const d = document.createElement('div');
  d.id = 'piece-credit';
  d.style.cssText = 'text-align:center;font-size:11px;color:#9aa0a8;margin:16px 0 20px';
  d.textContent = `Pieces: ${PIECE_SETS[pieceSet].label} by ${PIECE_SETS[pieceSet].credit}`;
  document.body.appendChild(d);
});
