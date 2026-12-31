// "Ask me anything about chess" on /coach/ask: the library, when a game was played, how often a move is, why a game was lost, and the free chat.
import { readFileSync } from 'node:fs';
import { Chess } from 'chessops/chess';
import { parseSan } from 'chessops/san';
import { test, expect, newAccount, post } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

const K = await loadSrc('coach-know.js'), F = await loadSrc('coach-facts.js'), S = await loadSrc('ask-coach-server.js');
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const look = async page => { await page.addInitScript(() => localStorage.setItem('cb-coach-paused', '1')); await newAccount(page, { admin: true }); await page.goto('/coach/ask'); };
const ask = async (page, text) => { await page.getByLabel('Ask me anything about chess').fill(text); await page.getByRole('button', { name: 'Ask', exact: true }).click(); };

test('every answer in the library is found by every way to ask for it, and its moves are legal', () => {
  expect(K.LIBRARY.length).toBeGreaterThan(300);
  for (const e of K.LIBRARY) {
    for (const a of e.asks) { const r = K.know(a); expect(r && r.answer && r.answer.title, a).toBe(e.title); }
    expect(!e.go || !!e.go[1], e.title).toBe(true);
    if (!e.moves) continue;
    const pos = Chess.default(); for (const s of e.moves.split(' ')) { const m = parseSan(pos, s); expect(!!m, `${e.title}: ${s}`).toBe(true); pos.play(m); }
    if (e.moves.endsWith('#')) expect(pos.isCheckmate(), e.title).toBe(true);
  }
});
test('the links of the library lead to lessons, puzzle themes and openings that exist', () => {
  const themes = readFileSync(new URL('../src/puzzles.js', import.meta.url), 'utf8').match(/const THEMES = \[[^]*?\n\];/)[0], read = f => JSON.parse(readFileSync(new URL('../src/' + f, import.meta.url), 'utf8')).map(x => x.id), lessons = read('lesson-data.json'), studies = read('opening-study-data.json'), worker = readFileSync(new URL('../src/worker.js', import.meta.url), 'utf8');
  for (const e of K.LIBRARY) if (e.go) {
    const u = new URL(e.go[0], 'https://x');
    if (u.pathname === '/lessons' && u.search) expect(lessons, e.title).toContain(u.searchParams.get('l'));
    else if (u.searchParams.get('theme')) expect(themes, e.title).toContain(`['${u.searchParams.get('theme')}'`);
    else if (u.hash) expect(studies, e.title).toContain(u.hash.slice(1));
    else expect(u.pathname === '/openings' || worker.includes(`'${u.pathname}'`), e.title + ' ' + u.pathname).toBe(true);
  }
});
test('questions in other words, with mistakes, and what isn’t chess', () => {
  const of = q => { const r = K.know(q); return r && r.answer ? r.answer.title : null; };
  for (const [q, want] of [['Why is e4 the most popular move?', 'Why e4 is so popular'], ['wats a fork', 'The fork'], ['zugswang', 'Zugzwang'], ['whats the plan in the London?', 'London System'], ['why cant i castle', 'Why you can’t castle'], ['Can you tell me every single possibility in chess?', 'Every possibility in chess'],
    ['how do i beat the caro kann', 'Caro-Kann Defence'], ['tell me about fischer', 'Bobby Fischer'], ['can pawns go backwards', 'The pawn']]) expect(of(q), q).toBe(want);
  for (const q of ['best pizza in chennai', 'what is the capital of france', 'how tall is virat kohli', 'why is the sky blue']) { expect(of(q), q).toBeNull(); expect(K.isChess(q), q).toBe(false); }
  expect(K.isChess('is Nf3 any good')).toBe(true);
});
test('"how often" and "when": what is asked', () => {
  const often = q => { const x = F.aboutOften(q); return x && [x.mine && 'mine', x.last && 'last', x.start && x.start.join(' '), x.move, x.line && x.line.length && 'after ' + x.line.join(' ')].filter(Boolean).join(' '); };
  for (const [q, want] of [['how often has e4 been played in a game', 'e4'], ['How often is Nf3 played after e4 e5?', 'Nf3 after e4 e5'], ['how common is knight to f3', 'Nf3'], ['how often is e4 e5 nf3 played', 'e4 e5 Nf3'], ['how many times have I played e4', 'mine e4'], ['how often has this move been played in a game', 'last'],
    ['how often is bb5 played after 1. e4 e5 2. Nf3 Nc6', 'Bb5 after e4 e5 Nf3 Nc6']]) expect(often(q), q).toBe(want);
  for (const q of ['how often do I castle', 'how often is e4 played in India', 'why is e4 good', 'how often do you eat']) expect(often(q), q).toBeNull();
  expect(F.aboutOften('how often is castling')).toEqual({ castle: true });
  const book = JSON.parse(readFileSync(new URL('../public/data/human-book.json', import.meta.url), 'utf8')), e4 = F.moveShare(book, [], 'e4'), nf3 = F.moveShare(book, [], 'Nf3');
  expect(e4.exact).toBe(true); expect(e4.share).toBeGreaterThan(0.6); expect(e4.share).toBeLessThan(0.66); // of all 2.5 million, not only of the moves that are listed
  expect(nf3.exact, 'listed for the strongest players only').toBe(false); expect(nf3.most).toBeLessThan(0.05);
  const game = q => { const x = F.aboutGame(q); return x && (x.this ? 'this' : x.game ? x.game.names[0] : x.whole ? x.whole.length + ' moves' : [x.a, x.b, x.year].filter(Boolean).join(', ')) + (x.pgn ? ' pgn' : ''); };
  for (const [q, want] of [['when did this game happen', 'this'], ['When did that game happen?', 'this'], ['when was the immortal game played', 'immortal game'], ['can you give me the pgn of the opera game', 'opera game pgn'], ['when did Fischer beat Spassky in 1972', 'fischer, spassky, 1972'], ['Kasparov vs Topalov', 'kasparov, topalov'],
    ['when was this played: 1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3', '8 moves']]) expect(game(q), q).toBe(want);
  for (const q of ['when was chess invented', 'What is the Immortal Game?', 'when did I play Echo', 'when was Morphy born']) expect(game(q), q).toBeNull();
  expect(F.sayDay('1956.10.17')).toBe('17 October 1956'); expect(F.sayDay('1997.03')).toBe('March 1997'); expect(F.sayDay('1852')).toBe('1852'); expect(F.sayDay('')).toBeNull();
});

