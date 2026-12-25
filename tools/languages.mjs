// Other languages: turns src/i18n/phrases.mjs, de.mjs and so on into one file of words for each language, and adds the language choice to the
// pages listed here. Every other page is untouched.
import { createHash } from 'crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { LANGUAGES, PHRASES } from '../src/i18n/phrases.mjs';
import { NEWS, newsPhrases } from '../src/whats-new.mjs';

// index.html is the board. A page belongs here only when all of it is translated.
export const LANGUAGE_PAGES = ['home.html', 'welcome.html', 'learning.html', 'playing.html', 'other.html', 'login.html', 'index.html', 'whats-new.html', 'offline.html'];
const NOTES = { '/learning': '(note on the Training list)', '/playing': '(note on the Just play list)', '/other': '(note on the Other list)', part: '(note on parts that are still English)' };

const OPEN = '\u0001', SHUT = '\u0002';
const literal = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// "Free. [Log in] now" -> the English as lang.js reads it from the page: the bracket marks, without numbers.
const key = s => s.replace(/\[([^\]]*)\]/g, (_, w) => OPEN + w + SHUT);
// ... and the translation, where every bracket carries its number.
const marked = s => { let n = 0; return s.replace(/\[(?:(\d):)?([^\]]*)\]/g, (_, i, w) => { n++; return OPEN + (i || n) + w + SHUT; }); };
const slots = s => [...s.matchAll(/\{\d=?\}/g)].map(m => m[0]).sort().join();

// Hindi and Tamil stand next to the English in phrases.mjs; the other languages have a file of their own.
export const phrases = Object.entries(PHRASES).flatMap(([group, list]) => list.map(([en, hi, ta]) => ({ group, en, hi, ta, ...Object.fromEntries(Object.entries(LANGUAGES).filter(([, l]) => l.words).map(([id, l]) => [id, l.words[en]])) })));
for (const [id, l] of Object.entries(LANGUAGES)) for (const en of Object.keys(l.words || {})) if (!phrases.some(p => p.en === en)) throw new Error(`src/i18n/${id}.mjs: "${en}" is not in phrases.mjs`);
// What's new has a file of words of its own, with its many entries, so the other pages don't download them.
export const morePhrases = { 'whats-new.html': newsPhrases().filter(n => !phrases.some(p => p.en === n.en)) };
export function wordsFor(lang, phrases) {
  const exact = new Map(), patterns = [], notes = {};
  for (const p of phrases) {
    const t = p[lang], say = why => { throw new Error(`src/i18n/${LANGUAGES[lang].words ? lang : 'phrases'}.mjs, "${p.en}" (${lang}): ${why}`); };
    if (!t || !t.trim()) say('no translation');
    if (slots(t) !== slots(p.en)) say('the {1} parts differ from the English');
    if ((t.match(/\[/g) || []).length !== (p.en.match(/\[/g) || []).length) say('the [ ] parts differ from the English');
    const place = Object.keys(NOTES).find(k => NOTES[k] === p.en);
    if (place) { notes[place] = t; continue; }
    const k = key(p.en);
    if (/\{\d/.test(k)) {
      const parts = k.split(/\{(\d)(=?)\}/), raw = [];
      let re = '^';
      for (let i = 0; i < parts.length; i += 3) { re += literal(parts[i]); if (i + 1 < parts.length) { if (+parts[i + 1] !== i / 3 + 1) say('number the {1} parts in order'); re += '(.+?)'; raw.push(!!parts[i + 2]); } }
      patterns.push([re + '$', raw, marked(t), parts.filter((_, i) => i % 3 === 0).join('').length]);
    } else {
      if (exact.has(k)) say('listed twice');
      exact.set(k, marked(t));
    }
  }
  if (NEWS.length) notes['/whats-new'] = notes['/other']; // its links open English pages too
  patterns.sort((a, b) => b[3] - a[3]); // the most exact pattern first
  return { exact: [...exact], patterns: patterns.map(p => p.slice(0, 3)), notes };
}

const LATIN = { head: 'var(--icons),Gloock,', body: 'var(--icons),"Hanken Grotesk",' }, REST = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';
const RANGE = { hi: 'U+0900-097F,U+200C-200D,U+25CC', ta: 'U+0B80-0BFF,U+0964-0965,U+200C-200D,U+25CC' };
const HEAD = {}; // for each page with words of its own, and '' for the others
export function buildLanguages() {
  mkdirSync('../public/data/lang', { recursive: true });
  for (const page of ['', ...Object.keys(morePhrases)]) buildWords(page);
}
function buildWords(page) {
  const langs = {}, list = [...phrases, ...(morePhrases[page] || [])];
  for (const [id, l] of Object.entries(LANGUAGES)) {
    const name = (page && page.replace('.html', '-')) + id, js = `window.CB_WORDS=${JSON.stringify(wordsFor(id, list))};\n`;
    writeFileSync(`../public/data/lang/${name}.js`, js);
    // The number in the address changes with the words, so nobody keeps old ones.
    langs[id] = { name: l.name, words: `/data/lang/${name}.js?v=${createHash('sha256').update(js).digest('hex').slice(0, 10)}` };
  }
  const fonts = Object.entries(LANGUAGES).filter(([, l]) => l.font).map(([id, l]) => `@font-face { font-family:"${l.family}"; src:url(/data/fonts/${l.font}) format("woff2"); font-weight:400 800; font-display:swap; unicode-range:${RANGE[id]}; }
[lang="${id}"]:not(button) { --head:${LATIN.head}"${l.family}",${REST}; --body:${LATIN.body}"${l.family}",${REST}; }`).join('\n');
  HEAD[page] = `<style>\n${readFileSync('../src/i18n/lang.css', 'utf8').replace('__FONTS__', () => fonts)}</style>\n<script>\n${readFileSync('../src/i18n/lang.js', 'utf8').replace('__LANGS__', () => JSON.stringify(langs))}</script>\n`;
}
export const withLanguages = (html, page) => html.replace('</head>', () => HEAD[morePhrases[page] ? page : ''] + '</head>');
