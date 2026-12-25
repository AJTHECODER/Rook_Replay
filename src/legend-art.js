// Portraits of the three legends (/legends), lit from the left like the coaches. They are drawings made for CheckBlitz,
// not copies of a photo. Every portrait fills a 200 x 200 box and stands on its bottom edge.
import { paints, shape, stroke } from './club-art.js';

const INK = '#1f1418', BRASS = '#d7a553';
// dark: the side of the face away from the light.
const face = (P, head, dark, skin, shadow, light) => shape(head, skin) + `<g clip-path="${P.clip(head)}">${shape(dark, shadow)}${shape('M60 66C64 50 76 42 90 40 80 54 75 74 75 98 68 92 61 80 60 66z', light, 'opacity=".4"')}</g>`;
const ears = (y, skin, shadow, deep) => shape(`M63 ${y}C55 ${y - 5} 52 ${y + 5} 56 ${y + 14} 58 ${y + 20} 63 ${y + 23} 67 ${y + 21}z`, skin) + shape(`M137 ${y}C145 ${y - 5} 148 ${y + 5} 144 ${y + 14} 142 ${y + 20} 137 ${y + 23} 133 ${y + 21}z`, shadow) + stroke(`M59 ${y + 4}C60 ${y + 8} 61 ${y + 12} 63 ${y + 15}`, deep, 1.3, 'opacity=".55"');
// An eye that looks at you. open: how far; iris: its colour. The right one stands in the shade.
const eye = (x, y, open, iris, deep, right) => `<g transform="translate(${x} ${y}) scale(${right ? -1 : 1} 1)">${shape(`M-9 1.500Q-4-${open * 1.35} 2.500-${open}Q7-${open * .7} 9 2 1 ${open * 1.1}-9 1.500z`, right ? '#dccfc4' : '#f6eee4')}<circle cx=".5" cy="-.4" r="${(open * .82).toFixed(1)}" fill="${iris}"/><circle cx=".5" cy="-.4" r="1.900" fill="#120b0e"/><circle cx="${right ? 2 : -1}" cy="-2" r="1.100" fill="#fff"/>${stroke(`M-9.500 1.500Q-4-${open * 1.45} 2.500-${open * 1.05}Q7-${open * .8} 9.500 2`, INK, 2)}${stroke(`M-8-${open + 1}Q0-${open + 5} 8-${open * .6 + 1}`, deep, 1.2, 'opacity=".6"')}${stroke(`M-6 ${open + 2.5}Q1 ${open + 4.5} 7 ${open + 1.5}`, deep, 1.1, 'opacity=".4"')}</g>`;
const neck = (skin, shadow) => shape('M84 114H116V148L100 174 84 148z', skin) + shape('M84 122C94 138 110 140 116 130V148L100 174C104 156 98 144 84 136z', shadow);

