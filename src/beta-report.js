// The box "Report a problem" on the private test pages. about: what it can be about, [{ id, name }]; one alone isn't asked.
// game: gives the game to send with it, or null.
const $ = id => document.getElementById(id);
export function reportBox(el, { about, pick, named, game }) {
  el.innerHTML = `<h2>Report a problem</h2>
    <p>Did something break, look wrong or feel odd? Tell us what happened.</p>
    ${about.length > 1 ? `<label class="top" for="about">What is it about?</label><select id="about">${about.map(a => `<option value="${a.id}"${a.id === pick ? ' selected' : ''}>${a.name}</option>`).join('')}<option value="page">This page, or something else</option></select>` : ''}
    <label class="top" for="message">What happened?</label>
    <textarea id="message" maxlength="3000" required placeholder="For example: I pressed Play and nothing happened."></textarea>
    ${named ? '' : '<label class="top" for="name">Your name (optional)</label><input id="name" maxlength="40" autocomplete="off">'}
    ${game ? '<label class="tick" id="game-too" hidden><input type="checkbox" id="with-game" checked><span>Send this game with it</span></label>' : ''}
    <button class="primary" id="send">Send</button>
    <p id="sent" role="status" hidden></p>
    <p class="small">We also get the name of your browser, and your username if you are logged in.</p>`;
  el.onsubmit = async e => {
    e.preventDefault();
    const b = $('send'), out = $('sent'), say = (text, ok) => { out.hidden = false; out.className = ok ? 'good' : 'bad'; out.textContent = text; };
    b.disabled = true; out.hidden = true;
    try {
      const body = { about: about.length > 1 ? $('about').value : about[0].id, message: $('message').value, name: $('name') ? $('name').value : '', game: game && $('with-game').checked ? game() : null };
      const r = await fetch('/api/beta/report', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (r.ok) { $('message').value = ''; say('Thank you! We got your report.', true); } else if (r.status === 404 || r.status === 401) say('This page was closed for you. Copy your message, then open your secret link again.'); else say((await r.json()).error);
    } catch (err) { say('That didn’t work. Check your internet and press Send again.'); }
    b.disabled = false;
  };
}
