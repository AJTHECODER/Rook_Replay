// What Blitz Echo (/coach/ask) says when it isn't asked about chess: hello, thanks, food, the stock market. Always something light that comes back to
// the board, never "sorry" or "invalid". Serious messages never get a joke (echo-care.js), and neither does one that may be serious.
// No language model: words are looked for.
import { plain } from './coach-questions.js';
import { calmAnswer, care, inEnglish, ownLife, worrying } from './echo-care.js';

// Words that make it a chess question, whatever else is in it: "Which rook smells of cheese?" Not here: words with another life, like match, player or London.
const BOARD = /\b(chess\w*|check ?blitz|board|pieces?|pawns?|knights?|bishops?|rooks?|queens?|kings?|castl\w+|checkmates?|mates?|gambits?|openings?|endgames?|endings?|defen[cs]es?|attacks?|variations?|systems?|elo|blitz|stockfish|engine|grandmasters?|gm|fide|tactics?|puzzles?|blunder\w*|stalemate|zugzwang|en passant|promotion|sacrific\w+|carlsen|kasparov|fischer|anand|gukesh|pragg\w*|tal|morphy|nakamura)\b/;

// Questions about the site itself, and anything with a move in it, are no joke either.
const OURS = /\b(pro|account|password|username|website|site|app|training|rating|level|bots?)\b|\b[nbrqk]?x?[a-h][1-8]\b/;

