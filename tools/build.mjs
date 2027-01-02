import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, statSync } from 'fs';
import { createHash } from 'crypto';
import { choices } from './opening-screen.mjs';
import { withMusic } from './music.mjs';
import { SIDES, sidePage, sidePages, sideSwitch } from './sides.mjs';
import { newsLead, newsList, newsMark } from '../src/whats-new.mjs';
import { loadSrc } from './load-src.mjs';
import { LANGUAGE_PAGES, buildLanguages, withLanguages } from './languages.mjs';

const about = await loadSrc('about.js'); // the words about a page, under it
const { guideLinks } = await import('./learn-pages.mjs');
const withAbout = (html, name) => about.withAbout(html, name, guideLinks);
// Install-as-app tags (manifest, icons, service worker, Install button), added to every page.
const PWA_HEAD = readFileSync('../src/pwa-head.html', 'utf8');
// The menu bar (src/nav.html) goes at the top of every page except the logged-out ones and the full-screen clock.
// The move sounds that the menu plays when a set is picked. The number in the address changes with them, so nobody keeps old ones.
const SOUNDS = (await build({ entryPoints: ['../src/sound-menu.js'], bundle: true, format: 'iife', globalName: 'cbSounds', minify: true, write: false, target: ['es2020'] })).outputFiles[0].text;
mkdirSync('../public/data', { recursive: true });
writeFileSync('../public/data/move-sounds.js', SOUNDS);
const SOUNDS_FILE = '/data/move-sounds.js?v=' + createHash('sha256').update(SOUNDS).digest('hex').slice(0, 10);
// The offer to install the app, fetched only when it is about to show.
const APP_OFFER = (await build({ entryPoints: ['../src/app-offer.js'], bundle: true, format: 'iife', globalName: 'cbAppOffer', minify: true, write: false, target: ['es2020'], loader: { '.json': 'json' } })).outputFiles[0].text;
writeFileSync('../public/data/app-offer.js', APP_OFFER);
const NAV = withMusic(readFileSync('../src/nav.html', 'utf8')).replace('<!--SWITCH-->', sideSwitch).replace('/*SIDE_PAGES*/{}', sidePages).replace('/*NEWS*/0, 0', newsMark).replace('__SOUNDS__', SOUNDS_FILE).replace('__APP_OFFER__', '/data/app-offer.js?v=' + createHash('sha256').update(APP_OFFER).digest('hex').slice(0, 10));
const NO_NAV = ['login.html', 'welcome.html', 'privacy.html', 'credits.html', 'terms.html', 'refunds.html', 'contact.html', 'clock.html', 'share.html', 'embed.html', 'tour.html'];
// The opening screen is itself the choice between the sides, so there the switch is hidden from the start: hidden by a script
// only, it shows for a moment while the page is still loading.
const navFor = name => name === 'home.html' ? NAV.replace('class="nv-switch"', 'class="nv-switch" hidden') : NAV;
const withBack = html => html.replace('/*__BACK_ONLINE__*/', () => BACK_ONLINE);
const withNav = (html, name) => NO_NAV.includes(name) ? html : withBack(html.replace(/<body[^>]*>/, m => m + '\n' + navFor(name)));
// The colours and letters of the whole site (src/look.css), after each page's own styles.
const LOOK = `<style>\n${readFileSync('../src/look.css', 'utf8')}</style>\n`;
const withLook = html => html.replace('</head>', () => LOOK + '</head>');
// The three pictures, Training, Just play and Other, on the home page of visitors and of players.
const withChoices = html => withMusic(html.replace('<!--CHOICES-->', () => choices()).replace('<!--VISITOR_CHOICES-->', () => choices(true)));
const withPwa = html => { if (!html.includes('</head>')) throw new Error('no </head>'); return html.replace('</head>', () => PWA_HEAD + '</head>'); };

