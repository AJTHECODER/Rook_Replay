// A few words about a page, under the game or the list: what it is, how it works and where to go next. tools/build.mjs puts them in the
// page itself. Google can't use /api/ (see robots.txt in src/worker.js), so on many pages this is most of what it can read; players see
// exactly the same text. Without it, Google took /school and /story for missing pages (December 2026).
// Only write what the page really does. Names and numbers come from the data of each page, so they stay right when that changes.
// Pages in more languages: this part is English only, so it isn't there in the other languages.
import { STORY } from './story-data.js';
import { COURSE, KINDS } from './school-core.js';
import { STEPS } from './endgame-ladder-core.js';
import { LEVELS } from './legends.js';
import { MATES, FREE as FREE_MATES } from './mates-core.js';
import { TRAPS } from './traps-core.js';
import { STUDIES } from './opening-study-core.js';
import { LESSONS as SHORT } from './short-lessons-core.js';
import GUESS from './guess-data.json';

const and = list => list.join(', ').replace(/, ([^,]*)$/, ' and $1');
const a = (href, text) => `<a href="${href}">${text}</a>`;
const list = items => `<ul>${items.map(i => `<li>${i}</li>`).join('')}</ul>`;
const side = (items, s) => and(items.filter(t => t.side === s).map(t => t.name));

