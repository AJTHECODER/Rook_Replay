// Your coach: a coach the player builds (look, name, personality, strength, style, how much it helps) and then
// plays against on the main page. Shared by the coach builder (/coach) and the play page.
// The characters are drawn here from simple shapes: every coach is the player's own creation.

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
    personality: PERSONALITIES[c.personality] ? c.personality : D.personality,
    style: STYLES[c.style] ? c.style : D.style,
    talk: TALK[c.talk] ? c.talk : D.talk,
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
const shade = (hex, amt) => {
  const n = parseInt(hex.slice(1), 16);
  const f = v => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join('');
};
let uid = 0;
export function coachSvg(look, size = 120) {
  const L = Object.assign({}, DEFAULT_COACH.look, look || {});
  const robot = L.kind === 'robot';
  const skin = robot ? (OPTIONS.metal.includes(L.skin) ? L.skin : OPTIONS.metal[OPTIONS.skin.indexOf(L.skin)] || OPTIONS.metal[0]) : L.skin;
  const skinD = shade(skin, -0.12), hc = L.hairColor, hcD = shade(hc, -0.15), tc = L.topColor, tcD = shade(tc, -0.15);
  const ink = '#1d1d22', id = 'cc' + (++uid);
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="${size}" height="${size}" role="img" aria-label="Coach">`);
  out.push(`<defs><clipPath id="${id}"><circle cx="100" cy="100" r="100"/></clipPath></defs><g clip-path="url(#${id})">`);
  out.push(`<rect width="200" height="200" fill="${L.bg}"/><circle cx="100" cy="100" r="86" fill="${shade(L.bg, 0.08)}"/>`);
  // Behind the head: long hair, big round hair, bun, wizard hat back.
  if (!robot && !['wizard', 'beanie', 'cap', 'grad'].includes(L.hat)) {
    if (L.hair === 'long') out.push(`<path d="M48 100 Q44 40 100 40 Q156 40 152 100 L156 168 Q128 176 118 160 L118 120 L82 120 L82 160 Q72 176 44 168 Z" fill="${hc}"/>`);
    if (L.hair === 'afro') out.push(`<circle cx="100" cy="80" r="62" fill="${hc}"/>`);
    if (L.hair === 'bun') out.push(`<circle cx="100" cy="38" r="17" fill="${hc}"/><circle cx="100" cy="38" r="17" fill="none" stroke="${hcD}" stroke-width="2"/>`);
  }
  if (!robot && (L.hat === 'beanie' || L.hat === 'cap') && L.hair === 'long') out.push(`<path d="M50 96 L46 166 Q72 174 82 160 L82 110 Z M150 96 L154 166 Q128 174 118 160 L118 110 Z" fill="${hc}"/>`);
  // Body.
  const body = `M18 206 Q22 160 64 150 Q100 142 136 150 Q178 160 182 206 Z`;
  out.push(`<path d="${body}" fill="${tc}"/>`);
  if (L.top === 'hoodie') {
    out.push(`<path d="M58 152 Q100 186 142 152 Q138 138 100 138 Q62 138 58 152 Z" fill="${tcD}"/>`);
    out.push(`<path d="M88 168 L86 194 M112 168 L114 194" stroke="#f2f2f2" stroke-width="3" stroke-linecap="round"/>`);
  }
  out.push(`<rect x="86" y="128" width="28" height="28" rx="8" fill="${skinD}"/>`); // neck
  if (L.top === 'tshirt') out.push(`<path d="M80 150 Q100 170 120 150" fill="none" stroke="${tcD}" stroke-width="4"/>`);
  if (L.top === 'suit') {
    out.push(`<path d="M80 150 L100 200 L120 150 Q100 158 80 150 Z" fill="#f7f7f7"/>`);
    out.push(`<path d="M100 160 L94 168 L100 196 L106 168 Z" fill="#c0392b"/><path d="M95 156 L105 156 L102 163 L98 163 Z" fill="#a93226"/>`);
    out.push(`<path d="M80 150 L96 196 L70 160 Z M120 150 L104 196 L130 160 Z" fill="${tcD}"/>`);
  }
  if (L.top === 'sweater') {
    out.push(`<path d="M78 150 Q100 166 122 150" fill="none" stroke="${tcD}" stroke-width="6"/>`);
    // A small rook on the chest.
    out.push(`<g transform="translate(124 168) scale(.55)" fill="#ffffff" opacity=".9"><path d="M-14 -16 h6 v5 h5 v-5 h6 v5 h5 v-5 h6 v10 l-4 4 v14 l4 4 v4 h-30 v-4 l4 -4 v-14 l-4 -4 Z"/></g>`);
  }
  if (L.top === 'hoodie') out.push(`<path d="M78 150 Q100 168 122 150" fill="none" stroke="${tcD}" stroke-width="3"/>`);
  // Ears / bolts.
  if (robot) out.push(`<rect x="44" y="84" width="12" height="22" rx="4" fill="${skinD}"/><rect x="144" y="84" width="12" height="22" rx="4" fill="${skinD}"/>`);
  else out.push(`<ellipse cx="54" cy="96" rx="9" ry="12" fill="${skinD}"/><ellipse cx="146" cy="96" rx="9" ry="12" fill="${skinD}"/>`);
  // Head.
  if (robot) {
    out.push(`<line x1="100" y1="46" x2="100" y2="26" stroke="${skinD}" stroke-width="4"/><circle cx="100" cy="24" r="7" fill="#eb5757"/>`);
    out.push(`<rect x="54" y="46" width="92" height="94" rx="20" fill="${skin}"/><rect x="54" y="46" width="92" height="94" rx="20" fill="none" stroke="${skinD}" stroke-width="3"/>`);
    out.push(`<circle cx="64" cy="58" r="3" fill="${skinD}"/><circle cx="136" cy="58" r="3" fill="${skinD}"/><circle cx="64" cy="128" r="3" fill="${skinD}"/><circle cx="136" cy="128" r="3" fill="${skinD}"/>`);
  } else if (L.face === 'oval') out.push(`<ellipse cx="100" cy="94" rx="44" ry="52" fill="${skin}"/>`);
  else if (L.face === 'square') out.push(`<rect x="55" y="46" width="90" height="96" rx="26" fill="${skin}"/>`);
  else out.push(`<circle cx="100" cy="94" r="47" fill="${skin}"/>`);
  // Cheeks.
  if (!robot) out.push(`<circle cx="72" cy="112" r="7" fill="#ff7b7b" opacity=".25"/><circle cx="128" cy="112" r="7" fill="#ff7b7b" opacity=".25"/>`);
  // Eyes and brows.
  const ex = [82, 118], ey = 94;
  if (robot) {
    const glow = L.eyes === 'happy' || L.eyes === 'calm' ? null : '#6ff7ff';
    out.push(`<rect x="66" y="80" width="68" height="26" rx="10" fill="#1d2430"/>`);
    if (glow) for (const x of ex) out.push(L.eyes === 'wink' && x === 118 ? `<path d="M110 94 h16" stroke="${glow}" stroke-width="4" stroke-linecap="round"/>` : `<rect x="${x - 7}" y="86" width="14" height="${L.eyes === 'big' ? 16 : 12}" rx="4" fill="${glow}"/>`);
    else for (const x of ex) out.push(`<path d="M${x - 8} 97 Q${x} ${L.eyes === 'happy' ? 86 : 96} ${x + 8} 97" fill="none" stroke="#6ff7ff" stroke-width="4" stroke-linecap="round"/>`);
  } else {
    const brow = L.eyes === 'sharp' ? [`M70 76 L92 82`, `M130 76 L108 82`] : [`M72 80 Q82 74 92 79`, `M108 79 Q118 74 128 80`];
    for (const d of brow) out.push(`<path d="${d}" fill="none" stroke="${robot ? ink : hcD === '#000000' ? '#333' : hcD}" stroke-width="4" stroke-linecap="round"/>`);
    const dot = x => `<circle cx="${x}" cy="${ey}" r="5.5" fill="${ink}"/><circle cx="${x + 2}" cy="${ey - 2}" r="1.8" fill="#fff"/>`;
    const arc = x => `<path d="M${x - 7} ${ey + 2} Q${x} ${ey - 7} ${x + 7} ${ey + 2}" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>`;
    if (L.eyes === 'dots' || L.eyes === 'sharp') out.push(dot(ex[0]), dot(ex[1]));
    else if (L.eyes === 'big') for (const x of ex) out.push(`<ellipse cx="${x}" cy="${ey}" rx="9" ry="11" fill="#fff"/><circle cx="${x + 1}" cy="${ey + 1}" r="5.5" fill="${ink}"/><circle cx="${x + 3}" cy="${ey - 2}" r="2" fill="#fff"/>`);
    else if (L.eyes === 'happy') out.push(arc(ex[0]), arc(ex[1]));
    else if (L.eyes === 'wink') out.push(dot(ex[0]), arc(ex[1]));
    else if (L.eyes === 'calm') for (const x of ex) out.push(`<path d="M${x - 7} ${ey} Q${x} ${ey + 5} ${x + 7} ${ey}" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>`);
    // Nose.
    out.push(`<path d="M100 100 Q96 110 101 112" fill="none" stroke="${skinD}" stroke-width="3" stroke-linecap="round"/>`);
  }
  // Mouth.
  const my = robot ? 120 : 122;
  if (robot) {
    out.push(`<rect x="80" y="${my - 6}" width="40" height="12" rx="4" fill="#1d2430"/>`);
    for (let x = 86; x <= 114; x += 7) out.push(`<line x1="${x}" y1="${my - 4}" x2="${x}" y2="${my + 4}" stroke="${L.mouth === 'calm' ? '#55606e' : '#6ff7ff'}" stroke-width="2"/>`);
  } else if (L.mouth === 'smile') out.push(`<path d="M86 ${my} Q100 ${my + 12} 114 ${my}" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>`);
  else if (L.mouth === 'grin') out.push(`<path d="M84 ${my - 2} Q100 ${my + 18} 116 ${my - 2} Z" fill="#7a1f2b"/><path d="M86 ${my - 1} L114 ${my - 1} L111 ${my + 4} L89 ${my + 4} Z" fill="#fff"/>`);
  else if (L.mouth === 'laugh') out.push(`<path d="M84 ${my - 4} Q100 ${my + 24} 116 ${my - 4} Z" fill="#7a1f2b"/><ellipse cx="100" cy="${my + 9}" rx="8" ry="4" fill="#ef6f86"/>`);
  else if (L.mouth === 'calm') out.push(`<path d="M90 ${my + 2} L110 ${my + 2}" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>`);
  else if (L.mouth === 'smirk') out.push(`<path d="M88 ${my + 3} Q104 ${my + 6} 114 ${my - 3}" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>`);
  // Facial hair.
  if (!robot) {
    if (L.facial === 'moustache') out.push(`<path d="M84 ${my - 6} Q92 ${my - 14} 100 ${my - 8} Q108 ${my - 14} 116 ${my - 6} Q108 ${my - 2} 100 ${my - 5} Q92 ${my - 2} 84 ${my - 6} Z" fill="${hc}"/>`);
    if (L.facial === 'beard') out.push(`<path d="M54 98 Q56 150 100 152 Q144 150 146 98 Q140 128 120 132 Q100 140 80 132 Q60 128 54 98 Z" fill="${hc}"/><path d="M86 ${my - 6} Q100 ${my - 13} 114 ${my - 6} Q100 ${my - 3} 86 ${my - 6} Z" fill="${hc}"/>`);
    if (L.facial === 'goatee') out.push(`<path d="M90 ${my + 10} Q100 ${my + 26} 110 ${my + 10} Q100 ${my + 14} 90 ${my + 10} Z" fill="${hc}"/>`);
  }
  // Hair (front).
  const capHats = ['cap', 'beanie', 'wizard', 'grad'];
  if (!robot && !capHats.includes(L.hat)) {
    const H = {
      short: `M52 98 Q48 42 100 42 Q152 42 148 98 Q142 70 100 66 Q60 70 52 98 Z`,
      spiky: `M53 94 L56 58 L69 66 L74 42 L88 58 L100 34 L112 58 L126 42 L131 66 L144 58 L147 94 Q140 70 100 66 Q60 70 53 94 Z`,
      long: `M50 104 Q46 40 100 40 Q154 40 150 104 Q144 76 128 66 Q108 74 80 68 Q58 76 50 104 Z`,
      bun: `M52 96 Q50 46 100 46 Q150 46 148 96 Q142 70 100 66 Q60 70 52 96 Z`,
      side: `M51 98 Q46 42 104 42 Q154 44 149 98 Q146 72 126 64 Q98 78 60 70 Q54 82 51 98 Z`,
      afro: `M52 94 Q54 52 100 50 Q146 52 148 94 Q140 70 100 68 Q60 70 52 94 Z`,
      mohawk: `M90 70 Q86 30 100 22 Q114 30 110 70 Q100 64 90 70 Z`,
    };
    if (L.hair === 'curly') {
      out.push(`<path d="M54 92 Q54 50 100 48 Q146 50 146 92 Q140 70 100 68 Q60 70 54 92 Z" fill="${hc}"/>`);
      for (let a = 190; a <= 350; a += 20) {
        const r = Math.PI * a / 180;
        out.push(`<circle cx="${(100 + 46 * Math.cos(r)).toFixed(1)}" cy="${(90 + 46 * Math.sin(r)).toFixed(1)}" r="12" fill="${hc}"/>`);
      }
    } else if (H[L.hair]) out.push(`<path d="${H[L.hair]}" fill="${hc}"/>`);
  }
  // Glasses.
  const gl = '#1d1d22';
  if (L.glasses === 'round') out.push(`<circle cx="82" cy="94" r="13" fill="none" stroke="${gl}" stroke-width="3.5"/><circle cx="118" cy="94" r="13" fill="none" stroke="${gl}" stroke-width="3.5"/><path d="M95 94 Q100 90 105 94 M69 92 L56 88 M131 92 L144 88" stroke="${gl}" stroke-width="3.5" fill="none"/>`);
  if (L.glasses === 'square') out.push(`<rect x="67" y="83" width="30" height="22" rx="5" fill="none" stroke="${gl}" stroke-width="3.5"/><rect x="103" y="83" width="30" height="22" rx="5" fill="none" stroke="${gl}" stroke-width="3.5"/><path d="M97 92 L103 92 M67 90 L56 88 M133 90 L144 88" stroke="${gl}" stroke-width="3.5"/>`);
  if (L.glasses === 'sun') out.push(`<path d="M64 84 H98 V96 Q96 108 82 108 Q66 108 64 96 Z M102 84 H136 V96 Q134 108 120 108 Q104 108 102 96 Z" fill="#11151b"/><path d="M98 88 L102 88 M64 88 L56 86 M136 88 L144 86" stroke="#11151b" stroke-width="3.5"/><path d="M70 88 L78 88" stroke="#fff" stroke-width="2" opacity=".5"/>`);
  if (L.glasses === 'monocle') out.push(`<circle cx="118" cy="94" r="13" fill="rgba(255,255,255,.15)" stroke="#d4a017" stroke-width="3.5"/><path d="M128 104 Q138 130 132 150" fill="none" stroke="#d4a017" stroke-width="2"/>`);
  // Hats.
  if (L.hat === 'cap') out.push(`<path d="M50 84 Q50 34 100 34 Q150 34 150 84 Z" fill="${shade(L.topColor, 0)}"/><path d="M48 84 Q100 72 152 84 L156 92 Q100 82 44 92 Z" fill="${tcD}"/><circle cx="100" cy="36" r="4" fill="${tcD}"/>`);
  if (L.hat === 'beanie') out.push(`<path d="M50 86 Q50 30 100 30 Q150 30 150 86 Z" fill="#eb5757"/><rect x="46" y="74" width="108" height="16" rx="8" fill="#c0392b"/><circle cx="100" cy="28" r="10" fill="#f2f2f2"/>`);
  if (L.hat === 'wizard') {
    out.push(`<path d="M58 78 L104 0 L142 78 Z" fill="#5b3fa0"/><ellipse cx="100" cy="78" rx="58" ry="10" fill="#4a3286"/>`);
    out.push(`<path d="M96 40 l3 7 7 1 -5 5 1 7 -6 -3 -6 3 1 -7 -5 -5 7 -1 Z" fill="#f2c94c"/><circle cx="118" cy="60" r="3" fill="#f2c94c"/><circle cx="84" cy="64" r="2.5" fill="#f2c94c"/>`);
  }
  if (L.hat === 'crown') out.push(`<path d="M62 64 L60 34 L76 50 L88 28 L100 48 L112 28 L124 50 L140 34 L138 64 Z" fill="#f2c94c" stroke="#c99a1e" stroke-width="2"/><circle cx="100" cy="56" r="4" fill="#eb5757"/><circle cx="80" cy="58" r="3" fill="#2f80ed"/><circle cx="120" cy="58" r="3" fill="#27ae60"/>`);
  if (L.hat === 'grad') out.push(`<path d="M58 70 Q58 50 100 50 Q142 50 142 70 L142 78 Q100 70 58 78 Z" fill="#222831"/><path d="M40 52 L100 30 L160 52 L100 72 Z" fill="#2d333d"/><path d="M150 52 L150 80" stroke="#f2c94c" stroke-width="3"/><circle cx="150" cy="82" r="4" fill="#f2c94c"/>`);
  if (L.hat === 'band') out.push(`<rect x="50" y="64" width="100" height="11" rx="5" fill="#eb5757"/><path d="M146 68 L162 60 M146 72 L160 78" stroke="#eb5757" stroke-width="5" stroke-linecap="round"/>`);
  out.push('</g></svg>');
  return out.join('');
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