// [words, answers, own]. own: no joke when it is about the player's own life, "my teacher ...", because it may be something serious.
// The narrow ones first: pani puri before puri.
const TOPICS = [
  [/\b(pani ?puri|puchka|golgappa|gol gappa)s?\b/, ['Pani puri is basically bullet chess: one bite, no time to think, and somehow you want another round.']],
  [/\bidl(i|y|is|ies)\b/, ['Idli is the pawn of breakfast: small, round, and you always start with more than you end up with.']],
  [/\bdosas?\b/, ['A dosa is a bishop: long, thin, and it disappears diagonally across the plate.']],
  [/\bpuris?\b/, ['A puri is a pawn that thinks it got promoted. All puffed up, then one poke and it’s over.']],
  [/\b(vadas?|vadai|medu vada)\b/, ['A vada has a hole in the middle. So does my position when I forget to put a pawn there.']],
  [/\b(sambar|sambhar|chutney|rasam)\b/, ['Sambar goes with everything, like a queen. Just don’t bring it out too early.']],
  [/\b(biryani|biriyani|pulao)\b/, ['Biryani is a queen trade I’d take every single time. My king would like some too, but he only moves one step.']],
  [/\bpizzas?\b/, ['Pizza has eight slices, a chessboard has eight files. Coincidence? Yes. But now I’m hungry.']],
  [/\b(food|foods|eat|eating|breakfast|lunch|dinner|snacks?|recipes?|cook(ing)?|restaurants?|hungry|burgers?|noodles|maggi|pasta|rice|roti|chapati|paneer|curry|chicken|sandwich|samosas?|chocolates?|cakes?|biscuits?|cookies?|ice ?cream|fruits?|mango(es)?|apples?|bananas?|vegetables?|milk|coffee|tea|chai|juice|swiggy|zomato)\b/, ['I only eat pieces, and only the ones left hanging. What’s cooking on your board?', 'My kitchen has 64 squares and zero food. I can serve you a fork, though.', 'Tasty question! The only thing I can fry is an undefended knight.']],
  [/\b(stocks?|stock market|share (market|price)s?|shares|sensex|nifty|nasdaq|dow jones|bitcoin|crypto\w*|mutual funds?|invest\w*|trading|gold (rate|price)s?|dollar rate|rupees?|petrol|inflation)\b/, ['Stocks go up, stocks go down, and rooks just go straight. My only tip: invest in your knights early.', 'If I could read the market, I’d own a gold rook by now. What I can tell you: a queen is worth nine, and that price never crashes.', 'The only market I follow is the piece market. Today: two bishops are up, lonely pawns are down.'], true],
  [/\b(weather|rain\w*|temperature|sunny|cloudy|forecast|snow\w*|umbrella)\b/, ['Forecast for your king: stormy, unless you castle. Take cover on g1.', 'No idea if it’s raining outside, but there’s always a storm coming on the h-file.']],
  [/\b(cricket\w*|ipl|t20|odi|kohli|dhoni|rohit sharma|bumrah|sachin|tendulkar|football\w*|soccer|messi|ronaldo|fifa|nba|basketball|tennis|badminton|hockey|kabaddi|formula 1|f1|wwe|olympics?)\b/, ['Great sport, but their king never gets checkmated, so I lose interest.', 'I’d play too, but I’ve got no legs. Only a rook’s base.', 'On my pitch the captain hides in the corner and the horse does all the work.']],
  [/\b(movies?|films?|cinema|netflix|bollywood|hollywood|actors?|actress\w*|songs?|music|singers?|youtube|anime|cartoons?|tv|spider ?man|batman|avengers|marvel|jarvis|harry potter|taylor swift)\b/, ['My favourite film is a 90-minute rook endgame. The ending is a draw, but what a ride.', 'I’ve only seen one show: a knight jumping over everybody. Ten out of ten.']],
  [/\b(fortnite|minecraft|roblox|pubg|free ?fire|bgmi|gta|playstation|xbox|ludo|carrom|monopoly|uno)\b/, ['Good game! In mine you get sixteen characters for free, and the horse is the best one.']],
  [/\b(politics|politicians?|elections?|president|prime minister|modi|trump|government|parliament|vote)\b/, ['I stay out of politics. Between a king and a queen, I already know who does all the work.'], true],
  [/\b(homework|maths?|algebra|physics|chemistry|biology|history homework|exams?|school|teachers?|essays?|photosynthesis|multiplication|equations?)\b/, ['I do one kind of maths: a rook is five, a knight is three, and hanging your queen is minus nine.', 'My whole school is 64 squares, and even there the pawns are never allowed to go back.'], true],
  [/\b(love|girlfriends?|boyfriends?|crush|marry|marriage|dating|kiss)\b/, ['Love advice from a chess coach: protect your queen, and never leave each other hanging.'], true],
  [/\b(dogs?|cats?|puppy|puppies|kittens?|lions?|tigers?|elephants?|monkeys?|cows?|dinosaurs?|snakes?|birds?|animals?|pets?)\b/, ['The only animal I can train is the horse, and it insists on moving in an L.']],
  [/\b(phones?|iphones?|android|laptops?|wifi|chatgpt|gemini|alexa|siri|instagram|whatsapp|facebook|tiktok|reels?)\b/, ['I’m not very techy. My idea of an upgrade is a pawn reaching the last row.'], true],
  [/\b(cars?|bikes?|buses|bus|trains|flights?|planes?|airports?|tesla|ferrari)\b/, ['Fastest ride I know: a rook on an open file. No traffic, no petrol.'], true],
];
const PLACES = [
  [/\bitaly\b/, ['Italy is the knight of Europe. Look at the map: it’s shaped like a leg that’s about to jump over somebody.']],
  [/\bindia\b/, ['India? That’s where chess comes from, so I’m calling it home advantage. The rest of geography, my knight can’t reach.']],
  [/\b(france|paris)\b/, ['France gave us the French Defence: solid, stylish, and one bishop that never gets out of bed.']],
  [/\b(russia|moscow)\b/, ['Russia: big, cold, and somebody there is studying a rook endgame right now.']],
  [/\b(country|countries|capital (city )?of|cities|city|continents?|planets?|moon|mars|space|oceans?|mountains?|america|usa|england|germany|spain|china|japan|pakistan|australia|canada|africa|europe|dubai|chennai|mumbai|delhi|bangalore|bengaluru)\b/, ['My map ends at h8. Everything past that is just rumours.', 'I know exactly 64 places, and the best address is g1, right after castling.']],
];
// About the account or the site, for which there is a page: [words, answer, link].
const SITE = [
  [/\b(delete|remove|erase|close|cancel)\b.*\baccount\b|\baccount\b.*\b(deleted|removed|erased|closed)\b/, 'To have your account deleted, send a message on the contact page and say your username. Your games and everything else you saved go with it, and that can’t be undone.', ['/contact', 'Contact page']],
  [/\b(forgot|forgotten|lost|reset|change|new|dont know|dont remember)\b.*\bpassword\b|\bpassword\b.*\b(forgot|forgotten|lost|reset|change)\b/, 'You can change your password in Settings. If you are logged out and have forgotten it, tap “Forgot password?” on the page where you log in.', ['/settings', 'Settings']],
  [/\bchange\b.*\b(username|user name|my name)\b|\bnew username\b/, 'You can change your username in Settings.', ['/settings', 'Settings']],
  [/\b(is|are|was) (checkblitz |check blitz )?pro (really |still )?(free|paid)\b|\b(what is|whats|what does|how much is|how much does|how do i get|how can i get|get|buy|price of|cost of) (checkblitz |check blitz )?pro\b(?! (player|chess|level|at))/, 'What Pro has in it, and what it costs right now, is on the Pro page.', ['/pro', 'Pro page']],
];
export const aboutSite = typed => { const x = SITE.find(([r]) => r.test(plain(typed))); return x ? { text: x[1], go: x[2] } : null; };
// Chess words in Hindi, Tamil, German, Italian, French and Spanish, as plain() can't keep other letters.
const ABROAD = /शतरंज|चेस|प्यादा|घोड़ा|हाथी|वज़ीर|वजीर|शह|மேட்|சதுரங்க|செஸ்|சிப்பாய்|(?<!\p{L})(schach\p{L}*|springer|läufer|bauern?|turm|rochade|gabel|eröffnung\p{L}*|endspiel\p{L}*|scacc\p{L}*|alfiere|pedon[ei]|arrocco|forchetta|apertur[ae]|échecs|ajedrez|alfil|peón|enroque)(?!\p{L})/iu;
export const chessAbroad = typed => ABROAD.test(String(typed || '').normalize('NFC'));
const HELLO = [
  [/^(hi+|hey+|hello+|yo|namaste|vanakkam|good (morning|afternoon|evening)|sup|whats up)( (there|blitz|echo|blitz echo|coach|buddy|bro))*$/, ['Hey hey! Pull up a chair. What are we fixing today, your opening or that thing you did to your queen?', 'Hello! I’ve been staring at 64 squares all day, so please ask me something.']],
  [/^(thanks?|thank you|thx|ty|cool|nice|great|awesome|ok|okay|wow|good job|well done)( (so much|a lot|very much|you|blitz|echo|blitz echo|coach|bro))*$/, ['Anytime! That’ll be one pawn, please.', 'Happy to help. Now go and scare somebody’s king.']],
  [/^(bye|goodbye|good night|see you|see ya|cya)\b/, ['Bye! Keep your king safe out there.', 'See you! I’ll be right here, guarding the back rank.']],
  [/\b(who|what) are you\b|\bwhats? (is )?your name\b|\bare you (a )?(human|robot|bot|real|ai)\b|\btell me about yourself\b/, ['I’m Blitz Echo, the chess coach of CheckBlitz. Half rook, half echo: you ask, I bounce it back with better moves.']],
  [/\bhow (are|r) (you|u)\b|\bhow is it going\b|\bhows it going\b/, ['Solid as a fianchetto, thanks! How’s your king doing?']],
  [/\btell me a joke\b|\bmake me laugh\b|\bsay something funny\b|\b(chess )?joke\b/, ['Why did the pawn go to the last row? It heard there was a promotion.', 'I’d tell you my best rook joke, but it’s a bit straightforward.', 'My knight never gets lost. It just always takes the L.']],
  [/\bhow old are you\b|\bwhere do you live\b|\bdo you sleep\b/, ['I live on a1, I’m as old as my last move, and I never sleep. Rooks nap in the corner until move 15, though.']],
];
const ANY = ['Ha! That one’s off the board. I live on 64 squares and I like it here.', 'My knight looked in every corner and couldn’t find that one. It did find your king, though.', 'Bold move! Not a chess one, but bold.', 'I asked my bishop. It gave me a sideways look.', 'You’re testing me! I respect it. Now test me on chess.'];

