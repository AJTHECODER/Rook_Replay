// Story mode (/story): one island at a time. The games are played on the board (/board?story=<island>), and the server
// counts the islands won from the saved games. What the islands and bosses are is in story-data.js.
import { STORY, localStory, setLocalStory } from './story-data.js';
import { island, ship } from './story-art.js';
import { sendUnsaved } from './unsaved.js';

const inText = s => s.name.replace(/^The /, 'the ');
const root = document.getElementById('story'), $ = id => document.getElementById(id), LAST = STORY.length - 1;
// How many wins this browser has already shown the player on this page; nothing yet for someone new to the story.
const SHOWN = 'cb-story-shown';
let shown = null; try { const v = parseInt(localStorage.getItem(SHOWN), 10); if (v >= 0) shown = v; } catch (e) {}
const show = n => { shown = n; try { localStorage.setItem(SHOWN, String(n)); } catch (e) {} };

let won = 0;
let view = null; // { kind: 'intro' | 'freed' | 'boss', i }
async function progress(body) {
  const r = await fetch('/api/story', { credentials: 'same-origin', ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  if (r.status === 401) return null;
  if (!r.ok) throw new Error('story');
  return (await r.json()).won;
}
async function load() {
  await sendUnsaved(); // a win that could not be saved at the time
  const mine = localStory(), n = await progress();
  if (n == null) { won = mine; return; }
  // Someone who played without an account first keeps the islands they won.
  won = mine > n ? await progress({ won: mine }) : n;
  if (mine) setLocalStory(0);
}

// The night around the island: the moon, stars and far hills above the horizon, and the moon's light on the water below it.
const STARS = [[60, 40], [150, 96], [215, 28], [330, 70], [392, 22], [455, 104], [505, 44], [742, 30], [800, 84], [880, 24], [948, 60], [1030, 100], [1090, 34], [1165, 72], [1230, 26]];
const cloud = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k} ${k * .8})" fill="var(--cloud)" opacity=".5"><path d="M0 0C30-10 60-6 82-14 120-26 150-10 178-12 214-14 236-4 262 0 210 8 60 10 0 0z"/><path d="M60 14C100 6 150 10 200 8 180 18 100 22 60 14z"/></g>`;
const wave = (x, y) => `<path d="M${x} ${y}h52M${x + 24} ${y + 9}h46" fill="none" stroke="var(--cloud)" stroke-width="3" stroke-linecap="round" opacity=".55"/>`;
const sky = moon => `<svg class="sky" viewBox="0 0 1280 190" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><radialGradient id="moonlight"><stop stop-color="var(--sun-moon)" stop-opacity=".5"/><stop offset="1" stop-color="var(--sun-moon)" stop-opacity="0"/></radialGradient></defs>
  <g fill="var(--on-sea)">${STARS.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1.2 : 1.9}" opacity="${i % 2 ? .5 : .85}"/>`).join('')}</g>
  <circle cx="${moon}" cy="74" r="130" fill="url(#moonlight)"/><circle cx="${moon}" cy="74" r="30" fill="var(--sun-moon)"/><g fill="var(--sky-2)" opacity=".16"><circle cx="${moon - 9}" cy="66" r="7"/><circle cx="${moon + 8}" cy="82" r="9"/><circle cx="${moon + 10}" cy="62" r="4"/></g>
  ${cloud(40, 78, .9)}${cloud(moon - 60, 96, .8)}${cloud(930, 52, 1)}<path d="M0 190V170C60 158 96 140 150 144 210 148 240 168 300 166 340 164 380 180 420 190zM860 190C920 170 960 172 1010 150 1060 132 1100 146 1150 140 1200 136 1240 150 1280 146V190z" fill="var(--far-land)"/></svg>
  <svg class="sea" viewBox="0 0 1280 370" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><g stroke="var(--sun-moon)" stroke-linecap="round" stroke-width="3">${[34, 22, 52, 30, 66, 40, 78, 34, 60, 26, 44].map((w, i) => `<path d="M${moon - w + (i % 3 - 1) * 9} ${10 + i * i * 1.7 + i * 10}h${2 * w}" opacity="${(.5 - i * .04).toFixed(2)}"/>`).join('')}</g></svg>`;
// Where things are in the picture: [x, y, size]. at: the point the speech bubble belongs to.
const WIDE = { box: '40 10 1200 570', ship: [280, 460, 1.12], isle: [800, 388, 1.42], waves: [[90, 300], [1130, 330], [560, 545]], moon: 560, away: '1100px' };
const TALL = { box: '-215 -240 430 620', ship: [-46, 300, .82], isle: [0, 0, 1], waves: [[-200, 190], [120, 250]], moon: 552, away: '420px' };

function page() {
  const { kind, i } = view, S = STORY[i], here = (href, text) => `<a class="btn primary" href="${href}">${text}</a>`, next = text => `<button class="btn primary" id="go" type="button">${text}</button>`;
  if (kind === 'intro') return { says: 'Your crew is mine now! Come and get them, if you can.', who: 'boss', small: 'Win them back, one island at a time.', title: 'The Storm King took your crew', button: next('Set sail') };
  if (kind === 'freed') return { says: S.free, who: 'crew', small: `You beat ${inText(S)}`, title: i < LAST ? `Your ${S.piece} is back on board` : 'Your whole crew is home', button: i < LAST ? next(`Sail to ${STORY[i + 1].place}`) : here('/playing', 'Back to Just play'), steps: i === LAST };
  return { says: S.hi, who: 'boss', small: `Island ${i + 1} of ${STORY.length} · ${i < won ? 'Won' : `Level ${S.elo}`}`, title: S.place, button: here(`/board?story=${i + 1}`, i < won ? 'Play again' : `Play ${inText(S)}`), steps: true };
}
function render(landing) {
  const { kind, i } = view, p = page(), tall = innerWidth < innerHeight, L = tall ? TALL : WIDE, put = ([x, y, k]) => `translate(${x} ${y}) scale(${k})`;
  const step = (to, sign, label) => p.steps && to >= 0 && to <= Math.min(won, LAST) ? `<button class="step" type="button" data-to="${to}" aria-label="${label}">${sign}</button>` : '';
  root.className = `${tall ? 'tall' : 'wide'} ${p.who}-says${landing ? ' landing' : ''}`;
  root.style.setProperty('--away', L.away);
  root.innerHTML = `${sky(L.moon)}<p id="says">${p.says}</p>
    <svg id="scene" viewBox="${L.box}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${L.waves.map(w => wave(...w)).join('')}<g id="isle"><g transform="${put(L.isle)}">${island(i, kind === 'freed' ? null : STORY[i].piece)}</g></g><g id="ship"><g transform="${put(L.ship)}">${ship(STORY.slice(0, won).map(s => s.letter))}</g></g></svg>
    <div id="bar">${step(i - 1, '‹', 'The island before')}<div class="t"><h1>${p.title}</h1><p>${p.small}</p></div>${step(i + 1, '›', 'The next island')}${p.button}</div>`;
  if (!tall) place(p.who);
  if ($('go')) $('go').onclick = sail;
  for (const b of root.querySelectorAll('.step')) b.onclick = () => { view = { kind: 'boss', i: +b.dataset.to }; render(); };
}
// Puts the bubble beside the boss's head, or above the ship when the crew speaks.
function place(who) {
  const at = (x, y) => new DOMPoint(x, y).matrixTransform($('scene').getScreenCTM()), box = root.getBoundingClientRect(), b = $('says'), w = b.offsetWidth, h = b.offsetHeight;
  const p = who === 'boss' ? at(960, 190) : at(280, 180), x = p.x - box.left - (who === 'boss' ? 0 : w / 2), y = p.y - box.top - h;
  b.style.left = Math.max(8, Math.min(x, box.width - w - 8)) + 'px'; b.style.top = Math.max(8, y) + 'px';
}
function sail() {
  const go = () => { view = { kind: 'boss', i: Math.min(won, LAST) }; show(won); render(true); };
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return go();
  root.classList.remove('landing'); root.classList.add('sailing'); $('go').disabled = true;
  setTimeout(go, 900);
}
function open() {
  if (!won && shown == null) view = { kind: 'intro', i: LAST };
  else if (shown != null && shown < won) { view = { kind: 'freed', i: won - 1 }; show(won); }
  else { view = { kind: won > LAST ? 'freed' : 'boss', i: Math.min(won, LAST) }; show(won); }
  render();
}
let size = '';
addEventListener('resize', () => { const s = innerWidth + 'x' + innerHeight; if (s !== size && view && !root.classList.contains('sailing')) { size = s; render(); } });
addEventListener('pageshow', e => { if (e.persisted) location.reload(); }); // back from a game: the win may count now
load().then(open, e => { root.innerHTML = '<div id="scene"></div><div id="bar"><div class="t"><h1>Chess story mode</h1><p>Your islands are not loading. ' + (e.message === 'story' ? 'Nothing is lost. Please try again in a few minutes.' : 'Check your internet connection and open the page again.') + '</p></div></div>'; });
