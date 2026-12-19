// Endgame lessons. Every starting position and every solution line was checked with Stockfish.
// goal: mate = deliver checkmate; promote = make a new piece and stay winning; draw = reach a draw or survive `survive` moves.
// demo: a correct line (UCI moves) shown by "Show me the solution"; notes: { plyIndex: text } shown at that move.
export const LESSONS = [
  {
    id: 'q-mate', group: 'Basic checkmates', title: 'Queen and king vs king', goal: 'mate', fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1',
    text: 'Push the king to the edge with your queen, then bring your own king to help mate.',
    explain: {
      idea: 'A queen alone cannot checkmate: it needs its king to help. The queen makes a "box" that the enemy king cannot leave, and the box gets smaller every move.',
      steps: [
        'Put your queen a knight\'s move away from the enemy king. This takes away the most squares without the queen being attacked.',
        'Every time the king steps back, follow it with the queen, staying a knight\'s move away, so the box shrinks.',
        'When the king is stuck on the edge (two or three squares left), stop pushing and walk your king up.',
        'Mate with the queen right in front of the enemy king, protected by your king (or along the edge with your king blocking the escape squares).',
      ],
      mistakes: [
        'Stalemate: if the enemy king has no legal move and is not in check, it is a draw. Always leave it one square until the final move.',
        'Giving lots of checks: checks usually just chase the king around. Quiet moves that shrink the box are faster.',
      ],
    },
    demo: 'd1d7 e5f6 e1e2 f6e5 e2e3 e5f6 e3f4 f6g6 d7e7 g6h6 f4f5 h6h5 e7h7',
    notes: { 0: 'The queen takes the whole 7th rank: the king is boxed into ranks 1–6.', 2: 'Now the king comes up to help. The queen cannot mate on its own.', 8: 'Qe7 shrinks the box further: the black king is pushed to the h-file.', 12: 'Checkmate! The queen checks down the h-file and covers h6 and g6; the king on f5 covers g4, g5 and g6.' },
  },
  {
    id: 'rr-mate', group: 'Basic checkmates', title: 'The ladder: two rooks', goal: 'mate', fen: '8/8/8/4k3/8/8/8/R3K2R w - - 0 1',
    text: 'The two rooks take turns checking, pushing the king one rank at a time to the edge.',
    explain: {
      idea: 'Two rooks can mate without any help from the king. One rook guards a rank (a row) so the king cannot cross it; the other rook checks on the next rank and pushes the king back. They swap jobs like climbing a ladder.',
      steps: [
        'Give a check with one rook so the king must step back.',
        'Check with the other rook on the next rank, while the first rook still guards the rank behind it.',
        'Keep alternating until the king reaches the edge. The final check on the edge rank is mate.',
        'If the king comes close to one of your rooks, move that rook far away along the same rank (to the other side of the board) and carry on.',
      ],
      mistakes: [
        'Putting a rook next to the enemy king where it can be taken.',
        'Letting both rooks stand on the same file in front of the king, so the king can attack them.',
      ],
    },
    demo: 'h1h5 e5d6 a1a6 d6c7 h5h7 c7b8 a6a1 b8c8 a1a8',
    notes: { 0: 'First rung: the rook checks along the 5th rank and the king steps up to the 6th.', 2: 'The other rook checks on the 6th rank, while the h5-rook stops the king coming back down.', 4: 'Next rung: check on the 7th rank.', 6: '4.Ra1! A waiting move: from a1 the rook can\'t be taken when it mates on a8, and the black king is forced to c8.', 8: 'Checkmate on the back rank: the h7-rook guards the 7th rank, the a8-rook gives check.' },
  },
  {
    id: 'r-mate', group: 'Basic checkmates', title: 'Rook and king vs king', goal: 'mate', fen: '8/8/8/4k3/8/8/8/4K2R w - - 0 1',
    text: 'Cut the king off with the rook, bring your king close, and use the opposition to push it to the edge.',
    explain: {
      idea: 'The rook cuts the board in two and the enemy king cannot cross the rook\'s line. Your king walks up, and when the two kings face each other with one square between them (the "opposition"), a rook check pushes the enemy king back one line.',
      steps: [
        'Use the rook to cut the king off on a rank or file.',
        'Bring your king towards the enemy king.',
        'When the kings stand opposite each other, give a check with the rook: the king must step back.',
        'If the kings are not opposite, make a waiting move with the rook (along its line, far from the enemy king) so the enemy king has to move into opposition.',
        'Repeat until the king is on the edge, then check along the edge for mate.',
      ],
      mistakes: [
        'Leaving the rook where the enemy king can attack it: keep it far away, or protected by your king.',
        'Checking when the kings are not opposite: the king just walks sideways.',
      ],
    },
    demo: 'h1h6 e5f5 e1e2 f5g5 h6e6 g5f4 e6e8 f4g4 e8e4 g4g5 e2e3 g5f5 e3f3 f5g6 e4f4 g6h7 f3g4 h7g6 g4h4 g6h7 h4g5 h7g7 f4f2 g7h8 f2f7 h8g8 g5g6 g8h8 f7f8',
    notes: { 0: 'Rh6 cuts the king off: it can\'t cross the 6th rank.', 2: 'The king walks up to help.', 8: 'Re4+ cuts the king off along the 4th rank with check.', 14: 'Rf4 cuts the king off on the f-file: it is now trapped on the g and h files.', 20: 'Kg5: the white king comes close.', 21: '11...Kg7: the kings now face each other, but it is White\'s move.', 22: '12.Rf2: a waiting move with the rook. Now Black has to move and give way.', 24: 'Rf7 takes the 7th rank: the king is stuck on the 8th.', 28: 'Checkmate along the 8th rank, with the white king covering g7 and h7.' },
  },
  {
    id: 'bb-mate', group: 'Basic checkmates', title: 'Two bishops', goal: 'mate', fen: '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1',
    text: 'Bishops side by side make a wall. Shrink the box with king support and mate in a corner.',
    explain: {
      idea: 'Two bishops on neighbouring diagonals form a wall the king cannot cross. With your king helping, you squeeze the enemy king into a corner, because two bishops can only force mate in a corner.',
      steps: [
        'Bring your king to the centre first.',
        'Put the bishops next to each other (for example on c3 and d3, or e4 and e5) so their diagonals make a wall.',
        'Move the wall forward step by step, using your king to cover the squares the bishops miss.',
        'Push the king into a corner. Mate comes from one bishop giving check while the other bishop and your king cover the escape squares.',
      ],
      mistakes: ['Stalemate in the corner: when the king has only a couple of squares, check that it can still move after your quiet moves.', 'Leaving a bishop where the enemy king can take it.'],
    },
    demo: 'e1d2 e5d4 c1b2 d4d5 b2c3 d5c5 d2e3 c5d5 f1e2 d5e6 c3a5 e6d5 e2f1 d5e6 f1c4 e6e7 e3d4 e7d6 c4a6 d6e7 a6d3 e7e6 a5c3 e6e7 d4d5 e7d7 c3f6 d7e8 d5e6 e8f8 d3b5 f8g8 f6e5 g8h7 e6f6 h7h8 f6g6 h8g8 e5d6 g8h8 b5f1 h8g8 f1c4 g8h8 d6e5',
    notes: { 0: 'The king goes to the centre first.', 4: 'The bishops and the king start working together to fence the black king in.', 14: 'Bc4+ pushes the king back to the 7th rank.', 26: 'Bf6 and the king on d5: the black king is forced towards the back rank.', 34: 'Kf6: the black king is driven into the h8 corner.', 44: 'Checkmate in the corner: Be5 gives check, the other bishop covers g8, and the king covers g7 and h7.' },
  },
  {
    id: 'bn-mate', group: 'Basic checkmates', title: 'Bishop and knight (hard!)', goal: 'mate', fen: '8/8/8/4k3/8/8/8/1N2KB2 w - - 0 1',
    text: 'You can only mate in a corner of your bishop\'s colour. Drive the king to the edge, then along it.',
    explain: {
      idea: 'This is the hardest basic mate. You can only force mate in a corner of the same colour as your bishop. Your bishop here goes on light squares, so the mating corners are a8 and h1. If the king runs to a dark corner (a1 or h8), you have to push it along the edge to a light corner.',
      steps: [
        'Bring king, bishop and knight to the centre and push the enemy king to an edge.',
        'If it goes to the wrong (dark) corner, keep your king close to it and use the knight and bishop together to drive it along the edge towards the right corner. The knight often makes a "W" shape of moves (for example f7–e5–d7 or similar) to cover the dark squares the bishop can\'t.',
        'When the king reaches the right corner, mate with the bishop giving check while the knight and king cover the other squares.',
      ],
      mistakes: ['Running out of moves: you have 50 moves before it is a draw.', 'Stalemate in the corner.', 'Letting the king escape from the edge back to the centre.'],
    },
    demo: 'e1d2 e5e4 b1a3 e4d5 d2d3 d5c5 d3c3 c5d5 f1g2 d5e6 c3d4 e6f6 a3c4 f6e6 g2b7 e6f7 b7c8 f7g7 d4e5 g7h8 c8f5 h8g7 f5e4 g7f7 e4d3 f7g8 e5f6 g8h8 d3c2 h8g8 c2e4 g8h8 c4d6 h8g8 d6f7 g8f8 e4h7 f8e8 f7e5 e8d8 h7e4 d8e8 e4d5 e8f8 e5g6 f8e8 d5c6 e8d8 f6e6 d8c7 g6e5 c7b6 e6d6 b6a5 d6c5 a5a6 e5f7 a6a5 f7d6 a5a6 c6b5 a6a7 c5c6 a7b8 c6b6 b8a8 b6c7 a8a7 d6c8 a7a8 b5c6',
    notes: { 0: 'All three white pieces head for the centre.', 19: 'The black king runs to h8, a dark corner. You can\'t mate there with a light-squared bishop, so it must be driven along the 8th rank to a8.', 32: 'The knight joins in. Knight and bishop together stop the king coming back out of the corner.', 44: 'Ng6+ forces the king along the back rank towards the a8 corner.', 52: 'The white king follows the black king to the queenside.', 70: 'Checkmate in the light a8 corner: the bishop gives check, the knight covers a7, and the king covers b7 and b8.' },
  },
  {
    id: 'nn-mate', group: 'Basic checkmates', title: 'Two knights (with a pawn to help)', goal: 'mate', fen: '7k/2N5/6K1/8/2p5/2N5/8/8 w - - 0 1',
    text: 'Against a lone king, two knights can\'t force mate. Here Black has a pawn, and that pawn is what makes the mate possible.',
    explain: {
      idea: 'King and two knights against a lone king is a draw: just when the king is trapped in the corner, it has no moves left and it is stalemate. If the defender also has a pawn, it can always push the pawn instead, so there is no stalemate and the mate can be forced. One knight holds the pawn back (blockades it) while your king and the other knight trap the enemy king in the corner. Then the blockading knight is let go to help mate while the pawn runs.',
      steps: [
        'Keep the pawn blocked with one knight while your king and the other knight push the enemy king into a corner.',
        'Once the king is trapped, release the blockading knight. The pawn moves, so Black is never stalemated.',
        'Use the free knight to take away the last squares, then mate with a knight check while the pawn is still far from promoting.',
      ],
      mistakes: [
        'Letting the pawn go too early: it may run through and promote before you mate.',
        'Taking the pawn: then it is a lone king again, and two knights can\'t force mate.',
      ],
    },
    demo: 'c7e6 h8g8 c3d5 c4c3 d5f6 g8h8 e6g5 c3c2 g5f7',
    notes: { 0: 'Ne6 takes away g7 and f8. With your king on g6, the black king can only go to g8.', 2: 'The knight on c3 stops blocking the pawn and heads for the king. Now Black can always push the pawn, so there won\'t be a stalemate.', 4: 'Nf6+ forces the king back into the corner.', 6: 'Ng5: the black king has no moves at all. Without the pawn this would be stalemate, but Black still has ...c2.', 8: 'Checkmate! Nf7 gives check, and every other square is covered.' },
  },
  {
    id: 'nn-defend', group: 'Basic checkmates', title: 'Defend: two knights can\'t mate you', goal: 'draw', survive: 15, fen: '6k1/8/5K2/4NN2/8/8/8/8 b - - 0 1',
    text: 'You have only your king against king and two knights. Survive 15 moves without walking into a checkmate.',
    explain: {
      idea: 'King and two knights cannot force mate, so with correct defence this is a draw. The danger is stepping into a corner when a knight is ready to give the final check while the other one covers the last escape square.',
      steps: [
        'Before every move, look at where each knight can give check next move.',
        'Going into the corner is only safe if no knight can check you there while your way out is also covered.',
        'Stay close to the escape square next to the corner, and keep going back and forth if you have to.',
      ],
      mistakes: ['Walking into the corner when one knight already covers your only way out and the other can give check.'],
    },
    demo: 'g8h8 f6f7 h8h7 e5d3 h7h8 d3f4 h8h7 f4e2 h7h8 e2c1 h8h7 c1a2 h7h8 a2b4 h8h7 b4c2 h7h8 c2a1 h8h7 a1c2 h7h8 c2e1 h8h7 e1g2 h7h8 g2e1 h8h7 e1f3 h7h8 f3e5',
    notes: { 2: 'The white king on f7 takes g7 and g8, so the black king goes back and forth between h8 and h7.', 3: 'The knights go round looking for a mate, but whenever one is ready to check, the other is not covering the escape square.', 29: 'Fifteen moves and still no mate. Two knights can\'t force it: with good defence it is a draw.' },
  },
  {
    id: 'kp-win', group: 'Pawn endgames', title: 'King in front of the pawn', goal: 'promote', fen: '8/4k3/8/4K3/8/4P3/8/8 w - - 0 1',
    text: 'Your king is two squares in front of its pawn, so you win whoever moves. Escort the pawn and make a queen.',
    explain: {
      idea: 'In king and pawn against king, the king matters more than the pawn. Each pawn has "key squares": if your king reaches one, the pawn will promote whatever the other side does. For a pawn on e4 the key squares are d6, e6 and f6. Here your king is already two squares in front of its pawn, so you win whoever is to move.',
      steps: [
        'Use your king to get to a key square in front of the pawn (d6, e6 or f6), stepping to the side of the enemy king if it blocks you.',
        'Once your king controls the square in front of the pawn (or the promotion square), push the pawn.',
        'Keep your king next to the pawn so the enemy king can never take it.',
      ],
      mistakes: ['Pushing the pawn too early, in front of your king: the defending king blocks it and it is a draw.', 'Walking your king behind the pawn.'],
    },
    demo: 'e3e4 e7d7 e5f6 d7d8 f6f7 d8c7 e4e5 c7b6 e5e6 b6c5 e6e7 c5c4 e7e8q',
    notes: { 0: 'With the king two squares ahead, you can even push the pawn first: the king will escort it.', 2: 'Kf6: the king steps forward to the side of the black king and reaches a key square.', 4: 'Kf7 controls e8. Nothing can stop the pawn now.', 12: 'The pawn promotes. Lesson complete!' },
  },
  {
    id: 'kp-draw', group: 'Pawn endgames', title: 'Defend: king vs king and pawn', goal: 'draw', survive: 15, fen: '4k3/8/8/4P3/4K3/8/8/8 b - - 0 1',
    text: 'You are Black. Stay in front of the pawn and keep the opposition.',
    explain: {
      idea: 'You defend with your king alone. The "opposition" is when the two kings face each other with one square between them: the side that has to move must give way. If you keep the opposition and stay in front of the pawn, White cannot promote, or has to stalemate you.',
      steps: [
        'Stand in front of the pawn.',
        'When the white king comes forward, step so that you face it with one square between (take the opposition).',
        'When the pawn reaches the 7th rank with check, go straight to the square in front of it (the promotion square).',
        'In the end, White either gives stalemate or loses the pawn: draw.',
      ],
      mistakes: ['Stepping to the side instead of straight back: the white king gets in front of the pawn and wins.', 'Moving away from the pawn.'],
    },
    demo: 'e8e7 e4d5 e7d7 e5e6 d7e7 d5e5 e7e8 e5d6 e8d8 e6e7 d8e8 d6e6',
    notes: { 0: 'Ke7: stand in front of the pawn.', 2: 'Kd7! Take the opposition: the kings face each other and White must give way.', 4: 'Ke7: stay right in front of the pawn.', 6: 'Ke8! Go straight back, not to the side. This is the key move.', 8: 'Kd8: opposition again.', 10: 'Ke8: stand in front of the pawn.', 11: 'Stalemate! Black has no legal moves and is not in check: draw.' },
  },
  {
    id: 'breakthrough', group: 'Pawn endgames', title: 'The pawn breakthrough', goal: 'promote', fen: '7k/ppp5/8/PPP5/8/8/8/7K w - - 0 1',
    text: 'Three pawns against three, kings far away. A sacrifice makes a queen by force.',
    explain: {
      idea: 'When pawns face each other and the kings are far away, sacrificing pawns can break through and make a queen before the defender can stop it. Here the key is to start in the middle with b5–b6!',
      steps: [
        '1.b6!! offers a pawn. Black must take it, or White takes on c7 or a7 and promotes.',
        'If 1...axb6, then 2.c6! offers another: after 2...bxc6 the a-pawn runs through to a8.',
        'If 1...cxb6, then 2.a6! and after 2...bxa6 the c-pawn runs through.',
        'The black king is too far away to catch the new passed pawn.',
      ],
      mistakes: ['Starting with a6 or c6: Black takes and blocks, and the breakthrough fails.', 'Bringing the king first: Black\'s king arrives in time.'],
    },
    demo: 'b5b6 a7b6 c5c6 b7c6 a5a6 b6b5 a6a7 b5b4 a7a8q',
    notes: { 0: '1.b6!! The breakthrough starts in the middle.', 1: 'If 1...cxb6 instead, 2.a6! bxa6 3.c6 and the c-pawn queens.', 2: '2.c6! A second sacrifice.', 4: '3.a6: this pawn can\'t be stopped. Black\'s king is far away on h8.', 8: 'A new queen! Lesson complete.' },
  },
  {
    id: 'outside', group: 'Pawn endgames', title: 'The outside passed pawn', goal: 'promote', fen: '8/5kpp/8/8/8/P7/5KPP/8 w - - 0 1',
    text: 'Use your far-away a-pawn as a decoy: the black king must chase it while your king eats the kingside.',
    explain: {
      idea: 'A passed pawn far away from the other pawns (an "outside passed pawn") is a big advantage. The defending king has to run over to stop it, and while it is away, your king attacks the pawns it left behind.',
      steps: [
        'First bring your king to the centre.',
        'Push the a-pawn. The black king must go after it.',
        'While the black king is busy on the queenside, take the kingside pawns with your king.',
        'Then promote one of your kingside pawns. The black king is too far away to stop it.',
      ],
      mistakes: ['Pushing the a-pawn so early that your king can\'t reach the kingside in time.', 'Letting Black make a passed pawn of their own on the kingside.'],
    },
    demo: 'f2g3 f7f6 g3f4 g7g5 f4e4 g5g4 a3a4 f6e6 a4a5 e6d7 e4f4 h7h6 a5a6 g4g3 f4g3 d7c6 g3f4 h6h5 h2h4 c6b6 f4f5 b6a6 f5g5 a6a5 g5h5 a5a4 h5h6 a4a3 h6h7 a3a2 h4h5 a2a1 h5h6 a1b1 h7g7 b1a1 g2g4 a1b1 h6h7 b1a1 h7h8q',
    notes: { 0: 'The king heads for the centre first.', 6: 'Now the a-pawn runs. The black king has to go and chase it.', 14: 'Kxg3: while Black was busy with the a-pawn, White wins the kingside pawns.', 21: 'Black takes the a-pawn, but the black king is now stuck on the far side of the board.', 24: 'Kxh5: the last black pawn falls.', 40: 'The h-pawn promotes. Lesson complete!' },
  },
  {
    id: 'reti', group: 'Famous studies', title: 'Réti\'s study (1921)', goal: 'draw', survive: 15, fen: '7K/8/k1P5/7p/8/8/8/8 w - - 0 1',
    text: 'White to play and draw! Walk diagonally to chase the h-pawn and help your own pawn at the same time.',
    explain: {
      idea: 'White\'s king seems far too slow to catch the h-pawn, and Black is about to take White\'s c-pawn. But moving diagonally covers two jobs at once: it gets closer to the h-pawn and to the c-pawn. A diagonal king walk is as fast as a straight one.',
      steps: [
        '1.Kg7! The king heads for the pawn and towards the centre at the same time.',
        'If Black runs with the h-pawn (2...h3), the king goes 3.Ke7 and White promotes the c-pawn too: draw.',
        'If Black takes the c-pawn, the white king has reached the square of the h-pawn and catches it.',
      ],
      mistakes: ['1.Kh7 or 1.Kg8 (chasing the h-pawn in a straight line): too slow, Black wins.', '1.c7?: Black takes it with 1...Kb7 and the h-pawn promotes.'],
    },
    demo: 'h8g7 h5h4 g7f6 a6b6 f6e5 b6c6 e5f4 h4h3 f4g3 h3h2 g3h2',
    notes: { 0: '1.Kg7! Walking diagonally: closer to the h-pawn and towards the c-pawn at the same time.', 2: '2.Kf6. If 2...h3, then 3.Ke7 h2 4.c7 and both sides make a queen: draw.', 4: '3.Ke5! Now if 3...Kxc6 the king catches the h-pawn with 4.Kf4.', 6: '4.Kf4: the king is in time.', 10: 'The h-pawn falls. Only kings are left: draw!' },
  },
  {
    id: 'saavedra', group: 'Famous studies', title: 'The Saavedra position (1895)', goal: 'promote', fen: '8/8/1KP5/3r4/8/8/8/k7 w - - 0 1',
    text: 'White to play and win. Escape the checks, then promote, but to a queen or to a rook?',
    explain: {
      idea: 'White wants to push the c-pawn to c8, and Black\'s rook tries to stop it with checks and tricks. The famous point: promoting to a queen allows a stalemate trick, so White promotes to a rook instead and wins with a double threat.',
      steps: [
        '1.c7. Black starts checking: 1...Rd6+.',
        'The white king walks down the b-file towards the rook (Kb5, Kb4, Kb3) and finally to c2, so the checks run out.',
        'Black\'s trick is 5...Rd4!: if 6.c8=Q?, then 6...Rc4+! 7.Qxc4 is stalemate.',
        '6.c8=R!! threatens Ra8 mate. Black has to play 6...Ra4, and 7.Kb3! threatens both Rc1 mate and Kxa4. White wins.',
      ],
      mistakes: ['Promoting to a queen at once: Black gives up the rook to reach stalemate.', 'Walking the king up the board, away from the rook: the checks never end.'],
    },
    demo: 'c6c7 d5d6 b6b5 d6d5 b5b4 d5d4 b4b3 d4d3 b3c2 d3d4 c7c8r d4a4 c2b3',
    notes: { 0: '1.c7. The pawn is one step from queening.', 1: '1...Rd6+: Black starts checking.', 2: 'The king walks down the board towards the rook.', 8: '5.Kc2: no more checks from the d-file.', 9: '5...Rd4! The trick: if 6.c8=Q? Rc4+! 7.Qxc4 is stalemate.', 10: '6.c8=R!! An underpromotion. It threatens Ra8 mate.', 11: '6...Ra4 is the only way to stop Ra8#.', 12: '7.Kb3! Two threats at once: Rc1# and Kxa4. White wins.' },
  },
  {
    id: 'lucena', group: 'Rook endgames', title: 'The Lucena position', goal: 'promote', fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
    text: 'Push the black king away with a check, then "build a bridge" with your rook to block the checks.',
    explain: {
      idea: 'The most important winning rook endgame. Your king stands in front of your pawn on the 7th rank but can\'t get out, because Black\'s rook checks it from the side. The solution is called "building a bridge": put your rook on the 4th rank so it can block the checks.',
      steps: [
        'First check the black king away from the queening file (1.Rd1+).',
        'Then put your rook on the 4th rank (2.Rd4!). This is the bridge.',
        'Walk your king out (Kc7, Kb6, Kc6, Kb5). Black checks from behind.',
        'When the king reaches the 5th rank, block the next check with the rook (Rb4). Black has no more checks, and the pawn promotes.',
      ],
      mistakes: ['Walking the king out before pushing the black king away: it comes back and blocks.', 'Putting the rook on the wrong rank, so it can\'t block the checks.'],
    },
    demo: 'c1d1 d8e7 d1d4 a2a1 b8c7 a1c1 c7b6 c1b1 b6c6 b1c1 c6b5 c1b1 d4b4',
    notes: { 0: '1.Rd1+: push the black king away from the queening file.', 2: '2.Rd4! Building the bridge on the 4th rank.', 4: '3.Kc7: the king steps out. The checks begin.', 10: '6.Kb5: the king has reached the 5th rank.', 12: '7.Rb4: the bridge blocks the last check. Next comes b8=Q.' },
  },
  {
    id: 'philidor', group: 'Rook endgames', title: 'Defend: the Philidor position', goal: 'draw', survive: 20, fen: '3k4/7R/1r6/3PK3/8/8/8/8 b - - 0 1',
    text: 'You are Black. Keep your rook on the 6th rank, and once the pawn moves forward, check from behind.',
    explain: {
      idea: 'This is the most important drawing method in rook endgames. Your king is in front of the pawn. Your rook stays on the 6th rank so the white king cannot come forward. As soon as White pushes the pawn to the 6th rank, the white king has no shelter left, and your rook goes to the back of the board to check it from behind for ever.',
      steps: [
        'Keep the rook on the 6th rank (for example Ra6 or Rb6) and wait.',
        'When White pushes the pawn to the 6th, immediately move your rook to the 1st rank (Ra1).',
        'Check the white king from behind. It can\'t hide, because the pawn no longer gives it shelter.',
      ],
      mistakes: ['Leaving the 6th rank too early: the white king walks to the 6th and the position is lost.', 'Moving your king away from the queening square.'],
    },
    demo: 'b6a6 d5d6 a6a1 e5e6 a1e1 e6d5 e1d1 d5e6 d1e1',
    notes: { 0: '1...Ra6: the rook guards the 6th rank so the white king can\'t come forward.', 1: '2.d6: the pawn has taken the 6th rank, so the king has no shelter any more.', 2: '2...Ra1! The rook goes to the back of the board.', 4: 'Check from behind...', 6: '...and again.', 8: 'The checks never stop. The white king has no shelter: draw.' },
  },
  {
    id: 'rook-pawn', group: 'Rook endgames', title: 'Rook against a pawn', goal: 'mate', fen: '8/8/8/4K3/8/1kp5/8/7R w - - 0 1',
    text: 'Race your king back to help the rook stop the pawn, win it, then mate.',
    explain: {
      idea: 'A rook usually beats a pawn, but only if your king comes back in time. A pawn on the 3rd rank supported by its king is dangerous: the rook alone can only stop it by giving itself up. Your king must come back to help.',
      steps: [
        'Bring your king back towards the pawn straight away (Kd4, Kd3).',
        'The rook stays far away, ready to stop the pawn from behind or on the queening square.',
        'Win the pawn with king and rook together.',
        'Finish with the rook mate: cut the king off and use the opposition.',
      ],
      mistakes: ['Checking with the rook from close by: the black king hides next to its pawn.', 'Waiting with the king: the pawn queens or the rook has to give itself up.'],
    },
    demo: 'e5d4 c3c2 d4d3 b3b4 d3c2 b4c5 h1d1 c5b4 c2d3 b4c5 d3c3 c5b5 c3d4 b5b6 d4d5 b6b5 d1b1 b5a4 d5c4 a4a5 b1b3 a5a6 c4c5 a6a7 c5c6 a7a8 c6c7 a8a7 b3a3',
    notes: { 0: '1.Kd4: the king races back straight away.', 2: '2.Kd3: the king attacks the pawn, and the rook covers c1.', 4: '3.Kxc2: the pawn falls. Now it is rook and king against king.', 6: '4.Rd1 cuts the black king off on the d-file.', 16: 'Rb1+ pushes the king towards the edge.', 28: 'Checkmate on the a-file: the white king covers b6, b7 and b8.' },
  },
  {
    id: 'q-pawn', group: 'Other endgames', title: 'Queen against a pawn on the seventh', goal: 'mate', fen: '8/8/8/3Q4/8/8/3pk3/7K w - - 0 1',
    text: 'Check and approach until the black king must stand in front of its own pawn, then bring your king one step closer.',
    explain: {
      idea: 'A pawn on the 7th rank backed by its king is about to queen, but a centre or knight pawn still loses to a queen. Each time the queen forces the black king to stand in front of its own pawn, White gets one free move to bring the king closer. Repeat until the pawn falls or mate comes.',
      steps: [
        'Check with the queen, getting closer to the pawn each time.',
        'When the black king has to step in front of its pawn (on the queening square), you have a free move: bring your king one step closer.',
        'Repeat until your king is close enough to win the pawn (or until mate).',
        'Then mate with king and queen.',
      ],
      mistakes: ['Checks that don\'t make progress, letting the king escape the pawn.', 'Stalemate when the black king is in the corner.'],
    },
    demo: 'd5e4 e2d1 h1g2 d1c1 e4c4 c1b1 c4b3 b1a1 g2f3 d2d1q b3d1 a1b2 f3e3 b2c3 d1a4 c3b2 e3d2 b2b1 d2c3 b1c1 a4a1',
    notes: { 0: '1.Qe4+: check, getting closer.', 1: 'The black king has to stand in front of its own pawn...', 2: '...so White has a free move: the king steps closer.', 8: '5.Kf3: the king keeps coming.', 9: 'Black promotes, but the new queen is taken at once.', 20: 'Checkmate on a1.' },
  },
  {
    id: 'wrong-bishop', group: 'Other endgames', title: 'Defend: the wrong bishop', goal: 'draw', survive: 15, fen: 'k7/8/1K6/P7/8/8/8/2B5 b - - 0 1',
    text: 'You are Black. White\'s bishop can\'t control a8: stay in the corner and it is a draw.',
    explain: {
      idea: 'An a-pawn (or h-pawn) with a bishop that can\'t control the promotion square is a famous drawing exception. White\'s bishop moves on dark squares, but a8 is a light square. If your king gets into the corner, White can never drive it out without giving stalemate.',
      steps: [
        'Keep your king in the corner, on a8 or b8.',
        'Just shuffle between a8 and b8 (and a7 when it is safe).',
        'White can\'t force you out: in the end it is stalemate or a draw by repetition.',
      ],
      mistakes: ['Walking away from the corner: then the pawn queens.'],
    },
    demo: 'a8b8 c1e3 b8a8 e3c5 a8b8 c5e7 b8a8 b6c7 a8a7 e7d8 a7a8 c7b6 a8b8 d8g5 b8a8 g5f6 a8b8 b6a6 b8a8 f6d4',
    notes: { 0: '1...Kb8: stay near the corner.', 7: 'The white king takes c7, but Black just shuffles in the corner.', 19: 'White can\'t make progress. The bishop never controls a8: draw.' },
  },
];