let turn = Math.floor(Math.random() * 60);
const one = list => list[turn++ % list.length];
const among = (list, t) => { const x = list.find(([r]) => r.test(t)); return x ? one(x[1]) : null; };
const calm = typed => ({ kind: 'calm', text: calmAnswer(typed) });
// Before anything is looked up: { kind: 'care' | 'hello' | 'joke' | 'calm', text }, or null for what may be a chess question.
export function smallTalk(typed) {
  const t = plain(typed), serious = care(typed); if (serious) return serious;
  const hello = among(HELLO, t); if (hello) return { kind: 'hello', text: hello };
  if (BOARD.test(t) || OURS.test(t)) return null;
  const topic = TOPICS.find(([r]) => r.test(t)); if (!topic) return null;
  return worrying(typed) || (topic[2] && ownLife(typed)) ? calm(typed) : { kind: 'joke', text: one(topic[1]) };
}
// Nothing was found, and it isn't about chess. A joke only when it can't be something serious: not about the player's own life, and in English.
export const offBoard = typed => (worrying(typed) || ownLife(typed) || !inEnglish(typed) ? calm(typed).text : among(PLACES, plain(typed)) || one(ANY));
// About chess, but there is no answer yet.
export const stuck = () => one(['Ooh, you got me there! That one’s new to me.', 'Okay, that’s a good one. I don’t know it yet, but I’ve written it down.', 'You found a square I’ve never been on. I’ve noted it, so I can learn it.']);