const DRAW = {
  // Tal: a high forehead, wild dark hair, the famous stare and a crooked smile, in a dark suit with a thin tie.
  tal: P => {
    const skin = '#e6b48c', shadow = '#b97c62', deep = '#7a4338', hair = P.across([0, '#4d3a36'], [.4, '#2c2022'], [1, '#140d10']), suit = P.across([0, '#4b566e'], [.4, '#323b50'], [1, '#181d2b']);
    const head = 'M100 34C76 34 63 50 63 76 63 98 70 114 80 125 87 132 94 135 100 135S113 132 120 125C130 114 137 98 137 76 137 50 124 34 100 34z';
    return shape('M62 88C44 88 40 70 46 62 38 54 42 40 52 40 52 28 64 20 74 26 80 14 98 12 104 20 116 10 134 18 136 30 150 30 160 44 153 56 162 66 156 86 138 88z', hair)
      + neck(skin, shadow) + shape('M8 204C10 178 22 166 48 160 62 156 72 153 79 148L98 204z', suit) + shape('M192 204C190 178 178 166 152 160 138 156 128 153 121 148L102 204z', '#1c2130')
      + shape('M79 146 84 142 100 162 116 142 121 146 112 204H88z', '#f3ede2') + shape('M100 162 116 142 121 146 112 204H100z', '#cdc2b8') + shape('M96 162H104L103 170 107 204H93L97 170z', '#8f2239') + shape('M100 162H104L103 170 107 204H100z', '#5f1526')
      + shape('M79 147 64 158 60 174 72 177 68 182 96 204 84 172z', '#434e66') + shape('M121 147 136 158 140 174 128 177 132 182 104 204 116 172z', '#262d40') + stroke('M79 148 62 174 72 177 68 182 95 203M121 148 138 174 128 177 132 182 105 203', '#10141f', 1.4)
      + ears(82, skin, shadow, deep) + face(P, head, 'M116 28C120 50 122 66 119 80 126 92 122 108 114 118 108 126 104 132 102 142H150V28z', skin, shadow, '#f6d2ae')
      + stroke('M80 56Q98 51 116 56M84 63Q99 59 113 63', deep, 1.2, 'opacity=".35"')
      + shape('M60 90C54 72 58 52 70 42 74 38 80 36 84 38 74 46 70 58 68 70 66 78 64 84 60 90zM140 90C146 72 142 52 130 42 126 38 120 36 116 38 126 46 130 58 132 70 134 78 136 84 140 90z', hair) + shape('M70 44C74 26 92 20 106 26 122 20 134 32 132 46 124 38 116 38 110 44 104 36 94 36 90 46 84 38 76 38 70 44z', hair)
      + stroke('M50 60C50 50 56 44 62 44M56 34C62 28 70 28 74 34M82 30C88 22 96 22 100 28M112 28C120 22 128 26 130 34M142 42C148 46 150 52 148 58M54 76C52 70 54 66 58 64', '#7a625a', 1.6, 'opacity=".7"')
      + eye(83, 85, 6.2, '#5a3a22', deep) + eye(117, 85, 6.2, '#4a2f1c', deep, 1) + shape('M69 75C74 66 85 65 94 73 93 75.500 91 76 89 75 82 71 76 72 69 75zM131 75C126 66 115 65 106 73 107 75.500 109 76 111 75 118 71 124 72 131 75z', '#1d1315')
      + shape('M102 78C103 92 109 100 111 106 108 111 101 112 96 110 101 102 101 92 102 78z', deep, 'opacity=".38"') + stroke('M91 106C93 111 98 110 100 112 104 113 109 111 111 106', deep, 1.9, 'opacity=".8"')
      + stroke('M86 121C94 124 106 123 116 116', '#7c332f', 2.7) + stroke('M117.500 112.500Q121 116 119 120M80 108Q77 114 80 119', deep, 1.4, 'opacity=".55"') + stroke('M95 128Q101 130 107 127', deep, 1.5, 'opacity=".5"');
  },
  // Capablanca: dark hair combed flat and shining, a calm look, a cream suit, a waistcoat and a bow tie.
  capablanca: P => {
    const skin = '#dca67c', shadow = '#ae7355', deep = '#6f3f32', hair = P.across([0, '#3d3540'], [.35, '#231d26'], [1, '#0f0c12']), suit = P.across([0, '#efe2c4'], [.45, '#d9c69e'], [1, '#93805f']), bow = P.across([0, '#2f6b60'], [1, '#143a35']);
    const head = 'M100 38C76 38 62 52 62 78 62 100 68 116 80 126 88 132 94 134 100 134S112 132 120 126C132 116 138 100 138 78 138 52 124 38 100 38z';
    return neck(skin, shadow) + shape('M8 204C10 178 22 166 48 160 62 156 72 153 79 148L98 204z', suit) + shape('M192 204C190 178 178 166 152 160 138 156 128 153 121 148L102 204z', '#a9946f')
      + shape('M79 146 84 142 100 156 116 142 121 146 112 204H88z', '#f7f1e6') + shape('M100 156 116 142 121 146 112 204H100z', '#d3c8bb') + shape('M82 178 100 192 118 178 122 206H78z', '#b9a57f') + stroke('M100 192V206', '#7f6c4c', 1.5) + `<circle cx="100" cy="199" r="1.800" fill="#6b593c"/>`
      + shape('M80 144 73 152 88 166 99 158 86 152zM120 144 127 152 112 166 101 158 114 152z', '#fdf9f1') + shape('M97 161C90 153 82 154 78 157 80 162 80 167 78 172 86 174 92 171 97 166zM103 161C110 153 118 154 122 157 120 162 120 167 122 172 114 174 108 171 103 166z', bow) + `<rect x="95" y="158" width="10" height="11" rx="3" fill="#1b4a43"/>`
      + shape('M78 148 60 160 58 178 70 181 66 186 90 206 82 176z', '#e6d6b2') + shape('M122 148 140 160 142 178 130 181 134 186 110 206 118 176z', '#b09b74') + stroke('M78 149 59 178 70 181 66 186 89 206M122 149 141 178 130 181 134 186 111 206', '#7f6c4c', 1.3) + shape('M144 184l13-4 2 6-14 4z', '#fdf9f1')
      + ears(84, skin, shadow, deep) + face(P, head, 'M118 30C122 52 124 66 121 80 127 92 122 106 114 116 108 124 104 130 102 140H150V30z', skin, shadow, '#f0c8a0')
      + shape('M61 90C54 58 62 28 98 26 136 24 148 56 139 90 137 82 136 74 132 66 128 58 122 52 112 50 98 52 86 50 78 46 72 54 66 62 65 72 64 80 63 86 61 90z', hair) + stroke('M80 45C92 36 112 34 128 44M86 39C98 31 116 31 130 40M92 47C104 42 118 44 128 52', '#8d8598', 1.8, 'opacity=".6"') + stroke('M78 46C76 40 78 34 82 31', '#0f0c12', 1.6)
      + eye(83, 86, 4.6, '#4a2f1c', deep) + eye(117, 86, 4.6, '#3a2417', deep, 1) + shape('M70 77C77 71 87 72 95 77 94 79.500 92 80 90 79.500 83 76 77 76 70 77zM130 77C123 71 113 72 105 77 106 79.500 108 80 110 79.500 117 76 123 76 130 77z', '#1c1519')
      + shape('M101 82C102 93 107 100 109 105 107 109 101 110 97 109 101 101 101 92 101 82z', deep, 'opacity=".34"') + stroke('M92 106C95 110 98 109 100 110.500 103 111 107 110 108.500 106', deep, 1.8, 'opacity=".75"')
      + stroke('M86 118C94 122.500 106 122.500 114 117', '#7a332c', 2.6) + stroke('M94 127Q100 129 106 126.500', deep, 1.5, 'opacity=".5"') + stroke('M81 110Q79 115 82 119M119 109Q121 114 118 118', deep, 1.2, 'opacity=".4"');
  },
  // Morphy at 21, in the fashion of 1858: wavy hair, a high collar, a black silk bow and a plum coat.
  morphy: P => {
    const skin = '#f0c9a8', shadow = '#c78f76', deep = '#87503f', hair = P.across([0, '#8a5a38'], [.4, '#5f3a24'], [1, '#2f1a12']), coat = P.across([0, '#6d5680'], [.4, '#4a375c'], [1, '#231830']), silk = P.across([0, '#4a4250'], [.4, '#2a242f'], [1, '#121015']);
    const head = 'M100 40C78 40 65 54 65 80 65 100 71 115 82 126 89 132 95 135 100 135S111 132 118 126C129 115 135 100 135 80 135 54 122 40 100 40z';
    return shape('M58 104C46 100 44 86 50 78 44 68 48 54 56 50 58 34 74 24 90 28 106 18 134 22 142 42 154 46 158 62 151 74 156 86 152 100 142 104z', hair) + neck(skin, shadow)
      + shape('M10 204C12 180 24 168 50 161 62 157 70 154 76 148L98 204z', coat) + shape('M190 204C188 180 176 168 150 161 138 157 130 154 124 148L102 204z', '#2a1e38') + shape('M78 152H122L116 206H84z', '#efe8db') + shape('M82 168 100 178 118 168 114 206H86z', BRASS) + shape('M100 178 118 168 114 206H100z', '#94692f') + [186, 197].map(y => `<circle cx="100" cy="${y}" r="2" fill="#5f3c1a"/>`).join('')
      + shape('M77 134 82 130 100 150 118 130 123 134 122 158 100 168 78 158z', '#faf5ea') + shape('M100 150 118 130 123 134 122 158 100 168z', '#d6cbbf') + shape('M84 158 100 178 116 158z', '#efe8db') + stroke('M82 131 90 150M118 131 110 150', '#b9ab9d', 1.3)
      + shape('M78 150C90 156 110 156 122 150V160C110 167 90 167 78 160z', silk) + shape('M98 160C88 148 72 150 66 160 68 168 74 176 80 176 88 174 94 168 98 164zM102 160C112 148 128 150 134 160 132 168 126 176 120 176 112 174 106 168 102 164z', silk) + shape('M94 156H106L105 168H95z', '#17131b') + stroke('M74 160C80 158 88 159 93 162M126 160C120 158 112 159 107 162', '#7a7086', 1.4, 'opacity=".7"')
      + shape('M75 150 56 158 48 176 64 182 62 188 88 206 78 176z', '#5e4874') + shape('M125 150 144 158 152 176 136 182 138 188 112 206 122 176z', '#35264a') + stroke('M75 151 49 176 64 182 62 188 87 205M125 151 151 176 136 182 138 188 113 205', '#1a1224', 1.4)
      + ears(86, skin, shadow, deep) + face(P, head, 'M117 32C121 54 123 68 120 82 125 94 120 108 113 118 107 126 104 130 102 140H148V32z', skin, shadow, '#fde3c8')
      + shape('M62 100C52 84 54 62 68 50 78 36 96 34 110 42 126 34 142 48 144 66 148 80 144 94 138 100 138 88 136 78 130 72 122 72 114 66 110 56 102 66 88 70 78 66 74 74 68 80 66 88 65 94 64 98 62 100z', hair) + stroke('M106 48C94 42 80 46 74 56M104 55C94 60 84 60 76 58M116 46C128 46 136 56 138 68M118 56C124 64 130 66 136 74M58 82C56 74 58 66 62 60M144 84C146 78 146 72 144 66', '#b98658', 1.7, 'opacity=".65"') + stroke('M110 56C109 50 110 45 112 41', '#2f1a12', 1.6)
      + eye(84, 88, 5, '#4d6a80', deep) + eye(116, 88, 5, '#3f586c', deep, 1) + shape('M73 80C79 75 88 75 94 79 93 81 92 81.500 90 81 84 78.500 79 78.500 73 80zM127 80C121 75 112 75 106 79 107 81 108 81.500 110 81 116 78.500 121 78.500 127 80z', '#4a2c1c')
      + shape('M101 84C102 94 105 100 107 105 105 108.500 101 109 97 108 101 101 101 93 101 84z', deep, 'opacity=".28"') + stroke('M94 105.500C96 109 99 108.500 101 109.500 104 109.500 106 108 107 105', deep, 1.7, 'opacity=".7"')
      + stroke('M90 118C95 121 105 121 111 117', '#93443f', 2.5) + stroke('M95 125Q100 127 105 125', deep, 1.4, 'opacity=".45"');
  },
};
const WALL = { tal: '#5b2233', capablanca: '#24473f', morphy: '#3d4a68' };
// px: the small round picture next to the board. Without it, only the person: the page puts a wall behind them.
export const legendPicture = (id, px) => {
  const P = paints(), who = DRAW[id](P);
  if (!px) return `<svg class="lg-pic" viewBox="8 4 184 196" aria-hidden="true">${P.with(who)}</svg>`;
  const round = P.clip('M100 0a100 100 0 1 0 0 200 100 100 0 1 0 0-200z');
  return `<svg class="lg-pic" viewBox="0 0 200 200" width="${px}" height="${px}" aria-hidden="true">${P.with(`<g clip-path="${round}"><rect width="200" height="200" fill="${WALL[id]}"/><circle cx="66" cy="66" r="130" fill="${P.glow('#d9a88a', .45)}"/>${who}</g><circle cx="100" cy="100" r="97" fill="none" stroke="${BRASS}" stroke-width="5"/>`)}</svg>`;
};
