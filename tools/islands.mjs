// Draws the chess islands: the big picture on the home page (src/welcome.html) and on the Island map (src/islands.html).
// The board in the middle shows the end of Morphy's Opera game (Paris, 1858). Sky and sea colours come from src/look.css,
// so the picture turns to night with the site.
import { readFileSync } from 'fs';

const FEN = '1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5';
const uri = p => `data:image/svg+xml;base64,${readFileSync(new URL(`../src/pieces/islands/${p}.svg`, import.meta.url)).toString('base64')}`;
const PIECES = ['wK', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];
// Every piece is written into the page once and then reused.
const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${PIECES.map(p => `<image id="is-${p}" width="72" height="72" href="${uri(p)}"/>`).join('')}
<linearGradient id="is-sky" x2="0" y2="1"><stop stop-color="var(--sky-1)"/><stop offset="1" stop-color="var(--sky-2)"/></linearGradient>
<linearGradient id="is-sea" x2="0" y2="1"><stop stop-color="var(--sea-1)"/><stop offset=".35" stop-color="var(--sea-2)"/><stop offset="1" stop-color="var(--sea-3)"/></linearGradient></defs></svg>`;
const n = v => +v.toFixed(1);
const P = (p, x, y, s) => `<use href="#is-${p}" transform="translate(${n(x)} ${n(y)}) scale(${n(s) / 72})"/>`;

// The professor of the chess school.
const BODY = 'M22 10C32.5 11 38.5 18 38 39H15C15 30 25 32.5 23 18', HEAD = 'M24 18C24.4 20.9 18.5 25.4 16 27 13 29 13.2 31.3 11 31 10 30 12.4 28 11 28 10 28 11.2 29.2 10 30 9 30 6 31 6 26 6 24 12 14 12 14S13.9 12.1 14 10.5C13.3 9.5 13.5 8.5 13.5 7.5 14.5 6.5 16.5 10 16.5 10H18.5S19.3 8 21 7C22 7 22 10 22 10';
const pax = (x, y, w, h) => `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="-8 -4 56 62"><g stroke-linejoin="round" stroke-linecap="round"><path d="M10 58C9 46 13 38 20 35L36 34C44 37 47 46 47 58Z" fill="#2a5fa8"/><path d="M36 34C44 37 47 46 47 58H38C39 48 38 40 34 35Z" fill="#0003"/><path d="${BODY}Z" fill="#fff7e6"/><path d="${HEAD}Z" fill="#fff7e6"/><path d="M22 10C32.5 11 38.5 18 38 39H31C33 27 30 17 23 12Z" fill="#8a4b24"/><path d="M24 18C24.4 21 18.5 25.4 16 27 20 27.5 25 24 24 18Z" fill="#e8cfa4"/><path d="${BODY}${HEAD}" fill="none" stroke="#2b1a10" stroke-width="1.3"/><path d="M8.7 25.8a.6.6 0 1 0 .1 0" fill="#2b1a10"/><circle cx="15.8" cy="16.2" r="3.5" fill="#fff" stroke="#2b1a10" stroke-width="1.1"/><circle cx="15.2" cy="16.5" r="1.2" fill="#2b1a10"/><path d="M19.3 15.8 25 14.5" stroke="#2b1a10" stroke-width="1.1"/><path d="M12.5 7.5 24 9.5 24 5 13 4Z" fill="#123a5c"/><path d="M5 4 19-2 32 4.5 18 9Z" fill="#123a5c"/><path d="M5 4 19-2 32 4.5 19 1Z" fill="#fff3"/><path d="M18.5 3.5 29.5 6.5V13" fill="none" stroke="#ffd24d"/><path d="M28 13h3l.6 4h-4.2z" fill="#ffd24d"/><path d="M17 38 24 58 32 36" fill="#fff"/><path d="M22.5 41 27 41 28 56 24 58 21.5 55Z" fill="#ffd24d"/><path d="M12 48C5 46 1 41 0 36" stroke="#2a5fa8" stroke-width="6" fill="none"/><circle cx="0" cy="35" r="3" fill="#fff7e6" stroke="#2b1a10"/></g></svg>`;

const isle = (x, y, a, b) => `<g transform="translate(${x} ${n(y)})"><ellipse cy="${n(b * .55 + 16)}" rx="${n(a * 1.2)}" ry="${n(b * 1.2)}" fill="#7fdcdd" opacity=".45"/><ellipse cy="${n(b * .4 + 12)}" rx="${n(a * 1.09)}" ry="${n(b * 1.08)}" fill="#c9f3ea" opacity=".75"/><path d="M${-a} 0C${-a} ${n(b * .9 + 34)} ${n(-a * .5)} ${n(b + 38)} 0 ${n(b + 38)}S${a} ${n(b * .9 + 34)} ${a} 0z" fill="#d99a57"/><path d="M${n(a * .25)} ${n(b + 37)}C${n(a * .75)} ${n(b + 28)} ${a} ${n(b * .8)} ${a} 0H${n(a * .25)}z" fill="#b97a40"/><ellipse rx="${a}" ry="${n(b)}" fill="#fbe2a4"/><ellipse cy="-4" rx="${n(a * .89)}" ry="${n(b * .87)}" fill="#8fd06a"/><path d="M${n(-a * .7)} ${n(b * .25)}q${n(a * .4)} ${n(b * .5)} ${n(a * .9)} ${n(b * .35)}" stroke="#fff" stroke-width="5" opacity=".22" fill="none" stroke-linecap="round"/></g>`;
const palm = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><ellipse cx="14" cy="2" rx="26" ry="6" fill="#0003"/><path d="M-5 0Q-4-44 12-78l8 4Q6-40 8 0z" fill="#a0653a"/><path d="M8 0Q6-40 20-74l-4-2Q0-40 2 0z" fill="#7d4a28"/>${[[-52, -70], [-36, -112], [20, -126], [64, -104], [66, -64]].map(([a, b], i) => `<path d="M16-78Q${(a + 16) / 2 - 8} ${(b - 78) / 2 - 24} ${a} ${b}Q${(a + 16) / 2 + 8} ${(b - 78) / 2 + 2} 16-78z" fill="${i % 2 ? '#2f9d63' : '#23804f'}"/>`).join('')}<circle cx="12" cy="-74" r="6" fill="#6b3d1f"/><circle cx="22" cy="-72" r="6" fill="#7d4a28"/></g>`;
const boat = (x, y, k, c, p) => `<g transform="translate(${x} ${y}) scale(${k})"><g class="is-boat"><ellipse cy="24" rx="62" ry="8" fill="#fff" opacity=".4"/><path d="M-3-96h6V4h-6z" fill="#7d4a28"/><path d="M6-92Q66-60 58-10H6z" fill="${c}"/><path d="M6-92Q66-60 58-10H40Q44-58 6-92z" fill="#0002"/><path d="M-6-80Q-44-44-46-10h40z" fill="#fff6e2"/>${P(p, 9, -56, 40)}<path d="M-56 0H60L42 24h-82z" fill="#9c4a2c"/><path d="M-56 0H60l-5 7h-105z" fill="#ffc93c"/></g></g>`;
const wave = ([x, y]) => `<path d="M${x} ${y}q10-9 20 0t20 0" stroke="#c9f3ea" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/>`;
const cloud = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})" fill="var(--cloud)"><circle r="24"/><circle cx="32" cy="-14" r="32"/><circle cx="68" cy="0" r="24"/><path d="M0 0h68v24H0z"/></g>`;
const label = (x, y, t, big) => { const w = t.length * (big ? 14.5 : 11.5) + 40, h = big ? 52 : 42; return `<g class="is-name" transform="translate(${x} ${y})"><rect x="${-w / 2}" y="${-h / 2 + 4}" width="${w}" height="${h}" rx="${h / 2}" fill="#0c2f4d" opacity=".3"/><rect class="is-pill" x="${-w / 2}" y="${-h / 2 - 1}" width="${w}" height="${h}" rx="${h / 2}" fill="#fff"/><text y="${big ? 8 : 6}" text-anchor="middle" font-size="${big ? 28 : 22}" font-weight="800" fill="#123a5c">${t}</text></g>`; };
const jig = (x, y, k, c, c2) => `<g transform="translate(${x} ${y}) scale(${k})"><path transform="translate(7 3)" d="M0 0h15a8 8 0 1 1 14 0H44V15a8 8 0 1 1 0 14V44H0z" fill="${c2}"/><path d="M0 0h15a8 8 0 1 1 14 0H44V15a8 8 0 1 1 0 14V44H0z" fill="${c}"/></g>`;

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
const DRAW = {
  play: (x, y, w) => isle(x, y + w * 4.6, n(w * 9.6), n(w * 5.7)) + board(x, y, w, w * .56),
  puzzles: (x, y) => isle(x, y, 120, 54) + `<ellipse cx="${x + 6}" cy="${y + 8}" rx="86" ry="14" fill="#0002"/>` + jig(x - 74, y - 62, 1.5, '#ff6b4a', '#b93a1f') + jig(x - 2, y - 92, 2.1, '#ffc93c', '#cf8f12') + P('wN', x - 46, y - 42, 62),
  lessons: (x, y) => isle(x, y, 134, 58) + `<ellipse cx="${x}" cy="${y + 4}" rx="100" ry="14" fill="#0002"/><path d="M${x - 86} ${y - 78}h116v80h-116z" fill="#fff0cf"/><path d="M${x - 2} ${y - 78}h32v80h-32z" fill="#e5c58c"/><path d="M${x - 100} ${y - 76}l72-52 72 52z" fill="#ff6b4a"/><path d="M${x - 28} ${y - 128}l72 52h-44z" fill="#c9472b"/><circle cx="${x - 28}" cy="${y - 94}" r="12" fill="#fff"/><path d="M${x - 28} ${y - 101}v7h6" stroke="#123a5c" stroke-width="3" fill="none"/><path d="M${x - 42} ${y + 2}v-34a14 14 0 0 1 28 0v34z" fill="#7d4a28"/><path d="M${x - 76} ${y - 52}h22v24h-22z" fill="#4fb0bf"/>` + pax(x + 30, y - 100, 98, 110),
  endgames: (x, y) => isle(x, y, 106, 48) + `<ellipse cx="${x + 10}" cy="${y}" rx="60" ry="12" fill="#0002"/><path d="M${x - 32} ${y}l8-122h44l8 122z" fill="#fff"/><path d="M${x + 4} ${y - 122}h16l8 122h-24z" fill="#cfe3e6"/><path d="M${x - 29} ${y - 40}h55l-2-28h-51zM${x - 26} ${y - 90}h48l-2-24h-44z" fill="#ff6b4a"/><path d="M${x + 4} ${y - 40}h22l-2-28h-20zM${x + 4} ${y - 90}h18l-2-24h-16z" fill="#c9472b"/><path d="M${x - 34} ${y - 138}h64v16h-64zM${x - 34} ${y - 154}h14v18h-14zM${x - 9} ${y - 154}h14v18h-14zM${x + 16} ${y - 154}h14v18h-14z" fill="#123a5c"/>` + P('bP', x + 36, y - 48, 50),
  trophies: (x, y) => isle(x, y, 112, 50) + palm(x + 58, y - 4, .9) + palm(x - 66, y + 4, .7) + `<path d="M${x - 34} ${y - 22}h64v32h-64z" fill="#fff6e2"/><path d="M${x + 8} ${y - 22}h22v32h-22z" fill="#e0cda3"/><image href="/landing/trophy-gold-small.webp" x="${x - 52}" y="${y - 116}" width="98" height="98" preserveAspectRatio="xMidYMax"/>`,
};
const PLACES = { play: ['Play', '/'], puzzles: ['Puzzles', '/puzzles'], lessons: ['School', '/lessons'], endgames: ['Endgames', '/endgames'], trophies: ['Trophies', '/leagues'] };
const route = d => `<path d="${d}" stroke="#fff6e2" stroke-width="6" stroke-dasharray="2 17" stroke-linecap="round" fill="none"/>`;

