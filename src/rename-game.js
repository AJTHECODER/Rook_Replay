// The small window where a player names one of their saved games. Used in game review (src/app.js), and put into
// Stats and Profile by tools/build.mjs. The name rules are checked by the server (nameGame in src/worker.js).
export const GAME_NAME_MAX = 50;
const CSS = `.rg { width:min(420px, calc(100vw - 24px)); box-sizing:border-box; border:1px solid var(--line); border-radius:18px; padding:18px; background:var(--panel); color:var(--text); font:15px/1.4 var(--body); }
.rg::backdrop { background:rgba(0,0,0,.55); }
.rg h2 { margin:0 0 10px; font-size:20px; color:var(--text); }
.rg input { width:100%; box-sizing:border-box; font-size:16px; padding:10px 12px; }
.rg .rg-msg { color:var(--bad); font-size:14px; margin-top:8px; } .rg .rg-msg:empty { display:none; }
.rg .rg-hint { color:var(--muted); font-size:13px; margin-top:8px; }
.rg .rg-row { display:flex; gap:8px; flex-wrap:wrap; margin-top:14px; }
.rg button { font:inherit; font-weight:700; padding:9px 16px; border-radius:99px; border:1px solid var(--line); background:var(--panel2); color:var(--text); cursor:pointer; }
.rg button.primary { background:var(--go); border-color:var(--go); color:var(--on-go); }`;
// done(name) is called once the server has saved it; name is null when the game has its normal name again.
export function renameGame(id, name, done) {
  const d = document.createElement('dialog');
  d.className = 'rg'; d.setAttribute('aria-labelledby', 'rg-title');
  d.innerHTML = `<style>${CSS}</style><form><h2 id="rg-title">Name this game</h2>
    <input maxlength="${GAME_NAME_MAX}" aria-label="Name of the game" placeholder="My brilliant game" autocomplete="off">
    <div class="rg-msg" role="alert"></div>
    <div class="rg-hint">Only you see this name, unless you share the game with a link.</div>
    <div class="rg-row"><button class="primary" type="submit">Save</button><button type="button" data-a="normal">Use the normal name</button><button type="button" data-a="cancel">Cancel</button></div></form>`;
  const input = d.querySelector('input'), msg = d.querySelector('.rg-msg'), normal = d.querySelector('[data-a=normal]');
  input.value = name || ''; normal.hidden = !name; if (!name) normal.style.display = 'none';
  const save = async text => {
    const buttons = d.querySelectorAll('button'); msg.textContent = '';
    for (const b of buttons) b.disabled = true;
    try {
      const r = await fetch(`/api/games/${id}/name`, { method: 'PUT', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: text }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) { d.close(); done(j.name); return; }
      msg.textContent = j.error || 'Could not save the name. Please try again.';
    } catch (e) { msg.textContent = 'Could not reach the server. Please try again.'; }
    for (const b of buttons) b.disabled = false;
  };
  d.querySelector('form').onsubmit = e => {
    e.preventDefault();
    if (input.value.trim()) save(input.value); else if (name) save(''); else msg.textContent = 'Please type a name.';
  };
  normal.onclick = () => save('');
  d.querySelector('[data-a=cancel]').onclick = () => d.close();
  d.addEventListener('keydown', e => e.stopPropagation()); // the arrow keys move the review along
  d.addEventListener('close', () => d.remove());
  document.body.appendChild(d); d.showModal(); input.focus(); input.select();
}
