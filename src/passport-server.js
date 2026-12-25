// The server's side of the Chess passport (/passport). Nothing is stored: the stamps are worked out from the games the player has
// won, so older wins count too, and a stamp never goes away, because every win is judged by the rating of that day.
import { FIRST_MOVES, SHORT, STAMPS, stampFor, weakestBot } from './passport-core.js';

const OLD_BOTS = { beginner: 900, casual: 1320, intermediate: 1600, club: 1900, master: 2300, grandmaster: 2700 }; // the names of bots in the oldest games
const field = k => `CASE WHEN json_valid(extra) THEN json_extract(extra, '$.${k}') END`;
const no = k => `COALESCE(${field(k)}, 0) = 0`;

// rating: { games, rating, history } as ratingFrom in worker.js gives it. botElo: the rating of a bot from a saved game's preset.
export async function passportData(env, userId, rating, botElo) {
  // Won from the usual position, without any help. A guest's name is always "Guest": those games don't count, or a second
  // window would be enough to fill the book.
  const { results } = await env.DB.prepare(
    `SELECT id, preset, player_color, created_at, substr(moves, 1, ${FIRST_MOVES * 5}) AS first, ${field('online')} AS online, ${field('opponent')} AS opponent
     FROM games WHERE user_id = ? AND result = 'win' AND variant = 'standard' AND start_fen LIKE 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w %'
       AND (ply_count >= ${SHORT} OR termination = 'Checkmate')
       AND ${['takebacks', 'hints', 'coach', 'evalShown', 'resumedAt', 'unproven'].map(no).join(' AND ')} AND COALESCE(${field('odds')}, 'none') = 'none'
     ORDER BY created_at, id`).bind(userId).all();
  const stamps = {};
  let rated = 0; // rated games finished before the game that is looked at
  const history = rating.history;
  for (const g of results) {
    while (rated < history.length && history[rated].id < g.id) rated++;
    if (g.online) { if (g.opponent === 'Guest') continue; }
    else {
      const bot = OLD_BOTS[g.preset] || botElo(g.preset), least = weakestBot(rated ? history[rated - 1].r : 0, rated);
      if (!bot || (least !== null && bot < least)) continue;
    }
    const id = stampFor(g.player_color, g.first.split(' ').filter(m => m.length >= 4));
    if (id && !stamps[id]) stamps[id] = { game: g.id, t: g.created_at, bot: g.online ? null : OLD_BOTS[g.preset] || botElo(g.preset), friend: g.online ? g.opponent : null };
    if (Object.keys(stamps).length === STAMPS.length) break;
  }
  return { stamps, least: weakestBot(rating.rating, rating.games) };
}
