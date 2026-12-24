// Draws the choice between School and Just play, an island for each: on the home page for visitors (src/welcome.html)
// and for players (src/home.html). The board shows the end of Morphy's Opera game (Paris, 1858). The colours of the sky
// and the sea come from src/look.css, so the picture turns to night with the site.
import { createHash } from 'crypto';
import { readFileSync } from 'fs';

const FEN = '1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5';
const uri = p => `data:image/svg+xml;base64,${readFileSync(new URL(`../src/pieces/islands/${p}.svg`, import.meta.url)).toString('base64')}`;
const PIECES = ['wK', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];
// Every piece is written into the page once and then reused.
const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${PIECES.map(p => `<image id="is-${p}" width="72" height="72" href="${uri(p)}"/>`).join('')}</defs></svg>`;
const n = v => +v.toFixed(1);
const P = (p, x, y, s) => `<use href="#is-${p}" transform="translate(${n(x)} ${n(y)}) scale(${n(s) / 72})"/>`;

// The professor of the chess school.
const BODY = 'M22 10C32.5 11 38.5 18 38 39H15C15 30 25 32.5 23 18', HEAD = 'M24 18C24.4 20.9 18.5 25.4 16 27 13 29 13.2 31.3 11 31 10 30 12.4 28 11 28 10 28 11.2 29.2 10 30 9 30 6 31 6 26 6 24 12 14 12 14S13.9 12.1 14 10.5C13.3 9.5 13.5 8.5 13.5 7.5 14.5 6.5 16.5 10 16.5 10H18.5S19.3 8 21 7C22 7 22 10 22 10';
const pax = (x, y, w, h) => `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="-8 -4 56 62"><g stroke-linejoin="round" stroke-linecap="round"><path d="M10 58C9 46 13 38 20 35L36 34C44 37 47 46 47 58Z" fill="#2a5fa8"/><path d="M36 34C44 37 47 46 47 58H38C39 48 38 40 34 35Z" fill="#0003"/><path d="${BODY}Z" fill="#fff7e6"/><path d="${HEAD}Z" fill="#fff7e6"/><path d="M22 10C32.5 11 38.5 18 38 39H31C33 27 30 17 23 12Z" fill="#8a4b24"/><path d="M24 18C24.4 21 18.5 25.4 16 27 20 27.5 25 24 24 18Z" fill="#e8cfa4"/><path d="${BODY}${HEAD}" fill="none" stroke="#2b1a10" stroke-width="1.3"/><path d="M8.7 25.8a.6.6 0 1 0 .1 0" fill="#2b1a10"/><circle cx="15.8" cy="16.2" r="3.5" fill="#fff" stroke="#2b1a10" stroke-width="1.1"/><circle cx="15.2" cy="16.5" r="1.2" fill="#2b1a10"/><path d="M19.3 15.8 25 14.5" stroke="#2b1a10" stroke-width="1.1"/><path d="M12.5 7.5 24 9.5 24 5 13 4Z" fill="#123a5c"/><path d="M5 4 19-2 32 4.5 18 9Z" fill="#123a5c"/><path d="M5 4 19-2 32 4.5 19 1Z" fill="#fff3"/><path d="M18.5 3.5 29.5 6.5V13" fill="none" stroke="#ffd24d"/><path d="M28 13h3l.6 4h-4.2z" fill="#ffd24d"/><path d="M17 38 24 58 32 36" fill="#fff"/><path d="M22.5 41 27 41 28 56 24 58 21.5 55Z" fill="#ffd24d"/><path d="M12 48C5 46 1 41 0 36" stroke="#2a5fa8" stroke-width="6" fill="none"/><circle cx="0" cy="35" r="3" fill="#fff7e6" stroke="#2b1a10"/></g></svg>`;

const isle = (x, y, a, b) => `<g transform="translate(${x} ${n(y)})"><ellipse cy="${n(b * .55 + 16)}" rx="${n(a * 1.2)}" ry="${n(b * 1.2)}" fill="#7fdcdd" opacity=".45"/><ellipse cy="${n(b * .4 + 12)}" rx="${n(a * 1.09)}" ry="${n(b * 1.08)}" fill="#c9f3ea" opacity=".75"/><path d="M${-a} 0C${-a} ${n(b * .9 + 34)} ${n(-a * .5)} ${n(b + 38)} 0 ${n(b + 38)}S${a} ${n(b * .9 + 34)} ${a} 0z" fill="#d99a57"/><path d="M${n(a * .25)} ${n(b + 37)}C${n(a * .75)} ${n(b + 28)} ${a} ${n(b * .8)} ${a} 0H${n(a * .25)}z" fill="#b97a40"/><ellipse rx="${a}" ry="${n(b)}" fill="#fbe2a4"/><ellipse cy="-4" rx="${n(a * .89)}" ry="${n(b * .87)}" fill="#8fd06a"/><path d="M${n(-a * .7)} ${n(b * .25)}q${n(a * .4)} ${n(b * .5)} ${n(a * .9)} ${n(b * .35)}" stroke="#fff" stroke-width="5" opacity=".22" fill="none" stroke-linecap="round"/></g>`;
const cloud = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})" fill="var(--cloud)"><circle r="24"/><circle cx="32" cy="-14" r="32"/><circle cx="68" cy="0" r="24"/><path d="M0 0h68v24H0z"/></g>`;

