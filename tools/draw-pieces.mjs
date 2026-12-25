// Draws CheckBlitz's own piece sets (Brass, Pirates, Reef and Origami) into src/pieces/. Everything is drawn here, nothing is copied.
// Change a drawing below, then: cd tools && npm run pieces && npm run build
// In Pirates, Reef and Origami a piece is a list of shapes in a 72 x 72 box. All shapes first get a thick ink edge together, so the piece has one clear
// outline at phone size, and are then filled in order. `line` shapes are details on top and get no edge.
import { mkdirSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';

const fill = (d, color) => ({ d, color });
const line = (d, color, width = 2.4) => ({ d, color, width });
const dot = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

const SETS = {
  pirates: {
    colors: {
      w: { ink: '#2b1a10', main: '#fff4da', shade: '#efcf98', cloth: '#f0492f', gold: '#ffc93c', mark: '#2b1a10' },
      b: { ink: '#0a1020', main: '#34446f', shade: '#222e52', cloth: '#16203d', gold: '#f2b632', mark: '#eef4ff', rim: '#b9c9ea' },
    },
    draw: c => {
      const foot = [fill('M17 64v-3c0-4 3-7 7-7h24c4 0 7 3 7 7v3z', c.shade)];
      return {
        // A sailor with a knotted headscarf.
        P: [fill('M30 40c0 8-7 10-8 16h28c-1-6-8-8-8-16z', c.main), ...foot, fill('M46 26l10-5-2 7 4 5-12-2z', c.gold), fill(dot(36, 32, 11.5), c.main),
          fill('M24.500 31c-1-15 24-15 23 0-7-4-16-4-23 0z', c.gold), line('M31.500 35.500v.1M40.500 35.500v.1', c.mark, 3.4)],
        // A horse with an eye patch and an earring.
        N: [fill('M23 56c-1-11 9-13 10-20-5 0-8 5-13 6-5 0-8-4-6-8l9-13c1-4 4-7 8-8l2-8 6 7c13 3 18 18 15 44z', c.main), ...foot,
          fill('M33 5l6 7c13 3 18 18 15 44h-7c3-17 1-29-12-36z', c.gold),
          line('M20.500 28 41 17', c.mark, 2.6), fill(dot(29, 24, 4.6), c.mark), line('M18.500 36.500v.1', c.mark, 3)],
        // A pointed hat with a cutlass for the bishop's cut.
        B: [fill('M29 40c0 7-4 10-6 16h26c-2-6-6-9-6-16z', c.shade), ...foot, fill('M36 14c-10 7-15 16-12 27h24c3-11-2-20-12-27z', c.main), fill(dot(36, 10, 4.6), c.gold),
          fill('M23 38h26v6H23z', c.gold), line('M31 33 43 21', c.mark, 4), line('M29 28l7 7', c.mark, 2.6)],
        // A fort with a cannon looking out.
        R: [fill('M22 29h28l2 27H20z', c.main), ...foot, fill('M16 11h10v6h5v-6h10v6h5v-6h10v14l-5 6H21l-5-6z', c.main), fill('M20 29h32l-1 4H21z', c.gold),
          fill(dot(36, 43, 7.5), c.gold), fill(dot(36, 43, 4.4), c.ink)],
        // A wide crown with five coins on its points.
        Q: [fill('M20 42c0 6-1 9-3 14h38c-2-5-3-8-3-14z', c.shade), ...foot, fill('M17 44 9 21l12 10 3-17 12 15 12-15 3 17 12-10-8 23z', c.main),
          fill('M17 40h38v6H17z', c.gold), ...[[9, 18], [23.500, 11], [48.500, 11], [63, 18]].map(p => fill(dot(...p, 4.4), c.gold)), fill(dot(36, 24, 4.4), c.gold), fill('M36 48l4 4-4 4-4-4z', c.cloth === '#16203d' ? c.gold : c.cloth)],
        // The captain: a big hat with a cross on top, a skull on it, and a beard.
        K: [fill('M24 34h24l5 22H19z', c.main), ...foot, fill('M33 2h6v5h5v6h-5v6h-6v-6h-5V7h5z', c.gold), fill('M25 33h22c1 11-4 18-11 22-7-4-12-11-11-22z', c.shade),
          fill('M4 21c5 4 10 2 14-2 5-5 11-7 18-7s13 2 18 7c4 4 9 6 14 2 0 11-13 16-32 16S4 32 4 21z', c.cloth), line('M6 26c5 6 16 8.500 30 8.500S61 32 66 26', c.gold, 2.6),
          fill(dot(36, 21.500, 5.6) + 'M33 24h6v6h-6z', c.white), line('M33.700 22v.1M38.300 22v.1', c.cloth, 2.8), line('M31 42v.1M41 42v.1', c.mark, 3.4)],
      };
    },
  },

  reef: {
    colors: {
      w: { ink: '#1c3b4a', main: '#fffaf0', shade: '#ffd9c2', pop: '#ff7d5e', pearl: '#ffffff', mark: '#d9593c', eye: '#1c3b4a' },
      b: { ink: '#0b1524', main: '#225266', shade: '#173a4c', pop: '#0f2836', pearl: '#7fe0d6', mark: '#7fe0d6', eye: '#eafffb', rim: '#b5e6e4' },
    },
    draw: c => {
      const foot = [fill('M16 64c0-6 5-9 10-8 3-3 17-3 20 0 5-1 10 2 10 8z', c.shade)];
      return {
        // A scallop shell.
        P: [fill('M29 50h14l4 8H25z', c.shade), ...foot, fill('M36 54 21 41c-3-9 5-18 15-18s18 9 15 18z', c.main), line('M36 50V30M31.500 47 26 34M40.500 47 46 34', c.mark, 2.6)],
        // A seahorse.
        N: [fill('M50 20l7 1-3 6 5 4-5 5 3 6-6 3-6-22z', c.pop), fill('M26 13l3-9 6 5 6-5 2 8z', c.pop),
          fill('M12 26c0-3 2-4 5-4l7-2c2-7 8-10 14-9 10 1 15 10 13 21-1 7-3 10-3 15 0 10-7 17-17 17-8 0-13-5-13-11 0-5 4-9 9-9 4 0 7 3 7 6 0 3-2 5-4 5 0-2-1-3-3-3s-3 1-3 3c0 3 3 4 6 4 5 0 8-4 7-10-1-7-9-10-8-20-2 1-5 1-7 0H17c-3 0-5-1-5-3z', c.main),
          line('M37 32c3 1 6 1 8-1M37 38c3 1 5 1 7 0M39 44c3 1 5 0 7-1', c.mark, 2.4), fill(dot(32, 20, 3.2), c.eye)],
        // A pointed sea snail shell, wound with slanting bands.
        B: [fill('M27 48h18l4 10H23z', c.shade), ...foot, fill('M36 7c-7 11-15 24-13 36 1 6 6 9 13 9s12-3 13-9c2-12-6-25-13-36z', c.main), line('M30 24l12-6M26 35l20-10M25 46l23-12', c.mark, 3.6)],
        // A sandcastle.
        R: [fill('M21 28h30l4 30H17z', c.main), ...foot, fill('M17 12h9v6h5v-6h10v6h5v-6h9v16l-3 4H20l-3-4z', c.main), line('M22 33h28', c.mark, 3), fill('M30 58V48c0-8 12-8 12 0v10z', c.mark)],
        // A coral crown with a pearl on every branch.
        Q: [fill('M20 44h32l4 14H16z', c.shade), ...foot, fill('M18 47C16 38 11 33 9 23l6-1c1 5 4 8 7 10 0-6-1-11-1-17h6c0 6 2 11 5 14l1-15h6l1 15c3-3 5-8 5-14h6c0 6-1 11-1 17 3-2 6-5 7-10l6 1c-2 10-7 15-9 24z', c.main),
          line('M20 43h32', c.mark, 3.4), ...[[11, 19], [23.500, 12], [36, 9], [48.500, 12], [61, 19]].map(p => fill(dot(...p, 4.4), c.pearl))],
        // A round, closed crown with a big starfish on top.
        K: [fill('M21 46h30l4 12H17z', c.shade), ...foot, fill('M19 49C10 39 11 27 23 26c6 0 10 3 13 7 3-4 7-7 13-7 12 1 13 13 4 23z', c.main), line('M21 45h30', c.mark, 3.4), line('M36 35v8M26 34v5M46 34v5', c.mark, 2.6),
          fill('M36 2l3.800 7.600 8.400 1.200-6 5.900 1.400 8.300-7.600-4-7.600 4 1.400-8.300-6-5.900 8.400-1.200z', c.star), line('M36 13.500v.1', c.ink, 3)],
      };
    },
  },

  origami: {
    colors: {
      w: { ink: '#3a2f55', light: '#ffffff', main: '#f4ecff', mid: '#dccbf5', dark: '#bda4e4' },
      b: { ink: '#140d26', light: '#8465c4', main: '#5b3f97', mid: '#452d78', dark: '#301d59', rim: '#d5c4f5' },
    },
    // Folded paper: every piece is made of flat triangles, light on the left and dark on the right.
    draw: c => {
      const foot = [fill('M16 64l5-9h15v9z', c.main), fill('M56 64l-5-9H36v9z', c.dark)];
      return {
        P: [fill('M36 38 24 56h12z', c.main), fill('M36 38l12 18H36z', c.dark), ...foot, fill('M36 24h-8l-6 10 7 9h7z', c.light), fill('M36 24h8l6 10-7 9h-7z', c.mid)],
        N: [fill('M34 32 22 56h15z', c.mid), fill('M34 32 37 56h16l2-26z', c.dark), ...foot, fill('M30 14 11 34l6 9 18-9z', c.light), fill('M30 14l5 20 20-4-14-18z', c.main), fill('M30 14l4-10 7 8z', c.mid), fill('M41 12l14 18-1 26-14-24z', c.mid), line('M27 25.500l3.500-1', c.ink, 3.2)],
        B: [fill('M36 36 23 56h13z', c.main), fill('M36 36l13 20H36z', c.dark), ...foot, fill('M36 9 22 33l5 11h9z', c.light), fill('M36 9l14 24-5 11h-9z', c.mid), fill('M36 2l-5 6 5 6 5-6z', c.main), fill('M23 43h13v6H20z', c.main), fill('M49 43H36v6h16z', c.dark), line('M34 33l9-11', c.ink, 4.6)],
        R: [fill('M22 28h14v28H20z', c.light), fill('M50 28H36v28h16z', c.mid), ...foot, fill('M15 10h11v7h5v-7h5v19H21l-6-7z', c.main), fill('M57 10H46v7h-5v-7h-5v19h15l6-7z', c.dark)],
        Q: [fill('M20 42h16v14H16z', c.mid), fill('M52 42H36v14h20z', c.dark), ...foot, fill('M18 45 7 15l15 14z', c.light), fill('M22 29 22 8l14 21v16H18z', c.main), fill('M50 29V8L36 29v16h18z', c.mid), fill('M54 45 65 15 50 29z', c.dark), fill('M36 29l-7 9 7 7 7-7z', c.light)],
        K: [fill('M22 44h14v12H18z', c.mid), fill('M50 44H36v12h18z', c.dark), ...foot, fill('M36 2h-4v6h-6v7h6v10h4z', c.light), fill('M36 2h4v6h6v7h-6v10h-4z', c.mid), fill('M36 48H20L11 33l11-10 14 9z', c.main), fill('M36 48h16l9-15-11-10-14 9z', c.dark), fill('M11 33l11-10 3 14z', c.light), fill('M61 33 50 23l-3 14z', c.mid)],
      };
    },
  },
};
SETS.pirates.colors.w.white = '#ffffff'; SETS.pirates.colors.b.white = '#eef4ff';
SETS.reef.colors.w.star = '#ffb52e'; SETS.reef.colors.b.star = '#7fe0d6';

// The dark pieces also get a thin pale rim, so they stand out on dark squares.
function svg(shapes, { ink, rim }) {
  const body = shapes.filter(s => !s.width).map(s => s.d).join('');
  const edge = (color, width) => `<path d="${body}" fill="${color}" stroke="${color}" stroke-width="${width}" stroke-linejoin="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="-2 -2 76 76">${rim ? edge(rim, 7) : ''}${edge(ink, 4.6)}` + shapes.map(s => s.width
    ? `<path d="${s.d}" fill="none" stroke="${s.color}" stroke-width="${s.width}" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<path d="${s.d}" fill="${s.color}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`).join('') + '</svg>\n';
}

// Brass: straight, stepped pieces, each side in one colour with bands of brass. Light on the left half, darker on the right.
// body: the outline; brass: the inlay on it; cut: lines carved in it.
// The same way round as the other shapes, or places where two overlap would be left empty.
const ball = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0z`;
const bar = (x, y, h) => `M${x} ${y}h${72 - 2 * x}v${h}h${2 * x - 72}z`;
const FOOT = bar(14, 60, 6) + bar(18, 54.5, 6);
const BRASS = {
  P: { body: [ball(36, 25.5, 9.5), bar(25.5, 34.5, 4.5), 'M30.500 38h11l5.500 17H25z', FOOT], brass: [bar(25.5, 35, 3.2), bar(18, 57, 2.4)], cut: ['M36 42v10'] },
  R: { body: ['M16 9h9.500v6.500h5.500V9h10v6.500h5.500V9H56v15l-5 5H21l-5-5z', 'M22.500 28h27l2 27h-31z', FOOT], brass: [bar(21.5, 27, 3.2), bar(18, 57, 2.4)], cut: ['M29.500 34v17', 'M36 34v17', 'M42.500 34v17'] },
  B: { body: ['M36 4l4.500 6-4.500 6-4.500-6z', 'M36 13C44 20 49 27 49 34c0 3-1 5.500-3 8H26c-2-2.500-3-5-3-8 0-7 5-14 13-21z', bar(25, 41, 4.5), 'M30 45h12l5.500 10h-23z', FOOT], brass: ['M36 4l4.500 6-4.500 6-4.500-6z', bar(25, 41.4, 3.2), bar(18, 57, 2.4)], cut: ['M35.500 32 44 21.500'], w: 3.2 },
  Q: { body: ['M22 41 9 17l12.500 9.500L24 9.500l8 14L36 7l4 16.500 8-14 2.500 17L63 17 50 41z', bar(20.5, 40, 5), 'M26 44h20l4.500 11h-29z', FOOT, ball(9, 16, 3.4), ball(23.6, 9, 3.4), ball(36, 6.4, 3.4), ball(48.4, 9, 3.4), ball(63, 16, 3.4)], brass: [ball(9, 16, 3.4), ball(23.6, 9, 3.4), ball(36, 6.4, 3.4), ball(48.4, 9, 3.4), ball(63, 16, 3.4), bar(20.5, 41, 3.2), bar(18, 57, 2.4)], cut: ['M36 37V25', 'M30 37l-4-11', 'M42 37l4-11', 'M25 36l-6-8', 'M47 36l6-8'] },
  K: { body: ['M33.500 2h5v4.500H43v5h-4.500V19h-5v-7.500H29v-5h4.500z', 'M30 17.500h12V23h6.500v5.500H55V41H17V28.500h6.500V23H30z', bar(20.5, 40, 5), 'M26 44h20l4.500 11h-29z', FOOT], brass: ['M33.500 2h5v4.500H43v5h-4.500V18h-5v-6.500H29v-5h4.500z', bar(20.5, 41, 3.2), bar(18, 57, 2.4)], cut: ['M36 23v14', 'M29.700 28.500V37', 'M42.300 28.500V37', 'M23.500 33v4', 'M48.500 33v4'] },
  N: { body: ['M32 6l5 7c11 2 17.500 11 17.500 24 0 7-1.500 12-3 18h-31c0-8 3.500-12 8.500-16 2.500-2 3.500-4 3.500-6.500L20.500 38 13 32.500 22 19l8-5.500z', FOOT], brass: [bar(18, 57, 2.4), 'M39.500 13.600c10 2.700 15 11 15 23.400 0 7-1.500 12-3 18h-3.600c1.500-6 2.800-11 2.800-18 0-10-3.500-17-11.200-20z'], cut: ['M44 28c1.200 3 1.700 6 1.600 10', 'M38.500 25c1.500 4 1.900 8 1.300 13', 'M18.500 32.800l3-2'], eye: 'M26 22.500l6-2-1.200 4.200z' },
};
const BRASS_COLORS = { w: { ink: '#3a1a22', main: '#fbf3e2', shade: '#e3d0b0', brass: '#c08a35', cut: '#8b6b4d' }, b: { ink: '#14090d', main: '#5a2230', shade: '#3b141f', brass: '#e2b05c', cut: '#1f0a10', rim: '#e9cfa3' } };
function brass(side, role) {
  const c = BRASS_COLORS[side], s = BRASS[role], d = s.body.join(' ');
  const edge = (col, w) => `<path d="${d}" fill="${col}" stroke="${col}" stroke-width="${w}" stroke-linejoin="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72"><clipPath id="a"><path d="${d}"/></clipPath>${c.rim ? edge(c.rim, 5) : ''}${edge(c.ink, 3)}<path d="${d}" fill="${c.main}"/><path d="M36 0h36v72H36z" clip-path="url(#a)" fill="${c.shade}"/>`
    + s.cut.map(l => `<path d="${l}" fill="none" stroke="${c.cut}" stroke-width="${s.w || 1.8}"/>`).join('') + `<path d="${s.brass.join('')}" fill="${c.brass}"/>` + (s.eye ? `<path d="${s.eye}" fill="${side === 'w' ? c.ink : c.brass}"/>` : '') + '</svg>\n';
}

const folder = set => { const dir = fileURLToPath(new URL(`../src/pieces/${set}/`, import.meta.url)); mkdirSync(dir, { recursive: true }); return dir; };
for (const [set, { colors, draw }] of Object.entries(SETS)) {
  const dir = folder(set);
  for (const [side, c] of Object.entries(colors)) for (const [role, shapes] of Object.entries(draw(c))) writeFileSync(`${dir}${side}${role}.svg`, svg(shapes, c));
}
for (const side of 'wb') for (const role in BRASS) writeFileSync(`${folder('brass')}${side}${role}.svg`, brass(side, role));