const FAMOUS = JSON.parse(readFileSync(new URL('../src/famous-games.json', import.meta.url), 'utf8')).map((g, i) => ({ ...g, id: i + 1 }));
test('the database gives the games of two players once each, with their dates', async () => {
  const env = { DB: { prepare: () => ({ bind: (...ids) => ({ all: async () => ({ results: FAMOUS.filter(g => ids.includes(g.id)) }) }) }) } };
  for (const n of F.NAMED) {
    const d = await S.pairGames(env, FAMOUS, n.a, n.b, n.year), g = d.games.find(x => /immortal|century|opera|evergreen|zugzwang|gold|blue beats/i.test(x.event));
    expect(!!g, n.names[0]).toBe(true); if (n.date) expect(F.dayOf(g), n.names[0]).toBe(n.date);
  }
  const all = (await S.pairGames(env, FAMOUS, 'fischer', 'spassky')).games, first = g => g.moves.split(' ').slice(0, 30).join(' ');
  expect(all.length).toBeGreaterThan(15); expect(new Set(all.map(first)).size).toBe(all.length); expect(all[0].year).toBe(1960);
  expect(F.pgnOf(all[0])).toContain('[Date "1960.??.??"]');
  expect(await S.pairGames(env, FAMOUS, 'x', 'y')).toBeNull();
  expect(await S.pairGames(env, FAMOUS, 'sicilian', 'french')).toEqual({ n: 0, games: [], people: false });
  expect(S.isPlayer(FAMOUS, 'tal')).toBe(true); expect(S.isPlayer(FAMOUS, 'pizza')).toBe(false);
});

