// The ready-made messages players can send each other in a game with a friend. There is no typing, so nothing rude can be sent.
// A message is saved as its place in this list: add new ones at the end and never move or remove one.
// Everyone reads them in the language they picked for the site, whatever the sender's language is.
const SAY = [
  { icon: '', en: 'Hi!', hi: 'नमस्ते!', ta: 'வணக்கம்!', de: 'Hallo!', it: 'Ciao!' },
  { icon: '🍀', en: 'Good luck!', hi: 'शुभकामनाएँ!', ta: 'வாழ்த்துகள்!', de: 'Viel Glück!', it: 'Buona fortuna!' },
  { icon: '😄', en: 'Have fun!', hi: 'मज़े करो!', ta: 'மகிழ்ச்சியாக விளையாடு!', de: 'Viel Spaß!', it: 'Buon divertimento!' },
  { icon: '👏', en: 'Nice move!', hi: 'बढ़िया चाल!', ta: 'அருமையான நகர்வு!', de: 'Schöner Zug!', it: 'Bella mossa!' },
  { icon: '😅', en: 'Oops!', hi: 'अरे!', ta: 'அச்சச்சோ!', de: 'Ups!', it: 'Ops!' },
  { icon: '🤔', en: 'Hmm…', hi: 'हम्म…', ta: 'ம்ம்…', de: 'Hmm…', it: 'Mmm…' },
  { icon: '😮', en: 'Wow!', hi: 'वाह!', ta: 'ஆஹா!', de: 'Wow!', it: 'Wow!' },
  { icon: '👍', en: 'Well played!', hi: 'बहुत अच्छा खेले!', ta: 'நன்றாக விளையாடினாய்!', de: 'Gut gespielt!', it: 'Ben giocato!' },
  { icon: '🤝', en: 'Good game!', hi: 'अच्छा खेल रहा!', ta: 'நல்ல ஆட்டம்!', de: 'Gutes Spiel!', it: 'Bella partita!' },
  { icon: '🙏', en: 'Thanks!', hi: 'धन्यवाद!', ta: 'நன்றி!', de: 'Danke!', it: 'Grazie!' },
  { icon: '🔁', en: 'Rematch?', hi: 'फिर से खेलें?', ta: 'மீண்டும் ஆடலாமா?', de: 'Revanche?', it: 'Rivincita?' },
  { icon: '', en: 'Bye!', hi: 'फिर मिलेंगे!', ta: 'மீண்டும் சந்திப்போம்!', de: 'Tschüss!', it: 'A presto!' },
];
export const REACTIONS = SAY.length;
export const reaction = (m, lang) => { const r = SAY[m]; return r ? `${r[lang] || r.en} ${r.icon}`.trim() : ''; };

// How much one player can send in one game: a pause after each message, only a few in half a minute, and an end to it.
export const PAUSE = 1500, BURST = 5, BURST_TIME = 30000, IN_A_GAME = 40;
