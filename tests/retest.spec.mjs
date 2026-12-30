// What a second look at the big batch of fixes (PR 66) still found.
import { test, expect, newAccount, post } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

const get = async (page, url) => (await page.request.get(url)).json();
const line = (name, ...moves) => ({ name, moves });
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

test('ordinary chess names, chat and notes are fine; rude ones and phone numbers are not', async () => {
  const { nameProblem, roomTextProblem } = await loadSrc('text-check.js');
  for (const n of ['GambitChess', 'gambitchess', 'Gambit_Chess', 'QueensGambitChamp', 'Gambit64Chess', 'RabbitChess', 'rabbitchess', 'Hobbit_Chess', 'OrbitChess', 'WhoReally', 'WhoRemembers', 'Who_Regrets', 'Pornima', 'Shitla', 'Ganduri', 'Lawden'])
    expect(nameProblem(n), n).toBe(null);
  for (const n of ['bitch', 'BigBitch', 'bitchess', 'fu_ck', 'xwhorex', 'Porn_King', 'shitface', 'gandu1', 'pornimage']) expect(nameProblem(n), n).toBeTruthy();
  for (const t of ['Can we chat after the game?', 'Shall we chat here?', '12.0-0 0-0 13.a4 is better', 'Eval +0.5 -0.3 1.2 0.8', '0-0-0 then 0-0', '1180 1205 1230', 'Dec 24 2026 10 am', 'he lost on snap judgement'])
    expect(roomTextProblem(t), t).toBe(null);
  for (const t of ['add me on wechat', 'talk on we chat', 'add me on snap', 'call 98765 43210', '9 8 7 6 5 4 3 2 1 0', '+91 98765-43210', '020 7946 0958']) expect(roomTextProblem(t), t).toBeTruthy();
});

test('a repertoire open on another device doesn’t delete lines added since', async ({ page, friend }) => {
  const name = await newAccount(page);
  await page.request.put('/api/repertoire', { data: { data: { white: [line('One', 'e2e4', 'e7e5', 'g1f3')], black: [], cards: {} } } });
  await page.goto('/repertoire');
  await expect(page.getByText('One').first()).toBeVisible();
  // The laptop: two more lines.
  const now = await get(page, '/api/repertoire');
  now.data.white.push(line('Two', 'd2d4', 'd7d5', 'c2c4'), line('Three', 'c2c4', 'e7e5', 'b1c3'));
  expect((await page.request.put('/api/repertoire', { data: { data: now.data, base: now.updated } })).status()).toBe(200);
  expect((await page.request.put('/api/repertoire', { data: { data: { white: [], black: [], cards: {} }, base: now.updated } })).status(), 'an old version is refused').toBe(409);
  // The phone, still showing one line: delete that one.
  page.on('dialog', d => d.accept());
  await page.locator('[data-del]').first().click();
  await expect.poll(async () => (await get(page, '/api/repertoire')).data.white.map(l => l.name)).toEqual(['Two', 'Three']);
  await expect(page.getByText('Three').first()).toBeVisible();
});

test('a wait after wrong passwords ends although its owner keeps trying, and one name can’t block a whole network', async ({ page, friend }) => {
  const name = await newAccount(page);
  const log = (username, password) => friend.request.post('/api/login', { data: { username, password } }).then(r => r.status());
  for (let i = 0; i < 70; i++) await log('nobody-' + name.slice(-8), 'wrong password ' + i);
  expect(await log('nobody-' + name.slice(-8), 'x')).toBe(429);
  expect(await log(name, 'wrong')).toBe(401);
});

test('a daily puzzle solved without internet counts up to a week later', async ({ page }) => {
  await newAccount(page);
  const day = n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const put = async n => (await page.request.post('/api/puzzles/daily', { data: { today: day(n), solved: true } })).status();
  expect(await put(3)).toBe(200);
  expect(await put(12)).toBe(400);
  expect((await get(page, '/api/puzzles/daily?today=' + day(0))).total).toBe(1);
});

