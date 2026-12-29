import { readFileSync } from 'node:fs';
import { test as base, expect } from '@playwright/test';
import { nameProblem } from '../src/text-check.js';

// Every page in every test is watched: a script error, a missing file or a server error fails the test,
// and nothing outside the private copy of the site can be reached.
// A test that causes such a problem on purpose lists it: test.use({ expectedProblems: [/.../] }).
export const test = base.extend({
  expectedProblems: [[], { option: true }],
  context: async ({ context, baseURL, expectedProblems }, use) => {
    const problems = [];
    await watch(context, baseURL, problems);
    await use(context);
    expect(problems.filter(p => !expectedProblems.some(r => r.test(p))), 'problems on the page').toEqual([]);
  },
  // A second player, in their own browser window.
  friend: async ({ browser, baseURL, contextOptions }, use) => {
    const context = await browser.newContext({ ...contextOptions, baseURL, ignoreHTTPSErrors: true, serviceWorkers: 'block' });
    const problems = [];
    await watch(context, baseURL, problems);
    await use(await context.newPage());
    await context.close();
    expect(problems, 'problems on the second player’s page').toEqual([]);
  },
});
// More players, each in their own browser window. They only talk to the site; `page` is the one that is looked at.
export const crowdTest = test.extend({
  crowd: async ({ browser, baseURL }, use) => {
    const contexts = [];
    await use(async n => Promise.all(Array.from({ length: n }, async () => {
      const context = await browser.newContext({ baseURL, ignoreHTTPSErrors: true, serviceWorkers: 'block' });
      contexts.push(context);
      const p = await context.newPage();
      p.name = await newAccount(p);
      return p;
    })));
    for (const c of contexts) await c.close();
  },
});
export { expect };

async function watch(context, baseURL, problems) {
  await context.route(url => /^https?:$/.test(url.protocol) && url.origin !== baseURL, route => route.abort());
  // The site asks Lichess's tablebase server for these; answer here instead.
  await context.route('**/api/tablebase?*', route => route.fulfill({ json: { category: 'win', dtz: 1, dtm: 15, checkmate: false, stalemate: false, insufficient_material: false, moves: [] } }));
  context.on('weberror', e => problems.push('script error: ' + e.error().message));
  context.on('request', r => { if (new URL(r.url()).pathname === '/api/errors') problems.push('reported by the site: ' + r.postData()); });
  context.on('response', r => {
    if (!r.url().startsWith(baseURL)) return;
    if (r.status() >= 500 || r.status() === 404) problems.push(`${r.status()} for ${r.url().slice(baseURL.length)}`);
  });
}

// ------------------------------------------------------------ accounts
let count = 0;
// Makes a new account and logs the page's browser window in to it. Returns the username.
// free: without the week of Pro that new accounts get. week: with the messages about that week (the others don't get them, see seed.sql). spark: gets the question about Spark, the same way.
export async function newAccount(page, { admin = false, free = false, week = false, spark = false } = {}) {
  const name = () => `${free ? 'free' : week ? 'week' : spark ? 'spark' : 't'}${Date.now().toString(36)}${process.pid.toString(36)}${count++}`.slice(0, 20);
  let username = name();
  while (nameProblem(username)) { await new Promise(ok => setTimeout(ok, 40)); username = name(); } // letters by chance can spell a rude word
  const { user } = await post(page, '/api/signup', { username, password: PASSWORD, code: admin ? 'TESTADMN' : 'TESTPLAY' });
  // As the log-in page does: from here on this browser holds this player's progress (src/pwa-head.html).
  if (page.url().startsWith('http')) await page.evaluate(id => window.cbPlayer && window.cbPlayer(id), user.id);
  return username;
}
export const PASSWORD = 'a-test-password';
export async function post(page, url, data = {}) {
  const r = await page.request.post(url, { data });
  expect(r.ok(), `${url} answered ${r.status()}: ${await r.text()}`).toBe(true);
  return r.json();
}
// "Play now" without an account.
export const asGuest = page => page.request.get('/guest', { maxRedirects: 0 });

// ------------------------------------------------------------ boards
// The full boards name their squares (data-sq="e1"); the small puzzle boards number them (data-s="4").
export function square(page, name) {
  const n = 'abcdefgh'.indexOf(name[0]) + 8 * (name[1] - 1);
  return page.locator(`#board .sq[data-sq="${name}"], #board .mp-sq[data-s="${n}"]`);
}
export async function tap(page, from, to) {
  await square(page, from).click();
  await square(page, to).click();
}
// Where a square is on the screen. Read in one go: the boards are redrawn often, which replaces their squares.
export const centre = (page, name) => page.evaluate(name => {
  const n = 'abcdefgh'.indexOf(name[0]) + 8 * (name[1] - 1);
  const b = document.querySelector(`#board .sq[data-sq="${name}"], #board .mp-sq[data-s="${n}"]`).getBoundingClientRect();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}, name);
export async function drag(page, from, to) {
  await page.locator('#board').scrollIntoViewIfNeeded();
  await square(page, from).waitFor(); // some boards are drawn only after the server has answered
  const a = await centre(page, from), b = await centre(page, to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.up();
}
// The picture of the piece on a square, or '' if it is empty.
export const pieceOn = async (page, name) => pieceFile(await square(page, name).evaluate(el => {
  const big = el.querySelector('.pc'), small = el.querySelector('img');
  return big ? big.style.backgroundImage : small ? small.getAttribute('src') : '';
}));
// The Classic pieces are part of the page (src/classic-piece.js), the other sets are files: this gives the file for both.
const LETTERS = { king: 'K', queen: 'Q', rook: 'R', bishop: 'B', knight: 'N', pawn: 'P' };
const CLASSIC = new Map(Object.entries(JSON.parse(readFileSync(new URL('../src/pieces.json', import.meta.url), 'utf8'))).map(([key, svg]) => [svg, `/pieces/cburnett/${key[0]}${LETTERS[key.slice(1)]}.svg`]));
export function pieceFile(url) {
  const inside = url.match(/data:image\/svg\+xml,([^"]*)/);
  return inside ? CLASSIC.get(decodeURIComponent(inside[1])) || url : url;
}

// Goes to a square with the arrow keys and chooses it. at: the square the keyboard is on.
export async function pickSquare(page, board, to) {
  await page.evaluate(b => document.querySelector(b + ' .bk [tabindex="0"]').focus(), board);
  for (let i = 0; i < 16; i++) {
    const at = await page.evaluate(() => document.activeElement.getAttribute('aria-label').slice(0, 2));
    if (at === to) break;
    const flipped = await page.evaluate(b => document.querySelector(b + ' .bk').firstChild.getAttribute('aria-label').startsWith('h1'), board);
    const dx = to.charCodeAt(0) - at.charCodeAt(0), dy = to[1] - at[1], s = flipped ? -1 : 1;
    await page.keyboard.press(dx ? (dx * s > 0 ? 'ArrowRight' : 'ArrowLeft') : (dy * s > 0 ? 'ArrowUp' : 'ArrowDown'));
  }
  await page.keyboard.press('Enter');
}
