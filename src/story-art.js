// The places of story mode (/story): six islands, and the player's ship. All of it is drawn here; only the crew are the
// site's own white pieces. An island's middle is at 0,0; it is about 400 wide.
import { boss } from './story-bosses.js';

const INK = '#2b1a10';
const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const palm = (x, y, k, lean = 1) => `<g transform="translate(${x} ${y}) scale(${k * lean} ${k})">${path('M-7 0C-4-40 4-70 22-96L32-92C16-66 10-38 9 0z', '#a8703c')}${path('M3 0C4-40 12-68 29-93L32-92C16-66 10-38 9 0z', '#7d4a28')}<g fill="#2f9e58">${path('M27-94C4-122-26-116-38-94-20-102 4-102 27-94z', '#2f9e58')}${path('M27-94C16-128-8-140-28-130-6-126 14-114 27-94z', '#3fb56a')}${path('M27-94C38-126 64-134 82-120 62-120 42-112 27-94z', '#3fb56a')}${path('M27-94C52-112 80-100 88-76 70-92 48-98 27-94z', '#2f9e58')}${path('M27-94C20-78 4-68-10-68 2-78 12-88 27-94z', '#23804a')}</g><circle cx="22" cy="-90" r="6" fill="#7d4a28"/><circle cx="33" cy="-88" r="6" fill="#5e3519"/></g>`;
const bare = (x, y, k, f = 1) => `<g transform="translate(${x} ${y}) scale(${k * f} ${k})" fill="none" stroke="#4a3a48" stroke-linecap="round"><path d="M0 0C-4-36 4-60-2-100" stroke-width="14"/><path d="M0-56C-22-66-32-84-34-104M0-76C16-88 28-98 30-120M-24-80C-36-80-44-86-50-94M-2-96C-6-112-2-122 2-132" stroke-width="7"/></g>`;
const rock = (x, y, k, a, b) => `<g transform="translate(${x} ${y}) scale(${k})">${path('M-40 0-30-44-6-70 16-52 40-30 46 0z', a)}${path('M-6-70 16-52 40-30 46 0H12L2-34z', b)}</g>`;
const LAND = [
  { sand: '#fbe2a4', top: '#ffeebb', side: '#d99a57', dark: '#b97a40' },
  { sand: '#fbe2a4', top: '#8fd06a', side: '#d99a57', dark: '#b97a40' },
  { sand: '#a9ad74', top: '#7f9f66', side: '#7a6a55', dark: '#5c4d43' },
  { sand: '#d8dcc8', top: '#a9c08a', side: '#93a0a5', dark: '#6d7c84' },
  { sand: '#8a6a5c', top: '#6b4c44', side: '#553a38', dark: '#3d2729' },
  { sand: '#8fa5bb', top: '#6f88a5', side: '#4b6484', dark: '#344a68' },
];
const BACK = [
  () => palm(-128, 6, 1.35) + palm(128, 0, 1.15, -1),
  () => path('M-176 2C-150-84-84-96-40 0z', '#6db953') + path('M20 0C54-104 136-92 172 4z', '#7cc55e') + path('M96-76C136-84 160-30 172 4H120C128-26 118-56 96-76z', '#5fa848'),
  () => bare(-126, 8, 1.3) + bare(134, 4, 1.05, -1),
  () => path('M-172 8V-74h22v14h18v-14h22v14h16V8z', '#9aabb3') + path('M-122 8V-60h12v-14h0v14h16V8z', '#7c8f98') + path('M104 8V-34l22-12v-38h22V8z', '#9aabb3') + path('M134-84h14V8h-14z', '#7c8f98') + path('M-154 8v-26a10 10 0 0 1 20 0V8z', '#4e5f69'),
  () => '<g transform="translate(64 -6) scale(.9 1)">' + path('M-186 6C-120-20-84-100-62-176H58C86-100 122-20 184 6z', '#6b4a45') + path('M58-176C86-100 122-20 184 6H60C70-60 50-120 22-176z', '#4b3132') + path('M-66-164-62-176H58L62-164C50-150 46-120 34-120S24-146 10-146-4-104-18-104-30-150-42-148-52-128-58-132-62-150-66-164z', '#ff7a2b') + path('M-62-176H58C40-166-44-166-62-176z', '#ffd84f') + `<g fill="#a99a98"><circle cx="-24" cy="-206" r="20"/><circle cx="8" cy="-222" r="27"/><circle cx="42" cy="-206" r="18"/></g></g>`,
  who => rock(-132, 8, 1.5, '#5b7698', '#3e5678') + rock(136, 6, 1.25, '#5b7698', '#3e5678') + (!who ? '' : `<g fill="#4b6484"><circle cx="-118" cy="-178" r="28"/><circle cx="-80" cy="-198" r="36"/><circle cx="-38" cy="-180" r="26"/><path d="M-118-180h82v28h-82z"/></g>${path('M-84-152-108-106H-90L-104-64-62-122H-82L-66-152z', '#ffe23d', `stroke="${INK}" stroke-width="4" stroke-linejoin="round"`)}`), // the storm leaves with its king
];
const FRONT = [
  () => `<g transform="translate(118 34)" stroke="${INK}" stroke-width="4" stroke-linejoin="round">${path('M-26 0V-18C-26-34 26-34 26-18V0z', '#b5693a')}${path('M-26-14H26V4H-26z', '#8f4e27')}${path('M-6-20H6V-6H-6z', '#ffc93c')}</g><circle cx="-116" cy="36" r="5" fill="#ff8f77"/><circle cx="-96" cy="44" r="4" fill="#fff"/>`,
  () => `<g stroke="${INK}" stroke-width="4" stroke-linejoin="round">${path('M-156 30v-40h10v40zM-94 36v-40h10v40z', '#fff6e2')}${path('M-162-2 -80 4v9l-82-6z', '#ff6b4a')}</g><g fill="#fff"><circle cx="112" cy="30" r="5"/><circle cx="136" cy="18" r="4"/><circle cx="92" cy="40" r="4"/></g>`,
  () => `<ellipse cx="-104" cy="28" rx="44" ry="11" fill="#4f7f78"/><ellipse cx="-112" cy="26" rx="18" ry="4" fill="#8fc4b4"/><g stroke="${INK}" stroke-width="3">${path('M124 34v-12h9v12z', '#fff6e2')}${path('M112 24c0-18 33-18 33 0z', '#b48cf0')}</g>`,
  () => rock(118, 38, .5, '#b9c6ca', '#82949c') + rock(-124, 34, .4, '#b9c6ca', '#82949c'),
  () => path('M-150 20C-120 10-116 34-88 30-66 26-70 46-100 48-134 48-160 36-150 20z', '#ff7a2b') + path('M-138 26C-120 20-116 38-94 36-104 44-136 42-138 26z', '#ffd84f') + rock(126, 32, .45, '#8a6a5c', '#553a38'),
  () => rock(118, 40, .45, '#8fa5bb', '#4b6484') + path('M-140 22l24 6-10 8 26 6', 'none', 'stroke="#3e5678" stroke-width="4"'),
];
const ground = ({ sand, top, side, dark }) => `<ellipse cy="50" rx="238" ry="76" fill="#7fdcdd" opacity=".45"/><ellipse cy="40" rx="218" ry="70" fill="#c9f3ea" opacity=".7"/>${path('M-200 0C-200 92-100 102 0 102S200 92 200 0z', side)}${path('M50 101C150 92 200 60 200 0H50z', dark)}<ellipse rx="200" ry="62" fill="${sand}"/><ellipse cy="-4" rx="178" ry="53" fill="${top}"/>`;
export const PLACES = 6;
// who: the piece whose boss stands on the island (left out once the boss is beaten, when a flag stands there instead).
export const island = (n, who) => ground(LAND[n]) + BACK[n](who) + (who ? `<ellipse cy="14" rx="96" ry="18" fill="#0003"/><g transform="translate(-100 -202)">${boss(who)}</g>` : flag(0, 10, 1.3)) + FRONT[n]();
export const flag = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})" stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"><ellipse rx="16" ry="5" fill="#0003" stroke="none"/><path d="M0 0V-84" stroke-width="7"/>${path('M2-84C22-94 34-74 58-82V-46C34-38 22-58 2-48z', '#fff6e2')}${path('M20-73h5v5h5v-5h5v5h4v-5h5v10h-3v8h-18v-8h-3z', '#ff6b4a', 'stroke="none"')}</g>`;
// The ship with the crew the player has won back. Its middle is at 0,0 on the water; it is about 300 wide.
export const ship = (crew, src = p => `/pieces/islands/w${p}.svg`) => {
  const at = [-106, -66, 24, 62, 102, -21]; // where each of them stands on deck
  return `<ellipse cy="26" rx="176" ry="24" fill="#c9f3ea" opacity=".75"/><g stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path d="M-14-20V-226" stroke-width="13"/><path d="M-14-20V-226" stroke="#a9713f" stroke-width="5"/>${path('M-6-210C70-196 100-140 104-84 60-96 30-96-6-86z', '#fff6e2')}${path('M-22-196C-64-170-84-126-88-84-60-92-44-92-22-86z', '#ff6b4a')}${path('M-14-226C2-238 14-222 32-232V-212C14-204 2-218-14-210z', '#ffc93c')}</g>
  <g transform="translate(20 -166) scale(.95)" fill="#ff6b4a">${path('M0 0h9v9h9v-9h10v9h9v-9h9v18l-7 7v20l7 7v9H0v-9l7-7V34l-7-7z', '#ff6b4a')}</g>
  ${crew.map((p, i) => `<image href="${src(p)}" x="${at[i] - 32}" y="-86" width="64" height="64"/>`).join('')}
  <g stroke="${INK}" stroke-width="5" stroke-linejoin="round">${path('M-140-34C-110-22 90-22 150-50 146-4 120 28 88 34H-84C-116 26-136-2-140-34z', '#c9793a')}${path('M-130-8C-100 4 96 2 140-20 132 8 112 30 88 34H-84C-108 28-122 10-130-8z', '#97552a')}</g><g fill="#ffe7b0" stroke="${INK}" stroke-width="4"><circle cx="-66" cy="-10" r="8"/><circle cx="-20" cy="-8" r="8"/><circle cx="26" cy="-9" r="8"/><circle cx="72" cy="-13" r="8"/></g>${path('M-176 34q22-14 44 0t44 0 44 0 44 0 44 0 44 0 44 0 44 0', 'none', 'stroke="#f2fbfa" stroke-width="6" stroke-linecap="round" opacity=".8"')}`;
};
