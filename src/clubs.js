// Club badges: a shield in one of eight colours with a picture on it. Players pick from these, so there is nothing to
// upload and nothing rude to look at. A club is a room that lasts: see "rooms" in src/worker.js.
export const COLOURS = { sea: ['#1a8fae', '#0f6a85'], coral: ['#ff6b4a', '#c9452a'], sun: ['#ffc93c', '#d99a12'], palm: ['#2f9e63', '#1c7446'], violet: ['#8a5cf0', '#6438c4'], navy: ['#1d4e78', '#0f3352'], pink: ['#f078a8', '#c94c80'], sand: ['#c98a4b', '#9c6530'] };
// Each is drawn in a 40 x 40 box, white with a dark outline.
const PICTURES = {
  knight: '<path d="M11 34h20c0-13-2-21-11-26l-2-4-3 5c-4 3-6 7-8 12l3 4c4 0 6-2 8-3 1 4-6 6-7 12z"/><circle cx="17" cy="14" r="1.3" class="k"/>',
  rook: '<path d="M10 34v-5l4-3V16l-4-4V5h5v3h3V5h4v3h3V5h5v7l-4 4v10l4 3v5z"/>',
  queen: '<path d="M11 34v-4l2-3L6 12l7 6 2-11 5 10 5-10 2 11 7-6-7 15 2 3v4z"/><circle cx="6" cy="10" r="2.3"/><circle cx="15" cy="5.500" r="2.300"/><circle cx="25" cy="5.500" r="2.300"/><circle cx="34" cy="10" r="2.3"/>',
  pawn: '<path d="M10 34v-4c4-2 6-6 6-10h-3v-3h3.500a6.500 6.500 0 1 1 7 0H27v3h-3c0 4 2 8 6 10v4z"/>',
  star: '<path d="M20 4l5 10.500 11.500 1.500-8.500 8 2.200 11.500L20 30l-10.200 5.500L12 24l-8.500-8L15 14.500z"/>',
  bolt: '<path d="M23 3L8 22h9l-3 15 17-21h-9z"/>',
  anchor: '<path d="M17.500 12.500a5 5 0 1 1 5 0V15H28v4h-5.500v12c4-1 7-3.500 8-7l-3 1 5.500-6 3 8-2.500-1c-2 7-7 10-13.500 11-6.500-1-11.500-4-13.500-11L4 27l3-8 5.500 6-3-1c1 3.500 4 6 8 7V19H12v-4h5.500z"/><circle cx="20" cy="8" r="1.800" class="k"/>',
  fish: '<path d="M3 20c6-10 18-11 25-3l8-7c-2 7-2 13 0 20l-8-7C21 31 9 30 3 20z"/><circle cx="11" cy="18" r="1.700" class="k"/>',
  flame: '<path d="M20 3c2 7 11 11 11 21a11 11 0 0 1-22 0c0-5 3-8 5-11 0 4 1 6 3 7 1-6 0-11 3-17z"/>',
  crab: '<path d="M8 16c-5-1-6-7-2-11l1 5 5-3c1 4 0 7-2 9 6-3 14-3 20 0-2-2-3-5-2-9l5 3 1-5c4 4 3 10-2 11 3 4 2 9-1 11l3 4-5-1c-5 3-13 3-18 0l-5 1 3-4c-3-2-4-7-1-11z"/><circle cx="16" cy="19" r="1.600" class="k"/><circle cx="24" cy="19" r="1.600" class="k"/>',
};
export const ICONS = Object.keys(PICTURES);
export function badge(b, size = 48) {
  const [fill, edge] = COLOURS[b && b.colour] || COLOURS.sea, pic = PICTURES[b && b.icon] || PICTURES.knight;
  return `<svg class="club-badge" width="${size}" height="${Math.round(size * 1.16)}" viewBox="0 0 50 58" aria-hidden="true"><path d="M25 2c7 4 14 5 22 5v22c0 14-9 22-22 27C12 51 3 43 3 29V7c8 0 15-1 22-5z" fill="${fill}" stroke="${edge}" stroke-width="3" stroke-linejoin="round"/><path d="M25 5v48C13 48 5 41 5 29V9c7 0 14-1 20-4z" fill="#fff" opacity=".16"/><g transform="translate(7.800 9) scale(.86)" fill="#fff" stroke="#123a5c" stroke-width="2" stroke-linejoin="round">${pic.replace(/class="k"/g, 'fill="#123a5c" stroke="none"')}</g></svg>`;
}
