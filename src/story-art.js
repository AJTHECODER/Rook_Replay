// The places of story mode (/story): six islands at night, and the player's ship. All of it is drawn here; only the crew
// are the site's own white pieces. An island's middle is at 0,0, where the boss stands; it is about 440 wide.
import { paints, shape, stroke } from './club-art.js';
import { boss } from './story-bosses.js';

const palm = (x, y, k, lean = 1) => `<g transform="translate(${x} ${y}) scale(${k * lean} ${k})">${shape('M-5 4C-4-40 2-74 20-104L26-101C12-70 7-38 7 4z', '#4a2c26')}${stroke('M1 0C1-40 7-72 22-100', '#a07050', 1.6, 'opacity=".5"')}${[[-1, -1], [-.8, -.3], [-.35, -1.5], [.5, -1.45], [1, -.8], [.9, -.1]].map(([a, b], i) => shape(`M23-102Q${23 + a * 34} ${-102 + b * 26 - 14} ${23 + a * 66} ${-102 + b * 22 + 22}Q${23 + a * 30} ${-102 + b * 26 + 3} 23-102z`, i % 2 ? '#3d5446' : '#2b3f38')).join('')}</g>`;
const bare = (x, y, k, f = 1) => `<g transform="translate(${x} ${y}) scale(${k * f} ${k})">${shape('M-9 4C-5-30 2-56-4-104L0-106C8-60 8-30 11 4z', '#20202a')}${stroke('M1-52C-18-62-28-80-32-104M2-72C16-82 24-96 27-120M-24-82C-34-84-42-90-46-98M-2-92C-6-108-4-118 0-128M20-96C28-98 34-104 36-112', '#20202a', 3.6)}</g>`;
const crag = (x, y, k, light, dark, f = 1) => `<g transform="translate(${x} ${y}) scale(${k * f} ${k})">${shape('M-50 4C-42-20-38-46-24-58L-14-92 0-104 12-78 22-70 34-34 50 4z', dark)}${shape('M-50 4C-42-20-38-46-24-58L-14-92 0-104-6-70 2-44-10-20-4 4z', light)}</g>`;
const lamp = (P, x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><circle cy="-13" r="44" fill="${P.glow('#ffc56b', .75)}"/>${stroke('M-5-24a5 6 0 0 1 10 0', '#d09a48', 2)}${shape('M-8-24H8L6-20H-6z', '#d09a48')}${shape('M-6-20H6L8-5H-8z', '#ffe7a6')}${shape('M-10-5H10V0H-10z', '#8f5f28')}</g>`;
// ground: where the light falls, and the side away from it; cliff: the same for the edge above the water.
const LAND = [
  { ground: ['#dcb98a', '#a97c5e'], cliff: ['#a4745a', '#4b2c30'] },
  { ground: ['#8f9366', '#535d45'], cliff: ['#8b6a52', '#3f2a2c'] },
  { ground: ['#68756a', '#3a4746'], cliff: ['#4d5354', '#24252d'] },
  { ground: ['#9b9890', '#5d5c62'], cliff: ['#77716f', '#322b34'] },
  { ground: ['#5a4144', '#33222a'], cliff: ['#4a3034', '#1b1016'] },
  { ground: ['#71839a', '#3e4e67'], cliff: ['#53657e', '#1f2a3f'] },
];
const BACK = [
  P => palm(-136, 8, 1.35) + palm(-92, 2, .95, -1) + palm(136, 6, 1.2, -1) + lamp(P, 88, 6, .9),
  P => shape('M-190 8C-160-60-104-92-54-70-18-54 4-20 24 8z', P.down([0, '#7d865c'], [1, '#4c5741'])) + shape('M20 8C56-84 122-112 158-64 176-40 184-12 190 8z', P.down([0, '#67734f'], [1, '#3d4839'])) + stroke('M-176-14C-140-60-100-78-62-68M44-24C70-82 112-98 144-76', '#c7c598', 1.8, 'opacity=".4"') + [-160, -146, -128, 146, 162].map((x, i) => `<ellipse cx="${x}" cy="${[-20, -34, -26, -44, -18][i]}" rx="4.500" ry="${[17, 22, 15, 20, 16][i]}" fill="#2b3a35"/>`).join(''),
  P => bare(-140, 8, 1.3) + bare(142, 6, 1.1, -1) + bare(-92, 2, .7, -1) + `<ellipse cx="0" cy="-34" rx="220" ry="34" fill="${P.glow('#cfdcd8', .6)}"/>`,
  P => { const wall = P.across([0, '#8c8481'], [1, '#4c444a']); return shape('M-190 10V-70l14-4V-58h14v-18h16v18h12v-10l12 4V10z', wall) + shape('M-122 10V-44l22-8V-34l14 4V10z', '#4c444a') + shape('M104 10V-96l12-4v14h12v-16h14v16h12v-10l10 3V10z', wall) + shape('M158 10V-40l20 10 8 40z', '#4c444a') + shape('M-168 10v-28a11 13 0 0 1 22 0v28z', '#1c1217') + shape('M128-62a5 7 0 0 1 10 0v14h-10z', '#ffc56b') + `<circle cx="133" cy="-56" r="30" fill="${P.glow('#ffb54d', .6)}"/>` + stroke('M-188-30h34M-138-46h20M108-30h46M108-74h16M140-14h22', '#2c2128', 1.8, 'opacity=".45"'); },
  P => `<ellipse cx="50" cy="-190" rx="150" ry="110" fill="${P.glow('#ff7a35', .55)}"/>` + `<g fill="#3b2a33"><ellipse cx="14" cy="-226" rx="30" ry="14"/><ellipse cx="52" cy="-240" rx="46" ry="18"/><ellipse cx="96" cy="-252" rx="38" ry="12"/></g>` + shape('M-160 10C-88-24-46-104-14-178L6-172 30-184 60-172 86-182 104-172C128-96 160-28 196 10z', P.across([0, '#6a454a'], [.45, '#452c35'], [1, '#1f131b'])) + shape('M-14-178 6-172 30-184 60-172 86-182 104-172 96-150 84-160 74-118 62-156 50-162 40-90 28-150 14-160 2-120-6-156z', P.down([0, '#ffd27a'], [.4, '#f0642a'], [1, '#8f1f22'])),
  // The storm leaves with its king.
  (P, who) => crag(-142, 10, 1.5, '#5d7089', '#2a3850') + crag(-88, 4, .8, '#4c5f79', '#23304a') + crag(146, 10, 1.3, '#5d7089', '#2a3850', -1) + (!who ? '' : `<g fill="${P.down([0, '#5a6680'], [1, '#262f45'])}"><path d="M-206-160c-6-20 20-30 34-22 4-26 44-30 56-10 16-12 44-4 44 14 18-2 26 18 10 22-46 8-104 8-144-4z"/></g>` + stroke('M-192-176c14-8 26 0 30 4M-160-194c12-10 32-6 38 6', '#a3b3cc', 2, 'opacity=".45"') + shape('M-118-152-134-112H-122L-140-66-104-120H-117L-106-152z', P.down([0, '#ffffff'], [1, '#ffd87a'])) + [-190, -166, -84, -60, 60, 96].map((x, i) => stroke(`M${x} ${-138 + i % 3 * 16}l-9 28`, '#c3d3ea', 1.6, 'opacity=".4"')).join('')),
];
const FRONT = [
  P => { const wood = P.across([0, '#8f5238'], [1, '#4f2a24']); return `<g transform="translate(112 34)">${shape('M-25-14C-25-32 25-32 25-14z', wood)}${shape('M-26-13H26V7H-26z', wood)}${stroke('M-26-13H26M-15-25V7M15-25V7', '#d09a48', 2.6)}${shape('M-5-16H5V-6H-5z', '#e2b05c')}</g>` + stroke('M-134 34q14-6 26 0M-104 44q12-5 22 0', '#7d5a4c', 2, 'opacity=".6"'); },
  () => stroke('M-166 34V4M-128 40V8M-92 44V12', '#6b4a3a', 6) + stroke('M-172 12-86 20M-172 24-86 32', '#8b6a52', 4) + [[104, 40], [122, 34], [146, 28], [-60, 44]].map(([x, y]) => stroke(`M${x} ${y}q-2-10-8-15M${x} ${y}q1-12 0-19M${x} ${y}q3-9 10-13`, '#b9b885', 2)).join(''),
  P => `<ellipse cx="-106" cy="30" rx="52" ry="9" fill="#1f2a30"/>` + stroke('M-140 28h34M-112 33h30', '#a9c4bd', 1.8, 'opacity=".5"') + [[120, 40], [132, 38], [142, 35], [-158, 24], [-52, 40]].map(([x, y], i) => stroke(`M${x} ${y}q-1-20 ${i % 2 ? 4 : -3}-34`, '#2b352f', 2.4) + `<ellipse cx="${x + (i % 2 ? 4 : -3)}" cy="${y - 36}" rx="2.600" ry="8" fill="#7a5a44"/>`).join('') + `<g fill="${P.glow('#dfe7e4', .8)}"><ellipse cx="-90" cy="22" rx="150" ry="16"/><ellipse cx="110" cy="40" rx="130" ry="16"/></g>`,
  () => [[118, 40, .8], [146, 30, .6], [-124, 38, .7], [-96, 46, .45]].map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})">${shape('M-22 0V-16L18-20 24 0z', '#a29b96')}${shape('M6 0V-19L18-20 24 0z', '#5d5257')}</g>`).join('') + stroke('M-150 28q4-10 0-16M-146 28q4-6 8-8M96 50q-2-8-6-11', '#66774e', 2.4),
  P => { const lava = P.across([0, '#ffb04d'], [1, '#e0522a']); return `<ellipse cx="-112" cy="28" rx="84" ry="40" fill="${P.glow('#ff7a35', .6)}"/>` + shape('M-58-6C-84-2-70 10-98 14-126 18-108 30-134 34-150 37-146 46-152 54L-158 70-140 73C-136 60-134 52-120 46-100 38-112 28-92 24-66 18-74 6-50-2z', lava) + stroke('M-62-3C-82 2-76 12-100 17-124 22-110 33-130 38-142 42-142 50-147 64', '#ffe9b0', 2, 'opacity=".7"') + crag(136, 38, .36, '#5a4144', '#1f131b'); },
  () => crag(128, 42, .4, '#7f93ac', '#2a3850') + crag(-134, 38, .32, '#7f93ac', '#2a3850') + stroke('M-60 40l20 5-8 6 22 4', '#26344b', 2.4, 'opacity=".7"'),
];
const ground = (P, { ground: g, cliff: c }) => `<ellipse cy="66" rx="250" ry="34" fill="#0d060a" opacity=".38"/>`
  + shape('M-214 6C-206 30-200 48-186 62-120 74-60 78 0 78S120 74 188 62C200 46 208 28 214 6z', P.across([0, c[0]], [.35, c[0]], [1, c[1]]))
  + stroke('M-172 34l10 28M-126 48l4 22M-70 54l-6 20M-18 58l4 18M44 56l-4 20M98 50l6 20M150 40l-8 24', '#000', 3, 'opacity=".16"')
  + shape('M-214 6C-196-24-120-44-34-46 70-50 190-28 214 6 200 40 110 58 0 58S-198 42-214 6z', P.across([0, g[0]], [.45, g[0]], [1, g[1]]))
  + stroke('M-212 10C-196 42-108 58 0 58', '#fff', 1.8, 'opacity=".3"')
  + stroke('M-226 66C-150 86-70 88 0 88S150 86 228 66', '#f3e7da', 2.4, 'opacity=".55"') + stroke('M-196 88h70M-90 98H-10M40 98h84M150 88h52', '#f3e7da', 2, 'opacity=".22"');
