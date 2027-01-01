// Languages: choosing one, no English left on the pages that have them, and the parts that stay English.
import { test, expect, newAccount, asGuest, tap } from './helpers.mjs';
import { phrases as shared, morePhrases } from '../tools/languages.mjs';
import { LANGUAGES } from '../src/i18n/phrases.mjs';

const phrases = [...shared, ...morePhrases['whats-new.html']];
const say = (lang, en) => phrases.find(p => p.en === en)[lang];
const LANGS = Object.keys(LANGUAGES), OWN_LETTERS = ['hi', 'ta'], LATIN = LANGS.filter(l => !OWN_LETTERS.includes(l));
// English that belongs there: names, moves, codes and the owner’s Admin link.
const NAMES = /^Admin$|CheckBlitz|Blitz Echo|\bGoogle\b|Rook_Replay|YouTube|Shorts|Stockfish|stockfish\.js|Fairy|Chess960|Bughouse|\bPro\b|PRO|\bPGN\b|\bFEN\b|\bGIF\b|\bElo\b|\bGPL\b|CC0|Colin M\.L\. Burnett|GPLv2|RhosGFX|\blite\b|\b[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?[+#]?/g;
const choose = (page, lang, where = '.cb-langs-line') => page.locator(where + ' select').selectOption(lang);
// The texts in English letters, without names. The ones that can
const texts = (page, hidden = false) => page.evaluate(hidden => {
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), out = [];
  for (let n; (n = walk.nextNode());) {
    const el = n.parentElement;
    if (el.closest('script,style,svg,option,[data-own-words],#ub-name') || !(hidden || el.checkVisibility())) continue;
    out.push(n.data.trim());
  }
  return out;
}, hidden).then(l => l.filter(t => /[A-Za-z]{2}/.test(t.replace(NAMES, ''))));
const english = texts; // in Hindi and Tamil, every text that is not a name is English
// German and Italian have the letters of English, so there a text is English when the English page has it too.
const same = new Set(phrases.flatMap(p => LATIN.filter(l => p[l] === p.en).map(l => l + p.en)));
const left = (lang, inEnglish, now) => now.filter(t => inEnglish.includes(t) && !same.has(lang + t.replace(/^[^\p{L}\p{N}]+/u, '').replace(/ \(\d+\)$/, '')));

for (const lang of LANGS) test(`choosing ${lang} on the opening screen is remembered, and English comes back`, async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await choose(page, lang);
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
  await expect(page.locator('h1')).toHaveText(say(lang, 'Learn Chess...') + ' ' + say(lang, 'The Right Way'));
  await page.goto('/login');
  await expect(page.locator('.scene p')).toHaveText(say(lang, 'Learn Chess...') + ' ' + say(lang, 'The Right Way'));
  await expect(page.locator('.box h1, .box form').first()).toBeVisible();
  if (OWN_LETTERS.includes(lang)) expect(await english(page)).toEqual([]);
  await choose(page, 'en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('Learn Chess... The Right Way');
});

for (const lang of OWN_LETTERS) test(`no English is left on the ${lang} pages`, async ({ page }) => {
  await page.goto('/?lang=' + lang);
  await expect(page).toHaveURL('/');
  expect(await english(page, true), 'opening screen').toEqual([]);
  await page.goto('/login');
  expect(await english(page, true), 'log in').toEqual([]);
  const username = await newAccount(page);
  for (const path of ['/', '/learning', '/playing', '/other', '/whats-new', '/board']) {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    expect((await english(page)).filter(t => t !== username), path).toEqual([]);
  }
});

for (const lang of LATIN) test(`no English is left on the ${lang} pages`, async ({ page }) => {
  const read = async () => {
    const out = {};
    for (const path of ['/', '/login', 'account', '/', '/learning', '/playing', '/other', '/whats-new', '/board']) {
      if (path === 'account') { await asGuest(page); continue; }
      await page.goto(path);
      await expect(page.locator('html')).not.toHaveClass(/cb-lang-wait/);
      (out[path] ||= []).push(...await texts(page, path === '/' || path === '/login'));
    }
    await page.context().clearCookies();
    return out;
  };
  const before = await read();
  await page.goto('/?lang=' + lang);
  const after = await read();
  for (const path in before) {
    expect(before[path].length, path).toBeGreaterThan(path === '/whats-new' ? 3 : 5); // its list can be empty
    expect(left(lang, before[path], after[path]), path).toEqual([]);
  }
});

for (const lang of ['ta', ...LATIN]) test(`the words that change during a game are translated too (${lang})`, async ({ page }) => {
  await asGuest(page);
  await page.goto('/board?lang=' + lang);
  const status = page.locator('#status');
  await expect(status).toHaveText(say(lang, 'Your move'));
  await page.locator('#mode').selectOption('human');
  await page.locator('#new-game').click();
  await expect(status).toHaveText(say(lang, 'White to move'));
  await tap(page, 'e2', 'e4');
  await expect(status).toHaveText(say(lang, 'Black to move'));
});

test('parts that are only in English turn the whole page English, with a note', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board?lang=hi');
  const note = page.locator('.cb-lang-note'), start = page.locator('#new-game');
  await expect(start).toHaveText(say('hi', 'Start new game'));
  await page.locator('#open-explorer').click();
  await expect(note).toBeVisible();
  await expect(start).toHaveText('Start new game');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.locator('#ex-cancel').click();
  await expect(note).toBeHidden();
  await expect(start).toHaveText(say('hi', 'Start new game'));
});