function board(x, y, w, h) {
  const pt = (c, r) => [n(x + (c - r) * w), n(y + (c + r) * h)];
  let dark = '', pieces = '';
  FEN.split('/').forEach((row, r) => {
    let c = 0;
    for (const q of row) {
      if (+q) { c += +q; continue; }
      const [a, b] = pt(c + .5, r + .5), z = /p/i.test(q) ? w * 1.55 : w * 2;
      pieces += `<ellipse cx="${a + 5}" cy="${b + 2}" rx="${n(w * .62)}" ry="${n(h * .6)}" fill="#0c2f4d" opacity=".28"/>` + P((q < 'a' ? 'w' : 'b') + q.toUpperCase(), a - z / 2, b - z * .88, z);
      c++;
    }
  });
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if ((c + r) % 2) dark += `M${[pt(c, r), pt(c + 1, r), pt(c + 1, r + 1), pt(c, r + 1)].map(p => p.join(' ')).join('L')}z`;
  const A = pt(0, 8), B = pt(8, 8), C = pt(8, 0), t = 20;
  return `<path d="M${A.join(' ')}L${B.join(' ')}v${t}L${A[0]} ${A[1] + t}z" fill="#c9793a"/><path d="M${B.join(' ')}L${C.join(' ')}v${t}L${B[0]} ${B[1] + t}z" fill="#97552a"/><path d="M${pt(0, 0).join(' ')}L${C.join(' ')}L${B.join(' ')}L${A.join(' ')}z" fill="#f2fbf5" stroke="#e9a455" stroke-width="14" stroke-linejoin="round"/><path d="${dark}" fill="#2f93a8"/>${pieces}`;
}
const playIsland = (x, y, w) => isle(x, y + w * 4.6, n(w * 9.6), n(w * 5.7)) + board(x, y, w, w * .56);
const schoolIsland = (x, y) => isle(x, y, 134, 58) + `<ellipse cx="${x}" cy="${y + 4}" rx="100" ry="14" fill="#0002"/><path d="M${x - 86} ${y - 78}h116v80h-116z" fill="#fff0cf"/><path d="M${x - 2} ${y - 78}h32v80h-32z" fill="#e5c58c"/><path d="M${x - 100} ${y - 76}l72-52 72 52z" fill="#ff6b4a"/><path d="M${x - 28} ${y - 128}l72 52h-44z" fill="#c9472b"/><circle cx="${x - 28}" cy="${y - 94}" r="12" fill="#fff"/><path d="M${x - 28} ${y - 101}v7h6" stroke="#123a5c" stroke-width="3" fill="none"/><path d="M${x - 42} ${y + 2}v-34a14 14 0 0 1 28 0v34z" fill="#7d4a28"/><path d="M${x - 76} ${y - 52}h22v24h-22z" fill="#4fb0bf"/>` + pax(x + 30, y - 100, 98, 110);
const choice = (id, drawing, name, text, href, button, more = '') => `<div class="choice" id="to-${id}">${drawing}
  <div class="say"><h2>${name}</h2><p>${text}</p><a class="btn primary" href="${href}">${button}</a>${more}</div></div>`;
const picture = (box, inside) => `<svg viewBox="${box}" aria-hidden="true">${inside}</svg>`;

// The music button in the corner. The number in the address changes with the tune, so nobody keeps an old one.
const read = f => readFileSync(new URL('../src/' + f, import.meta.url));
const MUSIC = '/data/music/home.mp3?v=' + createHash('sha256').update(read('music/home.mp3')).digest('hex').slice(0, 10);
const music = () => `<button id="music" type="button" aria-label="Music" title="Music" aria-pressed="false" hidden><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/><path class="off" d="M3 3l18 18"/></svg></button>
<script>
${read('home-music.js').toString().replace('__MUSIC__', MUSIC)}</script>`;

export const choices = () => `${defs}<svg class="sky" viewBox="0 0 1280 190" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><circle class="sun" cx="1010" cy="66" r="32" fill="var(--sun-moon)"/><path d="M0 190q90-60 220-20 60-30 130 20zM900 190q120-60 380-14v14z" fill="var(--far-land)"/>${cloud(150, 70, .8)}${cloud(890, 116, .5)}</svg>
<div class="choices">
${choice('school', picture('-165 -138 330 236', schoolIsland(0, 0)), 'School', 'Lessons, practice, and help with your mistakes.', '/learning', 'Go to school')}
${choice('play', picture('-165 -34 330 236', playIsland(0, 0, 14)), 'Just play', 'Games against bots and friends, and puzzles for fun.', '/playing', 'Start playing', '<a id="last-game" href="/board" hidden>Back to your last game</a>')}
${music()}
</div>`;
