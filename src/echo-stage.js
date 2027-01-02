// The stage of Blitz Echo (/coach/ask): the moving wave, the chat so far, and reading an answer aloud. It only watches the boxes that the answers are
// written into, so whatever answers a question (src/ask-coach.js, src/coach-search.js) doesn't need to know about it.
const VOICE = 'cb-echo-voice', WHOSE = 'cb-echo-voice-name', KEPT = 20; // answers that stay on the page
const PIECES = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' };
// "Nxf3+" as it is said: "knight takes f3 check".
export const spoken = text => text.replace(/\b\d+\.(?:\.\.)?\s*(?=(?:O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8]))/g, '') // move numbers, but not "checkmate in 1."
  .replace(/\bO-O-O\b/g, 'castles queenside').replace(/\bO-O\b/g, 'castles kingside')
  .replace(/\b([KQRBN]?)([a-h]?[1-8]?)(x?)([a-h][1-8])(?:=([QRBN]))?([+#]?)(?!\w)/g, (m, p, from, x, to, up, end) => [PIECES[p], from, x && 'takes', to, up && 'becomes a ' + PIECES[up], end === '+' ? 'check' : end === '#' ? 'checkmate' : ''].filter(Boolean).join(' '));

// Blitz Echo speaks like a calm butler: a man's voice, British if this device has one. The names are those of the voices that come with Macs, iPhones, Windows and Android.
const GUYS = [/^daniel\b/i, /\b(george|ryan|thomas)\b/i, /^(arthur|oliver|malcolm)\b/i, /uk english male/i, /^(aaron|evan|nathan|tom|alex)\b/i, /\b(guy|mark|david|andrew|brian|christopher|eric|roger|steffan)\b/i, /^(rishi|gordon|lee)\b|\b(ravi|prabhat|william)\b/i, /^(reed|eddy|rocko)\b/i, /\bmale\b/i];
// Sounds and singing that Macs call voices.
const TOYS = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|organ|pipe organ|princess|superstar|trinoids|whisper|wobble|zarvox|junior|kathy|ralph|fred)\b/i;
export const usable = list => [...list].filter(v => /^en\b/i.test(v.lang.replace('_', '-')) && !TOYS.test(v.name));
const rank = v => { const i = GUYS.findIndex(r => r.test(v.name)); return i < 0 ? GUYS.length : i; };
export const isGuy = v => rank(v) < GUYS.length;
// The voice to start with: one that works on the device itself, so that no answer is sent anywhere to be spoken. Null: none.
export function pickVoice(list, chosen) {
  const all = usable(list), named = all.find(v => v.voiceURI === chosen); if (named) return named;
  return all.filter(v => v.localService).sort((a, b) => rank(a) - rank(b) || /GB/i.test(b.lang) - /GB/i.test(a.lang))[0] || null;
}

const AMP = { idle: 0.22, think: 0.42, talk: 1 }, SPEED = { idle: 0.4, think: 2.6, talk: 1.8 }, WORDS = { idle: 'Ready', think: 'Thinking', talk: 'Speaking' };
const COLORS = ['#6b2340', '#94324e', '#c9505a', '#ff8a5c', '#ffd9c4'];
function wave(cv, mode) {
  const cx = cv.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let amp = AMP.idle, phase = 0, last = 0;
  function draw(t) {
    if (!still) requestAnimationFrame(draw);
    if (t && t - last < 30) return; // 30 pictures a second are enough, and Stockfish needs the rest
    const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(devicePixelRatio || 1, 2), dt = Math.min(0.05, (t - last) / 1000 || 0);
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    cx.setTransform(d, 0, 0, d, 0, 0); cx.clearRect(0, 0, w, h);
    last = t; phase += dt * SPEED[mode()]; amp += (AMP[mode()] - amp) * Math.min(1, dt * 4);
    const mid = h * 0.38, env = u => Math.sin(Math.PI * u) ** 1.4;
    COLORS.forEach((c, i) => {
      const f = 1.1 + i * 0.33, a = amp * h * (0.34 - i * 0.045); cx.beginPath();
      for (let x = 0; x <= w; x += 6) { const u = x / w, y = mid + env(u) * a * (Math.sin(u * 6.3 * f + phase * (1 + i * 0.23) + i) + 0.35 * Math.sin(u * 15 * f - phase * 1.7)); if (x) cx.lineTo(x, y); else cx.moveTo(x, y); }
      if (i < 3) { for (let x = w; x >= 0; x -= 6) { const u = x / w; cx.lineTo(x, mid + env(u) * a * 0.5 * Math.sin(u * 6.3 * f + phase + i + 1.4)); } cx.fillStyle = c; cx.fill(); }
      else { cx.strokeStyle = c; cx.lineWidth = i === 4 ? 1.5 : 3; cx.stroke(); }
    });
  }
  if (still) new ResizeObserver(() => draw(0)).observe(cv); else requestAnimationFrame(draw);
}

// The chat so far stays in this tab, so that Back from a game or a page finds it again. Not anything serious (.care), and only for the same player.
const CHAT = 'cb-echo-chat', owner = () => { try { return localStorage.getItem('cb-owner') || ''; } catch (e) { return ''; } };

// boxes: where the answers are written. clear(): the page puts its last answer away.
export function stage({ boxes, clear }) {
  const $ = id => document.getElementById(id), quiet = matchMedia('(prefers-reduced-motion: reduce)').matches, synth = window.speechSynthesis;
  let mode = 'idle', voice = false, whose = '', question = '', waiting = false, timer = null;
  try { voice = localStorage.getItem(VOICE) === '1'; whose = localStorage.getItem(WHOSE) || ''; } catch (e) {}
  const set = m => { if (m === mode) return; mode = m; $('state').textContent = WORDS[m]; };
  wave($('wave'), () => mode);
  const hush = () => { if (synth) synth.cancel(); };
  const read = box => { if (voice && synth) speak([...box.querySelectorAll('h2, p')].filter(x => !x.closest('details, .do') && !x.matches('.small, .wait')).slice(0, 4).map(x => x.textContent.trim().replace(/([^.!?:])$/, '$1.')).join(' ').slice(0, 500)); };
  const speak = words => {
    const all = synth.getVoices(), v = pickVoice(all, whose); if (!v && usable(all).length) return; // only online voices here: one of those only if the player picks it
    const u = new SpeechSynthesisUtterance(spoken(words));
    u.lang = v ? v.lang : 'en-GB'; if (v) u.voice = v; u.rate = 0.92; u.pitch = v && isGuy(v) ? 0.9 : 0.7; // a calm butler: slow and low. A voice that isn't a man's is made deeper.
    u.onstart = () => set('talk'); u.onend = u.onerror = () => { if (mode === 'talk') set('idle'); };
    hush(); synth.speak(u);
  };
  if (synth) {
    const b = $('voice'); b.hidden = false; b.setAttribute('aria-pressed', voice); b.title = 'Read the answers aloud';
    const list = $('voices'), fill = () => { // the voices of this device; the ones of the browser's maker come over the internet
      const all = usable(synth.getVoices()), now = pickVoice(all, whose); list.hidden = !voice || !all.length || (all.length < 2 && !!now);
      list.replaceChildren(...all.sort((x, y) => rank(x) - rank(y) || x.name.localeCompare(y.name)).map(v => new Option(v.name.replace(/^(Microsoft|Google) /, '').replace(/ - English.*| \(English.*/, '') + ` (${v.lang.slice(3).toUpperCase() || 'EN'}${v.localService ? '' : ', online'})`, v.voiceURI, false, v === now)));
      if (!now) list.selectedIndex = -1;
    };
    fill(); if (synth.addEventListener) synth.addEventListener('voiceschanged', fill);
    list.onchange = () => { whose = list.value; try { localStorage.setItem(WHOSE, whose); } catch (e) {} speak('Blitz Echo, at your service. Every game has an echo.'); };
    b.onclick = () => { voice = !voice; fill(); b.setAttribute('aria-pressed', voice); try { localStorage.setItem(VOICE, voice ? '1' : '0'); } catch (e) {} if (!voice) { hush(); if (mode === 'talk') set('idle'); } else { const box = shown()[0]; if (box) read(box); } };
    addEventListener('pagehide', hush);
  }
  const shown = () => boxes.filter(b => !b.hidden && b.textContent.trim() && !b.querySelector('.wait'));
  // Settled: something is there that isn't "Let me think…".
  const settle = () => { clearTimeout(timer); timer = setTimeout(() => { const box = waiting && shown()[0]; if (!box) return; waiting = false; set('idle'); read(box); }, 120); };
  for (const b of boxes) new MutationObserver(settle).observe(b, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  function keep() { // the question before this one goes up into the chat, as it was answered
    if (!question) return;
    const me = document.createElement('p'); me.className = 'me'; me.textContent = question;
    const part = [me, ...shown().map(b => { const c = b.cloneNode(true); for (const x of [c, ...c.querySelectorAll('[id]')]) x.removeAttribute('id'); for (const x of c.querySelectorAll('button')) x.remove(); for (const x of ['role', 'aria-live', 'tabindex', 'data-html']) c.removeAttribute(x); return c; })];
    const turn = document.createElement('div'); turn.append(...part); $('log').append(turn);
    while ($('log').children.length > KEPT) $('log').firstChild.remove();
  }
  addEventListener('pagehide', () => {
    try {
      const open = !!question; keep(); const turns = [...$('log').children].filter(t => !t.querySelector('.care')).map(t => t.innerHTML); if (open) $('log').lastChild.remove(); // the page may come back just as it is
      if (turns.length) sessionStorage.setItem(CHAT, JSON.stringify({ who: owner(), turns })); else sessionStorage.removeItem(CHAT);
    } catch (e) {}
  });
  try { // a page that is opened anew starts an empty chat
    const last = JSON.parse(sessionStorage.getItem(CHAT) || 'null'), how = performance.getEntriesByType('navigation')[0];
    if (last && last.who === owner() && how && how.type === 'back_forward') { for (const html of last.turns) { const t = document.createElement('div'); t.innerHTML = html; $('log').append(t); } document.body.classList.add('chatting'); }
    else sessionStorage.removeItem(CHAT);
  } catch (e) {}
  return {
    asked: () => !!question,
    // A new question, or '' when only another subject was opened.
    say(text) {
      keep(); clear(); hush(); question = text.trim().slice(0, 400); const now = $('now');
      now.textContent = question; now.hidden = !question; waiting = !!question; set(question ? 'think' : 'idle');
      if (!question) return;
      document.body.classList.add('chatting'); settle();
      requestAnimationFrame(() => now.scrollIntoView({ behavior: quiet ? 'auto' : 'smooth', block: 'start' }));
    },
  };
}
