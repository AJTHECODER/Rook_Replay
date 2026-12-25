// The six bosses of story mode (/story), each a carved chess piece that turned pirate. All of it is drawn here, no picture
// files. Every drawing stands on the bottom of a 200 x 220 box.
import { paints, shape, stroke, turned, turnedPaint } from './club-art.js';

const BRASS = { hi: '#f6d793', mid: '#d09a48', lo: '#8f5f28', deep: '#5f3c1a' };
const slit = (x, y, w, tilt, color) => `<g transform="translate(${x} ${y}) rotate(${tilt})">${shape(`M${-w} 0Q0 ${-w * .62} ${w} 0 0 ${w * .5} ${-w} 0z`, color)}</g>`;
// The foot and stem that every piece but the rook and the knight stands on. neck: how wide the stem is, and at which y it ends.
const stand = (paint, band, [r, y]) => shape(turned(100, [[r, y], [r + 3, y + 34, r + 8, 158, 38, 178]]), paint)
  + shape(turned(100, [[40, 175], [46, 175, 46, 184, 41, 185], [46, 192, 56, 192, 59, 199], [59, 213], [57, 215]]), paint)
  + shape(turned(100, [[43, 176.5], [45, 179, 45, 182, 42, 184]]), band) + stroke('M44 201H156', '#000', 2, 'opacity=".28"') + stroke('M46 199H112', '#fff', 1.4, 'opacity=".28"');
const ring = (paint, r, y, h) => shape(turned(100, [[r * .72, y], [r * 1.12, y + h * .25, r * 1.12, y + h * .75, r * .72, y + h]]), paint);
const under = (r, y) => `<ellipse cx="100" cy="${y}" rx="${r}" ry="3.4" fill="#000" opacity=".32"/>`;
const flame = (x, y, k, tilt, paint) => `<g transform="translate(${x} ${y}) rotate(${tilt}) scale(${k})">${shape('M0 0C-12-3-15-15-8-26-7-20-4-18-3-22-5-33 1-41 6-50 6-39 17-29 14-13 13-5 8 0 0 0z', paint)}${shape('M1-2C-5-5-6-12-1-18 0-13 3-14 4-20 9-12 8-4 1-2z', '#ffe9b0')}</g>`;

