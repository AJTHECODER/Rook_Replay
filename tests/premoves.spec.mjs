// Pre-moves: several moves lined up while the opponent is thinking, on both boards that have them.
import { test, expect, tap, drag, pieceOn, asGuest, post, square } from './helpers.mjs';
import { onlineGame } from './boards.mjs';

// Black's king can only go back and forth between a8 and b8, so every white move below stays legal.
const SHUFFLE = 'k7/5R2/8/7P/8/8/8/2R1K2R w K - 0 1';
const queued = page => page.locator('#board .sq.pre');
const history = page => page.evaluate(() => window.__chessApp.derived.history.filter(h => h.color === 'white').map(h => h.san));

// Opens a game against a bot whose engine only starts when `go` is called, so there is time to line moves up.
async function slowBot(page, fen, query = '') {
  let go; const wait = new Promise(r => { go = r; });
  await page.route(/stockfish/i, async route => { await wait; await route.continue(); });
  await asGuest(page);
  await page.goto('/board?side=white&fen=' + encodeURIComponent(fen) + query);
  await expect(square(page, 'e1')).toBeVisible();
  return go;
}

for (const [how, move] of [['tapping', tap], ['dragging', drag]]) test(`bot: four pre-moves by ${how}, with castling and a chosen promotion`, async ({ page }) => {
  const go = await slowBot(page, SHUFFLE);
  await move(page, 'f7', 'e7');
  await move(page, 'h5', 'h6'); await move(page, 'e1', 'g1'); await move(page, 'h6', 'h7'); await move(page, 'h7', 'h8');
  await page.locator('#promo button[aria-label="rook"]').click();
  await expect(page.locator('#status')).toContainText('4 pre-moves');
  // The board already shows them.
  expect(await pieceOn(page, 'h6')).toBe('');
  expect(await pieceOn(page, 'f1')).toBe(await pieceOn(page, 'c1'));
  await expect(square(page, 'h8').locator('.pnum')).toHaveText('4');
  expect(await history(page)).toEqual(['Re7']);
  go();
  await expect.poll(() => history(page), { timeout: 45_000 }).toEqual(['Re7', 'h6', 'O-O', 'h7', 'h8=R#']);
  await expect(queued(page)).toHaveCount(0);
});

test('bot: a pre-move that can’t be played calls off the rest', async ({ page }) => {
  const go = await slowBot(page, SHUFFLE);
  await tap(page, 'f7', 'e7');
  await tap(page, 'h5', 'g6'); // nothing to take there
  await tap(page, 'c1', 'c5');
  go();
  await expect(page.locator('#status')).toHaveText('Your move', { timeout: 30_000 });
  expect(await history(page)).toEqual(['Re7']);
  await expect(queued(page)).toHaveCount(0);
  await tap(page, 'c1', 'c5');
  await expect.poll(() => history(page)).toEqual(['Re7', 'Rc5']);
});

test('bot: a tap on an empty square, the right mouse button or the setting calls pre-moves off', async ({ page }) => {
  await slowBot(page, SHUFFLE);
  await tap(page, 'f7', 'e7');
  const line = async () => { await tap(page, 'h5', 'h6'); await tap(page, 'h6', 'h7'); await expect(page.locator('#status')).toContainText('2 pre-moves'); };
  await line(); await square(page, 'd4').click();
  await expect(queued(page)).toHaveCount(0);
  await line(); await square(page, 'd4').click({ button: 'right' });
  await expect(queued(page)).toHaveCount(0);
  await line(); await page.locator('#premove').evaluate(el => el.click());
  await expect(queued(page)).toHaveCount(0);
  await tap(page, 'h5', 'h6');
  await expect(queued(page)).toHaveCount(0);
});

// ------------------------------------------------------------ against a friend
// Waits for the player's move to reach the server: on a slow computer the reply would come first otherwise.
const reply = async (friend, id, uci) => { let ver; await expect.poll(async () => { const g = await (await friend.request.get('/api/online/' + id)).json(); ver = g.ver; return g.moves.length % 2 ? 'black' : 'white'; }).toBe('black'); return post(friend, `/api/online/${id}/move`, { uci, ver }); };
const played = async (page, id) => (await (await page.request.get('/api/online/' + id)).json()).moves.slice(6);

