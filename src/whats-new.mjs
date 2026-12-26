// What's new (/whats-new): every update players can notice, newest first.
// To add one: copy an entry, put it at the top of the list with the day it goes live, then `cd tools && npm run build`.
// The page, the "New" mark in the menu and the other languages follow by themselves.
//   date  the day in India it goes live
//   icon  an emoji that tools/icon-font.py draws as a line icon
//   to    the page where a player can try it; '#colours' opens Pieces and colours in the account menu; leave it out when there is nothing to open
//   en, hi, ta, de, it  [name, one short sentence]. The build stops when a language is missing.
// Leave out: anything that isn't live yet, security, cheating, small repairs and the owner's pages.
// Taking an update off the site: delete its entry too.
// 25 December 2026: Ganesh had the list emptied, for a fresh start. What came before is in the history of this file.
export const NEWS = [
  { date: '2026-12-26', icon: '🔑', to: '/settings',
    en: ['Sign in with Google', 'Connect your Google account in Settings, and log in without your password.'],
    hi: ['Google से लॉग इन', 'सेटिंग्स में अपना Google खाता जोड़ें और बिना पासवर्ड के लॉग इन करें।'],
    ta: ['Google மூலம் உள்நுழைவு', 'அமைப்புகளில் உங்கள் Google கணக்கை இணைத்து, கடவுச்சொல் இல்லாமல் உள்நுழையுங்கள்.'],
    de: ['Mit Google anmelden', 'Verbinde dein Google-Konto in den Einstellungen und melde dich ohne Passwort an.'],
    it: ['Accedi con Google', 'Collega il tuo account Google nelle Impostazioni e accedi senza password.'] },
  { date: '2026-12-25', icon: '📘', to: '/opening-study',
    en: ['Opening study', '20 openings to learn move by move, and then to play from memory.'],
    hi: ['ओपनिंग की पढ़ाई', '20 ओपनिंग एक-एक चाल करके सीखें, फिर याद से खेलें।'],
    ta: ['தொடக்கங்களைப் படிக்க', '20 தொடக்கங்களை ஒவ்வொரு நகர்த்தலாகக் கற்று, பிறகு நினைவிலிருந்து விளையாடுங்கள்.'],
    de: ['Eröffnungen lernen', '20 Eröffnungen Zug für Zug lernen und dann aus dem Kopf spielen.'],
    it: ['Studia le aperture', '20 aperture da imparare mossa per mossa e poi da giocare a memoria.'] },
];

// ------------------------------------------------------------ what the page and the menu are made from
export const LANGS = ['en', 'hi', 'ta', 'de', 'it'];
for (const [i, n] of NEWS.entries()) {
  const say = why => { throw new Error(`src/whats-new.mjs, "${n.en?.[0] || 'entry ' + (i + 1)}": ${why}`); };
  if (!/^\d{4}-\d\d-\d\d$/.test(n.date) || isNaN(Date.parse(n.date))) say('the date must look like 2026-12-25');
  if (i && n.date > NEWS[i - 1].date) say('the newest entry goes at the top');
  if (n.to && !/^(\/|#colours$)/.test(n.to)) say('"to" must be a page of the site, such as /board');
  for (const l of LANGS) if (n[l]?.length !== 2 || !n[l].every(t => t.trim())) say(`needs a name and a sentence in "${l}"`);
}
const day = (date, lang) => new Date(date).toLocaleDateString(lang === 'en' ? 'en-GB' : lang + (lang === 'hi' || lang === 'ta' ? '-IN-u-nu-latn' : ''), { day: 'numeric', month: 'long', timeZone: 'UTC' });
const DAYS = [...new Set(NEWS.map(n => n.date))];

// The line under the title. With an empty list there is nothing to tap.
const LEAD = NEWS.length ? null : {
  en: 'Nothing new right now. The next updates will appear here.',
  hi: 'अभी कुछ नया नहीं है। अगले अपडेट यहाँ दिखेंगे।',
  ta: 'இப்போது புதிதாக எதுவும் இல்லை. அடுத்த புதுப்பிப்புகள் இங்கே தோன்றும்.',
  de: 'Gerade gibt es nichts Neues. Die nächsten Neuerungen erscheinen hier.',
  it: 'Per ora nessuna novità. I prossimi aggiornamenti appariranno qui.',
};
export const newsLead = () => LEAD ? LEAD.en : 'Tap one to try it.'; // translated in src/i18n

// The words of the page in the shape of src/i18n: { en, hi, ta, de, it }. Only this page downloads them.
export const newsPhrases = () => {
  const all = [...(LEAD ? [LEAD] : []), ...DAYS.map(d => Object.fromEntries(LANGS.map(l => [l, day(d, l)]))), ...NEWS.flatMap(n => [0, 1].map(i => Object.fromEntries(LANGS.map(l => [l, n[l][i]]))))];
  return [...new Map(all.map(p => [p.en, p])).values()];
};
// For the menu bar: how many entries there are, and until when the newest one counts as new (two weeks).
export const newsMark = () => !NEWS.length ? '0, 0' : `${NEWS.length}, ${Date.parse(NEWS[0].date) + 14 * 864e5}`;

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
// The newest days are open, up to about ten entries; the older ones open with a tap.
export function newsList() {
  let shown = 0;
  return DAYS.map(d => {
    const items = NEWS.filter(n => n.date === d), open = !shown || shown + items.length <= 10; shown += items.length;
    return `<details${open ? ' open' : ''}><summary><h2>${day(d, 'en')}</h2></summary><div class="list">${items.map(n => {
      const inside = `<span class="ic" aria-hidden="true">${n.icon}</span><span class="tx"><b>${esc(n.en[0])}</b><span>${esc(n.en[1])}</span></span>`;
      return n.to ? `<a href="${esc(n.to)}">${inside}</a>` : `<div>${inside}</div>`;
    }).join('\n')}</div></details>`;
  }).join('\n');
}