// Endgame challenges: do it fast. Stars come from the number of moves you need, against full-strength
// Stockfish defending as long as it can. "stars" = [moves for 3 stars, moves for 2 stars, most moves allowed].
// The 3-star marks are about what Stockfish needs against itself from the same position, plus a move or two.
export const CHALLENGES = [
  { id: 'c-queen', title: 'Queen checkmate race', goal: 'mate', learn: 'q-mate', fen: '8/8/8/3k4/8/8/8/Q3K3 w - - 0 1', stars: [9, 13, 20],
    text: 'Checkmate with king and queen. Squeeze the king to the edge with knight-jumps of the queen, then bring your king.' },
  { id: 'c-rook', title: 'Rook checkmate race', goal: 'mate', learn: 'r-mate', fen: '8/8/8/3k4/8/8/8/R3K3 w - - 0 1', stars: [18, 24, 35],
    text: 'Checkmate with king and rook. Use the rook to cut the king off and your king to push it back, one row at a time.' },
  { id: 'c-ladder', title: 'Two-rook ladder sprint', goal: 'mate', learn: 'rr-mate', fen: '8/8/8/4k3/8/8/8/R3K2R w - - 0 1', stars: [6, 9, 15],
    text: 'Two rooks mate on their own: walk the king to the edge with the ladder. No king needed!' },
  { id: 'c-bishops', title: 'Two bishops challenge', goal: 'mate', learn: 'bb-mate', fen: '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1', stars: [22, 30, 45],
    text: 'Checkmate with two bishops side by side. Build a wall with them and bring your king up to help.' },
  { id: 'c-bn', title: 'Bishop and knight marathon', goal: 'mate', learn: 'bn-mate', fen: '8/8/8/4k3/8/8/8/1N2KB2 w - - 0 1', stars: [38, 45, 49],
    text: 'The hardest basic mate: you must mate in a corner of your bishop’s colour, before the 50-move rule saves Black.' },
  { id: 'c-qpawn', title: 'Stop the pawn, then mate', goal: 'mate', learn: 'q-pawn', fen: '8/8/8/3Q4/8/8/3pk3/7K w - - 0 1', stars: [12, 16, 25],
    text: 'Black’s pawn is one step from queening. Use checks to force the king in front of it, bring your king closer, then win the pawn and mate.' },
  { id: 'c-kpawn', title: 'Queen the pawn', goal: 'promote', learn: 'kp-win', fen: '8/4k3/8/4K3/8/4P3/8/8 w - - 0 1', stars: [8, 10, 15],
    text: 'Win the king and pawn endgame and make a queen. Keep your king in front of the pawn and use the opposition.' },
  { id: 'c-lucena', title: 'Build the bridge', goal: 'promote', learn: 'lucena', fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1', stars: [10, 14, 20],
    text: 'The Lucena position: cut the king off, then build a bridge with your rook so your king can come out and the pawn can queen.' },
];

export const GOAL_NAME = { mate: 'Goal: checkmate', promote: 'Goal: make a queen', draw: 'Goal: hold the draw' };