for (const [how, move] of [['tapping', tap], ['dragging', drag]]) test(`friend: pre-moves by ${how} are played one after each reply`, async ({ page, friend }) => {
  const { id } = await onlineGame(page, friend, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5']);
  await move(page, 'a2', 'a3');
  await move(page, 'e1', 'g1'); await move(page, 'h2', 'h3'); await move(page, 'h3', 'h4');
  await expect(page.locator('#status-text')).toContainText('3 pre-moves');
  expect(await pieceOn(page, 'f1')).toBe(await pieceOn(page, 'a1'));
  await reply(friend, id, 'a7a6');
  await expect.poll(() => played(page, id)).toEqual(['a2a3', 'a7a6', 'e1h1']);
  await expect(page.locator('#status-text')).toContainText('2 pre-moves');
  await reply(friend, id, 'h7h6');
  await expect.poll(async () => (await played(page, id)).length).toBe(5);
  await reply(friend, id, 'b7b6');
  await expect.poll(async () => (await played(page, id)).slice(4)).toEqual(['h2h3', 'b7b6', 'h3h4']);
  await expect(queued(page)).toHaveCount(0);
});

test('friend: taking the pre-moved piece calls off the rest, and it is still your move', async ({ page, friend }) => {
  const { id } = await onlineGame(page, friend, ['e2e4', 'd7d5']);
  await tap(page, 'a2', 'a3');
  await tap(page, 'e4', 'e5'); await tap(page, 'e5', 'e6');
  await reply(friend, id, 'd5e4');
  await expect(page.locator('#status-text')).toHaveText('Your move');
  await expect(queued(page)).toHaveCount(0);
  await tap(page, 'b1', 'c3');
  await expect.poll(async () => (await (await page.request.get('/api/online/' + id)).json()).moves.length).toBe(5);
});

test('friend: a pre-move the server turns down at first is tried again', async ({ page, friend }) => {
  const { id } = await onlineGame(page, friend, ['e2e4', 'e7e5']);
  await tap(page, 'a2', 'a3');
  await tap(page, 'h2', 'h3'); await tap(page, 'h3', 'h4');
  // A draw offer that arrives at the same moment makes the page's copy of the game out of date.
  let first = true;
  await page.route('**/move', async route => { if (first) { first = false; await post(friend, `/api/online/${id}/draw`, { action: 'offer' }); } await route.continue(); });
  await reply(friend, id, 'a7a6');
  await expect.poll(async () => (await (await page.request.get('/api/online/' + id)).json()).moves.slice(2)).toEqual(['a2a3', 'a7a6', 'h2h3']);
  await expect(page.locator('#status-text')).toContainText('1 pre-move');
  await reply(friend, id, 'b7b6');
  await expect.poll(async () => (await (await page.request.get('/api/online/' + id)).json()).moves.at(-1)).toBe('h3h4');
});

test('coach: pre-moves carry on after its check, and a warning calls off the rest', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('rook-replay-settings', JSON.stringify({ coach: true })));
  const go = await slowBot(page, '1k6/pp4p1/2p4p/7N/6Q1/8/8/4K3 w - - 0 1');
  await tap(page, 'e1', 'e2');
  await tap(page, 'e2', 'e3'); await tap(page, 'g4', 'g5'); await tap(page, 'e3', 'd3'); // a pawn takes the queen on g5, and Black then wins
  go();
  await expect(page.locator('#coach')).toContainText(/careful with Qx?g5/, { timeout: 30_000 });
  expect(await history(page)).toEqual(['Ke2', 'Ke3']);
  await expect(queued(page)).toHaveCount(0);
  await page.locator('#coach-go').click();
  await expect.poll(() => history(page)).toHaveLength(3);
});

test('bot: the choice of piece can be cancelled, and still counts if the bot moves meanwhile', async ({ page }) => {
  const go = await slowBot(page, SHUFFLE.replace('7P/8', '8/8').replace('k7/5R2', 'k7/5R1P'));
  await tap(page, 'f7', 'e7');
  await tap(page, 'h7', 'h8');
  await page.locator('#promo-cancel').click();
  await expect(queued(page)).toHaveCount(0);
  await tap(page, 'h7', 'h8');
  go();
  await expect(page.locator('#status')).toHaveText('Your move', { timeout: 30_000 });
  await page.locator('#promo button[aria-label="knight"]').click();
  await expect.poll(() => history(page)).toEqual(['Re7', 'h8=N']);
});

test('friend: a pre-moved pawn becomes the piece you choose', async ({ page, friend }) => {
  const { id } = await onlineGame(page, friend, ['a2a4', 'b7b5', 'a4b5', 'a7a6', 'b5a6', 'h7h6', 'a6a7', 'h6h5']);
  await tap(page, 'h2', 'h3');
  await tap(page, 'a7', 'b8');
  await page.locator('#promo button[data-r="knight"]').click();
  await expect(page.locator('#status-text')).toContainText('1 pre-move');
  expect(await pieceOn(page, 'b8')).toBe(await pieceOn(page, 'g1'));
  await reply(friend, id, 'h5h4');
  await expect.poll(async () => (await (await page.request.get('/api/online/' + id)).json()).moves.at(-1)).toBe('a7b8n');
  await expect(queued(page)).toHaveCount(0);
});

test('friend: a move the connection lost is sent before the pre-move after it', async ({ page, friend }) => {
  const { id } = await onlineGame(page, friend, ['e2e4', 'e7e5']);
  await page.route('**/api/online/**', route => route.abort());
  await tap(page, 'a2', 'a3');
  await tap(page, 'h2', 'h3');
  await page.waitForTimeout(3000); // a few tries that fail
  const moves = async () => (await (await friend.request.get('/api/online/' + id)).json()).moves.slice(2);
  expect(await moves()).toEqual([]);
  await page.unroute('**/api/online/**');
  await expect.poll(moves, { timeout: 30_000 }).toEqual(['a2a3']);
  await reply(friend, id, 'a7a6');
  await expect.poll(moves, { timeout: 30_000 }).toEqual(['a2a3', 'a7a6', 'h2h3']);
});
