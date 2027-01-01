// Blitz Echo on /coach/ask: questions about a position (Stockfish), funny answers to what isn't chess, the chat so far and the voice.
import { test, expect, newAccount, post } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

const E = await loadSrc('coach-engine.js'), T = await loadSrc('echo-talk.js'), K = await loadSrc('coach-know.js'), G = await loadSrc('echo-stage.js'), S = await loadSrc('ask-coach-server.js');
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

test('questions about a position are understood, and others are left alone', () => {
  const of = q => { const x = E.aboutPosition(q); return x && [x.kind, x.move, x.line && 'after ' + x.line.join(' '), x.fen, x.game && 'move ' + (x.game.number || '?'), x.this && 'here', x.broken && 'broken'].filter(Boolean).join(' '); };
  for (const [q, want] of [['What is the best move after e4 e5 Nf3?', 'best after e4 e5 Nf3'], ['best move here?', 'best here'], ['Who is winning?', 'eval here'], ['whos winning', 'eval here'], ['best reply to e4', 'best after e4'], ['what should white play after 1. d4 d5 2. c4', 'best after d4 d5 c4'],
    ['is Nf3 good after e4 e5', 'move Nf3 after e4 e5'], ['Is Bb5 a good move here?', 'move Bb5 here'], ['what if I play Qh5', 'move Qh5 here'], ['what was the best move at move 12 in my last game', 'best move 12'], ['best move in my last game', 'best move ?'], ['best move after e4 Ke7', 'best broken'],
    ['8/8/8/4k3/8/8/4P3/4K3 w - - 0 1', 'best 8/8/8/4k3/8/8/4P3/4K3 w - - 0 1'], ['who is better in 8/8/8/4k3/8/8/4P3/4K3 black to move', 'eval 8/8/8/4k3/8/8/4P3/4K3 b - - 0 1']]) expect(of(q), q).toBe(want);
  for (const q of ['what is the best first move', 'What are my best openings?', 'did I win my last game', 'how often is Nf3 played after e4 e5', 'what should I practise?', 'Why is e4 good', 'Who won the world championship in 1999?', 'what should I play against the Sicilian', 'Is Magnus better than Kasparov', 'Who wins king and pawn vs king']) expect(of(q), q).toBeNull();
  expect(E.positionOf('8/8/8/8/8/8/8/8 w - - 0 1').wrong).toMatch(/king|empty/); expect(E.positionOf('QQQQkQQQ/QQQQQQQQ/QQQQQQQQ/8/8/8/8/4K3 w - - 0 1').wrong).toBeTruthy(); expect(E.positionOf(START).pos).toBeTruthy();
  expect(E.verdict({ type: 'mate', value: -2 }, 'white').head).toBe('Black has checkmate in 2'); expect(E.verdict({ type: 'cp', value: 300 }, 'black').head).toBe('Black is winning');
});
test('what isn’t chess gets a joke, and chess never does', () => {
  for (const q of ['idli', 'dosa', 'puri', 'pani puri', 'how to make idli', 'What is the rate of stock market trends?', 'bitcoin price', 'who won the cricket match', 'weather in London', 'best pizza in chennai']) {
    const s = T.smallTalk(q); expect(s && s.kind, q).toBe('joke'); expect(s.text, q).not.toMatch(/sorry|invalid|cannot|error/i);
  }
  expect(T.offBoard('Where is Italy?')).toContain('Italy is the knight of Europe');
  for (const q of ['hi', 'thanks!', 'who are you', 'tell me a joke']) expect(T.smallTalk(q).kind, q).toBe('hello');
  for (const q of ['I want to die', 'i feel so lonely', 'my grandmother passed away', 'they bully me at school']) expect(T.smallTalk(q).kind, q).toBe('care');
  for (const q of ['trade queens', 'London System', 'fried liver', 'Which rook smells of cheese?', 'when did Fischer die', 'how much is Pro', 'I love e4', 'is chess good for maths', 'how do I train']) expect(T.smallTalk(q), q).toBeNull();
  // Nothing that the library answers is taken for a joke: a sure answer goes first (askTyped in src/ask-coach.js).
  for (const e of K.LIBRARY) for (const a of e.asks) { const s = T.smallTalk(a), k = K.know(a); expect(!s || k.score > 0.9, a).toBe(true); }
});
test('moves are read aloud as words', () => {
  expect(G.spoken('I’d play Nxf3+')).toBe('I’d play knight takes f3 check'); expect(G.spoken('1. e4 e5 2. O-O')).toBe('e4 e5 castles kingside'); expect(G.spoken('exd8=Q#')).toBe('e takes d8 becomes a queen checkmate');
});
const v = (name, lang, localService = true) => ({ name, lang, localService, voiceURI: name });
test('he speaks with a man’s voice, British first, from the device itself', () => {
  const pick = (list, chosen) => (G.pickVoice(list, chosen) || {}).name;
  const mac = [v('Samantha', 'en-US'), v('Fred', 'en-US'), v('Zarvox', 'en-US'), v('Daniel', 'en-GB'), v('Rishi', 'en-IN'), v('Thomas', 'fr-FR'), v('Google UK English Male', 'en-GB', false)];
  expect(pick(mac)).toBe('Daniel'); expect(pick(mac, 'Rishi')).toBe('Rishi'); expect(pick(mac, 'gone')).toBe('Daniel');
  expect(pick([v('Microsoft Zira - English (United States)', 'en-US'), v('Microsoft David - English (United States)', 'en-US'), v('Microsoft Ryan Online (Natural) - English (United Kingdom)', 'en-GB', false)])).toMatch(/David/);
  expect(pick([v('English United States', 'en_US'), v('English United Kingdom', 'en_GB')])).toBe('English United Kingdom'); expect(pick([v('Anna', 'de-DE')])).toBeUndefined();
  expect(G.usable(mac).map(x => x.name)).not.toContain('Zarvox'); expect(G.isGuy(v('Samantha', 'en-US'))).toBe(false);
});
test('games that begin like a line are found by the index, without reading the whole table', async () => {
  let sql, args; await S.openingGames({ DB: { prepare: s => { sql = s; return { bind: (...a) => { args = a; return { all: async () => ({ results: [] }) }; } }; } } }, 'e4 e5');
  expect(sql).toContain('moves >= ?2 AND moves < ?3'); expect(sql).not.toContain('substr');
  const begins = m => m === args[0] || (m >= args[1] && m < args[2]);
  for (const [m, yes] of [['e4 e5', true], ['e4 e5 Nf3', true], ['e4 e5 a3 a6', true], ['e4 e6', false], ['e4 e5+', false], ['e4', false], ['d4 e5', false]]) expect(begins(m), m).toBe(yes);
});