const DRAW = {
  // One-Eyed Pip: rosewood, a tied headscarf, an eye patch, and the cutlass beside him.
  pawn: P => {
    const wood = turnedPaint(P, { hi: '#d98a62', mid: '#a9553c', lo: '#6d2c26', deep: '#44181a' }), brass = turnedPaint(P, BRASS);
    const ball = P.across([0, '#8a4030'], [.3, '#e09a72'], [.55, '#b05a40'], [1, '#4c1c1c']), cloth = P.across([0, '#8f1f2c'], [.3, '#cf3d40'], [.6, '#a02531'], [1, '#5c1220']), steel = P.across([0, '#8b97a3'], [.5, '#eef2f4'], [.52, '#a9b4bd'], [1, '#6d7883']);
    return `<g transform="translate(168 216) rotate(11)">${shape('M0 0C-13-28-14-62-6-92H6C2-62 2-30 0 0z', steel)}${stroke('M2-94V-116', '#5a2a20', 8)}${stroke('M-1-100H5M-1-107H5', '#d09a48', 1.6)}${shape('M-14-96H16V-89H-14z', brass)}${stroke('M14-93C22-104 16-116 4-119', '#d09a48', 3.4)}<circle cx="2" cy="-120" r="5" fill="#d09a48"/></g>`
      + stand(wood, brass, [16, 108]) + under(22, 116) + shape(turned(100, [[20, 98], [42, 102, 42, 110, 18, 116]]), wood) + ring(brass, 24, 96, 6)
      + `<circle cx="100" cy="64" r="39" fill="${ball}"/>`
      + shape('M137 50C152 44 160 50 170 44 169 56 158 62 143 60 156 66 161 74 160 86 147 80 140 70 134 60z', cloth) + shape('M61 60C56 8 144 8 139 60 116 45 84 45 61 60z', cloth) + stroke('M61 59C84 44 116 44 139 59', '#f0c9a0', 2.2, 'opacity=".75"')
      + stroke('M74 36C84 28 96 25 108 25M120 30C127 34 131 40 133 47', '#000', 2, 'opacity=".22"')
      + stroke('M62 57 136 82', '#1d0d10', 3) + shape('M70 61 97 70C97 83 90 90 82 88 73 86 68 75 70 61z', '#1d0d10') + stroke('M75 66 92 72', '#fff', 1.4, 'opacity=".25"')
      + slit(116, 72, 10, 8, '#f8ecd6') + '<circle cx="115" cy="72.500" r="3.200" fill="#1d0d10"/>' + stroke('M103 64 129 68', '#4c1c1c', 3.4);
  },
  // Captain Gallop: a black horse in a captain's hat, with a red and brass collar.
  knight: P => {
    const coat = P.across([0, '#8a6f68'], [.3, '#5c4344'], [.65, '#332329'], [1, '#170e13']), dark = turnedPaint(P, { hi: '#6f5553', mid: '#46323a', lo: '#291a21', deep: '#150b10' }), brass = turnedPaint(P, BRASS);
    const red = turnedPaint(P, { hi: '#cf4a48', mid: '#a02833', lo: '#661423', deep: '#3f0b17' }), hat = P.across([0, '#4a6288'], [.4, '#2c4066'], [1, '#141f38']);
    return shape('M126 40C162 46 182 82 180 124 179 146 170 162 162 180H134C150 150 154 92 126 40z', '#120a0f') + [0, 1, 2, 3, 4].map(i => stroke(`M${140 + i * 7} ${58 + i * 21}C${156 + i * 5} ${62 + i * 21} ${166 + i * 3} ${72 + i * 21} ${170 + i * 1.5} ${84 + i * 20}`, '#7a5f5e', 2, 'opacity=".55"')).join('')
      + shape('M106 40C130 40 158 74 156 122 155 146 150 164 146 180H56C56 158 72 146 86 132 95 123 100 114 98 106 89 112 79 113 71 120 64 129 55 130 49 124 40 122 35 112 40 103 46 91 53 83 58 71 63 54 82 42 106 40z', coat)
      + stroke('M98 106C104 101 112 97 115 88M50 109C54 106 58 106 61 108M47 123C54 121 60 117 66 114', '#150b10', 2.4, 'opacity=".8"') + stroke('M62 74C68 60 80 52 92 49M58 84 50 97', '#c9aca0', 2, 'opacity=".5"')
      + slit(80, 77, 8, -14, '#f8ecd6') + '<circle cx="79" cy="77" r="3" fill="#150b10"/>' + stroke('M69 72C76 66 84 66 90 70', '#150b10', 3)
      + shape('M58 152C84 166 122 168 152 154L149 181H54z', red) + stroke('M59 154C84 168 122 170 151 156', '#e2b05c', 3) + [72, 92, 112, 132].map((x, i) => `<circle cx="${x}" cy="${[171, 174, 174, 171][i]}" r="3.200" fill="#e2b05c"/>`).join('')
      + shape(turned(100, [[48, 179], [53, 181, 53, 186, 49, 188], [54, 193, 60, 193, 62, 199], [62, 213], [60, 215]]), dark) + shape(turned(100, [[50, 180], [52, 182, 52, 185, 50, 187]]), brass) + stroke('M42 201H158', '#000', 2, 'opacity=".3"')
      + stroke('M124 10C140-8 166-6 178 14 164 6 146 10 132 24', '#f3e7da', 8) + stroke('M130 14C146 2 162 2 172 9', '#b9a294', 1.8)
      + shape('M46 58C54 32 74 6 102 6 134 6 144 30 168 38 150 56 124 48 100 50 78 52 62 56 46 58z', hat) + stroke('M48 56C64 52 80 48 100 46 124 44 146 50 164 39', '#e2b05c', 3.4) + stroke('M60 38C70 22 84 11 102 10', '#8fa5c8', 1.8, 'opacity=".6"')
      + `<circle cx="96" cy="29" r="8" fill="${brass}"/><circle cx="96" cy="29" r="3.600" fill="#a02833"/>`;
  },
  // Bishop Murk: a hood with nobody to be seen in it, and a lantern on a crook, in the fog.
  bishop: P => {
    const cloak = P.across([0, '#6f6288'], [.28, '#8c7fa6'], [.5, '#574a70'], [.8, '#33294a'], [1, '#1d1630']), hood = P.across([0, '#776a92'], [.3, '#a094b8'], [.55, '#5c4f78'], [1, '#241b38']), brass = turnedPaint(P, BRASS), glow = P.glow('#d8f0a0', .85), light = P.down([0, '#fbffe0'], [1, '#b9d977']), fog = P.glow('#dfe7e4', 1);
    return stroke('M170 214V38C170 12 140 14 142 34', '#2a1a16', 7) + stroke('M168.500 212V38C168 16 144 17 143.500 33', '#a87848', 2)
      + shape('M100 92C64 98 44 146 36 215H164C156 146 136 98 100 92z', cloak) + ['M78 120C66 150 60 184 58 214', 'M92 130C86 160 84 190 84 214', 'M114 128C122 158 124 190 124 214', 'M130 126C142 154 146 186 148 214'].map((d, i) => stroke(d, i < 2 ? '#3c3058' : '#150f26', 3, 'opacity=".5"')).join('')
      + shape('M100 14C70 40 54 70 58 100 62 122 84 130 100 130S138 122 142 100C146 70 130 40 100 14z', hood) + stroke('M97 20C76 42 63 68 64 96', '#c9bfdc', 2, 'opacity=".6"') + stroke('M119 40 101 60', '#1d1630', 5)
      + shape('M100 60C82 66 72 82 72 98 74 116 88 122 100 122S126 116 128 98C128 82 118 66 100 60z', '#0f0a1c') + slit(88, 94, 8, 12, '#d8f0a0') + slit(112, 94, 8, -12, '#d8f0a0')
      + `<circle cx="100" cy="11" r="7" fill="${brass}"/>` + ring(brass, 14, 126, 8) + shape('M100 134l5 7-5 7-5-7z', brass)
      + `<circle cx="142" cy="58" r="46" fill="${glow}"/>` + stroke('M142 34v8', '#2a1a16', 2.4) + shape('M133 44h18l4 5H129z', brass) + shape('M132 49h20l2 21H130z', light) + shape('M129 70h26v5H129z', brass) + stroke('M138 49l-1 21M146 49l1 21', '#5f3c1a', 1.6)
      + `<g fill="${fog}"><ellipse cx="74" cy="204" rx="84" ry="16"/><ellipse cx="132" cy="190" rx="76" ry="11"/><ellipse cx="104" cy="212" rx="104" ry="12"/></g>`;
  },
  // Old Stonewall: a stone tower. Its lit windows and its gate look back at you.
  rook: P => {
    const stone = turnedPaint(P, { hi: '#c9c1bb', mid: '#958b89', lo: '#5d5257', deep: '#352a31' }), lit = P.down([0, '#ffe7a6'], [1, '#e08a2e']), glow = P.glow('#ffb54d', .55);
    const wall = turned(100, [[46, 76], [46, 110, 50, 156, 58, 182]]), course = (y, xs) => stroke(`M${100 - 47 - (y - 80) * .08} ${y}q47 5 ${94 + (y - 80) * .16} 0`, '#2c2128', 1.8, 'opacity=".55"') + xs.map(x => stroke(`M${x} ${y + 3}v13`, '#2c2128', 1.8, 'opacity=".5"')).join('');
    return shape(wall, stone) + course(92, [66, 100, 134]) + course(110, [60, 142]) + course(128, [56, 146]) + course(146, [62, 140]) + course(164, [54, 148])
      + shape(turned(100, [[58, 180], [64, 182, 64, 190, 60, 192], [68, 196, 70, 200, 70, 206], [70, 215]]), stone) + stroke('M34 200H166', '#000', 2, 'opacity=".3"')
      + shape(turned(100, [[60, 52], [60, 62, 50, 70, 47, 80]]), stone) + shape('M38 22H60V36H79V20H121V36H140V22H162V55H38z', stone) + shape('M60 36H79V41H60zM121 36H140V41H121z', '#2c2128', 'opacity=".55"') + stroke('M38 55H162', '#2c2128', 2.4, 'opacity=".6"') + stroke('M39 23H59M80 21H120', '#fff', 1.6, 'opacity=".45"') + shape('M150 22h12v12l-7-3z', '#352a31')
      + `<ellipse cx="100" cy="118" rx="62" ry="50" fill="${glow}"/>`
      + shape('M66 92 94 104V113H70C66 107 65 100 66 92zM134 92 106 104V113H130C134 107 135 100 134 92z', '#241a20') + shape('M69 98 91 107V110.500H72C70 107 69 103 69 98zM131 98 109 107V110.500H128C130 107 131 103 131 98z', lit)
      + shape('M76 176V150C76 126 124 126 124 150V176z', '#1c1217') + shape('M80 176V151C80 132 120 132 120 151V176z', lit, 'opacity=".55"') + stroke('M88 138V175M96 134V175M104 134V175M112 138V175M80 150H120M80 163H120', '#1c1217', 3)
      + stroke('M126 78 133 90 128 100 137 116', '#241a20', 2.4) + shape('M40 55C46 66 42 78 50 88 47 98 54 106 52 116 45 108 43 98 44 90 38 80 42 68 38 55z', '#4c5a3c') + shape('M60 55C62 62 58 68 63 74 57 73 54 64 55 55zM42 70l-7 5 9 2zM50 92l8 3-7 5zM56 66l7-2-4 7z', '#66774e');
  },
  // Queen Ember: garnet and brass, and her crown is alight.
  queen: P => {
    const red = turnedPaint(P, { hi: '#e8705a', mid: '#a92534', lo: '#62101f', deep: '#360813' }), brass = turnedPaint(P, BRASS), fire = P.down([0, '#ff9a3c'], [.55, '#f0642a'], [1, '#b32a22']), glow = P.glow('#ff8a35', .6);
    return `<ellipse cx="100" cy="42" rx="96" ry="62" fill="${glow}"/>` + flame(66, 58, .98, -24, fire) + flame(134, 58, .98, 24, fire) + flame(83, 50, 1.02, -9, fire) + flame(117, 50, 1.02, 9, fire) + flame(98, 48, 1.12, 0, fire)
      + stand(red, brass, [15, 122]) + shape(turned(100, [[15, 122], [18, 140, 24, 160, 38, 178]]), red) + under(24, 129) + shape(turned(100, [[22, 112], [40, 115, 40, 123, 17, 129]]), red) + ring(brass, 26, 108, 6) + under(20, 107) + shape(turned(100, [[26, 98], [30, 100, 30, 106, 20, 109]]), red)
      + shape('M54 42C60 72 70 92 78 102H122C130 92 140 72 146 42L130 58 118 38 100 56 82 38 70 58z', red) + stroke('M54 42 70 58 82 38 100 56 118 38 130 58 146 42', '#f6d793', 2.6)
      + ['M70 58C74 76 80 90 86 101', 'M100 56V101', 'M130 58C126 76 120 90 114 101'].map(d => stroke(d, '#360813', 2, 'opacity=".55"')).join('') + stroke('M60 58C66 76 73 90 80 100', '#ffb59a', 2, 'opacity=".55"')
      + slit(85, 78, 9, 14, '#ffd98a') + slit(115, 78, 9, -14, '#ffd98a') + shape('M72 94C90 100 110 100 128 94L124 102C108 106 92 106 76 102z', brass)
      + [[54, 42], [82, 38], [118, 38], [146, 42]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.600" fill="${brass}"/>`).join('') + shape('M100 136l6 9-6 9-6-9z', brass);
  },
  // The Storm King: cold steel, a carved beard, a fur collar, and lightning in place of a sceptre.
  king: P => {
    const steel = turnedPaint(P, { hi: '#a9bdd3', mid: '#5f7896', lo: '#2f4460', deep: '#17243a' }), brass = turnedPaint(P, BRASS), cloak = P.across([0, '#2c4468'], [.3, '#46658f'], [.55, '#263c5e'], [1, '#0f1a2e']), fur = P.across([0, '#c9ccd2'], [.3, '#f6f1e8'], [.6, '#c3c7d0'], [1, '#737c8c']), bolt = P.down([0, '#ffffff'], [1, '#ffd87a']), glow = P.glow('#bcd8ff', .55);
    return `<ellipse cx="172" cy="96" rx="38" ry="104" fill="${glow}"/>` + shape('M188 4 164 76H178L160 140 170 136 158 214 190 118H177L198 62H182L196 6z', bolt)
      + shape('M100 112C62 118 44 158 34 215H166C156 158 138 118 100 112z', cloak) + ['M76 146C64 168 58 192 56 214', 'M124 146C136 168 142 192 144 214', 'M112 156C118 176 120 196 120 214'].map(d => stroke(d, '#0f1a2e', 3, 'opacity=".45"')).join('') + stroke('M60 154C50 172 44 192 40 213', '#9fb6d6', 2, 'opacity=".5"')
      + shape('M34 215C35 209 36 205 37 201 58 208 80 210 100 210S142 208 163 201L166 215z', fur) + shape('M52 134C62 116 80 108 100 108S138 116 148 134C140 146 120 150 100 150S60 146 52 134z', fur) + stroke('M62 130l4 9M76 122l2 9M124 122l-2 9M138 130l-4 9', '#5d6677', 1.8, 'opacity=".6"')
      + shape(turned(100, [[34, 62], [42, 78, 42, 102, 30, 118]]), steel) + stroke('M65 76C62 90 64 104 70 114', '#e4edf6', 2, 'opacity=".5"')
      + shape('M62 96C70 100 84 96 100 100 116 96 130 100 138 96 142 122 128 152 100 172 72 152 58 122 62 96z', fur) + ['M100 104C98 126 98 148 100 168', 'M84 102C80 122 84 140 93 158', 'M116 102C120 122 116 140 107 158', 'M71 102C70 118 74 132 82 144', 'M129 102C130 118 126 132 118 144'].map(d => stroke(d, '#5d6677', 2, 'opacity=".55"')).join('') + stroke('M86 109Q100 104 114 109', '#2a3142', 3)
      + slit(84, 86, 9, 12, '#e8f4ff') + slit(116, 86, 9, -12, '#e8f4ff') + stroke('M70 76 94 83M130 76 106 83', '#e9e6e0', 4.4)
      + shape('M58 68C54 52 50 42 46 34L68 46 82 30 100 44 118 30 132 46 154 34C150 42 146 52 142 68 116 75 84 75 58 68z', brass) + stroke('M60 63C86 70 114 70 140 63', '#5f3c1a', 2, 'opacity=".7"') + stroke('M46 34 68 46 82 30 100 44 118 30 132 46 154 34', '#ffe9b5', 1.8, 'opacity=".8"')
      + shape('M95 2h10v9h9v9h-9v24l-5 4-5-4V20h-9v-9h9z', brass) + [[76, 58], [100, 60], [124, 58]].map(([x, y]) => shape(`M${x} ${y - 5}l4 5-4 5-4-5z`, '#2c4468')).join('');
  },
};
export const boss = piece => { const P = paints(); return `<g>${P.with(DRAW[piece](P))}</g>`; };
export const PIECES = Object.keys(DRAW);
