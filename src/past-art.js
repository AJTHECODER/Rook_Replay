// The pictures of your past selves (/legends/you): the rook of CheckBlitz on a photograph that is older, paler and smaller the further back it is.
const ROOK = '<path d="M9 39h27v-3H9zM12 36v-4h21v4zM11 14V9h4v2h5V9h5v2h5V9h4v5" stroke-linecap="butt"/><path d="M34 14l-3 3H14l-3-3"/><path d="M31 17v12.500H14V17" stroke-linecap="butt" stroke-linejoin="miter"/><path d="M31 29.500l1.500 2.500h-20l1.500-2.500"/><path d="M11 14h23" fill="none" stroke-linejoin="miter"/>';
// paper, wall, floor, rook, ink, tilt, size
const LOOK = {
  start: ['#e6d3b0', '#c7a97c', '#ad8c60', '#ead9b9', '#5b4128', -5, 2.2],
  half: ['#efe2ca', '#b08a72', '#8d6653', '#f3e6d0', '#40281f', 3, 2.65],
  now: ['#fbf3e6', '#7c2440', '#571a2f', '#ffffff', '#1d0e15', 0, 3.1],
};
export function pastPicture(who, px) {
  const [paper, wall, floor, rook, ink, tilt, k] = LOOK[who], size = px ? ` width="${px}" height="${px}"` : '';
  return `<svg class="ps-pic" viewBox="0 0 200 200"${size} aria-hidden="true"><g transform="rotate(${tilt} 100 100)"><rect x="20" y="10" width="160" height="180" rx="4" fill="${paper}"/><path d="M32 22h136v134H32z" fill="${wall}"/><path d="M32 128h136v28H32z" fill="${floor}"/>` +
    `<g transform="translate(${100 - 22.5 * k} ${148 - 39 * k}) scale(${k})" fill="${rook}" stroke="${ink}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ROOK}</g></g></svg>`;
}
