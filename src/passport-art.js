// The stamps of the Chess passport: printed in one colour of ink, each with a small picture of its place and the day of the win.
// A picture is drawn around 0,0, about 68 wide and 44 high, standing on y = 21.
import { STAMPS } from './passport-core.js';

const l = (d, w = 1.8) => `<path d="${d}" stroke-width="${w}"/>`, solid = d => `<path d="${d}" fill="currentColor" stroke="none"/>`;
const ring = (x, y, r, w = 1.8) => `<circle cx="${x}" cy="${y}" r="${r}" stroke-width="${w}"/>`, dot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
const each = (list, f) => list.map(f).join(''), arch = (x, y, w, h) => `M${x} ${y}v${-h}a${w / 2} ${w / 2} 0 0 1 ${w} 0v${h}z`;
const around = (n, f) => Array.from({ length: n }, (_, i) => f(2 * Math.PI * i / n)).join(''), p = (r, a, x = 0, y = 0) => `${(x + r * Math.sin(a)).toFixed(1)} ${(y - r * Math.cos(a)).toFixed(1)}`;
const ground = l('M-34 21H34'), waves = (y, w = 34) => l(`M${-w} ${y}` + 'q4.250-4 8.500 0t8.500 0'.repeat(w / 8.5));

const PLACES = {
  // The Colosseum
  italian: ground + l('M-29 21V-3Q-29-8-24-9L8-17Q14-18 14-12V-6L24-4Q29-3 29 2V21M-29 5H29M14-6V5') + solid(each([-25, -15.5, -6, 3.5, 13, 21.5], x => arch(x, 21, 5, 8)) + each([-25, -15.5, -6, 3.5], x => arch(x, 2, 5, 5)) + arch(17, 2, 4, 1.5) + arch(23, 2, 4, 1.5)),
  // The castle of Zafra: round towers with battlements
  ruy: ground + each([-30, 14], x => l(`M${x} 21V-13h16V21`) + solid(`M${x - 2}-13v-6h4v3h4v-3h4v3h4v-3h4v6z`) + solid(`M${x + 6.500} 0h3v8h-3z`)) + l('M-14 21V-2H14V21') + solid('M-14-2v-5h4v3h5v-3h4v3h5v-3h4v3h2v-3h4v5z' + arch(-5, 21, 10, 7)),
  // Edinburgh Castle on its rock
  scotch: solid('M-34 21-27 9-20 7-16 1H18L23 8 29 11 34 21z') + l('M-16 1V-9H-4V1M-4-4H8M8 1V-14H18V1') + solid('M-17-9v-4h3v2h2.500v-2h3v2h2.500v-2h3v4zM7-14v-4h3v2h1.500v-2h3v2H16v-2h3v4z') + l('M13-18V-24l6 2-6 2', 1.4),
  // The giant wheel in the Prater
  vienna: ring(0, -2, 20) + ring(0, -2, 16, 1) + around(6, a => l(`M${p(20, a, 0, -2)}L${p(20, a + Math.PI, 0, -2)}`, .9)) + around(12, a => { const [x, y] = p(20, a, 0, -2).split(' '); return solid(`M${x - 2.600} ${y - 1.800}h5.200v4.400h-5.200z`); }) + dot(0, -2, 2.6) + l('M0-2-9 21M0-2 9 21M-20 21H20', 2),
  // The sun, the sea and a sailing boat
  kingsgambit: dot(20, -13, 6) + around(8, a => l(`M${p(8.500, a, 20, -13)}L${p(11.500, a, 20, -13)}`, 1.4)) + l('M-6 9V-22') + solid('M-8 6V-19L-25 6zM-4 6V-14L10 6z') + solid('M-25 9H13L8 15H-19z') + waves(20),
  // A Viking ship
  danish: solid('M-30-6Q-27 8-14 10H14Q27 8 30-6 33 10 18 16H-18Q-33 10-30-6z') + l('M-30-6q-1-6 4-7q4 0 3 3M30-6q1-6-4-7', 2) + l('M0 9V-22', 2) + l('M-15-19H15M-15-19Q-11-8-15 3H15Q19-8 15-19', 1.6) + l('M-7-19Q-3-8-7 3M7-19Q11-8 7 3', 1.4) + waves(21),
  // An old book, open
  qg: l('M0-12Q-12-20-31-16V14Q-12 10 0 18 12 10 31 14V-16Q12-20 0-12z', 2) + l('M0-12V18') + l('M-26-9Q-14-11-5-6M-26-3Q-14-5-5 0M-26 3Q-14 1-5 6M-26 9Q-14 7-5 12', 1.3) + l('M7 9 26 5.500M7-7 26-10.500M7-7V9M26-10.500V5.500M13.300-8.200V7.800M19.600-9.300V6.700M7-1.700 26-5.200M7 3.700 26 .200', 1.1),
  // Big Ben
  london: solid('M-1-26h2l5 9H-6z') + l('M-6-17H6V-13H-6zM-8-13H8V3H-8zM-6 3V21M6 3V21M-2 7V21M2 7V21') + ring(0, -5, 5.2, 1.4) + l('M0-5V-8.500M0-5 2.400-3.600', 1.3) + l('M-34 21V12H-9M9 21V8H34V21M-34 21H34M-28 12V8M-21 12V8M-14 12V8M15 8V4M22 8V4M29 8V4') + solid('M-31 15h2v3h-2zM-24 15h2v3h-2zM-17 15h2v3h-2zM14 12h2v5h-2zM21 12h2v5h-2zM28 12h2v5h-2z'),
  // The Sagrada Família
  catalan: ground + each([[-19, -14], [-8, -22], [8, -22], [19, -14]], ([x, y]) => l(`M${x - 4.500} 21V6Q${x - 4} ${y + 8} ${x} ${y}Q${x + 4} ${y + 8} ${x + 4.500} 6V21`) + dot(x, y - 1.5, 1.8) + l(`M${x - 1.500} ${y + 11}h3M${x - 2} ${y + 15}h4M${x - 2.500} ${y + 19}h5`, 1.3)) + solid('M-5 21 0 8 5 21zM-18 21l2.500-8 2.500 8zM13 21l2.500-8 2.500 8z') + l('M0 7V0M-2.500 2.500H2.500', 1.5),
  // A rose
  english: around(5, a => l(`M${p(6, a - .5)}Q${p(23, a - .75)} ${p(20, a)} ${p(23, a + .75)} ${p(6, a + .5)}`, 2)) + around(5, a => solid(`M${p(13, a + .63)}L${p(22, a + .55)} ${p(22, a + .71)}z`)) + around(5, a => l(`M${p(5, a - .4)}Q${p(14, a - .5)} ${p(12, a)} ${p(14, a + .5)} ${p(5, a + .4)}`, 1.3)) + dot(0, 0, 4),
  // Skyscrapers
  reti: ground + solid('M-3 21V-10h1.500v-5H0v-9h1v9h1.500v5H4V21z') + l('M-32 21V4h9V21M-23 21V-4h9V21M-14 8h11M8 21V-7l5-5 5 5V21M18 1h7V21M25 9h8V21') + solid(each([-29.5, -26.5], x => each([8, 12, 16], y => `M${x - .8} ${y}h1.600v2h-1.600z`)) + each([-20.5, -17.5], x => each([0, 4, 8, 12, 16], y => `M${x - .8} ${y}h1.600v2h-1.600z`)) + each([11.5, 14.5], x => each([-4, 0, 4, 8, 12, 16], y => `M${x - .8} ${y}h1.600v2h-1.600z`)) + each([21.5], x => each([5, 9, 13, 17], y => `M${x - .8} ${y}h1.600v2h-1.600z`))),
  // The Sugarloaf and its cable car
  trompowsky: solid('M0 15C3-2 6-19 14-21 23-21 26 0 32 15z') + l('M-34 15C-29 4-24 1-19 1-12 1-8 9-4 15', 2) + l('M-19 1 14-21', 1.1) + solid('M-6-5.500h7v4.500h-7z') + l('M-2.500-10V-5', 1.1) + ring(-23, -14, 5) + waves(21),

  // The Roman bridge
  open: l('M-34-3H34M-34-7H34', 2) + l(each([-34, -17, 0, 17], x => `M${x} 14V10a8.500 8.500 0 0 1 17 0V14`)) + solid(each([-17, 0, 17], x => `M${x - 2.500} 16V8L${x} 4l2.500 4V16z`)) + l('M-22-7V-19H-12V-7') + solid('M-24-19l7-5 7 5zM-18.500-15h3v5h-3z') + waves(20),
  // Mount Etna
  sicilian: l('M-34 21Q-16 14-6-8L-3-6 1-8 4-6 6-8Q16 14 34 21z', 2) + solid('M-6-8L-3-6 1-8 4-6 6-8Q9 0 12 5L7 2 4 8 0 1-4 7-7 1-12 5Q-8-1-6-8z') + l('M0-11C-6-14 3-17-2-21M4-11C0-15 9-17 6-23', 1.8),
  // The Eiffel Tower
  french: l('M-1-20Q-3 6-16 21M1-20Q3 6 16 21', 2.2) + solid('M-5.500 1h11v3h-11zM-3.500-9h7v2.200h-7zM-1-26h2v7h-2z') + l('M-8 21Q-7 11 0 11T8 21', 1.8) + l('M-3-6 4 1M3-6-4 1M-5 4 8 11M5 4-8 11', 1) + l('M-26 21H26'),
  // The Brandenburg Gate
  caro: ground + solid('M-29-6H29v-3H-29zM-26-10H26v-4H-26z') + each([-27, -17, -7, 3, 13, 23], x => l(`M${x} 20V-5M${x + 4} 20V-5`, 1.6)) + solid('M-7-15h14v-1.500h-14zM-5-17q0-5 3-5t2 3h2v-4h2v6zM-9-17v-3l2-2 1 5z'),
  // An orange
  scandi: ring(-6, 4, 16, 2) + l('M-6-12Q-6-17-2-20', 2) + solid('M-5-14Q2-26 18-20 12-10-5-14z') + [[-12, 2], [-4, 8], [-10, 11], [2, 2], [-2, -3], [3, 11]].map(([x, y]) => dot(x, y, .9)).join('') + `<path d="M13 21a13 13 0 0 1 20-14z" stroke-width="2"/>` + l('M15 19 24 15 31 8M24 15 21 9M24 15 26 9.500', 1.1),
  // The Chain Bridge
  alekhine: l('M-34 9H34M-34 12H34') + each([-18, 18], x => l(`M${x - 5} 20V-16H${x + 5}V20`) + solid(`M${x - 7}-16v-3h14v3z` + arch(x - 2.500, 9, 5, 9))) + l('M-34-3Q-25 0-23-13M-13-13Q0 18 13-13M23-13Q25 0 34-3', 1.6) + l('M-9-4V9M-4.500 1V9M0 2.500V9M4.500 1V9M9-4V9M-29-2V9M29-2V9', 1) + waves(21),
  // Onion domes
  petrov: ground + each([[0, -9, 1.25], [-19, 0, 1], [19, 0, 1]], ([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})">${solid('M-3 0C-9-3-5-8 0-13 5-8 9-3 3 0z')}${l('M0-13V-18M-2-16H2', 1.2)}${l('M-3 0V5M3 0V5')}</g>`) + l('M-25 21V5H-13V21M25 21V5H13V21M-9 21V-2H9V21') + solid(arch(-3.5, 21, 7, 7) + 'M-20.500 10h3v5h-3zM17.500 10h3v5h-3zM-1.500 1h3v5h-3z'),
  // The Obelisk
  qgd: solid('M-4.500 17-3-18 0-25 3-18 4.500 17z') + l('M-9 21V17H9V21M-34 21H34') + each([-26, 26], x => ring(x, 3, 6.5, 1.8) + dot(x, 3, 2) + l(`M${x} 9.500V21`, 2)) + l('M-17 21V10M-19 13q2-5 4 0M17 21V10M15 13q2-5 4 0', 1.5),
  // Houses on a canal
  slav: l('M-31 15V-7h3v-5h3v-5h6v5h3v5h3V15M-13 15V-10L-6.500-19 0-10V15M0 15V-5h2q0-7 5-7V-16h5v4q5 0 5 7h2V15M19 15V-9L25-17 31-9V15') + solid(each([[-27, -4], [-21, -4], [-27, 4], [-21, 4], [-10, -7], [-5, -7], [-10, 1], [-5, 1], [4.500, -2], [10.5, -2], [4.5, 5], [10.5, 5], [22, -6], [26, -6], [22, 2], [26, 2]], ([x, y]) => `M${x} ${y}h3v4.500h-3z`)) + solid('M-24 10h4v5h-4zM-8 10h4v5h-4zM7 11h4v4H7zM23 10h4v5h-4z') + l('M-34 15H34') + waves(21),
  // A chestnut leaf
  kid: each([[-100, 17], [-62, 21], [-28, 24], [0, 26], [28, 24], [62, 21], [100, 17]], ([a, n]) => `<g transform="translate(0 5) rotate(${a})">${solid(`M0 0C-3-${n * .45}-7-${n * .7} 0-${n} 7-${n * .7} 3-${n * .45} 0 0z`)}</g>`) + l('M0 5Q0 15 5 22', 2.4),
  // A church tower with a weathercock
  nimzo: ground + l('M-7 21V0H7V21') + solid('M-8 0Q-8-5-3-6L0-19 3-6Q8-5 8 0z' + arch(-2.5, 12, 5, 6)) + solid('M-7-22q2 2 5 1 2-4 5-4l2 1.500-2 1q0 4-4 4-5 0-6-3.500z') + l('M-32 21V9l6-7 6 7V21M20 21V7l6-7 6 7V21M-20 13H-7M7 13H20') + solid('M-28 12h4v5h-4zM24 10h4v5h-4z'),
  // A windmill
  dutch: l('M-7 21-4.500-4H4.500L7 21M-26 21H26') + solid('M-5.500-4Q-5-11 0-11T5.500-4zM-2 21V14H2V21z') + each([20, 110, 200, 290], a => `<g transform="translate(0 -5) rotate(${a})">${l('M0 0V-21', 1.6)}${l('M0-6H6V-20H0M0-10.500H6M0-15.200H6M3-6V-20', 1)}</g>`) + dot(0, -5, 2.2),
};
for (const s of STAMPS) if (!PLACES[s.id]) throw new Error('no picture for the stamp ' + s.id);
const INKS = ['#8f2239', '#23466f', '#2f6148', '#5a4379', '#8a4a1f', '#1f5f6b'];
// The outlines, all around 70,56, with a second line inside.
const SHAPES = [
  '<rect x="4" y="4" width="132" height="104" rx="3" stroke-width="3.4"/><rect x="9.500" y="9.500" width="121" height="93" rx="1" stroke-width="1.200"/>',
  '<ellipse cx="70" cy="56" rx="67" ry="53" stroke-width="3.400"/><ellipse cx="70" cy="56" rx="61.500" ry="47.500" stroke-width="1.200"/>',
  '<path d="M26 4H114L136 26V86L114 108H26L4 86V26z" stroke-width="3.400" stroke-linejoin="round"/><path d="M28.500 9.500H111.500L130.500 28.500V83.500L111.500 102.500H28.500L9.500 83.500V28.500z" stroke-width="1.200"/>',
  '<rect x="4" y="4" width="132" height="104" rx="26" stroke-width="3.400"/><rect x="9.500" y="9.500" width="121" height="93" rx="21" stroke-width="1.200" stroke-dasharray="4 2.500"/>',
  '<path d="M16 4H124A12 12 0 0 0 136 16V96A12 12 0 0 0 124 108H16A12 12 0 0 0 4 96V16A12 12 0 0 0 16 4z" stroke-width="3.400"/><path d="M21 9.500H119A17 17 0 0 0 130.500 21V91A17 17 0 0 0 119 102.500H21A17 17 0 0 0 9.500 91V21A17 17 0 0 0 21 9.500z" stroke-width="1.200"/>',
];
const shapeOf = i => (i * 3 + (i >> 1)) % SHAPES.length;
const day = t => new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();
const turn = i => ((i * 37) % 11) - 5; // each one is a little crooked, always in the same way

// Stamp number i of the list. t: when it was won; the print is worn here and there, as a rubber stamp's is (#worn, from worn()).
export function stamp(s, i, t) {
  const shape = SHAPES[shapeOf(i)], size = Math.min(16, (shape.startsWith('<ellipse') ? 92 : 104) / (s.place.length * .72)).toFixed(1);
  return `<svg class="stamp" viewBox="0 0 140 112" aria-hidden="true" style="color:${INKS[(i * 5 + (i >> 2)) % INKS.length]};rotate:${turn(i)}deg"><g mask="url(#worn)" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${shape}
    <g transform="translate(70 39) scale(.94)">${PLACES[s.id]}</g></g>
    <g mask="url(#worn)" fill="currentColor" text-anchor="middle"><text x="70" y="80" font-size="${size}" class="pl">${s.place.toUpperCase()}</text>${t ? `<text x="70" y="94" font-size="10.500" class="dt">${day(t)}</text>` : ''}</g></svg>`;
}
// Where a stamp is still missing: only the outline.
export const gap = i => `<svg class="stamp" viewBox="0 0 140 112" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-dasharray="5 5">${SHAPES[shapeOf(i)].match(/<[^>]*>/)[0].replace(/stroke-width="[^"]*"/, 'stroke-width="1.6"')}</g></svg>`;
// Little spots without ink, once for the whole page.
export function worn() {
  let n = 7; const r = k => (n = (n * 16807) % 2147483647) / 2147483647 * k;
  return `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><mask id="worn" maskUnits="userSpaceOnUse" x="-80" y="-80" width="300" height="300"><path fill="#fff" d="M-80-80h300v300h-300z"/>${Array.from({ length: 90 }, () => `<circle cx="${r(140).toFixed(1)}" cy="${r(112).toFixed(1)}" r="${(.3 + r(.9)).toFixed(1)}" opacity="${(.4 + r(.5)).toFixed(1)}"/>`).join('')}</mask></svg>`;
}