test('a visitor’s kept game goes to an account made after it, and an older account is asked', async ({ page }) => {
  await newAccount(page);
  const game = t => JSON.stringify([{ who: '', t, key: 'visitorgame1', data: JSON.stringify({ key: 'visitorgame1', variant: 'standard', start_fen: START, moves: ['e2e4', 'e7e5'], player_color: 'white', preset: 'e800', result: 'loss', termination: 'Resignation', extra: '{}' }) }]);
  const open = async t => { await page.goto('/ladder'); await page.evaluate(v => localStorage.setItem('cb-unsaved-games', v), game(t)); await page.goto('/school'); };
  const left = () => page.evaluate(() => localStorage.getItem('cb-unsaved-games'));
  await open(Date.now() + 60000); // played after this account was made
  await page.goto('/playing'); // the question doesn’t come on top of a lesson
  await expect(page.locator('#nv-mine')).toContainText('Is it yours?');
  expect((await get(page, '/api/games')).games).toEqual([]);
  await open(Date.now() - 3600000);
  await expect.poll(left).toBe(null);
  expect((await get(page, '/api/games')).games.length).toBe(1);
});

test('a visitor’s Sprint best waits when it could not be handed over', async ({ page }) => {
  await page.goto('/ladder');
  await page.evaluate(() => localStorage.setItem('cb-guest-puzzles', JSON.stringify({ rating: 1300, played: 3, rush3_best: 9, rush5_best: 12 })));
  await newAccount(page);
  await page.route('**/api/puzzles/rush', r => r.abort());
  await page.goto('/puzzles');
  const kept = () => page.evaluate(() => localStorage.getItem('cb-guest-puzzles'));
  await expect.poll(kept).toBe(JSON.stringify({ rush3_best: 9, rush5_best: 12 }));
  await page.unroute('**/api/puzzles/rush');
  await page.goto('/puzzles');
  await expect.poll(kept).toBe(null);
  expect((await get(page, '/api/puzzles/me')).stats).toMatchObject({ rush3_best: 9, rush5_best: 12 });
});

test('a win on time needs a real clock and some moves', async ({ page }) => {
  await newAccount(page);
  const save = (moves, time_control) => post(page, '/api/games', { variant: 'standard', start_fen: START, moves, player_color: 'white', preset: 'max', result: 'win', termination: 'Time', time_control, extra: '{"rated":true}' });
  const long = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'c2c3', 'g8f6', 'd2d3', 'd7d6'];
  expect((await save(['e2e4'], 'x')).rating).toBe(null);
  expect((await save(long, 'x')).rating).toBe(null);
  expect((await save(['e2e4', 'e7e5'], '5+0')).rating).toBe(null);
  expect((await save(long, '7.5+4')).rating).toBeTruthy();
});

test('a corrected email address reaches us with the same message', async ({ page, friend }, info) => {
  test.skip(info.project.name !== 'chrome', 'the form takes 5 messages a day from one network, and both browsers share one');
  await newAccount(page, { admin: true });
  const message = 'Please write back ' + Date.now(), send = email => friend.request.post('/api/contact', { data: { topic: 'help', message, email } });
  await friend.goto('/contact');
  expect((await send('')).status()).toBe(200);
  expect((await send('me@example.com')).status()).toBe(200);
  expect((await send('me@example.com')).status()).toBe(200);
  const { messages } = await get(page, '/api/admin/messages');
  expect(messages.filter(m => m.message === message).map(m => m.reply_to).sort()).toEqual(['me@example.com', null]);
});

test('rude words in disguise are stopped in room chat, and ordinary words next to each other are not', async () => {
  const { roomTextProblem, nameProblem } = await loadSrc('text-check.js');
  // The first two got through in a real room on 30 December 2026.
  for (const t of ['B i||||T cH', 'Fk', 'fk u', 'bi tch', 'bit ch', 'b 1 t c h', 'sh|t', 'sh 1 t', 'fu ck you', 'f**k', 'f*ck', 's**t', 'b***h', 'f uuu ck', 'fcuk', 'fu\u0441k', 'you as shole', 'youbitch'])
    expect(roomTextProblem(t), t).toBeTruthy();
  for (const t of ['the pen is mine', 'a bit chess', 'a bit cheeky', 'who re-invented it', 'he pushed it', 'as holes go', 'habit-changing', 'a snigger', 'hi Harshit', 'f4 g5 fxg5', '1. f4 g5 2. fxg5 h6', 'Bb5 b1 c4 h5', 'Kf1 Kf2', 'JFK', 'c*d', 'Shital Hassan Cockburn', 'сука', 'just a little bit chilly'])
    expect(roomTextProblem(t), t).toBe(null);
  for (const n of ['JohnFK', 'FK_Fan', 'GambitChess', 'Harshit']) expect(nameProblem(n), n).toBe(null);
});