// Bundle a page script and inline it into its HTML template.
// Pages that visitors without an account (and search engines) can open: a description, canonical address
// and link-preview tags, so Google and chat apps show something useful.
const SEO = {
  'learning.html': ['/learning', 'Learn chess: lessons, practice, openings and endgames · CheckBlitz', 'Everything on CheckBlitz that teaches you chess: the step-by-step Pawn to Queen course, lessons, puzzles by theme, openings, endgames and an analysis board. Free to start.'],
  'playing.html': ['/playing', 'Play chess: bots, friends and puzzle games · CheckBlitz', 'Every way to play on CheckBlitz: bots at every level, friends online, tournaments, Chess960, bughouse, Puzzle Sprint and more. Free to start.'],
  'other.html': ['/other', 'Stats, leaderboards and chess tools · CheckBlitz', 'Your chess stats and settings, the CheckBlitz leaderboards and season leagues, a video and GIF maker for your games, and a chess clock.'],
  'whats-new.html': ['/whats-new', 'What’s new · CheckBlitz', 'Every update to CheckBlitz, newest first: new ways to play, new training, new pieces and more, with a link to try each one.'],
  'puzzles.html': ['/puzzles', 'Chess puzzles · CheckBlitz', 'Free chess puzzles rated to your level: forks, pins, skewers, mates and more, plus Puzzle Sprint. No account needed.'],
  'lessons.html': ['/lessons', 'Chess lessons · CheckBlitz', 'Free interactive chess lessons: checkmate patterns, tactics like forks and pins, zugzwang, zwischenzug and more. Learn by playing the moves.'],
  'school.html': ['/school', 'Chess training: learn chess step by step · CheckBlitz', 'Learn chess on your own: short lessons, exercises that explain why a move is good, a daily grade and a report card. Free to start, no account needed.'],
  'guess.html': ['/games/guess', 'Guess the move: play famous chess games as the winner · CheckBlitz', 'Sit in the winner’s chair in 10 famous chess games by Morphy, Fischer, Kasparov, Anand, Carlsen and more. Guess the big moves and learn why they work.'],
  'mates.html': ['/mates', 'Checkmate patterns: learn 12 and find them yourself · CheckBlitz', '12 famous chess checkmate patterns, from the ladder and the back rank to the smothered mate: see why each one works, then find it in positions from real games. No account needed.'],
  'two-minute-lesson.html': ['/two-minute-lesson', 'Two-minute chess lesson: one small idea every day · CheckBlitz', 'Learn chess two minutes a day: every day one small idea in plain words, one board and one move to find, with the reason why it works. No account needed.'],
  'won-game.html': ['/won-game', 'Win the won game: finish off a winning chess position every day · CheckBlitz', 'Every day a new chess position that is already winning. Can you finish it off against Stockfish? See which move let the win slip and try again. Or save the draw in a position that looks lost. No account needed.'],
  'opening-study.html': ['/opening-study', 'Opening study: learn 20 chess openings move by move · CheckBlitz', 'Pick one of 20 chess openings, 10 with White and 10 with Black: see why each move is played, play it yourself, then use it against a bot. 10 are free without an account.'],
  'traps.html': ['/traps', 'Chess opening traps to learn and try on a bot · CheckBlitz', '20 chess opening traps, 10 with White and 10 with Black: why each move works, and a bot to try them on. 10 are free without an account, and Pro opens all 20.'],
  'story.html': ['/story', 'Chess story mode: beat six pirate bosses · CheckBlitz', 'Sail from island to island, beat a chess boss on each one and win your crew back from the Storm King. Free, no account needed.'],
  'legends.html': ['/legends', 'Play a legend: chess bots that play like Tal, Capablanca and Morphy · CheckBlitz', 'Play chess against bots in the style of Mikhail Tal, José Raúl Capablanca and Paul Morphy, at a level you can beat. Free, no account needed.'],
  'endgames.html': ['/endgames', 'Endgame studies · CheckBlitz', 'Practise key chess endgame positions against full-strength Stockfish, each with a goal to reach. Free, no account needed.'],
  'endgame-ladder.html': ['/endgames/ladder', 'Endgame ladder: win ten chess endgames, from easy to hard · CheckBlitz', 'Ten chess endgames, from a simple pawn race to queen against rook. Each one is a proven win, and the computer defends as well as it can. Win one to climb to the next. Free, no account needed.'],
  'tablebase.html': ['/endgames/tablebase', 'Endgame tablebase · CheckBlitz', 'Set up any chess endgame with up to 7 pieces and see the perfect result and best moves from the tablebase.'],
  'coords.html': ['/coords', 'Coordinates trainer · CheckBlitz', 'Learn the chessboard squares fast: a free coordinates trainer for beginners.'],
  'level.html': ['/level', 'What’s your chess level? Free 2-minute test · CheckBlitz', 'Solve up to 8 puzzles that adapt to you and find your chess level in about 2 minutes. Get the right bot, puzzles and lessons for you. Free.'],
  'find-my-elo.html': ['/find-my-elo', 'Find my chess Elo: play a bot that adapts to you · CheckBlitz', 'What is your chess Elo? Play Echo, a bot that adjusts its level to yours as you play, and get an estimate with an honest range. Free, no account needed.'],
  'gif.html': ['/gif', 'Chess video and GIF maker: turn a game into a video · CheckBlitz', 'Turn any chess game into a sharp video for Shorts and Reels, or into an animated GIF. Paste a PGN, watch the preview and download. Free, no account needed.'],
  'gotw.html': ['/game-of-the-week', 'Game of the week · CheckBlitz', 'The best chess game played on CheckBlitz each week: a win against a strong Stockfish bot, move by move.'],
  'vision.html': ['/vision', 'Chess vision trainer · CheckBlitz', 'Train your chess vision: spot free pieces, find every check, and tell safe pieces from pieces in danger. Free 60-second drills.'],
  'two-players.html': ['/two-players', 'Two-player chess on one device: phone, tablet or computer · CheckBlitz', 'Play chess with someone next to you on one phone, tablet or computer, with a clock for each player. Free, no account needed, and works without internet.'],
  'quiz.html': ['/opening-quiz', 'Chess opening quiz · CheckBlitz', 'Can you name the chess opening from the position? A free 60-second quiz with hundreds of openings and variations.'],
  'analysis.html': ['/analysis', 'Analysis board · CheckBlitz', 'Free chess analysis board with Stockfish: set up a position or load a FEN, play the moves for both sides and see the best ones.'],
};
const escA = t => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const withSeo = (html, name) => {
  const m = SEO[name]; if (!m) return html;
  const [path, title, desc] = m, url = 'https://checkblitz.com' + path;
  return html.replace(/<title>[^<]*<\/title>/, () => `<title>${escA(title)}</title>
<meta name="description" content="${escA(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website"><meta property="og:site_name" content="CheckBlitz">
<meta property="og:title" content="${escA(title)}"><meta property="og:description" content="${escA(desc)}"><meta property="og:url" content="${url}">
<meta property="og:image" content="https://checkblitz.com/landing/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">`);
};
// For the pages with plain scripts: a script of the site as one text, with what it exports under a name.
const windowScript = async (file, globalName) => (await build({ entryPoints: ['../src/' + file], bundle: true, format: 'iife', globalName, minify: true, write: false, target: ['es2020'], nodePaths: [new URL('./node_modules', import.meta.url).pathname] })).outputFiles[0].text;
const BACK_ONLINE = await windowScript('back-online.js', 'BackOnline'); // in the menu bar of every page
async function page(entry, template, out) {
  const res = await build({
    entryPoints: ['../src/' + entry], bundle: true, format: 'iife', minify: true, write: false,
    target: ['es2020'], loader: { '.json': 'json' },
    nodePaths: [new URL('./node_modules', import.meta.url).pathname],
  });
  const js = res.outputFiles[0].text;
  if (/<\/script/i.test(js)) throw new Error(entry + ' contains </script');
  // The embeddable puzzle runs inside other websites: no install code (service worker) there.
  const src = readFileSync('../src/' + template, 'utf8');
  const html = withAbout(withChoices(withSeo(withNav(withLook(out === 'embed.html' ? src : withPwa(src)), out), out)), out).replace('/*__APP__*/', () => js);
  writeFileSync('../public/' + out, html);
  console.log(out, (html.length / 1024).toFixed(0), 'KB');
}

