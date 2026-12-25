// Writes a film (src/film.js) as an animated GIF, in the browser (gifenc, MIT licence).
import { GIFEncoder, quantize } from 'gifenc';
import { CLASSES } from './review.js';

const STEP = 20, SETTLE_STEP = 40; // milliseconds between two pictures while a piece slides (browsers show nothing faster), and just after

// One palette for the whole GIF (so colours don't flicker). The most common colours, such as the squares, are kept
// exactly; the rest of the palette is shared out between the soft edges of pieces and text.
// The last colour number is kept free: it means "same as the picture before".
const SAME = 255;
function makePalette(pictures) {
  const count = new Map();
  for (const px of pictures) for (let i = 0; i < px.length; i++) count.set(px[i], (count.get(px[i]) || 0) + 1);
  const rgb = c => [c & 255, (c >> 8) & 255, (c >> 16) & 255];
  const keep = new Set();
  const common = [...count].sort((a, b) => b[1] - a[1]);
  if (common.length + keep.size > SAME) {
    for (const [c] of common.slice(0, 48)) keep.add(c);
    const rest = common.filter(([c]) => !keep.has(c));
    // Rare colours still count a little, and very common ones don't crowd out the others.
    const weight = n => Math.min(64, Math.ceil(Math.sqrt(n)));
    const px = new Uint32Array(rest.reduce((t, [, n]) => t + weight(n), 0));
    let k = 0; for (const [c, n] of rest) { px.fill(c, k, k + weight(n)); k += weight(n); }
    const soft = px.length ? quantize(new Uint8Array(px.buffer), SAME - keep.size) : [];
    return [...[...keep].map(rgb), ...soft.map(c => c.slice(0, 3))].slice(0, SAME);
  }
  for (const [c] of common) keep.add(c);
  return [...keep].map(rgb);
}
function colourMatcher(palette) {
  const known = new Map();
  return c => {
    let best = known.get(c);
    if (best !== undefined) return best;
    const r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
    let d = Infinity; best = 0;
    for (let i = 0; i < palette.length; i++) {
      const p = palette[i], e = 2 * (p[0] - r) ** 2 + 4 * (p[1] - g) ** 2 + 3 * (p[2] - b) ** 2;
      if (e < d) { d = e; best = i; }
    }
    known.set(c, best);
    return best;
  };
}
// Writes pictures one after another, storing only the part that changed since the one before.
function gifWriter(ctx, w, h, palette) {
  const gif = GIFEncoder(), match = colourMatcher(palette), shown = new Uint8Array(w * h).fill(SAME);
  const table = [...palette]; while (table.length < 256) table.push([0, 0, 0]);
  let first = true;
  return {
    add(delay, area = { x: 0, y: 0, w, h }) {
      const px = pixels(ctx, area.x, area.y, area.w, area.h), now = new Uint8Array(px.length);
      let x0 = area.w, x1 = -1, y0 = area.h, y1 = -1, lastC = -1, lastI = 0;
      for (let y = 0, i = 0; y < area.h; y++) for (let x = 0, j = (area.y + y) * w + area.x; x < area.w; x++, i++, j++) {
        if (px[i] !== lastC) { lastC = px[i]; lastI = match(lastC); }
        if (shown[j] === lastI) { now[i] = SAME; continue; }
        now[i] = shown[j] = lastI;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      if (x1 < 0) { x0 = x1 = y0 = y1 = 0; } // nothing changed: one see-through dot keeps the timing
      const cw = x1 - x0 + 1, ch = y1 - y0 + 1, cut = new Uint8Array(cw * ch);
      for (let y = 0; y < ch; y++) cut.set(now.subarray((y0 + y) * area.w + x0, (y0 + y) * area.w + x0 + cw), y * cw);
      const at = gif.bytesView().length;
      gif.writeFrame(cut, cw, ch, { palette: first ? table : undefined, delay, transparent: !first, transparentIndex: SAME, dispose: 1 });
      if (!first) {
        // gifenc always places pictures at the top left, so write the real position: it follows the 8-byte
        // timing block and the 1-byte picture marker.
        const v = gif.bytesView(), X = area.x + x0, Y = area.y + y0;
        v[at + 9] = X & 255; v[at + 10] = X >> 8; v[at + 11] = Y & 255; v[at + 12] = Y >> 8;
      }
      first = false;
    },
    finish() { gif.finish(); return gif.bytes(); },
  };
}
const pixels = (ctx, x, y, w, h) => new Uint32Array(ctx.getImageData(x, y, w, h).data.buffer);


// progress(0–1) is told how far it is; stopped() can end the work early.
export async function filmToGif(film, width, { progress = () => {}, stopped = () => false } = {}) {
  const { shape, frames, duration } = film, k = width / shape.w, w = width, h = Math.round(shape.h * k);
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  // Colours come from pictures spread over the game, plus the first one with each move label, a check and the result.
  const picks = new Set([0, 0.25, 0.5, 0.75, 1].map(t => Math.round(t * (frames.length - 1))));
  for (const test of [f => f.check !== null, ...Object.keys(CLASSES).map(c => f => f.flag === c)]) { const i = frames.findIndex(test); if (i >= 0) picks.add(i); }
  const times = [...picks].map(i => frames[i].start + frames[i].slide + frames[i].settle);
  if (frames[frames.length - 1].end) times.push(duration - 1);
  const palette = makePalette(times.map(t => { film.draw(ctx, t); return pixels(ctx, 0, 0, w, h); }));
  const out = gifWriter(ctx, w, h, palette), moments = film.moments(STEP, SETTLE_STEP);
  let rested = performance.now(), written = 0;
  for (let i = 0; i < moments.length; i++) {
    const { t, area } = moments[i];
    film.draw(ctx, t, area);
    // GIFs count time in hundredths of a second: round the end of each picture, so that the error doesn't add up.
    const until = Math.round((i + 1 < moments.length ? moments[i + 1].t : duration) / 10), from = written; written = until;
    let part;
    if (area) {
      const x = Math.max(0, Math.floor(area.x * k)), y = Math.max(0, Math.floor(area.y * k));
      part = { x, y, w: Math.min(w, Math.ceil((area.x + area.w) * k) + 1) - x, h: Math.min(h, Math.ceil((area.y + area.h) * k) + 1) - y };
    }
    out.add((until - from) * 10, part);
    if (performance.now() - rested > 60) { progress(i / moments.length); await new Promise(r => setTimeout(r)); rested = performance.now(); if (stopped()) return null; }
  }
  return new Blob([out.finish()], { type: 'image/gif' });
}