const open = async page => { await page.addInitScript(() => { localStorage.setItem('cb-coach-paused', '1'); window.said = []; Object.defineProperty(window, 'speechSynthesis', { value: { cancel() {}, getVoices: () => [], speak: u => window.said.push(u.text) } }); window.SpeechSynthesisUtterance = function (t) { this.text = t; }; }); await newAccount(page, { admin: true }); };
const ask = async (page, text) => { await page.getByLabel('Ask me anything about chess').fill(text); await page.getByRole('button', { name: 'Ask', exact: true }).click(); };
test('a chat: jokes, Stockfish, the database and what was said before', async ({ page }) => {
  await open(page);
  await post(page, '/api/games', { variant: 'standard', start_fen: START, moves: 'f2f3 e7e5 g2g4 d7d6 b1c3 d8h4 a2a3 h4e1'.split(' ').slice(0, 6), player_color: 'white', preset: 'e800', result: 'loss', termination: 'Checkmate', extra: '{}' });
  await post(page, '/api/games', { variant: 'standard', start_fen: START, moves: 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7'.split(' ').concat([]), player_color: 'white', preset: 'e800', result: 'win', termination: 'Checkmate', extra: '{}' });
  await page.goto('/coach/ask');
  await expect(page.getByRole('heading', { name: 'Blitz Echo' })).toBeVisible(); await expect(page.getByText('Every game has an echo.')).toBeVisible();
  const no = page.locator('#q-no'), box = page.locator('#l-answer'), now = page.locator('#now');
  await ask(page, 'dosa'); await expect(now).toHaveText('dosa'); await expect(no).toContainText('A dosa is a bishop'); await expect(page.locator('#q')).toHaveValue('');
  await page.getByRole('button', { name: 'Voice' }).click();
  await ask(page, 'best move here'); await expect(box.locator('h2')).toHaveText('Which position?'); await expect(page.locator('#log .me')).toHaveText(['dosa']); await expect(page.locator('#log')).toContainText('A dosa is a bishop');
  await ask(page, 'What is the best move after e4 e5 Bc4 Nc6 Qh5 Nf6?');
  await expect(box.locator('h2')).toHaveText('I’d play Qxf7#', { timeout: 60_000 }); await expect(box).toContainText('White has checkmate in 1'); await expect(box.locator('.sq.hit')).toHaveCount(2);
  await expect.poll(() => page.evaluate(() => window.said.join(' '))).toContain('I’d play queen takes f7 checkmate');
  await ask(page, 'is Qf3 good here?'); await expect(box.locator('h2')).toHaveText(/Qf3/); await expect(box).toContainText('I’d play Qxf7#');
  await ask(page, 'is Ke5 good here?'); await expect(box.locator('h2')).toHaveText('Ke5 isn’t possible there');
  await ask(page, 'who is winning after e4'); await expect(box.locator('h3').first()).toHaveText('What people play here'); await expect(box).toContainText('In the games database');
  await box.getByRole('button', { name: /look again/ }).click(); await expect(now).toContainText('What now?'); await expect(box.locator('h2')).toHaveText(/^I’d play/);
  await ask(page, 'What is a fork?'); await expect(box.locator('h2')).toHaveText('The fork'); await expect(page.locator('#answer')).toBeHidden();
  await ask(page, 'best move after e4 Ke7'); await expect(box.locator('h2')).toHaveText('Those moves don’t fit together');
});
test('another voice can be picked, and is kept', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('cb-coach-paused', '1'); window.said = []; const v = (name, lang) => ({ name, lang, localService: true, voiceURI: name }), voices = [v('Samantha', 'en-US'), v('Daniel', 'en-GB'), v('Rishi', 'en-IN')];
    Object.defineProperty(window, 'speechSynthesis', { value: { cancel() {}, getVoices: () => voices, speak: u => window.said.push(u.voice.name) } }); window.SpeechSynthesisUtterance = function (t) { this.text = t; };
  });
  await newAccount(page, { admin: true }); await page.goto('/coach/ask'); await expect(page.locator('#q-form')).toBeVisible();
  const list = page.getByLabel('Blitz Echo’s voice'), said = () => page.evaluate(() => window.said.at(-1)); await expect(list).toBeHidden();
  await page.getByRole('button', { name: 'Voice', exact: true }).click(); await expect(list).toHaveValue('Daniel');
  await ask(page, 'dosa'); await expect.poll(said).toBe('Daniel');
  await list.selectOption('Rishi'); await expect.poll(said).toBe('Rishi');
  await page.reload(); await expect(list).toHaveValue('Rishi'); await ask(page, 'idli'); await expect.poll(said).toBe('Rishi');
});
test('no help while a rated game is going on', async ({ page }) => {
  await open(page); await page.goto('/coach/ask'); await expect(page.locator('#q-form')).toBeVisible();
  await page.evaluate(() => localStorage.setItem('chess960-vs-stockfish-v1', JSON.stringify({ gid: 'x', mode: 'engine', preset: 'e800', variant: 'standard', moves: ['e2e4'], odds: 'none' })));
  await ask(page, 'best move after e4 e5'); await expect(page.locator('#l-answer h2')).toHaveText('Finish your game first');
});

