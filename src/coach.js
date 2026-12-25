// CheckBlitz coach builder (/coach): design your coach, then play against it on the main page (/board?coach=<colour>).
import { OPTIONS, PERSONALITIES, STYLES, TALK, DEFAULT_COACH, cleanCoach, loadCoach, saveCoachLocal, syncCoachFromServer, saveCoachToServer, waitingCoach, coachSvg, coachLine, tone } from './coach-avatar.js';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let coach = loadCoach() || cleanCoach(JSON.parse(JSON.stringify(DEFAULT_COACH)));
let tab = 'face', loggedIn = null, saveTimer = null;

const TABS = [
  ['face', '🙂 Face', ['kind', 'face', 'skin']],
  ['hair', '💇 Hair', ['hair', 'hairColor', 'facial']],
  ['eyes', '👀 Eyes & mouth', ['eyes', 'mouth']],
  ['extras', '🎩 Hats & glasses', ['hat', 'glasses']],
  ['clothes', '👕 Clothes', ['top', 'topColor', 'bg']],
];
const LABEL = { kind: 'Type', face: 'Face shape', skin: 'Skin', hair: 'Hair style', hairColor: 'Hair colour', facial: 'Facial hair', eyes: 'Eyes', mouth: 'Mouth',
  hat: 'Hat', glasses: 'Glasses', top: 'Clothes', topColor: 'Clothes colour', bg: 'Background' };
const COLOUR_KEYS = ['skin', 'hairColor', 'topColor', 'bg'];
const ROBOT_SKIP = ['face', 'hair', 'hairColor', 'facial'];

function eloWords(e) {
  return e <= 400 ? 'just learning' : e <= 800 ? 'beginner' : e <= 1200 ? 'improving player' : e <= 1600 ? 'club player'
    : e <= 2000 ? 'strong club player' : e <= 2400 ? 'expert' : 'grandmaster level';
}

// ---------------------------------------------------------------- drawing the page
function renderPreview() {
  $('pv-av').innerHTML = coachSvg(coach.look, 200);
  $('pv-name').textContent = coach.name;
  const p = PERSONALITIES[coach.personality];
  $('pv-tags').innerHTML = [`${p.icon} ${p.name}`, `${coach.elo} Elo`, STYLES[coach.style].name].map(t => `<span class="tag">${esc(t)}</span>`).join('');
  $('pv-play').textContent = `▶ Play ${coach.name}`;
}
function sayHello() { $('pv-say').textContent = coachLine(coach.personality, 'hello', { name: coach.name }); }

