// The Chess passport (/passport): which won games give a stamp, the book, and going after a missing stamp from it.
// tools/check-passport.mjs checks the openings themselves against the list of named openings.
import { test, expect, newAccount, post, asGuest } from './helpers.mjs';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const ITALIAN = 'e2e4 e7e5 g1f3 b8c6 f1c4 d7d6 b1c3 c8g4 h2h3 g4h5 f3e5 h5d1 c4f7 e8e7 c3d5'; // Légal's mate
const SICILIAN = 'e2e4 c7c5 g1e2 b8c6 b1c3 c6d4 g2g3 d4f3'; // smothered mate by Black
const SCHOLAR = 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7'; // no opening of the book
const game = (moves, player_color, change = {}, extra = {}) => ({ variant: 'standard', start_fen: START, moves: moves.split(' '), player_color, preset: 'e800', result: 'win', termination: 'Checkmate', extra: JSON.stringify({ odds: 'none', takebacks: 0, hints: 0, coach: false, evalShown: false, ...extra }), ...change });
const save = async (page, ...a) => (await post(page, '/api/games', game(...a))).id;
const passport = async page => (await page.request.get('/api/passport')).json();
const place = (page, name) => page.locator('#book button', { hasText: name });

test('games won before fill the book, and each stamp opens its game', async ({ page }) => {
  await newAccount(page);
  const id = await save(page, ITALIAN, 'white');
  await save(page, ITALIAN, 'white'); // the first one keeps the stamp
  await save(page, SICILIAN, 'black');
  await page.goto('/passport');
  await expect(page.locator('#state')).toHaveText('2 of 24 stamps');
  await expect(page.locator('#white li')).toHaveCount(12);
  await expect(page.locator('#black li')).toHaveCount(12);
  await expect(page.locator('#book li:not(.no)')).toHaveCount(2);
  await place(page, 'Italian Game').click();
  const one = page.locator('#one');
  await expect(one).toContainText('1.e4 e5 2.Nf3 Nc6 3.Bc4 · as White');
  await expect(one).toContainText('You won this stamp against the 800 bot.');
  await expect(one.getByRole('link', { name: 'See the game' })).toHaveAttribute('href', `/board?review=${id}`);
  await one.getByRole('button', { name: 'Close' }).click();
  await expect(one).toBeHidden();
  await page.goto('/stats');
  await expect(page.locator('#pass')).toHaveText('See your stamps (2)');
});

test('no stamp without a fair win from the start', async ({ page }) => {
  await newAccount(page);
  const fen = START.replace('rnbqkbnr', 'rnb1kbnr');
  await save(page, SCHOLAR, 'white');
  await save(page, SICILIAN, 'black', { result: 'loss' });
  await save(page, SICILIAN, 'white', { result: 'loss' });
  await save(page, ITALIAN, 'white', { variant: 'chess960' });
  await save(page, 'e2e4 e7e5 g1f3 b8c6 f1c4 a7a6 f3e5 a6a5 c4f7', 'white', { start_fen: fen }); // a set-up position
  for (const help of [{ takebacks: 1 }, { hints: 1 }, { coach: true }, { evalShown: true }, { odds: 'queen' }, { resumedAt: 4 }]) await save(page, ITALIAN, 'white', {}, help);
  await save(page, ITALIAN.replace(' c3d5', ''), 'white'); // said to be won, but it isn't
  expect((await passport(page)).stamps).toEqual({});
  await save(page, SICILIAN, 'black');
  expect(Object.keys((await passport(page)).stamps)).toEqual(['sicilian']);
});

test('the weakest bot stops counting once the player is known to be better', async ({ page }) => {
  await newAccount(page);
  const early = await save(page, SICILIAN, 'black', { preset: 'e400' }); // nobody knows the player's level yet
  for (let i = 0; i < 10; i++) await save(page, SCHOLAR, 'white', { preset: 'e1200' }, { rated: true });
  const { least } = await passport(page);
  expect(least).toBeGreaterThan(900);
  await save(page, ITALIAN, 'white', { preset: 'e400' });
  expect(Object.values((await passport(page)).stamps).map(s => s.game)).toEqual([early]);
  await save(page, ITALIAN, 'white', { preset: 'e' + Math.ceil(least / 100) * 100 });
  expect(Object.keys((await passport(page)).stamps).sort()).toEqual(['italian', 'sicilian']);
  await page.goto('/passport');
  await expect(page.locator('#least')).toContainText(`bots from ${least}`);
  // The bot it offers is strong enough, whatever was picked before.
  await place(page, 'Vienna Game').click();
  await page.getByRole('link', { name: 'Play it against a bot' }).click();
  await expect(page.locator('#flash')).toContainText('Win with the Vienna Game to get its stamp');
  const saved = await page.evaluate(() => Object.values(localStorage).map(v => { try { return JSON.parse(v); } catch (e) { return null; } }).find(v => v && v.openingHow));
  expect(saved).toMatchObject({ opening: 'stamp-vienna', openingHow: 'play', player: 'white' });
  expect(+saved.preset.slice(1)).toBeGreaterThanOrEqual(least);
});

test('a win against a friend counts, unless the friend gave up at once', async ({ page, friend }) => {
  await newAccount(page); const name = await newAccount(friend);
  const play = async moves => {
    const { id } = await post(page, '/api/online', { minutes: 5, increment: 3, variant: 'standard', color: 'white' });
    await post(friend, `/api/online/${id}/join`);
    let { ver } = await (await page.request.get('/api/online/' + id)).json();
    const list = moves.split(' ');
    for (let i = 0; i < list.length; i++) ({ ver } = await post(i % 2 ? friend : page, `/api/online/${id}/move`, { uci: list[i], ver }));
    return id;
  };
  const short = await play(ITALIAN.split(' ').slice(0, 6).join(' '));
  await post(friend, `/api/online/${short}/resign`);
  expect((await passport(page)).stamps).toEqual({});
  await play(ITALIAN);
  expect((await passport(page)).stamps.italian).toMatchObject({ friend: name });
  expect((await passport(friend)).stamps).toEqual({});
});

test('the board says so when a win brings a new stamp', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board?stamp=italian');
  await expect(page.locator('#flash')).toContainText('Win with the Italian Game to get its stamp');
  // The game on the board is swapped for one that is a move away from mate.
  await page.evaluate(moves => {
    const key = Object.keys(localStorage).find(k => { try { return 'openingHow' in JSON.parse(localStorage[k]); } catch (e) { return false; } }), s = JSON.parse(localStorage[key]);
    localStorage[key] = JSON.stringify({ ...s, moves });
    Storage.prototype.setItem = () => {}; // the page would write its own game back when it is left
  }, ITALIAN.split(' ').slice(0, -1));
  await page.goto('/board');
  await page.locator('#board .sq[data-sq="c3"]').click(); await page.locator('#board .sq[data-sq="d5"]').click();
  await expect(page.locator('#flash')).toContainText('New stamp in your passport: Italian Game!', { timeout: 25_000 });
  await page.locator('#flash a').click();
  await expect(page).toHaveURL('/passport');
  await expect(page.locator('#book .new')).toContainText('Italian Game');
});

test('without an account the book is empty and says what an account is for', async ({ page }) => {
  await asGuest(page);
  await page.goto('/passport');
  await expect(page.locator('#state a')).toHaveAttribute('href', '/login?signup=1&next=/passport');
  await expect(page.locator('#book .no')).toHaveCount(24);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
