// Your coach: a coach the player builds (look, name, personality, strength, style, how much it helps) and then
// plays against on the main page. Shared by the coach builder (/coach) and the play page.
// The portraits are drawn here from simple shapes: every coach is the player's own creation.
import { paints, shape, stroke } from './club-art.js';

export const COACH_KEY = 'cb-coach';

export const OPTIONS = {
  kind: [['person', 'Person'], ['robot', 'Robot']],
  bg: ['#7c4050', '#2ba9bf', '#7fb069', '#4f8fdc', '#f2994a', '#bb6bd9', '#eb5757', '#2d9cdb', '#f2c94c', '#333a45'],
  skin: ['#f9d7c3', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#5c3a21'],
  metal: ['#c9d1d9', '#9fb3c8', '#e0b04a', '#d98c6a', '#7fc8a9', '#6c7a89'],
  face: [['round', 'Round'], ['oval', 'Oval'], ['square', 'Square']],
  hair: [['short', 'Short'], ['spiky', 'Spiky'], ['curly', 'Curly'], ['long', 'Long'], ['bun', 'Bun'], ['side', 'Side part'], ['afro', 'Big & round'], ['mohawk', 'Mohawk'], ['none', 'Bald']],
  hairColor: ['#1b1b1b', '#4a2c17', '#8a5a2b', '#e6c15a', '#b5472b', '#9e9e9e', '#f2f2f2', '#3f7be0', '#e76fb3', '#6fcf97'],
  eyes: [['dots', 'Normal'], ['big', 'Big'], ['happy', 'Happy'], ['wink', 'Wink'], ['calm', 'Calm'], ['sharp', 'Serious']],
  mouth: [['smile', 'Smile'], ['grin', 'Grin'], ['laugh', 'Laugh'], ['calm', 'Calm'], ['smirk', 'Smirk']],
  facial: [['none', 'None'], ['moustache', 'Moustache'], ['beard', 'Beard'], ['goatee', 'Goatee']],
  glasses: [['none', 'None'], ['round', 'Round'], ['square', 'Square'], ['sun', 'Sunglasses'], ['monocle', 'Monocle']],
  hat: [['none', 'None'], ['cap', 'Cap'], ['beanie', 'Beanie'], ['wizard', 'Wizard hat'], ['crown', 'Crown'], ['grad', 'Graduation cap'], ['band', 'Headband']],
  top: [['tshirt', 'T-shirt'], ['suit', 'Suit & tie'], ['hoodie', 'Hoodie'], ['sweater', 'Rook sweater']],
  topColor: ['#2f80ed', '#27ae60', '#eb5757', '#9b51e0', '#f2994a', '#222831', '#f2f2f2', '#f2c94c'],
};
export const PERSONALITIES = {
  friendly: { name: 'Friendly', icon: '😊', desc: 'Warm and encouraging. Celebrates your good moves.' },
  strict: { name: 'Strict', icon: '🧐', desc: 'Short and demanding. Expects your best.' },
  funny: { name: 'Funny', icon: '😂', desc: 'Jokes around, but still teaches.' },
  calm: { name: 'Calm', icon: '🧘', desc: 'Quiet and patient. Says only what matters.' },
  hype: { name: 'Hype', icon: '⚡', desc: 'Loud and excited, like a sports commentator.' },
};
export const STYLES = {
  none: { name: 'Balanced', desc: 'Plays normal, sensible chess.' },
  gambit: { name: 'Gambits', desc: 'Loves gambits, checks and sacrifices.' },
  solid: { name: 'Solid', desc: 'Castles early and trades pieces.' },
  attack: { name: 'Attacker', desc: 'Goes after your king.' },
  endgame: { name: 'Endgame lover', desc: 'Trades down and grinds endgames.' },
};
export const TALK = { lots: 'Talks a lot', some: 'Talks sometimes', quiet: 'Only warnings' };

export const DEFAULT_COACH = {
  v: 1, name: 'Coach Rook', personality: 'friendly', elo: 800, style: 'none', talk: 'some',
  help: { warn: true, rate: true, explain: true, praise: true, after: true },
  look: { kind: 'person', bg: '#7c4050', skin: '#f1c27d', face: 'round', hair: 'short', hairColor: '#4a2c17', eyes: 'dots', mouth: 'smile',
    facial: 'none', glasses: 'none', hat: 'none', top: 'sweater', topColor: '#2f80ed' },
};

const pick = (v, list, d) => (list.some(o => (Array.isArray(o) ? o[0] : o) === v) ? v : d);
// Clean up a coach from storage or the server (anything odd falls back to the default).
export function cleanCoach(c) {
  const D = DEFAULT_COACH;
  if (!c || typeof c !== 'object') return null;
  const l = c.look || {}, h = c.help || {};
  const name = String(c.name || '').replace(/[<>&"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20) || D.name;
  const elo = Math.max(100, Math.min(2800, Math.round((+c.elo || D.elo) / 100) * 100));
  const look = {};
  for (const k of Object.keys(D.look)) {
    const list = k === 'skin' ? OPTIONS.skin.concat(OPTIONS.metal) : OPTIONS[k];
    look[k] = pick(l[k], list, D.look[k]);
  }
  return {
    v: 1, name, elo,
    personality: Object.hasOwn(PERSONALITIES, c.personality) ? c.personality : D.personality,
    style: Object.hasOwn(STYLES, c.style) ? c.style : D.style,
    talk: Object.hasOwn(TALK, c.talk) ? c.talk : D.talk,
    help: { warn: h.warn !== false, rate: h.rate !== false, explain: h.explain !== false, praise: h.praise !== false, after: h.after !== false },
    look,
  };
}
export function loadCoach() {
  try { return cleanCoach(JSON.parse(localStorage.getItem(COACH_KEY) || 'null')); } catch (e) { return null; }
}
// waits: this change is not in the player's account yet, so the account's older coach must not replace it. It says whose
// account it waits for; a visitor's coach waits for nobody.
const owner = () => { try { return localStorage.getItem('cb-owner') || ''; } catch (e) { return ''; } }; // see src/pwa-head.html
export function saveCoachLocal(c, waits = false) {
  try { localStorage.setItem(COACH_KEY, JSON.stringify({ ...cleanCoach(c), ...(waits && owner() ? { waits: owner() } : {}) })); } catch (e) {}
}
export function waitingCoach() {
  try { const c = JSON.parse(localStorage.getItem(COACH_KEY) || 'null'); return c && c.waits && c.waits === owner() ? cleanCoach(c) : null; } catch (e) { return null; }
}
// Logged-in players keep their coach on the server, so it follows them to other devices. Returns undefined when the
// server could not be asked, and null when it has no coach for this player.
export async function syncCoachFromServer() {
  const mine = waitingCoach();
  if (mine) return await saveCoachToServer(mine) === 'guest' ? null : mine;
  try {
    const r = await fetch('/api/coach', { credentials: 'same-origin' });
    if (!r.ok) return r.status === 401 ? null : undefined;
    const j = await r.json();
    const c = cleanCoach(j.coach);
    if (waitingCoach()) return waitingCoach(); // changed while we waited
    if (c) saveCoachLocal(c);
    return c;
  } catch (e) { return undefined; }
}
export async function saveCoachToServer(c) {
  try {
    const r = await fetch('/api/coach', { method: 'PUT', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ coach: cleanCoach(c) }) });
    if (r.ok && JSON.stringify(waitingCoach()) === JSON.stringify(cleanCoach(c))) saveCoachLocal(c);
    return r.ok ? 'saved' : r.status === 401 ? 'guest' : 'error';
  } catch (e) { return 'error'; }
}

// ---------------------------------------------------------------- drawing
// A coach is saved with the bright colours of OPTIONS. They are drawn in the deeper colours of the Evening club, so every
// coach made before the club opened keeps their own look. Skin and hair of a natural colour are drawn as they are.
const TONES = {
  '#2ba9bf': '#2f6f7c', '#7fb069': '#5d7a52', '#4f8fdc': '#3f5f8c', '#f2994a': '#b8693a', '#bb6bd9': '#74508c', '#eb5757': '#a23a3f', '#2d9cdb': '#33688a', '#f2c94c': '#c79a45', '#333a45': '#2c2a35',
  '#c9d1d9': '#b9bcc2', '#9fb3c8': '#8497ab', '#e0b04a': '#c99a4a', '#d98c6a': '#b9704f', '#7fc8a9': '#7ba593', '#6c7a89': '#636c7a',
  '#e6c15a': '#d3ab62', '#b5472b': '#9c4a30', '#f2f2f2': '#e9e3da', '#3f7be0': '#44669e', '#e76fb3': '#b8628c', '#6fcf97': '#5f9c7b',
  '#2f80ed': '#34588c', '#27ae60': '#33694f', '#9b51e0': '#644585', '#222831': '#26262f',
};
export const tone = c => TONES[c] || c;
// amt: from -1, black, to 1, white.
const mix = (hex, amt) => {
  const n = parseInt(hex.slice(1), 16), to = amt < 0 ? 0 : 255, a = Math.abs(amt);
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v + (to - v) * a).toString(16).padStart(2, '0')).join('');
};
// Skin in the shade is redder, not greyer.
const warm = (hex, a) => { const n = parseInt(hex.slice(1), 16), to = [74, 20, 26]; return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v + (to[i] - v) * a).toString(16).padStart(2, '0')).join(''); };
// A portrait in a round frame, lit from the left. The face is 74 wide, around x = 100, from y = 38 to about y = 130.
export function coachSvg(look, size = 120) {
  const L = Object.assign({}, DEFAULT_COACH.look, look || {}), P = paints(), out = [], add = (...s) => out.push(...s);
  const robot = L.kind === 'robot';
  const skin = tone(robot ? (OPTIONS.metal.includes(L.skin) ? L.skin : OPTIONS.metal[OPTIONS.skin.indexOf(L.skin)] || OPTIONS.metal[0]) : L.skin);
  const bg = tone(L.bg), hair = tone(L.hairColor), top = tone(L.topColor);
  const shadow = robot ? mix(skin, -.24) : warm(skin, .3), deep = robot ? mix(skin, -.45) : warm(skin, .6), light = mix(skin, .22), hairLight = mix(hair, .2), hairDark = mix(hair, -.35), topDark = mix(top, -.34), topLight = mix(top, .14);
  const INK = '#21161a', BRASS = '#d7a553', hairPaint = P.across([0, hairLight], [.4, hair], [1, hairDark]), topPaint = P.across([0, topLight], [.45, top], [1, topDark]);
  const covered = ['cap', 'beanie', 'wizard', 'grad'].includes(L.hat); // the hat hides the hair on top

  // The wall behind, with the light of a lamp on it.
  add(`<rect width="200" height="200" fill="${mix(bg, -.3)}"/><circle cx="66" cy="66" r="130" fill="${P.glow(mix(bg, .25), .95)}"/>`);

  // Hair behind the head.
  if (!robot && L.hair === 'long') add(shape('M100 34C62 34 54 66 56 96 57 122 48 140 50 160 66 170 84 160 88 146H112C116 160 134 170 150 160 152 140 143 122 144 96 146 66 138 34 100 34z', hairDark));
  if (!robot && !covered && L.hair === 'afro') add(shape('M100 14C66 12 44 38 46 70 46 94 58 108 72 110H128C142 108 154 94 154 70 156 38 134 12 100 14z', hairPaint));
  if (!robot && !covered && L.hair === 'bun') add(`<circle cx="100" cy="25" r="15" fill="${hairPaint}"/>` + stroke('M90 23C95 16 106 16 111 24M92 30C98 24 106 25 109 31', hairDark, 1.6));

  // Neck and shoulders.
  if (robot) add(shape('M86 122H114V156H86z', P.across([0, light], [.4, skin], [1, deep])), stroke('M86 130H114M86 137H114M86 144H114', deep, 2));
  else add(shape('M84 112H116V142C116 152 124 156 134 160L100 182 66 160C76 156 84 152 84 142z', skin), shape('M84 118C92 134 108 138 116 128V142C116 152 124 156 134 160L100 182C108 164 98 144 84 134z', shadow));
  const body = 'M10 206C12 176 24 164 50 158 64 155 74 153 80 149 88 166 112 166 120 149 126 153 136 155 150 158 176 164 188 176 190 206z';
  if (L.top === 'suit') {
    add(shape('M74 150 100 206 126 150C118 168 82 168 74 150z', '#f3ede2'), shape('M104 164 126 150 106 206H98z', '#cfc4ba'), shape('M95 163H105L103 171 109 206H91L97 171z', '#8f2239'), shape('M100 163H105L103 171 109 206H100z', '#651528'));
    add(shape('M10 206C12 176 24 164 50 158 62 155 70 153 76 148L98 206z', topPaint), shape('M190 206C188 176 176 164 150 158 138 155 130 153 124 148L102 206z', topDark), shape('M76 147 62 156 58 172 70 174 66 180 97 206 82 172z', mix(top, .1)), shape('M124 147 138 156 142 172 130 174 134 180 103 206 118 172z', mix(top, -.2)), stroke('M76 148 60 172 70 174 66 180 96 205M124 148 140 172 130 174 134 180 104 205', mix(top, -.5), 1.4));
    add(shape('M80 146 73 154 88 172 100 164 86 160zM120 146 127 154 112 172 100 164 114 160z', '#fbf6ec'), shape('M144 178l14-3 1 5-14 3z', '#f3ede2'));
  } else {
    add(shape(body, topPaint));
    if (L.top === 'tshirt') add(stroke('M79 150C88 168 112 168 121 150', mix(top, -.3), 4), stroke('M78 153C88 173 112 173 122 153', topLight, 1.2, 'opacity=".6"'));
    if (L.top === 'hoodie') add(shape('M80 146C62 150 54 158 54 168 74 182 90 190 100 200 110 190 126 182 146 168 146 158 138 150 120 146 124 162 112 176 100 182 88 176 76 162 80 146z', P.across([0, mix(top, .2)], [.5, mix(top, -.08)], [1, mix(top, -.42)])), stroke('M89 182 87 204M111 182 113 204', '#efe6da', 2.6));
    if (L.top === 'sweater') add(stroke('M78 149C88 170 112 170 122 149', mix(top, -.28), 8), `<g transform="translate(127 163) scale(.62)">${shape('M0 0h5v4h4.500V0h6v4H20V0h5v9l-3.500 3.500V24l3.500 4v4H0v-4l3.500-4V12.500L0 9z', L.topColor === '#f2c94c' ? '#7c2440' : BRASS)}</g>`);
  }

  // The head.
  const FACES = {
    round: 'M100 38C76 38 61 54 61 80 61 106 74 130 100 130S139 106 139 80C139 54 124 38 100 38z',
    oval: 'M100 36C78 36 65 52 65 78 65 106 80 134 100 134S135 106 135 78C135 52 122 36 100 36z',
    square: 'M100 38C76 38 63 50 63 76V100C64 116 76 130 90 131H110C124 130 136 116 137 100V76C137 50 124 38 100 38z',
  };
  if (robot) {
    // A brass and steel player machine.
    const metal = P.across([0, skin], [.24, mix(skin, .4)], [.5, skin], [1, deep]);
    add(stroke('M100 40V24', deep, 4), `<circle cx="100" cy="20" r="6" fill="${BRASS}"/><circle cx="98" cy="18" r="2" fill="#f6e3b8"/>`, shape('M52 74h10v28H52zM138 74h10v28h-10z', deep), shape('M64 60C64 44 80 38 100 38S136 44 136 60V108C136 122 122 128 100 128S64 122 64 108z', metal), stroke('M65 62C80 56 120 56 135 62M65 108C80 113 120 113 135 108', deep, 1.8, 'opacity=".7"'));
    add([[72, 53], [128, 53], [73, 118], [127, 118]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" fill="${deep}"/>`).join(''));
  } else {
    const head = FACES[L.face] || FACES.round, inFace = P.clip(head);
    add(shape('M62 82C54 78 51 88 55 97 57 103 62 105 65 103z', skin), shape('M138 82C146 78 149 88 145 97 143 103 138 105 135 103z', shadow), stroke('M58 87C59 91 60 95 62 98', deep, 1.4, 'opacity=".5"'));
    add(shape(head, skin), `<g clip-path="${inFace}">${shape('M118 30C122 52 124 66 121 78 126 90 122 104 114 114 108 122 104 128 102 140H150V30z', shadow)}${shape('M61 76C64 56 74 46 88 42 78 54 72 72 72 92 66 90 62 84 61 76z', light, 'opacity=".45"')}</g>`);
  }

  // Eyes, eyebrows and nose.
  const EX = [83, 117], EY = 83;
  if (robot) {
    const glass = '#1c1720', lit = P.down([0, '#fff0c4'], [1, '#eaa544']);
    for (const x of EX) {
      const line = L.eyes === 'happy' ? 'M-6 2Q0-7 6 2' : L.eyes === 'calm' ? 'M-6-1Q0 5 6-1' : L.eyes === 'wink' && x > 100 ? 'M-6 0H6' : '';
      const r = L.eyes === 'big' ? 7.5 : 5.2;
      add(`<circle cx="${x}" cy="${EY}" r="13" fill="${BRASS}"/><circle cx="${x}" cy="${EY}" r="10.500" fill="${glass}"/>`, line ? `<g transform="translate(${x} ${EY})">${stroke(line, '#f3b95c', 3)}</g>` : `<circle cx="${x}" cy="${EY}" r="${r}" fill="${lit}"/>`);
      if (L.eyes === 'sharp') add(`<g transform="translate(${x} ${EY}) scale(${x < 100 ? 1 : -1} 1)">${shape('M-13-9-4-13 13-3V1L-13-6z', deep)}</g>`);
    }
  } else {
    const brow = mix(tone(L.hairColor), -.25), iris = mix(shadow, -.6);
    EX.forEach((x, i) => {
      const s = i ? -1 : 1, wink = L.eyes === 'wink' && i, big = L.eyes === 'big', shut = L.eyes === 'happy' || wink ? 'M-7.500 2.500Q0-5 7.500 1.500' : L.eyes === 'calm' ? 'M-7.500-.5Q0 4.500 7.500 0' : '';
      const h = big ? 6.4 : L.eyes === 'sharp' ? 3.4 : 4.6;
      const eye = shut ? stroke(shut, INK, 2.4) : shape(`M-8.500 1Q-3-${h * 1.5} 3-${h}Q7-${h * .7} 8.500 1.500 0 ${h * 1.25}-8.500 1z`, i ? '#e2d6cd' : '#f7f0e8') + `<circle cx="${s * .8}" cy="-.4" r="${big ? 4.3 : 3.5}" fill="${iris}"/><circle cx="${s * .8}" cy="-.4" r="1.700" fill="#120b0e"/><circle cx="${s * .8 - s * 1.3}" cy="-1.800" r="1" fill="#fff"/>` + stroke(`M-9 1Q-3-${h * 1.6} 3-${h * 1.05}Q7-${h * .8} 9 1.500`, INK, 2);
      const lid = shut ? '' : stroke(`M-7-${h * .9 + 2.4}Q0-${h + 5} 7-${h * .7 + 2}`, deep, 1.1, 'opacity=".6"');
      const b = L.eyes === 'sharp' ? 'M-11-9C-4-11 4-8 10-3.500 9-1.500 8-1 7-1 1-5-5-7-11-6z' : big ? 'M-11-11C-5-18 5-18 11-13 10-12 9-11.500 8-11.500 2-15-5-14-11-11z' : 'M-11-8.500C-5-15 5-14.500 11-10 10-9 9-8.500 8-8.500 2-11.500-5-11.500-11-8.500z';
      add(`<g transform="translate(${x} ${EY}) scale(${s} 1)">${eye}${lid}${shape(b, brow)}</g>`);
    });
    add(shape('M101 80C102 90 106 97 108 102 106 106 101 107 97 106 101 98 101 90 101 80z', deep, 'opacity=".32"'), stroke('M93 104C96 107.500 104 108 107.500 103.500', deep, 1.8, 'opacity=".75"'));
  }

  // Mouth and beard. The beard is drawn first, so the mouth can be seen in it.
  const LIP = deep, MY = 115;
  if (robot) {
    add(shape(`M84 ${MY - 13}H116V${MY + 1}H84z`, '#1c1720'), stroke([90, 95, 100, 105, 110].map((x, i) => { const h = L.mouth === 'calm' ? 1 : L.mouth === 'laugh' ? 5 : L.mouth === 'grin' ? [4, 5, 5, 5, 4][i] : [2, 4, 5, 4, 2][L.mouth === 'smirk' ? 4 - Math.min(4, i + 1) : i]; return `M${x} ${MY - 6 - h}V${MY - 6 + h}`; }).join(''), L.mouth === 'calm' ? '#8f6b3a' : '#f3b95c', 2.4));
  } else {
    if (L.facial === 'beard') {
      const low = L.face === 'oval' ? 146 : 142;
      add(shape(`M61 82C64 96 68 100 76 103 84 105 90 104 100 104S116 105 124 103C132 100 136 96 139 82 142 112 130 ${low} 100 ${low}S58 112 61 82z`, hairPaint), stroke(`M74 116C78 126 84 133 92 137M126 116C122 126 116 133 108 137M100 128V138`, hairDark, 1.5, 'opacity=".6"'));
    }
    if (L.facial === 'goatee') add(shape(`M84 114C86 122 92 125.500 100 125.500S114 122 116 114C119 128 113 143 100 145 87 143 81 128 84 114z`, mix(hair, -.12)), stroke('M88 126C90 133 94 138 97 141M100 128V143M112 126C110 133 106 138 103 141', hairDark, 1.5, 'opacity=".7"'));
    const lips = '#7c2f33', teeth = '#f7f0e8';
    const M = {
      smile: stroke(`M86 ${MY - 2}C92 ${MY + 4} 108 ${MY + 4} 114 ${MY - 3}`, LIP, 2.6) + stroke(`M94 ${MY + 7.5}Q100 ${MY + 9} 106 ${MY + 7}`, LIP, 1.6, 'opacity=".5"'),
      grin: shape(`M84 ${MY - 4}C92 ${MY - 1} 108 ${MY - 1} 116 ${MY - 5} 113 ${MY + 5} 106 ${MY + 8} 100 ${MY + 8}S87 ${MY + 5} 84 ${MY - 4}z`, lips) + shape(`M87 ${MY - 2.5}C94 ${MY - .5} 107 ${MY - .5} 113 ${MY - 3.5} 111 ${MY + 2} 106 ${MY + 4} 100 ${MY + 4}S89 ${MY + 2} 87 ${MY - 2.5}z`, teeth),
      laugh: shape(`M83 ${MY - 5}C92 ${MY - 2} 108 ${MY - 2} 117 ${MY - 6} 115 ${MY + 8} 107 ${MY + 13} 100 ${MY + 13}S85 ${MY + 8} 83 ${MY - 5}z`, '#4a151d') + shape(`M86 ${MY - 3.5}C94 ${MY - 1} 107 ${MY - 1} 114 ${MY - 4.5}L113 ${MY}C106 ${MY + 2} 94 ${MY + 2} 87.500 ${MY}z`, teeth) + shape(`M91 ${MY + 9}C96 ${MY + 4} 105 ${MY + 4} 109 ${MY + 8} 104 ${MY + 13} 96 ${MY + 13} 91 ${MY + 9}z`, '#b4555c'),
      calm: stroke(`M88 ${MY}C95 ${MY + 1} 105 ${MY + 1} 112 ${MY - .5}`, LIP, 2.6) + stroke(`M94 ${MY + 6}Q100 ${MY + 7.5} 106 ${MY + 5.5}`, LIP, 1.6, 'opacity=".45"'),
      smirk: stroke(`M88 ${MY + 1.5}C97 ${MY + 3} 107 ${MY + 1} 114 ${MY - 5}`, LIP, 2.6) + stroke(`M114.500 ${MY - 8}Q118 ${MY - 5} 116.500 ${MY - 1.5}`, LIP, 1.5, 'opacity=".6"'),
    };
    const mouth = M[L.mouth] || M.smile;
    add(L.facial === 'beard' ? `<ellipse cx="100" cy="${MY + 1}" rx="16" ry="${L.mouth === 'laugh' ? 9 : 5.5}" fill="${shadow}"/>` + mouth : mouth);
    if (L.facial === 'moustache' || L.facial === 'beard') add(shape(`M100 ${MY - 8}C94 ${MY - 12} 86 ${MY - 9} 79 ${MY + 1} 86 ${MY + 1} 95 ${MY} 100 ${MY - 4} 105 ${MY} 114 ${MY + 1} 121 ${MY + 1} 114 ${MY - 9} 106 ${MY - 12} 100 ${MY - 8}z`, hairPaint));
  }

  // Hair in front.
  if (!robot) {
    const H = {
      short: ['M59 86C54 50 68 27 102 27 134 27 146 52 141 86 138 80 136 72 133 65 124 60 116 54 111 48 98 58 80 60 68 62 65 70 62 78 59 86z', 'M74 48C84 38 98 34 110 36M92 52C102 48 108 44 112 40'],
      spiky: ['M59 88 57 58 66 60 64 38 77 46 82 24 94 38 104 18 113 37 127 25 127 44 141 40 136 59 144 60 141 88C138 78 136 70 132 64L122 56 114 64 104 54 94 63 84 56 74 66C66 70 62 78 59 88z', 'M80 40 84 52M102 32 101 48M122 40 117 52'],
      long: ['M57 104C50 58 62 27 100 27S150 58 143 104C140 84 134 66 112 46 98 66 66 74 57 104z', 'M108 34C90 40 72 56 65 80M116 38C128 48 136 62 139 80'],
      bun: ['M59 84C56 52 70 34 100 34S144 52 141 84C136 66 124 54 100 53 76 54 64 66 59 84z', 'M72 58C80 46 90 40 98 38M128 58C120 46 110 40 102 38'],
      side: ['M59 88C50 50 66 26 98 26 132 22 148 50 141 88 139 78 137 70 132 62 112 64 94 58 84 46 80 60 66 66 59 88z', 'M86 44C98 34 116 32 130 42M90 50C104 56 118 58 130 56'],
      afro: ['M60 82C62 58 74 47 100 47S138 58 140 82C146 60 134 36 100 36S54 60 60 82z', ''],
      mohawk: ['M88 56C82 34 86 14 104 8 118 16 120 36 112 56 104 50 96 50 88 56z', 'M96 46C94 32 98 22 104 16M106 46C108 36 108 28 107 20'],
      curly: ['M58 88C48 82 48 68 55 62 50 50 60 40 68 41 70 28 86 24 94 29 104 20 120 25 123 35 136 34 144 46 140 54 150 60 152 78 142 88 140 78 136 72 131 71 128 62 118 60 113 63 106 56 96 57 92 63 84 58 75 62 73 70 65 72 61 80 58 88z', 'M66 56C70 48 78 48 80 54M90 42C96 36 104 38 104 46M118 48C124 42 132 46 130 54'],
    };
    if (covered) {
      // What shows under a hat.
      if (L.hair !== 'none' && L.hair !== 'mohawk') add(shape('M60 66H70C68 76 67 84 65 92 61 86 59 76 60 66zM140 66H130C132 76 133 84 135 92 139 86 141 76 140 66z', hairPaint));
    } else if (H[L.hair]) add(shape(H[L.hair][0], hairPaint), stroke(H[L.hair][1], hairLight, 1.6, 'opacity=".55"'));
  }

  // Glasses.
  const frame = '#2a1a1c', shine = (x, y) => stroke(`M${x} ${y + 6} ${x + 6} ${y}`, '#fff', 1.6, 'opacity=".55"');
  if (L.glasses === 'round') add(...EX.map(x => `<circle cx="${x}" cy="${EY + 1}" r="13" fill="#fff" fill-opacity=".1" stroke="${BRASS}" stroke-width="2.400"/>`), stroke(`M96 ${EY - 1}Q100 ${EY - 5} 104 ${EY - 1}M70 ${EY - 1} 59 ${EY - 3}M130 ${EY - 1} 141 ${EY - 3}`, BRASS, 2.4), shine(75, 76), shine(109, 76));
  if (L.glasses === 'square') add(...[68, 103].map(x => `<rect x="${x}" y="${EY - 10}" width="29" height="21" rx="5" fill="#fff" fill-opacity=".1" stroke="${frame}" stroke-width="3.400"/>`), stroke(`M97 ${EY - 4}H103M68 ${EY - 5} 59 ${EY - 6}M132 ${EY - 5} 141 ${EY - 6}`, frame, 3.2), shine(73, 76), shine(108, 76));
  if (L.glasses === 'sun') add(shape(`M67 ${EY - 9}H97L96 ${EY + 2}C94 ${EY + 11} 86 ${EY + 14} 80 ${EY + 13} 71 ${EY + 12} 67 ${EY + 4} 67 ${EY - 9}zM133 ${EY - 9}H103L104 ${EY + 2}C106 ${EY + 11} 114 ${EY + 14} 120 ${EY + 13} 129 ${EY + 12} 133 ${EY + 4} 133 ${EY - 9}z`, P.down([0, '#1a1013'], [1, '#5a3a34'])), stroke(`M60 ${EY - 8}H140`, BRASS, 2.4), shine(74, 78), shine(110, 78));
  if (L.glasses === 'monocle') add(`<circle cx="117" cy="${EY + 1}" r="13" fill="#fff" fill-opacity=".14" stroke="${BRASS}" stroke-width="2.800"/>`, stroke(`M128 ${EY + 8}C138 104 134 130 128 156`, BRASS, 1.4), shine(109, 76));

  // Hats.
  const felt = P.across([0, '#4c4350'], [.4, '#2c2630'], [1, '#17131b']);
  if (L.hat === 'cap') add(shape('M57 66C54 36 72 22 100 22S146 36 143 66C116 58 84 58 57 66z', topPaint), stroke('M100 23C88 32 84 46 84 60M100 23C112 32 116 46 116 60', topDark, 1.4, 'opacity=".7"'), shape('M54 68C82 54 118 54 146 68 148 74 146 77 142 77 118 66 82 66 58 77 54 77 52 74 54 68z', topDark), `<circle cx="100" cy="22.500" r="3" fill="${topDark}"/>`);
  if (L.hat === 'beanie') add(shape('M58 62C54 32 72 16 100 16S146 32 142 62z', P.across([0, '#b04550'], [.4, '#8f2a3c'], [1, '#541424'])), stroke('M76 58C74 42 78 28 86 20M92 58C91 42 93 28 96 18M108 58C109 42 107 28 104 18M124 58C126 42 122 28 114 20', '#541424', 1.6, 'opacity=".7"'), shape('M56 55H144C147 60 147 68 144 73H56C53 68 53 60 56 55z', P.across([0, '#c25a63'], [.4, '#a03345'], [1, '#64192b'])), stroke([64, 72, 80, 88, 96, 104, 112, 120, 128, 136].map(x => `M${x} 58V70`).join(''), '#541424', 1.6, 'opacity=".6"'));
  if (L.hat === 'wizard') add(shape('M66 60C74 40 82 22 92 6 98 0 112 0 122 10 114 10 112 14 114 20 122 34 128 46 134 60z', P.across([0, '#6a5790'], [.4, '#483a6b'], [1, '#231a3a'])), shape('M36 64C60 50 140 50 164 64 150 76 128 68 100 68S50 76 36 64z', P.across([0, '#5d4b80'], [.5, '#3d305c'], [1, '#1f1733'])), shape('M68 54C86 48 114 48 132 54L134 61C114 55 86 55 66 61z', BRASS), shape('M100 24l2.400 6 6.200.5-4.700 4 1.500 6.200-5.400-3.400-5.400 3.400 1.500-6.200-4.700-4 6.200-.5z', BRASS));
  if (L.hat === 'crown') add(shape('M62 60 57 28 76 42 87 20 100 40 113 20 124 42 143 28 138 60C114 53 86 53 62 60z', P.across([0, '#c08a3c'], [.28, '#f4d592'], [.55, '#cb9543'], [1, '#7a4e22'])), stroke('M62 58C86 51 114 51 138 58', '#6f4620', 1.8), [[57, 27], [87, 19], [113, 19], [143, 27]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#f4d592"/>`).join(''), shape('M100 42l4 5.500-4 5.500-4-5.500z', '#8f2239'), shape('M79 46l3 4.500-3 4.500-3-4.500zM121 46l3 4.500-3 4.500-3-4.500z', '#34588c'));
  if (L.hat === 'grad') add(shape('M62 66V42H138V66C116 58 84 58 62 66z', felt), shape('M36 38 100 16 164 38 100 60z', P.across([0, '#57505e'], [.5, '#38323e'], [1, '#221d27'])), stroke('M100 38C124 38 144 40 150 48V70', BRASS, 2), shape('M147 68h6l2 15h-10z', BRASS), `<circle cx="100" cy="38" r="2.600" fill="${BRASS}"/>`);
  if (L.hat === 'band') add(shape('M60 58C84 49 116 49 140 58L141 69C116 60 84 60 59 69z', P.across([0, '#b04550'], [.4, '#8f2a3c'], [1, '#541424'])), stroke('M60 60C84 51 116 51 140 60', '#f3ede2', 1.4, 'opacity=".55"'));

  const round = P.clip('M100 0a100 100 0 1 0 0 200 100 100 0 1 0 0-200z');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="${size}" height="${size}" role="img" aria-label="Coach">${P.with(`<g clip-path="${round}">${out.join('')}</g><circle cx="100" cy="100" r="97.500" fill="none" stroke="${BRASS}" stroke-width="3"/>`)}</svg>`;
}

// ---------------------------------------------------------------- what the coach says
// {piece}, {sq}, {name} and {move} are filled in. Each personality has a few ways of saying each thing.
const P = {
  friendly: {
    hello: ['Hi, I’m {name}! Let’s have a good game. I’ll help you as we go.', 'Hello! {name} here. Play your best, and I’ll point out the big things.'],
    warn: ['Wait a moment!', 'Hold on, let’s check this.', 'Careful here!'],
    praise: ['Nice move!', 'Good one!', 'Well played!', 'That’s a smart move.'],
    great: ['Excellent! That’s the best move.', 'Wow, great find!', 'That took real thought!'],
    after: ['Oops, that one hurt.', 'Hmm, that wasn’t your best.', 'That gave me a chance.'],
    capture: ['I’ll take your {piece}.', 'Thanks, I’ll take that {piece}.'],
    check: ['Check! Keep your king safe.', 'Check! What will you do?'],
    castle: ['I’m castling to keep my king safe. You should castle too!', 'Castling: my king is tucked away now.'],
    develop: ['I’m bringing my {piece} into the game.', 'Developing my {piece}. Try to get yours out too!'],
    centre: ['I’m taking the centre with a pawn.', 'Pawns in the centre give my pieces room.'],
    threat: ['Watch out: your {piece} on {sq} is under attack.', 'Heads up! I’m attacking your {piece} on {sq}.'],
    promote: ['My pawn made it! It becomes a queen.'],
    win: ['You beat me! Great game, well done!', 'Congratulations, you won! I’m proud of you.'],
    lose: ['I won this time, but you’re getting better. Want to try again?', 'Good fight! Let’s review it and play again.'],
    draw: ['A draw! That was a close game.', 'It’s a draw. Well played!'],
  },
  strict: {
    hello: ['I am {name}. Concentrate. Every move counts.', '{name}. No careless moves today.'],
    warn: ['Stop.', 'No. Look again.', 'Think before you move.'],
    praise: ['Correct.', 'Acceptable.', 'Good.'],
    great: ['That is the best move. Keep it up.', 'Precise. Well done.'],
    after: ['That was a mistake.', 'Careless. You must check every move.'],
    capture: ['I take your {piece}.', 'Your {piece} was not protected.'],
    check: ['Check.', 'Check. Defend properly.'],
    castle: ['Castling. King safety first.'],
    develop: ['Developing my {piece}. Do the same.', 'My {piece} joins the game.'],
    centre: ['I control the centre.'],
    threat: ['Your {piece} on {sq} is attacked.', 'Look at your {piece} on {sq}.'],
    promote: ['Promotion. A new queen.'],
    win: ['You won. Good. Now do it again.', 'A win. You earned it.'],
    lose: ['You lost. Review your mistakes.', 'I win. Study the game and come back.'],
    draw: ['A draw. Not bad, not good.'],
  },
  funny: {
    hello: ['{name} in the house! Don’t worry, I only bite pawns.', 'Hi, I’m {name}. Let’s play! I promise not to flip the board.'],
    warn: ['Whoa whoa whoa!', 'Are you sure? Like, really sure?', 'Plot twist incoming!'],
    praise: ['Ooh, fancy!', 'Smooth move!', 'Look at you go!'],
    great: ['Did you just read my mind?!', 'Okay, chess genius alert!', 'That move deserves a trophy!'],
    after: ['Yikes. My pieces say thank you.', 'Oof. That one’s going in the blooper reel.'],
    capture: ['Nom nom, tasty {piece}!', 'Your {piece} is coming home with me.'],
    check: ['Check! Knock knock, your king’s home?', 'Check! Run, little king, run!'],
    castle: ['Castling! My king just moved into a fancy castle.'],
    develop: ['My {piece} is off to work.', 'Out you go, {piece}! Time to party.'],
    centre: ['Pawn to the middle, like the cool kids.'],
    threat: ['Psst, your {piece} on {sq} looks nervous.', 'Your {piece} on {sq} is in danger. Dun dun dun!'],
    promote: ['My pawn just got a big promotion. Queen time!'],
    win: ['You won?! I demand a rematch! (Well done.)', 'Victory is yours! I’ll be in the corner, crying.'],
    lose: ['I win! Victory dance time! Rematch?', 'Checkmate, my friend. Don’t worry, it happens to everyone.'],
    draw: ['A draw! Nobody wins, nobody cries.'],
  },
  calm: {
    hello: ['I am {name}. Breathe, and enjoy the game.', 'Hello. Take your time. There is no hurry.'],
    warn: ['Pause for a moment.', 'Let’s slow down.', 'Breathe, and look again.'],
    praise: ['Good.', 'A fine move.', 'Well chosen.'],
    great: ['A beautiful move.', 'Very good. You saw it clearly.'],
    after: ['That one slipped. Let it go and focus.', 'A mistake. Stay calm and continue.'],
    capture: ['I take the {piece}.'],
    check: ['Check.'],
    castle: ['I castle. A safe king is a calm king.'],
    develop: ['My {piece} comes out.'],
    centre: ['A pawn to the centre.'],
    threat: ['Your {piece} on {sq} is attacked.'],
    promote: ['My pawn becomes a queen.'],
    win: ['You won. Well played. Enjoy it.', 'A good win. You stayed focused.'],
    lose: ['The game is over. Learn from it, and play again.'],
    draw: ['A draw. A peaceful result.'],
  },
  hype: {
    hello: ['LADIES AND GENTLEMEN, it’s {name}! Let’s GO!', 'It’s GAME TIME! {name} is ready. Are YOU ready?!'],
    warn: ['WAIT WAIT WAIT!', 'HOLD IT RIGHT THERE!', 'DANGER ALERT!'],
    praise: ['YES! Great move!', 'OH, what a move!', 'Now we’re TALKING!'],
    great: ['UNBELIEVABLE! The best move on the board!', 'WHAT A SHOT! Incredible!'],
    after: ['OH NO! That’s a big mistake!', 'OUCH! The crowd goes silent!'],
    capture: ['AND I TAKE THE {piece}!', 'BOOM! Your {piece} is gone!'],
    check: ['CHECK! The king is under PRESSURE!', 'CHECK! Can you survive this?!'],
    castle: ['CASTLES! The king is SAFE!'],
    develop: ['HERE COMES MY {piece}!', 'The {piece} ENTERS THE BATTLE!'],
    centre: ['Pawn to the CENTRE! Big statement!'],
    threat: ['Your {piece} on {sq} is UNDER ATTACK!', 'DANGER for your {piece} on {sq}!'],
    promote: ['PROMOTION! A BRAND NEW QUEEN!'],
    win: ['YOU DID IT! WHAT A WIN! The crowd goes WILD!', 'VICTORY! CHAMPION PERFORMANCE!'],
    lose: ['AND THAT’S THE GAME! Better luck next time, champ!', 'It’s OVER! But what a fight! Rematch?!'],
    draw: ['IT’S A DRAW! What a battle!'],
  },
};
export function coachLine(personality, key, vars = {}, rnd = Math.random) {
  const set = (P[personality] || P.friendly)[key] || P.friendly[key];
  if (!set) return '';
  let s = set[Math.floor(rnd() * set.length)];
  for (const [k, v] of Object.entries(vars)) s = s.split('{' + k + '}').join(personality === 'hype' && (k === 'piece') ? String(v).toUpperCase() : v);
  return s;
}
