// Opening practice: main lines in SAN. Each opening becomes a tree; Stockfish picks among the
// book replies for its side, and you must find the book move for yours. (opening-play.js uses the same lines
// for games where you may play anything; a new opening also gets a line in STARTS there.)
export const OPENINGS = [
  // ---------------- as White
  { id: 'london', name: 'London System', side: 'white', lines: [
    'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2 Bd6 Bg3 O-O Bd3',
    'd4 d5 Bf4 c5 e3 Nc6 c3 Nf6 Nd2 e6 Ngf3 Bd6 Bg3 O-O Bd3',
    'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3 c5 c3',
    'd4 Nf6 Bf4 e6 e3 c5 c3 b6 Nd2 Bb7 Ngf3 Be7 h3',
  ] },
  { id: 'italian', name: 'Italian Game', side: 'white', lines: [
    'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 a4',
    'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6 c3',
    'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5 exd5 Nxd5',
  ] },
  { id: 'ruy', name: 'Ruy Lopez', side: 'white', lines: [
    'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3',
    'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8',
    'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6 d4 exd4 Nxd4 c5 Nb3 Qxd1 Rxd1',
  ] },
  { id: 'qg', name: "Queen's Gambit", side: 'white', lines: [
    'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 Rc1 c6',
    'd4 d5 c4 dxc4 e4 e5 Nf3 exd4 Bxc4 Nc6 O-O Be6',
    'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O',
  ] },
  { id: 'scotch', name: 'Scotch Game', side: 'white', lines: [
    'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4',
    'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bc4',
  ] },
  { id: 'english', name: 'English Opening', side: 'white', lines: [
    'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nb6 O-O Be7',
    'c4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 Nf3 e6 O-O Nge7',
  ] },
  // ---------------- as Black
  { id: 'najdorf', name: 'Sicilian Najdorf', side: 'black', lines: [
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7 Qf3 Qc7',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3 Be7 O-O O-O',
    'e4 c5 Nf3 d6 Bb5+ Bd7 Bxd7+ Qxd7 O-O Nc6 c3 Nf6',
    'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6',
  ] },
  { id: 'french', name: 'French Defence', side: 'black', lines: [
    'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4 O-O',
    'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 c4',
    'e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7 Bd3 c5 c3 Nc6 Ne2 cxd4 cxd4 f6',
    'e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O',
  ] },
  { id: 'caro', name: 'Caro-Kann Defence', side: 'black', lines: [
    'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3',
    'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 O-O Nc6',
    'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4',
  ] },
  { id: 'kid', name: "King's Indian Defence", side: 'black', lines: [
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7',
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 e5 d5 Nh5',
    'd4 Nf6 Nf3 g6 g3 Bg7 Bg2 O-O O-O d6 c4 Nbd7 Nc3 e5',
    'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 O-O Nbd7',
  ] },
  { id: 'qgd', name: "Queen's Gambit Declined", side: 'black', lines: [
    'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6',
    'd4 d5 c4 e6 Nf3 Nf6 g3 Be7 Bg2 O-O O-O dxc4 Qc2 a6',
    'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 c6 Qc2 Be7 e3 Nbd7',
  ] },
  { id: 'scandi', name: 'Scandinavian Defence', side: 'black', lines: [
    'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5 Bd2 e6',
    'e4 d5 exd5 Qxd5 Nc3 Qd6 d4 Nf6 Nf3 a6 g3 Bg4',
    'e4 d5 e5 Bf5 d4 e6',
  ] },
  { id: 'e5black', name: 'Open Games (1.e4 e5)', side: 'black', lines: [
    'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6',
    'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Be2 h6 Nf3 e4 Ne5 Bd6',
    'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8',
    'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4 Ba6',
  ] },
];

export const cleanSan = s => s.replace(/[+#!?]/g, '');

function buildTree(lines) {
  const root = { children: new Map() };
  for (const line of lines) {
    let node = root;
    for (const san of line.split(' ')) {
      const k = cleanSan(san);
      if (!node.children.has(k)) node.children.set(k, { san, children: new Map() });
      node = node.children.get(k);
    }
  }
  return root;
}
const trees = new Map(OPENINGS.map(o => [o.id, buildTree(o.lines)]));
const custom = new Map();
// Practise any single named line (from the openings database).
export function addCustomOpening(o) {
  const op = { id: o.id, name: o.name, side: o.side, lines: o.lines || [o.line], start: o.start, custom: true };
  custom.set(o.id, op);
  trees.set(o.id, buildTree(op.lines));
  return op;
}
let allTree = null;

// Node reached by the game's SAN moves, or null if the game left the book.
export function bookNode(openingId, sans) {
  let node = openingId ? trees.get(openingId) : (allTree || (allTree = buildTree(OPENINGS.flatMap(o => o.lines))));
  if (!node) return null;
  for (const s of sans) {
    node = node.children.get(cleanSan(s));
    if (!node) return null;
  }
  return node;
}
export const openingById = id => OPENINGS.find(o => o.id === id) || custom.get(id) || null;
