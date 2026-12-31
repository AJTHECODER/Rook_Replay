// The words on the pages of the best-known openings (/openings/<name>/, see opening-pages.mjs): the idea, both plans, two lines to know,
// one common mistake and who the opening suits. After a change run `node check-opening-texts.mjs` (Stockfish, about a minute): it checks
// every line, but it can't check the words.
//   start: the moves that the opening begins with, only where the list of names starts with a rare order
//   lines: [name, moves, what it is about]; mistake: the moves up to the mistake, then the answer to it
//   study: its place in the opening study (/opening-study); see: other opening pages
export default {
  'London System': {
    start: 'd4 d5 Bf4',
    idea: ['In the London System White brings the dark-squared bishop to f4 before closing the door with a pawn on e3. Then come pawns on d4, e3 and c3, which look like a small pyramid. This set-up works against almost everything Black does, and that is why so many players choose it.',
      'It is a calm opening, but not a harmless one. When White’s knight settles on e5 and the other bishop looks at h7, a quiet game can turn into an attack on the king.'],
    white: ['Bring the bishop to f4 first, and only then play e3.', 'Hold d4 with pawns on c3 and e3.', 'Put a knight on e5, support it with the f-pawn and look at Black’s king.'],
    black: ['Attack d4 early with the pawn move …c5.', 'Bring the queen to b6, because White’s bishop has left the pawn on b2 alone.', 'Offer a trade of the bishop on f4. It is White’s best piece.'],
    lines: [['Black plays in the middle', 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3', 'White doesn’t run from the trade. If Black takes on g3, the h-pawn takes back and White’s rook gets an open file.'],
      ['Black puts the bishop on g7', 'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3', 'The same set-up, with the other bishop on the quiet square e2. The move h3 makes a hiding place on h2 for the bishop.']],
    mistake: ['d4 d5 Bf4 c5 e3 Qb6 Nc3 Qxb2', 'Nxd5', 'The pawn on b2 looks free. But now the knight takes on d5 and wants to jump to c7, with check to the king and an attack on the rook. The black queen is far from home and can’t help.'],
    suits: 'It suits you if you want to learn one set-up and use it in every game. If you like sharp fights from the first moves, you may find it slow.',
    study: 'london', see: ['Queen\'s Gambit', 'Torre Attack', 'Trompowsky Attack'] },

  'Italian Game': {
    idea: ['In the Italian Game White’s bishop goes to c4 and points at f7. That pawn is the weakest one near Black’s king, because only the king protects it. White also gets ready to castle in just four moves.',
      'It is one of the oldest openings there is, and it is still played by the best players in the world. Beginners like it because every move has a clear reason. Strong players like it because there is a lot to think about after the first moves.'],
    white: ['Castle early and put the rook on e1.', 'Play c3 and get ready to push the d-pawn to d4.', 'Bring the knight from b1 over d2 and f1 to g3, close to Black’s king.'],
    black: ['Bring the knight to f6 and attack the pawn on e4.', 'Castle before you start anything else.', 'Hit the middle with …d5 when your pieces are ready for it.'],
    lines: [['The quiet Italian', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1', 'Both sides finish their set-up first. White keeps the move d4 for later, when it hurts more.'],
      ['The Two Knights', 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6 c3', 'Black attacks e4 at once. White protects it with a small pawn move and goes on as planned.']],
    mistake: ['e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5', 'Nxf7', 'Taking back on d5 is the natural move, but it is a mistake. White gives up the knight on f7, the king has to take it, and a queen check on f3 pulls the king into the middle of the board. This attack is called the Fried Liver. Black does better with the knight move to a5, which attacks the bishop.'],
    suits: 'It suits you if you are learning how to bring your pieces out, and also if you like to attack the king. With Black you need to know the answer to the early knight jump to g5.',
    study: 'italian', see: ['Ruy Lopez', 'Scotch Game', 'Four Knights Game'] },

  'Ruy Lopez': {
    idea: ['The Ruy Lopez is also called the Spanish Opening. Its name comes from a Spanish priest who wrote a book about chess in 1561. White’s bishop goes to b5 and attacks the knight that protects the pawn on e5.',
      'White isn’t really winning that pawn yet. The bishop only asks a question, and it keeps asking it for the next ten moves. This slow pressure has been one of the main weapons of world champions for more than a hundred years.'],
    white: ['Castle and put the rook on e1, so that e4 is safe.', 'Build a strong middle with c3 and d4.', 'Keep the light-squared bishop. From b3 or c2 it looks at Black’s king later on.'],
    black: ['Ask the bishop where it wants to go with …a6 and …b5.', 'Protect e5 well before you start anything on the queen’s side.', 'Or choose the Berlin: play the knight to f6 and trade down to a solid position.'],
    lines: [['The closed line', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3', 'White stops a pin on g4 with h3 and is ready for d4. Black has a solid position with pawns on b5 and e5.'],
      ['The Berlin Defence', 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 Re1 Nd6 Nxe5', 'White gives the pawn on e4 for a moment and wins one back on e5. If Black takes the bishop on b5, a knight move gives a discovered check from the rook.']],
    mistake: ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 d6 d4 b5 Bb3 Nxd4 Nxd4 exd4 Qxd4', 'c5', 'White takes back with the queen, and that loses a bishop. Black’s pawns attack the queen first, and then the move …c4 shuts the bishop in on b3. This is the Noah’s Ark trap. White should offer a pawn with c3 instead.'],
    suits: 'It suits you if you like long games in which a small plus slowly grows. There is a lot to learn, so many players start with the Italian Game and come here later.',
    study: 'ruy', see: ['Italian Game', 'Scotch Game', 'Petrov\'s Defense'] },

  "Queen's Gambit": {
    idea: ['White offers the pawn on c4. If Black takes it, Black’s pawn leaves the middle, and White can take more space there. So it is a gambit in name only: White nearly always gets the pawn back.',
      'Black has three main answers. Black can protect d5 with the e-pawn (the Queen’s Gambit Declined), protect it with the c-pawn (the Slav), or take on c4 (the Queen’s Gambit Accepted). Each one leads to a different kind of game.'],
    white: ['Attack d5 with the c-pawn and the knight on c3.', 'If Black takes on c4, build a wide middle with e4 and win the pawn back.', 'Later, push the pawns on the queen’s side and make a weak pawn there to attack.'],
    black: ['Hold d5 and castle first.', 'Find a good square for the bishop on c8. It is the hardest piece to bring out.', 'Push …c5 or …e5 at the right moment to free your position.'],
    lines: [['Declined, with a trade on d5', 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3 O-O Bd3', 'The pawns in the middle are fixed. White’s bishop looks at h7, and White can play on the queen’s side.'],
      ['Accepted', 'd4 d5 c4 dxc4 e4 e5 Nf3 exd4 Bxc4 Nc6 O-O', 'Black hits back at once. White doesn’t hurry to win the pawn on d4, because fast pieces are worth more here.'],
      ['The Slav', 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4', 'White stops …b5 with the a-pawn first and then takes the pawn on c4 back.']],
    mistake: ['d4 d5 c4 dxc4 e3 b5 a4 c6 axb5 cxb5', 'Qf3', 'Black wants to keep the extra pawn on c4 and protects it with more pawns. Now the queen on f3 attacks the rook in the corner, and nothing stands in between. Black has to give up a piece. The lesson: let the pawn go and bring out your pieces.'],
    suits: 'It suits you if you like clear plans and a strong middle. You will need to know a little about each of Black’s three answers.',
    study: 'qg', see: ["Queen's Gambit Declined", "Queen's Gambit Accepted", 'Slav Defense', 'Catalan Opening'] },

  'Caro-Kann Defense': {
    idea: ['Black answers 1.e4 with a small pawn move to c6. Its point is the next move: the d-pawn goes to d5, and if White takes, another pawn can take back.',
      'The French Defence has the same plan with the e-pawn, but there the bishop on c8 gets shut in. In the Caro-Kann that bishop can come out first. Black gets a solid position with few weak points, and that is what the opening is famous for.'],
    white: ['Push the e-pawn to e5 and take space, or trade and play with fast pieces.', 'Chase the black bishop on f5 or g6 with the h-pawn.', 'Use the extra space before Black is ready to hit back.'],
    black: ['Bring the bishop on c8 out before you play …e6.', 'Bring out the knights and castle without rushing.', 'Attack White’s pawn on d4 with …c5 later.'],
    lines: [['The classical line', 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7', 'White chases the bishop with the h-pawn. Black gives it a square on h7 and keeps White’s knight out of e5.'],
      ['The advance', 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5', 'White has more space. Black’s bishop is outside the pawns, and now Black attacks d4.']],
    mistake: ['e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Qe2 Ngf6', 'Nd6#', 'Black brings out the second knight, a move that looks completely normal. But the pawn on e7 can’t take the knight on d6, because White’s queen on e2 pins it to the king. The game is over after six moves. Black should move the other knight, the one on d7, to f6.'],
    suits: 'It suits you if you want a safe answer to 1.e4 and don’t mind waiting for your chance. It asks for less memory work than the Sicilian.',
    study: 'caro', see: ['French Defense', 'Scandinavian Defense', 'Slav Defense'] },

  'French Defense': {
    idea: ['Black plays the e-pawn one square and then puts the d-pawn on d5. White usually pushes to e5 and gets more space. Black is happy with that, because White’s pawns now stand in a chain, and a chain can be attacked at its lower end: the pawn on d4.',
      'The price is the bishop on c8. It stands behind its own pawn on e6 and often stays there for a long time. A good French player always knows what to do with that bishop.'],
    white: ['Keep the pawn chain on d4 and e5 together.', 'Use the space on the king’s side, where Black has less room.', 'Don’t help Black to trade off the bad bishop on c8.'],
    black: ['Attack d4 with …c5, the knight on c6 and the queen on b6.', 'Break the other end of the chain later with …f6.', 'Bring the bishop from c8 to d7, and trade it if you can.'],
    lines: [['The advance', 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 Nh6', 'Everything is about d4. Black’s knight goes over h6 to f5 and joins the attack on that pawn.'],
      ['The Winawer', 'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7', 'Black gives up a bishop and gives White two pawns on the c-file. White has the two bishops, and Black has targets to attack.'],
      ['The exchange', 'e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O', 'The easiest line for both sides. Black’s bishop on c8 is free here.']],
    mistake: ['e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Bd3 cxd4 cxd4 Nxd4 Nxd4 Qxd4', 'Bb5+', 'The pawn on d4 looks free, because White’s bishop on d3 blocks the queen. But the bishop leaves with check, and then White’s queen takes the black queen on d4. Before you take on d4, first play the bishop to d7.'],
    suits: 'It suits you if you like to let the other side come forward and then hit back. If you hate a tight position, try the Caro-Kann.',
    study: 'french', see: ['Caro-Kann Defense', 'Sicilian Defense', 'Pirc Defense'] },

  "King's Indian Defense": {
    start: 'd4 Nf6 c4 g6',
    idea: ['Black lets White build a big middle with pawns on c4, d4 and e4, and castles first. Then Black hits back, most often with …e5. The bishop on g7 waits behind the pawns for the lines to open.',
      'When White closes the middle with d5, both players run to different sides of the board. White breaks through on the queen’s side, and Black throws the pawns at White’s king. Few openings lead to games as sharp as these.'],
    white: ['Take the space that Black gives you.', 'When the middle is closed, push the c-pawn and open the queen’s side.', 'Keep enough pieces near your king. Black’s attack comes sooner than you think.'],
    black: ['Castle early and keep the bishop on g7.', 'Play …e5, and after White closes the middle move the knight from f6 and push the f-pawn.', 'Don’t trade the light-squared bishop too early. The attack often needs it.'],
    lines: [['The classical line', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7', 'The middle is closed. From here White plays for c5, and Black plays for …f5.'],
      ['White trades on e5', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 dxe5 dxe5 Qxd8 Rxd8', 'The queens leave early, and the game gets quiet. Black is fine, because the pawn on e5 isn’t really in danger.']],
    mistake: ['d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 O-O Bg5 e5', 'dxe5', 'With White’s bishop on g5, the usual push …e5 is a mistake. White trades pawns and queens, and Black’s rook lands on d8. Then the knight jumps to d5 and attacks the pinned knight on f6. Black ends up with a knight for a rook. Play …c5 or …h6 first.'],
    suits: 'It suits you if you play for a win with Black and like to attack the king. It is a risky choice if you don’t feel at home with little space.',
    see: ["King's Indian Attack", 'Pirc Defense', 'Benoni Defense', 'Nimzo-Indian Defense'] },

  'Scotch Game': {
    idea: ['White opens the middle on move three. After the pawns are traded, White’s knight stands on d4 and all the lines are open, so the pieces come out fast. The name goes back to a match played by letter between Edinburgh and London in the 1820s.',
      'In the Italian Game and the Ruy Lopez the fight builds up slowly. In the Scotch both players have to know what they are doing right away. That makes it a good surprise against people who only know the slow openings.'],
    white: ['Open the middle and bring out both knights and bishops.', 'Castle quickly, because the e-file will be open.', 'Use the extra space that the pawn on e4 gives you.'],
    black: ['Attack the knight on d4 or the pawn on e4 at once.', 'Trade pieces when you can. White’s space matters less then.', 'Push …d5 as soon as it works.'],
    lines: [['Black attacks e4', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nc3 Bb4 Nxc6 bxc6 Bd3 d5 exd5 cxd5 O-O O-O', 'White trades knights first, so that the bishop can protect e4. Black gets a free game with …d5.'],
      ['Black attacks the knight', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bc4', 'White holds the knight on d4 with a bishop and a small pawn move. Then the last bishop comes to its best square.']],
    mistake: ['e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 Nc3', 'Bxd4', 'This time White makes the mistake. Bringing out a knight looks healthy, but Black attacks d4 three times: with the bishop, the knight and the queen. White protects it only twice, so a piece is lost. White has to play c3 first, and the knight comes out later.'],
    suits: 'It suits you if you like open positions and quick attacks. There is less to learn than in the Ruy Lopez.',
    study: 'scotch', see: ['Italian Game', 'Ruy Lopez', 'Four Knights Game', 'Ponziani Opening'] },

  'Pirc Defense': {
    start: 'e4 d6 d4 Nf6 Nc3 g6',
    idea: ['The Pirc is named after the Slovenian grandmaster Vasja Pirc, and the name sounds like “peerts”. Black lets White have the whole middle, puts a bishop on g7 and castles. Only then does Black start to attack White’s pawns.',
      'It is a cousin of the King’s Indian, played against 1.e4. White can choose how to use the space: calmly, or with a direct attack on the king. So Black needs to know which of the two is coming.'],
    white: ['Take the middle with e4 and d4, and sometimes f4 too.', 'Choose a quiet set-up with the knight on f3 and the bishop on e2, or go for the king.', 'Push e5 when Black’s knight on f6 has no good square to go to.'],
    black: ['Castle early. The bishop on g7 protects your king.', 'Attack the middle with …e5 or …c5.', 'Don’t wait too long. If you only make quiet moves, White’s space will hurt.'],
    lines: [['The classical line', 'e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O c6', 'White plays calmly. Black’s small pawn move gets ready for …b5 or …d5.'],
      ['The Austrian Attack', 'e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O Bd3 Nc6', 'White puts three pawns in the middle. Black has to act soon, and the knight on c6 helps to prepare …e5.']],
    mistake: ['e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O e5 Ne8', 'Be3', 'White’s pawn attacks the knight, and Black takes it back to the first row. There it stands in the way of the rook, and White has the middle and all the time in the world. Black should take on e5 first or move the knight to d7. Then White’s big middle can be attacked.'],
    suits: 'It suits you if you like to keep your plans hidden and don’t mind giving White space. For a first answer to 1.e4, the Caro-Kann is easier.',
    see: ['Modern Defense', "King's Indian Defense", 'Caro-Kann Defense', 'Czech Defense'] },

  'Catalan Opening': {
    idea: ['The Catalan mixes two ideas. White takes space with pawns on d4 and c4, as in the Queen’s Gambit, and puts the bishop on g2, where it looks across the whole board to b7 and a8.',
      'It got its name in 1929, when a tournament was held in Barcelona, in Catalonia. Black can often win the pawn on c4 for a while. But as long as the bishop on g2 looks at the queen’s side, it is hard for Black to bring out all the pieces there.'],
    white: ['Put the bishop on g2 and castle.', 'Win the pawn on c4 back, often with the queen from c2 or a4.', 'Press on b7 and c7. Many Catalan games are won slowly on that side.'],
    black: ['Choose early: keep the middle closed, or take on c4.', 'Bring the bishop from c8 to b7 or d7, against the bishop on g2.', 'Get the move …c5 in. After that, most of your troubles are over.'],
    lines: [['The open line', 'd4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O dxc4 Qc2 a6 Qxc4 b5 Qc2 Bb7', 'White has the pawn back. Black’s bishop stands against White’s, and the pawn on c7 wants to go to c5.'],
      ['Black takes at once', 'd4 Nf6 c4 e6 g3 d5 Bg2 dxc4 Nf3 a6 O-O Nc6 e3 Bd7 Qe2', 'White doesn’t rush. First the king gets safe, then the queen comes to e2 and looks at c4.']],
    mistake: ['d4 Nf6 c4 e6 g3 d5 Bg2 dxc4 Nf3 b5 a4 a6', 'Ne5', 'Black wants to keep the extra pawn on c4 and builds a chain on the light squares. But when White’s knight leaves f3, the bishop on g2 looks all the way down to the rook on a8. The b-pawn has moved, so nothing stands in the way. This shows what that bishop can do.'],
    suits: 'It suits you if you like quiet pressure and good endgames. If you want a direct attack, the Queen’s Gambit or the London System fits better.',
    study: 'catalan', see: ["Queen's Gambit", "Queen's Gambit Declined", "Queen's Indian Defense"] },
};
