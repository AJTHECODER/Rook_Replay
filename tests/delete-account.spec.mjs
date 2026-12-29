// Deleting an account takes everything it saved with it, and nothing of anyone else's.
import { test, expect, newAccount, post, PASSWORD } from './helpers.mjs';

const get = async (page, url) => (await page.request.get(url)).json();
// The whole private database, table by table, read through the site's own backup.
async function database(admin) {
  let st;
  do st = await post(admin, '/api/admin/backups/step'); while (!st.done);
  const tables = {};
  for (let i = 0; i < st.chunk; i++) for (const p of await get(admin, `/api/admin/backups/${st.id}/${i}`)) (tables[p.table] ||= []).push(...p.rows);
  return tables;
}
const with_ = (tables, id) => Object.keys(tables).filter(t => tables[t].some(r => r.user_id === id)).sort();

test('deleting an account erases everything it saved, and nothing of other players', async ({ page, friend, browserName }) => {
  test.skip(browserName !== 'chromium', 'only about the server');
  await newAccount(friend, { admin: true });
  const name = await newAccount(page);
  const fill = async who => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
    const today = new Date().toISOString().slice(0, 10);
    const { id } = await post(who, '/api/games', { variant: 'standard', start_fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], player_color: 'white', preset: 'e1000', result: 'loss', termination: 'Checkmate', key: 'k' + Math.random() });
    await post(who, `/api/games/${id}/share`, { on: true });
    expect((await who.request.put(`/api/games/${id}/notes`, { data: { ply: 1, text: 'A note' } })).ok()).toBe(true);
    await post(who, '/api/reviewed', { id });
    await post(who, '/api/puzzles/rush', { mode: '3', score: 5 });
    await post(who, '/api/puzzles/survival', { score: 5 });
    await post(who, '/api/puzzles/daily', { today, solved: true });
    await post(who, '/api/mistakes', { items: [{ fen, posKey: fen.split(' ').slice(0, 4).join(' '), moves: ['h5f7'], played: 'd2d3', playedSan: 'd3', bestSan: 'Qxf7#', cls: 'blunder', moveNo: 4, color: 'white', label: 'Test game', date: Date.now() }], game: 'g' });
    expect((await who.request.put('/api/repertoire', { data: { data: { white: [{ name: 'One', moves: ['e2e4', 'e7e5'] }], black: [], cards: {} } } })).ok()).toBe(true);
    await post(who, '/api/blindfold/result', { level: 1, result: 'win' });
    await post(who, '/api/feature-optin', { on: true });
    await post(who, '/api/recovery', { password: PASSWORD });
    await post(who, '/api/contact', { topic: 'idea', message: 'An idea ' + Math.random() });
    const { id: battle } = await post(who, '/api/battles', { minutes: 3 });
    const { id: duel } = await post(who, '/api/duels', { level: 'easy' });
    await post(who, `/api/duels/${duel}/start`);
    return { id, battle, duel, me: (await get(who, '/api/me')).user.id };
  };
  const theirs = await fill(page), mine = await fill(friend);
  // One game together, over, and an invite that nobody answered.
  const { id: shared } = await post(page, '/api/online', { variant: 'standard', color: 'white', minutes: 0, increment: 0 });
  await post(friend, `/api/online/${shared}/join`);
  await post(friend, `/api/online/${shared}/resign`);
  const { id: waiting } = await post(page, '/api/online', { variant: 'standard', color: 'white', minutes: 0, increment: 0 });

  const before = await database(friend);
  const SAVED = ['blindfold_stats', 'contact_messages', 'daily_puzzle', 'feature_optin', 'game_shares', 'games', 'mistakes', 'puzzle_duel_players', 'puzzle_duels', 'puzzle_stats', 'puzzle_survival', 'recovery_codes', 'repertoire', 'reviewed_games', 'spark_choice'];
  expect(with_(before, theirs.me)).toEqual(expect.arrayContaining(SAVED));
  const others = with_(before, mine.me);
  expect((await friend.request.delete('/api/admin/users/' + theirs.me)).ok()).toBe(true);

  const after = await database(friend), ids = t => (after[t] || []).map(r => r.id);
  expect(with_(after, theirs.me), 'nothing left with their number on it').toEqual([]);
  expect(JSON.stringify(after), 'nor their name').not.toContain(name);
  const noted = after.game_notes.map(r => r.game_id);
  expect(noted).not.toContain(theirs.id);
  expect(noted).toContain(mine.id);
  expect(ids('puzzle_battles')).not.toContain(theirs.battle);
  expect(ids('online_games')).not.toContain(waiting);
  expect(ids('puzzle_duels')).not.toContain(theirs.duel);
  expect(ids('puzzle_duels')).toContain(mine.duel);
  // The other player has kept everything, and the game they played together.
  expect(with_(after, mine.me)).toEqual(others);
  expect(ids('puzzle_battles')).toContain(mine.battle);
  expect((await get(friend, '/api/online/' + shared)).status).not.toBe('active');
  expect((await page.request.get('/api/games')).status()).toBe(401);
});