export const PLACES = 6;
// who: the piece whose boss stands on the island (left out once the boss is beaten, when a flag stands there instead).
export const island = (n, who) => {
  const P = paints(), back = BACK[n](P, who), land = ground(P, LAND[n]);
  const front = (who ? `<ellipse cx="12" cy="17" rx="92" ry="13" fill="#000" opacity=".34"/><g transform="translate(-100 -202)">${boss(who)}</g>` : flag(0, 14, 1.5)) + FRONT[n](P);
  return P.with(land + back + front);
};
export const flag = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><ellipse cx="4" rx="18" ry="4" fill="#000" opacity=".3"/>${stroke('M0 0V-92', '#4a2c26', 5)}${stroke('M-1.200 0V-90', '#c08a5a', 1.4)}<circle cy="-95" r="4" fill="#e2b05c"/>${shape('M2-90C20-98 34-80 60-88V-48C36-40 22-58 2-50z', '#f3e7da')}${shape('M34-87C42-85 50-85 60-88V-48C50-45 42-46 34-49z', '#000', 'opacity=".12"')}${shape('M20-80h5v4h4v-4h5v4h4v-4h5v9l-3 3v8l4 4v3H19v-3l4-4v-8l-3-3z', '#7c2440')}</g>`;
// The ship with the crew the player has won back. Its middle is at 0,0 on the water; it is about 350 wide.
export const ship = (crew, src = p => `/pieces/cburnett/w${p}.svg`) => {
  const at = [-106, -66, 24, 62, 102, -21]; // where each of them stands on deck
  const P = paints(), sail = P.across([0, '#fbf3e2'], [.45, '#eedfc6'], [1, '#a98f80']), jib = P.across([0, '#a9344f'], [.6, '#7c2440'], [1, '#471222']), hull = P.across([0, '#8f5238'], [.4, '#6d382b'], [1, '#33171a']);
  return P.with(`<ellipse cy="36" rx="190" ry="18" fill="#0d060a" opacity=".4"/>
  ${stroke('M-14-20V-240', '#3a1f1c', 9)}${stroke('M-16-20V-238', '#a87848', 2)}${stroke('M-14-236-138-38M-14-236 176-62M-14-150-104-34', '#cdb7a4', 1.4, 'opacity=".6"')}${stroke('M136-44 178-62', '#5a2a20', 6)}
  ${shape('M-5-222C64-204 108-150 118-88 76-98 32-98-5-88z', sail)}${stroke('M24-208C36-170 38-130 34-95M56-190C74-160 80-128 78-94', '#8b6b5d', 1.6, 'opacity=".45"')}${stroke('M-4-88C34-98 76-98 118-88', '#5a2a20', 4)}
  ${shape('M-23-208C-60-176-92-134-102-88-74-94-48-94-23-88z', jib)}${stroke('M-46-178C-56-148-60-118-60-92', '#e08a9a', 1.6, 'opacity=".4"')}${shape('M-14-240C4-252 16-236 38-246 32-238 32-232 38-226 16-218 4-232-14-224z', '#e2b05c')}
  <g transform="translate(24 -168) scale(1.02)">${shape('M0 0h9v7h8v-7h10v7h8v-7h9v15l-6 6v19l6 6v8H0v-8l6-6V21l-6-6z', '#7c2440')}</g>
  <circle cx="-138" cy="-62" r="46" fill="${P.glow('#ffc56b', .8)}"/>
  ${crew.map((p, i) => `<image href="${src(p)}" x="${at[i] - 32}" y="-86" width="64" height="64"/>`).join('')}
  ${stroke('M-138-36V-52', '#5a2a20', 4)}${shape('M-146-72h16l-3 20h-10z', '#ffe7a6')}${stroke('M-148-73h20M-144-51h12', '#d09a48', 3.4)}
  ${shape('M-150-40C-116-22 90-20 160-52 154-8 126 26 92 36H-86C-122 28-144 0-150-40z', hull)}${shape('M-150-40C-116-22 90-20 160-52L159-43C92-10-114-12-148-31z', '#d09a48')}${stroke('M-141-12C-104 6 96 6 148-14M-128 10C-96 22 92 22 130 6', '#1d0d10', 1.8, 'opacity=".45"')}${[-74, -30, 14, 58, 100].map((x, i) => shape(`M${x - 6} ${[-9, -7, -7, -8, -11][i]}h12v11h-12z`, '#ffd98a')).join('')}
  ${stroke('M-186 36C-140 46-104 34-60 40S30 46 70 38 140 44 186 34', '#f3e7da', 3, 'opacity=".7"')}${stroke('M-150 52h66M-44 58h70M66 52h72', '#f3e7da', 2, 'opacity=".25"')}`);
};