// The free chat of the coach (src/coach-chat.js) isn't offered yet. It needs npm's @wllama/wllama and @wllama/wllama-compat 4.1.0, copied to public/engine/talk:
// esm/index.min.js as wllama.js, esm/wasm/wllama.wasm, and the compat package's wasm/wllama.wasm as wllama-safari.wasm.
mkdirSync('../public', { recursive: true });
// Headers for the static files that skip the Worker (see run_worker_first in wrangler.jsonc): the same
// cross-origin isolation headers the Worker adds to pages, so the engines keep working, plus caching:
// a day for files (the offline cache in sw.js takes care of updates), an hour for the opening pages.
writeFileSync('../public/_headers', ['/pieces/*', '/engine/*', '/data/*', '/icons/*', '/landing/*', '/openings/*', '/learn/*'].map(p =>
  `${p}\n  Cross-Origin-Opener-Policy: same-origin\n  Cross-Origin-Embedder-Policy: require-corp\n  Cross-Origin-Resource-Policy: same-origin\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: SAMEORIGIN\n  Referrer-Policy: strict-origin-when-cross-origin\n` +
  (p === '/openings/*' || p === '/learn/*' ? '  Cache-Control: public, max-age=3600\n' : '  Cache-Control: public, max-age=86400\n')).join('\n'));
