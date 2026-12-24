// The snowy island of the holiday tournament, with the podium: on its page (src/holiday.js) and on the winner's picture.
// The scene is 720 x 380. Pieces are drawn apart from it, because a canvas can't load pictures inside a picture.
export const W = 720, H = 380;
const GROUND = 262, STEP = 124, HIGH = [0, 112, 76, 48], SIZE = 92;
export const PLACE = ['', '#ffc93c', '#cfdbe6', '#e39a62']; // gold, silver, bronze

// people: [{ name, rank }], best first, at most three. Without results: an empty podium.
const steps = people => (people.length ? people : [1, 2, 3].map(rank => ({ rank, name: '' })))
  .map((p, i) => ({ ...p, x: 360 + [0, -1, 1][i] * STEP, y: GROUND - HIGH[Math.min(3, p.rank)] }));
export const pieces = people => steps(people).map((p, i) => ({ url: `/pieces/islands/${['wK', 'wQ', 'wR'][i]}.svg`, x: p.x - SIZE / 2, y: p.y - SIZE + 6, size: SIZE }));

const tree = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-6 0h12v16h-12z" fill="#7d4a28"/><path d="M-40 2 0-46 40 2zM-32-26 0-68 32-26zM-23-52 0-88 23-52z" fill="#1f7a5a"/><path d="M0-46 40 2H8zM0-68l32 42H8zM0-88l23 36H6z" fill="#17614a"/><path d="M0-88-13-68q7 5 13 0t13 0zM0-68-17-46q9 5 17 0t17 0zM0-46-20-22q10 6 20 0t20 0z" fill="#fff"/></g>`;
const LIGHTS = ['#ff6b4a', '#ffc93c', '#6ed3dc', '#b79cff'];
const wire = (x0, x1, y, dip, n, from) => {
  const at = t => [x0 + (x1 - x0) * t, y + dip * 4 * t * (1 - t)];
  let s = `<path d="M${x0} ${y}Q${(x0 + x1) / 2} ${y + dip * 2} ${x1} ${y}" fill="none" stroke="#0c2f4d" stroke-width="3"/>`;
  for (let i = 1; i < n; i++) { const [x, b] = at(i / n); s += `<circle cx="${x.toFixed(1)}" cy="${(b + 9).toFixed(1)}" r="13" fill="${LIGHTS[(i + from) % 4]}" opacity=".25"/><circle cx="${x.toFixed(1)}" cy="${(b + 9).toFixed(1)}" r="7" fill="${LIGHTS[(i + from) % 4]}"/>`; }
  return s;
};
const post = x => `<path d="M${x - 4} 92h8v186h-8z" fill="#7d4a28"/><circle cx="${x}" cy="90" r="8" fill="#ffc93c"/><ellipse cx="${x}" cy="278" rx="18" ry="6" fill="#fff"/>`;
// A snowman in the shape of a pawn.
const snowman = (x, y) => `<g transform="translate(${x} ${y})"><ellipse cy="2" rx="40" ry="9" fill="#9cc3dd"/><path d="M-32 0c0-20 18-22 21-46h22c3 24 21 26 21 46z" fill="#fff"/><path d="M4-46h7c3 24 21 26 21 46H12C18-14 6-26 4-46z" fill="#d5e7f2"/><circle cy="-62" r="21" fill="#fff"/><path d="M-20-48q20 11 40 0v9q-20 11-40 0z" fill="#ff6b4a"/><path d="M10-42l12 26-10 3-9-26z" fill="#e2502f"/><circle cx="-7" cy="-66" r="2.6" fill="#0c2f4d"/><circle cx="8" cy="-66" r="2.6" fill="#0c2f4d"/><path d="M0-61l17 4-17 3z" fill="#ff9a3c"/><circle cy="-28" r="2.6" fill="#0c2f4d"/><circle cy="-16" r="2.6" fill="#0c2f4d"/></g>`;
const hat = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-23 2Q-16-34 14-37 33-36 36-14 26-22 21-15L23 2z" fill="#e5402c"/><path d="M4-36Q33-36 36-14 26-22 21-15L23 2H10Q16-20 4-36z" fill="#bd2c1b"/><rect x="-28" y="-4" width="56" height="13" rx="6.500" fill="#fff"/><circle cx="36" cy="-12" r="8" fill="#fff"/></g>`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function podium(people, names) {
  return steps(people).map(p => {
    const l = p.x - STEP / 2, h = GROUND - p.y + 14, r = Math.min(3, p.rank), size = Math.min(19, 178 / Math.max(6, p.name.length));
    return `<path d="M${l} ${p.y}h${STEP}v${h}h${-STEP}z" fill="${PLACE[r]}"/><path d="M${l + STEP - 16} ${p.y}h16v${h}h-16z" fill="#0c2f4d" opacity=".13"/><path d="M${l - 4} ${p.y + 9}v-8q0-7 7-7h${STEP - 6}q7 0 7 7v8q-9 9-19 1-10 9-21 0-11 10-23 1-11 8-22 0-12 9-24 0-10 7-18-2z" fill="#fff"/>`
      + (names && p.name ? `<text x="${p.x - 2}" y="${p.y + 36}" text-anchor="middle" font-family="Nunito,system-ui,sans-serif" font-weight="800" font-size="${size.toFixed(1)}" fill="#0c2f4d">${esc(p.name)}</text>` : '')
      + (r === 3 && p.name ? '' : `<text x="${p.x - 2}" y="${GROUND + 4}" text-anchor="middle" font-family="'Baloo 2',Nunito,system-ui,sans-serif" font-weight="800" font-size="${r === 3 ? 34 : 40}" fill="#0c2f4d">${p.rank}</text>`);
  }).join('');
}
// Behind the pieces, and in front of them.
export const back = (people, names = true) => `<ellipse cx="360" cy="330" rx="352" ry="46" fill="#9fd4e6" opacity=".5"/><path d="M36 284C36 338 170 366 360 366S684 338 684 284z" fill="#7fb2d2"/><path d="M470 360C600 350 684 326 684 284H520z" fill="#6499bd"/><ellipse cx="360" cy="284" rx="324" ry="52" fill="#f7fcff"/><path d="M80 300q140 44 330 24" stroke="#cfe5f1" stroke-width="7" fill="none" stroke-linecap="round"/>
  ${post(74)}${post(646)}${wire(74, 646, 92, 26, 15, 0)}${tree(134, 262, 1.05)}${tree(596, 256, .9)}${tree(96, 284, .62)}<ellipse cx="360" cy="282" rx="218" ry="17" fill="#c5deec"/>${podium(people, names)}`;
export const front = people => steps(people).map(p => hat(p.x + 1, p.y - SIZE + 25)).join('') + snowman(622, 322) + '<path d="M150 318q14-20 34-8 22-14 34 8z" fill="#fff"/><path d="M150 318q40 7 68 0-20-6-34-4-20-2-34 4z" fill="#d5e7f2"/>';
export const scene = people => `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${people.length ? 'The podium: ' + people.map(p => `${p.rank}. ${esc(p.name)}`).join(', ') : 'A snowy island with an empty podium'}">${back(people)}${pieces(people).map(p => `<image href="${p.url}" x="${p.x}" y="${p.y}" width="${p.size}" height="${p.size}"/>`).join('')}${front(people)}</svg>`;