export const ABOUT = {
  'school.html': `<h2>Learn chess step by step</h2>
<p>Pawn to Queen is a chess course for one person: you. It is a map with three lands, and each land has a few topics. A topic starts with a short lesson on the board. After it come exercises, and each one tells you why the right move works.</p>
${list(COURSE.map(l => `<b>${l.name}.</b> ${l.about} Topics: ${and(l.topics.map(t => t.name.toLowerCase().replace(/\?$/, '')))}.`))}
<p>In all there are ${KINDS.Tactics} exercises on tactics, ${KINDS.Openings} on openings and ${KINDS.Endgames} on endgames. Do you know a land already? Pass its test and skip ahead. Days off cost you nothing, because there is no streak to lose.</p>
<p>You can try the level test and the first two topics without an account. For more practice, look at the ${a('/lessons', 'interactive lessons')}, the ${a('/mates', 'checkmate patterns')} and the ${a('/two-minute-lesson', 'two-minute lesson')} of the day. Not sure where to start? ${a('/level', 'Find your chess level')} in about two minutes.</p>`,

  'story.html': `<h2>A chess story in six islands</h2>
<p>The Storm King stole your crew. You sail from island to island, and on each one a boss holds one of your chess pieces. Beat the boss in a game of chess and the piece comes back on board. The bosses get stronger on the way:</p>
${list(STORY.map((s, i) => `<b>${s.place}.</b> ${s.name}, level ${s.elo}, holds your ${s.piece}.`))}
<p>These are full games on a normal chess board. You start against a boss for beginners and finish against one for strong club players. If you lose, you can ask for an easier game against the same boss, and a win still counts.</p>
<p>Story mode is free and you don’t need an account. Without one, your islands are kept in this browser. If you sign up later, they move to your account.</p>
<p>Want to practise before the next boss? Try the ${a('/mates', 'checkmate patterns')}, learn an ${a('/traps', 'opening trap')} or solve some ${a('/puzzles', 'chess puzzles')}. You can also ${a('/legends', 'play a bot in the style of a great player')}.</p>`,

  'learning.html': `<h2>How to learn chess here</h2>
<p><b>New to chess?</b> Start with ${a('/school', 'Pawn to Queen')}. It is a step-by-step course that begins with how the pieces move. The ${a('/lessons', 'lessons')} explain one idea at a time, and you learn by playing the moves. If you don’t know your level yet, a ${a('/level', 'short test')} finds it in about two minutes.</p>
<p><b>Want to win more games?</b> Learn to see the end of the game first. The ${a('/mates', 'checkmate patterns')} show ${MATES.length} ways to catch a king. The ${a('/two-minute-lesson', 'two-minute lesson')} gives you one small idea every day, and the ${a('/vision', 'vision trainer')} helps you spot pieces that nobody protects.</p>
<p><b>Working on your openings?</b> The ${a('/opening-study', 'opening study')} teaches ${STUDIES.length} openings move by move, and there are ${TRAPS.length} ${a('/traps', 'opening traps')} to try on a bot. For names and moves, look in the ${a('/openings/', 'list of chess openings')}.</p>
<p><b>Working on your endgames?</b> Climb the ${a('/endgames/ladder', 'endgame ladder')} or practise the ${a('/endgames', 'endgame studies')} against Stockfish.</p>
<p><b>Played a game already?</b> Put it on the ${a('/analysis', 'analysis board')} and see where it turned. You can also learn from the best: play through ${a('/games', 'famous chess games')}, or ${a('/games/guess', 'guess the winner’s moves')} yourself.</p>`,

  'playing.html': `<h2>Ways to play chess here</h2>
<p><b>Against the computer.</b> There are bots for every level, from a beginner who gives pieces away to one that is very hard to beat. Not sure which one fits? ${a('/find-my-elo', 'Find my Elo')} is a bot that changes its level while you play and then tells you about how strong you are. In ${a('/story', 'story mode')} you beat six bosses to win your crew back. In ${a('/legends', 'Play a legend')} the bots play in the style of Tal, Capablanca and Morphy.</p>
<p><b>With a friend.</b> Play online with a link, or sit next to each other and share a phone or a computer with ${a('/two-players', 'two players, one device')}. Friends can also meet in rooms, clubs and tournaments.</p>
<p><b>With puzzles.</b> The ${a('/puzzles', 'chess puzzles')} follow your level: solve one and the next is a little harder. Puzzle Sprint is against the clock, and in Puzzle Survival you go on until you run out of lives. Every day there is also a ${a('/won-game', 'winning position to finish off')} against Stockfish.</p>
<p><b>Something different.</b> Bughouse is chess for two teams of two, and a new ${a('/challenge', 'challenge')} comes every week.</p>
<p>You can start most of these without an account. With a free account your games, your rating and your progress are saved. If you would like to learn first, go to ${a('/learning', 'Training')}.</p>`,

  'other.html': `<h2>What you find here</h2>
<p><b>Your account.</b> Your stats show how your rating moves, which openings you win with and which badges you have. Settings is the place for your username, your password and how the board behaves. You need a free account for these, because they are about your own games.</p>
<p><b>Winners.</b> The leaderboards show who is on top right now. In the season leagues, Bronze, Silver and Gold, a new season starts every month. The ${a('/game-of-the-week', 'game of the week')} is the best win against a strong bot, and you can play through it move by move.</p>
<p><b>Tools.</b> The ${a('/gif', 'chess GIF and video maker')} turns a game into a video or a moving picture that you can share. You can make your own puzzle and send it to a friend with a link. The chess clock works for games on a real board: put your phone between you and tap it after each move. And CheckBlitz can be saved on your device, so you can play without internet.</p>
<p>Looking for a game instead? Go to ${a('/playing', 'Just play')}. To get better at chess, go to ${a('/learning', 'Training')}. If you have a website of your own, you can put the ${a('/embed', 'daily chess puzzle')} on it for free. A question or a problem? ${a('/contact', 'Write to us')}.</p>`,

  'whats-new.html': `<h2>What CheckBlitz has today</h2>
<p>New things on CheckBlitz are listed on this page, the newest first. When the list is empty, there is still plenty to try. These are good places to start:</p>
${list([
    `<b>${a('/school', 'Pawn to Queen')}</b> is a chess course with three lands, from the first moves to rook endgames.`,
    `<b>${a('/story', 'Story mode')}</b> has six islands with a boss on each one. Beat them all to bring your crew home.`,
    `<b>${a('/legends', 'Play a legend')}</b> lets you play bots in the style of Tal, Capablanca and Morphy.`,
    `<b>${a('/opening-study', 'Opening study')}</b> teaches ${STUDIES.length} openings: see them, play them, then use them against a bot.`,
    `<b>${a('/traps', 'Opening traps')}</b> shows ${TRAPS.length} traps, and what to do when nobody falls for them.`,
    `<b>${a('/mates', 'Checkmate patterns')}</b> teaches ${MATES.length} ways to finish a game.`,
    `<b>${a('/won-game', 'Win the won game')}</b> gives you a new winning position every day. Can you finish it off?`,
    `<b>${a('/gif', 'The GIF maker')}</b> turns your best game into a video to share.`])}
<p>Everything on this list can be tried without an account. To see all there is, look through ${a('/learning', 'Training')} and ${a('/playing', 'Just play')}. Is something missing, or not working the way it should? ${a('/contact', 'Tell us about it')}.</p>`,

  'mates.html': `<h2>Why learn checkmate patterns?</h2>
<p>Most checkmates are not new. The same few shapes come back again and again, in games of beginners and of world champions. When you know the shape, you stop searching through every check and start asking one question: which piece is still missing?</p>
<p>Here you learn ${MATES.length} of them. First you see the pattern on the board: which squares the king would like to use, and why it can’t. Then you find the same checkmate yourself in positions from real games. In the end the patterns are mixed, so nobody tells you which one to look for.</p>
<p>These ${FREE_MATES} are open to everyone, with no account:</p>
${list([
    '<b>The ladder.</b> Two rooks, or a rook and a queen, push the king to the edge line by line.',
    '<b>The back rank.</b> The king is stuck behind its own pawns.',
    '<b>The opera mate.</b> A rook next to the king, protected by a bishop from far away.',
    '<b>The Arabian mate.</b> A rook and a knight catch a king in the corner.',
    '<b>Anastasia’s mate.</b> A knight and a rook catch a king at the side of the board.',
    '<b>The queen’s kiss.</b> The queen stands right in front of the king, and a friend protects her.',
    '<b>The smothered mate.</b> The king’s own pieces take away every square, and a knight gives check.',
    '<b>Boden’s mate.</b> Two bishops cross in front of the king.'])}
<p>The other ${MATES.length - FREE_MATES} are ${and(MATES.slice(FREE_MATES).map(m => m.name.replace(/^./, c => c.toLowerCase())))}. Next, use what you learned in the ${a('/puzzles', 'chess puzzles')}, or finish a ${a('/won-game', 'winning position')} against Stockfish.</p>`,

  'guess.html': `<h2>Ten famous games to play through</h2>
<p>You take the place of the winner. The game plays by itself until a big moment comes. Then it is your turn: which move would you make? You get points for the move from the game, and also for another move that is just as good. If you are stuck, you can ask for help. After each move you read why it works, and at the end there is one idea to take into your own games.</p>
${list(GUESS.map(g => `<b>${g.title}</b> (${g.place}). ${g.hero} against ${g.rival}.`))}
<p>Guessing is a good way to study, because you have to decide before you see the answer. Take your time on each move. Look at checks first, then at captures, then at pieces that have nothing to do.</p>
<p>All ten games are free. To play through more games by great players, open the ${a('/games', 'famous chess games')}. To meet some of these players’ styles on the board, ${a('/legends', 'play a legend')}. The attacks in these games often end in one of the well-known ${a('/mates', 'checkmate patterns')}.</p>`,

  'two-minute-lesson.html': `<h2>One small idea a day</h2>
<p>Every day there is a new short chess lesson. You read one idea in plain words and look at one position. Then you find the move that uses the idea. If your move is not the right one, you can try again. When you find it, you see why it works. It takes about two minutes.</p>
<p>The lessons cover all parts of the game. Some are about attacking, such as opening the h-file. Some are about defending, such as making a window for your king so that it doesn’t get caught on the back row. Others are about endgames, where the king is a strong piece and rooks belong behind the pawns. There are ${SHORT.length} lessons, and after the last one they start again.</p>
<p>Did you miss a day? The row of days under the lesson opens the last seven, so you can catch up. You don’t need an account.</p>
<p>A little every day is easier to keep up than one long evening a month. If you want more after today’s idea, solve a few ${a('/puzzles', 'chess puzzles')}, finish off today’s ${a('/won-game', 'winning position')} against Stockfish, or go on with the course ${a('/school', 'Pawn to Queen')}. Longer explanations of forks, pins and other tricks are in the ${a('/lessons', 'lessons')}.</p>`,

  'opening-study.html': `<h2>How the opening study works</h2>
<p>An opening is easier to remember when you know what each move is for. So every opening here starts with its idea and a simple plan. Then you go through three lines: the main one, and two other answers that you will meet in real games.</p>
${list(['<b>See it.</b> The moves are played for you, with a reason for each one.', '<b>Play it.</b> You make the moves yourself on the board.', '<b>Know it.</b> You play all three lines from memory.', '<b>Use it.</b> You start a game against a bot from that opening.'])}
<p><b>With White:</b> ${side(STUDIES, 'white')}.</p>
<p><b>With Black:</b> ${side(STUDIES, 'black')}.</p>
<p>The ten openings that start with 1.e4 e5 are open to everyone, with no account. They are a good first choice: the pieces come out quickly, and you learn how to fight for the middle. If you like a quiet game with few moves to remember, look at the London System or the Caro-Kann.</p>
<p>When you know an opening, learn the ${a('/traps', 'opening traps')} that belong to it, and test yourself with the ${a('/opening-quiz', 'opening quiz')}. The ${a('/openings/', 'list of chess openings')} has the names and moves of many more.</p>`,

  'won-game.html': `<h2>Can you finish it off?</h2>
<p>Many games are lost from a winning position. One side is ahead, relaxes, and lets the other side back in. Here you can practise that last part. Every day there is a new position in which you are winning, and Stockfish, a very strong chess engine, plays the other side. Your job is to win it.</p>
<p>If the win slips away, you see which move let it go, and you can try again. The positions are easier on Monday and get harder through the week until Sunday. The last seven days stay open, so a missed day is not lost.</p>
<p>There is a second task each day, ${a('/won-game?save', 'Save the draw')}. You are in trouble there, but there is a way to hold on. It trains the other half of the skill: not giving up too early.</p>
<p>Some advice for winning positions: look at what the other side wants before you make your own move. Trade pieces when you have more of them. Bring your king into the game when the queens are gone. And don’t hurry, because a slow win counts as much as a quick one.</p>
<p>No account is needed. To practise the basics, climb the ${a('/endgames/ladder', 'endgame ladder')}, look at the ${a('/endgames', 'endgame studies')} or learn the ${a('/mates', 'checkmate patterns')}.</p>`,

  'traps.html': `<h2>What is an opening trap?</h2>
<p>A trap is a position where the natural move is a mistake. The other side sees something to win, takes it, and loses much more. Here you learn ${TRAPS.length} of them, ten with White and ten with Black. You go through each trap step by step and read why every move works. Then you see what to do if the other side doesn’t fall for it. In the end you can try it on a bot.</p>
<p><b>With White:</b> ${side(TRAPS, 'white')}.</p>
<p><b>With Black:</b> ${side(TRAPS, 'black')}.</p>
<p>Knowing traps helps in two ways. You win a quick game now and then, and you stop falling for them yourself. But don’t play a bad move and just hope. A few of these traps ask you to take a risk, so read what happens when the other side finds the best answer.</p>
<p>Five traps for each colour are open without an account. If you want an opening that you can play every time, trap or no trap, choose one in the ${a('/opening-study', 'opening study')}. You can also look up any name in the ${a('/openings/', 'list of chess openings')}, or see how many you know in the ${a('/opening-quiz', 'opening quiz')}.</p>`,

  'endgame-ladder.html': `<h2>The ten steps</h2>
<p>An endgame is the last part of a chess game, when only a few pieces are left. There are ten on this ladder, from easy to hard. You always play White, and every position is a proven win. Black defends as well as it can, so you really have to know how it is done. Win a step to open the next one.</p>
<ol>${STEPS.map(s => `<li><b>${s.name}.</b> ${s.task}</li>`).join('')}</ol>
<p>Did it go wrong? You can try a step as often as you like, and after a failed try you get a hint. Some of the steps are won by one exact idea, such as walking in front of your own pawn or losing a move on purpose. Once you have seen that idea, you can use it in your own games.</p>
<p>The ladder is free and needs no account. There is more to practise in the ${a('/endgames', 'endgame studies')}. To check any position with up to seven pieces, use the ${a('/endgames/tablebase', 'endgame tablebase')}. And every day there is a new ${a('/won-game', 'winning position to finish off')}.</p>`,

  'legends.html': `<h2>Three great players, three styles</h2>
<p><b>Mikhail Tal</b> came from Riga in Latvia and became world champion in 1960. He loved to attack and gave up pieces to get at the king. Against the Tal bot, stay calm and count: sometimes you can simply take what it offers.</p>
<p><b>José Raúl Capablanca</b> came from Havana in Cuba and was world champion from 1921 to 1927. He was famous for simple, clear chess. The Capablanca bot likes to trade pieces and win the endgame, so look after your pawns.</p>
<p><b>Paul Morphy</b> came from New Orleans and was the best player of the late 1850s. He brought his pieces out fast and opened lines. Against the Morphy bot, castle early and don’t waste moves in the opening.</p>
<p>In the opening the bots use moves that these players chose in their own games. After that they are computer players that prefer moves in that style. They are not the real people, and they don’t play as strongly as the champions did. You pick the level yourself, from ${LEVELS[0]} to ${LEVELS[LEVELS.length - 1]}.</p>
<p>Playing a legend is free and you don’t need an account. To see how the real players won, open the ${a('/games', 'famous chess games')}, or take the winner’s place in ${a('/games/guess', 'Guess the move')}. For a longer adventure there is ${a('/story', 'story mode')}.</p>`,
};

const CSS = `<style>
.page-about { box-sizing:border-box; max-width:1000px; margin:0 auto; padding:30px 20px 48px; color:var(--muted); font:400 16px/1.6 var(--body); text-align:left; }
.page-about h2 { font:400 24px/1.2 var(--head); color:var(--text); margin:0 0 10px; } .page-about p, .page-about ul, .page-about ol { max-width:760px; margin:0 0 12px; } .page-about ul, .page-about ol { padding-left:22px; } .page-about li { margin:0 0 4px; }
.page-about b { color:var(--text); } .page-about a { color:var(--accent); }
html:not([lang="en"]) .page-about { display:none; }
@media (max-width:640px) { .page-about { padding:24px 16px 36px; } }
</style>`;
export function withAbout(html, name) {
  if (!ABOUT[name]) return html;
  if (html.split('</main>').length !== 2) throw new Error(name + ': one </main> expected');
  return html.replace('</main>', () => `</main>\n${CSS}\n<div class="page-about">\n${ABOUT[name]}\n</div>`);
}