test('one box: the library, dates, how often, and what the coach can’t answer', async ({ page, browserName }) => { // the browsers share one database
  await page.route('**/api/ask-coach/search?*', async r => {
    const q = new URL(r.request().url()).searchParams;
    const g = { id: 5, white: 'Donald Byrne', black: 'Robert James Fischer', year: 1956, date: '1956', result: '0-1', event: 'Game of the Century · Third Rosenwald Trophy (The Game of the Century, 1956)', site: 'New York', moves: 'Nf3 Nf6 c4 g6' };
    if (q.has('who')) return r.fulfill({ json: { yes: /byrne|fischer/i.test(q.get('who')) } });
    if (q.has('a')) return r.fulfill({ json: { n: 1, games: [g] } });
    if (q.get('move')) return r.fulfill({ json: { all: 800, n: 520 } });
    return r.continue();
  });
  await look(page);
  const box = page.locator('#l-answer'), no = page.locator('#q-no');
  await ask(page, 'Why is e4 the most popular move?');
  await expect(box.locator('h2')).toHaveText('Why e4 is so popular'); await expect(box.locator('.sq')).toHaveCount(64);
  await ask(page, 'When was the game of the century played?');
  await expect(box.locator('h2')).toHaveText('17 October 1956'); await expect(box).toContainText('Third Rosenwald Trophy, New York');
  await ask(page, 'can you give me the pgn of this game'); await expect(box.locator('pre')).toContainText('1. Nf3 Nf6 2. c4 g6 0-1');
  await ask(page, 'How often has e4 been played in a game?');
  await expect(box.locator('h2')).toHaveText(/^6\d% of the time on move 1$/); await expect(box).toContainText('520 of the 800 games');
  await ask(page, 'how often is Nf3 played after e4 e5'); await expect(box.locator('h2')).toContainText('of the time after 1. e4 e5'); await expect(box.locator('.shares .on')).toContainText('Nf3');
  await ask(page, 'How popular is the Sicilian?'); await expect(box.locator('h2')).toHaveText(/^In \d+% of games$/);
  // Chess, but not known: kept for the owner, without a name.
  const kept = page.waitForResponse(r => r.url().includes('/unanswered'));
  await ask(page, `Which rook smells of cheese in ${browserName}?`); await expect(no.locator('h2')).toHaveText(/got me|new to me|don’t know|never been|good one/); await kept;
  await ask(page, 'best pizza in chennai'); await expect(no).toContainText('Pizza has eight slices');
  const { questions } = await (await page.request.get('/api/admin/coach-questions')).json();
  expect(questions.map(q => q.q)).toContain(`which rook smells of cheese in ${browserName}?`); expect(questions.map(q => q.q)).not.toContain('best pizza in chennai');
  expect(JSON.stringify(questions)).not.toContain('user');
  await page.goto('/admin'); await page.locator(`#cq-list [data-cq*="${browserName}"]`).click(); await expect(page.locator('#cq-list')).not.toContainText(`cheese in ${browserName}`);
});
test('nothing private is kept, and only admins see the list', async ({ page, friend }) => {
  await newAccount(page, { admin: true }); await newAccount(friend);
  for (const q of ['write to me@example.com', 'my number is 9876543210', 'abc']) await post(page, '/api/ask-coach/unanswered', { q });
  const list = (await (await page.request.get('/api/admin/coach-questions')).json()).questions.map(x => x.q).join(' ');
  expect(list).not.toMatch(/example|9876|abc/); expect((await friend.request.get('/api/admin/coach-questions')).ok()).toBe(false);
});
test('why did I lose, and how often I played a move', async ({ page }) => {
  await look(page);
  await ask(page, 'why did I lose?'); await expect(page.locator('#answer')).toContainText(/Not enough|no saved games/i);
  // White leaves the queen on h5 to be taken by a knight.
  await post(page, '/api/games', { variant: 'standard', start_fen: START, moves: 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8c5 f3g5 e8g8 d1h5 f6h5 a2a3 d7d6'.split(' '), player_color: 'white', preset: 'e800', result: 'loss', termination: 'Resignation', extra: '{}' });
  await page.reload(); await ask(page, 'why did I lose?');
  await expect(page.locator('#answer h2')).toHaveText('It turned on move 6', { timeout: 50_000 });
  await expect(page.locator('#answer')).toContainText('You played Qh5'); await expect(page.locator('#answer').getByRole('link', { name: 'See the move' })).toHaveAttribute('href', /at=11/);
  await ask(page, 'how often have I played e4'); await expect(page.locator('#l-answer h2')).toHaveText('In 1 of your 1 game');
  await ask(page, 'how many times have I played Nc6'); await expect(page.locator('#l-answer h2')).toHaveText('In 0 of your 1 game'); // that was the other side
});

// ------------------------------------------------------------ the free chat, with a stand-in for the language model
const { sift, OFFERED } = await loadSrc('coach-chat.js');
test('the free chat leaves out moves, numbers and names it can’t know', () => {
  const facts = ['The fork: A fork is one piece attacking two things. Knights are the best at it.'];
  expect(sift('A fork attacks two things at once. Garry Kasparov invented it. It began in 1851. Play Nf7 to win.', facts, 'what is a fork')).toBe('A fork attacks two things at once.');
  expect(sift('I am not sure about that.', facts, 'x')).toBeNull(); expect(sift('As an AI language model I can’t say.', facts, 'x')).toBeNull(); expect(sift('You should play the', facts, 'x')).toBeNull();
});
test('the free chat is downloaded only when asked for, answers, and can be removed', async ({ page }) => {
  test.skip(!OFFERED, 'not offered yet');
  const FAKE = `export class ModelManager { async clear() {} } export class Wllama { setCompat() {} async exit() {} async loadModelFromUrl(u, o) { o.progressCallback({ loaded: 1, total: 2 }); await new Promise(r => setTimeout(r, 300)); o.progressCallback({ loaded: 2, total: 2 }); }
    async createChatCompletion(o) { return { choices: [{ message: { content: 'Cheese does not help a rook. Bobby Tables played Qh9 in 1999.' } }] }; } }`;
  let asked = 0; await page.route('**/engine/talk/wllama.js', r => { asked++; return r.fulfill({ contentType: 'text/javascript', body: FAKE }); });
  await look(page);
  await ask(page, 'Which rook smells of cheese on Tuesday?'); await expect(page.locator('#q-no')).toContainText('free chat'); expect(asked).toBe(0);
  await page.getByRole('button', { name: /^Download/ }).click(); await expect(page.locator('#chat')).toContainText('Ready!');
  await ask(page, 'Which rook smells of cheese on Tuesday?');
  await expect(page.locator('#q-no .said')).toHaveText('Cheese does not help a rook.'); await expect(page.locator('#q-no')).toContainText('often wrong');
  await page.getByRole('button', { name: /^Remove it/ }).click(); await expect(page.getByRole('button', { name: /^Download/ })).toBeVisible();
});
test('the coach page fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 }); await look(page);
  for (const q of ['how often is e4 played', 'What is the plan in the London?', 'best pizza in chennai']) { await ask(page, q); await expect(page.locator('#l-answer h2, #q-no .said').first()).toBeVisible(); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), q).toBeLessThanOrEqual(0); }
});
