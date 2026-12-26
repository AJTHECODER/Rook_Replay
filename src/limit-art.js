// The picture in the pop-up at a daily limit (src/plan.js): the Classic rook on the Club board at night, next to an hourglass that has
// run out. Drawn in the script, so it is there at once, also without internet.
import { classicPiece } from './classic-piece.js';

const W = 400, H = 180, SQ = 56, TOP = 124; // the board is seen from the front: a row of squares, and the edge of the next one
const squares = Array.from({ length: 9 }, (_, i) => `<rect x="${i * SQ - 52}" y="${TOP}" width="${SQ + .5}" height="${H - TOP}" fill="${i & 1 ? '#8a5638' : '#d9bd93'}"/>`).join('');
const stars = [[38, 30], [82, 58], [128, 24], [176, 48], [222, 20], [352, 74], [376, 26], [58, 88]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1.2 : 1.8}"/>`).join('');
export const limitArt = () => `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="la-sky" x2="0" y2="1"><stop stop-color="#1d0e15"/><stop offset="1" stop-color="#5b2a3a"/></linearGradient>
<radialGradient id="la-glow"><stop stop-color="#f6d38a" stop-opacity=".42"/><stop offset="1" stop-color="#f6d38a" stop-opacity="0"/></radialGradient>
<linearGradient id="la-brass" x2="1"><stop stop-color="#a87432"/><stop offset=".4" stop-color="#f3cf8c"/><stop offset="1" stop-color="#9a6528"/></linearGradient>
<linearGradient id="la-dim" x2="0" y2="1"><stop stop-color="#24121a" stop-opacity=".12"/><stop offset="1" stop-color="#24121a" stop-opacity=".62"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="url(#la-sky)"/><g fill="#f3e7da" opacity=".75">${stars}</g>
<circle cx="306" cy="46" r="64" fill="url(#la-glow)"/><path d="M313 22a26 26 0 1 0 19 39a21 21 0 0 1-19-39z" fill="#f6d38a"/>
${squares}<rect y="${TOP}" width="${W}" height="${H - TOP}" fill="url(#la-dim)"/>
<ellipse cx="156" cy="155" rx="50" ry="7" fill="#1a0805" opacity=".45"/><ellipse cx="248" cy="155" rx="34" ry="6" fill="#1a0805" opacity=".45"/>
<image href="${classicPiece('wrook')}" x="92" y="40" width="128" height="128"/>
<g stroke-linejoin="round"><path d="M229 84c0 20 15 23 15 32s-15 12-15 32h38c0-20-15-23-15-32s15-12 15-32z" fill="#f3e7da" fill-opacity=".2" stroke="#f3e7da" stroke-width="2"/>
<path d="M231 147c1-11 9-17 17-20c8 3 16 9 17 20z" fill="#dba85a"/><path d="M234 90c1 9 5 14 9 18" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.5" stroke-linecap="round"/>
<g fill="url(#la-brass)"><rect x="220" y="76" width="56" height="9" rx="3"/><rect x="220" y="147" width="56" height="9" rx="3"/><rect x="221.5" y="84" width="4" height="64"/><rect x="270.5" y="84" width="4" height="64"/></g></g></svg>`;