// playUrl: where the big board leads (visitors go through /guest, which starts a game without an account).
export function islands(playUrl) {
  const place = (k, x, y, lx, ly, w) => `<a href="${k === 'play' ? playUrl : PLACES[k][1]}" class="is-place" aria-label="${PLACES[k][0]}">${DRAW[k](x, y, w)}${label(lx, ly, PLACES[k][0], !!w)}</a>`;
  return `${defs}<svg class="is-wide" viewBox="0 0 1280 830" role="group" aria-label="Map of the chess islands">
<path d="M0 0h1280v150H0z" fill="url(#is-sky)"/><path d="M0 132h1280v700H0z" fill="url(#is-sea)"/><circle cx="1010" cy="62" r="34" fill="var(--sun-moon)"/><path d="M300 133q60-46 120-8 60-60 130 8zM1060 133q90-60 220-20v20z" fill="var(--far-land)"/>${cloud(110, 56, .8)}${cloud(690, 60, .9)}${cloud(1130, 64, .6)}
${[[470, 210], [620, 190], [890, 180], [420, 640], [1180, 420], [60, 520], [330, 780], [980, 800], [1200, 790], [560, 790], [380, 440]].map(wave).join('')}
${route('M480 560Q400 620 300 610')}${route('M900 300Q960 240 1040 250')}
${place('play', 735, 334, 735, 752, 33)}${place('endgames', 545, 236, 545, 314)}${place('trophies', 1130, 262, 1130, 346)}${place('puzzles', 1110, 560, 1110, 656)}${place('lessons', 190, 650, 190, 752)}
${boat(400, 770, .9, '#ff6b4a', 'wP')}${boat(960, 760, .75, '#ffc93c', 'bN')}</svg>
<svg class="is-tall" viewBox="0 0 640 1080" role="group" aria-label="Map of the chess islands"><path d="M0 0h640v70H0z" fill="var(--sky-2)"/><path d="M0 60h640v1030H0z" fill="url(#is-sea)"/>${cloud(420, 30, .7)}<path d="M0 61q90-50 200 0z" fill="var(--far-land)"/>
${[[30, 480], [560, 520], [290, 640], [320, 860], [40, 1040], [540, 1050]].map(wave).join('')}${boat(570, 140, .6, '#ff6b4a', 'wP')}
${place('play', 320, 130, 320, 500, 30)}${place('puzzles', 160, 640, 160, 736)}${place('endgames', 480, 650, 480, 736)}${place('lessons', 170, 920, 170, 1022)}${place('trophies', 480, 910, 480, 1002)}</svg>`;
}
