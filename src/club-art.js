// What the Evening club drawings share (story mode, the coaches, the stickers): colours that run like light on turned
// wood, and shapes that are the same on both sides, as if made on a lathe. The light comes from the left.
let made = 0;
// The colours of one drawing. Every name is new, so two drawings on a page never borrow each other's colours.
// A stop is [place from 0 to 1, colour, how solid].
export function paints() {
  const defs = [];
  const add = (tag, where, stops) => {
    const id = 'art' + (++made);
    defs.push(`<${tag} id="${id}" ${where}>${stops.map(([at, color, solid = 1]) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${solid}"/>`).join('')}</${tag}>`);
    return `url(#${id})`;
  };
  return {
    across: (...stops) => add('linearGradient', '', stops),
    down: (...stops) => add('linearGradient', 'x2="0" y2="1"', stops),
    glow: (color, solid = .8) => add('radialGradient', '', [[0, color, solid], [.35, color, solid * .45], [1, color, 0]]),
    clip: d => { const id = 'art' + (++made); defs.push(`<clipPath id="${id}"><path d="${d}"/></clipPath>`); return `url(#${id})`; },
    // Puts the colours in front of the finished drawing that uses them.
    with: drawing => `<defs>${defs.join('')}</defs>${drawing}`,
  };
}
// Turned wood or stone: hi is where the light falls, lo and deep the side away from it.
export const turnedPaint = (P, { hi, mid, lo, deep }) => P.across([0, lo], [.12, mid], [.3, hi], [.5, mid], [.8, lo], [1, deep]);
// A shape that is the same on both sides of cx. half: its right side from top to bottom, as [how far out, y] for a straight
// line or [out, y, out, y, out, y] for a curve.
export function turned(cx, half) {
  const end = p => p.slice(-2), xy = (r, y, s) => `${cx + s * r} ${y}`;
  let d = `M${xy(...half[0], 1)}`;
  for (const p of half.slice(1)) d += p.length === 2 ? `L${xy(...p, 1)}` : `C${xy(p[0], p[1], 1)} ${xy(p[2], p[3], 1)} ${xy(p[4], p[5], 1)}`;
  d += `L${xy(...end(half[half.length - 1]), -1)}`;
  for (let i = half.length - 1; i > 0; i--) {
    const p = half[i], to = end(half[i - 1]);
    d += p.length === 2 ? `L${xy(...to, -1)}` : `C${xy(p[2], p[3], -1)} ${xy(p[0], p[1], -1)} ${xy(...to, -1)}`;
  }
  return d + 'z';
}
export const shape = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
export const stroke = (d, color, width, more = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