test('everybody finds it by its icon at the top left, and a visitor is told what it is', async ({ page }) => {
  const api = []; page.on('request', r => { if (r.url().includes('/api/ask-coach')) api.push(r.url()); });
  for (const path of ['/', '/learning', '/board']) {
    await page.goto(path); const icon = page.getByRole('link', { name: 'Blitz Echo', exact: true }).first();
    await expect(icon, path).toBeVisible(); await expect(icon).toHaveAttribute('href', '/coach/ask');
    const a = await icon.boundingBox(), logo = await page.getByRole('link', { name: 'CheckBlitz' }).first().boundingBox();
    expect(a.x >= logo.x + logo.width - 1 && a.x < logo.x + logo.width + 40 && a.y < 60, path + ': right after the logo').toBe(true);
  }
  expect(api, 'a page with the icon asks the server for nothing more').toEqual([]);
  await page.getByRole('link', { name: 'Blitz Echo', exact: true }).first().click();
  await expect(page.locator('#note')).toContainText('you need an account first');
  await expect(page.locator('#note').getByRole('link', { name: 'Log in' })).toHaveAttribute('href', /next=\/coach\/ask/);
  for (const q of ['', '/search?move=e4', '/events', '/moves']) expect((await page.request.get('/api/ask-coach' + q)).status(), 'no answers from the database without an account').toBe(401);
});
test('counting through the whole games database has a daily limit', async ({ page }) => {
  await newAccount(page);
  const ask = q => page.request.get('/api/ask-coach/search?' + q).then(r => r.status()), all = [];
  for (const f of 'abcdefgh') for (const r of '123456') all.push(f + r);
  const got = []; for (const m of all) got.push(await ask('move=' + m));
  expect(got.slice(0, 40).every(s => s === 200)).toBe(true); expect(got.slice(40)).toContain(429); expect(got.at(-1)).toBe(429);
  expect(await ask('player=Tal')).toBe(200); expect(await ask('line=e4')).toBe(200);
  await page.goto('/coach/ask'); await page.fill('#q', 'How often is Qh7 played?'); await page.locator('#q-form .send').click();
  await expect(page.locator('#l-answer')).toContainText('enough counting for today');
});
