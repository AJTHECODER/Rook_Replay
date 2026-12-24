// The checkmate patterns on /mates. After a change, run: node check-mates.mjs
// show: a clean example, and the move that is checkmate. find: the exercises, easy ones first. mix: more of them, kept
// for the mixed round. The exercises are from real games on Lichess: the puzzle's id, the position and the moves.
// The order matters: the first 8 are free and the rest are Pro (src/mates-core.js).
// Every exercise has one right answer. What the pattern has to look like on the board is in mate-shapes.mjs.
export default [
  {
    id: 'ladder', name: 'The ladder',
    idea: 'Two rooks, or a rook and a queen, work like the steps of a ladder. One holds a whole line, the other gives check on the line next to it.',
    spot: 'One piece already holds the line next to the king. Which one can check on the edge?',
    show: ['7k/R7/1R6/8/8/8/8/6K1 w - - 0 1', 'b6b8'],
    find: [
      ['BQrPQ', '6k1/1R6/5p2/2rR4/2rp3P/5P2/5K2/8 w - - 0 46', 'd5d8'],
      ['3Km4n', '6R1/5p2/p3p2k/4r2p/P7/5r2/1P4R1/1K6 w - - 0 36', 'g8h8'],
      ['1lQpV', 'K5k1/3r1p1p/RP4p1/8/5P2/8/2r3P1/1R6 b - - 4 42', 'c2c8'],
      ['6LAaN', '1r4k1/p1p2ppp/2pqb3/4p1N1/2Pp3P/P7/K1PQ1PP1/3R3R b - - 0 17', 'e6c4 a2a1 d6a3'],
      ['9hyaq', '3rr3/7p/3b1pp1/k3p3/8/7P/1R3PK1/4R3 w - - 0 34', 'e1a1 d6a3 a1a3'],
    ],
    mix: [
      ['Hu2zC', '8/2r4p/k7/8/1Rpr4/7P/6P1/2R4K w - - 4 54', 'c1a1'],
      ['AYGuv', '6k1/6pp/pp1P2r1/8/P1P1p3/4Pr1P/8/2RR3K b - - 0 35', 'f3h3'],
    ],
  },
  {
    id: 'back-rank', name: 'The back rank',
    idea: 'A king that hides behind its own pawns has no way out. One rook or queen on the last row is enough.',
    spot: 'The king is stuck behind its own pieces. Who can get to its last row?',
    show: ['6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 'd1d8'],
    find: [
      ['b3Lkn', 'r1bk1r2/ppppb3/6pp/3Q2Bq/8/2P5/PPP3PP/5R1K w - - 0 18', 'f1f8'],
      ['PZpCQ', '2r2rk1/1p3p1p/p3p1p1/3p2N1/8/3b3Q/P3RPPP/5K2 b - - 0 25', 'c8c1'],
      ['SWQCr', '4r1k1/p1p2ppp/2Q5/8/2pP3q/P1P1PP2/3K3P/1r2R3 w - - 0 20', 'c6e8'],
      ['ImVPZ', '7k/6pp/3p4/5p2/3Nq3/2P5/4Q1PP/1r2R2K b - - 8 35', 'b1e1 e2e1 e4e1'],
      ['K7cVR', '4r2k/1pq3pp/1pp2p2/7Q/3P1b2/P3rN2/1P3KPP/4R2R w - - 2 23', 'h5e8 e3e8 e1e8'],
    ],
    mix: [
      ['mtFOj', '2r2k2/1p2ppb1/3p2p1/p5P1/P3q3/4BR1Q/1P3P1K/3r4 w - - 10 36', 'h3c8'],
      ['4ZXXE', '1n6/p1p2kpp/5n2/8/3q4/5Q2/PPPPrRPP/RNB3K1 b - - 2 13', 'e2e1'],
    ],
  },
  {
    id: 'opera', name: 'The opera mate',
    idea: 'A rook lands right next to the king, and a bishop protects it from far away. Paul Morphy ended his famous game at the Paris opera like this in 1858.',
    spot: 'Look along your bishop’s diagonal. Where can a rook land next to the king and be safe?',
    show: ['1n2kb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2KR4 w k - 0 17', 'd1d8'],
    find: [
      ['AoDlq', 'r5kq/p1pn1p2/1p3Bb1/8/2B1p3/8/PbP5/1K5R w - - 0 26', 'h1h8'],
      ['EqRD0', '2k4r/pp2n1p1/1q6/3b1pN1/2pP1Q2/2P3P1/PP3P2/R3R1KB b - - 0 26', 'h8h1'],
      ['Fgb8J', '6r1/pp3k1p/2n2p2/8/B4N2/7b/PPP2b1P/R1B3RK b - - 0 18', 'g8g1'],
      ['sdAqx', '1r3rk1/1b4b1/3pp2p/p4P2/2pNP3/2P4P/P4QB1/1KBR1R2 b - - 0 27', 'b7e4 b1a1 b8b1'],
      ['OGeQW', 'r1b1k3/ppp2prp/3p4/3n4/8/5N2/P3BPPP/R3R1K1 w q - 0 16', 'e2b5 e8d8 e1e8'],
    ],
    mix: [
      ['KxH6L', '4r3/ppk4p/2n2Bp1/2pn4/6B1/2b4P/PP3PP1/RN3K1R b - - 1 20', 'e8e1'],
      ['Kt6mv', 'r1b1k2r/ppp2ppp/2p5/6B1/1b2P3/2N5/PPP2nPP/2KR1B1R w - - 2 11', 'd1d8'],
    ],
  },
  {
    id: 'arabian', name: 'The Arabian mate',
    idea: 'The king is in the corner. The knight protects the rook and takes the last free square at the same time. It is one of the oldest checkmates there is.',
    spot: 'The king is in the corner. Which square next to it does your knight protect?',
    show: ['7k/R7/5N2/8/8/8/6PP/6K1 w - - 0 1', 'a7h7'],
    find: [
      ['XOsEo', 'kr6/2p2r2/p1Np1P1p/2p1n1p1/6P1/2K1B3/P1P4P/1R6 w - - 0 39', 'b1b8'],
      ['lxayF', 'k2rr3/p1R5/2N1b2p/2ppBpp1/8/7P/PP3PP1/6K1 w - - 6 33', 'c7a7'],
      ['z1ZgD', '7k/pp2N1pp/8/4P3/8/5nP1/PP1r3Q/R6K b - - 0 31', 'd2h2'],
      ['oXhuc', '8/5p1k/p7/1p6/4N1RP/6N1/Pr4r1/3K4 w - - 2 40', 'e4f6 h7h8 g4g8'],
      ['XU5Hq', '6r1/3P4/R2R4/4nB2/4Pp2/2k4P/7K/8 b - - 2 47', 'e5f3 h2h1 g8g1'],
    ],
    mix: [
      ['yGo2H', '3r3k/5b1n/2pq1Np1/pp6/3P1R2/2PBrP2/1P6/2K4R w - - 0 31', 'h1h7'],
      ['oR0LM', '8/5pk1/1P5p/6p1/2N5/2n3P1/7r/K2R1B2 b - - 2 40', 'h2a2'],
    ],
  },
  {
    id: 'anastasia', name: 'Anastasia’s mate',
    idea: 'The king is on the side of the board. A knight takes two squares, the king’s own piece blocks the third, and a rook or queen checks along the side. The name comes from a novel from 1803.',
    spot: 'The king is on the side of the board and your knight guards two squares. Who can check along that side?',
    show: ['5r2/4Nppk/8/8/8/3R4/5PPP/6K1 w - - 0 1', 'd3h3'],
    find: [
      ['5gh1h', '2R4r/1p6/1q2NRpk/3r3p/p7/3p1P2/PP4PP/7K w - - 0 37', 'c8h8'],
      ['QC5Tv', '2r3k1/pQ3ppp/8/N2q4/3P4/4B3/4nPPK/5R2 b - - 0 24', 'd5h5'],
      ['3tuIg', '8/pp1k2r1/2pPp3/5p2/P7/1P2nPPK/3R4/3R4 b - - 4 37', 'g7h7'],
      ['hTDVU', '1k2r1r1/1p6/1p6/3nN3/2RP3p/1P4P1/P4P1P/6K1 w - - 0 34', 'e5d7 b8a7 c4a4'],
      ['i8Wns', '8/3q4/4p3/1Pp3B1/2k1nPPK/7P/6Q1/8 b - - 4 43', 'd7h7 g5h6 h7h6'],
    ],
    mix: [
      ['W1pH6', '3b1r2/pp2Nppk/2p5/8/3R4/P6P/1P3PP1/6K1 w - - 1 22', 'd4h4'],
      ['u3s16', '1r5k/6p1/KP1n4/3P3p/8/1RP5/P5PP/8 b - - 0 44', 'b8a8'],
    ],
  },
  {
    id: 'kiss', name: 'The queen’s kiss',
    idea: 'The queen stands right in front of the king, and a helper protects her. She does the rest by herself. Any piece can be the helper, even a pawn.',
    spot: 'Which square right in front of the king does one of your pieces protect?',
    show: ['5rk1/5p1p/5BpQ/8/8/8/5PPP/6K1 w - - 0 1', 'h6g7'],
    find: [
      ['Eqa65', '3Q4/3P4/1p5k/pBp1pq1p/P2n2p1/2N3P1/1P3P1P/2K5 b - - 0 42', 'f5c2'],
      ['CWVER', 'r1bq1rk1/1pp2p1p/6pQ/3nB1b1/p2P4/2P5/PPBN2PP/R4RK1 w - - 2 17', 'h6g7'],
      ['4aDyn', '3r2k1/1q3p2/1p2p2p/1P4p1/P2P1n2/4R2P/1B3PP1/1Q4K1 b - - 8 39', 'b7g2'],
      ['PNy5d', '2kr2r1/p2pq1pp/1p3p2/4b3/2P1P3/1P2B2P/P1PQ1PP1/2KR3R b - - 0 17', 'e7a3 c1b1 a3b2'],
      ['EJAaN', '1k1r3r/1p4R1/p7/3p1p2/3K4/q4P2/2Q5/8 w - - 2 40', 'c2c7 b8a7 c7b7'],
    ],
    mix: [
      ['35JDE', 'r3rk2/pp3p1Q/1qp3B1/8/3P4/2P4P/PP3PP1/6K1 w - - 7 28', 'h7f7'],
      ['GkTj4', '6k1/1p6/p1b2b1Q/2p2P2/3Pq2p/P1P4P/1P4RK/8 b - - 0 43', 'e4g2'],
    ],
  },
  {
    id: 'smothered', name: 'The smothered mate',
    idea: 'The king’s own pieces stand on every square around it. A knight jumps in, and there is nowhere to go.',
    spot: 'The king is packed in by its own pieces. Where can a knight check?',
    show: ['6rk/6pp/8/6N1/8/8/6PP/6K1 w - - 0 1', 'g5f7'],
    find: [
      ['Ae8PN', 'r1bq2rk/pp1n1pbp/2p1p3/4N3/2BP2Q1/2P3R1/P1P2PPP/R5K1 w - - 2 16', 'e5f7'],
      ['tsi92', 'r2qkbr1/3bnp2/5p1p/1p1N4/p1p1P3/P4N2/BP3PPP/R2Q1RK1 w q - 2 17', 'd5f6'],
      ['lCHvw', 'r4k1r/1bq1bPpp/3p4/p1n1p2P/4P3/1P2BP2/1PPQB3/1NKR3R b - - 0 20', 'c5b3'],
      ['H8VAG', 'r3k2r/2p2ppp/8/pp6/1n2P3/N2PP2P/qPPQ2P1/2KR3R b kq - 1 18', 'a2a1 a3b1 b4a2'],
      ['XZNxt', '1kr5/3b3p/p2ppQ2/6P1/1p2P2P/nN6/PPq1N3/K1R5 b - - 1 32', 'c2b1 c1b1 a3c2'],
    ],
    mix: [
      ['27cr8', '1kr4r/pp3p2/4p2n/2NpPn1p/1P3Ppq/P2B4/2Q3PP/R4RBK b - - 6 23', 'f5g3'],
      ['YM6GG', 'kr5q/pp4b1/Nnp5/3pP3/5P2/2P3P1/PP6/2KR4 w - - 0 38', 'a6c7'],
    ],
  },
  {
    id: 'boden', name: 'Boden’s mate',
    idea: 'Two bishops shoot across each other, and the king’s own pieces are in its way. Samuel Boden won like this in London in 1853.',
    spot: 'One bishop already takes squares near the king. Can the other one check from the other side?',
    show: ['2kr3r/p2n1ppp/2p5/8/5B2/3B4/5PPP/6K1 w - - 0 1', 'd3a6'],
    find: [
      ['5ozwL', 'rnb1qk1r/1p1pb2p/p6p/4PP2/2B5/2N5/PPP3PP/R1B2RK1 w - - 0 17', 'c1h6'],
      ['LkMxP', 'rnk5/ppp2N1p/7B/3P1b2/1b6/8/P2N1PrP/2KRR3 b - - 0 18', 'b4a3'],
      ['tsKrA', 'r3kbnr/pp3ppp/4p3/2Pp2B1/1P1Q4/2P1P3/q4PPP/1R2KB1R w Kkq - 0 11', 'f1b5'],
      ['Mi2k4', '6k1/3nb1pp/1p3n2/1p1pN3/2P3b1/4P3/PB3PPP/R3KB1R b KQ - 1 17', 'e7b4 b2c3 b4c3'],
      ['Ff9yA', 'r1bqkb1r/pppp1pp1/8/4P1p1/2Bn4/8/PPP3PP/RNB2RK1 w kq - 0 12', 'c4f7 e8e7 c1g5'],
    ],
    mix: [
      ['qleia', 'r1b2rk1/1pP2ppp/p7/4n3/1b2N3/1B6/PPP3PP/R1BK3R b - - 3 15', 'c8g4'],
      ['WKOhC', '2kr3r/p2bn3/1pn1pp2/5qp1/3P3p/PQP1P1BP/5PP1/1R2KB1R w K - 0 19', 'f1a6'],
    ],
  },
  {
    id: 'bishop-knight', name: 'Bishop and knight',
    idea: 'A bishop and a knight finish the king on the side of the board: one gives check, the other takes the squares it can’t reach. When only these two are left with the king, it is the hardest of the basic checkmates.',
    spot: 'Your bishop and your knight work together here. One of them already takes squares near the king. Can the other one check?',
    show: ['k7/8/NK6/8/8/1B6/8/8 w - - 0 1', 'b3d5'],
    find: [
      ['jLh0K', 'br4k1/5pp1/1p5p/p1p5/P1P5/5BP1/4n2P/1Q2R2K b - - 0 31', 'a8f3'],
      ['2clfb', '5Q2/1b3Nbp/6p1/3p3k/r1n2P2/6P1/1q4BP/2R4K w - - 5 33', 'g2f3'],
      ['KbfUX', 'r2r4/8/p3B2p/5P1k/8/2n2N1P/3p1K2/2B5 w - - 2 40', 'e6f7'],
      ['8hJpd', '1k6/1b6/p3B3/1p2bP2/5B2/P6P/1PP2n1K/R4R2 b - - 2 33', 'e5f4 h2g1 f2h3'],
      ['7TXM2', '2r1r1k1/pb2q1pn/1p2p3/3nN1N1/3B4/1P6/P5PP/1BR1b1K1 w - - 0 24', 'b1h7 g8h8 e5g6'],
    ],
    mix: [
      ['5YmMM', '8/1b1r1k2/p4p1p/1pB2Np1/3P1n2/P7/2B1nPPP/5R1K b - - 5 35', 'b7g2'],
      ['Fjk1d', 'r4k1r/p1p3p1/3bQ2p/1p1P1p2/6b1/1B1PB2P/PPP1nP2/RN3R1K b - - 0 17', 'g4f3'],
    ],
  },
  {
    id: 'blind-swine', name: 'Two rooks on the seventh',
    idea: 'Two rooks on the king’s second row protect each other and take almost everything near the king. Players also call them the blind swine.',
    spot: 'Your rooks work together on the king’s second row. Which one can check right next to the king?',
    show: ['5rk1/1R5R/8/8/8/8/5PPP/6K1 w - - 0 1', 'b7g7'],
    find: [
      ['4ydqG', '8/1Q4pk/4p2p/5p2/2B5/1P5P/2r2r2/6RK b - - 0 50', 'f2h2'],
      ['4tm3v', 'r6k/pp1RR3/2p4p/5rqn/1P5N/P7/B4PP1/6K1 w - - 0 33', 'e7h7'],
      ['DlYqS', 'krr5/5RR1/p7/3p3p/P7/7P/1qP3P1/7K w - - 0 31', 'f7a7'],
      ['H4kFI', 'r3r1k1/1bpR1Rpp/p7/1pq5/8/1B5P/PPP2PP1/2K5 w - - 1 24', 'f7g7 g8h8 g7h7'],
      ['AqTG8', '1q4rk/2R1R1p1/p5Qp/8/8/7P/P5PK/5r2 w - - 10 39', 'g6h6 g7h6 e7h7'],
    ],
    mix: [
      ['5lWwp', '8/4Q2p/5ppk/1p2p3/8/7P/P1rr4/6RK b - - 0 48', 'd2h2'],
      ['0CJhN', 'k7/1p4Q1/p7/7P/8/P5P1/2rr4/KR5R b - - 0 34', 'c2a2'],
    ],
  },
  {
    id: 'epaulette', name: 'The epaulettes',
    idea: 'The king has its own pieces on both shoulders, like the epaulettes on a uniform. The queen checks from two squares in front.',
    spot: 'The king has a piece on each side. Can your queen check from two squares in front of it?',
    show: ['3rkr2/8/8/8/8/1Q6/5PPP/6K1 w - - 0 1', 'b3e6'],
    find: [
      ['y3h1u', '2k1r3/pp4pp/3p4/8/8/3Q1P1P/Pq3B1K/7R b - - 1 31', 'b2f2'],
      ['2hgpk', '5k2/nq5p/6p1/1P2Pp2/3p3R/3QbB1K/1R5P/6r1 b - - 3 38', 'b7f3'],
      ['Y2eCd', '7Q/pp5N/3k1p2/4p3/3p4/P1P5/K4PPP/R2q4 b - - 0 30', 'd1c2'],
      ['4anm2', '4k3/p4ppp/3p4/2b5/4P3/7P/PP1N1qPK/R1B4R b - - 1 21', 'f2f4 g2g3 f4f2'],
    ],
    mix: [
      ['3P1g5', '6k1/1p3rp1/p2pQ3/8/4Pq1P/7K/PP3P1R/8 b - - 4 35', 'f4f3'],
      ['4Z83Z', '8/2p4p/3p3k/3P1Q1p/4P3/8/2q3PK/1q6 w - - 4 55', 'f5f6'],
    ],
  },
  {
    id: 'dovetail', name: 'The dovetail',
    idea: 'The queen touches a corner of the king. She can’t reach two of the squares behind it, but the king’s own pieces are standing there.',
    spot: 'Find a safe square where your queen touches a corner of the king.',
    show: ['8/5p2/4pk2/8/7P/8/3Q1PP1/6K1 w - - 0 1', 'd2g5'],
    find: [
      ['HDhzK', '8/6kp/p7/1p4p1/1Pb5/P3QBP1/6KP/q7 b - - 7 38', 'a1f1'],
      ['EjBLA', '7Q/3K1kp1/3p1p2/2pP4/2q4p/p7/P4P2/8 w - - 2 53', 'h8e8'],
      ['4Itjn', '3b3Q/p3kp2/1pq1r1p1/2pRp3/2P4P/6P1/PP3P2/6K1 w - - 13 39', 'h8d8'],
      ['r0uj4', 'r2qkb1r/p1p2ppp/1pn2n2/8/P1B5/1Qp1PP1P/1P3P2/R1B1K2R w KQkq - 0 11', 'c4f7 e8d7 b3e6'],
      ['D81hh', 'r3r1k1/p1p2ppp/8/8/3Q1P2/1P4Pq/P4K2/BN3R2 b - - 4 22', 'h3h2 f2f3 h2e2'],
    ],
    mix: [
      ['2zq66', '8/8/7Q/3p2p1/3P1qk1/8/P5K1/8 w - - 2 45', 'h6h3'],
      ['5trmQ', '8/3P4/p7/2p2Qpk/2q5/5PK1/6P1/8 b - - 0 57', 'c4h4'],
    ],
  },
];
