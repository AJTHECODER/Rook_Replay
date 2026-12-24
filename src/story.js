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

const cloud = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})" fill="var(--cloud)"><circle r="24"/><circle cx="32" cy="-14" r="32"/><circle cx="68" cy="0" r="24"/><path d="M0 0h68v24H0z"/></g>`;
const wave = (x, y) => `<path d="M${x} ${y}q14-12 28 0t28 0" fill="none" stroke="#f2fbfa" stroke-width="5" stroke-linecap="round" opacity=".5"/>`;
const SKY = `<svg class="sky" viewBox="0 0 1280 190" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><circle cx="1100" cy="62" r="32" fill="var(--sun-moon)"/><path d="M0 190q90-60 220-20 60-30 130 20zM900 190q120-60 380-14v14z" fill="var(--far-land)"/>${cloud(130, 74, .8)}${cloud(860, 60, .5)}</svg>`;
// Where things are in the picture: [x, y, size]. at: the point the speech bubble belongs to.
const WIDE = { box: '40 10 1200 570', ship: [300, 460, 1.12], isle: [800, 388, 1.42], waves: [[90, 300], [1130, 330], [560, 515]], away: '1100px' };
const TALL = { box: '-215 -240 430 620', ship: [-46, 300, .82], isle: [0, 0, 1], waves: [[-200, 190], [140, 250]], away: '420px' };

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
  root.innerHTML = `${SKY}<p id="says">${p.says}</p>
    <svg id="scene" viewBox="${L.box}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${L.waves.map(w => wave(...w)).join('')}<g id="isle"><g transform="${put(L.isle)}">${island(i, kind === 'freed' ? null : STORY[i].piece)}</g></g><g id="ship"><g transform="${put(L.ship)}">${ship(STORY.slice(0, won).map(s => s.letter))}</g></g></svg>
    <div id="bar">${step(i - 1, '‹', 'The island before')}<div class="t"><h1>${p.title}</h1><p>${p.small}</p></div>${step(i + 1, '›', 'The next island')}${p.button}</div>`;
  if (!tall) place(p.who);
  if ($('go')) $('go').onclick = sail;
  for (const b of root.querySelectorAll('.step')) b.onclick = () => { view = { kind: 'boss', i: +b.dataset.to }; render(); };
}
// Puts the bubble beside the boss's head, or above the ship when the crew speaks.
function place(who) {
  const at = (x, y) => new DOMPoint(x, y).matrixTransform($('scene').getScreenCTM()), box = root.getBoundingClientRect(), b = $('says'), w = b.offsetWidth, h = b.offsetHeight;
  const p = who === 'boss' ? at(960, 190) : at(300, 180), x = p.x - box.left - (who === 'boss' ? 0 : w / 2), y = p.y - box.top - h;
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
load().then(open, () => { root.innerHTML = '<div id="bar"><div class="t"><h1>The story could not be opened</h1><p>Check your internet connection and open the page again.</p></div></div>'; });
