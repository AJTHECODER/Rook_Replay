// The private test page (src/beta.js): the list of new things to try, and the box for problems with any of them.
import { reportBox } from './beta-report.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function card(u, me) {
  const login = u.account && !me.name;
  return `<li class="panel"><h2>${esc(u.name)}</h2><p>${esc(u.text)}</p>${login ? '<p class="small">You need an account for this one.</p>' : ''}
    <div class="acts">${u.start ? `<a class="btn primary" href="${esc(u.start)}">Try it</a>` : '<span class="soon">Not here yet</span>'}<button type="button" data-about="${esc(u.id)}">Report a problem</button></div></li>`;
}
function draw(me) {
  $('list').innerHTML = me.updates.map(u => card(u, me)).join('');
  reportBox($('report'), { about: me.updates, pick: new URLSearchParams(location.search).get('about'), named: !!me.name });
  $('report').hidden = false;
  if (location.hash === '#report') $('report').scrollIntoView();
  $('list').onclick = e => { const b = e.target.closest('[data-about]'); if (!b) return; $('about').value = b.dataset.about; $('report').scrollIntoView({ block: 'center' }); $('message').focus({ preventScroll: true }); };
}
fetch('/api/beta', { credentials: 'same-origin' }).then(r => (r.ok ? r.json() : Promise.reject())).then(draw)
  .catch(() => { $('list').innerHTML = '<li class="panel">This could not be loaded. Check your internet connection, or open your secret link again.</li>'; });