for (const lang of LANGS) test(`${lang} words fit a small phone`, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/?lang=' + lang);
  for (const path of ['/', '/login', 'guest', '/learning', '/playing', '/other', '/whats-new', '/board']) {
    if (path === 'guest') { await asGuest(page); continue; }
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(360);
    if (path === '/' && LATIN.includes(lang)) expect(await page.evaluate(() => document.querySelector('.choose').getBoundingClientRect().bottom), 'the two choices fit').toBeLessThanOrEqual(641);
    expect(await page.locator('button, .btn, h1, h2').evaluateAll(l => l.filter(e => e.checkVisibility() && e.clientWidth > 1 && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent)), path).toEqual([]);
  }
});

test('the language can be changed in the account menu, and other pages stay English', async ({ page }) => {
  await asGuest(page);
  await page.goto('/playing');
  await page.locator('#nv-user').click();
  await choose(page, 'hi', '.cb-lang-row');
  await expect(page.locator('h1')).toHaveText(say('hi', 'Just play'));
  await page.goto('/lessons');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(await page.locator('.cb-lang-row').count()).toBe(0);
});

for (const lang of LANGS) test(`the log-in page’s reasons and "Forgot password" errors come in ${lang}`, async ({ page }) => {
  const reasons = (await (await page.request.get('/login')).text()).match(/'(You need|A free account|Log in or)[^']+\.'/g).map(s => s.slice(1, -1));
  expect(reasons.length).toBeGreaterThan(10);
  for (const r of reasons) expect(say(lang, r), r).toBeTruthy();
  await page.goto('/?lang=' + lang);
  await page.goto('/friends');
  await expect(page.locator('#why')).toHaveText(say(lang, 'You need a free account to add friends and play with them.'));
  await page.locator('#t-login').click();
  await page.locator('#forgot-link').click();
  await page.locator('#m-mail').fill('pat@example'); // the browser lets this through, the site doesn't
  await page.locator('#f-mail button').click();
  await expect(page.locator('#msg')).toHaveText(say(lang, 'That email address doesn’t look right.'));
  await page.locator('#m-code').click();
  await page.locator('#r-user').fill('nobody_' + lang);
  await page.locator('#r-code').fill('AAAA-BBBB-CCCC');
  await page.locator('#r-pass').fill('a-new-password');
  await page.locator('#f-forgot button[type=submit]').click();
  await expect(page.locator('#msg')).toHaveText(say(lang, 'That username and recovery code don’t match.'));
  for (const error of ['Too many tries. Please wait an hour and try again.', 'The new password must be at least 8 characters.']) {
    await page.route('**/api/recover', r => r.fulfill({ status: 400, json: { error } }), { times: 1 });
    await page.locator('#f-forgot button[type=submit]').click();
    await expect(page.locator('#msg')).toHaveText(say(lang, error));
  }
});