writeFileSync('../public/404.html', (await import('../src/not-found.js')).notFoundHtml());
await page('app.js', 'template.html', 'index.html');
await page('database.js', 'database.html', 'database.html');
await page('bughouse.js', 'bughouse.html', 'bughouse.html');
await page('puzzles.js', 'puzzles.html', 'puzzles.html');
await page('tablebase.js', 'tablebase.html', 'tablebase.html');
await page('endgames.js', 'endgames.html', 'endgames.html');
await page('lessons.js', 'lessons.html', 'lessons.html');
await page('clock.js', 'clock.html', 'clock.html');
await page('beta-home.js', 'beta.html', 'beta.html');
await page('beta-spark.js', 'beta-spark.html', 'beta-spark.html');
await page('two-players.js', 'two-players.html', 'two-players.html');
await page('offline.js', 'offline.html', 'offline.html');
await page('share.js', 'share.html', 'share.html');
await page('coords.js', 'coords.html', 'coords.html');
await page('analysis.js', 'analysis.html', 'analysis.html');
await page('repertoire.js', 'repertoire.html', 'repertoire.html');
await page('play.js', 'play.html', 'play.html');
await page('rivals.js', 'rivals.html', 'rivals.html');
await page('tournaments.js', 'tournaments.html', 'tournaments.html');
await page('holiday.js', 'holiday.html', 'holiday.html');
await page('rooms.js', 'rooms.html', 'rooms.html');
await page('vision.js', 'vision.html', 'vision.html');
await page('coach.js', 'coach.html', 'coach.html');
await page('ask-coach.js', 'ask-coach.html', 'ask-coach.html'); // /coach/ask
await page('ladder.js', 'ladder.html', 'ladder.html');
await page('story.js', 'story.html', 'story.html');
await page('quests.js', 'quests.html', 'quests.html');
await page('passport.js', 'passport.html', 'passport.html');
await page('elo.js', 'elo.html', 'find-my-elo.html');
await page('legends-page.js', 'legends.html', 'legends.html');
await page('past-self-page.js', 'past-self.html', 'past-self.html'); // /legends/you
await page('quiz.js', 'quiz.html', 'quiz.html');
await page('gotw.js', 'gotw.html', 'gotw.html');
await page('achievements.js', 'achievements.html', 'achievements.html');

// Keep the lesson count used by the "Graduate" badge in step with the lessons.
{
  const n = JSON.parse(readFileSync('../src/lesson-data.json', 'utf8')).length;
  const w = readFileSync('../src/worker.js', 'utf8');
  const fixed = w.replace(/const LESSON_COUNT = \d+;/, `const LESSON_COUNT = ${n};`);
  if (fixed !== w) writeFileSync('../src/worker.js', fixed);
}

