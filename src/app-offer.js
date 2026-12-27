// "Get CheckBlitz as an app": one pop-up, one button. src/nav.html decides if and when, and fetches this only then.
// way 'button': the button opens the browser's own install box, which no site can skip. 'iphone': a site can't install there, so one
// picture and one line instead.
import { countUse } from './count-use.js';
import { popup } from './popup.js';

// The site's own icon, as it will stand on the player's screen.
const icon = (x, y, s) => `<clipPath id="ao-icon"><rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${s * .23}"/></clipPath><image href="/icons/icon-192.png" x="${x}" y="${y}" width="${s}" height="${s}" clip-path="url(#ao-icon)"/><rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${s * .23}" fill="none" stroke="#dba85a" stroke-width="2"/>`;
const SKY = `<defs><linearGradient id="ao-sky" x2="0" y2="1"><stop stop-color="#1d0e15"/><stop offset="1" stop-color="#5b2a3a"/></linearGradient>
<radialGradient id="ao-glow"><stop stop-color="#f6d38a" stop-opacity=".45"/><stop offset="1" stop-color="#f6d38a" stop-opacity="0"/></radialGradient></defs>
<rect width="400" height="180" fill="url(#ao-sky)"/><circle cx="200" cy="92" r="130" fill="url(#ao-glow)"/>
<g fill="#f3e7da" opacity=".75">${[[38, 30], [82, 62], [110, 22], [292, 26], [326, 70], [368, 34], [54, 120], [352, 128]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1.2 : 1.8}"/>`).join('')}</g>`;
const svg = inside => `<svg viewBox="0 0 400 180" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice">${SKY}${inside}</svg>`;
// The home screen of a phone, with CheckBlitz among the other apps.
const phoneArt = () => svg(`<rect x="132" y="16" width="136" height="200" rx="20" fill="#120910" stroke="#dba85a" stroke-width="3"/><rect x="182" y="24" width="36" height="6" rx="3" fill="#5b2a3a"/>
<g fill="#f3e7da" opacity=".16">${[0, 1, 2, 3, 4, 5, 6, 7, 8].filter(i => i !== 4).map(i => `<rect x="${147 + (i % 3) * 40}" y="${40 + Math.floor(i / 3) * 46}" width="26" height="26" rx="6"/>`).join('')}</g>${icon(169, 66, 62)}`);
// A window of its own on a computer.
const windowArt = () => svg(`<rect x="100" y="28" width="200" height="126" rx="10" fill="#120910" stroke="#dba85a" stroke-width="3"/><path d="M101 50h198" stroke="#dba85a" stroke-width="2"/>
<g fill="#5b2a3a"><circle cx="115" cy="39.500" r="4"/><circle cx="129" cy="39.500" r="4"/><circle cx="143" cy="39.500" r="4"/></g><path d="M66 160h268l-14 10H80z" fill="#dba85a"/>${icon(169, 71, 62)}`);
// Share, then the plus of "Add to Home Screen", then the app: the two signs look as they do on the iPhone.
const iphoneArt = () => svg(`<g fill="#f3e7da"><rect x="42" y="56" width="72" height="72" rx="17"/><rect x="164" y="56" width="72" height="72" rx="17"/></g>
<g fill="none" stroke="#2f7de1" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M69 84h-7v29h32V84h-7M78 99V69M69 77l9-9 9 9"/><rect x="183" y="75" width="34" height="34" rx="8"/><path d="M200 84v16M192 92h16"/></g>
<g fill="none" stroke="#dba85a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M128 92h20M141 84l8 8-8 8M250 92h20M263 84l8 8-8 8"/></g>${icon(286, 56, 72)}`);

export function offer(way) {
  const phone = /Android/.test(navigator.userAgent);
  const d = popup('app-pop', way === 'iphone'
    ? `${iphoneArt()}<div class="in"><h2>Get CheckBlitz as an app</h2><div class="text"><p class="more">Tap <b>Share</b>, then <b>Add to Home Screen</b>.</p><p>No Share button? Tap ••• first.</p></div><button type="button" class="shut">Not now</button></div>`
    : `${phone ? phoneArt() : windowArt()}<div class="in"><h2>Get CheckBlitz as an app</h2><div class="text"><p>${phone ? 'It opens from your home screen, full screen, and you can play bots without internet.' : 'It opens in its own window, and you can play bots without internet.'}</p></div>
      <button type="button" class="go">Install</button><button type="button" class="shut">Not now</button></div>`);
  const go = d.querySelector('.go');
  if (go) go.onclick = () => { window.rrInstall(); d.close(); }; // first the browser's box: it only opens straight from a press
  countUse('app-offer');
}