function renderLook() {
  $('look-tabs').innerHTML = TABS.map(([k, label]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${label}</button>`).join('');
  const robot = coach.look.kind === 'robot';
  const keys = TABS.find(t => t[0] === tab)[2].filter(k => !(robot && ROBOT_SKIP.includes(k)));
  let html = '';
  for (const k of keys) {
    html += `<label class="fl">${LABEL[k]}${k === 'skin' && robot ? ' (metal)' : ''}</label><div class="opts">`;
    if (COLOUR_KEYS.includes(k)) {
      const list = k === 'skin' && robot ? OPTIONS.metal : OPTIONS[k];
      html += list.map(c => `<button class="sw${coach.look[k] === c ? ' on' : ''}" data-k="${k}" data-v="${c}" style="background:${tone(c)}" aria-label="${LABEL[k]} ${c}"></button>`).join('');
    } else {
      html += OPTIONS[k].map(([v, name]) => {
        const look = Object.assign({}, coach.look, { [k]: v });
        if (k === 'kind' && v === 'robot' && OPTIONS.skin.includes(look.skin)) look.skin = OPTIONS.metal[0];
        if (k === 'kind' && v === 'person' && OPTIONS.metal.includes(look.skin)) look.skin = OPTIONS.skin[1];
        return `<button class="thumb${coach.look[k] === v ? ' on' : ''}" data-k="${k}" data-v="${v}">${coachSvg(look, 54)}<span>${esc(name)}</span></button>`;
      }).join('');
    }
    html += '</div>';
  }
  if (robot && tab === 'hair') html += '<p class="muted small" style="margin:0">Robots don’t have hair. Choose a hat in “Hats &amp; glasses” instead!</p>';
  $('look-body').innerHTML = html;
}
function renderPersonality() {
  $('c-pers').innerHTML = Object.entries(PERSONALITIES).map(([k, p]) =>
    `<button data-p="${k}" class="${coach.personality === k ? 'on' : ''}"><b>${p.icon} ${p.name}</b><span class="d">${esc(p.desc)}</span><i>“${esc(coachLine(k, 'praise', {}, () => 0))}”</i></button>`).join('');
}
function renderStrength() {
  $('c-elo').value = coach.elo;
  $('c-elo-v').textContent = coach.elo + ' Elo';
  $('c-elo-d').textContent = '· ' + eloWords(coach.elo);
  $('c-style').innerHTML = Object.entries(STYLES).map(([k, s]) => `<button class="chip${coach.style === k ? ' on' : ''}" data-s="${k}">${esc(s.name)}</button>`).join('');
  $('c-style-d').textContent = STYLES[coach.style].desc;
}
function renderHelp() {
  for (const k of ['warn', 'rate', 'after', 'explain', 'praise']) $('h-' + k).checked = !!coach.help[k];
  $('c-talk').innerHTML = Object.entries(TALK).map(([k, t]) => `<button class="chip${coach.talk === k ? ' on' : ''}" data-t="${k}">${esc(t)}</button>`).join('');
}
function renderAll() { $('c-name').value = coach.name; renderPreview(); renderLook(); renderPersonality(); renderStrength(); renderHelp(); }

// ---------------------------------------------------------------- saving
function changed() {
  coach = cleanCoach(coach);
  saveCoachLocal(coach, true);
  renderPreview();
  clearTimeout(saveTimer);
  $('pv-saved').textContent = 'Saving…';
  saveTimer = setTimeout(pushSave, 700);
}
async function pushSave() {
  clearTimeout(saveTimer);
  const r = loggedIn === false ? 'guest' : await saveCoachToServer(coach);
  if (r === 'guest') loggedIn = false;
  $('pv-saved').textContent = r === 'saved' ? '✓ Saved to your account' : r === 'guest' ? '✓ Saved on this device. Log in to keep your coach on all your devices.' : 'Saved on this device, but not in your account yet. Trying again…';
  if (r === 'error') { clearTimeout(saveTimer); saveTimer = setTimeout(pushSave, 8000); }
}
window.addEventListener('online', () => { if (waitingCoach()) pushSave(); });
// Changed in another tab: this one goes on from there, or it would save its older coach over it.
window.addEventListener('storage', e => { if (e.key !== 'cb-coach' || !e.newValue) return; const c = loadCoach(); if (!c) return; clearTimeout(saveTimer); coach = c; renderAll(); });
// A choice draws its buttons again: the keyboard stays on the one that was pressed.
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.isConnected) return;
  const q = [...b.attributes].filter(a => a.name.startsWith('data-')).map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join(''), now = q && document.querySelector('button' + q);
  if (now) now.focus({ preventScroll: true });
});

function randomLook() {
  const r = list => list[Math.floor(Math.random() * list.length)];
  const val = o => (Array.isArray(o) ? o[0] : o);
  const robot = Math.random() < 0.15;
  const L = { kind: robot ? 'robot' : 'person' };
  for (const k of Object.keys(DEFAULT_COACH.look)) if (k !== 'kind') L[k] = val(r(k === 'skin' && robot ? OPTIONS.metal : OPTIONS[k]));
  if (Math.random() < 0.55) L.hat = 'none';
  if (Math.random() < 0.5) L.glasses = 'none';
  if (Math.random() < 0.6) L.facial = 'none';
  coach.look = L;
}

// ---------------------------------------------------------------- events
function boot() {
  renderAll(); sayHello();
  $('c-name').addEventListener('input', () => { coach.name = $('c-name').value; changed(); });
  $('c-name').addEventListener('blur', () => { $('c-name').value = coach.name; sayHello(); });
  $('look-tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; tab = b.dataset.tab; renderLook(); });
  $('look-body').addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    const k = b.dataset.k, v = b.dataset.v;
    coach.look[k] = v;
    if (k === 'kind') coach.look.skin = v === 'robot' ? (OPTIONS.metal.includes(coach.look.skin) ? coach.look.skin : OPTIONS.metal[0]) : (OPTIONS.skin.includes(coach.look.skin) ? coach.look.skin : OPTIONS.skin[1]);
    changed(); renderLook();
  });
  $('c-pers').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; coach.personality = b.dataset.p; changed(); renderPersonality(); sayHello(); });
  $('c-elo').addEventListener('input', () => { coach.elo = +$('c-elo').value; changed(); renderStrength(); });
  $('c-style').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; coach.style = b.dataset.s; changed(); renderStrength(); });
  $('c-talk').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; coach.talk = b.dataset.t; changed(); renderHelp(); });
  for (const k of ['warn', 'rate', 'after', 'explain', 'praise']) $('h-' + k).addEventListener('change', () => { coach.help[k] = $('h-' + k).checked; changed(); });
  $('pv-random').onclick = () => { randomLook(); changed(); renderLook(); };
  $('pv-reset').onclick = () => { if (!confirm('Start again with the default coach?')) return; coach = cleanCoach(JSON.parse(JSON.stringify(DEFAULT_COACH))); changed(); renderAll(); sayHello(); };
  $('pv-play').onclick = async () => {
    clearTimeout(saveTimer); saveCoachLocal(coach, true);
    $('pv-play').disabled = true;
    if (loggedIn !== false) await saveCoachToServer(coach);
    location.href = '/board?coach=' + $('pv-color').value;
  };
  // A coach saved on another device replaces the one in this browser (unless this browser's is newer work).
  const sync = () => syncCoachFromServer().then(c => {
    if (c === undefined) { setTimeout(sync, 8000); return; } // no internet: this browser's coach must not replace the account's
    loggedIn = c !== null || loggedIn;
    if (c) { coach = c; renderAll(); sayHello(); if (waitingCoach()) pushSave(); else $('pv-saved').textContent = '✓ Saved to your account'; }
    else fetch('/api/me', { credentials: 'same-origin' }).then(r => { loggedIn = r.ok; if (r.ok && loadCoach()) pushSave(); }).catch(() => {});
  });
  sync();
  window.__coach = { get coach() { return coach; } };
}
document.addEventListener('DOMContentLoaded', boot);
