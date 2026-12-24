// Hindi and Tamil: choosing a language, no English left on the pages that have them, and the parts that stay English.
import { test, expect, newAccount, asGuest, tap } from './helpers.mjs';
import { phrases } from '../tools/languages.mjs';

const say = (lang, en) => phrases.find(p => p.en === en)[lang];
const LANGS = ['hi', 'ta'];
// English that belongs there: names, moves and codes.
const NAMES = /CheckBlitz|Rook_Replay|YouTube|Shorts|Stockfish|stockfish\.js|Fairy|Chess960|Bughouse|\bPro\b|PRO|\bPGN\b|\bFEN\b|\bGIF\b|\bElo\b|\bGPL\b|CC0|RhosGFX|\blite\b|\b[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?[+#]?/g;
// Words in English that can be seen on the page (or, with hidden, also the ones that can't yet).
const english = (page, hidden = false) => page.evaluate(hidden => {
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), out = [];
  for (let n; (n = walk.nextNode());) {
    const el = n.parentElement;
    if (el.closest('script,style,svg,option,[data-own-words],#ub-name') || !(hidden || el.checkVisibility())) continue;
    out.push(n.data.trim());
  }
  return out;
}, hidden).then(l => l.filter(t => /[A-Za-z]{2}/.test(t.replace(NAMES, ''))));

for (const lang of LANGS) test(`choosing ${lang} on the opening screen is remembered, and English comes back`, async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.locator(`.cb-langs [data-lang="${lang}"]`).click();
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
  await expect(page.locator('h1')).toHaveText(say(lang, 'What do you want to do?'));
  await page.goto('/login');
  await expect(page.locator('.box h1, .box form').first()).toBeVisible();
  expect(await english(page)).toEqual([]);
  await page.locator('.cb-langs [data-lang="en"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('What do you want to do?');
});

for (const lang of LANGS) test(`no English is left on the ${lang} pages`, async ({ page }) => {
  await page.goto('/?lang=' + lang);
  await expect(page).toHaveURL('/');
  expect(await english(page, true), 'opening screen').toEqual([]);
  await page.goto('/login');
  expect(await english(page, true), 'log in').toEqual([]);
  const username = await newAccount(page);
  for (const path of ['/', '/learning', '/playing', '/board']) {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    expect((await english(page)).filter(t => t !== username), path).toEqual([]);
  }
});

test('the words that change during a game are translated too', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board?lang=ta');
  const status = page.locator('#status');
  await expect(status).toHaveText(say('ta', 'Your move'));
  await page.locator('#mode').selectOption('human');
  await page.locator('#new-game').click();
  await expect(status).toHaveText(say('ta', 'White to move'));
  await tap(page, 'e2', 'e4');
  await expect(status).toHaveText(say('ta', 'Black to move'));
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
  for (const path of ['/', '/login', 'guest', '/learning', '/playing', '/board']) {
    if (path === 'guest') { await asGuest(page); continue; }
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(360);
    expect(await page.locator('button, .btn, h1, h2').evaluateAll(l => l.filter(e => e.checkVisibility() && e.clientWidth && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent)), path).toEqual([]);
  }
});

test('the language can be changed in the account menu, and other pages stay English', async ({ page }) => {
  await asGuest(page);
  await page.goto('/playing');
  await page.locator('#nv-user').click();
  await page.locator('.cb-lang-row [data-lang="hi"]').click();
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
