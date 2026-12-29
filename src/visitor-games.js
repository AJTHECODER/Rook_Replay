// Someone played against a bot without logging in, and then logged in: "Is it yours?" under the menu bar. The games wait in the
// browser (unsaved.js). Not asked for a brand-new account: that one gets them by itself.
import { answerVisitorGames, sendUnsaved, unsavedCount, visitorGames } from './unsaved.js';

// then: gets what sendUnsaved gives, once the games are saved.
export function askVisitorGames(me, then = () => {}) {
  const keys = visitorGames(me).map(g => g.key), nav = document.getElementById('cb-nav');
  if (!keys.length || !nav || document.getElementById('nv-mine')) return;
  const one = keys.length === 1;
  nav.insertAdjacentHTML('afterend', `<div id="nv-mine" role="status"><span>${one ? 'You played a game before you logged in. Is it yours?' : `You played ${keys.length} games before you logged in. Are they yours?`}</span> <button type="button">Yes, save</button> <button type="button">Not mine</button></div>`);
  const bar = document.getElementById('nv-mine'), text = bar.querySelector('span'), [yes, no] = bar.querySelectorAll('button');
  no.onclick = () => { answerVisitorGames(keys, me, false); bar.remove(); };
  yes.onclick = async () => {
    yes.disabled = no.disabled = true;
    answerVisitorGames(keys, me, true);
    const done = await sendUnsaved(me);
    no.remove(); yes.remove();
    const saved = () => {
      text.textContent = 'Saved. A game from before you logged in doesn’t count for your rating.';
      bar.insertAdjacentHTML('beforeend', '<a href="/stats">See your games</a>');
    };
    if (unsavedCount(me.id)) {
      text.textContent = 'Not saved yet. This device keeps it and tries again later.';
      const later = () => { if (unsavedCount(me.id)) return; removeEventListener('cb-games-sent', later); saved(); };
      addEventListener('cb-games-sent', later); return;
    }
    saved();
    then(done);
  };
}