await page('game.js', 'gamepage.html', 'gamepage.html');
await page('gif.js', 'gif.html', 'gif.html');
await page('training.js', 'training.html', 'training.html');
await page('year.js', 'year.html', 'year.html');
await page('school.js', 'school.html', 'school.html');
await page('guess.js', 'guess.html', 'guess.html');
await page('opening-study.js', 'opening-study.html', 'opening-study.html');
await page('traps.js', 'traps.html', 'traps.html');
await page('mates.js', 'mates.html', 'mates.html');
await page('two-minute-lesson.js', 'two-minute-lesson.html', 'two-minute-lesson.html');
await page('won-game.js', 'won-game.html', 'won-game.html');
await page('endgame-ladder.js', 'endgame-ladder.html', 'endgame-ladder.html');
await page('puzzle-maker.js', 'puzzle-maker.html', 'puzzle-maker.html');
await page('player-puzzle.js', 'player-puzzle.html', 'player-puzzle.html'); // /p/<id>
await page('duel.js', 'duel.html', 'duel.html'); // /duel and /duel/<id>
await page('level.js', 'level.html', 'level.html');
await page('embed.js', 'embed.html', 'embed.html');
await page('post.js', 'post.html', 'post.html'); // /admin/puzzle
await page('vpuzzle.js', 'vpuzzle.html', 'vpuzzle.html');
await page('first-puzzle.js', 'welcome.html', 'welcome.html');
// For the pages with plain scripts: the windows "Name this game" and the games with brilliant moves, "What to work on next", the coach's letter, and the alerts and break suggestions in Settings.
const SECOND_TAP = readFileSync('../src/second-tap.js', 'utf8').replace(/^export /gm, '').trim();
const RENAME = await windowScript('rename-game.js', 'RenameGame'), BRILLIANT = await windowScript('brilliant-games.js', 'BrilliantGames'), VISITOR = await windowScript('visitor.js', 'Visitor'), NEXT_STEPS = await windowScript('next-steps.js', 'NextSteps'), LETTER = await windowScript('coach-letter.js', 'CoachLetter'), TURN_ALERTS = await windowScript('turn-alerts.js', 'TurnAlerts'), REST_NOTE = await windowScript('rest-note.js', 'RestNote'), GOOGLE = await windowScript('google-button.js', 'Google'), PASSKEY = await windowScript('passkey-button.js', 'Passkey'), CONFIRM_MOVE = await windowScript('confirm-move.js', 'ConfirmMove');
for (const f of ['login.html', 'beta-lock.html', 'admin.html', 'stats.html', 'profile.html', 'settings.html', 'friends.html', 'blindfold.html', 'tour.html', 'privacy.html', 'credits.html', 'terms.html', 'refunds.html', 'contact.html', 'report.html', 'pro.html', 'challenge.html', 'embedinfo.html', 'leaderboard.html', 'leagues.html', 'home.html']) writeFileSync('../public/' + f, withAbout(withChoices(withNav(withLook(withPwa(readFileSync('../src/' + f, 'utf8').replace('/*__RENAME__*/', () => RENAME).replace('/*__SECOND_TAP__*/', () => SECOND_TAP).replace('/*__BRILLIANT__*/', () => BRILLIANT).replace('/*__VISITOR__*/', () => VISITOR).replace('/*__NEXT_STEPS__*/', () => NEXT_STEPS).replace('/*__LETTER__*/', () => LETTER).replace('/*__TURN_ALERTS__*/', () => TURN_ALERTS).replace('/*__REST_NOTE__*/', () => REST_NOTE).replace('/*__GOOGLE__*/', () => GOOGLE).replace('/*__PASSKEY__*/', () => PASSKEY).replace('/*__CONFIRM_MOVE__*/', () => CONFIRM_MOVE))), f)), f));
for (const [id, s] of Object.entries(SIDES)) { const f = s.path.slice(1) + '.html'; writeFileSync('../public/' + f, withAbout(withSeo(withNav(withLook(withPwa(readFileSync('../src/side.html', 'utf8').replace('<!--SIDE-->', () => sidePage(id)))), f), f), f)); }
writeFileSync('../public/whats-new.html', withAbout(withSeo(withNav(withLook(withPwa(readFileSync('../src/whats-new.html', 'utf8').replace('<!--LEAD-->', newsLead).replace('<!--NEWS-->', newsList))), 'whats-new.html'), 'whats-new.html'), 'whats-new.html'));
// The Worker is bundled (it uses chessops to check online moves), so the deployed file is self-contained.
await build({
  entryPoints: ['../src/worker.js'], bundle: true, format: 'esm', minify: false, outfile: '../public/_worker.js',
  target: ['es2022'], nodePaths: [new URL('./node_modules', import.meta.url).pathname], logLevel: 'error',
});
// Other languages for the pages that come in them (src/i18n).
buildLanguages();
for (const f of LANGUAGE_PAGES) writeFileSync('../public/' + f, withLanguages(readFileSync('../public/' + f, 'utf8'), f));
mkdirSync('../public/engine', { recursive: true });
for (const f of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) copyFileSync('node_modules/stockfish/bin/' + f, '../public/engine/' + f);
mkdirSync('../public/engine/fairy', { recursive: true });
for (const f of ['stockfish.js', 'stockfish.wasm', 'stockfish.worker.js']) copyFileSync('node_modules/fairy-stockfish-nnue.wasm/' + f, '../public/engine/fairy/' + f);
mkdirSync('../public/engine/variants', { recursive: true });
for (const f of ['stockfish.wasm.js', 'stockfish.wasm']) copyFileSync('node_modules/stockfish.js/' + f, '../public/engine/variants/' + f);
mkdirSync('../public/data', { recursive: true });
copyFileSync('../src/openings-data.json', '../public/data/openings.json');
// The Classic (cburnett) pieces are kept as data in src/pieces.json: write them as files.
{
  const P = JSON.parse(readFileSync('../src/pieces.json', 'utf8')), L = { pawn: 'P', knight: 'N', bishop: 'B', rook: 'R', queen: 'Q', king: 'K' };
  mkdirSync('../public/pieces/cburnett', { recursive: true });
  for (const [k, svg] of Object.entries(P)) writeFileSync(`../public/pieces/cburnett/${k[0]}${L[k.slice(1)]}.svg`, svg);
}
// Opening pages for search engines, and the sitemap that lists them (both served without the Worker).
{
  const { buildOpeningPages } = await import('./opening-pages.mjs');
  const { buildLearnPages } = await import('./learn-pages.mjs');
  const urls = ['/', '/tour', '/games', '/challenge', '/embed', ...Object.values(SEO).map(x => x[0]), '/openings/', '/privacy', '/credits', '/terms', '/refunds', '/contact', ...buildOpeningPages('../src/openings-data.json', '../public/openings').slice(1), ...(await buildLearnPages('../public/learn'))];
  if (new Set(urls).size !== urls.length) throw new Error('sitemap lists a page twice');
  // The day on which the words of a page last changed (lastmod.json, kept in the repo), so that Google knows what to read again.
  const files = { '/': 'welcome.html', '/tour': 'tour.html', '/challenge': 'challenge.html', '/embed': 'embedinfo.html', '/privacy': 'privacy.html', '/credits': 'credits.html', '/terms': 'terms.html', '/refunds': 'refunds.html', '/contact': 'contact.html', ...Object.fromEntries(Object.entries(SEO).map(([f, x]) => [x[0], f])) };
  const old = JSON.parse(readFileSync('lastmod.json', 'utf8')), days = {}, today = new Date().toISOString().slice(0, 10);
  for (const u of urls) {
    const f = u.startsWith('/openings/') || u.startsWith('/learn/') ? u.slice(1) + 'index.html' : files[u]; if (!f) continue;
    const words = readFileSync('../public/' + f, 'utf8').replace(/<(script|style)[\s>][\s\S]*?<\/\1>/g, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    const hash = createHash('sha256').update(words).digest('hex').slice(0, 12); days[u] = old[u] && old[u][0] === hash ? old[u] : [hash, today];
  }
  writeFileSync('lastmod.json', '{\n' + Object.entries(days).map(([u, d]) => `  ${JSON.stringify(u)}: ${JSON.stringify(d)}`).join(',\n') + '\n}\n');
  writeFileSync('../public/sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(u => `  <url><loc>https://checkblitz.com${u}</loc>${days[u] ? `<lastmod>${days[u][1]}</lastmod>` : ''}</url>`).join('\n') + '\n</urlset>\n');
}
mkdirSync('../public/data/music', { recursive: true });
copyFileSync('../src/music/home.mp3', '../public/data/music/home.mp3');
copyFileSync('../src/famous-games.json', '../public/data/famous.json');
copyFileSync('../src/human-book.json', '../public/data/human-book.json');
copyFileSync('../src/legend-openings.json', '../public/data/legend-openings.json');
copyFileSync('../src/peak-ratings.json', '../public/data/peaks.json');
// Piece sets (SVG files, each set credited on the main page).
for (const set of readdirSync('../src/pieces')) {
  mkdirSync('../public/pieces/' + set, { recursive: true });
  for (const f of readdirSync('../src/pieces/' + set)) copyFileSync(`../src/pieces/${set}/${f}`, `../public/pieces/${set}/${f}`);
}
mkdirSync('../public/data/puzzles', { recursive: true });
for (const f of readdirSync('../src/puzzle-data')) copyFileSync('../src/puzzle-data/' + f, '../public/data/puzzles/' + f);

// The chess school's fonts (SIL Open Font License, see src/fonts).
mkdirSync('../public/data/fonts', { recursive: true });
for (const f of readdirSync('../src/fonts')) copyFileSync('../src/fonts/' + f, '../public/data/fonts/' + f);
// The licence texts that the credits page links to.
mkdirSync('../public/data/licences', { recursive: true });
for (const f of readdirSync('../src/licences')) copyFileSync('../src/licences/' + f, '../public/data/licences/' + f);

// App icons, manifest and the service worker. The worker's cache name changes whenever the engines or data change.
mkdirSync('../public/icons', { recursive: true });
for (const f of readdirSync('../src/icons')) copyFileSync('../src/icons/' + f, '../public/icons/' + f);
copyFileSync('../src/manifest.webmanifest', '../public/manifest.webmanifest');
// Browsers and installed apps keep an icon until its address changes. So every page, the manifest and the service worker ask for
// the icons with a mark of their contents (/icons/icon-192.png?v=…). The plain addresses keep working.
const iconMark = createHash('sha256');
for (const f of readdirSync('../src/icons').sort()) iconMark.update(f).update(readFileSync('../src/icons/' + f));
const ICON_VERSION = iconMark.digest('hex').slice(0, 8);
const markIcons = text => text.replace(/(["'(]\/icons\/[\w-]+\.png)(?=["')])/g, `$1?v=${ICON_VERSION}`);
mkdirSync('../public/landing', { recursive: true });
for (const f of readdirSync('../src/landing')) copyFileSync('../src/landing/' + f, '../public/landing/' + f);
// The same for the pictures in landing/, each with its own mark: a browser that kept an old one for a day showed it in the new page,
// cropped for the new one, so the opening screen looked zoomed in. Pages that build an address in a script (src/leagues.html) don't get a mark.
const pictureMarks = Object.fromEntries(readdirSync('../src/landing').map(f => [f, createHash('sha256').update(readFileSync('../src/landing/' + f)).digest('hex').slice(0, 8)]));
const markPictures = text => text.replace(/(["' ]\/landing\/)([\w-]+\.webp)(?=["' ])/g, (all, before, f) => { if (!pictureMarks[f]) throw new Error('no picture ' + f); return `${before}${f}?v=${pictureMarks[f]}`; });
{
  const h = createHash('sha256');
  const walk = d => { for (const f of readdirSync(d).sort()) { const p = d + '/' + f; if (statSync(p).isDirectory()) walk(p); else h.update(p).update(readFileSync(p)); } };
  walk('../public/engine'); walk('../public/data'); walk('../public/icons'); walk('../public/pieces');
  h.update(readFileSync('../src/sw.js'));
  // For playing without internet: a mark and the size of each file that can be kept, and one mark for each set of pieces.
  const files = {}, mark = data => createHash('sha256').update(data).digest('hex').slice(0, 10), kb = (p, data) => Math.ceil(data.length / 1024 * (p.endsWith('.woff2') ? 1 : p.endsWith('.wasm') ? .66 : .33)); // about what is left of it on the way
  for (const p of ['engine/stockfish-19-lite-single.js', 'engine/stockfish-19-lite-single.wasm', 'data/openings.json', 'data/human-book.json', 'data/legend-openings.json',
    ...['data/puzzles', 'data/lang', 'data/fonts'].flatMap(d => readdirSync('../public/' + d).sort().map(f => d + '/' + f)).filter(f => !f.endsWith('.txt'))]) { const data = readFileSync('../public/' + p); files['/' + p] = [mark(data), kb(p, data)]; }
  for (const set of readdirSync('../public/pieces').sort()) files[`/pieces/${set}/`] = [mark(readdirSync('../public/pieces/' + set).sort().map(f => f + readFileSync(`../public/pieces/${set}/${f}`)).join()), 0];
  writeFileSync('../public/sw.js', readFileSync('../src/sw.js', 'utf8').replace('__VERSION__', h.digest('hex').slice(0, 12)).replace('__FILES__', () => JSON.stringify(files)));
}
{
  const mark = file => { const before = readFileSync(file, 'utf8'), after = markPictures(markIcons(before)); if (after !== before) writeFileSync(file, after); };
  const walk = d => { for (const f of readdirSync(d)) { const p = d + '/' + f; if (statSync(p).isDirectory()) walk(p); else if (f.endsWith('.html')) mark(p); } };
  walk('../public'); mark('../public/manifest.webmanifest'); mark('../public/sw.js');
}
