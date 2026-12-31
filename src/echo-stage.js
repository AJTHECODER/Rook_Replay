// The stage of Blitz Echo (/coach/ask): the moving wave, the chat so far, and reading an answer aloud. It only watches the boxes that the answers are
// written into, so whatever answers a question (src/ask-coach.js, src/coach-search.js) doesn't need to know about it.
const VOICE = 'cb-echo-voice', KEPT = 20; // answers that stay on the page
const PIECES = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' };
// "Nxf3+" as it is said: "knight takes f3 check".
export const spoken = text => text.replace(/\bO-O-O\b/g, 'castles queenside').replace(/\bO-O\b/g, 'castles kingside')
  .replace(/\b([KQRBN]?)([a-h]?[1-8]?)(x?)([a-h][1-8])(?:=([QRBN]))?([+#]?)(?!\w)/g, (m, p, from, x, to, up, end) => [PIECES[p], from, x && 'takes', to, up && 'becomes a ' + PIECES[up], end === '+' ? 'check' : end === '#' ? 'checkmate' : ''].filter(Boolean).join(' ')).replace(/\b\d+\.(\.\.)? /g, '');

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

// boxes: where the answers are written. clear(): the page puts its last answer away.
export function stage({ boxes, clear }) {
  const $ = id => document.getElementById(id), quiet = matchMedia('(prefers-reduced-motion: reduce)').matches, synth = window.speechSynthesis;
  let mode = 'idle', voice = false, question = '', waiting = false, timer = null;
  try { voice = localStorage.getItem(VOICE) === '1'; } catch (e) {}
  const set = m => { if (m === mode) return; mode = m; $('state').textContent = WORDS[m]; };
  wave($('wave'), () => mode);
  const hush = () => { if (synth) synth.cancel(); };
  const read = box => {
    if (!voice || !synth) return;
    const words = [...box.querySelectorAll('h2, p')].filter(x => !x.closest('details, .do') && !x.matches('.small, .wait')).slice(0, 4).map(x => x.textContent.trim().replace(/([^.!?:])$/, '$1.')).join(' ').slice(0, 500);
    const u = new SpeechSynthesisUtterance(spoken(words)); u.lang = 'en'; u.rate = 1.03;
    u.onstart = () => set('talk'); u.onend = u.onerror = () => { if (mode === 'talk') set('idle'); };
    hush(); synth.speak(u);
  };
  if (synth) {
    const b = $('voice'); b.hidden = false; b.setAttribute('aria-pressed', voice); b.title = 'Read the answers aloud';
    b.onclick = () => { voice = !voice; b.setAttribute('aria-pressed', voice); try { localStorage.setItem(VOICE, voice ? '1' : '0'); } catch (e) {} if (!voice) { hush(); if (mode === 'talk') set('idle'); } else { const box = shown()[0]; if (box) read(box); } };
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
