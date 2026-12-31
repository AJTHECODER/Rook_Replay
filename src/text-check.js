// What players can't write where others see it: room messages, names of rooms, clubs, tournaments, games and puzzles,
// notes on a shared game, and usernames. It catches the common cases; reports catch the rest.
// (?!...): Shital, Shitla, Shittu, Slutsky, Pornchai, Pornima, Ganduri and Lawden are ordinary names, and WhoReally is two words.
const RUDE_START = /^(fuck|motherfuck|shit(?!al|ij|an|ik|iz|es|ha|la|ol|tu)|bullshit|bitch|cunt|nigger|nigga|faggot|whore(?!al|gret|mem)|slut(?!sk)|rapist|porn(?!ima(?!ge)|ch|th|pi|sa|si|na|ti|wa)|penis(?!ola|cola)|vagina|pussy|asshole|arsehole|dickhead|wanker|twat|retard|chutiya|chutiye|madarchod|maderchod|behenchod|bhenchod|benchod|bhosdi|bhosadi|gandu(?!ri)|lavde|lawde(?!n)|arschloch|hurensohn|fotze|wichser|schlampe|vaffanculo|stronz[oaie]|puttan[ae])/;
// The same in Hindi and Tamil letters. Written as roomTextProblem gets it (NFKD).
const RUDE_LETTERS = new RegExp('चूतिय|चुतिय|मादरचो|बहनचो|बहेनचो|भेनचो|भोसड|भोसडी|गांडू|गाण्डू|लौड़|रंडी|புண்டை|தேவடியா|தேவிடியா|ஓத்தா|கூதி'.normalize('NFKD'));
const RUDE_WORD = new Set(['fuk', 'fck', 'fuc', 'fag', 'rape', 'raped', 'cock', 'dick', 'ass', 'cum', 'sex', 'sexy', 'nude', 'nudes', 'kys', 'stfu', 'wtf', 'hoe', 'randi', 'bastard', 'nazi', 'nazis', 'hitler']);
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };
const unleet = w => w.replace(/[013457@$!]/g, c => LEET[c]);
// Digits of other scripts (Hindi, Tamil, Arabic, Bengali…) as 0 to 9. The numbers are where each script's zero is.
const ZEROS = [0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xe50, 0xed0, 0xf20, 0x1040];
const plainDigits = t => t.replace(/[^\x00-\u065f]/g, c => { const n = c.charCodeAt(0), z = ZEROS.find(z => n >= z && n < z + 10); return z ? String(n - z) : c; });
// Long numbers that are not phone numbers: a date (24.12.2026, or 2026.12.24 as in a PGN), and two chess ratings next to each other (1200 1350).
const A_DATE = /(?<![\d.-])(?:(?:0?[1-9]|[12]\d|3[01])([.-])(?:0?[1-9]|1[0-2])\1(?:1[5-9]|20)?\d\d|(?:1[5-9]|20)\d\d([-.])(?:0?[1-9]|1[0-2])\2(?:0?[1-9]|[12]\d|3[01]))(?!\d|[.-]\d)/g;
const twoRatings = n => { const m = n.trim().match(/^([1-9]\d{2,3})[\s-]+([1-9]\d{2,3})\D*$/); return (!!m && m[1] <= 3500 && m[2] <= 3500) || /^[12]\d{3}(?:[\s-]+[12]\d{3})+\D*$/.test(n.trim()); };
// Chess with many digits in it: castling written 0-0, results (1-0), evaluations (+0.5, -1.3, 0.2), and a day written "Dec 24 2026".
const CHESS_NUMBERS = /(?<![\d-])(?:1-0|0-1|1\/2-1\/2)(?![\d-])|(?<![\d-])0-0(?:-0)?(?![\d-])|(?<![\d.])(?:[+-]\d{1,2}|0)\.\d{1,2}(?![\d.])|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2},? 20\d\d\b/g;
// A FIDE ID, and days in a row: "5.1. 12.1. 19.1."
const OTHER_NUMBERS = /\bfide(?: id)?(?: is)?[:# ]{1,3}\d{5,8}(?!\d| ?-?\d)|(?<![\d.])(?:(?:0?[1-9]|[12]\d|3[01])\.(?:0?[1-9]|1[0-2])\.(?:,? +|$)){2,}(?!\d)/g;
// Pages or puzzles that follow each other: 12 13 14 15.
const counting = n => { const l = (n.match(/\d+/g) || []).map(Number); return l.length > 3 && l.every((x, i) => !i || x === l[i - 1] + 1); };
const DIGIT_WORDS = /(?:\b(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|double|triple)\b[\s,.-]*){7,}/;
// "name at gmail dot com", "name (at) example [dot] com", "name@gmail dot com", "my gmail is…"
const DOT = String.raw`\s*[([{]?\s*\bdot\b\s*[)\]}]?\s*`, MAIL = 'gmail|yahoo|hotmail|outlook|icloud|rediffmail|protonmail';
const WORDY_EMAIL = new RegExp(String.raw`\w${DOT}(?:com|net|org|edu|co)\b|[([{]\s*at\s*[)\]}]\s*\w+[.\s]|@\s*(?:${MAIL})\b|\bat\s+(?:gmail|yahoo|hotmail|rediffmail)\b(?!!)|\b(?:gmail|hotmail|rediffmail)\b|डॉट\s*कॉम|जीमेल`);
// Names of apps where a chat could go on out of sight. "Insta" on its own is also chess talk: insta-win, insta-move.
const APPS = /\b(?:whats ?app|instagram|snap ?chat|telegram|discord|facebook|tik ?tok|wechat)\b|\b(?:on|my|your|have) we chat\b|\binsta\b(?!\W*(?:win|won|mate|loss|lose|lost|move|resign|draw|kill|queen|premove))|\b(?:me|add|you|u|talk|chat) on snap\b|\bsnap ?id\b|\big\s*[:=@]|व्हाट्सऐप|व्हाट्सएप|वॉट्सऐप|इंस्टाग्राम/;

// Disguises, only looked for in texts, not in usernames (JohnFK is a name). Short forms and other spellings:
const RUDE_SHORT = /^(?:f+k+(?:u|n|in|ing|er|ed)?|fck(?:u|n|in|ing|er|ed)|fcuk\w*|fvck\w*|fuxk|phuck\w*|fuq|sht|shyt|btch|bytch|biatch|cnut|azzhole|mofo|gtfo|bsdk)$/;
// Words looked for in pieces ("b it ch", "fu ck") and behind stars ("f**k"). Only exact words, and none that two
// ordinary words make ("the pen is", "who re").
const RUDE_WHOLE = new Set(['fuck', 'fucks', 'fucked', 'fucker', 'fuckers', 'fucking', 'fuckyou', 'fuckoff', 'motherfucker', 'shit', 'shits', 'shitty', 'bullshit', 'bitch', 'bitches', 'cunt', 'cunts', 'nigger', 'niggers', 'nigga', 'niggas', 'faggot', 'asshole', 'assholes', 'dickhead', 'pussy', 'chutiya', 'chutiye', 'madarchod', 'behenchod', 'bhenchod', 'bhosdike', 'gandu']);
// Cyrillic and Greek letters that look like ours, read as ours when they stand in a word with Latin letters.
const LOOKALIKE = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', к: 'k', т: 't', н: 'h', ѕ: 's', α: 'a', ε: 'e', ο: 'o', ι: 'i', κ: 'k', τ: 't', υ: 'u' };
const sameLetters = t => t.replace(/[a-z\u0370-\u03ff\u0400-\u04ff]+/g, w => /[a-z]/.test(w) ? w.replace(/[^a-z]/g, c => LOOKALIKE[c] || c) : w);
// "f uuu ck" as "f u ck". A double s at the end stays: "a bit chess" is fine.
const squeeze = w => [w, w.replace(/(.)\1+(?!$)|([^s])\2+$/g, '$1$2')];
function disguised(plain) {
  const parts = plain.split(/\s+/);
  // Pieces: a chess square (b1, f4) or a number of a move (12.) ends a run; signs alone (|, -) don't.
  const pieces = [], said = [];
  for (const p of parts) {
    if (/^[a-h][1-8][+#!?.,]*$|\d\.|\d\d/.test(p)) { pieces.push(null); said.push(''); continue; }
    const w = unleet(p.replace(/^[^a-z0-9@$!]+|[^a-z0-9@$]+$/g, '')).replace(/[^a-z]/g, '');
    if (w) { pieces.push(w); said.push(p.replace(/^[^a-z0-9@$!]+|[^a-z0-9@$]+$/g, '')); }
    if (ENDS.test(p)) { pieces.push(null); said.push(''); }
  }
  for (let i = 0; i < pieces.length; i++) for (let j = i, w = ''; j < pieces.length && pieces[j] && w.length < 24; j++) {
    w += pieces[j];
    if (j > i && squeeze(w).some(x => RUDE_WHOLE.has(x)) && !innocent(said.slice(i, j + 1))) return true;
  }
  if ((plain.match(/[a-z]+/g) || []).some(w => RUDE_ANYWHERE.test(w))) return true; // "youb…" written together
  return parts.some(p => {
    const w = p.replace(/^[^a-z]+|[^a-z]+$/g, '');
    if (RUDE_SHORT.test(w.replace(/[^a-z]/g, ''))) return true;
    if (!/^[a-z]+(?:[*#%&•|]+[a-z]+)+$/.test(w)) return false;
    // Each star is a letter; "f*k" may hide one more.
    const hidden = new RegExp('^' + w.replace(/[*#%&•|]+/g, m => `[a-z]{${m.length},${m.length + 1}}`) + '$');
    return [...RUDE_WHOLE].some(x => hidden.test(x));
  });
}

// Ordinary words next to each other that only read like a rude one: "gg and u?", "shh it is a secret", "the Bulls hit 100", "I got 5 hits".
const innocent = run => run.includes('and') || /^(shh+ its?|bulls hits?|\d+ hits?)$/.test(run.join(' '));
// A full stop or a comma after one of these ends a run: "just a bit, ch on e8", "sh, it is a trap".
const ENDS = /^(bit|sh+|gg|bulls)[,.;:!?]+$/;

const rudeWord = w => [w, w.replace(/(.)\1+/g, '$1'), w.replace(/(.)\1{2,}/g, '$1$1')].some(x => RUDE_WORD.has(x) || RUDE_START.test(x));
// Why this can't be shown to others, or null if it can.
export function roomTextProblem(text) {
  // "FK Partizan" is a football club, and "S&T" are two letters. Only in capitals, and not "FK You".
  text = text.replace(/(?<![\p{L}\p{N}])FK(?= (?!(?:You|U|Ya|Off|Him|Her|Them|This|That|It|Me|My|All|The|Your|Yourself)(?!\p{L}))\p{Lu}\p{Ll}+)/gu, ' ').replace(/(?<![\p{L}\p{N}&*])(?!F&[KUCQ])[A-Z]&[A-Z](?![\p{L}\p{N}&*])/gu, ' ').replace(/\b(who)['’]re\b/gi, '$1 are');
  const plain = sameLetters(plainDigits(text.normalize('NFKD').replace(/[\u0300-\u036f\u200b-\u200f\u2060\ufeff\ufe0f\u20e3]/g, '').toLowerCase())).replace(/(?<=\d{4})[,_/](?=\d{4})/g, ' '); // 98765,43210
  if (RUDE_LETTERS.test(plain) || /\bkill (?:yo)?ur ?self\b/.test(plain)) return 'Please use kind words here.';
  if (/https?:|www\.|\b[a-z0-9-]+\.(com|net|org|io|gg|tv|app|dev|xyz|link|ly|info|site|online|shop|co\.[a-z]{2})\b|\b(wa|t)\.me\b|\byoutu\.be\b|\b[a-z0-9-]+\.[a-z]{2,}\/\S/.test(plain.replace(/\b(https?:\/\/)?(www\.)?checkblitz\.com\b/g, ''))) return 'Links to other websites can’t be sent here.';
  if (/[^\s@]+@[^\s@]+\.[a-z]{2,}/.test(plain) || WORDY_EMAIL.test(plain) || DIGIT_WORDS.test(plain) || (plain.replace(A_DATE, ' | ').replace(CHESS_NUMBERS, ' | ').replace(OTHER_NUMBERS, ' | ').match(/(?:\d[\s().-]*){8,}/g) || []).some(n => !twoRatings(n) && !counting(n))) return 'To keep everyone safe, please don’t share phone numbers or email addresses.';
  if (APPS.test(plain) || APPS.test(plain.replace(/[a-z013457@$!]{6,}/g, unleet))) return 'To keep everyone safe, please don’t share accounts on other apps. Chat here instead.';
  const words = plain.split(/\s+/).flatMap(w => { const bare = w.replace(/^[^a-z0-9@$]+|[^a-z0-9@$]+$/g, ''); return [bare.replace(/[^a-z]/g, ''), /[a-z@$]/.test(bare) ? unleet(bare).replace(/[^a-z]/g, '') : '']; }); // a plain number (455) is not a word
  // "f u c k": single letters in a row are read as one word.
  for (const run of plain.match(/(?:\b[a-z]\b[^a-z0-9]*){3,}/g) || []) { const w = run.replace(/[^a-z]/g, ''); for (let i = 0; i < w.length - 2; i++) words.push(w.slice(i)); }
  return words.some(rudeWord) || disguised(plain) ? 'Please use kind words here.' : null;
}

// ------------------------------------------------------------ usernames
// Letters, numbers, _ and - only, so words are told apart by those, by capitals (BigFish) and by numbers.
// Words that are rude wherever they stand; the others only count as a word of their own, so Cockburn, Hassan and
// Essex are fine. Dick, Randi and Hoe are also people's names. GambitChess and RabbitChess are fine too.
const RUDE_ANYWHERE = /fuck|(?<!gam|rab|hob|or|\blu)bitch|(?<!s)nigger|(?<!un)nigga|faggot|whore(?!al|gret|mem)|madarchod|maderchod|behenchod|bhenchod|chutiya|chutiye|bhosdi/;
const ALSO_NAMES = new Set(['dick', 'randi', 'hoe']);
const nameWords = n => n.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[\s_-]+/).filter(Boolean);
const STAFF_WORD = /^(admins?|administrators?|moderators?|sysadmin|webmaster)$/;
const STAFF_NAME = /checkb[li]itz|^admin|^(the|chess|site|help|official)?(support|staff|helpdesk|owner)(team)?$/;
// Why a new username can't be used, or null. staff: this account really is one of the people who run the site.
export function nameProblem(name, staff = false) {
  const all = nameWords(name), words = all.flatMap(w => w.split(/\d+/)).filter(Boolean), leet = all.filter(w => /[a-z]/.test(w)).map(unleet);
  const flat = words.join(''), flatLeet = leet.join('');
  if ([flat, flatLeet].some(w => RUDE_ANYWHERE.test(w)) || words.some(w => !ALSO_NAMES.has(w) && rudeWord(w)) || leet.some(w => !ALSO_NAMES.has(w) && rudeWord(w))) return 'Please choose a kinder username.';
  if (/\d{10}/.test(name.replace(/[_-]/g, ''))) return 'To keep you safe, please don’t use a phone number as your username.';
  if (!staff && (words.some(w => STAFF_WORD.test(w)) || leet.some(w => STAFF_WORD.test(w)) || STAFF_NAME.test(flat) || STAFF_NAME.test(flatLeet))) return 'That username sounds like the people who run CheckBlitz. Please choose another one.';
  return null;
}
// A tournament's name: the rules for rooms, and it can't claim to be run by the site.
export function tourNameProblem(name) {
  const plain = name.toLowerCase();
  return roomTextProblem(name) || (/check ?blitz/.test(plain) && /\b(official|admins?|staff|team|support)\b/.test(plain) ? 'That name sounds like CheckBlitz runs this tournament. Please choose another one.' : null);
}
