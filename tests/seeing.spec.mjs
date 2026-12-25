// Marks that can be seen on every board, pop-ups that work with the keyboard, and plain words when something fails.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { test, expect, newAccount, asGuest, PASSWORD } from './helpers.mjs';

test('the marks on the board stand out on every board', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board');
  await expect(page.locator('#board .sq').first()).toBeVisible();
  const faint = await page.evaluate(() => {
    const rgba = s => { const n = s.match(/[\d.]+/g).map(Number); return n.length > 3 ? n : [...n, 1]; };
    const lum = c => c.slice(0, 3).map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
    const contrast = (mark, back) => {
      const m = rgba(mark), b = rgba(back), a = lum(m.slice(0, 3).map((v, i) => v * m[3] + b[i] * (1 - m[3]))), c = lum(b);
      return (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
    };
    const box = document.createElement('div'), out = [];
    document.getElementById('board').append(box);
    const themes = [...document.querySelectorAll('#board-theme option')].map(o => o.value);
    const names = themes.length ? themes : (document.getElementById('nv-colors-btn').click(), [...document.querySelectorAll('#cb-nav [data-board]')].map(b => b.dataset.board));
    for (const name of names) {
      document.querySelector(`#cb-nav [data-board="${name}"]`)?.click();
      if (document.documentElement.dataset.board !== name) out.push(name + ' was not picked');
      for (const sq of ['light', 'dark', 'light last', 'dark last']) for (const mark of ['dot', 'cap', 'sel', 'hint']) {
        box.className = `sq ${sq} ${mark}`;
        const s = getComputedStyle(box), after = getComputedStyle(box, '::after'), back = s.backgroundColor;
        const shadow = s.boxShadow.match(/rgba?\([^)]*\)/g) || [];
        // The hint is two lines beside each other, so one of them is always seen.
        const c = mark === 'dot' ? contrast(after.backgroundColor, back) : mark === 'cap' ? contrast(after.borderTopColor, back) : Math.max(...shadow.map(x => contrast(x, back)));
        if (!(c >= 3)) out.push(`${name}, ${sq}, ${mark}: ${c.toFixed(2)}`);
      }
    }
    if (names.length < 17) out.push('only ' + names.length + ' boards');
    return out;
  });
  expect(faint).toEqual([]);
});

test('the small board pictures are there in a low window', async ({ page }) => {
  await page.setViewportSize({ width: 780, height: 400 });
  await asGuest(page);
  for (const [path, board] of [['/traps', '#peek'], ['/games/guess', '.next .board']]) {
    await page.goto(path);
    await expect(page.locator(board).first()).toBeVisible();
    expect((await page.locator(board).first().boundingBox()).width, path).toBeGreaterThan(80);
  }
});

test('the install window and the menu work with the keyboard', async ({ page }) => {
  await asGuest(page);
  await page.goto('/leaderboard');
  await page.locator('#nv-user').press('Enter');
  await page.locator('#nv-colors-btn').focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('#nv-colors-btn')).toBeHidden();
  await expect(page.locator('#nv-user')).toBeFocused();
  await page.locator('#nv-user').press('Enter');
  await page.evaluate(() => { document.querySelector('#cb-nav .install-app').focus(); window.rrInstall(); });
  const sheet = page.getByRole('dialog', { name: 'Install CheckBlitz' });
  await expect(sheet.getByRole('button', { name: 'Got it' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(page.locator('#cb-nav .install-app'), 'back where the player was').toBeFocused();
  await page.evaluate(() => window.rrInstall());
  await sheet.getByRole('button', { name: 'Got it' }).click();
  await expect(sheet).toBeHidden();
});

test('the recovery code opens with the keyboard inside it, and Escape closes it', async ({ page }) => {
  await newAccount(page);
  await page.goto('/settings');
  await page.locator('#c-pass').fill(PASSWORD);
  await page.keyboard.press('Enter');
  const box = page.getByRole('dialog', { name: 'Your recovery code' });
  await expect(box.locator('#rc-code')).toHaveText(/^[A-Z0-9-]{12,}$/);
  await expect(box.locator('#rc-copy')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
});

test('a log out that fails says so, and the player stays where they are', async ({ page }) => {
  await newAccount(page);
  await page.goto('/leaderboard');
  await page.route('**/api/logout', route => route.abort());
  await page.locator('#nv-user').click();
  await page.locator('#ub-logout').click();
  await expect(page.locator('#ub-logout')).toContainText('you are still logged in');
  await expect(page).toHaveURL('/leaderboard');
  expect(await page.evaluate(() => localStorage.getItem('cb-logged-out'))).toBe(null);
  await page.unroute('**/api/logout');
  await page.locator('#ub-logout').click();
  await page.waitForURL('**/login');
  expect((await page.request.get('/api/me')).status()).toBe(401);
});

test('a contact message that can’t be sent says so in plain words, and is still there', async ({ page }) => {
  await page.goto('/contact');
  await page.route('**/api/contact', route => route.abort());
  await page.locator('#cf-msg').fill('A question about my account');
  await page.locator('#cf-send').click();
  await expect(page.locator('#cf-status')).toContainText('check your internet connection and press Send again');
  await expect(page.locator('#cf-msg')).toHaveValue('A question about my account');
  await expect(page.locator('#cf-send')).toBeEnabled();
});

test('the words on badges still to get are not faded', async ({ page }) => {
  await newAccount(page);
  await page.goto('/stats');
  const words = page.locator('#badges .badge:not(.on) span').first();
  await expect(words).toBeVisible();
  expect(await words.evaluate(el => { let o = 1; for (; el; el = el.parentElement) o *= +getComputedStyle(el).opacity; return o; })).toBe(1);
});

// src/sw.js with a pretend cache: what is kept when a new version of the site arrives.
async function update({ old, online }) {
  const store = new Map(old ? [['rr-assets-old', new Set(['engine'])]] : []), on = {};
  const caches = {
    keys: async () => [...store.keys()],
    delete: async k => store.delete(k),
    open: async k => {
      if (!store.has(k)) store.set(k, new Set());
      return { // none of the old files is the same in the new version, so all of them have to be fetched
        match: async () => undefined, keys: async () => [], put: async path => { store.get(k).add(path); },
        add: async r => { if (!online) throw new TypeError('no internet'); store.get(k).add(r.path); },
      };
    },
  };
  const self = { addEventListener: (name, fn) => { on[name] = fn; }, skipWaiting: async () => {}, clients: { claim: async () => {} } };
  const Request = class { constructor(path) { this.path = path; } };
  vm.runInNewContext(readFileSync(new URL('../src/sw.js', import.meta.url), 'utf8').replace('__VERSION__', 'new').replace('__FILES__', '{}'), { self, caches, URL, fetch, Request, Response });
  const run = name => { let p; on[name]({ waitUntil: x => { p = x; } }); return p; };
  const used = await run('install').then(() => true, () => false); // the browser drops a version that can't be installed
  if (used) await run('activate');
  return { used, kept: [...store.keys()], engine: [...store.values()].some(files => files.has('/engine/stockfish-19-lite-single.wasm')) };
}
test('an update on bad internet leaves the installed app its offline engine', async () => {
  expect(await update({ old: true, online: false })).toEqual({ used: false, kept: ['rr-assets-old'], engine: false });
  expect(await update({ old: true, online: true })).toEqual({ used: true, kept: ['rr-assets-new'], engine: true });
  expect((await update({ old: false, online: false })).used, 'the first visit').toBe(true);
});
