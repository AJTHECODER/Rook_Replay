// How to open each board on the site with White ready to castle on the king's side.
import { newAccount, asGuest, post, tap, expect, square } from './helpers.mjs';

export const CASTLE_BOTH = 'r3k2r/pppqppbp/2npbnp1/8/8/2NPBNP1/PPPQPPBP/R3K2R w KQkq - 0 1';
const ITALIAN = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5'];

// Puzzle pages pick puzzles from files, so give them files where castling is the answer.
const PUZZLE = ['tests1', 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 4', 'g8f6 e1g1 f6e4 b1c3', 1300, 'opening', 'tests'];
const castlingPuzzles = page => page.context().route('**/data/puzzles/*.json', (route, req) =>
  route.fulfill({ json: [PUZZLE.with(3, Number(req.url().match(/r(\d+)\.json/)?.[1] || 1300))] }));

export async function onlineGame(page, friend, moves) {
  const white = await newAccount(page), black = await newAccount(friend);
  const { id } = await post(page, '/api/online', { minutes: 0, increment: 0, variant: 'standard', color: 'white' });
  await post(friend, `/api/online/${id}/join`);
  for (const [i, uci] of moves.entries()) {
    const who = i % 2 ? friend : page;
    const { ver } = await (await who.request.get(`/api/online/${id}`)).json();
    await post(who, `/api/online/${id}/move`, { uci, ver });
  }
  await page.goto('/play/' + id);
  await expect(page.locator('#status-text')).toHaveText('Your move');
  return { id, white, black };
}

export const boards = {
  'game against a bot': async page => {
    await asGuest(page);
    await page.goto('/board?side=white&fen=' + encodeURIComponent(CASTLE_BOTH));
    await expect(square(page, 'e1')).toBeVisible();
  },
  'analysis board': async page => {
    await asGuest(page);
    await page.goto('/analysis?fen=' + encodeURIComponent(CASTLE_BOTH));
  },
  'lesson': async page => {
    await newAccount(page);
    await page.goto('/lessons?l=castling');
    await expect(page.locator('#l-title')).toHaveText('Castling');
    await expect(page.locator('#status-text')).toContainText('Castle kingside');
  },
  'opening repertoire': async page => {
    await newAccount(page);
    await page.goto('/repertoire');
    await expect(page.locator('#status-text')).toContainText('Building your White repertoire');
    for (const m of ITALIAN) await tap(page, m.slice(0, 2), m.slice(2));
  },
  'game against a friend': async (page, friend) => { await onlineGame(page, friend, ITALIAN); },
  'puzzles page': async page => {
    await asGuest(page); await castlingPuzzles(page);
    await page.goto('/puzzles');
    await expect(page.locator('#status-text')).toContainText('Your turn');
  },
  'level test': async page => {
    await asGuest(page); await castlingPuzzles(page);
    await page.goto('/level');
    const start = page.getByRole('button', { name: /start/i });
    if (await start.count()) await start.first().click();
    await expect(page.locator('body')).toContainText('Your move');
  },
  'today’s practice': async page => {
    await newAccount(page); await castlingPuzzles(page);
    await page.goto('/training');
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.locator('#status')).toContainText('Your move');
  },
  'chess school': async page => {
    await newAccount(page); await castlingPuzzles(page);
    await page.goto('/school#level');
    await expect(page.locator('#st')).toContainText('Your move');
  },
  'daily puzzle for other websites': async page => {
    await castlingPuzzles(page);
    await page.goto('/embed/daily');
    await expect(page.locator('#status')).toContainText('Your move');
  },
  'video puzzle page': async page => {
    await newAccount(page, { admin: true });
    const { id } = await post(page, '/api/admin/video-puzzles', { title: 'Castle', video: 'https://youtube.com/shorts/aaaaaaaaaaa', fen: CASTLE_BOTH, solution: 'O-O' });
    await page.goto('/v/' + id);
    await expect(square(page, 'e1')).toBeVisible();
  },
};
