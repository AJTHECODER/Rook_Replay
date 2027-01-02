// node_modules/@badrap/result/dist/mjs/index.mjs
var _Result = class {
  unwrap(ok, err2) {
    const r = this._chain((value) => Result.ok(ok ? ok(value) : value), (error) => err2 ? Result.ok(err2(error)) : Result.err(error));
    if (r.isErr) {
      throw r.error;
    }
    return r.value;
  }
  map(ok, err2) {
    return this._chain((value) => Result.ok(ok(value)), (error) => Result.err(err2 ? err2(error) : error));
  }
  chain(ok, err2) {
    return this._chain(ok, err2 !== null && err2 !== void 0 ? err2 : (error) => Result.err(error));
  }
};
var _Ok = class extends _Result {
  constructor(value) {
    super();
    this.value = value;
    this.isOk = true;
    this.isErr = false;
  }
  _chain(ok, _err) {
    return ok(this.value);
  }
};
var _Err = class extends _Result {
  constructor(error) {
    super();
    this.error = error;
    this.isOk = false;
    this.isErr = true;
  }
  _chain(_ok, err2) {
    return err2(this.error);
  }
};
var Result;
(function(Result2) {
  function ok(value) {
    return new _Ok(value);
  }
  Result2.ok = ok;
  function err2(error) {
    return new _Err(error || new Error());
  }
  Result2.err = err2;
  function all(obj) {
    if (Array.isArray(obj)) {
      const res2 = [];
      for (let i = 0; i < obj.length; i++) {
        const item = obj[i];
        if (item.isErr) {
          return item;
        }
        res2.push(item.value);
      }
      return Result2.ok(res2);
    }
    const res = {};
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      const item = obj[keys[i]];
      if (item.isErr) {
        return item;
      }
      res[keys[i]] = item.value;
    }
    return Result2.ok(res);
  }
  Result2.all = all;
})(Result || (Result = {}));

// node_modules/chessops/dist/squareSet.js
var popcnt32 = (n) => {
  n = n - (n >>> 1 & 1431655765);
  n = (n & 858993459) + (n >>> 2 & 858993459);
  return Math.imul(n + (n >>> 4) & 252645135, 16843009) >> 24;
};
var bswap32 = (n) => {
  n = n >>> 8 & 16711935 | (n & 16711935) << 8;
  return n >>> 16 & 65535 | (n & 65535) << 16;
};
var rbit32 = (n) => {
  n = n >>> 1 & 1431655765 | (n & 1431655765) << 1;
  n = n >>> 2 & 858993459 | (n & 858993459) << 2;
  n = n >>> 4 & 252645135 | (n & 252645135) << 4;
  return bswap32(n);
};
var SquareSet = class _SquareSet {
  constructor(lo, hi) {
    this.lo = lo | 0;
    this.hi = hi | 0;
  }
  static fromSquare(square) {
    return square >= 32 ? new _SquareSet(0, 1 << square - 32) : new _SquareSet(1 << square, 0);
  }
  static fromRank(rank) {
    return new _SquareSet(255, 0).shl64(8 * rank);
  }
  static fromFile(file) {
    return new _SquareSet(16843009 << file, 16843009 << file);
  }
  static empty() {
    return new _SquareSet(0, 0);
  }
  static full() {
    return new _SquareSet(4294967295, 4294967295);
  }
  static corners() {
    return new _SquareSet(129, 2164260864);
  }
  static center() {
    return new _SquareSet(402653184, 24);
  }
  static backranks() {
    return new _SquareSet(255, 4278190080);
  }
  static backrank(color) {
    return color === "white" ? new _SquareSet(255, 0) : new _SquareSet(0, 4278190080);
  }
  static lightSquares() {
    return new _SquareSet(1437226410, 1437226410);
  }
  static darkSquares() {
    return new _SquareSet(2857740885, 2857740885);
  }
  complement() {
    return new _SquareSet(~this.lo, ~this.hi);
  }
  xor(other2) {
    return new _SquareSet(this.lo ^ other2.lo, this.hi ^ other2.hi);
  }
  union(other2) {
    return new _SquareSet(this.lo | other2.lo, this.hi | other2.hi);
  }
  intersect(other2) {
    return new _SquareSet(this.lo & other2.lo, this.hi & other2.hi);
  }
  diff(other2) {
    return new _SquareSet(this.lo & ~other2.lo, this.hi & ~other2.hi);
  }
  intersects(other2) {
    return this.intersect(other2).nonEmpty();
  }
  isDisjoint(other2) {
    return this.intersect(other2).isEmpty();
  }
  supersetOf(other2) {
    return other2.diff(this).isEmpty();
  }
  subsetOf(other2) {
    return this.diff(other2).isEmpty();
  }
  shr64(shift) {
    if (shift >= 64)
      return _SquareSet.empty();
    if (shift >= 32)
      return new _SquareSet(this.hi >>> shift - 32, 0);
    if (shift > 0)
      return new _SquareSet(this.lo >>> shift ^ this.hi << 32 - shift, this.hi >>> shift);
    return this;
  }
  shl64(shift) {
    if (shift >= 64)
      return _SquareSet.empty();
    if (shift >= 32)
      return new _SquareSet(0, this.lo << shift - 32);
    if (shift > 0)
      return new _SquareSet(this.lo << shift, this.hi << shift ^ this.lo >>> 32 - shift);
    return this;
  }
  bswap64() {
    return new _SquareSet(bswap32(this.hi), bswap32(this.lo));
  }
  rbit64() {
    return new _SquareSet(rbit32(this.hi), rbit32(this.lo));
  }
  minus64(other2) {
    const lo = this.lo - other2.lo;
    const c = (lo & other2.lo & 1) + (other2.lo >>> 1) + (lo >>> 1) >>> 31;
    return new _SquareSet(lo, this.hi - (other2.hi + c));
  }
  equals(other2) {
    return this.lo === other2.lo && this.hi === other2.hi;
  }
  size() {
    return popcnt32(this.lo) + popcnt32(this.hi);
  }
  isEmpty() {
    return this.lo === 0 && this.hi === 0;
  }
  nonEmpty() {
    return this.lo !== 0 || this.hi !== 0;
  }
  has(square) {
    return (square >= 32 ? this.hi & 1 << square - 32 : this.lo & 1 << square) !== 0;
  }
  set(square, on) {
    return on ? this.with(square) : this.without(square);
  }
  with(square) {
    return square >= 32 ? new _SquareSet(this.lo, this.hi | 1 << square - 32) : new _SquareSet(this.lo | 1 << square, this.hi);
  }
  without(square) {
    return square >= 32 ? new _SquareSet(this.lo, this.hi & ~(1 << square - 32)) : new _SquareSet(this.lo & ~(1 << square), this.hi);
  }
  toggle(square) {
    return square >= 32 ? new _SquareSet(this.lo, this.hi ^ 1 << square - 32) : new _SquareSet(this.lo ^ 1 << square, this.hi);
  }
  last() {
    if (this.hi !== 0)
      return 63 - Math.clz32(this.hi);
    if (this.lo !== 0)
      return 31 - Math.clz32(this.lo);
    return;
  }
  first() {
    if (this.lo !== 0)
      return 31 - Math.clz32(this.lo & -this.lo);
    if (this.hi !== 0)
      return 63 - Math.clz32(this.hi & -this.hi);
    return;
  }
  withoutFirst() {
    if (this.lo !== 0)
      return new _SquareSet(this.lo & this.lo - 1, this.hi);
    return new _SquareSet(0, this.hi & this.hi - 1);
  }
  moreThanOne() {
    return this.hi !== 0 && this.lo !== 0 || (this.lo & this.lo - 1) !== 0 || (this.hi & this.hi - 1) !== 0;
  }
  singleSquare() {
    return this.moreThanOne() ? void 0 : this.last();
  }
  *[Symbol.iterator]() {
    let lo = this.lo;
    let hi = this.hi;
    while (lo !== 0) {
      const idx = 31 - Math.clz32(lo & -lo);
      lo ^= 1 << idx;
      yield idx;
    }
    while (hi !== 0) {
      const idx = 31 - Math.clz32(hi & -hi);
      hi ^= 1 << idx;
      yield 32 + idx;
    }
  }
  *reversed() {
    let lo = this.lo;
    let hi = this.hi;
    while (hi !== 0) {
      const idx = 31 - Math.clz32(hi);
      hi ^= 1 << idx;
      yield 32 + idx;
    }
    while (lo !== 0) {
      const idx = 31 - Math.clz32(lo);
      lo ^= 1 << idx;
      yield idx;
    }
  }
};

// node_modules/chessops/dist/types.js
var FILE_NAMES = ["a", "b", "c", "d", "e", "f", "g", "h"];
var RANK_NAMES = ["1", "2", "3", "4", "5", "6", "7", "8"];
var COLORS = ["white", "black"];
var ROLES = ["pawn", "knight", "bishop", "rook", "queen", "king"];
var CASTLING_SIDES = ["a", "h"];
var isDrop = (v) => "role" in v;

// node_modules/chessops/dist/util.js
var defined = (v) => v !== void 0;
var opposite = (color) => color === "white" ? "black" : "white";
var squareRank = (square) => square >> 3;
var squareFile = (square) => square & 7;
var squareFromCoords = (file, rank) => 0 <= file && file < 8 && 0 <= rank && rank < 8 ? file + 8 * rank : void 0;
var roleToChar = (role) => {
  switch (role) {
    case "pawn":
      return "p";
    case "knight":
      return "n";
    case "bishop":
      return "b";
    case "rook":
      return "r";
    case "queen":
      return "q";
    case "king":
      return "k";
  }
};
function charToRole(ch) {
  switch (ch.toLowerCase()) {
    case "p":
      return "pawn";
    case "n":
      return "knight";
    case "b":
      return "bishop";
    case "r":
      return "rook";
    case "q":
      return "queen";
    case "k":
      return "king";
    default:
      return;
  }
}
function parseSquare(str2) {
  if (str2.length !== 2)
    return;
  return squareFromCoords(str2.charCodeAt(0) - "a".charCodeAt(0), str2.charCodeAt(1) - "1".charCodeAt(0));
}
var makeSquare = (square) => FILE_NAMES[squareFile(square)] + RANK_NAMES[squareRank(square)];
var parseUci = (str2) => {
  if (str2[1] === "@" && str2.length === 4) {
    const role = charToRole(str2[0]);
    const to = parseSquare(str2.slice(2));
    if (role && defined(to))
      return { role, to };
  } else if (str2.length === 4 || str2.length === 5) {
    const from = parseSquare(str2.slice(0, 2));
    const to = parseSquare(str2.slice(2, 4));
    let promotion;
    if (str2.length === 5) {
      promotion = charToRole(str2[4]);
      if (!promotion)
        return;
    }
    if (defined(from) && defined(to))
      return { from, to, promotion };
  }
  return;
};
var makeUci = (move2) => isDrop(move2) ? `${roleToChar(move2.role).toUpperCase()}@${makeSquare(move2.to)}` : makeSquare(move2.from) + makeSquare(move2.to) + (move2.promotion ? roleToChar(move2.promotion) : "");
var kingCastlesTo = (color, side) => color === "white" ? side === "a" ? 2 : 6 : side === "a" ? 58 : 62;
var rookCastlesTo = (color, side) => color === "white" ? side === "a" ? 3 : 5 : side === "a" ? 59 : 61;

// node_modules/chessops/dist/attacks.js
var computeRange = (square, deltas) => {
  let range = SquareSet.empty();
  for (const delta of deltas) {
    const sq = square + delta;
    if (0 <= sq && sq < 64 && Math.abs(squareFile(square) - squareFile(sq)) <= 2) {
      range = range.with(sq);
    }
  }
  return range;
};
var tabulate = (f) => {
  const table = [];
  for (let square = 0; square < 64; square++)
    table[square] = f(square);
  return table;
};
var KING_ATTACKS = tabulate((sq) => computeRange(sq, [-9, -8, -7, -1, 1, 7, 8, 9]));
var KNIGHT_ATTACKS = tabulate((sq) => computeRange(sq, [-17, -15, -10, -6, 6, 10, 15, 17]));
var PAWN_ATTACKS = {
  white: tabulate((sq) => computeRange(sq, [7, 9])),
  black: tabulate((sq) => computeRange(sq, [-7, -9]))
};
var kingAttacks = (square) => KING_ATTACKS[square];
var knightAttacks = (square) => KNIGHT_ATTACKS[square];
var pawnAttacks = (color, square) => PAWN_ATTACKS[color][square];
var FILE_RANGE = tabulate((sq) => SquareSet.fromFile(squareFile(sq)).without(sq));
var RANK_RANGE = tabulate((sq) => SquareSet.fromRank(squareRank(sq)).without(sq));
var DIAG_RANGE = tabulate((sq) => {
  const diag = new SquareSet(134480385, 2151686160);
  const shift = 8 * (squareRank(sq) - squareFile(sq));
  return (shift >= 0 ? diag.shl64(shift) : diag.shr64(-shift)).without(sq);
});
var ANTI_DIAG_RANGE = tabulate((sq) => {
  const diag = new SquareSet(270549120, 16909320);
  const shift = 8 * (squareRank(sq) + squareFile(sq) - 7);
  return (shift >= 0 ? diag.shl64(shift) : diag.shr64(-shift)).without(sq);
});
var hyperbola = (sq, range, occupied) => {
  const o = range.intersect(occupied);
  const fwd = o.minus64(SquareSet.fromSquare(sq));
  const rev = o.bswap64().minus64(SquareSet.fromSquare(56 ^ sq));
  return fwd.xor(rev.bswap64()).intersect(range);
};
var rankAttacks = (sq, occupied) => {
  const range = RANK_RANGE[sq];
  const o = range.intersect(occupied);
  const fwd = o.minus64(SquareSet.fromSquare(sq));
  const rev = o.rbit64().minus64(SquareSet.fromSquare(63 - sq));
  return fwd.xor(rev.rbit64()).intersect(range);
};
var bishopAttacks = (square, occupied) => {
  return hyperbola(square, DIAG_RANGE[square], occupied).xor(hyperbola(square, ANTI_DIAG_RANGE[square], occupied));
};
var rookAttacks = (square, occupied) => hyperbola(square, FILE_RANGE[square], occupied).xor(rankAttacks(square, occupied));
var queenAttacks = (square, occupied) => bishopAttacks(square, occupied).xor(rookAttacks(square, occupied));
var attacks = (piece, square, occupied) => {
  switch (piece.role) {
    case "pawn":
      return pawnAttacks(piece.color, square);
    case "knight":
      return knightAttacks(square);
    case "bishop":
      return bishopAttacks(square, occupied);
    case "rook":
      return rookAttacks(square, occupied);
    case "queen":
      return queenAttacks(square, occupied);
    case "king":
      return kingAttacks(square);
  }
};
var ray = (a, b) => {
  const other2 = SquareSet.fromSquare(b);
  if (RANK_RANGE[a].intersects(other2))
    return RANK_RANGE[a].with(a);
  if (ANTI_DIAG_RANGE[a].intersects(other2))
    return ANTI_DIAG_RANGE[a].with(a);
  if (DIAG_RANGE[a].intersects(other2))
    return DIAG_RANGE[a].with(a);
  if (FILE_RANGE[a].intersects(other2))
    return FILE_RANGE[a].with(a);
  return SquareSet.empty();
};
var between = (a, b) => ray(a, b).intersect(SquareSet.full().shl64(a).xor(SquareSet.full().shl64(b))).withoutFirst();

// node_modules/chessops/dist/board.js
var Board = class _Board {
  constructor() {
  }
  static default() {
    const board = new _Board();
    board.reset();
    return board;
  }
  /**
   * Resets all pieces to the default starting position for standard chess.
   */
  reset() {
    this.occupied = new SquareSet(65535, 4294901760);
    this.promoted = SquareSet.empty();
    this.white = new SquareSet(65535, 0);
    this.black = new SquareSet(0, 4294901760);
    this.pawn = new SquareSet(65280, 16711680);
    this.knight = new SquareSet(66, 1107296256);
    this.bishop = new SquareSet(36, 603979776);
    this.rook = new SquareSet(129, 2164260864);
    this.queen = new SquareSet(8, 134217728);
    this.king = new SquareSet(16, 268435456);
  }
  static empty() {
    const board = new _Board();
    board.clear();
    return board;
  }
  clear() {
    this.occupied = SquareSet.empty();
    this.promoted = SquareSet.empty();
    for (const color of COLORS)
      this[color] = SquareSet.empty();
    for (const role of ROLES)
      this[role] = SquareSet.empty();
  }
  clone() {
    const board = new _Board();
    board.occupied = this.occupied;
    board.promoted = this.promoted;
    for (const color of COLORS)
      board[color] = this[color];
    for (const role of ROLES)
      board[role] = this[role];
    return board;
  }
  getColor(square) {
    if (this.white.has(square))
      return "white";
    if (this.black.has(square))
      return "black";
    return;
  }
  getRole(square) {
    for (const role of ROLES) {
      if (this[role].has(square))
        return role;
    }
    return;
  }
  get(square) {
    const color = this.getColor(square);
    if (!color)
      return;
    const role = this.getRole(square);
    const promoted = this.promoted.has(square);
    return { color, role, promoted };
  }
  /**
   * Removes and returns the piece from the given `square`, if any.
   */
  take(square) {
    const piece = this.get(square);
    if (piece) {
      this.occupied = this.occupied.without(square);
      this[piece.color] = this[piece.color].without(square);
      this[piece.role] = this[piece.role].without(square);
      if (piece.promoted)
        this.promoted = this.promoted.without(square);
    }
    return piece;
  }
  /**
   * Put `piece` onto `square`, potentially replacing an existing piece.
   * Returns the existing piece, if any.
   */
  set(square, piece) {
    const old = this.take(square);
    this.occupied = this.occupied.with(square);
    this[piece.color] = this[piece.color].with(square);
    this[piece.role] = this[piece.role].with(square);
    if (piece.promoted)
      this.promoted = this.promoted.with(square);
    return old;
  }
  has(square) {
    return this.occupied.has(square);
  }
  *[Symbol.iterator]() {
    for (const square of this.occupied) {
      yield [square, this.get(square)];
    }
  }
  pieces(color, role) {
    return this[color].intersect(this[role]);
  }
  rooksAndQueens() {
    return this.rook.union(this.queen);
  }
  bishopsAndQueens() {
    return this.bishop.union(this.queen);
  }
  steppers() {
    return this.knight.union(this.pawn).union(this.king);
  }
  sliders() {
    return this.bishop.union(this.rook).union(this.queen);
  }
  /**
   * Finds the unique king of the given `color`, if any.
   */
  kingOf(color) {
    return this.pieces(color, "king").singleSquare();
  }
};

// node_modules/chessops/dist/chess.js
var IllegalSetup;
(function(IllegalSetup2) {
  IllegalSetup2["Empty"] = "ERR_EMPTY";
  IllegalSetup2["OppositeCheck"] = "ERR_OPPOSITE_CHECK";
  IllegalSetup2["PawnsOnBackrank"] = "ERR_PAWNS_ON_BACKRANK";
  IllegalSetup2["Kings"] = "ERR_KINGS";
  IllegalSetup2["Variant"] = "ERR_VARIANT";
})(IllegalSetup || (IllegalSetup = {}));
var PositionError = class extends Error {
};
var attacksTo = (square, attacker, board, occupied) => board[attacker].intersect(rookAttacks(square, occupied).intersect(board.rooksAndQueens()).union(bishopAttacks(square, occupied).intersect(board.bishopsAndQueens())).union(knightAttacks(square).intersect(board.knight)).union(kingAttacks(square).intersect(board.king)).union(pawnAttacks(opposite(attacker), square).intersect(board.pawn)));
var Castles = class _Castles {
  constructor() {
  }
  static default() {
    const castles = new _Castles();
    castles.castlingRights = SquareSet.corners();
    castles.rook = {
      white: { a: 0, h: 7 },
      black: { a: 56, h: 63 }
    };
    castles.path = {
      white: { a: new SquareSet(14, 0), h: new SquareSet(96, 0) },
      black: { a: new SquareSet(0, 234881024), h: new SquareSet(0, 1610612736) }
    };
    return castles;
  }
  static empty() {
    const castles = new _Castles();
    castles.castlingRights = SquareSet.empty();
    castles.rook = {
      white: { a: void 0, h: void 0 },
      black: { a: void 0, h: void 0 }
    };
    castles.path = {
      white: { a: SquareSet.empty(), h: SquareSet.empty() },
      black: { a: SquareSet.empty(), h: SquareSet.empty() }
    };
    return castles;
  }
  clone() {
    const castles = new _Castles();
    castles.castlingRights = this.castlingRights;
    castles.rook = {
      white: { a: this.rook.white.a, h: this.rook.white.h },
      black: { a: this.rook.black.a, h: this.rook.black.h }
    };
    castles.path = {
      white: { a: this.path.white.a, h: this.path.white.h },
      black: { a: this.path.black.a, h: this.path.black.h }
    };
    return castles;
  }
  add(color, side, king, rook) {
    const kingTo = kingCastlesTo(color, side);
    const rookTo = rookCastlesTo(color, side);
    this.castlingRights = this.castlingRights.with(rook);
    this.rook[color][side] = rook;
    this.path[color][side] = between(rook, rookTo).with(rookTo).union(between(king, kingTo).with(kingTo)).without(king).without(rook);
  }
  static fromSetup(setup2) {
    const castles = _Castles.empty();
    const rooks = setup2.castlingRights.intersect(setup2.board.rook);
    for (const color of COLORS) {
      const backrank = SquareSet.backrank(color);
      const king = setup2.board.kingOf(color);
      if (!defined(king) || !backrank.has(king))
        continue;
      const side = rooks.intersect(setup2.board[color]).intersect(backrank);
      const aSide = side.first();
      if (defined(aSide) && aSide < king)
        castles.add(color, "a", king, aSide);
      const hSide = side.last();
      if (defined(hSide) && king < hSide)
        castles.add(color, "h", king, hSide);
    }
    return castles;
  }
  discardRook(square) {
    if (this.castlingRights.has(square)) {
      this.castlingRights = this.castlingRights.without(square);
      for (const color of COLORS) {
        for (const side of CASTLING_SIDES) {
          if (this.rook[color][side] === square)
            this.rook[color][side] = void 0;
        }
      }
    }
  }
  discardColor(color) {
    this.castlingRights = this.castlingRights.diff(SquareSet.backrank(color));
    this.rook[color].a = void 0;
    this.rook[color].h = void 0;
  }
};
var Position = class {
  constructor(rules) {
    this.rules = rules;
  }
  reset() {
    this.board = Board.default();
    this.pockets = void 0;
    this.turn = "white";
    this.castles = Castles.default();
    this.epSquare = void 0;
    this.remainingChecks = void 0;
    this.halfmoves = 0;
    this.fullmoves = 1;
  }
  setupUnchecked(setup2) {
    this.board = setup2.board.clone();
    this.board.promoted = SquareSet.empty();
    this.pockets = void 0;
    this.turn = setup2.turn;
    this.castles = Castles.fromSetup(setup2);
    this.epSquare = validEpSquare(this, setup2.epSquare);
    this.remainingChecks = void 0;
    this.halfmoves = setup2.halfmoves;
    this.fullmoves = setup2.fullmoves;
  }
  // When subclassing overwrite at least:
  //
  // - static default()
  // - static fromSetup()
  // - static clone()
  //
  // - dests()
  // - isVariantEnd()
  // - variantOutcome()
  // - hasInsufficientMaterial()
  // - isStandardMaterial()
  kingAttackers(square, attacker, occupied) {
    return attacksTo(square, attacker, this.board, occupied);
  }
  playCaptureAt(square, captured) {
    this.halfmoves = 0;
    if (captured.role === "rook")
      this.castles.discardRook(square);
    if (this.pockets)
      this.pockets[opposite(captured.color)][captured.promoted ? "pawn" : captured.role]++;
  }
  ctx() {
    const variantEnd = this.isVariantEnd();
    const king = this.board.kingOf(this.turn);
    if (!defined(king)) {
      return { king, blockers: SquareSet.empty(), checkers: SquareSet.empty(), variantEnd, mustCapture: false };
    }
    const snipers = rookAttacks(king, SquareSet.empty()).intersect(this.board.rooksAndQueens()).union(bishopAttacks(king, SquareSet.empty()).intersect(this.board.bishopsAndQueens())).intersect(this.board[opposite(this.turn)]);
    let blockers = SquareSet.empty();
    for (const sniper of snipers) {
      const b = between(king, sniper).intersect(this.board.occupied);
      if (!b.moreThanOne())
        blockers = blockers.union(b);
    }
    const checkers = this.kingAttackers(king, opposite(this.turn), this.board.occupied);
    return {
      king,
      blockers,
      checkers,
      variantEnd,
      mustCapture: false
    };
  }
  clone() {
    var _a, _b;
    const pos = new this.constructor();
    pos.board = this.board.clone();
    pos.pockets = (_a = this.pockets) === null || _a === void 0 ? void 0 : _a.clone();
    pos.turn = this.turn;
    pos.castles = this.castles.clone();
    pos.epSquare = this.epSquare;
    pos.remainingChecks = (_b = this.remainingChecks) === null || _b === void 0 ? void 0 : _b.clone();
    pos.halfmoves = this.halfmoves;
    pos.fullmoves = this.fullmoves;
    return pos;
  }
  validate() {
    if (this.board.occupied.isEmpty())
      return Result.err(new PositionError(IllegalSetup.Empty));
    if (this.board.king.size() !== 2)
      return Result.err(new PositionError(IllegalSetup.Kings));
    if (!defined(this.board.kingOf(this.turn)))
      return Result.err(new PositionError(IllegalSetup.Kings));
    const otherKing = this.board.kingOf(opposite(this.turn));
    if (!defined(otherKing))
      return Result.err(new PositionError(IllegalSetup.Kings));
    if (this.kingAttackers(otherKing, this.turn, this.board.occupied).nonEmpty()) {
      return Result.err(new PositionError(IllegalSetup.OppositeCheck));
    }
    if (SquareSet.backranks().intersects(this.board.pawn)) {
      return Result.err(new PositionError(IllegalSetup.PawnsOnBackrank));
    }
    return Result.ok(void 0);
  }
  dropDests(_ctx) {
    return SquareSet.empty();
  }
  dests(square, ctx) {
    ctx = ctx || this.ctx();
    if (ctx.variantEnd)
      return SquareSet.empty();
    const piece = this.board.get(square);
    if (!piece || piece.color !== this.turn)
      return SquareSet.empty();
    let pseudo, legal;
    if (piece.role === "pawn") {
      pseudo = pawnAttacks(this.turn, square).intersect(this.board[opposite(this.turn)]);
      const delta = this.turn === "white" ? 8 : -8;
      const step = square + delta;
      if (0 <= step && step < 64 && !this.board.occupied.has(step)) {
        pseudo = pseudo.with(step);
        const canDoubleStep = this.turn === "white" ? square < 16 : square >= 64 - 16;
        const doubleStep = step + delta;
        if (canDoubleStep && !this.board.occupied.has(doubleStep)) {
          pseudo = pseudo.with(doubleStep);
        }
      }
      if (defined(this.epSquare) && canCaptureEp(this, square, ctx)) {
        legal = SquareSet.fromSquare(this.epSquare);
      }
    } else if (piece.role === "bishop")
      pseudo = bishopAttacks(square, this.board.occupied);
    else if (piece.role === "knight")
      pseudo = knightAttacks(square);
    else if (piece.role === "rook")
      pseudo = rookAttacks(square, this.board.occupied);
    else if (piece.role === "queen")
      pseudo = queenAttacks(square, this.board.occupied);
    else
      pseudo = kingAttacks(square);
    pseudo = pseudo.diff(this.board[this.turn]);
    if (defined(ctx.king)) {
      if (piece.role === "king") {
        const occ = this.board.occupied.without(square);
        for (const to of pseudo) {
          if (this.kingAttackers(to, opposite(this.turn), occ).nonEmpty())
            pseudo = pseudo.without(to);
        }
        return pseudo.union(castlingDest(this, "a", ctx)).union(castlingDest(this, "h", ctx));
      }
      if (ctx.checkers.nonEmpty()) {
        const checker = ctx.checkers.singleSquare();
        if (!defined(checker))
          return SquareSet.empty();
        pseudo = pseudo.intersect(between(checker, ctx.king).with(checker));
      }
      if (ctx.blockers.has(square))
        pseudo = pseudo.intersect(ray(square, ctx.king));
    }
    if (legal)
      pseudo = pseudo.union(legal);
    return pseudo;
  }
  isVariantEnd() {
    return false;
  }
  variantOutcome(_ctx) {
    return;
  }
  hasInsufficientMaterial(color) {
    if (this.board[color].intersect(this.board.pawn.union(this.board.rooksAndQueens())).nonEmpty())
      return false;
    if (this.board[color].intersects(this.board.knight)) {
      return this.board[color].size() <= 2 && this.board[opposite(color)].diff(this.board.king).diff(this.board.queen).isEmpty();
    }
    if (this.board[color].intersects(this.board.bishop)) {
      const sameColor = !this.board.bishop.intersects(SquareSet.darkSquares()) || !this.board.bishop.intersects(SquareSet.lightSquares());
      return sameColor && this.board.pawn.isEmpty() && this.board.knight.isEmpty();
    }
    return true;
  }
  // The following should be identical in all subclasses
  toSetup() {
    var _a, _b;
    return {
      board: this.board.clone(),
      pockets: (_a = this.pockets) === null || _a === void 0 ? void 0 : _a.clone(),
      turn: this.turn,
      castlingRights: this.castles.castlingRights,
      epSquare: legalEpSquare(this),
      remainingChecks: (_b = this.remainingChecks) === null || _b === void 0 ? void 0 : _b.clone(),
      halfmoves: Math.min(this.halfmoves, 150),
      fullmoves: Math.min(Math.max(this.fullmoves, 1), 9999)
    };
  }
  isInsufficientMaterial() {
    return COLORS.every((color) => this.hasInsufficientMaterial(color));
  }
  hasDests(ctx) {
    ctx = ctx || this.ctx();
    for (const square of this.board[this.turn]) {
      if (this.dests(square, ctx).nonEmpty())
        return true;
    }
    return this.dropDests(ctx).nonEmpty();
  }
  isLegal(move2, ctx) {
    if (isDrop(move2)) {
      if (!this.pockets || this.pockets[this.turn][move2.role] <= 0)
        return false;
      if (move2.role === "pawn" && SquareSet.backranks().has(move2.to))
        return false;
      return this.dropDests(ctx).has(move2.to);
    } else {
      if (move2.promotion === "pawn")
        return false;
      if (move2.promotion === "king" && this.rules !== "antichess")
        return false;
      if (!!move2.promotion !== (this.board.pawn.has(move2.from) && SquareSet.backranks().has(move2.to)))
        return false;
      const dests = this.dests(move2.from, ctx);
      return dests.has(move2.to) || dests.has(normalizeMove(this, move2).to);
    }
  }
  isCheck() {
    const king = this.board.kingOf(this.turn);
    return defined(king) && this.kingAttackers(king, opposite(this.turn), this.board.occupied).nonEmpty();
  }
  isEnd(ctx) {
    if (ctx ? ctx.variantEnd : this.isVariantEnd())
      return true;
    return this.isInsufficientMaterial() || !this.hasDests(ctx);
  }
  isCheckmate(ctx) {
    ctx = ctx || this.ctx();
    return !ctx.variantEnd && ctx.checkers.nonEmpty() && !this.hasDests(ctx);
  }
  isStalemate(ctx) {
    ctx = ctx || this.ctx();
    return !ctx.variantEnd && ctx.checkers.isEmpty() && !this.hasDests(ctx);
  }
  outcome(ctx) {
    const variantOutcome = this.variantOutcome(ctx);
    if (variantOutcome)
      return variantOutcome;
    ctx = ctx || this.ctx();
    if (this.isCheckmate(ctx))
      return { winner: opposite(this.turn) };
    else if (this.isInsufficientMaterial() || this.isStalemate(ctx))
      return { winner: void 0 };
    else
      return;
  }
  allDests(ctx) {
    ctx = ctx || this.ctx();
    const d = /* @__PURE__ */ new Map();
    if (ctx.variantEnd)
      return d;
    for (const square of this.board[this.turn]) {
      d.set(square, this.dests(square, ctx));
    }
    return d;
  }
  play(move2) {
    const turn = this.turn;
    const epSquare = this.epSquare;
    const castling = castlingSide(this, move2);
    this.epSquare = void 0;
    this.halfmoves += 1;
    if (turn === "black")
      this.fullmoves += 1;
    this.turn = opposite(turn);
    if (isDrop(move2)) {
      this.board.set(move2.to, { role: move2.role, color: turn });
      if (this.pockets)
        this.pockets[turn][move2.role]--;
      if (move2.role === "pawn")
        this.halfmoves = 0;
    } else {
      const piece = this.board.take(move2.from);
      if (!piece)
        return;
      let epCapture;
      if (piece.role === "pawn") {
        this.halfmoves = 0;
        if (move2.to === epSquare) {
          epCapture = this.board.take(move2.to + (turn === "white" ? -8 : 8));
        }
        const delta = move2.from - move2.to;
        if (Math.abs(delta) === 16 && 8 <= move2.from && move2.from <= 55) {
          this.epSquare = move2.from + move2.to >> 1;
        }
        if (move2.promotion) {
          piece.role = move2.promotion;
          piece.promoted = !!this.pockets;
        }
      } else if (piece.role === "rook") {
        this.castles.discardRook(move2.from);
      } else if (piece.role === "king") {
        if (castling) {
          const rookFrom = this.castles.rook[turn][castling];
          if (defined(rookFrom)) {
            const rook = this.board.take(rookFrom);
            this.board.set(kingCastlesTo(turn, castling), piece);
            if (rook)
              this.board.set(rookCastlesTo(turn, castling), rook);
          }
        }
        this.castles.discardColor(turn);
      }
      if (!castling) {
        const capture = this.board.set(move2.to, piece) || epCapture;
        if (capture)
          this.playCaptureAt(move2.to, capture);
      }
    }
    if (this.remainingChecks) {
      if (this.isCheck())
        this.remainingChecks[turn] = Math.max(this.remainingChecks[turn] - 1, 0);
    }
  }
};
var Chess = class extends Position {
  constructor() {
    super("chess");
  }
  static default() {
    const pos = new this();
    pos.reset();
    return pos;
  }
  static fromSetup(setup2) {
    const pos = new this();
    pos.setupUnchecked(setup2);
    return pos.validate().map((_) => pos);
  }
  clone() {
    return super.clone();
  }
};
var validEpSquare = (pos, square) => {
  if (!defined(square))
    return;
  const epRank = pos.turn === "white" ? 5 : 2;
  const forward = pos.turn === "white" ? 8 : -8;
  if (squareRank(square) !== epRank)
    return;
  if (pos.board.occupied.has(square) || pos.board.occupied.has(square + forward))
    return;
  const pawn = square - forward;
  if (!pos.board.pawn.has(pawn) || !pos.board[opposite(pos.turn)].has(pawn))
    return;
  return square;
};
var legalEpSquare = (pos) => {
  if (!defined(pos.epSquare))
    return;
  const ctx = pos.ctx();
  const ourPawns = pos.board.pieces(pos.turn, "pawn");
  const candidates = ourPawns.intersect(pawnAttacks(opposite(pos.turn), pos.epSquare));
  for (const candidate of candidates) {
    if (pos.dests(candidate, ctx).has(pos.epSquare))
      return pos.epSquare;
  }
  return;
};
var canCaptureEp = (pos, pawnFrom, ctx) => {
  if (!defined(pos.epSquare))
    return false;
  if (!pawnAttacks(pos.turn, pawnFrom).has(pos.epSquare))
    return false;
  if (!defined(ctx.king))
    return true;
  const delta = pos.turn === "white" ? 8 : -8;
  const captured = pos.epSquare - delta;
  return pos.kingAttackers(ctx.king, opposite(pos.turn), pos.board.occupied.toggle(pawnFrom).toggle(captured).with(pos.epSquare)).without(captured).isEmpty();
};
var castlingDest = (pos, side, ctx) => {
  if (!defined(ctx.king) || ctx.checkers.nonEmpty())
    return SquareSet.empty();
  const rook = pos.castles.rook[pos.turn][side];
  if (!defined(rook))
    return SquareSet.empty();
  if (pos.castles.path[pos.turn][side].intersects(pos.board.occupied))
    return SquareSet.empty();
  const kingTo = kingCastlesTo(pos.turn, side);
  const kingPath = between(ctx.king, kingTo);
  const occ = pos.board.occupied.without(ctx.king);
  for (const sq of kingPath) {
    if (pos.kingAttackers(sq, opposite(pos.turn), occ).nonEmpty())
      return SquareSet.empty();
  }
  const rookTo = rookCastlesTo(pos.turn, side);
  const after = pos.board.occupied.toggle(ctx.king).toggle(rook).toggle(rookTo);
  if (pos.kingAttackers(kingTo, opposite(pos.turn), after).nonEmpty())
    return SquareSet.empty();
  return SquareSet.fromSquare(rook);
};
var pseudoDests = (pos, square, ctx) => {
  if (ctx.variantEnd)
    return SquareSet.empty();
  const piece = pos.board.get(square);
  if (!piece || piece.color !== pos.turn)
    return SquareSet.empty();
  let pseudo = attacks(piece, square, pos.board.occupied);
  if (piece.role === "pawn") {
    let captureTargets = pos.board[opposite(pos.turn)];
    if (defined(pos.epSquare))
      captureTargets = captureTargets.with(pos.epSquare);
    pseudo = pseudo.intersect(captureTargets);
    const delta = pos.turn === "white" ? 8 : -8;
    const step = square + delta;
    if (0 <= step && step < 64 && !pos.board.occupied.has(step)) {
      pseudo = pseudo.with(step);
      const canDoubleStep = pos.turn === "white" ? square < 16 : square >= 64 - 16;
      const doubleStep = step + delta;
      if (canDoubleStep && !pos.board.occupied.has(doubleStep)) {
        pseudo = pseudo.with(doubleStep);
      }
    }
    return pseudo;
  } else {
    pseudo = pseudo.diff(pos.board[pos.turn]);
  }
  if (square === ctx.king)
    return pseudo.union(castlingDest(pos, "a", ctx)).union(castlingDest(pos, "h", ctx));
  else
    return pseudo;
};
var castlingSide = (pos, move2) => {
  if (isDrop(move2))
    return;
  const delta = move2.to - move2.from;
  if (Math.abs(delta) !== 2 && !pos.board[pos.turn].has(move2.to))
    return;
  if (!pos.board.king.has(move2.from))
    return;
  return delta > 0 ? "h" : "a";
};
var normalizeMove = (pos, move2) => {
  const side = castlingSide(pos, move2);
  if (!side)
    return move2;
  const rookFrom = pos.castles.rook[pos.turn][side];
  return {
    from: move2.from,
    to: defined(rookFrom) ? rookFrom : move2.to
  };
};

// ../src/tactic-names.js
var REPORT_THEMES = {
  fork: ["Forks", "fork"],
  pin: ["Pins", "pin"],
  skewer: ["Skewers", "skewer"],
  discoveredAttack: ["Discovered attacks", "discovered"],
  doubleCheck: ["Double checks", "double-check"],
  capturingDefender: ["Removing the defender", "remove-defender"],
  deflection: ["Deflection", "deflection"],
  attraction: ["Decoys", "decoy"],
  intermezzo: ["In-between moves", "zwischenzug"],
  hangingPiece: ["Free pieces", "hanging"],
  trappedPiece: ["Trapped pieces", "trapped"],
  xRayAttack: ["X-ray attacks", "xray"],
  interference: ["Interference", "interference"],
  clearance: ["Clearance", "clearance"],
  attackingF2F7: ["Attacks on f2/f7", "f7"],
  backRankMate: ["Back-rank mates", "back-rank"],
  smotheredMate: ["Smothered mates", "smothered"],
  mateIn1: ["Mate in 1", null],
  mateIn2: ["Mate in 2", null],
  mateIn3: ["Mate in 3", null],
  promotion: ["Promotion", "promotion"],
  zugzwang: ["Zugzwang", "zugzwang"],
  endgame: ["Endgames", null],
  defensiveMove: ["Defending", null]
};

// node_modules/chessops/dist/setup.js
var MaterialSide = class _MaterialSide {
  constructor() {
  }
  static empty() {
    const m = new _MaterialSide();
    for (const role of ROLES)
      m[role] = 0;
    return m;
  }
  static fromBoard(board, color) {
    const m = new _MaterialSide();
    for (const role of ROLES)
      m[role] = board.pieces(color, role).size();
    return m;
  }
  clone() {
    const m = new _MaterialSide();
    for (const role of ROLES)
      m[role] = this[role];
    return m;
  }
  equals(other2) {
    return ROLES.every((role) => this[role] === other2[role]);
  }
  add(other2) {
    const m = new _MaterialSide();
    for (const role of ROLES)
      m[role] = this[role] + other2[role];
    return m;
  }
  subtract(other2) {
    const m = new _MaterialSide();
    for (const role of ROLES)
      m[role] = this[role] - other2[role];
    return m;
  }
  nonEmpty() {
    return ROLES.some((role) => this[role] > 0);
  }
  isEmpty() {
    return !this.nonEmpty();
  }
  hasPawns() {
    return this.pawn > 0;
  }
  hasNonPawns() {
    return this.knight > 0 || this.bishop > 0 || this.rook > 0 || this.queen > 0 || this.king > 0;
  }
  size() {
    return this.pawn + this.knight + this.bishop + this.rook + this.queen + this.king;
  }
};
var Material = class _Material {
  constructor(white, black) {
    this.white = white;
    this.black = black;
  }
  static empty() {
    return new _Material(MaterialSide.empty(), MaterialSide.empty());
  }
  static fromBoard(board) {
    return new _Material(MaterialSide.fromBoard(board, "white"), MaterialSide.fromBoard(board, "black"));
  }
  clone() {
    return new _Material(this.white.clone(), this.black.clone());
  }
  equals(other2) {
    return this.white.equals(other2.white) && this.black.equals(other2.black);
  }
  add(other2) {
    return new _Material(this.white.add(other2.white), this.black.add(other2.black));
  }
  subtract(other2) {
    return new _Material(this.white.subtract(other2.white), this.black.subtract(other2.black));
  }
  count(role) {
    return this.white[role] + this.black[role];
  }
  size() {
    return this.white.size() + this.black.size();
  }
  isEmpty() {
    return this.white.isEmpty() && this.black.isEmpty();
  }
  nonEmpty() {
    return !this.isEmpty();
  }
  hasPawns() {
    return this.white.hasPawns() || this.black.hasPawns();
  }
  hasNonPawns() {
    return this.white.hasNonPawns() || this.black.hasNonPawns();
  }
};
var RemainingChecks = class _RemainingChecks {
  constructor(white, black) {
    this.white = white;
    this.black = black;
  }
  static default() {
    return new _RemainingChecks(3, 3);
  }
  clone() {
    return new _RemainingChecks(this.white, this.black);
  }
  equals(other2) {
    return this.white === other2.white && this.black === other2.black;
  }
};

// node_modules/chessops/dist/fen.js
var INITIAL_BOARD_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR";
var INITIAL_EPD = INITIAL_BOARD_FEN + " w KQkq -";
var INITIAL_FEN = INITIAL_EPD + " 0 1";
var EMPTY_BOARD_FEN = "8/8/8/8/8/8/8/8";
var EMPTY_EPD = EMPTY_BOARD_FEN + " w - -";
var EMPTY_FEN = EMPTY_EPD + " 0 1";
var InvalidFen;
(function(InvalidFen2) {
  InvalidFen2["Fen"] = "ERR_FEN";
  InvalidFen2["Board"] = "ERR_BOARD";
  InvalidFen2["Pockets"] = "ERR_POCKETS";
  InvalidFen2["Turn"] = "ERR_TURN";
  InvalidFen2["Castling"] = "ERR_CASTLING";
  InvalidFen2["EpSquare"] = "ERR_EP_SQUARE";
  InvalidFen2["RemainingChecks"] = "ERR_REMAINING_CHECKS";
  InvalidFen2["Halfmoves"] = "ERR_HALFMOVES";
  InvalidFen2["Fullmoves"] = "ERR_FULLMOVES";
})(InvalidFen || (InvalidFen = {}));
var FenError = class extends Error {
};
var nthIndexOf = (haystack, needle, n) => {
  let index = haystack.indexOf(needle);
  while (n-- > 0) {
    if (index === -1)
      break;
    index = haystack.indexOf(needle, index + needle.length);
  }
  return index;
};
var parseSmallUint = (str2) => /^\d{1,4}$/.test(str2) ? parseInt(str2, 10) : void 0;
var charToPiece = (ch) => {
  const role = charToRole(ch);
  return role && { role, color: ch.toLowerCase() === ch ? "black" : "white" };
};
var parseBoardFen = (boardPart) => {
  const board = Board.empty();
  let rank = 7;
  let file = 0;
  for (let i = 0; i < boardPart.length; i++) {
    const c = boardPart[i];
    if (c === "/" && file === 8) {
      file = 0;
      rank--;
    } else {
      const step = parseInt(c, 10);
      if (step > 0)
        file += step;
      else {
        if (file >= 8 || rank < 0)
          return Result.err(new FenError(InvalidFen.Board));
        const square = file + rank * 8;
        const piece = charToPiece(c);
        if (!piece)
          return Result.err(new FenError(InvalidFen.Board));
        if (boardPart[i + 1] === "~") {
          piece.promoted = true;
          i++;
        }
        board.set(square, piece);
        file++;
      }
    }
  }
  if (rank !== 0 || file !== 8)
    return Result.err(new FenError(InvalidFen.Board));
  return Result.ok(board);
};
var parsePockets = (pocketPart) => {
  if (pocketPart.length > 64)
    return Result.err(new FenError(InvalidFen.Pockets));
  const pockets = Material.empty();
  for (const c of pocketPart) {
    const piece = charToPiece(c);
    if (!piece)
      return Result.err(new FenError(InvalidFen.Pockets));
    pockets[piece.color][piece.role]++;
  }
  return Result.ok(pockets);
};
var parseCastlingFen = (board, castlingPart) => {
  let castlingRights = SquareSet.empty();
  if (castlingPart === "-")
    return Result.ok(castlingRights);
  for (const c of castlingPart) {
    const lower = c.toLowerCase();
    const color = c === lower ? "black" : "white";
    const rank = color === "white" ? 0 : 7;
    if ("a" <= lower && lower <= "h") {
      castlingRights = castlingRights.with(squareFromCoords(lower.charCodeAt(0) - "a".charCodeAt(0), rank));
    } else if (lower === "k" || lower === "q") {
      const rooksAndKings = board[color].intersect(SquareSet.backrank(color)).intersect(board.rook.union(board.king));
      const candidate = lower === "k" ? rooksAndKings.last() : rooksAndKings.first();
      castlingRights = castlingRights.with(defined(candidate) && board.rook.has(candidate) ? candidate : squareFromCoords(lower === "k" ? 7 : 0, rank));
    } else
      return Result.err(new FenError(InvalidFen.Castling));
  }
  if (COLORS.some((color) => SquareSet.backrank(color).intersect(castlingRights).size() > 2)) {
    return Result.err(new FenError(InvalidFen.Castling));
  }
  return Result.ok(castlingRights);
};
var parseRemainingChecks = (part2) => {
  const parts2 = part2.split("+");
  if (parts2.length === 3 && parts2[0] === "") {
    const white = parseSmallUint(parts2[1]);
    const black = parseSmallUint(parts2[2]);
    if (!defined(white) || white > 3 || !defined(black) || black > 3) {
      return Result.err(new FenError(InvalidFen.RemainingChecks));
    }
    return Result.ok(new RemainingChecks(3 - white, 3 - black));
  } else if (parts2.length === 2) {
    const white = parseSmallUint(parts2[0]);
    const black = parseSmallUint(parts2[1]);
    if (!defined(white) || white > 3 || !defined(black) || black > 3) {
      return Result.err(new FenError(InvalidFen.RemainingChecks));
    }
    return Result.ok(new RemainingChecks(white, black));
  } else
    return Result.err(new FenError(InvalidFen.RemainingChecks));
};
var parseFen = (fen) => {
  const parts2 = fen.split(/[\s_]+/);
  const boardPart = parts2.shift();
  let board;
  let pockets = Result.ok(void 0);
  if (boardPart.endsWith("]")) {
    const pocketStart = boardPart.indexOf("[");
    if (pocketStart === -1)
      return Result.err(new FenError(InvalidFen.Fen));
    board = parseBoardFen(boardPart.slice(0, pocketStart));
    pockets = parsePockets(boardPart.slice(pocketStart + 1, -1));
  } else {
    const pocketStart = nthIndexOf(boardPart, "/", 7);
    if (pocketStart === -1)
      board = parseBoardFen(boardPart);
    else {
      board = parseBoardFen(boardPart.slice(0, pocketStart));
      pockets = parsePockets(boardPart.slice(pocketStart + 1));
    }
  }
  let turn;
  const turnPart = parts2.shift();
  if (!defined(turnPart) || turnPart === "w")
    turn = "white";
  else if (turnPart === "b")
    turn = "black";
  else
    return Result.err(new FenError(InvalidFen.Turn));
  return board.chain((board2) => {
    const castlingPart = parts2.shift();
    const castlingRights = defined(castlingPart) ? parseCastlingFen(board2, castlingPart) : Result.ok(SquareSet.empty());
    const epPart = parts2.shift();
    let epSquare;
    if (defined(epPart) && epPart !== "-") {
      epSquare = parseSquare(epPart);
      if (!defined(epSquare))
        return Result.err(new FenError(InvalidFen.EpSquare));
    }
    let halfmovePart = parts2.shift();
    let earlyRemainingChecks;
    if (defined(halfmovePart) && halfmovePart.includes("+")) {
      earlyRemainingChecks = parseRemainingChecks(halfmovePart);
      halfmovePart = parts2.shift();
    }
    const halfmoves = defined(halfmovePart) ? parseSmallUint(halfmovePart) : 0;
    if (!defined(halfmoves))
      return Result.err(new FenError(InvalidFen.Halfmoves));
    const fullmovesPart = parts2.shift();
    const fullmoves = defined(fullmovesPart) ? parseSmallUint(fullmovesPart) : 1;
    if (!defined(fullmoves))
      return Result.err(new FenError(InvalidFen.Fullmoves));
    const remainingChecksPart = parts2.shift();
    let remainingChecks = Result.ok(void 0);
    if (defined(remainingChecksPart)) {
      if (defined(earlyRemainingChecks))
        return Result.err(new FenError(InvalidFen.RemainingChecks));
      remainingChecks = parseRemainingChecks(remainingChecksPart);
    } else if (defined(earlyRemainingChecks)) {
      remainingChecks = earlyRemainingChecks;
    }
    if (parts2.length > 0)
      return Result.err(new FenError(InvalidFen.Fen));
    return pockets.chain((pockets2) => castlingRights.chain((castlingRights2) => remainingChecks.map((remainingChecks2) => {
      return {
        board: board2,
        pockets: pockets2,
        turn,
        castlingRights: castlingRights2,
        remainingChecks: remainingChecks2,
        epSquare,
        halfmoves,
        fullmoves: Math.max(1, fullmoves)
      };
    })));
  });
};
var makePiece = (piece) => {
  let r = roleToChar(piece.role);
  if (piece.color === "white")
    r = r.toUpperCase();
  if (piece.promoted)
    r += "~";
  return r;
};
var makeBoardFen = (board) => {
  let fen = "";
  let empty = 0;
  for (let rank = 7; rank >= 0; rank--) {
    for (let file = 0; file < 8; file++) {
      const square = file + rank * 8;
      const piece = board.get(square);
      if (!piece)
        empty++;
      else {
        if (empty > 0) {
          fen += empty;
          empty = 0;
        }
        fen += makePiece(piece);
      }
      if (file === 7) {
        if (empty > 0) {
          fen += empty;
          empty = 0;
        }
        if (rank !== 0)
          fen += "/";
      }
    }
  }
  return fen;
};
var makePocket = (material) => ROLES.map((role) => roleToChar(role).repeat(material[role])).join("");
var makePockets = (pocket) => makePocket(pocket.white).toUpperCase() + makePocket(pocket.black);
var makeCastlingFen = (board, castlingRights) => {
  let fen = "";
  for (const color of COLORS) {
    const backrank = SquareSet.backrank(color);
    let king = board.kingOf(color);
    if (defined(king) && !backrank.has(king))
      king = void 0;
    const candidates = board.pieces(color, "rook").intersect(backrank);
    for (const rook of castlingRights.intersect(backrank).reversed()) {
      if (rook === candidates.first() && defined(king) && rook < king) {
        fen += color === "white" ? "Q" : "q";
      } else if (rook === candidates.last() && defined(king) && king < rook) {
        fen += color === "white" ? "K" : "k";
      } else {
        const file = FILE_NAMES[squareFile(rook)];
        fen += color === "white" ? file.toUpperCase() : file;
      }
    }
  }
  return fen || "-";
};
var makeRemainingChecks = (checks) => `${checks.white}+${checks.black}`;
var makeFen = (setup2, opts) => [
  makeBoardFen(setup2.board) + (setup2.pockets ? `[${makePockets(setup2.pockets)}]` : ""),
  setup2.turn[0],
  makeCastlingFen(setup2.board, setup2.castlingRights),
  defined(setup2.epSquare) ? makeSquare(setup2.epSquare) : "-",
  ...setup2.remainingChecks ? [makeRemainingChecks(setup2.remainingChecks)] : [],
  ...(opts === null || opts === void 0 ? void 0 : opts.epd) ? [] : [Math.max(0, Math.min(setup2.halfmoves, 9999)), Math.max(1, Math.min(setup2.fullmoves, 9999))]
].join(" ");

// ../src/lost-games.js
var LOOK_AT = 30;
var REASONS = ["hanging", "tactic", "mate", "opening", "endgame", "time"];

// ../src/trial-notices.js
var DAY = 864e5;
var WEEK = 7 * DAY;
var SINCE = Date.parse("2026-12-27T00:00:00+05:30");
var FEW = { reviews: 3, puzzles: 5 };
var dayIn = (t, zone2) => new Intl.DateTimeFormat("en-CA", { timeZone: zone2, year: "numeric", month: "2-digit", day: "2-digit" }).format(t);
function fitting(w, t, zone2) {
  if (!w || w.pro_until !== w.ends_at) return null;
  if (t >= w.ends_at) return w.ends_at >= SINCE && t < w.ends_at + WEEK ? "trial-over" : null;
  const last = dayIn(w.ends_at, zone2);
  if (dayIn(t, zone2) === last) return "trial-today";
  if (dayIn(t + DAY, zone2) === last) return "trial-tomorrow";
  return t < w.started_at + DAY ? "trial-start" : null;
}
var ENDS = "Nothing is charged. After that you\u2019re on Free: your games and ratings stay, and playing bots and friends stays unlimited.";
function wordsOf(kind, did = {}, limits = {}) {
  if (kind === "trial-start") return ["Your first 7 days of Pro are free", "Two good things to try: play a game and review it to see your best moves and your mistakes, and solve as many puzzles as you like."];
  if (kind === "trial-tomorrow") return ["Your free Pro week ends tomorrow", ENDS];
  if (kind === "trial-today") return ["Your free Pro week ends today", ENDS];
  const r = did.reviews >= FEW.reviews, p = did.puzzles >= FEW.puzzles;
  return [
    r && p ? `You reviewed ${did.reviews} games and solved ${did.puzzles} puzzles in your free Pro week` : r ? `You reviewed ${did.reviews} games in your free Pro week` : p ? `You solved ${did.puzzles} puzzles in your free Pro week` : "Your free Pro week is over",
    `You\u2019re on Free now, and nothing was charged. Playing bots and friends stays unlimited, and you have ${limits.review} game reviews and ${limits.puzzle} rated puzzles a day.`
  ];
}
async function trialNotice(env, userId, t, zone2, limits) {
  const w = await env.DB.prepare(`SELECT t.started_at, t.ends_at, p.pro_until,
      (SELECT group_concat(kind || CASE WHEN seen_at IS NULL THEN '' ELSE ' seen' END) FROM notices WHERE user_id = ?1 AND (kind LIKE 'trial-%' OR kind = 'pro-free')) AS had
    FROM pro_trials t JOIN pro_plans p ON p.user_id = t.user_id WHERE t.user_id = ?1`).bind(userId).first();
  if (!w) return;
  const kind = fitting(w, t, zone2), all = w.had ? w.had.split(",") : [], had = all.filter((k) => k.startsWith("trial-"));
  if (had.some((k) => !k.endsWith(" seen") && k !== kind)) await env.DB.prepare("UPDATE notices SET seen_at = ?1 WHERE user_id = ?2 AND kind LIKE 'trial-%' AND kind != ?3 AND seen_at IS NULL").bind(t, userId, kind || "").run();
  if (!kind || had.some((k) => k.startsWith(kind))) return;
  if (kind === "trial-start" && all.length > had.length) return;
  if (kind === "trial-today" && had.includes("trial-tomorrow seen")) return;
  const did = kind === "trial-over" ? await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM reviewed_games WHERE user_id = ?1 AND reviewed_at >= ?2 AND reviewed_at < ?3) AS reviews,
      (SELECT COUNT(DISTINCT puzzle_id) FROM puzzle_attempts WHERE user_id = ?1 AND ok = 1 AND created_at >= ?2 AND created_at < ?3) AS puzzles`).bind(userId, w.started_at, w.ends_at).first() : {};
  const [title, body] = wordsOf(kind, did, limits);
  await env.DB.prepare("INSERT INTO notices (user_id, kind, title, body, created_at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE NOT EXISTS (SELECT 1 FROM notices WHERE user_id = ?1 AND kind = ?2)").bind(userId, kind, title, body, t).run();
}

// ../src/free-pro.js
var FREE_NOTICE = [
  "Pro is free for everyone for now",
  "No daily limits, and every lesson is open. Later on, Pro will cost money, but nothing is charged unless you choose to buy it. Your games and ratings always stay."
];
async function proClock(env, free, t) {
  if (free) {
    await env.DB.prepare("INSERT OR IGNORE INTO pro_free (id, since) VALUES (1, ?1)").bind(t).run();
    return (await env.DB.prepare("SELECT since FROM pro_free WHERE id = 1").first()).since;
  }
  if (!await env.DB.prepare("SELECT since FROM pro_free WHERE id = 1").first()) return null;
  const since = "(SELECT since FROM pro_free WHERE id = 1)", move2 = (table, cols) => env.DB.prepare(`UPDATE ${table} SET ${cols.map((c) => `${c} = ${c} + ?1 - ${since}`).join(", ")} WHERE ${cols[0]} > ${since}`).bind(t);
  await env.DB.batch([
    move2("pro_plans", ["pro_until"]),
    move2("pro_trials", ["ends_at", "started_at"]),
    move2("pro_payments", ["until_at"]),
    env.DB.prepare("UPDATE notices SET seen_at = ?1 WHERE kind = 'pro-free' AND seen_at IS NULL AND EXISTS (SELECT 1 FROM pro_free)").bind(t),
    // not true any more
    env.DB.prepare("DELETE FROM pro_free")
  ]);
  return null;
}
async function freeNotice(env, userId, t) {
  const r = await env.DB.prepare("SELECT SUM(kind = 'pro-free') AS told, SUM(kind != 'pro-free' AND seen_at IS NULL) AS old FROM notices WHERE user_id = ?1 AND (kind = 'pro-free' OR kind LIKE 'trial-%')").bind(userId).first();
  if (r.old) await env.DB.prepare("UPDATE notices SET seen_at = ?1 WHERE user_id = ?2 AND kind LIKE 'trial-%' AND seen_at IS NULL").bind(t, userId).run();
  if (r.told) return;
  await env.DB.prepare("INSERT INTO notices (user_id, kind, title, body, created_at) SELECT ?1, 'pro-free', ?2, ?3, ?4 WHERE NOT EXISTS (SELECT 1 FROM notices WHERE user_id = ?1 AND kind = 'pro-free')").bind(userId, FREE_NOTICE[0], FREE_NOTICE[1], t).run();
}

// ../src/spark.js
var AFTER_GAMES = 3;
var FILE_GAMES = 2e4;
var sparkAsks = (env) => env.SPARK_ASK === "on";
var ready = false;
async function ensureSpark(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS spark_choice (user_id INTEGER PRIMARY KEY, yes INTEGER NOT NULL, t INTEGER NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS spark_games (id TEXT PRIMARY KEY, moves TEXT NOT NULL, result TEXT NOT NULL, player TEXT NOT NULL) WITHOUT ROWID")
  ]);
  ready = true;
}
async function sparkChoice(env, userId) {
  await ensureSpark(env);
  const r = await env.DB.prepare("SELECT yes FROM spark_choice WHERE user_id = ?").bind(userId).first();
  return { on: r ? !!r.yes : null, asks: sparkAsks(env) };
}
async function setSparkChoice(env, userId, on, t) {
  await ensureSpark(env);
  const keep = env.DB.prepare("INSERT INTO spark_choice (user_id, yes, t) VALUES (?1, ?2, ?3) ON CONFLICT(user_id) DO UPDATE SET yes = excluded.yes, t = excluded.t WHERE yes != excluded.yes").bind(userId, on ? 1 : 0, t);
  await env.DB.batch(on ? [keep] : [keep, withoutSpark(env, userId)]);
}
var withoutSpark = (env, userId) => env.DB.prepare("DELETE FROM spark_games WHERE moves IN (SELECT moves FROM games WHERE user_id = ?)").bind(userId);
async function sparkQuestion(env, userId) {
  if (!sparkAsks(env)) return null;
  await ensureSpark(env);
  const r = await env.DB.prepare(`SELECT EXISTS (SELECT 1 FROM spark_choice WHERE user_id = ?1) AS answered, (SELECT COUNT(*) FROM (SELECT 1 FROM games WHERE user_id = ?1 LIMIT ${AFTER_GAMES})) AS games`).bind(userId).first();
  return r.answered || r.games < AFTER_GAMES ? null : { kind: "spark" };
}
async function sparkGame(env, userId, g, began) {
  if (!sparkAsks(env) || began === null) return;
  await ensureSpark(env);
  const result = g.result === "draw" ? "1/2-1/2" : g.result === "win" === (g.player_color === "white") ? "1-0" : "0-1";
  await env.DB.prepare("INSERT INTO spark_games (id, moves, result, player) SELECT lower(hex(randomblob(16))), ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM spark_choice WHERE user_id = ?4 AND yes = 1 AND t <= ?5)").bind(g.moves.join(" "), result, g.player_color, userId, began).run();
}
async function sparkCount(env) {
  await ensureSpark(env);
  return env.DB.prepare("SELECT (SELECT COUNT(*) FROM spark_games) AS games, (SELECT COUNT(*) FROM spark_choice WHERE yes = 1) AS players").first();
}
async function sparkFile(env) {
  await ensureSpark(env);
  const { results } = await env.DB.prepare(`SELECT moves, result, player FROM spark_games ORDER BY random() LIMIT ${FILE_GAMES}`).all();
  return results.map((g) => JSON.stringify(g) + "\n").join("");
}

// node_modules/chessops/dist/san.js
var makeSanWithoutSuffix = (pos, move2) => {
  let san = "";
  if (isDrop(move2)) {
    if (move2.role !== "pawn")
      san = roleToChar(move2.role).toUpperCase();
    san += "@" + makeSquare(move2.to);
  } else {
    const role = pos.board.getRole(move2.from);
    if (!role)
      return "--";
    if (role === "king" && (pos.board[pos.turn].has(move2.to) || Math.abs(move2.to - move2.from) === 2)) {
      san = move2.to > move2.from ? "O-O" : "O-O-O";
    } else {
      const capture = pos.board.occupied.has(move2.to) || role === "pawn" && squareFile(move2.from) !== squareFile(move2.to);
      if (role !== "pawn") {
        san = roleToChar(role).toUpperCase();
        let others;
        if (role === "king")
          others = kingAttacks(move2.to).intersect(pos.board.king);
        else if (role === "queen")
          others = queenAttacks(move2.to, pos.board.occupied).intersect(pos.board.queen);
        else if (role === "rook")
          others = rookAttacks(move2.to, pos.board.occupied).intersect(pos.board.rook);
        else if (role === "bishop")
          others = bishopAttacks(move2.to, pos.board.occupied).intersect(pos.board.bishop);
        else
          others = knightAttacks(move2.to).intersect(pos.board.knight);
        others = others.intersect(pos.board[pos.turn]).without(move2.from);
        if (others.nonEmpty()) {
          const ctx = pos.ctx();
          for (const from of others) {
            if (!pos.dests(from, ctx).has(move2.to))
              others = others.without(from);
          }
          if (others.nonEmpty()) {
            let row2 = false;
            let column = others.intersects(SquareSet.fromRank(squareRank(move2.from)));
            if (others.intersects(SquareSet.fromFile(squareFile(move2.from))))
              row2 = true;
            else
              column = true;
            if (column)
              san += FILE_NAMES[squareFile(move2.from)];
            if (row2)
              san += RANK_NAMES[squareRank(move2.from)];
          }
        }
      } else if (capture)
        san = FILE_NAMES[squareFile(move2.from)];
      if (capture)
        san += "x";
      san += makeSquare(move2.to);
      if (move2.promotion)
        san += "=" + roleToChar(move2.promotion).toUpperCase();
    }
  }
  return san;
};
var makeSanAndPlay = (pos, move2) => {
  var _a;
  const san = makeSanWithoutSuffix(pos, move2);
  pos.play(move2);
  if ((_a = pos.outcome()) === null || _a === void 0 ? void 0 : _a.winner)
    return san + "#";
  if (pos.isCheck())
    return san + "+";
  return san;
};
var makeSan = (pos, move2) => makeSanAndPlay(pos.clone(), move2);
var parseSan = (pos, san) => {
  const ctx = pos.ctx();
  const match = san.match(/^([NBRQK])?([a-h])?([1-8])?[-x]?([a-h][1-8])(?:=?([nbrqkNBRQK]))?[+#]?$/);
  if (!match) {
    let castlingSide2;
    if (san === "O-O" || san === "O-O+" || san === "O-O#")
      castlingSide2 = "h";
    else if (san === "O-O-O" || san === "O-O-O+" || san === "O-O-O#")
      castlingSide2 = "a";
    if (castlingSide2) {
      const rook = pos.castles.rook[pos.turn][castlingSide2];
      if (!defined(ctx.king) || !defined(rook) || !pos.dests(ctx.king, ctx).has(rook))
        return;
      return {
        from: ctx.king,
        to: rook
      };
    }
    const match2 = san.match(/^([pnbrqkPNBRQK])?@([a-h][1-8])[+#]?$/);
    if (!match2)
      return;
    const move2 = {
      role: match2[1] ? charToRole(match2[1]) : "pawn",
      to: parseSquare(match2[2])
    };
    return pos.isLegal(move2, ctx) ? move2 : void 0;
  }
  const role = match[1] ? charToRole(match[1]) : "pawn";
  const to = parseSquare(match[4]);
  const promotion = match[5] ? charToRole(match[5]) : void 0;
  if (!!promotion !== (role === "pawn" && SquareSet.backranks().has(to)))
    return;
  if (promotion === "king" && pos.rules !== "antichess")
    return;
  let candidates = pos.board.pieces(pos.turn, role);
  if (role === "pawn" && !match[2])
    candidates = candidates.intersect(SquareSet.fromFile(squareFile(to)));
  else if (match[2])
    candidates = candidates.intersect(SquareSet.fromFile(match[2].charCodeAt(0) - "a".charCodeAt(0)));
  if (match[3])
    candidates = candidates.intersect(SquareSet.fromRank(match[3].charCodeAt(0) - "1".charCodeAt(0)));
  const pawnAdvance = role === "pawn" ? SquareSet.fromFile(squareFile(to)) : SquareSet.empty();
  candidates = candidates.intersect(pawnAdvance.union(attacks({ color: opposite(pos.turn), role }, to, pos.board.occupied)));
  let from;
  for (const candidate of candidates) {
    if (pos.dests(candidate, ctx).has(to)) {
      if (defined(from))
        return;
      from = candidate;
    }
  }
  if (!defined(from))
    return;
  return {
    from,
    to,
    promotion
  };
};

// node_modules/chessops/dist/variant.js
var Crazyhouse = class extends Position {
  constructor() {
    super("crazyhouse");
  }
  reset() {
    super.reset();
    this.pockets = Material.empty();
  }
  setupUnchecked(setup2) {
    super.setupUnchecked(setup2);
    this.board.promoted = setup2.board.promoted.intersect(setup2.board.occupied).diff(setup2.board.king).diff(setup2.board.pawn);
    this.pockets = setup2.pockets ? setup2.pockets.clone() : Material.empty();
  }
  static default() {
    const pos = new this();
    pos.reset();
    return pos;
  }
  static fromSetup(setup2) {
    const pos = new this();
    pos.setupUnchecked(setup2);
    return pos.validate().map((_) => pos);
  }
  clone() {
    return super.clone();
  }
  validate() {
    return super.validate().chain((_) => {
      var _a, _b;
      if ((_a = this.pockets) === null || _a === void 0 ? void 0 : _a.count("king")) {
        return Result.err(new PositionError(IllegalSetup.Kings));
      }
      if ((((_b = this.pockets) === null || _b === void 0 ? void 0 : _b.size()) || 0) + this.board.occupied.size() > 64) {
        return Result.err(new PositionError(IllegalSetup.Variant));
      }
      return Result.ok(void 0);
    });
  }
  hasInsufficientMaterial(color) {
    if (!this.pockets)
      return super.hasInsufficientMaterial(color);
    return this.board.occupied.size() + this.pockets.size() <= 3 && this.board.pawn.isEmpty() && this.board.promoted.isEmpty() && this.board.rooksAndQueens().isEmpty() && this.pockets.count("pawn") <= 0 && this.pockets.count("rook") <= 0 && this.pockets.count("queen") <= 0;
  }
  dropDests(ctx) {
    var _a, _b;
    const mask = this.board.occupied.complement().intersect(((_a = this.pockets) === null || _a === void 0 ? void 0 : _a[this.turn].hasNonPawns()) ? SquareSet.full() : ((_b = this.pockets) === null || _b === void 0 ? void 0 : _b[this.turn].hasPawns()) ? SquareSet.backranks().complement() : SquareSet.empty());
    ctx = ctx || this.ctx();
    if (defined(ctx.king) && ctx.checkers.nonEmpty()) {
      const checker = ctx.checkers.singleSquare();
      if (!defined(checker))
        return SquareSet.empty();
      return mask.intersect(between(checker, ctx.king));
    } else
      return mask;
  }
};
var Atomic = class extends Position {
  constructor() {
    super("atomic");
  }
  static default() {
    const pos = new this();
    pos.reset();
    return pos;
  }
  static fromSetup(setup2) {
    const pos = new this();
    pos.setupUnchecked(setup2);
    return pos.validate().map((_) => pos);
  }
  clone() {
    return super.clone();
  }
  validate() {
    if (this.board.occupied.isEmpty())
      return Result.err(new PositionError(IllegalSetup.Empty));
    if (this.board.king.size() > 2)
      return Result.err(new PositionError(IllegalSetup.Kings));
    const otherKing = this.board.kingOf(opposite(this.turn));
    if (!defined(otherKing))
      return Result.err(new PositionError(IllegalSetup.Kings));
    if (this.kingAttackers(otherKing, this.turn, this.board.occupied).nonEmpty()) {
      return Result.err(new PositionError(IllegalSetup.OppositeCheck));
    }
    if (SquareSet.backranks().intersects(this.board.pawn)) {
      return Result.err(new PositionError(IllegalSetup.PawnsOnBackrank));
    }
    return Result.ok(void 0);
  }
  kingAttackers(square, attacker, occupied) {
    const attackerKings = this.board.pieces(attacker, "king");
    if (attackerKings.isEmpty() || kingAttacks(square).intersects(attackerKings)) {
      return SquareSet.empty();
    }
    return super.kingAttackers(square, attacker, occupied);
  }
  playCaptureAt(square, captured) {
    super.playCaptureAt(square, captured);
    this.board.take(square);
    for (const explode of kingAttacks(square).intersect(this.board.occupied).diff(this.board.pawn)) {
      const piece = this.board.take(explode);
      if ((piece === null || piece === void 0 ? void 0 : piece.role) === "rook")
        this.castles.discardRook(explode);
      if ((piece === null || piece === void 0 ? void 0 : piece.role) === "king")
        this.castles.discardColor(piece.color);
    }
  }
  hasInsufficientMaterial(color) {
    if (this.board.pieces(opposite(color), "king").isEmpty())
      return false;
    if (this.board[color].diff(this.board.king).isEmpty())
      return true;
    if (this.board[opposite(color)].diff(this.board.king).nonEmpty()) {
      if (this.board.occupied.equals(this.board.bishop.union(this.board.king))) {
        if (!this.board.bishop.intersect(this.board.white).intersects(SquareSet.darkSquares())) {
          return !this.board.bishop.intersect(this.board.black).intersects(SquareSet.lightSquares());
        }
        if (!this.board.bishop.intersect(this.board.white).intersects(SquareSet.lightSquares())) {
          return !this.board.bishop.intersect(this.board.black).intersects(SquareSet.darkSquares());
        }
      }
      return false;
    }
    if (this.board.queen.nonEmpty() || this.board.pawn.nonEmpty())
      return false;
    if (this.board.knight.union(this.board.bishop).union(this.board.rook).size() === 1)
      return true;
    if (this.board.occupied.equals(this.board.knight.union(this.board.king))) {
      return this.board.knight.size() <= 2;
    }
    return false;
  }
  dests(square, ctx) {
    ctx = ctx || this.ctx();
    let dests = SquareSet.empty();
    for (const to of pseudoDests(this, square, ctx)) {
      const after = this.clone();
      after.play({ from: square, to });
      const ourKing = after.board.kingOf(this.turn);
      if (defined(ourKing) && (!defined(after.board.kingOf(after.turn)) || after.kingAttackers(ourKing, after.turn, after.board.occupied).isEmpty())) {
        dests = dests.with(to);
      }
    }
    return dests;
  }
  isVariantEnd() {
    return !!this.variantOutcome();
  }
  variantOutcome(_ctx) {
    for (const color of COLORS) {
      if (this.board.pieces(color, "king").isEmpty())
        return { winner: opposite(color) };
    }
    return;
  }
};
var Antichess = class extends Position {
  constructor() {
    super("antichess");
  }
  reset() {
    super.reset();
    this.castles = Castles.empty();
  }
  setupUnchecked(setup2) {
    super.setupUnchecked(setup2);
    this.castles = Castles.empty();
  }
  static default() {
    const pos = new this();
    pos.reset();
    return pos;
  }
  static fromSetup(setup2) {
    const pos = new this();
    pos.setupUnchecked(setup2);
    return pos.validate().map((_) => pos);
  }
  clone() {
    return super.clone();
  }
  validate() {
    if (this.board.occupied.isEmpty())
      return Result.err(new PositionError(IllegalSetup.Empty));
    if (this.board[opposite(this.turn)].isEmpty())
      return Result.err(new PositionError(IllegalSetup.Variant));
    if (SquareSet.backranks().intersects(this.board.pawn)) {
      return Result.err(new PositionError(IllegalSetup.PawnsOnBackrank));
    }
    return Result.ok(void 0);
  }
  kingAttackers(_square, _attacker, _occupied) {
    return SquareSet.empty();
  }
  ctx() {
    const ctx = super.ctx();
    if (defined(this.epSquare) && pawnAttacks(opposite(this.turn), this.epSquare).intersects(this.board.pieces(this.turn, "pawn"))) {
      ctx.mustCapture = true;
      return ctx;
    }
    const enemy = this.board[opposite(this.turn)];
    for (const from of this.board[this.turn]) {
      if (pseudoDests(this, from, ctx).intersects(enemy)) {
        ctx.mustCapture = true;
        return ctx;
      }
    }
    return ctx;
  }
  dests(square, ctx) {
    ctx = ctx || this.ctx();
    const dests = pseudoDests(this, square, ctx);
    const enemy = this.board[opposite(this.turn)];
    return dests.intersect(ctx.mustCapture ? defined(this.epSquare) && this.board.getRole(square) === "pawn" ? enemy.with(this.epSquare) : enemy : SquareSet.full());
  }
  hasInsufficientMaterial(color) {
    if (this.board[color].isEmpty())
      return false;
    if (this.board[opposite(color)].isEmpty())
      return true;
    if (this.board.occupied.equals(this.board.bishop)) {
      const weSomeOnLight = this.board[color].intersects(SquareSet.lightSquares());
      const weSomeOnDark = this.board[color].intersects(SquareSet.darkSquares());
      const theyAllOnDark = this.board[opposite(color)].isDisjoint(SquareSet.lightSquares());
      const theyAllOnLight = this.board[opposite(color)].isDisjoint(SquareSet.darkSquares());
      return weSomeOnLight && theyAllOnDark || weSomeOnDark && theyAllOnLight;
    }
    if (this.board.occupied.equals(this.board.knight) && this.board.occupied.size() === 2) {
      return this.board.white.intersects(SquareSet.lightSquares()) !== this.board.black.intersects(SquareSet.darkSquares()) !== (this.turn === color);
    }
    return false;
  }
  isVariantEnd() {
    return this.board[this.turn].isEmpty();
  }
  variantOutcome(ctx) {
    ctx = ctx || this.ctx();
    if (ctx.variantEnd || this.isStalemate(ctx)) {
      return { winner: this.turn };
    }
    return;
  }
};
var KingOfTheHill = class extends Position {
  constructor() {
    super("kingofthehill");
  }
  static default() {
    const pos = new this();
    pos.reset();
    return pos;
  }
  static fromSetup(setup2) {
    const pos = new this();
    pos.setupUnchecked(setup2);
    return pos.validate().map((_) => pos);
  }
  clone() {
    return super.clone();
  }
  hasInsufficientMaterial(_color) {
    return false;
  }
  isVariantEnd() {
    return this.board.king.intersects(SquareSet.center());
  }
  variantOutcome(_ctx) {
    for (const color of COLORS) {
      if (this.board.pieces(color, "king").intersects(SquareSet.center()))
        return { winner: color };
    }
    return;
  }
};
var ThreeCheck = class extends Position {
  constructor() {
    super("3check");
  }
  reset() {
    super.reset();
    this.remainingChecks = RemainingChecks.default();
  }
  setupUnchecked(setup2) {
    var _a;
    super.setupUnchecked(setup2);
    this.remainingChecks = ((_a = setup2.remainingChecks) === null || _a === void 0 ? void 0 : _a.clone()) || RemainingChecks.default();
  }
  static default() {
    const pos = new this();
    pos.reset();
    return pos;
  }
  static fromSetup(setup2) {
    const pos = new this();
    pos.setupUnchecked(setup2);
    return pos.validate().map((_) => pos);
  }
  clone() {
    return super.clone();
  }
  hasInsufficientMaterial(color) {
    return this.board.pieces(color, "king").equals(this.board[color]);
  }
  isVariantEnd() {
    return !!this.remainingChecks && (this.remainingChecks.white <= 0 || this.remainingChecks.black <= 0);
  }
  variantOutcome(_ctx) {
    if (this.remainingChecks) {
      for (const color of COLORS) {
        if (this.remainingChecks[color] <= 0)
          return { winner: color };
      }
    }
    return;
  }
};
var racingKingsBoard = () => {
  const board = Board.empty();
  board.occupied = new SquareSet(65535, 0);
  board.promoted = SquareSet.empty();
  board.white = new SquareSet(61680, 0);
  board.black = new SquareSet(3855, 0);
  board.pawn = SquareSet.empty();
  board.knight = new SquareSet(6168, 0);
  board.bishop = new SquareSet(9252, 0);
  board.rook = new SquareSet(16962, 0);
  board.queen = new SquareSet(129, 0);
  board.king = new SquareSet(33024, 0);
  return board;
};
var RacingKings = class extends Position {
  constructor() {
    super("racingkings");
  }
  reset() {
    this.board = racingKingsBoard();
    this.pockets = void 0;
    this.turn = "white";
    this.castles = Castles.empty();
    this.epSquare = void 0;
    this.remainingChecks = void 0;
    this.halfmoves = 0;
    this.fullmoves = 1;
  }
  setupUnchecked(setup2) {
    super.setupUnchecked(setup2);
    this.castles = Castles.empty();
  }
  static default() {
    const pos = new this();
    pos.reset();
    return pos;
  }
  static fromSetup(setup2) {
    const pos = new this();
    pos.setupUnchecked(setup2);
    return pos.validate().map((_) => pos);
  }
  clone() {
    return super.clone();
  }
  validate() {
    if (this.isCheck() || this.board.pawn.nonEmpty())
      return Result.err(new PositionError(IllegalSetup.Variant));
    return super.validate();
  }
  dests(square, ctx) {
    ctx = ctx || this.ctx();
    let dests = SquareSet.empty();
    for (const to of super.dests(square, ctx)) {
      const move2 = { from: square, to };
      const after = this.clone();
      after.play(move2);
      if (!after.isCheck())
        dests = dests.with(to);
    }
    return dests;
  }
  hasInsufficientMaterial(_color) {
    return false;
  }
  isVariantEnd() {
    const goal = SquareSet.fromRank(7);
    const inGoal = this.board.king.intersect(goal);
    if (inGoal.isEmpty())
      return false;
    if (this.turn === "white" || inGoal.intersects(this.board.black))
      return true;
    const blackKing = this.board.kingOf("black");
    if (defined(blackKing)) {
      const occ = this.board.occupied.without(blackKing);
      for (const target of kingAttacks(blackKing).intersect(goal).diff(this.board.black)) {
        if (this.kingAttackers(target, "white", occ).isEmpty())
          return false;
      }
    }
    return true;
  }
  variantOutcome(ctx) {
    if (ctx ? !ctx.variantEnd : !this.isVariantEnd())
      return;
    const goal = SquareSet.fromRank(7);
    const blackInGoal = this.board.pieces("black", "king").intersects(goal);
    const whiteInGoal = this.board.pieces("white", "king").intersects(goal);
    if (blackInGoal && !whiteInGoal)
      return { winner: "black" };
    if (whiteInGoal && !blackInGoal)
      return { winner: "white" };
    return { winner: void 0 };
  }
};
var hordeBoard = () => {
  const board = Board.empty();
  board.occupied = new SquareSet(4294967295, 4294901862);
  board.promoted = SquareSet.empty();
  board.white = new SquareSet(4294967295, 102);
  board.black = new SquareSet(0, 4294901760);
  board.pawn = new SquareSet(4294967295, 16711782);
  board.knight = new SquareSet(0, 1107296256);
  board.bishop = new SquareSet(0, 603979776);
  board.rook = new SquareSet(0, 2164260864);
  board.queen = new SquareSet(0, 134217728);
  board.king = new SquareSet(0, 268435456);
  return board;
};
var Horde = class extends Position {
  constructor() {
    super("horde");
  }
  reset() {
    this.board = hordeBoard();
    this.pockets = void 0;
    this.turn = "white";
    this.castles = Castles.default();
    this.castles.discardColor("white");
    this.epSquare = void 0;
    this.remainingChecks = void 0;
    this.halfmoves = 0;
    this.fullmoves = 1;
  }
  static default() {
    const pos = new this();
    pos.reset();
    return pos;
  }
  static fromSetup(setup2) {
    const pos = new this();
    pos.setupUnchecked(setup2);
    return pos.validate().map((_) => pos);
  }
  clone() {
    return super.clone();
  }
  validate() {
    if (this.board.occupied.isEmpty())
      return Result.err(new PositionError(IllegalSetup.Empty));
    if (this.board.king.size() !== 1)
      return Result.err(new PositionError(IllegalSetup.Kings));
    const otherKing = this.board.kingOf(opposite(this.turn));
    if (defined(otherKing) && this.kingAttackers(otherKing, this.turn, this.board.occupied).nonEmpty()) {
      return Result.err(new PositionError(IllegalSetup.OppositeCheck));
    }
    for (const color of COLORS) {
      const backranks = this.board.pieces(color, "king").isEmpty() ? SquareSet.backrank(opposite(color)) : SquareSet.backranks();
      if (this.board.pieces(color, "pawn").intersects(backranks)) {
        return Result.err(new PositionError(IllegalSetup.PawnsOnBackrank));
      }
    }
    return Result.ok(void 0);
  }
  hasInsufficientMaterial(color) {
    if (this.board.pieces(color, "king").nonEmpty())
      return false;
    const oppositeSquareColor = (squareColor) => squareColor === "light" ? "dark" : "light";
    const coloredSquares = (squareColor) => squareColor === "light" ? SquareSet.lightSquares() : SquareSet.darkSquares();
    const hasBishopPair = (side) => {
      const bishops = this.board.pieces(side, "bishop");
      return bishops.intersects(SquareSet.darkSquares()) && bishops.intersects(SquareSet.lightSquares());
    };
    const horde = MaterialSide.fromBoard(this.board, color);
    const hordeBishops = (squareColor) => coloredSquares(squareColor).intersect(this.board.pieces(color, "bishop")).size();
    const hordeBishopColor = hordeBishops("light") >= 1 ? "light" : "dark";
    const hordeNum = horde.pawn + horde.knight + horde.rook + horde.queen + Math.min(hordeBishops("dark"), 2) + Math.min(hordeBishops("light"), 2);
    const pieces = MaterialSide.fromBoard(this.board, opposite(color));
    const piecesBishops = (squareColor) => coloredSquares(squareColor).intersect(this.board.pieces(opposite(color), "bishop")).size();
    const piecesNum = pieces.size();
    const piecesOfRoleNot = (piece) => piecesNum - piece;
    if (hordeNum === 0)
      return true;
    if (hordeNum >= 4) {
      return false;
    }
    if ((horde.pawn >= 1 || horde.queen >= 1) && hordeNum >= 2) {
      return false;
    }
    if (horde.rook >= 1 && hordeNum >= 2) {
      if (!(hordeNum === 2 && horde.rook === 1 && horde.bishop === 1 && piecesOfRoleNot(piecesBishops(hordeBishopColor)) === 1)) {
        return false;
      }
    }
    if (hordeNum === 1) {
      if (piecesNum === 1) {
        return true;
      } else if (horde.queen === 1) {
        return !(pieces.pawn >= 1 || pieces.rook >= 1 || piecesBishops("light") >= 2 || piecesBishops("dark") >= 2);
      } else if (horde.pawn === 1) {
        const pawnSquare = this.board.pieces(color, "pawn").last();
        const promoteToQueen = this.clone();
        promoteToQueen.board.set(pawnSquare, { color, role: "queen" });
        const promoteToKnight = this.clone();
        promoteToKnight.board.set(pawnSquare, { color, role: "knight" });
        return promoteToQueen.hasInsufficientMaterial(color) && promoteToKnight.hasInsufficientMaterial(color);
      } else if (horde.rook === 1) {
        return !(pieces.pawn >= 2 || pieces.rook >= 1 && pieces.pawn >= 1 || pieces.rook >= 1 && pieces.knight >= 1 || pieces.pawn >= 1 && pieces.knight >= 1);
      } else if (horde.bishop === 1) {
        return !// The king can be mated on A1 if there is a pawn/opposite-color-bishop
        // on A2 and an opposite-color-bishop on B1.
        // If black has two or more pawns, white gets the benefit of the doubt;
        // there is an outside chance that white promotes its pawns to
        // opposite-color-bishops and selfmates theirself.
        // Every other case that the king is mated by the bishop requires that
        // black has two pawns or two opposite-color-bishop or a pawn and an
        // opposite-color-bishop.
        // For example a king on A3 can be mated if there is
        // a pawn/opposite-color-bishop on A4, a pawn/opposite-color-bishop on
        // B3, a pawn/bishop/rook/queen on A2 and any other piece on B2.
        (piecesBishops(oppositeSquareColor(hordeBishopColor)) >= 2 || piecesBishops(oppositeSquareColor(hordeBishopColor)) >= 1 && pieces.pawn >= 1 || pieces.pawn >= 2);
      } else if (horde.knight === 1) {
        return !// The king on A1 can be smother mated by a knight on C2 if there is
        // a pawn/knight/bishop on B2, a knight/rook on B1 and any other piece
        // on A2.
        // Moreover, when black has four or more pieces and two of them are
        // pawns, black can promote their pawns and selfmate theirself.
        (piecesNum >= 4 && (pieces.knight >= 2 || pieces.pawn >= 2 || pieces.rook >= 1 && pieces.knight >= 1 || pieces.rook >= 1 && pieces.bishop >= 1 || pieces.knight >= 1 && pieces.bishop >= 1 || pieces.rook >= 1 && pieces.pawn >= 1 || pieces.knight >= 1 && pieces.pawn >= 1 || pieces.bishop >= 1 && pieces.pawn >= 1 || hasBishopPair(opposite(color)) && pieces.pawn >= 1) && (piecesBishops("dark") < 2 || piecesOfRoleNot(piecesBishops("dark")) >= 3) && (piecesBishops("light") < 2 || piecesOfRoleNot(piecesBishops("light")) >= 3));
      }
    } else if (hordeNum === 2) {
      if (piecesNum === 1) {
        return true;
      } else if (horde.knight === 2) {
        return pieces.pawn + pieces.bishop + pieces.knight < 1;
      } else if (hasBishopPair(color)) {
        return !// A king on A1 obstructed by a pawn/bishop on A2 is mated
        // by the bishop pair.
        (pieces.pawn >= 1 || pieces.bishop >= 1 || // A pawn/bishop/knight on B4, a pawn/bishop/rook/queen on
        // A4 and the king on A3 enable Boden's mate by the bishop
        // pair. In every other case white cannot win.
        pieces.knight >= 1 && pieces.rook + pieces.queen >= 1);
      } else if (horde.bishop >= 1 && horde.knight >= 1) {
        return !// A king on A1 obstructed by a pawn/opposite-color-bishop on
        // A2 is mated by a knight on D2 and a bishop on C3.
        (pieces.pawn >= 1 || piecesBishops(oppositeSquareColor(hordeBishopColor)) >= 1 || // A king on A1 bounded by two friendly pieces on A2 and B1 is
        // mated when the knight moves from D4 to C2 so that both the
        // knight and the bishop deliver check.
        piecesOfRoleNot(piecesBishops(hordeBishopColor)) >= 3);
      } else {
        return !// A king on A1 obstructed by a pawn/opposite-bishop/knight
        // on A2 and a opposite-bishop/knight on B1 is mated by two
        // bishops on B2 and C3. This position is theoretically
        // achievable even when black has two pawns or when they
        // have a pawn and an opposite color bishop.
        (pieces.pawn >= 1 && piecesBishops(oppositeSquareColor(hordeBishopColor)) >= 1 || pieces.pawn >= 1 && pieces.knight >= 1 || piecesBishops(oppositeSquareColor(hordeBishopColor)) >= 1 && pieces.knight >= 1 || piecesBishops(oppositeSquareColor(hordeBishopColor)) >= 2 || pieces.knight >= 2 || pieces.pawn >= 2);
      }
    } else if (hordeNum === 3) {
      if (horde.knight === 2 && horde.bishop === 1 || horde.knight === 3 || hasBishopPair(color)) {
        return false;
      } else {
        return piecesNum === 1;
      }
    }
    return true;
  }
  isVariantEnd() {
    return this.board.white.isEmpty() || this.board.black.isEmpty();
  }
  variantOutcome(_ctx) {
    if (this.board.white.isEmpty())
      return { winner: "black" };
    if (this.board.black.isEmpty())
      return { winner: "white" };
    return;
  }
};
var defaultPosition = (rules) => {
  switch (rules) {
    case "chess":
      return Chess.default();
    case "antichess":
      return Antichess.default();
    case "atomic":
      return Atomic.default();
    case "horde":
      return Horde.default();
    case "racingkings":
      return RacingKings.default();
    case "kingofthehill":
      return KingOfTheHill.default();
    case "3check":
      return ThreeCheck.default();
    case "crazyhouse":
      return Crazyhouse.default();
  }
};
var setupPosition = (rules, setup2) => {
  switch (rules) {
    case "chess":
      return Chess.fromSetup(setup2);
    case "antichess":
      return Antichess.fromSetup(setup2);
    case "atomic":
      return Atomic.fromSetup(setup2);
    case "horde":
      return Horde.fromSetup(setup2);
    case "racingkings":
      return RacingKings.fromSetup(setup2);
    case "kingofthehill":
      return KingOfTheHill.fromSetup(setup2);
    case "3check":
      return ThreeCheck.fromSetup(setup2);
    case "crazyhouse":
      return Crazyhouse.fromSetup(setup2);
  }
};

// node_modules/chessops/dist/pgn.js
var defaultGame = (initHeaders = defaultHeaders) => ({
  headers: initHeaders(),
  moves: new Node()
});
var Node = class {
  constructor() {
    this.children = [];
  }
  *mainlineNodes() {
    let node = this;
    while (node.children.length) {
      const child = node.children[0];
      yield child;
      node = child;
    }
  }
  *mainline() {
    for (const child of this.mainlineNodes())
      yield child.data;
  }
  end() {
    let node = this;
    while (node.children.length)
      node = node.children[0];
    return node;
  }
};
var ChildNode = class extends Node {
  constructor(data) {
    super();
    this.data = data;
  }
};
var makeOutcome = (outcome2) => {
  if (!outcome2)
    return "*";
  else if (outcome2.winner === "white")
    return "1-0";
  else if (outcome2.winner === "black")
    return "0-1";
  else
    return "1/2-1/2";
};
var parseOutcome = (s) => {
  if (s === "1-0" || s === "1\u20130" || s === "1\u20140")
    return { winner: "white" };
  else if (s === "0-1" || s === "0\u20131" || s === "0\u20141")
    return { winner: "black" };
  else if (s === "1/2-1/2" || s === "1/2\u20131/2" || s === "1/2\u20141/2")
    return { winner: void 0 };
  else
    return;
};
var defaultHeaders = () => /* @__PURE__ */ new Map([
  ["Event", "?"],
  ["Site", "?"],
  ["Date", "????.??.??"],
  ["Round", "?"],
  ["White", "?"],
  ["Black", "?"],
  ["Result", "*"]
]);
var BOM = "\uFEFF";
var isWhitespace = (line) => /^\s*$/.test(line);
var isCommentLine = (line) => line.startsWith("%");
var PgnError = class extends Error {
};
var PgnParser = class {
  constructor(emitGame, initHeaders = defaultHeaders, maxBudget = 1e6) {
    this.emitGame = emitGame;
    this.initHeaders = initHeaders;
    this.maxBudget = maxBudget;
    this.lineBuf = [];
    this.resetGame();
    this.state = 0;
  }
  resetGame() {
    this.budget = this.maxBudget;
    this.found = false;
    this.state = 1;
    this.game = defaultGame(this.initHeaders);
    this.stack = [{ parent: this.game.moves, root: true }];
    this.commentBuf = [];
  }
  consumeBudget(cost) {
    this.budget -= cost;
    if (this.budget < 0)
      throw new PgnError("ERR_PGN_BUDGET");
  }
  parse(data, options) {
    if (this.budget < 0)
      return;
    try {
      let idx = 0;
      for (; ; ) {
        const nlIdx = data.indexOf("\n", idx);
        if (nlIdx === -1) {
          break;
        }
        const crIdx = nlIdx > idx && data[nlIdx - 1] === "\r" ? nlIdx - 1 : nlIdx;
        this.consumeBudget(nlIdx - idx);
        this.lineBuf.push(data.slice(idx, crIdx));
        idx = nlIdx + 1;
        this.handleLine();
      }
      this.consumeBudget(data.length - idx);
      this.lineBuf.push(data.slice(idx));
      if (!(options === null || options === void 0 ? void 0 : options.stream)) {
        this.handleLine();
        this.emit(void 0);
      }
    } catch (err2) {
      this.emit(err2);
    }
  }
  handleLine() {
    let freshLine = true;
    let line = this.lineBuf.join("");
    this.lineBuf = [];
    if (this.state === 3 && line.startsWith("["))
      this.emit(void 0);
    continuedLine: for (; ; ) {
      switch (this.state) {
        case 0:
          if (line.startsWith(BOM))
            line = line.slice(BOM.length);
          this.state = 1;
        // fall through
        case 1:
          if (isWhitespace(line) || isCommentLine(line))
            return;
          this.found = true;
          this.state = 2;
        // fall through
        case 2: {
          if (isCommentLine(line))
            return;
          let moreHeaders = true;
          while (moreHeaders) {
            moreHeaders = false;
            line = line.replace(
              // Until a quote closes the value, but only if followed by ] or
              // the end of the line (ignoring whitespace).
              /^\s*\[([A-Za-z0-9][A-Za-z0-9_+#=:-]*)\s+"((?:[^"\\]|\\.|"(?![ \t]*(?:\]|$)))*)"[ \t]*(?:\]|$)/,
              (_match, headerName, headerValue) => {
                this.consumeBudget(200);
                this.handleHeader(headerName, headerValue.replace(/\\(["\\])/g, "$1"));
                moreHeaders = true;
                freshLine = false;
                return "";
              }
            );
          }
          if (isWhitespace(line))
            return;
          this.state = 3;
        }
        case 3: {
          if (freshLine) {
            if (isCommentLine(line))
              return;
            if (isWhitespace(line))
              return this.emit(void 0);
          }
          const tokenRegex = /(?:[NBKRQ]?[a-h]?[1-8]?[-x]?[a-h][1-8](?:=?[nbrqkNBRQK])?|[pnbrqkPNBRQK]?@[a-h][1-8]|[O0o][-–—][O0o](?:[-–—][O0o])?)[+#]?|--|Z0|0000|@@@@|{|;|\$\d{1,4}|[?!]{1,2}|\(|\)|\*|1[-–—]0|0[-–—]1|1\/2[-–—]1\/2/g;
          let match;
          while (match = tokenRegex.exec(line)) {
            const frame = this.stack[this.stack.length - 1];
            let token = match[0];
            if (token === ";")
              return;
            else if (token.startsWith("$"))
              this.handleNag(parseInt(token.slice(1), 10));
            else if (token === "!")
              this.handleNag(1);
            else if (token === "?")
              this.handleNag(2);
            else if (token === "!!")
              this.handleNag(3);
            else if (token === "??")
              this.handleNag(4);
            else if (token === "!?")
              this.handleNag(5);
            else if (token === "?!")
              this.handleNag(6);
            else if (token === "1-0" || token === "1\u20130" || token === "1\u20140" || token === "0-1" || token === "0\u20131" || token === "0\u20141" || token === "1/2-1/2" || token === "1/2\u20131/2" || token === "1/2\u20141/2" || token === "*") {
              if (this.stack.length === 1 && token !== "*")
                this.handleHeader("Result", token);
            } else if (token === "(") {
              this.consumeBudget(100);
              this.stack.push({ parent: frame.parent, root: false });
            } else if (token === ")") {
              if (this.stack.length > 1)
                this.stack.pop();
            } else if (token === "{") {
              const openIndex = tokenRegex.lastIndex;
              const beginIndex = line[openIndex] === " " ? openIndex + 1 : openIndex;
              line = line.slice(beginIndex);
              this.state = 4;
              continue continuedLine;
            } else {
              this.consumeBudget(100);
              if (token.startsWith("O") || token.startsWith("0") || token.startsWith("o")) {
                token = token.replace(/[0o]/g, "O").replace(/[–—]/g, "-");
              } else if (token === "Z0" || token === "0000" || token === "@@@@")
                token = "--";
              if (frame.node)
                frame.parent = frame.node;
              frame.node = new ChildNode({
                san: token,
                startingComments: frame.startingComments
              });
              frame.startingComments = void 0;
              frame.root = false;
              frame.parent.children.push(frame.node);
            }
          }
          return;
        }
        case 4: {
          const closeIndex = line.indexOf("}");
          if (closeIndex === -1) {
            this.commentBuf.push(line);
            return;
          } else {
            const endIndex = closeIndex > 0 && line[closeIndex - 1] === " " ? closeIndex - 1 : closeIndex;
            this.commentBuf.push(line.slice(0, endIndex));
            this.handleComment();
            line = line.slice(closeIndex);
            this.state = 3;
            freshLine = false;
          }
        }
      }
    }
  }
  handleHeader(name, value) {
    this.game.headers.set(name, name === "Result" ? makeOutcome(parseOutcome(value)) : value);
  }
  handleNag(nag) {
    var _a;
    this.consumeBudget(50);
    const frame = this.stack[this.stack.length - 1];
    if (frame.node) {
      (_a = frame.node.data).nags || (_a.nags = []);
      frame.node.data.nags.push(nag);
    }
  }
  handleComment() {
    var _a, _b;
    this.consumeBudget(100);
    const frame = this.stack[this.stack.length - 1];
    const comment = this.commentBuf.join("\n");
    this.commentBuf = [];
    if (frame.node) {
      (_a = frame.node.data).comments || (_a.comments = []);
      frame.node.data.comments.push(comment);
    } else if (frame.root) {
      (_b = this.game).comments || (_b.comments = []);
      this.game.comments.push(comment);
    } else {
      frame.startingComments || (frame.startingComments = []);
      frame.startingComments.push(comment);
    }
  }
  emit(err2) {
    if (this.state === 4)
      this.handleComment();
    if (err2)
      return this.emitGame(this.game, err2);
    if (this.found)
      this.emitGame(this.game, void 0);
    this.resetGame();
  }
};
var parsePgn = (pgn, initHeaders = defaultHeaders) => {
  const games2 = [];
  new PgnParser((game) => games2.push(game), initHeaders, NaN).parse(pgn);
  return games2;
};
var parseVariant = (variant) => {
  switch ((variant || "chess").toLowerCase()) {
    case "chess":
    case "chess960":
    case "chess 960":
    case "standard":
    case "from position":
    case "classical":
    case "normal":
    case "fischerandom":
    // Cute Chess
    case "fischerrandom":
    case "fischer random":
    case "wild/0":
    case "wild/1":
    case "wild/2":
    case "wild/3":
    case "wild/4":
    case "wild/5":
    case "wild/6":
    case "wild/7":
    case "wild/8":
    case "wild/8a":
      return "chess";
    case "crazyhouse":
    case "crazy house":
    case "house":
    case "zh":
      return "crazyhouse";
    case "king of the hill":
    case "koth":
    case "kingofthehill":
      return "kingofthehill";
    case "three-check":
    case "three check":
    case "threecheck":
    case "three check chess":
    case "3-check":
    case "3 check":
    case "3check":
      return "3check";
    case "antichess":
    case "anti chess":
    case "anti":
      return "antichess";
    case "atomic":
    case "atom":
    case "atomic chess":
      return "atomic";
    case "horde":
    case "horde chess":
      return "horde";
    case "racing kings":
    case "racingkings":
    case "racing":
    case "race":
      return "racingkings";
    default:
      return;
  }
};
var startingPosition = (headers) => {
  const rules = parseVariant(headers.get("Variant"));
  if (!rules)
    return Result.err(new PositionError(IllegalSetup.Variant));
  const fen = headers.get("FEN");
  if (fen)
    return parseFen(fen).chain((setup2) => setupPosition(rules, setup2));
  else
    return Result.ok(defaultPosition(rules));
};

// ../src/coach-avatar.js
var OPTIONS = {
  kind: [["person", "Person"], ["robot", "Robot"]],
  bg: ["#7c4050", "#2ba9bf", "#7fb069", "#4f8fdc", "#f2994a", "#bb6bd9", "#eb5757", "#2d9cdb", "#f2c94c", "#333a45"],
  skin: ["#f9d7c3", "#f1c27d", "#e0ac69", "#c68642", "#8d5524", "#5c3a21"],
  metal: ["#c9d1d9", "#9fb3c8", "#e0b04a", "#d98c6a", "#7fc8a9", "#6c7a89"],
  face: [["round", "Round"], ["oval", "Oval"], ["square", "Square"]],
  hair: [["short", "Short"], ["spiky", "Spiky"], ["curly", "Curly"], ["long", "Long"], ["bun", "Bun"], ["side", "Side part"], ["afro", "Big & round"], ["mohawk", "Mohawk"], ["none", "Bald"]],
  hairColor: ["#1b1b1b", "#4a2c17", "#8a5a2b", "#e6c15a", "#b5472b", "#9e9e9e", "#f2f2f2", "#3f7be0", "#e76fb3", "#6fcf97"],
  eyes: [["dots", "Normal"], ["big", "Big"], ["happy", "Happy"], ["wink", "Wink"], ["calm", "Calm"], ["sharp", "Serious"]],
  mouth: [["smile", "Smile"], ["grin", "Grin"], ["laugh", "Laugh"], ["calm", "Calm"], ["smirk", "Smirk"]],
  facial: [["none", "None"], ["moustache", "Moustache"], ["beard", "Beard"], ["goatee", "Goatee"]],
  glasses: [["none", "None"], ["round", "Round"], ["square", "Square"], ["sun", "Sunglasses"], ["monocle", "Monocle"]],
  hat: [["none", "None"], ["cap", "Cap"], ["beanie", "Beanie"], ["wizard", "Wizard hat"], ["crown", "Crown"], ["grad", "Graduation cap"], ["band", "Headband"]],
  top: [["tshirt", "T-shirt"], ["suit", "Suit & tie"], ["hoodie", "Hoodie"], ["sweater", "Rook sweater"]],
  topColor: ["#2f80ed", "#27ae60", "#eb5757", "#9b51e0", "#f2994a", "#222831", "#f2f2f2", "#f2c94c"]
};
var PERSONALITIES = {
  friendly: { name: "Friendly", icon: "\u{1F60A}", desc: "Warm and encouraging. Celebrates your good moves." },
  strict: { name: "Strict", icon: "\u{1F9D0}", desc: "Short and demanding. Expects your best." },
  funny: { name: "Funny", icon: "\u{1F602}", desc: "Jokes around, but still teaches." },
  calm: { name: "Calm", icon: "\u{1F9D8}", desc: "Quiet and patient. Says only what matters." },
  hype: { name: "Hype", icon: "\u26A1", desc: "Loud and excited, like a sports commentator." }
};
var STYLES = {
  none: { name: "Balanced", desc: "Plays normal, sensible chess." },
  gambit: { name: "Gambits", desc: "Loves gambits, checks and sacrifices." },
  solid: { name: "Solid", desc: "Castles early and trades pieces." },
  attack: { name: "Attacker", desc: "Goes after your king." },
  endgame: { name: "Endgame lover", desc: "Trades down and grinds endgames." }
};
var TALK = { lots: "Talks a lot", some: "Talks sometimes", quiet: "Only warnings" };
var DEFAULT_COACH = {
  v: 1,
  name: "Coach Rook",
  personality: "friendly",
  elo: 800,
  style: "none",
  talk: "some",
  help: { warn: true, rate: true, explain: true, praise: true, after: true },
  look: {
    kind: "person",
    bg: "#7c4050",
    skin: "#f1c27d",
    face: "round",
    hair: "short",
    hairColor: "#4a2c17",
    eyes: "dots",
    mouth: "smile",
    facial: "none",
    glasses: "none",
    hat: "none",
    top: "sweater",
    topColor: "#2f80ed"
  }
};
var pick = (v, list, d) => list.some((o) => (Array.isArray(o) ? o[0] : o) === v) ? v : d;
function cleanCoach(c) {
  const D = DEFAULT_COACH;
  if (!c || typeof c !== "object") return null;
  const l = c.look || {}, h = c.help || {};
  const name = String(c.name || "").replace(/[<>&"]/g, "").replace(/\s+/g, " ").trim().slice(0, 20) || D.name;
  const elo = Math.max(100, Math.min(2800, Math.round((+c.elo || D.elo) / 100) * 100));
  const look = {};
  for (const k of Object.keys(D.look)) {
    const list = k === "skin" ? OPTIONS.skin.concat(OPTIONS.metal) : OPTIONS[k];
    look[k] = pick(l[k], list, D.look[k]);
  }
  return {
    v: 1,
    name,
    elo,
    personality: Object.hasOwn(PERSONALITIES, c.personality) ? c.personality : D.personality,
    style: Object.hasOwn(STYLES, c.style) ? c.style : D.style,
    talk: Object.hasOwn(TALK, c.talk) ? c.talk : D.talk,
    help: { warn: h.warn !== false, rate: h.rate !== false, explain: h.explain !== false, praise: h.praise !== false, after: h.after !== false },
    look
  };
}

// ../src/beta-updates.js
var UPDATES = [
  {
    id: "past-self",
    name: "Play your past self",
    text: "A bot made from your own saved games. It opens like you did and plays at about the strength you had.",
    start: "/legends/you",
    paths: /^\/legends\/you(\.html)?\/?$|^\/api\/past-self$/,
    on: ["/legends"],
    account: true
  },
  {
    id: "ask-coach",
    name: "Blitz Echo",
    text: "Every game has an echo. Our chess chatbot: ask for the best move, who is winning, about your own games, why you lost, ideas and rules, when a famous game was played, and how often a move is played.",
    start: "/coach/ask",
    paths: /^\/coach\/ask(\.html)?\/?$|^\/api\/ask-coach(\/|$)/,
    on: ["/coach"],
    account: true
  }
];
var STAGES = ["testers", "everyone", "off"];

// ../src/beta.js
var TABLES = [
  "CREATE TABLE IF NOT EXISTS beta_settings (id INTEGER PRIMARY KEY CHECK (id = 1), address TEXT NOT NULL, pass_hash TEXT NOT NULL, pass_salt TEXT NOT NULL, secret TEXT NOT NULL, t INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS beta_reports (id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, user_id INTEGER, name TEXT, message TEXT NOT NULL, game TEXT, ua TEXT, net TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, about TEXT)",
  "CREATE TABLE IF NOT EXISTS beta_updates (id TEXT PRIMARY KEY, stage TEXT NOT NULL, t INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS beta_expected (hash TEXT PRIMARY KEY, until INTEGER NOT NULL)"
];
var BETA_PATH = /^\/beta(\.html)?(\/.*)?$/i;
var DAY2 = 864e5;
var COOKIES = { door: ["cb_beta_door", 36e5], pass: ["cb_beta", 30 * DAY2] };
var ADDRESS_TRIES = 10;
var TRIES = 5;
var TRIES_MS = 15 * 6e4;
var REPORTS_A_DAY = 30;
var MOVES = 1e3;
var SPARK = "beta:spark";
var LAST = "beta:last-spark";
var SPARK_MOST = 8e6;
var LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";
var ADDRESS = /^\/beta\/([a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4})$/;
var newAddress = () => {
  let a = "";
  while (a.length < 12) for (const b of crypto.getRandomValues(new Uint8Array(24))) if (b < 248 && a.length < 12) a += LETTERS[b % 31];
  return a.match(/.{4}/g).join("-");
};
var SPARK_CARD = { id: "spark", name: "\u26A1 Zenorite", text: "Play against our own chess engine. These games are unrated and not saved." };
var NAMES = { spark: "Zenorite", page: "The Beta page", ...Object.fromEntries(UPDATES.map((u) => [u.id, u.name])) };
var ready2 = false;
var text = (v, most) => String(v == null ? "" : v).trim().slice(0, most);
function gameText(moves) {
  const pos = Chess.default(), out = [];
  let bad = null;
  for (const [i, uci] of moves.entries()) {
    const m = parseUci(uci), n = m && normalizeMove(pos, m);
    if (!n || !pos.isLegal(n)) {
      bad = uci;
      break;
    }
    out.push((i % 2 ? "" : `${i / 2 + 1}. `) + makeSanAndPlay(pos, n));
  }
  return { text: out.join(" "), bad };
}
function cleanGame(g) {
  if (!g || typeof g !== "object" || !Array.isArray(g.moves) || !g.moves.length) return null;
  const moves = g.moves.slice(0, MOVES).map((m) => text(m, 5)).filter((m) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m));
  return { moves, side: g.side === "black" ? "black" : "white", level: Math.max(0, Math.min(4e3, parseInt(g.level, 10) || 0)), style: text(g.style, 20), seconds: Math.max(0, Math.min(60, Number(g.seconds) || 0)), result: text(g.result, 120), trouble: text(g.trouble, 300), engine: text(g.engine, 80) };
}
function beta(t) {
  const { now: now2, json: json2, err: err2, readJson: readJson2, currentUser: currentUser2, getCookie: getCookie2, hashPassword: hashPassword2, checkPassword: checkPassword2, countTry: countTry2, uncount: uncount2, networkOf: networkOf2, shortHash: shortHash2, randomKey, safeEqual: safeEqual2, page: page2, isolate: isolate2, nothingHere: nothingHere2 } = t;
  const ensure4 = async (env) => {
    if (ready2) return;
    await env.DB.batch(TABLES.map((s) => env.DB.prepare(s)));
    try {
      await env.DB.prepare("ALTER TABLE beta_reports ADD COLUMN about TEXT").run();
    } catch (e) {
    }
    ready2 = true;
  };
  const settings = async (env) => {
    await ensure4(env);
    return env.DB.prepare("SELECT * FROM beta_settings WHERE id = 1").first();
  };
  const bytes2 = (s) => new TextEncoder().encode(s);
  async function sign(secret, kind, until) {
    const key = await crypto.subtle.importKey("raw", bytes2(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, bytes2(kind + ":" + until))), (b) => b.toString(16).padStart(2, "0")).join("");
  }
  async function has(request, s, kind) {
    const [, until, mark2] = (getCookie2(request, COOKIES[kind][0]) || "").match(/^(\d{13})\.([0-9a-f]{64})$/) || [];
    return !!until && +until > now2() && safeEqual2(bytes2(mark2), bytes2(await sign(s.secret, kind, until)));
  }
  async function cookie(s, kind) {
    const [name, ms] = COOKIES[kind], until = String(now2() + ms);
    return `${name}=${until}.${await sign(s.secret, kind, until)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${ms / 1e3}`;
  }
  async function access(request, env) {
    const user = await currentUser2(request, env);
    if (user && user.role === "admin") return { user, allowed: true, door: true };
    const s = await settings(env);
    const allowed = !!s && await has(request, s, "pass");
    return { user, s, allowed, door: allowed || !!s && await has(request, s, "door") };
  }
  function hidden(res) {
    const r = new Response(res.body, res), h = r.headers;
    h.set("X-Robots-Tag", "noindex, nofollow");
    h.set("Referrer-Policy", "same-origin");
    h.set("cache-control", "private, no-store");
    h.set("x-public-page", "1");
    h.delete("x-page-version");
    h.delete("etag");
    return r;
  }
  async function show(request, env, path) {
    path = path.toLowerCase();
    if (request.method !== "GET" && request.method !== "HEAD") return nothingHere2(request);
    const { allowed, door } = await access(request, env), [, address] = path.match(ADDRESS) || [];
    if (address && request.method === "GET") {
      const s = await opens(request, env, address);
      return s ? letIn(s) : nothingHere2(request);
    }
    if (path === "/beta" && door) return hidden(await page2(env, request, allowed ? "/beta" : "/beta-lock"));
    if (path === "/beta/spark" && allowed) return hidden(await page2(env, request, "/beta-spark"));
    return allowed && path === "/beta/spark.js" ? sparkFile2(request, env) : nothingHere2(request);
  }
  async function opens(request, env, address) {
    const s = await settings(env);
    if (!s) return null;
    const at2 = now2(), key = "b:" + await shortHash2("beta address:" + networkOf2(request)), [tries] = await countTry2(env, [key], at2, TRIES_MS);
    const right = safeEqual2(bytes2(address), bytes2(s.address));
    if (tries > ADDRESS_TRIES || right) await uncount2(env, [key], at2);
    return right && tries <= ADDRESS_TRIES ? s : null;
  }
  const letIn = async (s) => new Response(null, { status: 302, headers: { location: "/beta", "set-cookie": await cookie(s, "door"), "cache-control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" } });
  async function sparkFile2(request, env) {
    const { value, metadata } = env.BACKUPS ? await env.BACKUPS.getWithMetadata(SPARK, "stream") : {};
    if (!value) return hidden(new Response("Not here yet.", { status: 404 }));
    const etag = `"${metadata.at}"`, headers = { "content-type": "text/javascript; charset=utf-8", etag, "cache-control": "private, no-cache", "X-Robots-Tag": "noindex, nofollow" };
    const same2 = (request.headers.get("if-none-match") || "").replace(/^W\//, "") === etag;
    if (same2) await value.cancel();
    return isolate2(new Response(same2 ? null : value, { status: same2 ? 304 : 200, headers }));
  }
  async function stages(env) {
    await ensure4(env);
    const { results } = await env.DB.prepare("SELECT id, stage FROM beta_updates").all(), at2 = Object.fromEntries(results.map((r) => [r.id, r.stage]));
    return UPDATES.map((u) => ({ ...u, stage: STAGES.includes(at2[u.id]) ? at2[u.id] : "testers" }));
  }
  async function home(env, user) {
    const spark = await sparkInfo(env), list = (await stages(env)).filter((u) => u.stage === "testers");
    return json2({ name: user ? user.username : null, spark, updates: [{ ...SPARK_CARD, start: spark ? "/beta/spark" : null }, ...list.map(({ id, name, text: text3, start, account }) => ({ id, name, text: text3, start, account }))] });
  }
  const touches = (path) => UPDATES.some((u) => u.paths.test(path) || u.on.includes(path.replace(/\.html$|\/$/, "")));
  const unknown = (user) => user ? err2("Not found.", 404) : err2("Not logged in.", 401);
  async function gate(request, env, path, answer) {
    const list = await stages(env).catch(() => UPDATES.map((u2) => ({ ...u2, stage: "testers" }))), u = list.find((x) => x.paths.test(path));
    if (!u) return cards(await answer(), list);
    if (u.stage === "everyone") return answer();
    const { user, allowed } = await access(request, env);
    if (!allowed || u.stage === "off" && !(user && user.role === "admin")) return path.startsWith("/api/") ? unknown(user) : nothingHere2(request);
    return bar(await answer(), u);
  }
  const isPage = (res) => res.status === 200 && /^text\/html/.test(res.headers.get("content-type") || "");
  async function bar(res, u) {
    if (!isPage(res)) return res;
    const html = `<div style="padding:10px 16px;text-align:center;background:var(--panel2);font:16px/1.5 var(--body)"><b>Beta:</b> you are trying \u201C${u.name}\u201D. <a href="/beta?about=${u.id}#report">Report a problem</a> \xB7 <a href="/beta">All new things</a></div>`;
    return hidden(new Response((await res.text()).replace(/<main[ >]/, (m) => html + m), res));
  }
  async function cards(res, list) {
    if (!isPage(res)) return res;
    let html = await res.text(), open = "";
    for (const u of list) {
      if (u.stage === "everyone") open += "." + u.id;
      else html = html.replace(new RegExp(`<!--update:${u.id}-->[^]*?<!--/update:${u.id}-->`, "g"), "");
    }
    const r = new Response(html, res), version = r.headers.get("x-page-version");
    r.headers.delete("etag");
    if (version) r.headers.set("x-page-version", version + open);
    return r;
  }
  async function api(request, env, path) {
    const post = request.method === "POST";
    if (path === "/api/beta/expected" && post) return expected(request, env);
    const a = await access(request, env);
    if (!a.door) return unknown(a.user);
    if (path === "/api/beta/enter" && post) return a.user && a.user.role === "admin" ? json2({ ok: true }) : enter(request, env, a.s);
    if (!a.allowed) return err2("Please type the passcode again.", 403);
    if (path === "/api/beta" && !post) return home(env, a.user);
    if (path === "/api/beta/report" && post) return report2(request, env, a.user);
    return err2("Not found.", 404);
  }
  async function enter(request, env, s) {
    const pass = text((await readJson2(request)).passcode, 200), at2 = now2(), key = "b:" + await shortHash2("beta pass:" + networkOf2(request));
    const [tries] = await countTry2(env, [key], at2, TRIES_MS);
    if (tries > TRIES) {
      await uncount2(env, [key], at2);
      return err2("Too many wrong tries. Please wait 15 minutes and try again.", 429);
    }
    if (!await checkPassword2(pass, s.pass_hash, s.pass_salt)) return err2(tries === TRIES ? "That\u2019s not the passcode. Please wait 15 minutes before the next try." : "That\u2019s not the passcode.", 403);
    await uncount2(env, [key], at2);
    return json2({ ok: true }, 200, { "set-cookie": await cookie(s, "pass") });
  }
  async function report2(request, env, user) {
    const b = await readJson2(request), message = String(b.message || "").trim(), at2 = now2(), net = await shortHash2("beta:" + networkOf2(request));
    if (message.length < 3) return err2("Please write what went wrong.");
    if (message.length > 3e3) return err2("Please keep your message under 3,000 characters.");
    const game = cleanGame(b.game);
    const r = await env.DB.prepare("INSERT INTO beta_reports (t, user_id, name, message, game, ua, net, about) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?10 WHERE (SELECT COUNT(*) FROM beta_reports WHERE net = ?7 AND t > ?8) < ?9").bind(at2, user ? user.id : null, user ? null : text(b.name, 40) || null, message, game && JSON.stringify(game), text(request.headers.get("user-agent"), 200), net, at2 - DAY2, REPORTS_A_DAY, NAMES[b.about] ? b.about : null).run();
    return r.meta.changes ? json2({ ok: true }) : err2("You\u2019ve sent a lot of reports today. Please try again tomorrow.", 429);
  }
  async function sparkInfo(env) {
    if (!env.BACKUPS) return null;
    const { keys } = await env.BACKUPS.list({ prefix: SPARK });
    return keys.length ? keys[0].metadata : null;
  }
  async function overview(env) {
    const s = await settings(env);
    const { results } = await env.DB.prepare("SELECT r.id, r.t, r.about, r.name, r.message, r.game, r.ua, r.done, u.username FROM beta_reports r LEFT JOIN users u ON u.id = r.user_id ORDER BY r.done, r.t DESC LIMIT 100").all();
    const reports = results.map((r) => {
      const game = r.game && JSON.parse(r.game);
      return { ...r, about: NAMES[r.about] || null, game: game && { ...game, ...gameText(game.moves) } };
    });
    const last = env.BACKUPS && (await env.BACKUPS.list({ prefix: LAST })).keys[0];
    return json2({ last: last ? last.metadata : null, address: s ? s.address : null, since: s ? s.t : null, updates: (await stages(env)).map(({ id, name, start, stage }) => ({ id, name, start, stage })), spark: await sparkInfo(env), reports, open: reports.filter((r) => !r.done).length });
  }
  async function admin(request, env, path) {
    await ensure4(env);
    if (path === "/api/admin/beta" && request.method === "GET") return overview(env);
    if (request.method !== "POST") return err2("Not found.", 404);
    if (path === "/api/admin/beta/spark") return putSpark(request, env);
    if (path !== "/api/admin/beta") return err2("Not found.", 404);
    const b = await readJson2(request), id = parseInt(b.id, 10);
    if (b.action === "passcode") {
      const pass = String(b.passcode || "").trim();
      if (pass.length < 8) return err2("Please make the passcode at least 8 characters.");
      if (pass.length > 200) return err2("Please keep the passcode under 200 characters.");
      if (/^(.)\1+$|^(12345678|password|passcode|checkblitz)\d*$/i.test(pass)) return err2("That passcode is too easy to guess. Please pick another one.");
      const { hash: hash2, salt } = await hashPassword2(pass);
      await env.DB.prepare("INSERT INTO beta_settings (id, address, pass_hash, pass_salt, secret, t) VALUES (1, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET pass_hash = excluded.pass_hash, pass_salt = excluded.pass_salt, secret = excluded.secret, t = excluded.t").bind(newAddress(), hash2, salt, randomKey(), now2()).run();
    } else if (b.action === "new") {
      const r = await env.DB.prepare("UPDATE beta_settings SET address = ?, secret = ?, t = ?").bind(newAddress(), randomKey(), now2()).run();
      if (!r.meta.changes) return err2("Choose a passcode first.");
    } else if (b.action === "off") await env.DB.prepare("DELETE FROM beta_settings").run();
    else if (b.action === "remove") {
      if (!await move2(env, SPARK, LAST)) return err2("There is no file to remove.");
    } else if (b.action === "back") {
      if (await sparkInfo(env) || !await move2(env, LAST, SPARK)) return err2("There is no file to put back.");
    } else if (b.action === "stage") {
      if (!UPDATES.some((u) => u.id === b.update) || !STAGES.includes(b.stage)) return err2("Bad action.");
      await env.DB.prepare("INSERT OR REPLACE INTO beta_updates (id, stage, t) VALUES (?, ?, ?)").bind(b.update, b.stage, now2()).run();
    } else if (b.action === "done") await env.DB.prepare("UPDATE beta_reports SET done = 1 WHERE id = ?").bind(id).run();
    else if (b.action === "delete") await env.DB.prepare("DELETE FROM beta_reports WHERE id = ?").bind(id).run();
    else return err2("Bad action.");
    return overview(env);
  }
  async function putSpark(request, env) {
    if (!env.BACKUPS) return err2("The store for files is not connected.", 503);
    if (!/^application\/octet-stream/.test(request.headers.get("content-type") || "")) return err2("Bad file.");
    const file = await request.arrayBuffer();
    if (file.byteLength < 100 || file.byteLength > SPARK_MOST) return err2("That doesn\u2019t look like Zenorite\u2019s file. It should be engine.js.");
    if (new Uint8Array(file, 0, 2).join() === "80,75") return err2("That\u2019s a zip. Please unzip it first, then choose engine.js.");
    await keep(env, file, await hashOf(file));
    return overview(env);
  }
  const hashOf = async (file) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", file)), (x) => x.toString(16).padStart(2, "0")).join("");
  async function keep(env, file, hash2) {
    await move2(env, SPARK, LAST);
    await env.BACKUPS.put(SPARK, file, { metadata: { at: now2(), size: file.byteLength, mark: hash2.slice(0, 8) } });
  }
  async function move2(env, from, to) {
    const { value, metadata } = env.BACKUPS ? await env.BACKUPS.getWithMetadata(from, "arrayBuffer") : {};
    if (!value) return false;
    await env.BACKUPS.put(to, value, { metadata });
    await env.BACKUPS.delete(from);
    return true;
  }
  async function expected(request, env) {
    await ensure4(env);
    const no2 = () => unknown(null), size = +request.headers.get("content-length");
    if (!env.BACKUPS || !(size >= 100 && size <= SPARK_MOST) || !await env.DB.prepare("SELECT 1 FROM beta_expected WHERE until > ?").bind(now2()).first()) return no2();
    const file = await request.arrayBuffer(), hash2 = await hashOf(file);
    const r = await env.DB.prepare("DELETE FROM beta_expected WHERE hash = ? AND until > ?").bind(hash2, now2()).run();
    if (!r.meta.changes) return no2();
    await keep(env, file, hash2);
    return json2({ ok: true });
  }
  return { show, api, admin, touches, gate };
}

// ../src/chess-news.js
var clean = (s) => String(s || "").replace(/[\u0000-\u001f<>]/g, " ").replace(/ +/g, " ").trim().slice(0, 90);
var flip = (n) => clean(n).replace(/ \([A-Z]{3}\)$/, "").replace(/^([^,]+),\s*(.+)$/, "$2 $1");
var DAY3 = 864e5;
var HOUR = 36e5;
var PART_ONLY = /\b(stage 1|qualif\w*|round \d+|round of \d+|quarter\w*|semi\w*|play-?in|swiss \d*|group|pool|division|league|matches|teams?|3rd|third|day \d+|u\d\d|seniors?|round-? ?robin|tie-? ?breaks?|exhibition|q\d|last chance|losers?|winners?|amateurs?|futures)\b/i;
var NOT_ONE = /\b(teams?|olympiad|university|league|clubs?|\w*qualif\w*|disabilities)\b/i;
var UNCLEAR = /tie|play-?off|armageddon|sudden|bracket/i;
function partsOf(j) {
  const group = j.group, tours = group && group.tours && group.tours.length ? group.tours : [{ id: j.tour.id, name: "" }], by = /* @__PURE__ */ new Map();
  for (const t of tours) {
    const name = clean(t.name).replace(/\s*\|?\s*Boards? [\d+\- ]+$/i, "").trim();
    if (PART_ONLY.test(name)) continue;
    if (!by.has(name)) by.set(name, []);
    by.get(name).push(t.id);
  }
  const title = clean(group && group.name || j.tour.name);
  if (NOT_ONE.test(title)) return [];
  return [...by].map(([name, ids]) => ({ name: [title, name.replace(/\s*\|?\s*(stage 2|finals?|play-?offs?|knockout( stage)?)\s*/gi, " | ").replace(/^[ |]+|[ |]+$/g, "").replace(/ *\| *\| */g, " | ")].filter(Boolean).join(" | "), ids }));
}
function roundsIn(format) {
  const f = String(format || ""), swiss = /(\d+)[- ]rounds?\b/i.exec(f), all = /(\d+)[- ]players?[^,]*round[- ]robin/i.exec(f);
  if (swiss) return +swiss[1];
  return all ? (+all[1] - (all[1] % 2 ? 0 : 1)) * (/double/i.test(f) ? 2 : 1) : null;
}
var FINAL = /^(the )?(grand )?finals?\b/i;
function winnerOf(tours, final, now2) {
  const rounds = tours.flatMap((t) => t.rounds), first = tours[0].tour, format = first.info && first.info.format || "";
  if (!rounds.length || !final && rounds.some((r) => !r.finished)) return null;
  const ended = Math.max(...rounds.filter((r) => r.finished && (!final || FINAL.test(r.name))).map((r) => r.finishedAt || r.startsAt || 0));
  if (!(ended > 0)) return null;
  if (final) {
    const score = /* @__PURE__ */ new Map();
    for (const g of final.games || []) {
      const p = (g.players || []).map((x) => x.name), s = { "1-0": [1, 0], "0-1": [0, 1], "\xBD-\xBD": [0.5, 0.5] }[g.status];
      if (p.length !== 2 || !p[0] || !p[1] || !s) return null;
      p.forEach((n, i) => score.set(n, (score.get(n) || 0) + s[i]));
    }
    const [a2, b2] = [...score].sort((x, y) => y[1] - x[1]);
    return score.size === 2 && a2[1] > b2[1] && now2 - ended > (rounds.every((r) => r.finished) ? 6 * HOUR : 2 * DAY3) ? { win: flip(a2[0]), second: flip(b2[0]), score: `${a2[1]}\u2013${b2[1]}`, how: "final", ended } : null;
  }
  if (/knock-?out|elimination|team/i.test(format) || rounds.some((r) => UNCLEAR.test(r.name))) return null;
  const want = roundsIn(format), played = Math.max(...tours.map((t) => t.rounds.length));
  if (now2 - ended < (want && played >= want ? 6 * HOUR : 3 * DAY3)) return null;
  const by = /* @__PURE__ */ new Map();
  for (const p of tours.flatMap((t) => t.players)) {
    if (!p.name || typeof p.score !== "number") continue;
    const k = p.fideId || p.name, x = by.get(k), n = p.played || 0;
    if (!x) by.set(k, { name: p.name, score: p.score, played: n });
    else if (x.played + n <= played) {
      x.score += p.score;
      x.played += n;
    } else if (n > x.played) {
      x.score = p.score;
      x.played = n;
    }
  }
  const list = [...by.values()].sort((a2, b2) => b2.score - a2.score);
  if (list.length < 2) return null;
  const [a, b] = list;
  if (list.length === 2) return a.score > b.score ? { win: flip(a.name), second: flip(b.name), score: `${a.score}\u2013${b.score}`, how: "match", ended } : null;
  if (a.score > a.played || a.played > played) return null;
  const top = list.filter((p) => p.score === a.score).map((p) => flip(p.name));
  return top.length === 1 ? { win: top[0], second: null, score: `${a.score}/${a.played}`, how: "points", ended } : top.length < 5 ? { tied: top, score: `${a.score}/${a.played}`, how: "points", ended } : null;
}
async function readEvent(id, ask, now2) {
  const j = await ask(`/api/broadcast/${id}`), out = [];
  for (const part2 of partsOf(j).slice(0, 6)) {
    const tours = [];
    for (const t of part2.ids.slice(0, 4)) {
      const d = t === j.tour.id ? j : await ask(`/api/broadcast/${t}`);
      tours.push({ tour: d.tour, rounds: d.rounds || [], players: [] });
    }
    const last = tours.length === 1 ? tours[0].rounds.filter((r2) => FINAL.test(r2.name) && r2.finished) : [];
    if (!last.length && !tours.every((t) => t.rounds.length && t.rounds.every((r2) => r2.finished))) continue;
    let final = null;
    if (last.length) {
      final = { games: [] };
      for (const r2 of last.slice(0, 6)) final.games.push(...(await ask(`/api/broadcast/-/-/${r2.id}`)).games || []);
    } else for (const t of tours) t.players = await ask(`/broadcast/${t.tour.id}/players`);
    const r = winnerOf(tours, final, now2);
    if (r) out.push({ id: part2.ids[0], name: part2.name, url: tours[0].tour.url, ...r });
  }
  return out;
}
var bigEvent = (b) => !!(b && b.tour && b.tour.name && (b.tour.tier || 0) >= 5 && !/by lichess/i.test(b.tour.name + " " + (b.group || "")));
var eventKey = (b) => clean(b.group || b.tour.name.split(" | ")[0]);
var TABLE = "CREATE TABLE IF NOT EXISTS chess_events (id TEXT PRIMARY KEY, data TEXT, ended INTEGER, fetched INTEGER NOT NULL)";
var GIVE_UP = 5 * DAY3;
var BUDGET = 14;
async function updateNews(env, headers, now2 = Date.now()) {
  await env.DB.prepare(TABLE).run();
  let left = BUDGET;
  const ask = async (path) => {
    if (left-- <= 0) throw new Error("enough for now");
    const r = await fetch("https://lichess.org" + path, { headers: { ...headers, accept: "application/json" } });
    if (!r.ok) throw new Error(`Lichess ${r.status}`);
    return r.json();
  };
  const top = await ask("/api/broadcast/top?page=1"), keys = /* @__PURE__ */ new Map();
  for (const b of [...top.active || [], ...top.past && top.past.currentPageResults || []]) if (bigEvent(b) && !keys.has(eventKey(b))) keys.set(eventKey(b), b.tour);
  if (!keys.size) return 0;
  const { results } = await env.DB.prepare("SELECT id, fetched, ended FROM chess_events WHERE id LIKE 'seen:%' ORDER BY fetched DESC LIMIT 500").all(), seen = new Map(results.map((r) => [r.id.slice(5), r]));
  const todo = [...keys].filter(([k]) => !seen.has(k) || now2 - seen.get(k).ended < GIVE_UP).sort((a, b) => (seen.has(a[0]) ? seen.get(a[0]).fetched : 0) - (seen.has(b[0]) ? seen.get(b[0]).fetched : 0));
  let kept2 = 0;
  const put = (id, data, ended) => env.DB.prepare("INSERT INTO chess_events (id, data, ended, fetched) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data, ended = excluded.ended, fetched = excluded.fetched").bind(id, data, ended, now2).run();
  for (const [k, tour] of todo) {
    if (left < 3) break;
    let list = null;
    try {
      list = await readEvent(tour.id, ask, now2);
    } catch (e) {
      if (!/enough/.test(e.message)) console.log("chess event", k, e.message);
    }
    for (const e of list || []) {
      await put(e.id, JSON.stringify(e), e.ended);
      kept2++;
    }
    await put("seen:" + k, null, Math.max(...tour.dates || [], tour.createdAt || 0));
  }
  return kept2;
}
async function newsList(env) {
  await env.DB.prepare(TABLE).run();
  const { results } = await env.DB.prepare("SELECT data, fetched FROM chess_events WHERE data IS NOT NULL ORDER BY ended DESC LIMIT 300").all();
  return results.map((r) => ({ ...JSON.parse(r.data), fetched: r.fetched }));
}

// ../src/ask-coach-core.js
var FIRST_PLIES = 30;
var puzzles = (theme, words2) => [`/puzzles?mode=themes&theme=${theme}`, words2];
var into = (word2, theme, lesson) => ({ title: `Walking into ${word2}`, text: `Your opponent had ${word2} that won something.`, tip: "Before you move, look at the checks and captures your opponent would have.", go: [puzzles(theme, `Solve puzzles with ${word2}`), [`/lessons?l=${lesson}`, "Open the lesson"]] });
var missed = (word2, theme, lesson) => ({ title: `Missing ${word2}`, text: `You had ${word2} that won something, and played another move.`, tip: "When it is your move, look at every check and capture first.", go: [puzzles(theme, `Solve puzzles with ${word2}`), [`/lessons?l=${lesson}`, "Open the lesson"]] });
var KINDS = {
  loose: { title: "Leaving pieces where they can be taken", text: "Your opponent could simply take something.", tip: "Before each move, look at what your opponent could take.", go: [["/vision?drill=safe", "Practise: safe or not?"], ["/lessons?l=hanging", "Open the lesson"]] },
  "into-fork": into("forks", "fork", "fork"),
  "into-pin": into("pins", "pin", "pin"),
  "into-skewer": into("skewers", "skewer", "skewer"),
  "into-discovered": into("discovered attacks", "discoveredAttack", "discovered"),
  answer: { title: "Not seeing a strong answer", text: "Your move looked safe, but there was a strong answer to it.", tip: "Before you let go of a piece, ask: what would I play against this?", go: [puzzles("defensiveMove", "Solve defending puzzles")] },
  "let-mate": { title: "Letting your king be checkmated", text: "Your move let your opponent force checkmate.", tip: "Look at every check your opponent has, and where your king could go.", go: [["/mates", "Learn the checkmate patterns"], puzzles("mateIn2", "Solve mate-in-2 puzzles")] },
  "missed-mate": { title: "Missing a checkmate", text: "You could force checkmate, and played another move.", tip: "When the enemy king has few squares, look at every check first.", go: [puzzles("mateIn2", "Solve mate-in-2 puzzles"), puzzles("mateIn1", "Mate-in-1 puzzles")] },
  "missed-fork": missed("forks", "fork", "fork"),
  "missed-pin": missed("pins", "pin", "pin"),
  "missed-skewer": missed("skewers", "skewer", "skewer"),
  "missed-discovered": missed("discovered attacks", "discoveredAttack", "discovered"),
  "missed-piece": { title: "Not taking a free piece", text: "Your opponent left something you could win.", tip: "After each move of your opponent, look at what it left without a guard.", go: [puzzles("hangingPiece", "Solve free-piece puzzles"), ["/lessons?l=hanging", "Open the lesson"]] },
  "missed-win": { title: "Missing a way to win something", text: "A few good moves in a row would have won a piece or a pawn.", tip: "When you see a good move, look one move further.", go: [["/puzzles", "Solve mixed puzzles"]] },
  "take-back": { title: "Not taking back", text: "Something of yours was taken, and you didn\u2019t take back.", tip: "When something is taken, first look at every way to take back.", go: [puzzles("hangingPiece", "Solve free-piece puzzles")] },
  stalemate: { title: "Stalemate when you were winning", text: "Your opponent had no legal move left, so the game was a draw.", tip: "When you are winning, check that your opponent still has a move.", go: [["/lessons?l=mate-stalemate", "Open the lesson"]] },
  opening: { title: "Going wrong in the first moves", text: "No piece was lost, but your position got clearly worse within the first 12 moves.", tip: "Bring out your knights and bishops first, then castle.", go: [["/opening-study", "Learn an opening"], ["/lessons?l=opening-develop", "Lesson: a good start"]] },
  "rook-endgame": { title: "Rook endgames", text: "With only rooks and pawns left, one move made it clearly worse.", tip: "Keep your rook active, and bring your king closer.", go: [puzzles("rookEndgame", "Solve rook endgame puzzles"), ["/endgames", "Practise endgames"]] },
  "pawn-endgame": { title: "Pawn endgames", text: "With only kings and pawns left, one move made it clearly worse.", tip: "Bring your king to the middle, in front of your pawns.", go: [puzzles("pawnEndgame", "Solve pawn endgame puzzles"), ["/endgames", "Practise endgames"]] },
  endgame: { title: "Endgames", text: "With few pieces left, one move made it clearly worse.", tip: "Bring your king into the game when few pieces are left.", go: [puzzles("endgame", "Solve endgame puzzles"), ["/endgames", "Practise endgames"]] },
  position: { title: "Quiet moves that don\u2019t help", text: "No piece was lost, but the position got clearly worse.", tip: "When nothing is attacked, give your least useful piece a better square.", go: [["/games/guess", "Guess the moves of great players"]] }
};

// ../src/bots.js
var BOTS = {
  rio: { name: "Rookie Rio", icon: "\u{1F423}", elo: 400, style: "none", desc: "Just learned the rules and often leaves pieces hanging. Punish every mistake!" },
  sam: { name: "Speedy Sam", icon: "\u26A1", elo: 1e3, style: "none", think: "instant", desc: "Moves instantly, every time. Can you keep your nerve?" },
  gabi: { name: "Gambit Gabi", icon: "\u{1F3B2}", elo: 1300, style: "gambit", desc: "Loves gambits, checks and sacrifices. Expect wild games!" },
  fio: { name: "Fortress Fio", icon: "\u{1F3F0}", elo: 1500, style: "solid", desc: "Castles early, trades pieces and waits patiently for your mistakes." },
  ash: { name: "Attacker Ash", icon: "\u{1F525}", elo: 1700, style: "attack", desc: "Throws everything at your king \u2014 defend carefully." },
  edie: { name: "Endgame Edie", icon: "\u2654", elo: 1800, style: "endgame", desc: "Trades down early and grinds you in the endgame." },
  pax: { name: "Professor Pax", icon: "\u{1F393}", elo: 2400, style: "none", desc: "Very strong, calm and principled. A real test." }
};

// ../src/story-data.js
var STORY = [
  {
    piece: "pawn",
    letter: "P",
    name: "One-Eyed Pip",
    place: "Pawn Beach",
    elo: 300,
    style: "none",
    hi: "Arr! One eye is all I need to beat you.",
    won: "Arr! How did you see that?",
    lost: "Ha! Try again if you dare.",
    free: "You found me, captain! Now let\u2019s get the others."
  },
  {
    piece: "knight",
    letter: "N",
    name: "Captain Gallop",
    place: "Gallop Hills",
    elo: 600,
    style: "none",
    hi: "I jump, you fall. Keep up if you can!",
    won: "You jumped higher than me.",
    lost: "Too slow! Another race?",
    free: "I knew you would jump in for me!"
  },
  {
    piece: "bishop",
    letter: "B",
    name: "Bishop Murk",
    place: "Foggy Marsh",
    elo: 900,
    style: "none",
    hi: "Your bishop belongs to the fog now. Win, and I let it go.",
    won: "The fog lifts. Your bishop is free.",
    lost: "You got lost in the fog. Come back in.",
    free: "I can see the sun again. Thank you!"
  },
  {
    piece: "rook",
    letter: "R",
    name: "Old Stonewall",
    place: "Crumble Keep",
    elo: 1200,
    style: "none",
    hi: "Nobody gets past me. Nobody.",
    won: "Crack! My wall is down.",
    lost: "Still standing. Want another go?",
    free: "Solid work, captain. I missed the sea."
  },
  {
    piece: "queen",
    letter: "Q",
    name: "Queen Ember",
    place: "Ember Peak",
    elo: 1500,
    style: "gambit",
    hi: "Careful, captain. I play with fire.",
    won: "My fire is out. Take your queen and go.",
    lost: "Burned! Cool down and try again.",
    free: "Well played! Only our king is missing now."
  },
  {
    piece: "king",
    letter: "K",
    name: "The Storm King",
    place: "Storm Rock",
    elo: 1800,
    style: "none",
    hi: "You came all this way to lose? Let it thunder!",
    won: "The storm is over. The sea is yours.",
    lost: "I win. But no storm lasts forever.",
    free: "The whole crew is back. Thank you, captain!"
  }
];
var bossElo = (i, easier = 0) => Math.max(100, STORY[i].elo - 200 * Math.max(0, easier | 0));
var easierBy = (i, elo) => Math.ceil((STORY[i].elo - elo) / 200);
function islandsWon(wins, have = 0) {
  let n = Math.max(0, Math.min(STORY.length, have | 0));
  while (n < STORY.length && wins.some((w) => w.i === n && w.elo === bossElo(n, easierBy(n, w.elo)))) n++;
  return n;
}

// ../src/elo-find.js
var GRID = Array.from({ length: 28 }, (_, i) => 100 + 100 * i);
var MIN_MOVES = 8;
var LAST_GAMES = 12;
var validRecord = (r) => !!r && [1, 2, 3].includes(r.v) && Array.isArray(r.ll) && r.ll.length === GRID.length && r.ll.every(Number.isFinite) && [r.n, r.lv, r.k].every(Number.isFinite);
var counts = (record, termination) => validRecord(record) && record.k > 0 && (record.n >= MIN_MOVES || termination === "Checkmate");

// ../src/weak-play.js
var AIM = [[100, 100], [400, 420], [1e3, 1220], [1600, 2070], [2200, 2700]];
var ECHO_AIM = [...AIM.slice(0, -1), [1900, 2385], [2200, 2460], [2800, 2900]];

// ../src/legends.js
var LEGENDS = {
  tal: {
    name: "Mikhail Tal",
    bot: "Tal bot",
    style: "Attacks and sacrifices",
    text: "Gives up pieces to get at your king. Stay calm and count.",
    fact: "Born in Riga, Latvia. World champion in 1960, at 23."
  },
  capablanca: {
    name: "Jos\xE9 Ra\xFAl Capablanca",
    bot: "Capablanca bot",
    style: "Trades into endgames",
    text: "Swaps the pieces off and wins the simple position.",
    fact: "Born in Havana, Cuba. World champion from 1921 to 1927."
  },
  morphy: {
    name: "Paul Morphy",
    bot: "Morphy bot",
    style: "Fast and open",
    text: "Brings every piece out quickly and opens lines.",
    fact: "Born in New Orleans, USA. The best player of the late 1850s."
  }
};

// ../src/ladder-data.js
var RUNGS = [
  { elo: 200, icon: "\u{1F41B}", name: "Wiggly Worm", desc: "Still learning how the pieces move." },
  { elo: 400, bot: "rio", desc: "Often leaves pieces hanging. Punish every mistake!" },
  { elo: 600, icon: "\u{1F422}", name: "Steady Shelly", desc: "Slow and careful, but misses tactics." },
  { elo: 800, icon: "\u{1F98A}", name: "Foxy Finn", desc: "Sets little traps. Watch for forks." },
  { elo: 1e3, bot: "sam", desc: "Moves instantly. Keep your nerve." },
  { elo: 1200, icon: "\u{1F989}", name: "Wise Willow", desc: "Knows the openings and develops well." },
  { elo: 1300, bot: "gabi", desc: "Loves gambits and sacrifices." },
  { elo: 1500, bot: "fio", desc: "Castles early and waits for your mistakes." },
  { elo: 1700, bot: "ash", desc: "Throws everything at your king." },
  { elo: 1800, bot: "edie", desc: "Trades down and grinds endgames." },
  { elo: 2e3, icon: "\u{1F43A}", name: "Lone Wolf", desc: "A strong club player. Few mistakes." },
  { elo: 2200, icon: "\u{1F985}", name: "Eagle Eye", desc: "Sees tactics from far away." },
  { elo: 2400, bot: "pax", desc: "Very strong, calm and principled." },
  { elo: 2600, icon: "\u{1F409}", name: "The Dragon", desc: "Grandmaster strength." },
  { elo: 2800, icon: "\u{1F451}", name: "The Champion", desc: "The top of the ladder. Beat this and you\u2019ve climbed it all." }
];

// ../src/past-names.js
var PAST = {
  start: { name: "When you started", bot: "You, when you started" },
  half: { name: "Halfway", bot: "You, halfway to today" },
  now: { name: "You today", bot: "You, today" }
};

// ../src/bot-name.js
function beatenName(preset, ex = {}) {
  const n = /^e(\d+)$/.exec(preset || ""), elo = n ? ` (${n[1]})` : "";
  if (ex.find) return `Echo${preset === "max" ? " (3500)" : elo}`;
  if (PAST[ex.past]) return "my past self" + elo;
  if (ex.opponent) return "a friend";
  const rung = Number.isInteger(ex.ladder) ? RUNGS[ex.ladder] : null;
  const name = ex.bot === "coach" ? ex.coachName : BOTS[ex.bot] ? BOTS[ex.bot].name : rung && !rung.bot ? rung.name : STORY[ex.story] ? STORY[ex.story].name : LEGENDS[ex.legend] ? "the " + LEGENDS[ex.legend].bot : null;
  return name ? name + elo : preset === "max" ? "Stockfish Max" : elo ? "Stockfish" + elo : "Stockfish";
}
var rivalOf = (preset, ex) => {
  const s = beatenName(preset, ex || {}).replace(/^the /, "");
  return /^Stockfish/.test(s) ? s.replace(/[()]/g, "") : s;
};

// ../src/text-check.js
var RUDE_START = /^(fuck|motherfuck|shit(?!al|ij|an|ik|iz|es|ha|la|ol|tu)|bullshit|bitch|cunt|nigger|nigga|faggot|whore(?!al|gret|mem)|slut(?!sk)|rapist|porn(?!ima(?!ge)|ch|th|pi|sa|si|na|ti|wa)|penis(?!ola|cola)|vagina|pussy|asshole|arsehole|dickhead|wanker|twat|retard|chutiya|chutiye|madarchod|maderchod|behenchod|bhenchod|benchod|bhosdi|bhosadi|gandu(?!ri)|lavde|lawde(?!n)|arschloch|hurensohn|fotze|wichser|schlampe|vaffanculo|stronz[oaie]|puttan[ae])/;
var RUDE_LETTERS = new RegExp("\u091A\u0942\u0924\u093F\u092F|\u091A\u0941\u0924\u093F\u092F|\u092E\u093E\u0926\u0930\u091A\u094B|\u092C\u0939\u0928\u091A\u094B|\u092C\u0939\u0947\u0928\u091A\u094B|\u092D\u0947\u0928\u091A\u094B|\u092D\u094B\u0938\u0921|\u092D\u094B\u0938\u0921\u0940|\u0917\u093E\u0902\u0921\u0942|\u0917\u093E\u0923\u094D\u0921\u0942|\u0932\u094C\u0921\u093C|\u0930\u0902\u0921\u0940|\u0BAA\u0BC1\u0BA3\u0BCD\u0B9F\u0BC8|\u0BA4\u0BC7\u0BB5\u0B9F\u0BBF\u0BAF\u0BBE|\u0BA4\u0BC7\u0BB5\u0BBF\u0B9F\u0BBF\u0BAF\u0BBE|\u0B93\u0BA4\u0BCD\u0BA4\u0BBE|\u0B95\u0BC2\u0BA4\u0BBF".normalize("NFKD"));
var RUDE_WORD = /* @__PURE__ */ new Set(["fuk", "fck", "fuc", "fag", "rape", "raped", "cock", "dick", "ass", "cum", "sex", "sexy", "nude", "nudes", "kys", "stfu", "wtf", "hoe", "randi", "bastard", "nazi", "nazis", "hitler"]);
var LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s", "!": "i" };
var unleet = (w) => w.replace(/[013457@$!]/g, (c) => LEET[c]);
var ZEROS = [1632, 1776, 2406, 2534, 2662, 2790, 2918, 3046, 3174, 3302, 3430, 3664, 3792, 3872, 4160];
var plainDigits = (t) => t.replace(/[^\x00-\u065f]/g, (c) => {
  const n = c.charCodeAt(0), z = ZEROS.find((z2) => n >= z2 && n < z2 + 10);
  return z ? String(n - z) : c;
});
var A_DATE = /(?<![\d.-])(?:(?:0?[1-9]|[12]\d|3[01])([.-])(?:0?[1-9]|1[0-2])\1(?:1[5-9]|20)?\d\d|(?:1[5-9]|20)\d\d([-.])(?:0?[1-9]|1[0-2])\2(?:0?[1-9]|[12]\d|3[01]))(?!\d|[.-]\d)/g;
var twoRatings = (n) => {
  const m = n.trim().match(/^([1-9]\d{2,3})[\s-]+([1-9]\d{2,3})\D*$/);
  return !!m && m[1] <= 3500 && m[2] <= 3500 || /^[12]\d{3}(?:[\s-]+[12]\d{3})+\D*$/.test(n.trim());
};
var CHESS_NUMBERS = /(?<![\d-])(?:1-0|0-1|1\/2-1\/2)(?![\d-])|(?<![\d-])0-0(?:-0)?(?![\d-])|(?<![\d.])(?:[+-]\d{1,2}|0)\.\d{1,2}(?![\d.])|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2},? 20\d\d\b/g;
var OTHER_NUMBERS = /\bfide(?: id)?(?: is)?[:# ]{1,3}\d{5,8}(?!\d| ?-?\d)|(?<![\d.])(?:(?:0?[1-9]|[12]\d|3[01])\.(?:0?[1-9]|1[0-2])\.(?:,? +|$)){2,}(?!\d)/g;
var counting = (n) => {
  const l = (n.match(/\d+/g) || []).map(Number);
  return l.length > 3 && l.every((x, i) => !i || x === l[i - 1] + 1);
};
var DIGIT_WORDS = /(?:\b(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|double|triple)\b[\s,.-]*){7,}/;
var DOT = String.raw`\s*[([{]?\s*\bdot\b\s*[)\]}]?\s*`;
var MAIL = "gmail|yahoo|hotmail|outlook|icloud|rediffmail|protonmail";
var WORDY_EMAIL = new RegExp(String.raw`\w${DOT}(?:com|net|org|edu|co)\b|[([{]\s*at\s*[)\]}]\s*\w+[.\s]|@\s*(?:${MAIL})\b|\bat\s+(?:gmail|yahoo|hotmail|rediffmail)\b(?!!)|\b(?:gmail|hotmail|rediffmail)\b|डॉट\s*कॉम|जीमेल`);
var APPS = /\b(?:whats ?app|instagram|snap ?chat|telegram|discord|facebook|tik ?tok|wechat)\b|\b(?:on|my|your|have) we chat\b|\binsta\b(?!\W*(?:win|won|mate|loss|lose|lost|move|resign|draw|kill|queen|premove))|\b(?:me|add|you|u|talk|chat) on snap\b|\bsnap ?id\b|\big\s*[:=@]|व्हाट्सऐप|व्हाट्सएप|वॉट्सऐप|इंस्टाग्राम/;
var RUDE_SHORT = /^(?:f+k+(?:u|n|in|ing|er|ed)?|fck(?:u|n|in|ing|er|ed)|fcuk\w*|fvck\w*|fuxk|phuck\w*|fuq|sht|shyt|btch|bytch|biatch|cnut|azzhole|mofo|gtfo|bsdk)$/;
var RUDE_WHOLE = /* @__PURE__ */ new Set(["fuck", "fucks", "fucked", "fucker", "fuckers", "fucking", "fuckyou", "fuckoff", "motherfucker", "shit", "shits", "shitty", "bullshit", "bitch", "bitches", "cunt", "cunts", "nigger", "niggers", "nigga", "niggas", "faggot", "asshole", "assholes", "dickhead", "pussy", "chutiya", "chutiye", "madarchod", "behenchod", "bhenchod", "bhosdike", "gandu"]);
var LOOKALIKE = { \u0430: "a", \u0435: "e", \u043E: "o", \u0440: "p", \u0441: "c", \u0443: "y", \u0445: "x", \u0456: "i", \u043A: "k", \u0442: "t", \u043D: "h", \u0455: "s", \u03B1: "a", \u03B5: "e", \u03BF: "o", \u03B9: "i", \u03BA: "k", \u03C4: "t", \u03C5: "u" };
var sameLetters = (t) => t.replace(/[a-z\u0370-\u03ff\u0400-\u04ff]+/g, (w) => /[a-z]/.test(w) ? w.replace(/[^a-z]/g, (c) => LOOKALIKE[c] || c) : w);
var squeeze = (w) => [w, w.replace(/(.)\1+(?!$)|([^s])\2+$/g, "$1$2")];
function disguised(plain2) {
  const parts2 = plain2.split(/\s+/);
  const pieces = [], said2 = [];
  for (const p of parts2) {
    if (/^[a-h][1-8][+#!?.,]*$|\d\.|\d\d/.test(p)) {
      pieces.push(null);
      said2.push("");
      continue;
    }
    const w = unleet(p.replace(/^[^a-z0-9@$!]+|[^a-z0-9@$]+$/g, "")).replace(/[^a-z]/g, "");
    if (w) {
      pieces.push(w);
      said2.push(p.replace(/^[^a-z0-9@$!]+|[^a-z0-9@$]+$/g, ""));
    }
    if (ENDS2.test(p)) {
      pieces.push(null);
      said2.push("");
    }
  }
  for (let i = 0; i < pieces.length; i++) for (let j = i, w = ""; j < pieces.length && pieces[j] && w.length < 24; j++) {
    w += pieces[j];
    if (j > i && squeeze(w).some((x) => RUDE_WHOLE.has(x)) && !innocent(said2.slice(i, j + 1))) return true;
  }
  if ((plain2.match(/[a-z]+/g) || []).some((w) => RUDE_ANYWHERE.test(w))) return true;
  return parts2.some((p) => {
    const w = p.replace(/^[^a-z]+|[^a-z]+$/g, "");
    if (RUDE_SHORT.test(w.replace(/[^a-z]/g, ""))) return true;
    if (!/^[a-z]+(?:[*#%&•|]+[a-z]+)+$/.test(w)) return false;
    const hidden = new RegExp("^" + w.replace(/[*#%&•|]+/g, (m) => `[a-z]{${m.length},${m.length + 1}}`) + "$");
    return [...RUDE_WHOLE].some((x) => hidden.test(x));
  });
}
var innocent = (run) => run.includes("and") || /^(shh+ its?|bulls hits?|\d+ hits?)$/.test(run.join(" "));
var ENDS2 = /^(bit|sh+|gg|bulls)[,.;:!?]+$/;
var rudeWord = (w) => [w, w.replace(/(.)\1+/g, "$1"), w.replace(/(.)\1{2,}/g, "$1$1")].some((x) => RUDE_WORD.has(x) || RUDE_START.test(x));
function roomTextProblem(text3) {
  text3 = text3.replace(/(?<![\p{L}\p{N}])FK(?= (?!(?:You|U|Ya|Off|Him|Her|Them|This|That|It|Me|My|All|The|Your|Yourself)(?!\p{L}))\p{Lu}\p{Ll}+)/gu, " ").replace(/(?<![\p{L}\p{N}&*])(?!F&[KUCQ])[A-Z]&[A-Z](?![\p{L}\p{N}&*])/gu, " ").replace(/\b(who)['’]re\b/gi, "$1 are");
  const plain2 = sameLetters(plainDigits(text3.normalize("NFKD").replace(/[\u0300-\u036f\u200b-\u200f\u2060\ufeff\ufe0f\u20e3]/g, "").toLowerCase())).replace(/(?<=\d{4})[,_/](?=\d{4})/g, " ");
  if (RUDE_LETTERS.test(plain2) || /\bkill (?:yo)?ur ?self\b/.test(plain2)) return "Please use kind words here.";
  if (/https?:|www\.|\b[a-z0-9-]+\.(com|net|org|io|gg|tv|app|dev|xyz|link|ly|info|site|online|shop|co\.[a-z]{2})\b|\b(wa|t)\.me\b|\byoutu\.be\b|\b[a-z0-9-]+\.[a-z]{2,}\/\S/.test(plain2.replace(/\b(https?:\/\/)?(www\.)?checkblitz\.com\b/g, ""))) return "Links to other websites can\u2019t be sent here.";
  if (/[^\s@]+@[^\s@]+\.[a-z]{2,}/.test(plain2) || WORDY_EMAIL.test(plain2) || DIGIT_WORDS.test(plain2) || (plain2.replace(A_DATE, " | ").replace(CHESS_NUMBERS, " | ").replace(OTHER_NUMBERS, " | ").match(/(?:\d[\s().-]*){8,}/g) || []).some((n) => !twoRatings(n) && !counting(n))) return "To keep everyone safe, please don\u2019t share phone numbers or email addresses.";
  if (APPS.test(plain2) || APPS.test(plain2.replace(/[a-z013457@$!]{6,}/g, unleet))) return "To keep everyone safe, please don\u2019t share accounts on other apps. Chat here instead.";
  const words2 = plain2.split(/\s+/).flatMap((w) => {
    const bare = w.replace(/^[^a-z0-9@$]+|[^a-z0-9@$]+$/g, "");
    return [bare.replace(/[^a-z]/g, ""), /[a-z@$]/.test(bare) ? unleet(bare).replace(/[^a-z]/g, "") : ""];
  });
  for (const run of plain2.match(/(?:\b[a-z]\b[^a-z0-9]*){3,}/g) || []) {
    const w = run.replace(/[^a-z]/g, "");
    for (let i = 0; i < w.length - 2; i++) words2.push(w.slice(i));
  }
  return words2.some(rudeWord) || disguised(plain2) ? "Please use kind words here." : null;
}
var RUDE_ANYWHERE = /fuck|(?<!gam|rab|hob|or|\blu)bitch|(?<!s)nigger|(?<!un)nigga|faggot|whore(?!al|gret|mem)|madarchod|maderchod|behenchod|bhenchod|chutiya|chutiye|bhosdi/;
var ALSO_NAMES = /* @__PURE__ */ new Set(["dick", "randi", "hoe"]);
var nameWords = (n) => n.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[\s_-]+/).filter(Boolean);
var STAFF_WORD = /^(admins?|administrators?|moderators?|sysadmin|webmaster)$/;
var STAFF_NAME = /checkb[li]itz|^admin|^(the|chess|site|help|official)?(support|staff|helpdesk|owner)(team)?$/;
function nameProblem(name, staff = false) {
  const all = nameWords(name), words2 = all.flatMap((w) => w.split(/\d+/)).filter(Boolean), leet = all.filter((w) => /[a-z]/.test(w)).map(unleet);
  const flat = words2.join(""), flatLeet = leet.join("");
  if ([flat, flatLeet].some((w) => RUDE_ANYWHERE.test(w)) || words2.some((w) => !ALSO_NAMES.has(w) && rudeWord(w)) || leet.some((w) => !ALSO_NAMES.has(w) && rudeWord(w))) return "Please choose a kinder username.";
  if (/\d{10}/.test(name.replace(/[_-]/g, ""))) return "To keep you safe, please don\u2019t use a phone number as your username.";
  if (!staff && (words2.some((w) => STAFF_WORD.test(w)) || leet.some((w) => STAFF_WORD.test(w)) || STAFF_NAME.test(flat) || STAFF_NAME.test(flatLeet))) return "That username sounds like the people who run CheckBlitz. Please choose another one.";
  return null;
}
function tourNameProblem(name) {
  const plain2 = name.toLowerCase();
  return roomTextProblem(name) || (/check ?blitz/.test(plain2) && /\b(official|admins?|staff|team|support)\b/.test(plain2) ? "That name sounds like CheckBlitz runs this tournament. Please choose another one." : null);
}

// ../src/brilliant-count.js
var BACK = "rnbqkbnr";
var REST = "/pppppppp/8/8/8/8/PPPPPPPP/";
var STANDARD = BACK + REST + BACK.toUpperCase();
var OWN_START = {
  pawnsonly: "4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3",
  noqueens: "rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR",
  rooksonly: "r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R",
  minorsonly: "1nb1kbn1/pppppppp/8/8/8/8/PPPPPPPP/1NB1KBN1"
};
var LESS = ["1nbqkbnr", "r1bqkbnr", "rn1qkbnr", "rnb1kbnr"];
var ODDS_START = {
  white: [...LESS.map((r) => r + REST + BACK.toUpperCase()), STANDARD.replace("pppppppp", "ppppp1pp")],
  black: [...LESS.map((r) => BACK + REST + r.toUpperCase()), STANDARD.replace("PPPPPPPP", "PPPPP1PP")]
};
var shuffled = (board) => {
  const top = board.slice(0, 8);
  return [...top].sort().join("") === "bbknnqrr" && board === top + REST + top.toUpperCase();
};
function usualStart(variant, fen, player) {
  const [place, turn] = String(fen || "").split(" "), board = place.replace(/\[.*$/, "");
  if (variant === "horde" || variant === "racingkings") return true;
  if (turn !== "w" || /\[.+\]/.test(place)) return false;
  if (/960$/.test(variant)) return shuffled(board);
  if (OWN_START[variant]) return board === OWN_START[variant];
  return board === STANDARD || variant === "standard" && (ODDS_START[player] || []).includes(board);
}

// ../src/ask-coach-server.js
var MOST = 3e3;
var NORMAL = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w ";
var OLD_BOTS = { beginner: 900, casual: 1320, intermediate: 1600, club: 1900, master: 2300, grandmaster: 2700, max: 3200 };
var TABLE2 = "CREATE TABLE IF NOT EXISTS coach_checks (user_id INTEGER NOT NULL, game_id INTEGER NOT NULL, data TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, game_id))";
var ready3 = false;
async function ensure(env) {
  if (!ready3) {
    await env.DB.prepare(TABLE2).run();
    ready3 = true;
  }
}
var FIELDS = ["opponent", "bot", "coachName", "ladder", "story", "legend", "past", "find", "bf", "fix", "takebacks", "hints", "coach", "evalShown", "odds", "resumedAt", "ended"];
var field = (f) => f === "find" ? `json_type(j, '$.find') = 'object' AS x_find` : `json_extract(j, '$.${f}') AS x_${f}`;
var usable = (g) => g.variant === "standard" && g.start_fen.startsWith(NORMAL) && g.ply_count >= 10 && !g.x_fix && !g.x_bf;
function labels(g, pro) {
  if (g.brilliant === null) return void 0;
  let c = null;
  try {
    c = JSON.parse(g.counts);
  } catch (e) {
  }
  const lab = { great: g.great, ...c, brilliant: g.brilliant };
  if (!pro) {
    delete lab.brilliant;
    delete lab.speculative;
  }
  return { ...Object.fromEntries(Object.entries(lab).filter(([, n]) => n > 0)), ...c ? { all: 1 } : {} };
}
var MOVES_OF = 1e3;
async function coachMoves(env, user) {
  const { results } = await env.DB.prepare(`SELECT id, moves, player_color AS color, CAST(json_extract(j, '$.resumedAt') AS INTEGER) AS start FROM (
      SELECT id, created_at, moves, player_color, start_fen, CASE WHEN json_valid(extra) THEN extra ELSE '{}' END AS j FROM games WHERE user_id = ?1 AND variant = 'standard' AND ply_count > 0 ORDER BY created_at DESC, id DESC LIMIT ${MOVES_OF})
    WHERE substr(start_fen, 1, ${NORMAL.length}) = '${NORMAL}' AND json_extract(j, '$.fix') IS NULL ORDER BY created_at DESC, id DESC`).bind(user.id).all();
  return results.map(({ start, ...g }) => ({ ...g, from: start > 0 ? start : 0 }));
}
async function coachGames(env, user, pro) {
  await ensure(env);
  const { results } = await env.DB.prepare(`SELECT g.*, c.data AS checked, rc.brilliant, rc.great, rc.counts, ${FIELDS.map(field).join(", ")} FROM (
      SELECT id, created_at, variant, start_fen, substr(moves, 1, ${FIRST_PLIES * 6}) AS moves, player_color, preset, result, termination, time_control, ply_count, CASE WHEN json_valid(extra) THEN extra ELSE '{}' END AS j
      FROM games WHERE user_id = ?1 ORDER BY created_at DESC, id DESC LIMIT ${MOST + 1}) g
    LEFT JOIN coach_checks c ON c.user_id = ?1 AND c.game_id = g.id LEFT JOIN review_counts rc ON rc.user_id = ?1 AND rc.game_id = g.id ORDER BY g.created_at DESC, g.id DESC`).bind(user.id).all();
  return { more: results.length > MOST, ...pro ? {} : { locked: true }, games: results.slice(0, MOST).map((g) => {
    const ex = Object.fromEntries(FIELDS.map((f) => [f, g["x_" + f] === null ? void 0 : g["x_" + f]])), can = usable(g);
    const level = OLD_BOTS[g.preset] || (/^e\d+$/.test(g.preset || "") ? +g.preset.slice(1) : null);
    let check;
    try {
      check = can && g.checked ? JSON.parse(g.checked) : void 0;
    } catch (e) {
    }
    return {
      id: g.id,
      t: Number.isInteger(ex.ended) && ex.ended > 0 && ex.ended < g.created_at ? ex.ended : g.created_at,
      variant: g.variant,
      color: g.player_color,
      result: g.result,
      end: g.termination,
      tc: g.time_control,
      plies: g.ply_count,
      lab: labels(g, pro),
      friend: !!ex.opponent,
      against: ex.opponent || (g.preset ? rivalOf(g.preset, ex) : null),
      level,
      uneven: (ex.odds || "none") !== "none" || !usualStart(g.variant, g.start_fen, g.player_color) || void 0,
      helped: !!(ex.takebacks || ex.hints || ex.coach || ex.evalShown || ex.fix),
      can,
      check,
      // For the openings. A game that went on after a take-back from its end is there twice.
      opens: can && !ex.resumedAt || void 0,
      moves: can ? g.moves.split(" ").slice(0, FIRST_PLIES).join(" ") : void 0
    };
  }) };
}
var FEN = /^[1-8pnbrqkPNBRQK\/]{15,72} [wb] - (-|[a-h][36]) 0 1$/;
var WORTH = { win: 2, draw: 1, loss: 0 };
function clean2(b, plies) {
  const ply = (n) => Number.isInteger(n) && n >= 0 && n < plies;
  if (!Array.isArray(b.m) || b.m.length > 40 || !b.m.every((x) => Array.isArray(x) && x.length === 2 && ply(x[0]) && Object.hasOwn(KINDS, x[1]))) return null;
  const t = b.tb;
  if (t === null || t === "later") return { m: b.m, tb: t };
  if (!t || typeof t !== "object") return null;
  if (t.ok === 1) return { m: b.m, tb: { ok: 1 } };
  return ply(t.at) && WORTH[t.had] > WORTH[t.got] && FEN.test(t.fen) ? { m: b.m, tb: { at: t.at, had: t.had, got: t.got, fen: t.fen } } : null;
}
async function saveCheck(env, user, b) {
  await ensure(env);
  const g = await env.DB.prepare(`SELECT id, variant, start_fen, ply_count, json_extract(j, '$.fix') AS x_fix, json_extract(j, '$.bf') AS x_bf
    FROM (SELECT *, CASE WHEN json_valid(extra) THEN extra ELSE '{}' END AS j FROM games WHERE id = ? AND user_id = ?)`).bind(Number.isInteger(b.id) ? b.id : 0, user.id).first();
  if (!g) return "Not your game.";
  const data = usable(g) && clean2(b, g.ply_count);
  if (!data) return "Bad check.";
  await env.DB.prepare("INSERT INTO coach_checks (user_id, game_id, data, t) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, game_id) DO UPDATE SET data = excluded.data, t = excluded.t").bind(user.id, g.id, JSON.stringify(data), Date.now()).run();
  return null;
}
async function famousLike(env, line) {
  if (!/^[a-hKQRBNOx1-8=+#-]+( [a-hKQRBNOx1-8=+#-]+){3,29}$/.test(line)) return null;
  const want = line.split(" "), begin = want.slice(0, 4).join(" ");
  const { results } = await env.DB.prepare("SELECT id, white, black, year, result, moves FROM db_games WHERE source = 'famous' AND white NOT IN ('', '?') AND black NOT IN ('', '?') AND moves >= ?1 AND moves < ?2").bind(begin + " ", begin + "!").all();
  let best2 = null, most = 0;
  for (const g of results) {
    const m = g.moves.split(" ");
    let n = 0;
    while (n < want.length && m[n] === want[n]) n++;
    if (n > most) {
      most = n;
      best2 = g;
    }
  }
  return best2 && { id: best2.id, white: best2.white, black: best2.black, year: best2.year, plies: most };
}
var SHOWN = 6;
var SOURCES = "source IN ('famous', 'broadcast') AND white NOT IN ('', '?') AND black NOT IN ('', '?')";
var LINE = /^[a-hKQRBNOx1-8=+#-]+( [a-hKQRBNOx1-8=+#-]+){0,29}$/;
var plain = (s) => String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
var said = (n) => String(n || "").replace(/^([^,]+),\s*(.+)$/, "$2 $1").trim();
var NICK = { bobby: "robert" };
var parts = (n) => {
  const p = plain(said(n)).split(" "), last = p.pop();
  return { last, first: p.length ? (NICK[p[0]] || p[0])[0] : "" };
};
var row = (g) => ({ id: g.id, white: said(g.white), black: said(g.black), year: g.year, result: g.result });
var best = (list) => [...list].sort((a, b) => (b.source === "famous") - (a.source === "famous") || (b.white_elo || 0) + (b.black_elo || 0) - ((a.white_elo || 0) + (a.black_elo || 0))).slice(0, SHOWN).map(row);
async function openingGames(env, line) {
  if (!LINE.test(line)) return null;
  const { results } = await env.DB.prepare(`SELECT id, source, white, black, white_elo, black_elo, year, result FROM db_games WHERE (moves = ?1 OR (moves >= ?2 AND moves < ?3)) AND ${SOURCES}`).bind(line, line + " ", line + "!").all();
  const n = (r) => results.filter((g) => g.result === r).length;
  return { n: results.length, white: n("1-0"), draw: n("1/2-1/2"), black: n("0-1"), games: best(results) };
}
function playerGames(list, asked) {
  const words2 = plain(asked).split(" ").filter(Boolean).slice(0, 5);
  if (!words2.length || words2.join("").length < 2) return null;
  const named = (n) => n && n !== "?", results = list.filter((g) => named(g.white) && named(g.black));
  const players = /* @__PURE__ */ new Map(), alone = [], full = /* @__PURE__ */ new Map();
  const add = (k, g, side) => {
    const p = players.get(k) || { names: /* @__PURE__ */ new Map(), list: [] }, name = said(g[side]);
    p.names.set(name, (p.names.get(name) || 0) + 1);
    p.list.push({ ...g, side });
    players.set(k, p);
  };
  for (const g of results) for (const side of ["white", "black"]) {
    const { last, first } = parts(g[side]);
    if (!first) {
      alone.push([last, g, side]);
      continue;
    }
    const k = last + " " + first, at2 = g.source + " " + last;
    if (!full.has(at2)) full.set(at2, /* @__PURE__ */ new Set());
    full.get(at2).add(k);
    add(k, g, side);
  }
  for (const [last, g, side] of alone) {
    const same2 = [...full.get(g.source + " " + last) || []];
    add(same2.length === 1 ? same2[0] : last, g, side);
  }
  for (const [k, p] of players) {
    const names = [...p.names].map(([name]) => plain(name).split(" "));
    if (!names.some((have) => words2.every((w) => have.some((h) => h.startsWith(w))))) {
      players.delete(k);
      continue;
    }
    p.exact = names.some((have) => have.join(" ") === words2.join(" "));
    p.name = [...p.names].sort((a, b) => b[0].includes(" ") - a[0].includes(" ") || b[1] - a[1])[0][0];
  }
  const found = [...players.values()].sort((a, b) => b.list.length - a.list.length), one = found.length === 1 ? found[0] : words2.length > 1 && found.find((p) => p.exact);
  if (!one) return { names: found.slice(0, 8).map((p) => ({ name: p.name, n: p.list.length })) };
  const won = (g) => g.result === (g.side === "white" ? "1-0" : "0-1"), drawn = (g) => g.result === "1/2-1/2";
  const win = one.list.filter(won).length, draw = one.list.filter(drawn).length;
  return { name: one.name, n: one.list.length, win, draw, loss: one.list.length - win - draw, games: best(one.list) };
}
async function gameGoing(env, user, t = Date.now()) {
  const g = await env.DB.prepare(`SELECT id FROM online_games WHERE status = 'active' AND (white_id = ?1 OR black_id = ?1) AND CASE WHEN base_ms > 0 AND turn_since IS NOT NULL
    THEN ?2 - turn_since < CASE WHEN length(moves) = 0 OR (length(moves) - length(replace(moves, ' ', ''))) % 2 = 1 THEN white_ms ELSE black_ms END ELSE ?2 - updated_at < 259200000 END LIMIT 1`).bind(user.id, t).first();
  return g ? "/play/" + g.id : null;
}
var told = (g) => ({ ...row(g), date: /^\d{4}(\.\d\d){0,2}$/.test(g.date || "") ? g.date : g.year ? String(g.year) : null, event: g.event || "", site: g.site || "", moves: g.moves });
var spoken = (name) => plain(said(name)).split(" ");
var isIt = (name, words2) => {
  const have = spoken(name);
  return words2.every((w) => have.some((h) => h === w || w.length > 3 && h.startsWith(w) || Object.hasOwn(NICK, w) && h === NICK[w]));
};
var words = (q) => plain(q).split(" ").filter(Boolean).slice(0, 5);
async function pairGames(env, list, a, b, year) {
  const A = words(a), B = words(b);
  if (!A.length || !B.length || A.join("").length < 2 || B.join("").length < 2) return null;
  const ids = list.filter((g) => g.white && g.black && (!year || g.year === year) && (isIt(g.white, A) && isIt(g.black, B) || isIt(g.white, B) && isIt(g.black, A))).map((g) => g.id).slice(0, 90);
  if (!ids.length) return { n: 0, games: [], people: isPlayer(list, a) && isPlayer(list, b) };
  const { results: fit } = await env.DB.prepare(`SELECT id, source, white, black, year, result, date, event, site, moves FROM db_games WHERE id IN (${ids.map(() => "?").join(", ")})`).bind(...ids).all();
  const by = /* @__PURE__ */ new Map();
  for (const g of fit) {
    const k = g.moves.split(" ").slice(0, 30).join(" "), had = by.get(k);
    if (!had || (g.date || "").length > (had.date || "").length || (g.date || "").length === (had.date || "").length && (g.event || "").length > (had.event || "").length) by.set(k, g);
  }
  const out = [...by.values()].sort((x, y) => (x.date || String(x.year || 9999)).localeCompare(y.date || String(y.year || 9999)) || x.id - y.id);
  return { n: out.length, games: out.slice(0, 40).map(told) };
}
var isPlayer = (list, name) => {
  const w = words(name);
  return !!w.length && w.join("").length > 2 && list.some((g) => [g.white, g.black].some((p) => p && isIt(p, w) && spoken(p).some((h) => h === w[w.length - 1] || Object.hasOwn(NICK, w[w.length - 1]) && h === NICK[w[w.length - 1]])));
};
async function gamesWith(env, line) {
  if (!/^[a-hKQRBNOx1-8=+#-]+( [a-hKQRBNOx1-8=+#-]+){5,399}$/.test(line)) return null;
  const first = line.split(" ", 2).join(" ");
  const { results } = await env.DB.prepare(`SELECT id, source, white, black, year, result, date, event, site, moves FROM db_games WHERE moves >= ?3 AND moves < ?4 AND ${SOURCES} AND substr(replace(replace(moves, '+', ''), '#', '') || ' ', 1, ?1) = ?2 ORDER BY year, id LIMIT 200`).bind(line.replace(/[+#]/g, "").length + 1, line.replace(/[+#]/g, "") + " ", first + " ", first + "!").all();
  return { n: results.length, games: results.slice(0, SHOWN).map(told) };
}
async function moveCount(env, san) {
  if (!/^([KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h](x[a-h])?[1-8](=[QRBN])?|O-O(-O)?)$/.test(san)) return null;
  const r = await env.DB.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(instr(replace(replace(' ' || moves || ' ', '+', ''), '#', ''), ?1) > 0), 0) AS n FROM db_games WHERE ${SOURCES}`).bind(` ${san} `).first();
  return { all: r.total, n: r.n };
}
var NO_ANSWER = "CREATE TABLE IF NOT EXISTS coach_unanswered (q TEXT PRIMARY KEY, n INTEGER NOT NULL, t INTEGER NOT NULL)";
var KEPT = 1e3;
var tidy = (q) => String(q || "").replace(/[\u0000-\u001f<>]/g, " ").replace(/ +/g, " ").trim();
async function keepQuestion(env, q) {
  const text3 = tidy(q).toLowerCase();
  if (text3.length < 4 || text3.length > 120 || /@|https?:|www\.|\d{5}/.test(text3) || roomTextProblem(text3)) return false;
  await env.DB.prepare(NO_ANSWER).run();
  await env.DB.prepare("INSERT INTO coach_unanswered (q, n, t) VALUES (?1, 1, ?2) ON CONFLICT (q) DO UPDATE SET n = n + 1, t = ?2").bind(text3, Date.now()).run();
  if (Math.random() < 0.05) await env.DB.prepare(`DELETE FROM coach_unanswered WHERE q NOT IN (SELECT q FROM coach_unanswered ORDER BY n DESC, t DESC LIMIT ${KEPT})`).run();
  return true;
}
async function unanswered(env) {
  await env.DB.prepare(NO_ANSWER).run();
  return (await env.DB.prepare("SELECT q, n, t FROM coach_unanswered ORDER BY n DESC, t DESC LIMIT 200").all()).results;
}
async function forgetQuestion(env, q) {
  await env.DB.prepare(NO_ANSWER).run();
  await env.DB.prepare("DELETE FROM coach_unanswered WHERE q = ?").bind(String(q || "")).run();
}

// ../src/report-replies.js
var SHOWN2 = "This is an automatic reply.";
function reportReply(reason, kind, blocked) {
  const it = kind === "club" ? "the club" : kind === "page" ? "this page" : "what happened";
  const said2 = {
    cheating: "A person will look at it. Winning a lot doesn\u2019t always mean cheating, so we check before we do anything.",
    username: "A person will look at the name.",
    behaviour: `A person will look at ${it}. ` + (kind === "player" && !blocked ? "You don\u2019t have to answer someone who is unkind, and you can block them. " : "") + "If anyone makes you feel unsafe, tell an adult you trust.",
    pretending: `A person will look at ${it}. Never give anyone your password or private details, whoever they say they are.`,
    other: `A person will look at ${it}.`
  }[reason];
  return `Your report was sent. ${said2}

${kind === "club" ? "Nobody in the club is" : "The player isn\u2019t"} told about your report. ${SHOWN2} You may not hear from us again about it.`;
}
var CONTACT = {
  help: ["Thank you for your question!", "It has arrived, and a person will read it."],
  bug: ["Thank you for telling us about this problem!", "Your message has arrived, and a person will read it. Until then, it can help to reload the page or try another browser."],
  idea: ["Thank you for your idea!", "It has arrived, and a person will read it. We can\u2019t build every idea, but we\u2019re glad to have them all."],
  payment: ["Thank you for your message!", "It has arrived, and a person will read it. If you have a receipt, keep it: the payment ID on it helps us find your payment. We never need your password or card number."],
  refund: ["Your refund request has arrived.", "A person will read it. If you left out your username or the date you paid, please send them in another message. The Refunds page, linked below, says how refunds work."],
  other: ["Thank you for your message!", "It has arrived, and a person will read it."]
};
function contactReply(topic2, username, email, ticket) {
  const [title, text3] = CONTACT[topic2];
  const here = `at the top of CheckBlitz when you\u2019re logged in as ${username}`;
  const back = username && email ? `If we have news for you, it will come to ${email} or show ${here}.` : username ? `If we have news for you, it will show ${here}.` : email ? `If we write back, it will be to ${email}.` : "You weren\u2019t logged in and didn\u2019t leave an email address, so we can\u2019t write back. If you\u2019d like an answer, log in or add your email address and send it again.";
  return { title, ticket, lines: [text3, back, SHOWN2] };
}

// ../src/complaint-email.js
var ADDRESS2 = "complaints@checkblitz.com";
var DAY4 = 864e5;
var KEEP_DAYS = 90;
var A_DAY = { sender: 5, all: 100 };
var TABLE3 = "CREATE TABLE IF NOT EXISTS complaint_emails (mail_hash TEXT PRIMARY KEY, t INTEGER NOT NULL, ticket TEXT NOT NULL, from_hash TEXT NOT NULL, replied INTEGER NOT NULL)";
function complaintReply(ticket) {
  return {
    subject: `We got your email (${ticket})`,
    text: `Hello,

Thank you for writing to CheckBlitz. Your email has arrived, and a person will read it.

Your ticket number is ${ticket}. If you write to us again about this, please include it.

We aim to settle every complaint within one month.

If you left any of these out, you can reply to this email and add them:
- your CheckBlitz username
- what happened, and when
- if it is about a payment: the date you paid and the payment ID on your receipt

Please never send us your password or card number. We don't need them.

This is an automatic reply.

CheckBlitz
https://checkblitz.com
`
  };
}
function fromMachine(from, headers) {
  const h = (name2) => (headers.get(name2) || "").trim();
  const [, name, domain] = /^(.*)@([^@]+)$/.exec(from.trim().toLowerCase()) || [];
  return !name || domain === "checkblitz.com" || /^(mailer-daemon|postmaster|(.*[-_.])?bounces?|(.*[-_.])?(no|do-?not|donot)[-_.]?reply)([-+=_.].*)?$/.test(name) || !/^(no\b.*)?$/i.test(h("auto-submitted")) || /\b(all|oof|autoreply)\b/i.test(h("x-auto-response-suppress")) || /\b(bulk|junk|list|auto_reply)\b/i.test(h("precedence")) || /^multipart\/report\b/i.test(h("content-type")) || ["list-id", "list-unsubscribe", "x-autoreply", "x-autorespond"].some((n) => headers.has(n));
}
async function complaintEmail(message, env, { now: now2, hash: hash2, ticketOf: ticketOf2, logError: logError2 }) {
  const log = (what, e) => logError2(env, "server", "email: " + what, String(e && e.message || e).replace(/\S+@\S+/g, "(address)"));
  try {
    if (!env.COMPLAINTS_INBOX) throw new Error("The secret COMPLAINTS_INBOX is missing");
    await message.forward(env.COMPLAINTS_INBOX.trim());
  } catch (e) {
    await log("not delivered to the inbox", e);
    throw e;
  }
  try {
    if (message.to.toLowerCase().replace(/\+[^@]*/, "") !== ADDRESS2 || fromMachine(message.from, message.headers)) return;
    await env.DB.prepare(TABLE3).run();
    const t = now2(), from = await hash2("complaint:" + message.from.trim().toLowerCase());
    const known = /\bCB-[2-9B-DF-HJKMNP-TV-XZ]{6}\b/.exec(message.headers.get("subject") || "");
    if (known && await env.DB.prepare("SELECT 1 FROM complaint_emails WHERE ticket = ? AND from_hash = ?").bind(known[0], from).first()) return;
    const mail = await hash2("complaint-mail:" + from + (message.headers.get("message-id") || crypto.randomUUID()));
    const ticket = await ticketOf2({ id: mail, t, ip_hash: from });
    const saved = await env.DB.prepare(`INSERT INTO complaint_emails (mail_hash, t, ticket, from_hash, replied)
      SELECT ?1, ?2, ?3, ?4, (SELECT COUNT(*) < ?6 AND COALESCE(SUM(from_hash = ?4), 0) < ?5 FROM complaint_emails WHERE replied = 1 AND t > ?7)
      WHERE true ON CONFLICT (mail_hash) DO NOTHING RETURNING replied`).bind(mail, t, ticket, from, A_DAY.sender, A_DAY.all, t - DAY4).first();
    if (!saved || !saved.replied) return;
    try {
      await message.reply({ from: { name: "CheckBlitz", email: ADDRESS2 }, ...complaintReply(ticket), headers: { "Auto-Submitted": "auto-replied", "X-Auto-Response-Suppress": "All" } });
    } catch (e) {
      await env.DB.prepare("UPDATE complaint_emails SET replied = 0 WHERE mail_hash = ?").bind(mail).run();
      throw e;
    }
  } catch (e) {
    await log("no automatic reply", e);
  }
}
async function complaintList(env) {
  await env.DB.prepare(TABLE3).run();
  return (await env.DB.prepare("SELECT ticket, t, replied FROM complaint_emails ORDER BY t DESC LIMIT 50").all()).results;
}
async function complaintCleanup(env, t) {
  await env.DB.prepare(TABLE3).run();
  await env.DB.prepare("DELETE FROM complaint_emails WHERE t < ?").bind(t - KEEP_DAYS * DAY4).run();
}

// ../src/lesson-data.json
var lesson_data_default = [
  {
    id: "board-king",
    group: "The pieces",
    title: "The board and the king",
    text: [
      "The board has 8 columns called files (a to h) and 8 rows called ranks (1 to 8). Every square has a name, like e4. White starts at the bottom, on ranks 1 and 2.",
      "The king is the most important piece: if it is trapped, you lose. It moves one square in any direction \u2014 up, down, sideways or diagonally \u2014 and it can capture an enemy piece standing on one of those squares.",
      "The king may never move onto a square where it could be captured."
    ],
    exercises: [
      {
        fen: "7k/8/8/3p4/4K3/8/8/8 w - - 0 1",
        goal: "line",
        moves: [
          "e4d5"
        ],
        prompt: "Capture the black pawn with your king.",
        hint: "The pawn is one square diagonally from your king.",
        after: "Kxd5! The king took the pawn, which nothing was protecting."
      }
    ]
  },
  {
    id: "rook",
    group: "The pieces",
    title: "The rook",
    text: [
      "The rook moves in straight lines \u2014 up, down or sideways \u2014 as many squares as it likes, but it cannot jump over pieces.",
      "Rooks are strong: a rook is worth about 5 pawns."
    ],
    exercises: [
      {
        fen: "7k/8/8/8/1n6/8/8/1R5K w - - 0 1",
        goal: "line",
        moves: [
          "b1b4"
        ],
        prompt: "Capture the black knight with your rook.",
        hint: "The knight is on the same file as your rook.",
        after: "Rxb4! The rook slid straight up the b-file and captured the knight."
      }
    ]
  },
  {
    id: "bishop",
    group: "The pieces",
    title: "The bishop",
    text: [
      "The bishop moves diagonally, as far as it likes, but cannot jump. A bishop always stays on squares of the same colour it started on.",
      "A bishop is worth about 3 pawns."
    ],
    exercises: [
      {
        fen: "7k/8/8/8/8/2r5/8/B6K w - - 0 1",
        goal: "line",
        moves: [
          "a1c3"
        ],
        prompt: "Capture the black rook with your bishop.",
        hint: "Look along the long diagonal from a1.",
        after: "Bxc3+! The bishop took the rook \u2014 and now it also gives check along the same diagonal."
      }
    ]
  },
  {
    id: "queen",
    group: "The pieces",
    title: "The queen",
    text: [
      "The queen moves like a rook and a bishop together: any distance in a straight line or diagonally. She is the strongest piece, worth about 9 pawns.",
      "Because she is so valuable, never put her where a cheaper piece can take her for free."
    ],
    exercises: [
      {
        fen: "2k5/3n4/8/7b/8/8/8/3Q2K1 w - - 0 1",
        goal: "line",
        moves: [
          "d1h5"
        ],
        prompt: "One black piece is protected and one is not. Capture the free one.",
        hint: "The knight on d7 is protected by the black king.",
        after: "Qxh5! The bishop was unprotected. Qxd7+ would have been a disaster: the king takes your queen."
      }
    ]
  },
  {
    id: "knight",
    group: "The pieces",
    title: "The knight",
    text: [
      "The knight moves in an L-shape: two squares in one direction, then one square to the side. It is the only piece that can jump over other pieces.",
      "A knight always lands on a square of the opposite colour. It is worth about 3 pawns."
    ],
    exercises: [
      {
        fen: "7k/8/8/8/4r3/2N5/3PP3/7K w - - 0 1",
        goal: "line",
        moves: [
          "c3e4"
        ],
        prompt: "Capture the black rook with your knight.",
        hint: "Two squares up and one to the right.",
        after: "Nxe4! Two up, one across \u2014 and the knight didn't care about the pawns next to it."
      }
    ]
  },
  {
    id: "pawn",
    group: "The pieces",
    title: "The pawn",
    text: [
      "Pawns move straight forward one square \u2014 or two squares on their very first move. But they capture diagonally forward, one square.",
      "A pawn can never move backwards. If it reaches the last rank it promotes: it becomes a queen, rook, bishop or knight (almost always a queen)."
    ],
    exercises: [
      {
        fen: "7k/8/8/3pp3/4P3/8/8/7K w - - 0 1",
        goal: "line",
        moves: [
          "e4d5"
        ],
        prompt: "Capture a black pawn.",
        hint: "Your pawn is blocked straight ahead, but it captures diagonally.",
        after: "exd5! Pawns capture diagonally, so the e-pawn took on d5. It could not take the pawn straight in front of it."
      },
      {
        fen: "7k/1P6/8/8/8/8/8/7K w - - 0 1",
        goal: "line",
        moves: [
          "b7b8q"
        ],
        prompt: "Promote your pawn to a queen.",
        hint: "Push the pawn to the last rank and choose the queen.",
        after: "b8=Q+! A brand new queen \u2014 and she gives check along the 8th rank."
      }
    ]
  },
  {
    id: "check",
    group: "Special rules",
    title: "Check: three ways out",
    text: [
      "When your king is attacked it is in check, and you must get out of check straight away. There are three ways:",
      "1) move the king to a safe square, 2) block the attack by putting a piece in between, or 3) capture the piece that is giving check.",
      "If none of these works, it is checkmate and the game is over."
    ],
    exercises: [
      {
        fen: "6k1/5ppp/8/8/8/3B4/5PPP/4r1K1 w - - 0 1",
        goal: "line",
        moves: [
          "d3f1"
        ],
        prompt: "You are in check from the rook. Your king can't move \u2014 block the check!",
        hint: "Which of your pieces can reach f1?",
        after: "Bf1! The bishop blocks, and your king protects it."
      },
      {
        fen: "6k1/5ppp/8/8/8/8/5PPP/R3r1K1 w - - 0 1",
        goal: "line",
        moves: [
          "a1e1"
        ],
        prompt: "Check again! This time capture the piece giving check.",
        hint: "Your rook is on the same rank as the black rook.",
        after: "Rxe1+! The attacker is gone \u2014 and now you are giving check."
      }
    ]
  },
  {
    id: "castling",
    group: "Special rules",
    title: "Castling",
    text: [
      "Castling is a special move that tucks your king into safety and brings a rook into play. The king moves two squares toward a rook, and the rook jumps over to the other side of the king.",
      "You may castle only if neither the king nor that rook has moved yet, the squares between them are empty, and the king is not in check and does not pass through or land on an attacked square.",
      "To castle here, move your king two squares to the right (to g1)."
    ],
    exercises: [
      {
        fen: "r1bqkb1r/1ppp1ppp/p1n2n2/4p3/B3P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 2 5",
        goal: "line",
        moves: [
          "e1g1"
        ],
        prompt: "Castle kingside (short castling).",
        hint: "Move the king two squares toward the h1 rook.",
        after: "O-O! The king is safe on g1 and the rook is ready on f1."
      }
    ],
    puzzles: "castling"
  },
  {
    id: "en-passant",
    group: "Special rules",
    title: "En passant",
    text: [
      'En passant (French for "in passing") is a special pawn capture. If an enemy pawn moves two squares and lands right beside your pawn, your pawn may capture it as if it had moved only one square.',
      "You must do it immediately \u2014 on the very next move \u2014 or the chance is gone. Here Black has just played the pawn from d7 to d5."
    ],
    exercises: [
      {
        fen: "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1",
        goal: "line",
        moves: [
          "e5d6"
        ],
        prompt: "Capture the d5 pawn en passant.",
        hint: "Your pawn moves diagonally to d6, the square the black pawn skipped over.",
        after: "exd6 e.p.! Your pawn moved to d6 and the black pawn on d5 disappeared."
      }
    ],
    puzzles: "enPassant"
  },
  {
    id: "mate-stalemate",
    group: "Special rules",
    title: "Checkmate and stalemate",
    text: [
      "Checkmate means the king is in check and there is no way out. Checkmate wins the game.",
      "Stalemate is different: the player to move is NOT in check but has no legal move. Stalemate is a draw \u2014 a big disappointment if you were winning!",
      "When you are close to winning, always make sure your opponent still has a move, unless your move is checkmate."
    ],
    exercises: [
      {
        fen: "7k/1Q6/6K1/8/8/8/8/8 w - - 0 1",
        goal: "mate",
        prompt: "Checkmate in one move.",
        hint: "Your king can protect your queen.",
        after: "Checkmate! The black king is in check and every square around it is covered."
      },
      {
        fen: "7k/5K2/8/6Q1/8/8/8/8 w - - 0 1",
        goal: "mate",
        prompt: "Checkmate in one \u2014 but don't stalemate!",
        hint: "Qg6 looks tempting, but would Black have any move left?",
        after: "Checkmate! Careful: Qg6 would have been stalemate \u2014 a draw."
      }
    ]
  },
  {
    id: "fork",
    group: "Tactics",
    title: "The fork",
    text: [
      "A fork is one piece attacking two (or more) enemy pieces at the same time. Your opponent can only save one of them.",
      "Knights are famous forkers because they attack in an unusual pattern \u2014 but every piece, even a pawn, can fork. The best forks include a check, so the opponent must deal with the king first."
    ],
    exercises: [
      {
        fen: "2q3k1/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1",
        goal: "line",
        moves: [
          "d5e7",
          "g8f8",
          "e7c8"
        ],
        prompt: "Fork the king and queen with your knight, then win the queen.",
        hint: "Find the knight move that checks the king and attacks c8.",
        after: "Ne7+ forked the king and queen; after the king moved, Nxc8 won the queen."
      },
      {
        fen: "6k1/5ppp/2n1b3/8/3P4/8/5PPP/3R2K1 w - - 0 1",
        goal: "line",
        moves: [
          "d4d5"
        ],
        prompt: "Fork two pieces with a pawn.",
        hint: "Push the pawn so it attacks c6 and e6 at once.",
        after: "d5! The pawn attacks the knight and the bishop. Black will lose one of them \u2014 and if the bishop takes d5, your rook takes back."
      },
      {
        fen: "6k1/p3P1p1/3n2Pp/3p4/r2P4/P4r2/1P3P2/1KR5 w - - 1 37",
        goal: "line",
        moves: [
          "c1c8",
          "d6c8",
          "e7e8q",
          "f3f8",
          "e8a4"
        ],
        prompt: "White to move. Find a fork.",
        hint: "Look for a move that attacks two things at once. A check is best.",
        after: "A fork! The whole line: Rc8+! Nxc8 e8=Q+ Rf8 Qxa4."
      },
      {
        fen: "5rk1/2R5/pp2pq1p/3b2p1/1P4QP/P7/3B1PP1/6K1 b - - 1 26",
        goal: "line",
        moves: [
          "f6f2",
          "g1h2",
          "f2d2"
        ],
        prompt: "Black to move. Find a fork.",
        hint: "Look for a move that attacks two things at once. A check is best.",
        after: "A fork! The whole line: Qxf2+! Kh2 Qxd2."
      }
    ],
    puzzles: "fork"
  },
  {
    id: "pin",
    group: "Tactics",
    title: "The pin",
    text: [
      "A pin happens when a piece cannot move without exposing a more valuable piece behind it. If the piece behind is the king, moving is not even allowed.",
      "A pinned piece is a sitting duck: attack it again, and it cannot run away."
    ],
    exercises: [
      {
        fen: "4k3/ppp2ppp/3p4/4n3/8/8/PPPP1PPP/4R1K1 w - - 0 1",
        goal: "choice",
        accept: [
          "f2f4",
          "d2d4"
        ],
        prompt: "The knight on e5 is pinned to the king by your rook. Attack it with a pawn!",
        hint: "Which pawns can attack the e5 square?",
        after: "The pinned knight can't move away, so White wins it for a pawn."
      },
      {
        fen: "7k/1p4p1/7p/p4r2/P1Q1R3/8/1PP3PK/5q2 b - - 4 39",
        goal: "line",
        moves: [
          "f5h5",
          "e4h4",
          "f1c4"
        ],
        prompt: "Black to move. Use a pin to win material.",
        hint: "Find the piece that can't move away, because something more valuable stands behind it.",
        after: "The pin decided it. The whole line: Rh5+! Rh4 Qxc4."
      },
      {
        fen: "2r5/5p1k/8/p5B1/2P5/5b2/P4P2/2R3K1 b - - 0 35",
        goal: "line",
        moves: [
          "c8g8",
          "c1c3",
          "g8g5"
        ],
        prompt: "Black to move. Use a pin to win material.",
        hint: "Find the piece that can't move away, because something more valuable stands behind it.",
        after: "The pin decided it. The whole line: Rg8! Rc3 Rxg5+."
      }
    ],
    puzzles: "pin"
  },
  {
    id: "skewer",
    group: "Tactics",
    title: "The skewer",
    text: [
      "A skewer is a pin turned around: you attack a valuable piece, it has to move out of the way, and you capture the piece behind it.",
      "Skewers with check are the most powerful, because the king must move."
    ],
    exercises: [
      {
        fen: "8/3k3q/8/8/8/8/8/R5K1 w - - 0 1",
        goal: "line",
        moves: [
          "a1a7",
          "d7d6",
          "a7h7"
        ],
        prompt: "Check the king so that the queen behind it is left hanging.",
        hint: "Line your rook up on the 7th rank.",
        after: "Ra7+ skewered the king and queen: the king had to step away, and Rxh7 won the queen."
      },
      {
        fen: "r2q1r1k/pb4p1/1p2p3/2p1B3/3pB2P/2P1P3/PPQK1P2/R6R b - - 0 18",
        goal: "line",
        moves: [
          "f8f2",
          "d2c1",
          "f2c2"
        ],
        prompt: "Black to move. Find the skewer.",
        hint: "Attack the most valuable piece first, so the piece behind it falls when it moves.",
        after: "A skewer! The whole line: Rxf2+! Kc1 Rxc2+."
      },
      {
        fen: "8/p1Bp4/4p1N1/3b2k1/3R4/2KB4/2P5/6q1 b - - 6 39",
        goal: "line",
        moves: [
          "g1a1",
          "c3d2",
          "a1d4"
        ],
        prompt: "Black to move. Find the skewer.",
        hint: "Attack the most valuable piece first, so the piece behind it falls when it moves.",
        after: "A skewer! The whole line: Qa1+! Kd2 Qxd4."
      }
    ],
    puzzles: "skewer"
  },
  {
    id: "discovered",
    group: "Tactics",
    title: "Discovered attack",
    text: [
      "In a discovered attack, one piece moves out of the way and uncovers an attack by a piece behind it. If the uncovered attack is a check, it is a discovered check.",
      "The piece that moves is free to attack something else \u2014 the opponent can't deal with both threats."
    ],
    exercises: [
      {
        fen: "7k/3q1p1p/6p1/4N3/8/8/1B3PPP/6K1 w - - 0 1",
        goal: "line",
        moves: [
          "e5d7"
        ],
        prompt: "Move the knight to uncover a check from your bishop \u2014 and take something big at the same time.",
        hint: "The bishop on b2 is aiming at the black king.",
        after: "Nxd7+! The knight grabbed the queen while the bishop gave check. Black must answer the check and cannot win the knight back."
      },
      {
        fen: "r2k1b1r/pp5p/2n1pNq1/5pBQ/3p4/2P5/PP4PP/R5K1 w - - 0 20",
        goal: "line",
        moves: [
          "f6h7",
          "g6g5",
          "h5g5"
        ],
        prompt: "White to move. Win material with a discovered check.",
        hint: "Move a piece out of the way so that the piece behind it gives check.",
        after: "A discovered check! The whole line: Nxh7+! Qxg5 Qxg5+."
      },
      {
        fen: "r2q1rk1/1p4bp/2pp1n2/2PPp3/P3Pp2/BQN2BPb/7P/R4RK1 w - - 1 22",
        goal: "line",
        moves: [
          "d5c6",
          "g8h8",
          "c6b7"
        ],
        prompt: "White to move. Win material with a discovered check.",
        hint: "Move a piece out of the way so that the piece behind it gives check.",
        after: "A discovered check! The whole line: dxc6+! Kh8 cxb7."
      }
    ],
    puzzles: "discoveredAttack"
  },
  {
    id: "double-check",
    group: "Tactics",
    title: "Double check",
    text: [
      "A double check is two checks at once. It happens when a piece moves out of the way to uncover a check from the piece behind it, and gives check itself as well.",
      "Against a double check, blocking or capturing can never stop both checks. The king has to move, and if it has nowhere to go, it's checkmate."
    ],
    exercises: [
      {
        fen: "3qkb1r/pp1p1ppp/8/8/4N3/8/PPP2PPP/4R1K1 w - - 0 1",
        goal: "mate",
        prompt: "Give a double check, and it's checkmate!",
        hint: "Move the knight so it checks the king and also uncovers your rook on e1.",
        after: "Nd6# (Nf6# works too). The knight and the rook both give check. Black can't block or capture two checks at once, and the king has no square to go to."
      },
      {
        fen: "1B4k1/5p1p/1qP1p3/8/2Q1P3/2Pn2P1/5nBP/R5K1 b - - 0 26",
        goal: "line",
        moves: [
          "f2h3",
          "g1f1",
          "b6f2"
        ],
        prompt: "Black to move. Give a double check.",
        hint: "Find a move where two of your pieces give check at the same time.",
        after: "Double check: only the king could move. The whole line: Nh3+! Kf1 Qf2#."
      },
      {
        fen: "3q1rk1/5p1p/2ppb1P1/2nB4/4P3/6R1/P5PP/Q5K1 w - - 1 25",
        goal: "line",
        moves: [
          "g6h7",
          "g8h7",
          "a1g7"
        ],
        prompt: "White to move. Give a double check.",
        hint: "Find a move where two of your pieces give check at the same time.",
        after: "Double check: only the king could move. The whole line: gxh7+! Kxh7 Qg7#."
      }
    ],
    puzzles: "doubleCheck"
  },
  {
    id: "remove-defender",
    group: "Tactics",
    title: "Removing the defender",
    text: [
      "Sometimes a single enemy piece is the only thing guarding an important square or piece. Capture that defender, and whatever it was guarding falls.",
      "Before you attack, ask yourself: which piece is holding the opponent's position together?"
    ],
    exercises: [
      {
        fen: "r4rk1/pp3ppp/2p2n2/6B1/8/3Q4/PPB2PPP/R5K1 w - - 0 1",
        goal: "line",
        moves: [
          "g5f6"
        ],
        prompt: "Your queen and bishop both aim at h7, but the knight on f6 guards it. Remove the guard!",
        hint: "Which of your pieces can capture the knight on f6?",
        after: "Bxf6! The knight was the only piece guarding h7, so now Qxh7 is checkmate next move. Taking the bishop back doesn't help: ...gxf6 Qxh7#."
      },
      {
        fen: "1r1qk2r/2p3pp/p4p2/1p2P3/1n1Q1BN1/4P3/PP1bKPPP/R6R b k - 1 18",
        goal: "line",
        moves: [
          "d8d4",
          "e3d4",
          "d2f4"
        ],
        prompt: "Black to move. Remove the defender.",
        hint: "Which enemy piece is guarding something important? Take it.",
        after: "The defender was removed. The whole line: Qxd4! exd4 Bxf4."
      },
      {
        fen: "r1bq2k1/2pp1pp1/p1n2n1p/4r3/B2pP2B/1R1P2Q1/P1P2PPP/5RK1 w - - 4 18",
        goal: "line",
        moves: [
          "a4c6",
          "d7c6",
          "g3e5"
        ],
        prompt: "White to move. Remove the defender.",
        hint: "Which enemy piece is guarding something important? Take it.",
        after: "The defender was removed. The whole line: Bxc6! dxc6 Qxe5."
      }
    ],
    puzzles: "capturingDefender"
  },
  {
    id: "deflection",
    group: "Tactics",
    title: "Deflection",
    text: [
      "A deflection forces a defending piece away from the job it is doing, usually with a check or a capture that it can't ignore.",
      "Once the defender has been pulled away, the square it was guarding is yours."
    ],
    exercises: [
      {
        fen: "1r4k1/1P3ppp/8/8/8/8/5PPP/2R3K1 w - - 0 1",
        goal: "line",
        moves: [
          "c1c8",
          "b8c8",
          "b7c8q"
        ],
        accept: [
          "b7c8r"
        ],
        prompt: "Your pawn wants to become a queen, but the rook on b8 guards the square. Pull the rook away!",
        hint: "Give a check on the back rank that only the b8 rook can answer.",
        after: "Rc8+! The rook had to take, which pulled it away from b8. Then bxc8=Q was checkmate."
      },
      {
        fen: "6k1/7p/3q2p1/p2p1pP1/2pPR3/2R1P1QP/P5PK/1r6 b - - 0 37",
        goal: "line",
        moves: [
          "b1h1",
          "h2h1",
          "d6g3"
        ],
        prompt: "Black to move. Deflect a defender.",
        hint: "Force a defending piece away from the square or piece it guards.",
        after: "The defender was pulled away. The whole line: Rh1+! Kxh1 Qxg3."
      },
      {
        fen: "r1bk1br1/5p1p/p2p1N2/2p5/Pp2PP1n/6Pq/1PP1BR1P/RN1Q2K1 b - - 2 20",
        goal: "line",
        moves: [
          "g8g3",
          "h2g3",
          "h3g3",
          "g1h1",
          "g3f2"
        ],
        prompt: "Black to move. Deflect a defender.",
        hint: "Force a defending piece away from the square or piece it guards.",
        after: "The defender was pulled away. The whole line: Rxg3+! hxg3 Qxg3+ Kh1 Qxf2."
      }
    ],
    puzzles: "deflection"
  },
  {
    id: "decoy",
    group: "Tactics",
    title: "Decoy",
    text: [
      "A decoy (also called attraction) is the opposite of a deflection: instead of pulling a piece away, you lure it onto a bad square, often by offering a sacrifice it has to take.",
      "The king is the favourite target. Drag it onto a square where it can be forked or checkmated."
    ],
    exercises: [
      {
        fen: "3q1bk1/ppp2pp1/8/6N1/8/8/PPP2PP1/6KR w - - 0 1",
        goal: "line",
        moves: [
          "h1h8",
          "g8h8",
          "g5f7",
          "h8h7",
          "f7d8"
        ],
        prompt: "Lure the black king onto h8, then fork it with your knight and win the queen.",
        hint: "Sacrifice your rook with check on h8. The king has to take it.",
        after: "Rh8+! Kxh8 dragged the king onto h8. Then Nxf7+ forked the king and the queen, and Nxd8 won the queen. You gave up a rook and got the queen for it."
      },
      {
        fen: "8/3qbrpk/3p3p/p3pN2/Pp2n3/6RQ/1r1B1PPP/3R2K1 w - - 0 27",
        goal: "line",
        moves: [
          "g3g7",
          "f7g7",
          "h3h6",
          "h7g8",
          "h6g7"
        ],
        prompt: "White to move. Lure a piece onto a bad square.",
        hint: "Offer a sacrifice that the opponent has to accept.",
        after: "The decoy worked. The whole line: Rxg7+! Rxg7 Qxh6+ Kg8 Qxg7#."
      },
      {
        fen: "r5k1/p6p/6p1/2N5/2p5/4nN1P/PRP1rRP1/6K1 b - - 4 23",
        goal: "line",
        moves: [
          "e2f2",
          "g1f2",
          "e3d1",
          "f2e2",
          "d1b2"
        ],
        prompt: "Black to move. Lure a piece onto a bad square.",
        hint: "Offer a sacrifice that the opponent has to accept.",
        after: "The decoy worked. The whole line: Rxf2! Kxf2 Nd1+ Ke2 Nxb2."
      }
    ],
    puzzles: "attraction"
  },
  {
    id: "overload",
    group: "Tactics",
    title: "Overloading",
    text: [
      "A piece is overloaded when it has two jobs at once, for example guarding a piece and guarding the back rank. It can't do both.",
      "Attack one of the things it guards. If the defender takes, it gives up its other job."
    ],
    exercises: [
      {
        fen: "3r2k1/pp3ppp/6q1/3n4/8/1Q3N1P/PP3PP1/4R1K1 w - - 0 1",
        goal: "line",
        moves: [
          "b3d5"
        ],
        prompt: "The rook on d8 has two jobs. Take advantage of it!",
        hint: "The rook guards the knight on d5 and the back rank. What happens if it has to take on d5?",
        after: "Qxd5! If ...Rxd5, then Re8 is checkmate, because the rook has left the back rank. So Black just loses the knight."
      }
    ],
    puzzles: "deflection"
  },
  {
    id: "zwischenzug",
    group: "Tactics",
    title: "Zwischenzug (in-between move)",
    text: [
      "Zwischenzug is German for \u201Cin-between move\u201D. When your opponent captures one of your pieces, you don't always have to take back straight away.",
      "First look for a forcing move, like a check or a capture, that wins something. Take back afterwards. Never recapture on autopilot!"
    ],
    exercises: [
      {
        fen: "2r3k1/pp3pp1/7p/4n3/8/8/PP3PPP/2Rq1RK1 w - - 0 1",
        goal: "line",
        moves: [
          "c1c8",
          "g8h7",
          "f1d1"
        ],
        prompt: "Black has just taken your queen on d1. Don't take back yet: find a stronger move first!",
        hint: "A check comes first. Look at the black rook on c8.",
        after: "Rxc8+! The in-between check won the rook. Then Rxd1 took back the queen anyway, so you're a whole rook ahead. (If Black blocks with ...Qd8 instead, Rxd8+ wins the queen.) Taking back on d1 straight away would only have traded queens."
      },
      {
        fen: "4r1k1/p3Qppp/6q1/8/8/1P2P1P1/PB1R1PKP/8 b - - 0 24",
        goal: "line",
        moves: [
          "g6c6",
          "g2g1",
          "e8e7",
          "d2d8",
          "e7e8"
        ],
        prompt: "Black to move. Find the in-between move.",
        hint: "Before the obvious move, look for a check or a capture that comes first.",
        after: "The in-between move came first. The whole line: Qc6+! Kg1 Rxe7 Rd8+ Re8."
      },
      {
        fen: "r4rk1/p5p1/2p3b1/1p1p4/3PNp2/PQ1BP3/1P3q2/2KR2R1 b - - 0 24",
        goal: "line",
        moves: [
          "f2e3",
          "c1c2",
          "g6e4"
        ],
        prompt: "Black to move. Find the in-between move.",
        hint: "Before the obvious move, look for a check or a capture that comes first.",
        after: "The in-between move came first. The whole line: Qxe3+! Kc2 Bxe4."
      }
    ],
    puzzles: "intermezzo"
  },
  {
    id: "hanging",
    group: "Tactics",
    title: "Free pieces",
    text: [
      "The simplest tactic of all: take what your opponent left undefended. Most games between beginners are decided by pieces left hanging.",
      "Before every move, ask two questions: did my opponent just leave something unprotected? And is anything of mine unprotected?"
    ],
    exercises: [
      {
        fen: "rnbqk2r/pp2bppp/2pp4/4N2n/2P1P3/2NB3P/PP1P1PP1/R1BQ1RK1 b kq - 0 8",
        goal: "line",
        moves: [
          "d6e5",
          "d1h5",
          "d8d3"
        ],
        prompt: "Black to move. Find the free piece.",
        hint: "Look for an enemy piece that is not defended, or not defended enough.",
        after: "Free material! The whole line: dxe5! Qxh5 Qxd3."
      },
      {
        fen: "r4k2/1p1n1pp1/p1pb1n1p/3p4/3P2b1/1PP2NB1/1PBNrPPP/4R1K1 w - - 0 18",
        goal: "line",
        moves: [
          "g3d6",
          "f8g8",
          "e1e2"
        ],
        prompt: "White to move. Find the free piece.",
        hint: "Look for an enemy piece that is not defended, or not defended enough.",
        after: "Free material! The whole line: Bxd6+! Kg8 Rxe2."
      },
      {
        fen: "rn1qkbnr/ppp2ppp/3pb3/4p3/2B1P3/2P2N2/PP1P1PPP/RNBQK2R b KQkq - 0 4",
        goal: "line",
        moves: [
          "e6c4",
          "d1a4",
          "b7b5"
        ],
        prompt: "Black to move. Find the free piece.",
        hint: "Look for an enemy piece that is not defended, or not defended enough.",
        after: "Free material! The whole line: Bxc4! Qa4+ b5."
      }
    ],
    puzzles: "hangingPiece"
  },
  {
    id: "trapped",
    group: "Tactics",
    title: "Trapping a piece",
    text: [
      "A piece is trapped when it is attacked and has no safe square to escape to. Then you can win it, often with a pawn or a smaller piece.",
      "Bishops and queens that grab pawns deep in enemy territory, and knights on the edge of the board, are the easiest to trap."
    ],
    exercises: [
      {
        fen: "rnq1rk2/pppb2b1/3p1npp/4p3/2P5/PQNP2P1/1P2PPBP/R1B2RK1 w - - 2 13",
        goal: "line",
        moves: [
          "g2b7",
          "c8d8",
          "b7a8"
        ],
        prompt: "White to move. Trap a piece.",
        hint: "Find an enemy piece that has no safe square to go to.",
        after: "The piece was trapped. The whole line: Bxb7! Qd8 Bxa8."
      },
      {
        fen: "r6r/1Qpkn1pq/p2p1p1p/8/4P3/3PB1R1/PPP3PP/5RK1 b - - 0 20",
        goal: "line",
        moves: [
          "h8b8",
          "b7a8",
          "b8a8"
        ],
        prompt: "Black to move. Trap a piece.",
        hint: "Find an enemy piece that has no safe square to go to.",
        after: "The piece was trapped. The whole line: Rhb8! Qxa8 Rxa8."
      },
      {
        fen: "rnQ2b1r/p1p1kppp/2q5/4p3/8/8/PP1P1PPP/RNB1R1K1 b - - 4 12",
        goal: "line",
        moves: [
          "b8d7",
          "c8a8",
          "c6a8"
        ],
        prompt: "Black to move. Trap a piece.",
        hint: "Find an enemy piece that has no safe square to go to.",
        after: "The piece was trapped. The whole line: Nd7! Qxa8 Qxa8."
      }
    ],
    puzzles: "trappedPiece"
  },
  {
    id: "xray",
    group: "Tactics",
    title: "X-ray attack",
    text: [
      "In an X-ray, a rook, bishop or queen works through an enemy piece on the same line, as if it could see through it.",
      "When the piece in between moves or is captured, your piece's power reaches the square behind it."
    ],
    exercises: [
      {
        fen: "2R5/p1Rr1kpp/5p2/8/8/r3P3/5PPP/6K1 b - - 5 30",
        goal: "line",
        moves: [
          "a3a1",
          "c7c1",
          "d7d1",
          "c1d1",
          "a1d1"
        ],
        prompt: "Black to move. Find the X-ray.",
        hint: "Your piece works through an enemy piece on the same line.",
        after: "An X-ray! The whole line: Ra1+! Rc1 Rd1+ Rxd1 Rxd1#."
      },
      {
        fen: "rnb2rk1/pp2qpbp/3p1np1/2pP2B1/4N3/4Q3/PP2PPPP/R3KBNR w KQ - 6 10",
        goal: "line",
        moves: [
          "e4f6",
          "g7f6",
          "e3e7",
          "f6e7",
          "g5e7"
        ],
        prompt: "White to move. Find the X-ray.",
        hint: "Your piece works through an enemy piece on the same line.",
        after: "An X-ray! The whole line: Nxf6+! Bxf6 Qxe7 Bxe7 Bxe7."
      },
      {
        fen: "r5k1/5ppp/1q6/2p5/1p6/r3NQP1/5P1P/R5K1 w - - 0 32",
        goal: "line",
        moves: [
          "f3a8",
          "a3a8",
          "a1a8",
          "b6b8",
          "a8b8"
        ],
        prompt: "White to move. Find the X-ray.",
        hint: "Your piece works through an enemy piece on the same line.",
        after: "An X-ray! The whole line: Qxa8+! Rxa8 Rxa8+ Qb8 Rxb8#."
      }
    ],
    puzzles: "xRayAttack"
  },
  {
    id: "interference",
    group: "Tactics",
    title: "Interference",
    text: [
      "Interference means putting one of your pieces between an enemy piece and the square or piece it is defending.",
      "Once the line is blocked, the defender can no longer do its job, and you win what it was guarding."
    ],
    exercises: [
      {
        fen: "3rr1k1/pppq1ppp/2n3n1/2B3Q1/2B5/P2P3P/1PP2PP1/3R1RK1 b - - 10 19",
        goal: "line",
        moves: [
          "e8e5",
          "g5c1",
          "e5c5"
        ],
        prompt: "Black to move. Cut the defender off.",
        hint: "Put a piece in between the defender and what it guards.",
        after: "Interference! The whole line: Re5! Qc1 Rxc5."
      },
      {
        fen: "rn2k1nr/pp3ppp/4p3/q1bpPb2/8/2N1B3/PPP2PPP/R2QKBNR w KQkq - 0 9",
        goal: "line",
        moves: [
          "f1b5",
          "b8c6",
          "e3c5"
        ],
        prompt: "White to move. Cut the defender off.",
        hint: "Put a piece in between the defender and what it guards.",
        after: "Interference! The whole line: Bb5+! Nc6 Bxc5."
      },
      {
        fen: "r1bq1rk1/pp3pbp/3B2p1/2p4n/2B1P3/2N2P2/PPP3PP/R2Q1RK1 b - - 0 12",
        goal: "line",
        moves: [
          "g7d4",
          "g1h1",
          "d8d6"
        ],
        prompt: "Black to move. Cut the defender off.",
        hint: "Put a piece in between the defender and what it guards.",
        after: "Interference! The whole line: Bd4+! Kh1 Qxd6."
      }
    ],
    puzzles: "interference"
  },
  {
    id: "clearance",
    group: "Tactics",
    title: "Clearance",
    text: [
      "Sometimes your own piece is in the way: it stands on a square or a line that another of your pieces needs.",
      "A clearance moves that piece out of the way, ideally with a check or a threat, so the other piece can strike."
    ],
    exercises: [
      {
        fen: "4R3/pp1r1rpk/5pRp/3q4/8/6QP/P4PP1/6K1 w - - 3 32",
        goal: "line",
        moves: [
          "g6h6",
          "g7h6",
          "g3g8"
        ],
        prompt: "White to move. Clear the way.",
        hint: "One of your pieces is standing on the square or line another piece needs. Move it with a threat.",
        after: "The way was cleared. The whole line: Rxh6+! gxh6 Qg8#."
      },
      {
        fen: "6k1/5p1p/6p1/r6n/1pN1P3/1P1NbPP1/3r2BP/1R3R1K b - - 8 35",
        goal: "line",
        moves: [
          "h5g3",
          "h2g3",
          "a5h5",
          "g2h3",
          "h5h3"
        ],
        prompt: "Black to move. Clear the way.",
        hint: "One of your pieces is standing on the square or line another piece needs. Move it with a threat.",
        after: "The way was cleared. The whole line: Nxg3+! hxg3 Rh5+ Bh3 Rxh3#."
      },
      {
        fen: "2rr4/1p3p1k/1q2pPNp/8/1p3PQ1/P3p2P/6PK/5R2 w - - 1 30",
        goal: "line",
        moves: [
          "g6f8",
          "d8f8",
          "g4g7"
        ],
        prompt: "White to move. Clear the way.",
        hint: "One of your pieces is standing on the square or line another piece needs. Move it with a threat.",
        after: "The way was cleared. The whole line: Nf8+! Rxf8 Qg7#."
      }
    ],
    puzzles: "clearance"
  },
  {
    id: "f7",
    group: "Tactics",
    title: "Attacking f7 and f2",
    text: [
      "At the start of the game, the f7 pawn (f2 for White) is only defended by the king. That makes it the weakest point in the position.",
      "Many quick wins and traps start with a capture on f7 or f2, usually by a bishop, knight or queen."
    ],
    exercises: [
      {
        fen: "r4r1k/bp1pN1pp/4p3/p3q3/2P5/P5P1/1PQ1NP2/3RKB1R b K - 0 20",
        goal: "line",
        moves: [
          "a7f2",
          "e1d2",
          "e5e3"
        ],
        prompt: "Black to move. Attack the weak square.",
        hint: "f7 (or f2) is only defended by the king. Hit it!",
        after: "f7/f2 fell. The whole line: Bxf2+! Kd2 Qe3#."
      },
      {
        fen: "rnbqk2r/1p3ppp/p4n2/2b1p3/2P5/PN3N2/1P2PPPP/R1BQKB1R b KQkq - 1 9",
        goal: "line",
        moves: [
          "c5f2",
          "e1f2",
          "d8d1"
        ],
        prompt: "Black to move. Attack the weak square.",
        hint: "f7 (or f2) is only defended by the king. Hit it!",
        after: "f7/f2 fell. The whole line: Bxf2+! Kxf2 Qxd1."
      },
      {
        fen: "r1b1k2r/1pp1np2/p7/P6q/1PB1P1p1/1QP3P1/5P2/3RR1K1 w kq - 3 26",
        goal: "line",
        moves: [
          "c4f7",
          "h5f7",
          "d1d8",
          "e8d8",
          "b3f7"
        ],
        prompt: "White to move. Attack the weak square.",
        hint: "Here the queen guards f7 too. Take on f7 anyway: where does she stand after she takes back?",
        after: "f7/f2 fell. The whole line: Bxf7+! Qxf7 Rd8+ Kxd8 Qxf7."
      }
    ],
    puzzles: "attackingF2F7"
  },
  {
    id: "back-rank",
    group: "Checkmate patterns",
    title: "Back-rank mate",
    text: [
      "When a king hides behind its own pawns, those pawns can become a trap: a rook or queen arriving on the back rank gives checkmate because the king has no escape square.",
      'To avoid it, give your king a breathing hole ("luft") by moving one of the pawns in front of it.'
    ],
    exercises: [
      {
        fen: "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1",
        goal: "mate",
        prompt: "Checkmate on the back rank.",
        hint: "The black king is trapped by its own pawns.",
        after: "Ra8#! The king's own pawns block every escape square."
      },
      {
        fen: "r5k1/5ppp/8/8/8/8/2R2PPP/6K1 w - - 0 1",
        goal: "safe",
        prompt: "Black threatens Ra1+, a back-rank checkmate. Make your king safe.",
        hint: "Give your king an escape square, or guard your back rank.",
        after: "Good! Your back rank is safe now.",
        accept: [
          "g2g4",
          "g1f1",
          "h2h4",
          "h2h3",
          "g2g3",
          "f2f4",
          "c2c1",
          "f2f3"
        ]
      },
      {
        fen: "2r1brk1/pp4pp/8/1P1p1N2/P2Pp3/8/1B4PP/4bRK1 w - - 0 31",
        goal: "line",
        moves: [
          "f5e7",
          "g8h8",
          "f1f8"
        ],
        prompt: "White to move. Mate on the back rank.",
        hint: "The king is stuck behind its own pawns.",
        after: "Back-rank mate! The whole line: Ne7+! Kh8 Rxf8#."
      }
    ],
    puzzles: "backRankMate"
  },
  {
    id: "ladder",
    group: "Checkmate patterns",
    title: "Ladder mate",
    text: [
      "Two rooks (or a rook and queen) can checkmate a king on the edge by working together like the rungs of a ladder: one rook cuts off a rank, the other gives check on the next rank.",
      "Keep your rooks far from the enemy king so it can't capture them."
    ],
    exercises: [
      {
        fen: "8/3k4/R7/8/8/8/8/6KR w - - 0 1",
        goal: "line",
        moves: [
          "h1h7",
          "d7d8"
        ],
        then: "mate",
        prompt: "Checkmate in two moves with your rooks.",
        hint: "First push the king to the back rank with a check on the 7th rank.",
        after: "Rh7+ drove the king to the edge, then Ra8# finished it \u2014 a ladder mate."
      }
    ]
  },
  {
    id: "smothered",
    group: "Checkmate patterns",
    title: "Smothered mate",
    text: [
      "A smothered mate is delivered by a knight against a king that is completely surrounded by its own pieces. The king can't move, and nothing can block a knight check.",
      "It usually happens with the king in the corner."
    ],
    exercises: [
      {
        fen: "6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1",
        goal: "mate",
        prompt: "Smother the king with your knight.",
        hint: "Find the knight check against h8.",
        after: "Nf7#! The king is smothered by its own rook and pawns."
      },
      {
        fen: "5rk1/5Npp/2p5/p1P5/2Qp4/P4P2/4KP2/q7 w - - 8 40",
        goal: "line",
        moves: [
          "f7h6",
          "g8h8",
          "c4g8",
          "f8g8",
          "h6f7"
        ],
        prompt: "White to move. Find the smothered mate.",
        hint: "The king is surrounded by its own pieces. A knight can finish it.",
        after: "Smothered mate! The whole line: Nh6+! Kh8 Qg8+ Rxg8 Nf7#."
      }
    ],
    puzzles: "smotheredMate"
  },
  {
    id: "scholars",
    group: "Checkmate patterns",
    title: "Scholar's mate (and stopping it)",
    text: [
      "The weakest square at the start of the game is f7 (f2 for White): only the king protects it. A queen and bishop attacking it together can give checkmate in just four moves \u2014 the famous Scholar's mate.",
      "It only works against careless defence. Watch out for a queen on h5 and a bishop on c4!"
    ],
    exercises: [
      {
        fen: "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
        goal: "mate",
        prompt: "Black just blundered with Nf6. Checkmate!",
        hint: "Your queen and bishop both attack f7.",
        after: "Qxf7#! The bishop protects the queen, and the king can't escape."
      },
      {
        fen: "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3",
        goal: "safe",
        prompt: "You are Black. White threatens Qxf7#. Stop it!",
        hint: "Block the queen's path, or protect f7 again.",
        after: "Well defended! f7 is safe and Scholar's mate fails.",
        accept: [
          "g7g6",
          "d8e7",
          "g8h6",
          "d8f6"
        ]
      }
    ],
    puzzles: "attackingF2F7"
  },
  {
    id: "arabian",
    group: "Checkmate patterns",
    title: "Arabian mate",
    text: [
      "The Arabian mate is one of the oldest known checkmates. A knight and a rook trap the king in a corner.",
      "The rook gives check right next to the king, and the knight protects the rook and covers the last escape square."
    ],
    exercises: [
      {
        fen: "r6k/1p3R2/1p2p2p/7N/8/p7/6PP/7K w - - 0 38",
        goal: "line",
        moves: [
          "h5f6",
          "a3a2",
          "f7h7"
        ],
        prompt: "White to move. Find the Arabian mate.",
        hint: "Knight and rook work together against a king in the corner.",
        after: "Arabian mate! The whole line: Nf6! a2 Rh7#."
      },
      {
        fen: "2kr3r/1pp5/4p1p1/R2pPn2/Q2n1Pp1/8/P4B1P/5RK1 b - - 0 21",
        goal: "line",
        moves: [
          "d4f3",
          "g1h1",
          "h8h2"
        ],
        prompt: "Black to move. Find the Arabian mate.",
        hint: "Knight and rook work together against a king in the corner.",
        after: "Arabian mate! The whole line: Nf3+! Kh1 Rxh2#."
      },
      {
        fen: "4r1k1/pR5p/2p3p1/8/3pNB2/3P2P1/1Pr2PKP/4q3 w - - 6 29",
        goal: "line",
        moves: [
          "e4f6",
          "g8h8",
          "b7h7"
        ],
        prompt: "White to move. Find the Arabian mate.",
        hint: "Knight and rook work together against a king in the corner.",
        after: "Arabian mate! The whole line: Nf6+! Kh8 Rxh7#."
      }
    ],
    puzzles: "arabianMate"
  },
  {
    id: "anastasia",
    group: "Checkmate patterns",
    title: "Anastasia's mate",
    text: [
      "In Anastasia's mate, the king is stuck on the edge of the board, blocked by its own pawn.",
      "A knight takes away the king's escape squares, and a rook or queen gives checkmate along the edge."
    ],
    exercises: [
      {
        fen: "2rr4/1p6/p7/8/5Np1/1KN3k1/5R2/8 w - - 2 45",
        goal: "line",
        moves: [
          "c3e4",
          "g3h4",
          "f2h2"
        ],
        prompt: "White to move. Find Anastasia's mate.",
        hint: "A knight cuts off the king's escape, and a rook or queen mates on the edge.",
        after: "Anastasia's mate! The whole line: Ne4+! Kh4 Rh2#."
      },
      {
        fen: "r1b1r2k/1p1pNppp/1pp5/8/4P3/3P2P1/PP1K1PP1/R6R w - - 4 18",
        goal: "line",
        moves: [
          "h1h7",
          "h8h7",
          "a1h1"
        ],
        prompt: "White to move. Find Anastasia's mate.",
        hint: "A knight cuts off the king's escape, and a rook or queen mates on the edge.",
        after: "Anastasia's mate! The whole line: Rxh7+! Kxh7 Rh1#."
      },
      {
        fen: "r4rk1/pp3ppp/1bbpn3/3Np2R/1PP1P3/P2BP1qP/4Q1P1/R5K1 w - - 7 21",
        goal: "line",
        moves: [
          "d5e7",
          "g8h8",
          "h5h7",
          "h8h7",
          "e2h5"
        ],
        prompt: "White to move. Find Anastasia's mate.",
        hint: "A knight cuts off the king's escape, and a rook or queen mates on the edge.",
        after: "Anastasia's mate! The whole line: Ne7+! Kh8 Rxh7+ Kxh7 Qh5#."
      }
    ],
    puzzles: "anastasiaMate"
  },
  {
    id: "boden",
    group: "Checkmate patterns",
    title: "Boden's mate",
    text: [
      "In Boden's mate, two bishops on crossing diagonals checkmate a king that is boxed in by its own pieces.",
      "It often happens against a king that has castled queenside, so watch for open diagonals near your king."
    ],
    exercises: [
      {
        fen: "r3k1nr/pp2b2p/2p3p1/q3Pp2/3PpB2/1BPb3Q/PP1N2PP/2KR3R b kq - 7 15",
        goal: "line",
        moves: [
          "a5c3",
          "b2c3",
          "e7a3"
        ],
        prompt: "Black to move. Find Boden's mate.",
        hint: "Two bishops on crossing diagonals can mate a king that is boxed in by its own pieces.",
        after: "Boden's mate! The whole line: Qxc3+! bxc3 Ba3#."
      },
      {
        fen: "r1b1qk1r/ppppb3/5np1/6Qp/2BnP3/8/PP3PPP/RNB1K2R w KQ - 0 12",
        goal: "line",
        moves: [
          "g5h6",
          "h8h6",
          "c1h6"
        ],
        prompt: "White to move. Find Boden's mate.",
        hint: "Two bishops on crossing diagonals can mate a king that is boxed in by its own pieces.",
        after: "Boden's mate! The whole line: Qh6+! Rxh6 Bxh6#."
      },
      {
        fen: "2kr1b1r/ppp3pp/2n1bp2/4p3/8/1PP1BNPP/P3PPB1/R1K4R b - - 0 12",
        goal: "line",
        moves: [
          "f8a3",
          "c1b1",
          "e6f5"
        ],
        prompt: "Black to move. Find Boden's mate.",
        hint: "Two bishops on crossing diagonals can mate a king that is boxed in by its own pieces.",
        after: "Boden's mate! The whole line: Ba3+! Kb1 Bf5#."
      }
    ],
    puzzles: "bodenMate"
  },
  {
    id: "hook",
    group: "Checkmate patterns",
    title: "Hook mate",
    text: [
      "A rook, a knight and a pawn work together: the rook gives check next to the king, the knight protects the rook and the pawn protects the knight.",
      "One of the defender's own pawns blocks the king's last escape square."
    ],
    exercises: [
      {
        fen: "r1kr4/1Np2p2/2P2p2/7p/4P1q1/2P3P1/PP3b1P/1K1RR3 w - - 0 25",
        goal: "mate",
        prompt: "White to move. Find the hook mate.",
        hint: "Rook check next to the king, protected by your knight.",
        after: "Hook mate! 25.Rxd8#."
      },
      {
        fen: "8/6R1/p2R2bp/4p1k1/4Pn2/4BPK1/1r6/8 b - - 7 48",
        goal: "mate",
        prompt: "Black to move. Find the hook mate.",
        hint: "Rook check next to the king, protected by your knight.",
        after: "Hook mate! 48...Rg2#."
      },
      {
        fen: "1rb2k2/6Nr/p6P/1p1B4/2n5/5P2/PPP5/1K2R3 w - - 3 33",
        goal: "mate",
        prompt: "White to move. Find the hook mate.",
        hint: "Rook check next to the king, protected by your knight.",
        after: "Hook mate! 33.Re8#."
      }
    ],
    puzzles: "hookMate"
  },
  {
    id: "opera",
    group: "Checkmate patterns",
    title: "Opera mate",
    text: [
      "A rook checks the king on its back rank, and a bishop protects the rook so the king can't take it.",
      "It is named after Morphy's famous Opera Game (Paris, 1858), which ended this way."
    ],
    exercises: [
      {
        fen: "2N5/5kp1/2p2r1p/1p1p4/1P5Q/P3R1Pb/2B1P2P/6K1 b - - 0 45",
        goal: "mate",
        prompt: "Black to move. Find the Opera mate.",
        hint: "Give a rook check that your bishop protects.",
        after: "Opera mate! 45...Rf1#."
      },
      {
        fen: "6k1/p3Qpb1/5r2/6pp/2pP4/2P1B1Pb/PP2R2P/5RK1 b - - 0 26",
        goal: "mate",
        prompt: "Black to move. Find the Opera mate.",
        hint: "Give a rook check that your bishop protects.",
        after: "Opera mate! 26...Rxf1#."
      },
      {
        fen: "2kr4/ppp1bppp/8/8/1P6/1b2PP2/1B4PP/2K2BNR b - - 0 16",
        goal: "mate",
        prompt: "Black to move. Find the Opera mate.",
        hint: "Give a rook check that your bishop protects.",
        after: "Opera mate! 16...Rd1#."
      }
    ],
    puzzles: "operaMate"
  },
  {
    id: "pillsbury",
    group: "Checkmate patterns",
    title: "Pillsbury's mate",
    text: [
      "A rook gives the checkmate, and a bishop helps by covering the squares the king would escape to."
    ],
    exercises: [
      {
        fen: "2k1r3/1pp5/p5Qp/5Np1/1Pb2b2/P1P4P/6P1/4R2K b - - 0 29",
        goal: "mate",
        prompt: "Black to move. Find Pillsbury's mate.",
        hint: "Your rook gives check; your bishop covers the escape square.",
        after: "Pillsbury's mate! 29...Rxe1#."
      },
      {
        fen: "1b3r1k/6p1/p5p1/8/1PP3Q1/P6P/6P1/5R1K b - - 0 38",
        goal: "mate",
        prompt: "Black to move. Find Pillsbury's mate.",
        hint: "Your rook gives check; your bishop covers the escape square.",
        after: "Pillsbury's mate! 38...Rxf1#."
      },
      {
        fen: "r1k2b1r/6pp/1nP5/1P1pR3/p3bB2/2P2N2/P4PPP/R5K1 w - - 3 23",
        goal: "mate",
        prompt: "White to move. Find Pillsbury's mate.",
        hint: "Your rook gives check; your bishop covers the escape square.",
        after: "Pillsbury's mate! 23.Re8#."
      }
    ],
    puzzles: "pillsburysMate"
  },
  {
    id: "morphy",
    group: "Checkmate patterns",
    title: "Morphy's mate",
    text: [
      "The opposite of Pillsbury's mate: a bishop gives the checkmate, and a rook helps by keeping the king trapped."
    ],
    exercises: [
      {
        fen: "r4rk1/ppp2Rpp/8/4n3/2B5/2P2R1P/P1P3P1/6K1 w - - 0 19",
        goal: "mate",
        prompt: "White to move. Find Morphy's mate.",
        hint: "The bishop gives check; the rook takes away the escape squares.",
        after: "Morphy's mate! 19.Rxf8#."
      },
      {
        fen: "r3kbr1/pbp2p2/5n1p/4p3/8/2N2Q2/PPPP1N1P/R1B2R1K b q - 0 15",
        goal: "mate",
        prompt: "Black to move. Find Morphy's mate.",
        hint: "The bishop gives check; the rook takes away the escape squares.",
        after: "Morphy's mate! 15...Bxf3#."
      },
      {
        fen: "3r3k/pp5p/2p2q2/8/2P5/4P3/PBB4P/4K1R1 w - - 0 29",
        goal: "mate",
        prompt: "White to move. Find Morphy's mate.",
        hint: "The bishop gives check; the rook takes away the escape squares.",
        after: "Morphy's mate! 29.Bxf6#."
      }
    ]
  },
  {
    id: "epaulette",
    group: "Checkmate patterns",
    title: "Epaulette mate",
    text: [
      "The king is in check, and the two squares on either side of it are blocked by its own pieces, like the epaulettes on the shoulders of a uniform."
    ],
    exercises: [
      {
        fen: "2r1k2r/2q1bpp1/p3p1p1/1p1pP1P1/7P/P3BPQ1/1PP5/1NKR3R b k - 0 21",
        goal: "mate",
        prompt: "Black to move. Find the epaulette mate.",
        hint: "The king's own pieces stand on both sides of it.",
        after: "Epaulette mate! 21...Qxc2#."
      },
      {
        fen: "2r1k2r/1b1p1ppp/2q1p3/p4P2/1p2P1P1/4Q3/PPP3BP/1NKR1R2 b k - 0 18",
        goal: "mate",
        prompt: "Black to move. Find the epaulette mate.",
        hint: "The king's own pieces stand on both sides of it.",
        after: "Epaulette mate! 18...Qxc2#."
      },
      {
        fen: "8/r5p1/k6p/p1Ppp3/3p4/6P1/3KPP1P/1R6 w - - 2 38",
        goal: "mate",
        prompt: "White to move. Find the epaulette mate.",
        hint: "The king's own pieces stand on both sides of it.",
        after: "Epaulette mate! 38.Rb6#."
      }
    ],
    puzzles: "epauletteMate"
  },
  {
    id: "swallowstail",
    group: "Checkmate patterns",
    title: "Swallow's tail mate",
    text: [
      "Also called the Gu\xE9ridon mate. The pieces around the mated king form a V shape, like a swallow's tail: a protected queen checks the king up close, and the king's own pieces block the squares it would run to."
    ],
    exercises: [
      {
        fen: "8/p4p1p/1b3qpk/3B4/4P3/P2Q3P/5BK1/7R b - - 0 40",
        goal: "mate",
        prompt: "Black to move. Find the swallow's tail mate.",
        hint: "A protected queen check right next to the king.",
        after: "Swallow's tail mate! 40...Qxf2#."
      },
      {
        fen: "r2q1b1r/ppp1k1pp/2npbn2/4p1N1/2Q1P3/2P5/PP1P1PPP/RNB1K2R w KQ - 4 9",
        goal: "mate",
        prompt: "White to move. Find the swallow's tail mate.",
        hint: "A protected queen check right next to the king.",
        after: "Swallow's tail mate! 9.Qxe6#."
      },
      {
        fen: "r2r4/6Q1/2k1q3/1p1pBpP1/p2P4/P1P5/1P6/5RK1 w - - 4 40",
        goal: "mate",
        prompt: "White to move. Find the swallow's tail mate.",
        hint: "A protected queen check right next to the king.",
        after: "Swallow's tail mate! 40.Qc7#."
      }
    ]
  },
  {
    id: "corner",
    group: "Checkmate patterns",
    title: "Corner mate",
    text: [
      "A rook or queen keeps the king stuck in the corner, and a knight gives the checkmate."
    ],
    exercises: [
      {
        fen: "6k1/pp2R1pp/3R4/2p5/6r1/7n/PP5P/5B1K b - - 0 26",
        goal: "line",
        prompt: "Black to move. Find the corner mate.",
        hint: "The king is stuck in the corner. Which knight check finishes it?",
        after: "Corner mate! 26...Nf2#.",
        moves: [
          "h3f2"
        ]
      },
      {
        fen: "r1bqn1rk/ppp1n2p/3p4/3Pp1NN/4Pp2/2PB3P/PP2KP2/R5QR w - - 1 19",
        goal: "mate",
        prompt: "White to move. Find the corner mate.",
        hint: "The king is stuck in the corner. Which knight check finishes it?",
        after: "Corner mate! 19.Nf7#."
      },
      {
        fen: "r1b2B1k/pp1p1ppp/2p5/5Pq1/4P1n1/PB6/2P2P1P/R2QR2K b - - 0 20",
        goal: "mate",
        prompt: "Black to move. Find the corner mate.",
        hint: "The king is stuck in the corner. Which knight check finishes it?",
        after: "Corner mate! 20...Nxf2#."
      }
    ]
  },
  {
    id: "double-bishop",
    group: "Checkmate patterns",
    title: "Double bishop mate",
    text: [
      "Two bishops on neighbouring diagonals give mate to a king that is blocked in by its own pieces.",
      "Compare Boden's mate, where the two bishops' diagonals cross instead."
    ],
    exercises: [
      {
        fen: "5k2/7p/p3p3/2bb4/2N3p1/P2B1P2/2P4P/1R5K b - - 0 32",
        goal: "mate",
        prompt: "Black to move. Find the double bishop mate.",
        hint: "Your two bishops work side by side.",
        after: "Double bishop mate! 32...Bxf3#."
      },
      {
        fen: "r7/ppk2ppp/2p5/2bbP3/5P2/2P2BP1/PB5P/R6K b - - 2 21",
        goal: "mate",
        prompt: "Black to move. Find the double bishop mate.",
        hint: "Your two bishops work side by side.",
        after: "Double bishop mate! 21...Bxf3#."
      },
      {
        fen: "2n2bk1/7p/p1n1pBp1/1p2P3/8/P5PP/BP3PK1/8 w - - 0 39",
        goal: "mate",
        prompt: "White to move. Find the double bishop mate.",
        hint: "Your two bishops work side by side.",
        after: "Double bishop mate! 39.Bxe6#."
      }
    ]
  },
  {
    id: "dovetail",
    group: "Checkmate patterns",
    title: "Dovetail mate",
    text: [
      "Also called Cozio's mate. A queen gives check right next to the king, and the king's only two escape squares are blocked by its own pieces."
    ],
    exercises: [
      {
        fen: "6k1/2p2qpp/1pQ5/p3p3/4P3/P1B3KP/2P3P1/8 b - - 0 26",
        goal: "mate",
        prompt: "Black to move. Find the dovetail mate.",
        hint: "Queen check next to the king; its own pieces do the rest.",
        after: "Dovetail mate! 26...Qf4#."
      },
      {
        fen: "r1b2rk1/pppp1ppp/5q2/8/3bP1P1/2NP2KP/PPP1N3/R2Q1B1R b - - 2 13",
        goal: "mate",
        prompt: "Black to move. Find the dovetail mate.",
        hint: "Queen check next to the king; its own pieces do the rest.",
        after: "Dovetail mate! 13...Qf2#."
      },
      {
        fen: "2kr3r/ppp1p1b1/8/1P2P2q/P1QP4/2P2RK1/3B2P1/4R3 b - - 0 27",
        goal: "mate",
        prompt: "Black to move. Find the dovetail mate.",
        hint: "Queen check next to the king; its own pieces do the rest.",
        after: "Dovetail mate! 27...Qh4#."
      }
    ]
  },
  {
    id: "kill-box",
    group: "Checkmate patterns",
    title: "Kill box mate",
    text: [
      "A rook gives check right next to the enemy king, protected by a queen that also covers the escape squares. Together they trap the king in a 3 by 3 box."
    ],
    exercises: [
      {
        fen: "k6r/pp4p1/5n2/8/3P3Q/PP3P1K/5qP1/R1R5 b - - 2 32",
        goal: "line",
        prompt: "Black to move. Find the kill box mate.",
        hint: "Rook next to the king, queen behind it.",
        after: "Kill box mate! 32...Rxh4#.",
        moves: [
          "h8h4"
        ]
      },
      {
        fen: "r2q3r/ppp5/3p1Qbk/8/5R2/7P/PPP1B3/2K5 w - - 0 32",
        goal: "mate",
        prompt: "White to move. Find the kill box mate.",
        hint: "Rook next to the king, queen behind it.",
        after: "Kill box mate! 32.Rh4#."
      },
      {
        fen: "2r4k/ppr3p1/7p/4N3/8/q7/Q3RPPP/1K1R4 b - - 2 27",
        goal: "line",
        moves: [
          "c7c1",
          "d1c1",
          "c8c1"
        ],
        prompt: "Black to move. Find the kill box mate in 2 moves.",
        hint: "Rook next to the king, queen behind it.",
        after: "Kill box mate! The whole line: 27...Rc1+ 28.Rxc1 Rxc1#."
      }
    ]
  },
  {
    id: "triangle",
    group: "Checkmate patterns",
    title: "Triangle mate",
    text: [
      "A queen and a rook stand on the same rank or file with one square between them, each one square away from the enemy king. The three pieces form a triangle, and the king has nowhere to go."
    ],
    exercises: [
      {
        fen: "r3k1nr/p2R1pp1/b1p1p3/3pP1p1/3P1Q2/q1b5/P1P1NPPP/3K1B1R w kq - 0 15",
        goal: "mate",
        prompt: "White to move. Find the triangle mate.",
        hint: "Queen and rook make a triangle with the king.",
        after: "Triangle mate! 15.Qxf7#."
      },
      {
        fen: "7k/5Q1p/1p6/2p1q3/8/P2P1R2/2P3r1/R4K2 b - - 7 41",
        goal: "mate",
        prompt: "Black to move. Find the triangle mate.",
        hint: "Queen and rook make a triangle with the king.",
        after: "Triangle mate! 41...Qe2#."
      },
      {
        fen: "7r/3R4/p3kpp1/8/Pp5p/1P3Q2/2q3PP/7K w - - 0 33",
        goal: "mate",
        prompt: "White to move. Find the triangle mate.",
        hint: "Queen and rook make a triangle with the king.",
        after: "Triangle mate! 33.Qd5#."
      }
    ]
  },
  {
    id: "blind-swine",
    group: "Checkmate patterns",
    title: "Blind swine mate",
    text: [
      'Two rooks on the 7th rank (the "blind swine") team up to mate the king in a 2 by 2 corner area.'
    ],
    exercises: [
      {
        fen: "7R/r4pk1/p3b1p1/1p2P1p1/4r3/P7/1P3PK1/7R w - - 0 35",
        goal: "mate",
        prompt: "White to move. Find the blind swine mate.",
        hint: "Double up your rooks on the 7th rank.",
        after: "Blind swine mate! 35.R1h7#."
      },
      {
        fen: "r2r2k1/p2b1p1R/2p1p1p1/3nP3/3p3R/1P1B3P/6P1/6K1 w - - 1 34",
        goal: "line",
        moves: [
          "h7h8",
          "g8g7"
        ],
        then: "mate",
        prompt: "White to move. Find the blind swine mate in 2 moves.",
        hint: "Double up your rooks on the 7th rank.",
        after: "Blind swine mate! The whole line: 34.Rh8+ Kg7 35.R4h7#."
      },
      {
        fen: "r1b3k1/pp5p/2p1p1r1/2PpP1P1/4pR2/6P1/PP2B3/5RK1 w - - 1 27",
        goal: "line",
        moves: [
          "f4f8",
          "g8g7"
        ],
        then: "mate",
        prompt: "White to move. Find the blind swine mate in 2 moves.",
        hint: "Double up your rooks on the 7th rank.",
        after: "Blind swine mate! The whole line: 27.Rf8+ Kg7 28.R1f7#."
      }
    ]
  },
  {
    id: "balestra",
    group: "Checkmate patterns",
    title: "Balestra mate",
    text: [
      "A bishop gives the checkmate, while a queen blocks the king's remaining escape squares."
    ],
    exercises: [
      {
        fen: "r2qk2r/pp1b1ppp/3Q4/4p1N1/1PB1P1n1/P7/2P2PPP/b1B2RK1 w kq - 0 14",
        goal: "mate",
        prompt: "White to move. Find the Balestra mate.",
        hint: "The bishop gives check from a distance.",
        after: "Balestra mate! 14.Bxf7#."
      },
      {
        fen: "rn3rk1/pp2b1pn/2p4p/3pP3/8/5PPq/PP1N3P/R1BQR1KB b - - 0 18",
        goal: "line",
        moves: [
          "e7c5",
          "e1e3"
        ],
        then: "mate",
        prompt: "Black to move. Find the Balestra mate in 2 moves.",
        hint: "The bishop gives check from a distance.",
        after: "Balestra mate! The whole line: 18...Bc5+ 19.Re3 Bxe3#."
      },
      {
        fen: "R3Q3/1pkr2pp/1bp2p2/1Pp5/4P3/7q/1B6/R5K1 b - - 1 35",
        goal: "line",
        moves: [
          "c5c4",
          "b2d4"
        ],
        then: "mate",
        prompt: "Black to move. Find the Balestra mate in 2 moves.",
        hint: "The bishop gives check from a distance.",
        after: "Balestra mate! The whole line: 35...c4+ 36.Bd4 Bxd4#."
      }
    ]
  },
  {
    id: "vukovic",
    group: "Checkmate patterns",
    title: "Vukovi\u0107 mate",
    text: [
      "A rook and a knight team up: the rook gives mate, supported by a third piece (often a pawn), and the knight blocks the king's escape squares.",
      "These puzzles need an underpromotion: make a knight, not a queen!"
    ],
    exercises: [
      {
        fen: "8/8/8/k7/1n3Q2/1K6/p1r5/8 b - - 3 55",
        goal: "line",
        moves: [
          "a2a1n",
          "b3a3"
        ],
        then: "mate",
        prompt: "Black to move. Find the Vukovi\u0107 mate in 2 moves.",
        hint: "Promote to a knight with check.",
        after: "Vukovi\u0107 mate! The whole line: 55...a1=N+ 56.Ka3 Ra2#."
      },
      {
        fen: "5r1k/3p1B2/p5Pp/1p2pP2/3qP3/4n3/PP5P/6RK w - - 0 29",
        goal: "line",
        moves: [
          "g6g7",
          "h8h7",
          "g7f8n",
          "h7h8"
        ],
        then: "mate",
        prompt: "White to move. Find the Vukovi\u0107 mate in 3 moves.",
        hint: "Promote to a knight with check.",
        after: "Vukovi\u0107 mate! The whole line: 29.g7+ Kh7 30.gxf8=N+ Kh8 31.Rg8#."
      },
      {
        fen: "1r5k/5Q1p/3p4/3Pp2P/8/Pp6/3n4/K1R5 b - - 0 37",
        goal: "line",
        moves: [
          "b3b2",
          "a1a2",
          "b2c1n",
          "a2a1"
        ],
        then: "mate",
        prompt: "Black to move. Find the Vukovi\u0107 mate in 3 moves.",
        hint: "Promote to a knight with check.",
        after: "Vukovi\u0107 mate! The whole line: 37...b2+ 38.Ka2 bxc1=N+ 39.Ka1 Rb1#."
      }
    ]
  },
  {
    id: "fools",
    group: "Checkmate patterns",
    title: "Fool's mate",
    text: [
      "The fastest possible checkmate: it can happen after just two moves by White.",
      "After f3 (or f4) and g4, the diagonal from the black queen to the white king is wide open."
    ],
    exercises: [
      {
        fen: "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2",
        goal: "mate",
        prompt: "Black to move. Find Fool's mate.",
        hint: "The diagonal from d8 to e1 is open.",
        after: "Fool's mate! 2...Qh4#."
      },
      {
        fen: "rnbqkbnr/pppp1ppp/4p3/8/5PP1/8/PPPPP2P/RNBQKBNR b KQkq - 0 2",
        goal: "mate",
        prompt: "Black to move. Find Fool's mate.",
        hint: "The diagonal from d8 to e1 is open.",
        after: "Fool's mate! 2...Qh4#."
      }
    ]
  },
  {
    id: "legal",
    group: "Checkmate patterns",
    title: "L\xE9gal's mate",
    text: [
      "A famous opening trap: White gives away the queen, and if Black greedily takes it, two knights and a bishop mate the king.",
      "It is named after the French player L\xE9gal de Kermur (18th century)."
    ],
    exercises: [
      {
        fen: "rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5",
        goal: "line",
        moves: [
          "f3e5",
          "g4d1",
          "c4f7",
          "e8e7"
        ],
        then: "mate",
        prompt: "White to move. Black has just pinned your knight with ...Bg4. Spring L\xE9gal's trap: if Black grabs your queen, mate follows.",
        hint: "Ignore the pin: take on e5!",
        after: "L\xE9gal's mate! The whole line: 5.Nxe5 Bxd1 6.Bxf7+ Ke7 7.Nd5#."
      }
    ]
  },
  {
    id: "damiano",
    group: "Checkmate patterns",
    title: "Damiano's mate",
    text: [
      "A queen mates on h7 (or h2), protected by a pawn on g6 (or g3).",
      "The king's own rook on f8 blocks its escape."
    ],
    exercises: [
      {
        fen: "5rk1/5p2/6P1/7Q/8/8/5PPP/6K1 w - - 0 1",
        goal: "mate",
        prompt: "White to move. Find Damiano's mate.",
        hint: "Your g6 pawn protects h7.",
        after: "Damiano's mate! 1.Qh7#."
      }
    ]
  },
  {
    id: "lolli",
    group: "Checkmate patterns",
    title: "Lolli's mate",
    text: [
      "A pawn on f6 protects the queen as it mates on g7.",
      "It is very common after the defender has played ...g6."
    ],
    exercises: [
      {
        fen: "5rk1/5p1p/5PpQ/8/8/8/5PPP/6K1 w - - 0 1",
        goal: "mate",
        prompt: "White to move. Find Lolli's mate.",
        hint: "Your f6 pawn guards g7.",
        after: "Lolli's mate! 1.Qg7#."
      }
    ]
  },
  {
    id: "greco",
    group: "Checkmate patterns",
    title: "Greco's mate",
    text: [
      "A bishop on the long diagonal to g8 takes that square away, and the queen (or a rook) gives check along the h-file.",
      "The king's own g7 pawn blocks the last square."
    ],
    exercises: [
      {
        fen: "7k/6p1/8/8/2B5/8/5PPP/3Q2K1 w - - 0 1",
        goal: "mate",
        prompt: "White to move. Find Greco's mate.",
        hint: "Your bishop covers g8. Check along the h-file!",
        after: "Greco's mate! 1.Qh5#."
      }
    ]
  },
  {
    id: "blackburne",
    group: "Checkmate patterns",
    title: "Blackburne's mate",
    text: [
      "Two bishops and a knight: one bishop on the long diagonal covers g7, the knight on g5 protects h7, and the other bishop gives mate on h7."
    ],
    exercises: [
      {
        fen: "5rk1/5p2/8/6N1/8/3B4/1B3PPP/6K1 w - - 0 1",
        goal: "mate",
        prompt: "White to move. Find Blackburne's mate.",
        hint: "The knight on g5 protects h7.",
        after: "Blackburne's mate! 1.Bh7#."
      }
    ]
  },
  {
    id: "reti",
    group: "Checkmate patterns",
    title: "R\xE9ti's mate",
    text: [
      "From R\xE9ti vs Tartakower, Vienna 1910: White sacrifices the queen on d8, and then a bishop, guarded by the rook, mates the king.",
      "The king is boxed in by its own pieces."
    ],
    exercises: [
      {
        fen: "rnb1kb1r/pp3ppp/2p5/4q3/4n3/3Q4/PPPB1PPP/2KR1BNR w kq - 0 9",
        goal: "line",
        moves: [
          "d3d8",
          "e8d8",
          "d2g5",
          "d8c7"
        ],
        then: "mate",
        prompt: "White to move. Find R\xE9ti's mate in 3 moves.",
        hint: "A queen sacrifice: Qd8+!",
        after: "R\xE9ti's mate! The whole line: 9.Qd8+ Kxd8 10.Bg5+ Kc7 11.Bd8#."
      }
    ]
  },
  {
    id: "opening-center",
    group: "Opening principles",
    title: "Take the centre",
    text: [
      "The four squares in the middle (d4, e4, d5, e5) are the most important on the board. Pieces in the centre control more squares and can quickly go to either side.",
      "Good first moves put a pawn in the centre or develop a piece toward it."
    ],
    exercises: [
      {
        fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        goal: "choice",
        accept: [
          "e2e4",
          "d2d4",
          "c2c4",
          "g1f3"
        ],
        prompt: "Play a good first move.",
        hint: "Put a pawn in the centre, or bring a knight out toward it.",
        after: "A strong start \u2014 that move fights for the centre."
      }
    ]
  },
  {
    id: "opening-develop",
    group: "Opening principles",
    title: "Develop your pieces",
    text: [
      "Developing means bringing your knights and bishops off the back rank so they can join the game. Try to develop a different piece with each move.",
      "Knights before bishops is a good habit, and don't bring the queen out too early \u2014 she can be chased around."
    ],
    exercises: [
      {
        fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
        goal: "choice",
        accept: [
          "g1f3",
          "b1c3"
        ],
        prompt: "Develop a knight toward the centre.",
        hint: "Knights belong on f3 and c3.",
        after: "Good development \u2014 the knight controls central squares."
      }
    ]
  },
  {
    id: "opening-castle",
    group: "Opening principles",
    title: "Castle early",
    text: [
      "In the opening your king is safest after castling. Once your knight and bishop have left, castle \u2014 usually on the kingside.",
      "A king left in the centre is an easy target when the position opens up."
    ],
    exercises: [
      {
        fen: "r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4",
        goal: "line",
        moves: [
          "e1g1"
        ],
        prompt: "Your knight and bishop are out. Get your king safe.",
        hint: "The squares between your king and the h1 rook are empty.",
        after: "O-O! The king is safe and the rook is ready to join the game."
      }
    ]
  },
  {
    id: "zugzwang",
    group: "Endgame ideas",
    title: "Zugzwang and the opposition",
    text: [
      "Zugzwang is German for \u201Ccompulsion to move\u201D. It's a position where whoever has to move makes their own position worse. In chess you're not allowed to pass, so you have to move anyway.",
      "It decides many king-and-pawn endgames. When the two kings face each other with one square between them, the side that doesn't have to move has the opposition. The other king must step aside and let the enemy king through."
    ],
    exercises: [
      {
        fen: "3k4/8/4P3/3K4/8/8/8/8 w - - 0 1",
        goal: "choice",
        accept: [
          "d5d6"
        ],
        prompt: "Only one move wins. Put Black in zugzwang!",
        hint: "Put your king right in front of the black king, with one square between them.",
        after: "Kd6! Now Black has to move, and every move loses: ...Ke8 e7, or ...Kc8 e7, and the pawn queens. If it were White's move in this position, it would only be a draw."
      },
      {
        fen: "8/4k3/8/3K4/4P3/8/8/8 w - - 0 1",
        goal: "choice",
        accept: [
          "d5e5"
        ],
        prompt: "Take the opposition! Only one move wins.",
        hint: "Kings facing each other on the same file, one square apart, with Black to move.",
        after: "Ke5! You have the opposition. Black's king has to step aside, and yours walks past it: ...Kd7 Kf6, or ...Kf7 Kd6. Then the pawn follows. With White to move here, it would be a draw."
      }
    ],
    puzzles: "zugzwang"
  },
  {
    id: "promotion",
    group: "Endgame ideas",
    title: "Promoting a pawn",
    text: [
      "A pawn that reaches the last rank becomes a queen (or a rook, bishop or knight). Getting a new queen almost always wins the game.",
      "Look for ways to clear the pawn's path: checks, sacrifices that deflect the blocker, or a rook that covers the promotion square."
    ],
    exercises: [
      {
        fen: "r4k2/2bq1P2/b1p2R2/1pPppn2/p2P4/P1N1P3/1P4Qp/3K4 w - - 0 26",
        goal: "line",
        moves: [
          "g2g8",
          "f8e7",
          "f7f8q",
          "a8f8",
          "g8f8"
        ],
        prompt: "White to move. Make a new queen.",
        hint: "Clear the way for your pawn to reach the last rank.",
        after: "The pawn promoted! The whole line: Qg8+! Ke7 f8=Q+ Rxf8 Qxf8#."
      },
      {
        fen: "1rb2rk1/p5pp/8/6N1/6nP/1P4Q1/P1P1p1P1/R6K b - - 0 24",
        goal: "line",
        moves: [
          "f8f1",
          "a1f1",
          "e2f1q"
        ],
        prompt: "Black to move. Make a new queen.",
        hint: "Clear the way for your pawn to reach the last rank.",
        after: "The pawn promoted! The whole line: Rf1+! Rxf1 exf1=Q#.",
        accept: [
          "e2f1r"
        ]
      },
      {
        fen: "8/6bk/4p1p1/2n1P2p/p4P1P/P2p2P1/1q4BK/2Q1R3 b - - 1 43",
        goal: "line",
        moves: [
          "d3d2",
          "c1b2",
          "d2e1q"
        ],
        prompt: "Black to move. Make a new queen.",
        hint: "Clear the way for your pawn to reach the last rank.",
        after: "The pawn promoted! The whole line: d2! Qxb2 dxe1=Q."
      }
    ],
    puzzles: "promotion"
  }
];

// ../src/lesson-access.js
var FREE_PER_GROUP = { "The pieces": 99, "Special rules": 99, "Opening principles": 99, "Tactics": 4, "Checkmate patterns": 3, "Endgame ideas": 1 };
function lessonOpenFor(l, tier) {
  if (tier === "pro") return true;
  const i = lesson_data_default.filter((x) => x.group === l.group).indexOf(l);
  return i < (tier === "guest" ? 1 : FREE_PER_GROUP[l.group] ?? 1);
}

// ../src/not-found.js
var notFoundHtml = (what = "This page doesn\u2019t exist, or it isn\u2019t here any more.") => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Not found \xB7 CheckBlitz</title>
<style>:root{color-scheme:light dark}body{font:18px/1.5 "Hanken Grotesk",system-ui,sans-serif;background:light-dark(#fdf8f4,#1d0e15);color:light-dark(#2b1620,#f3e7da);margin:0;min-height:90vh;display:grid;place-items:center;text-align:center;padding:24px}h1{font:400 32px/1.2 Gloock,Georgia,serif;margin:16px 0 8px}a{color:inherit;font-weight:700}</style>
<main><img src="/icons/icon-192.png" alt="" width="72" height="72"><h1>Not found</h1><p>${what}</p><p><a href="/">Go to CheckBlitz</a></p></main></html>`;
var restingHtml = () => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Back soon \xB7 CheckBlitz</title>
<style>:root{color-scheme:light dark}body{font:18px/1.5 "Hanken Grotesk",system-ui,sans-serif;background:light-dark(#fdf8f4,#1d0e15);color:light-dark(#2b1620,#f3e7da);margin:0;min-height:90vh;display:grid;place-items:center;text-align:center;padding:24px}main{max-width:520px}h1{font:400 32px/1.2 Gloock,Georgia,serif;margin:16px 0 8px}a{color:inherit;font-weight:700}</style>
<main><img src="/icons/icon-192.png" alt="" width="72" height="72"><h1>This page is taking a break</h1><p>Something went wrong on our side. Please try again in a few minutes.</p><p>Until then you can still <a href="/board">play a bot</a>, solve <a href="/puzzles">puzzles</a> or do <a href="/lessons">lessons</a>.</p></main></html>`;

// ../src/endgame-lessons.js
var CHALLENGES = [
  {
    id: "c-queen",
    title: "Queen checkmate race",
    goal: "mate",
    learn: "q-mate",
    fen: "8/8/8/3k4/8/8/8/Q3K3 w - - 0 1",
    stars: [9, 13, 20],
    text: "Checkmate with king and queen. Squeeze the king to the edge with knight-jumps of the queen, then bring your king."
  },
  {
    id: "c-rook",
    title: "Rook checkmate race",
    goal: "mate",
    learn: "r-mate",
    fen: "8/8/8/3k4/8/8/8/R3K3 w - - 0 1",
    stars: [18, 24, 35],
    text: "Checkmate with king and rook. Use the rook to cut the king off and your king to push it back, one row at a time."
  },
  {
    id: "c-ladder",
    title: "Two-rook ladder sprint",
    goal: "mate",
    learn: "rr-mate",
    fen: "8/8/8/4k3/8/8/8/R3K2R w - - 0 1",
    stars: [6, 9, 15],
    text: "Two rooks mate on their own: walk the king to the edge with the ladder. No king needed!"
  },
  {
    id: "c-bishops",
    title: "Two bishops challenge",
    goal: "mate",
    learn: "bb-mate",
    fen: "8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1",
    stars: [22, 30, 45],
    text: "Checkmate with two bishops side by side. Build a wall with them and bring your king up to help."
  },
  {
    id: "c-bn",
    title: "Bishop and knight marathon",
    goal: "mate",
    learn: "bn-mate",
    fen: "8/8/8/4k3/8/8/8/1N2KB2 w - - 0 1",
    stars: [38, 45, 49],
    text: "The hardest basic mate: you must mate in a corner of your bishop\u2019s colour, before the 50-move rule saves Black."
  },
  {
    id: "c-qpawn",
    title: "Stop the pawn, then mate",
    goal: "mate",
    learn: "q-pawn",
    fen: "8/8/8/3Q4/8/8/3pk3/7K w - - 0 1",
    stars: [12, 16, 25],
    text: "Black\u2019s pawn is one step from queening. Use checks to force the king in front of it, bring your king closer, then win the pawn and mate."
  },
  {
    id: "c-kpawn",
    title: "Queen the pawn",
    goal: "promote",
    learn: "kp-win",
    fen: "8/4k3/8/4K3/8/4P3/8/8 w - - 0 1",
    stars: [8, 10, 15],
    text: "Win the king and pawn endgame and make a queen. Keep your king in front of the pawn and use the opposition."
  },
  {
    id: "c-lucena",
    title: "Build the bridge",
    goal: "promote",
    learn: "lucena",
    fen: "1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1",
    stars: [10, 14, 20],
    text: "The Lucena position: cut the king off, then build a bridge with your rook so your king can come out and the pawn can queen."
  }
];

// ../src/openings.js
var OPENINGS = [
  // ---------------- as White
  { id: "london", name: "London System", side: "white", lines: [
    "d4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2 Bd6 Bg3 O-O Bd3",
    "d4 d5 Bf4 c5 e3 Nc6 c3 Nf6 Nd2 e6 Ngf3 Bd6 Bg3 O-O Bd3",
    "d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3 c5 c3",
    "d4 Nf6 Bf4 e6 e3 c5 c3 b6 Nd2 Bb7 Ngf3 Be7 h3"
  ] },
  { id: "italian", name: "Italian Game", side: "white", lines: [
    "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 a4",
    "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6 c3",
    "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5 exd5 Nxd5"
  ] },
  { id: "ruy", name: "Ruy Lopez", side: "white", lines: [
    "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3",
    "e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8",
    "e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6 d4 exd4 Nxd4 c5 Nb3 Qxd1 Rxd1"
  ] },
  { id: "qg", name: "Queen's Gambit", side: "white", lines: [
    "d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 Rc1 c6",
    "d4 d5 c4 dxc4 e4 e5 Nf3 exd4 Bxc4 Nc6 O-O Be6",
    "d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O"
  ] },
  { id: "scotch", name: "Scotch Game", side: "white", lines: [
    "e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4",
    "e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bc4"
  ] },
  { id: "english", name: "English Opening", side: "white", lines: [
    "c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nb6 O-O Be7",
    "c4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 Nf3 e6 O-O Nge7"
  ] },
  // ---------------- as Black
  { id: "najdorf", name: "Sicilian Najdorf", side: "black", lines: [
    "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O",
    "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7 Qf3 Qc7",
    "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3 Be7 O-O O-O",
    "e4 c5 Nf3 d6 Bb5+ Bd7 Bxd7+ Qxd7 O-O Nc6 c3 Nf6",
    "e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6"
  ] },
  { id: "french", name: "French Defence", side: "black", lines: [
    "e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4 O-O",
    "e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 c4",
    "e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7 Bd3 c5 c3 Nc6 Ne2 cxd4 cxd4 f6",
    "e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O"
  ] },
  { id: "caro", name: "Caro-Kann Defence", side: "black", lines: [
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3",
    "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 O-O Nc6",
    "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4"
  ] },
  { id: "kid", name: "King's Indian Defence", side: "black", lines: [
    "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7",
    "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 e5 d5 Nh5",
    "d4 Nf6 Nf3 g6 g3 Bg7 Bg2 O-O O-O d6 c4 Nbd7 Nc3 e5",
    "d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 O-O Nbd7"
  ] },
  { id: "qgd", name: "Queen's Gambit Declined", side: "black", lines: [
    "d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6",
    "d4 d5 c4 e6 Nf3 Nf6 g3 Be7 Bg2 O-O O-O dxc4 Qc2 a6",
    "d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 c6 Qc2 Be7 e3 Nbd7"
  ] },
  { id: "scandi", name: "Scandinavian Defence", side: "black", lines: [
    "e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5 Bd2 e6",
    "e4 d5 exd5 Qxd5 Nc3 Qd6 d4 Nf6 Nf3 a6 g3 Bg4",
    "e4 d5 e5 Bf5 d4 e6"
  ] },
  { id: "e5black", name: "Open Games (1.e4 e5)", side: "black", lines: [
    "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6",
    "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Be2 h6 Nf3 e4 Ne5 Bd6",
    "e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8",
    "e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4 Ba6"
  ] }
];
var cleanSan = (s) => s.replace(/[+#!?]/g, "");
function buildTree(lines) {
  const root = { children: /* @__PURE__ */ new Map() };
  for (const line of lines) {
    let node = root;
    for (const san of line.split(" ")) {
      const k = cleanSan(san);
      if (!node.children.has(k)) node.children.set(k, { san, children: /* @__PURE__ */ new Map() });
      node = node.children.get(k);
    }
  }
  return root;
}
var trees = new Map(OPENINGS.map((o) => [o.id, buildTree(o.lines)]));

// ../src/past-self.js
var PAST_MIN = 5;
var PAST_PLIES = 30;
var PAST_MIN_PLIES = 10;
function pastRanges(n) {
  if (n < PAST_MIN) return [];
  if (n < 2 * PAST_MIN) return [{ who: "now", from: 0, n }];
  const first = Math.min(20, Math.floor(n / 2)), last = Math.min(30, n - first);
  return [{ who: "start", from: 0, n: first }, ...n >= 80 ? [{ who: "half", from: Math.floor(n / 2) - 10, n: 20 }] : [], { who: "now", from: n - last, n: last }];
}

// ../src/traps-data.json
var traps_data_default = [
  { id: "damiano", name: "The f-pawn trap", opening: "Damiano Defence", side: "white", fell: 73, idea: "Black protects a pawn with the wrong pawn, and you chase the king.", moves: "e2e4 e7e5 g1f3 f7f6 f3e5 f6e5 d1h5 e8e7 h5e5 e7f7 f1c4 d7d5 c4d5 f7g6", mistake: 5, steps: [[3, "You attack the pawn on e5."], [4, "Black protects it with the f-pawn. That is a weak move. It opens a road to Black\u2019s own king."], [5, "You take anyway and offer your knight. You want the f-pawn to leave, so that your queen can use that road."], [6, "Black takes the knight. It looks free, but now the line from h5 to the king on e8 is wide open."], [8, "Check. If Black blocks with the g-pawn, you take on e5 with check, and then the rook on h8."], [10, "You take a pawn with check. The king has to run again."], [12, "Your bishop joins in with another check. Black gives up a pawn to slow you down."], [14, "Every check brings a piece closer. That is why the king never gets time to hide."]], won: "You have three pawns for your knight, and Black\u2019s king stands in the open with no pieces to help it. You are winning.", dodge: "d8e7 e5f3", dodgeText: "Black attacks your knight and leaves it alone. Just step back. If the queen takes on e4, play Be2 and castle. She came out too early, and you will win time by chasing her.", also: { "10": ["e5d5"], d1: ["e5c4", "e5g4"] } },
  { id: "legal", name: "L\xE9gal\u2019s trap", opening: "Italian Game", side: "white", fell: 46, idea: "You let Black take your queen, and give checkmate with three small pieces.", moves: "e2e4 e7e5 g1f3 b8c6 f1c4 d7d6 b1c3 c8g4 h2h3 g4h5 f3e5 h5d1 c4f7 e8e7 c3d5", mistake: 9, steps: [[6, "Your knight and bishop are out. The bishop looks at f7, the weakest pawn near Black\u2019s king."], [8, "Black pins your knight. If it moves, the bishop can take your queen. So Black thinks it can\u2019t move."], [9, "You ask the bishop: do you take, or do you go?"], [10, "The bishop steps back to keep the pin. But on h5 nothing protects it."], [11, "You move the pinned knight! If Black takes it with the knight, your queen takes the bishop on h5. If that knight then takes on c4, Qb5 check wins it back."], [12, "Black takes your queen. Now look at the king on e8. Its own pieces stand in its way."], [14, "Check. Your knight on e5 protects the bishop, so the king has only one square."], [15, "Checkmate! Your two knights and your bishop cover every square around the king."]], won: "Checkmate, with your queen off the board. A pin to the queen is not a wall: the piece can move if the attack is worth more than a queen.", dodge: "g4f3 d1f3", dodgeText: "Black trades the bishop for your knight. Take back with the queen. She looks at f7 together with your bishop, and you still have both bishops.", also: {} },
  { id: "vienna", name: "The Vienna trap", opening: "Vienna Gambit", side: "white", fell: 33, idea: "You give a pawn, and Black\u2019s knight has to go all the way home.", moves: "e2e4 e7e5 b1c3 g8f6 f2f4 e5f4 e4e5 d8e7 d1e2 f6g8 g1f3", mistake: 5, steps: [[4, "Your knight protects e4, so your f-pawn is free to move."], [5, "You offer a pawn. You want Black\u2019s e-pawn to leave the middle."], [6, "Black takes it. But the pawn on e5 was the only thing that held your own e-pawn back."], [7, "Your pawn attacks the knight. Every square is bad except g8, where it started. On g4 your queen would simply take it."], [8, "Black pins your pawn. If it takes the knight now, your king is in check."], [9, "You put your queen between your king and the pawn. The pin is gone, and you attack the knight again."], [10, "So the knight goes home after all. Its trip took two moves and led nowhere."], [11, "You bring out another piece. When you are ahead in the race, keep running."]], won: "You have two knights out and a strong pawn on e5. Black\u2019s queen blocks her own bishop. This trap wins time, not a piece. Next, play d4 and take back the pawn on f4 with your bishop.", dodge: "d7d5 f4e5 f6e4 g1f3", dodgeText: "Black hits back in the middle. That is the best answer. Take on e5 and bring out your other knight. The game is equal, and you know where your pieces go.", also: { "10": ["d2d4"], d1: ["e4d5", "g1f3", "d2d3"], d3: ["d1f3", "c3e4", "d2d3"] } },
  { id: "petrov", name: "The copycat trap", opening: "Petrov Defence", side: "white", fell: 7, idea: "Black copies your moves once too often and loses the queen.", moves: "e2e4 e7e5 g1f3 g8f6 f3e5 f6e4 d1e2 e4f6 e5c6 d8e7 c6e7 f8e7", mistake: 7, steps: [[4, "You attack e5. Black does not protect it, but attacks your pawn in the same way."], [6, "You take a pawn, and Black copies you too soon. Both e-pawns are gone, so the e-file is open."], [7, "Your queen attacks the knight on e4."], [8, "The knight runs away. Now only your own knight stands between your queen and Black\u2019s king."], [9, "Your knight jumps away, and your queen gives check. The knight attacks Black\u2019s queen at the same time. Black can\u2019t stop both."], [10, "Black has to answer the check first. That is why this works."], [12, "You take the queen, and Black takes your knight."]], won: "You won a queen for a knight. When you move one piece and another one gives check, it is called a discovered check.", dodge: "d8e7 e2e4 d7d6 d2d4", dodgeText: "Black\u2019s queen uses the open file too. Take the knight. Black attacks yours with the d-pawn, and it can\u2019t run away, because your queen stands behind it. Protect it with d4, and you stay a pawn ahead.", also: { d3: ["f2f4"] } },
  { id: "fried-liver", name: "The Fried Liver", opening: "Two Knights Defence", side: "white", fell: 35, idea: "You give a knight to pull Black\u2019s king into the middle of the board.", moves: "e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5 e4d5 f6d5 g5f7 e8f7 d1f3 f7e6 b1c3", mistake: 9, steps: [[6, "Your bishop looks at f7. Only Black\u2019s king protects that pawn."], [7, "Now your knight attacks f7 too. That is two attackers against one defender."], [9, "Black closes your bishop\u2019s road with a pawn, and you take it."], [10, "Taking back looks normal. But the knight has left f6, so your queen can come to f3."], [12, "You attack the queen and the rook, so the king has to take your knight."], [14, "Check, and you attack the knight on d5 as well. The king walks forward to protect it. If it goes back, you take that knight."], [15, "You attack the knight on d5 a third time. It can\u2019t move away, because your bishop would give check to the king behind it."]], won: "Black has an extra knight, but the king is stuck in the middle, in front of all your pieces. It is very hard to defend. Don\u2019t hurry: castle, and bring your rook to the e-file.", dodge: "c6a5 c4b5 c7c6 d5c6 b7c6 b5d3", dodgeText: "Black attacks your bishop instead. That is the best move. Give a check first, take on c6, and bring your bishop back. You are a pawn ahead, and Black\u2019s pieces come out fast, so be careful.", also: { "10": ["d2d4"], d5: ["b5e2", "d1f3"] } },
  { id: "opera", name: "Morphy\u2019s opera trap", opening: "Philidor Defence", side: "white", fell: 55, idea: "Your queen attacks two pawns at once, and Black can protect only one.", moves: "e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b3b7 e7b4 b7b4 f8b4 c1d2", mistake: 11, steps: [[5, "You attack e5 a second time, and your pieces get open roads."], [6, "Black pins your knight, so that it can\u2019t take on e5."], [7, "You take with the pawn. If Black takes back at once, trade queens. Then the pin is gone, and your knight takes on e5 for free."], [10, "So Black has to give up the bishop first. Your queen comes out, and it costs you no time."], [11, "Now you want Qxf7 checkmate."], [12, "Black closes the queen\u2019s road to f7 and brings out a piece. It looks perfect."], [13, "But your queen has another road. She attacks f7 together with your bishop, and also the pawn on b7."], [15, "Black saves f7, so you take on b7. Now you attack the rook in the corner."], [19, "Black saves the rook with a trade of queens. That is fine for you."]], won: "You are a pawn ahead and have two bishops. Paul Morphy played this in a famous game at the opera in Paris in 1858. Instead of taking on b7, Morphy played Nc3 and went for the king.", dodge: "d8f6 f3b3", dodgeText: "Black\u2019s queen protects f7. Play Qb3 anyway: the pawn on b7 is still in danger. Black\u2019s queen also stands on the square the knight wanted.", also: { "18": ["c2c3", "e1e2"], d1: ["f3h3"] } },
  { id: "french", name: "The French queen trap", opening: "French Defence", side: "white", fell: 9, idea: "You leave a pawn alone. The queen that takes it is lost.", moves: "e2e4 e7e6 d2d4 d7d5 e4e5 c7c5 c2c3 b8c6 g1f3 d8b6 f1d3 c5d4 c3d4 c6d4 f3d4 b6d4 d3b5 c8d7 b5d7 e8d7 d1d4", mistake: 13, steps: [[6, "You take space in the middle, and Black attacks your pawn on d4."], [10, "Black attacks d4 again and again. You protect it with a pawn, a knight and your queen."], [11, "Your bishop steps in front of your queen, so she doesn\u2019t protect d4 any more. It looks like a mistake, but it is bait."], [13, "Black trades one pair of pawns."], [14, "Black takes the pawn. Two black pieces attack it, and only your knight protects it."], [16, "You trade knights, and Black\u2019s queen lands on d4. She stands on the same file as your queen."], [17, "Your bishop moves away with check. Now your queen attacks hers, and Black has no time to save her."], [20, "Black blocks, and you trade bishops with another check. Black still has no time."], [21, "Now you take the queen."]], won: "You won a queen for a pawn. It worked because the bishop moved with check. Always ask what stands behind a piece.", dodge: "c8d7 d3e2", dodgeText: "Black blocks the check before it comes. Now d4 is really in danger. Move your bishop back to e2, and your queen protects the pawn again. The game is equal.", also: { "18": ["d1d4"], d1: ["e1g1", "d3c2", "b1d2", "d1e2", "a2a3"] } },
  { id: "caro", name: "The six-move checkmate", opening: "Caro-Kann Defence", side: "white", fell: 10, idea: "Black makes the most natural move on the board, and it is checkmate.", moves: "e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 b8d7 d1e2 g8f6 e4d6", mistake: 9, steps: [[7, "Your knight stands well in the middle."], [8, "Black wants to bring the other knight to f6. If you take it there, this knight can take back."], [9, "A strange move: the queen blocks your own bishop. But she looks down the e-file at Black\u2019s king."], [10, "Black plays the plan. Now look at the king on e8: every square around it is full of its own pieces."], [11, "Checkmate! The pawn on e7 can\u2019t take your knight, because your queen would then attack the king. A pinned pawn protects nothing."]], won: "Checkmate on move six. When a king is locked in by its own pieces, a knight is enough. This is called smothered mate.", dodge: "d7f6 g1f3", dodgeText: "Black moves the knight that stood in the king\u2019s way, so there is no checkmate. Bring out your other knight. Your game is still good. Your queen moves again later, so that the bishop can come out.", also: { d1: ["c2c3", "e4f6", "e4g5", "e2d3", "e2e3"] } },
  { id: "greedy-pawn", name: "The greedy pawn trap", opening: "Queen\u2019s Gambit Accepted", side: "white", fell: 95, idea: "Black tries to keep an extra pawn and loses a piece.", moves: "d2d4 d7d5 c2c4 d5c4 e2e3 b7b5 a2a4 c7c6 a4b5 c6b5 d1f3 b8c6 f3c6 c8d7 c6a6", mistake: 9, steps: [[3, "You offer a pawn on the side to win the middle."], [5, "Black takes it. You open the way for your bishop, which wants to take it back."], [6, "Black protects the pawn. It is greedy, and it opens the long line from f3 to the rook on a8."], [7, "You attack the pawn on b5 from the side."], [9, "Black protects it with another pawn, and you take."], [10, "Black takes back. The line to a8 has just lost its last pawn."], [11, "Your queen looks all the way to the rook in the corner. Black has no good way to close the line."], [13, "Black gives up a knight to save the rook, and you take it with check."], [15, "Black attacks your queen, and she steps away to a safe square."]], won: "You have a knight for one pawn. In the Queen\u2019s Gambit, trying to keep the extra pawn costs Black more than the pawn is worth.", dodge: "g8f6 f1c4", dodgeText: "Black sees the danger and leaves the pawn. Then take on c4 with your bishop. You are a pawn ahead, and your pieces come out easily.", also: { d1: ["b1c3", "b5c6", "c1d2"] } },
  { id: "morra", name: "The open file trap", opening: "Sicilian, Smith-Morra Gambit", side: "white", idea: "You give a bishop to pull the king away from the queen.", moves: "e2e4 c7c5 d2d4 c5d4 c2c3 d4c3 b1c3 d7d6 f1c4 g8f6 e4e5 d6e5 c4f7 e8f7 d1d8", mistake: 11, steps: [[5, "You offer a pawn to get your pieces out fast."], [9, "Black takes it. You have a knight and a bishop out, and Black has nothing out yet."], [10, "Black brings out a knight. It looks natural, but it comes too early."], [11, "Your pawn attacks the knight. Behind it, your queen looks down the d-file."], [12, "Black takes the pawn. Now the d-file is open, and the two queens face each other."], [14, "Only the king protects Black\u2019s queen. Your check pulls it away from her."], [15, "Nobody protects the queen now, so you take her."]], won: "You won a queen for a bishop. When one piece protects something important, look for a way to pull that piece away.", dodge: "f6d7 g1f3", dodgeText: "The knight goes back to d7 and closes the d-file. Bring out your other knight and castle soon. You are a pawn behind, but you have more pieces out than Black.", also: { d1: ["e5e6", "e5d6", "c4f7"] } },
  { id: "elephant", name: "The Elephant trap", opening: "Queen\u2019s Gambit Declined", side: "black", fell: 48, idea: "White thinks your knight can\u2019t move. You move it, and win a piece.", moves: "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 b8d7 c4d5 e6d5 c3d5 f6d5 g5d8 f8b4 d1d2 b4d2 e1d2 e8d8", mistake: 10, steps: [[7, "White\u2019s bishop pins your knight. If it moves, the bishop can take your queen."], [8, "You protect the knight with the other one. It is a good, normal move, and it hides a trap."], [10, "White trades pawns. Now it looks as if your d-pawn has no protection."], [11, "White takes it and trusts the pin."], [12, "You take the knight and let White have your queen! You can do this because you have a check ready."], [14, "The king has no square, and only the queen can block the check."], [17, "So you get your queen back."], [18, "Last, you take the bishop on d8."]], won: "You have a knight for a pawn. A knight that is pinned to a queen can still move. A knight that is pinned to a king can\u2019t.", dodge: "e2e3 f8e7", dodgeText: "White opens the way for the other bishop and leaves your pawn alone. Move your bishop to e7 and castle next. You have a solid, normal game, and you gave up nothing to try the trap.", also: { "15": ["e8d8"], d1: ["c7c6", "h7h6", "d7b6", "f8b4", "c7c5"] } },
  { id: "noahs-ark", name: "Noah\u2019s Ark trap", opening: "Ruy Lopez", side: "black", fell: 64, idea: "Your pawns walk forward and lock in White\u2019s bishop.", moves: "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 d7d6 d2d4 b7b5 a4b3 c6d4 f3d4 e5d4 d1d4 c7c5 d4d5 c8e6 d5c6 e6d7 c6d5 c5c4", mistake: 14, steps: [[7, "You ask the bishop to go, and it steps back."], [9, "You protect e5, and White attacks it again."], [11, "You chase the bishop once more. On b3 it has only a few squares left."], [14, "You trade knights in the middle."], [15, "White takes the pawn back with the queen. Now your pawns can move forward and win time."], [16, "You attack the queen. She has to move, and your next pawn move is ready."], [18, "White wants checkmate on f7 and also attacks your rook. Your bishop stops both, and it attacks the queen."], [20, "White gives a check. You block it and attack the queen again."], [22, "The door shuts. Your pawn closes the road to f7, and the bishop on b3 has no way out."]], won: "You win the bishop for two pawns. White\u2019s queen made four moves, and your pawns used that time.", dodge: "c2c3 d4c3 b1c3 c8e6", dodgeText: "White gives a pawn to get pieces out fast. You can take it. Then offer to trade White\u2019s strong bishop, and get your king safe soon. The game is about equal.", also: { "21": ["d7e6"], d1: ["d4d3", "g8f6", "f8e7", "c8b7"], d3: ["g8f6", "c7c5"] } },
  { id: "shilling", name: "The Shilling trap", opening: "Italian Game", side: "black", risky: true, fell: 22, idea: "You leave a pawn for White. Taking it ends in checkmate on move seven.", moves: "e2e4 e7e5 g1f3 b8c6 f1c4 c6d4 f3e5 d8g5 e5f7 g5g2 h1f1 g2e4 c4e2 d4f3", mistake: 6, steps: [[5, "White\u2019s knight attacks your pawn on e5, and your knight protects it."], [6, "You move your knight away and leave the pawn alone on purpose."], [7, "White takes the free pawn and also attacks f7."], [8, "Your queen attacks the knight on e5 and the pawn on g2 at the same time."], [10, "White attacks your queen and your rook. You don\u2019t care: you take on g2 and attack the rook on h1."], [12, "Check. White has to put something in the way."], [14, "Checkmate! The bishop can\u2019t take your knight, because your queen would then attack the king. All the other squares are full of White\u2019s own pieces."]], won: "Checkmate on move seven. The bishop on e2 was pinned, so it could not help.", dodge: "f3d4 e5d4", dodgeText: "White simply takes your knight, and you take back. Now White has the better game, because you moved the same piece twice. Play ...Nf6 and castle soon.", also: { "11": ["d7d5", "g8f6"] } },
  { id: "lasker", name: "Lasker\u2019s trap", opening: "Albin Countergambit", side: "black", fell: 38, idea: "Your pawn reaches the last row and becomes a knight, not a queen.", moves: "d2d4 d7d5 c2c4 e7e5 d4e5 d5d4 e2e3 f8b4 c1d2 d4e3 d2b4 e3f2 e1e2 f2g1n e2e1 d8h4", mistake: 10, steps: [[4, "You answer White\u2019s gambit with one of your own."], [6, "White takes, and your pawn walks to d4. There it gets in the way of White\u2019s pieces."], [7, "White wants to trade off this strong pawn. It is natural, but it helps you."], [10, "First a check, then you take. White\u2019s bishop on d2 is now attacked twice."], [11, "White takes your bishop and forgets the small pawn."], [13, "Check. If the king takes the pawn, it leaves the queen, and your queen takes her."], [14, "Your pawn becomes a knight! That is check. If you make a queen, White has time to take your own queen first."], [16, "The king steps back, and your queen joins in with another check. If the rook takes your new knight earlier, ...Bg4 check wins White\u2019s queen."]], won: "White\u2019s king has to run into the middle, and your pieces are ready for it. You are winning.", dodge: "f2e3 d8h4 g2g3 h4e4", dodgeText: "White takes your pawn instead. Give a check, then attack the rook in the corner and the pawns on e3 and e5 at once. You get your pawn back with a good game.", also: { d1: ["b8c6", "b4d2"] } },
  { id: "budapest", name: "The Budapest trap", opening: "Budapest Gambit", side: "black", fell: 19, idea: "You let White take your bishop, and a knight gives checkmate.", moves: "d2d4 g8f6 c2c4 e7e5 d4e5 f6g4 c1f4 b8c6 g1f3 f8b4 b1d2 d8e7 a2a3 g4e5 a3b4 e5d3", mistake: 14, steps: [[4, "You offer a pawn on move two."], [6, "White takes it, and your knight goes after the pawn on e5."], [10, "White protects the pawn twice. You attack it with a second knight and give a check."], [12, "Your queen is the third attacker of e5. She also looks down the e-file at White\u2019s king."], [14, "White attacks your bishop. You take the pawn back and leave the bishop there."], [15, "White takes the bishop. Now look at the king on e1: its own pieces are all around it."], [16, "Checkmate! The pawn on e2 can\u2019t take your knight, because your queen would then attack the king."]], won: "Checkmate on move eight. Before you take a free piece, look at every check the other side has.", dodge: "f3e5 c6e5 e2e3 b4d2 d1d2 d7d6", dodgeText: "White takes your knight first and then protects d3. Now your bishop is really in danger, so trade it for the knight. Then play ...d6 and castle. You have your pawn back, and the game is about equal.", also: { d1: ["b4d2"], d3: ["b4c5"], d5: ["f7f6", "h7h5", "e8g8", "a7a6"] } },
  { id: "mortimer", name: "Mortimer\u2019s trap", opening: "Ruy Lopez", side: "black", fell: 34, idea: "You leave a pawn alone, and your queen wins the knight that takes it.", moves: "e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 d2d3 c6e7 f3e5 c7c6 b5a4 d8a5 b1c3 a5e5", mistake: 8, steps: [[7, "White protects e4. It is a quiet opening."], [8, "A strange move. Your knight leaves the pawn on e5 without protection. That is the bait."], [9, "White takes the pawn."], [10, "You attack the bishop, and it has to move. Careful: if White plays Nc4, answer ...d6. Don\u2019t take the bishop, because Nd6 would be checkmate."], [12, "Your queen gives check and also attacks the knight on e5. White can\u2019t stop both."], [14, "White stops the check, and you take the knight."]], won: "You have a knight for a pawn. A queen\u2019s check is strongest when it attacks something else too.", dodge: "e1g1 c7c6 b5a4 e7g6", dodgeText: "White castles and leaves your pawn alone. Chase the bishop, then bring your knight to g6, where it protects e5. Your game is fine.", also: { d1: ["e7g6"], d3: ["d7d6", "d8c7", "a7a5", "d8a5"] } },
  { id: "siberian", name: "The Siberian trap", opening: "Sicilian, Smith-Morra Gambit", side: "black", idea: "Your knight attacks the queen, and behind it waits a checkmate.", moves: "e2e4 c7c5 d2d4 c5d4 c2c3 d4c3 b1c3 b8c6 g1f3 e7e6 f1c4 d8c7 e1g1 g8f6 d1e2 f6g4 h2h3 c6d4 h3g4 d4e2 c4e2", mistake: 16, steps: [[7, "White gives you a pawn to get pieces out fast."], [12, "You bring out your pieces. Your queen looks along the line to h2, next to where White\u2019s king will be."], [16, "Your knight also looks at h2. Only White\u2019s knight on f3 and the king protect that square."], [17, "White wants to chase your knight away."], [18, "You leave that knight and attack the queen with the other one. If White\u2019s knight takes it, nobody stops ...Qh2 checkmate."], [21, "So White has to give up the queen."]], won: "You won a queen for two knights, and you have an extra pawn. It worked because the knight on f3 had two jobs and could do only one.", dodge: "f1d1 f8c5", dodgeText: "White\u2019s rook now covers d4, so your knight can\u2019t go there. Bring your bishop to c5 and look at f2 instead. You still have your extra pawn.", also: { d1: ["f8e7", "a7a6", "h7h5", "c7b8", "f8b4"] } },
  { id: "stafford", name: "The Stafford trap", opening: "Stafford Gambit", side: "black", risky: true, fell: 9, idea: "You give up your queen and checkmate with two bishops and a knight.", moves: "e2e4 e7e5 g1f3 g8f6 f3e5 b8c6 e5c6 d7c6 d2d3 f8c5 c1g5 f6e4 g5d8 c5f2 e1e2 c8g4", mistake: 10, steps: [[6, "You give White a pawn and offer to trade knights."], [8, "You take toward the d-file. Now your queen and both bishops have open roads."], [10, "White protects e4. Your bishop looks at f2, the weakest pawn near White\u2019s king."], [11, "White pins your knight to your queen and feels safe."], [12, "You move the pinned knight! If White takes it with the pawn, ...Bxf2 check pulls the king away and you win the queen."], [14, "White takes your queen. You give check, and your knight protects the bishop."], [16, "Checkmate! Your two bishops and your knight cover every square."]], won: "Checkmate on move eight. White had an extra queen, but no piece near the king.", dodge: "f1e2 f6g4 e2g4 d8h4", dodgeText: "White makes a calm move and is a pawn ahead. Attack f2 anyway. If the bishop takes your knight, your queen attacks that bishop and f2 at once, and you win the piece back. You are still a pawn behind.", also: {} },
  { id: "englund", name: "The Englund trap", opening: "Englund Gambit", side: "black", risky: true, fell: 18, idea: "Your queen goes hunting alone and ends on c1 with checkmate.", moves: "d2d4 e7e5 d4e5 b8c6 g1f3 d8e7 c1f4 e7b4 f4d2 b4b2 d2c3 f8b4 d1d2 b4c3 d2c3 b2c1", mistake: 10, steps: [[6, "You give up a pawn on move one and attack it with two pieces."], [8, "White protects the pawn. Your queen gives check and also attacks the bishop and the pawn on b2."], [10, "White blocks the check, and you take on b2. Now you attack the rook."], [11, "White protects the rook and attacks your queen. It looks as if you are in trouble."], [12, "Your bishop pins White\u2019s bishop to the king, so it can\u2019t take your queen."], [14, "White protects the bishop, and you take it."], [16, "White takes back with the queen, and she leaves c1 alone. Checkmate! If the knight takes back instead, you win the rook on a1."]], won: "Checkmate on move eight. White\u2019s queen had to guard c1, and you made her leave.", dodge: "b1c3 f8b4 a1b1 b2a3", dodgeText: "White lets the knight protect everything. This is the right answer, and White is now much better. Pin the knight and bring your queen back to a3. That is the price of this opening.", also: {} },
  { id: "fishing-pole", name: "The Fishing Pole", opening: "Ruy Lopez, Berlin", side: "black", risky: true, fell: 20, idea: "You leave a knight as bait, and your rook\u2019s file opens at White\u2019s king.", moves: "e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 e1g1 f6g4 h2h3 h7h5 h3g4 h5g4 f3e1 d8h4 f2f3 g4g3 d2d4 h4h2", mistake: 10, steps: [[7, "White castles early. Now you know where the king lives."], [8, "Your knight goes next to the king. White will want to chase it away."], [10, "You leave the knight there! If White takes it, your h-pawn takes back, and your rook gets an open file."], [11, "White takes the bait."], [12, "Now your rook on h8 looks straight down the h-file, and you attack the knight on f3."], [14, "Your queen joins the rook. You want checkmate on h1."], [16, "White makes a way out over f2. Your pawn closes it. Don\u2019t take on f3: closing the door is stronger."], [18, "Checkmate. Your pawn on g3 protects the queen and covers f2."]], won: "Checkmate. An open file next to the king is worth more than a knight.", dodge: "d2d3 f8c5", dodgeText: "White doesn\u2019t take and plays in the middle. Bring your bishop to c5 and look at f2. White is better now, because your knight and h-pawn have gone too far too early.", also: { "15": ["f8c5", "c6d4"], "17": ["h4h1", "e5d4", "a7a6", "g7g5", "f8c5"], d1: ["g4f6", "d7d6", "a7a6", "f8e7", "a8b8"] } }
];

// ../src/traps-core.js
var FREE_PER_SIDE = 5;
var trapById = (id) => traps_data_default.find((t) => t.id === id);
var trapsOf = (side) => traps_data_default.filter((t) => t.side === side);
var trapOpen = (t, pro) => pro || trapsOf(t.side).indexOf(t) < FREE_PER_SIDE;

// ../src/opening-study-data.json
var opening_study_data_default = [
  { id: "italian", name: "Italian Game", side: "white", first: 5, idea: "You bring your pieces out fast, castle early and aim at f7, the weakest pawn near Black\u2019s king.", plan: ["Point your bishop at f7.", "Castle quickly, then put your rook on e1.", "Get ready to push your d-pawn to d4."], lines: [{ name: "The main line", from: 0, steps: [[1, "Your pawn takes space in the middle, and your bishop and queen can come out."], [3, "Black does the same. Your knight comes out and attacks the pawn on e5 straight away."], [5, "Black protects the pawn. Your bishop goes to c4 and looks at f7, a pawn that only the king protects. This is the Italian Game."], [7, "Black copies you. This small pawn move has a big idea: it will support your d-pawn when it goes to d4."], [9, "Black attacks e4, so you protect it. Now your other bishop can come out too."], [11, "Your king is safe, and your rook joins the game."], [13, "The rook stands behind your e-pawn. When the middle opens, it is already on the right line."], [15, "Black may want to chase your bishop with a pawn. It steps back early and still looks at f7."], [17, "You stop Black\u2019s bishop from coming to g4, where it would pin your knight to your queen."]], next: "Your last knight goes to d2, f1 and then g3, close to Black\u2019s king. After that, push your pawn to d4.", arrows: ["b1d2", "d3d4"], also: { "0": ["d2d4", "g1f3", "c2c4"], "2": ["b1c3"], "4": ["f1b5", "d2d4", "b1c3"], "6": ["d2d3", "e1g1", "b1c3"], "8": ["b2b4", "d2d4"], "10": ["a2a4", "b1d2", "h2h3"], "12": ["b2b4", "h2h3", "b1d2"], "14": ["d3d4", "h2h3", "b1d2"], "16": ["b1d2", "a2a4", "b1a3"] }, moves: "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8 f1e1 a7a6 c4b3 c5a7 h2h3" }, { name: "If Black attacks e4 with \u2026Nf6", from: 5, steps: [[7, "Black attacks your pawn on e4 at once. You protect it calmly, and the road for your other bishop opens."], [9, "Black\u2019s bishop takes the quiet square. You castle, as always."], [11, "The same rook move as before. Different moves from Black, but your plan stays the same."], [13, "You get ready for d4. The pawn also gives your bishop a square to hide on, if Black\u2019s knight comes to a5."], [15, "Your last knight comes out. It is on its way to f1 and g3."]], next: "Bring the knight from d2 to f1 and g3. If Black attacks your bishop with \u2026Na5, move it to b5 and keep it.", arrows: ["d2f1", "d3d4"], also: { "0": ["d2d4", "g1f3", "c2c4"], "2": ["b1c3"], "4": ["f1b5", "d2d4", "b1c3"], "6": ["d2d4", "f3g5", "d1e2"], "8": ["b1c3", "b1d2", "h2h3"], "10": ["a2a4", "b1c3", "a2a3"], "12": ["a2a3", "a2a4", "c4b3"], "14": ["b2b4", "a2a4", "c4b3", "h2h3"] }, moves: "e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8e7 e1g1 e8g8 f1e1 d7d6 c2c3 h7h6 b1d2" }, { name: "If Black plays the slow \u2026d6", from: 5, steps: [[7, "Black\u2019s move is safe but slow. So you don\u2019t wait: take the middle at once."], [9, "You take back with the knight. It stands strongly in the middle."], [11, "Black attacks e4. You protect it and bring out your last knight."], [13, "Everything is ready, and your king is safe."], [15, "You keep Black\u2019s pieces away from g4. You have more space, so there is no hurry."]], next: "Put your rook on e1 and your bishop on f4. You have more room than Black, so keep your pieces and don\u2019t trade too many.", arrows: ["f1e1", "c1f4"], also: { "0": ["d2d4", "g1f3", "c2c4"], "2": ["b1c3"], "4": ["f1b5", "d2d4", "b1c3"], "6": ["c2c3", "b1c3", "e1g1"], "8": ["e1g1", "c4b5"], "10": ["e1g1", "d4c6", "c4b5"], "12": ["a2a4", "c1f4", "d4c6"], "14": ["c1f4", "d4c6", "f1e1"] }, moves: "e2e4 e7e5 g1f3 b8c6 f1c4 d7d6 d2d4 e5d4 f3d4 g8f6 b1c3 f8e7 e1g1 e8g8 h2h3" }] },
  { id: "scotch", name: "Scotch Game", side: "white", first: 5, idea: "You open the middle on move 3. Your pieces get open lines, and Black has to know what to do early.", plan: ["Open the middle with your d-pawn.", "Bring both knights and bishops out fast.", "Castle, then attack along the open lines."], lines: [{ name: "The main line", from: 0, steps: [[1, "You take space in the middle."], [3, "Your knight comes out and attacks e5."], [5, "Black protects the pawn, and you hit it again at once. This is the Scotch Game."], [7, "The pawns are traded. Your knight stands proudly in the middle."], [9, "Black attacks e4, and you protect it with your other knight."], [11, "Black pins that knight, so e4 is weak again. Trade knights first: then the knight on d4 can\u2019t be taken while you fix e4."], [13, "Now the bishop protects e4, and you are ready to castle."], [15, "Black hits the middle. You trade, so your bishop on d3 gets an open line to h7."], [17, "Your king is safe, and the pin on your knight means much less."], [19, "Your last bishop comes out and pins the knight that protects Black\u2019s king."], [21, "The queen looks at the pinned knight too. All your small pieces are out, and they look at Black\u2019s king."]], next: "Bring a rook to e1, where the line is open. Keep the pin on f6 as long as it annoys Black.", arrows: ["a1e1", "g5f6"], also: { "0": ["d2d4", "g1f3", "c2c4"], "2": ["b1c3"], "4": ["f1b5", "f1c4", "b1c3"], "8": ["d4c6"], "10": ["f2f3", "f1c4", "c1g5"], "12": ["f1e2", "c1d2", "f2f3"], "14": ["c1d2", "c1g5", "e1g1"], "16": ["a2a3", "d1e2", "h2h3"], "18": ["h2h3", "d1f3", "c1f4"], "20": ["f1e1", "a2a3", "h2h3"] }, moves: "e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6 b1c3 f8b4 d4c6 b7c6 f1d3 d7d5 e4d5 c6d5 e1g1 e8g8 c1g5 c7c6 d1f3" }, { name: "If Black plays \u2026Bc5", from: 7, steps: [[9, "Black attacks your knight. You protect it with a move that also brings out a piece."], [11, "The queen attacks the knight again. A small pawn move holds everything together."], [13, "Your bishop goes to its best square and looks at f7."], [15, "Both kings are safe. Your pieces in the middle are well protected."]], next: "Take more space with your f-pawn. If a knight comes to e5 to attack your bishop, step back to e2.", arrows: ["f2f4"], also: { "0": ["d2d4", "g1f3", "c2c4"], "2": ["b1c3"], "4": ["f1b5", "f1c4", "b1c3"], "8": ["d4b3", "d4c6"], "12": ["f1b5", "f1e2", "d1d2"], "14": ["c4b3", "d4c6", "d4c2"] }, moves: "e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 f8c5 c1e3 d8f6 c2c3 g8e7 f1c4 e8g8 e1g1" }, { name: "If Black trades knights on d4", from: 7, steps: [[9, "An early queen is often a target. Not here: Black has just traded the knight that could chase her."], [11, "You bring out a knight. Your queen looks at g7, so Black has trouble moving the bishop from f8."], [13, "You pin the knight to Black\u2019s queen."], [15, "You castle on the queen\u2019s side. Your rook lands on the d-line straight away, behind your queen."]], next: "You have much more space. Push your f-pawn to f4, and then think about e5.", arrows: ["f2f4", "e4e5"], also: { "0": ["d2d4", "g1f3", "c2c4"], "2": ["b1c3"], "4": ["f1b5", "f1c4", "b1c3"], "10": ["c1f4", "c1e3", "f2f3"], "12": ["f2f3", "h2h3", "c1e3", "c1f4"], "14": ["f2f3", "f1c4", "g5f4"] }, moves: "e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 c6d4 d1d4 d7d6 b1c3 g8f6 c1g5 f8e7 e1c1" }] },
  { id: "vienna", name: "Vienna Game", side: "white", first: 3, idea: "You bring out the other knight first. That keeps your f-pawn free, so you can attack early.", plan: ["Protect e4 with your knight.", "Push your f-pawn to f4 when Black plays \u2026Nf6.", "Castle and use the open f-line."], lines: [{ name: "The main line", from: 0, steps: [[1, "You take space in the middle."], [3, "Most players bring the other knight. Yours protects e4 and leaves the road open for your f-pawn. This is the Vienna Game."], [5, "You offer a pawn. If Black takes it, your e-pawn chases the knight."], [7, "Black hits back in the middle, which is the best answer. You take the pawn on e5."], [9, "The knight jumps in. Stay calm and bring out your own knight. It also stops a queen check on h4."], [11, "Your pawn protects e5, and your last bishop can come out."], [13, "You attack Black\u2019s strong knight on e4 and get ready to castle."], [15, "You take this pawn as it passes your own: en passant. Otherwise Black\u2019s knight would stay strong for a long time."], [17, "Your king is safe, and your rook stands on the open f-line."]], next: "Trade off the knight on e4, or make it leave. Then bring out your last bishop.", arrows: ["c3e4", "d3e4"], also: { "0": ["d2d4", "g1f3", "c2c4"], "2": ["g1f3"], "4": ["g1f3", "f1c4", "g2g3", "a2a3"], "6": ["g1f3", "e4d5"], "8": ["c3e4", "d1f3"], "10": ["d1e2", "f1d3", "d2d3"], "16": ["c1e3"] }, moves: "e2e4 e7e5 b1c3 g8f6 f2f4 d7d5 f4e5 f6e4 g1f3 f8e7 d2d4 e8g8 f1d3 f7f5 e5f6 e7f6 e1g1" }, { name: "If Black takes on f4", from: 5, steps: [[7, "Black\u2019s pawn has left the middle, so yours runs forward and attacks the knight."], [9, "The knight has only one good square: home. You bring out another piece, and you are far ahead."], [11, "Black attacks your strong pawn. You protect it with another one."], [13, "A nice point: Black\u2019s pawn on e5 can\u2019t take on d4, because your queen looks at the king behind it."]], next: "Take on e5 with your knight, and take the pawn on f4 with your bishop. Then castle on the queen\u2019s side.", arrows: ["f3e5", "c1f4"], also: { "0": ["d2d4", "g1f3", "c2c4"], "2": ["g1f3"], "4": ["g1f3", "f1c4", "g2g3", "a2a3"], "8": ["d1e2"], "10": ["d1e2"], "12": ["f1b5"] }, moves: "e2e4 e7e5 b1c3 g8f6 f2f4 e5f4 e4e5 f6g8 g1f3 d7d6 d2d4 d6e5 d1e2" }, { name: "If Black plays \u2026Nc6 and \u2026Bc5", from: 3, steps: [[5, "Black\u2019s knight guards the middle, so you play more quietly. Your bishop looks at f7."], [7, "A surprise! The black bishop has left f8, so nothing protects the pawn on g7. Your queen attacks it."], [9, "Black protects the pawn, but the king\u2019s side is weaker now. You threaten checkmate on f7."], [11, "Black stops it. You bring out the last knight without blocking your queen."], [13, "You protect your bishop and open the way for the other one."]], next: "Bring your bishop to g5, where it pins the knight on f6. Then castle on the queen\u2019s side.", arrows: ["c1g5"], also: { "0": ["d2d4", "g1f3", "c2c4"], "2": ["g1f3"], "4": ["g1f3", "g1e2", "g2g3", "f1e2"], "6": ["d1h5", "d2d3", "g1f3", "a2a3"], "8": ["g4g3", "g4d1"], "10": ["c3d5"], "12": ["h2h3", "c3a4", "c3d5"] }, moves: "e2e4 e7e5 b1c3 b8c6 f1c4 f8c5 d1g4 g7g6 g4f3 g8f6 g1e2 d7d6 d2d3" }] },
  { id: "ruy", name: "Ruy Lopez", side: "white", first: 5, idea: "Your bishop presses on the knight that protects e5. World champions have played this opening for more than 100 years.", plan: ["Press on the knight that protects e5.", "Castle, and put your rook on e1.", "Build a strong middle with c3 and d4."], lines: [{ name: "The main line", from: 0, steps: [[1, "You take space in the middle."], [3, "Your knight attacks e5."], [5, "Your bishop attacks the knight that protects e5. This is the Ruy Lopez."], [7, "Black asks your bishop what it wants. It steps back and keeps looking at the knight."], [9, "Black attacks e4, and you castle anyway. If Black takes the pawn, you attack in the middle and win it back."], [11, "Now your rook protects e4. So taking on c6 and then on e5 is a real threat."], [13, "Black pushes your bishop away. On b3 it looks at f7."], [15, "You get ready for d4. Your bishop also gets a square on c2, if a knight attacks it."], [17, "You want to play d4 without a pin. This move keeps Black\u2019s bishop away from g4."], [19, "Black wants to trade your best bishop. You keep it: it will look at Black\u2019s king later."], [21, "Here is the move you prepared. You have a strong pair of pawns in the middle."]], next: "Your last knight goes on a long walk: d2, f1 and then g3. From there it joins the attack on the king.", arrows: ["b1d2"], also: { "0": ["d2d4", "g1f3", "c2c4"], "2": ["b1c3"], "4": ["d2d4", "f1c4", "b1c3"], "6": ["b5c6", "b5c4"], "8": ["d2d3", "b1c3", "d2d4"], "10": ["d2d3", "b1c3", "a4c6"], "14": ["a2a4", "a2a3"], "16": ["a2a4", "d2d4", "d2d3"], "20": ["d2d3"] }, moves: "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6 c2c3 e8g8 h2h3 c6a5 b3c2 c7c5 d2d4" }, { name: "If Black plays \u2026Nf6", from: 5, steps: [[7, "This is the Berlin Defence. Black attacks e4, and you castle first."], [9, "Black takes the pawn. Your rook attacks the knight, and you will get the pawn back."], [11, "You have it back. Don\u2019t worry about your bishop: if Black takes it, your knight takes on c6 with check from the rook, and Black\u2019s queen falls."], [13, "Black closes the e-line. Your bishop goes home, where it is safe and in nobody\u2019s way."], [15, "You take back with the rook."], [17, "You take space, and your other bishop can come out."]], next: "Bring out your knight and your bishop. The game is quiet, and you have a little more space.", arrows: ["b1c3", "c1f4"], also: { "0": ["d2d4", "g1f3", "c2c4"], "2": ["b1c3"], "4": ["d2d4", "f1c4", "b1c3"], "6": ["b1c3", "d2d3", "b5c6"], "8": ["d2d4", "d1e2"], "10": ["b5f1", "a2a4", "b5a4"], "12": ["e5c6", "b5a4", "b5d3"], "16": ["b1c3", "c2c3", "d1f3"] }, moves: "e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 e1g1 f6e4 f1e1 e4d6 f3e5 f8e7 b5f1 c6e5 e1e5 e8g8 d2d4" }, { name: "If Black protects with \u2026d6", from: 5, steps: [[7, "This move shuts in Black\u2019s bishop. You open the middle while the knight on c6 is pinned."], [9, "Black breaks the pin. You protect e4 and bring out a knight."], [11, "You take back, and your knight stands in the middle."], [13, "Your king is safe, and your rook is ready."], [15, "The rook protects e4. You have more space, and every piece has a good square."]], next: "Bring your last bishop to f4 or g5. Black\u2019s position is a little tight, so don\u2019t hurry.", arrows: ["c1f4"], also: { "0": ["d2d4", "g1f3", "c2c4"], "2": ["b1c3"], "4": ["d2d4", "f1c4", "b1c3"], "6": ["b1c3", "e1g1", "c2c3"], "8": ["b5c6", "d4d5", "e1g1", "c2c3"], "10": ["c3d5"], "12": ["b5c6", "d4c6", "c1f4"], "14": ["d4c6", "d4f5", "c1e3", "d4e2"] }, moves: "e2e4 e7e5 g1f3 b8c6 f1b5 d7d6 d2d4 c8d7 b1c3 e5d4 f3d4 g8f6 e1g1 f8e7 f1e1" }] },
  { id: "kingsgambit", name: "King\u2019s Gambit", side: "white", first: 3, idea: "You give a pawn on move 2 to pull Black\u2019s e-pawn away. Then you take the middle and attack.", risky: "This opening is risky. You give a pawn and open your own king. Against the best moves you stand a little worse, so keep it for quick games and for fun.", plan: ["Give the f-pawn to pull Black\u2019s e-pawn away.", "Play Nf3 early, so there is no queen check on h4.", "Win the pawn on f4 back and use the open f-line."], lines: [{ name: "The main line", from: 0, steps: [[1, "You take space in the middle."], [3, "You offer a pawn. If Black\u2019s e-pawn takes it, the middle is yours. This is the King\u2019s Gambit."], [5, "The most important move to remember. Without it, Black\u2019s queen checks you on h4."], [7, "Black holds the extra pawn with another pawn. Attack that chain at once, before it is protected again."], [9, "Your knight is attacked, so it jumps into the middle. It looks at f7 and g4."], [11, "You take the middle and open the way for your bishop to f4."], [13, "The knight steps back, and now it attacks the pawn on f4 too."], [15, "Black takes a pawn in the middle, and you take one back. Black\u2019s king has lost its pawn cover."]], next: "Black is one pawn ahead, but the king has no safe home. Play your queen to e2, and castle on the queen\u2019s side.", arrows: ["d1e2"], also: { "0": ["d2d4", "g1f3", "c2c4"], "2": ["g1f3", "b1c3"], "4": ["f1c4"], "10": ["e5g4"] }, moves: "e2e4 e7e5 f2f4 e5f4 g1f3 g7g5 h2h4 g5g4 f3e5 g8f6 d2d4 d7d6 e5d3 f6e4 c1f4" }, { name: "If Black hits back with \u2026d5", from: 5, steps: [[7, "Black gives a pawn back to get the pieces out. You take it."], [9, "Your bishop protects the pawn and gets ready for castling."], [11, "Your king is safe, and your rook looks down the f-line at the pawn on f4."], [13, "You take the middle. Now your other bishop attacks f4 too."], [15, "That knight protected f4, so you take it."], [17, "You have your pawn back, and your pieces are free. The game is equal."]], next: "Bring your knight to c3. It attacks the queen, so you win time.", arrows: ["b1c3"], also: { "0": ["d2d4", "g1f3", "c2c4"], "2": ["g1f3", "b1c3"], "4": ["f1c4"], "8": ["c2c4", "f1b5", "f1e2"], "10": ["d2d4", "d1e2", "c4b3"], "12": ["b1c3"], "14": ["b1c3"] }, moves: "e2e4 e7e5 f2f4 e5f4 g1f3 d7d5 e4d5 g8f6 f1c4 f6d5 e1g1 f8e7 d2d4 e8g8 c4d5 d8d5 c1f4" }, { name: "If Black plays \u2026Nc6", from: 3, steps: [[5, "Black doesn\u2019t take the pawn. You play the same move, and now you attack e5 twice."], [7, "You pin the knight that protects e5."], [9, "Your other knight comes out and protects e4."], [11, "You protect e4 once more, and your last bishop can move."], [13, "Your king is safe. You already have a good game, because your f-pawn presses on e5."]], next: "Trade on e5 when it helps you. Then your rook has an open f-line.", arrows: ["f4e5"], also: { "0": ["d2d4", "g1f3", "c2c4"], "2": ["g1f3", "b1c3"], "6": ["f1c4", "b1c3", "d2d3", "d2d4"], "8": ["d2d3", "b5c6"], "10": ["e1g1", "a2a3"], "12": ["b5c6"] }, moves: "e2e4 e7e5 f2f4 b8c6 g1f3 d7d6 f1b5 c8d7 b1c3 g8f6 d2d3 f8e7 e1g1" }] },
  { id: "qg", name: "Queen\u2019s Gambit", side: "white", first: 3, idea: "You offer the c-pawn to pull Black\u2019s d-pawn out of the middle. You nearly always get it back.", plan: ["Use your c-pawn to attack d5.", "Bring your pieces out behind your pawns.", "Press on the queen\u2019s side later in the game."], lines: [{ name: "The main line", from: 0, steps: [[1, "Your queen\u2019s pawn takes the middle. Your queen protects it already."], [3, "You attack d5 from the side. This is the Queen\u2019s Gambit."], [5, "Black protects the pawn, but shuts in a bishop. You attack d5 once more."], [7, "You trade pawns. Now you know what the middle looks like, and you can make a plan."], [9, "You pin the knight that protects d5."], [11, "You support d4 and open the way for your other bishop."], [13, "This is its best square. It looks at h7, near Black\u2019s king."], [15, "Your queen looks at h7 too. Black has to be careful."], [17, "Your last knight comes out."], [19, "You are ready. Every piece has a good square."]], next: "Bring a rook to b1 and push your b-pawn to b4 and b5. You attack Black\u2019s pawns on the queen\u2019s side with fewer pawns of your own.", arrows: ["a1b1", "b2b4"], also: { "0": ["e2e4", "g1f3", "c2c4"], "2": ["c1f4", "g1f3", "e2e3"], "4": ["c4d5", "g1f3", "e2e3"], "6": ["c1g5", "g1f3", "c1f4"], "8": ["g1f3", "c1f4", "a2a3"], "10": ["d1c2", "g1f3", "a1c1"], "12": ["g1f3", "d1c2", "a1c1"], "14": ["g1f3", "h2h3", "g1e2", "g5f4"], "16": ["g1e2", "h2h3", "g5f4"], "18": ["h2h3", "g5f4", "g5h4"] }, moves: "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c4d5 e6d5 c1g5 f8e7 e2e3 e8g8 f1d3 c7c6 d1c2 b8d7 g1f3 f8e8 e1g1" }, { name: "If Black takes on c4", from: 3, steps: [[5, "Black\u2019s pawn has left the middle, so you take all of it. Your bishop now attacks the pawn on c4. If Black holds it with \u2026b5, attack that pawn with a4."], [7, "Black hits back at your middle. You bring out a knight and attack e5."], [9, "Don\u2019t hurry to take on d4. You win back the pawn on c4, and your bishop looks at f7."], [11, "Black protects d4. Your king is safe, and your pieces come out fast."], [13, "Black wants to trade your strong bishop. You take first, and Black\u2019s pawns get weaker."], [15, "Your queen attacks two pawns at once, e6 and b7."], [17, "Black protects e6, so you take the other one. The number of pawns is equal again."], [19, "The rook chases your queen. She steps back to a safe square and still looks at the knight on c6."]], next: "Bring your knight from b1 to d2 and then to b3. It attacks the pawn on d4.", arrows: ["b1d2"], also: { "0": ["e2e4", "g1f3", "c2c4"], "2": ["c1f4", "g1f3", "e2e3"], "4": ["e2e3", "g1f3", "b1c3"], "10": ["d1b3"], "12": ["b1d2", "c4b5", "c4b3"], "14": ["b1d2", "f3g5", "c1f4"], "16": ["f3g5", "c1f4"] }, moves: "d2d4 d7d5 c2c4 d5c4 e2e4 e7e5 g1f3 e5d4 f1c4 b8c6 e1g1 c8e6 c4e6 f7e6 d1b3 d8d7 b3b7 a8b8 b7a6" }, { name: "If Black plays \u2026c6", from: 3, steps: [[5, "This is the Slav. Black protects d5 and keeps the bishop on c8 free. You bring out a knight."], [7, "Your other knight attacks d5."], [9, "Black takes the pawn and wants to hold it with \u2026b5. You stop that before you win it back."], [11, "Now your bishop attacks c4."], [13, "You have the pawn back. Your bishop stands on a good line."], [15, "Black pins your knight. You castle."], [17, "Your queen gets behind your e-pawn, because that pawn wants to run."]], next: "Push your e-pawn to e4. Then you own the middle, and Black\u2019s bishop on f5 has to move.", arrows: ["e3e4"], also: { "0": ["e2e4", "g1f3", "c2c4"], "2": ["c1f4", "g1f3", "e2e3"], "4": ["c4d5", "b1c3", "e2e3"], "6": ["e2e3", "d1b3", "c4d5"], "8": ["g2g3", "e2e4", "f3e5"], "10": ["f3e5", "f3h4", "c1d2"], "12": ["h2h3", "f3e5", "c1d2"], "14": ["d1e2", "f3h4", "d1b3"], "16": ["f3h4", "h2h3", "d1b3"] }, moves: "d2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4 a2a4 c8f5 e2e3 e7e6 f1c4 f8b4 e1g1 e8g8 d1e2" }] },
  { id: "london", name: "London System", side: "white", first: 3, idea: "You play the same solid set-up against almost everything. There is little to remember.", plan: ["Bring your bishop to f4 before you play e3.", "Build a wall of pawns on c3, d4 and e3.", "Put a knight on e5 and attack the king."], lines: [{ name: "The main line", from: 0, steps: [[1, "You take the middle."], [3, "The bishop comes out first, before your own pawn on e3 can shut it in. This is the London System."], [5, "Now the wall: this pawn protects d4."], [7, "Black attacks d4. You protect it again, and your wall is finished."], [9, "This knight comes out first, and it can help in the middle."], [11, "Your other knight comes out and looks at e5."], [13, "Black wants to trade your good bishop. Let Black take it: then your h-pawn takes back, and your rook gets an open line."], [15, "Your other bishop looks at h7."], [17, "The knight jumps to its dream square. It is hard to chase away."]], next: "Hold the knight on e5 with your f-pawn. Then bring your queen to the king\u2019s side and attack.", arrows: ["f2f4", "d1f3"], also: { "0": ["e2e4", "g1f3", "c2c4"], "2": ["c2c4", "g1f3", "e2e3"], "4": ["g1f3", "c2c3", "b1d2"], "6": ["b1c3", "f1e2", "g1f3"], "8": ["f1d3", "g1f3", "a2a3"], "10": ["f4g3", "f1d3", "f1e2"], "12": ["d4c5", "f4d6", "f1d3"], "14": ["f1b5", "f1e2", "a2a3"], "16": ["e3e4", "d1e2", "e1g1"] }, moves: "d2d4 d7d5 c1f4 g8f6 e2e3 c7c5 c2c3 b8c6 b1d2 e7e6 g1f3 f8d6 f4g3 e8g8 f1d3 b7b6 f3e5" }, { name: "If Black plays \u2026Nf6 and \u2026g6", from: 1, steps: [[3, "The same bishop move. You don\u2019t need to change your plan."], [5, "The same wall."], [7, "Black\u2019s bishop looks at the middle, but your pawns stand firm."], [9, "Against \u2026g6 your bishop has nothing to attack on h7. The quiet square e2 is better."], [11, "You make a hole on h2, where your other bishop can hide if a knight attacks it."], [13, "And the wall is finished."]], next: "Castle, and bring your knight to d2. Your position is very hard to break.", arrows: ["e1g1", "b1d2"], also: { "0": ["e2e4", "g1f3", "c2c4"], "2": ["c2c4", "g1f3", "e2e3"], "4": ["c2c4", "g1f3", "b1c3"], "6": ["c2c3", "f1e2", "b1c3"], "8": ["h2h3", "c2c3", "b1c3"], "10": ["c2c3", "b1c3", "b1d2"], "12": ["e1g1", "b1d2", "b1c3"] }, moves: "d2d4 g8f6 c1f4 g7g6 e2e3 f8g7 g1f3 e8g8 f1e2 d7d6 h2h3 c7c5 c2c3" }, { name: "If Black attacks b2 with \u2026Qb6", from: 7, steps: [[9, "Black\u2019s queen attacks b2. Put your own queen in front of her. If they trade, your a-line opens for your rook."], [11, "Black pushes you back, but now your d-pawn has no attacker, and the middle is quiet."], [13, "Your knight protects your queen\u2019s side, and it gets ready for the push in the middle."], [15, "Here it is. Black spent time on pawn and queen moves, so you open the middle."]], next: "If Black\u2019s knight takes on e4, take it with yours. Black takes back, and your bishop takes on c4. Your pieces come out fast.", arrows: ["d2e4"], also: { "0": ["e2e4", "g1f3", "c2c4"], "2": ["c2c4", "g1f3", "e2e3"], "4": ["g1f3", "c2c3", "b1d2"], "6": ["b1c3", "f1e2", "g1f3"], "8": ["d1c1", "b2b3", "d1c2"], "10": ["b3b6"], "12": ["b2b3"] }, moves: "d2d4 d7d5 c1f4 g8f6 e2e3 c7c5 c2c3 d8b6 d1b3 c5c4 b3c2 b8c6 b1d2 g7g6 e3e4" }] },
  { id: "catalan", name: "Catalan Opening", side: "white", first: 5, idea: "Your bishop on g2 looks across the whole board. It makes life hard for Black\u2019s queen\u2019s side.", plan: ["Put your bishop on g2.", "Castle, then win back the pawn on c4.", "Press on Black\u2019s queen\u2019s side with your bishop and rooks."], lines: [{ name: "The main line", from: 0, steps: [[1, "You take the middle."], [3, "You take more space and stop Black from having an easy \u2026d5."], [5, "You make room for your bishop on g2. This is the Catalan."], [7, "The bishop looks at d5, and behind it at b7 and a8."], [9, "Bring out a knight and get ready to castle."], [11, "Your king is very safe behind this bishop."], [13, "Black takes the pawn. Your queen attacks it, and you will win it back."], [15, "There it is."], [17, "Black wins time by attacking your queen. But look at the pawn on c7: it stays behind and is hard to push."], [19, "A clever little move. The bishop wants to go to a5 and attack c7."]], next: "Bring a rook to c1 and press on c7. If Black can never play \u2026c5, you will have the better game.", arrows: ["f1c1", "d2a5"], also: { "0": ["e2e4", "g1f3", "c2c4"], "2": ["g1f3", "c1f4", "e2e3"], "4": ["b1c3", "g1f3", "c1f4"], "6": ["g1f3", "e2e3"], "8": ["b1c3", "b1d2", "d1b3"], "10": ["b2b3", "b1c3", "d1c2"], "12": ["f3e5", "d1a4", "a2a4"], "14": ["a2a4"], "16": ["c4b3", "c4d3", "c4c3"], "18": ["c1g5", "c1f4", "f1d1"] }, moves: "d2d4 g8f6 c2c4 e7e6 g2g3 d7d5 f1g2 f8e7 g1f3 e8g8 e1g1 d5c4 d1c2 a7a6 c2c4 b7b5 c4c2 c8b7 c1d2" }, { name: "If Black takes on c4 early", from: 7, steps: [[9, "Don\u2019t rush for the pawn. Bring out a knight first."], [11, "Black gets ready to protect the pawn. You castle."], [13, "You protect d4, which was attacked twice."], [15, "Now your queen attacks c4."]], next: "Win the pawn back on c4. If Black holds it with \u2026b5, open the game with e4: your pieces are better.", arrows: ["e2c4", "e3e4"], also: { "0": ["e2e4", "g1f3", "c2c4"], "2": ["g1f3", "c1f4", "e2e3"], "4": ["b1c3", "g1f3", "c1f4"], "6": ["g1f3", "e2e3"], "8": ["d1a4"], "10": ["f3e5", "a2a4", "b1c3"], "12": ["b1d2", "d1c2", "a2a4"], "14": ["b1c3", "a2a4", "b1d2"] }, moves: "d2d4 g8f6 c2c4 e7e6 g2g3 d7d5 f1g2 d5c4 g1f3 a7a6 e1g1 b8c6 e2e3 c8d7 d1e2" }, { name: "If Black gives check on b4", from: 5, steps: [[7, "You block the check with your bishop."], [9, "Black steps back, because a trade would only help you. Go on with your plan."], [11, "The same moves as before."], [13, "Your king is safe."], [15, "Black builds a strong wall. Your queen protects c4 and helps your e-pawn."], [17, "Your rook stands behind the d-pawn, ready for the moment when the middle opens."]], next: "Bring your knight to c3, and get ready to push your e-pawn to e4.", arrows: ["b1c3", "e2e4"], also: { "0": ["e2e4", "g1f3", "c2c4"], "2": ["g1f3", "c1f4", "e2e3"], "4": ["b1c3", "g1f3", "c1f4"], "6": ["b1d2", "b1c3"], "8": ["g1f3", "d1c2", "d1c1"], "10": ["d1c2", "d2c3", "a2a4"], "12": ["d1c2", "a2a4", "d1b3"], "14": ["d1b3", "b2b3", "e2e3"], "16": ["d2f4", "f1c1", "b2b3"] }, moves: "d2d4 g8f6 c2c4 e7e6 g2g3 f8b4 c1d2 b4e7 f1g2 d7d5 g1f3 e8g8 e1g1 c7c6 d1c2 b8d7 f1d1" }] },
  { id: "english", name: "English Opening", side: "white", first: 1, idea: "You press on the middle from the side. Many players don\u2019t know what to do against it.", plan: ["Fight for the square d5.", "Put your bishop on g2.", "Use the c-line and the queen\u2019s side."], lines: [{ name: "The main line", from: 0, steps: [[1, "Your pawn controls d5 from the side. This is the English Opening."], [3, "Your knight looks at d5 too."], [5, "Your other knight attacks the pawn on e5."], [7, "You make room for your bishop on g2. From there it also looks at d5."], [9, "Black opens the middle, and you trade. You gave a side pawn for a middle pawn, which is a good trade."], [11, "Your bishop attacks the knight on d5."], [13, "The knight runs from a trade. You castle."], [15, "A small move that lets your other bishop out."], [17, "You want to push your b-pawn to b4 and take space."], [19, "Black stops it. You bring out your last bishop, and it looks at the queen\u2019s side."]], next: "Put your rook on c1, on the open line. Your knight can go to a4 and then c5.", arrows: ["a1c1", "c3a4"], also: { "0": ["e2e4", "d2d4", "g1f3"], "2": ["g2g3", "d2d3", "e2e3"], "4": ["g2g3", "d2d3", "e2e3"], "6": ["d2d4", "d2d3", "e2e4"], "8": ["d2d4"], "10": ["d2d3", "a1b1", "h2h4"], "12": ["d2d3", "a2a3", "a1b1"], "14": ["a2a3", "a1b1", "b2b3"], "16": ["c1e3", "b2b3", "a1b1"], "18": ["c1d2", "f1e1", "a1b1"] }, moves: "c2c4 e7e5 b1c3 g8f6 g1f3 b8c6 g2g3 d7d5 c4d5 f6d5 f1g2 d5b6 e1g1 f8e7 d2d3 e8g8 a2a3 a7a5 c1e3" }, { name: "If Black pins with \u2026Bb4", from: 7, steps: [[9, "Black may want to take your knight. That is no problem, so go on."], [11, "Both kings are safe."], [13, "Black pushes your knight. It goes forward and attacks e4."], [15, "Take back with the b-pawn: it moves towards the middle. You also have both bishops now."], [17, "You attack the pawn on e4. When it goes, your rook gets an open f-line."]], next: "If Black takes on f3, take back with your knight. Then your d-pawn can go to d4.", arrows: ["f3e4", "d2d4"], also: { "0": ["e2e4", "d2d4", "g1f3"], "2": ["g2g3", "d2d3", "e2e3"], "4": ["g2g3", "d2d3", "e2e3"], "6": ["d2d4", "d2d3", "e2e4"], "8": ["c3d5", "d1c2"], "10": ["c3d5", "f3h4", "d1c2"], "12": ["f3h4", "f3e1"], "14": ["d2c3"], "16": ["d1c2", "d2d3"] }, moves: "c2c4 e7e5 b1c3 g8f6 g1f3 b8c6 g2g3 f8b4 f1g2 e8g8 e1g1 e5e4 f3g5 b4c3 b2c3 f8e8 f2f3" }, { name: "If Black copies you with \u2026c5", from: 1, steps: [[3, "The same knight move as always."], [5, "The same plan: a bishop on g2."], [7, "It looks at d5 and c6."], [9, "Black copies you. That can\u2019t go on for ever, because you move first."], [11, "Your king is safe."], [13, "You are the one who opens the middle first."], [15, "Your knight stands in the middle, and you have a little more space."]], next: "If Black trades knights, your queen takes back and stands well. Then bring out your last bishop.", arrows: ["c1e3", "d4c6"], also: { "0": ["e2e4", "d2d4", "g1f3"], "2": ["e2e3", "g1f3", "g2g3"], "4": ["g1f3", "e2e3"], "6": ["e2e3", "g1f3", "b2b3"], "8": ["a1b1", "e2e3", "a2a3"], "10": ["d2d4", "d2d3"], "12": ["d2d3"] }, moves: "c2c4 c7c5 b1c3 b8c6 g2g3 g7g6 f1g2 f8g7 g1f3 g8f6 e1g1 e8g8 d2d4 c5d4 f3d4" }] },
  { id: "kia", name: "King\u2019s Indian Attack", side: "white", first: 3, idea: "You castle first and fight for the middle later. The same moves work against almost anything.", plan: ["Knight to f3, bishop to g2, castle.", "Play d3 and bring your knight to d2.", "Push your e-pawn to e4, and attack the king."], lines: [{ name: "The main line", from: 0, steps: [[1, "You start with a knight and tell Black nothing about your plan."], [3, "You make room for your bishop."], [5, "It looks at d5 and protects your king\u2019s side."], [7, "You castled on move 4. Now you can think about the middle."], [9, "A small move, but it supports a big one: e4."], [11, "This knight supports e4 too. It doesn\u2019t go to c3, where it would stand in the way of your c-pawn."], [13, "Here is your move in the middle."], [15, "Your rook stands behind the e-pawn and helps it to go on."], [17, "You close the middle and push the knight away from Black\u2019s king."], [19, "Your knight starts a walk to the king\u2019s side."]], next: "Push your h-pawn to h4 and bring your bishop to f4. Black attacks on the queen\u2019s side, and you attack the king.", arrows: ["h2h4", "c1f4"], also: { "0": ["e2e4", "d2d4", "c2c4"], "2": ["d2d4", "e2e3", "c2c3"], "4": ["d2d4", "c2c4", "c2c3"], "6": ["d2d4", "c2c4", "b2b3"], "8": ["d2d4", "c2c4", "f3e5"], "10": ["c2c4", "c1f4", "d3d4", "f1e1"], "12": ["f1e1", "c2c3", "b2b3"], "14": ["c2c3", "b2b3", "d1e2"], "16": ["e4d5", "a2a3", "a2a4", "c2c3"], "18": ["a2a4", "h2h4", "c2c3"] }, moves: "g1f3 d7d5 g2g3 g8f6 f1g2 e7e6 e1g1 f8e7 d2d3 e8g8 b1d2 c7c5 e2e4 b8c6 f1e1 b7b5 e4e5 f6d7 d2f1" }, { name: "If Black takes the whole middle", from: 3, steps: [[5, "Black wants a big middle. Let it happen."], [7, "You castle, as always."], [9, "Black has more space now. Your small pawns will hit it soon."], [11, "The same knight move."], [13, "Now you fight for your part of the middle."], [15, "The rook protects e4, and it presses on the e-line."], [17, "Black closes the middle. You keep the square c4 for your knight, because now \u2026b5 is hard to play."]], next: "Bring your knight to c4. From there it attacks e5, and no pawn can easily chase it away.", arrows: ["d2c4"], also: { "0": ["e2e4", "d2d4", "c2c4"], "2": ["d2d4", "e2e3", "c2c3"], "4": ["d2d4", "c2c3", "c2c4"], "6": ["d2d4"], "8": ["c2c4", "a2a4", "b1a3"], "10": ["e2e4", "b1a3", "d1e1"], "12": ["c2c3", "a2a3", "h2h3"], "14": ["e4d5", "d1e2", "d1e1"], "16": ["d2c4", "e1f1"] }, moves: "g1f3 d7d5 g2g3 c7c5 f1g2 b8c6 e1g1 e7e5 d2d3 g8f6 b1d2 f8e7 e2e4 e8g8 f1e1 d5d4 a2a4" }, { name: "If Black plays \u2026Bg4", from: 5, steps: [[7, "Black builds a solid wall against your bishop. You castle."], [9, "Black\u2019s bishop looks at your knight. You go on with your plan."], [11, "Your knight protects the other one."], [13, "You hit the middle."], [15, "The d-line is open now."], [17, "Your queen steps out of the pin, so your knight on f3 is free again."]], next: "Bring your knight to c4, where it attacks e5. A pawn on a4 helps it to stay there.", arrows: ["d2c4", "a2a4"], also: { "0": ["e2e4", "d2d4", "c2c4"], "2": ["d2d4", "e2e3", "c2c3"], "4": ["d2d4", "c2c4", "c2c3"], "6": ["d2d4", "c2c4", "d2d3"], "8": ["h2h3", "f3e5", "c2c4", "d2d4"], "10": ["h2h3", "c2c4", "b1c3"], "12": ["h2h3", "f1e1", "c2c4"], "14": ["d2e4"], "16": ["h2h3", "d2c4", "a2a4", "d1e2"] }, moves: "g1f3 d7d5 g2g3 g8f6 f1g2 c7c6 e1g1 c8g4 d2d3 b8d7 b1d2 e7e5 e2e4 d5e4 d3e4 f8e7 d1e1" }] },
  { id: "twoknights", name: "Two Knights Defence", side: "black", first: 6, idea: "White plays the Italian Game, and you attack e4 at once. You get an active game with both knights.", plan: ["Attack e4 with your knight.", "Hit the middle with \u2026d5 when you can.", "Castle quickly: f7 is your weak point."], lines: [{ name: "White attacks f7: 4.Ng5", from: 0, steps: [[2, "You take your half of the middle."], [4, "White attacks your pawn. Your knight protects it."], [6, "White\u2019s bishop looks at f7. You attack the pawn on e4. This is the Two Knights Defence."], [8, "White attacks f7 twice. Your pawn closes the bishop\u2019s road."], [10, "Don\u2019t take back! If your knight takes on d5, White can take on f7 and pull your king out. Attack the bishop instead."], [12, "You block the check with a pawn, and it attacks the bishop too. You offer a pawn for speed."], [14, "You take back and attack the bishop again."], [16, "Now you chase the knight."], [18, "And you chase it again. Every move wins time."], [20, "You attack the knight once more. White has an extra pawn, but almost all of your moves came with an attack."]], next: "Castle. White\u2019s pieces are still at home, so look for ways to attack before they come out.", arrows: ["e8g8", "d6e5"], also: { "1": ["c7c5", "b8c6", "e7e6"], "3": ["g8f6", "d7d6"], "5": ["f8c5", "d7d6", "f8e7"], "11": ["c8d7"], "19": ["f8c5", "d8c7"] }, moves: "e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5 e4d5 c6a5 c4b5 c7c6 d5c6 b7c6 b5e2 h7h6 g5f3 e5e4 f3e5 f8d6" }, { name: "If White plays the quiet d3", from: 6, steps: [[8, "White protects e4 and wants a slow game. Your bishop goes to an active square."], [10, "You protect e5 and let your other bishop out."], [12, "Both kings are safe."], [14, "You make a hole on a7 for your bishop, because White wants to push d4."], [16, "Your bishop steps back early. It still looks at f2, and no pawn can attack it."]], next: "Bring your knight from c6 to e7 and g6, near White\u2019s king.", arrows: ["c6e7"], also: { "1": ["c7c5", "b8c6", "e7e6"], "3": ["g8f6", "d7d6"], "5": ["f8c5", "d7d6", "f8e7"], "7": ["a7a6", "f8e7", "h7h6"], "9": ["a7a6", "e8g8", "c5b6"], "11": ["a7a6", "a7a5", "c5b6"], "13": ["f6g4", "c8e6", "h7h6"], "15": ["h7h6", "c8e6", "f8e8"] }, moves: "e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8c5 c2c3 d7d6 e1g1 e8g8 f1e1 a7a6 c4b3 c5a7" }, { name: "If White plays Nc3", from: 6, steps: [[8, "A nice trick! It looks like you lose a knight, but you will get a piece back."], [10, "This is the point. Your pawn attacks the bishop and the knight at the same time: a fork."], [12, "You take the knight. Nobody is ahead."], [14, "You protect e5, and your pieces come out easily. You already have an equal game."]], next: "Castle, and then push your f-pawn to f5. It attacks the bishop on e4.", arrows: ["e8g8", "f7f5"], also: { "1": ["c7c5", "b8c6", "e7e6"], "3": ["g8f6", "d7d6"], "5": ["f8c5", "d7d6", "f8e7"], "7": ["f8c5", "f8e7"], "11": ["c6b4"], "13": ["c6b4", "c8e6", "d8f6"] }, moves: "e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 b1c3 f6e4 c3e4 d7d5 c4d3 d5e4 d3e4 f8d6" }] },
  { id: "morphy", name: "Morphy Defence", side: "black", first: 6, idea: "This is the most famous answer to the Ruy Lopez. You ask the bishop at once what it wants.", plan: ["Attack the bishop with \u2026a6.", "Castle, and hold e5 with \u2026d6.", "Take space on the queen\u2019s side with \u2026b5 and \u2026c5."], lines: [{ name: "The main line", from: 0, steps: [[2, "You take your half of the middle."], [4, "You protect e5."], [6, "White attacks your knight. You ask the bishop: do you take, or do you go? This is the Morphy Defence."], [8, "It goes back. You attack the pawn on e4."], [10, "You get ready to castle, and your bishop closes the e-line in front of your king."], [12, "Now White really wants to take on c6 and then on e5. So you push the bishop away first."], [14, "Your pawn on e5 stands firm."], [16, "Your king is safe."], [18, "You attack the bishop, and you make room for your c-pawn."], [20, "You take space and fight for d4."], [22, "White has a big middle. Your queen protects e5, and your position is solid."]], next: "Bring your bishop to d7, and then a rook to c8 behind your c-pawn. The c-line can open for you.", arrows: ["c8d7"], also: { "1": ["c7c5", "b8c6", "e7e6"], "3": ["g8f6", "d7d6"], "5": ["g8f6", "f8c5", "g8e7"], "7": ["b7b5", "f8e7", "d7d6"], "9": ["b7b5", "d7d6", "f6e4"], "11": ["d7d6"], "13": ["e8g8", "h7h6"], "15": ["c8e6", "c8d7"], "17": ["c8b7", "f8e8", "c8e6"], "19": ["d6d5", "f8e8", "a5c4"], "21": ["e5d4", "c5d4"] }, moves: "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6 c2c3 e8g8 h2h3 c6a5 b3c2 c7c5 d2d4 d8c7" }, { name: "If White takes your knight", from: 6, steps: [[8, "Take back with the d-pawn. That opens lines for your queen and your bishop. If White takes on e5, your queen goes to d4 and wins the pawn back."], [10, "Now e5 is really attacked, so you protect it."], [12, "You trade in the middle."], [14, "You chase the knight."], [16, "You trade queens. In a game without queens your two bishops are strong."], [18, "Your bishop comes out and attacks the rook."], [20, "White had to move a pawn. Your bishop goes to a good square."]], next: "Put your king on the queen\u2019s side by castling there. Keep your two bishops: they get better when the board is empty.", arrows: ["e8c8"], also: { "1": ["c7c5", "b8c6", "e7e6"], "3": ["g8f6", "d7d6"], "5": ["g8f6", "f8c5", "g8e7"], "9": ["c8g4", "d8f6", "d8d6"], "11": ["c8g4"], "13": ["g8e7"], "17": ["c8e6", "c8d7"], "19": ["g4d7"] }, moves: "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5c6 d7c6 e1g1 f7f6 d2d4 e5d4 f3d4 c6c5 d4b3 d8d1 f1d1 c8g4 f2f3 g4e6" }, { name: "If White plays the quiet d3", from: 8, steps: [[10, "White protects e4. Now you have time, and you protect e5."], [12, "Get ready to castle."], [14, "Both kings are safe."], [16, "You take space on the queen\u2019s side."], [18, "White was slow, so you hit the middle yourself."]], next: "Put your rook on e8 to hold e5. Then your bishop from c8 can come to b7 or g4.", arrows: ["f8e8", "c8g4"], also: { "1": ["c7c5", "b8c6", "e7e6"], "3": ["g8f6", "d7d6"], "5": ["g8f6", "f8c5", "g8e7"], "7": ["b7b5", "f8e7", "d7d6"], "9": ["f8c5", "b7b5", "f8d6"], "11": ["g7g6", "b7b5", "c8d7"], "13": ["b7b5", "h7h6", "a8b8"], "15": ["f8e8", "c8e6", "a8b8"], "17": ["f8e8", "a8b8", "h7h6"] }, moves: "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 d2d3 d7d6 c2c3 f8e7 e1g1 e8g8 f1e1 b7b5 a4c2 d6d5" }] },
  { id: "petrov", name: "Petrov\u2019s Defence", side: "black", first: 4, idea: "You don\u2019t protect your pawn. You attack White\u2019s pawn instead. The game becomes balanced and clear.", plan: ["Attack e4 instead of protecting e5.", "Play \u2026d6 before you take on e4.", "Bring your pieces out on the open lines."], lines: [{ name: "The main line", from: 0, steps: [[2, "You take your half of the middle."], [4, "White attacks your pawn, and you attack White\u2019s. This is Petrov\u2019s Defence."], [6, "The most important move! Chase the knight first. If you take on e4 at once, White\u2019s queen comes to e2 and you get into trouble."], [8, "Now you can take. Nobody has an extra pawn."], [10, "Your pawn holds your knight in the middle."], [12, "White attacks your knight. You bring out a bishop, and it looks at h2."], [14, "Both kings are safe."], [16, "White attacks d5. You protect it, and your middle stands firm."]], next: "Bring your bishop to g4, where it pins the knight on f3. Then your last knight comes out to d7.", arrows: ["c8g4", "b8d7"], also: { "1": ["c7c5", "b8c6", "e7e6"], "3": ["b8c6", "d7d6"], "9": ["c8f5", "f8e7", "e4f6"], "11": ["f8e7", "c8f5", "f8b4"], "13": ["c7c6"], "15": ["c8e6"] }, moves: "e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f3 f6e4 d2d4 d6d5 f1d3 f8d6 e1g1 e8g8 c2c4 c7c6" }, { name: "If White plays Qe2", from: 8, steps: [[10, "White\u2019s queen attacks your knight, and your king is behind it. Your own queen protects both."], [12, "Your knight steps back."], [14, "You trade queens before White can hurt your pawns."], [16, "You get ready to castle. If White takes your knight now, your bishop takes back and your pawns stay healthy."], [18, "You keep White\u2019s knight out of d5 and b5. The game is equal."]], next: "Bring your knight to a6 or d7, and then castle. There is no danger for you here.", arrows: ["b8d7", "e8g8"], also: { "1": ["c7c5", "b8c6", "e7e6"], "3": ["b8c6", "d7d6"], "13": ["b8c6", "d6d5", "c8e6"], "15": ["c8e6", "b8c6", "a7a6"], "17": ["h7h6", "a7a6", "e8g8", "b8c6"] }, moves: "e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f3 f6e4 d1e2 d8e7 d2d3 e4f6 c1g5 e7e2 f1e2 f8e7 b1c3 c7c6" }, { name: "If White plays Nc3", from: 4, steps: [[6, "White protects e4, so you protect e5. All four knights are out."], [8, "White attacks your knight, and you do the same."], [10, "Both kings are safe."], [12, "Both sides protect their pawn. Your bishop on c8 can come out now."]], next: "If White\u2019s bishop comes to g5, take the knight on c3. It could jump to d5 and make the pin worse.", arrows: ["b4c3"], also: { "1": ["c7c5", "b8c6", "e7e6"], "3": ["b8c6", "d7d6"], "5": ["f8b4", "d7d6"], "7": ["c6d4", "f8d6", "f8c5"], "11": ["b4c3", "f8e8", "d7d5"] }, moves: "e2e4 e7e5 g1f3 g8f6 b1c3 b8c6 f1b5 f8b4 e1g1 e8g8 d2d3 d7d6" }] },
  { id: "berlin", name: "Berlin Defence", side: "black", first: 6, idea: "This answer to the Ruy Lopez is very hard to beat. Vladimir Kramnik used it to win the world title from Kasparov.", plan: ["Attack e4 with your knight.", "Trade pieces and stay solid.", "Castle, and make White prove something."], lines: [{ name: "The main line", from: 0, steps: [[2, "You take your half of the middle."], [4, "You protect e5."], [6, "You leave the bishop alone and attack e4. This is the Berlin Defence."], [8, "White castles, so you take the pawn."], [10, "The rook attacks your knight. It steps back and attacks the bishop on b5."], [12, "White has the pawn back. Close the e-line at once! If you take the bishop first, White\u2019s knight takes on c6 and you lose your queen."], [14, "Now that your king is covered, you trade knights."], [16, "You castle, and all the danger is over."], [18, "You attack the rook and win time."], [20, "You fight for the open line. The game is equal."]], next: "Bring your knight from d6 to f5, where it attacks d4. Then your d-pawn goes to d5 and lets your bishop out.", arrows: ["d6f5", "d7d5"], also: { "1": ["c7c5", "b8c6", "e7e6"], "3": ["g8f6", "d7d6"], "5": ["a7a6", "f8c5", "g8e7"], "7": ["f8e7", "d7d6", "f8c5"], "9": ["e4f6"], "11": ["c6e5"], "13": ["d6f5", "e8g8"], "15": ["b7b6", "c7c6"], "17": ["b7b6", "d6e8", "c7c6"], "19": ["d6f5", "h7h6", "c7c6"] }, moves: "e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 e1g1 f6e4 f1e1 e4d6 f3e5 f8e7 b5f1 c6e5 e1e5 e8g8 d2d4 e7f6 e5e1 f8e8" }, { name: "If White plays d4: the Berlin Wall", from: 8, steps: [[10, "White opens the middle. Your knight attacks the bishop."], [12, "Take back with the d-pawn, so your bishop on c8 is free."], [14, "Your knight finds a good square."], [16, "You can\u2019t castle any more. That sounds bad, but without queens your king is not in danger."], [18, "Your king goes back, so your rooks and bishops can move freely."], [20, "White wants to push the g-pawn and chase your knight. You stop it."]], next: "You have two bishops and no weak points. Bring one to e6 or b4, and keep everything closed until your king is settled.", arrows: ["c8e6", "f8b4"], also: { "1": ["c7c5", "b8c6", "e7e6"], "3": ["g8f6", "d7d6"], "5": ["a7a6", "f8c5", "g8e7"], "7": ["f8e7", "d7d6", "f8c5"], "9": ["a7a6"], "17": ["h7h6", "a7a5", "f8e7"], "19": ["a7a5", "h7h6", "c8e6", "b7b6"] }, moves: "e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 e1g1 f6e4 d2d4 e4d6 b5c6 d7c6 d4e5 d6f5 d1d8 e8d8 b1c3 d8e8 h2h3 h7h5" }, { name: "If White takes your knight", from: 6, steps: [[8, "Take back with the d-pawn. Your queen and your bishop get open lines."], [10, "White takes a pawn, but your queen attacks the knight and the pawn on e4 at the same time."], [12, "You win the pawn back with check."], [14, "You trade queens."], [16, "White\u2019s king had to move, and you attack c2. Two bishops and an open board: you stand well."]], next: "Castle on the queen\u2019s side. Your rook comes to the open d-line straight away.", arrows: ["e8c8"], also: { "1": ["c7c5", "b8c6", "e7e6"], "3": ["g8f6", "d7d6"], "5": ["a7a6", "f8c5", "g8e7"], "7": ["b7c6"], "9": ["f6e4"], "13": ["c8f5", "c8g4", "e4e7"], "15": ["f6d5", "c8d7", "f8b4"] }, moves: "e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 b5c6 d7c6 f3e5 d8d4 e5f3 d4e4 d1e2 e4e2 e1e2 c8f5" }] },
  { id: "philidor", name: "Philidor Defence", side: "black", first: 4, idea: "You protect e5 with a pawn. You get a small but solid position, and there is little to remember.", plan: ["Protect e5 with your d-pawn.", "Bring your bishop to e7 and castle early.", "Press on e4 with your rook on e8."], lines: [{ name: "The main line", from: 0, steps: [[2, "You take your half of the middle."], [4, "You protect the pawn with another pawn. This is the Philidor Defence."], [6, "White attacks e5 again. You trade, so your king doesn\u2019t get into trouble."], [8, "You attack e4."], [10, "White protects it. Your bishop makes room for castling."], [12, "Your king is safe already."], [14, "Your rook looks at e4 from far away."], [16, "Your bishop steps back, and now your rook really presses on the e-line. It also protects your king."]], next: "Push your d-pawn to d5 when you can. It opens the middle, and your small position comes alive.", arrows: ["d6d5"], also: { "1": ["c7c5", "b8c6", "e7e6"], "3": ["b8c6", "g8f6"], "5": ["g8f6"], "7": ["b8c6"], "11": ["b8c6", "a7a6"], "13": ["b8c6", "c7c5", "h7h6"], "15": ["c7c5", "h7h6", "a7a6", "b8c6"] }, moves: "e2e4 e7e5 g1f3 d7d6 d2d4 e5d4 f3d4 g8f6 b1c3 f8e7 f1e2 e8g8 e1g1 f8e8 f2f3 e7f8" }, { name: "If White plays Bc4", from: 4, steps: [[6, "White looks at f7. Your bishop stops the knight from coming to g5."], [8, "Now you can attack e4 safely."], [10, "Your king is safe."], [12, "You get ready to push \u2026d5, or \u2026b5 against the bishop."]], next: "Push your d-pawn to d5. It attacks the bishop and wins space in the middle.", arrows: ["d6d5", "b7b5"], also: { "1": ["c7c5", "b8c6", "e7e6"], "3": ["b8c6", "g8f6"], "5": ["g8f6", "b8c6", "b8d7"], "7": ["c7c5", "b8c6", "a7a6"], "9": ["c7c5", "a7a6", "b8c6"], "11": ["c7c5", "c8g4", "a7a6"] }, moves: "e2e4 e7e5 g1f3 d7d6 f1c4 f8e7 e1g1 g8f6 d2d3 e8g8 c2c3 c7c6" }, { name: "If White takes with the queen", from: 6, steps: [[8, "White\u2019s queen comes out early, so you attack her."], [10, "White pins your knight. You break the pin, and your threat is back."], [12, "White has to give a bishop for your knight. Now you have both bishops."], [14, "Your knight and your bishop both attack e4."], [16, "You break this pin too."], [18, "The kings stand on different sides. Both of you can attack."]], next: "Put your rook on e8 and press on e4. Your pawns on the queen\u2019s side can run at White\u2019s king.", arrows: ["f8e8"], also: { "1": ["c7c5", "b8c6", "e7e6"], "3": ["b8c6", "g8f6"], "5": ["g8f6"], "7": ["g8f6", "a7a6"], "9": ["g8f6", "a7a6"], "13": ["f8e7"], "15": ["h7h6"] }, moves: "e2e4 e7e5 g1f3 d7d6 d2d4 e5d4 d1d4 b8c6 f1b5 c8d7 b5c6 d7c6 b1c3 g8f6 c1g5 f8e7 e1c1 e8g8" }] },
  { id: "najdorf", name: "Sicilian Najdorf", side: "black", first: 10, idea: "You trade a side pawn for a middle pawn and play to win. Fischer and Kasparov loved this opening.", plan: ["Trade your c-pawn for White\u2019s d-pawn.", "Play \u2026a6, then take space with \u2026b5.", "Attack on the queen\u2019s side and use the c-line."], lines: [{ name: "The main line", from: 0, steps: [[2, "You fight for d4 from the side. This is the Sicilian."], [4, "You control e5, so White can\u2019t push there."], [6, "You trade a side pawn for a middle pawn. From now on the c-line is half open for your rooks."], [8, "You attack e4, so White has to protect it."], [10, "The Najdorf move. It keeps White\u2019s pieces out of b5 and gets \u2026b5 ready."], [12, "Now you take space in the middle and chase the knight."], [14, "Your bishop looks at d5 and helps you to control it."], [16, "You get ready to castle."], [18, "White will castle on the other side. That means a race."], [20, "Your last knight comes out and leaves the c-line open."], [22, "White runs at your king, and you run at White\u2019s. Don\u2019t wait in this kind of game."]], next: "Push your b-pawn to b4 to chase the knight. Bring your pieces to the c-line, close to White\u2019s king.", arrows: ["b5b4", "a8c8"], also: { "1": ["e7e5", "b8c6", "e7e6"], "3": ["b8c6", "g7g6", "e7e6"], "5": ["g8f6"], "7": ["b8c6", "c8d7", "g7g6"], "9": ["b8c6"], "11": ["f6g4", "b8c6"], "13": ["f8e7", "h7h5", "f6g4"], "15": ["h7h5", "b8c6", "b8d7"], "17": ["h7h5", "h7h6", "b8d7"], "19": ["b7b5", "d8c7"] }, moves: "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 c1e3 e7e5 d4b3 c8e6 f2f3 f8e7 d1d2 e8g8 e1c1 b8d7 g2g4 b7b5" }, { name: "If White plays Bg5", from: 10, steps: [[12, "White looks at your knight. This time your e-pawn moves only one square, to stay solid."], [14, "White wants to push e5. Your bishop breaks the pin."], [16, "Your queen comes to the c-line and watches e5."], [18, "Your knight protects the other one and watches e5 too. Keep your king in the middle for now."], [20, "The race starts, and you are on time."]], next: "Bring your bishop to b7, against e4. Then push \u2026b4.", arrows: ["c8b7", "b5b4"], also: { "1": ["e7e5", "b8c6", "e7e6"], "3": ["b8c6", "g7g6", "e7e6"], "5": ["g8f6"], "7": ["b8c6", "c8d7", "g7g6"], "9": ["b8c6"], "11": ["b8d7"], "13": ["b8d7", "d8b6", "h7h6"], "15": ["b8d7"], "19": ["h7h6"] }, moves: "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 c1g5 e7e6 f2f4 f8e7 d1f3 d8c7 e1c1 b8d7 g2g4 b7b5" }, { name: "If White plays an early Bc4", from: 2, steps: [[4, "Many players try this. Your small pawn move is a wall in front of that bishop."], [6, "And now you win time by attacking it."], [8, "You take back with a pawn. It still attacks the bishop."], [10, "You block the check with a knight that wanted to come out anyway."], [12, "Your bishop looks at White\u2019s king. You have a fine game already."]], next: "Bring your other knight to e7, so White can\u2019t pin it, and castle.", arrows: ["g8e7"], also: { "1": ["e7e5", "b8c6", "e7e6"], "3": ["a7a6", "b8c6", "d7d6"], "5": ["g8f6", "b8c6", "a7a6"], "9": ["c8d7", "b8d7"], "11": ["g8f6", "f8e7", "c8e6"] }, moves: "e2e4 c7c5 f1c4 e7e6 g1f3 d7d5 e4d5 e6d5 c4b5 b8c6 e1g1 f8d6" }] },
  { id: "dragon", name: "Sicilian Dragon", side: "black", first: 10, idea: "Your bishop on g7 is the dragon. It breathes fire along the long line, right at White\u2019s queen\u2019s side.", plan: ["Put your bishop on g7 and castle.", "Bring a rook to the half-open c-line.", "Attack White\u2019s queen\u2019s side with everything."], lines: [{ name: "White attacks: the Yugoslav", from: 0, steps: [[2, "You fight for d4 from the side. This is the Sicilian."], [4, "You control e5."], [6, "You trade a side pawn for a middle pawn."], [8, "You attack e4, so White has to protect it."], [10, "You make a home for your bishop. This is the Dragon."], [12, "The dragon is out. It looks through the middle at c3 and b2."], [14, "White stops your knight from coming to g4. You castle."], [16, "White wants to trade your bishop with Bh6. You bring out your knight."], [18, "White\u2019s bishop stops \u2026d5. You bring out your last small piece, so your rook can move."], [20, "The race is on. Your rook stands on the line where White\u2019s king lives."], [22, "Your knight goes to the middle. From there it can jump to c4."]], next: "Jump to c4 with your knight. White usually takes it, and then your rook stands on c4, very close to the king.", arrows: ["e5c4"], also: { "1": ["e7e5", "b8c6", "e7e6"], "3": ["b8c6", "g7g6", "e7e6"], "5": ["g8f6"], "7": ["b8c6", "c8d7", "g7g6"], "9": ["a7a6", "b8c6"], "11": ["b8c6"], "17": ["d8a5"], "21": ["c6d4"] }, moves: "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6 c1e3 f8g7 f2f3 e8g8 d1d2 b8c6 f1c4 c8d7 e1c1 a8c8 c4b3 c6e5" }, { name: "If White plays the quiet Be2", from: 10, steps: [[12, "White doesn\u2019t want a race. Your moves stay the same."], [14, "Both kings are safe on the same side."], [16, "You attack the knight in the middle."], [18, "Your bishop looks at c4, a good square for your pieces."], [20, "Your rook takes the half-open line."]], next: "Bring your knight to a5 and then to c4. White\u2019s queen\u2019s side has trouble with it.", arrows: ["c6a5"], also: { "1": ["e7e5", "b8c6", "e7e6"], "3": ["b8c6", "g7g6", "e7e6"], "5": ["g8f6"], "7": ["b8c6", "c8d7", "g7g6"], "9": ["a7a6", "b8c6"], "11": ["b8c6"], "13": ["b8c6", "c8d7", "a7a6"], "15": ["c8d7", "a7a6", "f8e8"], "17": ["a7a6", "c6e5", "c8d7"], "19": ["b7b5", "a7a6", "c6a5"] }, moves: "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6 f1e2 f8g7 e1g1 e8g8 c1e3 b8c6 d4b3 c8e6 f2f4 a8c8" }, { name: "If White plays Bc4", from: 4, steps: [[6, "White skips d4. You attack e4 straight away."], [8, "You build the same dragon."], [10, "With no pawn on d4, your bishop sees even more."], [12, "Your king is safe, and your set-up is ready."]], next: "Bring your knight to c6. When you are ready, push \u2026d5 and attack the bishop.", arrows: ["b8c6", "d6d5"], also: { "1": ["e7e5", "b8c6", "e7e6"], "3": ["b8c6", "g7g6", "e7e6"], "5": ["e7e6", "a7a6", "b8c6"], "7": ["b8c6", "e7e6", "a7a6", "h7h6"], "9": ["b8c6", "e7e6", "a7a6"], "11": ["b8c6", "a7a6", "e7e6"] }, moves: "e2e4 c7c5 g1f3 d7d6 f1c4 g8f6 d2d3 g7g6 e1g1 f8g7 c2c3 e8g8" }] },
  { id: "caro", name: "Caro-Kann Defence", side: "black", first: 4, idea: "You hit the middle with \u2026d5, and your bishop gets out before the door closes. Solid and easy to play.", plan: ["Prepare \u2026d5 with your c-pawn.", "Bring your bishop out before you play \u2026e6.", "Hit d4 with \u2026c5 later."], lines: [{ name: "The main line", from: 0, steps: [[2, "A small move with an idea: next you play \u2026d5, and a pawn can take back."], [4, "You attack e4. This is the Caro-Kann."], [6, "White protects the pawn, and you trade it."], [8, "Your bishop comes out and attacks the knight. In many openings this bishop stays shut in, but not here."], [10, "The knight attacks you, so the bishop steps back."], [12, "White wants to trap your bishop with h5. You make a hole for it on h7."], [14, "You keep White\u2019s knight out of e5."], [16, "Your bishop uses the hole."], [18, "You trade bishops. White loses a good attacker."], [20, "Now you can play this move, because your bishop is no longer behind it."], [22, "Your last knight comes out. Your position has no weak points."]], next: "Bring your bishop to e7 and castle. Later you hit the middle with \u2026c5.", arrows: ["f8e7", "c6c5"], also: { "1": ["c7c5", "e7e5", "b8c6", "e7e6"], "7": ["g8f6", "b8d7", "g7g6"], "13": ["e7e6", "g8f6", "g6h7"], "17": ["g8f6", "d7f6"], "19": ["g8f6", "a8c8", "d8c7"], "21": ["f8e7", "d8c7", "a8c8"] }, moves: "e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5 e4g3 f5g6 h2h4 h7h6 g1f3 b8d7 h4h5 g6h7 f1d3 h7d3 d1d3 e7e6 c1d2 g8f6" }, { name: "If White pushes e5", from: 4, steps: [[6, "White takes space. Your bishop goes out before you play \u2026e6."], [8, "Now you close the door behind it."], [10, "You attack the pawn that holds White\u2019s middle together."], [12, "Another piece looks at d4."], [14, "You trade the pawn."], [16, "Your knight protects your bishop. You are fine."]], next: "If White takes your bishop on f5, take back with your knight. Then bring out your bishop on f8 and castle.", arrows: [], also: { "1": ["c7c5", "e7e5", "b8c6", "e7e6"], "5": ["c6c5"], "7": ["a7a6"], "9": ["a7a5", "b8d7", "f5g6"], "11": ["g8e7", "a7a6"], "13": ["d8b6", "f5e4"], "15": ["c6d4"] }, moves: "e2e4 c7c6 d2d4 d7d5 e4e5 c8f5 g1f3 e7e6 f1e2 c6c5 e1g1 b8c6 c1e3 c5d4 f3d4 g8e7" }, { name: "If White trades on d5", from: 4, steps: [[6, "You take back with the c-pawn, towards the middle."], [8, "You attack d4."], [10, "White protects it. You bring out your other knight."], [12, "Your bishop comes out before \u2026e6, as always."], [14, "White attacks b7, and your queen protects it."], [16, "Everything is protected, and your last bishop can move."]], next: "Bring your bishop to d6 and trade White\u2019s good one. Then castle.", arrows: ["f8d6"], also: { "1": ["c7c5", "e7e5", "b8c6", "e7e6"], "7": ["g8f6", "e7e6", "a7a6"], "9": ["d8c7", "e7e5", "e7e6"], "11": ["e7e6", "a7a6", "d8b6"], "13": ["c6a5", "d8c8", "e7e5"], "15": ["f6h5", "d7c8", "g4h5"] }, moves: "e2e4 c7c6 d2d4 d7d5 e4d5 c6d5 f1d3 b8c6 c2c3 g8f6 c1f4 c8g4 d1b3 d8d7 b1d2 e7e6" }] },
  { id: "french", name: "French Defence", side: "black", first: 4, idea: "You let White have space, and then you attack it with your pawns. A tough opening for people who like to hit back.", plan: ["Hit the middle with \u2026d5.", "Attack White\u2019s d-pawn with \u2026c5.", "Bring your pieces against d4."], lines: [{ name: "The main line", from: 0, steps: [[2, "A quiet move that supports \u2026d5."], [4, "You attack e4. This is the French Defence."], [6, "White takes space. You attack the bottom of the pawn chain: d4."], [8, "White protects it. You bring out a knight and attack d4 again."], [10, "Your queen looks at d4 and at b2 too."], [12, "The knight goes to the side for a reason: its real goal is f5."], [14, "White pushes on the queen\u2019s side. You trade first."], [16, "Your knight arrives. Now a queen and two knights attack d4."]], next: "Bring your bishop to d7 and castle. Later, \u2026f6 breaks White\u2019s other strong pawn on e5.", arrows: ["c8d7", "f7f6"], also: { "1": ["c7c5", "e7e5", "b8c6"], "3": ["a7a6"], "5": ["c8d7", "g8e7", "a7a6"], "7": ["c8d7", "d8b6", "g8e7"], "9": ["c8d7", "g8e7", "c5d4"], "11": ["c5c4", "a7a5", "g8e7"], "15": ["c8d7"] }, moves: "e2e4 e7e6 d2d4 d7d5 e4e5 c7c5 c2c3 b8c6 g1f3 d8b6 a2a3 g8h6 b2b4 c5d4 c3d4 h6f5" }, { name: "If White protects with Nc3", from: 4, steps: [[6, "You attack e4 once more."], [8, "White pins your knight. You break the pin."], [10, "Your knight steps back. It will help you to attack the middle with \u2026c5."], [12, "You trade your bishop. That is good for you, because you have less space."], [14, "White builds a big chain. Your king is safe."], [16, "And here is your move. You hit d4, as always in the French."]], next: "Bring your knight to c6, against d4. If White takes on c5, your knight takes back and stands well.", arrows: ["b8c6", "d7c5"], also: { "1": ["c7c5", "e7e5", "b8c6"], "3": ["a7a6"], "5": ["d5e4", "f8e7", "a7a6"], "7": ["d5e4", "h7h6", "f8b4"], "13": ["a7a6"], "15": ["f7f6"] }, moves: "e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5 f8e7 e4e5 f6d7 g5e7 d8e7 f2f4 e8g8 g1f3 c7c5" }, { name: "If White trades on d5", from: 4, steps: [[6, "The easiest line. The door for your bishop on c8 is open now."], [8, "You bring out a knight."], [10, "Your bishop looks at h2."], [12, "Both sides have the same position."], [14, "White pins your knight, and you pin White\u2019s."]], next: "Bring your knight to d7 to help the pinned one. Then put a rook on the open e-line.", arrows: ["b8d7", "f8e8"], also: { "1": ["c7c5", "e7e5", "b8c6"], "3": ["a7a6"], "7": ["f8d6", "b8c6", "f8e7"], "9": ["c7c5", "f8e7", "h7h6"], "11": ["c8e6"], "13": ["f8e8", "h7h6", "b8d7"] }, moves: "e2e4 e7e6 d2d4 d7d5 e4d5 e6d5 g1f3 g8f6 f1d3 f8d6 e1g1 e8g8 c1g5 c8g4" }] },
  { id: "qgd", name: "Queen\u2019s Gambit Declined", side: "black", first: 4, idea: "White starts with the d-pawn and offers you another one. You don\u2019t take it: you keep your strong pawn on d5.", plan: ["Hold d5 with your e-pawn.", "Bring your king\u2019s side out and castle early.", "Free your game with \u2026c5 or by trading pieces."], lines: [{ name: "The main line", from: 0, steps: [[2, "You stop White from taking the whole middle."], [4, "White attacks d5. You protect it with a pawn. This is the Queen\u2019s Gambit Declined."], [6, "White attacks d5 again, and you protect it again."], [8, "White pins your knight. You break the pin."], [10, "Your king is safe early. That is why this opening is so solid."], [12, "You ask the bishop what it wants."], [14, "Your bishop on c8 is shut in by your own pawn. You make another way out for it, on b7."], [16, "You take back with the knight, so some pieces come off."], [18, "Each trade gives you more room."], [20, "Now you take back with the pawn, and your bishop on c8 is free."]], next: "Put your bishop on e6 or b7. Then push \u2026c5 and fight for the middle.", arrows: ["c8e6", "c7c5"], also: { "1": ["g8f6", "e7e6", "c7c6"], "3": ["c7c6", "d5c4", "g8f6"], "5": ["f8e7", "a7a6", "c7c6"], "7": ["d5c4", "c7c5", "f8b4"], "9": ["h7h6", "b8d7", "d5c4"], "11": ["b7b6", "b8d7", "c7c6"], "13": ["b8d7", "a7a6", "c7c6"], "15": ["e6d5"], "17": ["d5e7"] }, moves: "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8 g1f3 h7h6 g5h4 b7b6 c4d5 f6d5 h4e7 d8e7 c3d5 e6d5" }, { name: "If White trades on d5", from: 6, steps: [[8, "You take back with the e-pawn. The door for your bishop on c8 opens."], [10, "You break the pin."], [12, "You make d5 as strong as a rock."], [14, "Your king is safe."], [16, "Your knight protects the other one."], [18, "Your rook takes the half-open e-line."]], next: "Bring your knight to f8. There it protects h7. White plays on the queen\u2019s side, and you look at the king.", arrows: ["d7f8"], also: { "1": ["g8f6", "e7e6", "c7c6"], "3": ["c7c6", "d5c4", "g8f6"], "5": ["f8e7", "a7a6", "c7c6"], "7": ["f6d5"], "9": ["c7c6", "b8d7", "f8b4"], "11": ["h7h6", "e8g8", "b8d7"], "13": ["h7h6", "b8d7", "c8e6"], "15": ["h7h6", "f8e8", "c6c5"], "17": ["h7h6", "a7a5", "a7a6"] }, moves: "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c4d5 e6d5 c1g5 f8e7 e2e3 c7c6 f1d3 e8g8 d1c2 b8d7 g1f3 f8e8" }, { name: "If White plays the London", from: 2, steps: [[4, "White doesn\u2019t offer a pawn. You bring out a knight."], [6, "White is not attacking d5, so you can hit d4 at once."], [8, "One more piece looks at d4."], [10, "You protect your pawns and let your bishop out."], [12, "You offer to trade White\u2019s best bishop."], [14, "Your king is safe, and you have an easy game."]], next: "Push your b-pawn to b6 and bring your bishop to b7. Then it helps you in the middle too.", arrows: ["b7b6"], also: { "1": ["g8f6", "e7e6", "c7c6"], "3": ["c7c5", "e7e6", "c8f5"], "5": ["c8g4", "e7e6", "c8f5"], "7": ["e7e6", "d8b6", "g7g6"], "9": ["d8b6", "f6h5", "g7g6"], "11": ["f6h5", "f8e7", "a7a5"], "13": ["c5c4", "d6g3", "h7h6"] }, moves: "d2d4 d7d5 c1f4 g8f6 e2e3 c7c5 c2c3 b8c6 g1f3 e7e6 b1d2 f8d6 f4g3 e8g8" }] }
];

// ../src/opening-study-core.js
var FREE_PER_SIDE2 = 5;
var studyById = (id) => opening_study_data_default.find((s) => s.id === id);
var studiesOf = (side) => opening_study_data_default.filter((s) => s.side === side);
var studyOpen = (s, pro) => pro || studiesOf(s.side).indexOf(s) < FREE_PER_SIDE2;
var partsOf2 = (s) => [...s.lines.map((l, i) => `${s.id}:${i}`), `${s.id}:all`];
var studyOfPart = (part2) => {
  const s = typeof part2 === "string" && studyById(part2.split(":")[0]);
  return s && partsOf2(s).includes(part2) ? s : null;
};

// ../src/mates-data.json
var mates_data_default = [
  { id: "ladder", name: "The ladder", idea: "Two rooks, or a rook and a queen, work like the steps of a ladder. One holds a whole line, the other gives check on the line next to it.", spot: "One piece already holds the line next to the king. Which one can check on the edge?", show: ["7k/R7/1R6/8/8/8/8/6K1 w - - 0 1", "b6b8"], find: [["6k1/1R6/5p2/2rR4/2rp3P/5P2/5K2/8 w - - 0 46", "d5d8"], ["6R1/5p2/p3p2k/4r2p/P7/5r2/1P4R1/1K6 w - - 0 36", "g8h8"], ["K5k1/3r1p1p/RP4p1/8/5P2/8/2r3P1/1R6 b - - 4 42", "c2c8"], ["1r4k1/p1p2ppp/2pqb3/4p1N1/2Pp3P/P7/K1PQ1PP1/3R3R b - - 0 17", "e6c4 a2a1 d6a3"], ["3rr3/7p/3b1pp1/k3p3/8/7P/1R3PK1/4R3 w - - 0 34", "e1a1 d6a3 a1a3"]], mix: [["8/2r4p/k7/8/1Rpr4/7P/6P1/2R4K w - - 4 54", "c1a1"], ["6k1/6pp/pp1P2r1/8/P1P1p3/4Pr1P/8/2RR3K b - - 0 35", "f3h3"]] },
  { id: "back-rank", name: "The back rank", idea: "A king that hides behind its own pawns has no way out. One rook or queen on the last row is enough.", spot: "The king is stuck behind its own pieces. Who can get to its last row?", show: ["6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1", "d1d8"], find: [["r1bk1r2/ppppb3/6pp/3Q2Bq/8/2P5/PPP3PP/5R1K w - - 0 18", "f1f8"], ["2r2rk1/1p3p1p/p3p1p1/3p2N1/8/3b3Q/P3RPPP/5K2 b - - 0 25", "c8c1"], ["4r1k1/p1p2ppp/2Q5/8/2pP3q/P1P1PP2/3K3P/1r2R3 w - - 0 20", "c6e8"], ["7k/6pp/3p4/5p2/3Nq3/2P5/4Q1PP/1r2R2K b - - 8 35", "b1e1 e2e1 e4e1"], ["4r2k/1pq3pp/1pp2p2/7Q/3P1b2/P3rN2/1P3KPP/4R2R w - - 2 23", "h5e8 e3e8 e1e8"]], mix: [["2r2k2/1p2ppb1/3p2p1/p5P1/P3q3/4BR1Q/1P3P1K/3r4 w - - 10 36", "h3c8"], ["1n6/p1p2kpp/5n2/8/3q4/5Q2/PPPPrRPP/RNB3K1 b - - 2 13", "e2e1"]] },
  { id: "opera", name: "The opera mate", idea: "A rook lands right next to the king, and a bishop protects it from far away. Paul Morphy ended his famous game at the Paris opera like this in 1858.", spot: "Look along your bishop\u2019s diagonal. Where can a rook land next to the king and be safe?", show: ["1n2kb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2KR4 w k - 0 17", "d1d8"], find: [["r5kq/p1pn1p2/1p3Bb1/8/2B1p3/8/PbP5/1K5R w - - 0 26", "h1h8"], ["2k4r/pp2n1p1/1q6/3b1pN1/2pP1Q2/2P3P1/PP3P2/R3R1KB b - - 0 26", "h8h1"], ["6r1/pp3k1p/2n2p2/8/B4N2/7b/PPP2b1P/R1B3RK b - - 0 18", "g8g1"], ["1r3rk1/1b4b1/3pp2p/p4P2/2pNP3/2P4P/P4QB1/1KBR1R2 b - - 0 27", "b7e4 b1a1 b8b1"], ["r1b1k3/ppp2prp/3p4/3n4/8/5N2/P3BPPP/R3R1K1 w q - 0 16", "e2b5 e8d8 e1e8"]], mix: [["4r3/ppk4p/2n2Bp1/2pn4/6B1/2b4P/PP3PP1/RN3K1R b - - 1 20", "e8e1"], ["r1b1k2r/ppp2ppp/2p5/6B1/1b2P3/2N5/PPP2nPP/2KR1B1R w - - 2 11", "d1d8"]] },
  { id: "arabian", name: "The Arabian mate", idea: "The king is in the corner. The knight protects the rook and takes the last free square at the same time. It is one of the oldest checkmates there is.", spot: "The king is in the corner. Which square next to it does your knight protect?", show: ["7k/R7/5N2/8/8/8/6PP/6K1 w - - 0 1", "a7h7"], find: [["kr6/2p2r2/p1Np1P1p/2p1n1p1/6P1/2K1B3/P1P4P/1R6 w - - 0 39", "b1b8"], ["k2rr3/p1R5/2N1b2p/2ppBpp1/8/7P/PP3PP1/6K1 w - - 6 33", "c7a7"], ["7k/pp2N1pp/8/4P3/8/5nP1/PP1r3Q/R6K b - - 0 31", "d2h2"], ["8/5p1k/p7/1p6/4N1RP/6N1/Pr4r1/3K4 w - - 2 40", "e4f6 h7h8 g4g8"], ["6r1/3P4/R2R4/4nB2/4Pp2/2k4P/7K/8 b - - 2 47", "e5f3 h2h1 g8g1"]], mix: [["3r3k/5b1n/2pq1Np1/pp6/3P1R2/2PBrP2/1P6/2K4R w - - 0 31", "h1h7"], ["8/5pk1/1P5p/6p1/2N5/2n3P1/7r/K2R1B2 b - - 2 40", "h2a2"]] },
  { id: "anastasia", name: "Anastasia\u2019s mate", idea: "The king is on the side of the board. A knight takes two squares, the king\u2019s own piece blocks the third, and a rook or queen checks along the side. The name comes from a novel from 1803.", spot: "The king is on the side of the board and your knight guards two squares. Who can check along that side?", show: ["5r2/4Nppk/8/8/8/3R4/5PPP/6K1 w - - 0 1", "d3h3"], find: [["2R4r/1p6/1q2NRpk/3r3p/p7/3p1P2/PP4PP/7K w - - 0 37", "c8h8"], ["2r3k1/pQ3ppp/8/N2q4/3P4/4B3/4nPPK/5R2 b - - 0 24", "d5h5"], ["8/pp1k2r1/2pPp3/5p2/P7/1P2nPPK/3R4/3R4 b - - 4 37", "g7h7"], ["1k2r1r1/1p6/1p6/3nN3/2RP3p/1P4P1/P4P1P/6K1 w - - 0 34", "e5d7 b8a7 c4a4"], ["8/3q4/4p3/1Pp3B1/2k1nPPK/7P/6Q1/8 b - - 4 43", "d7h7 g5h6 h7h6"]], mix: [["3b1r2/pp2Nppk/2p5/8/3R4/P6P/1P3PP1/6K1 w - - 1 22", "d4h4"], ["1r5k/6p1/KP1n4/3P3p/8/1RP5/P5PP/8 b - - 0 44", "b8a8"]] },
  { id: "kiss", name: "The queen\u2019s kiss", idea: "The queen stands right in front of the king, and a helper protects her. She does the rest by herself. Any piece can be the helper, even a pawn.", spot: "Which square right in front of the king does one of your pieces protect?", show: ["5rk1/5p1p/5BpQ/8/8/8/5PPP/6K1 w - - 0 1", "h6g7"], find: [["3Q4/3P4/1p5k/pBp1pq1p/P2n2p1/2N3P1/1P3P1P/2K5 b - - 0 42", "f5c2"], ["r1bq1rk1/1pp2p1p/6pQ/3nB1b1/p2P4/2P5/PPBN2PP/R4RK1 w - - 2 17", "h6g7"], ["3r2k1/1q3p2/1p2p2p/1P4p1/P2P1n2/4R2P/1B3PP1/1Q4K1 b - - 8 39", "b7g2"], ["2kr2r1/p2pq1pp/1p3p2/4b3/2P1P3/1P2B2P/P1PQ1PP1/2KR3R b - - 0 17", "e7a3 c1b1 a3b2"], ["1k1r3r/1p4R1/p7/3p1p2/3K4/q4P2/2Q5/8 w - - 2 40", "c2c7 b8a7 c7b7"]], mix: [["r3rk2/pp3p1Q/1qp3B1/8/3P4/2P4P/PP3PP1/6K1 w - - 7 28", "h7f7"], ["6k1/1p6/p1b2b1Q/2p2P2/3Pq2p/P1P4P/1P4RK/8 b - - 0 43", "e4g2"]] },
  { id: "smothered", name: "The smothered mate", idea: "The king\u2019s own pieces stand on every square around it. A knight jumps in, and there is nowhere to go.", spot: "The king is packed in by its own pieces. Where can a knight check?", show: ["6rk/6pp/8/6N1/8/8/6PP/6K1 w - - 0 1", "g5f7"], find: [["r1bq2rk/pp1n1pbp/2p1p3/4N3/2BP2Q1/2P3R1/P1P2PPP/R5K1 w - - 2 16", "e5f7"], ["r2qkbr1/3bnp2/5p1p/1p1N4/p1p1P3/P4N2/BP3PPP/R2Q1RK1 w q - 2 17", "d5f6"], ["r4k1r/1bq1bPpp/3p4/p1n1p2P/4P3/1P2BP2/1PPQB3/1NKR3R b - - 0 20", "c5b3"], ["r3k2r/2p2ppp/8/pp6/1n2P3/N2PP2P/qPPQ2P1/2KR3R b kq - 1 18", "a2a1 a3b1 b4a2"], ["1kr5/3b3p/p2ppQ2/6P1/1p2P2P/nN6/PPq1N3/K1R5 b - - 1 32", "c2b1 c1b1 a3c2"]], mix: [["1kr4r/pp3p2/4p2n/2NpPn1p/1P3Ppq/P2B4/2Q3PP/R4RBK b - - 6 23", "f5g3"], ["kr5q/pp4b1/Nnp5/3pP3/5P2/2P3P1/PP6/2KR4 w - - 0 38", "a6c7"]] },
  { id: "boden", name: "Boden\u2019s mate", idea: "Two bishops shoot across each other, and the king\u2019s own pieces are in its way. Samuel Boden won like this in London in 1853.", spot: "One bishop already takes squares near the king. Can the other one check from the other side?", show: ["2kr3r/p2n1ppp/2p5/8/5B2/3B4/5PPP/6K1 w - - 0 1", "d3a6"], find: [["rnb1qk1r/1p1pb2p/p6p/4PP2/2B5/2N5/PPP3PP/R1B2RK1 w - - 0 17", "c1h6"], ["rnk5/ppp2N1p/7B/3P1b2/1b6/8/P2N1PrP/2KRR3 b - - 0 18", "b4a3"], ["r3kbnr/pp3ppp/4p3/2Pp2B1/1P1Q4/2P1P3/q4PPP/1R2KB1R w Kkq - 0 11", "f1b5"], ["6k1/3nb1pp/1p3n2/1p1pN3/2P3b1/4P3/PB3PPP/R3KB1R b KQ - 1 17", "e7b4 b2c3 b4c3"], ["r1bqkb1r/pppp1pp1/8/4P1p1/2Bn4/8/PPP3PP/RNB2RK1 w kq - 0 12", "c4f7 e8e7 c1g5"]], mix: [["r1b2rk1/1pP2ppp/p7/4n3/1b2N3/1B6/PPP3PP/R1BK3R b - - 3 15", "c8g4"], ["2kr3r/p2bn3/1pn1pp2/5qp1/3P3p/PQP1P1BP/5PP1/1R2KB1R w K - 0 19", "f1a6"]] },
  { id: "bishop-knight", name: "Bishop and knight", idea: "A bishop and a knight finish the king on the side of the board: one gives check, the other takes the squares it can\u2019t reach. When only these two are left with the king, it is the hardest of the basic checkmates.", spot: "Your bishop and your knight work together here. One of them already takes squares near the king. Can the other one check?", show: ["k7/8/NK6/8/8/1B6/8/8 w - - 0 1", "b3d5"], find: [["br4k1/5pp1/1p5p/p1p5/P1P5/5BP1/4n2P/1Q2R2K b - - 0 31", "a8f3"], ["5Q2/1b3Nbp/6p1/3p3k/r1n2P2/6P1/1q4BP/2R4K w - - 5 33", "g2f3"], ["r2r4/8/p3B2p/5P1k/8/2n2N1P/3p1K2/2B5 w - - 2 40", "e6f7"], ["1k6/1b6/p3B3/1p2bP2/5B2/P6P/1PP2n1K/R4R2 b - - 2 33", "e5f4 h2g1 f2h3"], ["2r1r1k1/pb2q1pn/1p2p3/3nN1N1/3B4/1P6/P5PP/1BR1b1K1 w - - 0 24", "b1h7 g8h8 e5g6"]], mix: [["8/1b1r1k2/p4p1p/1pB2Np1/3P1n2/P7/2B1nPPP/5R1K b - - 5 35", "b7g2"], ["r4k1r/p1p3p1/3bQ2p/1p1P1p2/6b1/1B1PB2P/PPP1nP2/RN3R1K b - - 0 17", "g4f3"]] },
  { id: "blind-swine", name: "Two rooks on the seventh", idea: "Two rooks on the king\u2019s second row protect each other and take almost everything near the king. Players also call them the blind swine.", spot: "Your rooks work together on the king\u2019s second row. Which one can check right next to the king?", show: ["5rk1/1R5R/8/8/8/8/5PPP/6K1 w - - 0 1", "b7g7"], find: [["8/1Q4pk/4p2p/5p2/2B5/1P5P/2r2r2/6RK b - - 0 50", "f2h2"], ["r6k/pp1RR3/2p4p/5rqn/1P5N/P7/B4PP1/6K1 w - - 0 33", "e7h7"], ["krr5/5RR1/p7/3p3p/P7/7P/1qP3P1/7K w - - 0 31", "f7a7"], ["r3r1k1/1bpR1Rpp/p7/1pq5/8/1B5P/PPP2PP1/2K5 w - - 1 24", "f7g7 g8h8 g7h7"], ["1q4rk/2R1R1p1/p5Qp/8/8/7P/P5PK/5r2 w - - 10 39", "g6h6 g7h6 e7h7"]], mix: [["8/4Q2p/5ppk/1p2p3/8/7P/P1rr4/6RK b - - 0 48", "d2h2"], ["k7/1p4Q1/p7/7P/8/P5P1/2rr4/KR5R b - - 0 34", "c2a2"]] },
  { id: "epaulette", name: "The epaulettes", idea: "The king has its own pieces on both shoulders, like the epaulettes on a uniform. The queen checks from two squares in front.", spot: "The king has a piece on each side. Can your queen check from two squares in front of it?", show: ["3rkr2/8/8/8/8/1Q6/5PPP/6K1 w - - 0 1", "b3e6"], find: [["2k1r3/pp4pp/3p4/8/8/3Q1P1P/Pq3B1K/7R b - - 1 31", "b2f2"], ["5k2/nq5p/6p1/1P2Pp2/3p3R/3QbB1K/1R5P/6r1 b - - 3 38", "b7f3"], ["7Q/pp5N/3k1p2/4p3/3p4/P1P5/K4PPP/R2q4 b - - 0 30", "d1c2"], ["4k3/p4ppp/3p4/2b5/4P3/7P/PP1N1qPK/R1B4R b - - 1 21", "f2f4 g2g3 f4f2"]], mix: [["6k1/1p3rp1/p2pQ3/8/4Pq1P/7K/PP3P1R/8 b - - 4 35", "f4f3"], ["8/2p4p/3p3k/3P1Q1p/4P3/8/2q3PK/1q6 w - - 4 55", "f5f6"]] },
  { id: "dovetail", name: "The dovetail", idea: "The queen touches a corner of the king. She can\u2019t reach two of the squares behind it, but the king\u2019s own pieces are standing there.", spot: "Find a safe square where your queen touches a corner of the king.", show: ["8/5p2/4pk2/8/7P/8/3Q1PP1/6K1 w - - 0 1", "d2g5"], find: [["8/6kp/p7/1p4p1/1Pb5/P3QBP1/6KP/q7 b - - 7 38", "a1f1"], ["7Q/3K1kp1/3p1p2/2pP4/2q4p/p7/P4P2/8 w - - 2 53", "h8e8"], ["3b3Q/p3kp2/1pq1r1p1/2pRp3/2P4P/6P1/PP3P2/6K1 w - - 13 39", "h8d8"], ["r2qkb1r/p1p2ppp/1pn2n2/8/P1B5/1Qp1PP1P/1P3P2/R1B1K2R w KQkq - 0 11", "c4f7 e8d7 b3e6"], ["r3r1k1/p1p2ppp/8/8/3Q1P2/1P4Pq/P4K2/BN3R2 b - - 4 22", "h3h2 f2f3 h2e2"]], mix: [["8/8/7Q/3p2p1/3P1qk1/8/P5K1/8 w - - 2 45", "h6h3"], ["8/3P4/p7/2p2Qpk/2q5/5PK1/6P1/8 b - - 0 57", "c4h4"]] }
];

// ../src/mates-core.js
var FREE = 8;
var mateById = (id) => mates_data_default.find((m) => m.id === id);
var mateOpen = (m, pro) => pro || mates_data_default.indexOf(m) < FREE;

// ../src/won-games.json
var won_games_default = [
  ["8/8/4k3/4bpp1/8/1P4PP/P1Q2PK1/8 w - - 0 44", 11],
  ["8/5pp1/2k2p1p/3p4/1P1Pn3/5P2/2K3PP/8 b - - 0 39", 22],
  ["b7/4k3/2p1p3/3pP3/7N/P7/5PPK/2r5 b - - 1 40", 17],
  ["q5k1/P4pp1/3N4/7p/4PP2/2P1n3/R3K1PP/1r6 b - - 1 33", 28],
  ["r5k1/pp1n2pp/3B4/4p3/3P2q1/8/PPP2P2/R4R1K b - - 1 17", 19],
  ["r4rk1/1pp2p1p/p7/2qPP1p1/5pPP/2N5/PPP3K1/4RR2 b - - 1 22", 25],
  ["R6r/3nkpb1/3pp1p1/2n4p/4P2P/2P1BP1R/1P4P1/4KB2 w - - 1 23", 32],
  ["3Q4/6p1/8/7p/7P/1p2p1P1/1K4k1/8 w - - 1 52", 14],
  ["8/4K3/4p1p1/6P1/5k2/8/7R/8 w - - 0 48", 13],
  ["3k4/6pp/5p2/1p2p3/8/P2K2P1/1P3PbP/8 b - - 1 39", 22],
  ["r5k1/6p1/p3prp1/8/1pQ5/7R/P1P2P2/1K6 w - - 1 27", 13],
  ["r1r5/pp2k1p1/3pn2p/Q1bpp3/4PP2/3P2P1/PPP4P/2KR1R2 w - - 1 20", 21],
  ["6R1/2k5/7p/pP5P/8/2P1n3/6P1/6K1 w - - 1 33", 28],
  ["8/2p3pk/1p1p1n1p/p4P2/2PPB2P/1P3PK1/P7/4r3 b - - 1 37", 34],
  ["2r4k/1p4pp/p7/8/P7/4Q2P/1P4PK/5q2 b - - 1 32", 19],
  ["8/4k3/4p2p/3p4/3N1P2/P6K/7P/8 w - - 1 53", 16],
  ["7k/6p1/7p/2R5/1p1p4/1P1P2qP/P1P3P1/7K b - - 0 38", 26],
  ["8/8/1kp5/3p4/p2P4/3K4/8/2R5 w - - 0 59", 17],
  ["5k2/8/8/7r/4K2P/8/8/8 b - - 1 52", 18],
  ["3r2k1/6p1/p1Q2p1p/1pB1p2P/1P1n4/P7/5PP1/6K1 w - - 1 43", 23],
  ["5b2/5k2/4p2p/2p2r2/3p4/1P1P1P2/2P2R1P/7K b - - 1 36", 31],
  ["5k2/1q3ppp/4p3/8/2pN4/4P1PK/5P1P/8 b - - 1 35", 12],
  ["4r3/3k4/1P4n1/2P2KP1/8/8/8/8 b - - 1 55", 31],
  ["3r4/6p1/pp1kp2p/5p2/3P4/P4BP1/1PK3PP/2b5 b - - 1 35", 21],
  ["7b/4kr2/4p3/2qn4/8/P1P3QP/1P3P2/3RK3 b - - 0 34", 10],
  ["8/pp3R2/2p1k3/3NP3/3p3P/P5n1/2P5/2K5 w - - 1 38", 21],
  ["4Qbk1/1p3ppp/pB2p3/8/2P5/1P5P/P3qPP1/3R2K1 w - - 1 25", 27],
  ["8/2k5/p4n1p/1p3pp1/P1pK4/2P2B1P/1P3PP1/2b5 b - - 0 29", 34],
  ["6k1/7p/2p3p1/3p2N1/pp1P3N/6PP/PPP2K1P/8 w - - 0 32", 18],
  ["2Q5/1p2R3/p1p2pk1/6p1/2q5/P4P2/1P1p1PKP/8 w - - 0 39", 15],
  ["8/2p3k1/1p1p2p1/rP1P1p1p/2P1p2P/4PPP1/1R4K1/3r4 b - - 0 32", 25],
  ["8/7b/pk2p3/1p2P2P/1Pp5/P1P5/8/2K5 b - b3 0 52", 16],
  ["8/8/1k3p1p/p1p2K2/P1P1P3/7P/8/6b1 b - - 1 44", 22],
  ["8/N4pk1/1r4p1/4K3/8/5P2/8/8 b - - 1 61", 30],
  ["8/6pp/1p2pb2/pN6/K7/P3k3/1P1R2PP/8 w - - 1 40", 39],
  ["4kr2/p1p5/1p1p4/3P4/2P1p3/P1P1P3/1K4PB/5Q2 w - - 1 47", 11],
  ["8/8/pp2Bp2/7k/5K2/P7/1P5P/8 w - - 0 34", 25],
  ["1Q6/5n2/5k2/4p1pp/4P3/7P/6P1/6K1 w - - 1 41", 17],
  ["8/5k2/2p1Np2/1p3p2/p7/P4P2/1P3PKP/8 w - - 1 38", 30],
  ["8/5p1k/4p1b1/pp1pP1p1/3P4/7P/PP3QPK/8 w - - 0 34", 20],
  ["8/4k3/7p/6pK/1PNnbp2/8/5P1P/8 b - - 1 54", 25],
  ["6k1/pp3p1p/6p1/4PpP1/2P2P2/1P3q2/P4R1P/5K2 b - - 1 37", 33],
  ["8/7p/8/1k3pp1/1P1p4/3K1P1P/1R4P1/8 w - - 0 46", 15],
  ["Q7/8/1K4p1/8/8/7k/6p1/8 w - - 0 49", 14],
  ["1r4k1/p5pp/4p1p1/3BP3/n7/P5QP/6PK/2q5 b - - 1 34", 23],
  ["5k2/7p/3p2p1/5p2/P7/3P1N1P/5PPK/4q3 b - - 0 34", 14],
  ["8/p3Rpkp/6p1/1p4P1/1PN1pP2/P1n1P2P/8/5K2 w - - 0 37", 22],
  ["3n2k1/2p2p1p/1pq5/6B1/1P6/5P1P/P1P3P1/R5K1 b - - 0 27", 29],
  ["r3r3/p1p2ppk/2p4p/3b4/8/2Q5/P1P2PPP/R4RK1 w - - 1 18", 35],
  ["8/1p2Qppk/1p6/5q2/1P6/P7/5PP1/5RK1 w - - 1 28", 19],
  ["8/Q4ppk/7p/8/8/1P1p4/2q2PPP/R5K1 w - - 0 32", 20],
  ["8/8/7p/1p3P2/4B1P1/4K2P/P7/2kq4 b - - 0 40", 17],
  ["r6k/pp3rpp/8/1B1pp3/3b2Q1/2P5/PP3PPP/R5K1 w - - 0 23", 27],
  ["6k1/5ppp/3pp3/pp6/4P3/2n3P1/3K1PBP/8 b - - 1 31", 19],
  ["rr4k1/5pp1/3pp2p/8/3PPq2/P1B5/5PPP/RR4K1 b - - 1 26", 25],
  ["7k/8/1p5p/5N2/2P5/3r4/P4K2/8 b - - 1 57", 32],
  ["8/5rpk/3p3p/1Q2p3/4P3/4P2P/PPP3PK/4q3 b - - 0 29", 14],
  ["7q/PK6/6p1/6P1/1P3P2/6k1/8/8 b - - 3 50", 11],
  ["6k1/p1p2r1p/1p1p2pP/6P1/6Q1/P1P5/KP6/7q b - - 3 37", 22],
  ["r5r1/1p3p2/p4k2/4b3/8/P6Q/1P3PP1/R4RK1 w - - 1 27", 12],
  ["6k1/6q1/p7/1p6/4Q2P/1P2P3/P1P5/2K5 w - - 1 36", 21],
  ["7k/5p1p/4p1p1/8/5NP1/7P/8/b6K b - - 0 42", 28],
  ["r5k1/6pp/p1pqpp2/8/3Pp3/1PP1P2P/1P3PP1/R4RK1 b - - 0 20", 34],
  ["8/1pk5/p7/P2q2Pp/3P3P/4K3/5P2/8 b - - 1 52", 18],
  ["8/5k1p/5pp1/p2K4/1ppP3P/8/PP3R2/8 w - - 0 40", 15],
  ["8/8/7p/2pk3P/1R6/5pP1/8/5K2 w - - 0 57", 25],
  ["8/8/8/p2k4/7R/8/8/3K4 w - - 0 47", 17],
  ["8/p5pk/7p/8/1Q6/P1P2q2/1KP4P/3r4 b - - 3 30", 23],
  ["5b1k/8/4Q3/8/4pPK1/2r5/6P1/8 w - - 1 46", 23],
  ["8/q7/6k1/8/3P2P1/4P2P/5P1K/8 b - - 0 43", 31],
  ["2R5/5ppk/4p2p/p2p4/P7/4P2P/5PP1/6K1 w - - 1 31", 12],
  ["1q6/2p2k2/4Nppp/3P4/6Q1/P1P5/1P4PK/8 w - - 1 39", 27],
  ["6k1/p7/2p4p/8/8/P6P/2P3PK/4r3 b - - 1 43", 20],
  ["8/3r4/6k1/2P5/PP4P1/6K1/7p/7R w - - 1 49", 35],
  ["r5k1/1p3pp1/2n5/p4B1p/2P4q/PP2NP2/1B2R1K1/8 b - - 0 31", 20],
  ["2r5/p2pkpp1/1p2p3/4P1PP/4q3/2P5/PP6/K2R2R1 b - - 1 34", 26],
  ["8/1p1B2kp/1Qp3p1/P1Pb4/3q1P2/6P1/7K/4R3 w - - 1 48", 33],
  ["2r3k1/1p2pp1p/3p2p1/3P4/3P4/P4P1P/6P1/5K2 b - - 0 30", 18],
  ["2k5/pppn2p1/6n1/8/5p2/3P1P1N/PPP4R/4qBK1 b - - 1 23", 15],
  ["6k1/8/p5p1/1p5p/5P1b/2P5/PPK5/8 b - - 0 33", 25],
  ["r6r/p2k1pp1/4p2p/8/2pPPn2/5P2/P4P1P/3R1R1K b - - 1 21", 15],
  ["6k1/2b2pp1/1p5p/pP1B4/P7/6PP/5PK1/4r3 b - - 1 28", 22],
  ["8/4k3/1Nn1p1p1/1N1p4/P2P2p1/4P1P1/5K2/8 w - - 1 46", 30],
  ["r3k2r/ppp1qppp/5n2/8/b7/3BB3/PPP2PPP/RN2K2R b KQkq - 1 11", 38],
  ["8/8/6p1/2B1P3/K3k3/8/8/8 w - - 1 61", 11],
  ["8/5k2/p5p1/1pp5/3pP1N1/PP4P1/2P4K/8 w - - 1 40", 25],
  ["2k5/ppp2r2/8/8/6p1/1P1KB3/1P3P2/8 b - - 1 30", 17],
  ["7b/5p1k/5P2/4P1P1/7P/1P1P4/5K2/r7 b - - 0 49", 29],
  ["7r/3b1pk1/2pN2p1/1p1r1p2/p2P4/5Q2/PP1R1P1P/3R2K1 w - - 1 31", 19],
  ["1k6/pp3q2/3P1p2/4n3/4N3/1P3P2/P5KP/2R5 b - - 0 32", 25],
  ["3k1N2/p7/4P3/3p1n2/8/2R5/P3K3/8 w - - 1 35", 33],
  ["r5k1/6pp/1q6/1P2R3/2p5/p7/6PP/3R3K b - - 0 31", 15],
  ["1r4k1/1p3qpp/1P2p3/2PpP3/8/4P3/6K1/1RR5 b - - 0 33", 13],
  ["6k1/5p2/2p5/p7/3PP3/2P1N1K1/PP6/7q b - - 1 39", 23],
  ["6k1/5p2/4b3/6Kp/7P/8/8/8 b - - 1 56", 14],
  ["8/5k2/4pp2/3b3p/pBpPpP1K/4P3/8/6R1 w - - 1 54", 22],
  ["8/pk2n3/1p2qp2/3p4/1P6/P3P2P/3K4/5Q2 b - - 1 32", 28],
  ["1R6/6k1/8/5p1p/2K2P2/1p6/6PP/3b4 w - - 0 42", 35],
  ["5rk1/pp3pp1/8/5Q2/8/1B6/P5PP/4r1BK w - - 3 29", 19],
  ["8/p2k4/6p1/1PK5/5BP1/3p4/8/8 w - - 1 57", 16],
  ["k6r/pp1r4/5b2/4pP2/4P3/P2pB2P/6Q1/1R1K4 w - - 0 48", 17],
  ["3R4/7k/p3K1p1/7p/5P2/1P6/P7/8 w - - 1 47", 26],
  ["R7/8/8/8/6p1/6kp/8/6K1 w - - 0 57", 18],
  ["4r3/8/p1k5/8/1p4R1/1P1K2b1/8/8 b - - 0 50", 24],
  ["3r2k1/pp3pPp/8/3pp1R1/8/4P3/1PP5/2KR4 w - - 0 30", 31],
  ["8/8/6p1/1k1p4/2b5/7P/5QPK/8 w - - 1 42", 13],
  ["8/K2n4/2NBk3/P3P1p1/6P1/8/8/8 w - - 1 73", 10],
  ["8/3k4/6p1/2r5/1P3PK1/P7/8/8 b - - 0 38", 21],
  ["2R1N3/5p1k/6bp/p7/5p2/7P/6PK/4q3 b - - 1 41", 12],
  ["r5k1/5ppp/8/3pP2P/8/Pp1q3R/1P4P1/K1R5 b - - 1 29", 21],
  ["8/1b6/pp2Nk2/3p4/3P1B2/2P5/P5PK/8 w - - 1 43", 27],
  ["8/8/p4p2/1p1k1ppp/3P4/1P1K1PBP/P7/8 w - - 0 39", 34],
  ["8/8/3k4/8/7P/7P/P6K/8 w - - 1 60", 18],
  ["8/7q/8/4k1p1/8/1P3BP1/5P2/6K1 b - - 1 40", 15],
  ["8/b6p/6Pk/4P3/5P1P/6K1/2n5/8 b - - 0 50", 25],
  ["2r2rk1/1p3p1p/p2p1Ppb/P2Np3/4P1q1/1N2B3/1PP1nK2/3R1R2 b - - 1 27", 17],
  ["6k1/ppq3bp/2p3p1/8/1PP1QP2/3Rp1P1/P3r2P/6K1 b - - 1 30", 23],
  ["1k6/1pp5/8/1pP4P/3Q4/5rP1/P4PK1/2q5 b - - 1 31", 30],
  ["6k1/8/p5pp/1p6/1P5P/8/6P1/5b1K b - - 0 35", 31],
  ["8/1k6/p7/1p1pK3/3P1P2/8/3n4/8 b - - 0 50", 11],
  ["2r4k/2p2Q2/1p1b2pp/pN6/8/2P5/PP4PP/7K w - - 1 31", 26],
  ["6k1/8/4N3/1q6/8/4P3/5P2/4K3 b - - 1 62", 18],
  ["8/5pk1/4b1pp/8/2PK4/2rB2PP/6P1/8 b - - 1 35", 34],
  ["8/8/7n/4k3/2B4P/1P3K2/1r6/8 b - - 0 48", 20],
  ["r7/1pp3k1/3p1pB1/p1nP1Pb1/2P1P3/P1N4q/1P6/1K1Q4 b - - 0 31", 26],
  ["R7/5p2/4p3/2b1Pp2/5P2/1k4P1/6K1/8 w - - 0 68", 33],
  ["8/5p2/3p1K2/1P1P3k/6r1/8/8/8 b - - 0 43", 17],
  ["rn3B1k/pq4p1/8/b6p/K6P/2pB4/P7/R6R b - - 1 29", 15],
  ["r4r2/pp5k/3p1Qp1/2nP1b2/4pP2/2N5/PPP1B3/R3K3 w Q - 1 25", 24],
  ["8/PP3pk1/6pp/2b3P1/4K3/8/r7/8 b - - 0 57", 14],
  ["r5k1/ppp2ppp/8/3p4/3P1PP1/2P5/PB5P/4K3 b - - 0 24", 22],
  ["5Q2/p1p3rk/1p1p4/3P1p2/2b1nP2/P3P3/6PP/5RK1 w - - 1 31", 29],
  ["6k1/p3rppp/1b6/2pN4/2Q5/1P4P1/P4PKP/q7 b - - 1 25", 37],
  ["8/7b/7P/2p1k3/1P6/K1P3r1/P4nP1/8 b - - 0 64", 11],
  ["2Q5/p4ppk/1pp5/3p1P2/P2P3P/1P1b1K2/4r3/2R5 w - - 1 36", 22],
  ["6k1/6q1/4p3/1p2P3/2pPp3/2P3PQ/3b3P/7K b - - 0 43", 17],
  ["r4rk1/p1p1ppbp/1np3p1/4P3/3Q4/2N3P1/PP3P1P/R1B2RK1 w - - 1 14", 28],
  ["4nk2/pN3ppp/2p1p3/2Pr4/P7/5Q1P/5PP1/6K1 w - - 1 34", 19],
  ["1nk1r3/p4ppq/8/8/8/1KN2r2/PP4P1/2R2R2 b - - 1 33", 25],
  ["8/p4k2/3R3p/6p1/P1n5/P6P/5PP1/4K3 w - - 1 37", 32],
  ["6k1/4q1p1/4p3/3pR1p1/P1pP4/2P2Q2/KP6/8 w - - 1 45", 15],
  ["8/6P1/7K/8/1P6/2k5/8/q7 b - - 0 54", 13],
  ["8/p2r2p1/1p6/3p1kp1/3B4/1PP2P1P/P3n1K1/8 b - - 1 42", 23],
  ["6r1/5k2/p1p5/1pPp1n2/1P2rP2/P3PR2/7K/4R3 b - - 1 40", 13],
  ["6k1/ppp2p1p/6p1/8/7n/2QBrP1P/P5PK/8 w - - 1 29", 21],
  ["3B4/1p3k2/2b5/8/8/R3p3/5PP1/6K1 w - - 0 46", 28],
  ["r1b1Q3/pp4bk/1q2p2r/3p1p2/3P1P2/1P1B4/P5KP/2R2R2 b - - 1 26", 35],
  ["4R3/p4pk1/2p3p1/1p6/7K/8/PP3PP1/8 w - - 0 37", 19],
  ["8/1P6/1K6/4pp2/3k4/8/1P3P2/7q b - - 1 48", 16],
  ["8/5pkp/p5P1/8/8/2P4K/P2n2P1/8 b - - 0 46", 26],
  ["8/8/3N4/k1K5/8/8/8/1q6 b - - 1 55", 26],
  ["2b1r1k1/2pq1ppp/p2p4/3P2n1/2BB4/P7/1P3PPP/2R2K1R b - - 1 20", 18],
  ["4k3/1p1rP1pp/p1p5/8/P3R3/8/7P/2R3K1 w - - 1 37", 24],
  ["5r2/pQ1p1p1k/1r3bpp/1pp1p3/8/3P2P1/PPP2P1P/1R3RK1 w - - 1 24", 31],
  ["6k1/p4pp1/2pp3p/3p1N2/3P2PP/1P1b4/P4P1K/4r3 b - - 0 28", 13],
  ["6k1/3N4/p5pp/1p5P/8/8/PPP2P2/2K5 w - - 0 34", 36],
  ["2R5/5kp1/7p/p7/8/P7/7P/7K w - - 1 38", 21],
  ["r4r1k/pp4pp/2p5/3pP3/5P2/1BP1q3/P5K1/R4R2 b - - 1 23", 11],
  ["r1b2Q2/ppp3pk/7p/3p4/3p4/8/PPnN1PPP/R5K1 w - - 0 20", 21],
  ["6k1/5p1p/p7/1p6/3rb3/8/PPP3PP/4R1K1 b - - 1 23", 27],
  ["6k1/2pp1pp1/7p/3P4/1P3P2/4b1K1/6PP/8 b - - 0 30", 34],
  ["5k2/pp6/8/7p/3P3P/5P2/PP3P2/2K5 w - - 0 31", 18],
  ["7k/p5p1/2p5/2P5/1P5p/P4P1P/5KP1/4r3 b - - 1 35", 15],
  ["r7/pp2p1kn/2p3B1/7P/3P4/1PP5/4K3/8 b - - 1 30", 25],
  ["3r1rk1/pp4p1/3pp2p/2p1B3/2P5/P2R1P2/5P1P/6K1 b - - 1 22", 16],
  ["r2q2k1/1p5p/p2pb1p1/2pNp3/4P3/3PB2P/PPP3P1/5RK1 b - - 1 20", 23],
  ["8/2k1p3/1p1pPbK1/1r6/8/8/P7/5R2 b - - 1 41", 30],
  ["7R/8/1pk2p2/2p2rpK/3b4/8/8/1R6 b - - 1 46", 40],
  ["8/5pk1/8/6p1/4P3/5P2/5K2/3R4 w - - 0 58", 11],
  ["4Bk2/6p1/p4p1p/1p1p3P/8/8/PPP3P1/1K6 w - - 1 37", 25],
  ["8/5p2/6p1/5k2/pr6/2KP1PP1/P7/8 b - - 0 46", 18],
  ["2Q5/5kpp/5p2/1p6/p7/4P2P/PP1q2P1/5RK1 w - - 1 44", 30],
  ["6R1/3k4/8/7K/5B2/4P3/5P1p/7r w - - 0 58", 20],
  ["8/1p2k1p1/p2p1b1p/8/2B2P2/P6P/5PP1/4NK2 w - - 0 37", 25],
  ["6k1/5n2/p4Q2/1ppr4/3p4/3P4/PPP3PP/6K1 w - - 1 31", 33],
  ["5b2/5P2/8/6P1/4k3/5R2/4K3/8 w - - 1 56", 16],
  ["8/8/3k4/8/3P1PKP/4bB2/6P1/8 w - - 0 52", 14],
  ["8/6pk/3p1P1p/8/3q4/6P1/P6P/1KR5 b - - 1 40", 23],
  ["2R5/5p1k/4q1pp/4P3/Q2B4/7P/b5P1/6K1 w - - 1 32", 14],
  ["6k1/5pp1/1p5p/p7/3r3P/1P4P1/P4P2/2Q2K2 w - - 0 44", 22],
  ["5rk1/1p4pp/1p2p3/1B1pP3/6r1/8/PP3PPP/3R1RK1 w - - 1 22", 29],
  ["8/6pp/4pk2/1p3N2/2R5/p4K2/5PPP/8 w - - 0 44", 36]
];

// ../src/saved-draws.json
var saved_draws_default = [
  ["3r1k2/R5pp/3N4/4p3/2Q5/5qPP/P6K/8 b - - 0 40", "d8d6"],
  ["8/pp3p2/5kpp/P3pN2/1PQ2n1q/5r1P/5P1K/6R1 w - - 0 35", "f5h4"],
  ["8/8/p7/2k5/1p2K3/P7/8/8 w - - 0 45", "a3b4"],
  ["2r3k1/1b4r1/1q2p1Q1/pPnpP3/P2P4/4P3/5RP1/2R3K1 w - - 0 30", "d4c5"],
  ["6r1/p4p1k/1p2p1p1/1P1n2Pp/3QN1q1/4P3/PB3P1P/5K2 w - - 0 29", "d4d5"],
  ["8/4p3/r5k1/P7/3P1P1K/8/6p1/R7 b - - 0 44", "a6a5"],
  ["8/8/7k/6p1/7P/5PK1/8/8 b - - 0 54", "g5h4"],
  ["2b5/4B3/8/4Kp2/6kP/6P1/8/8 b - - 0 48", "g4g3"],
  ["7k/6R1/7p/4rp1K/7P/8/8/8 w - - 0 47", "h5h6"],
  ["7R/8/8/4Pk2/7p/4r3/6PK/8 b - - 0 61", "e3e5"],
  ["8/8/8/p7/P7/5pk1/5N1p/4K3 b - - 0 64", "h2h1q"],
  ["8/7P/1k6/8/2K2P2/p7/1b6/8 w - - 0 53", "h7h8q"],
  ["8/p6K/6Q1/2p5/7P/3q4/PPk3P1/8 b - - 0 45", "d3g6"],
  ["8/4k3/4P1p1/5bK1/2B5/8/7P/8 b - - 0 52", "f5e6"],
  ["3r4/1p3pk1/p1b2p1p/7Q/4p3/P1q1P3/5PPP/3R2K1 w - - 0 27", "d1d8"],
  ["8/8/8/8/6p1/6kp/6P1/7K w - - 0 70", "g2h3"],
  ["8/3R2KP/p7/P7/1P6/8/3pk3/7r b - - 0 53", "d2d1q"],
  ["8/5p2/4pB1K/8/8/8/p4P2/1k6 b - - 0 51", "a2a1q"],
  ["8/6bp/4k1P1/4P2K/8/6B1/8/8 b - - 0 58", "g7e5"],
  ["8/8/1r6/8/6R1/k7/2K3p1/8 w - - 0 60", "g4g2"],
  ["8/7p/8/1Pk1p3/2r5/4Kp2/5R1P/8 w - - 0 55", "e3f3"],
  ["4R3/8/4r3/4kp2/6p1/6P1/6K1/8 w - - 0 92", "e8e6"],
  ["8/8/8/p7/1r6/2k5/1R6/1K6 w - - 0 49", "b2b4"],
  ["5R2/3bP3/6pk/5r1p/5P1P/8/4K3/8 w - - 0 53", "e7e8q"],
  ["8/P4p1k/6p1/7p/P3P3/2Q2P1P/3p2PK/4q3 b - - 0 36", "d2d1q"],
  ["8/8/8/8/4kqQP/7K/8/8 b - - 0 62", "f4g4"],
  ["5R2/8/P1k5/3p4/5K2/r3P3/8/8 b - - 0 54", "a3a6"],
  ["8/4k3/8/2pK1P2/1p6/2B5/8/6b1 w - - 0 46", "c3b4"],
  ["8/6p1/8/5P2/6K1/1R5p/5k1r/8 w - - 0 65", "b3h3"],
  ["6Q1/p7/1p2p3/4q2k/3N3p/3K4/8/8 w - - 0 73", "d4e6"],
  ["8/1p1N3p/p4p2/1bb4p/3k1P2/1P4P1/P5KP/4R3 b - - 0 40", "b5d7"],
  ["4R3/3k1P2/2p3K1/8/5r2/6p1/8/8 w - - 0 62", "f7f8q"],
  ["8/2k2N2/1R2p3/3pK3/8/2r3P1/PR6/5r2 b - - 0 42", "f1f7"],
  ["5k2/R7/3R4/3p2P1/p7/4r3/2r5/K7 w - - 0 44", "d6d5"],
  ["8/3k4/8/8/5K2/5PR1/8/6r1 b - - 0 49", "g1g3"],
  ["r4k2/p7/2R2nQ1/8/2BP1P1K/2P2q2/P6P/8 b - - 0 30", "f3c6"],
  ["r4rk1/1pp4p/p5p1/b2nPR2/3P4/P1P4P/2QBqP1K/6R1 w - - 0 25", "f5f8"],
  ["8/8/8/6p1/3KBkP1/2n2P2/8/8 b - - 0 39", "c3e4"],
  ["8/3k2BP/6K1/8/2n5/p7/1p6/8 w - - 0 57", "h7h8q"],
  ["8/4KP2/8/k3P3/4B3/8/1p5p/8 b - - 0 57", "b2b1q"],
  ["8/8/8/2kq2Qp/7P/8/6P1/7K b - - 0 81", "d5g5"],
  ["8/p2b4/3PN3/2P3p1/8/2k3K1/P7/8 b - - 0 38", "d7e6"],
  ["1k6/1bp5/1p6/1Np4p/5P2/8/Q5RK/4q3 b - - 0 43", "b7g2"],
  ["7R/8/8/8/2r4p/6Pk/3K3P/8 b - - 0 53", "h3h2"],
  ["2r5/6kp/4Q1p1/3pP3/5P2/3q4/1b5P/5RK1 w - - 0 37", "e6c8"],
  ["8/1R6/8/8/k1K5/8/p7/8 b - - 0 52", "a2a1q"],
  ["4r3/6k1/2R1b3/6p1/6Pp/5N2/6K1/8 w - - 0 51", "f3g5"],
  ["1k6/7R/6r1/1P2r3/4N3/8/7p/5R1K b - - 0 42", "e5e4"],
  ["6R1/8/5p2/7k/5p2/6r1/5K2/8 w - - 0 56", "g8g3"],
  ["1R6/8/8/8/k1K5/8/p7/8 b - - 0 56", "a2a1q"],
  ["8/6p1/8/3BR2p/1r2n2K/5k2/8/8 w - - 0 48", "d5e4"],
  ["R1bK4/2P5/3p4/5k2/8/2P5/p7/4r3 w - - 0 50", "d8c8"],
  ["6k1/pp5p/4p1p1/1Q1p4/8/2P1rq1P/PP6/1K2R3 w - - 0 32", "e1e3"],
  ["6K1/5P2/4n3/6P1/1k6/p7/8/8 w - - 0 60", "f7f8q"],
  ["8/8/4R1p1/5p1k/7r/5PK1/8/8 w - - 0 59", "e6g6"],
  ["4R3/7P/1p6/8/8/7r/4pk2/2K5 w - - 0 68", "h7h8q"],
  ["8/6pk/3K2p1/1R6/1R6/7P/4q1P1/8 b - - 0 42", "e2g2"],
  ["8/r3k1p1/p3p2p/1p1pP3/1PRN4/4K2P/P5P1/8 b - - 0 36", "b5c4"],
  ["8/R2r2p1/PP1k4/2n5/8/8/8/6K1 w - - 0 45", "a7d7"],
  ["8/6kp/q3p1r1/3p4/3P3Q/5N2/2r4P/2R4K w - - 0 42", "c1c2"],
  ["6k1/2R5/6P1/6r1/5K2/8/3r4/1R6 b - - 0 52", "g5g6"],
  ["8/8/1R4P1/3k4/4p1q1/1p2B3/5P2/5K2 w - - 0 67", "b6b3"],
  ["8/5pk1/8/2RpP1K1/2p1r3/6P1/8/8 w - - 0 47", "c5d5"],
  ["6r1/1k6/2q4p/8/5Q2/8/5PPP/r1R3K1 w - - 0 35", "c1a1"],
  ["5k2/3R1r2/5p2/6p1/7p/7P/6PK/8 w - - 0 78", "d7f7"],
  ["1r4k1/p2R2p1/2n1p1p1/4P1NP/2p4P/b1P1B2B/P3r3/K5R1 b - - 0 27", "e2e3"],
  ["7R/k2P4/P1K5/8/8/8/7p/3r4 b - - 0 52", "h2h1q"],
  ["8/4k3/3rP1p1/4R1P1/4K3/8/8/8 b - - 0 64", "d6e6"],
  ["8/1R6/8/8/p7/kr6/2K5/8 w - - 0 63", "b7b3"],
  ["8/8/2P5/8/3K1n2/8/5pk1/R7 b - - 0 57", "f2f1q"],
  ["8/8/5pk1/8/3pK1P1/4bN2/8/8 w - - 0 62", "f3d4"],
  ["5n2/5Qpk/4P2p/8/8/7P/r1r3PK/8 w - - 0 41", "f7f8"],
  ["5K2/2pkB3/8/3P4/4r3/8/8/2R5 b - - 0 45", "e4e7"],
  ["8/5P1p/4N3/3p4/7P/3KP3/1k6/q7 w - - 0 43", "f7f8q"],
  ["5r2/1pk1p3/3p4/8/Q7/P2nq3/1PP3P1/1K3R2 w - - 0 33", "f1f8"],
  ["1r6/1P6/8/5k1p/6pK/8/1R6/8 w - - 0 71", "h4h5"],
  ["8/8/N2k4/8/P7/4rBK1/8/8 b - - 0 58", "e3f3"],
  ["8/3P4/8/b7/5k2/3p4/7P/3K4 w - - 0 46", "d7d8q"],
  ["7r/7P/5K1k/8/6R1/8/8/8 b - - 0 70", "h6h7"],
  ["8/8/8/k7/8/2P3K1/6Bp/8 b - - 0 63", "h2h1q"],
  ["8/8/5PK1/8/2b5/2P5/pk6/4R3 b - - 0 58", "a2a1q"],
  ["8/8/pK6/1P6/2pk4/2N5/2b5/8 w - - 0 57", "b5a6"],
  ["8/8/8/1krp4/8/8/5K2/2R5 w - - 0 76", "c1c5"],
  ["8/3k3p/5P2/2p1K3/p6r/8/P1R5/8 w - - 0 42", "c2c5"],
  ["8/8/5p2/8/3kn3/8/2B1K3/8 w - - 0 58", "c2e4"],
  ["6k1/8/6K1/8/8/5b2/7p/4R3 b - - 0 46", "h2h1q"],
  ["8/5k2/5p2/8/3B2b1/6Kp/5P2/8 w - - 0 63", "g3g4"],
  ["3r4/P7/5p2/R7/6p1/2k2n2/5P2/5K2 w - - 0 57", "a7a8q"],
  ["r7/8/8/8/2k5/R7/KP6/8 b - - 0 67", "a8a3"],
  ["5R2/r4p2/4pKp1/4P1P1/5k2/8/8/8 w - - 0 45", "f8f7"],
  ["8/3r1p2/4k1pp/8/5K2/3R3P/6P1/8 w - - 0 46", "d3d7"],
  ["8/6pK/6Rp/5krP/8/8/8/8 w - - 0 57", "g6g7"],
  ["8/6P1/8/6R1/7p/4k2r/1p6/5K2 w - - 0 58", "g7g8q"],
  ["8/3P4/8/3K4/8/2k5/8/4r3 w - - 0 76", "d7d8q"],
  ["8/6kp/p3Q1pq/2r2p2/3P1P2/2P2KP1/Pr6/7R w - - 0 36", "h1h6"],
  ["8/6Q1/1k2N3/4n3/4K3/2p5/1q6/8 w - - 0 59", "g7e5"],
  ["8/8/8/3KpB2/1p1b1kP1/1P3P2/8/8 b - - 0 49", "f4f3"],
  ["4R3/8/4B3/2k2p2/P2p4/2bK4/6r1/8 w - - 0 55", "e6f5"],
  ["8/4b3/1p6/1P6/1NPk4/1K6/8/8 b - - 0 53", "e7b4"],
  ["8/5k2/8/6K1/1rN1R3/3n4/5P2/8 b - - 0 52", "d3f2"],
  ["6k1/2R5/3p4/7p/3R3P/4r3/r7/6K1 w - - 0 49", "d4d6"],
  ["8/6k1/6p1/P6p/3q3P/5BP1/4Q1K1/3q2b1 w - - 0 49", "e2d1"],
  ["r7/P7/k2K4/8/8/8/8/1R6 b - - 0 59", "a6a7"],
  ["8/3r4/7p/2RPk1p1/8/5KPP/8/8 b - - 0 38", "d7d5"],
  ["8/4kp2/4r3/4R1K1/8/8/8/8 w - - 0 62", "e5e6"],
  ["8/8/8/2b2B2/3k2p1/6K1/1P3p2/8 w - - 0 45", "g3f2"],
  ["8/5R2/6p1/1r2k2P/6P1/8/6K1/8 b - - 0 45", "g6h5"],
  ["6k1/R5P1/3p4/6r1/p3K3/8/8/8 w - - 0 64", "a7a4"],
  ["8/5p2/8/2p5/8/3K2kP/5N2/8 b - - 0 51", "g3f2"],
  ["8/8/6R1/4r1pp/4pk1P/8/5PK1/8 w - - 0 50", "h4g5"],
  ["2k5/2P5/8/8/5K2/5PBp/4b3/8 b - - 0 56", "c8c7"],
  ["8/5k2/p4p2/2K2P1p/PP4P1/8/8/8 b - - 0 43", "h5g4"],
  ["6k1/6pp/4pRp1/3p4/3P4/2PKQ3/p1R2P1P/1q6 b - - 0 37", "a2a1q"],
  ["7R/8/6p1/8/6kr/8/8/6K1 w - - 0 54", "h8h4"],
  ["2Q5/pp2kpp1/4pb2/8/7P/4B3/PP3PKP/1B1q4 b - - 0 31", "d1b1"],
  ["8/7p/8/7Q/4K3/4nrP1/3pk2P/8 b - - 0 51", "d2d1q"],
  ["8/R7/8/6p1/4KP2/1kr5/p7/8 w - - 0 55", "f4g5"],
  ["8/8/4N3/3rB2p/4K1k1/1P6/8/8 b - - 0 51", "d5e5"],
  ["1R6/8/7p/6P1/2n4P/8/kp6/6K1 b - - 0 52", "b2b1q"],
  ["8/5p2/7P/6k1/2p5/1pKN4/8/8 b - - 0 53", "c4d3"],
  ["4R3/8/8/4r3/4kpp1/8/5PK1/8 w - - 0 61", "e8e5"],
  ["8/6k1/4r1P1/3R3K/8/8/8/8 b - - 0 82", "e6g6"],
  ["3Q4/6kp/5pp1/ppn5/8/4B2q/1P3P2/6K1 w - - 0 37", "e3c5"],
  ["8/p1p1PQbk/1p1p2p1/7p/4q3/1P4K1/P4P1P/8 w - - 0 36", "e7e8q"],
  ["8/8/2pB4/2P1Pk2/6p1/5bKP/8/8 b - - 0 54", "g4h3"],
  ["8/8/6p1/5k2/7P/4K3/1r3p2/5R2 w - - 0 64", "f1f2"],
  ["6R1/P7/4k1p1/2p5/2PbKP2/r7/8/8 w - - 0 40", "a7a8q"],
  ["8/6p1/8/4krp1/7P/4K3/6R1/8 w - - 0 51", "g2g5"],
  ["5r2/2pk4/2p3R1/2q1p2p/2P4P/QP2p3/P3b2r/2K5 w - - 0 37", "a3c5"],
  ["8/p7/2p1Q3/8/4r3/5R1K/4k1P1/1q6 w - - 0 50", "e6c6"],
  ["8/8/p1b5/8/4n2R/1k1KP3/8/8 w - - 0 53", "h4e4"],
  ["8/4k3/3p4/2nB4/5R2/1P4r1/3K1p2/8 w - - 0 54", "f4f2"],
  ["8/6r1/5kP1/3R4/3Kp3/8/5P2/8 b - - 0 51", "g7g6"],
  ["1Q6/p3rkpp/5q2/8/8/8/PP3rPP/5RK1 w - - 0 35", "f1f2"],
  ["8/4k3/4r3/4R3/4K3/3P4/8/8 b - - 0 60", "e6e5"],
  ["8/8/3B4/5P2/8/pkp5/6b1/2K5 w - - 0 50", "d6a3"],
  ["r7/P7/8/8/8/4KPk1/7p/R7 b - - 0 63", "a8a7"],
  ["8/8/4p3/5k2/5r2/5R2/5K2/8 w - - 0 58", "f3f4"],
  ["5k2/5p2/R6p/7P/5KP1/p1r5/8/8 w - - 0 62", "a6h6"],
  ["2k5/P7/r7/3p4/3K4/6R1/1P6/8 b - - 0 58", "a6a7"],
  ["8/1r3R1p/2k3p1/8/8/6P1/6K1/8 w - - 0 47", "f7b7"],
  ["8/1k6/8/1p4K1/2P4P/8/8/8 b - - 0 54", "b5c4"],
  ["8/5k2/4Rp2/3K1P2/3P4/8/8/4r3 b - - 0 55", "e1e6"],
  ["3rk3/1R1R1p2/p2Q2p1/3p1q1p/P6P/6P1/2P3K1/8 b - - 0 40", "d8d7"],
  ["8/8/8/4p3/4N3/2pK1k2/4nP2/8 w - - 0 69", "e4c3"],
  ["3Q4/5P2/8/p4q2/8/7P/2k3PK/1q6 w - - 0 54", "f7f8q"],
  ["8/5k2/6p1/6Qq/5P2/6K1/5P2/8 b - - 0 58", "h5g5"],
  ["8/8/P6R/4p3/2Pb4/8/2K3kp/8 b - - 0 48", "h2h1q"],
  ["5r2/8/3k1P2/2n2K2/1R6/3B4/1pP5/8 b - - 0 57", "c5d3"],
  ["2KQ4/3R4/6k1/p4q1p/P7/7P/1p6/8 b - - 0 60", "b2b1q"],
  ["8/5R2/5p2/7P/5kP1/5r2/6K1/8 b - - 0 73", "f4g4"],
  ["8/8/8/8/5pk1/2R1r3/8/6K1 w - - 0 74", "c3e3"],
  ["8/p7/3P1k2/8/8/8/3r2pK/6R1 w - - 0 48", "g1g2"],
  ["8/7r/3R3P/4p1k1/8/3K4/5P2/8 b - - 0 68", "h7h6"],
  ["8/6R1/6p1/4P3/5PkP/8/p3r3/K7 b - - 0 45", "g4h4"],
  ["8/4k3/5p2/1r2PK2/6P1/4R3/8/8 b - - 0 56", "f6e5"],
  ["8/5p2/4k3/4r2R/8/6K1/8/8 w - - 0 52", "h5e5"],
  ["1R6/4P1k1/6p1/6P1/2p1b3/2Pn2pP/r7/6K1 w - - 0 38", "e7e8q"],
  ["8/8/4p1k1/4P3/3p1KP1/2r1N3/8/4R3 b - - 0 49", "c3e3"],
  ["7b/5p1p/2k2PpP/3pP3/3PbK2/8/5N2/8 w - - 0 57", "f2e4"],
  ["8/1k6/2p5/2K5/P2N3r/1P6/8/8 w - - 0 53", "d4c6"],
  ["8/8/3Q2pk/P1pPp2p/2P2b2/7P/1r3qP1/5R1K w - - 0 44", "f1f2"],
  ["8/8/8/2pk4/3r4/3R4/3K4/8 w - - 0 51", "d3d4"],
  ["3r4/p4B1p/5Qpk/4P3/8/3n4/1q2nPPP/3R1K2 w - - 0 34", "f6d8"],
  ["8/4k3/5NK1/6P1/8/8/1b6/8 b - - 0 48", "b2f6"],
  ["8/5p1k/4P1p1/6P1/3q2QK/5P2/8/8 b - - 0 71", "d4g4"],
  ["4R3/8/3k1p2/7p/6P1/4K3/8/7r w - - 0 56", "g4h5"],
  ["8/8/3bP3/p3kP2/4B3/8/P5Kp/8 b - - 0 53", "e5e4"],
  ["8/3B4/5K2/p7/Pk4P1/8/8/3b4 b - - 0 48", "d1a4"],
  ["8/2k5/8/1p6/1P4pP/4PpP1/5K2/8 b - h3 0 49", "g4h3"],
  ["8/R4r2/4k1p1/3n2P1/5PK1/8/8/8 w - - 0 62", "a7f7"],
  ["8/p4k1p/r7/5KP1/PR5p/8/8/8 w - - 0 55", "b4h4"],
  ["8/R5p1/6P1/2kP3r/8/2K5/8/8 b - - 0 49", "c5d5"],
  ["8/5pk1/5R1p/3KP2P/5P2/8/8/7r b - - 0 95", "h1h5"],
  ["8/4kp2/R7/5pRK/4r2P/8/7r/8 w - - 0 46", "g5f5"],
  ["8/PP6/K1k5/2P5/8/8/8/1r6 w - - 0 64", "b7b8q"],
  ["8/5p2/6Pk/5P2/6K1/8/8/8 b - - 0 58", "f7g6"],
  ["8/8/7p/6p1/8/R1N2P1P/1pr3P1/2k3K1 b - - 0 45", "c2c3"],
  ["6k1/2B3p1/5bPp/2p2p1Q/3pRP1P/6q1/1P6/7K b - - 0 35", "f5e4"],
  ["8/5RP1/k4N2/pp2p3/3nP3/3n4/5r2/6K1 w - - 0 42", "g7g8q"],
  ["8/6k1/p5p1/PNn3Np/7P/2K5/8/8 b - - 0 53", "a6b5"],
  ["8/R6p/6pk/8/5KP1/P7/1r5P/8 b - - 0 57", "b2h2"]
];

// ../src/won-core.js
var MONDAY = Date.UTC(2026, 11, 21) / 864e5;
var rowOf = (list, day) => {
  const n = Date.parse(day + "T00:00:00Z") / 864e5 - MONDAY;
  return list[(n % list.length + list.length) % list.length];
};
function wonGameOf(day) {
  const [fen, length] = rowOf(won_games_default, day);
  return { fen, length };
}
function savedDrawOf(day) {
  const [fen, played] = rowOf(saved_draws_default, day);
  return { fen, played };
}
var setup = (fen) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
var keyOf = (pos) => makeFen(pos.toSetup()).split(" ").slice(0, 4).join(" ");
function ending(pos, me, seen) {
  if (pos.isCheckmate()) return { won: pos.turn !== me, why: "checkmate" };
  if (pos.isStalemate()) return { won: false, why: "stalemate" };
  if (pos.isInsufficientMaterial()) return { won: false, why: "material" };
  if (seen.get(keyOf(pos)) >= 3) return { won: false, why: "repetition" };
  if (pos.halfmoves >= 100) return { won: false, why: "fifty" };
  return null;
}
function wonIn(day, moves) {
  try {
    const pos = setup(wonGameOf(day).fen), me = pos.turn, seen = /* @__PURE__ */ new Map([[keyOf(pos), 1]]);
    for (const [i, u] of moves.entries()) {
      const m = normalizeMove(pos, parseUci(u));
      if (!pos.isLegal(m)) return 0;
      pos.play(m);
      seen.set(keyOf(pos), (seen.get(keyOf(pos)) || 0) + 1);
      const end = ending(pos, me, seen);
      if (end) return end.won && i === moves.length - 1 ? (moves.length + 1) / 2 : 0;
    }
  } catch (e) {
  }
  return 0;
}
var HOLD = 12;
var longEnough = (pos, held) => held >= HOLD && pos.halfmoves >= 10;
function savedIn(day, moves) {
  try {
    const pos = setup(savedDrawOf(day).fen), me = pos.turn, seen = /* @__PURE__ */ new Map([[keyOf(pos), 1]]), n = Math.ceil(moves.length / 2);
    for (const [i, u] of moves.entries()) {
      const m = normalizeMove(pos, parseUci(u));
      if (!pos.isLegal(m)) return 0;
      pos.play(m);
      seen.set(keyOf(pos), (seen.get(keyOf(pos)) || 0) + 1);
      const end = ending(pos, me, seen);
      if (end) return (end.won || end.why !== "checkmate") && i === moves.length - 1 ? n : 0;
    }
    return moves.length % 2 && longEnough(pos, n) ? n : 0;
  } catch (e) {
  }
  return 0;
}

// ../src/endgame-ladder-core.js
var STEPS = [
  {
    id: "race",
    name: "The pawn race",
    fen: "8/8/8/5k2/P7/8/8/7K w - - 0 1",
    goal: "mate",
    task: "Black\u2019s king is running after your pawn. Make a queen and give checkmate.",
    hints: ["Your king is too far away to help. Can the pawn make it alone?", "Push the pawn on every move. Later your king has to walk over and help the queen."],
    learn: "q-mate"
  },
  {
    id: "two-pawns",
    name: "Two pawns together",
    fen: "8/8/8/3k4/3P4/2P5/8/7K w - - 0 1",
    goal: "queen",
    task: "Your two pawns look after each other. Turn one into a queen.",
    hints: ["Leave the pawns alone for now. If Black takes the back one, the front one runs away.", "Walk your king all the way up to the pawns. Push only when it stands next to them."]
  },
  {
    id: "right-bishop",
    name: "The right bishop",
    fen: "8/8/8/k7/P7/7B/5K2/8 w - - 0 1",
    goal: "queen",
    task: "Black\u2019s king wants your last pawn. Save it, and turn it into a queen.",
    hints: ["Protect the pawn with your bishop, right now.", "The bishop guards the pawn from d7. Don\u2019t hurry the pawn: bring your king over first."],
    learn: "wrong-bishop"
  },
  {
    id: "king-first",
    name: "King first",
    fen: "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1",
    goal: "queen",
    task: "One pawn, and Black\u2019s king stands in its way. Make a queen.",
    hints: ["Don\u2019t push the pawn yet. Your king has to walk in front of it.", "Face the black king with one square between you, when it is Black\u2019s move. Then it has to step aside."],
    learn: "kp-win"
  },
  {
    id: "stuck-pawns",
    name: "The stuck pawns",
    fen: "8/8/7k/2p5/2P5/8/6K1/8 w - - 0 1",
    goal: "queen",
    task: "The pawns block each other, so the kings decide. Win Black\u2019s pawn and make a queen.",
    hints: ["It\u2019s a race to the pawn on c5. Not one step may be wasted.", "Walk over f3, e4 and d5. When the pawn is gone, put your king in front of your own pawn."],
    learn: "kp-win"
  },
  {
    id: "edge-pawn",
    name: "Queen against the edge pawn",
    fen: "8/8/8/3K4/8/8/pk6/6Q1 w - - 0 1",
    goal: "mate",
    task: "Black is one step from a queen. Win anyway, with checkmate.",
    hints: ["Bring your king close, even if Black gets a queen.", "King to c4 first. Then check Black\u2019s king onto b1 and step to b3. The new queen can\u2019t stop the checkmate."],
    learn: "q-pawn"
  },
  {
    id: "lose-a-move",
    name: "Lose a move",
    fen: "2k5/8/p1P5/P2K4/8/8/8/8 w - - 0 1",
    goal: "queen",
    task: "If it were Black\u2019s move, you would win right away. But it is yours. Make a queen.",
    hints: ["Reach this same position again, but with Black to move.", "Walk in a triangle: d5, c4, d4 and back to d5. Black can\u2019t copy that."]
  },
  {
    id: "rook-knight",
    name: "Rook against knight",
    fen: "5k2/8/8/1n2K3/8/8/3R4/8 w - - 0 1",
    goal: "bare",
    task: "The knight has lost touch with its king. Catch it.",
    hints: ["Keep the knight and its king apart.", "Start with the rook on d7 or c2: it takes squares away from the knight. A knight on the edge has almost none left."]
  },
  {
    id: "cut-off",
    name: "Cut the king off",
    fen: "4r3/8/1k6/8/4P3/4K3/8/3R4 w - - 0 1",
    goal: "bare",
    task: "You are one pawn up in a rook endgame. Bring it home, until Black has only the king left.",
    hints: ["Black\u2019s king must not get in front of your pawn. Your rook holds it back on the other side of a file.", "Walk your king up on the free side of the pawn, over f4 and g5. There it helps the pawn and gets away from the checks."],
    learn: "lucena"
  },
  {
    id: "queen-rook",
    name: "Queen against rook",
    fen: "3k4/2r5/8/4K3/8/8/8/Q7 w - - 0 1",
    goal: "bare",
    task: "The hardest one. Win the rook, or give checkmate.",
    hints: ["Look for a check that also attacks the rook. Far from its king, the rook is soon lost.", "Bring your king close, until any move makes things worse for Black. Then the rook has to leave its king, and a check wins it."]
  }
];
var stepById = (id) => STEPS.find((s) => s.id === id);
function reached(pos, me, goal) {
  if (goal === "mate" || pos.turn !== me) return false;
  const b = pos.board, other2 = opposite(me), left = b[other2].size(), pawns = b.pieces(other2, "pawn").size();
  const queen = b.pieces(me, "queen").nonEmpty();
  return goal === "queen" ? queen && left === 1 + pawns : left === 1 && (queen || b.pieces(me, "rook").nonEmpty());
}
function climbed(id, moves) {
  try {
    const step = stepById(id), pos = setup(step.fen), me = pos.turn, seen = /* @__PURE__ */ new Map([[keyOf(pos), 1]]);
    for (const [i, u] of moves.entries()) {
      const m = normalizeMove(pos, parseUci(u));
      if (!pos.isLegal(m)) return 0;
      pos.play(m);
      seen.set(keyOf(pos), (seen.get(keyOf(pos)) || 0) + 1);
      const end = ending(pos, me, seen);
      if (end || reached(pos, me, step.goal)) return (!end || end.won) && i === moves.length - 1 ? Math.ceil(moves.length / 2) : 0;
    }
  } catch (e) {
  }
  return 0;
}

// ../src/daily.js
function addDays(key, n) {
  const d = /* @__PURE__ */ new Date(key + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
var isDay = (key) => {
  const t = /^20\d\d-\d\d-\d\d$/.test(key || "") ? Date.parse(key + "T00:00:00Z") : NaN;
  return !isNaN(t) && new Date(t).toISOString().slice(0, 10) === key;
};
var hasBegun = (key) => isDay(key) && key <= new Date(Date.now() + 14 * 36e5).toISOString().slice(0, 10);

// ../src/school-core.js
var T = "Tactics";
var O = "Openings";
var E = "Endgames";
var topic = (key, name, kind, lessons) => ({ key, name, kind, lessons });
var COURSE = [
  {
    name: "Beginner",
    about: "How every piece moves, simple checkmates and a safe start.",
    from: 0,
    bot: "rio",
    test: [["hangingPiece", 600, "free-pieces"], ["mateIn1", 500, "mate-in-one"], ["hangingPiece", 700, "free-pieces"], ["mateIn1", 700, "mate-in-one"], ["backRankMate", 700, "see-the-danger"]],
    topics: [
      topic("pieces", "How the pieces move", null, ["board-king", "rook", "bishop", "queen", "knight", "pawn"]),
      topic("free-pieces", "Free pieces", T, ["hanging"]),
      topic("mate-in-one", "Checkmate in one", T, ["mate-stalemate", "ladder"]),
      topic("see-the-danger", "See the danger", T, ["check"]),
      topic("take-the-middle", "Take the middle", O, ["opening-center", "opening-develop"]),
      topic("a-safe-king", "A safe king", O, ["castling", "opening-castle"]),
      topic("king-and-pawn", "King and pawn", E, ["promotion", "en-passant"])
    ]
  },
  {
    name: "Improver",
    about: "Win pieces with simple tricks, and stop the traps other players set.",
    from: 800,
    bot: "sam",
    test: [["fork", 1e3, "forks"], ["pin", 1e3, "pins-and-skewers"], ["backRankMate", 1100, "quick-mates"], ["discoveredAttack", 1100, "hidden-attacks"], ["mateIn2", 1200, "quick-mates"]],
    topics: [
      topic("forks", "Forks", T, ["fork"]),
      topic("pins-and-skewers", "Pins and skewers", T, ["pin", "skewer"]),
      topic("stop-the-early-traps", "Stop the early traps", O, ["scholars", "f7"]),
      topic("quick-mates", "Quick mates", T, ["back-rank"]),
      topic("hidden-attacks", "Hidden attacks", T, ["discovered", "double-check"]),
      topic("whose-move-is-it", "Whose move is it?", E, ["zugzwang"])
    ]
  },
  {
    name: "Advanced",
    about: "Sacrifices, surprise moves and the endgames that decide close games.",
    from: 1300,
    bot: "fio",
    test: [["deflection", 1400, "pull-a-defender-away"], ["mateIn2", 1500, "famous-mates"], ["discoveredAttack", 1500, "surprise-moves"], ["fork", 1600, "surprise-moves"], ["mateIn2", 1700, "famous-mates"]],
    topics: [
      topic("pull-a-defender-away", "Pull a defender away", T, ["deflection", "remove-defender"]),
      topic("surprise-moves", "Surprise moves", T, ["zwischenzug", "overload"]),
      topic("famous-mates", "Famous mates", T, ["smothered", "boden", "greco"]),
      topic("opening-traps", "Opening traps", O, ["legal", "blackburne"]),
      topic("rook-endgames", "Rook endgames", E, []),
      topic("pawn-breakthroughs", "Pawn breakthroughs", E, [])
    ]
  }
];
var LANDS = COURSE.length;
var PER_TOPIC = 5;
var TEST_SIZE = 5;
var TEST_NEED = 4;
var WARM_UP = 3;
var KEEP_DAYS2 = 60;
var placeOf = (key) => {
  for (let c = 0; c < LANDS; c++) {
    const t = COURSE[c].topics.findIndex((x) => x.key === key);
    if (t >= 0) return [c, t];
  }
  return null;
};
var placeOfLesson = (id) => {
  for (let c = 0; c < LANDS; c++) {
    const t = COURSE[c].topics.findIndex((x) => x.lessons.includes(id));
    if (t >= 0) return [c, t];
  }
  return null;
};
var topicOfExercise = (id) => {
  const m = /^([a-z-]+)-([1-5])$/.exec(id || ""), p = m && placeOf(m[1]);
  return p && COURSE[p[0]].topics[p[1]].kind ? { key: m[1], n: +m[2] - 1 } : null;
};
function topicLock(who, c, t) {
  if (who.guest) return c === 0 && t < 2 ? null : "signup";
  return who.pro || c === 0 || c === 1 && t < 3 ? null : "pro";
}
var testLock = (who) => who.guest ? "signup" : null;
var newState = (land = 0, lvl = null) => ({ open: land, cur: land, placed: land, lvl, hw: {}, test: {}, miss: [], days: {}, warm: null });
var landFor = (lvl) => COURSE.filter((k) => (lvl || 0) >= k.from).length - 1;
var int = (v, lo, hi, or) => Number.isInteger(v) && v >= lo && v <= hi ? v : or;
var DAY5 = /^\d{4}-\d{2}-\d{2}$/;
function cleanState(x) {
  if (!x || typeof x !== "object") return null;
  const land = int(x.open, 0, LANDS - 1, 0), S = newState(land, int(x.lvl, 100, 3e3, null)), obj = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : {};
  S.cur = int(x.cur, 0, land, land);
  S.placed = int(x.placed, 0, land, land);
  for (const c of COURSE) for (const t of c.topics) {
    const m = obj(x.hw)[t.key];
    if (t.kind && Array.isArray(m)) S.hw[t.key] = Array.from({ length: PER_TOPIC }, (_, i) => int(m[i], 0, 1, null));
  }
  S.miss = (Array.isArray(x.miss) ? x.miss : []).filter((id) => typeof id === "string" && topicOfExercise(id)).slice(0, 90);
  for (const d of Object.keys(obj(x.days)).filter((d2) => DAY5.test(d2)).sort().slice(-KEEP_DAYS2)) {
    const m = x.days[d];
    if (Array.isArray(m)) S.days[d] = [int(m[0], 0, 999, 0), int(m[1], 0, 999, 0)];
  }
  const w = obj(x.warm);
  if (DAY5.test(w.day) && int(w.n, 1, WARM_UP, 0)) S.warm = { day: w.day, n: w.n, right: int(w.right, 0, w.n, 0), marks: (Array.isArray(w.marks) ? w.marks : []).slice(0, w.n).map((m) => m === 1 ? 1 : 0) };
  return S;
}
function mark(S, today, ok) {
  const d = S.days[today] || (S.days[today] = [0, 0]);
  d[ok ? 0 : 1]++;
  for (const old of Object.keys(S.days).sort().slice(0, -KEEP_DAYS2)) delete S.days[old];
}
function applyEvent(S, ev, who, today) {
  const ok = ev.ok ? 1 : 0;
  if (typeof ev.key === "string" && ev.key) {
    if (S.key === ev.key) return null;
    S.key = ev.key.slice(0, 20);
  }
  if (ev.kind === "go") {
    if (int(ev.land, 0, S.open, null) === null) return "That land is not open yet.";
    S.cur = ev.land;
  } else if (ev.kind === "lower") {
    if (!S.cur) return "This is the first land.";
    S.cur--;
    S.placed = Math.min(S.placed, S.cur);
  } else if (ev.kind === "mark") {
    const x = topicOfExercise(ev.id);
    if (!x) return "Unknown exercise.";
    const [c, t] = placeOf(x.key);
    if (c > S.open) return "That land is not open yet.";
    if (topicLock(who, c, t)) return "That topic is not open.";
    (S.hw[x.key] || (S.hw[x.key] = Array(PER_TOPIC).fill(null)))[x.n] = ok;
    S.miss = S.miss.filter((id) => id !== ev.id);
    if (!ok) S.miss.push(ev.id);
    mark(S, today, ok);
  } else if (ev.kind === "warm") {
    if (!S.warm || S.warm.day !== today || S.warm.n >= WARM_UP) S.warm = { day: today, n: 0, right: 0, marks: [] };
    S.warm.n++;
    S.warm.right += ok;
    if (S.warm.marks) S.warm.marks.push(ok);
    if (ok && ev.id) S.miss = S.miss.filter((id) => id !== ev.id);
    mark(S, today, ok);
  } else if (ev.kind === "test") {
    if (testLock(who)) return "Log in to take the test.";
    if (int(ev.land, 0, LANDS - 1, null) === null || !Array.isArray(ev.marks) || ev.marks.length !== TEST_SIZE) return "Unknown test.";
    const score = ev.marks.filter((x) => x === 1).length, before = S.test[ev.land] || { score: 0, pass: 0, tries: 0 };
    S.test[ev.land] = { score: Math.max(score, before.score), pass: before.pass || score >= TEST_NEED ? 1 : 0, tries: before.tries + 1 };
    if (score >= TEST_NEED) S.open = Math.max(S.open, Math.min(LANDS - 1, ev.land + 1));
  } else return "Unknown step.";
  return null;
}

// ../src/guess-core.js
var GUESS = { opera: 7, kinghunt: 7, rubinstein: 7, marshall: 6, carlsen: 7, capablanca: 7, fischer: 7, anand: 7, short: 7, kasparov: 7 };
var FULL = 3;
var maxPoints = (id) => GUESS[id] * FULL;
var cleanBest = (b) => Object.fromEntries(Object.entries(b && typeof b === "object" ? b : {}).filter(([id, n]) => Object.hasOwn(GUESS, id) && Number.isInteger(n) && n >= 0 && n <= maxPoints(id)));

// ../src/quests-core.js
var DAY6 = 864e5;
var dayOf = (t, tz) => Math.floor((Number(t) - tz * 6e4) / DAY6);
var MOVES2 = [
  { id: "castle-long", icon: "\u{1F3F0}", title: "Castle on the queen\u2019s side", how: "Move the king two squares towards the rook that is further away." },
  { id: "promote", icon: "\u{1F451}", title: "Turn a pawn into a new piece", how: "Walk a pawn all the way to the other end." },
  { id: "knight-check", icon: "\u{1F434}", title: "Give check with a knight", how: "Jump to a square from where the knight attacks the king." },
  { id: "king-takes", icon: "\u{1F934}", title: "Take a piece with your king", how: "The king may take anything next to it that isn\u2019t protected." },
  { id: "three-checks", icon: "\u26A1", title: "Give check three times in one game", how: "Any three checks will do." },
  { id: "take-queen", icon: "\u{1F3A3}", title: "Catch a queen", how: "Take the other queen with any piece. A swap counts." },
  { id: "rook-seventh", icon: "\u{1F680}", title: "Send a rook to the seventh row", how: "That is the row where the other side\u2019s pawns start." },
  { id: "pawn-check", icon: "\u{1F41C}", title: "Give check with a pawn", how: "A pawn attacks one step forward to the left and right." },
  { id: "king-middle", icon: "\u{1F6B6}", title: "Walk your king to the middle", how: "To d4, d5, e4 or e5. It\u2019s safest when the queens are gone." }
];
var WINS = [
  { id: "mate-queen", icon: "\u{1F478}", title: "Checkmate with a queen", how: "The queen gives the last check." },
  { id: "mate-rook", icon: "\u{1F5FC}", title: "Checkmate with a rook", how: "The rook gives the last check. Look along the back row." },
  { id: "win-castled", icon: "\u{1F6D6}", title: "Castle, then win", how: "Either side is fine." },
  { id: "win-short", icon: "\u23E9", title: "Win in 30 moves or fewer", how: "Bring all your pieces out quickly." },
  { id: "win-knight", icon: "\u{1F3A0}", title: "Win with a knight still on the board", how: "Keep at least one of your knights to the end." },
  { id: "win-black", icon: "\u26AB", title: "Win with the black pieces", how: "Choose Black next to \u201CPlay as\u201D." },
  { id: "win-rooks", icon: "\u{1F9F1}", title: "Win with both rooks still standing", how: "Don\u2019t swap or lose a rook." },
  { id: "win-queen", icon: "\u{1F483}", title: "Win and keep your queen", how: "Your queen is still there at the end." }
];
var PLACES = [
  { id: "legend", icon: "\u{1F3A9}", title: "Play a game against a legend", how: "Tal, Capablanca or Morphy. Win or lose, it counts.", go: "/legends" },
  { id: "daily", icon: "\u{1F4C5}", title: "Solve the daily puzzle", how: "Everybody gets the same one.", go: "/puzzles?mode=daily" },
  { id: "story", icon: "\u26F5", title: "Play a pirate boss in story mode", how: "Win or lose, it counts.", go: "/story" },
  { id: "chess960", icon: "\u{1F500}", title: "Finish a game of Chess960", how: "The back row is shuffled. Pick it next to \u201CVariant\u201D.", go: "/board?variant=chess960" },
  { id: "find-elo", icon: "\u{1FA9E}", title: "Play Echo, the bot that adapts to you", how: "One game is enough.", go: "/find-my-elo" },
  { id: "variant", icon: "\u{1F4A5}", title: "Finish a game with strange rules", how: "Atomic, Crazyhouse, Antichess\u2026 Pick one next to \u201CVariant\u201D.", go: "/board?variant=atomic" },
  { id: "ladder", icon: "\u{1FA9C}", title: "Play a game on the bot ladder", how: "Win or lose, it counts.", go: "/ladder" }
];
var questsFor = (day) => [MOVES2, WINS, PLACES].map((list) => ({ go: "/board", ...list[day % list.length] }));
var ALL_DONE = 7;
var STICKERS = [
  "Party pawn",
  "Diver pawn",
  "Wizard pawn",
  "Cowboy knight",
  "Unicorn knight",
  "Sleepy knight",
  "Chef bishop",
  "Sailor bishop",
  "Ninja bishop",
  "Cool rook",
  "Holiday rook",
  "Snowy rook",
  "Pop star queen",
  "Ice cream queen",
  "Bee queen",
  "Pirate king",
  "Surfer king",
  "Space king"
];
function nextStickers(copies) {
  const have = STICKERS.map((_, i) => copies[i] || 0), few = Math.min(...have);
  return have.map((n, i) => n === few ? i : -1).filter((i) => i >= 0);
}

// ../src/quests-server.js
var DAY7 = 864e5;
var LOOK_BACK = 6;
var GAMES_AT_ONCE = 12;
var MIDDLE = /* @__PURE__ */ new Set([27, 28, 35, 36]);
var ready4 = false;
async function ensureQuests(env) {
  if (ready4) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS quest_days (user_id INTEGER NOT NULL, day INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL DEFAULT 0, sticker INTEGER, t INTEGER NOT NULL, PRIMARY KEY (user_id, day))").run();
  ready4 = true;
}
function questsIn(g) {
  const did = /* @__PURE__ */ new Set(), me = g.player_color, won = g.result === "win";
  if (g.legend) did.add("legend");
  if (g.story != null) did.add("story");
  if (g.ladder != null) did.add("ladder");
  if (g.find) did.add("find-elo");
  if (g.variant === "chess960") did.add("chess960");
  else if (g.variant !== "standard") did.add("variant");
  if (g.variant !== "standard" && g.variant !== "chess960") return did;
  if (!/^[nbrqk]{8}\/p{8}\/8\/8\/8\/8\/P{8}\/[NBRQK]{8} w /.test(g.start_fen)) return did;
  const start = parseFen(g.start_fen).chain((s) => Chess.fromSetup(s));
  if (start.isErr) return did;
  const pos = start.value, moves = String(g.moves || "").split(" ").filter(Boolean);
  let checks = 0, mine = 0, castled = false, checkers = [];
  for (const u of moves) {
    const raw = parseUci(u), m = raw && normalizeMove(pos, raw);
    if (!m || !pos.isLegal(m)) return did;
    const turn = pos.turn, piece = pos.board.get(m.from), side = castlingSide(pos, m), taken = side ? null : pos.board.get(m.to);
    pos.play(m);
    checkers = [...pos.ctx().checkers];
    if (turn !== me) continue;
    mine++;
    if (side) castled = true;
    if (side === "a") did.add("castle-long");
    if (m.promotion) did.add("promote");
    if (checkers.length && ++checks === 3) did.add("three-checks");
    if (piece.role === "knight" && checkers.includes(m.to)) did.add("knight-check");
    if (piece.role === "pawn" && !m.promotion && checkers.includes(m.to)) did.add("pawn-check");
    if (piece.role === "king" && taken) did.add("king-takes");
    if (piece.role === "king" && !side && MIDDLE.has(m.to)) did.add("king-middle");
    if (taken && taken.role === "queen") did.add("take-queen");
    if (piece.role === "rook" && m.to >> 3 === (me === "white" ? 6 : 1)) did.add("rook-seventh");
  }
  if (!won) return did;
  const left = (role) => pos.board.pieces(me, role).size();
  if (pos.turn !== me && pos.isCheckmate()) for (const s of checkers) did.add("mate-" + pos.board.getRole(s));
  if (castled) did.add("win-castled");
  if (mine && mine <= 30) did.add("win-short");
  if (left("knight")) did.add("win-knight");
  if (me === "black") did.add("win-black");
  if (left("rook") >= 2) did.add("win-rooks");
  if (left("queen")) did.add("win-queen");
  return did;
}
var daysOf = async (env, userId) => (await env.DB.prepare("SELECT day, done, seen, sticker FROM quest_days WHERE user_id = ? ORDER BY day").bind(userId).all()).results;
async function lookAtNewGames(env, userId, tz) {
  const t = Date.now(), today = dayOf(t, tz), rows = await daysOf(env, userId);
  const from = rows.length ? Math.min(today, Math.max(rows[0].day, today - LOOK_BACK)) : today;
  const seen = rows.reduce((n, r) => Math.max(n, r.seen), 0), before = new Map(rows.map((r) => [r.day, r.done]));
  const field3 = (k) => `CASE WHEN json_valid(extra) THEN json_extract(extra, '$.${k}') END`;
  const key = (d) => new Date(d * DAY7).toISOString().slice(0, 10);
  const [games2, puzzles2] = await Promise.all([
    env.DB.prepare(`SELECT id, variant, start_fen, moves, player_color, result, created_at, ${field3("legend")} AS legend, ${field3("story")} AS story, ${field3("ladder")} AS ladder, ${field3("find")} AS find, ${field3("visitor")} AS visitor, ${field3("fix")} AS fix, ${field3("past")} AS past
      FROM games WHERE user_id = ? AND created_at >= ? AND id > ? ORDER BY id LIMIT ?`).bind(userId, from * DAY7 + tz * 6e4, seen, GAMES_AT_ONCE).all(),
    env.DB.prepare("SELECT day FROM daily_puzzle WHERE user_id = ? AND day >= ? AND day <= ?").bind(userId, key(from), key(today)).all().catch((e) => {
      if (/no such table/i.test(e && e.message)) return { results: [] };
      throw e;
    })
  ]);
  const found = /* @__PURE__ */ new Map(), last = /* @__PURE__ */ new Map();
  const add = (day, did) => questsFor(day).forEach((q, i) => {
    if (did.has(q.id)) found.set(day, (found.get(day) || 0) | 1 << i);
  });
  for (const g of games2.results) {
    const day = Math.min(today, dayOf(g.created_at, tz));
    last.set(day, g.id);
    if (!g.visitor && !g.fix && !g.past) add(day, questsIn(g));
  }
  for (const p of puzzles2.results) add(Date.parse(p.day) / DAY7, /* @__PURE__ */ new Set(["daily"]));
  const save = [], fresh = [];
  for (let day = from; day <= today; day++) {
    const had = before.get(day) || 0, now2 = had | (found.get(day) || 0);
    if (day === today) questsFor(day).forEach((q, i) => {
      if ((now2 & ~had) >> i & 1) fresh.push(q.id);
    });
    if (now2 === had && !last.has(day) && !(day === today && !before.has(day))) continue;
    save.push(env.DB.prepare(`INSERT INTO quest_days (user_id, day, done, seen, t) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (user_id, day) DO UPDATE SET done = done | excluded.done, seen = MAX(seen, excluded.seen), t = excluded.t`).bind(userId, day, now2, last.get(day) || 0, t));
  }
  if (save.length) await env.DB.batch(save);
  return { today, rows: save.length ? await daysOf(env, userId) : rows, fresh };
}
var copiesIn = (rows) => {
  const n = STICKERS.map(() => 0);
  for (const r of rows) if (r.sticker != null && n[r.sticker] != null) n[r.sticker]++;
  return n;
};
function view({ today, rows, fresh }) {
  const now2 = rows.find((r) => r.day === today);
  return { today, done: now2 ? now2.done : 0, sticker: now2 ? now2.sticker : null, chests: rows.filter((r) => r.done === ALL_DONE && r.sticker == null).map((r) => r.day), stickers: copiesIn(rows), fresh };
}
var zone = (v) => {
  const tz = parseInt(v, 10);
  return tz >= -840 && tz <= 840 ? tz : 0;
};
async function questsData(env, userId, tz) {
  await ensureQuests(env);
  return view(await lookAtNewGames(env, userId, zone(tz)));
}
async function openChest(env, userId, day) {
  await ensureQuests(env);
  for (let i = 0; i < 4; i++) {
    const rows = await daysOf(env, userId), row2 = rows.find((r2) => r2.day === day);
    if (!row2 || row2.done !== ALL_DONE || row2.sticker != null) return null;
    const copies = copiesIn(rows), from = nextStickers(copies), sticker = from[crypto.getRandomValues(new Uint32Array(1))[0] % from.length];
    const r = await env.DB.prepare("UPDATE quest_days SET sticker = ?1, t = ?2 WHERE user_id = ?3 AND day = ?4 AND sticker IS NULL AND (SELECT COUNT(*) FROM quest_days WHERE user_id = ?3 AND sticker IS NOT NULL) = ?5").bind(sticker, Date.now(), userId, day, rows.filter((x) => x.sticker != null).length).run();
    if (r.meta.changes) return { sticker, copies: copies[sticker] + 1 };
  }
  return null;
}

// ../src/passport-core.js
var STAMPS = [
  // ---------------- as White
  {
    id: "italian",
    name: "Italian Game",
    side: "white",
    place: "Rome",
    opening: "italian",
    line: "e4 e5 Nf3 Nc6 Bc4",
    why: "Italian masters who played in Rome studied this opening more than 400 years ago."
  },
  {
    id: "ruy",
    name: "Ruy Lopez",
    side: "white",
    place: "Zafra",
    opening: "ruy",
    line: "e4 e5 Nf3 Nc6 Bb5",
    why: "Named after Ruy L\xF3pez, a priest from Zafra in Spain who wrote about it in 1561."
  },
  {
    id: "scotch",
    name: "Scotch Game",
    side: "white",
    place: "Edinburgh",
    opening: "scotch",
    line: "e4 e5 Nf3 Nc6 d4",
    why: "Edinburgh played it against London in a match by post that began in 1824."
  },
  {
    id: "vienna",
    name: "Vienna Game",
    side: "white",
    place: "Vienna",
    line: "e4 e5 Nc3",
    why: "Players in Vienna, above all Carl Hamppe, worked it out in the 1800s."
  },
  {
    id: "kingsgambit",
    name: "King's Gambit",
    side: "white",
    place: "Mar del Plata",
    line: "e4 e5 f4",
    why: "In this Argentine seaside town Boris Spassky beat the young Bobby Fischer with it in 1960."
  },
  {
    id: "danish",
    name: "Danish Gambit",
    side: "white",
    place: "Denmark",
    line: "e4 e5 d4 exd4 c3",
    why: "The Danish player Martin Severin From made it known in 1867."
  },
  {
    id: "qg",
    name: "Queen's Gambit",
    side: "white",
    place: "G\xF6ttingen",
    opening: "qg",
    line: "d4 d5 c4",
    also: ["d4 Nf6 c4 e6 Nc3 d5", "d4 Nf6 c4 e6 Nf3 d5", "d4 Nf6 c4 c6 Nc3 d5", "d4 Nf6 c4 c6 Nf3 d5", ...["Nf6", "e6", "c6", "c5", "Nc6", "Bf5", "Bg4"].map((m) => `d4 d5 Nf3 ${m} c4`)],
    why: "One of the oldest chess manuscripts, kept in G\xF6ttingen in Germany, already has this opening."
  },
  {
    id: "london",
    name: "London System",
    side: "white",
    place: "London",
    opening: "london",
    line: "d4 d5 Bf4",
    also: ["d4 Nf6 Bf4", "d4 e6 Bf4", ...["Nf6", "e6", "c6", "c5", "Nc6", "Bf5", "Bg4"].map((m) => `d4 d5 Nf3 ${m} Bf4`), ...["e6", "g6", "d6", "c5", "b6"].map((m) => `d4 Nf6 Nf3 ${m} Bf4`)],
    why: "It got its name from the London tournament of 1922, where it was played several times."
  },
  {
    id: "catalan",
    name: "Catalan Opening",
    side: "white",
    place: "Barcelona",
    line: "d4 Nf6 c4 e6 g3",
    also: ["d4 d5 c4 e6 g3", "d4 d5 c4 e6 Nf3 Nf6 g3", "d4 d5 c4 e6 Nf3 Be7 g3", "d4 Nf6 c4 e6 Nf3 d5 g3"],
    why: "Savielly Tartakower played it at the Barcelona tournament of 1929, in honour of Catalonia."
  },
  {
    id: "english",
    name: "English Opening",
    side: "white",
    place: "England",
    opening: "english",
    line: "c4",
    why: "The English champion Howard Staunton played it in the match against Saint-Amant in 1843."
  },
  {
    id: "reti",
    name: "R\xE9ti Opening",
    side: "white",
    place: "New York",
    line: "Nf3 d5 c4",
    why: "At New York in 1924 Richard R\xE9ti beat the world champion Capablanca, who hadn\u2019t lost for eight years, with it."
  },
  {
    id: "trompowsky",
    name: "Trompowsky Attack",
    side: "white",
    place: "Rio de Janeiro",
    line: "d4 Nf6 Bg5",
    why: "Named after Oct\xE1vio Trompowsky, a champion of Brazil, who was born in Rio."
  },
  // ---------------- as Black
  {
    id: "open",
    name: "Open Game",
    side: "black",
    place: "Salamanca",
    opening: "e5black",
    line: "e4 e5",
    why: "Lucena\u2019s chess book, printed in Salamanca in Spain in 1497, already shows openings that begin this way."
  },
  {
    id: "sicilian",
    name: "Sicilian Defence",
    side: "black",
    place: "Sicily",
    line: "e4 c5",
    why: "Pietro Carrera, a priest from Sicily, wrote about it in 1617."
  },
  {
    id: "french",
    name: "French Defence",
    side: "black",
    place: "Paris",
    opening: "french",
    line: "e4 e6",
    also: ["e4 e6 d4"],
    why: "Paris played it against London in a match by post in 1834, and won."
  },
  {
    id: "caro",
    name: "Caro-Kann Defence",
    side: "black",
    place: "Berlin",
    opening: "caro",
    line: "e4 c6",
    also: ["e4 c6 d4"],
    why: "Horatio Caro of Berlin and Marcus Kann of Vienna wrote about it in 1886."
  },
  {
    id: "scandi",
    name: "Scandinavian Defence",
    side: "black",
    place: "Valencia",
    opening: "scandi",
    line: "e4 d5",
    why: "Whatever its name says, it was first written down in Valencia in Spain, in a poem about a chess game from about 1475."
  },
  {
    id: "alekhine",
    name: "Alekhine's Defence",
    side: "black",
    place: "Budapest",
    line: "e4 Nf6",
    why: "Alexander Alekhine surprised everyone with it at Budapest in 1921."
  },
  {
    id: "petrov",
    name: "Petrov's Defence",
    side: "black",
    place: "St Petersburg",
    line: "e4 e5 Nf3 Nf6",
    why: "Alexander Petrov, the best Russian player of the time, studied it in St Petersburg in the 1800s."
  },
  {
    id: "qgd",
    name: "Queen's Gambit Declined",
    side: "black",
    place: "Buenos Aires",
    opening: "qgd",
    line: "d4 d5 c4 e6",
    also: ["d4 Nf6 c4 e6 Nc3 d5", "d4 Nf6 c4 e6 Nf3 d5", "d4 d5 Nf3 Nf6 c4 e6", "d4 d5 Nf3 e6 c4"],
    why: "Capablanca and Alekhine played it in 32 of the 34 games of their world championship match here in 1927."
  },
  {
    id: "slav",
    name: "Slav Defence",
    side: "black",
    place: "Amsterdam",
    line: "d4 d5 c4 c6",
    also: ["d4 Nf6 c4 c6 Nc3 d5", "d4 Nf6 c4 c6 Nf3 d5", "d4 d5 Nf3 Nf6 c4 c6", "d4 d5 Nf3 c6 c4"],
    why: "Alekhine and Euwe fought over it in their world championship matches in the Netherlands in 1935 and 1937."
  },
  {
    id: "kid",
    name: "King's Indian Defence",
    side: "black",
    place: "Kyiv",
    opening: "kid",
    line: "d4 Nf6 c4 g6",
    also: ["d4 Nf6 Nf3 g6", "d4 Nf6 Bf4 g6"],
    why: "Three players who grew strong in Ukraine, Konstantinopolsky, Boleslavsky and Bronstein, made it popular."
  },
  {
    id: "nimzo",
    name: "Nimzo-Indian Defence",
    side: "black",
    place: "Riga",
    line: "d4 Nf6 c4 e6 Nc3 Bb4",
    why: "Named after Aron Nimzowitsch, who was born in Riga."
  },
  {
    id: "dutch",
    name: "Dutch Defence",
    side: "black",
    place: "The Hague",
    line: "d4 f5",
    also: ["d4 e6 c4 f5", "d4 e6 Nf3 f5"],
    why: "Elias Stein, who lived in The Hague, recommended it in a book of 1789."
  }
];
var NO_STAMP = { white: ["d4 Nf6 c4"], black: ["d4 Nf6 c4 g6 Nc3 d5", "d4 Nf6 c4 g6 Nf3 Bg7 Nc3 d5", "d4 Nf6 c4 g6 g3 Bg7 Bg2 d5"] };
var FIRST_MOVES = 14;
var START = "RNBQKBNRPPPPPPPP" + ".".repeat(32) + "pppppppprnbqkbnr";
var at = (s, i) => "abcdefgh".indexOf(s[i]) + 8 * (s[i + 1] - 1);
function move(board, uci) {
  const from = at(uci, 0), to = at(uci, 2), piece = board[from], there = board[to];
  board[from] = ".";
  if (/k/i.test(piece) && (Math.abs(from - to) === 2 || /r/i.test(there) && piece === "K" === (there === "R"))) {
    const row2 = from - from % 8, short = to > from;
    board[row2 + (short ? 7 : 0)] = ".";
    board[row2 + (short ? 6 : 2)] = piece;
    board[row2 + (short ? 5 : 3)] = piece === "K" ? "R" : "r";
    return;
  }
  if (/p/i.test(piece) && there === "." && (from - to) % 8) board[from - from % 8 + to % 8] = ".";
  board[to] = uci[4] ? piece === "P" ? uci[4].toUpperCase() : uci[4] : piece;
}
function positions(moves) {
  const board = [...START];
  return moves.map((m, i) => {
    move(board, m);
    return board.join("") + (i % 2 ? "w" : "b");
  });
}
var uciOf = (line) => {
  const pos = Chess.default();
  return line.split(" ").map((san) => {
    const m = parseSan(pos, san);
    if (!m) throw new Error("Not a move: " + san + " in " + line);
    pos.play(m);
    return makeUci(m);
  });
};
var begins = null;
function beginnings() {
  if (begins) return begins;
  begins = { white: /* @__PURE__ */ new Map(), black: /* @__PURE__ */ new Map() };
  const add = (side, line, id) => begins[side].set(positions(uciOf(line)).pop(), id);
  for (const s of STAMPS) for (const line of [s.line, ...s.also || []]) add(s.side, line, s.id);
  for (const side of ["white", "black"]) for (const line of NO_STAMP[side]) add(side, line, null);
  return begins;
}
function stampFor(side, moves) {
  const map = beginnings()[side];
  let id = null;
  for (const key of positions(moves.slice(0, FIRST_MOVES))) if (map.has(key)) id = map.get(key);
  return id;
}
var BELOW = 300;
var RATED_ENOUGH = 10;
var SHORT = 20;
var weakestBot = (rating, games2) => games2 >= RATED_ENOUGH ? Math.max(0, rating - BELOW) : null;

// ../src/passport-server.js
var OLD_BOTS2 = { beginner: 900, casual: 1320, intermediate: 1600, club: 1900, master: 2300, grandmaster: 2700 };
var field2 = (k) => `CASE WHEN json_valid(extra) THEN json_extract(extra, '$.${k}') END`;
var no = (k) => `COALESCE(${field2(k)}, 0) = 0`;
async function passportData(env, userId, rating, botElo2) {
  const { results } = await env.DB.prepare(
    `SELECT id, preset, player_color, created_at, substr(moves, 1, ${FIRST_MOVES * 5}) AS first, ${field2("online")} AS online, ${field2("opponent")} AS opponent
     FROM games WHERE user_id = ? AND result = 'win' AND variant = 'standard' AND start_fen LIKE 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w %'
       AND (ply_count >= ${SHORT} OR termination = 'Checkmate')
       AND ${["takebacks", "hints", "coach", "evalShown", "resumedAt", "unproven"].map(no).join(" AND ")} AND COALESCE(${field2("odds")}, 'none') = 'none'
     ORDER BY created_at, id`
  ).bind(userId).all();
  const stamps = {};
  let rated = 0;
  const history = rating.history;
  for (const g of results) {
    while (rated < history.length && history[rated].id < g.id) rated++;
    if (g.online) {
      if (g.opponent === "Guest") continue;
    } else {
      const bot = OLD_BOTS2[g.preset] || botElo2(g.preset), least = weakestBot(rated ? history[rated - 1].r : 0, rated);
      if (!bot || least !== null && bot < least) continue;
    }
    const id = stampFor(g.player_color, g.first.split(" ").filter((m) => m.length >= 4));
    if (id && !stamps[id]) stamps[id] = { game: g.id, t: g.created_at, bot: g.online ? null : OLD_BOTS2[g.preset] || botElo2(g.preset), friend: g.online ? g.opponent : null };
    if (Object.keys(stamps).length === STAMPS.length) break;
  }
  return { stamps, least: weakestBot(rating.rating, rating.games) };
}

// ../src/year-data.js
var FIRST_YEAR = 2026;
var DAY8 = 864e5;
var STANDARD2 = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
var EXTRA = (f) => `CASE WHEN json_valid(extra) THEN json_extract(extra, '$.${f}') END`;
var GAME = `variant, preset, player_color, start_fen, moves, result, termination, ply_count, ${EXTRA("opponent")} AS friend, ${EXTRA("bot")} AS bot, ${EXTRA("story")} AS story`;
var FAIR = `CASE WHEN extra LIKE '%rated":true%' THEN 2 WHEN extra LIKE '{"online":%' THEN 1 ELSE 0 END`;
var BOT_ELO = `CASE WHEN preset = 'max' THEN 3200 WHEN preset LIKE 'e%' THEN CAST(substr(preset, 2) AS INTEGER) ELSE 0 END`;
async function yearData(env, userId, year, tz) {
  const from = Date.UTC(year, 0, 1) + tz * 6e4, to = Date.UTC(year + 1, 0, 1) + tz * 6e4;
  const ask = (sql, table) => env.DB.prepare(sql.replace("$MINE", `FROM ${table} WHERE user_id = ?1 AND created_at >= ?2 AND created_at < ?3`)).bind(userId, from, to);
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS daily_puzzle (user_id INTEGER NOT NULL, day TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, day))").run();
  const [games2, puzzles2, daily, days, best2, longest, starts] = await env.DB.batch([
    ask(`SELECT COUNT(*) AS games, COALESCE(SUM(result = 'win'), 0) AS wins, COALESCE(SUM(result = 'win' AND termination LIKE '%checkmate%'), 0) AS mates,
      COALESCE(SUM((ply_count + (player_color = 'white')) / 2), 0) AS moves $MINE`, "games"),
    ask("SELECT COUNT(*) AS solved $MINE AND ok = 1", "puzzle_attempts"),
    // The daily puzzles are kept by their day. The days without a time came along from before the account was made.
    env.DB.prepare("SELECT COUNT(*) AS solved FROM daily_puzzle WHERE user_id = ? AND day >= ? AND day < ?").bind(userId, `${year}-01-01`, `${year + 1}-01-01`),
    env.DB.prepare(`SELECT COUNT(*) AS days FROM (SELECT CAST((created_at - ?2) / ${DAY8} AS INTEGER) AS d FROM games WHERE user_id = ?1 AND created_at >= ?2 AND created_at < ?3
      UNION SELECT CAST((created_at - ?2) / ${DAY8} AS INTEGER) FROM puzzle_attempts WHERE user_id = ?1 AND created_at >= ?2 AND created_at < ?3
      UNION SELECT CAST(julianday(day) - julianday(?4) AS INTEGER) FROM daily_puzzle WHERE user_id = ?1 AND day >= ?4 AND day < ?5)`).bind(userId, from, to, `${year}-01-01`, `${year + 1}-01-01`),
    // Not from a position that was set up: mate in one from there is no win to remember.
    ask(`SELECT ${GAME}, ${FAIR} AS fair $MINE AND result = 'win' AND variant != 'bughouse' AND (variant != 'standard' OR start_fen = '${STANDARD2}')
      ORDER BY fair DESC, ${BOT_ELO} DESC, COALESCE(termination LIKE '%checkmate%', 0) DESC, ply_count LIMIT 1`, "games"),
    ask(`SELECT ${GAME} $MINE AND variant != 'bughouse' ORDER BY ply_count DESC, id DESC LIMIT 1`, "games"),
    // The first 12 moves of each side: the page finds the names of the openings (games don't have them).
    ask(`SELECT substr(moves, 1, 125) AS m, COUNT(*) AS n $MINE AND variant = 'standard' AND start_fen = '${STANDARD2}' AND ply_count > 1 GROUP BY m ORDER BY MAX(id) DESC LIMIT 1000`, "games")
  ]).then((rs) => rs.map((r) => r.results));
  return { year, ...games2[0], solved: puzzles2[0].solved + daily[0].solved, days: days[0].days, best: best2[0] || null, longest: longest[0] || null, starts: starts.map((s) => [s.m, s.n]) };
}

// ../src/clubs.js
var COLOURS = { sea: ["#1a8fae", "#0f6a85"], coral: ["#ff6b4a", "#c9452a"], sun: ["#ffc93c", "#d99a12"], palm: ["#2f9e63", "#1c7446"], violet: ["#8a5cf0", "#6438c4"], navy: ["#1d4e78", "#0f3352"], pink: ["#f078a8", "#c94c80"], sand: ["#c98a4b", "#9c6530"] };
var PICTURES = {
  knight: '<path d="M11 34h20c0-13-2-21-11-26l-2-4-3 5c-4 3-6 7-8 12l3 4c4 0 6-2 8-3 1 4-6 6-7 12z"/><circle cx="17" cy="14" r="1.3" class="k"/>',
  rook: '<path d="M10 34v-5l4-3V16l-4-4V5h5v3h3V5h4v3h3V5h5v7l-4 4v10l4 3v5z"/>',
  queen: '<path d="M11 34v-4l2-3L6 12l7 6 2-11 5 10 5-10 2 11 7-6-7 15 2 3v4z"/><circle cx="6" cy="10" r="2.3"/><circle cx="15" cy="5.500" r="2.300"/><circle cx="25" cy="5.500" r="2.300"/><circle cx="34" cy="10" r="2.3"/>',
  pawn: '<path d="M10 34v-4c4-2 6-6 6-10h-3v-3h3.500a6.500 6.500 0 1 1 7 0H27v3h-3c0 4 2 8 6 10v4z"/>',
  star: '<path d="M20 4l5 10.500 11.500 1.500-8.500 8 2.200 11.500L20 30l-10.200 5.500L12 24l-8.500-8L15 14.500z"/>',
  bolt: '<path d="M23 3L8 22h9l-3 15 17-21h-9z"/>',
  anchor: '<path d="M17.500 12.500a5 5 0 1 1 5 0V15H28v4h-5.500v12c4-1 7-3.500 8-7l-3 1 5.500-6 3 8-2.500-1c-2 7-7 10-13.500 11-6.500-1-11.500-4-13.500-11L4 27l3-8 5.500 6-3-1c1 3.500 4 6 8 7V19H12v-4h5.500z"/><circle cx="20" cy="8" r="1.800" class="k"/>',
  fish: '<path d="M3 20c6-10 18-11 25-3l8-7c-2 7-2 13 0 20l-8-7C21 31 9 30 3 20z"/><circle cx="11" cy="18" r="1.700" class="k"/>',
  flame: '<path d="M20 3c2 7 11 11 11 21a11 11 0 0 1-22 0c0-5 3-8 5-11 0 4 1 6 3 7 1-6 0-11 3-17z"/>',
  crab: '<path d="M8 16c-5-1-6-7-2-11l1 5 5-3c1 4 0 7-2 9 6-3 14-3 20 0-2-2-3-5-2-9l5 3 1-5c4 4 3 10-2 11 3 4 2 9-1 11l3 4-5-1c-5 3-13 3-18 0l-5 1 3-4c-3-2-4-7-1-11z"/><circle cx="16" cy="19" r="1.600" class="k"/><circle cx="24" cy="19" r="1.600" class="k"/>'
};
var ICONS = Object.keys(PICTURES);

// ../src/leagues.js
var LEAGUES = [
  { name: "Bronze", id: "bronze", trophy: "bronze pawn", goal: 100 },
  { name: "Silver", id: "silver", trophy: "silver knight", goal: 200 },
  { name: "Gold", id: "gold", trophy: "gold queen", goal: 300 }
  // reaching this one earns a gold star
];
var TOP = LEAGUES.length - 1;
var POINTS = { win: 5, draw: 3, loss: 2, gamesADay: 5, minMoves: 5, puzzle: 1, puzzlesADay: 10, daily: 3 };
var FIRST_SEASON = "2026-12";
var TABLE_ROWS = 50;
var IST = 198e5;
var DAY9 = 864e5;
var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function season(key) {
  const y = +key.slice(0, 4), m = +key.slice(5, 7) - 1;
  const next = new Date(Date.UTC(y, m + 1, 1));
  return {
    key,
    name: `${MONTHS[m]} ${y}`,
    start: Date.UTC(y, m, 1) - IST,
    end: next.getTime() - IST,
    lastDay: `${new Date(next.getTime() - DAY9).getUTCDate()} ${MONTHS[m]}`,
    nextStart: `1 ${MONTHS[next.getUTCMonth()]}`,
    next: next.toISOString().slice(0, 7)
  };
}
var seasonAt = (t) => season(new Date(t + IST).toISOString().slice(0, 7));
var ready5 = false;
async function ensureLeagueTables(env) {
  if (ready5) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS league_seasons (season TEXT PRIMARY KEY, players INTEGER NOT NULL, closed_at INTEGER NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS league_results (season TEXT NOT NULL, user_id INTEGER NOT NULL, league INTEGER NOT NULL, points INTEGER NOT NULL, place INTEGER, reached INTEGER NOT NULL, PRIMARY KEY (season, user_id))"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_league_results_user ON league_results(user_id, season)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS daily_puzzle (user_id INTEGER NOT NULL, day TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, day))"),
    // So adding up a month reads that month only, not every game ever played.
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_games_created ON games(created_at)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_puzzle_attempts_created ON puzzle_attempts(created_at)")
  ]);
  ready5 = true;
}
var dayOf2 = (col) => `(${col} + ${IST}) / ${DAY9}`;
var P = POINTS;
var POINTS_SQL = `
  SELECT user_id, SUM(p) AS games, 0 AS puzzles, 0 AS daily FROM (
    SELECT user_id, p, ROW_NUMBER() OVER (PARTITION BY user_id, day ORDER BY p DESC) AS n FROM (
      SELECT user_id, ${dayOf2("created_at")} AS day, CASE result WHEN 'win' THEN ${P.win} WHEN 'draw' THEN ${P.draw} ELSE ${P.loss} END AS p
      FROM games WHERE created_at >= ?1 AND created_at < ?2 AND ply_count >= ${P.minMoves * 2} AND COALESCE(extra, '') NOT LIKE '%"visitor":true%' AND COALESCE(extra, '') NOT LIKE '%"fix":true%' AND COALESCE(extra, '') NOT LIKE '%"past":"%'))
  WHERE n <= ${P.gamesADay} GROUP BY user_id
  UNION ALL
  SELECT user_id, 0, SUM(p), 0 FROM (
    SELECT user_id, MIN(COUNT(*), ${P.puzzlesADay}) * ${P.puzzle} AS p FROM puzzle_attempts WHERE ok = 1 AND created_at >= ?1 AND created_at < ?2
    GROUP BY user_id, ${dayOf2("created_at")})
  GROUP BY user_id
  UNION ALL
  SELECT user_id, 0, 0, COUNT(*) * ${P.daily} FROM daily_puzzle WHERE t >= ?1 AND t < ?2 GROUP BY user_id`;
async function standings(env, s) {
  const { results } = await env.DB.prepare(`
    SELECT u.id, u.username, u.role = 'admin' AS admin, SUM(x.games) AS games, SUM(x.puzzles) AS puzzles, SUM(x.daily) AS daily, SUM(x.games + x.puzzles + x.daily) AS points,
      COALESCE((SELECT MIN(r.league + r.reached, ${TOP}) FROM league_results r WHERE r.user_id = u.id AND r.season < ?3 ORDER BY r.season DESC LIMIT 1), 0) AS league
    FROM (${POINTS_SQL}) x JOIN users u ON u.id = x.user_id WHERE u.disabled = 0
    GROUP BY u.id HAVING points > 0 ORDER BY points DESC, u.username COLLATE NOCASE`).bind(s.start, s.end, s.key).all();
  let n = 0, place = 0, last = null;
  for (const r of results) {
    r.reached = r.points >= LEAGUES[r.league].goal;
    if (r.admin) {
      r.place = null;
      continue;
    }
    n++;
    if (r.points !== last) {
      place = n;
      last = r.points;
    }
    r.place = place;
  }
  return results;
}
var closedUpTo = null;
async function closeSeasons(env, t) {
  await ensureLeagueTables(env);
  const current = seasonAt(t).key;
  if (closedUpTo === current) return;
  const last = await env.DB.prepare("SELECT MAX(season) AS s FROM league_seasons").first();
  let s = season(last.s ? season(last.s).next : FIRST_SEASON);
  for (; s.key < current; s = season(s.next)) {
    const rows = await standings(env, s);
    const open = "NOT EXISTS (SELECT 1 FROM league_seasons WHERE season = ?1)";
    const q = [];
    for (const r of rows) {
      q.push(env.DB.prepare(`INSERT INTO league_results (season, user_id, league, points, place, reached) SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE ${open}`).bind(s.key, r.id, r.league, r.points, r.place, r.reached ? 1 : 0));
      if (r.reached) {
        const to = LEAGUES[r.league + 1];
        q.push(env.DB.prepare(`INSERT INTO notices (user_id, kind, title, body, created_at) SELECT ?2, 'league', ?3, ?4, ?5 WHERE ${open}`).bind(
          s.key,
          r.id,
          to ? `You won the ${to.trophy} and moved up to ${to.name}!` : "You earned a gold star in the Gold league!",
          `You made ${r.points} points in the ${s.name} league season.`,
          t
        ));
      }
    }
    q.push(env.DB.prepare("INSERT OR IGNORE INTO league_seasons (season, players, closed_at) VALUES (?1, ?2, ?3)").bind(s.key, rows.filter((r) => r.place).length, t));
    await env.DB.batch(q);
  }
  closedUpTo = current;
}
async function leagueOf(env, userId) {
  await ensureLeagueTables(env);
  const { results } = await env.DB.prepare("SELECT season, league, points, place, reached FROM league_results WHERE user_id = ? ORDER BY season DESC").bind(userId).all();
  const league = results.length ? Math.min(TOP, results[0].league + results[0].reached) : 0;
  return {
    league,
    name: LEAGUES[league].name,
    id: LEAGUES[league].id,
    stars: results.filter((r) => r.league === TOP && r.reached).length,
    past: results.slice(0, 12).map((r) => ({ season: season(r.season).name, league: r.league, points: r.points, place: r.place, reached: !!r.reached }))
  };
}
async function leaguePage(env, user, t) {
  await closeSeasons(env, t);
  const s = seasonAt(t), rows = await standings(env, s);
  const row2 = (r) => ({ username: r.username, place: r.place, points: r.points, league: r.league, me: !!user && r.id === user.id });
  const ranked = rows.filter((r) => r.place);
  const mine = user && rows.find((r) => r.id === user.id);
  const table = ranked.slice(0, TABLE_ROWS).map(row2);
  if (mine && mine.place && !table.some((r) => r.me)) table.push(row2(mine));
  const before = await env.DB.prepare("SELECT season, players FROM league_seasons ORDER BY season DESC LIMIT 1").first();
  const top = before ? (await env.DB.prepare(`SELECT u.username, r.place, r.points, r.league FROM league_results r JOIN users u ON u.id = r.user_id
    WHERE r.season = ? AND r.place <= 3 AND u.disabled = 0 ORDER BY r.place, u.username COLLATE NOCASE LIMIT 10`).bind(before.season).all()).results : [];
  return {
    season: { name: s.name, lastDay: s.lastDay, nextStart: s.nextStart },
    leagues: LEAGUES,
    points: POINTS,
    me: user ? {
      ...await leagueOf(env, user.id),
      points: mine ? mine.points : 0,
      games: mine ? mine.games : 0,
      puzzles: mine ? mine.puzzles : 0,
      daily: mine ? mine.daily : 0,
      place: mine ? mine.place : null,
      unranked: user.role === "admin"
    } : null,
    players: ranked.length,
    table,
    last: top.length ? { name: season(before.season).name, top } : null
  };
}
async function clubPoints(env, clubId, user, t) {
  const s = seasonAt(t);
  const [rows, { results }] = await Promise.all([standings(env, s), env.DB.prepare("SELECT user_id FROM room_members WHERE room_id = ? AND removed = 0").bind(clubId).all()]);
  const inClub = new Set(results.map((m) => m.user_id)), list = rows.filter((r) => r.place && inClub.has(r.id));
  return { month: s.name.split(" ")[0], total: list.reduce((n, r) => n + r.points, 0), top: list.slice(0, 5).map((r) => ({ name: r.username, points: r.points, me: r.id === user.id })) };
}

// ../src/puzzle-check.js
var MAX_MATE = 5;
var MAX_WIN_MOVES = 4;
var MAX_STALE = 5;
var NAME = { white: "White", black: "Black" };
var other = (c) => c === "white" ? "black" : "white";
function readPosition(text3) {
  const setup2 = parseFen(String(text3 || "").trim());
  if (setup2.isErr) return { problem: "That isn\u2019t a chess position." };
  const { board, turn } = setup2.value, me = NAME[turn], them = NAME[other(turn)];
  for (const c of ["white", "black"]) {
    const n = (role) => board.pieces(c, role).size(), who = NAME[c];
    if (n("king") !== 1) return { problem: n("king") ? `${who} has more than one king. Each side needs exactly one.` : `${who} has no king yet. Each side needs one.` };
    if (n("pawn") > 8) return { problem: `${who} has more than 8 pawns.` };
    if (board[c].size() > 16) return { problem: `${who} has more than 16 pieces.` };
    const extra = Math.max(0, n("queen") - 1) + ["rook", "bishop", "knight"].reduce((sum, r2) => sum + Math.max(0, n(r2) - 2), 0);
    if (extra > 8 - n("pawn")) return { problem: `${who} has too many big pieces. An extra queen, rook, bishop or knight can only come from a pawn that reached the end, so take away a pawn for each one.` };
  }
  const r = Chess.fromSetup(setup2.value);
  if (r.isErr) {
    const why = r.error.message;
    if (why === "ERR_PAWNS_ON_BACKRANK") return { problem: "Pawns can\u2019t stand on the first or the last row." };
    if (why === "ERR_OPPOSITE_CHECK") return { problem: `${them}\u2019s king is in check, but it\u2019s ${me}\u2019s turn. That can\u2019t happen in a game. Move a piece, or let ${them} play first.` };
    return { problem: "This position can\u2019t happen in a game of chess." };
  }
  const pos = r.value;
  if (pos.ctx().checkers.size() > 2) return { problem: `${me}\u2019s king is in check from three pieces at once. That can\u2019t happen in a game.` };
  if (pos.isCheckmate()) return { problem: `This is already checkmate, so ${me} has no move to find.` };
  if (pos.isStalemate()) return { problem: `${me} has no legal move here. It\u2019s stalemate.` };
  if (pos.isInsufficientMaterial()) return { problem: "Nobody has enough pieces to give checkmate. Add some more." };
  return { pos, fen: makeFen(pos.toSetup()) };
}
function checkLine(fen, moves, goal) {
  const r = readPosition(fen);
  if (r.problem) return r;
  const bad = { problem: "The answer doesn\u2019t fit this position. Please check the puzzle again." };
  const most = (/* @__PURE__ */ new Map([["mate", 2 * MAX_MATE - 1], ["win", 2 * MAX_WIN_MOVES - 1], ["material", 2 * MAX_WIN_MOVES - 1], ["stalemate", 2 * MAX_STALE]])).get(goal);
  if (!most || !Array.isArray(moves) || !moves.length || moves.length > most || goal !== "stalemate" && moves.length % 2 === 0) return bad;
  const pos = r.pos.clone(), out = [];
  for (const u of moves) {
    const m = typeof u === "string" && u.length <= 5 && parseUci(u);
    if (!m || !pos.isLegal(normalizeMove(pos, m))) return bad;
    const n = normalizeMove(pos, m);
    out.push(makeUci(n));
    pos.play(n);
  }
  if (goal === "mate" && !pos.isCheckmate()) return bad;
  if (goal === "stalemate" && !pos.isStalemate()) return bad;
  if (goal === "material" && balance(pos, r.pos.turn) <= balance(r.pos, r.pos.turn)) return bad;
  return { fen: r.fen, moves: out, n: Math.ceil(out.length / 2) };
}
var taskText = (turn, goal, n) => `${NAME[turn]} to play and ${{ mate: `mate in ${n}`, material: "win material", stalemate: "get a stalemate", win: "win" }[goal]}`;
var VALUE = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9 };
var balance = (pos, color) => Object.entries(VALUE).reduce((sum, [role, v]) => sum + v * (pos.board.pieces(color, role).size() - pos.board.pieces(other(color), role).size()), 0);

// ../src/player-puzzles.js
var TITLE_MAX = 50;
var A_DAY2 = 20;
var IN_ALL = 100;
var DAY10 = 864e5;
var PUZZLE_ID = "[A-Za-z0-9_-]{12}";
var ready6 = false;
async function ensurePlayerPuzzles(env) {
  if (ready6) return;
  await env.DB.batch([
    // moves: the answer, the solver's move first. goal: mate, material, stalemate or win. hidden: taken off by an admin.
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS player_puzzles (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, title TEXT NOT NULL, fen TEXT NOT NULL, moves TEXT NOT NULL, goal TEXT NOT NULL,
      created_at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, solves INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0)`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_player_puzzles_user ON player_puzzles(user_id, created_at)")
  ]);
  ready6 = true;
}
var task = (p) => taskText(p.fen.split(" ")[1] === "b" ? "black" : "white", p.goal, Math.ceil(p.moves.split(" ").length / 2));
function playerPuzzles({ json: json2, err: err2, readJson: readJson2, cleanLine: cleanLine2, roomTextProblem: roomTextProblem2, newToken: newToken2, htmlEsc: htmlEsc2, fillTemplate: fillTemplate2, page: page2, blockPlayer: blockPlayer2, blockedApart: blockedApart2, ensureSocialTables: ensureSocialTables2, REPORT_REASONS: REPORT_REASONS2, REPORTS_A_DAY: REPORTS_A_DAY3 }) {
  const open = async (env, id) => {
    await ensurePlayerPuzzles(env);
    return env.DB.prepare("SELECT p.*, u.username AS maker FROM player_puzzles p JOIN users u ON u.id = p.user_id AND u.disabled = 0 WHERE p.id = ? AND p.hidden = 0").bind(id).first();
  };
  async function mine(env, user) {
    await ensurePlayerPuzzles(env);
    const { results } = await env.DB.prepare("SELECT id, title, fen, moves, goal, tries, solves, hidden FROM player_puzzles WHERE user_id = ? ORDER BY created_at DESC, rowid DESC").bind(user.id).all();
    return json2({ puzzles: results.map((p) => ({ id: p.id, title: p.title, task: task(p), tries: p.tries, solves: p.solves, hidden: !!p.hidden })) });
  }
  async function make(request, env, user) {
    await ensurePlayerPuzzles(env);
    const b = await readJson2(request), title = cleanLine2(b.title, TITLE_MAX) || "Can you solve this?";
    const bad = roomTextProblem2(title);
    if (bad) return err2(bad);
    const line = checkLine(b.fen, b.moves, b.goal);
    if (line.problem) return err2(line.problem);
    const moves = line.moves.join(" "), t = Date.now();
    const n = await env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(created_at > ?2), 0) AS today FROM player_puzzles WHERE user_id = ?1").bind(user.id, t - DAY10).first();
    if (n.today >= A_DAY2) return err2(`You can make ${A_DAY2} puzzles a day. Please come back tomorrow.`, 429);
    if (n.n >= IN_ALL) return err2(`You can keep ${IN_ALL} puzzles. Delete one to make room.`, 409);
    const id = newToken2();
    const made = await env.DB.prepare(`INSERT INTO player_puzzles (id, user_id, title, fen, moves, goal, created_at) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
      WHERE (SELECT COUNT(*) FROM player_puzzles WHERE user_id = ?2 AND created_at > ?8) < ${A_DAY2} AND (SELECT COUNT(*) FROM player_puzzles WHERE user_id = ?2) < ${IN_ALL}`).bind(id, user.id, title, line.fen, moves, b.goal, t, t - DAY10).run();
    if (!made.meta.changes) return err2(`You can make ${A_DAY2} puzzles a day. Please come back tomorrow.`, 429);
    return json2({ ok: true, id, title });
  }
  async function remove(env, user, id) {
    await ensurePlayerPuzzles(env);
    const r = await env.DB.prepare("DELETE FROM player_puzzles WHERE id = ? AND user_id = ? AND hidden = 0").bind(id, user.id).run();
    return r.meta.changes ? json2({ ok: true }) : err2("That puzzle is no longer there.", 404);
  }
  async function tried(request, env, user, id) {
    const p = await open(env, id), b = await readJson2(request);
    if (!p) return err2("That puzzle is no longer there.", 404);
    if (!user || user.id !== p.user_id) await env.DB.prepare("UPDATE player_puzzles SET tries = tries + 1, solves = solves + ? WHERE id = ?").bind(b.solved === true ? 1 : 0, id).run();
    return json2({ ok: true });
  }
  async function report2(request, env, user, id) {
    const p = await open(env, id), b = await readJson2(request);
    if (!p) return err2("That puzzle is no longer there.", 404);
    if (p.user_id === user.id) return err2("You can\u2019t report your own puzzle.");
    if (!REPORT_REASONS2.includes(b.reason)) return err2("Please choose a reason.");
    await ensureSocialTables2(env);
    const t = Date.now();
    const n = await env.DB.prepare("SELECT COALESCE(SUM(t > ?2), 0) AS today, COALESCE(SUM(done = 0 AND json_extract(context, '$.puzzle') = ?3), 0) AS same FROM player_reports WHERE reporter_id = ?1").bind(user.id, t - DAY10, id).first();
    if (n.same) return err2("You already reported this puzzle. It\u2019s waiting to be looked at.", 409);
    if (n.today >= REPORTS_A_DAY3) return err2("You\u2019ve sent a lot of reports today. Please try again tomorrow.", 429);
    await env.DB.prepare("INSERT INTO player_reports (t, reporter_id, target_id, target_name, reason, note, context) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(t, user.id, p.user_id, p.maker, b.reason, String(b.note || "").trim().slice(0, 500) || null, JSON.stringify({ puzzle: id, title: p.title })).run();
    const no2 = b.block ? await blockPlayer2(env, user, { id: p.user_id }) : null, blocked = !!b.block && !no2;
    return json2({ ok: true, blocked, reply: reportReply(b.reason, "page", blocked) });
  }
  async function admin(request, env) {
    await ensurePlayerPuzzles(env);
    if (request.method === "POST") {
      const b = await readJson2(request);
      await env.DB.prepare("UPDATE player_puzzles SET hidden = ? WHERE id = ?").bind(b.hidden ? 1 : 0, String(b.id || "")).run();
    }
    const { results } = await env.DB.prepare("SELECT p.id, p.title, p.tries, p.solves, p.hidden, u.username AS maker FROM player_puzzles p JOIN users u ON u.id = p.user_id ORDER BY p.created_at DESC, p.rowid DESC LIMIT 200").all();
    return json2({ puzzles: results });
  }
  async function show(request, env, user, id, origin) {
    let p = await open(env, id);
    if (p && user && await blockedApart2(env, user, [p.user_id], "")) p = null;
    const tpl = await (await page2(env, request, "/player-puzzle")).text();
    const send = (head2, content, title, status) => new Response(fillTemplate2(tpl, '<meta name="robots" content="noindex">\n' + head2, content, title), { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-public-page": "1" } });
    if (!p) return send("", '<div class="gone"><h1>This puzzle isn\u2019t here any more</h1><p>The person who made it may have deleted it.</p><a class="btn primary" href="/puzzles">Try another puzzle</a></div>', "Puzzle not found \xB7 CheckBlitz", 404);
    const what = task(p), own = !!user && user.id === p.user_id;
    const head = `<meta name="description" content="${htmlEsc2(what)}. A chess puzzle made by ${htmlEsc2(p.maker)} on CheckBlitz.">
<meta property="og:type" content="website"><meta property="og:site_name" content="CheckBlitz"><meta property="og:title" content="${htmlEsc2(p.title)}">
<meta property="og:description" content="${htmlEsc2(what)}. A chess puzzle made by ${htmlEsc2(p.maker)}."><meta property="og:url" content="${htmlEsc2(origin)}/p/${id}">
<meta property="og:image" content="${htmlEsc2(origin)}/landing/og.jpg"><meta name="twitter:card" content="summary_large_image">`;
    const data = { id, fen: p.fen, moves: p.moves.split(" "), goal: p.goal, task: what, maker: p.maker, own, member: !!user, admin: !!user && user.role === "admin" };
    return send(head, `<div class="play"><div id="board"></div>
<section class="panel"><p class="by">${own ? "Your puzzle" : `A puzzle by <b>${htmlEsc2(p.maker)}</b>`}</p><h1>${htmlEsc2(p.title)}</h1><p class="task">${htmlEsc2(what)}</p>
<p id="status" class="status" role="status"></p><div id="after" class="row" hidden></div>
<div id="help" class="row"><button type="button" id="b-hint">Hint</button><button type="button" id="b-answer">Show the answer</button></div></section></div>
<p class="foot" id="foot"></p>
<script type="application/json" id="pp-data">${JSON.stringify(data).replace(/</g, "\\u003c")}<\/script>`, `${p.title} \xB7 Chess puzzle \xB7 CheckBlitz`, 200);
  }
  return { mine, make, remove, tried, report: report2, admin, show };
}

// ../src/duel-core.js
var PUZZLES = 5;
var PENALTY = 15;
var LIMIT = 180;
var DAYS = 30;
var LEVELS = { easy: "Easy", medium: "Medium", hard: "Hard" };
function places(players) {
  const sorted = [...players].sort((a, b) => a.total - b.total);
  return sorted.map((p) => ({ ...p, place: sorted.findIndex((x) => x.total === p.total) + 1 }));
}

// ../src/duels.js
var DAY11 = 864e5;
var A_DAY3 = 30;
var PLAYERS_MAX = 30;
var DUEL_ID = "[A-Za-z0-9_-]{12}";
var BANDS = { easy: [600, 900], medium: [1200, 1500], hard: [1800, 2200] };
var ready7 = false;
async function ensureDuels(env) {
  if (ready7) return;
  await env.DB.batch([
    // puzzles: [[fen, moves], ...] in the Lichess format, the other side's move first.
    env.DB.prepare("CREATE TABLE IF NOT EXISTS puzzle_duels (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, level TEXT NOT NULL, puzzles TEXT NOT NULL, created_at INTEGER NOT NULL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_puzzle_duels_user ON puzzle_duels(user_id, created_at)"),
    // user_id: negative for someone without an account (-online_guests.id), who is "Guest <guest_no>". results: [[solved, seconds, wrong moves], ...].
    // opened_at: when the puzzle being solved was sent, or null between puzzles. step: how many right moves were made in it.
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS puzzle_duel_players (duel_id TEXT NOT NULL, user_id INTEGER NOT NULL, guest_no INTEGER, results TEXT NOT NULL DEFAULT '[]', step INTEGER NOT NULL DEFAULT 0,
      misses INTEGER NOT NULL DEFAULT 0, opened_at INTEGER, joined_at INTEGER NOT NULL, done_at INTEGER, ver INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (duel_id, user_id))`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_puzzle_duel_players_user ON puzzle_duel_players(user_id)")
  ]);
  ready7 = true;
}
async function duelCleanup(env) {
  await ensureDuels(env);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM puzzle_duels WHERE created_at < ?").bind(Date.now() - DAYS * DAY11),
    env.DB.prepare("DELETE FROM puzzle_duel_players WHERE duel_id NOT IN (SELECT id FROM puzzle_duels)")
  ]);
}
async function adoptDuels(env, guestId, userId) {
  await ensureDuels(env);
  await env.DB.batch([
    env.DB.prepare("UPDATE OR IGNORE puzzle_duel_players SET user_id = ?2, guest_no = NULL, ver = ver + 1 WHERE user_id = ?1").bind(guestId, userId),
    env.DB.prepare("DELETE FROM puzzle_duel_players WHERE user_id = ?").bind(guestId)
  ]);
}
var queenOnly = (moves) => moves.every((m, i) => i % 2 === 0 || m.length === 4 || m[4] === "q");
async function choose(env, request, level) {
  const picked = [];
  for (const [i, band] of BANDS[level].entries()) {
    const r = await env.ASSETS.fetch(new Request(new URL(`/data/puzzles/r${String(band).padStart(4, "0")}.json`, request.url)));
    if (!r.ok) throw new Error("puzzle file " + band);
    const list = await r.json(), want = i ? PUZZLES : 3, used = /* @__PURE__ */ new Set();
    for (let tries = 0; picked.length < want && tries < 500; tries++) {
      const n = Math.floor(Math.random() * list.length), [, fen, line, rating] = list[n], moves = line.split(" ");
      if (used.has(n) || moves.length < 2 || moves.length > 6 || moves.length % 2 || !queenOnly(moves)) continue;
      used.add(n);
      picked.push([fen, line, rating]);
    }
  }
  if (picked.length !== PUZZLES) throw new Error("not enough puzzles");
  return picked.sort((a, b) => a[2] - b[2]).map((p) => p.slice(0, 2));
}
function positionAt([fen, line], n) {
  const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  for (const u of line.split(" ").slice(0, n)) pos.play(parseUci(u));
  return pos;
}
function judge(puzzle, step, uci) {
  const m = parseUci(String(uci || "")), pos = positionAt(puzzle, 2 * step + 1);
  if (!m || !pos.isLegal(m)) return null;
  const same2 = (u) => makeUci(normalizeMove(pos, u)), after = pos.clone();
  after.play(m);
  return { right: after.isCheckmate() || same2(m) === same2(parseUci(puzzle[1].split(" ")[2 * step + 1])), mate: after.isCheckmate() };
}
function duels({ json: json2, err: err2, readJson: readJson2, newToken: newToken2, htmlEsc: htmlEsc2, fillTemplate: fillTemplate2, page: page2, blockedApart: blockedApart2, ensureSocialTables: ensureSocialTables2, friendGuest: friendGuest2, newFriendGuest: newFriendGuest2 }) {
  const find = async (env, id) => {
    await ensureDuels(env);
    const d = await env.DB.prepare("SELECT d.*, u.username AS maker FROM puzzle_duels d JOIN users u ON u.id = d.user_id AND u.disabled = 0 WHERE d.id = ? AND d.created_at > ?").bind(id, Date.now() - DAYS * DAY11).first();
    return d && { ...d, puzzles: JSON.parse(d.puzzles) };
  };
  const used = (row2, t = Date.now()) => (t - row2.opened_at) / 1e3 + row2.misses * PENALTY;
  const over = (row2, solved, secs) => ({ ...row2, results: [...row2.results, [solved ? 1 : 0, solved ? Math.max(1, Math.round(secs)) : LIMIT, row2.misses]], step: 0, misses: 0, opened_at: null, done_at: row2.results.length + 1 >= PUZZLES ? Date.now() : null });
  async function save(env, row2) {
    const r = await env.DB.prepare("UPDATE puzzle_duel_players SET results = ?, step = ?, misses = ?, opened_at = ?, done_at = ?, ver = ver + 1 WHERE duel_id = ? AND user_id = ? AND ver = ?").bind(JSON.stringify(row2.results), row2.step, row2.misses, row2.opened_at, row2.done_at, row2.duel_id, row2.user_id, row2.ver).run();
    return r.meta.changes === 1 ? { ...row2, ver: row2.ver + 1 } : null;
  }
  async function mineIn(env, d, who) {
    if (!who) return null;
    for (let i = 0; i < 3; i++) {
      const r = await env.DB.prepare("SELECT * FROM puzzle_duel_players WHERE duel_id = ? AND user_id = ?").bind(d.id, who.id).first();
      if (!r) return null;
      const row2 = { ...r, results: JSON.parse(r.results) };
      if (!row2.opened_at || used(row2) < LIMIT) return row2;
      const saved = await save(env, over(row2, false));
      if (saved) return { ...saved, answer: answer(d, row2) };
    }
    return null;
  }
  const answer = (d, row2) => d.puzzles[row2.results.length][1].split(" ").slice(2 * row2.step + 1);
  async function view2(env, d, who, row2) {
    const v = { id: d.id, level: d.level, maker: d.maker, own: !!who && who.id === d.user_id, member: !!who && who.id > 0, you: null };
    if (row2) {
      v.you = { ver: row2.ver, results: row2.results, done: !!row2.done_at };
      if (row2.answer) v.answer = row2.answer;
      if (row2.opened_at) {
        const p = d.puzzles[row2.results.length], pos = positionAt(p, 2 * row2.step);
        v.puzzle = { fen: makeFen(pos.toSetup()), last: p[1].split(" ")[2 * row2.step], used: used(row2) };
        return v;
      }
    }
    await ensureSocialTables2(env);
    const { results } = await env.DB.prepare(`SELECT p.user_id, p.guest_no, p.results, p.done_at, u.username FROM puzzle_duel_players p LEFT JOIN users u ON u.id = p.user_id WHERE p.duel_id = ?1 AND (p.user_id < 0 OR u.disabled = 0)
      AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = ?2 AND b.blocked_id = p.user_id) OR (b.user_id = p.user_id AND b.blocked_id = ?2)) ORDER BY p.joined_at`).bind(d.id, who ? who.id : 0).all();
    const seen = !!row2 && !!row2.done_at, all = results.map((p) => {
      const list = JSON.parse(p.results);
      return { name: p.username || "Guest " + p.guest_no, you: !!who && p.user_id === who.id, done: !!p.done_at, ...seen && p.done_at ? { results: list, total: list.reduce((n, r) => n + r[1], 0) } : {} };
    });
    v.players = seen ? [...places(all.filter((p) => p.done)), ...all.filter((p) => !p.done)] : all;
    return v;
  }
  async function mine(env, user) {
    await ensureDuels(env);
    await ensureSocialTables2(env);
    const { results } = await env.DB.prepare(`SELECT d.id, d.level, d.created_at AS t, d.user_id = ?1 AS own, u.username AS maker, (SELECT COUNT(*) FROM puzzle_duel_players p WHERE p.duel_id = d.id AND p.done_at IS NOT NULL AND p.user_id != ?1) AS others,
      EXISTS (SELECT 1 FROM puzzle_duel_players p WHERE p.duel_id = d.id AND p.user_id = ?1 AND p.done_at IS NOT NULL) AS played
      FROM puzzle_duels d JOIN users u ON u.id = d.user_id AND u.disabled = 0 WHERE d.created_at > ?2 AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = ?1 AND b.blocked_id = d.user_id) OR (b.user_id = d.user_id AND b.blocked_id = ?1)) AND (d.user_id = ?1 OR d.id IN (SELECT duel_id FROM puzzle_duel_players WHERE user_id = ?1)) ORDER BY d.created_at DESC LIMIT 20`).bind(user.id, Date.now() - DAYS * DAY11).all();
    return json2({ duels: results.map((d) => ({ ...d, own: !!d.own, played: !!d.played })) });
  }
  async function make(request, env, user) {
    await ensureDuels(env);
    const { level } = await readJson2(request), t = Date.now();
    if (!Object.hasOwn(LEVELS, level)) return err2("Please choose a level.");
    const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM puzzle_duels WHERE user_id = ? AND created_at > ?").bind(user.id, t - DAY11).first();
    if (n >= A_DAY3) return err2(`You can make ${A_DAY3} duels a day. Please come back tomorrow.`, 429);
    const id = newToken2();
    const made = await env.DB.prepare(`INSERT INTO puzzle_duels (id, user_id, level, puzzles, created_at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT COUNT(*) FROM puzzle_duels WHERE user_id = ?2 AND created_at > ?6) < ${A_DAY3}`).bind(id, user.id, level, JSON.stringify(await choose(env, request, level)), t, t - DAY11).run();
    if (!made.meta.changes) return err2(`You can make ${A_DAY3} duels a day. Please come back tomorrow.`, 429);
    return json2({ id });
  }
  async function start(env, d, who, going) {
    let cookie = null, row2 = await mineIn(env, d, who);
    if (!row2) {
      if (going) return loggedOut();
      if (who && who.id > 0) {
        const apart = await blockedApart2(env, who, [d.user_id], "You can\u2019t join this duel.");
        if (apart) return apart;
      }
      const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM puzzle_duel_players WHERE duel_id = ?").bind(d.id).first();
      if (n >= PLAYERS_MAX) return err2("This duel is full.", 409);
      if (!who) ({ guest: who, cookie } = await newFriendGuest2(env));
      await env.DB.prepare(`INSERT OR IGNORE INTO puzzle_duel_players (duel_id, user_id, guest_no, joined_at) SELECT ?1, ?2, CASE WHEN ?2 < 0 THEN (SELECT COALESCE(MAX(guest_no), 0) + 1 FROM puzzle_duel_players WHERE duel_id = ?1) END, ?3 WHERE (SELECT COUNT(*) FROM puzzle_duel_players WHERE duel_id = ?1) < ${PLAYERS_MAX}`).bind(d.id, who.id, Date.now()).run();
      row2 = await mineIn(env, d, who);
      if (!row2) return err2("This duel is full.", 409);
    }
    if (!row2.done_at && !row2.opened_at && !row2.answer) row2 = await save(env, { ...row2, opened_at: Date.now() }) || await mineIn(env, d, who);
    const res = json2(await view2(env, d, who, row2));
    if (cookie) res.headers.append("set-cookie", cookie);
    return res;
  }
  const loggedOut = () => json2({ error: "You are logged out. Your puzzles so far are kept.", out: true }, 409);
  async function answerWith(request, env, d, who, giveUp) {
    const b = await readJson2(request), row2 = await mineIn(env, d, who);
    if (!row2) return loggedOut();
    const again = async (r) => json2({ stale: true, view: await view2(env, d, who, r) });
    if (!row2.opened_at || b.ver !== row2.ver) return again(row2);
    const puzzle = d.puzzles[row2.results.length];
    let next, told2;
    if (giveUp) {
      next = over(row2, false);
      told2 = { answer: answer(d, row2) };
    } else {
      const j = judge(puzzle, row2.step, b.uci), secs = used(row2);
      if (!j) return err2("That move can\u2019t be played.");
      if (!j.right) {
        const missed2 = { ...row2, misses: row2.misses + 1 };
        next = used(missed2) >= LIMIT ? over(missed2, false) : missed2;
        told2 = { right: false, ...next === missed2 ? {} : { answer: answer(d, row2) } };
      } else {
        const moves = puzzle[1].split(" "), end = j.mate || 2 * row2.step + 2 >= moves.length;
        next = end ? over(row2, true, secs) : { ...row2, step: row2.step + 1 };
        told2 = { right: true, end, ...end ? {} : { reply: moves[2 * row2.step + 2] } };
      }
    }
    const saved = await save(env, next);
    return saved ? json2({ ...told2, view: await view2(env, d, who, saved) }) : again(await mineIn(env, d, who));
  }
  async function action(request, env, user, id, what) {
    const d = await find(env, id);
    if (!d) return err2("This duel isn\u2019t here any more.", 404);
    if (user && await blockedApart2(env, user, [d.user_id], "") && !(what === "start" && !await mineIn(env, d, user))) return err2("This duel isn\u2019t here any more.", 404);
    const who = user || await friendGuest2(request, env);
    if (what === "start") return start(env, d, who, (await readJson2(request)).going === true);
    if (what) return answerWith(request, env, d, who, what === "giveup");
    return json2(await view2(env, d, who, await mineIn(env, d, who)));
  }
  async function show(request, env, user, id, origin) {
    const tpl = await (await page2(env, request, "/duel")).text();
    const send = (head2, data, title2, status = 200) => new Response(fillTemplate2(tpl, '<meta name="robots" content="noindex">\n' + head2, `<script type="application/json" id="du-data">${JSON.stringify(data).replace(/</g, "\\u003c")}<\/script>`, title2), { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-public-page": "1" } });
    if (!id) return send("", { home: true, member: !!user }, "Puzzle duel \xB7 CheckBlitz");
    let d = await find(env, id);
    if (d && user && await blockedApart2(env, user, [d.user_id], "")) d = null;
    if (!d) return send("", { gone: true }, "Duel not found \xB7 CheckBlitz", 404);
    const who = user || await friendGuest2(request, env), title = `${d.maker} wants a puzzle duel with you`, desc = `${PUZZLES} chess puzzles, the same for both of you. Who is faster? You don\u2019t need an account.`;
    const head = `<meta name="description" content="${htmlEsc2(desc)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="CheckBlitz"><meta property="og:title" content="${htmlEsc2(title)}">
<meta property="og:description" content="${htmlEsc2(desc)}"><meta property="og:url" content="${htmlEsc2(origin)}/duel/${id}">
<meta property="og:image" content="${htmlEsc2(origin)}/landing/og.jpg"><meta name="twitter:card" content="summary_large_image">`;
    return send(head, await view2(env, d, who, await mineIn(env, d, who)), "Puzzle duel \xB7 CheckBlitz");
  }
  return { mine, make, action, show };
}

// ../src/reactions.js
var SAY = [
  { icon: "", en: "Hi!", hi: "\u0928\u092E\u0938\u094D\u0924\u0947!", ta: "\u0BB5\u0BA3\u0B95\u0BCD\u0B95\u0BAE\u0BCD!", de: "Hallo!", it: "Ciao!" },
  { icon: "\u{1F340}", en: "Good luck!", hi: "\u0936\u0941\u092D\u0915\u093E\u092E\u0928\u093E\u090F\u0901!", ta: "\u0BB5\u0BBE\u0BB4\u0BCD\u0BA4\u0BCD\u0BA4\u0BC1\u0B95\u0BB3\u0BCD!", de: "Viel Gl\xFCck!", it: "Buona fortuna!" },
  { icon: "\u{1F604}", en: "Have fun!", hi: "\u092E\u091C\u093C\u0947 \u0915\u0930\u094B!", ta: "\u0BAE\u0B95\u0BBF\u0BB4\u0BCD\u0B9A\u0BCD\u0B9A\u0BBF\u0BAF\u0BBE\u0B95 \u0BB5\u0BBF\u0BB3\u0BC8\u0BAF\u0BBE\u0B9F\u0BC1!", de: "Viel Spa\xDF!", it: "Buon divertimento!" },
  { icon: "\u{1F44F}", en: "Nice move!", hi: "\u092C\u0922\u093C\u093F\u092F\u093E \u091A\u093E\u0932!", ta: "\u0B85\u0BB0\u0BC1\u0BAE\u0BC8\u0BAF\u0BBE\u0BA9 \u0BA8\u0B95\u0BB0\u0BCD\u0BB5\u0BC1!", de: "Sch\xF6ner Zug!", it: "Bella mossa!" },
  { icon: "\u{1F605}", en: "Oops!", hi: "\u0905\u0930\u0947!", ta: "\u0B85\u0B9A\u0BCD\u0B9A\u0B9A\u0BCD\u0B9A\u0BCB!", de: "Ups!", it: "Ops!" },
  { icon: "\u{1F914}", en: "Hmm\u2026", hi: "\u0939\u092E\u094D\u092E\u2026", ta: "\u0BAE\u0BCD\u0BAE\u0BCD\u2026", de: "Hmm\u2026", it: "Mmm\u2026" },
  { icon: "\u{1F62E}", en: "Wow!", hi: "\u0935\u093E\u0939!", ta: "\u0B86\u0BB9\u0BBE!", de: "Wow!", it: "Wow!" },
  { icon: "\u{1F44D}", en: "Well played!", hi: "\u092C\u0939\u0941\u0924 \u0905\u091A\u094D\u091B\u093E \u0916\u0947\u0932\u0947!", ta: "\u0BA8\u0BA9\u0BCD\u0BB1\u0BBE\u0B95 \u0BB5\u0BBF\u0BB3\u0BC8\u0BAF\u0BBE\u0B9F\u0BBF\u0BA9\u0BBE\u0BAF\u0BCD!", de: "Gut gespielt!", it: "Ben giocato!" },
  { icon: "\u{1F91D}", en: "Good game!", hi: "\u0905\u091A\u094D\u091B\u093E \u0916\u0947\u0932 \u0930\u0939\u093E!", ta: "\u0BA8\u0BB2\u0BCD\u0BB2 \u0B86\u0B9F\u0BCD\u0B9F\u0BAE\u0BCD!", de: "Gutes Spiel!", it: "Bella partita!" },
  { icon: "\u{1F64F}", en: "Thanks!", hi: "\u0927\u0928\u094D\u092F\u0935\u093E\u0926!", ta: "\u0BA8\u0BA9\u0BCD\u0BB1\u0BBF!", de: "Danke!", it: "Grazie!" },
  { icon: "\u{1F501}", en: "Rematch?", hi: "\u092B\u093F\u0930 \u0938\u0947 \u0916\u0947\u0932\u0947\u0902?", ta: "\u0BAE\u0BC0\u0BA3\u0BCD\u0B9F\u0BC1\u0BAE\u0BCD \u0B86\u0B9F\u0BB2\u0BBE\u0BAE\u0BBE?", de: "Revanche?", it: "Rivincita?" },
  { icon: "", en: "Bye!", hi: "\u092B\u093F\u0930 \u092E\u093F\u0932\u0947\u0902\u0917\u0947!", ta: "\u0BAE\u0BC0\u0BA3\u0BCD\u0B9F\u0BC1\u0BAE\u0BCD \u0B9A\u0BA8\u0BCD\u0BA4\u0BBF\u0BAA\u0BCD\u0BAA\u0BCB\u0BAE\u0BCD!", de: "Tsch\xFCss!", it: "A presto!" }
];
var REACTIONS = SAY.length;
var PAUSE = 1500;
var BURST = 5;
var BURST_TIME = 3e4;
var IN_A_GAME = 40;

// ../src/letter-server.js
var DAY12 = 864e5;
var IST2 = 198e5;
var ACTIVE_DAYS = 28;
var FAIR_TIME = 3 * DAY12;
var indiaDay = (t) => Math.floor((t + IST2) / DAY12);
var keyOf2 = (day) => new Date(day * DAY12).toISOString().slice(0, 10);
var sundayOf = (t) => {
  const d = indiaDay(t);
  return keyOf2(d - (d + 4) % 7);
};
var startOf = (week) => Date.parse(week + "T00:00:00Z") - IST2;
var ready8 = false;
async function ensureLetters(env) {
  if (ready8) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS coach_letters (user_id INTEGER NOT NULL, week TEXT NOT NULL, data TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, week))").run();
  ready8 = true;
}
var WHY_THEME = { hanging: "hangingPiece", tactic: "fork", mate: "mateIn2", opening: "opening", endgame: "endgame" };
var nameOfGoal = (g) => g.id + (g.theme || "");
function pickGoal({ quiet, why, week, weak, overall, lesson, last }) {
  if (quiet) return { id: "back", need: 1 };
  const options = [];
  for (const x of why ? why.found : []) {
    const because = { ...x, lost: why.lost };
    if (WHY_THEME[x.why]) options.push({ id: "theme", theme: WHY_THEME[x.why], need: 10, because });
    if (x.why === "time") options.push({ id: "clock", need: 3, because });
  }
  if (week.games.n && !week.reviews) options.push({ id: "review", need: 1, games: week.games.n });
  if (weak && overall !== null && weak.pct < overall) options.push({ id: "theme", theme: weak.theme, need: 10, pct: weak.pct, overall });
  if (lesson) options.push({ id: "lesson", need: 1 });
  options.push({ id: "puzzles", need: 15 }, { id: "games", need: 3 });
  return options.find((g) => !last || nameOfGoal(g) !== nameOfGoal(last));
}
async function progressOf(env, userId, g) {
  const n = async (sql, ...more) => Number((await env.DB.prepare(sql).bind(userId, ...more).first().catch(noTable) || {}).n) || 0;
  if (g.id === "theme") return Math.max(0, await n("SELECT solved AS n FROM puzzle_theme_stats WHERE user_id = ? AND theme = ?", g.theme) - g.base);
  if (g.id === "puzzles") return n("SELECT COUNT(*) AS n FROM puzzle_attempts WHERE user_id = ? AND ok = 1 AND created_at >= ?", g.since);
  if (g.id === "review") return n("SELECT COUNT(*) AS n FROM reviewed_games WHERE user_id = ? AND reviewed_at >= ?", g.since);
  if (g.id === "lesson") return n("SELECT COUNT(*) AS n FROM lesson_done WHERE user_id = ? AND created_at >= ?", g.since);
  if (g.id === "clock") return n("SELECT COUNT(*) AS n FROM games WHERE user_id = ? AND created_at >= ? AND time_control LIKE '%+%' AND time_control NOT LIKE '%+0'", g.since);
  return n("SELECT COUNT(*) AS n FROM games WHERE user_id = ? AND created_at >= ?", g.since);
}
var noTable = (e) => {
  if (/no such table/i.test(e && e.message)) return null;
  throw e;
};
async function facts(env, user, week, t, why, pro, { RATED_SQL: RATED_SQL2, ratingFrom: ratingFrom2, tacticScores: tacticScores2 }) {
  const to = startOf(week), from = to - 7 * DAY12, before = from - 7 * DAY12;
  const all = async (sql, ...more) => (await env.DB.prepare(sql).bind(user.id, ...more).all().catch(noTable) || { results: [] }).results;
  const count = async (sql, ...more) => {
    const [r] = await all(sql, ...more);
    return Number(r && r.n) || 0;
  };
  const [games2, rated, tries, [old], [total], themes, lessons, done, reviews, mates, daily, [prev]] = await Promise.all([
    all("SELECT result, created_at FROM games WHERE user_id = ? AND created_at >= ? AND created_at < ?", before, to),
    all(RATED_SQL2 + " AND user_id = ? AND created_at < ? ORDER BY created_at, id", to),
    all("SELECT ok, rating_after, created_at FROM puzzle_attempts WHERE user_id = ? AND created_at >= ? AND created_at < ? ORDER BY id", before, to),
    all("SELECT rating_after AS r FROM puzzle_attempts WHERE user_id = ? AND created_at < ? ORDER BY id DESC LIMIT 1", from),
    all("SELECT COUNT(*) AS n, SUM(ok) AS ok FROM puzzle_attempts WHERE user_id = ?"),
    all("SELECT theme, played, solved FROM puzzle_theme_stats WHERE user_id = ?"),
    all("SELECT lesson_id FROM lesson_done WHERE user_id = ? AND created_at >= ? AND created_at < ?", from, to),
    all("SELECT lesson_id FROM lesson_done WHERE user_id = ?"),
    count("SELECT COUNT(*) AS n FROM reviewed_games WHERE user_id = ? AND reviewed_at >= ? AND reviewed_at < ?", from, to),
    count("SELECT COUNT(*) AS n FROM mates_done WHERE user_id = ? AND t >= ? AND t < ?", from, to),
    count("SELECT COUNT(*) AS n FROM daily_puzzle WHERE user_id = ? AND t >= ? AND t < ?", from, to),
    all("SELECT week, data, created_at FROM coach_letters WHERE user_id = ? AND week < ? ORDER BY week DESC LIMIT 1", week)
  ]);
  const part2 = (a, b) => {
    const g = games2.filter((x) => x.created_at >= a && x.created_at < b), p = tries.filter((x) => x.created_at >= a && x.created_at < b), of = (r) => g.filter((x) => x.result === r).length;
    return { games: { n: g.length, w: of("win"), d: of("draw"), l: of("loss") }, puzzles: { n: p.length, ok: p.filter((x) => x.ok).length }, days: new Set([...g, ...p].map((x) => indiaDay(Number(x.created_at)))).size, last: p.length ? p[p.length - 1].rating_after : null };
  };
  const now2 = part2(from, to), earlier = part2(before, from), H = ratingFrom2(rated).history, mine = H.filter((h) => h.t >= from), past = H.filter((h) => h.t < from);
  const wins = (l) => Math.max(0, ...l.filter((h) => h.res === "win").map((h) => h.opp));
  const titles = new Map(lesson_data_default.map((l) => [l.id, l.title])), known = lessons.filter((l) => titles.has(l.lesson_id));
  const data = {
    v: 1,
    games: now2.games,
    puzzles: now2.puzzles,
    days: now2.days,
    reviews,
    mates,
    daily,
    lessons: known.length,
    lesson: known.length === 1 ? titles.get(known[0].lesson_id) : null,
    rating: mine.length ? { from: past.length ? past[past.length - 1].r : null, to: mine[mine.length - 1].r, n: mine.length } : null,
    beat: wins(mine) > wins(past) ? { bot: wins(mine), first: !wins(past) } : null,
    puzzleRating: now2.last === null ? null : { from: old ? old.r : null, to: now2.last },
    before: user.joined <= before ? { puzzles: earlier.puzzles, days: earlier.days } : null,
    // a new player has no earlier week to compare with
    last: null
  };
  const quiet = !data.games.n && !data.puzzles.n && !reviews && !mates && !daily && !data.lessons;
  let keep = null;
  const before1 = prev && JSON.parse(prev.data).goal;
  if (before1) {
    const have = await progressOf(env, user.id, before1), late = t - prev.created_at < FAIR_TIME;
    if (have < before1.need && !before1.kept && (have || late)) keep = { ...before1, kept: true };
    data.last = { goal: before1, have, late, keep: !!keep };
  }
  const solved = new Map(themes.map((x) => [x.theme, x.solved])), overall = total && total.n ? Math.round(100 * total.ok / total.n) : null;
  const { weakest } = tacticScores2(Object.fromEntries(themes.map((x) => [x.theme, x])), overall);
  const finished = new Set(done.map((l) => l.lesson_id)), lesson = lesson_data_default.some((l) => !finished.has(l.id) && lessonOpenFor(l, pro ? "pro" : "free"));
  const goal = keep || pickGoal({ quiet, why, week: data, weak: weakest[0], overall, lesson, last: before1 });
  if (!keep) {
    goal.since = t;
    if (goal.id === "theme") {
      goal.base = solved.get(goal.theme) || 0;
      goal.name = (REPORT_THEMES[goal.theme] || ["Opening"])[0];
    }
  }
  return { ...data, quiet, goal };
}
function cleanWhy(b) {
  const lost = Math.floor(b && b.lost), n = (v, max) => Number.isInteger(v) && v > 0 && v <= max ? v : null;
  if (!(lost > 0 && lost <= 30) || !Array.isArray(b.found)) return null;
  const found = b.found.slice(0, 2).filter((x) => x && REASONS.includes(x.why) && n(x.n, lost)).map((x) => ({ why: x.why, n: x.n, move: n(x.move, 500), ahead: n(x.ahead, x.n) }));
  return { lost, found };
}
var read = (r) => ({ week: r.week, ...JSON.parse(r.data) });
async function getLetter(env, user, t, asked) {
  await ensureLetters(env);
  const newest = sundayOf(t), week = /^\d{4}-\d\d-\d\d$/.test(asked || "") ? asked : newest;
  const one = await env.DB.prepare("SELECT week, data FROM coach_letters WHERE user_id = ? AND week = ?").bind(user.id, week).first();
  if (!one && week !== newest) return null;
  if (!one) return user.joined >= startOf(week) ? { soon: keyOf2(indiaDay(startOf(week)) + 7) } : { write: true };
  const letter2 = read(one), older = await env.DB.prepare("SELECT week FROM coach_letters WHERE user_id = ? AND week < ? ORDER BY week DESC LIMIT 1").bind(user.id, week).first();
  return { letter: letter2, older: older ? older.week : null, newest: week === newest, have: week === newest ? await progressOf(env, user.id, letter2.goal) : null };
}
async function writeLetter(env, user, t, why, pro, tools) {
  await ensureLetters(env);
  const week = sundayOf(t), there = await getLetter(env, user, t);
  if (!there.write) return there;
  const data = await facts(env, user, week, t, cleanWhy(why), pro, tools);
  await env.DB.prepare("INSERT OR IGNORE INTO coach_letters (user_id, week, data, created_at) VALUES (?, ?, ?, ?)").bind(user.id, week, JSON.stringify(data), t).run();
  return getLetter(env, user, t);
}
async function tellAboutLetters(env, t) {
  const at2 = new Date(t + IST2);
  if (at2.getUTCDay() !== 0 || at2.getUTCHours() < 8) return;
  await ensureLetters(env);
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS coaches (user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)").run();
  const week = sundayOf(t), start = startOf(week);
  await env.DB.batch([
    env.DB.prepare("UPDATE notices SET seen_at = ?1 WHERE kind = 'letter' AND seen_at IS NULL AND created_at < ?2").bind(t, start),
    // nobody finds a pile of them
    env.DB.prepare(`INSERT INTO notices (user_id, kind, title, created_at)
      SELECT u.id, 'letter', 'Your Sunday letter from ' || COALESCE(CASE WHEN json_valid(c.data) THEN json_extract(c.data, '$.name') END, 'Coach Rook'), ?1
      FROM users u LEFT JOIN coaches c ON c.user_id = u.id
      WHERE u.disabled = 0 AND u.created_at < ?2 AND u.id IN (SELECT user_id FROM games WHERE created_at >= ?3 UNION SELECT user_id FROM puzzle_attempts WHERE created_at >= ?3)
        AND NOT EXISTS (SELECT 1 FROM notices n WHERE n.user_id = u.id AND n.kind = 'letter' AND n.created_at >= ?2)
        AND NOT EXISTS (SELECT 1 FROM coach_letters l WHERE l.user_id = u.id AND l.week = ?4)`).bind(t, start, t - ACTIVE_DAYS * DAY12, week)
  ]);
}

// ../src/dashboard.js
var DAY13 = 864e5;
var IST3 = 5.5 * 36e5;
var indiaDay2 = (t) => new Date(t + IST3).toISOString().slice(0, 10);
var COUNTS_TABLE = "CREATE TABLE IF NOT EXISTS feature_counts (day TEXT NOT NULL, what TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, what))";
var COUNTED = ["guest-game", "guest-puzzle", "guest-daily", "guest-won-game", "guest-saved-draw", "guest-endgame-ladder", "guest-friend", "watch", "sprint", "survival", "gif", "two-players", "two-minute-lesson", "win-picture", "year-picture", "first-puzzle-open", "first-puzzle", "fix-game-open", "fix-game", "app-offer", "app-install"];
async function countUse(env, what) {
  if (!COUNTED.includes(what)) return false;
  await env.DB.prepare(COUNTS_TABLE).run();
  await env.DB.prepare("INSERT INTO feature_counts (day, what, n) VALUES (?, ?, 1) ON CONFLICT (day, what) DO UPDATE SET n = n + 1").bind(indiaDay2(Date.now()), what).run();
  return true;
}
var ONLINE = `extra LIKE '{"online":%'`;
var GAME2 = `COUNT(DISTINCT CASE WHEN ${ONLINE} THEN substr(extra, 1, instr(extra, ',')) ELSE id END)`;
var COACH = `extra LIKE '%"bot":"coach"%'`;
var BOT = `extra IS NOT NULL AND NOT (${ONLINE})`;
var games = (where, done = "game") => ({ table: "games", where, count: GAME2, done });
var FEATURES = [
  { name: "Play the bots", pages: ["/board"], ...games(`(extra IS NULL OR NOT (${ONLINE})) AND variant != 'bughouse' AND NOT COALESCE(${COACH}, 0)`), guests: "guest-game" },
  { name: "Chess variants", pages: [], ...games("variant NOT IN ('standard', 'bughouse')") },
  { name: "Your coach", pages: ["/coach"], ...games(`${BOT} AND ${COACH}`) },
  { name: "Ask your coach", pages: ["/coach/ask"], table: "coach_checks", t: "t", done: "game checked", plural: "games checked" },
  { name: "Bot ladder", pages: ["/ladder"] },
  { name: "Story mode", pages: ["/story"], table: "story", t: "updated_at", done: "player winning islands", plural: "players winning islands" },
  { name: "Daily quests", pages: ["/quests"], table: "quest_days", t: "t", where: "sticker IS NOT NULL", done: "chest opened", plural: "chests opened" },
  { name: "Chess passport", pages: ["/passport"] },
  { name: "Play a legend", pages: ["/legends"] },
  { name: "Play your past self", pages: ["/legends/you"], ...games(`extra LIKE '%"past":"%'`) },
  { name: "Find my Elo", pages: ["/find-my-elo"], ...games(`extra LIKE '%"find":{%'`) },
  { name: "Play a friend", pages: ["/play", "/play/*"], ...games(ONLINE) },
  { name: "Clubs", pages: ["/clubs", "/clubs/*", "/club/*"] },
  { name: "Friends who played without an account", pages: [], everyone: "guest-friend", done: "game" },
  { name: "Watching friends\u2019 games", pages: [], everyone: "watch", done: "game watched", plural: "games watched" },
  { name: "Rooms", pages: ["/rooms", "/rooms/*", "/room/*"] },
  { name: "Tournaments and team battles", pages: ["/tournaments", "/tournaments/*", "/holiday"], table: "tournaments", t: "created_at", user: "creator_id", done: "tournament or battle started", plural: "tournaments and battles started" },
  { name: "Weekly challenge", pages: ["/challenge"] },
  { name: "Leaderboards", pages: ["/leaderboard"] },
  { name: "Season leagues", pages: ["/leagues"] },
  { name: "Bughouse", pages: ["/bughouse"], ...games("variant = 'bughouse'") },
  { name: "Blindfold training", pages: ["/blindfold"] },
  { name: "Two players, one device", pages: ["/two-players"], everyone: "two-players", done: "game" },
  { name: "Chess clock", pages: ["/clock"] },
  { name: "First puzzle for new visitors", pages: [], tried: "first-puzzle-open", everyone: "first-puzzle", done: "solved", plural: "solved" },
  { name: "Puzzles", pages: ["/puzzles"], table: "puzzle_attempts", t: "created_at", done: "puzzle", guests: "guest-puzzle" },
  { name: "Daily puzzle", pages: [], table: "daily_puzzle", t: "t", done: "solved", plural: "solved", guests: "guest-daily" },
  { name: "Win the won game", pages: ["/won-game"], table: "won_games", t: "t", where: "won > 0", done: "game won", plural: "games won", guests: "guest-won-game" },
  { name: "Save the draw", pages: [], table: "saved_draws", t: "t", where: "won > 0", done: "draw saved", plural: "draws saved", guests: "guest-saved-draw" },
  // on the page above
  { name: "Fix my game", pages: [], tried: "fix-game-open", everyone: "fix-game", done: "game won", plural: "games won" },
  { name: "Puzzle Sprint", pages: [], everyone: "sprint", done: "run" },
  { name: "Puzzle Survival", pages: [], everyone: "survival", done: "run" },
  { name: "Puzzle battles", pages: [], table: "puzzle_battles", t: "created_at", user: "creator_id", done: "battle" },
  { name: "Puzzle duels", pages: ["/duel", "/duel/*"], table: "puzzle_duels", done: "duel made", plural: "duels made" },
  { name: "Puzzle maker", pages: ["/puzzle-maker", "/p/*"], table: "player_puzzles", done: "puzzle made", plural: "puzzles made" },
  { name: "What\u2019s my level?", pages: ["/level"] },
  { name: "Today\u2019s practice", pages: ["/training"], table: "training", t: "t", done: "practice started", plural: "practices started" },
  { name: "Pawn to Queen", pages: ["/school"], table: "school", t: "updated_at", done: "player learning", plural: "players learning" },
  { name: "Opening study", pages: ["/opening-study"], table: "opening_study", t: "t", done: "line learned", plural: "lines learned" },
  { name: "Opening traps", pages: ["/traps"], table: "traps_done", t: "t", done: "trap learned", plural: "traps learned" },
  { name: "Checkmate patterns", pages: ["/mates"], table: "mates_done", t: "t", done: "pattern learned", plural: "patterns learned" },
  { name: "Two-minute lesson", pages: ["/two-minute-lesson"], everyone: "two-minute-lesson", done: "lesson finished", plural: "lessons finished" },
  { name: "Lessons", pages: ["/lessons"], table: "lesson_done", t: "created_at", done: "lesson finished", plural: "lessons finished" },
  { name: "Guess the move", pages: ["/games/guess"], table: "guess_games", t: "t", done: "game finished", plural: "games finished" },
  // before Famous games, which takes everything below /games/
  { name: "Famous games", pages: ["/games", "/games/*"] },
  { name: "Endgames", pages: ["/endgames"], table: "endgame_stars", t: "t", done: "challenge passed", plural: "challenges passed" },
  { name: "Endgame ladder", pages: ["/endgames/ladder"], table: "endgame_ladder", t: "t", where: "won > 0", done: "step climbed", plural: "steps climbed", guests: "guest-endgame-ladder" },
  { name: "Endgame tablebase", pages: ["/endgames/tablebase"] },
  { name: "Opening repertoire", pages: ["/repertoire"] },
  { name: "Coordinates trainer", pages: ["/coords"] },
  { name: "Vision trainer", pages: ["/vision"] },
  { name: "Opening quiz", pages: ["/opening-quiz"] },
  { name: "Analysis board", pages: ["/analysis"] },
  { name: "Game review", pages: [], table: "reviewed_games", t: "reviewed_at", done: "review" },
  { name: "Installed as an app", pages: [], tried: "app-offer", everyone: "app-install", done: "install" },
  // installs on an iPhone can't be seen
  { name: "GIF maker", pages: ["/gif"], everyone: "gif", done: "GIF" },
  { name: "Share a win", pages: [], everyone: "win-picture", done: "picture" },
  { name: "Year in chess", pages: ["/year"], everyone: "year-picture", done: "picture" },
  { name: "Database", pages: ["/database"] },
  { name: "Stats & badges", pages: ["/stats", "/achievements"] },
  { name: "Coach\u2019s letter", pages: ["/report"], table: "coach_letters", t: "created_at", done: "letter opened", plural: "letters opened" },
  { name: "Game of the week", pages: ["/game-of-the-week"] },
  { name: "What\u2019s new", pages: ["/whats-new"] },
  { name: "Profiles", pages: ["/profile"] },
  { name: "Friends list", pages: ["/friends"] },
  { name: "Rivals", pages: ["/rivals"] },
  { name: "Shared games", pages: ["/g/*"], table: "game_shares", t: "created_at", done: "game shared", plural: "games shared" }
];
var FEATURE_OF_VISIT = `CASE WHEN path = '/' AND member > 0 THEN 0 ${FEATURES.flatMap((f, i) => f.pages.map((p) => p.endsWith("*") ? `WHEN path LIKE '${p.slice(0, -1)}%' THEN ${i}` : `WHEN path = '${p}' THEN ${i}`)).join(" ")} END`;
async function dashboardData(env, days, withAdmins) {
  const midnight = Math.floor((Date.now() + IST3) / DAY13) * DAY13 - IST3;
  const from = midnight - (days - 1) * DAY13, before = from - days * DAY13;
  const rows = async (sql, ...args) => {
    try {
      return (await env.DB.prepare(sql).bind(...args).all()).results;
    } catch (e) {
      if (/no such table/i.test(e && e.message)) return [];
      throw e;
    }
  };
  const players = (col = "user_id") => withAdmins ? "1" : `${col} NOT IN (SELECT id FROM users WHERE role = 'admin')`;
  const seen = withAdmins ? "1" : "member < 2";
  const dayOf3 = (t) => `date((${t} + ${IST3}) / 1000, 'unixepoch')`;
  const ACTIVE = [
    ["games", "created_at"],
    ["puzzle_attempts", "created_at"],
    ["daily_puzzle", "t"],
    ["lesson_done", "created_at"],
    ["reviewed_games", "reviewed_at"],
    ["endgame_stars", "t"],
    ["vision_best", "t"],
    ["school", "updated_at"],
    ["opening_study", "t"],
    ["traps_done", "t"],
    ["training", "t"],
    ["guess_games", "t"],
    ["story", "updated_at"],
    ["player_puzzles", "created_at"],
    ["won_games", "t"],
    ["saved_draws", "t"],
    ["endgame_ladder", "t"]
  ];
  const [signups, gameDays, visitDays, before1, before2, total, firsts, byFeature, pages, refs, counts2, adminGames, active, activity] = await Promise.all([
    rows(`SELECT ${dayOf3("created_at")} AS day, COUNT(*) AS n FROM users WHERE created_at >= ? AND ${players("id")} GROUP BY day`, from),
    rows(`SELECT ${dayOf3("created_at")} AS day, ${GAME2} AS n FROM games WHERE created_at >= ? AND ${players()} GROUP BY day`, from),
    // Visitors are only told apart within one day, so over several days this adds up the days.
    rows(`SELECT day, COUNT(*) AS n, SUM(views > 1) AS more FROM (SELECT ${dayOf3("t")} AS day, vid, COUNT(DISTINCT path) AS views FROM visits WHERE t >= ? AND ${seen} GROUP BY 1, vid) GROUP BY day`, from),
    rows(`SELECT COUNT(*) AS n FROM users WHERE created_at >= ? AND created_at < ? AND ${players("id")}`, before, from),
    rows(`SELECT ${GAME2} AS n FROM games WHERE created_at >= ? AND created_at < ? AND ${players()}`, before, from),
    rows(`SELECT COUNT(*) AS n FROM users WHERE ${players("id")}`),
    rows("SELECT (SELECT MIN(created_at) FROM users) AS users, (SELECT MIN(t) FROM visits) AS visits"),
    rows(`SELECT ${FEATURE_OF_VISIT} AS f, COUNT(DISTINCT vid || day) AS n FROM visits WHERE t >= ? AND ${seen} GROUP BY f`, from),
    rows(`SELECT CASE WHEN path LIKE '/games/%' THEN '/games/\u2026' ELSE path END AS page, COUNT(*) AS views, COUNT(DISTINCT vid || day) AS visitors FROM visits WHERE t >= ? AND ${seen} GROUP BY page ORDER BY visitors DESC, views DESC LIMIT 60`, from),
    rows(`SELECT ref, COUNT(DISTINCT vid || day) AS visitors FROM visits WHERE t >= ? AND ${seen} AND ref IS NOT NULL GROUP BY ref ORDER BY visitors DESC LIMIT 15`, from),
    rows("SELECT day, what, n FROM feature_counts WHERE day >= ?", indiaDay2(from)),
    withAdmins ? [] : rows(`SELECT ${GAME2} AS n FROM games WHERE created_at >= ? AND NOT (${players()})`, from),
    Promise.all(ACTIVE.map(([table, t]) => rows(`SELECT DISTINCT user_id FROM ${table} WHERE ${t} >= ? AND ${players()}`, from))),
    Promise.all(FEATURES.map((f) => f.table ? rows(`SELECT ${f.count || "COUNT(*)"} AS n, COUNT(DISTINCT ${f.user || "user_id"}) AS players FROM ${f.table} WHERE ${f.t || "created_at"} >= ? AND ${players(f.user)}${f.where ? ` AND (${f.where})` : ""}`, from) : []))
  ]);
  const counted = (what) => counts2.reduce((sum, c) => sum + (c.what === what ? c.n : 0), 0);
  const on = (list, day) => list.find((r) => r.day === day) || {};
  const series = Array.from({ length: days }, (_, i) => {
    const day = indiaDay2(from + i * DAY13), v = on(visitDays, day);
    const guest = counts2.find((c) => c.day === day && c.what === "guest-game");
    return { day, players: on(signups, day).n || 0, games: on(gameDays, day).n || 0, guestGames: guest ? guest.n : 0, visitors: v.n || 0, more: v.more || 0 };
  });
  const first = firsts[0] || {};
  return {
    days,
    series,
    // How the days before compare, once the site is old enough for that.
    before: first.users && first.users <= before ? { players: before1[0].n, games: before2[0].n } : null,
    totalPlayers: total[0].n,
    activePlayers: new Set(active.flat().map((r) => r.user_id)).size,
    adminGames: adminGames[0] ? adminGames[0].n : 0,
    visitsSince: first.visits ? indiaDay2(first.visits) : null,
    features: FEATURES.map((f, i) => {
      const a = activity[i][0] || { n: 0, players: 0 }, opened = byFeature.find((r) => r.f === i);
      return {
        name: f.name,
        opened: f.tried ? counted(f.tried) : f.pages.length ? opened ? opened.n : 0 : null,
        done: f.everyone ? counted(f.everyone) : a.n,
        players: a.players,
        guests: f.guests ? counted(f.guests) : 0,
        one: f.done || null,
        many: f.plural || (f.done ? f.done + "s" : null)
      };
    }),
    pages,
    refs
  };
}

// ../src/payment-lookup.js
var DAY14 = 864e5;
async function proUse(env, d, userId, from, to) {
  const rows = (sql, ...more) => env.DB.prepare(sql).bind(userId, from, to, ...more).all().then((r) => r.results);
  const over = (table, t, limit) => rows(`SELECT COUNT(*) AS n, MAX(${t}) AS last FROM ${table} WHERE user_id = ?1 AND ${t} >= ?2 AND ${t} < ?3 GROUP BY (${t} + 19800000) / ${DAY14} HAVING n > ?4`, limit);
  const only = (table, id, t, isPro) => rows(`SELECT ${id} AS id, ${t} AS last FROM ${table} WHERE user_id = ?1 AND ${t} >= ?2 AND ${t} < ?3`).then((l) => l.filter((r) => isPro(r.id)));
  const found = await Promise.all([
    ["puzzle-days", over("puzzle_attempts", "created_at", d.limits.puzzle)],
    ["review-days", over("reviewed_games", "reviewed_at", d.limits.review)],
    ["lessons", only("lesson_done", "lesson_id", "created_at", (id) => {
      const l = lesson_data_default.find((x) => x.id === id);
      return l && !d.lessonOpenFor(l, "free");
    })],
    ["traps", only("traps_done", "trap", "t", (id) => {
      const x = d.trapById(id);
      return x && !d.trapOpen(x, false);
    })],
    ["mates", only("mates_done", "mate", "t", (id) => {
      const x = d.mateById(id);
      return x && !d.mateOpen(x, false);
    })],
    ["openings", only("opening_study", "part", "t", (id) => {
      const x = d.studyOfPart(id);
      return x && !d.studyOpen(x, false);
    })]
  ].map(async ([what, list]) => {
    const l = await list;
    return { what, n: l.length, last: Math.max(0, ...l.map((r) => r.last)) };
  }));
  return found.filter((x) => x.n);
}
async function findPayments(env, d, q) {
  await d.ensure(env);
  let byId = /^(pay|order)_/i.test(q);
  let userId = null;
  if (byId) {
    const o = await env.DB.prepare("SELECT user_id FROM pro_orders WHERE order_id = ?1 OR payment_id = ?1 OR order_id = (SELECT order_id FROM pro_payments WHERE payment_id = ?1)").bind(q.replace(/^[a-z]+/i, (w) => w.toLowerCase())).first();
    if (o) userId = o.user_id;
  }
  if (!userId) {
    const u = await env.DB.prepare("SELECT id FROM users WHERE username = ? COLLATE NOCASE").bind(q).first() || await d.playerByName(env, q);
    if (!u) return { found: false, byId };
    userId = u.id;
    byId = false;
  }
  const [user, plan, { results }, { results: extra }] = await Promise.all([
    env.DB.prepare("SELECT username, role, created_at, last_login_at FROM users WHERE id = ?").bind(userId).first(),
    env.DB.prepare("SELECT pro_until FROM pro_plans WHERE user_id = ?").bind(userId).first(),
    env.DB.prepare(`SELECT o.order_id, o.plan, o.amount, o.days, o.status, o.payment_id, o.created_at, o.paid_at, p.until_at, p.refunded_at
      FROM pro_orders o LEFT JOIN pro_payments p ON p.payment_id = o.payment_id WHERE o.user_id = ? ORDER BY o.created_at DESC LIMIT 50`).bind(userId).all(),
    // Paid twice for one order: the second payment gave no days, and was sent back.
    env.DB.prepare(`SELECT p.payment_id, p.order_id, p.refunded_at FROM pro_payments p JOIN pro_orders o ON o.order_id = p.order_id
      WHERE o.user_id = ? AND (o.payment_id IS NULL OR o.payment_id != p.payment_id)`).bind(userId).all()
  ]);
  const t = Date.now(), payments = [];
  for (const o of results) {
    const p = { ...o, from_at: o.until_at ? o.until_at - o.days * DAY14 : null };
    if (o.paid_at && user) p.used = await proUse(env, d, userId, o.paid_at, Math.min(o.refunded_at || t, o.until_at || t, t) + 1);
    payments.push(p);
  }
  return { found: true, byId, user: user && { ...user, pro_until: plan ? plan.pro_until : null }, payments, extra };
}

// ../src/rivals-core.js
var outcome = (g) => g.result === "1/2-1/2" ? "draw" : g.result === "1-0" === g.white ? "win" : "loss";
function rivalry(games2) {
  const n = { win: 0, draw: 0, loss: 0 };
  let run = 0, longest = 0, last = null;
  for (const g of games2) {
    last = outcome(g);
    n[last]++;
    run = last === "win" ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  return { won: n.win, drawn: n.draw, lost: n.loss, last, run: { longest, now: run }, best: bestGame(games2) };
}
var REAL = 10;
function bestGame(games2) {
  const wins = games2.filter((g) => outcome(g) === "win"), mates = wins.filter((g) => g.termination === "Checkmate"), real = (g) => g.plies >= REAL;
  const top = (list, better) => list.reduce((a, b) => a && !better(b, a) ? a : b, null);
  if (mates.length) return { ...top(mates, (a, b) => a.plies <= b.plies), why: "mate" };
  if (wins.some(real)) return { ...top(wins, (a, b) => a.plies >= b.plies), why: "win" };
  return games2.some(real) ? { ...top(games2, (a, b) => a.plies >= b.plies), why: "long" } : null;
}

// ../src/web-push.js
var b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
var unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
var text2 = (s) => new TextEncoder().encode(s);
var join = (...parts2) => {
  const out = new Uint8Array(parts2.reduce((n, p) => n + p.length, 0));
  let at2 = 0;
  for (const p of parts2) {
    out.set(p, at2);
    at2 += p.length;
  }
  return out;
};
async function hkdf(secret, salt, info, length) {
  const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8));
}
async function encryptPush(message, p256dh, auth, fixed) {
  const theirs = unb64u(p256dh);
  const pair = fixed ? fixed.pair : await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const salt = fixed ? fixed.salt : crypto.getRandomValues(new Uint8Array(16));
  const ours = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", theirs, { name: "ECDH", namedCurve: "P-256" }, false, []) }, pair.privateKey, 256));
  const secret = await hkdf(shared, unb64u(auth), join(text2("WebPush: info\0"), theirs, ours), 32);
  const key = await crypto.subtle.importKey("raw", await hkdf(secret, salt, text2("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const iv = await hkdf(secret, salt, text2("Content-Encoding: nonce\0"), 12);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, join(text2(message), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, sealed);
}
var goodKeys = (p256dh, auth) => {
  try {
    const k = unb64u(p256dh);
    return k.length === 65 && k[0] === 4 && unb64u(auth).length === 16;
  } catch (e) {
    return false;
  }
};

// ../src/google-token.js
var CERTS = "https://www.googleapis.com/oauth2/v3/certs";
var ISSUERS = ["accounts.google.com", "https://accounts.google.com"];
var SKEW = 5 * 6e4;
var bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
var part = (s) => JSON.parse(new TextDecoder().decode(bytes(s)));
var kept = { keys: [], until: 0, asked: 0 };
async function publicKey(kid, t) {
  const find = () => kept.keys.find((k) => k.kid === kid);
  if (t < kept.until && (find() || t - kept.asked < 6e4)) return find();
  const r = await fetch(CERTS);
  if (!r.ok) throw new Error("Google\u2019s keys answered " + r.status);
  const age = +((r.headers.get("cache-control") || "").match(/max-age=(\d+)/) || [])[1] || 300;
  kept = { keys: (await r.json()).keys || [], until: t + age * 1e3, asked: t };
  return find();
}
async function readGoogleToken(token, { clientId, nonce, t = Date.now(), testKeys }) {
  const pieces = String(token || "").split(".");
  if (!clientId || !nonce || pieces.length !== 3 || token.length > 5e3) return null;
  let head, body, signature;
  try {
    head = part(pieces[0]);
    body = part(pieces[1]);
    signature = bytes(pieces[2]);
  } catch (e) {
    return null;
  }
  if (!head || !body || head.alg !== "RS256") return null;
  if (!ISSUERS.includes(body.iss) || body.aud !== clientId || body.nonce !== nonce) return null;
  if (!(body.exp * 1e3 > t) || !(body.iat * 1e3 < t + SKEW) || typeof body.sub !== "string" || !/^[\x21-\x7e]{1,255}$/.test(body.sub)) return null;
  const jwk = testKeys ? testKeys.find((k) => k.kid === head.kid) : await publicKey(head.kid, t);
  if (!jwk || jwk.kty !== "RSA") return null;
  const how = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const key = await crypto.subtle.importKey("jwk", { kty: "RSA", n: jwk.n, e: jwk.e }, how, false, ["verify"]);
  if (!await crypto.subtle.verify(how, key, signature, new TextEncoder().encode(pieces[0] + "." + pieces[1]))) return null;
  return { sub: body.sub, iat: body.iat * 1e3 };
}

// ../src/passkeys.js
var MINUTE = 6e4;
var WORKS_FOR = 5 * MINUTE;
var KEYS_EACH = 10;
var STARTS = 60;
var STARTS_MS = 15 * MINUTE;
var COOKIE = "cb_passkey";
var ALGS = { [-7]: { name: "ECDSA", namedCurve: "P-256" }, [-257]: { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } };
var PRESENT = 1;
var VERIFIED = 4;
var HAS_KEY = 64;
var passkeysOn = (env) => env.PASSKEYS === "on";
var encode = (bytes2) => btoa(String.fromCharCode(...new Uint8Array(bytes2))).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" })[c]);
function decode(text3, most) {
  if (typeof text3 !== "string" || !text3 || text3.length > most || !/^[A-Za-z0-9_-]+$/.test(text3)) throw new Error("not base64url");
  return Uint8Array.from(atob(text3.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
}
var hash = async (data) => new Uint8Array(await crypto.subtle.digest("SHA-256", typeof data === "string" ? new TextEncoder().encode(data) : data));
var same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
function rawSignature(der) {
  let at2 = 2;
  const number = () => {
    if (der[at2] !== 2) throw new Error("bad signature");
    const n = der[at2 + 1], from = at2 + 2;
    at2 = from + n;
    let v = der.slice(from, at2);
    while (v.length > 32 && v[0] === 0) v = v.slice(1);
    if (!v.length || v.length > 32) throw new Error("bad signature");
    const out = new Uint8Array(32);
    out.set(v, 32 - v.length);
    return out;
  };
  if (der[0] !== 48 || der[1] !== der.length - 2) throw new Error("bad signature");
  const r = number(), s = number();
  if (at2 !== der.length) throw new Error("bad signature");
  return new Uint8Array([...r, ...s]);
}
var importKey = (spki, alg) => crypto.subtle.importKey("spki", spki, ALGS[alg], false, ["verify"]);
function checkClient(bytes2, type, challenge, origin) {
  const c = JSON.parse(new TextDecoder().decode(bytes2));
  if (c.type !== type || c.challenge !== challenge || c.origin !== origin || c.crossOrigin === true) throw new Error("not for this page");
}
async function checkDevice(auth, host, flags) {
  if (auth.length < 37 || !same(auth.slice(0, 32), await hash(host)) || (auth[32] & flags) !== flags) throw new Error("not checked by the device");
  return new DataView(auth.buffer, auth.byteOffset).getUint32(33);
}
function deviceName(agent) {
  const a = String(agent || "");
  return /iPhone/.test(a) ? "iPhone" : /iPad/.test(a) ? "iPad" : /Android/.test(a) ? "Android device" : /CrOS/.test(a) ? "Chromebook" : /Windows/.test(a) ? "Windows computer" : /Macintosh/.test(a) ? "Mac" : /Linux/.test(a) ? "Linux computer" : "Passkey";
}
var ready9 = false;
async function ensure2(env) {
  if (ready9) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS passkeys (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, public_key TEXT NOT NULL, alg INTEGER NOT NULL, uses INTEGER NOT NULL, name TEXT NOT NULL, created_at INTEGER NOT NULL, last_used_at INTEGER)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_passkeys_user ON passkeys(user_id)"),
    // Each question for a device works once. user_id: who is adding a passkey, or 0 for a log-in.
    env.DB.prepare("CREATE TABLE IF NOT EXISTS passkey_asks (ask_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, until INTEGER NOT NULL)")
  ]);
  ready9 = true;
}
var AGAIN = "That didn\u2019t work. Please press the passkey button again.";
var UNKNOWN = "That passkey doesn\u2019t belong to a CheckBlitz account any more. Log in with your password, and add a new one in Settings.";
function passkeys({ now: now2, json: json2, err: err2, readJson: readJson2, shortHash: shortHash2, randomBytes: randomBytes2, getCookie: getCookie2, currentUser: currentUser2, confirmPassword: confirmPassword2, countTry: countTry2, uncount: uncount2, networkOf: networkOf2, logIn: logIn2, ensureNotices: ensureNotices2, NO_PASSWORD: NO_PASSWORD2 }) {
  const handleOf = async (userId) => encode(await hash("passkey-player:" + userId));
  async function ask(env, userId) {
    const challenge = encode(randomBytes2(32)), t = now2();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM passkey_asks WHERE until < ?").bind(t),
      env.DB.prepare("INSERT INTO passkey_asks (ask_hash, user_id, until) VALUES (?, ?, ?)").bind(encode(await hash(challenge)), userId, t + WORKS_FOR)
    ]);
    return { challenge, headers: { "set-cookie": `${COOKIE}=${challenge}; Path=/api/passkey; HttpOnly; Secure; SameSite=Strict; Max-Age=${WORKS_FOR / 1e3}` } };
  }
  async function asked(request, env, userId) {
    const challenge = getCookie2(request, COOKIE);
    if (!challenge) return null;
    const used = await env.DB.prepare("DELETE FROM passkey_asks WHERE ask_hash = ? AND user_id = ? AND until > ? RETURNING until").bind(encode(await hash(challenge)), userId, now2()).first();
    return used ? challenge : null;
  }
  const notice = (env, userId, title, body) => env.DB.prepare("INSERT INTO notices (user_id, kind, title, body, created_at) VALUES (?, 'passkey', ?, ?, ?)").bind(userId, title, body, now2());
  async function startLogin(request, env) {
    const t = now2(), key = "pk:" + await shortHash2("passkey:" + networkOf2(request));
    if ((await countTry2(env, [key], t, STARTS_MS))[0] > STARTS) {
      await uncount2(env, [key], t);
      return err2("Too many attempts. Try again in a few minutes.", 429);
    }
    const { challenge, headers } = await ask(env, 0);
    return json2({ challenge, rpId: new URL(request.url).hostname }, 200, headers);
  }
  async function login2(request, env) {
    const b = await readJson2(request), { origin, hostname } = new URL(request.url);
    const challenge = await asked(request, env, 0);
    if (!challenge) return err2(AGAIN, 403);
    let id, client, auth, signature;
    try {
      id = encode(decode(b.id, 1400));
      client = decode(b.client, 4e3);
      auth = decode(b.auth, 4e3);
      signature = decode(b.signature, 2e3);
      checkClient(client, "webauthn.get", challenge, origin);
    } catch (e) {
      return err2(AGAIN, 403);
    }
    const k = await env.DB.prepare("SELECT k.public_key, k.alg, k.uses, u.id, u.username, u.role, u.disabled FROM passkeys k JOIN users u ON u.id = k.user_id WHERE k.id = ?").bind(id).first();
    if (!k) return json2({ error: UNKNOWN, unknown: true }, 403);
    let uses;
    try {
      uses = await checkDevice(auth, hostname, PRESENT | VERIFIED);
      if (b.player && b.player !== await handleOf(k.id)) throw new Error("another player");
      const how = k.alg === -7 ? { name: "ECDSA", hash: "SHA-256" } : ALGS[k.alg], signed = new Uint8Array([...auth, ...await hash(client)]);
      if (!await crypto.subtle.verify(how, await importKey(decode(k.public_key, 4e3), k.alg), k.alg === -7 ? rawSignature(signature) : signature, signed)) throw new Error("wrong signature");
    } catch (e) {
      return err2(AGAIN, 403);
    }
    if (k.disabled) return err2("This account has been disabled.", 403);
    const counted = await env.DB.prepare("UPDATE passkeys SET uses = ?1, last_used_at = ?2 WHERE id = ?3 AND (uses < ?1 OR (uses = 0 AND ?1 = 0))").bind(uses, now2(), id).run();
    if (!counted.meta.changes) return err2(AGAIN, 403);
    const net = "pk:" + await shortHash2("passkey:" + networkOf2(request));
    await env.DB.prepare("DELETE FROM recover_log WHERE rowid = (SELECT MAX(rowid) FROM recover_log WHERE k = ?)").bind(net).run();
    return logIn2(request, env, k);
  }
  async function mine(env, user) {
    const [{ results }, u] = await Promise.all([
      env.DB.prepare("SELECT id, name, created_at AS added, last_used_at AS used FROM passkeys WHERE user_id = ? ORDER BY created_at").bind(user.id).all(),
      env.DB.prepare("SELECT password_hash != ? AS password FROM users WHERE id = ?").bind(NO_PASSWORD2, user.id).first()
    ]);
    return json2({ on: true, keys: results, password: !!u.password });
  }
  const password = (env, user, b) => confirmPassword2(env, user.id, String(b.password || ""), "That password is not right.");
  const FULL2 = `You already have ${KEYS_EACH} passkeys, and that is the most. Remove one first.`;
  async function startAdd(request, env, user) {
    const wrong = await password(env, user, await readJson2(request));
    if (wrong) return wrong;
    const { results } = await env.DB.prepare("SELECT id FROM passkeys WHERE user_id = ?").bind(user.id).all();
    if (results.length >= KEYS_EACH) return err2(FULL2, 409);
    const { challenge, headers } = await ask(env, user.id);
    return json2({ challenge, rpId: new URL(request.url).hostname, player: await handleOf(user.id), username: user.username, algs: Object.keys(ALGS).map(Number).sort((a, b) => b - a), have: results.map((r) => r.id) }, 200, headers);
  }
  async function add(request, env, user) {
    const b = await readJson2(request), { origin, hostname } = new URL(request.url);
    const challenge = await asked(request, env, user.id);
    if (!challenge) return err2(AGAIN, 403);
    let id, uses, key;
    try {
      checkClient(decode(b.client, 4e3), "webauthn.create", challenge, origin);
      const auth = decode(b.auth, 8e3);
      uses = await checkDevice(auth, hostname, PRESENT | VERIFIED | HAS_KEY);
      const n = auth[53] * 256 + auth[54];
      if (!n || n > 1023 || auth.length < 55 + n) throw new Error("no key");
      id = encode(auth.slice(55, 55 + n));
      if (!Object.hasOwn(ALGS, b.alg)) throw new Error("unknown kind of key");
      key = decode(b.key, 4e3);
      await importKey(key, b.alg);
    } catch (e) {
      return err2(AGAIN, 403);
    }
    await ensureNotices2(env);
    const t = now2(), name = deviceName(request.headers.get("user-agent"));
    const made = await env.DB.prepare("INSERT OR IGNORE INTO passkeys (id, user_id, public_key, alg, uses, name, created_at) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE (SELECT COUNT(*) FROM passkeys WHERE user_id = ?2) < ?8").bind(id, user.id, encode(key), Number(b.alg), uses, name, t, KEYS_EACH).run();
    if (!made.meta.changes) return err2("This passkey could not be added. Please try again.", 409);
    await notice(env, user.id, "You can now log in with a passkey", "If you didn\u2019t add one, remove it in Settings and change your password.").run();
    return json2({ ok: true });
  }
  async function remove(request, env, user) {
    const b = await readJson2(request), wrong = await password(env, user, b);
    if (wrong) return wrong;
    await ensureNotices2(env);
    const gone = await env.DB.prepare("DELETE FROM passkeys WHERE id = ? AND user_id = ?").bind(String(b.id || ""), user.id).run();
    if (gone.meta.changes) await notice(env, user.id, "A passkey was removed from your account", "If that wasn\u2019t you, change your password in Settings.").run();
    return json2({ ok: true });
  }
  return async function passkeyApi2(request, env, path) {
    const what = path.slice("/api/passkey".length), post = request.method === "POST", gone = () => err2("Not found.", 404);
    if (what === "" && !post) return json2({ on: passkeysOn(env) });
    if (!passkeysOn(env)) return what === "/mine" && !post ? json2({ on: false }) : gone();
    const act = post ? { "/start": startLogin, "/login": login2, "/new": startAdd, "/add": add, "/remove": remove }[what] : what === "/mine" ? (request2, env2, user2) => mine(env2, user2) : null;
    if (!act) return gone();
    await ensure2(env);
    if (act === startLogin || act === login2) return act(request, env);
    const user = await currentUser2(request, env);
    return user ? act(request, env, user) : err2("Not logged in.", 401);
  };
}

// ../src/reset-email.js
var FROM = "CheckBlitz <no-reply@checkblitz.com>";
var SITE = "https://checkblitz.com";
var MINUTE2 = 6e4;
var HOUR2 = 60 * MINUTE2;
var DAY15 = 24 * HOUR2;
var WORKS_FOR2 = 30 * MINUTE2;
var CODE_TRIES = 5;
var ACCOUNTS_EACH = 5;
var CODES_A_DAY = 5;
var LINKS_AN_HOUR = 3;
var LINKS_A_DAY = 6;
var ASKS_AN_HOUR = 30;
var EMAILS_A_DAY = 95;
var CODES_A_DAY_ALL = 60;
var FROM_ONE_NETWORK = 20;
var resetMode = (env) => (env.RESET_EMAILS === "on" || env.RESET_EMAILS === "test") && env.RESEND_API_KEY ? env.RESET_EMAILS : "";
function cleanEmail(text3) {
  const e = String(text3 || "").trim();
  return e.length <= 120 && /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@([A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/.test(e) ? e.toLowerCase() : "";
}
var hintOf = (email) => email[0] + "\u2022\u2022\u2022" + email.slice(email.lastIndexOf("@"));
var codeEmail = (username, code) => ({
  subject: "Your CheckBlitz code",
  text: `Hello,

The code is ${code}

It works for 30 minutes. Type it in on the CheckBlitz page where you asked for it.

The player ${username} wants to use this email address for one thing: choosing a new password if they forget theirs. We never send news or ads. If this is your child's account, please check that this is fine with you before you give them the code.

If you don't know what this is about, you don't need to do anything. Without the code, your address won't be used.

CheckBlitz
https://checkblitz.com
`
});
var linkEmail = (links) => ({
  subject: "Choose a new CheckBlitz password",
  text: `Hello,

Someone, probably you, forgot a CheckBlitz password. ${links.length > 1 ? "This email address belongs to more than one account. Open the link of the right one" : "Open this link"} to choose a new password:

${links.map((l) => `${l.username}:
${l.url}`).join("\n\n")}

${links.length > 1 ? "Each link works" : "The link works"} once, for the next 30 minutes. Please don't send it to anyone.

If nobody asked for this, you don't need to do anything. The password stays the same.

CheckBlitz
https://checkblitz.com
`
});
var ready10 = false;
async function ensure3(env) {
  if (ready10) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS account_emails (user_id INTEGER PRIMARY KEY, email_hash TEXT NOT NULL, hint TEXT NOT NULL, created_at INTEGER NOT NULL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_account_emails_hash ON account_emails(email_hash)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS email_codes (user_id INTEGER PRIMARY KEY, email_hash TEXT NOT NULL, hint TEXT NOT NULL, code_hash TEXT NOT NULL, until INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0)"),
    // salt: the account's password salt when the link was made. Any new password changes it, and with that every older link stops working.
    env.DB.prepare("CREATE TABLE IF NOT EXISTS reset_links (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, salt TEXT NOT NULL, until INTEGER NOT NULL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_reset_links_user ON reset_links(user_id)")
  ]);
  ready10 = true;
}
async function resetCleanup(env, t) {
  await ensure3(env);
  await env.DB.batch([env.DB.prepare("DELETE FROM email_codes WHERE until < ?").bind(t), env.DB.prepare("DELETE FROM reset_links WHERE until < ?").bind(t)]);
}
function resetEmails({ now: now2, json: json2, err: err2, readJson: readJson2, sha256: sha2562, shortHash: shortHash2, hashPassword: hashPassword2, randomBytes: randomBytes2, confirmPassword: confirmPassword2, countTry: countTry2, uncount: uncount2, networkOf: networkOf2, startSession: startSession2, adoptFriendGames: adoptFriendGames2, clearTries: clearTries2, ensureNotices: ensureNotices2, logError: logError2 }) {
  const emailHash = async (email) => (await hashPassword2(email, btoa("checkblitz-email"))).hash;
  const letters = (bytes2) => btoa(String.fromCharCode(...bytes2)).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" })[c]);
  const log = (env, what, e) => logError2(env, "server", "email: " + what, [e && e.code, String(e && e.message || e).replace(/\S+@\S+/g, "(address)")].filter(Boolean).join(" "));
  const LATER = "We can\u2019t send emails right now. Please try again later.";
  async function send(env, to, mail) {
    const ask = {
      method: "POST",
      body: JSON.stringify({ from: FROM, to: [to], ...mail, headers: { "Auto-Submitted": "auto-generated", "X-Auto-Response-Suppress": "All" } }),
      // Resend turns requests without a User-Agent away. With the same Idempotency-Key, a second try never sends a second email.
      headers: { authorization: "Bearer " + env.RESEND_API_KEY.trim(), "content-type": "application/json", "user-agent": "CheckBlitz/1.0", "idempotency-key": crypto.randomUUID() }
    };
    for (let again = true; ; again = false) {
      let r, why = {};
      try {
        r = await fetch((env.TEST_RESEND || "https://api.resend.com") + "/emails", { ...ask, signal: AbortSignal.timeout(1e4) });
        if (r.ok) return;
        why = await r.json().catch(() => ({}));
      } catch (e) {
        if (!again) throw e;
      }
      if (again && (!r || r.status >= 500 || why.name === "rate_limit_exceeded")) {
        await new Promise((ok) => setTimeout(ok, 1e3));
        continue;
      }
      throw Object.assign(new Error(why.message || "no reason given"), { code: `${r.status} ${why.name || ""}`.trim(), badAddress: r.status === 422 });
    }
  }
  async function tooMany(env, limits) {
    const t = now2(), keys = limits.map((l) => l[0]);
    let over = false;
    for (const [key, limit, ms] of limits) if ((await countTry2(env, [key], t, ms))[0] > limit) over = true;
    if (over) await uncount2(env, keys, t);
    return over;
  }
  const mayUse = (env, user) => !!user && (resetMode(env) === "on" || resetMode(env) === "test" && user.role === "admin");
  async function view2(env, user) {
    if (!mayUse(env, user)) return json2({ on: false });
    await ensure3(env);
    const [mine, code] = await Promise.all([
      env.DB.prepare("SELECT hint FROM account_emails WHERE user_id = ?").bind(user.id).first(),
      env.DB.prepare("SELECT hint FROM email_codes WHERE user_id = ? AND until > ? AND tries < ?").bind(user.id, now2(), CODE_TRIES).first()
    ]);
    return json2({ on: true, hint: mine ? mine.hint : "", waiting: code ? code.hint : "" });
  }
  async function add(request, env, user) {
    const b = await readJson2(request), email = cleanEmail(b.email);
    if (!email) return err2("That email address doesn\u2019t look right.");
    const wrong = await confirmPassword2(env, user.id, String(b.password || ""), "That password is not right.");
    if (wrong) return wrong;
    if (await tooMany(env, [["ec:" + user.id, CODES_A_DAY, DAY15], ["ea:" + await shortHash2("mail:" + email), CODES_A_DAY, DAY15], ["en:" + await shortHash2("codes:" + networkOf2(request)), FROM_ONE_NETWORK, DAY15], ["mail:codes", CODES_A_DAY_ALL, DAY15], ["mail:all", EMAILS_A_DAY, DAY15]])) return err2("Too many codes were sent today. Please try again tomorrow.", 429);
    await ensure3(env);
    const code = String(new DataView(randomBytes2(4).buffer).getUint32(0) % 1e6).padStart(6, "0"), hint = hintOf(email);
    await env.DB.prepare("INSERT OR REPLACE INTO email_codes (user_id, email_hash, hint, code_hash, until, tries) VALUES (?, ?, ?, ?, ?, 0)").bind(user.id, await emailHash(email), hint, await sha2562(`email-code:${user.id}:${code}`), now2() + WORKS_FOR2).run();
    try {
      await send(env, email, codeEmail(user.username, code));
    } catch (e) {
      await env.DB.prepare("DELETE FROM email_codes WHERE user_id = ?").bind(user.id).run();
      await log(env, "code not sent", e);
      return e && e.badAddress ? err2("We couldn\u2019t send an email to that address. Please check it.") : err2(LATER, 503);
    }
    return json2({ ok: true, waiting: hint });
  }
  const notice = (env, user, title) => env.DB.prepare("INSERT INTO notices (user_id, kind, title, body, created_at) VALUES (?, 'email', ?, ?, ?)").bind(user.id, title, "If that wasn\u2019t you, change your password in Settings.", now2());
  async function confirm(request, env, user) {
    const code = String((await readJson2(request)).code || "").replace(/\s/g, "");
    await ensure3(env);
    await ensureNotices2(env);
    const c = await env.DB.prepare("UPDATE email_codes SET tries = tries + 1 WHERE user_id = ? AND until > ? AND tries < ? RETURNING email_hash, hint, code_hash, tries").bind(user.id, now2(), CODE_TRIES).first();
    if (!c) return err2("That code doesn\u2019t work any more. Please ask for a new one.", 410);
    if (c.code_hash !== await sha2562(`email-code:${user.id}:${code}`)) return c.tries < CODE_TRIES ? err2("That is not the right code.", 403) : err2("That is not the right code. Please ask for a new one.", 410);
    const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM account_emails WHERE email_hash = ? AND user_id != ?").bind(c.email_hash, user.id).first();
    if (n >= ACCOUNTS_EACH) return err2(`${ACCOUNTS_EACH} accounts already use this email address, and that is the most.`, 409);
    await env.DB.batch([
      env.DB.prepare("INSERT OR REPLACE INTO account_emails (user_id, email_hash, hint, created_at) VALUES (?, ?, ?, ?)").bind(user.id, c.email_hash, c.hint, now2()),
      env.DB.prepare("DELETE FROM email_codes WHERE user_id = ?").bind(user.id),
      env.DB.prepare("DELETE FROM reset_links WHERE user_id = ?").bind(user.id),
      // those went to the address before this one
      notice(env, user, `Your account now has an email address: ${c.hint}`)
    ]);
    return json2({ ok: true, hint: c.hint });
  }
  async function remove(request, env, user) {
    const wrong = await confirmPassword2(env, user.id, String((await readJson2(request)).password || ""), "That password is not right.");
    if (wrong) return wrong;
    await ensure3(env);
    await ensureNotices2(env);
    const had = await env.DB.prepare("SELECT 1 FROM account_emails WHERE user_id = ?").bind(user.id).first();
    await env.DB.batch([
      ...["account_emails", "email_codes", "reset_links"].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(user.id)),
      ...had ? [notice(env, user, "The email address was removed from your account")] : []
    ]);
    return json2({ ok: true });
  }
  async function forgot(request, env, later) {
    const email = cleanEmail((await readJson2(request)).email);
    if (!email) return err2("That email address doesn\u2019t look right.");
    if (await tooMany(env, [["fn:" + await shortHash2("forgot:" + networkOf2(request)), ASKS_AN_HOUR, HOUR2], ["fa:" + await shortHash2("mail:" + email), LINKS_AN_HOUR, HOUR2]])) return err2("Too many tries. Please wait an hour and try again.", 429);
    const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM recover_log WHERE k = 'mail:all' AND t > ?").bind(now2() - DAY15).first();
    if (n >= EMAILS_A_DAY) return err2("We can\u2019t send any more emails today. Please use your recovery code, or try again tomorrow.", 503);
    later(sendLinks(request, env, email).catch((e) => log(env, "reset link not sent", e)));
    return json2({ ok: true });
  }
  async function sendLinks(request, env, email) {
    await ensure3(env);
    const { results } = await env.DB.prepare("SELECT u.id, u.username, u.password_salt AS salt FROM account_emails a JOIN users u ON u.id = a.user_id WHERE a.email_hash = ? AND u.disabled = 0 ORDER BY u.username LIMIT ?").bind(await emailHash(email), ACCOUNTS_EACH).all();
    if (!results.length) return;
    if (await tooMany(env, [["fd:" + await shortHash2("mail:" + email), LINKS_A_DAY, DAY15], ["fs:" + await shortHash2("forgot:" + networkOf2(request)), FROM_ONE_NETWORK, DAY15], ["mail:all", EMAILS_A_DAY, DAY15]])) throw new Error("a daily limit was reached");
    const links = results.map((u) => ({ ...u, token: letters(randomBytes2(32)) })), until = now2() + WORKS_FOR2, site = env.TEST_RESEND ? new URL(request.url).origin : SITE;
    await env.DB.batch(await Promise.all(links.map(async (l) => env.DB.prepare("INSERT INTO reset_links (token_hash, user_id, salt, until) VALUES (?, ?, ?, ?)").bind(await sha2562("reset:" + l.token), l.id, l.salt, until))));
    await send(env, email, linkEmail(links.map((l) => ({ username: l.username, url: `${site}/reset-password#${l.token}` }))));
  }
  const GONE2 = "This link doesn\u2019t work any more. Links work once, for 30 minutes. Please ask for a new one.";
  const LINK = "FROM reset_links l JOIN users u ON u.id = l.user_id AND u.password_salt = l.salt AND u.disabled = 0 WHERE l.token_hash = ? AND l.until > ?";
  async function look(request, env) {
    const token = String((await readJson2(request)).token || "");
    await ensure3(env);
    const u = await env.DB.prepare("SELECT u.username " + LINK).bind(await sha2562("reset:" + token), now2()).first();
    return u ? json2({ username: u.username }) : err2(GONE2, 410);
  }
  async function reset(request, env) {
    const b = await readJson2(request), password = String(b.password || ""), t = now2();
    if (password.length < 8) return err2("The new password must be at least 8 characters.");
    if (password.length > 200) return err2("The new password can\u2019t be longer than 200 characters.");
    await ensure3(env);
    const link = await sha2562("reset:" + String(b.token || ""));
    const u = await env.DB.prepare("SELECT u.id, u.username, u.role " + LINK).bind(link, t).first();
    if (!u) return err2(GONE2, 410);
    const fresh = await hashPassword2(password);
    const [done] = await env.DB.batch([
      env.DB.prepare("UPDATE users SET password_hash = ?1, password_salt = ?2, failed_logins = 0, locked_until = NULL, last_login_at = ?3 WHERE id = ?4 AND disabled = 0 AND EXISTS (SELECT 1 FROM reset_links l WHERE l.token_hash = ?5 AND l.until > ?3 AND l.user_id = users.id AND l.salt = users.password_salt)").bind(fresh.hash, fresh.salt, t, u.id, link),
      // Every device is logged out, in case someone else knew the old password. This one logs in again below.
      env.DB.prepare("DELETE FROM sessions WHERE user_id = ?1 AND (SELECT password_salt FROM users WHERE id = ?1) = ?2").bind(u.id, fresh.salt),
      env.DB.prepare("DELETE FROM reset_links WHERE user_id = ?1 AND (SELECT password_salt FROM users WHERE id = ?1) = ?2").bind(u.id, fresh.salt)
    ]);
    if (!done.meta.changes) return err2(GONE2, 410);
    await clearTries2(env, u);
    await adoptFriendGames2(env, request, u.id);
    return json2({ ok: true, user: u }, 200, { "set-cookie": await startSession2(env, u.id) });
  }
  return async function resetApi2(request, env, path, currentUser2, later) {
    const what = path.slice("/api/reset-email".length), post = request.method === "POST", gone = () => err2("Not found.", 404);
    if (what === "" && !post) return json2({ on: resetMode(env) });
    if (what === "/mine" && !post) return view2(env, await currentUser2());
    if (!resetMode(env) || !post) return gone();
    if (what === "/forgot") return forgot(request, env, later);
    if (what === "/look") return look(request, env);
    if (what === "/reset") return reset(request, env);
    const act = { "/add": add, "/confirm": confirm, "/remove": remove }[what];
    if (!act) return gone();
    const user = await currentUser2();
    return !user ? err2("Not logged in.", 401) : mayUse(env, user) ? act(request, env, user) : gone();
  };
}

// ../src/mistake-cards.js
var CARDS_A_DAY = 3;
var CARD_DAYS = [1, 7, 30];
var LEARNED = 5;
function answered(box, ok) {
  if (!ok) return { box: 0, days: CARD_DAYS[0] };
  return box + 1 < CARD_DAYS.length ? { box: box + 1, days: CARD_DAYS[box + 1] } : { box: LEARNED, days: 0 };
}

// ../src/worker.js
var SESSION_COOKIE = "rr_session";
var SESSION_DAYS = 30;
var PBKDF2_ITERATIONS = 2e4;
var MAX_FAILED = 10;
var LOCK_MINUTES = 15;
var CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var now = () => Date.now();
var json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
var err = (message, status = 400) => json({ error: message }, status);
var redirect = (to, headers = {}) => new Response(null, { status: 302, headers: { location: to, "cache-control": "no-store", ...headers } });
function b64(bytes2) {
  let s = "";
  for (const b of new Uint8Array(bytes2)) s += String.fromCharCode(b);
  return btoa(s);
}
function unb64(str2) {
  return Uint8Array.from(atob(str2), (c) => c.charCodeAt(0));
}
function randomBytes(n) {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return a;
}
async function sha256(text3) {
  return b64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text3)));
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i];
  return r === 0;
}
async function hashPassword(password, saltB64, iterations = PBKDF2_ITERATIONS) {
  const salt = saltB64 ? unb64(saltB64) : randomBytes(16);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return { hash: iterations + "$" + b64(bits), salt: b64(salt) };
}
var NO_PASSWORD = "none";
async function checkPassword(password, stored, saltB64) {
  if (stored === NO_PASSWORD) {
    await hashPassword(password);
    return false;
  }
  const [it, h] = String(stored).includes("$") ? String(stored).split("$") : ["100000", stored];
  const { hash: hash2 } = await hashPassword(password, saltB64, parseInt(it, 10));
  return safeEqual(unb64(hash2.split("$")[1]), unb64(h));
}
function makeCode() {
  const r = randomBytes(8);
  let s = "";
  for (const b of r) s += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return s.slice(0, 4) + "-" + s.slice(4);
}
var normCode = (c) => String(c || "").trim().toUpperCase().replace(/\s+/g, "");
function getCookie(request, name) {
  const h = request.headers.get("cookie") || "";
  for (const part2 of h.split(";")) {
    const [k, ...v] = part2.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}
function sessionCookie(token, maxAgeSec) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSec}`;
}
async function readJson(request) {
  const ct = request.headers.get("content-type") || "";
  if (!ct.includes("application/json")) throw new Error("Expected JSON");
  let b;
  try {
    b = await request.json();
  } catch (e) {
    throw new Error("Expected JSON");
  }
  if (!b || typeof b !== "object") throw new Error("Expected JSON");
  return b;
}
function sameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  return origin === new URL(request.url).origin;
}
async function confirmPassword(env, userId, password, wrong) {
  const t = now(), key = "p:" + userId, [tries] = await countTry(env, [key], t, LOCK_MINUTES * 6e4);
  if (tries > MAX_FAILED) {
    await uncount(env, [key], t);
    return err("Too many attempts. Try again in a few minutes.", 429);
  }
  const u = await env.DB.prepare("SELECT password_hash, password_salt FROM users WHERE id = ?").bind(userId).first();
  if (u.password_hash === NO_PASSWORD) return err("Your account has no password yet. Choose one in Settings first.", 403);
  if (!await checkPassword(password, u.password_hash, u.password_salt)) return err(wrong, 403);
  await env.DB.prepare("DELETE FROM recover_log WHERE k = ?").bind(key).run();
  return null;
}
async function currentUser(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const th = await sha256(token);
  const row2 = await env.DB.prepare(
    `SELECT u.id, u.username, u.role, u.disabled, u.created_at, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`
  ).bind(th).first();
  if (!row2) return null;
  if (row2.disabled || row2.expires_at < now()) {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(th).run();
    return null;
  }
  return { id: row2.id, username: row2.username, role: row2.role, joined: row2.created_at };
}
async function startSession(env, userId) {
  const token = b64(randomBytes(32)).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" })[c]);
  const t = now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(t),
    env.DB.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(await sha256(token), userId, t, t + SESSION_DAYS * 864e5)
  ]);
  return sessionCookie(token, SESSION_DAYS * 86400);
}
var TRIES_LOG = "CREATE TABLE IF NOT EXISTS recover_log (k TEXT NOT NULL, t INTEGER NOT NULL)";
var triesReady = false;
var shortHash = async (text3) => (await sha256(text3)).slice(0, 24);
function networkOf(request) {
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.split("::"), a = head.split(":").filter(Boolean), b = (tail || "").split(":").filter(Boolean);
  return (tail === void 0 ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b]).slice(0, 4).join(":");
}
async function countTry(env, keys, t, ms) {
  if (!triesReady) {
    await env.DB.batch([env.DB.prepare(TRIES_LOG), env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_recover_log ON recover_log(k, t)")]);
    triesReady = true;
  }
  const list = JSON.stringify(keys);
  const [, , { results }] = await env.DB.batch([
    env.DB.prepare("DELETE FROM recover_log WHERE t < ?").bind(t - 864e5),
    env.DB.prepare("INSERT INTO recover_log (k, t) SELECT value, ? FROM json_each(?)").bind(t, list),
    env.DB.prepare("SELECT k, COUNT(*) AS n FROM recover_log WHERE t > ? AND k IN (SELECT value FROM json_each(?)) GROUP BY k").bind(t - ms, list)
  ]);
  return keys.map((k) => (results.find((r) => r.k === k) || { n: 0 }).n);
}
var uncount = (env, keys, t) => env.DB.prepare("DELETE FROM recover_log WHERE rowid IN (SELECT MAX(rowid) FROM recover_log WHERE t = ? AND k IN (SELECT value FROM json_each(?)) GROUP BY k)").bind(t, JSON.stringify(keys)).run();
var SIGNUPS_AN_HOUR = 10;
var SIGNUPS_A_DAY = 72;
var SIGNUPS_A_DAY_ALL = 300;
async function openAccount(env, request, body, username, { hash: hash2, salt }, googleId = null) {
  const t = now();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS signup_log (ip_hash TEXT NOT NULL, t INTEGER NOT NULL)").run();
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const ipHash = (await sha256("signup:" + ip)).slice(0, 32);
  const took = await env.DB.prepare("INSERT INTO signup_log (ip_hash, t) SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM signup_log WHERE ip_hash = ?1 AND t > ?3) < ?4 AND (SELECT COUNT(*) FROM signup_log WHERE ip_hash = ?1 AND t > ?5) < ?6").bind(ipHash, t, t - 3600 * 1e3, SIGNUPS_AN_HOUR, t - 86400 * 1e3, SIGNUPS_A_DAY).run();
  const giveBack = () => env.DB.prepare("DELETE FROM signup_log WHERE rowid = ?").bind(took.meta.last_row_id).run();
  if (!took.meta.changes) {
    const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM signup_log WHERE ip_hash = ? AND t > ?").bind(ipHash, t - 86400 * 1e3).first();
    return err(n >= SIGNUPS_A_DAY ? "Lots of people are signing up today. Please try again tomorrow." : "Too many new accounts from your network. Please try again in an hour.", 429);
  }
  const day = await env.DB.prepare("SELECT COUNT(*) AS n FROM signup_log WHERE t > ?").bind(t - 86400 * 1e3).first();
  if (day && day.n > SIGNUPS_A_DAY_ALL) {
    await giveBack();
    return err("Lots of people are signing up today. Please try again tomorrow.", 429);
  }
  let userId;
  try {
    const [res] = await env.DB.batch([
      env.DB.prepare("INSERT INTO users (username, password_hash, password_salt, role, invite_code, created_at, last_login_at) VALUES (?, ?, ?, ?, NULL, ?, ?)").bind(username, hash2, salt, "player", t, t),
      ...googleId ? [env.DB.prepare("INSERT INTO google_accounts (google_id, user_id, created_at) SELECT ?, id, ? FROM users WHERE username = ?").bind(googleId, t, username)] : []
    ]);
    userId = res.meta.last_row_id;
  } catch (e) {
    await giveBack();
    return err(/google_accounts/.test(e && e.message) ? GOOGLE_AGAIN : "That username is already taken.");
  }
  await env.DB.prepare("DELETE FROM signup_log WHERE t < ?").bind(t - 2 * 86400 * 1e3).run();
  await startTrial(env, userId);
  await afterSignup(env, request, body, userId);
  await adoptFriendGames(env, request, userId);
  const cookie = await startSession(env, userId);
  return json({ ok: true, recoveryCode: await newRecoveryCode(env, userId), user: { id: userId, username, role: "player" } }, 200, { "set-cookie": cookie });
}
async function signup(request, env) {
  const body = await readJson(request);
  const username = String(body.username || "").trim();
  const password = String(body.password || "");
  const code = normCode(body.code);
  if (!/^[A-Za-z0-9_-]{3,20}$/.test(username)) return err("Username must be 3\u201320 letters, numbers, _ or -.");
  if (password.length < 8) return err("Password must be at least 8 characters.");
  if (password.length > 200) return err("Password can\u2019t be longer than 200 characters.");
  if (body.website) return err("Sign-up failed.");
  const invite = code ? await env.DB.prepare("SELECT role FROM invite_codes WHERE code = ?").bind(code).first() : null;
  const bad = nameProblem(username, !!invite && invite.role === "admin");
  if (bad) return err(bad);
  if (await nameTaken(env, username)) return err("That username is already taken.");
  const t = now();
  if (!code) return openAccount(env, request, body, username, await hashPassword(password));
  const claim = await env.DB.prepare(
    `UPDATE invite_codes SET uses = uses + 1 WHERE code = ? AND revoked = 0 AND uses < max_uses AND (expires_at IS NULL OR expires_at > ?)`
  ).bind(code, t).run();
  if (!invite || !claim.meta || claim.meta.changes !== 1) return err("That invite code is not valid, already used, or expired.");
  const { hash: hash2, salt } = await hashPassword(password);
  let userId;
  try {
    const res = await env.DB.prepare(
      "INSERT INTO users (username, password_hash, password_salt, role, invite_code, created_at, last_login_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).bind(username, hash2, salt, invite.role, code, t, t).run();
    userId = res.meta.last_row_id;
  } catch (e) {
    await env.DB.prepare("UPDATE invite_codes SET uses = uses - 1 WHERE code = ? AND uses > 0").bind(code).run();
    return err("That username is already taken.");
  }
  await startTrial(env, userId);
  await afterSignup(env, request, body, userId);
  await adoptFriendGames(env, request, userId);
  const cookie = await startSession(env, userId);
  return json({ ok: true, recoveryCode: await newRecoveryCode(env, userId), user: { id: userId, username, role: invite.role } }, 200, { "set-cookie": cookie });
}
async function login(request, env) {
  const body = await readJson(request);
  const username = String(body.username || "").trim();
  const password = String(body.password || "");
  const generic = "Wrong username or password.";
  if (!username || !password) return err(generic, 401);
  const t = now(), net = await shortHash("login:" + networkOf(request)), name = await shortHash("name:" + username.toLowerCase());
  const here = `l:${net}:${name}`, all = [`l:${net}`, `n:${name}`];
  const [tries, netTries, nameTries] = await countTry(env, [here, ...all], t, LOCK_MINUTES * 6e4);
  if (tries > (nameTries > 60 ? 3 : MAX_FAILED) || netTries > 60) {
    await uncount(env, [here, ...all], t);
    return err("Too many attempts. Try again in a few minutes.", 429);
  }
  const u = await env.DB.prepare("SELECT * FROM users WHERE username = ?").bind(username).first();
  if (!u) {
    await hashPassword(password);
    return err(generic, 401);
  }
  if (!await checkPassword(password, u.password_hash, u.password_salt)) return err(generic, 401);
  await env.DB.prepare("DELETE FROM recover_log WHERE k IN (?, ?)").bind(here, "p:" + u.id).run();
  await uncount(env, all, t);
  if (u.disabled) return err("This account has been disabled.", 403);
  if (body.google) {
    const { googleId, bad } = await googleAccount(request, env, body.google), no2 = bad || await connectGoogle(env, u.id, googleId);
    if (no2) return no2;
  }
  return logIn(request, env, u);
}
var clearTries = async (env, u) => env.DB.prepare("DELETE FROM recover_log WHERE k = ?1 OR k LIKE 'l:%:' || ?2").bind("p:" + u.id, await shortHash("name:" + u.username.toLowerCase())).run();
async function logIn(request, env, u) {
  await env.DB.prepare("UPDATE users SET failed_logins = 0, locked_until = NULL, last_login_at = ? WHERE id = ?").bind(now(), u.id).run();
  await adoptFriendGames(env, request, u.id);
  const cookie = await startSession(env, u.id);
  return json({ ok: true, user: { id: u.id, username: u.username, role: u.role } }, 200, { "set-cookie": cookie });
}
var GOOGLE_TABLE = "CREATE TABLE IF NOT EXISTS google_accounts (google_id TEXT PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE, created_at INTEGER NOT NULL)";
var GOOGLE_AGAIN = "Please press the Google button again.";
var GOOGLE_COOKIE = "cb_google";
var googleTable = false;
async function ensureGoogle(env) {
  if (googleTable) return;
  await env.DB.prepare(GOOGLE_TABLE).run();
  googleTable = true;
}
var googleNonce = (secret) => sha256("google-nonce:" + secret);
async function googleInfo(request, env) {
  if (!env.GOOGLE_CLIENT_ID) return json({ clientId: "" });
  await ensureGoogle(env);
  const user = await currentUser(request, env);
  const old = getCookie(request, GOOGLE_COOKIE), secret = /^[A-Za-z0-9_-]{43}$/.test(old || "") ? old : b64(randomBytes(32)).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" })[c]);
  const mine = user ? await env.DB.prepare("SELECT password_hash != ?2 AS password, EXISTS (SELECT 1 FROM google_accounts WHERE user_id = ?1) AS linked FROM users WHERE id = ?1").bind(user.id, NO_PASSWORD).first() : null;
  return json(
    { clientId: env.GOOGLE_CLIENT_ID, nonce: await googleNonce(secret), ...mine ? { linked: !!mine.linked, password: !!mine.password } : {} },
    200,
    { "set-cookie": `${GOOGLE_COOKIE}=${secret}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=86400` }
  );
}
async function googleAccount(request, env, token) {
  if (!env.GOOGLE_CLIENT_ID) return { bad: err("Not found.", 404) };
  await ensureGoogle(env);
  const secret = getCookie(request, GOOGLE_COOKIE);
  let who;
  try {
    who = secret && await readGoogleToken(String(token || ""), { clientId: env.GOOGLE_CLIENT_ID, nonce: await googleNonce(secret), testKeys: env.TEST_GOOGLE_KEYS && JSON.parse(env.TEST_GOOGLE_KEYS) });
  } catch (e) {
    await logError(env, "server", "google sign-in", e && e.message, e && e.stack);
    return { bad: err("Google can\u2019t be reached right now. Please try again.", 503) };
  }
  if (!who) return { bad: err(GOOGLE_AGAIN, 403) };
  return { googleId: await sha256("google:" + who.sub), iat: who.iat };
}
var googlePlayer = (env, googleId) => env.DB.prepare("SELECT u.id, u.username, u.role, u.disabled FROM google_accounts g JOIN users u ON u.id = g.user_id WHERE g.google_id = ?").bind(googleId).first();
async function connectGoogle(env, userId, googleId) {
  await env.DB.prepare("INSERT OR IGNORE INTO google_accounts (google_id, user_id, created_at) VALUES (?, ?, ?)").bind(googleId, userId, now()).run();
  const theirs = await googlePlayer(env, googleId);
  if (!theirs) return err("This CheckBlitz account is connected to another Google account. Log in without Google, and disconnect that one in Settings first.", 409);
  return theirs.id === userId ? null : err("That Google account is already connected to another CheckBlitz account.", 409);
}
async function googleAction(request, env, what) {
  const body = await readJson(request);
  if (what === "login" || what === "signup") {
    const { googleId: googleId2, bad: bad2 } = await googleAccount(request, env, body.google);
    if (bad2) return bad2;
    const u = await googlePlayer(env, googleId2);
    if (u) return u.disabled ? err("This account has been disabled.", 403) : logIn(request, env, u);
    if (what === "login") return json({ ok: true, isNew: true });
    const username = String(body.username || "").trim();
    if (!/^[A-Za-z0-9_-]{3,20}$/.test(username)) return err("Username must be 3\u201320 letters, numbers, _ or -.");
    if (body.website) return err("Sign-up failed.");
    const rude = nameProblem(username, false);
    if (rude) return err(rude);
    if (await nameTaken(env, username)) return err("That username is already taken.");
    return openAccount(env, request, body, username, { hash: NO_PASSWORD, salt: "" }, googleId2);
  }
  const user = await currentUser(request, env);
  if (!user) return err("Not logged in.", 401);
  if (what === "connect") {
    const { googleId: googleId2, bad: bad2 } = await googleAccount(request, env, body.google);
    return bad2 || await confirmPassword(env, user.id, String(body.password || ""), "That password is not right.") || await connectGoogle(env, user.id, googleId2) || json({ ok: true });
  }
  if (what === "disconnect") {
    if (!env.GOOGLE_CLIENT_ID) return err("Not found.", 404);
    await ensureGoogle(env);
    const wrong = await confirmPassword(env, user.id, String(body.password || ""), "That password is not right.");
    if (wrong) return wrong;
    await env.DB.prepare("DELETE FROM google_accounts WHERE user_id = ?").bind(user.id).run();
    return json({ ok: true });
  }
  const next = String(body.next || "");
  if (next.length < 8) return err("Password must be at least 8 characters.");
  if (next.length > 200) return err("Password can\u2019t be longer than 200 characters.");
  const { googleId, iat, bad } = await googleAccount(request, env, body.google);
  if (bad) return bad;
  const owner = await googlePlayer(env, googleId);
  if (!owner || owner.id !== user.id) return err("That is not the Google account you log in with.", 403);
  if (now() - iat > 15 * 6e4) return err(GOOGLE_AGAIN, 403);
  const { hash: hash2, salt } = await hashPassword(next);
  const [set] = await env.DB.batch([
    env.DB.prepare("UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ? AND password_hash = ?").bind(hash2, salt, user.id, NO_PASSWORD),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?").bind(user.id, await sha256(getCookie(request, SESSION_COOKIE)))
  ]);
  return set.meta.changes ? json({ ok: true }) : err("Your account already has a password.", 409);
}
function withGoogle(env, res) {
  if (!env.GOOGLE_CLIENT_ID || !res.ok) return res;
  res.headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  for (const h of ["Cross-Origin-Embedder-Policy", "x-page-version"]) res.headers.delete(h);
  return res;
}
async function logout(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
  return json({ ok: true }, 200, { "set-cookie": sessionCookie("", 0) });
}
async function changePassword(request, env, user) {
  const body = await readJson(request);
  const current = String(body.current || ""), next = String(body.next || "");
  if (next.length < 8 || next.length > 200) return err("New password must be at least 8 characters.");
  const wrong = await confirmPassword(env, user.id, current, "Current password is wrong.");
  if (wrong) return wrong;
  const fresh = await hashPassword(next);
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?").bind(fresh.hash, fresh.salt, user.id),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?").bind(user.id, await sha256(getCookie(request, SESSION_COOKIE)))
  ]);
  return json({ ok: true });
}
var NAME_CHANGES = 3;
var NAME_CHANGE_DAYS = 30;
var nameTable = false;
async function ensureNameTable(env) {
  if (nameTable) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS username_changes (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, old_name TEXT NOT NULL COLLATE NOCASE, changed_at INTEGER NOT NULL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_username_changes_name ON username_changes(old_name)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_username_changes_user ON username_changes(user_id, changed_at)")
  ]);
  nameTable = true;
}
async function nameTaken(env, name, userId = 0) {
  await ensureNameTable(env);
  return !!await env.DB.prepare("SELECT 1 FROM users WHERE username = ?1 AND id != ?2 UNION ALL SELECT 1 FROM username_changes WHERE old_name = ?1 AND user_id != ?2 LIMIT 1").bind(name, userId).first();
}
var NAMED = "COALESCE((SELECT id FROM users WHERE username = ?2), (SELECT user_id FROM username_changes WHERE old_name = ?2 LIMIT 1))";
async function playerByName(env, name) {
  const cols = "SELECT u.id, u.username, u.role, u.created_at FROM users u";
  const u = await env.DB.prepare(cols + " WHERE u.username = ? AND u.disabled = 0").bind(name).first();
  if (u) return u;
  await ensureNameTable(env);
  return env.DB.prepare(cols + " JOIN username_changes c ON c.user_id = u.id WHERE c.old_name = ? AND u.disabled = 0 LIMIT 1").bind(name).first();
}
async function changeUsername(request, env, user) {
  const body = await readJson(request);
  const username = String(body.username || "").trim();
  if (!/^[A-Za-z0-9_-]{3,20}$/.test(username)) return err("Username must be 3\u201320 letters, numbers, _ or -.");
  if (username === user.username) return err("That is already your username.");
  const bad = nameProblem(username, user.role === "admin");
  if (bad) return err(bad);
  const wrong = await confirmPassword(env, user.id, String(body.password || ""), "That password is not right.");
  if (wrong) return wrong;
  if (await nameTaken(env, username, user.id)) return err("That username is already taken.");
  const t = now();
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM username_changes WHERE user_id = ? AND changed_at > ?").bind(user.id, t - NAME_CHANGE_DAYS * 864e5).first();
  if (recent.n >= NAME_CHANGES) return err(`You can change your username ${NAME_CHANGES} times in ${NAME_CHANGE_DAYS} days. Please try again later.`, 429);
  try {
    const left = `(SELECT COUNT(*) FROM username_changes WHERE user_id = ?1 AND changed_at > ?2) < ${NAME_CHANGES}`, since = t - NAME_CHANGE_DAYS * 864e5;
    const [done] = await env.DB.batch([
      env.DB.prepare(`UPDATE users SET username = ?3 WHERE id = ?1 AND ${left}`).bind(user.id, since, username),
      env.DB.prepare(`INSERT INTO username_changes (user_id, old_name, changed_at) SELECT ?1, ?3, ?4 WHERE ${left}`).bind(user.id, since, user.username, t)
    ]);
    if (!done.meta.changes) return err(`You can change your username ${NAME_CHANGES} times in ${NAME_CHANGE_DAYS} days. Please try again later.`, 429);
    await ensureRoomTables(env);
    await env.DB.prepare("UPDATE rooms SET ver = ver + 1, redo = redo + 1 WHERE id IN (SELECT room_id FROM room_members WHERE user_id = ?)").bind(user.id).run();
  } catch (e) {
    if (/UNIQUE/i.test(e && e.message)) return err("That username is already taken.");
    throw e;
  }
  return json({ ok: true, username });
}
var FRIENDS_MAX = 200;
var REQUESTS_A_DAY = 20;
var REQUEST_AGAIN_DAYS = 30;
var BLOCKS_MAX = 500;
var REPORTS_A_DAY2 = 5;
var REPORT_REASONS = ["cheating", "username", "behaviour", "pretending", "other"];
var socialReady = false;
async function ensureSocialTables(env) {
  if (socialReady) return;
  await env.DB.batch([
    // One row per pair of friends, the lower account number first.
    env.DB.prepare("CREATE TABLE IF NOT EXISTS friends (a_id INTEGER NOT NULL, b_id INTEGER NOT NULL, since INTEGER NOT NULL, PRIMARY KEY (a_id, b_id))"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_friends_b ON friends(b_id)"),
    // One row per sender and receiver. Declined and cancelled requests are kept, so they can't be sent over and over.
    env.DB.prepare("CREATE TABLE IF NOT EXISTS friend_requests (from_id INTEGER NOT NULL, to_id INTEGER NOT NULL, t INTEGER NOT NULL, declined_at INTEGER, cancelled INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (from_id, to_id))"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_friend_requests_to ON friend_requests(to_id)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS blocks (user_id INTEGER NOT NULL, blocked_id INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, blocked_id))"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_blocks_blocked ON blocks(blocked_id)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS player_reports (id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, reporter_id INTEGER, target_id INTEGER NOT NULL, target_name TEXT NOT NULL, reason TEXT NOT NULL, note TEXT, done INTEGER NOT NULL DEFAULT 0)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_player_reports_by ON player_reports(reporter_id, t)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS friend_challenges (game_id TEXT PRIMARY KEY, from_id INTEGER NOT NULL, to_id INTEGER NOT NULL, t INTEGER NOT NULL, declined_at INTEGER)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_friend_challenges_from ON friend_challenges(from_id, t)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_friend_challenges_to ON friend_challenges(to_id, t)")
  ]);
  for (const c of ["msg_id INTEGER", "context TEXT"]) try {
    await env.DB.prepare("ALTER TABLE player_reports ADD COLUMN " + c).run();
  } catch (e) {
  }
  socialReady = true;
}
var INCOMING_SQL = `FROM friend_requests r JOIN users u ON u.id = r.from_id AND u.disabled = 0
  WHERE r.to_id = ?1 AND r.declined_at IS NULL AND r.cancelled = 0 AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.user_id = ?1 AND b.blocked_id = r.from_id)`;
async function requestCount(env, userId) {
  await ensureSocialTables(env);
  return (await env.DB.prepare("SELECT COUNT(*) AS n " + INCOMING_SQL).bind(userId).first()).n;
}
async function friendsData(env, user) {
  await ensureSocialTables(env);
  const all = (q) => env.DB.prepare(q).bind(user.id).all().then((r) => r.results.map((u) => u.username));
  const [friends, incoming, outgoing, blocked, games2, live] = await Promise.all([
    all("SELECT u.username FROM friends f JOIN users u ON u.id = CASE WHEN f.a_id = ?1 THEN f.b_id ELSE f.a_id END WHERE (f.a_id = ?1 OR f.b_id = ?1) AND u.disabled = 0 ORDER BY u.username COLLATE NOCASE"),
    all(`SELECT u.username ${INCOMING_SQL} ORDER BY r.t DESC LIMIT 100`),
    all("SELECT u.username FROM friend_requests r JOIN users u ON u.id = r.to_id AND u.disabled = 0 WHERE r.from_id = ?1 AND r.cancelled = 0 ORDER BY r.t DESC LIMIT 200"),
    all("SELECT u.username FROM blocks b JOIN users u ON u.id = b.blocked_id AND u.disabled = 0 WHERE b.user_id = ?1 ORDER BY u.username COLLATE NOCASE"),
    friendGames(env, user.id),
    liveFriends(env, user.id)
  ]);
  return { friends, incoming, outgoing, blocked, ...games2, live };
}
async function relationTo(env, userId, otherId) {
  await ensureSocialTables(env);
  const r = await env.DB.prepare(`SELECT EXISTS (SELECT 1 FROM friends WHERE a_id = MIN(?1, ?2) AND b_id = MAX(?1, ?2)) AS friend,
    EXISTS (SELECT 1 FROM friend_requests WHERE from_id = ?1 AND to_id = ?2 AND cancelled = 0) AS sent,
    EXISTS (SELECT 1 FROM friend_requests WHERE from_id = ?2 AND to_id = ?1 AND cancelled = 0 AND declined_at IS NULL) AS received,
    EXISTS (SELECT 1 FROM blocks WHERE user_id = ?1 AND blocked_id = ?2) AS blocked`).bind(userId, otherId).first();
  return r.blocked ? "blocked" : r.friend ? "friend" : r.received ? "received" : r.sent ? "sent" : "none";
}
async function blockedApart(env, user, otherIds, refusal) {
  const ids = [...new Set(otherIds)].filter((id) => id && id !== user.id);
  if (!ids.length) return null;
  await ensureSocialTables(env);
  const { results } = await env.DB.prepare(`SELECT b.user_id, u.username FROM blocks b JOIN users u ON u.id = b.blocked_id
    WHERE (b.user_id = ?1 AND b.blocked_id IN (SELECT value FROM json_each(?2))) OR (b.blocked_id = ?1 AND b.user_id IN (SELECT value FROM json_each(?2)))`).bind(user.id, JSON.stringify(ids)).all();
  if (!results.length) return null;
  const mine = results.find((r) => r.user_id === user.id);
  return err(mine ? `You blocked ${mine.username}. Unblock them on your Friends page to play together.` : refusal, 403);
}
async function hasBlocked(env, userId, otherId) {
  await ensureSocialTables(env);
  return !!await env.DB.prepare("SELECT 1 FROM blocks WHERE user_id = ? AND blocked_id = ?").bind(userId, otherId).first();
}
async function blockPlayer(env, user, other2) {
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM blocks WHERE user_id = ?").bind(user.id).first();
  if (n.n >= BLOCKS_MAX) return err(`You can block up to ${BLOCKS_MAX} players.`, 409);
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO blocks (user_id, blocked_id, t) VALUES (?, ?, ?)").bind(user.id, other2.id, now()),
    env.DB.prepare("DELETE FROM friends WHERE a_id = MIN(?1, ?2) AND b_id = MAX(?1, ?2)").bind(user.id, other2.id),
    // Kept as cancelled: blocking and unblocking is no way round a "no" or the daily limit.
    env.DB.prepare("UPDATE friend_requests SET cancelled = 1 WHERE from_id = ? AND to_id = ?").bind(user.id, other2.id)
  ]);
  await cancelChallenges(env, BETWEEN_SQL, user.id, other2.id);
  return null;
}
var TOO_MANY_REQUESTS = "You\u2019ve sent a lot of friend requests today. Please try again tomorrow.";
var TOO_MANY_REPORTS = "You\u2019ve sent a lot of reports today. Please try again tomorrow.";
async function sendFriendRequest(env, user, other2) {
  const rel = await relationTo(env, user.id, other2.id), t = now();
  if (rel === "blocked") return err(`You blocked ${other2.username}. Unblock them first.`, 409);
  if (rel === "friend" || rel === "sent") return null;
  if (rel === "received") return acceptFriend(env, user, other2);
  const n = await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM friend_requests WHERE from_id = ?1 AND t > ?2) AS today,
    (SELECT COUNT(*) FROM friends WHERE a_id = ?1 OR b_id = ?1) AS friends`).bind(user.id, t - DAY16).first();
  if (n.friends >= FRIENDS_MAX) return err(`You can have up to ${FRIENDS_MAX} friends.`, 409);
  if (n.today >= REQUESTS_A_DAY) return err(TOO_MANY_REQUESTS, 429);
  const r = await env.DB.prepare(`INSERT INTO friend_requests (from_id, to_id, t) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM friend_requests WHERE from_id = ?1 AND t > ?5) < ${REQUESTS_A_DAY} ON CONFLICT (from_id, to_id) DO UPDATE SET t = excluded.t, cancelled = 0,
    declined_at = CASE WHEN declined_at < ?4 THEN NULL ELSE declined_at END`).bind(user.id, other2.id, t, t - REQUEST_AGAIN_DAYS * DAY16, t - DAY16).run();
  return r.meta.changes ? null : err(TOO_MANY_REQUESTS, 429);
}
async function acceptFriend(env, user, other2) {
  const waiting = `FROM friend_requests r WHERE r.from_id = ?2 AND r.to_id = ?1 AND r.declined_at IS NULL AND r.cancelled = 0
    AND NOT EXISTS (SELECT 1 FROM blocks WHERE (user_id = ?1 AND blocked_id = ?2) OR (user_id = ?2 AND blocked_id = ?1))`;
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM friends WHERE a_id = ?1 OR b_id = ?1").bind(user.id).first();
  if (n.n >= FRIENDS_MAX) return err(`You can have up to ${FRIENDS_MAX} friends.`, 409);
  const [added] = await env.DB.batch([
    env.DB.prepare(`INSERT OR IGNORE INTO friends (a_id, b_id, since) SELECT MIN(?1, ?2), MAX(?1, ?2), ?3 ${waiting}`).bind(user.id, other2.id, now()),
    // Only once they are friends: a request that was turned down stays turned down.
    env.DB.prepare("DELETE FROM friend_requests WHERE ((from_id = ?1 AND to_id = ?2) OR (from_id = ?2 AND to_id = ?1)) AND EXISTS (SELECT 1 FROM friends WHERE a_id = MIN(?1, ?2) AND b_id = MAX(?1, ?2))").bind(user.id, other2.id)
  ]);
  return added.meta.changes || await relationTo(env, user.id, other2.id) === "friend" ? null : err("That request is no longer there.", 409);
}
async function friendsAction(request, env, user) {
  const b = await readJson(request);
  const other2 = await playerByName(env, String(b.name || "").trim().slice(0, 40));
  if (!other2) return err("No player with that name.", 404);
  if (other2.id === user.id) return err("That\u2019s you!");
  await ensureSocialTables(env);
  let bad = null;
  if (b.action === "add") bad = await sendFriendRequest(env, user, other2);
  else if (b.action === "accept") bad = await acceptFriend(env, user, other2);
  else if (b.action === "decline") await env.DB.prepare("UPDATE friend_requests SET declined_at = ? WHERE from_id = ? AND to_id = ? AND declined_at IS NULL").bind(now(), other2.id, user.id).run();
  else if (b.action === "cancel") await env.DB.prepare("UPDATE friend_requests SET cancelled = 1 WHERE from_id = ? AND to_id = ?").bind(user.id, other2.id).run();
  else if (b.action === "remove") {
    await env.DB.prepare("DELETE FROM friends WHERE a_id = MIN(?1, ?2) AND b_id = MAX(?1, ?2)").bind(user.id, other2.id).run();
    await cancelChallenges(env, BETWEEN_SQL, user.id, other2.id);
  } else if (b.action === "block") bad = await blockPlayer(env, user, other2);
  else if (b.action === "unblock") await env.DB.batch([
    env.DB.prepare("DELETE FROM friend_requests WHERE from_id = ?2 AND to_id = ?1 AND EXISTS (SELECT 1 FROM blocks WHERE user_id = ?1 AND blocked_id = ?2)").bind(user.id, other2.id),
    env.DB.prepare("DELETE FROM blocks WHERE user_id = ? AND blocked_id = ?").bind(user.id, other2.id)
  ]);
  else return err("Unknown action.");
  return bad || json({ ok: true, name: other2.username, relation: await relationTo(env, user.id, other2.id), ...await friendsData(env, user) });
}
var CHALLENGES_OPEN = 3;
var CHALLENGES_AN_HOUR = 30;
var CHALLENGES_SAME_AN_HOUR = 5;
var ARE_FRIENDS_SQL = "EXISTS (SELECT 1 FROM friends f WHERE f.a_id = MIN(c.from_id, c.to_id) AND f.b_id = MAX(c.from_id, c.to_id))";
var BETWEEN_SQL = "((from_id = ?2 AND to_id = ?3) OR (from_id = ?3 AND to_id = ?2))";
var cancelChallenges = async (env, where, ...args) => {
  await ensureExtraTables(env);
  await env.DB.prepare(`UPDATE online_games SET status = 'aborted', termination = 'Cancelled', updated_at = ?1, ver = ver + 1
    WHERE status = 'waiting' AND id IN (SELECT game_id FROM friend_challenges WHERE ${where})`).bind(now(), ...args).run();
};
async function friendGames(env, userId) {
  await ensureExtraTables(env);
  const { results } = await env.DB.prepare(`SELECT c.game_id, c.from_id, c.declined_at, u.username, o.status, o.variant, o.base_ms, o.inc_ms
    FROM friend_challenges c JOIN online_games o ON o.id = c.game_id JOIN users u ON u.id = CASE WHEN c.from_id = ?1 THEN c.to_id ELSE c.from_id END AND u.disabled = 0
    WHERE (c.from_id = ?1 OR c.to_id = ?1) AND ${ARE_FRIENDS_SQL} AND ((o.status = 'waiting' AND c.t > ?2) OR (o.status = 'active' AND o.updated_at > ?2)) ORDER BY c.t DESC LIMIT 50`).bind(userId, now() - DAY16).all();
  const game = (g) => ({ id: g.game_id, name: g.username, variant: g.variant, base: g.base_ms, inc: g.inc_ms });
  return {
    challenges: results.filter((g) => g.status === "waiting" && (g.from_id === userId || !g.declined_at)).map((g) => ({ ...game(g), mine: g.from_id === userId })),
    playing: results.filter((g) => g.status === "active").map(game)
  };
}
async function friendNews(env, userId) {
  await ensureSocialTables(env);
  await ensureExtraTables(env);
  await ensureRoomTables(env);
  const [any, { results }, joined] = await Promise.all([
    env.DB.prepare(`SELECT EXISTS (SELECT 1 FROM friends WHERE a_id = ?1 OR b_id = ?1) AS n,
      EXISTS (SELECT 1 FROM online_games WHERE (white_id = ?1 OR black_id = ?1) AND creator_id = ?1 AND status = 'waiting' AND created_at > ?2) AS link`).bind(userId, now() - DAY16).first(),
    env.DB.prepare(`SELECT c.game_id, u.username, o.status FROM friend_challenges c JOIN online_games o ON o.id = c.game_id
      JOIN users u ON u.id = CASE WHEN c.from_id = ?1 THEN c.to_id ELSE c.from_id END AND u.disabled = 0
      WHERE ${ARE_FRIENDS_SQL} AND c.t > ?2 AND ((c.to_id = ?1 AND c.declined_at IS NULL AND o.status = 'waiting')
        OR (c.from_id = ?1 AND o.status = 'active' AND instr(o.moves, ' ') = 0 AND o.updated_at > ?3)) ORDER BY c.t DESC LIMIT 20`).bind(userId, now() - DAY16, now() - 36e5).all(),
    // Someone opened this player's link and is waiting for them. (Room games are shown in the
    // room. Rematches and tournament games start with both players, so they have no change, ver, for someone joining.)
    env.DB.prepare(`SELECT o.id AS game_id, COALESCE(u.username, 'Your friend') AS username FROM online_games o LEFT JOIN users u ON u.id = CASE WHEN o.white_id = ?1 THEN o.black_id ELSE o.white_id END
      WHERE (o.white_id = ?1 OR o.black_id = ?1) AND o.creator_id = ?1 AND o.status = 'active' AND instr(o.moves, ' ') = 0 AND o.ver > (o.moves != '') AND o.updated_at > ?2
      AND NOT EXISTS (SELECT 1 FROM room_games g WHERE g.game_id = o.id) AND NOT EXISTS (SELECT 1 FROM friend_challenges c WHERE c.game_id = o.id) ORDER BY o.updated_at DESC LIMIT 1`).bind(userId, now() - 36e5).first()
  ]);
  const ready11 = results.find((r) => r.status === "active") || joined;
  return { friends: !!(any.n || any.link), waiting: results.filter((r) => r.status === "waiting").map((r) => r.username), ready: ready11 ? { id: ready11.game_id, name: ready11.username } : null };
}
async function friendChallenge(request, env, user) {
  const b = await readJson(request), t = now();
  const other2 = await playerByName(env, String(b.name || "").trim().slice(0, 40));
  if (!other2) return err("No player with that name.", 404);
  if (other2.id === user.id) return err("You can\u2019t play yourself.");
  await ensureExtraTables(env);
  const rel = await relationTo(env, user.id, other2.id);
  if (rel !== "friend") return err(rel === "blocked" ? `You blocked ${other2.username}. Unblock them first.` : `${other2.username} isn\u2019t in your friends list.`, 403);
  const { results } = await env.DB.prepare(`SELECT c.*, o.status, o.ver FROM friend_challenges c JOIN online_games o ON o.id = c.game_id
    WHERE (c.from_id = ?1 OR (c.from_id = ?2 AND c.to_id = ?1)) AND c.t > ?3 ORDER BY c.t DESC`).bind(user.id, other2.id, t - DAY16).all();
  const theirs = results.find((c) => c.from_id === other2.id && c.status === "waiting" && !c.declined_at);
  if (theirs) return onlineAction(new Request(request.url), env, user, theirs.game_id, "join");
  const mine = results.filter((c) => c.from_id === user.id), open = mine.filter((c) => c.status === "waiting"), hour = mine.filter((c) => c.t > t - 36e5);
  if (!open.some((c) => c.to_id === other2.id)) {
    const full = () => err(`You can challenge ${CHALLENGES_OPEN} friends at a time. Cancel one first.`, 409);
    if (open.length >= CHALLENGES_OPEN) return full();
    if (hour.length >= CHALLENGES_AN_HOUR || hour.filter((c) => c.to_id === other2.id).length >= CHALLENGES_SAME_AN_HOUR) return err("That\u2019s a lot of challenges. Please try again later.", 429);
    const g = newOnlineGame(env, user, b);
    await cancelChallenges(env, "from_id = ?2 AND to_id = ?3", other2.id, user.id);
    const waiting = "SELECT c.to_id FROM friend_challenges c JOIN online_games o ON o.id = c.game_id WHERE c.from_id = ?2 AND c.t > ?5 AND o.status = 'waiting'";
    const [, sent] = await env.DB.batch([
      g.insert,
      env.DB.prepare(`INSERT INTO friend_challenges (game_id, from_id, to_id, t) SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM (${waiting})) < ${CHALLENGES_OPEN} AND ?3 NOT IN (${waiting})`).bind(g.id, user.id, other2.id, t, t - DAY16),
      env.DB.prepare("DELETE FROM online_games WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM friend_challenges WHERE game_id = ?1)").bind(g.id)
    ]);
    if (!sent.meta.changes && !await env.DB.prepare(`SELECT 1 FROM friend_challenges c JOIN online_games o ON o.id = c.game_id WHERE c.from_id = ? AND c.to_id = ? AND c.t > ? AND o.status = 'waiting'`).bind(user.id, other2.id, t - DAY16).first()) return full();
  }
  return json({ ok: true, name: other2.username, ...await friendsData(env, user) });
}
async function friendChallengeEnd(request, env, user) {
  const id = String((await readJson(request)).game || "").slice(0, 20);
  await ensureSocialTables(env);
  await cancelChallenges(env, "game_id = ?2 AND from_id = ?3", id, user.id);
  await env.DB.prepare("UPDATE friend_challenges SET declined_at = ? WHERE game_id = ? AND to_id = ? AND declined_at IS NULL").bind(now(), id, user.id).run();
  return json({ ok: true, ...await friendsData(env, user) });
}
async function rival(env, user, name) {
  await ensureSocialTables(env);
  await ensureExtraTables(env);
  const other2 = await playerByName(env, String(name || "").trim().slice(0, 40));
  if (!other2 || other2.id === user.id || await relationTo(env, user.id, other2.id) !== "friend") return json({ error: "This page is for you and someone in your friends list.", gone: true }, 403);
  const [{ results }, now2] = await Promise.all([
    env.DB.prepare(`SELECT id, white_id = ?1 AS white, result, termination, length(moves) - length(replace(moves, ' ', '')) + 1 AS plies, updated_at AS t FROM online_games
      WHERE ((white_id = ?1 AND black_id = ?2) OR (white_id = ?2 AND black_id = ?1)) AND status = 'finished' AND instr(moves, ' ') > 0 ORDER BY updated_at, created_at`).bind(user.id, other2.id).all(),
    friendGames(env, user.id)
  ]);
  const score = rivalry(results.map((g) => ({ ...g, white: !!g.white }))), best2 = score.best;
  if (best2) {
    const [g, copy] = await Promise.all([
      env.DB.prepare("SELECT moves, start_fen FROM online_games WHERE id = ?").bind(best2.id).first(),
      env.DB.prepare("SELECT id FROM games WHERE user_id = ? AND CASE WHEN json_valid(extra) THEN json_extract(extra, '$.online') END = ? LIMIT 1").bind(user.id, best2.id).first()
    ]);
    Object.assign(best2, { moves: g.moves, startFen: g.start_fen, saved: copy ? copy.id : null });
  }
  const between2 = (list) => list.find((g) => g.name === other2.username) || null, on = between2(now2.playing);
  return json({ name: other2.username, ...score, playing: on && on.id, challenge: between2(now2.challenges) });
}
async function challengeOf(env, gameId) {
  await ensureSocialTables(env);
  return env.DB.prepare(`SELECT c.*, u.username AS to_name, ${ARE_FRIENDS_SQL} AS friends FROM friend_challenges c JOIN users u ON u.id = c.to_id WHERE c.game_id = ?`).bind(gameId).first();
}
async function challengeCleanup(env) {
  await ensureSocialTables(env);
  await cancelChallenges(env, "t < ?2", now() - DAY16);
  await env.DB.prepare("DELETE FROM friend_challenges WHERE t < ?").bind(now() - 7 * DAY16).run();
}
async function reportPlayer(request, env, user) {
  const b = await readJson(request);
  const other2 = await playerByName(env, String(b.name || "").trim().slice(0, 40));
  if (!other2) return err("No player with that name.", 404);
  if (other2.id === user.id) return err("You can\u2019t report yourself.");
  if (!REPORT_REASONS.includes(b.reason)) return err("Please choose a reason.");
  const note = String(b.note || "").trim();
  if (note.length > 500) return err("Please keep the details under 500 characters.");
  await ensureSocialTables(env);
  const t = now();
  const n = await env.DB.prepare("SELECT COUNT(*) AS today, COALESCE(SUM(target_id = ?2 AND done = 0 AND reason = ?4), 0) AS same FROM player_reports WHERE reporter_id = ?1 AND (t > ?3 OR (target_id = ?2 AND done = 0 AND reason = ?4))").bind(user.id, other2.id, t - DAY16, b.reason).first();
  if (n.same) return err("You already reported this player for that. It\u2019s waiting to be looked at.", 409);
  if (n.today >= REPORTS_A_DAY2) return err(TOO_MANY_REPORTS, 429);
  const made = await env.DB.prepare(`INSERT INTO player_reports (t, reporter_id, target_id, target_name, reason, note) SELECT ?1, ?2, ?3, ?4, ?5, ?6
    WHERE (SELECT COUNT(*) FROM player_reports WHERE reporter_id = ?2 AND t > ?7) < ${REPORTS_A_DAY2}`).bind(t, user.id, other2.id, other2.username, b.reason, note || null, t - DAY16).run();
  if (!made.meta.changes) return err(TOO_MANY_REPORTS, 429);
  const bad = b.block ? await blockPlayer(env, user, other2) : null;
  const blocked = !!b.block && !bad;
  return json({ ok: true, blocked, reply: reportReply(b.reason, "player", blocked), relation: await relationTo(env, user.id, other2.id) });
}
async function adminReports(env) {
  await ensureRoomTables(env);
  await ensurePlayerPuzzles(env);
  await ensureExtraTables(env);
  const { results } = await env.DB.prepare(`SELECT r.id, r.t, r.reason, r.note, r.done, r.context, r.target_name, m.id AS msg, m.removed AS msg_removed, (SELECT 1 FROM rooms c WHERE c.id = json_extract(r.context, '$.club')) AS club_open, (SELECT 1 FROM player_puzzles p WHERE p.id = json_extract(r.context, '$.puzzle') AND p.hidden = 0) AS puzzle_open, (SELECT 1 FROM game_shares s WHERE s.token = json_extract(r.context, '$.share')) AS share_open, t.username AS target, t.disabled, b.username AS reporter,
      (SELECT COUNT(DISTINCT x.reporter_id) FROM player_reports x WHERE x.target_id = r.target_id) AS reporters
    FROM player_reports r LEFT JOIN users t ON t.id = r.target_id LEFT JOIN users b ON b.id = r.reporter_id LEFT JOIN room_messages m ON m.id = r.msg_id ORDER BY r.done, r.t DESC LIMIT 100`).all();
  const open = await env.DB.prepare("SELECT COUNT(*) AS n FROM player_reports WHERE done = 0").first();
  return json({ reports: results, open: open.n });
}
async function adminReportAction(request, env) {
  await ensureRoomTables(env);
  const b = await readJson(request), id = parseInt(b.id, 10);
  if (b.action === "unsend") await env.DB.batch([
    // takes the reported message out of its room
    env.DB.prepare("UPDATE rooms SET ver = ver + 1, redo = redo + 1 WHERE id = (SELECT m.room_id FROM player_reports r JOIN room_messages m ON m.id = r.msg_id WHERE r.id = ?)").bind(id),
    env.DB.prepare("UPDATE room_messages SET removed = 1 WHERE id = (SELECT msg_id FROM player_reports WHERE id = ?)").bind(id)
  ]);
  if (b.action === "close") {
    const c = await env.DB.prepare("SELECT c.id FROM player_reports r JOIN rooms c ON c.id = json_extract(r.context, '$.club') WHERE r.id = ?").bind(id).first();
    if (c) await env.DB.batch(deleteRooms(env, "id = ?2", c.id));
  }
  if (b.action === "puzzle") {
    await ensurePlayerPuzzles(env);
    await env.DB.prepare("UPDATE player_puzzles SET hidden = 1 WHERE id = (SELECT json_extract(context, '$.puzzle') FROM player_reports WHERE id = ?)").bind(id).run();
  }
  if (b.action === "share") {
    await ensureExtraTables(env);
    await ensureShareImages(env);
    const token = "(SELECT json_extract(context, '$.share') FROM player_reports WHERE id = ?1)";
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM share_images WHERE token = ${token}`).bind(id),
      env.DB.prepare(`UPDATE game_shares SET token = '${SHARE_OFF}' || game_id WHERE token = ${token}`).bind(id)
    ]);
  }
  if (b.action === "done") await env.DB.prepare("UPDATE player_reports SET done = 1 WHERE id = ?").bind(id).run();
  else if (b.action === "delete") await env.DB.prepare("DELETE FROM player_reports WHERE id = ?").bind(id).run();
  return adminReports(env);
}
async function adminListCodes(env) {
  const { results } = await env.DB.prepare(
    `SELECT c.code, c.role, c.note, c.max_uses, c.uses, c.revoked, c.expires_at, c.created_at,
            (SELECT group_concat(u.username, ', ') FROM users u WHERE u.invite_code = c.code) AS used_by
     FROM invite_codes c ORDER BY c.created_at DESC LIMIT 500`
  ).all();
  return json({ codes: results });
}
async function adminCreateCodes(request, env, user) {
  const body = await readJson(request);
  const count = Math.min(50, Math.max(1, parseInt(body.count, 10) || 1));
  const maxUses = Math.min(1e3, Math.max(1, parseInt(body.max_uses, 10) || 1));
  const days = parseInt(body.expires_days, 10);
  const expires = days > 0 ? now() + Math.min(days, 3650) * 864e5 : null;
  const role = body.role === "admin" ? "admin" : "player";
  const note = String(body.note || "").slice(0, 120) || null;
  const t = now();
  const codes = [];
  const stmts = [];
  for (let i = 0; i < count; i++) {
    const code = makeCode();
    codes.push(code);
    stmts.push(env.DB.prepare(
      "INSERT INTO invite_codes (code, role, note, max_uses, uses, revoked, expires_at, created_by, created_at) VALUES (?, ?, ?, ?, 0, 0, ?, ?, ?)"
    ).bind(code, role, note, maxUses, expires, user.id, t));
  }
  await env.DB.batch(stmts);
  return json({ ok: true, codes });
}
async function adminRevokeCode(env, code) {
  await env.DB.prepare("UPDATE invite_codes SET revoked = 1 WHERE code = ?").bind(normCode(code)).run();
  return json({ ok: true });
}
async function adminListUsers(env) {
  const { results } = await env.DB.prepare(
    "SELECT id, username, role, disabled, invite_code, created_at, last_login_at FROM users ORDER BY created_at DESC LIMIT 1000"
  ).all();
  return json({ users: results });
}
async function adminUpdateUser(request, env, admin, id) {
  const body = await readJson(request);
  const uid = parseInt(id, 10);
  if (uid === admin.id) return err("You can't change your own account here.");
  const target = await env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(uid).first();
  if (!target) return err("User not found.", 404);
  const stmts = [];
  if (typeof body.disabled === "boolean") {
    await ensureRoomTables(env);
    stmts.push(env.DB.prepare("UPDATE rooms SET ver = ver + 1, redo = redo + 1 WHERE id IN (SELECT room_id FROM room_members WHERE user_id = ?)").bind(uid));
    stmts.push(env.DB.prepare("UPDATE users SET disabled = ? WHERE id = ?").bind(body.disabled ? 1 : 0, uid));
    if (body.disabled) stmts.push(env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(uid));
  }
  if (body.role === "admin" || body.role === "player") {
    stmts.push(env.DB.prepare("UPDATE users SET role = ? WHERE id = ?").bind(body.role, uid));
  }
  if (typeof body.new_password === "string") {
    if (body.new_password.length < 8) return err("Password must be at least 8 characters.");
    const fresh = await hashPassword(body.new_password);
    stmts.push(env.DB.prepare("UPDATE users SET password_hash = ?, password_salt = ?, failed_logins = 0, locked_until = NULL WHERE id = ?").bind(fresh.hash, fresh.salt, uid));
    stmts.push(env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(uid));
  }
  if (!stmts.length) return err("Nothing to change.");
  await env.DB.batch(stmts);
  return json({ ok: true });
}
var TOUR_HEIR = "SELECT p.user_id FROM tournament_players p JOIN users u ON u.id = p.user_id AND u.disabled = 0 WHERE p.t_id = tournaments.id AND p.user_id != ?1 ORDER BY p.joined_at LIMIT 1";
var ORDINARY_TOUR = "id NOT IN (SELECT t_id FROM team_battles) AND id NOT IN (SELECT t_id FROM arenas)";
var GONE = "Deleted player";
function withoutPlayer(context, names) {
  let c;
  try {
    c = JSON.parse(context);
  } catch (e) {
    return context;
  }
  if (!c || !(names.includes(c.creator) || (c.lines || []).some((l) => names.includes(l.who)))) return context;
  return JSON.stringify({ ...c, creator: names.includes(c.creator) ? GONE : c.creator, lines: (c.lines || []).filter((l) => !names.includes(l.who)) });
}
async function adminDeleteUser(env, admin, id) {
  const uid = parseInt(id, 10);
  if (uid === admin.id) return err("You can't delete your own account.");
  await ensureRoomTables(env);
  await ensureSocialTables(env);
  await ensureTourTables(env);
  await cancelChallenges(env, "from_id = ?2 OR to_id = ?2", uid);
  const { results } = await env.DB.prepare(`SELECT m.name, EXISTS (SELECT 1 FROM pragma_table_info(m.name) WHERE name = 'user_id') AS theirs
    FROM sqlite_master m WHERE m.type = 'table' AND m.name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND m.name NOT LIKE '\\_cf%' ESCAPE '\\'`).all();
  const tables = new Set(results.map((r) => r.name)), theirs = results.filter((r) => r.theirs && !["pro_orders", "errors"].includes(r.name)).map((r) => r.name);
  const clear = (table, sql) => tables.has(table) ? [env.DB.prepare(sql).bind(uid)] : [];
  const GAMES = "SELECT id FROM games WHERE user_id = ?1";
  const named = [await env.DB.prepare("SELECT username AS n FROM users WHERE id = ?").bind(uid).first(), ...tables.has("username_changes") ? (await env.DB.prepare("SELECT old_name AS n FROM username_changes WHERE user_id = ?").bind(uid).all()).results : []].filter(Boolean).map((r) => r.n);
  const reports = (await env.DB.prepare("SELECT id, context FROM player_reports WHERE target_id != ? AND context IS NOT NULL").bind(uid).all()).results.map((r) => ({ id: r.id, old: r.context, context: withoutPlayer(r.context, named) })).filter((r) => r.context !== r.old);
  await env.DB.batch([
    ...["white", "black"].map((c) => env.DB.prepare(`UPDATE games SET extra = json_set(extra, '$.opponent', ?2, '$.names.${c}', ?2)
      WHERE user_id IN (SELECT ${c === "white" ? "black" : "white"}_id FROM online_games WHERE ${c}_id = ?1) AND player_color != '${c}' AND json_valid(extra) AND json_extract(extra, '$.online') IN (SELECT id FROM online_games WHERE ${c}_id = ?1)`).bind(uid, GONE)),
    ...reports.map((r) => env.DB.prepare("UPDATE player_reports SET context = ? WHERE id = ?").bind(r.context, r.id)),
    ...tables.has("tournaments") ? named.map((n) => env.DB.prepare("UPDATE tournaments SET name = 'Tournament' WHERE creator_id = ? AND name = ?").bind(uid, `${n}'s tournament`)) : [],
    // Their games still going are called off, so nobody waits for a move and tournaments can finish.
    env.DB.prepare("UPDATE online_games SET status = 'aborted', termination = 'Cancelled', updated_at = ?1, ver = ver + 1 WHERE status IN ('waiting', 'active') AND (white_id = ?2 OR black_id = ?2)").bind(now(), uid),
    // A tournament they made goes on with whoever joined first, or nobody could start or end it. With nobody in it, it goes.
    ...tables.has("team_battles") && tables.has("arenas") ? [
      env.DB.prepare(`UPDATE tournaments SET creator_id = (${TOUR_HEIR}) WHERE creator_id = ?1 AND status != 'finished' AND ${ORDINARY_TOUR} AND EXISTS (${TOUR_HEIR})`).bind(uid),
      env.DB.prepare(`DELETE FROM tournaments WHERE creator_id = ?1 AND status = 'joining' AND ${ORDINARY_TOUR}`).bind(uid)
    ] : [],
    env.DB.prepare("UPDATE rooms SET ver = ver + 1, redo = redo + 1 WHERE id IN (SELECT room_id FROM room_members WHERE user_id = ?)").bind(uid),
    // A club goes on with its longest-serving helper, if it has one.
    env.DB.prepare(`UPDATE rooms SET creator_id = (${CLUB_HEIR}) WHERE creator_id = ?1 AND club IS NOT NULL AND EXISTS (${CLUB_HEIR})`).bind(uid),
    ...deleteRooms(env, "creator_id = ?2", uid),
    cancelRoomGames(env, "from_id = ?2 OR to_id = ?2").bind(now(), uid),
    // What hangs on their saved games goes before the games do.
    ...tables.has("spark_games") ? [withoutSpark(env, uid)] : [],
    ...clear("game_notes", `DELETE FROM game_notes WHERE game_id IN (${GAMES})`),
    ...clear("share_images", "DELETE FROM share_images WHERE token IN (SELECT token FROM game_shares WHERE user_id = ?1)"),
    ...clear("gotw", `DELETE FROM gotw WHERE game_id IN (${GAMES})`),
    ...clear("puzzle_duel_players", "DELETE FROM puzzle_duel_players WHERE duel_id IN (SELECT id FROM puzzle_duels WHERE user_id = ?1)"),
    // everyone's results in the duels they made
    ...clear("team_gone", "INSERT OR IGNORE INTO team_gone (t_id, gone_id, team) SELECT p.t_id, p.user_id, p.team FROM tournament_players p JOIN tournaments t ON t.id = p.t_id WHERE p.user_id = ?1 AND p.team IS NOT NULL AND t.status != 'joining'"),
    ...theirs.map((t) => env.DB.prepare(`DELETE FROM "${t}" WHERE user_id = ?`).bind(uid)),
    env.DB.prepare("DELETE FROM friends WHERE a_id = ?1 OR b_id = ?1").bind(uid),
    env.DB.prepare("DELETE FROM friend_challenges WHERE from_id = ?1 OR to_id = ?1").bind(uid),
    env.DB.prepare("DELETE FROM friend_requests WHERE from_id = ?1 OR to_id = ?1").bind(uid),
    env.DB.prepare("DELETE FROM blocks WHERE blocked_id = ?").bind(uid),
    env.DB.prepare("DELETE FROM player_reports WHERE target_id = ?").bind(uid),
    env.DB.prepare("UPDATE player_reports SET reporter_id = NULL WHERE reporter_id = ?").bind(uid),
    ...clear("errors", "UPDATE errors SET user_id = NULL WHERE user_id = ?"),
    ...clear("referrals", "DELETE FROM referrals WHERE referrer_id = ?"),
    ...clear("pro_orders", "DELETE FROM pro_orders WHERE user_id = ? AND status = 'created'"),
    env.DB.prepare("DELETE FROM users WHERE id = ?").bind(uid),
    // Games and puzzle battles against someone who is still here are theirs too, so those stay, without this player's name.
    // So do games against a guest, who may still be looking at one, and those that count in a tournament.
    env.DB.prepare(`DELETE FROM online_games WHERE (white_id = ?1 OR black_id = ?1) AND COALESCE(white_id, 0) >= 0 AND COALESCE(black_id, 0) >= 0
      AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id IN (white_id, black_id)) ${tables.has("tournament_games") ? "AND id NOT IN (SELECT game_id FROM tournament_games)" : ""}`).bind(uid),
    env.DB.prepare("DELETE FROM room_games WHERE (from_id = ?1 OR to_id = ?1) AND game_id NOT IN (SELECT id FROM online_games)").bind(uid),
    ...clear("puzzle_battles", "DELETE FROM puzzle_battles WHERE (creator_id = ?1 OR opponent_id = ?1) AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id IN (creator_id, opponent_id))")
  ]);
  return json({ ok: true });
}
var VARIANT_IDS = [
  "standard",
  "chess960",
  "crazyhouse",
  "kingofthehill",
  "threecheck",
  "atomic",
  "antichess",
  "horde",
  "racingkings",
  "bughouse",
  "crazyhouse960",
  "threecheck960",
  "kingofthehill960",
  "atomic960",
  "antichess960",
  "pawnsonly",
  "noqueens",
  "rooksonly",
  "minorsonly",
  "nocastling"
];
var PRESET_IDS = ["beginner", "casual", "intermediate", "club", "master", "grandmaster", "max"];
var REAL_PRESET = /^e([1-9]|[12]\d|3[01])00$/;
var str = (v, max) => v == null ? null : String(v).slice(0, max);
function realResult(b) {
  const timed = /^\d{1,3}(\.\d+)?\+\d{1,3}$/.test(b.time_control || "") && b.moves.length >= 10;
  if (b.variant !== "standard" && b.variant !== "chess960") return b.result === "loss" || b.moves.length > 1;
  try {
    const pos = Chess.fromSetup(parseFen(b.start_fen).unwrap()).unwrap(), seen = /* @__PURE__ */ new Map(), key = () => makeFen(pos.toSetup()).split(" ").slice(0, 4).join(" ");
    let three = false;
    seen.set(key(), 1);
    for (const u of b.moves) {
      const m = normalizeMove(pos, parseUci(u));
      if (!pos.isLegal(m)) return false;
      pos.play(m);
      const k = key(), n = (seen.get(k) || 0) + 1;
      seen.set(k, n);
      if (n >= 3) three = true;
    }
    const out = pos.outcome();
    if (out) return b.result === (!out.winner ? "draw" : out.winner === b.player_color ? "win" : "loss");
    if (b.result === "loss") return true;
    if (b.result === "draw") return three || pos.halfmoves >= 100 || timed && ["white", "black"].some((c) => pos.hasInsufficientMaterial(c));
    return timed;
  } catch (e) {
    return false;
  }
}
var STANDARD_START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w ";
var normalStart = (b) => (b.variant === "standard" ? /^rnbqkbnr\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/RNBQKBNR w / : b.variant === "chess960" ? /^[nbrqk]{8}\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/[NBRQK]{8} w / : /./).test(b.start_fen);
var COUNTED2 = `COALESCE(extra, '') NOT LIKE '%"visitor":true%' AND COALESCE(extra, '') NOT LIKE '%"fix":true%'`;
var NOT_PAST = `COALESCE(extra, '') NOT LIKE '%"past":"%'`;
var NOT_REAL = '"unproven":true';
var GAMES_A_DAY = 500;
var SAVE_AGAIN = 60 * 864e5;
var LATE_TABLE = "CREATE TABLE IF NOT EXISTS late_results (kind TEXT NOT NULL, id INTEGER NOT NULL, ended INTEGER NOT NULL, PRIMARY KEY (kind, id))";
var lateTable = false;
async function ensureLate(env) {
  if (!lateTable) {
    await env.DB.prepare(LATE_TABLE).run();
    lateTable = true;
  }
}
var endedAt = (late) => typeof late !== "number" || !isFinite(late) ? now() : late < -6e5 ? 0 : now() - Math.max(0, late);
async function markLate(env, kind, id, ended) {
  if (ended >= weekStart()) return;
  await ensureLate(env);
  await env.DB.prepare("INSERT OR IGNORE INTO late_results (kind, id, ended) VALUES (?, ?, ?)").bind(kind, id, Math.round(ended)).run();
}
var inWeek = (kind, id, start) => `NOT EXISTS (SELECT 1 FROM late_results l WHERE l.kind = '${kind}' AND l.id = ${id} AND l.ended < ${Number(start)})`;
async function saveGame(request, env, user) {
  const b = await readJson(request);
  if (!VARIANT_IDS.includes(b.variant)) return err("Unknown variant.");
  if (!["win", "loss", "draw"].includes(b.result)) return err("Bad result.");
  if (!["white", "black"].includes(b.player_color)) return err("Bad colour.");
  if (!Array.isArray(b.moves) || b.moves.length > 1e3 || !b.moves.every((m) => typeof m === "string" && /^[a-hA-HPNBRQKpnbrqk@1-8]{4,5}$/.test(m))) return err("Bad moves.");
  const startFen = str(b.start_fen, 120);
  if (!startFen) return err("Missing start position.");
  let extra = b.extra, mark2 = null;
  if (typeof b.key === "string" && /^[\w-]{8,64}$/.test(b.key)) try {
    extra = JSON.stringify(Object.assign({ key: b.key }, JSON.parse(b.extra || "{}"), { key: b.key }));
    mark2 = `"key":"${b.key}"`;
  } catch (e) {
  }
  const real = realResult(b);
  let x = {};
  try {
    x = JSON.parse(extra || "{}") || {};
  } catch (e) {
  }
  const added = b.visitor === true || x.fix === true || !!PAST[x.past];
  if (added) extra = JSON.stringify({ ...b.visitor === true ? { visitor: true } : {}, ...x, unproven: true });
  if (typeof b.late === "number" && b.late > 6e5 && b.late < SAVE_AGAIN) try {
    extra = JSON.stringify({ ...JSON.parse(extra || "{}"), ended: now() - Math.round(b.late) });
  } catch (e) {
  }
  if (!real && b.preset) try {
    extra = JSON.stringify({ ...JSON.parse(extra || "{}"), unproven: true });
  } catch (e) {
  }
  const main = b.variant === "standard" || b.variant === "chess960", counts2 = real && normalStart(b) && !added;
  if (extra) extra = String(extra).replace(/"(v?rated)":true/gi, (all, k) => counts2 && (k === "rated" ? main : k === "vrated" && !main) ? all : `"${k.toLowerCase()}":false`);
  const today = await env.DB.prepare("SELECT COUNT(*) AS n FROM games WHERE user_id = ? AND created_at > ?").bind(user.id, now() - DAY16).first();
  if (today.n >= GAMES_A_DAY && !(mark2 && await env.DB.prepare("SELECT 1 FROM games WHERE user_id = ? AND created_at > ? AND instr(extra, ?)").bind(user.id, now() - SAVE_AGAIN, mark2).first()))
    return err(`You can save ${GAMES_A_DAY} games a day. Please come back tomorrow.`, 429);
  const res = await env.DB.prepare(
    `INSERT INTO games (user_id, variant, pos_id, start_fen, moves, player_color, preset, variety, result, termination, time_control, opening, pgn, ply_count, created_at, extra)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ?17 IS NULL OR NOT EXISTS (SELECT 1 FROM games WHERE user_id = ?1 AND created_at > ?18 AND instr(extra, ?17))`
  ).bind(
    user.id,
    b.variant,
    Number.isInteger(b.pos_id) ? b.pos_id : null,
    startFen,
    b.moves.join(" "),
    b.player_color,
    PRESET_IDS.includes(b.preset) || REAL_PRESET.test(b.preset || "") ? b.preset : null,
    str(b.variety, 20),
    b.result,
    str(b.termination == null ? null : String(b.termination).replace(/[<>&"]/g, ""), 60),
    str(b.time_control, 12),
    str(b.opening, 60),
    str(b.pgn, 3e4),
    b.moves.length,
    now(),
    str(extra, 6e4),
    mark2,
    now() - SAVE_AGAIN
  ).run();
  const blind = res.meta.changes && /"bf":([1-5])[,}]/.exec(b.extra || "");
  if (blind) await addBlindfold(env, user, +blind[1], b.result);
  const id = res.meta.changes ? res.meta.last_row_id : (await env.DB.prepare("SELECT id FROM games WHERE user_id = ? AND created_at > ? AND instr(extra, ?) ORDER BY id LIMIT 1").bind(user.id, now() - SAVE_AGAIN - 6e4, mark2).first()).id;
  await markLate(env, "game", id, endedAt(b.late));
  if (res.meta.changes && real && !added && b.preset && b.variant === "standard" && normalStart(b)) {
    const ago = [b.late, b.took].every((n) => typeof n === "number" && n >= 0) ? b.late + b.took : null;
    try {
      await sparkGame(env, user.id, b, ago === null ? null : now() - ago);
    } catch (e) {
      await logError(env, "server", "spark game", e && e.message, e && e.stack);
    }
  }
  await invitedFriendPlayed(env, user.id);
  let rating = null, variantRating = null;
  if (/"rated":true/.test(extra || "")) {
    const r = await userRating(env, user.id);
    const last = r.history[r.history.length - 1];
    if (last && last.id === id) rating = { before: last.r - last.d, after: last.r, games: r.games, provisional: r.provisional };
  }
  if (/"vrated":true/.test(extra || "")) {
    const v = (await variantRatings(env, user.id)).find((x2) => x2.variant === b.variant);
    if (v && v.last && v.last.id === id) variantRating = !FREE_RATINGS.has(b.variant) && !(await planOf(env, user)).pro ? { variant: b.variant, locked: true } : { variant: b.variant, before: v.last.r - v.last.d, after: v.last.r, games: v.games, provisional: v.provisional };
  }
  return json({ ok: true, id, rating, variantRating });
}
var RATING_START = 1e3;
var botElo = (p) => p === "max" ? 3200 : /^e\d+$/.test(p || "") ? parseInt(p.slice(1), 10) : null;
function ratingFrom(rows) {
  let r = RATING_START, n = 0, peak = null, best2 = null;
  const history = [];
  for (const g of rows) {
    const o = botElo(g.preset);
    if (!o) continue;
    const k = n < 10 ? 60 : n < 30 ? 32 : 20;
    const e = 1 / (1 + Math.pow(10, (o - r) / 400));
    const sc = g.result === "win" ? 1 : g.result === "draw" ? 0.5 : 0;
    const before = r;
    r = Math.max(100, Math.round(r + k * (sc - e)));
    n++;
    history.push({ id: g.id, t: g.created_at, r, d: r - before, opp: o, res: g.result });
    if (n >= 10) peak = Math.max(peak || 0, r);
    if (sc === 1 && (!best2 || o > best2.opp)) best2 = { opp: o, id: g.id };
  }
  return { rating: r, games: n, provisional: n < 10, peak, bestWin: best2, history };
}
var RATED_SQL = `SELECT id, user_id, preset, result, created_at FROM games WHERE extra LIKE '%"rated":true%'`;
var FREE_RATINGS = /* @__PURE__ */ new Set(["standard", "chess960", "atomic", "atomic960"]);
var ratingsFor = (pro, list) => list.map((v) => pro || FREE_RATINGS.has(v.variant) ? v : { variant: v.variant, games: v.games, locked: true });
var movesFor = (pro, M) => pro ? M : { ...M, brilliant: null, counts: { ...M.counts, brilliant: null, speculative: null }, locked: true };
async function variantRatings(env, userId) {
  const { results } = await env.DB.prepare(`SELECT id, user_id, preset, result, created_at, variant FROM games WHERE user_id = ? AND extra LIKE '%"vrated":true%' ORDER BY created_at, id`).bind(userId).all();
  const by = /* @__PURE__ */ new Map();
  for (const g of results) {
    if (!by.has(g.variant)) by.set(g.variant, []);
    by.get(g.variant).push(g);
  }
  return [...by.entries()].map(([variant, rows]) => {
    const r = ratingFrom(rows);
    return { variant, rating: r.rating, games: r.games, provisional: r.provisional, peak: r.peak, last: r.history.length ? r.history[r.history.length - 1] : null };
  }).sort((a, b) => b.games - a.games);
}
async function userRating(env, userId) {
  const { results } = await env.DB.prepare(RATED_SQL + " AND user_id = ? ORDER BY created_at, id").bind(userId).all();
  return ratingFrom(results);
}
var DAY16 = 864e5;
var GOALS = [
  { id: "game", label: "Finish a game", need: 1 },
  { id: "puzzles", label: "Solve 5 puzzles", need: 5 },
  { id: "win", label: "Win a game", need: 1 }
];
async function progress(env, user, url) {
  return json(await progressData(env, user, url));
}
async function progressData(env, user, url) {
  let tz = parseInt(url.searchParams.get("tz") || "0", 10);
  if (!(tz >= -840 && tz <= 840)) tz = 0;
  const dayOf3 = (t2) => Math.floor((Number(t2) - tz * 6e4) / DAY16);
  await env.DB.prepare(DAILY_TABLE).run();
  const [gm, pz, rated, dailies] = await Promise.all([
    env.DB.prepare(`SELECT created_at, result, variant, preset, NOT (${COUNTED2} AND ${NOT_PAST}) AS added, start_fen, player_color,
      CASE WHEN json_valid(extra) THEN COALESCE(json_extract(extra, '$.takebacks'), 0) OR COALESCE(json_extract(extra, '$.hints'), 0) OR COALESCE(json_extract(extra, '$.coach'), 0) OR COALESCE(json_extract(extra, '$.evalShown'), 0) OR COALESCE(json_extract(extra, '$.odds'), 'none') != 'none' ELSE 0 END AS helped FROM games WHERE user_id = ?`).bind(user.id).all(),
    env.DB.prepare("SELECT created_at, ok FROM puzzle_attempts WHERE user_id = ?").bind(user.id).all(),
    env.DB.prepare(RATED_SQL + " AND user_id = ? ORDER BY created_at, id").bind(user.id).all(),
    env.DB.prepare("SELECT day FROM daily_puzzle WHERE user_id = ?").bind(user.id).all()
  ]);
  const days = /* @__PURE__ */ new Map();
  const get = (d2) => {
    if (!days.has(d2)) days.set(d2, { game: 0, puzzles: 0, win: 0 });
    return days.get(d2);
  };
  let games2 = 0, wins = 0, solved = 0;
  for (const g of gm.results) {
    if (g.added) {
      games2++;
      if (g.result === "win") wins++;
      continue;
    }
    const x = get(dayOf3(g.created_at));
    x.game++;
    games2++;
    if (g.result === "win") {
      x.win++;
      wins++;
    }
  }
  for (const p of pz.results) {
    const x = get(dayOf3(p.created_at));
    if (p.ok) {
      x.puzzles++;
      solved++;
    } else x.tried = (x.tried || 0) + 1;
  }
  for (const p of dailies.results) get(dayNum(p.day));
  const today = dayOf3(Date.now());
  const active = (d2) => days.has(d2);
  let streak = 0, d = active(today) ? today : today - 1;
  while (active(d)) {
    streak++;
    d--;
  }
  const sorted = [...days.keys()].sort((a, b) => a - b);
  let best2 = 0, run = 0, prev = null;
  for (const k of sorted) {
    run = prev !== null && k === prev + 1 ? run + 1 : 1;
    best2 = Math.max(best2, run);
    prev = k;
  }
  const perfect = [...days.values()].filter((x) => GOALS.every((g) => (x[g.id] || 0) >= g.need)).length;
  const t = days.get(today) || { game: 0, puzzles: 0, win: 0 };
  const goals = GOALS.map((g) => ({ ...g, have: Math.min(g.need, t[g.id] || 0), done: (t[g.id] || 0) >= g.need }));
  const R = ratingFrom(rated.results);
  const bestWin = R.bestWin ? R.bestWin.opp : 0, peak = R.peak || 0;
  const todayKey = new Date(Date.now() - tz * 6e4).toISOString().slice(0, 10);
  const [F, invited, DP, X] = await Promise.all([featureStats(env, user.id), friendsInvited(env, user.id), dailyStreak(env, user.id, todayKey), extraStats(env, user.id)]);
  const th = (t2) => (F.themes[t2] || { solved: 0 }).solved;
  const B = (id, icon, name, desc, have, need) => ({ id, icon, name, desc, have: Math.min(have, need), need, earned: have >= need });
  const badges = [
    B("first-game", "\u265F\uFE0F", "First game", "Finish a game", games2, 1),
    B("first-win", "\u{1F3C6}", "First win", "Win a game", wins, 1),
    B("games-10", "\u{1F3AF}", "Regular", "Finish 10 games", games2, 10),
    B("games-50", "\u{1F4AA}", "Dedicated", "Finish 50 games", games2, 50),
    B("games-100", "\u{1F4AF}", "Centurion", "Finish 100 games", games2, 100),
    B("streak-3", "\u{1F525}", "On fire", "Keep a 3-day streak", best2, 3),
    B("streak-7", "\u{1F4C5}", "Week warrior", "Keep a 7-day streak", best2, 7),
    B("streak-30", "\u{1F31F}", "Unstoppable", "Keep a 30-day streak", best2, 30),
    B("beat-1000", "\u2694", "Bot beater", "Win a rated game against the 1000 bot or stronger", bestWin >= 1e3 ? 1 : 0, 1),
    B("beat-1500", "\u{1F5E1}", "Giant slayer", "Win a rated game against the 1500 bot or stronger", bestWin >= 1500 ? 1 : 0, 1),
    B("beat-2000", "\u{1F409}", "Dragon slayer", "Win a rated game against the 2000 bot or stronger", bestWin >= 2e3 ? 1 : 0, 1),
    B("rating-1200", "\u{1F4C8}", "Climber", "Reach a 1200 rating (after 10 rated games)", peak >= 1200 ? 1 : 0, 1),
    B("rating-1500", "\u{1F680}", "High flyer", "Reach a 1500 rating (after 10 rated games)", peak >= 1500 ? 1 : 0, 1),
    B("rating-1800", "\u{1F451}", "Royalty", "Reach an 1800 rating (after 10 rated games)", peak >= 1800 ? 1 : 0, 1),
    B("puzzles-50", "\u{1F9E9}", "Puzzle solver", "Solve 50 puzzles", solved, 50),
    B("puzzles-500", "\u{1F9E0}", "Puzzle master", "Solve 500 puzzles", solved, 500),
    B("daily-7", "\u{1F5D3}", "Daily solver", "Solve the daily puzzle 7 days in a row", DP.best, 7),
    B("daily-30", "\u{1F9E9}", "Puzzle habit", "Solve the daily puzzle 30 days in a row", DP.best, 30),
    B("perfect-1", "\u2705", "Perfect day", "Complete all daily goals in one day", perfect, 1),
    B("perfect-7", "\u{1F3C5}", "Perfect week", "Complete all daily goals on 7 days", perfect, 7),
    // Lessons, tactics, blindfold and reviews.
    B("lesson-1", "\u{1F4D8}", "First lesson", "Finish a lesson", F.lessons, 1),
    B("lessons-10", "\u{1F4DA}", "Student", "Finish 10 lessons", F.lessons, 10),
    B("lessons-all", "\u{1F393}", "Graduate", `Finish all ${LESSON_COUNT} lessons`, F.lessons, LESSON_COUNT),
    B("fork-25", "\u{1F374}", "Fork master", "Solve 25 fork puzzles", th("fork"), 25),
    B("pin-25", "\u{1F4CC}", "Pin master", "Solve 25 pin puzzles", th("pin"), 25),
    B("mate-50", "\u2620", "Mate finder", "Solve 50 checkmate puzzles", th("mate"), 50),
    B("blind-1", "\u{1F648}", "Blind trust", "Win a blindfold training game", F.bfWins, 1),
    B("blind-5", "\u{1F441}", "Mind's eye", "Win at blindfold level 5", F.bfTop >= 5 ? 1 : 0, 1),
    B("review-10", "\u{1F50D}", "Self-critic", "Review 10 of your games", F.reviews, 10),
    B("brilliant-1", "!!", "Brilliant!", "Play a brilliant move (found in a game review)", F.brilliant, 1),
    // Friends who joined with your invite link.
    B("stars-1", "\u2B50", "Speedy finisher", "Earn your first star in the endgame challenges", X.stars, 1),
    B("stars-12", "\u{1F320}", "Endgame racer", "Earn 12 stars in the endgame challenges", X.stars, 12),
    B("stars-24", "\u{1F3C1}", "Endgame champion", "Get 3 stars in all 8 endgame challenges", X.threeStars, 8),
    B("vision-15", "\u{1F440}", "Sharp eyes", "Score 15 in a vision trainer drill", X.vision, 15),
    B("vision-30", "\u{1F985}", "Eagle eyes", "Score 30 in a vision trainer drill", X.vision, 30),
    B("quiz-10", "\u{1F4D6}", "Opening spotter", "Score 10 in the opening quiz", X.quiz, 10),
    B("quiz-20", "\u{1F393}", "Opening expert", "Score 20 in the opening quiz", X.quiz, 20),
    B("battle-1", "\u2694", "Battle winner", "Win a puzzle battle against a friend", X.battlesWon, 1),
    B("battle-10", "\u{1F6E1}", "Battle hero", "Win 10 puzzle battles", X.battlesWon, 10),
    B("tour-1", "\u{1F3AA}", "Tournament player", "Play in a friend tournament until the end", X.toursPlayed, 1),
    B("tour-win", "\u{1F947}", "Tournament winner", "Win (or share first place in) a friend tournament", X.toursWon, 1),
    B("invite-1", "\u{1F91D}", "Recruiter", "A friend joins CheckBlitz with your invite link", invited, 1),
    B("invite-3", "\u{1F4E3}", "Club builder", "3 friends join with your invite link", invited, 3),
    B("invite-10", "\u{1F3DB}", "Chess ambassador", "10 friends join with your invite link", invited, 10)
  ];
  const weekStart2 = today - 6, prevStart = today - 13;
  const perDay = Array.from({ length: 7 }, (_, i) => ({ day: weekStart2 + i, games: 0, puzzles: 0 }));
  const wk = { games: 0, wins: 0, draws: 0, losses: 0, puzzles: 0, prevGames: 0, prevPuzzles: 0, bestWin: null, variants: {} };
  for (const g of gm.results) {
    const d2 = dayOf3(g.created_at);
    if (d2 >= weekStart2) {
      wk.games++;
      perDay[d2 - weekStart2].games++;
      if (g.result === "win") {
        wk.wins++;
        const o = botElo(g.preset);
        if (o && !g.added && !g.helped && usualStart(g.variant, g.start_fen, g.player_color) && (!wk.bestWin || o > wk.bestWin.opp)) wk.bestWin = { opp: o, variant: g.variant, t: Number(g.created_at) };
      } else if (g.result === "draw") wk.draws++;
      else wk.losses++;
      wk.variants[g.variant] = (wk.variants[g.variant] || 0) + 1;
    } else if (d2 >= prevStart) wk.prevGames++;
  }
  for (const p of pz.results) {
    const d2 = dayOf3(p.created_at);
    if (!p.ok) continue;
    if (d2 >= weekStart2) {
      wk.puzzles++;
      perDay[d2 - weekStart2].puzzles++;
    } else if (d2 >= prevStart) wk.prevPuzzles++;
  }
  const weekMs = weekStart2 * DAY16 + tz * 6e4;
  wk.ratingChange = R.history.filter((h) => Number(h.t) >= weekMs).reduce((a, h) => a + h.d, 0);
  wk.ratedGames = R.history.filter((h) => Number(h.t) >= weekMs).length;
  wk.activeDays = perDay.filter((x) => days.has(x.day)).length;
  wk.topVariant = Object.entries(wk.variants).sort((a, b) => b[1] - a[1])[0] || null;
  wk.perDay = perDay.map((x) => ({ games: x.games, puzzles: x.puzzles, weekday: new Date(x.day * DAY16 + 12 * 36e5).getUTCDay() }));
  delete wk.variants;
  return {
    streak,
    bestStreak: best2,
    todayDone: active(today),
    daily: DP,
    goals,
    perfectDays: perfect,
    badges,
    week: wk,
    totals: { games: games2, wins, solved, activeDays: days.size }
  };
}
var DAILY_TABLE = "CREATE TABLE IF NOT EXISTS daily_puzzle (user_id INTEGER NOT NULL, day TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, day))";
var dayNum = (key) => Math.floor(Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)) / DAY16);
var validDay = (key, back = 1) => /^\d{4}-\d{2}-\d{2}$/.test(key || "") && dayNum(key) - Math.floor(now() / DAY16) <= 1 && Math.floor(now() / DAY16) - dayNum(key) <= back;
async function dailyStreak(env, userId, today) {
  await env.DB.prepare(DAILY_TABLE).run();
  const { results } = await env.DB.prepare("SELECT day FROM daily_puzzle WHERE user_id = ? ORDER BY day").bind(userId).all();
  const days = new Set(results.map((r) => dayNum(r.day)));
  let best2 = 0, run = 0, prev = null;
  for (const d2 of [...days].sort((a, b) => a - b)) {
    run = prev !== null && d2 === prev + 1 ? run + 1 : 1;
    best2 = Math.max(best2, run);
    prev = d2;
  }
  const t = dayNum(today);
  let streak = 0, d = days.has(t) ? t : t - 1;
  while (days.has(d)) {
    streak++;
    d--;
  }
  return { streak, best: best2, doneToday: days.has(t), total: days.size };
}
async function dailyPuzzleApi(request, env, user) {
  const url = new URL(request.url);
  if (request.method === "GET") {
    const today = url.searchParams.get("today");
    if (!validDay(today)) return err("Bad date.");
    return json(await dailyStreak(env, user.id, today));
  }
  const b = await readJson(request);
  if (!validDay(b.today, 7)) return err("Bad date.");
  await env.DB.prepare(DAILY_TABLE).run();
  if (b.solved) await env.DB.prepare("INSERT OR IGNORE INTO daily_puzzle (user_id, day, t) VALUES (?, ?, ?)").bind(user.id, b.today, now()).run();
  return json(await dailyStreak(env, user.id, b.today));
}
var featureTablesReady = false;
async function ensureFeatureTables(env) {
  if (featureTablesReady) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS lesson_done (user_id INTEGER NOT NULL, lesson_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, lesson_id))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS puzzle_theme_stats (user_id INTEGER NOT NULL, theme TEXT NOT NULL, played INTEGER NOT NULL DEFAULT 0, solved INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, theme))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS blindfold_stats (user_id INTEGER NOT NULL, level INTEGER NOT NULL, wins INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, level))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS reviewed_games (user_id INTEGER NOT NULL, game_id INTEGER NOT NULL, reviewed_at INTEGER NOT NULL, PRIMARY KEY (user_id, game_id))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS review_counts (user_id INTEGER NOT NULL, game_id INTEGER NOT NULL, brilliant INTEGER NOT NULL, great INTEGER NOT NULL, PRIMARY KEY (user_id, game_id))")
  ]);
  featureTablesReady = true;
}
var LESSON_IDS = new Set(lesson_data_default.map((l) => l.id));
async function lessonsDone(env, user) {
  await ensureFeatureTables(env);
  const { results } = await env.DB.prepare("SELECT lesson_id FROM lesson_done WHERE user_id = ?").bind(user.id).all();
  return json({ done: results.map((r) => r.lesson_id) });
}
async function lessonDone(request, env, user) {
  const b = await readJson(request);
  const ids = (Array.isArray(b.ids) ? b.ids : [b.id]).map(String).slice(0, 200).filter((x) => LESSON_IDS.has(x));
  if (!ids.length) return json({ ok: true });
  const tier = (await planOf(env, user)).pro ? "pro" : "free", open = ids.filter((id) => lessonOpenFor(lesson_data_default.find((l) => l.id === id), tier));
  if (!open.length) return json({ ok: true });
  await ensureFeatureTables(env);
  await env.DB.batch(open.map((id) => env.DB.prepare("INSERT OR IGNORE INTO lesson_done (user_id, lesson_id, created_at) VALUES (?, ?, ?)").bind(user.id, id, now())));
  return json({ ok: true });
}
async function featureStats(env, userId) {
  await ensureFeatureTables(env);
  const one = (sql) => env.DB.prepare(sql).bind(userId).first();
  const [ls, th, bf, rv, br] = await Promise.all([
    one("SELECT COUNT(*) AS n FROM lesson_done WHERE user_id = ?"),
    env.DB.prepare("SELECT theme, played, solved FROM puzzle_theme_stats WHERE user_id = ?").bind(userId).all(),
    one("SELECT COALESCE(SUM(wins), 0) AS wins, COALESCE(MAX(CASE WHEN wins > 0 THEN level END), 0) AS top FROM blindfold_stats WHERE user_id = ?"),
    one("SELECT COUNT(*) AS n FROM reviewed_games WHERE user_id = ?"),
    one("SELECT COALESCE(SUM(brilliant), 0) AS n FROM review_counts WHERE user_id = ?")
  ]);
  const themes = Object.fromEntries(th.results.map((r) => [r.theme, { played: r.played, solved: r.solved }]));
  return { lessons: ls.n, themes, bfWins: bf.wins, bfTop: bf.top, reviews: rv.n, brilliant: br.n };
}
function tacticScores(themes, overall) {
  const bar = overall === null ? 60 : overall;
  const tried = Object.entries(themes).filter(([t, v]) => REPORT_THEMES[t] && v.played >= 5).map(([t, v]) => ({ theme: t, name: REPORT_THEMES[t][0], lesson: REPORT_THEMES[t][1], played: v.played, solved: v.solved, pct: Math.round(100 * v.solved / v.played) }));
  return {
    weakest: tried.filter((x) => x.pct < bar).sort((a, b) => a.pct - b.pct || b.played - a.played).slice(0, 3),
    strongest: tried.filter((x) => x.pct >= bar).sort((a, b) => b.pct - a.pct || b.played - a.played).slice(0, 3)
  };
}
async function report(env, user, url) {
  let tz = parseInt(url.searchParams.get("tz") || "0", 10);
  if (!(tz >= -840 && tz <= 840)) tz = 0;
  const P2 = await progressData(env, user, url);
  const F = await featureStats(env, user.id);
  const dayOf3 = (t) => Math.floor((Number(t) - tz * 6e4) / DAY16);
  const today = dayOf3(Date.now()), weekMs = (today - 6) * DAY16 + tz * 6e4;
  const [pz, ls, rv, mk, rated] = await Promise.all([
    env.DB.prepare("SELECT ok, rating_after, created_at FROM puzzle_attempts WHERE user_id = ? ORDER BY id").bind(user.id).all(),
    env.DB.prepare("SELECT lesson_id FROM lesson_done WHERE user_id = ? AND created_at >= ?").bind(user.id, weekMs).all(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM reviewed_games WHERE user_id = ? AND reviewed_at >= ?").bind(user.id, weekMs).first(),
    env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(solved), 0) AS fixed FROM mistakes WHERE user_id = ? AND created_at >= ?").bind(user.id, weekMs).first().catch(() => ({ n: 0, fixed: 0 })),
    env.DB.prepare(RATED_SQL + " AND user_id = ? ORDER BY created_at, id").bind(user.id).all()
  ]);
  const R = ratingFrom(rated.results), cards = (await cardsLeft(env, user, new Date(today * DAY16).toISOString().slice(0, 10)).catch(() => ({ today: 0 }))).today;
  const rows = pz.results, before = rows.filter((r) => Number(r.created_at) < weekMs), inWeek2 = rows.filter((r) => Number(r.created_at) >= weekMs);
  let was = before.length ? before[before.length - 1].rating_after : 1200, change = 0;
  for (const r of inWeek2) {
    if (Math.abs(r.rating_after - was) <= 61) change += r.rating_after - was;
    was = r.rating_after;
  }
  const puzzles2 = { tried: inWeek2.length, solved: inWeek2.filter((r) => r.ok).length, ratingNow: rows.length ? rows[rows.length - 1].rating_after : null, change };
  const overall = rows.length ? Math.round(100 * rows.filter((r) => r.ok).length / rows.length) : null;
  const { weakest, strongest } = tacticScores(F.themes, overall);
  const todo = [];
  if (weakest[0] && overall !== null && weakest[0].pct < overall) todo.push({ icon: "\u{1F9E9}", text: `${weakest[0].name} are your weakest tactic (${weakest[0].pct}% solved, against ${overall}% overall). Do the lesson, then 10 puzzles on it.`, link: weakest[0].lesson ? "/lessons?l=" + weakest[0].lesson : "/puzzles?mode=themes&theme=" + weakest[0].theme, label: weakest[0].lesson ? "Open the lesson" : "Practise" });
  if (P2.week.games && !rv.n) todo.push({ icon: "\u{1F50D}", text: `You played ${P2.week.games} game${P2.week.games === 1 ? "" : "s"} this week but reviewed none. Reviewing shows your mistakes and turns them into puzzles.`, link: "/stats", label: "Your games" });
  if (cards && (await planOf(env, user)).pro) todo.push({ icon: "\u{1F9E0}", text: `${cards} mistake${cards === 1 ? "" : "s"} from your games ${cards === 1 ? "is" : "are"} ready to try again today.`, link: "/puzzles?mode=mistakes", label: "My mistakes" });
  if (puzzles2.tried < 20) todo.push({ icon: "\u26A1", text: `Only ${puzzles2.tried} puzzle${puzzles2.tried === 1 ? "" : "s"} this week. Five a day is a great habit for spotting tactics.`, link: "/puzzles", label: "Puzzles" });
  if (F.lessons < LESSON_COUNT) todo.push({ icon: "\u{1F393}", text: `You've finished ${F.lessons} of ${LESSON_COUNT} lessons. The next one only takes a few minutes.`, link: "/lessons", label: "Lessons" });
  return json({
    week: P2.week,
    streak: P2.streak,
    bestStreak: P2.bestStreak,
    rating: { now: R.rating, games: R.games, provisional: R.provisional },
    puzzles: puzzles2,
    overall,
    weakest,
    strongest,
    lessonsThisWeek: ls.results.length,
    lessonsTotal: F.lessons,
    reviews: rv.n,
    mistakes: { new: mk.n, fixed: mk.fixed },
    badges: P2.badges.filter((b) => b.earned).length,
    badgeTotal: P2.badges.length,
    todo: todo.slice(0, 4)
  });
}
async function letter(request, env, user) {
  const got = request.method === "POST" ? await writeLetter(env, user, now(), await readJson(request), (await planOf(env, user)).pro, { RATED_SQL, ratingFrom, tacticScores }) : await getLetter(env, user, now(), new URL(request.url).searchParams.get("week"));
  return got ? json({ ...got, coach: (await (await getCoach(env, user)).json()).coach }) : err("There is no letter from that week.", 404);
}
async function profile(env, viewer, name, url) {
  const u = await playerByName(env, String(name || "").slice(0, 40));
  if (!u) return err("No player with that name.", 404);
  const [P2, R, V, tot, recent, pz] = await Promise.all([
    progressData(env, u, url),
    userRating(env, u.id),
    variantRatings(env, u.id),
    env.DB.prepare(`SELECT COUNT(*) AS games, COALESCE(SUM(result = 'win'), 0) AS wins, COALESCE(SUM(result = 'draw'), 0) AS draws, COALESCE(SUM(result = 'loss'), 0) AS losses FROM games WHERE user_id = ?`).bind(u.id).first(),
    env.DB.prepare("SELECT id, variant, player_color, preset, result, termination, opening, ply_count, created_at, extra FROM games WHERE user_id = ? ORDER BY created_at DESC LIMIT 10").bind(u.id).all(),
    env.DB.prepare("SELECT rating, solved, best_streak FROM puzzle_stats WHERE user_id = ?").bind(u.id).first()
  ]);
  const bestWins = R.history.filter((h) => h.res === "win").sort((a, b) => b.opp - a.opp || b.t - a.t).slice(0, 5).map((h) => ({ opp: h.opp, t: h.t, id: h.id }));
  if (bestWins.length) {
    const { results } = await env.DB.prepare("SELECT id, preset, extra FROM games WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(bestWins.map((w) => w.id))).all();
    for (const w of bestWins) {
      const g = results.find((x) => x.id === w.id);
      if (g) w.against = botNameOf(g.preset, g.extra, viewer.id === u.id);
    }
  }
  await ensureExtraTables(env);
  const shares = await env.DB.prepare("SELECT game_id, token FROM game_shares WHERE user_id = ?").bind(u.id).all();
  const shareOf = Object.fromEntries(shares.results.map((x) => [x.game_id, shareToken(x)]));
  const isMe = viewer.id === u.id, { pro } = await planOf(env, viewer);
  const names = isMe ? (await env.DB.prepare("SELECT game_id, name FROM game_names WHERE user_id = ?").bind(u.id).all()).results : [];
  const nameOf = Object.fromEntries(names.map((x) => [x.game_id, x.name]));
  return json({
    username: u.username,
    joined: u.created_at,
    me: isMe,
    relation: isMe ? null : await relationTo(env, viewer.id, u.id),
    rating: { rating: R.rating, games: R.games, provisional: R.provisional, peak: R.peak, history: R.history.map((h) => h.r) },
    variantRatings: ratingsFor(pro, V.map(({ last, ...v }) => v)),
    totals: tot,
    puzzles: pz ? { rating: Math.round(pz.rating), solved: pz.solved, bestStreak: pz.best_streak } : null,
    streak: P2.streak,
    bestStreak: P2.bestStreak,
    daily: P2.daily,
    badges: P2.badges.filter((b) => b.earned).map(({ id, icon, name: name2, desc }) => ({ id, icon, name: name2, desc })),
    badgeTotal: P2.badges.length,
    moves: movesFor(pro, await brilliantTotals(env, u.id)),
    league: await leagueOf(env, u.id),
    bestWins: bestWins.map((w) => ({ ...w, name: nameOf[w.id] || null })),
    recent: recent.results.map(({ extra, ...g }) => ({ ...g, name: nameOf[g.id] || null, against: botNameOf(g.preset, extra, isMe), opponent: opponentOf(extra) && (isMe ? opponentOf(extra) : "a friend"), ...isMe ? {} : { termination: publicEnding(g.termination), opening: publicOpening(g.opening) }, share: shareOf[g.id] || null, id: isMe || viewer.role === "admin" ? g.id : null }))
  });
}
function botNameOf(preset, extra, own) {
  let ex = {};
  try {
    ex = JSON.parse(extra || "{}") || {};
  } catch (e) {
  }
  return rivalOf(preset, own ? ex : { ...ex, coachName: ex.bot === "coach" ? "Coach" : void 0 });
}
function opponentOf(extra) {
  try {
    return (JSON.parse(extra || "{}") || {}).opponent || null;
  } catch (e) {
    return null;
  }
}
async function gameWithKey(env, user, key) {
  if (!/^[\w-]{8,64}$/.test(key)) return err("Bad key.");
  const g = await env.DB.prepare("SELECT id FROM games WHERE user_id = ? AND instr(extra, ?) ORDER BY id LIMIT 1").bind(user.id, `"key":"${key}"`).first();
  return json({ id: g ? g.id : null });
}
async function listGames(env, user) {
  await ensureExtraTables(env);
  const { results } = await env.DB.prepare(
    `SELECT g.id, g.variant, g.pos_id, g.player_color, g.preset, g.result, g.termination, g.time_control, g.opening, g.ply_count, g.created_at, g.extra, n.name
     FROM games g LEFT JOIN game_names n ON n.game_id = g.id WHERE g.user_id = ? ORDER BY g.created_at DESC LIMIT 100`
  ).bind(user.id).all();
  for (const g of results) {
    g.opponent = opponentOf(g.extra);
    g.against = botNameOf(g.preset, g.extra, true);
    let ex = {};
    try {
      ex = JSON.parse(g.extra || "{}") || {};
    } catch (e) {
    }
    g.bot = { bot: ex.bot, coachName: ex.coachName, ladder: ex.ladder, story: ex.story, legend: ex.legend, past: ex.past, find: !!ex.find };
    delete g.extra;
  }
  return json({ games: results });
}
var PUBLIC_SOURCES = "('famous', 'broadcast')";
var htmlEsc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function personName(n) {
  n = String(n || "?").trim().replace("Fran\u0437ois", "Fran\xE7ois");
  const m = n.match(/^([^,]+),\s*([^,]+)$/);
  return m ? `${m[2].trim()} ${m[1].trim()}` : n;
}
var slugify = (t) => String(t).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
var hasNames = (g) => personName(g.white) !== "?" || personName(g.black) !== "?";
var gamePath = (g) => `/games/${g.id}-${slugify(`${personName(g.white)} vs ${personName(g.black)} ${g.year || ""}`)}`;
var resultWords = (r) => r === "1-0" ? "White won" : r === "0-1" ? "Black won" : r === "1/2-1/2" ? "Draw" : "Result unknown";
async function gameTemplate(env, request) {
  const res = await page(env, request, "/gamepage");
  return res.text();
}
function fillTemplate(tpl, head, content, title) {
  return tpl.replace(/<title>[^<]*<\/title>/, () => `<title>${htmlEsc(title)}</title>`).replace("<!--HEAD-->", () => head).replace("<!--CONTENT-->", () => content);
}
var pageHeaders = { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=600", "x-public-page": "1" };
var LIST_HOURS = 6;
var publicGames = null;
async function publicGameList(env) {
  if (publicGames && now() - publicGames.t < LIST_HOURS * 36e5) return publicGames.list;
  const key = new Request("https://games.cache/public-list-2"), kept2 = await caches.default.match(key).catch(() => null);
  if (kept2) {
    publicGames = await kept2.json();
    return publicGames.list;
  }
  const { results } = await env.DB.prepare(`SELECT id, source, white, black, white_elo, black_elo, year, result, event FROM db_games WHERE source IN ${PUBLIC_SOURCES} ORDER BY id`).all();
  publicGames = { t: now(), list: results };
  await caches.default.put(key, new Response(JSON.stringify(publicGames), { headers: { "content-type": "application/json", "cache-control": `public, max-age=${LIST_HOURS * 3600}` } })).catch(() => {
  });
  return results;
}
var byYear = (a, b) => (a.year || 0) - (b.year || 0) || a.id - b.id;
async function gamePage(env, request, id) {
  const g = await env.DB.prepare(`SELECT id, source, white, black, white_elo, black_elo, result, date, year, event, site, eco, opening, moves, ply FROM db_games WHERE id = ? AND source IN ${PUBLIC_SOURCES}`).bind(id).first();
  if (!g) return notFoundPage("This game doesn\u2019t exist, or it isn\u2019t here any more.");
  const url = new URL(request.url), want = gamePath(g);
  if (url.pathname !== want) return Response.redirect(url.origin + want, 301);
  const W = personName(g.white), B = personName(g.black), moves = (g.moves || "").split(" ").filter(Boolean);
  const nMoves = Math.ceil(moves.length / 2);
  const title = `${W} vs ${B}${g.year ? ", " + g.year : ""} \xB7 CheckBlitz`;
  const desc = `${W} vs ${B}${g.event ? ", " + g.event : ""}${g.year ? " (" + g.year + ")" : ""}. ${resultWords(g.result)} in ${nMoves} moves${g.opening ? ". Opening: " + g.opening : ""}. Play through every move on CheckBlitz.`;
  const canon = "https://checkblitz.com" + want;
  const same2 = /* @__PURE__ */ new Set([g.white, g.black]);
  const more = (await publicGameList(env)).filter((m) => m.id !== g.id && (same2.has(m.white) || same2.has(m.black))).sort(byYear).slice(0, 10);
  let mv = "";
  moves.forEach((san, i) => {
    if (i % 2 === 0) mv += `<span class="n">${i / 2 + 1}.</span>`;
    mv += `<span class="m">${htmlEsc(san)}</span> `;
  });
  const elo = (e) => e ? `<span class="elo">${e}</span>` : "";
  const ld = { "@context": "https://schema.org", "@type": "Game", name: `${W} vs ${B}`, description: desc, url: canon };
  const head = `<meta name="description" content="${htmlEsc(desc)}">
<link rel="canonical" href="${canon}">
<meta property="og:type" content="article"><meta property="og:site_name" content="CheckBlitz">
<meta property="og:title" content="${htmlEsc(title)}"><meta property="og:description" content="${htmlEsc(desc)}"><meta property="og:url" content="${canon}">
<meta property="og:image" content="https://checkblitz.com/landing/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}<\/script>`;
  const content = `<p class="small"><a href="/games">\u2190 All famous games</a></p>
<h1>${htmlEsc(W)} vs ${htmlEsc(B)}</h1>
<p class="sub">${htmlEsc([g.event, g.year].filter(Boolean).join(" \xB7 "))}${g.result ? " \xB7 <b>" + htmlEsc(g.result) + "</b> (" + resultWords(g.result) + ")" : ""} \xB7 ${nMoves} moves</p>
<div class="layout">
  <div>
    <div class="pl" id="pl-top"></div>
    <div class="board" id="board"></div>
    <div class="pl" id="pl-bot"></div>
    <div hidden><div id="pl-white-src"><span>\u2654 ${htmlEsc(W)}${elo(g.white_elo)}</span></div><div id="pl-black-src"><span>\u265A ${htmlEsc(B)}${elo(g.black_elo)}</span></div></div>
    <div class="ctrl"><button id="b-first" title="Start">\u23EE</button><button id="b-prev" title="Back (\u2190)">\u25C0</button><button id="b-next" title="Forward (\u2192)">\u25B6</button><button id="b-last" title="End">\u23ED</button><button id="b-flip" title="Flip board">\u21C5</button></div>
  </div>
  <div>
    <div class="card"><div class="acts">
      <a class="main" href="/board?dbgame=${g.id}">\u{1F50D} Review with Stockfish</a>
      <a href="/gif?game=${g.id}">\u{1F39E} Make a video or GIF</a>
      <a href="/board">\u265F\uFE0F Play a bot</a>
    </div><p class="muted small" style="margin:8px 0 0">Reviewing needs a free account (new accounts start with Pro for free).</p></div>
    <div class="card"><h2>Moves</h2><div class="moves" id="moves">${mv || '<span class="muted">No moves recorded.</span>'}</div></div>
    <div class="card"><h2>About this game</h2><div class="facts">
      <b>White</b><span>${htmlEsc(W)}${g.white_elo ? " (" + g.white_elo + ")" : ""}</span>
      <b>Black</b><span>${htmlEsc(B)}${g.black_elo ? " (" + g.black_elo + ")" : ""}</span>
      ${g.event ? `<b>Event</b><span>${htmlEsc(g.event)}</span>` : ""}
      ${g.year ? `<b>Year</b><span>${g.year}</span>` : ""}
      ${g.opening ? `<b>Opening</b><span>${htmlEsc(g.opening)}${g.eco ? " (" + htmlEsc(g.eco) + ")" : ""}</span>` : ""}
      <b>Result</b><span>${htmlEsc(g.result || "?")} \xB7 ${resultWords(g.result)}</span>
    </div></div>
    ${more.length ? `<div class="card more"><h2>More games with these players</h2>${more.map((m) => `<a href="${gamePath(m)}">${htmlEsc(personName(m.white))} vs ${htmlEsc(personName(m.black))} <span>${m.year || ""} \xB7 ${htmlEsc(m.result || "")}</span></a>`).join("")}</div>` : ""}
  </div>
</div>
<script type="application/json" id="game-data">${JSON.stringify({ id: g.id, moves: g.moves || "" }).replace(/</g, "\\u003c")}<\/script>`;
  return new Response(fillTemplate(await gameTemplate(env, request), head, content, title), { headers: pageHeaders });
}
async function gamesIndex(env, request) {
  const results = (await publicGameList(env)).filter(hasNames).sort((a, b) => (b.source === "broadcast") - (a.source === "broadcast") || byYear(a, b));
  const groups = /* @__PURE__ */ new Map();
  for (const g of results) {
    const k = g.source === "broadcast" ? "\u{1F3C6} Recent top events" : !g.year ? "Year unknown" : g.year < 1800 ? "Before 1800" : `${Math.floor(g.year / (g.year < 1900 ? 50 : 10)) * (g.year < 1900 ? 50 : 10)}s`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(g);
  }
  const title = "Famous chess games: play through every move \xB7 CheckBlitz";
  const desc = `${results.length} famous chess games from the 1600s to today, including World Championship games. Play through every move, free.`;
  const head = `<meta name="description" content="${htmlEsc(desc)}">
<link rel="canonical" href="https://checkblitz.com/games">
<meta property="og:type" content="website"><meta property="og:site_name" content="CheckBlitz"><meta property="og:title" content="${htmlEsc(title)}"><meta property="og:description" content="${htmlEsc(desc)}">
<meta property="og:url" content="https://checkblitz.com/games"><meta property="og:image" content="https://checkblitz.com/landing/og.jpg"><meta name="twitter:card" content="summary_large_image">`;
  let list = "";
  for (const [k, gs] of groups) {
    list += `<h3>${htmlEsc(k)}</h3>`;
    for (const g of gs) list += `<a href="${gamePath(g)}"${g.event ? ` data-e="${htmlEsc(g.event)}"` : ""}><span class="y">${g.year || ""}</span><span>${htmlEsc(personName(g.white))} vs ${htmlEsc(personName(g.black))}</span><span class="r">${htmlEsc(g.result || "")}</span></a>`;
  }
  const content = `<h1>Famous chess games</h1>
<p class="sub">${results.length} games, from the oldest recorded games to this year\u2019s top events. Tap one to play through it move by move.</p>
<input id="filter" placeholder="Search players, years or events\u2026" autocomplete="off"><div class="muted small" id="shown"></div>
<div class="list">${list}</div>`;
  return new Response(fillTemplate(await gameTemplate(env, request), head, content, title), { headers: pageHeaders });
}
async function gamesSitemap(env) {
  const results = await publicGameList(env);
  const urls = ["https://checkblitz.com/games", ...results.filter(hasNames).map((g) => "https://checkblitz.com" + gamePath(g))];
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${htmlEsc(u)}</loc></url>`).join("\n")}
</urlset>
`,
    { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } }
  );
}
var WEEK_TARGETS = ["e800", "e1000", "e600", "e1200", "e900", "e1100", "e700", "e1300"];
var IST4 = 5.5 * 36e5;
var WEEK2 = 7 * 864e5;
function challengeWeek(t = Date.now()) {
  const d = new Date(t + IST4);
  const day = (d.getUTCDay() + 6) % 7;
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day) - IST4;
  const n = Math.floor((start + IST4 - Date.UTC(2024, 0, 1)) / WEEK2);
  return { n, start, end: start + WEEK2, target: WEEK_TARGETS[(n % WEEK_TARGETS.length + WEEK_TARGETS.length) % WEEK_TARGETS.length] };
}
async function challengeApi(env, user) {
  const w = challengeWeek();
  await ensureLate(env);
  const { results } = await env.DB.prepare(`SELECT g.id, g.user_id, u.username, u.role, g.ply_count, g.created_at FROM games g JOIN users u ON u.id = g.user_id
    WHERE g.preset = ? AND g.variant = 'standard' AND g.result = 'win' AND g.created_at >= ? AND g.created_at < ? AND g.extra LIKE '%"rated":true%' AND u.disabled = 0 AND ${inWeek("game", "g.id", w.start)}
    ORDER BY g.ply_count, g.created_at`).bind(w.target, w.start, w.end).all();
  const best2 = /* @__PURE__ */ new Map();
  for (const g of results) if (!best2.has(g.user_id)) best2.set(g.user_id, g);
  const board = [...best2.values()].map((g, i) => ({ rank: i + 1, username: g.username, moves: Math.ceil(g.ply_count / 2), at: g.created_at, me: !!user && g.user_id === user.id, id: g.user_id === (user && user.id) ? g.id : void 0 }));
  const plan = user ? await planOf(env, user) : { pro: false };
  const mine = board.find((r) => r.me) || null;
  const { n: games2 } = user ? await env.DB.prepare(`SELECT COUNT(*) AS n FROM games WHERE user_id = ? AND preset = ? AND variant = 'standard' AND created_at >= ? AND created_at < ? AND extra LIKE '%"rated":true%' AND ${inWeek("game", "games.id", w.start)}`).bind(user.id, w.target, w.start, w.end).first() : { n: 0 };
  return json({
    week: w.n,
    start: w.start,
    end: w.end,
    target: w.target,
    elo: parseInt(w.target.slice(1), 10),
    players: board.length,
    others: [...best2.values()].filter((g) => g.role !== "admin").length,
    guest: !user,
    pro: !!plan.pro,
    mine,
    tries: games2,
    leaderboard: plan.pro ? board.slice(0, 25) : null
  });
}
var pushTables = false;
async function ensurePushTables(env) {
  if (pushTables) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS push_keys (id INTEGER PRIMARY KEY, public_key TEXT NOT NULL, private_jwk TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, user_id INTEGER, created_at INTEGER NOT NULL, last_sent TEXT)")
  ]);
  pushTables = true;
}
async function vapidKeys(env) {
  await ensurePushTables(env);
  let k = await env.DB.prepare("SELECT public_key, private_jwk FROM push_keys WHERE id = 1").first();
  if (!k) {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const pub = b64u(await crypto.subtle.exportKey("raw", pair.publicKey));
    const jwk = JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey));
    await env.DB.prepare("INSERT OR IGNORE INTO push_keys (id, public_key, private_jwk) VALUES (1, ?, ?)").bind(pub, jwk).run();
    k = await env.DB.prepare("SELECT public_key, private_jwk FROM push_keys WHERE id = 1").first();
  }
  return k;
}
var PUSH_HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|(.+\.)?push\.services\.mozilla\.com|(.+\.)?push\.apple\.com|(.+\.)?notify\.windows\.com)$/;
function pushHost(env, endpoint) {
  if (env.TEST_PUSH && endpoint.startsWith(env.TEST_PUSH)) return true;
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.port && !u.username && PUSH_HOSTS.test(u.hostname);
  } catch (e) {
    return false;
  }
}
var goodEndpoint = (env, ep) => /^https?:\/\/[^\s]{10,1000}$/.test(ep) && pushHost(env, ep);
var pushSigned = /* @__PURE__ */ new Map();
async function pushSignature(env, aud) {
  const t = Math.floor(now() / 1e3), k = await vapidKeys(env), had = pushSigned.get(aud);
  if (had && had.key === k.public_key && had.until > t + 3600) return had.header;
  const key = await crypto.subtle.importKey("jwk", JSON.parse(k.private_jwk), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const part2 = (o) => b64u(new TextEncoder().encode(JSON.stringify(o))), until = t + 12 * 3600;
  const said2 = part2({ typ: "JWT", alg: "ES256" }) + "." + part2({ aud, exp: until, sub: "https://checkblitz.com" });
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(said2));
  const header = `vapid t=${said2}.${b64u(sig)}, k=${k.public_key}`;
  pushSigned.set(aud, { key: k.public_key, until, header });
  return header;
}
async function sendPush(env, endpoint, headers, body) {
  try {
    const Authorization = await pushSignature(env, new URL(endpoint).origin);
    const r = await fetch(endpoint, { method: "POST", headers: { ...headers, Authorization, ...body ? { "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream" } : { "Content-Length": "0" } }, body, signal: AbortSignal.timeout(5e3) });
    return r.status;
  } catch (e) {
    return 0;
  }
}
async function pushSubscribe(request, env, user) {
  const b = await readJson(request);
  const ep = String(b.endpoint || "");
  if (!goodEndpoint(env, ep)) return err("Daily reminders don\u2019t work in this browser. Please try Chrome, Firefox, Edge or Safari.");
  const [n] = await countTry(env, ["p:" + await shortHash("push:" + networkOf(request))], now(), DAY16);
  if (n > 100) return err("Too many reminders were switched on from your network today. Please try again tomorrow.", 429);
  await ensurePushTables(env);
  await env.DB.prepare("INSERT INTO push_subs (endpoint, user_id, created_at) VALUES (?, ?, ?) ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id").bind(ep, user ? user.id : null, now()).run();
  return json({ ok: true });
}
async function pushUnsubscribe(request, env) {
  const b = await readJson(request);
  await ensurePushTables(env);
  await env.DB.prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(String(b.endpoint || "")).run();
  return json({ ok: true });
}
async function sendDailyReminders(env) {
  await ensurePushTables(env);
  const today = dayKey();
  const { results } = await env.DB.prepare("SELECT endpoint FROM push_subs WHERE last_sent IS NULL OR last_sent < ? ORDER BY created_at LIMIT 40").bind(today).all();
  let sent = 0, gone = 0;
  for (const { endpoint } of results) {
    if (!pushHost(env, endpoint)) {
      await env.DB.prepare("UPDATE push_subs SET last_sent = ? WHERE endpoint = ?").bind(today, endpoint).run();
      continue;
    }
    const status = await sendPush(env, endpoint, { TTL: "43200", Urgency: "normal" });
    if (status === 404 || status === 410) {
      await env.DB.prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(endpoint).run();
      gone++;
    } else {
      await env.DB.prepare("UPDATE push_subs SET last_sent = ? WHERE endpoint = ?").bind(today, endpoint).run();
      if (status >= 200 && status < 300) sent++;
    }
  }
  return { sent, gone, tried: results.length };
}
var ALERT_WAIT = 18e3;
var SEEN_FOR = 16e3;
var ALERT_DEVICES = 10;
var ALERT_GAMES_AN_HOUR = 10;
var turnTables = false;
async function ensureTurnTables(env) {
  if (turnTables) return;
  await env.DB.batch([
    // session: the login it was switched on with. seen_game and seen_at: the game this player last had open, and when.
    env.DB.prepare("CREATE TABLE IF NOT EXISTS turn_alerts (endpoint TEXT PRIMARY KEY, user_id INTEGER NOT NULL, session TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at INTEGER NOT NULL, seen_game TEXT, seen_at INTEGER NOT NULL DEFAULT 0)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_turn_alerts_user ON turn_alerts(user_id)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS turn_sent (user_id INTEGER NOT NULL, game_id TEXT NOT NULL, ply INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, game_id))")
  ]);
  turnTables = true;
}
var sessionOf = (request) => sha256(getCookie(request, SESSION_COOKIE) || "");
async function turnAlertsOn(request, env, user) {
  const b = await readJson(request), ep = String(b.endpoint || ""), { p256dh, auth } = b.keys || {};
  if (!goodEndpoint(env, ep) || !goodKeys(String(p256dh || ""), String(auth || ""))) return err("Alerts don\u2019t work in this browser. Please try Chrome, Firefox, Edge or Safari.");
  const [n] = await countTry(env, ["p:" + await shortHash("push:" + networkOf(request))], now(), DAY16);
  if (n > 100) return err("Alerts were switched on too often from your network today. Please try again tomorrow.", 429);
  await ensureTurnTables(env);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO turn_alerts (endpoint, user_id, session, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, session = excluded.session, p256dh = excluded.p256dh, auth = excluded.auth, created_at = excluded.created_at, seen_at = 0`).bind(ep, user.id, await sessionOf(request), p256dh, auth, now()),
    env.DB.prepare("DELETE FROM turn_alerts WHERE user_id = ?1 AND endpoint NOT IN (SELECT endpoint FROM turn_alerts WHERE user_id = ?1 ORDER BY created_at DESC LIMIT ?2)").bind(user.id, ALERT_DEVICES)
  ]);
  return json({ ok: true });
}
async function turnAlertsOff(request, env) {
  const ep = String((await readJson(request)).endpoint || "");
  await ensureTurnTables(env);
  await env.DB.prepare("DELETE FROM turn_alerts WHERE endpoint = ?").bind(ep).run();
  return json({ ok: true });
}
async function pushState(request, env, user) {
  const ep = String((await readJson(request)).endpoint || "");
  await ensurePushTables(env);
  await ensureTurnTables(env);
  const daily = await env.DB.prepare("SELECT 1 FROM push_subs WHERE endpoint = ?").bind(ep).first();
  const other2 = await env.DB.prepare("SELECT 1 FROM turn_alerts WHERE endpoint = ? AND user_id != ?").bind(ep, user ? user.id : 0).first();
  const turn = user && await env.DB.prepare("SELECT session FROM turn_alerts WHERE endpoint = ? AND user_id = ?").bind(ep, user.id).first();
  if (turn) {
    const s = await sessionOf(request);
    if (turn.session !== s) await env.DB.prepare("UPDATE turn_alerts SET session = ? WHERE endpoint = ?").bind(s, ep).run();
  }
  return json({ daily: !!daily, turns: !!turn, other: !!other2 });
}
async function gameSeen(env, user, id, away) {
  await ensureTurnTables(env);
  if (away) await env.DB.prepare("UPDATE turn_alerts SET seen_at = 0 WHERE user_id = ? AND seen_game = ?").bind(user.id, id).run();
  else await env.DB.prepare("UPDATE turn_alerts SET seen_game = ?, seen_at = ? WHERE user_id = ?").bind(id, now(), user.id).run();
}
async function turnAlert(env, id, actorId, wait = ALERT_WAIT) {
  await ensureTurnTables(env);
  const plies = (g3) => g3.moves ? g3.moves.split(" ").length : 0;
  const g = await onlineLoad(env, id);
  if (!g || g.status !== "active") return;
  const [to, other2] = plies(g) % 2 ? [g.black_id, g.white_id] : [g.white_id, g.black_id];
  if (!to || isGuestId(to) || to === actorId) return;
  const devices = async () => (await env.DB.prepare("SELECT a.* FROM turn_alerts a JOIN sessions s ON s.token_hash = a.session AND s.user_id = a.user_id AND s.expires_at > ? WHERE a.user_id = ?").bind(now(), to).all()).results;
  if (!(await devices()).length || await hasBlocked(env, to, other2)) return;
  await new Promise((ok) => setTimeout(ok, wait));
  const [g2, list] = await Promise.all([onlineLoad(env, id), devices()]), t = now();
  if (!g2 || g2.status !== "active" || plies(g2) !== plies(g)) return;
  if (!list.length || list.some((d) => d.seen_game === id && d.seen_at > t - SEEN_FOR)) return;
  const c = clocksNow(g2, t), left = g2.base_ms && g2.turn_since ? c[c.turn] : DAY16;
  if (left < 5e3) return;
  const hour = await env.DB.prepare("SELECT COUNT(*) AS n FROM turn_sent WHERE user_id = ? AND t > ? AND game_id != ?").bind(to, t - 36e5, id).first();
  if (hour.n >= ALERT_GAMES_AN_HOUR) return;
  const mine = await env.DB.prepare(`INSERT INTO turn_sent (user_id, game_id, ply, t) VALUES (?1, ?2, ?3, ?4)
    ON CONFLICT (user_id, game_id) DO UPDATE SET ply = excluded.ply, t = excluded.t WHERE ply != excluded.ply`).bind(to, id, plies(g), t).run();
  if (!mine.meta.changes) return;
  const message = JSON.stringify({ kind: "turn", game: id, start: !plies(g) });
  await Promise.all(list.map(async (d) => {
    const status = await sendPush(env, d.endpoint, { TTL: String(Math.ceil(left / 1e3)), Urgency: "high", Topic: id }, await encryptPush(message, d.p256dh, d.auth));
    if (status === 404 || status === 410) await env.DB.prepare("DELETE FROM turn_alerts WHERE endpoint = ?").bind(d.endpoint).run();
    else if (status < 200 || status > 299) await logError(env, "server", "turn alert", `The push service answered ${status}`, new URL(d.endpoint).hostname);
  }));
}
async function turnCleanup(env) {
  await ensureTurnTables(env);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM turn_sent WHERE t < ?").bind(now() - 7 * DAY16),
    env.DB.prepare("DELETE FROM turn_alerts WHERE created_at < ? AND session NOT IN (SELECT token_hash FROM sessions)").bind(now() - 90 * DAY16)
  ]);
}
async function leaderboardsApi(env, user) {
  const me = user ? user.username : null;
  const mark2 = (rows) => rows.map((r) => ({ ...r, me: r.username === me }));
  const [puz, rush3, rush5, survival, daily, games2, ch, pros] = await Promise.all([
    env.DB.prepare(`SELECT u.username, ROUND(p.rating) AS rating, p.played FROM puzzle_stats p JOIN users u ON u.id = p.user_id
      WHERE u.role != 'admin' AND u.disabled = 0 AND p.played >= 20 ORDER BY p.rating DESC LIMIT 15`).all(),
    env.DB.prepare(`SELECT u.username, p.rush3_best AS score FROM puzzle_stats p JOIN users u ON u.id = p.user_id
      WHERE u.role != 'admin' AND u.disabled = 0 AND p.rush3_best > 0 ORDER BY p.rush3_best DESC LIMIT 10`).all(),
    env.DB.prepare(`SELECT u.username, p.rush5_best AS score FROM puzzle_stats p JOIN users u ON u.id = p.user_id
      WHERE u.role != 'admin' AND u.disabled = 0 AND p.rush5_best > 0 ORDER BY p.rush5_best DESC LIMIT 10`).all(),
    (async () => {
      await ensureSurvival(env);
      return env.DB.prepare(`SELECT u.username, s.best AS score FROM puzzle_survival s JOIN users u ON u.id = s.user_id
      WHERE u.role != 'admin' AND u.disabled = 0 AND s.best > 0 ORDER BY s.best DESC, s.updated_at LIMIT 10`).all();
    })(),
    (async () => {
      await env.DB.prepare(DAILY_TABLE).run();
      return env.DB.prepare(`SELECT u.username, d.day FROM daily_puzzle d JOIN users u ON u.id = d.user_id
        WHERE u.role != 'admin' AND u.disabled = 0 AND d.day >= ? ORDER BY u.username, d.day`).bind(new Date(Date.now() - 400 * DAY16).toISOString().slice(0, 10)).all();
    })(),
    leaderboard(env).then((r) => r.json()),
    challengeApi(env, null).then((r) => r.json()).catch(() => null),
    (async () => {
      await ensurePlanTables(env);
      return env.DB.prepare("SELECT u.username FROM pro_plans p JOIN users u ON u.id = p.user_id WHERE p.pro_until > ?").bind(now()).all();
    })()
  ]);
  const today = dayNum(new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10));
  const byUser = /* @__PURE__ */ new Map();
  for (const r of daily.results) {
    if (!byUser.has(r.username)) byUser.set(r.username, /* @__PURE__ */ new Set());
    byUser.get(r.username).add(dayNum(r.day));
  }
  const streaks = [];
  for (const [username, days] of byUser) {
    let d = days.has(today + 1) ? today + 1 : days.has(today) ? today : days.has(today - 1) ? today - 1 : today - 2, n = 0;
    while (days.has(d)) {
      n++;
      d--;
    }
    if (n > 0) streaks.push({ username, streak: n });
  }
  streaks.sort((a, b) => b.streak - a.streak);
  const rated = games2.players.filter((p) => p.rating != null && p.rated_games >= 5).slice(0, 15).map((p) => ({ username: p.username, rating: p.rating, games: p.rated_games }));
  let challenge = null;
  if (ch) {
    const w = challengeWeek();
    await ensureLate(env);
    const { results } = await env.DB.prepare(`SELECT u.username, MIN(g.ply_count) AS ply FROM games g JOIN users u ON u.id = g.user_id
      WHERE g.preset = ? AND g.variant = 'standard' AND g.result = 'win' AND g.created_at >= ? AND g.created_at < ? AND g.extra LIKE '%"rated":true%' AND u.disabled = 0 AND u.role != 'admin' AND ${inWeek("game", "g.id", w.start)}
      GROUP BY u.id ORDER BY ply, MIN(g.created_at) LIMIT 3`).bind(w.target, w.start, w.end).all();
    challenge = { elo: ch.elo, players: ch.others, top: mark2(results.map((r) => ({ username: r.username, moves: Math.ceil(r.ply / 2) }))) };
  }
  if (proFree(env)) pros.results = [rated, puz.results, streaks, rush3.results, rush5.results, survival.results, challenge ? challenge.top : []].flat().map((r) => ({ username: r.username }));
  return json({
    pro: [...new Set(pros.results.map((r) => r.username))],
    games: mark2(rated),
    puzzles: mark2(puz.results),
    streaks: mark2(streaks.slice(0, 10)),
    rush3: mark2(rush3.results),
    rush5: mark2(rush5.results),
    survival: mark2(survival.results),
    challenge
  }, 200, { "cache-control": "no-store" });
}
var videoTable = false;
async function ensureVideoTable(env) {
  if (videoTable) return;
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS video_puzzles (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, video TEXT NOT NULL,
    fen TEXT NOT NULL, moves TEXT NOT NULL, created_at INTEGER NOT NULL, views INTEGER NOT NULL DEFAULT 0, solves INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0)`).run();
  videoTable = true;
}
function youtubeId(u) {
  u = String(u || "").trim();
  const m = u.match(/(?:youtu\.be\/|youtube\.com\/(?:shorts\/|watch\?(?:.*&)?v=|embed\/|live\/))([A-Za-z0-9_-]{11})/) || u.match(/^([A-Za-z0-9_-]{11})$/);
  return m ? m[1] : null;
}
function checkSolution(fen, sanText) {
  const setup2 = parseFen(String(fen || "").trim());
  if (setup2.isErr) return { error: "That position (FEN) isn\u2019t valid. Copy it from the analysis board." };
  const start = Chess.fromSetup(setup2.value);
  if (start.isErr) return { error: "That position isn\u2019t a legal chess position." };
  const pos = start.value, startFen = makeFen(pos.toSetup()), ucis = [];
  const sans = String(sanText || "").replace(/\d+\.(\.\.)?/g, " ").split(/\s+/).filter((t) => t && t !== "\u2026" && t !== "...");
  if (!sans.length) return { error: "Add the solution moves, for example: Qxf7+ Kxf7 Bc4#" };
  if (sans.length % 2 === 0) return { error: "The solution should end with the solver\u2019s move (an odd number of moves: your move, their reply, your move\u2026)." };
  for (const s of sans) {
    const m = parseSan(pos, s);
    if (!m) return { error: `\u201C${s}\u201D isn\u2019t a legal move in that position.` };
    ucis.push(makeUci(m));
    pos.play(m);
  }
  return { moves: ucis.join(" "), fen: startFen };
}
async function adminVideoPuzzles(request, env, method) {
  await ensureVideoTable(env);
  if (method === "POST") {
    const b = await readJson(request);
    const title = String(b.title || "").trim().slice(0, 100), video = youtubeId(b.video);
    if (!title) return err("Give the puzzle a title.");
    if (!video) return err("That doesn\u2019t look like a YouTube link. Paste the Short\u2019s link (youtube.com/shorts/\u2026).");
    const sol = checkSolution(b.fen, b.solution);
    if (sol.error) return err(sol.error);
    const r = await env.DB.prepare("INSERT INTO video_puzzles (title, video, fen, moves, created_at) VALUES (?, ?, ?, ?, ?)").bind(title, video, sol.fen, sol.moves, now()).run();
    const id = r.meta.last_row_id;
    return json({ ok: true, id, link: "https://checkblitz.com/v/" + id });
  }
  const { results } = await env.DB.prepare("SELECT id, title, video, views, solves, hidden, created_at FROM video_puzzles ORDER BY id DESC LIMIT 200").all();
  return json({ puzzles: results });
}
async function videoPuzzlePage(env, request, id) {
  await ensureVideoTable(env);
  const v = await env.DB.prepare("SELECT * FROM video_puzzles WHERE id = ? AND hidden = 0").bind(id).first();
  if (!v) return notFoundPage("This puzzle doesn\u2019t exist, or it isn\u2019t here any more.");
  await env.DB.prepare("UPDATE video_puzzles SET views = views + 1 WHERE id = ?").bind(id).run();
  const side = (v.fen.split(" ")[1] || "w") === "w" ? "White" : "Black";
  const n = Math.ceil(v.moves.split(" ").length / 2);
  const canon = "https://checkblitz.com/v/" + v.id, watch = "https://www.youtube.com/shorts/" + v.video;
  const title = `${v.title} \xB7 Chess puzzle \xB7 CheckBlitz`;
  const desc = `Chess puzzle from a Rook_Replay Short: ${side} to play and win${n > 1 ? ` in ${n} moves` : ""}. Solve it, then watch the video.`;
  const head = `<meta name="description" content="${htmlEsc(desc)}">
<link rel="canonical" href="${canon}">
<meta property="og:type" content="article"><meta property="og:site_name" content="CheckBlitz"><meta property="og:title" content="${htmlEsc(v.title)}">
<meta property="og:description" content="${htmlEsc(desc)}"><meta property="og:url" content="${canon}">
<meta property="og:image" content="https://img.youtube.com/vi/${v.video}/hqdefault.jpg"><meta name="twitter:card" content="summary_large_image">`;
  const content = `<h1>${htmlEsc(v.title)}</h1>
<p class="sub">From a Rook_Replay Short \xB7 <b>${side} to play</b>${n > 1 ? ` \xB7 ${n} moves to find` : ""}</p>
<div class="layout">
  <div><div id="board"></div></div>
  <div>
    <div class="card"><div class="status" id="status">Loading\u2026</div>
      <div class="ctrl2"><button id="b-hint" type="button">\u{1F4A1} Hint</button><button id="b-answer" type="button">Show answer</button><button id="b-again" type="button">\u21BA Retry</button></div>
      <div id="after" hidden></div></div>
    <div class="card"><h2>The video</h2>
      <a class="yt" href="${watch}" target="_blank" rel="noopener"><img src="https://img.youtube.com/vi/${v.video}/hqdefault.jpg" alt="${htmlEsc(v.title)} (YouTube Short)" loading="lazy"><span>\u25B6 Watch the Short on YouTube</span></a>
      <p class="muted small" style="margin:8px 0 0">Try the puzzle first, then watch the video to see the idea explained.</p></div>
  </div>
</div>
<script type="application/json" id="vp-data">${JSON.stringify({ id: v.id, fen: v.fen, moves: v.moves.split(" "), watch }).replace(/</g, "\\u003c")}<\/script>`;
  const tpl = await (await page(env, request, "/vpuzzle")).text();
  return new Response(fillTemplate(tpl, head, content, title), { headers: pageHeaders });
}
var PP = () => playerPuzzles({ json, err, readJson, cleanLine, roomTextProblem, newToken, htmlEsc, fillTemplate, page, blockPlayer, blockedApart, ensureSocialTables, REPORT_REASONS, REPORTS_A_DAY: REPORTS_A_DAY2 });
var PP_PAGE = new RegExp(`^/p/(${PUZZLE_ID})$`);
var PP_API = new RegExp(`^/api/player-puzzles/(${PUZZLE_ID})(?:/(tried|report))?$`);
var DU = () => duels({ json, err, readJson, newToken, htmlEsc, fillTemplate, page, blockedApart, ensureSocialTables, friendGuest, newFriendGuest });
var DU_PAGE = new RegExp(`^/duel(?:/(${DUEL_ID}))?$`);
var DU_API = new RegExp(`^/api/duels/(${DUEL_ID})(?:/(start|move|giveup))?$`);
var FREE_LIMITS = { review: 5, puzzle: 15, rush: 5, survival: 5, weak: 1, gif: 3 };
var FREE_REPERTOIRE_LINES = 3;
var dayKey = (t = Date.now()) => new Date(t + 5.5 * 36e5).toISOString().slice(0, 10);
var proFree = (env) => env.PRO_FREE === "on" && !paymentsOn(env);
var planTables = false;
var clockStopped = null;
var proNow = () => clockStopped || now();
async function ensurePlanTables(env) {
  if (planTables) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS pro_plans (user_id INTEGER PRIMARY KEY, pro_until INTEGER NOT NULL, updated_at INTEGER NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS usage (user_id INTEGER NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, day, kind, ref))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS pro_codes (code TEXT PRIMARY KEY, days INTEGER NOT NULL, note TEXT, created_by INTEGER, created_at INTEGER NOT NULL, used_by INTEGER, used_at INTEGER)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS pro_trials (user_id INTEGER PRIMARY KEY, started_at INTEGER NOT NULL, ends_at INTEGER NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS pro_orders (order_id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, plan TEXT NOT NULL, amount INTEGER NOT NULL, days INTEGER NOT NULL, status TEXT NOT NULL, payment_id TEXT UNIQUE, created_at INTEGER NOT NULL, paid_at INTEGER)"),
    // One row for each Razorpay payment that gave Pro or was refunded. until_at: when the player's Pro ended right after this payment.
    env.DB.prepare("CREATE TABLE IF NOT EXISTS pro_payments (payment_id TEXT PRIMARY KEY, order_id TEXT, until_at INTEGER, refunded_at INTEGER)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS pro_free (id INTEGER PRIMARY KEY, since INTEGER NOT NULL)"),
    // Who invited whom (from a friend's invite link).
    env.DB.prepare("CREATE TABLE IF NOT EXISTS referrals (user_id INTEGER PRIMARY KEY, referrer_id INTEGER NOT NULL, created_at INTEGER NOT NULL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_referrals_by ON referrals(referrer_id)"),
    // Players who already got their Pro days for inviting friends (one row each, so it can only happen once).
    env.DB.prepare("CREATE TABLE IF NOT EXISTS referral_rewards (user_id INTEGER PRIMARY KEY, days INTEGER NOT NULL, claim TEXT NOT NULL, created_at INTEGER NOT NULL)"),
    // The same for the second reward (paid at 10 friends when it was new, hence the name; those players keep it).
    env.DB.prepare("CREATE TABLE IF NOT EXISTS ambassador_rewards (user_id INTEGER PRIMARY KEY, days INTEGER NOT NULL, claim TEXT NOT NULL, created_at INTEGER NOT NULL)")
  ]);
  await ensureNotices(env);
  clockStopped = await proClock(env, proFree(env), now());
  planTables = true;
}
async function afterSignup(env, request, body, userId) {
  try {
    await ensurePlanTables(env);
    const t = now();
    const stmts = [];
    const refName = String(body.ref || getCookie(request, "cb_ref") || "").trim();
    if (/^[A-Za-z0-9_-]{3,20}$/.test(refName)) {
      const ref = await playerByName(env, refName);
      if (ref && ref.id !== userId) stmts.push(env.DB.prepare("INSERT OR IGNORE INTO referrals (user_id, referrer_id, created_at) VALUES (?, ?, ?)").bind(userId, ref.id, t));
    }
    if (stmts.length) await env.DB.batch(stmts);
  } catch (e) {
  }
}
async function friendsInvited(env, userId) {
  await ensurePlanTables(env);
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM referrals WHERE referrer_id = ?").bind(userId).first();
  return r ? r.n : 0;
}
var INVITE_REWARDS = [
  { table: "referral_rewards", friends: 5, days: 7, title: "\u{1F91D} You got 7 days of Pro" },
  { table: "ambassador_rewards", friends: 15, days: 7, title: "\u{1F91D} You got 7 more days of Pro" }
];
var FRIENDS_PLAYED_SQL = "SELECT COUNT(*) FROM referrals r JOIN users u ON u.id = r.user_id WHERE r.referrer_id = ?1 AND u.disabled = 0 AND EXISTS (SELECT 1 FROM games g WHERE g.user_id = r.user_id AND g.moves != '')";
async function rewardInviter(env, userId) {
  await ensurePlanTables(env);
  const got = await env.DB.prepare(`SELECT ${INVITE_REWARDS.map((w, i) => `EXISTS (SELECT 1 FROM ${w.table} WHERE user_id = ?1) AS w${i}`).join(", ")}`).bind(userId).first();
  const open = INVITE_REWARDS.filter((w, i) => !got["w" + i]);
  if (!open.length) return;
  const { n } = await env.DB.prepare(`SELECT (${FRIENDS_PLAYED_SQL}) AS n`).bind(userId).first();
  for (const w of open) if (n >= w.friends) await giveInviteReward(env, userId, w);
}
async function giveInviteReward(env, userId, w) {
  await ensureNotices(env);
  const t = now(), claim = crypto.randomUUID(), ms = w.days * 864e5;
  const mine = `WHERE EXISTS (SELECT 1 FROM ${w.table} WHERE user_id = ?1 AND claim = ?2)`;
  await env.DB.batch([
    // Admins always have Pro, so there is nothing to give them.
    env.DB.prepare(`INSERT OR IGNORE INTO ${w.table} (user_id, claim, days, created_at) SELECT id, ?2, ?3, ?4 FROM users WHERE id = ?1 AND role != 'admin' AND disabled = 0`).bind(userId, claim, w.days, t),
    // Added after any Pro or trial time they still have, so no day is lost.
    env.DB.prepare(`INSERT INTO pro_plans (user_id, pro_until, updated_at) SELECT ?1, ?3 + ?4, ?5 ${mine}
      ON CONFLICT (user_id) DO UPDATE SET pro_until = MAX(pro_until, ?3) + ?4, updated_at = ?5`).bind(userId, claim, proNow(), ms, t),
    env.DB.prepare(`INSERT INTO notices (user_id, kind, title, body, created_at) SELECT ?1, 'invite', ?3, ?4, ?5 ${mine}`).bind(userId, claim, w.title, `${w.friends} friends you invited are playing on CheckBlitz. Thank you!${proFree(env) ? " Pro is free for everyone right now, so your days are saved for later." : ""}`, t)
  ]);
}
async function invitedFriendPlayed(env, userId) {
  try {
    await ensurePlanTables(env);
    const r = await env.DB.prepare("SELECT referrer_id FROM referrals WHERE user_id = ?").bind(userId).first();
    if (r) await rewardInviter(env, r.referrer_id);
  } catch (e) {
  }
}
async function invitesInfo(env, user) {
  await rewardInviter(env, user.id);
  const [count, r] = await Promise.all([
    friendsInvited(env, user.id),
    env.DB.prepare(`SELECT (${FRIENDS_PLAYED_SQL}) AS played, ${INVITE_REWARDS.map((w, i) => `(SELECT created_at FROM ${w.table} WHERE user_id = ?1) AS at${i}`).join(", ")}`).bind(user.id).first()
  ]);
  return json({ link: "https://checkblitz.com/invite/" + encodeURIComponent(user.username), count, played: r.played, rewards: INVITE_REWARDS.map((w, i) => ({ friends: w.friends, days: w.days, at: r["at" + i] })), admin: user.role === "admin", free: proFree(env) });
}
async function planOf(env, user) {
  if (!user) return { pro: false, pro_until: null };
  if (user.role === "admin") return { pro: true, pro_until: null };
  await ensurePlanTables(env);
  if (proFree(env)) return { pro: true, pro_until: null, trial: false, trial_until: null, free: true };
  const r = await env.DB.prepare("SELECT p.pro_until, t.ends_at AS trial_end FROM pro_plans p LEFT JOIN pro_trials t ON t.user_id = p.user_id WHERE p.user_id = ?").bind(user.id).first();
  const until = r ? r.pro_until : null, pro = !!(until && until > now());
  const trial = !!(pro && r.trial_end && until <= r.trial_end);
  return { pro, pro_until: until, trial, trial_until: trial ? until : null };
}
var TRIAL_DAYS = 7;
async function startTrial(env, userId) {
  try {
    await ensurePlanTables(env);
    const t = proNow(), ends = t + TRIAL_DAYS * 864e5;
    const res = await env.DB.prepare("INSERT OR IGNORE INTO pro_trials (user_id, started_at, ends_at) VALUES (?, ?, ?)").bind(userId, t, ends).run();
    if (res.meta.changes) await env.DB.prepare("INSERT INTO pro_plans (user_id, pro_until, updated_at) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET pro_until = MAX(pro_until, excluded.pro_until), updated_at = excluded.updated_at").bind(userId, ends, t).run();
  } catch (e) {
  }
}
async function useQuota(env, user, kind, ref, look, at2 = now()) {
  const limit = FREE_LIMITS[kind];
  if (!limit) return { ok: true };
  const plan = await planOf(env, user);
  if (plan.pro) return { ok: true, pro: true };
  await ensurePlanTables(env);
  const day = dayKey(Math.max(at2, now() - 14 * DAY16, Number(user.joined) || 0));
  ref = String(ref || "").slice(0, 80) || "x";
  const had = await env.DB.prepare("SELECT 1 FROM usage WHERE user_id = ? AND day = ? AND kind = ? AND ref = ?").bind(user.id, day, kind, ref).first();
  const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM usage WHERE user_id = ? AND day = ? AND kind = ?").bind(user.id, day, kind).first();
  if (had) return { ok: true, used: n, limit };
  if (n >= limit) return { ok: false, used: n, limit };
  if (look) return { ok: true, used: n, limit };
  const took = await env.DB.prepare("INSERT OR IGNORE INTO usage (user_id, day, kind, ref, created_at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT COUNT(*) FROM usage WHERE user_id = ?1 AND day = ?2 AND kind = ?3) < ?6").bind(user.id, day, kind, ref, now(), limit).run();
  if (!took.meta.changes && !await env.DB.prepare("SELECT 1 FROM usage WHERE user_id = ? AND day = ? AND kind = ? AND ref = ?").bind(user.id, day, kind, ref).first()) return { ok: false, used: limit, limit };
  return { ok: true, used: n + 1, limit };
}
var limitErr = (kind, q) => json({ error: "Daily limit reached.", limit: true, kind, used: q.used, max: q.limit }, 402);
async function planInfo(env, user) {
  const plan = await planOf(env, user);
  await ensurePlanTables(env);
  const { results } = await env.DB.prepare("SELECT kind, COUNT(*) AS n FROM usage WHERE user_id = ? AND day = ? GROUP BY kind").bind(user.id, dayKey()).all();
  if (plan.free) {
    const own = await env.DB.prepare("SELECT p.pro_until, t.ends_at FROM pro_plans p LEFT JOIN pro_trials t ON t.user_id = p.user_id WHERE p.user_id = ?").bind(user.id).first();
    const from = own && Math.max(proNow(), own.ends_at || 0);
    plan.saved = own && own.pro_until > from ? Math.ceil((own.pro_until - from) / DAY16) : 0;
  }
  const used = Object.fromEntries(Object.keys(FREE_LIMITS).map((k) => [k, 0]));
  for (const r of results) used[r.kind] = r.n;
  return json({ ...plan, who: user.id, limits: FREE_LIMITS, repertoireLines: FREE_REPERTOIRE_LINES, used, payments: paymentsOn(env) ? { month: PRO_PLANS.month.amount, year: PRO_PLANS.year.amount } : null });
}
var usedAt = (late) => endedAt(late) || now();
async function quotaApi(request, env, user) {
  const b = await readJson(request);
  if (!FREE_LIMITS[b.kind]) return err("Unknown feature.");
  const q = await useQuota(env, user, b.kind, b.ref, b.look === true, usedAt(b.late));
  return q.ok ? json(q) : limitErr(b.kind, q);
}
var PRO_PLANS = { month: { amount: 9900, days: 30, label: "CheckBlitz Pro, 1 month" }, year: { amount: 79900, days: 365, label: "CheckBlitz Pro, 1 year" } };
var paymentsOn = (env) => env.PAYMENTS_ENABLED === "on" && !!(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET);
async function hmacHex(secret, text3) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text3));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function sameText(a, b) {
  a = String(a || "");
  b = String(b || "");
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function createProOrder(request, env, user) {
  if (!paymentsOn(env)) return err("Not found.", 404);
  await ensurePlanTables(env);
  const b = await readJson(request);
  const plan = PRO_PLANS[b.plan];
  if (!plan) return err("Unknown plan.");
  const r = await fetch((env.TEST_RAZORPAY || "https://api.razorpay.com") + "/v1/orders", {
    // TEST_RAZORPAY: only set by the automatic tests
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Basic " + btoa(env.RAZORPAY_KEY_ID + ":" + env.RAZORPAY_KEY_SECRET) },
    body: JSON.stringify({
      amount: plan.amount,
      currency: "INR",
      receipt: `u${user.id}-${now()}`,
      notes: { user_id: String(user.id), plan: b.plan },
      // Take the money as soon as the bank says yes. Razorpay sends back a payment that nobody takes.
      payment: { capture: "automatic", capture_options: { automatic_expiry_period: 7200, manual_expiry_period: 7200, refund_speed: "normal" } }
    })
  });
  const o = await r.json().catch(() => ({}));
  if (!r.ok || !o.id) return err("Payment could not be started. Please try again later.", 502);
  await env.DB.prepare("INSERT INTO pro_orders (order_id, user_id, plan, amount, days, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(o.id, user.id, b.plan, plan.amount, plan.days, "created", now()).run();
  return json({ order_id: o.id, key_id: env.RAZORPAY_KEY_ID, amount: plan.amount, currency: "INR", name: "CheckBlitz", description: plan.label, username: user.username });
}
async function creditOrder(env, orderId, paymentId, amount) {
  const o = await env.DB.prepare("SELECT amount FROM pro_orders WHERE order_id = ?").bind(orderId).first();
  if (!o) return { ok: false, error: "Unknown order." };
  if (amount != null && Number(amount) !== o.amount) return { ok: false, error: "Amount does not match." };
  const open = "FROM pro_orders o WHERE o.order_id = ?1 AND o.status = 'created' AND NOT EXISTS (SELECT 1 FROM pro_payments WHERE payment_id = ?2)";
  const t = now();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO pro_plans (user_id, pro_until, updated_at) SELECT o.user_id, ?3 + o.days * 86400000, ?3 ${open}
      ON CONFLICT (user_id) DO UPDATE SET pro_until = MAX(pro_until, ?3) + excluded.pro_until - ?3, updated_at = ?3`).bind(orderId, paymentId, t),
    env.DB.prepare(`UPDATE pro_orders SET status = 'paid', payment_id = ?2, paid_at = ?3 WHERE order_id IN (SELECT o.order_id ${open})`).bind(orderId, paymentId, t),
    env.DB.prepare(`INSERT OR IGNORE INTO pro_payments (payment_id, order_id, until_at) SELECT ?2, o.order_id, p.pro_until
      FROM pro_orders o JOIN pro_plans p ON p.user_id = o.user_id WHERE o.order_id = ?1 AND o.payment_id = ?2 AND o.status = 'paid'`).bind(orderId, paymentId)
  ]);
  return { ok: true };
}
async function refundPayment(env, orderId, paymentId) {
  const t = now();
  const first = "EXISTS (SELECT 1 FROM pro_payments WHERE payment_id = ?1 AND refunded_at IS NULL)";
  await env.DB.batch([
    env.DB.prepare(`UPDATE pro_plans SET updated_at = ?2, pro_until = pro_until - (SELECT MIN(o.days * 86400000, MAX(0, p.until_at - ?2))
        FROM pro_orders o JOIN pro_payments p ON p.payment_id = o.payment_id WHERE o.payment_id = ?1)
      WHERE user_id = (SELECT user_id FROM pro_orders WHERE payment_id = ?1) AND ${first}`).bind(paymentId, t),
    env.DB.prepare("UPDATE pro_orders SET status = 'refunded' WHERE payment_id = ?").bind(paymentId),
    env.DB.prepare(`INSERT INTO pro_payments (payment_id, order_id, refunded_at) VALUES (?1, ?2, ?3)
      ON CONFLICT (payment_id) DO UPDATE SET refunded_at = COALESCE(refunded_at, excluded.refunded_at)`).bind(paymentId, orderId, t)
  ]);
}
async function verifyProPayment(request, env, user) {
  if (!paymentsOn(env)) return err("Not found.", 404);
  await ensurePlanTables(env);
  const b = await readJson(request);
  const orderId = String(b.razorpay_order_id || ""), paymentId = String(b.razorpay_payment_id || "");
  const good = await hmacHex(env.RAZORPAY_KEY_SECRET, orderId + "|" + paymentId);
  if (!orderId || !paymentId || !sameText(good, b.razorpay_signature)) return err("Payment could not be verified.", 400);
  const o = await env.DB.prepare("SELECT user_id FROM pro_orders WHERE order_id = ?").bind(orderId).first();
  if (!o || o.user_id !== user.id) return err("Payment could not be verified.", 400);
  const c = await creditOrder(env, orderId, paymentId, null);
  if (!c.ok) return err(c.error, 400);
  const plan = await planOf(env, user);
  return json({ ok: true, pro: plan.pro, pro_until: plan.pro_until });
}
async function proWebhook(request, env) {
  if (!paymentsOn(env)) return err("Not found.", 404);
  await ensurePlanTables(env);
  const raw = await request.text();
  const good = await hmacHex(env.RAZORPAY_WEBHOOK_SECRET, raw);
  if (!sameText(good, request.headers.get("x-razorpay-signature"))) return err("Bad signature.", 400);
  let ev = {};
  try {
    ev = JSON.parse(raw);
  } catch (e) {
  }
  const p = ev.payload && ev.payload.payment && ev.payload.payment.entity;
  if ((ev.event === "payment.captured" || ev.event === "order.paid") && p && p.order_id) await creditOrder(env, p.order_id, p.id, p.amount);
  if (ev.event === "refund.processed" && p && p.order_id && p.amount_refunded >= p.amount) await refundPayment(env, p.order_id, p.id);
  return json({ ok: true });
}
async function payWords(env, res) {
  if (!res.ok) return res;
  return new Response((await res.text()).replace(/<!--pay:no-->([^]*?)<!--pay:yes-->([^]*?)<!--\/pay-->/g, paymentsOn(env) ? "$2" : "$1"), res);
}
async function mailWords(env, res) {
  if (!res.ok) return res;
  return new Response((await res.text()).replace(/<!--mail:no-->([^]*?)<!--mail:yes-->([^]*?)<!--\/mail-->/g, resetMode(env) === "on" ? "$2" : "$1"), res);
}
async function sparkWords(env, res) {
  if (!res.ok) return res;
  return new Response((await res.text()).replace(/<!--spark:no-->([^]*?)<!--spark:yes-->([^]*?)<!--\/spark-->/g, sparkAsks(env) ? "$2" : "$1"), res);
}
async function freeWords(env, res) {
  if (!res.ok) return res;
  return new Response((await res.text()).replace(/<!--free:no-->([^]*?)<!--free:yes-->([^]*?)<!--\/free-->/g, proFree(env) ? "$2" : "$1"), res);
}
var SELLER = ["SELLER_NAME", "SELLER_ADDRESS", "GRIEVANCE_NAME", "GRIEVANCE_EMAIL"];
async function sellerWords(env, res) {
  if (!res.ok) return res;
  const known = SELLER.every((k) => String(env[k] || "").trim());
  const text3 = (await res.text()).replace(/<!--seller:no-->([^]*?)<!--seller:yes-->([^]*?)<!--\/seller-->/g, (_, no2, yes) => known ? yes.replace(/{{(\w+)}}/g, (_2, k) => htmlEsc(env[k].trim())) : no2);
  return new Response(text3, res);
}
async function redeemPro(request, env, user) {
  await ensurePlanTables(env);
  const b = await readJson(request);
  const code = String(b.code || "").trim().toUpperCase();
  if (!/^PRO-[A-Z0-9-]{4,24}$/.test(code)) return err("That code doesn\u2019t look right. Pro codes start with PRO-.");
  const c = await env.DB.prepare("SELECT days, used_by FROM pro_codes WHERE code = ?").bind(code).first();
  if (!c) return err("That code doesn\u2019t exist.");
  if (c.used_by) return err(c.used_by === user.id ? "You already used this code." : "That code has already been used.");
  const cur = await env.DB.prepare("SELECT pro_until FROM pro_plans WHERE user_id = ?").bind(user.id).first();
  const from = Math.max(proNow(), cur ? cur.pro_until : 0), until = from + c.days * 864e5;
  const res = await env.DB.prepare("UPDATE pro_codes SET used_by = ?, used_at = ? WHERE code = ? AND used_by IS NULL").bind(user.id, now(), code).run();
  if (!res.meta.changes) return err("That code has already been used.");
  await env.DB.prepare("INSERT INTO pro_plans (user_id, pro_until, updated_at) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET pro_until = excluded.pro_until, updated_at = excluded.updated_at").bind(user.id, until, now()).run();
  return json({ ok: true, pro: true, pro_until: until, days: c.days, saved: proFree(env) });
}
async function adminProCodes(env) {
  await ensurePlanTables(env);
  const { results } = await env.DB.prepare(`SELECT c.code, c.days, c.note, c.created_at, c.used_at, u.username AS used_by
    FROM pro_codes c LEFT JOIN users u ON u.id = c.used_by ORDER BY c.created_at DESC LIMIT 200`).all();
  return json({ codes: results });
}
async function adminPayments(request, env) {
  const q = (new URL(request.url).searchParams.get("q") || "").trim().slice(0, 60);
  if (!q) return err("Type a username or a payment ID.");
  const ensure4 = (env2) => Promise.all([ensurePlanTables(env2), ensureFeatureTables(env2), ensureTraps(env2), ensureMates(env2), ensureOpeningStudy(env2)]);
  return json({ free: proFree(env), ...await findPayments(env, { ensure: ensure4, playerByName, limits: FREE_LIMITS, lessonOpenFor, trapById, trapOpen, mateById, mateOpen, studyOfPart, studyOpen }, q) });
}
async function adminMakeProCodes(request, env, user) {
  await ensurePlanTables(env);
  const b = await readJson(request);
  const days = Math.max(1, Math.min(3650, parseInt(b.days, 10) || 30)), count = Math.max(1, Math.min(50, parseInt(b.count, 10) || 1));
  const note = String(b.note || "").slice(0, 80) || null;
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", codes = [];
  for (let i = 0; i < count; i++) {
    const r = crypto.getRandomValues(new Uint8Array(8));
    codes.push("PRO-" + [...r].map((x) => abc[x % abc.length]).join("").replace(/(.{4})(.{4})/, "$1-$2"));
  }
  await env.DB.batch(codes.map((c) => env.DB.prepare("INSERT INTO pro_codes (code, days, note, created_by, created_at) VALUES (?, ?, ?, ?, ?)").bind(c, days, note, user.id, now())));
  return json({ codes, days });
}
var extraTablesReady = false;
async function ensureExtraTables(env) {
  if (extraTablesReady) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS game_shares (token TEXT PRIMARY KEY, game_id INTEGER NOT NULL UNIQUE, user_id INTEGER NOT NULL, created_at INTEGER NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS game_notes (game_id INTEGER NOT NULL, ply INTEGER NOT NULL, text TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (game_id, ply))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS game_names (game_id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT NOT NULL, updated_at INTEGER NOT NULL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_game_names_user ON game_names(user_id)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_db_games_moves ON db_games(moves)"),
    // "which games begin like this" without reading them all
    env.DB.prepare("CREATE TABLE IF NOT EXISTS repertoire (user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)"),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS online_games (id TEXT PRIMARY KEY, variant TEXT NOT NULL, start_fen TEXT NOT NULL, white_id INTEGER, black_id INTEGER,
      creator_id INTEGER NOT NULL, moves TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, result TEXT, termination TEXT, base_ms INTEGER NOT NULL, inc_ms INTEGER NOT NULL,
      white_ms INTEGER NOT NULL, black_ms INTEGER NOT NULL, turn_since INTEGER, draw_offer TEXT, rematch_id TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, ver INTEGER NOT NULL DEFAULT 0)`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_online_white ON online_games(white_id, updated_at)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_online_black ON online_games(black_id, updated_at)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS online_guests (id INTEGER PRIMARY KEY AUTOINCREMENT, token_hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS watch_off (user_id INTEGER PRIMARY KEY, t INTEGER NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS game_watchers (game_id TEXT NOT NULL, user_id INTEGER NOT NULL, seen_at INTEGER NOT NULL, PRIMARY KEY (game_id, user_id))")
  ]);
  const { results } = await env.DB.prepare("SELECT name FROM pragma_table_info('online_games')").all();
  for (const [name, type] of [["move_log", "TEXT NOT NULL DEFAULT ''"], ["no_watch", "INTEGER NOT NULL DEFAULT 0"]]) {
    if (results.some((c) => c.name === name)) continue;
    try {
      await env.DB.prepare(`ALTER TABLE online_games ADD COLUMN ${name} ${type}`).run();
    } catch (e) {
      if (!/duplicate column/i.test(e && e.message)) throw e;
    }
  }
  extraTablesReady = true;
}
async function ownGame(env, user, id) {
  const g = await env.DB.prepare("SELECT id, user_id FROM games WHERE id = ?").bind(parseInt(id, 10)).first();
  return g && (g.user_id === user.id || user.role === "admin") ? g : null;
}
function newToken() {
  const b = new Uint8Array(9);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function shareGame(env, user, id, on) {
  await ensureExtraTables(env);
  const g = await ownGame(env, user, id);
  if (!g) return err("Game not found.", 404);
  if (!on) {
    await env.DB.prepare(`DELETE FROM game_shares WHERE game_id = ? AND token NOT LIKE '${SHARE_OFF}%'`).bind(g.id).run();
    return json({ ok: true, token: null });
  }
  const ex = await env.DB.prepare("SELECT token FROM game_shares WHERE game_id = ?").bind(g.id).first();
  if (ex) return shareToken(ex) ? json({ ok: true, token: ex.token }) : err(SHARE_GONE, 403);
  const token = newToken();
  await env.DB.prepare("INSERT INTO game_shares (token, game_id, user_id, created_at) VALUES (?, ?, ?, ?)").bind(token, g.id, g.user_id, now()).run();
  return json({ ok: true, token });
}
async function ensureShareImages(env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS share_images (token TEXT PRIMARY KEY, img BLOB NOT NULL, created_at INTEGER NOT NULL)").run();
}
function previewSize(b) {
  if (b[0] !== 255 || b[1] !== 216) return false;
  for (let i = 2; i + 9 < b.length && b[i] === 255; i += 2 + (b[i + 2] << 8 | b[i + 3])) {
    if (b[i + 1] >= 192 && b[i + 1] <= 194) return (b[i + 5] << 8 | b[i + 6]) === 630 && (b[i + 7] << 8 | b[i + 8]) === 1200;
  }
  return false;
}
async function saveShareImage(request, env, user, id) {
  await ensureExtraTables(env);
  const g = await ownGame(env, user, id);
  if (!g) return err("Game not found.", 404);
  const sh = await env.DB.prepare("SELECT token FROM game_shares WHERE game_id = ?").bind(g.id).first();
  if (!shareToken(sh)) return err("This game is not shared.", 400);
  if ((request.headers.get("content-type") || "") !== "image/jpeg") return err("Expected a JPEG.", 415);
  const buf = await request.arrayBuffer();
  const b = new Uint8Array(buf);
  if (buf.byteLength < 1e3 || buf.byteLength > 4e5 || !previewSize(b)) return err("Bad image.");
  await ensureShareImages(env);
  await env.DB.prepare("INSERT INTO share_images (token, img, created_at) VALUES (?, ?, ?) ON CONFLICT (token) DO UPDATE SET img = excluded.img, created_at = excluded.created_at").bind(sh.token, buf, now()).run();
  return json({ ok: true });
}
async function shareImage(env, token) {
  await ensureShareImages(env);
  const row2 = await env.DB.prepare("SELECT i.img FROM share_images i JOIN game_shares s ON s.token = i.token JOIN games g ON g.id = s.game_id JOIN users u ON u.id = g.user_id AND u.disabled = 0 WHERE i.token = ?").bind(token).first();
  if (!row2) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(row2.img), { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=86400" } });
}
var escAttr = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
async function sharePageWithPreview(res, env, token, origin) {
  if (!res.ok) return res;
  let html = await res.text();
  try {
    await ensureExtraTables(env);
    const g = await env.DB.prepare(
      `SELECT g.id, g.user_id, g.player_color, g.preset, g.result, g.termination, g.opening, g.ply_count, g.extra, u.username, n.name
       FROM game_shares s JOIN games g ON g.id = s.game_id JOIN users u ON u.id = g.user_id AND u.disabled = 0 LEFT JOIN game_names n ON n.game_id = g.id WHERE s.token = ?`
    ).bind(token).first();
    if (g) {
      let extra = {};
      try {
        extra = JSON.parse(g.extra || "{}") || {};
      } catch (e) {
      }
      Object.assign(g, { name: publicWords(g.name), termination: publicEnding(g.termination), opening: publicOpening(g.opening) });
      const opp = extra.opponent ? "Friend" : g.preset === "max" ? "Stockfish Max" : /^e\d+$/.test(g.preset || "") ? `Stockfish ${g.preset.slice(1)}` : "Stockfish";
      const white = g.player_color === "white" ? g.username : opp, black = g.player_color === "white" ? opp : g.username;
      const res2 = g.result === "draw" ? "Draw" : g.result === "win" === (g.player_color === "white") ? "White won" : "Black won";
      let brilliant = 0;
      try {
        await ensureReviewed(env);
        const rc = await env.DB.prepare("SELECT brilliant FROM review_counts WHERE game_id = ? AND user_id = ?").bind(g.id, g.user_id).first();
        brilliant = rc ? rc.brilliant : 0;
      } catch (e) {
      }
      const title = `${g.name ? g.name + " \xB7 " : ""}${white} vs ${black} \xB7 ${res2}${g.termination ? " (" + g.termination.toLowerCase() + ")" : ""}`;
      const desc = [brilliant ? `!! ${brilliant} brilliant move${brilliant === 1 ? "" : "s"} by ${g.username}` : "", g.opening || "", `${Math.ceil((g.ply_count || 0) / 2)} moves`, "Replay it move by move on CheckBlitz"].filter(Boolean).join(" \xB7 ");
      await ensureShareImages(env);
      const hasImg = await env.DB.prepare("SELECT 1 FROM share_images WHERE token = ?").bind(token).first();
      const img = hasImg ? `${origin}/g/${token}.jpg` : `${origin}/icons/icon-512.png`;
      const meta = `<meta property="og:type" content="website"><meta property="og:site_name" content="CheckBlitz">
<meta property="og:title" content="${escAttr(title)}"><meta property="og:description" content="${escAttr(desc)}">
<meta property="og:url" content="${escAttr(origin + "/g/" + token)}"><meta property="og:image" content="${escAttr(img)}">
${hasImg ? '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">' : ""}
<meta name="twitter:card" content="${hasImg ? "summary_large_image" : "summary"}"><meta name="description" content="${escAttr(desc)}">`;
      html = html.replace("<title>CheckBlitz \xB7 Shared game</title>", () => `<title>${escAttr(title)} \xB7 CheckBlitz</title>`).replace("</head>", () => meta + "\n</head>");
    }
  } catch (e) {
  }
  const r = new Response(html, res);
  r.headers.delete("x-page-version");
  r.headers.set("cache-control", "no-cache");
  return r;
}
async function notesFor(env, gameId) {
  const { results } = await env.DB.prepare("SELECT ply, text FROM game_notes WHERE game_id = ? ORDER BY ply").bind(gameId).all();
  return results;
}
async function saveNote(request, env, user, id) {
  await ensureExtraTables(env);
  const g = await ownGame(env, user, id);
  if (!g) return err("Game not found.", 404);
  const b = await readJson(request);
  const ply = parseInt(b.ply, 10);
  if (!(ply >= 0 && ply <= 1e3)) return err("Bad move number.");
  const text3 = String(b.text || "").trim().slice(0, 1e3);
  if (!text3) await env.DB.prepare("DELETE FROM game_notes WHERE game_id = ? AND ply = ?").bind(g.id, ply).run();
  else await env.DB.prepare("INSERT INTO game_notes (game_id, ply, text, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (game_id, ply) DO UPDATE SET text = excluded.text, updated_at = excluded.updated_at").bind(g.id, ply, text3, now()).run();
  return json({ ok: true, hidden: !!text3 && !publicWords(text3) });
}
var GAME_NAME_MAX = 50;
async function nameGame(request, env, user, id) {
  await ensureExtraTables(env);
  const g = await env.DB.prepare("SELECT id FROM games WHERE id = ? AND user_id = ?").bind(parseInt(id, 10), user.id).first();
  if (!g) return err("Game not found.", 404);
  const name = cleanLine((await readJson(request)).name, GAME_NAME_MAX);
  if (!name) {
    await env.DB.prepare("DELETE FROM game_names WHERE game_id = ?").bind(g.id).run();
    return json({ ok: true, name: null });
  }
  const bad = roomTextProblem(name);
  if (bad) return err(bad);
  await env.DB.prepare("INSERT INTO game_names (game_id, user_id, name, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (game_id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at").bind(g.id, user.id, name, now()).run();
  return json({ ok: true, name });
}
var LADDER_TABLE = "CREATE TABLE IF NOT EXISTS ladder_progress (user_id INTEGER PRIMARY KEY, beaten INTEGER NOT NULL, updated_at INTEGER NOT NULL)";
async function ladderBeaten(env, userId) {
  await env.DB.prepare(LADDER_TABLE).run();
  const r = await env.DB.prepare("SELECT beaten FROM ladder_progress WHERE user_id = ?").bind(userId).first();
  return r ? r.beaten : -1;
}
async function ladderWin(request, env, user) {
  let b;
  try {
    b = await request.json();
  } catch (e) {
    return err("Expected JSON.");
  }
  const g = await env.DB.prepare("SELECT * FROM games WHERE id = ? AND user_id = ?").bind(parseInt(b.id, 10) || 0, user.id).first();
  if (!g) return err("Game not found.", 404);
  let ex = {};
  try {
    ex = JSON.parse(g.extra || "{}") || {};
  } catch (e) {
  }
  const rung = Number.isInteger(ex.ladder) ? ex.ladder : -1;
  const beaten = await ladderBeaten(env, user.id);
  if (rung < 0 || rung >= RUNGS.length) return err("Not a ladder game.");
  if (rung > beaten + 1) return err("Beat the bot below first.");
  const R = RUNGS[rung];
  const clean3 = g.result === "win" && g.variant === "standard" && g.preset === "e" + R.elo && (ex.bot || null) === (R.bot || null) && !ex.takebacks && !ex.hints && !ex.coach && !ex.evalShown && (ex.odds || "none") === "none";
  if (!clean3) return json({ ok: false, beaten, reason: g.result !== "win" ? "not a win" : "not clean" });
  const nb = Math.max(beaten, rung);
  await env.DB.prepare("INSERT INTO ladder_progress (user_id, beaten, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET beaten = excluded.beaten, updated_at = excluded.updated_at").bind(user.id, nb, now()).run();
  return json({ ok: true, beaten: nb, climbed: nb > beaten });
}
async function visitorAdopt(request, env, user) {
  const b = await readJson(request), t = now(), u = await env.DB.prepare("SELECT created_at FROM users WHERE id = ?").bind(user.id).first();
  if (b.owner && String(b.owner) !== String(user.id) || t - u.created_at > 7 * DAY16) return json({ ok: false });
  const ladder = Number.isInteger(b.ladder) ? Math.min(b.ladder, RUNGS.length - 1) : -1, made = Math.floor(u.created_at / DAY16);
  const days = (Array.isArray(b.days) ? b.days : []).filter((d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && dayNum(d) >= made - 7 && dayNum(d) <= made + 1).slice(-9);
  const rating = Number(b.rating), survival = possible(b.survival, SURVIVAL_TOP);
  await Promise.all([env.DB.prepare(LADDER_TABLE).run(), env.DB.prepare(DAILY_TABLE).run(), ensureSurvival(env), puzzleStats(env, user)]);
  const todo = days.map((d) => env.DB.prepare("INSERT OR IGNORE INTO daily_puzzle (user_id, day, t) VALUES (?, ?, 0)").bind(user.id, d));
  if (ladder >= 0) todo.push(env.DB.prepare("INSERT INTO ladder_progress (user_id, beaten, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET beaten = MAX(beaten, excluded.beaten)").bind(user.id, ladder, t));
  if (rating > 0) todo.push(env.DB.prepare("UPDATE puzzle_stats SET rating = ?, updated_at = ? WHERE user_id = ? AND played = 0 AND rating = 1200").bind(Math.round(Math.max(400, Math.min(2600, rating))), t, user.id));
  if (survival) todo.push(env.DB.prepare("INSERT INTO puzzle_survival (user_id, best, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET best = MAX(best, excluded.best)").bind(user.id, survival, t));
  if (todo.length) await env.DB.batch(todo);
  return json({ ok: true });
}
async function findElo(env, user) {
  const { results } = await env.DB.prepare(`SELECT id, result, termination, preset, created_at AS t, extra FROM games WHERE user_id = ? AND extra LIKE '%"find":{%' AND ${COUNTED2} ORDER BY id DESC LIMIT ?`).bind(user.id, LAST_GAMES * 2).all();
  const games2 = [];
  for (const { extra, termination, ...g } of results) {
    let find = null;
    try {
      find = JSON.parse(extra).find;
    } catch (e) {
    }
    if (counts(find, termination) && games2.length < LAST_GAMES) games2.push({ ...g, find });
  }
  const r = await userRating(env, user.id);
  return json({ games: games2.reverse(), rating: r.games ? { rating: r.rating, games: r.games, provisional: r.provisional } : null });
}
async function pastSelf(env, user) {
  const own = `FROM games WHERE user_id = ? AND variant = 'standard' AND start_fen LIKE '${STANDARD_START}%' AND ply_count >= ${PAST_MIN_PLIES} AND ${COUNTED2}`;
  const field3 = (name) => `CASE WHEN json_valid(extra) THEN json_extract(extra, '$.${name}') END`;
  const [{ n }, met] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS n ${own}`).bind(user.id).first(),
    env.DB.prepare(`SELECT ${field3("past")} AS who, result, COUNT(*) AS n FROM games WHERE user_id = ? AND extra LIKE '%"past":"%' GROUP BY 1, 2`).bind(user.id).all()
  ]);
  const ranges = pastRanges(n), games2 = {};
  const rows = ranges.length ? await env.DB.batch(ranges.map((r) => env.DB.prepare(`SELECT moves, player_color AS color, result, preset, extra, created_at AS t ${own} ORDER BY created_at, id LIMIT ? OFFSET ?`).bind(user.id, r.n, r.from))) : [];
  for (const m of met.results) if (PAST[m.who]) (games2[m.who] = games2[m.who] || { win: 0, draw: 0, loss: 0 })[m.result] = m.n;
  return json({ games: n, met: games2, selves: ranges.map(({ who }, i) => {
    const list = rows[i].results;
    return { who, from: list[0].t, to: list[list.length - 1].t, games: list.map((g) => {
      let ex = {};
      try {
        ex = JSON.parse(g.extra || "{}") || {};
      } catch (e) {
      }
      const moves = g.moves.split(" ").slice(0, PAST_PLIES).join(" ");
      return {
        moves,
        color: g.color,
        result: g.result,
        level: ex.past || ex.unproven ? null : botElo(g.preset),
        aided: !!(ex.takebacks || ex.hints || ex.coach || ex.evalShown || ex.bf),
        find: counts(ex.find, "") ? ex.find : void 0
      };
    }) };
  }) });
}
var COACH_TABLE = "CREATE TABLE IF NOT EXISTS coaches (user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)";
async function getCoach(env, user) {
  await env.DB.prepare(COACH_TABLE).run();
  const r = await env.DB.prepare("SELECT data FROM coaches WHERE user_id = ?").bind(user.id).first();
  let c = null;
  try {
    c = r ? cleanCoach(JSON.parse(r.data)) : null;
  } catch (e) {
  }
  return json({ coach: c });
}
async function putCoach(request, env, user) {
  const text3 = await request.text();
  if (text3.length > 4e3) return err("That coach is too big to save.", 413);
  let c;
  try {
    c = cleanCoach(JSON.parse(text3).coach);
  } catch (e) {
    return err("Expected JSON.");
  }
  if (!c) return err("Bad coach.");
  await env.DB.prepare(COACH_TABLE).run();
  await env.DB.prepare("INSERT INTO coaches (user_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at").bind(user.id, JSON.stringify(c), now()).run();
  return json({ ok: true, coach: c });
}
async function getRepertoire(env, user) {
  await ensureExtraTables(env);
  const r = await env.DB.prepare("SELECT data, updated_at FROM repertoire WHERE user_id = ?").bind(user.id).first();
  return json({ data: r ? JSON.parse(r.data) : null, updated: r ? r.updated_at : 0 });
}
async function putRepertoire(request, env, user) {
  await ensureExtraTables(env);
  const text3 = await request.text();
  if (text3.length > 3e5) return err("Your repertoire is too big to save (300 KB limit).", 413);
  let data, base;
  try {
    ({ data, base } = JSON.parse(text3));
  } catch (e) {
    return err("Expected JSON.");
  }
  if (!data || typeof data !== "object") return err("Bad repertoire.");
  const lines = (d, side) => d && Array.isArray(d[side]) ? d[side].length : 0;
  const old = await env.DB.prepare("SELECT data, updated_at FROM repertoire WHERE user_id = ?").bind(user.id).first();
  const stale = () => json({ error: "Your repertoire was changed somewhere else.", stale: true }, 409);
  if (Number.isInteger(base) && base !== (old ? old.updated_at : 0)) return stale();
  let had = null;
  try {
    had = old ? JSON.parse(old.data) : null;
  } catch (e) {
  }
  const over = (side) => lines(data, side) > Math.max(FREE_REPERTOIRE_LINES, lines(had, side));
  if ((over("white") || over("black")) && !(await planOf(env, user)).pro)
    return json({ error: `Free accounts can save ${FREE_REPERTOIRE_LINES} lines for each colour. With Pro you can save as many as you like.`, limit: true, kind: "repertoire" }, 402);
  const updated = Math.max(now(), old ? old.updated_at + 1 : 0);
  const r = await env.DB.prepare("INSERT INTO repertoire (user_id, data, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at WHERE ?4 IS NULL OR updated_at = ?4").bind(user.id, JSON.stringify(data), updated, Number.isInteger(base) ? base : null).run();
  return r.meta.changes ? json({ ok: true, updated }) : stale();
}
var STD_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
function chess960StartFen(n) {
  const r = Array(8).fill(null), free = () => r.map((x, i) => x ? null : i).filter((x) => x !== null);
  let q = n;
  const b1 = q % 4;
  q = Math.floor(q / 4);
  r[b1 * 2 + 1] = "b";
  const b2 = q % 4;
  q = Math.floor(q / 4);
  r[b2 * 2] = "b";
  const qi = q % 6;
  q = Math.floor(q / 6);
  r[free()[qi]] = "q";
  const KN = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]][q], f = free();
  r[f[KN[0]]] = "n";
  r[f[KN[1]]] = "n";
  const g = free();
  r[g[0]] = "r";
  r[g[1]] = "k";
  r[g[2]] = "r";
  const back = r.join("");
  return `${back}/pppppppp/8/8/8/8/PPPPPPPP/${back.toUpperCase()} w KQkq - 0 1`;
}
function replayOnline(g) {
  const pos = Chess.fromSetup(parseFen(g.start_fen).unwrap()).unwrap();
  const seen = /* @__PURE__ */ new Map(), key = (p) => makeFen(p.toSetup()).split(" ").slice(0, 4).join(" ");
  seen.set(key(pos), 1);
  const ucis = g.moves ? g.moves.split(" ") : [];
  for (const u of ucis) {
    const m = normalizeMove(pos, parseUci(u));
    pos.play(m);
    const k = key(pos);
    seen.set(k, (seen.get(k) || 0) + 1);
  }
  return { pos, ucis, repeated: Math.max(...seen.values()) };
}
function clocksNow(g, t) {
  const turn = (g.moves ? g.moves.split(" ").length : 0) % 2 === 0 ? "white" : "black";
  const w = g.white_ms, b = g.black_ms;
  if (g.status !== "active" || !g.turn_since || !g.base_ms) return { turn, white: w, black: b };
  const used = t - g.turn_since;
  return { turn, white: turn === "white" ? w - used : w, black: turn === "black" ? b - used : b };
}
async function onlineLoad(env, id) {
  return env.DB.prepare("SELECT * FROM online_games WHERE id = ?").bind(id).first();
}
var OFFER_OVER = "over:";
var offerOf = (g) => g.draw_offer === "white" || g.draw_offer === "black" ? g.draw_offer : null;
async function onlineUpdate(env, g, fields) {
  await ensureExtraTables(env);
  const keys = Object.keys(fields), t = now();
  const sql = `UPDATE online_games SET ${keys.map((k) => k + " = ?").join(", ")}, move_log = move_log || ?, updated_at = ?, ver = ver + 1 WHERE id = ? AND ver = ?`;
  const r = await env.DB.prepare(sql).bind(...keys.map((k) => fields[k]), moveLogEntry(fields, t), t, g.id, g.ver).run();
  return r.meta.changes === 1;
}
function timeUp(g, loser) {
  const winner = loser === "white" ? "black" : "white", draw = replayOnline(g).pos.hasInsufficientMaterial(winner);
  return { result: draw ? "1/2-1/2" : winner === "white" ? "1-0" : "0-1", termination: draw ? "Time out vs insufficient material" : "Time" };
}
function onlineTimeout(env, g, loser) {
  const { result, termination } = timeUp(g, loser);
  return onlineFinish(env, g, result, termination, loser === "white" ? { white_ms: 0 } : { black_ms: 0 });
}
async function onlineFinish(env, g, result, termination, extra = {}) {
  const ok = await onlineUpdate(env, g, Object.assign({ status: "finished", result, termination, draw_offer: null }, extra));
  if (!ok) return false;
  await touchGameRoom(env, g.id);
  const after = await onlineLoad(env, g.id);
  const names = await env.DB.prepare("SELECT id, username FROM users WHERE id IN (?, ?)").bind(after.white_id, after.black_id).all();
  const nm = Object.fromEntries(names.results.map((u) => [u.id, u.username]));
  const moves = after.moves ? after.moves.split(" ") : [];
  if (moves.length >= 2) {
    const players = ["white", "black"].filter((color) => !isGuestId(after[color + "_id"]));
    await env.DB.batch(players.map((color) => savedOnlineGame(env, after, color, nm)));
    for (const color of players) await invitedFriendPlayed(env, after[color + "_id"]);
    if (players.length < 2) await countUse(env, "guest-friend").catch(() => {
    });
  }
  return true;
}
function savedOnlineGame(env, g, color, nm) {
  const uid = g[color + "_id"], oid = color === "white" ? g.black_id : g.white_id, name = (id) => isGuestId(id) ? GUEST_NAME : nm[id];
  const res = g.result === "1/2-1/2" ? "draw" : g.result === "1-0" === (color === "white") ? "win" : "loss";
  const ex = JSON.stringify({ online: g.id, opponent: name(oid) || "Friend", names: { white: name(g.white_id), black: name(g.black_id) } });
  return env.DB.prepare(`INSERT INTO games (user_id, variant, pos_id, start_fen, moves, player_color, preset, variety, result, termination, time_control, opening, pgn, ply_count, created_at, extra)
    VALUES (?, ?, NULL, ?, ?, ?, NULL, NULL, ?, ?, ?, NULL, NULL, ?, ?, ?)`).bind(
    uid,
    g.variant,
    g.start_fen,
    g.moves,
    color,
    res,
    g.termination,
    g.base_ms ? `${g.base_ms / 6e4}+${g.inc_ms / 1e3}` : null,
    g.moves.split(" ").length,
    now(),
    ex
  );
}
var WATCH_DELAY = 15e3;
var WATCH_SEEN = 45e3;
var WATCH_LIVE = 30 * 6e4;
function moveLogEntry(fields, t) {
  const mover = fields.moves !== void 0 && (fields.moves.split(" ").length % 2 ? "white_ms" : "black_ms");
  return (mover ? `${t.toString(36)}.${Math.max(0, Math.round(fields[mover] || 0)).toString(36)} ` : "") + (fields.status === "finished" || fields.status === "aborted" ? `${t.toString(36)}.e ` : "");
}
function gameAt(g, t) {
  const log = g.move_log.split(" ").filter(Boolean).map((x) => x.split(".")).map(([at2, v]) => ({ t: parseInt(at2, 36), end: v === "e", ms: parseInt(v, 36) }));
  const over = g.status !== "active" && !log.some((e) => e.end && e.t > t);
  if (over) return { ...g, draw_offer: null };
  const moves = g.moves ? g.moves.split(" ") : [], entries = log.filter((e) => !e.end), first = moves.length - entries.length;
  const hidden = entries.filter((e) => e.t > t).length, seen = moves.length - hidden, last = entries[seen - 1 - first];
  const clock = (odd) => {
    for (let i = seen - 1; i >= Math.max(0, first); i--) if (i % 2 === odd) return entries[i - first].ms;
    return hidden || g.status !== "active" ? g.base_ms : odd ? g.black_ms : g.white_ms;
  };
  return {
    ...g,
    moves: moves.slice(0, seen).join(" "),
    status: "active",
    result: null,
    termination: null,
    draw_offer: null,
    rematch_id: null,
    white_ms: clock(0),
    black_ms: clock(1),
    turn_since: seen < 2 ? null : last ? last.t : hidden || g.turn_since > t ? null : g.turn_since
  };
}
async function watchAccess(env, g, user) {
  await ensureSocialTables(env);
  await ensureRoomTables(env);
  await ensureTourTables(env);
  const friend = (p) => `EXISTS (SELECT 1 FROM friends WHERE a_id = MIN(?1, ${p}) AND b_id = MAX(?1, ${p}))`;
  const r = await env.DB.prepare(`SELECT ${friend("?2")} AS white, ${friend("?3")} AS black,
    EXISTS (SELECT 1 FROM room_games x JOIN room_members m ON m.room_id = x.room_id AND m.user_id = ?1 AND m.removed = 0 WHERE x.game_id = ?4) AS room,
    EXISTS (SELECT 1 FROM tournament_games x JOIN tournaments t ON t.id = x.t_id LEFT JOIN team_battles b ON b.t_id = t.id WHERE x.game_id = ?4 AND (
      EXISTS (SELECT 1 FROM tournament_players p WHERE p.t_id = t.id AND p.user_id = ?1)
      OR EXISTS (SELECT 1 FROM room_members m WHERE m.room_id IN (t.room_id, b.room_b) AND m.user_id = ?1 AND m.removed = 0))) AS tour,
    EXISTS (SELECT 1 FROM watch_off WHERE user_id IN (?2, ?3)) AS off,
    EXISTS (SELECT 1 FROM blocks WHERE (user_id = ?1 AND blocked_id IN (?2, ?3)) OR (blocked_id = ?1 AND user_id IN (?2, ?3))) AS apart,
    (SELECT seen_at FROM game_watchers WHERE game_id = ?4 AND user_id = ?1) AS seen`).bind(user.id, g.white_id || 0, g.black_id || 0, g.id).first();
  return !g.no_watch && !r.off && !r.apart && (r.white || r.black || r.room || r.tour) ? r : null;
}
async function watchGame(env, g0, user, ver) {
  const w = await watchAccess(env, g0, user);
  if (!w && g0.status === "aborted" && g0.termination === "Cancelled") return json({ error: "This game was cancelled.", gone: true }, 403);
  if (!w) return json({ error: "You can\u2019t open this game", gone: true, why: `${g0.status === "active" ? "Two people are already playing it" : "It is over"}. Only friends of the players can watch, and a player can turn that off.` }, 403);
  const t = now(), then = t - WATCH_DELAY;
  let g = gameAt(g0, then);
  const c = clocksNow(g, then);
  if (g.status === "active" && g.base_ms && g.turn_since && c[c.turn] <= 0) g = { ...g, status: "finished", ...timeUp(g, c.turn) };
  const over = g.status !== "active";
  if (!over && !(w.seen > t - WATCH_SEEN / 2)) {
    await env.DB.prepare("INSERT INTO game_watchers (game_id, user_id, seen_at) VALUES (?, ?, ?) ON CONFLICT (game_id, user_id) DO UPDATE SET seen_at = excluded.seen_at").bind(g.id, user.id, t).run();
    if (!w.seen && user.role !== "admin") await countUse(env, "watch").catch(() => {
    });
  }
  const moves = g.moves ? g.moves.split(" ") : [], running = !!(!over && g.turn_since && g.base_ms);
  const seenVer = moves.length * 4 + (over ? 2 : 0) + (g.rematch_id ? 1 : 0);
  if (ver === seenVer && !running) return json({ same: true });
  const { results } = await env.DB.prepare("SELECT id, username FROM users WHERE id IN (?, ?)").bind(g.white_id || 0, g.black_id || 0).all();
  const name = (id) => !id ? null : isGuestId(id) ? GUEST_NAME : (results.find((u) => u.id === id) || {}).username || null;
  const room = w.room ? await gameRoom(env, g.id) : null;
  return json({
    id: g.id,
    watching: { delay: WATCH_DELAY / 1e3, side: w.black && !w.white ? "black" : "white" },
    challenge: null,
    variant: g.variant,
    startFen: g.start_fen,
    moves,
    status: g.status,
    result: g.result,
    termination: g.termination,
    white: name(g.white_id),
    black: name(g.black_id),
    you: null,
    creator: false,
    guest: false,
    guests: { white: isGuestId(g.white_id), black: isGuestId(g.black_id) },
    base: g.base_ms,
    inc: g.inc_ms,
    clock: { white: Math.max(0, c.white), black: Math.max(0, c.black), running },
    drawOffer: null,
    rematch: g.rematch_id,
    ver: seenVer,
    now: t,
    tournament: w.tour ? await gameTournament(env, g.id) : null,
    room: room ? { id: room.id, name: room.name, club: !!room.club } : null,
    chat: [],
    chatN: 0
  });
}
async function watchInfo(env, g, you) {
  const r = await env.DB.prepare(`SELECT EXISTS (SELECT 1 FROM watch_off WHERE user_id IN (?1, ?2)) AS off,
    (SELECT COUNT(*) FROM game_watchers WHERE game_id = ?3 AND seen_at > ?4) AS n`).bind(g.white_id || 0, g.black_id || 0, g.id, now() - WATCH_SEEN).first();
  const open = !g.no_watch && !r.off;
  return { open, n: open ? r.n : 0, mine: !!(g.no_watch & (you === "white" ? 1 : 2)) };
}
async function watchSet(env, g, you, on) {
  const bit = you === "white" ? 1 : 2;
  await env.DB.prepare(`UPDATE online_games SET no_watch = ${on ? "no_watch & ~?1" : "no_watch | ?1"} WHERE id = ?2`).bind(bit, g.id).run();
  return json({ watch: await watchInfo(env, await onlineLoad(env, g.id), you) });
}
async function watchSetting(request, env, user) {
  await ensureExtraTables(env);
  if (request.method === "POST") {
    const { on } = await readJson(request);
    if (typeof on !== "boolean") return err("Bad choice.");
    await env.DB.prepare(on ? "DELETE FROM watch_off WHERE user_id = ?1" : "INSERT OR IGNORE INTO watch_off (user_id, t) VALUES (?1, ?2)").bind(...on ? [user.id] : [user.id, now()]).run();
  }
  return json({ on: !await env.DB.prepare("SELECT 1 FROM watch_off WHERE user_id = ?").bind(user.id).first() });
}
async function liveFriends(env, userId) {
  await ensureSocialTables(env);
  await ensureExtraTables(env);
  const t = now();
  const { results } = await env.DB.prepare(`SELECT o.id, u.username AS name, o.status, o.moves, o.base_ms, o.white_ms, o.black_ms, o.turn_since FROM friends f
    JOIN users u ON u.id = CASE WHEN f.a_id = ?1 THEN f.b_id ELSE f.a_id END AND u.disabled = 0
    JOIN online_games o ON (o.white_id = u.id OR o.black_id = u.id) AND o.status = 'active' AND o.updated_at > ?2
    WHERE (f.a_id = ?1 OR f.b_id = ?1) AND o.white_id != ?1 AND o.black_id != ?1 AND instr(o.moves, ' ') > 0 AND o.no_watch = 0
      AND NOT EXISTS (SELECT 1 FROM watch_off w WHERE w.user_id IN (o.white_id, o.black_id))
      AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = ?1 AND b.blocked_id IN (o.white_id, o.black_id)) OR (b.blocked_id = ?1 AND b.user_id IN (o.white_id, o.black_id)))
    ORDER BY o.updated_at DESC LIMIT 100`).bind(userId, t - WATCH_LIVE).all();
  return results.filter((g) => {
    const c = clocksNow(g, t);
    return !g.base_ms || !g.turn_since || c[c.turn] > 0;
  }).map((g) => ({ id: g.id, name: g.name }));
}
async function watchCleanup(env) {
  await ensureExtraTables(env);
  await env.DB.prepare("DELETE FROM game_watchers WHERE seen_at < ?").bind(now() - DAY16).run();
}
var FRIEND_COOKIE = "cb_friend";
var FRIEND_DAYS = 30;
var GUEST_NAME = "Guest";
var isGuestId = (id) => id < 0;
async function friendGuest(request, env) {
  const token = getCookie(request, FRIEND_COOKIE);
  if (!token) return null;
  const r = await env.DB.prepare("SELECT id FROM online_guests WHERE token_hash = ? AND created_at > ?").bind(await sha256(token), now() - FRIEND_DAYS * DAY16).first();
  return r ? { id: -r.id, username: GUEST_NAME, guest: true } : null;
}
var friendCookie = (token) => `${FRIEND_COOKIE}=${token}; Path=/; Max-Age=${FRIEND_DAYS * 86400}; HttpOnly; SameSite=Lax; Secure`;
async function newFriendGuest(env) {
  await ensureExtraTables(env);
  const token = b64(randomBytes(32)).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" })[c]);
  const r = await env.DB.prepare("INSERT INTO online_guests (token_hash, created_at) VALUES (?, ?)").bind(await sha256(token), now()).run();
  return { guest: { id: -r.meta.last_row_id, username: GUEST_NAME, guest: true }, cookie: friendCookie(token) };
}
async function isLinkGame(env, id) {
  await ensureRoomTables(env);
  await ensureTourTables(env);
  await ensureSocialTables(env);
  return !await env.DB.prepare(`SELECT 1 WHERE EXISTS (SELECT 1 FROM room_games WHERE game_id = ?1) OR EXISTS (SELECT 1 FROM tournament_games WHERE game_id = ?1)
    OR EXISTS (SELECT 1 FROM friend_challenges WHERE game_id = ?1)`).bind(id).first();
}
async function guestOnline(request, env, id, action) {
  await ensureExtraTables(env);
  const g = await onlineLoad(env, id);
  const gone = (error, status = 409) => json({ error, gone: true }, status);
  if (!g) return action === "view" ? gone("This link doesn\u2019t work.") : err("Game not found.", 404);
  let guest = await friendGuest(request, env);
  if (guest && (g.white_id === guest.id || g.black_id === guest.id)) return action === "saved" ? err("Not logged in.", 401) : onlineAction(request, env, guest, id, action);
  if (!await isLinkGame(env, id) || !["view", "join"].includes(action)) return err("Not logged in.", 401);
  if (g.status === "aborted") return gone("This game was cancelled.");
  if (g.status === "finished") return gone("This game is over.");
  if (g.status !== "waiting") return gone("Two people are already playing this game.");
  if (action === "view") return onlineAction(request, env, { id: 0, username: GUEST_NAME, guest: true }, id, action);
  let cookie = null;
  if (!guest) ({ guest, cookie } = await newFriendGuest(env));
  else {
    await env.DB.prepare("UPDATE online_guests SET created_at = ? WHERE id = ?").bind(now(), -guest.id).run();
    cookie = friendCookie(getCookie(request, FRIEND_COOKIE));
  }
  const res = await onlineAction(request, env, guest, id, action);
  if (cookie && res.ok) res.headers.append("set-cookie", cookie);
  return res;
}
var OWN_LINK = "status = 'active' AND LENGTH(moves) < 25 AND ((white_id = ?1 AND black_id = ?2) OR (black_id = ?1 AND white_id = ?2))";
async function adoptFriendGames(env, request, userId) {
  try {
    if (!getCookie(request, FRIEND_COOKIE)) return;
    await ensureExtraTables(env);
    await ensureChat(env);
    const guest = await friendGuest(request, env);
    if (!guest) return;
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM online_chat WHERE game_id IN (SELECT id FROM online_games WHERE ${OWN_LINK})`).bind(guest.id, userId),
      env.DB.prepare(`UPDATE online_games SET status = 'waiting', white_id = NULLIF(white_id, ?1), black_id = NULLIF(black_id, ?1), creator_id = ?2, moves = '', move_log = '',
        white_ms = base_ms, black_ms = base_ms, turn_since = NULL, draw_offer = NULL, updated_at = ?3, ver = ver + 1 WHERE ${OWN_LINK}`).bind(guest.id, userId, now())
    ]);
    const { results } = await env.DB.prepare("SELECT id, white_id FROM online_games WHERE (white_id = ?1 AND black_id != ?2) OR (black_id = ?1 AND white_id != ?2)").bind(guest.id, userId).all();
    for (const { id, white_id } of results) {
      const color = white_id === guest.id ? "white" : "black";
      await env.DB.batch([
        env.DB.prepare(`UPDATE online_games SET ${color}_id = ?1, creator_id = CASE WHEN creator_id = ?2 THEN ?1 ELSE creator_id END, ver = ver + 1 WHERE id = ?3`).bind(userId, guest.id, id),
        env.DB.prepare("UPDATE online_chat SET user_id = ? WHERE game_id = ? AND user_id = ?").bind(userId, id, guest.id)
      ]);
      const g = await onlineLoad(env, id);
      if (g.status !== "finished" || g.moves.split(" ").length < 2) continue;
      const names = await env.DB.prepare("SELECT id, username FROM users WHERE id IN (?, ?)").bind(g.white_id, g.black_id).all();
      await savedOnlineGame(env, g, color, Object.fromEntries(names.results.map((u) => [u.id, u.username]))).run();
    }
    await adoptDuels(env, guest.id, userId);
    await env.DB.prepare("DELETE FROM online_guests WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM online_games WHERE status = 'active' AND (white_id = ?2 OR black_id = ?2))").bind(-guest.id, guest.id).run();
    if (results.length) await invitedFriendPlayed(env, userId);
  } catch (e) {
    await logError(env, "server", "guest games", e && e.message, e && e.stack);
  }
}
async function guestCleanup(env) {
  await ensureExtraTables(env);
  await env.DB.batch([
    env.DB.prepare(`UPDATE online_games SET status = 'aborted', termination = 'Nobody moved for 3 days', updated_at = ?1, ver = ver + 1
      WHERE status = 'active' AND (white_id < 0 OR black_id < 0) AND (base_ms = 0 OR turn_since IS NULL) AND updated_at < ?2`).bind(now(), now() - 3 * DAY16),
    env.DB.prepare("DELETE FROM online_guests WHERE created_at < ?").bind(now() - FRIEND_DAYS * DAY16)
  ]);
}
async function invitePage(res, env, id, origin) {
  if (!res.ok) return res;
  const g = await env.DB.prepare(`SELECT o.base_ms, o.inc_ms, o.variant, u.username FROM online_games o JOIN users u ON u.id = o.creator_id AND u.disabled = 0 WHERE o.id = ? AND o.status = 'waiting'`).bind(id).first();
  if (!g) return res;
  const title = `${g.username} wants to play chess with you`;
  const desc = [g.variant === "chess960" ? "Chess960" : "", g.base_ms ? `${g.base_ms / 6e4} minutes each${g.inc_ms ? `, plus ${g.inc_ms / 1e3} seconds a move` : ""}` : "No clock", "Tap to play. You don\u2019t need an account."].filter(Boolean).join(" \xB7 ");
  const meta = `<meta property="og:type" content="website"><meta property="og:site_name" content="CheckBlitz"><meta property="og:title" content="${escAttr(title)}"><meta property="og:description" content="${escAttr(desc)}">
<meta property="og:url" content="${escAttr(origin + "/play/" + id)}"><meta property="og:image" content="${escAttr(origin)}/landing/og.jpg"><meta name="twitter:card" content="summary_large_image"><meta name="description" content="${escAttr(desc)}">`;
  const r = new Response((await res.text()).replace("</head>", () => meta + "\n</head>"), res);
  r.headers.delete("x-page-version");
  r.headers.set("cache-control", "no-cache");
  return r;
}
async function gameTournament(env, gameId) {
  try {
    await ensureTourTables(env);
    const r = await env.DB.prepare("SELECT t.id, t.name, b.t_id AS battle, a.t_id AS arena FROM tournament_games tg JOIN tournaments t ON t.id = tg.t_id LEFT JOIN team_battles b ON b.t_id = t.id LEFT JOIN arenas a ON a.t_id = t.id WHERE tg.game_id = ?").bind(gameId).first();
    return r ? { id: r.id, name: r.name, battle: !!r.battle, arena: !!r.arena } : null;
  } catch (e) {
    return null;
  }
}
async function onlineView(env, g, user) {
  const t = now();
  if (g.status === "active" && g.base_ms && g.turn_since) {
    const c2 = clocksNow(g, t);
    if (c2[c2.turn] <= 0) {
      await onlineTimeout(env, g, c2.turn);
      g = await onlineLoad(env, g.id);
    }
  }
  const ids = [g.white_id, g.black_id].filter(Boolean);
  const names = ids.length ? await env.DB.prepare(`SELECT id, username FROM users WHERE id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all() : { results: [] };
  const nm = Object.fromEntries(names.results.map((u) => [u.id, u.username]));
  for (const id of ids) if (isGuestId(id)) nm[id] = GUEST_NAME;
  const c = clocksNow(g, t);
  const you = user.id === g.white_id ? "white" : user.id === g.black_id ? "black" : null;
  let room = await gameRoom(env, g.id);
  if (room) room = await inRoom(env, room.id, user.id) ? { id: room.id, name: room.name, club: !!room.club } : { id: null, club: !!room.club };
  const ch = g.status === "waiting" ? await challengeOf(env, g.id) : null;
  const challenge = ch ? { to: ch.from_id === user.id ? ch.to_name : null, forYou: ch.to_id === user.id && !!ch.friends && ch.t > t - DAY16 } : null;
  return {
    id: g.id,
    challenge,
    variant: g.variant,
    startFen: g.start_fen,
    moves: g.moves ? g.moves.split(" ") : [],
    status: g.status,
    result: g.result,
    termination: g.termination,
    white: g.white_id ? nm[g.white_id] : null,
    black: g.black_id ? nm[g.black_id] : null,
    you,
    creator: g.creator_id === user.id,
    guest: !!user.guest,
    guests: { white: isGuestId(g.white_id), black: isGuestId(g.black_id) },
    base: g.base_ms,
    inc: g.inc_ms,
    clock: { white: Math.max(0, c.white), black: Math.max(0, c.black), running: !!(g.status === "active" && g.turn_since && g.base_ms) },
    drawOffer: you ? offerOf(g) : null,
    drawWait: !!you && g.draw_offer === OFFER_OVER + you,
    rematch: g.rematch_id,
    ver: g.ver,
    now: t,
    tournament: await gameTournament(env, g.id),
    room,
    chat: you ? await chatOf(env, g, user) : [],
    chatN: you ? g.chat_n || 0 : 0
  };
}
function newOnlineGame(env, user, b) {
  const base = Math.round(Math.max(0, Math.min(180, Number(b.minutes) || 0)) * 6e4), inc = Math.round(Math.max(0, Math.min(60, Number(b.increment) || 0)) * 1e3);
  const variant = b.variant === "chess960" ? "chess960" : "standard";
  let color = b.color === "black" ? "black" : b.color === "white" ? "white" : Math.random() < 0.5 ? "white" : "black";
  const fen = variant === "chess960" ? chess960StartFen(Number.isInteger(b.pos) && b.pos >= 0 && b.pos < 960 ? b.pos : Math.floor(Math.random() * 960)) : STD_FEN;
  const id = newToken().slice(0, 10);
  return { id, insert: env.DB.prepare(`INSERT INTO online_games (id, variant, start_fen, white_id, black_id, creator_id, status, base_ms, inc_ms, white_ms, black_ms, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'waiting', ?, ?, ?, ?, ?, ?)`).bind(id, variant, fen, color === "white" ? user.id : null, color === "black" ? user.id : null, user.id, base, inc, base, base, now(), now()) };
}
var ONLINE_A_DAY = 200;
async function onlineCreate(request, env, user) {
  await ensureExtraTables(env);
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM online_games WHERE (white_id = ?1 OR black_id = ?1) AND updated_at > ?2 AND creator_id = ?1 AND created_at > ?2").bind(user.id, now() - DAY16).first();
  if (n.n >= ONLINE_A_DAY) return err("You\u2019ve made a lot of games today. Please try again tomorrow.", 429);
  const g = newOnlineGame(env, user, await readJson(request));
  await g.insert.run();
  return json({ id: g.id });
}
async function onlineList(env, user) {
  await ensureExtraTables(env);
  const { results } = await env.DB.prepare(`SELECT o.id, o.status, o.variant, o.base_ms, o.inc_ms, o.white_id, o.black_id, o.updated_at, w.username AS white, b.username AS black
    FROM online_games o LEFT JOIN users w ON w.id = o.white_id LEFT JOIN users b ON b.id = o.black_id
    WHERE (o.white_id = ? OR o.black_id = ? OR o.creator_id = ?) AND (o.status = 'active' OR (o.status = 'waiting' AND o.created_at > ?)) ORDER BY o.status = 'active' DESC, o.updated_at DESC LIMIT 20`).bind(user.id, user.id, user.id, now() - 7 * DAY16).all();
  return json({ games: results.map((g) => ({ id: g.id, status: g.status, variant: g.variant, base: g.base_ms, inc: g.inc_ms, white: g.white || (g.white_id < 0 ? "Guest" : null), black: g.black || (g.black_id < 0 ? "Guest" : null), you: g.white_id === user.id ? "white" : "black" })) });
}
var chatReady = false;
async function ensureChat(env) {
  if (chatReady) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS online_chat (id INTEGER PRIMARY KEY AUTOINCREMENT, game_id TEXT NOT NULL, user_id INTEGER NOT NULL, msg INTEGER NOT NULL, t INTEGER NOT NULL)").run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_chat_game ON online_chat(game_id)").run();
  try {
    await env.DB.prepare("ALTER TABLE online_games ADD COLUMN chat_n INTEGER NOT NULL DEFAULT 0").run();
  } catch (e) {
  }
  chatReady = true;
}
async function onlineChat(env, g, user, you, b) {
  await ensureChat(env);
  const m = parseInt(b.m, 10);
  if (!(m >= 0 && m < REACTIONS)) return err("Unknown message.");
  if (g.status === "waiting") return err("The game hasn\u2019t started yet.", 409);
  const t = now();
  const sent = await env.DB.prepare("SELECT COUNT(*) AS n, MAX(t) AS last, TOTAL(t > ?) AS lately FROM online_chat WHERE game_id = ? AND user_id = ?").bind(t - BURST_TIME, g.id, user.id).first();
  if (sent.n >= IN_A_GAME) return err("That\u2019s enough messages for one game.", 429);
  if (sent.lately >= BURST) return err("That\u2019s a lot of messages. Wait a little before the next one.", 429);
  if (sent.last && t - sent.last < PAUSE) return err("Slow down a little!", 429);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO online_chat (game_id, user_id, msg, t) VALUES (?, ?, ?, ?)").bind(g.id, user.id, m, t),
    env.DB.prepare("UPDATE online_games SET chat_n = chat_n + 1 WHERE id = ?").bind(g.id)
  ]);
  return json(await onlineView(env, await onlineLoad(env, g.id), user));
}
async function chatOf(env, g, viewer) {
  if (!g.chat_n) return [];
  const other2 = viewer.id === g.white_id ? g.black_id : viewer.id === g.black_id ? g.white_id : null;
  const muted = other2 && await hasBlocked(env, viewer.id, other2) ? other2 : null;
  const { results } = await env.DB.prepare("SELECT user_id, msg, t FROM online_chat WHERE game_id = ? ORDER BY id DESC LIMIT 30").bind(g.id).all();
  return results.reverse().filter((r) => r.user_id !== muted).map((r) => ({ who: r.user_id === g.white_id ? "white" : "black", m: r.msg, t: r.t }));
}
async function onlineMove(env, g, user, you, b, tries = 0) {
  const again = async () => {
    const g2 = await onlineLoad(env, g.id);
    return tries < 3 && g2 && g2.status === "active" && g2.moves === g.moves ? onlineMove(env, g2, user, you, b, tries + 1) : err("Please try again.", 409);
  };
  const { pos, ucis, repeated } = replayOnline(g);
  if (pos.turn !== you) return err("It's not your move.", 409);
  const m = parseUci(String(b.uci || ""));
  const n = m && m.from !== void 0 ? normalizeMove(pos, m) : null;
  if (!n || !pos.isLegal(n)) return err("Illegal move.", 400);
  const t = now(), fields = {};
  let mine = you === "white" ? g.white_ms : g.black_ms;
  if (g.base_ms && g.turn_since) {
    mine -= t - g.turn_since;
    if (mine <= 0) {
      await onlineTimeout(env, g, you);
      return json(await onlineView(env, await onlineLoad(env, g.id), user));
    }
  }
  if (g.base_ms) mine += g.inc_ms;
  fields[you === "white" ? "white_ms" : "black_ms"] = mine;
  pos.play(n);
  const all = ucis.concat([makeUci(n)]);
  fields.moves = all.join(" ");
  fields.turn_since = all.length >= 2 ? t : null;
  if (offerOf(g) && g.draw_offer !== you) fields.draw_offer = OFFER_OVER + g.draw_offer;
  else if (g.draw_offer === OFFER_OVER + you) fields.draw_offer = null;
  const out = pos.outcome();
  let rep = 0;
  if (!out) {
    const r2 = replayOnline(Object.assign({}, g, { moves: fields.moves }));
    rep = r2.repeated;
  }
  if (out) {
    if (!await onlineFinish(env, g, out.winner ? out.winner === "white" ? "1-0" : "0-1" : "1/2-1/2", out.winner ? "Checkmate" : pos.isStalemate() ? "Stalemate" : "Insufficient material", { ...fields, draw_offer: null })) return again();
  } else if (rep >= 3 || pos.halfmoves >= 100) {
    if (!await onlineFinish(env, g, "1/2-1/2", rep >= 3 ? "Threefold repetition" : "Fifty-move rule", { ...fields, draw_offer: null })) return again();
  } else if (!await onlineUpdate(env, g, fields)) return again();
  return json(await onlineView(env, await onlineLoad(env, g.id), user));
}
async function onlineAction(request, env, user, id, action) {
  await ensureExtraTables(env);
  let g = await onlineLoad(env, id);
  if (!g) return err("Game not found.", 404);
  if (g.status === "waiting" && g.creator_id !== user.id && ["view", "join"].includes(action) && await env.DB.prepare("SELECT 1 FROM users WHERE id = ? AND disabled = 1").bind(g.creator_id).first()) return json({ error: "This link doesn\u2019t work any more.", gone: true }, 409);
  if (action === "view") {
    const sp = new URL(request.url).searchParams, v = parseInt(sp.get("ver") || "-1", 10), cn = parseInt(sp.get("chat") || "0", 10);
    const mine = user.id === g.white_id ? "white" : user.id === g.black_id ? "black" : null;
    if (!mine && g.status !== "waiting") return watchGame(env, g, user, v);
    if (arenaNoShow(g, now()) && await cancelNoShow(env, id)) g = await onlineLoad(env, id);
    if (mine && sp.get("s")) await gameSeen(env, user, id);
    const watch = mine && g.status === "active" && sp.get("w") ? { watch: await watchInfo(env, g, mine) } : {};
    if (v === g.ver && cn === (g.chat_n || 0) && !(g.status === "active" && g.base_ms && g.turn_since)) return json({ same: true, ...watch });
    return json({ ...await onlineView(env, g, user), ...watch });
  }
  if (action === "saved") {
    const r = await env.DB.prepare("SELECT id FROM games WHERE user_id = ? AND CASE WHEN json_valid(extra) THEN json_extract(extra, '$.online') END = ? LIMIT 1").bind(user.id, g.id).first();
    return r ? json({ id: r.id }) : err("This game was not saved.", 404);
  }
  const b = request.method === "POST" ? await readJson(request) : {};
  const you = user.id === g.white_id ? "white" : user.id === g.black_id ? "black" : null;
  if (action === "join") {
    if (g.status !== "waiting") return you ? json(await onlineView(env, g, user)) : err(g.status === "aborted" && g.termination === "Cancelled" ? "This game was cancelled." : "This game has already started.", 409);
    if (g.creator_id === user.id) return err("Send the link to a friend \u2014 you can\u2019t play yourself.", 400);
    const apart = await blockedApart(env, user, [g.creator_id], "You can\u2019t join this game.") || await roomGameRefusal(env, g, user);
    if (apart) return apart;
    const ch = await challengeOf(env, id);
    if (ch && ch.to_id !== user.id) return err("This challenge is for someone else.", 403);
    if (ch && (!ch.friends || ch.t < now() - DAY16)) return err("This challenge has ended.", 409);
    const seat = g.white_id ? { black_id: user.id } : { white_id: user.id };
    if (!await onlineUpdate(env, g, Object.assign({ status: "active" }, seat))) return err(ch ? "This challenge has ended." : "Someone else joined first.", 409);
    if (ch) await cancelChallenges(env, "from_id IN (?2, ?3)", ch.from_id, ch.to_id);
    await touchGameRoom(env, id);
    return json(await onlineView(env, await onlineLoad(env, id), user));
  }
  if (!you) return err("You are not playing in this game.", 403);
  if (action === "cancel") {
    if (g.creator_id !== user.id || g.status !== "waiting" || !await onlineUpdate(env, g, { status: "aborted", termination: "Cancelled" })) return err("This game has already started or ended, so it can\u2019t be cancelled.", 409);
    await touchGameRoom(env, id);
    return json({ ok: true });
  }
  if ((action === "resign" || action === "draw") && g.status === "active" && g.base_ms && g.turn_since) {
    const c = clocksNow(g, now());
    if (c[c.turn] <= 0) {
      await onlineTimeout(env, g, c.turn);
      return json(await onlineView(env, await onlineLoad(env, id), user));
    }
  }
  if (action === "chat") return onlineChat(env, g, user, you, b);
  if (action === "watch") return watchSet(env, g, you, !!b.on);
  if (action === "move") {
    if (g.status !== "active") return err("The game is not in progress.", 409);
    if (Number(b.ver) !== g.ver && b.ply !== (g.moves ? g.moves.split(" ").length : 0)) return json(Object.assign(await onlineView(env, g, user), { stale: true }));
    return onlineMove(env, g, user, you, b);
  }
  if (action === "resign") {
    if (g.status !== "active") return err("The game is not in progress.", 409);
    const early = () => (g.moves ? g.moves.split(" ").length : 0) < 2, tour = early() ? await gameTournament(env, id) : null;
    const abort = early() && !(tour && !tour.arena), late = () => err("Your opponent has moved too, so the game can\u2019t be called off any more. You can still resign.", 409);
    if (b.abort && !abort) return late();
    for (let i = 0; i < 4 && g.status === "active" && !(abort && !early()); i++) {
      if (abort) {
        if (await onlineUpdate(env, g, { status: "aborted", termination: "Aborted" })) await touchGameRoom(env, id);
      } else await onlineFinish(env, g, you === "white" ? "0-1" : "1-0", "Resignation");
      g = await onlineLoad(env, id);
    }
    if (b.abort && g.status === "active") return late();
    return json(await onlineView(env, g, user));
  }
  if (action === "draw") {
    if (g.status !== "active") return err("The game is not in progress.", 409);
    const theirs = offerOf(g) && g.draw_offer !== you;
    if (b.action === "offer" && g.draw_offer === OFFER_OVER + you) return err("You can offer a draw again after your next move.", 409);
    if (b.action === "offer" && !theirs) await onlineUpdate(env, g, { draw_offer: you });
    else if ((b.action === "accept" || b.action === "offer") && theirs)
      await onlineFinish(env, g, "1/2-1/2", "Draw agreed");
    else if (b.action === "decline" && theirs) await onlineUpdate(env, g, { draw_offer: OFFER_OVER + g.draw_offer });
    return json(await onlineView(env, await onlineLoad(env, id), user));
  }
  if (action === "rematch") {
    if (g.status !== "finished" && g.status !== "aborted") return err("The game is still going.", 409);
    if (g.rematch_id) return json({ id: g.rematch_id });
    await ensureRoomTables(env);
    if (!g.white_id || !g.black_id) return err("Nobody joined this game.", 409);
    const them = user.id === g.white_id ? g.black_id : g.white_id;
    if (!isGuestId(them) && !await env.DB.prepare("SELECT 1 FROM users WHERE id = ? AND disabled = 0").bind(them).first()) return err("This player isn\u2019t on CheckBlitz any more.", 409);
    const apart = await blockedApart(env, user, [g.white_id, g.black_id], "You can\u2019t start a rematch of this game.");
    if (apart) return apart;
    const nid = newToken().slice(0, 10);
    const fen = g.variant === "chess960" ? chess960StartFen(Math.floor(Math.random() * 960)) : STD_FEN;
    const [first] = await env.DB.batch([
      env.DB.prepare("UPDATE online_games SET rematch_id = ?, ver = ver + 1 WHERE id = ? AND rematch_id IS NULL").bind(nid, id),
      env.DB.prepare(`INSERT INTO online_games (id, variant, start_fen, white_id, black_id, creator_id, status, base_ms, inc_ms, white_ms, black_ms, created_at, updated_at)
        SELECT ?1, ?2, ?3, ?4, ?5, ?6, 'active', ?7, ?8, ?7, ?7, ?9, ?9 WHERE EXISTS (SELECT 1 FROM online_games WHERE id = ?10 AND rematch_id = ?1)`).bind(nid, g.variant, fen, g.black_id, g.white_id, user.id, g.base_ms, g.inc_ms, now(), id)
    ]);
    if (!first.meta.changes) return json({ id: (await onlineLoad(env, id)).rematch_id });
    await env.DB.prepare(`INSERT OR IGNORE INTO room_games (game_id, room_id, from_id, to_id, t) SELECT ?1, g.room_id, ?3, ?4, ?5 FROM room_games g JOIN rooms r ON r.id = g.room_id AND r.expires_at > ?5
      WHERE g.game_id = ?2 AND (SELECT COUNT(*) FROM room_members m WHERE m.room_id = g.room_id AND m.removed = 0 AND m.user_id IN (?3, ?4)) = 2`).bind(nid, id, user.id, user.id === g.white_id ? g.black_id : g.white_id, now()).run();
    await touchGameRoom(env, nid);
    return json({ id: nid, started: true });
  }
  return err("Unknown action.", 400);
}
var ROOM_MEMBERS_MAX = 30;
var ROOMS_OPEN_MAX = 5;
var ROOMS_IN_MAX = 20;
var ROOMS_A_DAY = 10;
var ROOM_DAYS = 30;
var ROOM_DAYS_MAX = 366;
var ROOM_KEEP_DAYS = 7;
var CLUB_MEMBERS_MAX = 100;
var CLUBS_MADE_MAX = 3;
var CLUBS_IN_MAX = 10;
var CLUB_ASKING_MAX = 50;
var CLUB_HELPERS_MAX = 10;
var CLUB_CHAT_DAYS = 90;
var CLUB_ASK_DAYS = 30;
var CLUB_END = 253402300799e3;
var clubOf = (r) => r.club ? JSON.parse(r.club) : null;
var word = (r) => r.club ? "club" : "room";
var CLUB_HEIR = "SELECT m.user_id FROM room_members m JOIN users u ON u.id = m.user_id AND u.disabled = 0 WHERE m.room_id = rooms.id AND m.helper = 1 AND m.removed = 0 AND m.user_id != ?1 ORDER BY m.joined_at LIMIT 1";
var ROOM_MSG_MAX = 300;
var ROOM_MSGS_SHOWN = 100;
var ROOM_CHALLENGES_OPEN = 3;
var WRONG_CODES_AN_HOUR = 10;
var roomsReady = false;
async function ensureRoomTables(env) {
  if (roomsReady) return;
  await ensureExtraTables(env);
  await ensureTourTables(env);
  await ensureSocialTables(env);
  await env.DB.batch([
    // ver goes up with every change, so a page that is up to date costs one small lookup; redo goes up when messages were taken out.
    env.DB.prepare("CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, creator_id INTEGER NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, ver INTEGER NOT NULL DEFAULT 1, redo INTEGER NOT NULL DEFAULT 0)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_rooms_creator ON rooms(creator_id)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_rooms_expires ON rooms(expires_at)"),
    // People the creator removed stay here with removed = 1, so the link doesn't let them back in.
    env.DB.prepare("CREATE TABLE IF NOT EXISTS room_members (room_id TEXT NOT NULL, user_id INTEGER NOT NULL, joined_at INTEGER NOT NULL, removed INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (room_id, user_id))"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_room_members_user ON room_members(user_id)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS room_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, room_id TEXT NOT NULL, user_id INTEGER NOT NULL, t INTEGER NOT NULL, text TEXT NOT NULL, removed INTEGER NOT NULL DEFAULT 0)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_room_messages_room ON room_messages(room_id, id)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_room_messages_user ON room_messages(user_id, t)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS room_games (game_id TEXT PRIMARY KEY, room_id TEXT NOT NULL, from_id INTEGER NOT NULL, to_id INTEGER, t INTEGER NOT NULL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_room_games_room ON room_games(room_id, t)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS room_wrong_codes (user_id INTEGER NOT NULL, t INTEGER NOT NULL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_room_wrong_codes ON room_wrong_codes(user_id, t)")
  ]);
  for (const q of ["ALTER TABLE rooms ADD COLUMN club TEXT", "ALTER TABLE room_members ADD COLUMN helper INTEGER NOT NULL DEFAULT 0"]) try {
    await env.DB.prepare(q).run();
  } catch (e) {
  }
  roomsReady = true;
}
var cleanLine = (v, max) => String(v == null ? "" : v).replace(/[\u00ad\u034f\u061c\u115f\u1160\u180e\u3164\uffa0]/g, "").replace(/[\u0000-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
function roomName(v, what = "room") {
  const name = cleanLine(v, 40);
  if (name.length < 2) return { bad: err(`Please give the ${what} a name.`) };
  const bad = roomTextProblem(name);
  return bad ? { bad: err(bad) } : { name };
}
function clubDetails(b) {
  const about = cleanLine(b.about, 120), bad = about && roomTextProblem(about);
  if (bad) return { bad: err(bad) };
  return { club: JSON.stringify({
    icon: ICONS.includes(b.icon) ? b.icon : ICONS[0],
    colour: Object.hasOwn(COLOURS, String(b.colour)) ? b.colour : "sea",
    about,
    ask: b.ask !== false,
    quiet: b.quiet === true
  }) };
}
function roomEnd(v) {
  const t = now();
  if (v == null || v === "") return { at: t + ROOM_DAYS * DAY16 };
  const at2 = Math.round(Number(v));
  if (!Number.isFinite(at2) || at2 < t + 5 * 6e4) return { bad: err("Please choose an end date in the future.") };
  if (at2 > t + ROOM_DAYS_MAX * DAY16) return { bad: err("A room can stay open for up to a year.") };
  return { at: at2 };
}
function newRoomCode() {
  return [...randomBytes(8)].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}
var normRoomCode = (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);
var roomOpen = (r) => r.expires_at > now();
var roomTouch = (env, id, redo = 0) => env.DB.prepare("UPDATE rooms SET ver = ver + 1, redo = redo + ? WHERE id = ?").bind(redo, id);
var cancelRoomGames = (env, where) => env.DB.prepare(`UPDATE online_games SET status = 'aborted', termination = 'Cancelled', updated_at = ?1, ver = ver + 1 WHERE status = 'waiting' AND id IN (SELECT game_id FROM room_games WHERE ${where})`);
var WAITING_TOURS = (where) => `SELECT t.id FROM tournaments t LEFT JOIN team_battles b ON b.t_id = t.id WHERE t.status = 'joining' AND (t.room_id IN (SELECT id FROM rooms WHERE ${where}) OR b.room_b IN (SELECT id FROM rooms WHERE ${where}))`;
var deleteRooms = (env, where, ...args) => [
  env.DB.prepare(`UPDATE rooms SET ver = ver + 1 WHERE ?1 > 0 AND id IN (SELECT t.room_id FROM tournaments t WHERE t.id IN (${WAITING_TOURS(where)}) UNION ALL SELECT b.room_b FROM team_battles b WHERE b.t_id IN (${WAITING_TOURS(where)}))`).bind(1, ...args),
  env.DB.prepare(`DELETE FROM tournament_players WHERE ?1 > 0 AND t_id IN (${WAITING_TOURS(where)})`).bind(1, ...args),
  env.DB.prepare(`DELETE FROM tournaments WHERE ?1 > 0 AND id IN (${WAITING_TOURS(where)})`).bind(1, ...args),
  env.DB.prepare("DELETE FROM team_battles WHERE t_id NOT IN (SELECT id FROM tournaments)"),
  env.DB.prepare("DELETE FROM team_gone WHERE t_id NOT IN (SELECT id FROM tournaments)"),
  cancelRoomGames(env, `room_id IN (SELECT id FROM rooms WHERE ${where})`).bind(now(), ...args),
  ...["room_messages", "room_members", "room_games"].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE ?1 > 0 AND room_id IN (SELECT id FROM rooms WHERE ${where})`).bind(1, ...args)),
  env.DB.prepare(`DELETE FROM rooms WHERE ?1 > 0 AND ${where}`).bind(1, ...args)
];
async function roomCleanup(env) {
  await ensureRoomTables(env);
  const t = now();
  await env.DB.batch([
    ...deleteRooms(env, "expires_at < ?2", t - ROOM_KEEP_DAYS * DAY16),
    cancelRoomGames(env, "t < ?2").bind(t, t - DAY16),
    env.DB.prepare("DELETE FROM room_wrong_codes WHERE t < ?").bind(t - DAY16),
    env.DB.prepare("DELETE FROM room_messages WHERE t < ? AND room_id IN (SELECT id FROM rooms WHERE club IS NOT NULL)").bind(t - CLUB_CHAT_DAYS * DAY16),
    env.DB.prepare("DELETE FROM room_members WHERE removed IN (2, 3) AND joined_at < ?").bind(t - CLUB_ASK_DAYS * DAY16)
  ]);
  await tourCleanup(env);
}
var ROOM_SQL = `SELECT r.*, c.username AS creator, m.removed AS my_removed, m.helper AS my_helper, (SELECT COUNT(*) FROM room_members x WHERE x.room_id = r.id AND x.removed = 0) AS members
  FROM rooms r JOIN users c ON c.id = r.creator_id AND c.disabled = 0 LEFT JOIN room_members m ON m.room_id = r.id AND m.user_id = ?1`;
async function roomByCode(env, user, code) {
  code = normRoomCode(code);
  const t = now();
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM room_wrong_codes WHERE user_id = ? AND t > ?").bind(user.id, t - 36e5).first();
  if (n.n >= WRONG_CODES_AN_HOUR) return { bad: err("That\u2019s a lot of wrong codes. Please try again in an hour.", 429) };
  const r = code.length === 8 ? await env.DB.prepare(ROOM_SQL + " WHERE r.code = ?2").bind(user.id, code).first() : null;
  if (!r) {
    await env.DB.prepare("INSERT INTO room_wrong_codes (user_id, t) VALUES (?, ?)").bind(user.id, t).run();
    return { bad: err("Nothing has that code. Check it with your friend: the code may have changed, or the room may have ended.", 404) };
  }
  return { r, inRoom: r.my_removed === 0 };
}
async function roomLook(env, user, code) {
  await ensureRoomTables(env);
  const { bad, r, inRoom: inRoom2 } = await roomByCode(env, user, code);
  if (bad) return bad;
  return json({ name: r.name, creator: r.creator, members: r.members, expires: r.expires_at, open: roomOpen(r), club: clubOf(r), waiting: r.my_removed === 3 || r.my_removed === 2 && !!clubOf(r).ask, id: inRoom2 ? r.id : null });
}
async function roomJoin(request, env, user) {
  await ensureRoomTables(env);
  const b = await readJson(request);
  const { bad, r, inRoom: inRoom2 } = await roomByCode(env, user, b.code);
  if (bad) return bad;
  if (inRoom2) return json({ id: r.id });
  const w = word(r), t = now(), asks = r.club && clubOf(r).ask;
  if (r.my_removed === 1) return err(`You can\u2019t join this ${w}.`, 403);
  if (r.my_removed === 3 || r.my_removed === 2 && asks) return json({ waiting: true });
  if (!roomOpen(r)) return err("This room has ended.", 409);
  const apart = await blockedApart(env, user, [r.creator_id], `You can\u2019t join this ${w}.`);
  if (apart) return apart;
  const n = await env.DB.prepare(`SELECT COALESCE(SUM(m.removed = 0 AND r.club IS NULL AND r.expires_at > ?2), 0) AS rooms, COALESCE(SUM(m.removed = 0 AND r.club IS NOT NULL), 0) AS clubs, COALESCE(SUM(m.removed > 1), 0) AS asked
    FROM room_members m JOIN rooms r ON r.id = m.room_id WHERE m.user_id = ?1`).bind(user.id, t).first();
  if (r.club ? n.clubs >= CLUBS_IN_MAX : n.rooms >= ROOMS_IN_MAX) return err(`You can be in up to ${r.club ? CLUBS_IN_MAX : ROOMS_IN_MAX} ${w}s. Leave one first.`, 409);
  if (asks) {
    if (n.asked >= CLUBS_IN_MAX) return err("You\u2019ve asked to join a lot of clubs. Wait for some answers first.", 409);
    const add2 = await env.DB.prepare("INSERT OR IGNORE INTO room_members (room_id, user_id, joined_at, removed) SELECT ?1, ?2, ?3, 2 WHERE (SELECT COUNT(*) FROM room_members WHERE room_id = ?1 AND removed = 2) < ?4").bind(r.id, user.id, t, CLUB_ASKING_MAX).run();
    if (add2.meta.changes !== 1) return err("A lot of people are asking to join this club right now. Please try again later.", 409);
    await roomTouch(env, r.id).run();
    return json({ waiting: true });
  }
  const add = await env.DB.prepare(`INSERT INTO room_members (room_id, user_id, joined_at) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM room_members WHERE room_id = ?1 AND removed = 0) < ?4
    ON CONFLICT (room_id, user_id) DO UPDATE SET removed = 0, joined_at = ?3 WHERE removed = 2`).bind(r.id, user.id, t, r.club ? CLUB_MEMBERS_MAX : ROOM_MEMBERS_MAX).run();
  if (add.meta.changes !== 1) return err(`This ${w} is full.`, 409);
  await roomTouch(env, r.id).run();
  return json({ id: r.id });
}
async function roomCreate(request, env, user) {
  await ensureRoomTables(env);
  const b = await readJson(request), t = now();
  const nm = roomName(b.name, b.club ? "club" : "room");
  if (nm.bad) return nm.bad;
  const end = b.club ? { at: CLUB_END } : roomEnd(b.expires);
  if (end.bad) return end.bad;
  const cl = b.club ? clubDetails(b.club) : { club: null };
  if (cl.bad) return cl.bad;
  const had = b.again && await env.DB.prepare("SELECT id FROM rooms WHERE creator_id = ? AND name = ? AND (club IS NOT NULL) = ? AND created_at > ? ORDER BY created_at DESC LIMIT 1").bind(user.id, nm.name, b.club ? 1 : 0, t - 6e5).first();
  if (had) return json({ id: had.id });
  const n = await env.DB.prepare("SELECT COALESCE(SUM(expires_at > ?2 AND club IS NULL), 0) AS open, COALESCE(SUM(club IS NOT NULL), 0) AS clubs, COALESCE(SUM(created_at > ?3), 0) AS today FROM rooms WHERE creator_id = ?1").bind(user.id, t, t - DAY16).first();
  const full = () => err(b.club ? `You already have ${CLUBS_MADE_MAX} clubs. Delete one first.` : `You already have ${ROOMS_OPEN_MAX} rooms open. Delete one first.`, 409);
  if (b.club ? n.clubs >= CLUBS_MADE_MAX : n.open >= ROOMS_OPEN_MAX) return full();
  if (n.today >= ROOMS_A_DAY) return err("You\u2019ve made a lot of rooms and clubs today. Please try again tomorrow.", 429);
  const id = newToken();
  const [made] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO rooms (id, code, name, creator_id, created_at, expires_at, club) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
      WHERE (SELECT COUNT(*) FROM rooms WHERE creator_id = ?4 AND ${b.club ? "club IS NOT NULL" : "club IS NULL AND expires_at > ?5"}) < ${b.club ? CLUBS_MADE_MAX : ROOMS_OPEN_MAX}`).bind(id, newRoomCode(), nm.name, user.id, t, end.at, cl.club),
    env.DB.prepare("INSERT INTO room_members (room_id, user_id, joined_at) SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM rooms WHERE id = ?1)").bind(id, user.id, t)
  ]);
  return made.meta.changes ? json({ id }) : full();
}
async function roomList(env, user) {
  await ensureRoomTables(env);
  const { results } = await env.DB.prepare(ROOM_SQL.replace("SELECT r.*,", `SELECT r.*, (SELECT MAX(id) FROM room_messages x WHERE x.room_id = r.id AND x.removed = 0) AS last_msg, (SELECT COUNT(*) FROM room_members x WHERE x.room_id = r.id AND x.removed = 2) AS asking,
      (SELECT COUNT(*) FROM room_games g JOIN online_games o ON o.id = g.game_id WHERE g.room_id = r.id AND g.to_id = ?1 AND g.t > ?2 AND o.status = 'waiting'
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.user_id = ?1 AND b.blocked_id = g.from_id)) AS challenges,`) + " WHERE m.removed != 1 ORDER BY r.expires_at < ?3, r.created_at DESC LIMIT 60").bind(user.id, now() - DAY16, now()).all();
  const { in: inside, asked } = Object.groupBy(results, (r) => r.my_removed ? "asked" : "in");
  return json({ asked: (asked || []).map((r) => ({ name: r.name, club: clubOf(r), code: r.code })), rooms: (inside || []).map((r) => ({ id: r.id, club: clubOf(r), asking: r.creator_id === user.id || r.my_helper ? r.asking : 0, name: r.name, creator: r.creator, mine: r.creator_id === user.id, members: r.members, expires: r.expires_at, open: roomOpen(r), last: r.last_msg || 0, challenges: roomOpen(r) ? r.challenges : 0 })) });
}
async function roomView(env, r, user, after, fresh) {
  const t = now(), isCreator = r.creator_id === user.id, leads = isCreator || !!r.my_helper;
  const [ppl, msgs, games2, bl, tours] = await Promise.all([
    env.DB.prepare("SELECT u.id, u.username, m.removed, m.helper FROM room_members m JOIN users u ON u.id = m.user_id AND u.disabled = 0 WHERE m.room_id = ? ORDER BY u.id = ? DESC, m.helper DESC, m.joined_at").bind(r.id, r.creator_id).all(),
    // Messages from people you blocked are left out; they aren't told.
    env.DB.prepare(`SELECT m.id, m.t, m.text, m.user_id, u.username FROM room_messages m JOIN users u ON u.id = m.user_id AND u.disabled = 0
      WHERE m.room_id = ?1 AND m.id > ?2 AND m.removed = 0 AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.user_id = ?3 AND b.blocked_id = m.user_id) ORDER BY m.id DESC LIMIT ${ROOM_MSGS_SHOWN}`).bind(r.id, fresh ? 0 : after, user.id).all(),
    env.DB.prepare(`SELECT g.*, o.status, o.result, o.variant, o.base_ms, o.inc_ms, o.white_id, o.black_id, w.username AS white, b.username AS black
      FROM (SELECT * FROM room_games WHERE room_id = ? ORDER BY t DESC LIMIT 60) g JOIN online_games o ON o.id = g.game_id LEFT JOIN users w ON w.id = o.white_id LEFT JOIN users b ON b.id = o.black_id
      WHERE o.status != 'aborted' ORDER BY g.t DESC`).bind(r.id).all(),
    env.DB.prepare("SELECT user_id, blocked_id FROM blocks WHERE user_id = ?1 OR blocked_id = ?1").bind(user.id).all(),
    roomTours(env, r, user)
  ]);
  const apart = new Set(bl.results.map((b) => b.user_id === user.id ? b.blocked_id : b.user_id)), iBlocked = new Set(bl.results.filter((b) => b.user_id === user.id).map((b) => b.blocked_id));
  const names = Object.fromEntries(ppl.results.map((p) => [p.id, p.username])), here = ppl.results.filter((p) => !p.removed);
  const game = (g) => ({ id: g.game_id, variant: g.variant, base: g.base_ms, inc: g.inc_ms, t: g.t });
  return {
    id: r.id,
    name: r.name,
    code: r.code,
    creator: r.creator,
    isCreator,
    leads,
    club: clubOf(r),
    you: user.username,
    expires: r.expires_at,
    open: roomOpen(r),
    deleted: r.expires_at + ROOM_KEEP_DAYS * DAY16,
    ...tours,
    ver: r.ver,
    redo: r.redo,
    fresh,
    now: t,
    players: here.map((p) => ({ name: p.username, creator: p.id === r.creator_id, helper: !!p.helper, blocked: iBlocked.has(p.id) })),
    removed: leads ? ppl.results.filter((p) => p.removed === 1 || p.removed === 3).map((p) => p.username) : [],
    asking: leads ? ppl.results.filter((p) => p.removed === 2).map((p) => p.username) : [],
    messages: msgs.results.reverse().map((m) => ({ id: m.id, t: m.t, who: m.username, text: m.text, mine: m.user_id === user.id })),
    challenges: roomOpen(r) ? games2.results.filter((g) => g.status === "waiting" && g.t > t - DAY16 && !apart.has(g.from_id) && names[g.from_id] && (g.from_id === user.id || !g.to_id || g.to_id === user.id)).map((g) => ({ ...game(g), from: names[g.from_id], to: g.to_id ? names[g.to_id] || null : null, mine: g.from_id === user.id })) : [],
    games: games2.results.filter((g) => g.status === "active" || g.status === "finished").slice(0, 20).map((g) => ({ ...game(g), status: g.status, result: g.result, white: g.white || "?", black: g.black || "?", mine: g.white_id === user.id || g.black_id === user.id }))
  };
}
async function roomSay(env, r, user, b) {
  if (r.club && clubOf(r).quiet && r.creator_id !== user.id && !r.my_helper) return err("In this club, only the leaders write messages.", 403);
  const text3 = cleanLine(b.text, ROOM_MSG_MAX + 1), t = now();
  if (!text3) return err("Please write a message.");
  if (text3.length > ROOM_MSG_MAX) return err(`Please keep messages under ${ROOM_MSG_MAX} characters.`);
  const bad = roomTextProblem(text3);
  if (bad) return err(bad);
  const { results: mine } = await env.DB.prepare("SELECT id, t, text, room_id FROM room_messages WHERE user_id = ? AND t > ? ORDER BY t DESC LIMIT 40").bind(user.id, t - 3e5).all();
  if (b.again && mine.some((m) => m.room_id === r.id && m.id > Number(b.after) && m.text === text3)) return null;
  if (mine.length >= 40 || mine.filter((m) => m.t > t - 1e4).length >= 5) return err("Slow down a little!", 429);
  if (mine.filter((m) => m.t > t - 6e4 && m.room_id === r.id && m.text.toLowerCase() === text3.toLowerCase()).length >= 2) return err("You already said that.", 429);
  const [said2] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO room_messages (room_id, user_id, t, text) SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM room_messages WHERE user_id = ?2 AND t > ?3 - 10000) < 5
      AND (SELECT COUNT(*) FROM room_messages WHERE user_id = ?2 AND t > ?3 - 300000) < 40`).bind(r.id, user.id, t, text3),
    roomTouch(env, r.id)
  ]);
  if (!said2.meta.changes) return err("Slow down a little!", 429);
  return null;
}
async function roomChallenge(env, r, user, b) {
  let to = null;
  if (b.to) {
    await ensureNameTable(env);
    to = await env.DB.prepare(`SELECT u.id FROM room_members m JOIN users u ON u.id = m.user_id AND u.disabled = 0 WHERE m.room_id = ?1 AND m.removed = 0 AND u.id = ${NAMED}`).bind(r.id, String(b.to).slice(0, 40)).first();
    if (!to) return err(`That player isn\u2019t in this ${word(r)}.`, 404);
    if (to.id === user.id) return err("You can\u2019t play yourself.");
    const apart = await blockedApart(env, user, [to.id], "You can\u2019t challenge this player.");
    if (apart) return apart;
  }
  const t = now();
  const n = await env.DB.prepare(`SELECT COALESCE(SUM(o.status = 'waiting'), 0) AS open, COALESCE(SUM(o.status = 'waiting' AND g.to_id IS ?3), 0) AS same, COALESCE(SUM(g.t > ?4), 0) AS lately
    FROM room_games g JOIN online_games o ON o.id = g.game_id WHERE g.from_id = ?1 AND g.room_id = ?2 AND g.t > ?5`).bind(user.id, r.id, to ? to.id : null, t - 6e5, t - DAY16).first();
  if (n.same) return err("You already have a challenge waiting there.", 409);
  if (n.open >= ROOM_CHALLENGES_OPEN) return err("Wait for an answer to your other challenges first, or cancel one.", 409);
  if (n.lately >= 10) return err("That\u2019s a lot of challenges. Please wait a few minutes.", 429);
  const g = newOnlineGame(env, user, b);
  const waiting = "SELECT 1 FROM room_games g JOIN online_games o ON o.id = g.game_id WHERE g.from_id = ?3 AND g.room_id = ?2 AND g.t > ?6 AND o.status = 'waiting'";
  const [, sent] = await env.DB.batch([
    g.insert,
    env.DB.prepare(`INSERT INTO room_games (game_id, room_id, from_id, to_id, t) SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT COUNT(*) FROM (${waiting})) < ${ROOM_CHALLENGES_OPEN} AND NOT EXISTS (${waiting} AND g.to_id IS ?4)`).bind(g.id, r.id, user.id, to ? to.id : null, t, t - DAY16),
    env.DB.prepare("DELETE FROM online_games WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM room_games WHERE game_id = ?1)").bind(g.id),
    roomTouch(env, r.id)
  ]);
  if (!sent.meta.changes) return err("Wait for an answer to your other challenges first, or cancel one.", 409);
  return null;
}
async function gameRoom(env, gameId) {
  await ensureRoomTables(env);
  return env.DB.prepare("SELECT r.id, r.name, r.club, r.expires_at, g.to_id, g.t FROM room_games g JOIN rooms r ON r.id = g.room_id WHERE g.game_id = ?").bind(gameId).first();
}
async function inRoom(env, roomId, userId) {
  return !!await env.DB.prepare("SELECT 1 FROM room_members WHERE room_id = ? AND user_id = ? AND removed = 0").bind(roomId, userId).first();
}
async function roomGameRefusal(env, g, user) {
  const room = await gameRoom(env, g.id);
  if (!room) return null;
  if (room.expires_at <= now() || room.t < now() - DAY16) return err("This challenge has ended.", 409);
  if (!await inRoom(env, room.id, user.id) || room.to_id && room.to_id !== user.id) return err("This challenge is for someone else.", 403);
  return null;
}
async function touchGameRoom(env, gameId) {
  await ensureRoomTables(env);
  await env.DB.prepare(`UPDATE rooms SET ver = ver + 1 WHERE id IN (SELECT room_id FROM room_games WHERE game_id = ?1
    UNION ALL SELECT t.room_id FROM tournament_games g JOIN tournaments t ON t.id = g.t_id WHERE g.game_id = ?1
    UNION ALL SELECT b.room_b FROM tournament_games g JOIN team_battles b ON b.t_id = g.t_id WHERE g.game_id = ?1)`).bind(gameId).run();
}
async function clubReport(env, r, user, b) {
  if (!REPORT_REASONS.includes(b.reason)) return err("Please choose a reason.");
  if (r.creator_id === user.id) return err("You can\u2019t report your own club.");
  const t = now();
  const n = await env.DB.prepare("SELECT COALESCE(SUM(t > ?2), 0) AS today, COALESCE(SUM(done = 0 AND json_extract(context, '$.club') = ?3), 0) AS same FROM player_reports WHERE reporter_id = ?1").bind(user.id, t - DAY16, r.id).first();
  if (n.same) return err("You already reported this club. It\u2019s waiting to be looked at.", 409);
  if (n.today >= REPORTS_A_DAY2) return err("You\u2019ve sent a lot of reports today. Please try again tomorrow.", 429);
  await env.DB.prepare("INSERT INTO player_reports (t, reporter_id, target_id, target_name, reason, note, context) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(t, user.id, r.creator_id, r.creator, b.reason, String(b.note || "").trim().slice(0, 500) || null, JSON.stringify({ club: r.id, room: r.name, about: clubOf(r).about, creator: r.creator, lines: [] })).run();
  return json({ ok: true, blocked: false, reply: reportReply(b.reason, "club") });
}
async function roomReport(env, r, user, b) {
  if (r.club && b.message == null) return clubReport(env, r, user, b);
  const id = parseInt(b.message, 10);
  if (!REPORT_REASONS.includes(b.reason)) return err("Please choose a reason.");
  const m = await env.DB.prepare("SELECT m.id, m.user_id, u.username FROM room_messages m JOIN users u ON u.id = m.user_id WHERE m.id = ? AND m.room_id = ?").bind(id, r.id).first();
  if (!m) return err("That message is no longer there.", 404);
  if (m.user_id === user.id) return err("You can\u2019t report yourself.");
  const t = now();
  const n = await env.DB.prepare("SELECT COALESCE(SUM(t > ?2), 0) AS today, COALESCE(SUM(msg_id = ?3 AND done = 0), 0) AS same FROM player_reports WHERE reporter_id = ?1").bind(user.id, t - DAY16, id).first();
  if (n.same) return err("You already reported this message. It\u2019s waiting to be looked at.", 409);
  if (n.today >= REPORTS_A_DAY2) return err("You\u2019ve sent a lot of reports today. Please try again tomorrow.", 429);
  const { results } = await env.DB.prepare("SELECT m.id, m.t, m.text, u.username FROM room_messages m LEFT JOIN users u ON u.id = m.user_id WHERE m.room_id = ? AND m.id <= ? ORDER BY m.id DESC LIMIT 6").bind(r.id, id).all();
  const context = JSON.stringify({ room: r.name, creator: r.creator, lines: results.reverse().map((x) => ({ who: x.username || "?", text: x.text, t: x.t, it: x.id === id })) });
  await env.DB.prepare("INSERT INTO player_reports (t, reporter_id, target_id, target_name, reason, note, msg_id, context) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(t, user.id, m.user_id, m.username, b.reason, String(b.note || "").trim().slice(0, 500) || null, id, context).run();
  const no2 = b.block ? await blockPlayer(env, user, { id: m.user_id }) : null, blocked = !!b.block && !no2;
  return json({ ok: true, blocked, reply: reportReply(b.reason, "player", blocked) });
}
async function endLateGames(env, id) {
  await ensureTourTables(env);
  const { results } = await env.DB.prepare(`SELECT o.* FROM online_games o WHERE o.status = 'active' AND o.base_ms > 0 AND o.turn_since IS NOT NULL AND ?2 - o.turn_since >= MIN(o.white_ms, o.black_ms)
    AND o.id IN (SELECT game_id FROM room_games WHERE room_id = ?1 AND t > ?3 UNION SELECT g.game_id FROM tournament_games g JOIN tournaments t ON t.id = g.t_id WHERE t.status = 'playing'
      AND (t.room_id = ?1 OR t.id IN (SELECT t_id FROM team_battles WHERE room_b = ?1))) LIMIT 3`).bind(id, now(), now() - 2 * DAY16).all();
  let ended = false;
  for (const g of results) {
    const c = clocksNow(g, now());
    if (c[c.turn] <= 0 && await onlineTimeout(env, g, c.turn)) ended = true;
  }
  return ended;
}
async function roomAction(request, env, user, id, action) {
  await ensureRoomTables(env);
  const load = () => env.DB.prepare(ROOM_SQL + " WHERE r.id = ?2").bind(user.id, id).first();
  let r = await load();
  if (!r || r.my_removed !== 0) return err("This isn\u2019t there any more, or you\u2019re not in it.", 404);
  const sp = new URL(request.url).searchParams, num = (k) => parseInt(sp.get(k) || "-1", 10);
  if (action === "view") {
    if (await endLateGames(env, id)) r = await load();
    if (num("ver") === r.ver && num("open") === 1 === roomOpen(r)) return json({ same: true });
    return json(await roomView(env, r, user, num("after"), num("redo") !== r.redo));
  }
  if (action === "points") {
    if (!r.club) return err("Unknown action.");
    await ensureLeagueTables(env);
    return json(await clubPoints(env, id, user, now()));
  }
  const b = await readJson(request), isCreator = r.creator_id === user.id, leads = isCreator || !!r.my_helper;
  const otherIn = async () => {
    await ensureNameTable(env);
    return env.DB.prepare(`SELECT u.id, m.removed, m.helper FROM room_members m JOIN users u ON u.id = m.user_id WHERE m.room_id = ?1 AND u.id = ${NAMED}`).bind(id, String(b.name || "").slice(0, 40)).first();
  };
  if (action === "report") return roomReport(env, r, user, b);
  if (action === "leave") {
    if (isCreator) return err(r.club ? "You lead this club. Make a helper the leader first, or delete the club." : "You made this room, so you can\u2019t leave it. You can delete it instead.");
    await env.DB.batch([cancelRoomGames(env, "room_id = ?2 AND (from_id = ?3 OR to_id = ?3)").bind(now(), id, user.id), env.DB.prepare("DELETE FROM room_members WHERE room_id = ? AND user_id = ? AND removed = 0").bind(id, user.id), leaveRoomTours(env, id, user.id), roomTouch(env, id)]);
    return json({ left: true });
  }
  if (action === "unsend") {
    const done = await env.DB.prepare("UPDATE room_messages SET removed = 1 WHERE id = ? AND room_id = ? AND removed = 0 AND (user_id = ? OR ? = 1)").bind(parseInt(b.message, 10) || 0, id, user.id, leads ? 1 : 0).run();
    if (done.meta.changes) await roomTouch(env, id, 1).run();
  } else if (["club", "accept", "decline", "helper", "lead"].includes(action) && !r.club) {
    return err("Unknown action.");
  } else if (["rename", "expiry", "code", "remove", "allow", "delete", "club", "accept", "decline", "helper", "lead"].includes(action)) {
    if (!(leads && ["remove", "allow", "accept", "decline"].includes(action)) && !isCreator) return err(r.club ? "Only the club\u2019s leader can do that." : "Only the person who made the room can do that.", 403);
    if (action === "delete") {
      await env.DB.batch(deleteRooms(env, "id = ?2", id));
      return json({ left: true });
    }
    if (action === "club") {
      const nm = roomName(b.name, "club"), cl = clubDetails(b);
      if (nm.bad || cl.bad) return nm.bad || cl.bad;
      await env.DB.batch([env.DB.prepare("UPDATE rooms SET name = ?, club = ? WHERE id = ?").bind(nm.name, cl.club, id), roomTouch(env, id)]);
    } else if (action === "rename") {
      const nm = roomName(b.name, word(r));
      if (nm.bad) return nm.bad;
      await env.DB.batch([env.DB.prepare("UPDATE rooms SET name = ? WHERE id = ?").bind(nm.name, id), roomTouch(env, id)]);
    } else if (action === "expiry") {
      if (r.club) return err("A club has no end date.");
      const end = roomEnd(b.expires);
      if (end.bad) return end.bad;
      if (!roomOpen(r)) {
        const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM rooms WHERE creator_id = ? AND expires_at > ? AND club IS NULL").bind(user.id, now()).first();
        if (n.n >= ROOMS_OPEN_MAX) return err(`You already have ${ROOMS_OPEN_MAX} rooms open. Delete one first.`, 409);
      }
      await env.DB.batch([env.DB.prepare("UPDATE rooms SET expires_at = ? WHERE id = ?").bind(end.at, id), roomTouch(env, id)]);
    } else if (action === "code") {
      await env.DB.batch([env.DB.prepare("UPDATE rooms SET code = ? WHERE id = ?").bind(newRoomCode(), id), roomTouch(env, id)]);
    } else {
      const p = await otherIn();
      if (!p || p.id === user.id) return err(`That player isn\u2019t in this ${word(r)}.`, 404);
      const gone = p.removed === 1 || p.removed === 3;
      if (action === "accept" || action === "decline") {
        if (p.removed !== 2) return err("That player isn\u2019t waiting any more.", 409);
        if (action === "accept" && (await env.DB.prepare("SELECT COUNT(*) AS n FROM room_members m JOIN rooms r ON r.id = m.room_id WHERE m.user_id = ? AND m.removed = 0 AND r.club IS NOT NULL").bind(p.id).first()).n >= CLUBS_IN_MAX) return err(`This player is in ${CLUBS_IN_MAX} clubs already, and that is the most.`, 409);
        const ok = action === "decline" ? await env.DB.prepare("UPDATE room_members SET removed = 3 WHERE room_id = ? AND user_id = ? AND removed = 2").bind(id, p.id).run() : await env.DB.prepare("UPDATE room_members SET removed = 0, joined_at = ?3 WHERE room_id = ?1 AND user_id = ?2 AND removed = 2 AND (SELECT COUNT(*) FROM room_members WHERE room_id = ?1 AND removed = 0) < ?4").bind(id, p.id, now(), CLUB_MEMBERS_MAX).run();
        if (ok.meta.changes !== 1) return err(`This club is full (${CLUB_MEMBERS_MAX} people).`, 409);
        await roomTouch(env, id).run();
      } else if (action === "helper") {
        if (p.removed) return err("That player isn\u2019t in this club.", 404);
        const ok = await env.DB.prepare("UPDATE room_members SET helper = ?3 WHERE room_id = ?1 AND user_id = ?2 AND (?3 = 0 OR (SELECT COUNT(*) FROM room_members WHERE room_id = ?1 AND removed = 0 AND helper = 1) < ?4)").bind(id, p.id, b.on ? 1 : 0, CLUB_HELPERS_MAX).run();
        if (ok.meta.changes !== 1) return err(`A club can have up to ${CLUB_HELPERS_MAX} helpers.`, 409);
        await roomTouch(env, id).run();
      } else if (action === "lead") {
        if (p.removed || !p.helper) return err("Make that player a helper first.", 409);
        if ((await env.DB.prepare("SELECT COUNT(*) AS n FROM rooms WHERE creator_id = ? AND club IS NOT NULL").bind(p.id).first()).n >= CLUBS_MADE_MAX) return err(`This player leads ${CLUBS_MADE_MAX} clubs already, and that is the most.`, 409);
        await env.DB.batch([
          env.DB.prepare("UPDATE rooms SET creator_id = ? WHERE id = ? AND creator_id = ?").bind(p.id, id, user.id),
          env.DB.prepare("UPDATE room_members SET helper = (user_id = ?2) WHERE room_id = ?1 AND user_id IN (?2, ?3)").bind(id, user.id, p.id),
          roomTouch(env, id)
        ]);
      } else if (action === "remove" && (p.id === r.creator_id || p.helper && !isCreator)) return err("Only the club\u2019s leader can do that.", 403);
      else if (action === "remove" && gone) return err(`That player isn\u2019t in this ${word(r)}.`, 404);
      else if (action === "remove") await env.DB.batch([env.DB.prepare("UPDATE room_members SET removed = 1, helper = 0 WHERE room_id = ? AND user_id = ?").bind(id, p.id), cancelRoomGames(env, "room_id = ?2 AND (from_id = ?3 OR to_id = ?3)").bind(now(), id, p.id), leaveRoomTours(env, id, p.id), roomTouch(env, id)]);
      else await env.DB.batch([env.DB.prepare("DELETE FROM room_members WHERE room_id = ? AND user_id = ? AND removed IN (1, 3)").bind(id, p.id), roomTouch(env, id)]);
    }
  } else if (action === "cancel") {
    await env.DB.batch([cancelRoomGames(env, "room_id = ?2 AND game_id = ?3 AND (from_id = ?4 OR to_id = ?4)").bind(now(), id, String(b.game || ""), user.id), roomTouch(env, id)]);
  } else {
    if (!roomOpen(r)) return err("This room has ended.", 409);
    const bad = await { say: roomSay, challenge: roomChallenge, tournament: roomTournament, battle: roomBattle }[action](env, r, user, b);
    if (bad) return bad;
  }
  r = await load();
  return json(await roomView(env, r, user, num("after"), num("redo") !== r.redo));
}
var TOUR_MAX_OPEN = 5;
var toursReady = false;
async function ensureTourTables(env) {
  if (toursReady) return;
  await ensureExtraTables(env);
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS tournaments (id TEXT PRIMARY KEY, name TEXT NOT NULL, creator_id INTEGER NOT NULL, status TEXT NOT NULL, variant TEXT NOT NULL,
      base_ms INTEGER NOT NULL, inc_ms INTEGER NOT NULL, max_players INTEGER NOT NULL, double INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, started_at INTEGER, finished_at INTEGER)`),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS tournament_players (t_id TEXT NOT NULL, user_id INTEGER NOT NULL, joined_at INTEGER NOT NULL, PRIMARY KEY (t_id, user_id))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS tournament_games (game_id TEXT PRIMARY KEY, t_id TEXT NOT NULL, round INTEGER NOT NULL, white_id INTEGER NOT NULL, black_id INTEGER NOT NULL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_tgames_t ON tournament_games(t_id)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_tplayers_user ON tournament_players(user_id)"),
    // Team battles: a tournament row whose players are in two teams. The names are kept for after a room is deleted.
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS team_battles (t_id TEXT PRIMARY KEY, room_b TEXT, name_a TEXT NOT NULL, name_b TEXT, games INTEGER NOT NULL, days INTEGER NOT NULL,
      ready_a INTEGER NOT NULL DEFAULT 0, ready_b INTEGER NOT NULL DEFAULT 0, ends_at INTEGER)`),
    // Which team somebody played for whose account is gone: only the number of an account that no longer exists, so that the score stays as it was.
    env.DB.prepare("CREATE TABLE IF NOT EXISTS team_gone (t_id TEXT NOT NULL, gone_id INTEGER NOT NULL, team INTEGER NOT NULL, PRIMARY KEY (t_id, gone_id))"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_team_battles_b ON team_battles(room_b)"),
    // The holiday tournament: a tournament row with a start and an end, and the players looking for their next game.
    env.DB.prepare("CREATE TABLE IF NOT EXISTS arenas (t_id TEXT PRIMARY KEY, starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS arena_waiting (t_id TEXT NOT NULL, user_id INTEGER NOT NULL, since INTEGER NOT NULL, seen INTEGER NOT NULL, PRIMARY KEY (t_id, user_id))")
  ]);
  for (const q of ["ALTER TABLE tournaments ADD COLUMN room_id TEXT", "ALTER TABLE tournament_players ADD COLUMN team INTEGER"]) try {
    await env.DB.prepare(q).run();
  } catch (e) {
  }
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_tournaments_room ON tournaments(room_id)").run();
  toursReady = true;
}
function roundRobin(n, double) {
  const ids = Array.from({ length: n }, (_, i) => i);
  if (n % 2) ids.push(-1);
  const m = ids.length, out = [], whites = Array(n).fill(0), blacks = Array(n).fill(0), last = Array(n).fill("");
  for (let r = 0; r < m - 1; r++) {
    for (let i = 0; i < m / 2; i++) {
      const a = ids[i], b = ids[m - 1 - i];
      if (a < 0 || b < 0) continue;
      const wa = whites[a] - blacks[a], wb = whites[b] - blacks[b];
      const aWhite = wa !== wb ? wa < wb : last[a] !== "w";
      const [w, bl] = aWhite ? [a, b] : [b, a];
      whites[w]++;
      blacks[bl]++;
      last[w] = "w";
      last[bl] = "b";
      out.push([r + 1, w, bl]);
    }
    ids.splice(1, 0, ids.pop());
  }
  if (double) for (const [r, w, b] of out.slice()) out.push([r + m - 1, b, w]);
  return out;
}
function tourStandings(players, games2) {
  const gone = /* @__PURE__ */ new Set(), S = new Map(players.map((p) => [p.user_id, { id: p.user_id, name: p.username, played: 0, w: 0, d: 0, l: 0, pts: 0, sb: 0 }]));
  const res = [];
  for (const g of games2) {
    if (g.status !== "finished" || !g.result || g.late) continue;
    for (const id of [g.white_id, g.black_id]) if (id && !S.has(id)) {
      S.set(id, { id, name: "", played: 0, w: 0, d: 0, l: 0, pts: 0, sb: 0 });
      gone.add(id);
    }
    const W = S.get(g.white_id), B = S.get(g.black_id);
    if (!W || !B) continue;
    const ws = g.result === "1-0" ? 1 : g.result === "0-1" ? 0 : 0.5;
    W.played++;
    B.played++;
    W.pts += ws;
    B.pts += 1 - ws;
    if (ws === 1) {
      W.w++;
      B.l++;
    } else if (ws === 0) {
      B.w++;
      W.l++;
    } else {
      W.d++;
      B.d++;
    }
    res.push([W, B, ws]);
  }
  for (const [W, B, ws] of res) {
    W.sb += ws * B.pts;
    B.sb += (1 - ws) * W.pts;
  }
  const list = [...S.values()].filter((p) => !gone.has(p.id)).sort((a, b) => b.pts - a.pts || b.sb - a.sb || b.w - a.w || a.name.localeCompare(b.name));
  list.forEach((p, i) => {
    p.rank = i > 0 && p.pts === list[i - 1].pts && p.sb === list[i - 1].sb && p.w === list[i - 1].w ? list[i - 1].rank : i + 1;
  });
  return list;
}
var LATE_SQL = "(t.status = 'finished' AND o.status = 'finished' AND o.updated_at > t.finished_at) AS late";
var loadTour = (env, id) => env.DB.prepare(`SELECT t.*, b.t_id AS battle, EXISTS (SELECT 1 FROM arenas a WHERE a.t_id = t.id) AS arena, b.room_b, COALESCE(ra.name, b.name_a) AS name_a, COALESCE(rb.name, b.name_b) AS name_b, b.games, b.days, b.ready_a, b.ready_b, b.ends_at,
  EXISTS (SELECT 1 FROM room_members m WHERE m.room_id = t.room_id AND m.user_id = t.creator_id AND m.removed = 0) AS creator_in,
  ra.club IS NOT NULL AS in_club, ra.name AS room_name, ra.creator_id AS owner_a, ra.expires_at AS expires_a, rb.creator_id AS owner_b, rb.expires_at AS expires_b
  FROM tournaments t LEFT JOIN team_battles b ON b.t_id = t.id LEFT JOIN rooms ra ON ra.id = t.room_id LEFT JOIN rooms rb ON rb.id = b.room_b WHERE t.id = ?`).bind(id).first();
var touchTour = (env, t) => env.DB.prepare("UPDATE rooms SET ver = ver + 1 WHERE id = ?1 OR id = ?2").bind(t.room_id || "", t.room_b || "").run();
var cancelUnplayed = (env, id) => env.DB.prepare(`UPDATE online_games SET status = 'aborted', termination = 'Aborted', updated_at = ?, ver = ver + 1
  WHERE id IN (SELECT game_id FROM tournament_games WHERE t_id = ?) AND status = 'active' AND (moves = '' OR moves NOT LIKE '% %')`).bind(now(), id);
var deleteTour = (env, id) => env.DB.batch(["tournament_players WHERE t_id", "team_gone WHERE t_id", "team_battles WHERE t_id", "tournaments WHERE id"].map((x) => env.DB.prepare(`DELETE FROM ${x} = ?`).bind(id)));
async function tourState(env, t) {
  const load = () => Promise.all([
    env.DB.prepare("SELECT p.user_id, p.joined_at, p.team, u.username FROM tournament_players p JOIN users u ON u.id = p.user_id WHERE p.t_id = ? ORDER BY p.joined_at").bind(t.id).all(),
    env.DB.prepare(`SELECT tg.game_id, tg.round, tg.white_id, tg.black_id, o.status, o.result, o.termination, o.moves, o.base_ms, o.white_ms, o.black_ms, o.turn_since, o.updated_at, ${LATE_SQL} FROM tournament_games tg JOIN tournaments t ON t.id = tg.t_id LEFT JOIN online_games o ON o.id = tg.game_id
      WHERE tg.t_id = ? ORDER BY tg.round, tg.game_id`).bind(t.id).all()
  ]);
  let [pl, gm] = await load();
  if (t.status === "playing") {
    let changed = false;
    const late = gm.results.filter((g) => g.status === "active" && g.base_ms && g.turn_since && ((c) => c[c.turn] <= 0)(clocksNow(g, now()))).slice(0, 2);
    for (const g of late) {
      const full = await onlineLoad(env, g.game_id), c = clocksNow(full, now());
      if (full.status === "active" && c[c.turn] <= 0) {
        await onlineTimeout(env, full, c.turn);
        changed = true;
      }
    }
    if (t.ends_at && t.ends_at <= now() && gm.results.some((g) => g.status === "active" && !(g.moves || "").includes(" "))) {
      await cancelUnplayed(env, t.id).run();
      changed = true;
    }
    if (changed) [pl, gm] = await load();
    if (gm.results.length && gm.results.every((g) => g.status !== "active")) {
      const end = Math.max(now(), ...gm.results.map((g) => g.updated_at || 0));
      const done = await env.DB.prepare("UPDATE tournaments SET status = 'finished', finished_at = ? WHERE id = ? AND status = 'playing'").bind(end, t.id).run();
      t = Object.assign({}, t, { status: "finished", finished_at: end });
      if (done.meta.changes) await touchTour(env, t);
    }
  }
  return { t, players: pl.results, games: gm.results };
}
var tourGames = (games2, players, user) => {
  const nm = Object.fromEntries(players.map((p) => [p.user_id, p.username]));
  return games2.map((g) => ({
    id: g.game_id,
    round: g.round,
    white: nm[g.white_id] || "?",
    black: nm[g.black_id] || "?",
    status: g.status || "aborted",
    result: g.result,
    termination: g.termination,
    late: !!g.late,
    plies: g.moves ? g.moves.split(" ").length : 0,
    mine: g.white_id === user.id || g.black_id === user.id
  }));
};
var runsTour = (t, user) => t.owner_a === user.id || t.creator_id === user.id && (!t.owner_a || !!t.creator_in);
async function tourView(env, t0, user) {
  if (t0.battle) return teamView(env, t0, user);
  const { t, players, games: games2 } = await tourState(env, t0);
  const nameOf = (id) => env.DB.prepare("SELECT username FROM users WHERE id = ?").bind(id).first(), creator = await nameOf(t.creator_id);
  const runner = t.owner_a && !t.creator_in ? await nameOf(t.owner_a) : creator;
  const room = t.room_name && await inRoom(env, t.room_id, user.id) ? { id: t.room_id, name: t.room_name, club: !!t.in_club } : null;
  return {
    id: t.id,
    name: t.name,
    status: t.status,
    variant: t.variant,
    base: t.base_ms,
    inc: t.inc_ms,
    maxPlayers: t.max_players,
    double: !!t.double,
    creator: creator ? creator.username : "?",
    runner: runner ? runner.username : "?",
    isCreator: user.id === t.creator_id,
    canRun: runsTour(t, user),
    inRoom: !!t.room_id,
    room,
    joined: players.some((p) => p.user_id === user.id),
    you: user.username,
    created: t.created_at,
    started: t.started_at,
    finished: t.finished_at,
    players: players.map((p) => p.username),
    standings: tourStandings(players, games2).map(({ id, ...rest }) => rest),
    games: tourGames(games2, players, user)
  };
}
async function tourCreate(request, env, user) {
  await ensureTourTables(env);
  const b = await readJson(request);
  const name = cleanLine(b.name, 50), rude = name && tourNameProblem(name);
  if (rude) return err(rude);
  const { bad, id } = await makeTour(env, user, b, name || `${user.username}'s tournament`);
  return bad || json({ id });
}
async function makeTour(env, user, b, name, room = null, battle = null) {
  const open = await env.DB.prepare("SELECT COUNT(*) AS n FROM tournaments WHERE creator_id = ? AND status IN ('joining', 'playing')").bind(user.id).first();
  const full = () => ({ bad: err(room ? `There is already a ${battle ? "team battle" : "tournament"} here, or you have ${TOUR_MAX_OPEN} going. Finish one first.` : `You already have ${TOUR_MAX_OPEN} tournaments going. Finish one first.`, 409) });
  if (open.n >= TOUR_MAX_OPEN) return full();
  const base = Math.round(Math.max(0, Math.min(60, Number(b.minutes) || 0)) * 6e4), inc = Math.round(Math.max(0, Math.min(30, Number(b.increment) || 0)) * 1e3);
  const max = Math.max(3, Math.min(10, parseInt(b.maxPlayers, 10) || 8));
  const id = newToken().slice(0, 10), t = now();
  const alone = !room ? "" : battle ? " AND NOT EXISTS (SELECT 1 FROM tournaments t JOIN team_battles b ON b.t_id = t.id WHERE t.room_id = ?10 AND t.status != 'finished')" : " AND NOT EXISTS (SELECT 1 FROM tournaments t WHERE t.room_id = ?10 AND t.status != 'finished' AND NOT EXISTS (SELECT 1 FROM team_battles b WHERE b.t_id = t.id))";
  const [made] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO tournaments (id, name, creator_id, status, variant, base_ms, inc_ms, max_players, double, created_at, room_id) SELECT ?1, ?2, ?3, 'joining', ?4, ?5, ?6, ?7, ?8, ?9, ?10
      WHERE (SELECT COUNT(*) FROM tournaments WHERE creator_id = ?3 AND status IN ('joining', 'playing')) < ${TOUR_MAX_OPEN}${alone}`).bind(id, name, user.id, b.variant === "chess960" ? "chess960" : "standard", base, inc, max, b.double ? 1 : 0, t, room),
    env.DB.prepare("INSERT INTO tournament_players (t_id, user_id, joined_at) SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM tournaments WHERE id = ?1)").bind(id, user.id, t),
    ...battle ? battle(id) : []
  ]);
  return made.meta.changes ? { id } : full();
}
async function tourList(env, user) {
  await ensureTourTables(env);
  const { results } = await env.DB.prepare(`SELECT t.id, t.name, t.status, t.base_ms, t.inc_ms, t.variant, t.created_at, EXISTS (SELECT 1 FROM team_battles b WHERE b.t_id = t.id) AS battle, (SELECT COUNT(*) FROM tournament_players x WHERE x.t_id = t.id) AS players
    FROM tournaments t JOIN tournament_players p ON p.t_id = t.id AND p.user_id = ? ORDER BY CASE t.status WHEN 'playing' THEN 0 WHEN 'joining' THEN 1 ELSE 2 END, t.created_at DESC LIMIT 30`).bind(user.id).all();
  return json({ tournaments: results.map((r) => ({ id: r.id, name: r.name, status: r.status, base: r.base_ms, inc: r.inc_ms, variant: r.variant, players: r.players, created: r.created_at, battle: !!r.battle })) });
}
var STILL_JOINING = " AND EXISTS (SELECT 1 FROM tournaments WHERE id = ?1 AND status = 'joining')";
var PLAYERS_SQL = "SELECT p.user_id, p.team FROM tournament_players p JOIN users u ON u.id = p.user_id AND u.disabled = 0 WHERE p.t_id = ?1 ORDER BY p.joined_at";
var PLAYERS_CHANGED = "Someone joined or left at this very moment. Please try again.";
var beginTour = (env, id, players) => env.DB.prepare(`UPDATE tournaments SET status = 'playing', started_at = ?2 WHERE id = ?1 AND status = 'joining' AND (SELECT COUNT(*) FROM (${PLAYERS_SQL})) = ?3
  AND NOT EXISTS (SELECT 1 FROM (${PLAYERS_SQL}) WHERE user_id || ':' || COALESCE(team, 0) NOT IN (SELECT value FROM json_each(?4)))`).bind(id, now(), players.length, JSON.stringify(players.map((p) => p.user_id + ":" + (p.team || 0)))).run();
async function tourAction(request, env, user, id, action) {
  await ensureTourTables(env);
  await ensureRoomTables(env);
  const t = await loadTour(env, id);
  if (!t) return err("Tournament not found.", 404);
  if (t.arena) return action === "view" ? json({ arena: true }) : err("The holiday tournament has its own page.", 409);
  if (t.battle) return teamAction(env, t, user, action, request.method === "POST" ? await readJson(request) : {});
  const member = !!t.room_id && await inRoom(env, t.room_id, user.id);
  if (t.room_id && !member && !await env.DB.prepare("SELECT 1 FROM tournament_players WHERE t_id = ? AND user_id = ?").bind(id, user.id).first() && user.role !== "admin") return err(`This tournament is for the people in a ${t.in_club ? "club" : "room"}. Ask a friend in it for its link.`, 403);
  if (action === "view") return json(await tourView(env, t, user));
  if (t.room_id && (action === "join" || action === "start")) {
    if (action === "join" && !member) return err(`You need to be in the ${t.in_club ? "club" : "room"} to join its tournament.`, 403);
    if (t.expires_a <= now()) return err("This room has ended.", 409);
  }
  if (action === "join") {
    if (t.status !== "joining") return err("This tournament has already started.", 409);
    const { results: inIt } = await env.DB.prepare("SELECT user_id FROM tournament_players WHERE t_id = ?").bind(id).all();
    const apart = await blockedApart(env, user, inIt.map((p) => p.user_id), "You can\u2019t join this tournament.");
    if (apart) return apart;
    await env.DB.prepare("INSERT OR IGNORE INTO tournament_players (t_id, user_id, joined_at) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM tournament_players WHERE t_id = ?1) < ?4" + STILL_JOINING).bind(id, user.id, now(), t.max_players).run();
    if (!await env.DB.prepare("SELECT 1 FROM tournament_players WHERE t_id = ? AND user_id = ?").bind(id, user.id).first()) return (await loadTour(env, id))?.status === "joining" ? err("This tournament is full.", 409) : err("This tournament has already started.", 409);
    await touchTour(env, t);
    return json(await tourView(env, t, user));
  }
  if (action === "leave") {
    if (t.status !== "joining") return err("You can only leave before the tournament starts.", 409);
    if (t.creator_id === user.id) return err("You made this tournament, so you can\u2019t leave it. You can cancel it instead.", 400);
    const out = await env.DB.prepare("DELETE FROM tournament_players WHERE t_id = ?1 AND user_id = ?2" + STILL_JOINING).bind(id, user.id).run();
    if (!out.meta.changes && (await loadTour(env, id))?.status === "playing") return err("You can only leave before the tournament starts.", 409);
    await touchTour(env, t);
    return json(await tourView(env, t, user));
  }
  if (!runsTour(t, user) && user.role !== "admin") return err("Only the person who made the tournament can do that.", 403);
  if (action === "start") {
    if (t.status !== "joining") return err("The tournament has already started.", 409);
    const { results: pl } = await env.DB.prepare(PLAYERS_SQL).bind(id).all();
    if (pl.length < 3) return err("A tournament needs at least 3 players. Share the link with more friends.", 400);
    const ids = pl.map((p) => p.user_id);
    shuffle(ids);
    const apart = await blocksIn(env, id);
    const pairs = roundRobin(ids.length, !!t.double).filter(([, wi, bi]) => !apart.has(ids[wi] + ":" + ids[bi]));
    if (!pairs.length) return err("These players can\u2019t be paired with each other.", 409);
    const ok = await beginTour(env, id, pl);
    if (ok.meta.changes !== 1) return (await loadTour(env, id))?.status === "joining" ? err(PLAYERS_CHANGED, 409) : err("The tournament has already started.", 409);
    await addTourGames(env, t, pairs.map(([round, wi, bi]) => [round, ids[wi], ids[bi]]));
    await touchTour(env, t);
    return json(await tourView(env, await loadTour(env, id), user));
  }
  if (action === "finish") {
    if (t.status === "finished") return json(await tourView(env, t, user));
    if (t.status === "joining") {
      await deleteTour(env, id);
      await touchTour(env, t);
      return json({ deleted: true });
    }
    await endTour(env, t);
    return json(await tourView(env, await loadTour(env, id), user));
  }
  return err("Unknown action.", 400);
}
async function endTour(env, t) {
  await env.DB.batch([cancelUnplayed(env, t.id), env.DB.prepare("UPDATE tournaments SET status = 'finished', finished_at = ? WHERE id = ?").bind(now(), t.id)]);
  await touchTour(env, t);
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
async function blocksIn(env, id) {
  await ensureSocialTables(env);
  const { results } = await env.DB.prepare("SELECT user_id, blocked_id FROM blocks WHERE user_id IN (SELECT user_id FROM tournament_players WHERE t_id = ?1) AND blocked_id IN (SELECT user_id FROM tournament_players WHERE t_id = ?1)").bind(id).all();
  return new Set(results.flatMap((x) => [x.user_id + ":" + x.blocked_id, x.blocked_id + ":" + x.user_id]));
}
async function addTourGames(env, t, pairs) {
  const tm = now();
  await env.DB.batch(pairs.flatMap(([round, w, b]) => {
    const gid = newToken().slice(0, 10), fen = t.variant === "chess960" ? chess960StartFen(Math.floor(Math.random() * 960)) : STD_FEN;
    return [
      env.DB.prepare(`INSERT INTO online_games (id, variant, start_fen, white_id, black_id, creator_id, status, base_ms, inc_ms, white_ms, black_ms, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)`).bind(gid, t.variant, fen, w, b, t.creator_id, t.base_ms, t.inc_ms, t.base_ms, t.base_ms, tm, tm),
      env.DB.prepare("INSERT INTO tournament_games (game_id, t_id, round, white_id, black_id) VALUES (?, ?, ?, ?, ?)").bind(gid, t.id, round, w, b)
    ];
  }));
}
var TEAM_MIN = 2;
var TEAM_MAX = 10;
var BATTLE_WAIT_DAYS = 7;
var ROOM_BATTLE_SQL = `SELECT t.id FROM tournaments t JOIN team_battles b ON b.t_id = t.id WHERE (t.room_id = ?1 OR b.room_b = ?1)`;
async function roomTournament(env, r, user, b) {
  const name = cleanLine(b.name, 50) || `${r.name} tournament`, rude = tourNameProblem(name);
  if (rude) return err(rude);
  if (await env.DB.prepare("SELECT 1 FROM tournaments t WHERE t.room_id = ? AND t.status != 'finished' AND NOT EXISTS (SELECT 1 FROM team_battles b WHERE b.t_id = t.id)").bind(r.id).first()) return err(`This ${word(r)} already has a tournament. Finish it first.`, 409);
  const { bad } = await makeTour(env, user, b, name, r.id);
  if (bad) return bad;
  await roomTouch(env, r.id).run();
  return null;
}
async function roomBattle(env, r, user, b) {
  if (r.creator_id !== user.id) return err(`Only the ${r.club ? "club\u2019s leader" : "person who made the room"} can start a team battle.`, 403);
  if (await env.DB.prepare(ROOM_BATTLE_SQL + " AND t.status != 'finished'").bind(r.id).first()) return err(`This ${word(r)} already has a team battle.`, 409);
  const pick2 = (v, from, dflt) => from.includes(Number(v)) ? Number(v) : dflt;
  const minutes = Number(b.minutes) > 0 ? Math.max(1, Number(b.minutes)) : 10;
  const { bad } = await makeTour(env, user, { ...b, minutes, double: false }, `${r.name} team battle`, r.id, (id) => [
    env.DB.prepare("INSERT INTO team_battles (t_id, name_a, games, days) SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM tournaments WHERE id = ?1)").bind(id, r.name, pick2(b.games, [1, 2, 3], 2), pick2(b.days, [1, 3, 7, 14], 7)),
    env.DB.prepare("UPDATE tournament_players SET team = 0 WHERE t_id = ?").bind(id)
  ]);
  if (bad) return bad;
  await roomTouch(env, r.id).run();
  return null;
}
var leaveRoomTours = (env, roomId, userId) => env.DB.prepare(`DELETE FROM tournament_players WHERE user_id = ?2 AND t_id IN (SELECT t.id FROM tournaments t LEFT JOIN team_battles b ON b.t_id = t.id
  WHERE t.status = 'joining' AND ((t.room_id = ?1 AND COALESCE(tournament_players.team, 0) = 0) OR (b.room_b = ?1 AND tournament_players.team = 1)))`).bind(roomId, userId);
async function roomTours(env, r, user) {
  const [cups, bat] = await Promise.all([
    env.DB.prepare("SELECT t.id, t.name, t.finished_at FROM tournaments t WHERE t.room_id = ? AND NOT EXISTS (SELECT 1 FROM team_battles b WHERE b.t_id = t.id) ORDER BY t.status = 'finished', t.created_at DESC LIMIT 6").bind(r.id).all(),
    env.DB.prepare(ROOM_BATTLE_SQL + " ORDER BY t.status = 'finished', t.created_at DESC LIMIT 1").bind(r.id).first()
  ]);
  const short = (v) => {
    const { games: games2, ...rest } = v, next = games2.find((g) => g.mine && g.status === "active");
    return { ...rest, total: games2.length, over: games2.filter((g) => g.status !== "active").length, next: next ? { id: next.id, against: next.white === user.username ? next.black : next.white } : null };
  };
  const see = async (id) => {
    const t = id && await loadTour(env, id);
    return t ? short(await tourView(env, t, user)) : null;
  };
  const [first, ...before] = cups.results, ids = JSON.stringify(before.map((c) => c.id));
  const [tournament, battle, pl, gm] = await Promise.all([
    see(first && first.id),
    see(bat && bat.id),
    before.length ? env.DB.prepare("SELECT p.t_id, p.user_id, u.username FROM tournament_players p JOIN users u ON u.id = p.user_id WHERE p.t_id IN (SELECT value FROM json_each(?))").bind(ids).all() : { results: [] },
    before.length ? env.DB.prepare(`SELECT g.t_id, g.white_id, g.black_id, o.status, o.result, ${LATE_SQL} FROM tournament_games g JOIN tournaments t ON t.id = g.t_id JOIN online_games o ON o.id = g.game_id WHERE g.t_id IN (SELECT value FROM json_each(?))`).bind(ids).all() : { results: [] }
  ]);
  const past = before.map((c) => ({
    id: c.id,
    name: c.name,
    t: c.finished_at,
    winners: tourStandings(pl.results.filter((p) => p.t_id === c.id), gm.results.filter((g) => g.t_id === c.id)).filter((p) => p.rank === 1 && p.played).map((p) => p.name)
  }));
  return { tournament, battle, past };
}
function goneScore(players, games2, i, gone) {
  const teams = new Map(players.map((p) => [p.user_id, p.team])), left = new Map(gone.map((g) => [g.gone_id, g.team]));
  let n = 0;
  for (const g of games2) {
    if (g.status !== "finished" || !g.result || g.late) continue;
    for (const [id, other2, won] of [[g.white_id, g.black_id, "1-0"], [g.black_id, g.white_id, "0-1"]]) if (!teams.has(id) && (left.has(id) ? left.get(id) === i : teams.has(other2) && teams.get(other2) !== i)) n += g.result === won ? 1 : g.result === "1/2-1/2" ? 0.5 : 0;
  }
  return n;
}
var battleOwner = (t, user) => [t.owner_a === user.id, !!t.room_b && t.owner_b === user.id];
async function teamView(env, t0, user) {
  const { t, players, games: games2 } = await tourState(env, t0);
  const [inA, inB, who] = await Promise.all([
    inRoom(env, t.room_id, user.id),
    t.room_b ? inRoom(env, t.room_b, user.id) : false,
    env.DB.prepare("SELECT (SELECT username FROM users WHERE id = ?1) AS a, (SELECT username FROM users WHERE id = ?2) AS b").bind(t.owner_a || t.creator_id, t.owner_b || 0).first()
  ]);
  const gone = (await env.DB.prepare("SELECT gone_id, team FROM team_gone WHERE t_id = ?").bind(t.id).all()).results;
  const S = tourStandings(players, games2), me = players.find((p) => p.user_id === user.id), owns = battleOwner(t, user);
  const team = (i) => {
    const ids = new Set(players.filter((p) => p.team === i).map((p) => p.user_id)), list = S.filter((p) => ids.has(p.id));
    return {
      name: i ? t.name_b : t.name_a,
      owner: i ? who.b : who.a,
      yours: owns[i],
      member: i ? inB : inA,
      ready: !!(i ? t.ready_b : t.ready_a),
      score: list.reduce((n, p) => n + p.pts, 0) + goneScore(players, games2, i, gone),
      players: list.map(({ id, sb, rank, ...p }) => p)
    };
  };
  const home = inA && t.room_name ? { id: t.room_id, name: t.name_a, club: !!t.in_club } : inB ? { id: t.room_b, name: t.name_b, club: !!t.in_club } : null;
  const mayChoose = t.status === "joining" && !t.room_b;
  const choices = mayChoose ? (await env.DB.prepare("SELECT id, name FROM rooms WHERE creator_id = ? AND expires_at > ? AND id != ? AND (club IS NOT NULL) = ? ORDER BY created_at DESC").bind(user.id, now(), t.room_id, t.in_club).all()).results : [];
  const v = {
    id: t.id,
    battle: true,
    club: !!t.in_club,
    name: t.name,
    status: t.status,
    variant: t.variant,
    base: t.base_ms,
    inc: t.inc_ms,
    perPlayer: t.games,
    days: t.days,
    ends: t.ends_at,
    you: user.username,
    joined: !!me,
    myTeam: me ? me.team : null,
    room: home,
    waiting: mayChoose,
    choices,
    created: t.created_at,
    finished: t.finished_at,
    teamMin: TEAM_MIN,
    teamMax: TEAM_MAX,
    teams: [team(0), team(1)],
    games: tourGames(games2, players, user)
  };
  if (!inA && !inB && !me && user.role !== "admin") {
    v.outside = true;
    for (const x of v.teams) {
      x.size = x.players.length;
      x.players = [];
    }
  }
  return v;
}
async function teamAction(env, t, user, action, b) {
  const [ownA, ownB] = battleOwner(t, user), [inA, inB] = await Promise.all([inRoom(env, t.room_id, user.id), t.room_b ? inRoom(env, t.room_b, user.id) : false]);
  const w = t.in_club ? "club" : "room";
  const mine = await env.DB.prepare("SELECT team FROM tournament_players WHERE t_id = ? AND user_id = ?").bind(t.id, user.id).first();
  if (!inA && !inB && !mine && user.role !== "admin" && (t.status !== "joining" || t.room_b)) return err(`This team battle is for the people in its two ${w}s.`, 403);
  const show = async () => json(await teamView(env, await loadTour(env, t.id), user));
  if (action === "view") return show();
  if (action === "finish") {
    if (!ownA && !ownB && user.role !== "admin") return err(`Only the people who ${t.in_club ? "lead the clubs" : "made the rooms"} can do that.`, 403);
    if (t.status === "joining") {
      await deleteTour(env, t.id);
      await touchTour(env, t);
      return json({ deleted: true });
    }
    if (t.status === "playing" && user.role !== "admin") return err("A team battle can\u2019t be stopped once it has started. It ends by itself.", 409);
    if (t.status === "playing") await endTour(env, t);
    return show();
  }
  if (t.status !== "joining") return err("This team battle has already started.", 409);
  if (action === "leave") {
    const out = await env.DB.prepare("DELETE FROM tournament_players WHERE t_id = ?1 AND user_id = ?2" + STILL_JOINING).bind(t.id, user.id).run();
    if (!out.meta.changes && (await loadTour(env, t.id))?.status === "playing") return err("This team battle has already started.", 409);
    await touchTour(env, t);
    return show();
  }
  if (t.expires_a <= now() || t.room_b && t.expires_b <= now()) return err("One of the rooms has ended.", 409);
  if (action === "accept") {
    if (t.room_b) return err(`Another ${w} has already said yes to this team battle.`, 409);
    const r = await env.DB.prepare("SELECT * FROM rooms WHERE id = ? AND creator_id = ? AND expires_at > ? AND (club IS NOT NULL) = ?").bind(String(b.room || ""), user.id, now(), t.in_club).first();
    if (!r || r.id === t.room_id) return err(`Choose one of the ${w}s you ${t.in_club ? "lead" : "made"}.`, 400);
    const apart = await blockedApart(env, user, [t.owner_a], "You can\u2019t join this team battle.");
    if (apart) return apart;
    if (await env.DB.prepare(ROOM_BATTLE_SQL + " AND t.status != 'finished'").bind(r.id).first()) return err(`That ${w} already has a team battle.`, 409);
    const ok = await env.DB.prepare("UPDATE team_battles SET room_b = ?, name_b = ? WHERE t_id = ? AND room_b IS NULL").bind(r.id, r.name, t.id).run();
    if (ok.meta.changes !== 1) return err(`Another ${w} has already said yes to this team battle.`, 409);
    await env.DB.batch([
      env.DB.prepare("UPDATE tournaments SET name = ? WHERE id = ?").bind(`${t.name_a} vs ${r.name}`, t.id),
      env.DB.prepare("INSERT OR IGNORE INTO tournament_players (t_id, user_id, joined_at, team) VALUES (?, ?, ?, 1)").bind(t.id, user.id, now())
      // they can step out again
    ]);
    await touchTour(env, { room_id: t.room_id, room_b: r.id });
    return show();
  }
  if (action === "join") {
    const team = inA && inB ? Number(b.team) === 1 ? 1 : 0 : inA ? 0 : inB ? 1 : null;
    if (team === null) return err(`You need to be in one of the two ${w}s to play.`, 403);
    await env.DB.prepare("INSERT OR IGNORE INTO tournament_players (t_id, user_id, joined_at, team) SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM tournament_players WHERE t_id = ?1 AND team = ?4) < ?5" + STILL_JOINING).bind(t.id, user.id, now(), team, TEAM_MAX).run();
    if (!await env.DB.prepare("SELECT 1 FROM tournament_players WHERE t_id = ? AND user_id = ?").bind(t.id, user.id).first()) return (await loadTour(env, t.id))?.status !== "joining" ? err("This team battle has already started.", 409) : err(`This team is full (${TEAM_MAX} players).`, 409);
    await touchTour(env, t);
    return show();
  }
  if (action === "ready") {
    if (!ownA && !ownB) return err(`Only the ${t.in_club ? "club\u2019s leader" : "person who made the room"} can do that.`, 403);
    if (!t.room_b) return err(`Wait until another ${w} has said yes.`, 409);
    const { results: pl } = await env.DB.prepare(PLAYERS_SQL).bind(t.id).all();
    const A = pl.filter((p) => p.team === 0).map((p) => p.user_id), B = pl.filter((p) => p.team === 1).map((p) => p.user_id);
    if (ownA && A.length < TEAM_MIN || ownB && B.length < TEAM_MIN) return err(`Each team needs at least ${TEAM_MIN} players.`, 409);
    await env.DB.prepare("UPDATE team_battles SET ready_a = (ready_a OR ?2) AND ?4, ready_b = (ready_b OR ?3) AND ?5 WHERE t_id = ?1").bind(t.id, ownA ? 1 : 0, ownB ? 1 : 0, A.length >= TEAM_MIN ? 1 : 0, B.length >= TEAM_MIN ? 1 : 0).run();
    const f = await env.DB.prepare("SELECT ready_a, ready_b FROM team_battles WHERE t_id = ?").bind(t.id).first();
    if (f.ready_a && f.ready_b) {
      const pairs = battlePairs(shuffle(A), shuffle(B), t.games, await blocksIn(env, t.id));
      if (!pairs.length) return err("These players can\u2019t be paired with each other.", 409);
      const ok = await beginTour(env, t.id, pl);
      if (ok.meta.changes !== 1 && (await loadTour(env, t.id))?.status === "joining") {
        await env.DB.prepare("UPDATE team_battles SET ready_a = ready_a AND NOT ?2, ready_b = ready_b AND NOT ?3 WHERE t_id = ?1").bind(t.id, ownA ? 1 : 0, ownB ? 1 : 0).run();
        return err(PLAYERS_CHANGED, 409);
      }
      if (ok.meta.changes === 1) {
        await env.DB.prepare("UPDATE team_battles SET ends_at = ? WHERE t_id = ?").bind(now() + t.days * DAY16, t.id).run();
        await addTourGames(env, t, pairs);
      }
    }
    await touchTour(env, t);
    return show();
  }
  return err("Unknown action.", 400);
}
function battlePairs(A, B, rounds, apart) {
  const n = Math.max(A.length, B.length);
  let best2 = null;
  for (let tries = 0; tries < 200 && (!best2 || best2.lost); tries++) {
    if (tries) {
      shuffle(A);
      shuffle(B);
    }
    const out = [], whites = {};
    let lost = 0;
    for (let r = 0; r < rounds; r++) for (let i = 0; i < n; i++) {
      const a = A[i % A.length], b = B[(i + r) % B.length];
      if (apart.has(a + ":" + b)) {
        lost++;
        continue;
      }
      const wa = whites[a] || 0, wb = whites[b] || 0, aWhite = wa !== wb ? wa < wb : (i + r) % 2 === 0;
      whites[a] = wa + (aWhite ? 1 : -1);
      whites[b] = wb + (aWhite ? -1 : 1);
      out.push(aWhite ? [r + 1, a, b] : [r + 1, b, a]);
    }
    if (!best2 || lost < best2.lost) best2 = { out, lost };
  }
  return best2.out;
}
async function tourCleanup(env) {
  const t = now(), over = await env.DB.prepare(`${ARENA_SQL} WHERE t.status != 'finished' AND a.ends_at < ? LIMIT 1`).bind(t).first();
  if (over) await arenaState(env, over);
  const { results } = await env.DB.prepare(`SELECT t.id, t.status, b.t_id AS battle FROM tournaments t LEFT JOIN team_battles b ON b.t_id = t.id LEFT JOIN rooms ra ON ra.id = t.room_id LEFT JOIN rooms rb ON rb.id = b.room_b
    WHERE t.room_id IS NOT NULL AND ((t.status = 'joining' AND (ra.expires_at < ?1 OR rb.expires_at < ?1 OR (b.t_id IS NOT NULL AND t.created_at < ?2)))
      OR (t.status = 'playing' AND ((b.t_id IS NULL AND (ra.expires_at < ?1 OR (ra.id IS NULL AND t.started_at < ?3))) OR b.ends_at < ?1))) LIMIT 5`).bind(t, t - BATTLE_WAIT_DAYS * DAY16, t - ROOM_DAYS * DAY16).all();
  for (const x of results) {
    const full = await loadTour(env, x.id);
    if (x.status === "joining") {
      await deleteTour(env, x.id);
      await touchTour(env, full);
    } else if (x.battle) await tourState(env, full);
    else await endTour(env, full);
  }
}
var ARENA_MAX = 100;
var ARENA_CLOCKS = ["3+2", "5+0", "5+3", "10+0"];
var ARENA_MINUTES = [60, 90, 120, 180];
var ARENA_SEEN = 12e3;
var ARENA_FIRST = 6e4;
var ARENA_REMATCH = 2e4;
var ARENA_SQL = "SELECT t.*, a.starts_at, a.ends_at FROM arenas a JOIN tournaments t ON t.id = a.t_id";
var arenaNoShow = (g, t) => g.status === "active" && !g.turn_since && g.updated_at < t - ARENA_FIRST;
var cancelNoShow = async (env, gameId) => {
  await ensureTourTables(env);
  const r = await env.DB.prepare(`UPDATE online_games SET status = 'aborted', termination = 'Aborted', updated_at = ?1, ver = ver + 1 WHERE id = ?2 AND status = 'active' AND turn_since IS NULL AND updated_at < ?3
    AND EXISTS (SELECT 1 FROM tournament_games g JOIN arenas a ON a.t_id = g.t_id WHERE g.game_id = ?2)`).bind(now(), gameId, now() - ARENA_FIRST).run();
  return r.meta.changes > 0;
};
async function arenaState(env, t) {
  const load = () => Promise.all([
    env.DB.prepare("SELECT p.user_id, u.username FROM tournament_players p JOIN users u ON u.id = p.user_id WHERE p.t_id = ? ORDER BY p.joined_at").bind(t.id).all(),
    env.DB.prepare(`SELECT g.game_id, g.white_id, g.black_id, o.status, o.result, o.moves, o.base_ms, o.white_ms, o.black_ms, o.turn_since, o.updated_at
      FROM tournament_games g JOIN online_games o ON o.id = g.game_id WHERE g.t_id = ? ORDER BY o.created_at`).bind(t.id).all()
  ]);
  const tm = now();
  let [pl, gm] = await load(), changed = false;
  if (t.status !== "finished" && t.starts_at <= tm) {
    if (t.status === "joining") {
      await env.DB.prepare("UPDATE tournaments SET status = 'playing', started_at = ? WHERE id = ? AND status = 'joining'").bind(t.starts_at, t.id).run();
      t = { ...t, status: "playing" };
    }
    for (const g of gm.results.filter((g2) => arenaNoShow(g2, tm)).slice(0, 5)) changed = await cancelNoShow(env, g.game_id) || changed;
    for (const g of gm.results.filter((g2) => g2.status === "active" && g2.turn_since && ((c) => c[c.turn] <= 0)(clocksNow(g2, tm))).slice(0, 3)) {
      const full = await onlineLoad(env, g.game_id), c = clocksNow(full, now());
      if (full.status === "active" && c[c.turn] <= 0) {
        await onlineTimeout(env, full, c.turn);
        changed = true;
      }
    }
    if (t.ends_at <= tm && gm.results.some((g) => g.status === "active" && !g.turn_since)) {
      await cancelUnplayed(env, t.id).run();
      changed = true;
    }
    if (changed) [pl, gm] = await load();
    if (t.ends_at <= tm && gm.results.every((g) => g.status !== "active")) {
      await env.DB.batch([env.DB.prepare("UPDATE tournaments SET status = 'finished', finished_at = ? WHERE id = ? AND status = 'playing'").bind(tm, t.id), env.DB.prepare("DELETE FROM arena_waiting WHERE t_id = ?").bind(t.id)]);
      t = { ...t, status: "finished" };
    }
  }
  return { t, players: pl.results, games: gm.results };
}
var arenaPhase = (t) => t.status === "finished" ? "done" : t.starts_at > now() ? "soon" : t.ends_at > now() ? "live" : "ending";
var arenaGame = (env, tId, userId) => env.DB.prepare(`SELECT o.id FROM tournament_games g JOIN online_games o ON o.id = g.game_id
  WHERE g.t_id = ?1 AND (g.white_id = ?2 OR g.black_id = ?2) AND o.status = 'active' LIMIT 1`).bind(tId, userId).first();
async function arenaWatch(env, live, user, players) {
  if (!live.length) return () => false;
  await ensureSocialTables(env);
  const ids = JSON.stringify(live.flatMap((g) => [g.white_id, g.black_id])), games2 = JSON.stringify(live.map((g) => g.game_id)), all = (sql, ...a) => env.DB.prepare(sql).bind(...a).all().then((r) => new Set(r.results.map((x) => x.id)));
  const [off, apart, friends, shut] = await Promise.all([
    all("SELECT user_id AS id FROM watch_off WHERE user_id IN (SELECT value FROM json_each(?))", ids),
    all("SELECT CASE WHEN user_id = ?1 THEN blocked_id ELSE user_id END AS id FROM blocks WHERE user_id = ?1 OR blocked_id = ?1", user.id),
    all("SELECT CASE WHEN a_id = ?1 THEN b_id ELSE a_id END AS id FROM friends WHERE a_id = ?1 OR b_id = ?1", user.id),
    all("SELECT id FROM online_games WHERE no_watch != 0 AND id IN (SELECT value FROM json_each(?))", games2)
  ]);
  const inside = players.some((p) => p.user_id === user.id);
  return (g) => {
    const both = [g.white_id, g.black_id];
    return both.includes(user.id) || !shut.has(g.game_id) && !both.some((x) => off.has(x) || apart.has(x)) && (inside || both.some((x) => friends.has(x)));
  };
}
async function arenaView(env, t0, user) {
  const you = user ? { name: user.username, admin: user.role === "admin" } : null;
  if (!t0) return json({ phase: "none", now: now(), you });
  const { t, players, games: games2 } = await arenaState(env, t0);
  if (user) Object.assign(you, { joined: players.some((p) => p.user_id === user.id), game: (await arenaGame(env, t.id, user.id) || {}).id || null });
  const nm = Object.fromEntries(players.map((p) => [p.user_id, p.username])), live = games2.filter((g) => g.status === "active"), see = user ? await arenaWatch(env, live, user, players) : () => false;
  return json({
    id: t.id,
    phase: arenaPhase(t),
    now: now(),
    starts: t.starts_at,
    ends: t.ends_at,
    base: t.base_ms,
    inc: t.inc_ms,
    you,
    players: players.map((p) => p.username),
    standings: tourStandings(players, games2).filter((p) => p.played).map(({ name, rank, played, w, d, l, pts }) => ({ name, rank, played, w, d, l, pts })),
    playing: live.map((g) => ({ id: g.game_id, watch: see(g), white: nm[g.white_id] || "?", black: nm[g.black_id] || "?", begun: !!g.turn_since }))
  });
}
async function arenaReady(env, t, user) {
  if (arenaPhase(t) !== "live") return err(t.starts_at > now() ? "The tournament hasn\u2019t started yet." : "The time is up, so no new games start.", 409);
  const own = await arenaGame(env, t.id, user.id);
  if (own) return json({ game: own.id });
  await env.DB.prepare("INSERT OR IGNORE INTO tournament_players (t_id, user_id, joined_at) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM tournament_players WHERE t_id = ?1) < ?4").bind(t.id, user.id, now(), ARENA_MAX).run();
  if (!await env.DB.prepare("SELECT 1 FROM tournament_players WHERE t_id = ? AND user_id = ?").bind(t.id, user.id).first()) return err("The tournament is full.", 409);
  const tm = now();
  await env.DB.prepare(`INSERT INTO arena_waiting (t_id, user_id, since, seen) VALUES (?1, ?2, ?3, ?3)
    ON CONFLICT (t_id, user_id) DO UPDATE SET since = CASE WHEN seen < ?4 THEN ?3 ELSE since END, seen = ?3`).bind(t.id, user.id, tm, tm - ARENA_SEEN).run();
  await ensureSocialTables(env);
  const { results: free } = await env.DB.prepare(`SELECT w.user_id AS id, w.since FROM arena_waiting w JOIN users u ON u.id = w.user_id AND u.disabled = 0 WHERE w.t_id = ?1 AND w.user_id != ?2 AND w.seen >= ?3
    AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = ?2 AND b.blocked_id = w.user_id) OR (b.user_id = w.user_id AND b.blocked_id = ?2))`).bind(t.id, user.id, tm - ARENA_SEEN).all();
  if (!free.length) return json({ waiting: true });
  const { results: games2 } = await env.DB.prepare("SELECT g.white_id AS w, g.black_id AS b, o.status FROM tournament_games g JOIN online_games o ON o.id = g.game_id WHERE g.t_id = ? ORDER BY o.created_at").bind(t.id).all();
  const met = (id2) => games2.filter((g) => g.w === user.id && g.b === id2 || g.b === user.id && g.w === id2);
  const last = games2.filter((g) => g.w === user.id || g.b === user.id).pop();
  const me = await env.DB.prepare("SELECT since FROM arena_waiting WHERE t_id = ? AND user_id = ?").bind(t.id, user.id).first();
  const patient = me && tm - me.since < ARENA_REMATCH && games2.some((g) => g.status === "active");
  const other2 = free.filter((p) => !(patient && last && (last.w === p.id || last.b === p.id))).sort((a, b2) => met(a.id).length - met(b2.id).length || a.since - b2.since)[0];
  if (!other2) return json({ waiting: true });
  const whites = (id2) => games2.reduce((n, g) => n + (g.w === id2) - (g.b === id2), 0), before = met(other2.id).pop();
  const diff = whites(user.id) - whites(other2.id), white = diff ? diff < 0 : before ? before.b === user.id : Math.random() < 0.5;
  const [w, b] = white ? [user.id, other2.id] : [other2.id, user.id], id = newToken().slice(0, 10);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO online_games (id, variant, start_fen, white_id, black_id, creator_id, status, base_ms, inc_ms, white_ms, black_ms, created_at, updated_at)
      SELECT ?1, 'standard', ?2, ?3, ?4, ?3, 'active', ?5, ?6, ?5, ?5, ?7, ?7 WHERE (SELECT COUNT(*) FROM arena_waiting WHERE t_id = ?8 AND user_id IN (?3, ?4)) = 2
      AND NOT EXISTS (SELECT 1 FROM tournament_games g JOIN online_games o ON o.id = g.game_id WHERE g.t_id = ?8 AND o.status = 'active' AND (g.white_id IN (?3, ?4) OR g.black_id IN (?3, ?4)))`).bind(id, STD_FEN, w, b, t.base_ms, t.inc_ms, tm, t.id),
    env.DB.prepare("INSERT INTO tournament_games (game_id, t_id, round, white_id, black_id) SELECT id, ?2, 1, white_id, black_id FROM online_games WHERE id = ?1").bind(id, t.id),
    env.DB.prepare("DELETE FROM arena_waiting WHERE t_id = ?2 AND user_id IN (SELECT white_id FROM online_games WHERE id = ?1 UNION SELECT black_id FROM online_games WHERE id = ?1)").bind(id, t.id)
  ]);
  const mine = await arenaGame(env, t.id, user.id);
  return json(mine ? { game: mine.id } : { waiting: true });
}
async function arenaAction(request, env, user, action) {
  await ensureTourTables(env);
  const asked = action === "view" && new URL(request.url).searchParams.get("t");
  const load = () => asked ? env.DB.prepare(`${ARENA_SQL} WHERE t.id = ?`).bind(asked).first() : env.DB.prepare(`${ARENA_SQL} ORDER BY a.starts_at DESC LIMIT 1`).first();
  let t = await load();
  const show = async () => arenaView(env, await load(), user);
  if (action === "view") return arenaView(env, t, user);
  if (!user) return err("Not logged in.", 401);
  const phase = t ? arenaPhase(t) : "none";
  if (action === "set") {
    if (user.role !== "admin") return err("Only the owner of the site can do that.", 403);
    if (phase === "live" || phase === "ending") return err("The tournament is already on.", 409);
    const b = await readJson(request), at2 = Math.round(Number(b.at)), len = Number(b.minutes);
    if (!(at2 > now() - 6e4 && at2 < now() + 370 * DAY16)) return err("Choose a day and time that is still to come.");
    if (!ARENA_MINUTES.includes(len) || !ARENA_CLOCKS.includes(b.clock)) return err("Choose a length and a clock from the list.");
    const [m, inc] = b.clock.split("+").map(Number), id = phase === "soon" ? t.id : newToken().slice(0, 10);
    await env.DB.batch(phase === "soon" ? [
      env.DB.prepare("UPDATE tournaments SET base_ms = ?, inc_ms = ? WHERE id = ?").bind(m * 6e4, inc * 1e3, id),
      env.DB.prepare("UPDATE arenas SET starts_at = ?, ends_at = ? WHERE t_id = ?").bind(at2, at2 + len * 6e4, id)
    ] : [
      env.DB.prepare("INSERT INTO tournaments (id, name, creator_id, status, variant, base_ms, inc_ms, max_players, double, created_at) VALUES (?, 'Holiday tournament', ?, 'joining', 'standard', ?, ?, ?, 0, ?)").bind(id, user.id, m * 6e4, inc * 1e3, ARENA_MAX, now()),
      env.DB.prepare("INSERT INTO arenas (t_id, starts_at, ends_at) VALUES (?, ?, ?)").bind(id, at2, at2 + len * 6e4)
    ]);
    return show();
  }
  if (!t) return err("The day of the tournament isn\u2019t chosen yet.", 409);
  if (action === "stop") {
    if (user.role !== "admin") return err("Only the owner of the site can do that.", 403);
    if (phase === "soon") {
      await deleteTour(env, t.id);
      await env.DB.prepare("DELETE FROM arenas WHERE t_id = ?").bind(t.id).run();
    } else if (phase === "live") await env.DB.prepare("UPDATE arenas SET ends_at = ? WHERE t_id = ?").bind(now(), t.id).run();
    return show();
  }
  if (action === "ready") return arenaReady(env, t, user);
  if (action === "rest") {
    await env.DB.prepare("DELETE FROM arena_waiting WHERE t_id = ? AND user_id = ?").bind(t.id, user.id).run();
    return show();
  }
  if (phase !== "soon") return err("The tournament has already started.", 409);
  if (action === "join") {
    await env.DB.prepare("INSERT OR IGNORE INTO tournament_players (t_id, user_id, joined_at) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM tournament_players WHERE t_id = ?1) < ?4").bind(t.id, user.id, now(), ARENA_MAX).run();
    if (!await env.DB.prepare("SELECT 1 FROM tournament_players WHERE t_id = ? AND user_id = ?").bind(t.id, user.id).first()) return err("The tournament is full.", 409);
  } else await env.DB.prepare("DELETE FROM tournament_players WHERE t_id = ? AND user_id = ?").bind(t.id, user.id).run();
  return show();
}
var ENDINGS = /* @__PURE__ */ new Set([
  "Checkmate",
  "Stalemate",
  "Insufficient material",
  "Threefold repetition",
  "Fifty-move rule",
  "Resignation",
  "Time",
  "Time out",
  "Time out vs insufficient material",
  "Draw agreed",
  "No moves left",
  "Game over",
  "Variant win",
  "King reached the centre",
  "Third check",
  "King exploded",
  "No pieces or moves left",
  "All of White\u2019s pieces captured",
  "King reached the 8th rank"
]);
var OPENING_NAMES = /* @__PURE__ */ new Set([...OPENINGS.map((o) => o.name), "Both boards"]);
function publicEnding(t) {
  t = String(t || "");
  if (ENDINGS.has(t)) return t;
  const bug = t.match(/^(Checkmate|Stalemate) on board ([AB])\b/), late = t.match(/ran out of time on board ([AB])\b/);
  return bug ? `${bug[1]} on board ${bug[2]}` : late ? `Time out on board ${late[1]}` : t === "You resigned" ? "Resignation" : null;
}
var publicOpening = (o) => OPENING_NAMES.has(o) ? o : null;
var publicClock = (c) => /^\d{1,4}(\.\d{1,2})?(\+\d{1,3})?$/.test(c || "") ? c : null;
var publicWords = (text3) => text3 && !roomTextProblem(text3) ? text3 : null;
var SHARE_OFF = "off:";
var shareToken = (sh) => sh && !sh.token.startsWith(SHARE_OFF) ? sh.token : null;
var SHARE_GONE = "This game was taken off the site after a report, so it can\u2019t be shared.";
async function reportShared(request, env, user, token) {
  const b = await readJson(request);
  await ensureExtraTables(env);
  const g = await env.DB.prepare("SELECT g.user_id, u.username, n.name FROM game_shares s JOIN games g ON g.id = s.game_id JOIN users u ON u.id = g.user_id LEFT JOIN game_names n ON n.game_id = g.id WHERE s.token = ?").bind(token).first();
  if (!g) return err("This link is not shared any more.", 404);
  if (g.user_id === user.id) return err("You can\u2019t report your own game.");
  if (!REPORT_REASONS.includes(b.reason)) return err("Please choose a reason.");
  await ensureSocialTables(env);
  const t = now();
  const n = await env.DB.prepare("SELECT COALESCE(SUM(t > ?2), 0) AS today, COALESCE(SUM(done = 0 AND json_extract(context, '$.share') = ?3), 0) AS same FROM player_reports WHERE reporter_id = ?1").bind(user.id, t - DAY16, token).first();
  if (n.same) return err("You already reported this game. It\u2019s waiting to be looked at.", 409);
  if (n.today >= REPORTS_A_DAY2) return err("You\u2019ve sent a lot of reports today. Please try again tomorrow.", 429);
  await env.DB.prepare("INSERT INTO player_reports (t, reporter_id, target_id, target_name, reason, note, context) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(t, user.id, g.user_id, g.username, b.reason, String(b.note || "").trim().slice(0, 500) || null, JSON.stringify({ share: token, title: g.name || "Shared game" })).run();
  const no2 = b.block ? await blockPlayer(env, user, { id: g.user_id }) : null, blocked = !!b.block && !no2;
  return json({ ok: true, blocked, reply: reportReply(b.reason, "page", blocked) });
}
async function sharedGame(env, token) {
  await ensureExtraTables(env);
  if (!/^[A-Za-z0-9_-]{8,20}$/.test(token)) return err("Not found.", 404);
  const g = await env.DB.prepare(
    `SELECT g.id, g.variant, g.start_fen, g.moves, g.player_color, g.preset, g.result, g.termination, g.time_control, g.opening, g.created_at, g.extra, u.username, n.name
     FROM game_shares s JOIN games g ON g.id = s.game_id JOIN users u ON u.id = g.user_id AND u.disabled = 0 LEFT JOIN game_names n ON n.game_id = g.id WHERE s.token = ?`
  ).bind(token).first();
  if (!g) return err("This link is not shared any more.", 404);
  g.moves = g.moves ? g.moves.split(" ") : [];
  g.notes = (await notesFor(env, g.id)).filter((n) => publicWords(n.text));
  delete g.id;
  g.opponent = opponentOf(g.extra) ? "Friend" : null;
  g.against = botNameOf(g.preset, g.extra, false);
  delete g.extra;
  g.name = publicWords(g.name);
  g.termination = publicEnding(g.termination);
  g.opening = publicOpening(g.opening);
  g.time_control = publicClock(g.time_control);
  return json({ game: g });
}
async function getGame(env, user, id) {
  const g = await env.DB.prepare("SELECT g.*, u.username FROM games g JOIN users u ON u.id = g.user_id WHERE g.id = ?").bind(parseInt(id, 10)).first();
  if (!g || g.user_id !== user.id && user.role !== "admin") return err("Game not found.", 404);
  g.moves = g.moves ? g.moves.split(" ") : [];
  await ensureExtraTables(env);
  g.notes = await notesFor(env, g.id);
  const sh = await env.DB.prepare("SELECT token FROM game_shares WHERE game_id = ?").bind(g.id).first();
  g.share = shareToken(sh);
  g.mine = g.user_id === user.id;
  const nm = g.mine ? await env.DB.prepare("SELECT name FROM game_names WHERE game_id = ?").bind(g.id).first() : null;
  g.name = nm ? nm.name : null;
  return json({ game: g });
}
async function myStats(env, user) {
  const { results } = await env.DB.prepare(
    `SELECT variant, COUNT(*) AS games, SUM(result = 'win') AS wins, SUM(result = 'draw') AS draws, SUM(result = 'loss') AS losses
     FROM games WHERE user_id = ? GROUP BY variant ORDER BY games DESC`
  ).bind(user.id).all();
  const byLevel = await env.DB.prepare(
    `SELECT preset, COUNT(*) AS games, SUM(result = 'win') AS wins, SUM(result = 'draw') AS draws, SUM(result = 'loss') AS losses
     FROM games WHERE user_id = ? GROUP BY preset ORDER BY games DESC`
  ).bind(user.id).all();
  const { pro } = await planOf(env, user);
  return json({ byVariant: results, byLevel: byLevel.results, rating: await userRating(env, user.id), variantRatings: ratingsFor(pro, await variantRatings(env, user.id)), moves: movesFor(pro, await brilliantTotals(env, user.id)) });
}
async function leaderboard(env, everyone = false) {
  const { results } = await env.DB.prepare(
    `SELECT u.id, u.username, COUNT(g.id) AS games, COALESCE(SUM(g.result = 'win'), 0) AS wins,
            COALESCE(SUM(g.result = 'draw'), 0) AS draws, COALESCE(SUM(g.result = 'loss'), 0) AS losses, MAX(g.created_at) AS last_game
     FROM users u LEFT JOIN games g ON g.user_id = u.id AND (?1 OR ${NOT_PAST}) WHERE u.disabled = 0 AND (?1 OR u.role != 'admin')
     GROUP BY u.id ORDER BY (COALESCE(SUM(g.result = 'win'), 0) + 0.5 * COALESCE(SUM(g.result = 'draw'), 0)) DESC, games DESC`
  ).bind(everyone ? 1 : 0).all();
  const rated = await env.DB.prepare(RATED_SQL + " ORDER BY user_id, created_at, id").all();
  const byUser = /* @__PURE__ */ new Map();
  for (const g of rated.results) {
    if (!byUser.has(g.user_id)) byUser.set(g.user_id, []);
    byUser.get(g.user_id).push(g);
  }
  for (const p of results) {
    const r = byUser.has(p.id) ? ratingFrom(byUser.get(p.id)) : null;
    p.rating = r && r.games ? r.rating : null;
    p.rated_games = r ? r.games : 0;
    p.provisional = r ? r.provisional : true;
  }
  results.sort((a, b) => (b.rating != null) - (a.rating != null) || (b.rating || 0) - (a.rating || 0));
  return json({ players: results.slice(0, 200) });
}
var DB_HOSTS = ["lichess.org", "api.chess.com"];
async function dbMeta(env) {
  const row2 = await env.DB.prepare("SELECT COUNT(*) AS count, COALESCE(MAX(id), 0) AS maxId FROM db_games").first();
  const { results } = await env.DB.prepare(
    "SELECT source, source_ref, COUNT(*) AS n, MIN(year) AS y1, MAX(year) AS y2 FROM db_games GROUP BY source, source_ref ORDER BY source, source_ref"
  ).all();
  return json({ count: row2.count, maxId: row2.maxId, sources: results });
}
async function dbList(env, url) {
  const after = parseInt(url.searchParams.get("after") || "0", 10) || 0;
  const limit = Math.min(1e3, Math.max(1, parseInt(url.searchParams.get("limit") || "1000", 10) || 1e3));
  const { results } = await env.DB.prepare(
    `SELECT id, white AS w, black AS b, white_elo AS we, black_elo AS be, result AS r, year AS y, event AS ev, eco, opening AS op, source AS src, moves AS mv
     FROM db_games WHERE id > ? ORDER BY id LIMIT ?`
  ).bind(after, limit).all();
  return json({ games: results });
}
async function dbGet(env, id) {
  const g = await env.DB.prepare("SELECT * FROM db_games WHERE id = ?").bind(parseInt(id, 10)).first();
  return g ? json({ game: g }) : err("Game not found.", 404);
}
async function dbImport(request, env) {
  const b = await readJson(request);
  if (!Array.isArray(b.games) || b.games.length > 50) return err("Send up to 50 games at a time.");
  const t = now();
  const stmts = [];
  for (const g of b.games) {
    if (!g || typeof g.moves !== "string" || !g.moves.trim() || g.moves.length > 6e3) continue;
    const year = parseInt(g.year, 10);
    stmts.push(env.DB.prepare(
      `INSERT OR IGNORE INTO db_games (source, source_ref, white, black, white_elo, black_elo, result, date, year, event, site, eco, opening, moves, ply, dedupe, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      str(g.source, 20) || "pgn",
      str(g.source_ref, 120),
      str(g.white, 80),
      str(g.black, 80),
      parseInt(g.white_elo, 10) || null,
      parseInt(g.black_elo, 10) || null,
      ["1-0", "0-1", "1/2-1/2"].includes(g.result) ? g.result : "*",
      str(g.date, 12),
      year > 0 && year < 3e3 ? year : null,
      str(g.event, 120),
      str(g.site, 160),
      str(g.eco, 4),
      str(g.opening, 120),
      g.moves.trim(),
      g.moves.trim().split(" ").length,
      str(g.dedupe, 200),
      t
    ));
  }
  if (!stmts.length) return json({ ok: true, added: 0 });
  const res = await env.DB.batch(stmts);
  const added = res.reduce((n, r) => n + (r.meta && r.meta.changes || 0), 0);
  return json({ ok: true, added, skipped: stmts.length - added });
}
async function dbDelete(request, env) {
  const b = await readJson(request);
  if (!b.source) return err("Missing source.");
  const res = b.source_ref == null ? await env.DB.prepare("DELETE FROM db_games WHERE source = ? AND source_ref IS NULL").bind(String(b.source)).run() : await env.DB.prepare("DELETE FROM db_games WHERE source = ? AND source_ref = ?").bind(String(b.source), String(b.source_ref)).run();
  return json({ ok: true, deleted: res.meta.changes });
}
var REMINDER_CRON = "7,17,27,37,47,57 12 * * *";
var LICHESS_UA = { "user-agent": "CheckBlitz (checkblitz.com) top-event import" };
var BIG_EVENT = /world (chess )?championship|candidates|world cup|olympiad/i;
function importantTour(t) {
  if (!t || !t.name || /by lichess/i.test(t.name)) return false;
  return (t.tier || 0) >= 5 || BIG_EVENT.test(t.name);
}
function broadcastRows(pgnText, tourName) {
  const rows = [];
  for (const game of parsePgn(pgnText)) {
    const h = game.headers;
    const result = h.get("Result");
    if (!["1-0", "0-1", "1/2-1/2"].includes(result)) continue;
    if (h.get("FEN") || !["standard", "chess"].includes((h.get("Variant") || "standard").toLowerCase())) continue;
    const start = startingPosition(h);
    if (start.isErr) continue;
    const pos = start.value, sans = [];
    for (const node of game.moves.mainline()) {
      const m = parseSan(pos, node.san);
      if (!m) break;
      sans.push(makeSan(pos, m));
      pos.play(m);
    }
    if (sans.length < 2) continue;
    const date = (h.get("Date") || h.get("UTCDate") || "").replace(/\?/g, "").replace(/\.+$/, "");
    const white = h.get("White") || "", black = h.get("Black") || "", round = h.get("Round") || "";
    const year = parseInt(date.slice(0, 4), 10);
    rows.push({
      ref: tourName,
      white,
      black,
      we: parseInt(h.get("WhiteElo"), 10) || null,
      be: parseInt(h.get("BlackElo"), 10) || null,
      result,
      date,
      year: year > 0 ? year : null,
      event: (h.get("Event") || tourName) + (round ? ` \xB7 Round ${round}` : ""),
      site: h.get("GameURL") || h.get("Site") || null,
      eco: h.get("ECO") || null,
      opening: h.get("Opening") || null,
      moves: sans.join(" "),
      dedupe: [white, black, date, round, sans.slice(0, 40).join(" ")].join("|").slice(0, 200)
    });
  }
  return rows;
}
async function importTopEvents(env) {
  const tours = /* @__PURE__ */ new Map();
  for (const page2 of [1, 2]) {
    const r = await fetch(`https://lichess.org/api/broadcast/top?page=${page2}`, { headers: { ...LICHESS_UA, accept: "application/json" } });
    if (!r.ok) break;
    const d = await r.json();
    const list = [...page2 === 1 ? d.active || [] : [], ...d.past && d.past.currentPageResults || []];
    for (const b of list) if (importantTour(b.tour)) tours.set(b.tour.id, b.tour.name);
  }
  let added = 0;
  const done = [];
  for (const [id, name] of [...tours].slice(0, 20)) {
    const r = await fetch(`https://lichess.org/api/broadcast/${id}.pgn`, { headers: LICHESS_UA });
    if (!r.ok) continue;
    const rows = broadcastRows(await r.text(), name);
    const t = now();
    for (let i = 0; i < rows.length; i += 50) {
      const res = await env.DB.batch(rows.slice(i, i + 50).map((g) => env.DB.prepare(
        `INSERT OR IGNORE INTO db_games (source, source_ref, white, black, white_elo, black_elo, result, date, year, event, site, eco, opening, moves, ply, dedupe, created_at)
         VALUES ('broadcast', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        str(g.ref, 120),
        str(g.white, 80),
        str(g.black, 80),
        g.we,
        g.be,
        g.result,
        str(g.date, 12),
        g.year,
        str(g.event, 120),
        str(g.site, 160),
        str(g.eco, 4),
        str(g.opening, 120),
        g.moves,
        g.moves.split(" ").length,
        g.dedupe,
        t
      )));
      added += res.reduce((n, x) => n + (x.meta && x.meta.changes || 0), 0);
    }
    done.push({ event: name, finished: rows.length });
  }
  return { added, events: done };
}
async function dbProxy(env, url) {
  let target;
  try {
    target = new URL(url.searchParams.get("url") || "");
  } catch (e) {
    return err("Bad address.");
  }
  if (target.protocol !== "https:" || !DB_HOSTS.includes(target.hostname)) return err("Only Lichess and Chess.com addresses are allowed.");
  const accept = target.hostname === "lichess.org" ? "application/x-chess-pgn" : "application/json";
  const r = await fetch(target.toString(), { headers: { "user-agent": "CheckBlitz chess site (games database import)", accept } });
  return new Response(r.body, { status: r.status, headers: { "content-type": r.headers.get("content-type") || "text/plain", "cache-control": "no-store" } });
}
var TB_FEN_RE = /^[1-8pnbrqkPNBRQK\/]{15,72} [wb] - (-|[a-h][36]) \d+ \d+$/;
async function tablebase(env, url) {
  const fen = String(url.searchParams.get("fen") || "").trim().replace(/_/g, " ");
  if (!TB_FEN_RE.test(fen)) return err("Bad position (castling rights are not allowed in tablebase positions).");
  const pieces = fen.split(" ")[0].replace(/[^a-zA-Z]/g, "").length;
  if (pieces > 7) return err("The tablebase covers positions with at most 7 pieces (kings included).");
  const base = env.TB_UPSTREAM || "https://tablebase.lichess.ovh";
  const target = `${base}/standard?fen=${encodeURIComponent(fen)}`;
  const cache = caches.default;
  const key = new Request("https://tablebase.cache/standard?fen=" + encodeURIComponent(fen));
  let r = await cache.match(key);
  if (!r) {
    let up;
    try {
      up = await fetch(target, { headers: { accept: "application/json", "user-agent": "CheckBlitz chess site" } });
    } catch (e) {
      return err("The tablebase server could not be reached. Try again in a moment.", 502);
    }
    if (up.status === 429) return err("The tablebase is busy. Try again in a few seconds.", 503);
    if (up.status === 404) return err("This position is not in the tablebase.", 404);
    if (!up.ok) return err(`Tablebase error (${up.status}).`, 502);
    r = new Response(await up.text(), { headers: { "content-type": "application/json", "cache-control": "public, max-age=2592000" } });
    await cache.put(key, r.clone());
  }
  return new Response(r.body, { headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
var UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
async function lichessExplorer(env, url) {
  const db = url.searchParams.get("db") === "lichess" ? "lichess" : "masters";
  const play = (url.searchParams.get("play") || "").split(",").filter(Boolean);
  if (play.length > 80 || !play.every((m) => UCI_RE.test(m))) return err("Bad moves.");
  if (!env.LICHESS_TOKEN) return json({ needToken: true }, 503);
  const q = new URLSearchParams({ play: play.join(","), moves: "15" });
  if (db === "masters") q.set("topGames", "15");
  else {
    q.set("topGames", "4");
    q.set("recentGames", "4");
    q.set("variant", "standard");
  }
  const target = `https://explorer.lichess.org/${db}?${q}`;
  const cache = caches.default;
  const key = new Request(target);
  let r = await cache.match(key);
  if (!r) {
    const up = await fetch(target, { headers: { authorization: "Bearer " + env.LICHESS_TOKEN, accept: "application/json", "user-agent": "CheckBlitz chess site" } });
    if (up.status === 401 || up.status === 403) return json({ badToken: true }, 503);
    if (up.status === 429) return err("Lichess is busy right now (too many requests). Try again in a minute.", 503);
    if (!up.ok) return err(`Lichess explorer error (${up.status}).`, 502);
    r = new Response(await up.text(), { headers: { "content-type": "application/json", "cache-control": `public, max-age=${db === "masters" ? 86400 : 3600}` } });
    await cache.put(key, r.clone());
  }
  return new Response(r.body, { headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
async function lichessGamePgn(env, url) {
  const db = url.searchParams.get("db") === "lichess" ? "lichess" : "masters";
  const id = url.searchParams.get("id") || "";
  if (!/^[A-Za-z0-9]{8}$/.test(id)) return err("Bad game id.");
  const target = db === "masters" ? `https://explorer.lichess.org/masters/pgn/${id}` : `https://lichess.org/game/export/${id}?clocks=false&evals=false`;
  const headers = { accept: "application/x-chess-pgn", "user-agent": "CheckBlitz chess site" };
  if (env.LICHESS_TOKEN) headers.authorization = "Bearer " + env.LICHESS_TOKEN;
  const up = await fetch(target, { headers });
  if (!up.ok) return err(up.status === 404 ? "Game not found on Lichess." : `Lichess error (${up.status}).`, up.status === 404 ? 404 : 502);
  return new Response(await up.text(), { headers: { "content-type": "application/x-chess-pgn; charset=utf-8", "cache-control": "no-store" } });
}
async function puzzleStats(env, user) {
  let st = await env.DB.prepare("SELECT * FROM puzzle_stats WHERE user_id = ?").bind(user.id).first();
  if (!st) {
    await env.DB.prepare("INSERT OR IGNORE INTO puzzle_stats (user_id, updated_at) VALUES (?, ?)").bind(user.id, now()).run();
    st = await env.DB.prepare("SELECT * FROM puzzle_stats WHERE user_id = ?").bind(user.id).first();
  }
  return st;
}
async function puzzlesMe(env, user) {
  const st = await puzzleStats(env, user);
  const { results } = await env.DB.prepare("SELECT puzzle_id AS id, ok FROM puzzle_attempts WHERE user_id = ? ORDER BY id DESC LIMIT 400").bind(user.id).all();
  await ensureSurvival(env);
  const sv = await env.DB.prepare("SELECT best FROM puzzle_survival WHERE user_id = ?").bind(user.id).first();
  return json({ stats: { ...st, rating: Math.round(st.rating), survival_best: sv ? sv.best : 0 }, recent: results });
}
var puzzleBand = (r) => Math.min(2900, Math.max(400, Math.floor(r / 100) * 100));
async function findPuzzle(env, request, id, band) {
  const file = new URL(`/data/puzzles/r${String(band).padStart(4, "0")}.json`, request.url);
  const r = await env.ASSETS.fetch(new Request(file));
  if (!r.ok) return null;
  const list = await r.json();
  return list.find((p) => p[0] === id) || null;
}
async function puzzlesResult(request, env, user) {
  const b = await readJson(request);
  const id = String(b.id || "");
  if (!/^[A-Za-z0-9]{5,8}$/.test(id)) return err("Bad puzzle.");
  const pz = await findPuzzle(env, request, id, puzzleBand(parseInt(b.band, 10) || 0));
  if (!pz) return err("Unknown puzzle.");
  const ok = b.ok ? 1 : 0;
  const st = await puzzleStats(env, user);
  const seen = await env.DB.prepare("SELECT 1 FROM puzzle_attempts WHERE user_id = ? AND puzzle_id = ? LIMIT 1").bind(user.id, id).first();
  if (seen) {
    return json({ rated: false, rating: Math.round(st.rating), delta: 0 });
  }
  const q = await useQuota(env, user, "puzzle", id, false, usedAt(b.late));
  if (!q.ok) return limitErr("puzzle", q);
  const K = st.played < 20 ? 60 : st.played < 60 ? 32 : 20;
  const expected = 1 / (1 + Math.pow(10, (pz[3] - st.rating) / 400));
  const change = K * (ok - expected), rating = Math.max(100, Math.min(3500, st.rating + change));
  const row2 = await env.DB.prepare("INSERT INTO puzzle_attempts (user_id, puzzle_id, ok, rating_after, created_at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE NOT EXISTS (SELECT 1 FROM puzzle_attempts WHERE user_id = ?1 AND puzzle_id = ?2)").bind(user.id, id, ok, Math.round(rating), now()).run();
  if (!row2.meta.changes) return json({ rated: false, rating: Math.round(st.rating), delta: 0 });
  const { streak } = await env.DB.prepare(`UPDATE puzzle_stats SET rating = MAX(100, MIN(3500, rating + ?1)), played = played + 1, solved = solved + ?2, streak = (streak + 1) * ?2,
    best_streak = MAX(best_streak, (streak + 1) * ?2), updated_at = ?3 WHERE user_id = ?4 RETURNING streak`).bind(change, ok, now(), user.id).first();
  await markLate(env, "puzzle", row2.meta.last_row_id, endedAt(b.late));
  try {
    await ensureThemeStats(env);
    const themes = String(pz[4] || "").split(" ").filter((t) => /^[A-Za-z0-9]{2,30}$/.test(t)).slice(0, 12);
    if (themes.length) await env.DB.batch(themes.map((t) => env.DB.prepare(
      "INSERT INTO puzzle_theme_stats (user_id, theme, played, solved) VALUES (?, ?, 1, ?) ON CONFLICT(user_id, theme) DO UPDATE SET played = played + 1, solved = solved + excluded.solved"
    ).bind(user.id, t, ok)));
  } catch (e) {
  }
  return json({ rated: true, rating: Math.round(rating), delta: Math.round(rating) - Math.round(st.rating), streak });
}
var themeStatsReady = false;
async function ensureThemeStats(env) {
  if (themeStatsReady) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS puzzle_theme_stats (user_id INTEGER NOT NULL, theme TEXT NOT NULL, played INTEGER NOT NULL DEFAULT 0, solved INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, theme))").run();
  themeStatsReady = true;
}
async function puzzlesThemes(env, user) {
  await ensureThemeStats(env);
  const st = await puzzleStats(env, user);
  const { results } = await env.DB.prepare("SELECT theme, played, solved FROM puzzle_theme_stats WHERE user_id = ?").bind(user.id).all();
  const themes = {};
  for (const r of results) themes[r.theme] = { played: r.played, solved: r.solved };
  return json({ overall: { played: st.played, solved: st.solved }, themes });
}
var SPRINT_TOP = { rush3_best: 120, rush5_best: 200 };
var SURVIVAL_TOP = 200;
var possible = (v, top) => {
  const n = parseInt(v, 10) || 0;
  return n > 0 && n <= top ? n : 0;
};
async function puzzlesRush(request, env, user) {
  const b = await readJson(request);
  const col = String(b.mode) === "5" ? "rush5_best" : "rush3_best", score = possible(b.score, SPRINT_TOP[col]);
  await puzzleStats(env, user);
  await env.DB.prepare(`UPDATE puzzle_stats SET ${col} = MAX(${col}, ?), updated_at = ? WHERE user_id = ?`).bind(score, now(), user.id).run();
  const st = await env.DB.prepare("SELECT rush3_best, rush5_best FROM puzzle_stats WHERE user_id = ?").bind(user.id).first();
  return json({ best: st[col], stats: st });
}
var survivalReady = false;
async function ensureSurvival(env) {
  if (survivalReady) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS puzzle_survival (user_id INTEGER PRIMARY KEY, best INTEGER NOT NULL, updated_at INTEGER NOT NULL)").run();
  survivalReady = true;
}
async function puzzlesSurvival(request, env, user) {
  const b = await readJson(request);
  const score = possible(b.score, SURVIVAL_TOP);
  await ensureSurvival(env);
  await env.DB.prepare(`INSERT INTO puzzle_survival (user_id, best, updated_at) VALUES (?, ?, ?)
    ON CONFLICT (user_id) DO UPDATE SET best = excluded.best, updated_at = excluded.updated_at WHERE excluded.best > best`).bind(user.id, score, now()).run();
  return json(await env.DB.prepare("SELECT best FROM puzzle_survival WHERE user_id = ?").bind(user.id).first());
}
async function puzzlesLeaderboard(env) {
  await ensureSurvival(env);
  const { results } = await env.DB.prepare(
    `SELECT u.username, ROUND(p.rating) AS rating, p.played, p.solved, p.best_streak, p.rush3_best, p.rush5_best, COALESCE(s.best, 0) AS survival_best
     FROM puzzle_stats p JOIN users u ON u.id = p.user_id LEFT JOIN puzzle_survival s ON s.user_id = p.user_id WHERE u.role != 'admin' AND u.disabled = 0 AND (p.played > 0 OR p.rush3_best > 0 OR p.rush5_best > 0 OR s.best > 0)
     ORDER BY p.rating DESC LIMIT 100`
  ).all();
  return json({ players: results });
}
var MISTAKES_MAX = 600;
var mistakesTable = false;
async function ensureMistakes(env) {
  if (mistakesTable) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS mistakes (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, pos_key TEXT NOT NULL,
      data TEXT NOT NULL, box INTEGER NOT NULL DEFAULT 0, due_at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, solved INTEGER NOT NULL DEFAULT 0,
      repeats INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, UNIQUE (user_id, pos_key))`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_mistakes_due ON mistakes(user_id, due_at)")
  ]);
  mistakesTable = true;
}
var cardDay = (key) => validDay(key) ? key : indiaDay2(now());
var dueBefore = (today) => (dayNum(today) + 1) * DAY16;
async function cardsLeft(env, user, today) {
  const c = await env.DB.prepare(`SELECT COALESCE(SUM(box < ${LEARNED} AND due_at < ?), 0) AS due, COALESCE(SUM(json_extract(data, '$.day') = ?), 0) AS done FROM mistakes WHERE user_id = ?`).bind(dueBefore(today), today, user.id).first();
  return { due: c.due, today: Math.min(c.due, Math.max(0, CARDS_A_DAY - c.done)) };
}
async function dueCards(env, user, today, n) {
  if (n < 1) return [];
  const { results } = await env.DB.prepare(`SELECT id, data, box, tries, solved, repeats FROM mistakes WHERE user_id = ? AND due_at < ? AND box < ${LEARNED}
    ORDER BY tries > 0 DESC, CASE WHEN tries > 0 THEN due_at END, repeats DESC, created_at DESC, id LIMIT ?`).bind(user.id, dueBefore(today), n).all();
  return results.map(cardOf);
}
function cardOf(r) {
  const { alt, ...d } = JSON.parse(r.data);
  return { ...d, alts: d.alts || (alt ? [alt] : []), id: r.id, box: r.box, tries: r.tries, solved: r.solved, repeats: r.repeats };
}
var MUCI_RE = /^[a-h][1-8][a-h][1-8][qrbnk]?$/;
var FEN_RE = /^[1-8pnbrqkPNBRQK\/]{15,90} [wb] [-A-Ha-hKQkq]{1,6} (-|[a-h][36])( \d+ \d+)?$/;
function cleanMistake(m, game) {
  if (!m || typeof m !== "object") return null;
  const fen = String(m.fen || "").trim();
  if (!FEN_RE.test(fen)) return null;
  const moves = Array.isArray(m.moves) ? m.moves.map(String) : [];
  if (moves.length < 1 || moves.length > 12 || !moves.every((u) => MUCI_RE.test(u))) return null;
  const setup2 = m.setup == null ? null : String(m.setup);
  if (setup2 !== null && !MUCI_RE.test(setup2)) return null;
  const alt = m.alt == null ? null : String(m.alt);
  if (alt !== null && !MUCI_RE.test(alt)) return null;
  const alts = (Array.isArray(m.alts) ? m.alts : []).slice(0, 3).map(String);
  if (!alts.every((u) => MUCI_RE.test(u))) return null;
  const posKey = String(m.posKey || "").trim();
  if (!FEN_RE.test(posKey + " 0 1") && !FEN_RE.test(posKey)) return null;
  const txt = (v, n) => v == null ? null : String(v).slice(0, n);
  const data = {
    fen,
    setup: setup2,
    moves,
    alts: alt ? [alt, ...alts] : alts,
    played: txt(m.played, 6),
    playedSan: txt(m.playedSan, 12),
    bestSan: txt(m.bestSan, 12),
    cls: m.cls === "blunder" ? "blunder" : "mistake",
    loss: Math.max(0, Math.min(100, Math.round(+m.loss || 0))),
    moveNo: Math.max(1, Math.min(999, parseInt(m.moveNo, 10) || 1)),
    color: m.color === "black" ? "black" : "white",
    label: txt(m.label, 120),
    game,
    date: Math.max(0, parseInt(m.date, 10) || now()),
    variant: txt(m.variant, 24)
  };
  return { posKey: posKey.split(" ").slice(0, 4).join(" "), data: JSON.stringify(data) };
}
async function mistakesSave(request, env, user) {
  await ensureMistakes(env);
  const b = await readJson(request);
  const game = typeof b.game === "string" ? b.game.slice(0, 24) : void 0;
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 40).map((m) => cleanMistake(m, game)).filter(Boolean);
  if (!items.length) return json({ added: 0, repeated: 0, total: await mistakesCount(env, user) });
  const total0 = await mistakesCount(env, user), due = dueBefore(cardDay(b.today));
  let added = 0, repeated = 0;
  for (const it of items) {
    const ex = await env.DB.prepare("SELECT id, data FROM mistakes WHERE user_id = ? AND pos_key = ?").bind(user.id, it.posKey).first();
    const old = ex && JSON.parse(ex.data), games2 = old ? (old.games || [old.game]).filter(Boolean) : [];
    if (ex && game && games2.includes(game)) continue;
    if (ex) {
      await env.DB.prepare("UPDATE mistakes SET data = ?, box = 0, due_at = ?, repeats = repeats + 1 WHERE id = ?").bind(JSON.stringify({ ...JSON.parse(it.data), games: [...games2, game].filter(Boolean).slice(-20) }), due, ex.id).run();
      repeated++;
    } else if (total0 + added < MISTAKES_MAX) {
      await env.DB.prepare("INSERT INTO mistakes (user_id, pos_key, data, box, due_at, created_at) VALUES (?, ?, ?, 0, ?, ?)").bind(user.id, it.posKey, it.data, due, now()).run();
      added++;
    }
  }
  return json({ added, repeated, total: total0 + added });
}
async function mistakesCount(env, user) {
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM mistakes WHERE user_id = ?").bind(user.id).first();
  return r ? r.n : 0;
}
async function mistakesList(env, user, q) {
  if (!(await planOf(env, user)).pro) return json({ error: "Your mistakes as puzzles is a Pro feature.", pro_only: true }, 402);
  await ensureMistakes(env);
  const today = cardDay(q.get("today")), left = await cardsLeft(env, user, today);
  const c = await env.DB.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(box >= ${LEARNED}), 0) AS learned, MIN(CASE WHEN box < ${LEARNED} AND due_at >= ? THEN due_at END) AS next
    FROM mistakes WHERE user_id = ?`).bind(dueBefore(today), user.id).first();
  return json({
    items: await dueCards(env, user, today, q.get("more") ? CARDS_A_DAY : left.today),
    counts: { total: c.total, learned: c.learned, ...left, nextDays: c.next ? Math.floor(c.next / DAY16) - dayNum(today) : null }
  });
}
async function mistakesResult(request, env, user, id) {
  await ensureMistakes(env);
  const b = await readJson(request), today = cardDay(b.today);
  const row2 = await env.DB.prepare("SELECT box, due_at, json_extract(data, '$.day') AS day FROM mistakes WHERE id = ? AND user_id = ?").bind(id, user.id).first();
  if (!row2) return err("Not found.", 404);
  if (row2.day === today) return json({ box: row2.box, learned: row2.box >= LEARNED, days: Math.max(1, Math.floor(row2.due_at / DAY16) - dayNum(today)) });
  const { box, days } = answered(row2.box, !!b.ok);
  await env.DB.prepare("UPDATE mistakes SET box = ?, due_at = ?, tries = tries + 1, solved = solved + ?, data = json_set(data, '$.day', ?) WHERE id = ?").bind(box, (dayNum(today) + days) * DAY16, b.ok ? 1 : 0, today, id).run();
  return json({ box, learned: box >= LEARNED, days });
}
async function mistakesDelete(env, user, id) {
  await ensureMistakes(env);
  await env.DB.prepare("DELETE FROM mistakes WHERE id = ? AND user_id = ?").bind(id, user.id).run();
  return json({ ok: true });
}
var TRAINING_KEEP = 60;
var TRAINING_KINDS = ["mistake", "again", "lesson", "puzzle", "opening"];
var TRAINING_PARTS = ["review", "tactic", "finish"];
var TRAINING_REST = 3 * DAY16;
var trainingTable = false;
async function ensureTraining(env) {
  if (trainingTable) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS training (user_id INTEGER NOT NULL, day TEXT NOT NULL, plan TEXT NOT NULL, results TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, day))").run();
  trainingTable = true;
}
async function trainingData(env, user, today) {
  if (!validDay(today)) return { error: "Bad day." };
  await Promise.all([ensureTraining(env), ensureMistakes(env), ensureThemeStats(env), ensureReviewed(env)]);
  const { pro } = await planOf(env, user);
  const row2 = await env.DB.prepare("SELECT plan, results FROM training WHERE user_id = ? AND day = ?").bind(user.id, today).first();
  if (row2) {
    const plan = JSON.parse(row2.plan), ids = plan.items.filter((x) => x.kind === "mistake").map((x) => Number(x.id));
    return { pro, plan, results: JSON.parse(row2.results), waiting: pro ? 0 : ids.length, mistakes: pro && ids.length ? (await env.DB.prepare(`SELECT * FROM mistakes WHERE user_id = ? AND id IN (${ids.map(() => "?").join(",")})`).bind(user.id, ...ids).all()).results.map(cardOf) : [] };
  }
  const t = now();
  const [st, themes, wrong, before, saved, reviewed] = await Promise.all([
    puzzleStats(env, user),
    env.DB.prepare("SELECT theme, played, solved FROM puzzle_theme_stats WHERE user_id = ?").bind(user.id).all(),
    env.DB.prepare("SELECT puzzle_id AS id, rating_after AS near FROM puzzle_attempts WHERE user_id = ? AND ok = 0 AND created_at < ? ORDER BY id DESC LIMIT 60").bind(user.id, t - DAY16 / 2).all(),
    env.DB.prepare("SELECT plan, results, t FROM training WHERE user_id = ? ORDER BY day DESC LIMIT ?").bind(user.id, TRAINING_KEEP).all(),
    cardsLeft(env, user, today),
    env.DB.prepare("SELECT 1 FROM reviewed_games WHERE user_id = ? LIMIT 1").bind(user.id).first()
  ]);
  const rest = /* @__PURE__ */ new Set();
  for (const r of before.results) {
    const res = JSON.parse(r.results);
    JSON.parse(r.plan).items.forEach((x, i) => {
      if (x.kind === "again" && (res[i] === 1 || t - r.t < TRAINING_REST)) rest.add(x.id);
    });
  }
  const overall = st.played ? Math.round(100 * st.solved / st.played) : null;
  return {
    pro,
    plan: null,
    rating: Math.round(st.rating),
    played: st.played,
    overall,
    mistakes: pro ? await dueCards(env, user, today, saved.today) : [],
    waiting: saved.due,
    reviewed: !!reviewed,
    missed: wrong.results.filter((x) => !rest.has(x.id)).slice(0, 8),
    weakest: tacticScores(Object.fromEntries(themes.results.map((r) => [r.theme, r])), overall).weakest
  };
}
function cleanTraining(b) {
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 12).map((x) => {
    if (!x || !TRAINING_KINDS.includes(x.kind) || !TRAINING_PARTS.includes(x.part)) return null;
    const id = String(x.id || ""), n = parseInt(x.n, 10) || 0;
    if (x.kind === "lesson" ? !LESSON_IDS.has(id) : !(x.kind === "opening" ? /^(white|black):[\w\/ -]{15,100}$/ : x.kind === "mistake" ? /^\d{1,12}$/ : /^[A-Za-z0-9]{5,8}$/).test(id)) return null;
    return { kind: x.kind, part: x.part, id, n: Math.max(0, Math.min(2900, n)) };
  });
  if (!items.length || items.includes(null)) return null;
  const T2 = b.tactic || {}, pct = (v) => v == null ? null : Math.max(0, Math.min(100, Math.round(+v || 0)));
  return { items, tactic: { theme: String(T2.theme || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 30), pct: pct(T2.pct), overall: pct(T2.overall) } };
}
async function trainingStart(request, env, user) {
  const b = await readJson(request), plan = cleanTraining(b);
  if (!plan || !validDay(b.today)) return err("Bad practice.");
  await ensureTraining(env);
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO training (user_id, day, plan, results, t) VALUES (?, ?, ?, ?, ?)").bind(user.id, b.today, JSON.stringify(plan), "{}", now()),
    env.DB.prepare("DELETE FROM training WHERE user_id = ? AND t < ?").bind(user.id, now() - TRAINING_KEEP * DAY16)
  ]);
  return json(await trainingData(env, user, b.today));
}
async function trainingStep(request, env, user) {
  const b = await readJson(request), i = Number(b.i);
  if (!validDay(b.today, 7) || !Number.isInteger(i) || i < 0 || i > 11 || ![0, 1, 2].includes(b.r)) return err("Bad step.");
  await ensureTraining(env);
  await env.DB.prepare("UPDATE training SET results = json_insert(results, ?, ?) WHERE user_id = ? AND day = ?").bind(`$."${i}"`, b.r, user.id, b.today).run();
  return json({ ok: true });
}
var reviewedTable = false;
async function ensureReviewed(env) {
  if (reviewedTable) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS reviewed_games (user_id INTEGER NOT NULL, game_id INTEGER NOT NULL, reviewed_at INTEGER NOT NULL, PRIMARY KEY (user_id, game_id))"),
    // How many brilliant and great moves the player made in each reviewed game (one row per game, so re-reviewing never double-counts).
    env.DB.prepare("CREATE TABLE IF NOT EXISTS review_counts (user_id INTEGER NOT NULL, game_id INTEGER NOT NULL, brilliant INTEGER NOT NULL, great INTEGER NOT NULL, PRIMARY KEY (user_id, game_id))")
  ]);
  const { results: cols } = await env.DB.prepare("PRAGMA table_info(review_counts)").all();
  if (!cols.some((c) => c.name === "counts")) {
    try {
      await env.DB.prepare("ALTER TABLE review_counts ADD COLUMN counts TEXT").run();
    } catch (e) {
    }
  }
  reviewedTable = true;
}
var MOVE_CLASSES = ["brilliant", "great", "speculative", "best", "excellent", "good", "book", "forced", "inaccuracy", "mistake", "miss", "blunder"];
async function brilliantTotals(env, userId) {
  await ensureReviewed(env);
  const r = await env.DB.prepare("SELECT COALESCE(SUM(brilliant), 0) AS brilliant, COALESCE(SUM(great), 0) AS great, COUNT(*) AS games FROM review_counts WHERE user_id = ?").bind(userId).first();
  const { results } = await env.DB.prepare("SELECT counts FROM review_counts WHERE user_id = ? AND counts IS NOT NULL").bind(userId).all();
  const all = Object.fromEntries(MOVE_CLASSES.map((c) => [c, 0]));
  for (const row2 of results) {
    let c = {};
    try {
      c = JSON.parse(row2.counts) || {};
    } catch (e) {
    }
    for (const k of MOVE_CLASSES) all[k] += c[k] | 0;
  }
  return { brilliant: r.brilliant, great: r.great, reviewed: r.games, counts: all, counted: results.length };
}
async function reviewedList(env, user) {
  await ensureReviewed(env);
  const { results } = await env.DB.prepare("SELECT game_id FROM reviewed_games WHERE user_id = ?").bind(user.id).all();
  const { results: full } = await env.DB.prepare("SELECT game_id FROM review_counts WHERE user_id = ? AND counts IS NOT NULL").bind(user.id).all();
  return json({ ids: results.map((r) => r.game_id), full: full.map((r) => r.game_id) });
}
async function brilliantGames(env, user, kind) {
  if (!(await planOf(env, user)).pro) return err("This list is part of Pro.", 403);
  const n = kind === "speculative" ? "CASE WHEN json_valid(rc.counts) THEN COALESCE(json_extract(rc.counts, '$.speculative'), 0) ELSE 0 END" : "rc.brilliant";
  await ensureReviewed(env);
  await ensureExtraTables(env);
  const { results } = await env.DB.prepare(
    `SELECT g.id, g.variant, g.preset, g.result, g.opening, g.created_at, g.extra, n.name, ${n} AS n
     FROM review_counts rc JOIN games g ON g.id = rc.game_id AND g.user_id = rc.user_id LEFT JOIN game_names n ON n.game_id = g.id
     WHERE rc.user_id = ? AND ${n} > 0 ORDER BY g.created_at DESC, g.id DESC`
  ).bind(user.id).all();
  return json({ games: results.map(({ extra, ...g }) => ({ ...g, opponent: opponentOf(extra) })) });
}
async function lostGames(env, user) {
  const { results } = await env.DB.prepare(
    `SELECT id, start_fen, moves, player_color, termination, opening FROM games
     WHERE user_id = ? AND result = 'loss' AND variant IN ('standard', 'chess960') AND COALESCE(extra, '') NOT LIKE '%"bf":%'
     ORDER BY created_at DESC, id DESC LIMIT ?`
  ).bind(user.id, LOOK_AT).all();
  return json({ games: results.map((g) => ({ ...g, moves: g.moves ? g.moves.split(" ") : [] })) });
}
async function reviewedMark(request, env, user) {
  await ensureReviewed(env);
  const b = await readJson(request);
  const id = parseInt(b.id, 10);
  if (!(id > 0)) return err("Bad game.");
  const g = await env.DB.prepare(`SELECT g.ply_count, g.variant, g.start_fen, g.player_color, rc.brilliant AS had
    FROM games g LEFT JOIN review_counts rc ON rc.game_id = g.id AND rc.user_id = g.user_id WHERE g.id = ? AND g.user_id = ?`).bind(id, user.id).first();
  if (!g) return err("Not your game.", 404);
  const cap = Math.ceil((g.ply_count || 0) / 2);
  const counted = usualStart(g.variant, g.start_fen, g.player_color);
  const br = counted ? Math.max(0, Math.min(cap, parseInt(b.brilliant, 10) || 0)) : g.had || 0, gr = Math.max(0, Math.min(cap, parseInt(b.great, 10) || 0));
  let counts2 = null;
  if (b.counts && typeof b.counts === "object") {
    const c = {};
    let total = 0;
    for (const k of MOVE_CLASSES) {
      c[k] = Math.max(0, Math.min(cap, parseInt(b.counts[k], 10) || 0));
      total += c[k];
    }
    if (!counted) c.brilliant = br;
    if (total <= cap) counts2 = JSON.stringify(c);
  }
  await env.DB.batch([
    env.DB.prepare("INSERT OR REPLACE INTO reviewed_games (user_id, game_id, reviewed_at) VALUES (?, ?, ?)").bind(user.id, id, now()),
    env.DB.prepare("INSERT OR REPLACE INTO review_counts (user_id, game_id, brilliant, great, counts) VALUES (?, ?, ?, ?, ?)").bind(user.id, id, br, gr, counts2)
  ]);
  return json({ ok: true, counted, totals: movesFor((await planOf(env, user)).pro, await brilliantTotals(env, user.id)) });
}
var storyTable = false;
async function ensureStory(env) {
  if (storyTable) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS story (user_id INTEGER PRIMARY KEY, won INTEGER NOT NULL, updated_at INTEGER NOT NULL)").run();
  storyTable = true;
}
async function storyWon(env, user, before = 0) {
  await ensureStory(env);
  const [row2, wins] = await Promise.all([
    env.DB.prepare("SELECT won FROM story WHERE user_id = ?").bind(user.id).first(),
    env.DB.prepare(`SELECT DISTINCT json_extract(extra, '$.story') AS i, preset FROM games WHERE user_id = ? AND result = 'win' AND variant = 'standard' AND json_valid(extra) AND json_extract(extra, '$.story') IS NOT NULL`).bind(user.id).all()
  ]);
  const have = row2 ? row2.won : 0, won = islandsWon(wins.results.map((g) => ({ i: g.i, elo: +String(g.preset).slice(1) })), Math.max(have, before));
  if (won > have) await env.DB.prepare("INSERT INTO story (user_id, won, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET won = MAX(won, excluded.won), updated_at = excluded.updated_at").bind(user.id, won, now()).run();
  return json({ won });
}
async function storyAdopt(request, env, user) {
  const { won } = await readJson(request);
  return Number.isInteger(won) && won >= 0 && won <= STORY.length ? storyWon(env, user, won) : err("Bad progress.");
}
var guessTable = false;
async function ensureGuess(env) {
  if (guessTable) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS guess_games (user_id INTEGER NOT NULL, game TEXT NOT NULL, points INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, game))").run();
  guessTable = true;
}
async function guessData(env, user) {
  await ensureGuess(env);
  const { results } = await env.DB.prepare("SELECT game, points FROM guess_games WHERE user_id = ?").bind(user.id).all();
  return json({ best: Object.fromEntries(results.map((r) => [r.game, r.points])) });
}
async function guessSave(request, env, user) {
  const list = Object.entries(cleanBest((await readJson(request)).best));
  if (!list.length) return err("Bad result.");
  await ensureGuess(env);
  await env.DB.batch(list.map(([game, points]) => env.DB.prepare("INSERT INTO guess_games (user_id, game, points, t) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, game) DO UPDATE SET points = MAX(points, excluded.points), t = excluded.t").bind(user.id, game, points, now())));
  return guessData(env, user);
}
var schoolTable = false;
async function ensureSchool(env) {
  if (schoolTable) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS school (user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, ver INTEGER NOT NULL, updated_at INTEGER NOT NULL)").run();
  schoolTable = true;
}
var SCHOOL_BOTS = COURSE.map((k) => k.bot);
async function schoolData(env, user) {
  await Promise.all([ensureSchool(env), ensureFeatureTables(env)]);
  const [{ pro }, row2, done, wins] = await Promise.all([
    planOf(env, user),
    env.DB.prepare("SELECT data FROM school WHERE user_id = ?").bind(user.id).first(),
    env.DB.prepare("SELECT lesson_id AS id FROM lesson_done WHERE user_id = ?").bind(user.id).all(),
    // A clean enough win: the bot itself at its own strength, from the normal start, without hints. Take-backs are fine.
    env.DB.prepare(`SELECT DISTINCT json_extract(extra, '$.bot') AS bot FROM games WHERE user_id = ? AND result = 'win' AND variant = 'standard' AND json_valid(extra)
      AND (${SCHOOL_BOTS.map((b) => `(json_extract(extra, '$.bot') = '${b}' AND preset = 'e${BOTS[b].elo}')`).join(" OR ")})
      AND COALESCE(json_extract(extra, '$.hints'), 0) = 0 AND COALESCE(json_extract(extra, '$.odds'), 'none') = 'none' AND COALESCE(json_extract(extra, '$.fix'), 0) = 0`).bind(user.id).all()
  ]);
  return { pro, state: row2 ? JSON.parse(row2.data) : null, lessons: done.results.map((r) => r.id).filter(placeOfLesson), bots: SCHOOL_BOTS.map((b) => wins.results.some((w) => w.bot === b)) };
}
async function schoolStep(request, env, user) {
  const b = await readJson(request), ev = b.ev && typeof b.ev === "object" ? b.ev : {};
  if (!validDay(b.today)) return err("Bad day.");
  await Promise.all([ensureSchool(env), ensureFeatureTables(env)]);
  const { pro } = await planOf(env, user), who = { guest: false, pro };
  const finished = (ids) => ids.length ? env.DB.batch(ids.map((id) => env.DB.prepare("INSERT OR IGNORE INTO lesson_done (user_id, lesson_id, created_at) VALUES (?, ?, ?)").bind(user.id, id, now()))) : null;
  const mayRead = (id) => {
    const p = placeOfLesson(id);
    return p && !topicLock(who, ...p);
  };
  if (ev.kind === "start" || ev.kind === "adopt") {
    const lvl = Number.isInteger(ev.lvl) && ev.lvl >= 100 && ev.lvl <= 3e3 ? ev.lvl : null, S = ev.kind === "start" ? newState(landFor(lvl), lvl) : cleanState(ev.state);
    if (!S) return err("Bad progress.");
    let made = await env.DB.prepare("INSERT OR IGNORE INTO school (user_id, data, ver, updated_at) VALUES (?, ?, 1, ?)").bind(user.id, JSON.stringify(S), now()).run();
    for (let i = 0; i < 4 && ev.kind === "adopt" && !made.meta.changes; i++) {
      const row2 = await env.DB.prepare("SELECT data, ver FROM school WHERE user_id = ?").bind(user.id).first(), J = JSON.parse(row2.data);
      if (Object.keys(J.hw || {}).length || Object.keys(J.test || {}).length) break;
      if (!Object.keys(S.hw).length && !Object.keys(S.days).length && !S.warm && S.open <= J.open) break;
      const days = { ...S.days };
      for (const [d, m] of Object.entries(J.days || {})) days[d] = days[d] ? [days[d][0] + m[0], days[d][1] + m[1]] : m;
      const more = J.open > S.open || J.open === S.open && S.lvl == null, warm = J.warm && !(S.warm && S.warm.day > J.warm.day) ? J.warm : S.warm, T2 = { ...J, ...more ? {} : { open: S.open, cur: S.cur, placed: S.placed, lvl: S.lvl }, hw: S.hw, miss: [.../* @__PURE__ */ new Set([...J.miss || [], ...S.miss])], days, warm };
      made = await env.DB.prepare("UPDATE school SET data = ?, ver = ver + 1, updated_at = ? WHERE user_id = ? AND ver = ?").bind(JSON.stringify(T2), now(), user.id, row2.ver).run();
    }
    if (ev.kind === "adopt") await finished((Array.isArray(ev.lessons) ? ev.lessons : []).filter((id) => typeof id === "string" && mayRead(id)).slice(0, 60));
    return json(await schoolData(env, user));
  }
  for (let i = 0; i < 4; i++) {
    const row2 = await env.DB.prepare("SELECT data, ver FROM school WHERE user_id = ?").bind(user.id).first();
    if (!row2) return err("Start your training first.");
    const S = JSON.parse(row2.data);
    if (ev.kind === "lesson") {
      const p = placeOfLesson(ev.id);
      if (!p || p[0] > S.open || !mayRead(ev.id)) return err("That lesson is not open.");
      await finished([ev.id]);
    } else {
      const no2 = applyEvent(S, ev, who, b.today);
      if (no2) return err(no2);
    }
    const saved = await env.DB.prepare("UPDATE school SET data = ?, ver = ver + 1, updated_at = ? WHERE user_id = ? AND ver = ?").bind(JSON.stringify(S), now(), user.id, row2.ver).run();
    if (saved.meta.changes) return json({ ok: true });
  }
  return err("Please try again.", 503);
}
var trapsTable = false;
async function ensureTraps(env) {
  if (trapsTable) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS traps_done (user_id INTEGER NOT NULL, trap TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, trap))").run();
  trapsTable = true;
}
async function trapsData(env, user) {
  await ensureTraps(env);
  const [{ pro }, { results }] = await Promise.all([planOf(env, user), env.DB.prepare("SELECT trap FROM traps_done WHERE user_id = ?").bind(user.id).all()]);
  return { pro, done: results.map((r) => r.trap).filter(trapById) };
}
async function trapsDone(request, env, user) {
  const { ids } = await readJson(request), { pro } = await planOf(env, user);
  const list = (Array.isArray(ids) ? ids.slice(0, 50) : []).map(trapById).filter((t) => t && trapOpen(t, pro));
  if (!list.length) return err("That trap is not open.");
  await ensureTraps(env);
  await env.DB.batch(list.map((t) => env.DB.prepare("INSERT OR IGNORE INTO traps_done (user_id, trap, t) VALUES (?, ?, ?)").bind(user.id, t.id, now())));
  return json(await trapsData(env, user));
}
var openingStudyTable = false;
async function ensureOpeningStudy(env) {
  if (openingStudyTable) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS opening_study (user_id INTEGER NOT NULL, part TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, part))").run();
  openingStudyTable = true;
}
async function openingStudyData(env, user) {
  await ensureOpeningStudy(env);
  const [{ pro }, { results }] = await Promise.all([planOf(env, user), env.DB.prepare("SELECT part FROM opening_study WHERE user_id = ?").bind(user.id).all()]);
  return { pro, done: results.map((r) => r.part).filter(studyOfPart) };
}
async function openingStudyDone(request, env, user) {
  const { parts: parts2 } = await readJson(request), { pro } = await planOf(env, user);
  const list = (Array.isArray(parts2) ? parts2.slice(0, 100) : []).filter((p) => {
    const s = studyOfPart(p);
    return s && studyOpen(s, pro);
  });
  if (!list.length) return err("That opening is not open.");
  await ensureOpeningStudy(env);
  await env.DB.batch(list.map((p) => env.DB.prepare("INSERT OR IGNORE INTO opening_study (user_id, part, t) VALUES (?, ?, ?)").bind(user.id, p, now())));
  return json(await openingStudyData(env, user));
}
var matesTable = false;
async function ensureMates(env) {
  if (matesTable) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS mates_done (user_id INTEGER NOT NULL, mate TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, mate))").run();
  matesTable = true;
}
async function matesData(env, user) {
  await ensureMates(env);
  const [{ pro }, { results }] = await Promise.all([planOf(env, user), env.DB.prepare("SELECT mate FROM mates_done WHERE user_id = ?").bind(user.id).all()]);
  return { pro, done: results.map((r) => r.mate).filter(mateById) };
}
async function matesDone(request, env, user) {
  const { ids } = await readJson(request), { pro } = await planOf(env, user);
  const list = (Array.isArray(ids) ? ids.slice(0, 50) : []).filter((id) => mateById(id) && mateOpen(mateById(id), pro));
  if (!list.length) return err("That pattern is not open.");
  await ensureMates(env);
  await env.DB.batch(list.map((id) => env.DB.prepare("INSERT OR IGNORE INTO mates_done (user_id, mate, t) VALUES (?, ?, ?)").bind(user.id, id, now())));
  return json(await matesData(env, user));
}
var wonTables = /* @__PURE__ */ new Set();
async function wonGame(request, env, user) {
  const q = new URL(request.url).searchParams, day = q.get("day"), save = q.has("save"), table = save ? "saved_draws" : "won_games", week = Array.from({ length: 9 }, (_, i) => addDays((/* @__PURE__ */ new Date()).toISOString().slice(0, 10), i - 7));
  if (!hasBegun(day) || !week.includes(day)) return err("Bad date.");
  if (!wonTables.has(table)) {
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS ${table} (day TEXT NOT NULL, user_id INTEGER NOT NULL, tries INTEGER NOT NULL, won INTEGER NOT NULL, moves INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (day, user_id))`).run();
    wonTables.add(table);
  }
  if (request.method === "POST") {
    const b = await readJson(request), tries = Math.min(999, Math.floor(b.tries)), line = Array.isArray(b.line) && b.line.length <= 600 && b.line.every((m) => typeof m === "string") ? b.line : [];
    if (!(tries >= 1)) return err("Bad tries.");
    const moves = b.won >= 1 && line.length ? (save ? savedIn : wonIn)(day, line) : 0, won = moves ? Math.min(tries, Math.floor(b.won)) : 0;
    await env.DB.prepare(`INSERT INTO ${table} (day, user_id, tries, won, moves, t) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (day, user_id) DO UPDATE SET tries = MAX(tries, ?3),
      won = CASE WHEN won = 0 THEN ?4 WHEN ?4 = 0 THEN won ELSE MIN(won, ?4) END, moves = CASE WHEN moves = 0 THEN ?5 WHEN ?5 = 0 THEN moves ELSE MIN(moves, ?5) END`).bind(day, user.id, tries, won, moves, now()).run();
  }
  const [mine, all] = await env.DB.batch([
    env.DB.prepare(`SELECT day, tries, won, moves FROM ${table} WHERE day IN (${week.map(() => "?").join(", ")}) AND user_id = ?`).bind(...week, user.id),
    env.DB.prepare(`SELECT COUNT(*) AS players, COALESCE(SUM(won > 0), 0) AS won, COALESCE(SUM(won = 1), 0) AS first FROM ${table} WHERE day = ?`).bind(day)
  ]);
  return json({ day, days: mine.results, crowd: all.results[0] });
}
var ladderTable = false;
async function endgameLadder(request, env, user) {
  if (!ladderTable) {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS endgame_ladder (user_id INTEGER NOT NULL, step TEXT NOT NULL, tries INTEGER NOT NULL, won INTEGER NOT NULL, moves INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, step))").run();
    ladderTable = true;
  }
  if (request.method === "POST") {
    const b = await readJson(request), tries = Math.min(999, Math.floor(b.tries)), line = Array.isArray(b.line) && b.line.length <= 600 && b.line.every((m) => typeof m === "string") ? b.line : [];
    if (!stepById(b.step)) return err("Bad step.");
    if (!(tries >= 1)) return err("Bad tries.");
    const moves = b.won >= 1 && line.length ? climbed(b.step, line) : 0, won = moves ? Math.min(tries, Math.floor(b.won)) : 0;
    await env.DB.prepare(`INSERT INTO endgame_ladder (user_id, step, tries, won, moves, t) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (user_id, step) DO UPDATE SET tries = MAX(tries, ?3),
      won = CASE WHEN won = 0 THEN ?4 WHEN ?4 = 0 THEN won ELSE MIN(won, ?4) END, moves = CASE WHEN moves = 0 THEN ?5 WHEN ?5 = 0 THEN moves ELSE MIN(moves, ?5) END, t = CASE WHEN won = 0 THEN ?6 ELSE t END`).bind(user.id, b.step, tries, won, moves, now()).run();
  }
  const { results } = await env.DB.prepare("SELECT step, tries, won, moves FROM endgame_ladder WHERE user_id = ?").bind(user.id).all();
  return json({ steps: results.filter((r) => stepById(r.step)) });
}
var blindfoldTable = false;
async function ensureBlindfold(env) {
  if (blindfoldTable) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS blindfold_stats (user_id INTEGER NOT NULL, level INTEGER NOT NULL, wins INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, level))").run();
  blindfoldTable = true;
}
async function blindfoldGet(env, user) {
  await ensureBlindfold(env);
  const { results } = await env.DB.prepare("SELECT level, wins, draws, losses FROM blindfold_stats WHERE user_id = ?").bind(user.id).all();
  return json({ levels: Object.fromEntries(results.map((r) => [r.level, { wins: r.wins, draws: r.draws, losses: r.losses }])) });
}
async function blindfoldResult(request, env, user) {
  const b = await readJson(request);
  const level = parseInt(b.level, 10);
  if (!(level >= 1 && level <= 5) || !["win", "draw", "loss"].includes(b.result)) return err("Bad result.");
  await addBlindfold(env, user, level, b.result);
  return json({ ok: true });
}
async function addBlindfold(env, user, level, result) {
  await ensureBlindfold(env);
  const col = { win: "wins", draw: "draws", loss: "losses" }[result];
  await env.DB.prepare(`INSERT INTO blindfold_stats (user_id, level, ${col}, updated_at) VALUES (?, ?, 1, ?)
    ON CONFLICT(user_id, level) DO UPDATE SET ${col} = ${col} + 1, updated_at = excluded.updated_at`).bind(user.id, level, now()).run();
}
async function handleApi(request, env, path, ctx) {
  const method = request.method;
  if (path === "/api/pro/webhook" && method === "POST") return proWebhook(request, env);
  if (method !== "GET" && !sameOrigin(request)) return err("Bad origin.", 403);
  if (path === "/api/signup" && method === "POST") return signup(request, env);
  if (path === "/api/login" && method === "POST") return login(request, env);
  if (path === "/api/google" && method === "GET") return googleInfo(request, env);
  {
    const go = path.match(/^\/api\/google\/(login|signup|connect|disconnect|password)$/);
    if (go && method === "POST") return googleAction(request, env, go[1]);
  }
  if (path === "/api/logout" && method === "POST") return logout(request, env);
  if (path === "/api/recover" && method === "POST") return recover(request, env);
  if (path === "/api/passkey" || path.startsWith("/api/passkey/")) return passkeyApi(request, env, path);
  if (path === "/api/beta" || path.startsWith("/api/beta/")) return BETA().api(request, env, path);
  if (path.startsWith("/api/reset-email")) return resetApi(request, env, path, () => currentUser(request, env), (work) => ctx.waitUntil(work));
  const sg = path.match(/^\/api\/shared\/([A-Za-z0-9_-]+)$/);
  if (sg && method === "GET") return sharedGame(env, sg[1]);
  const sr = path.match(/^\/api\/shared\/([A-Za-z0-9_-]{8,20})\/report$/);
  if (sr && method === "POST") {
    const u = await currentUser(request, env);
    return u ? reportShared(request, env, u, sr[1]) : err("Not logged in.", 401);
  }
  if (path === "/api/tablebase" && method === "GET") return tablebase(env, new URL(request.url));
  if (path === "/api/gotw" && method === "GET") return gotwApi(env);
  if (path === "/api/errors" && method === "POST") return browserError(request, env);
  if (path === "/api/contact" && method === "POST") return contactSend(request, env);
  const user = await currentUser(request, env);
  if (path === "/api/count" && method === "POST") {
    const { what } = await readJson(request);
    return user && user.role === "admin" || await countUse(env, what) ? json({ ok: true }) : err("Unknown.");
  }
  if (path === "/api/challenge" && method === "GET") return challengeApi(env, user);
  {
    const vs = path.match(/^\/api\/video-puzzles\/(\d+)\/solved$/);
    if (vs && method === "POST") {
      await ensureVideoTable(env);
      await env.DB.prepare("UPDATE video_puzzles SET solves = solves + 1 WHERE id = ?").bind(parseInt(vs[1], 10)).run();
      return json({ ok: true });
    }
  }
  const pp = path.match(PP_API);
  if (pp && pp[2] === "tried" && method === "POST") return PP().tried(request, env, user, pp[1]);
  {
    const du = path.match(DU_API);
    if (du && method === (du[2] ? "POST" : "GET")) return DU().action(request, env, user, du[1], du[2]);
  }
  {
    const ho = path.match(/^\/api\/holiday(?:\/(join|leave|ready|rest|set|stop))?$/);
    if (ho && method === (ho[1] ? "POST" : "GET")) return arenaAction(request, env, user, ho[1] || "view");
  }
  if (path === "/api/passport" && method === "GET") return json(user ? await passportData(env, user.id, await userRating(env, user.id), botElo) : { guest: true });
  if (path === "/api/quests" && method === "GET") return json(user ? await questsData(env, user.id, new URL(request.url).searchParams.get("tz")) : { guest: true });
  if (path === "/api/leaderboards" && method === "GET") return leaderboardsApi(env, user);
  if (path === "/api/leagues" && method === "GET") {
    await ensureNotices(env);
    return json(await leaguePage(env, user, now()));
  }
  if (path === "/api/push/key" && method === "GET") return json({ key: (await vapidKeys(env)).public_key });
  if (path === "/api/push/subscribe" && method === "POST") return pushSubscribe(request, env, user);
  if (path === "/api/push/unsubscribe" && method === "POST") return pushUnsubscribe(request, env);
  if (path === "/api/push/state" && method === "POST") return pushState(request, env, user);
  if (path === "/api/push/turns-off" && method === "POST") return turnAlertsOff(request, env);
  if (path === "/api/me" && method === "GET") return user ? json({ user: { ...user, ...await planOf(env, user), recovery: await hasRecovery(env, user.id), friendRequests: await requestCount(env, user.id).catch(() => 0), friendNews: await friendNews(env, user.id).catch(() => null), notice: await nextNotice(env, user, request.cf && request.cf.timezone).catch(() => null) } }) : err("Not logged in.", 401);
  const ol = path.match(/^\/api\/online\/([A-Za-z0-9_-]{6,20})(?:\/(join|move|resign|draw|rematch|chat|saved|cancel|watch|away))?$/);
  if (ol && ol[2] && !["saved", "away"].includes(ol[2]) && method !== "POST") return err("Not found.", 404);
  const thenAlert = (res, id, actorId) => {
    if (res.ok && ctx) ctx.waitUntil(turnAlert(env, id, actorId).catch((e) => logError(env, "server", "turn alert", e && e.message, e && e.stack)));
    return res;
  };
  const moves = !!ol && method === "POST" && ["move", "join", "rematch"].includes(ol[2]);
  const alertAfter = async (res, actorId) => {
    if (ol[2] !== "rematch") return thenAlert(res, ol[1], actorId);
    const j = res.ok ? await res.clone().json() : {};
    return j.started ? thenAlert(res, j.id, actorId) : res;
  };
  if (ol && ol[2] === "away") {
    if (user && method === "POST") await gameSeen(env, user, ol[1], true);
    return json({ ok: true });
  }
  if (ol && !user) {
    const res = await guestOnline(request, env, ol[1], ol[2] || "view");
    return moves ? alertAfter(res) : res;
  }
  if (!user) return err("Not logged in.", 401);
  if (path === "/api/password" && method === "POST") return changePassword(request, env, user);
  if (path === "/api/app-offer" && method === "GET") {
    const n = await env.DB.prepare("SELECT (SELECT COUNT(*) FROM (SELECT 1 FROM games WHERE user_id = ?1 LIMIT 3)) AS games, (SELECT COUNT(*) FROM (SELECT 1 FROM puzzle_attempts WHERE user_id = ?1 LIMIT 10)) AS puzzles").bind(user.id).first();
    return json({ offer: n.games >= 3 || n.puzzles >= 10 });
  }
  if (path === "/api/notices/seen" && method === "POST") return noticeSeen(request, env, user);
  if (path === "/api/username" && method === "POST") return changeUsername(request, env, user);
  if (path === "/api/recovery" && method === "POST") return recoveryCreate(request, env, user);
  if (path === "/api/endgames/stars" && (method === "GET" || method === "POST")) return endgameStars(request, env, user);
  if (path === "/api/feature-optin" && (method === "GET" || method === "POST")) return featureOptin(request, env, user);
  if (path === "/api/vision/best" && (method === "GET" || method === "POST")) return visionBest(request, env, user);
  if (path === "/api/leaderboard/week" && method === "GET") return weeklyLeaderboard(env);
  if (path === "/api/games" && method === "POST") return saveGame(request, env, user);
  if (path === "/api/blindfold" && method === "GET") return blindfoldGet(env, user);
  if (path === "/api/blindfold/result" && method === "POST") return blindfoldResult(request, env, user);
  if (path === "/api/reviewed" && method === "GET") return reviewedList(env, user);
  if (path === "/api/reviewed" && method === "POST") return reviewedMark(request, env, user);
  if (path === "/api/brilliant-games" && method === "GET") return brilliantGames(env, user, new URL(request.url).searchParams.get("kind"));
  if (path === "/api/lost-games" && method === "GET") return lostGames(env, user);
  if (path === "/api/games" && method === "GET") {
    const key = new URL(request.url).searchParams.get("key");
    return key === null ? listGames(env, user) : gameWithKey(env, user, key);
  }
  const gm = path.match(/^\/api\/games\/(\d+)$/);
  if (gm && method === "GET") return getGame(env, user, gm[1]);
  const gs = path.match(/^\/api\/games\/(\d+)\/share$/);
  if (gs && (method === "POST" || method === "DELETE")) return shareGame(env, user, gs[1], method === "POST");
  const gsi = path.match(/^\/api\/games\/(\d+)\/share\/image$/);
  if (gsi && method === "PUT") return saveShareImage(request, env, user, gsi[1]);
  const gn = path.match(/^\/api\/games\/(\d+)\/notes$/);
  if (gn && method === "PUT") return saveNote(request, env, user, gn[1]);
  const gname = path.match(/^\/api\/games\/(\d+)\/name$/);
  if (gname && method === "PUT") return nameGame(request, env, user, gname[1]);
  if (path === "/api/stats" && method === "GET") return myStats(env, user);
  const pf = path.match(/^\/api\/profile\/([^/]+)$/);
  if (pf && method === "GET") {
    let name;
    try {
      name = decodeURIComponent(pf[1]);
    } catch (e) {
      return err("No player with that name.", 404);
    }
    return profile(env, user, name, new URL(request.url));
  }
  if (path === "/api/player-puzzles" && method === "GET") return PP().mine(env, user);
  if (path === "/api/player-puzzles" && method === "POST") return PP().make(request, env, user);
  if (path === "/api/duels" && method === "GET") return DU().mine(env, user);
  if (path === "/api/duels" && method === "POST") return DU().make(request, env, user);
  if (pp && !pp[2] && method === "DELETE") return PP().remove(env, user, pp[1]);
  if (pp && pp[2] === "report" && method === "POST") return PP().report(request, env, user, pp[1]);
  if (path === "/api/friends" && method === "GET") return json(await friendsData(env, user));
  if (path === "/api/friends" && method === "POST") return friendsAction(request, env, user);
  if (path === "/api/watching" && (method === "GET" || method === "POST")) return watchSetting(request, env, user);
  if (path === "/api/spark" && (method === "GET" || method === "POST")) return sparkSetting(request, env, user);
  if (path === "/api/friends/rival" && method === "GET") return rival(env, user, new URL(request.url).searchParams.get("u"));
  if (path === "/api/friends/news" && method === "GET") return json(await friendNews(env, user.id));
  if (path === "/api/friends/challenge" && method === "POST") {
    const res = await friendChallenge(request, env, user), j = res.ok ? await res.clone().json() : {};
    return j.status === "active" ? thenAlert(res, j.id, user.id) : res;
  }
  if (path === "/api/friends/challenge/end" && method === "POST") return friendChallengeEnd(request, env, user);
  if (path === "/api/player-reports" && method === "POST") return reportPlayer(request, env, user);
  if (path === "/api/online" && method === "POST") return onlineCreate(request, env, user);
  if (path === "/api/online" && method === "GET") return onlineList(env, user);
  if (path === "/api/push/turns-on" && method === "POST") return turnAlertsOn(request, env, user);
  if (ol) {
    const res = await onlineAction(request, env, user, ol[1], ol[2] || "view");
    return moves ? alertAfter(res, user.id) : res;
  }
  if (path === "/api/rooms" && method === "GET") return roomList(env, user);
  if (path === "/api/rooms" && method === "POST") return roomCreate(request, env, user);
  if (path === "/api/rooms/join" && method === "POST") return roomJoin(request, env, user);
  const rc = path.match(/^\/api\/rooms\/code\/([A-Za-z0-9-]{1,20})$/);
  if (rc && method === "GET") return roomLook(env, user, rc[1]);
  const rm = path.match(/^\/api\/rooms\/([A-Za-z0-9_-]{12})(?:\/(say|unsend|report|challenge|tournament|battle|cancel|leave|rename|expiry|code|remove|allow|delete|club|accept|decline|helper|lead|points))?$/);
  if (rm && (rm[2] && rm[2] !== "points" ? method === "POST" : method === "GET")) return roomAction(request, env, user, rm[1], rm[2] || "view");
  if (path === "/api/tournaments" && method === "POST") return tourCreate(request, env, user);
  if (path === "/api/tournaments" && method === "GET") return tourList(env, user);
  const tr = path.match(/^\/api\/tournaments\/([A-Za-z0-9_-]{6,20})(?:\/(join|leave|start|finish|accept|ready))?$/);
  if (tr && (tr[2] ? method === "POST" : method === "GET")) return tourAction(request, env, user, tr[1], tr[2] || "view");
  if (path === "/api/coach" && method === "GET") return getCoach(env, user);
  if (path === "/api/find-elo" && method === "GET") return findElo(env, user);
  if (path === "/api/past-self" && method === "GET") return pastSelf(env, user);
  if (path === "/api/ask-coach" && method === "GET") {
    await ensureReviewed(env);
    return json(await coachGames(env, user, (await planOf(env, user)).pro));
  }
  if (path === "/api/ask-coach/moves" && method === "GET") return json({ games: await coachMoves(env, user) });
  if (path === "/api/ask-coach/check" && method === "POST") {
    const wrong = await saveCheck(env, user, await readJson(request));
    return wrong ? err(wrong) : json({ ok: true });
  }
  if (path === "/api/ask-coach/events" && method === "GET") {
    const key = new Request("https://games.cache/coach-events-1"), kept2 = await caches.default.match(key).catch(() => null);
    if (kept2) return json(await kept2.json());
    const events = { events: await newsList(env) };
    if (events.events.length) await caches.default.put(key, new Response(JSON.stringify(events), { headers: { "content-type": "application/json", "cache-control": "public, max-age=3600" } })).catch(() => {
    });
    return json(events);
  }
  if (path === "/api/ask-coach/search" && method === "GET") {
    await ensureExtraTables(env);
    const q = new URL(request.url).searchParams, game = await gameGoing(env, user);
    if (game) return json({ playing: game });
    const year = /^\d{4}$/.test(q.get("year") || "") ? +q.get("year") : null;
    const find = async () => q.has("line") ? openingGames(env, q.get("line")) : q.has("player") ? playerGames(await publicGameList(env), q.get("player").slice(0, 60)) : q.has("a") ? pairGames(env, await publicGameList(env), q.get("a").slice(0, 60), (q.get("b") || "").slice(0, 60), year) : q.has("whole") ? gamesWith(env, q.get("whole").slice(0, 3e3)) : moveCount(env, q.get("move"));
    if (q.has("who")) return json({ yes: isPlayer(await publicGameList(env), q.get("who").slice(0, 60)) });
    if (!["line", "player", "a", "whole", "move"].some((k) => q.has(k))) return json({ ok: true });
    const key = new Request("https://games.cache/coach-2?" + new URLSearchParams(["line", "player", "a", "b", "whole", "move", "year"].filter((k) => q.has(k)).map((k) => [k, k === "line" || k === "whole" || k === "move" ? q.get(k) : q.get(k).toLowerCase()])));
    const kept2 = await caches.default.match(key).catch(() => null);
    if (kept2) return json(await kept2.json());
    if (q.has("whole") || q.has("move")) {
      const n = async (k) => (await countTry(env, [k], now(), 864e5))[0];
      if (await n("coachscan:" + user.id) > 40 || await n("coachscan") > 300) return err("Enough for today.", 429);
    }
    const found = await find();
    if (found) await caches.default.put(key, new Response(JSON.stringify(found), { headers: { "content-type": "application/json", "cache-control": `public, max-age=${LIST_HOURS * 3600}` } })).catch(() => {
    });
    return found ? json(found) : err("Bad question.");
  }
  if (path === "/api/ask-coach/unanswered" && method === "POST") {
    const [asked] = await countTry(env, ["coachq:" + user.id], now(), 864e5);
    if (asked > 40) return json({ ok: true });
    await keepQuestion(env, (await readJson(request)).q);
    return json({ ok: true });
  }
  if (path === "/api/ask-coach/famous" && method === "GET") return await ensureExtraTables(env), json({ game: await famousLike(env, new URL(request.url).searchParams.get("line") || "") });
  if (path === "/api/ladder" && method === "GET") return json({ beaten: await ladderBeaten(env, user.id) });
  if (path === "/api/ladder/win" && method === "POST") return ladderWin(request, env, user);
  if (path === "/api/visitor" && method === "POST") return visitorAdopt(request, env, user);
  if (path === "/api/coach" && method === "PUT") return putCoach(request, env, user);
  if (path === "/api/repertoire" && method === "GET") return getRepertoire(env, user);
  if (path === "/api/repertoire" && method === "PUT") return putRepertoire(request, env, user);
  if (path === "/api/progress" && method === "GET") return progress(env, user, new URL(request.url));
  if (path === "/api/lessons/done" && method === "GET") return lessonsDone(env, user);
  if (path === "/api/lessons/done" && method === "POST") return lessonDone(request, env, user);
  if (path === "/api/letter" && (method === "GET" || method === "POST")) return letter(request, env, user);
  if (path === "/api/report" && method === "GET") return report(env, user, new URL(request.url));
  if (path === "/api/year" && method === "GET") {
    const q = new URL(request.url).searchParams, year = Number(q.get("year")), tz = parseInt(q.get("tz") || "0", 10);
    if (!Number.isInteger(year) || year < FIRST_YEAR || year > (/* @__PURE__ */ new Date()).getUTCFullYear() + 1) return err("Bad year.");
    return json({ name: user.username, ...await yearData(env, user.id, year, tz >= -840 && tz <= 840 ? tz : 0) });
  }
  if (path === "/api/rating" && method === "GET") {
    const r = await userRating(env, user.id);
    delete r.history;
    return json(r);
  }
  if (path === "/api/leaderboard" && method === "GET") return leaderboard(env, user.role === "admin" && new URL(request.url).searchParams.get("all") === "1");
  if (path === "/api/db/meta" && method === "GET") return dbMeta(env);
  if (path === "/api/db/games" && method === "GET") return dbList(env, new URL(request.url));
  const dm = path.match(/^\/api\/db\/games\/(\d+)$/);
  if (dm && method === "GET") return dbGet(env, dm[1]);
  if (path === "/api/puzzles/me" && method === "GET") return puzzlesMe(env, user);
  if (path === "/api/puzzles/themes" && method === "GET") return puzzlesThemes(env, user);
  if (path === "/api/puzzles/result" && method === "POST") return puzzlesResult(request, env, user);
  if (path === "/api/puzzles/daily" && (method === "GET" || method === "POST")) return dailyPuzzleApi(request, env, user);
  if (path === "/api/battles" && method === "POST") return battleCreate(request, env, user);
  const bt = path.match(/^\/api\/battles\/([A-Za-z0-9_-]{6,20})(?:\/(join|score|rematch))?$/);
  if (bt && (bt[2] ? method === "POST" : method === "GET")) return battleAction(request, env, user, bt[1], bt[2] || "view");
  if (path === "/api/plan" && method === "GET") return planInfo(env, user);
  if (path === "/api/invites" && method === "GET") return invitesInfo(env, user);
  if (path === "/api/quota" && method === "POST") return quotaApi(request, env, user);
  if (path === "/api/pro/redeem" && method === "POST") return redeemPro(request, env, user);
  if (path === "/api/pro/order" && method === "POST") return createProOrder(request, env, user);
  if (path === "/api/pro/verify" && method === "POST") return verifyProPayment(request, env, user);
  if (path === "/api/puzzles/rush" && method === "POST") return puzzlesRush(request, env, user);
  if (path === "/api/puzzles/survival" && method === "POST") return puzzlesSurvival(request, env, user);
  if (path === "/api/puzzles/leaderboard" && method === "GET") return puzzlesLeaderboard(env);
  if (path === "/api/puzzles/seed" && method === "POST") {
    const b = await readJson(request);
    if (!Number.isFinite(Number(b.rating))) return err("Bad rating.");
    const r = Math.round(Math.max(400, Math.min(2600, Number(b.rating))));
    const st = await puzzleStats(env, user);
    if (st.played >= 10) return json({ ok: false, kept: Math.round(st.rating), reason: "You already have a puzzle rating from your puzzles." });
    await env.DB.prepare("UPDATE puzzle_stats SET rating = ?, updated_at = ? WHERE user_id = ?").bind(r, now(), user.id).run();
    return json({ ok: true, rating: r });
  }
  if (path === "/api/quests/open" && method === "POST") {
    const got = await openChest(env, user.id, (await readJson(request)).day);
    return got ? json(got) : err("There is no chest to open.");
  }
  if (path === "/api/story" && method === "GET") return storyWon(env, user);
  if (path === "/api/story" && method === "POST") return storyAdopt(request, env, user);
  if (path === "/api/guess" && method === "GET") return guessData(env, user);
  if (path === "/api/guess" && method === "POST") return guessSave(request, env, user);
  if (path === "/api/school" && method === "GET") return json(await schoolData(env, user));
  if (path === "/api/school" && method === "POST") return schoolStep(request, env, user);
  if (path === "/api/opening-study" && method === "GET") return json(await openingStudyData(env, user));
  if (path === "/api/opening-study" && method === "POST") return openingStudyDone(request, env, user);
  if (path === "/api/traps" && method === "GET") return json(await trapsData(env, user));
  if (path === "/api/traps" && method === "POST") return trapsDone(request, env, user);
  if (path === "/api/mates" && method === "GET") return json(await matesData(env, user));
  if (path === "/api/mates" && method === "POST") return matesDone(request, env, user);
  if (path === "/api/endgame-ladder" && (method === "GET" || method === "POST")) return endgameLadder(request, env, user);
  if (path === "/api/won-game" && (method === "GET" || method === "POST")) return wonGame(request, env, user);
  if (path === "/api/training" && method === "GET") return json(await trainingData(env, user, new URL(request.url).searchParams.get("today")));
  if (path === "/api/training" && method === "POST") return trainingStart(request, env, user);
  if (path === "/api/training/step" && method === "POST") return trainingStep(request, env, user);
  if (path === "/api/mistakes" && method === "GET") return mistakesList(env, user, new URL(request.url).searchParams);
  if (path === "/api/mistakes" && method === "POST") return mistakesSave(request, env, user);
  const mk = path.match(/^\/api\/mistakes\/(\d+)(\/result)?$/);
  if (mk && mk[2] && method === "POST") return mistakesResult(request, env, user, mk[1]);
  if (mk && !mk[2] && method === "DELETE") return mistakesDelete(env, user, mk[1]);
  if (path === "/api/tablebase" && method === "GET") return tablebase(env, new URL(request.url));
  if (path === "/api/db/lichess" && method === "GET") return lichessExplorer(env, new URL(request.url));
  if (path === "/api/db/lichess-pgn" && method === "GET") return lichessGamePgn(env, new URL(request.url));
  if (path.startsWith("/api/db/") && method !== "GET" || path === "/api/db/proxy") {
    if (user.role !== "admin") return err("Admins only.", 403);
    if (path === "/api/db/import" && method === "POST") return dbImport(request, env);
    if (path === "/api/db/delete" && method === "POST") return dbDelete(request, env);
    if (path === "/api/db/proxy" && method === "GET") return dbProxy(env, new URL(request.url));
    if (path === "/api/db/top-events" && method === "POST") return json({ ok: true, ...await importTopEvents(env) });
  }
  if (path.startsWith("/api/admin/")) {
    if (user.role !== "admin") return err("Admins only.", 403);
    if (path === "/api/admin/beta" || path.startsWith("/api/admin/beta/")) return BETA().admin(request, env, path);
    if (path === "/api/admin/codes" && method === "GET") return adminListCodes(env);
    if (path === "/api/admin/coach-questions" && method === "GET") return json({ questions: await unanswered(env) });
    if (path === "/api/admin/coach-questions" && method === "POST") {
      await forgetQuestion(env, (await readJson(request)).q);
      return json({ questions: await unanswered(env) });
    }
    if (path === "/api/admin/payments" && method === "GET") return adminPayments(request, env);
    if (path === "/api/admin/pro-codes" && method === "GET") return adminProCodes(env);
    if (path === "/api/admin/video-puzzles" && (method === "GET" || method === "POST")) return adminVideoPuzzles(request, env, method);
    {
      const vh = path.match(/^\/api\/admin\/video-puzzles\/(\d+)\/hide$/);
      if (vh && method === "POST") {
        await ensureVideoTable(env);
        const b = await readJson(request);
        await env.DB.prepare("UPDATE video_puzzles SET hidden = ? WHERE id = ?").bind(b.hidden ? 1 : 0, parseInt(vh[1], 10)).run();
        return json({ ok: true });
      }
    }
    if (path === "/api/admin/pro-codes" && method === "POST") return adminMakeProCodes(request, env, user);
    if (path === "/api/admin/codes" && method === "POST") return adminCreateCodes(request, env, user);
    let m = path.match(/^\/api\/admin\/codes\/([A-Za-z0-9-]+)$/);
    if (m && method === "DELETE") return adminRevokeCode(env, m[1]);
    if (path === "/api/admin/users" && method === "GET") return adminListUsers(env);
    if (path === "/api/admin/dashboard" && method === "GET") return adminDashboard(env, new URL(request.url));
    if (path === "/api/admin/gotw" && (method === "GET" || method === "POST")) return adminGotw(request, env);
    if (path === "/api/admin/spark" && method === "GET") return json(await sparkCount(env));
    if (path === "/api/admin/spark/games" && method === "GET") return new Response(await sparkFile(env), { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
    if (path === "/api/admin/backups" && method === "GET") return adminBackups(env);
    if (path === "/api/admin/backups/step" && method === "POST") return json(await backupStep(env, true));
    const bkm = path.match(/^\/api\/admin\/backups\/(\d{12})(?:\/(\d{1,4}))?$/);
    if (bkm && method === "GET") return adminBackupPart(env, bkm[1], bkm[2] === void 0 ? null : parseInt(bkm[2], 10));
    if (path === "/api/admin/errors" && method === "GET") return adminErrors(env);
    if (path === "/api/admin/errors" && method === "POST") return adminErrorsAction(request, env);
    if (path === "/api/admin/messages" && method === "GET") return adminMessages(env);
    if (path === "/api/admin/messages" && method === "POST") return adminMessageAction(request, env);
    if (path === "/api/admin/player-puzzles" && (method === "GET" || method === "POST")) return PP().admin(request, env);
    if (path === "/api/admin/player-reports" && method === "GET") return adminReports(env);
    if (path === "/api/admin/player-reports" && method === "POST") return adminReportAction(request, env);
    m = path.match(/^\/api\/admin\/users\/(\d+)$/);
    if (m && method === "POST") return adminUpdateUser(request, env, user, m[1]);
    if (m && method === "DELETE") return adminDeleteUser(env, user, m[1]);
  }
  return err("Not found.", 404);
}
function isolate(res) {
  const r = new Response(res.body, res);
  r.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  r.headers.set("Cross-Origin-Embedder-Policy", "require-corp");
  r.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  return r;
}
async function page(env, request, name) {
  const url = new URL(request.url);
  url.pathname = name;
  url.search = "";
  const r = isolate(await env.ASSETS.fetch(new Request(url.toString(), { method: "GET", headers: request.headers })));
  const version = r.headers.get("etag");
  if (r.status === 200 && version) r.headers.set("x-page-version", version.replace(/^W\//, ""));
  return r;
}
function samePage(request, res) {
  const have = request.headers.get("x-have-page");
  if (!have || res.status !== 200 || res.headers.get("x-page-version") !== have) return res;
  const headers = new Headers(res.headers);
  for (const h of ["content-length", "content-encoding", "etag"]) headers.delete(h);
  headers.set("x-page-same", "1");
  headers.set("cache-control", "no-store");
  if (res.body) res.body.cancel().catch(() => {
  });
  return new Response(null, { status: 200, headers });
}
async function videoFile(env, request) {
  const res = await env.ASSETS.fetch(new Request(request.url, { method: "GET" }));
  if (res.status !== 200) return isolate(res);
  const r = isolate(res);
  r.headers.set("content-type", "video/mp4");
  r.headers.set("accept-ranges", "bytes");
  r.headers.set("cache-control", "public, max-age=86400");
  const m = (request.headers.get("range") || "").match(/^bytes=(\d*)-(\d*)$/);
  if (!m || !m[1] && !m[2]) return request.method === "HEAD" ? new Response(null, r) : r;
  const buf = await res.arrayBuffer(), size = buf.byteLength;
  const start = m[1] ? +m[1] : Math.max(0, size - +m[2]);
  const end = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
  const headers = new Headers(r.headers);
  if (start >= size || start > end) {
    headers.set("content-range", `bytes */${size}`);
    headers.delete("content-length");
    return new Response(null, { status: 416, headers });
  }
  headers.set("content-range", `bytes ${start}-${end}/${size}`);
  headers.set("content-length", String(end - start + 1));
  return new Response(request.method === "HEAD" ? null : buf.slice(start, end + 1), { status: 206, headers });
}
async function publicPage(res, origin) {
  if (!res.ok) return res;
  const r = new Response((await res.text()).split("__ORIGIN__").join(origin), res);
  r.headers.set("x-public-page", "1");
  r.headers.delete("x-page-version");
  r.headers.set("cache-control", "no-cache");
  return r;
}
var nothingHere = (request) => request.headers.get("accept")?.includes("text/html") ? notFoundPage() : new Response("Not found", { status: 404 });
function notFoundPage(what) {
  return new Response(
    notFoundHtml(what),
    { status: 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }
  );
}
function noDbPage() {
  return new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<body style="font-family:system-ui;background:#fff6e2;color:#123a5c;padding:32px;max-width:560px;margin:auto">
<h2>Almost there: database not connected</h2>
<p>In Cloudflare, open this Pages project \u2192 <b>Settings</b> \u2192 <b>Bindings</b> \u2192 <b>Add</b> \u2192 <b>D1 database</b>.
Set <b>Variable name</b> to <code>DB</code>, choose <b>rook-replay-db</b>, save, then upload the zip again.</p></body>`,
    { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }
  );
}
var BETA = () => beta({ now, json, err, readJson, currentUser, getCookie, hashPassword, checkPassword, countTry, uncount, networkOf, shortHash, randomKey: () => b64(randomBytes(32)), safeEqual, page, isolate, nothingHere });
var BOARD_LINK = /[?&](bf|challenge|coach|dbgame|explore|explorer|fen|findelo|import|ladder|legend|lichess|past|practice|review|school|story|strength)=/;
var OPEN_PAGES = /* @__PURE__ */ new Set(["/tour", "/credits", "/contact", "/terms", "/refunds", "/privacy", "/game-of-the-week", "/gif"]);
var GUEST_COOKIE = "cb_guest=1; Path=/; Max-Age=31536000; SameSite=Lax; Secure";
var GUEST_PAGES = /* @__PURE__ */ new Set(["/", "/board", "/learning", "/playing", "/other", "/whats-new", "/coach", "/coach/ask", "/ladder", "/find-my-elo", "/pro", "/challenge", "/level", "/leaderboard", "/leagues", "/puzzles", "/puzzle-maker", "/lessons", "/school", "/opening-study", "/traps", "/mates", "/two-minute-lesson", "/won-game", "/games/guess", "/story", "/quests", "/passport", "/legends", "/legends/you", "/endgames", "/endgames/ladder", "/endgames/tablebase", "/tablebase", "/coords", "/vision", "/opening-quiz", "/clock", "/two-players", "/offline", "/analysis"]);
var BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|discord|telegram|embedly|curl|wget|python|httpclient/i;
var VISITS_TABLE = "CREATE TABLE IF NOT EXISTS visits (day TEXT NOT NULL, path TEXT NOT NULL, ref TEXT, vid TEXT NOT NULL, member INTEGER NOT NULL DEFAULT 0, t INTEGER NOT NULL)";
async function logVisit(request, env, url) {
  const ua = request.headers.get("user-agent") || "";
  if (!ua || BOT_UA.test(ua) || request.headers.get("x-for-later")) return;
  const t = now(), day = indiaDay2(t);
  let path = url.pathname.replace(/\.html$/, "") || "/";
  if (path.startsWith("/g/")) path = "/g/\u2026";
  else if (path.startsWith("/p/")) path = "/p/\u2026";
  else if (path.startsWith("/duel/")) path = "/duel/\u2026";
  else if (path.startsWith("/play/")) path = "/play/\u2026";
  else if (/^\/(room|club)s?\//.test(path)) path = path.slice(0, path.indexOf("/", 1)) + "/\u2026";
  let ref = (url.searchParams.get("utm_source") || "").slice(0, 40);
  if (!ref && path === "/puzzles" && url.searchParams.has("day")) ref = "puzzle post";
  if (!ref) {
    try {
      const r = new URL(request.headers.get("referer") || "");
      if (r.hostname !== url.hostname && !r.hostname.endsWith("checkblitz.com")) ref = r.hostname.replace(/^www\./, "");
    } catch (e) {
    }
  }
  const vid = (await sha256([request.headers.get("cf-connecting-ip") || "", ua, day].join("|"))).slice(0, 16);
  const user = await currentUser(request, env), member = !user ? 0 : user.role === "admin" ? 2 : 1;
  if (path === "/" && (user || getCookie(request, "cb_guest") === "1")) path = "/home";
  await env.DB.prepare(VISITS_TABLE).run();
  await env.DB.prepare("INSERT INTO visits (day, path, ref, vid, member, t) VALUES (?, ?, ?, ?, ?, ?)").bind(day, path, ref || null, vid, member, t).run();
  if (Math.random() < 0.02) {
    await env.DB.prepare("CREATE INDEX IF NOT EXISTS visits_day ON visits (day)").run();
    await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_visits_t ON visits (t)").run();
    await env.DB.prepare("DELETE FROM visits WHERE day < ?").bind(indiaDay2(t - 120 * 86400 * 1e3)).run();
  }
}
async function adminDashboard(env, url) {
  await env.DB.prepare(VISITS_TABLE).run();
  const days = parseInt(url.searchParams.get("days"), 10);
  return json(await dashboardData(env, [7, 30, 90].includes(days) ? days : 30, url.searchParams.get("admins") === "1"));
}
var LESSON_COUNT = 59;
var STARS_TABLE = "CREATE TABLE IF NOT EXISTS endgame_stars (user_id INTEGER NOT NULL, challenge TEXT NOT NULL, stars INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, challenge))";
var VISION_TABLE = "CREATE TABLE IF NOT EXISTS vision_best (user_id INTEGER NOT NULL, drill TEXT NOT NULL, best INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, drill))";
var VISION_DRILLS = ["hanging", "checks", "safe", "open-easy", "open-hard"];
async function endgameStars(request, env, user) {
  await env.DB.prepare(STARS_TABLE).run();
  if (request.method === "GET") {
    const { results } = await env.DB.prepare("SELECT challenge, stars FROM endgame_stars WHERE user_id = ?").bind(user.id).all();
    return json({ stars: Object.fromEntries(results.map((r) => [r.challenge, r.stars])) });
  }
  const b = await readJson(request);
  const id = String(b.id || ""), n = parseInt(b.stars, 10);
  if (!CHALLENGES.some((c) => c.id === id) || !(n >= 1 && n <= 3)) return err("Bad challenge.");
  await env.DB.prepare("INSERT INTO endgame_stars (user_id, challenge, stars, t) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, challenge) DO UPDATE SET stars = MAX(stars, excluded.stars), t = excluded.t").bind(user.id, id, n, now()).run();
  return json({ ok: true });
}
async function visionBest(request, env, user) {
  await env.DB.prepare(VISION_TABLE).run();
  if (request.method === "GET") {
    const { results } = await env.DB.prepare("SELECT drill, best FROM vision_best WHERE user_id = ?").bind(user.id).all();
    return json({ best: Object.fromEntries(results.map((r) => [r.drill, r.best])) });
  }
  const b = await readJson(request);
  const drill = String(b.drill || ""), score = parseInt(b.score, 10);
  if (!VISION_DRILLS.includes(drill) || !(score >= 0 && score <= 150)) return err("Bad score.");
  await env.DB.prepare("INSERT INTO vision_best (user_id, drill, best, t) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, drill) DO UPDATE SET best = MAX(best, excluded.best), t = excluded.t").bind(user.id, drill, score, now()).run();
  return visionBest(new Request(request.url), env, user);
}
async function extraStats(env, userId) {
  const safe = async (fn, dflt) => {
    try {
      return await fn();
    } catch (e) {
      return dflt;
    }
  };
  const [st, vis, bat, tours] = await Promise.all([
    safe(() => env.DB.prepare("SELECT COALESCE(SUM(stars), 0) AS total, COALESCE(SUM(stars = 3), 0) AS three FROM endgame_stars WHERE user_id = ?").bind(userId).first(), { total: 0, three: 0 }),
    safe(() => env.DB.prepare("SELECT COALESCE(MAX(CASE WHEN drill NOT LIKE 'open-%' THEN best END), 0) AS best, COALESCE(MAX(CASE WHEN drill LIKE 'open-%' THEN best END), 0) AS quiz FROM vision_best WHERE user_id = ?").bind(userId).first(), { best: 0, quiz: 0 }),
    safe(() => env.DB.prepare(`SELECT COUNT(*) AS played, COALESCE(SUM(CASE WHEN creator_id = ? THEN c_score > o_score ELSE o_score > c_score END), 0) AS won
      FROM puzzle_battles WHERE (creator_id = ? OR opponent_id = ?) AND starts_at IS NOT NULL AND starts_at + minutes * 60000 < ?`).bind(userId, userId, userId, now()).first(), { played: 0, won: 0 }),
    safe(async () => {
      await ensureTourTables(env);
      const { results } = await env.DB.prepare("SELECT t.id FROM tournaments t JOIN tournament_players p ON p.t_id = t.id AND p.user_id = ? WHERE t.status = 'finished' AND NOT EXISTS (SELECT 1 FROM team_battles b WHERE b.t_id = t.id) ORDER BY t.finished_at DESC LIMIT 30").bind(userId).all();
      let won = 0;
      for (const r of results) {
        const [pl, gm] = await Promise.all([
          env.DB.prepare("SELECT p.user_id, u.username FROM tournament_players p JOIN users u ON u.id = p.user_id WHERE p.t_id = ?").bind(r.id).all(),
          env.DB.prepare(`SELECT tg.white_id, tg.black_id, o.status, o.result, ${LATE_SQL} FROM tournament_games tg JOIN tournaments t ON t.id = tg.t_id LEFT JOIN online_games o ON o.id = tg.game_id WHERE tg.t_id = ?`).bind(r.id).all()
        ]);
        const S = tourStandings(pl.results, gm.results);
        if (S.length && S[0].played && S.some((p) => p.rank === 1 && p.id === userId)) won++;
      }
      return { played: results.length, won };
    }, { played: 0, won: 0 })
  ]);
  return { stars: st.total, threeStars: st.three, vision: vis.best, quiz: vis.quiz || 0, battlesPlayed: bat.played, battlesWon: bat.won, toursPlayed: tours.played, toursWon: tours.won };
}
var RECOVERY_TABLE = "CREATE TABLE IF NOT EXISTS recovery_codes (user_id INTEGER PRIMARY KEY, code_hash TEXT NOT NULL, created_at INTEGER NOT NULL)";
var normRecovery = (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
function makeRecoveryCode() {
  const r = randomBytes(12);
  let s = "";
  for (const b of r) s += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return s.match(/.{4}/g).join("-");
}
async function newRecoveryCode(env, userId) {
  await env.DB.prepare(RECOVERY_TABLE).run();
  const code = makeRecoveryCode();
  await env.DB.prepare("INSERT INTO recovery_codes (user_id, code_hash, created_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET code_hash = excluded.code_hash, created_at = excluded.created_at").bind(userId, await sha256("recovery:" + userId + ":" + normRecovery(code)), now()).run();
  return code;
}
async function hasRecovery(env, userId) {
  try {
    return !!await env.DB.prepare("SELECT 1 FROM recovery_codes WHERE user_id = ?").bind(userId).first();
  } catch (e) {
    return false;
  }
}
async function recoveryCreate(request, env, user) {
  const b = await readJson(request);
  const wrong = await confirmPassword(env, user.id, String(b.password || ""), "That password is not right.");
  if (wrong) return wrong;
  return json({ ok: true, code: await newRecoveryCode(env, user.id) });
}
async function recover(request, env) {
  const b = await readJson(request);
  const username = String(b.username || "").trim(), code = normRecovery(b.code), password = String(b.password || "");
  if (password.length < 8) return err("The new password must be at least 8 characters.");
  if (password.length > 200) return err("The new password can\u2019t be longer than 200 characters.");
  const t = now(), net = await shortHash("recover:" + networkOf(request));
  const [netTries, tries] = await countTry(env, [`r:${net}`, `r:${net}:${await shortHash("name:" + username.toLowerCase())}`], t, 36e5);
  if (netTries > 10 || tries > 5) return err("Too many tries. Please wait an hour and try again.", 429);
  const wrong = "That username and recovery code don\u2019t match.";
  const u = await env.DB.prepare("SELECT id, username, role, disabled FROM users WHERE username = ?").bind(username).first();
  await env.DB.prepare(RECOVERY_TABLE).run();
  const rc = u ? await env.DB.prepare("SELECT code_hash FROM recovery_codes WHERE user_id = ?").bind(u.id).first() : null;
  if (!u || !rc || code.length !== 12 || !safeEqual(new TextEncoder().encode(await sha256("recovery:" + u.id + ":" + code)), new TextEncoder().encode(rc.code_hash))) return err(wrong, 403);
  if (u.disabled) return err("This account has been disabled.", 403);
  const fresh = await hashPassword(password);
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET password_hash = ?, password_salt = ?, failed_logins = 0, locked_until = NULL, last_login_at = ? WHERE id = ?").bind(fresh.hash, fresh.salt, t, u.id),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(u.id)
  ]);
  await clearTries(env, u);
  const next = await newRecoveryCode(env, u.id);
  await adoptFriendGames(env, request, u.id);
  const cookie = await startSession(env, u.id);
  return json({ ok: true, code: next, user: { id: u.id, username: u.username, role: u.role } }, 200, { "set-cookie": cookie });
}
var resetApi = resetEmails({ now, json, err, readJson, sha256, shortHash, hashPassword, randomBytes, confirmPassword, countTry, uncount, networkOf, startSession, adoptFriendGames, clearTries, ensureNotices: (env) => ensureNotices(env), logError });
var passkeyApi = passkeys({ now, json, err, readJson, shortHash, randomBytes, getCookie, currentUser, confirmPassword, countTry, uncount, networkOf, logIn, ensureNotices: (env) => ensureNotices(env), NO_PASSWORD });
var IST_MS = 5.5 * 36e5;
function weekStart(t = now()) {
  const day = Math.floor((t + IST_MS) / DAY16), dow = (day + 3) % 7;
  return (day - dow) * DAY16 - IST_MS;
}
async function weeklyLeaderboard(env) {
  const start = weekStart(), end = start + 7 * DAY16;
  await ensureLate(env);
  const [games2, rated, pz, late] = await Promise.all([
    env.DB.prepare(`SELECT u.username, g.user_id, COUNT(*) AS games, SUM(g.result = 'win') AS wins, SUM(g.result = 'draw') AS draws, SUM(g.result = 'loss') AS losses
      FROM games g JOIN users u ON u.id = g.user_id WHERE g.created_at >= ? AND u.role != 'admin' AND u.disabled = 0 AND g.preset IS NOT NULL AND COALESCE(g.extra, '') NOT LIKE '%${NOT_REAL}%' AND ${inWeek("game", "g.id", start)} GROUP BY g.user_id`).bind(start).all(),
    env.DB.prepare(RATED_SQL + " AND user_id IN (SELECT DISTINCT user_id FROM games WHERE created_at >= ?) ORDER BY user_id, created_at, id").bind(start).all(),
    env.DB.prepare(`SELECT u.username, COUNT(*) AS tried, SUM(a.ok) AS solved FROM puzzle_attempts a JOIN users u ON u.id = a.user_id
      WHERE a.created_at >= ? AND u.role != 'admin' AND u.disabled = 0 AND ${inWeek("puzzle", "a.id", start)} GROUP BY a.user_id`).bind(start).all(),
    env.DB.prepare("SELECT id FROM late_results WHERE kind = 'game' AND ended < ?").bind(start).all()
  ]);
  const old = new Set(late.results.map((l) => l.id));
  const byUser = /* @__PURE__ */ new Map();
  for (const g of rated.results) {
    if (!byUser.has(g.user_id)) byUser.set(g.user_id, []);
    byUser.get(g.user_id).push(g);
  }
  const bots = games2.results.map((p) => {
    const R = byUser.has(p.user_id) ? ratingFrom(byUser.get(p.user_id)) : null;
    const change = R ? R.history.filter((h) => Number(h.t) >= start && !old.has(h.id)).reduce((a, h) => a + h.d, 0) : 0;
    return { username: p.username, games: p.games, wins: p.wins, draws: p.draws, losses: p.losses, points: p.wins + p.draws / 2, ratingChange: Math.round(change) };
  }).sort((a, b) => b.points - a.points || b.ratingChange - a.ratingChange || b.games - a.games).slice(0, 50);
  const puzzles2 = pz.results.map((p) => ({ username: p.username, solved: p.solved || 0, tried: p.tried })).filter((p) => p.solved).sort((a, b) => b.solved - a.solved || a.tried - b.tried).slice(0, 50);
  return json({ start, end, bots, puzzles: puzzles2 });
}
var BATTLE_TABLE = `CREATE TABLE IF NOT EXISTS puzzle_battles (id TEXT PRIMARY KEY, creator_id INTEGER NOT NULL, opponent_id INTEGER, seed INTEGER NOT NULL, minutes INTEGER NOT NULL,
  starts_at INTEGER, c_score INTEGER NOT NULL DEFAULT 0, o_score INTEGER NOT NULL DEFAULT 0, c_miss INTEGER NOT NULL DEFAULT 0, o_miss INTEGER NOT NULL DEFAULT 0,
  c_done INTEGER NOT NULL DEFAULT 0, o_done INTEGER NOT NULL DEFAULT 0, rematch_id TEXT, created_at INTEGER NOT NULL)`;
var BATTLE_COUNTDOWN = 5e3;
var BATTLE_STRIKES = 3;
var BATTLES_A_DAY = 200;
var battleEnd = (b) => b.starts_at ? b.starts_at + b.minutes * 6e4 : null;
function battleStatus(b, t = now()) {
  if (!b.opponent_id || !b.starts_at) return "waiting";
  if (t < b.starts_at) return "countdown";
  if (t >= battleEnd(b) + 1500 || b.c_done && b.o_done) return "finished";
  return "playing";
}
async function battleView(env, b, user) {
  const ids = [b.creator_id, b.opponent_id].filter(Boolean);
  const { results } = await env.DB.prepare(`SELECT id, username FROM users WHERE id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all();
  const nm = Object.fromEntries(results.map((u) => [u.id, u.username]));
  const t = now(), status = battleStatus(b, t);
  const you = user.id === b.creator_id ? "c" : user.id === b.opponent_id ? "o" : null;
  const side = (k) => ({ name: nm[k === "c" ? b.creator_id : b.opponent_id] || null, score: b[k + "_score"], misses: b[k + "_miss"], done: !!b[k + "_done"] || status === "finished" });
  let winner = null;
  if (status === "finished") winner = b.c_score === b.o_score ? "draw" : b.c_score > b.o_score ? "c" : "o";
  return {
    id: b.id,
    minutes: b.minutes,
    seed: b.seed,
    status,
    startsAt: b.starts_at,
    endsAt: battleEnd(b),
    now: t,
    you,
    strikes: BATTLE_STRIKES,
    c: side("c"),
    o: side("o"),
    winner,
    rematch: b.rematch_id
  };
}
async function battleCreate(request, env, user) {
  await env.DB.prepare(BATTLE_TABLE).run();
  const b = await readJson(request);
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM puzzle_battles WHERE creator_id = ? AND created_at > ?").bind(user.id, now() - DAY16).first();
  if (n.n >= BATTLES_A_DAY) return err("You\u2019ve made a lot of battles today. Please try again tomorrow.", 429);
  const id = newToken().slice(0, 10), seed = randomBytes(4).reduce((a, x) => a * 256 + x, 0) >>> 0;
  await env.DB.prepare("INSERT INTO puzzle_battles (id, creator_id, seed, minutes, created_at) VALUES (?, ?, ?, ?, ?)").bind(id, user.id, seed, b.minutes === 5 ? 5 : 3, now()).run();
  return json({ id });
}
async function battleAction(request, env, user, id, action) {
  await env.DB.prepare(BATTLE_TABLE).run();
  const b = await env.DB.prepare("SELECT * FROM puzzle_battles WHERE id = ?").bind(id).first();
  if (!b) return err("Battle not found.", 404);
  if (action === "view") return json(await battleView(env, b, user));
  if (action === "join") {
    if (b.creator_id === user.id) return err("Send the link to a friend \u2014 you can\u2019t battle yourself.", 400);
    if (b.opponent_id && b.opponent_id !== user.id) return err("Someone else already joined this battle.", 409);
    if (!b.opponent_id) {
      const apart = await blockedApart(env, user, [b.creator_id], "You can\u2019t join this battle.");
      if (apart) return apart;
      const r = await env.DB.prepare("UPDATE puzzle_battles SET opponent_id = ?, starts_at = ? WHERE id = ? AND opponent_id IS NULL").bind(user.id, now() + BATTLE_COUNTDOWN, id).run();
      if (r.meta.changes !== 1) return err("Someone else already joined this battle.", 409);
    }
    return json(await battleView(env, await env.DB.prepare("SELECT * FROM puzzle_battles WHERE id = ?").bind(id).first(), user));
  }
  const k = user.id === b.creator_id ? "c" : user.id === b.opponent_id ? "o" : null;
  if (!k) return err("You are not in this battle.", 403);
  if (action === "score") {
    const st = battleStatus(b), t = now(), lateOk = t >= battleEnd(b) && t < battleEnd(b) + 5e3;
    if (b[k + "_done"] || st === "waiting" || st === "countdown" || st === "finished" && !lateOk) return json(await battleView(env, b, user));
    const body = await readJson(request);
    const maxScore = Math.max(0, Math.floor((Math.min(now(), battleEnd(b)) - b.starts_at) / 1e3));
    const score = Math.max(b[k + "_score"], Math.min(maxScore, parseInt(body.score, 10) || 0));
    const miss = Math.max(b[k + "_miss"], Math.min(BATTLE_STRIKES, parseInt(body.misses, 10) || 0));
    const done = body.done || miss >= BATTLE_STRIKES ? 1 : b[k + "_done"];
    await env.DB.prepare(`UPDATE puzzle_battles SET ${k}_score = ?, ${k}_miss = ?, ${k}_done = ? WHERE id = ?`).bind(score, miss, done, id).run();
    return json(await battleView(env, await env.DB.prepare("SELECT * FROM puzzle_battles WHERE id = ?").bind(id).first(), user));
  }
  if (action === "rematch") {
    if (battleStatus(b) !== "finished") return err("The battle is still going.", 409);
    if (b.rematch_id) return json({ id: b.rematch_id });
    const apart = await blockedApart(env, user, [b.creator_id, b.opponent_id], "You can\u2019t start a rematch of this battle.");
    if (apart) return apart;
    if (!await env.DB.prepare("SELECT 1 FROM users WHERE id = ? AND disabled = 0").bind(k === "c" ? b.opponent_id : b.creator_id).first()) return err("This player isn\u2019t on CheckBlitz any more.", 409);
    const nid = newToken().slice(0, 10), seed = randomBytes(4).reduce((a, x) => a * 256 + x, 0) >>> 0;
    await env.DB.prepare("INSERT INTO puzzle_battles (id, creator_id, opponent_id, seed, minutes, starts_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(nid, user.id, k === "c" ? b.opponent_id : b.creator_id, seed, b.minutes, now() + 8e3, now()).run();
    await env.DB.prepare("UPDATE puzzle_battles SET rematch_id = ? WHERE id = ? AND rematch_id IS NULL").bind(nid, id).run();
    const after = await env.DB.prepare("SELECT rematch_id FROM puzzle_battles WHERE id = ?").bind(id).first();
    return json({ id: after.rematch_id });
  }
  return err("Unknown action.", 400);
}
var GOTW_TABLES = [
  "CREATE TABLE IF NOT EXISTS feature_optin (user_id INTEGER PRIMARY KEY, t INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS gotw (week_start INTEGER PRIMARY KEY, game_id INTEGER NOT NULL, picked_by TEXT NOT NULL, t INTEGER NOT NULL)"
];
async function ensureGotw(env) {
  await env.DB.batch(GOTW_TABLES.map((q) => env.DB.prepare(q)));
}
async function gotwCandidates(env, start, limit = 5) {
  await Promise.all([ensureFeatureTables(env), ensureLate(env)]);
  const { results } = await env.DB.prepare(`SELECT g.id, g.preset, g.ply_count, g.created_at, g.player_color, g.termination, u.username, COALESCE(rc.brilliant, 0) AS brilliant
    FROM games g JOIN users u ON u.id = g.user_id JOIN feature_optin f ON f.user_id = g.user_id
    LEFT JOIN review_counts rc ON rc.game_id = g.id AND rc.user_id = g.user_id
    WHERE g.created_at >= ? AND g.created_at < ? AND g.result = 'win' AND g.ply_count >= 20 AND g.extra LIKE '%"rated":true%' AND u.disabled = 0 AND ${inWeek("game", "g.id", start)}`).bind(start, start + 7 * DAY16).all();
  return results.map((r) => ({ ...r, score: (botElo(r.preset) || 0) + 150 * r.brilliant - r.ply_count })).sort((a, b) => b.score - a.score).slice(0, limit);
}
async function gotwGame(env, id) {
  const g = await env.DB.prepare(`SELECT g.id, g.variant, g.start_fen, g.moves, g.player_color, g.preset, g.result, g.termination, g.ply_count, g.created_at, g.opening, u.username,
    COALESCE(rc.brilliant, 0) AS brilliant, (SELECT 1 FROM feature_optin f WHERE f.user_id = g.user_id) AS optin
    FROM games g JOIN users u ON u.id = g.user_id LEFT JOIN review_counts rc ON rc.game_id = g.id AND rc.user_id = g.user_id WHERE g.id = ?`).bind(id).first();
  if (!g || !g.optin) return null;
  return {
    id: g.id,
    variant: g.variant,
    startFen: g.start_fen,
    moves: g.moves ? g.moves.split(" ") : [],
    you: g.player_color,
    player: g.username,
    bot: g.preset === "max" ? "Stockfish (full strength)" : botElo(g.preset) ? `Stockfish ${botElo(g.preset)}` : "Stockfish",
    result: g.result,
    termination: publicEnding(g.termination),
    plies: g.ply_count,
    date: g.created_at,
    opening: publicOpening(g.opening),
    brilliant: g.brilliant
  };
}
async function gotwPick(env, start) {
  const have = await env.DB.prepare("SELECT game_id FROM gotw WHERE week_start = ?").bind(start).first();
  if (have) return have.game_id;
  if (start + 7 * DAY16 > now()) return null;
  const [top] = await gotwCandidates(env, start, 1);
  if (!top) return null;
  await env.DB.prepare("INSERT OR IGNORE INTO gotw (week_start, game_id, picked_by, t) VALUES (?, ?, 'auto', ?)").bind(start, top.id, now()).run();
  return top.id;
}
async function gotwApi(env) {
  await ensureGotw(env);
  const last = weekStart() - 7 * DAY16;
  await gotwPick(env, last);
  const { results } = await env.DB.prepare("SELECT week_start, game_id FROM gotw ORDER BY week_start DESC LIMIT 12").all();
  const weeks = [];
  for (const w of results) {
    const g = await gotwGame(env, w.game_id);
    if (g) weeks.push({ start: w.week_start, game: g });
  }
  return json({ weeks, thisWeekEnds: weekStart() + 7 * DAY16 }, 200, { "cache-control": "public, max-age=60" });
}
async function featureOptin(request, env, user) {
  await ensureGotw(env);
  if (request.method === "POST") {
    const b = await readJson(request);
    if (b.on) await env.DB.prepare("INSERT OR IGNORE INTO feature_optin (user_id, t) VALUES (?, ?)").bind(user.id, now()).run();
    else await env.DB.prepare("DELETE FROM feature_optin WHERE user_id = ?").bind(user.id).run();
  }
  const r = await env.DB.prepare("SELECT 1 FROM feature_optin WHERE user_id = ?").bind(user.id).first();
  return json({ on: !!r });
}
async function adminGotw(request, env) {
  await ensureGotw(env);
  const last = weekStart() - 7 * DAY16;
  if (request.method === "POST") {
    const b = await readJson(request), id = parseInt(b.gameId, 10), start = parseInt(b.week, 10);
    if (![last, weekStart()].includes(start)) return err("You can pick for last week or this week.");
    const g = await gotwGame(env, id);
    if (!g) return err("That game can\u2019t be featured (the player hasn\u2019t allowed it).", 400);
    await env.DB.prepare("INSERT INTO gotw (week_start, game_id, picked_by, t) VALUES (?, ?, 'admin', ?) ON CONFLICT(week_start) DO UPDATE SET game_id = excluded.game_id, picked_by = 'admin', t = excluded.t").bind(start, id, now()).run();
  }
  const out = [];
  for (const start of [last, weekStart()]) {
    const cur = await env.DB.prepare("SELECT game_id, picked_by FROM gotw WHERE week_start = ?").bind(start).first();
    out.push({ start, picked: cur ? cur.game_id : null, pickedBy: cur ? cur.picked_by : null, candidates: await gotwCandidates(env, start, 8) });
  }
  return json({ weeks: out });
}
var BK_SKIP = /* @__PURE__ */ new Set(["beta_settings", "beta_expected", "sessions", "visits", "usage", "signup_log", "share_images", "errors", "email_codes", "reset_links", "room_messages", "room_wrong_codes", "turn_alerts", "turn_sent", "sqlite_sequence"]);
var BK_BUDGET = 15e4;
var BK_PAGE = 250;
var bkCell = (v) => v instanceof ArrayBuffer ? { $b64: b64(v) } : Array.isArray(v) ? { $b64: b64(new Uint8Array(v)) } : v;
async function backupStep(env, force = false) {
  if (!env.BACKUPS) return { error: "Backups are not connected." };
  const t = now();
  let st = await env.BACKUPS.get("bk:state", "json");
  if (!st || st.done) {
    if (st && st.done && !force && t - st.started < 20 * 36e5) return st;
    const { results } = await env.DB.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' ORDER BY name").all();
    const tables = results.filter((r) => !BK_SKIP.has(r.name) && !/^(sqlite_|_cf_)/.test(r.name));
    st = {
      id: new Date(t).toISOString().slice(0, 16).replace(/\D/g, ""),
      started: t,
      tables: tables.map((r) => ({ name: r.name, sql: r.sql, rows: 0, rowid: !/WITHOUT ROWID/i.test(r.sql) })),
      ti: 0,
      after: 0,
      chunk: 0,
      bytes: 0,
      done: false
    };
  }
  const ttl = new Date(st.started).getUTCDate() === 1 ? 190 * 86400 : 15 * 86400;
  const parts2 = [];
  let size = 0;
  while (st.ti < st.tables.length && size < BK_BUDGET) {
    const tb = st.tables[st.ti], name = '"' + tb.name.replace(/"/g, '""') + '"';
    const q = tb.rowid ? env.DB.prepare(`SELECT rowid AS __rowid, * FROM ${name} WHERE rowid > ? ORDER BY rowid LIMIT ${BK_PAGE}`).bind(st.after) : env.DB.prepare(`SELECT * FROM ${name} LIMIT ${BK_PAGE} OFFSET ?`).bind(st.after);
    const { results } = await q.all();
    if (results.length) {
      const rows = results.map((r) => {
        const o = {};
        for (const k in r) if (k !== "__rowid") o[k] = bkCell(r[k]);
        return o;
      });
      const text3 = JSON.stringify(rows);
      parts2.push({ table: tb.name, rows });
      size += text3.length;
      tb.rows += rows.length;
      st.after = tb.rowid ? results[results.length - 1].__rowid : st.after + results.length;
    }
    if (results.length < BK_PAGE) {
      st.ti++;
      st.after = 0;
    }
  }
  if (parts2.length) {
    await env.BACKUPS.put(`bk:c:${st.id}:${st.chunk}`, JSON.stringify(parts2), { expirationTtl: ttl });
    st.chunk++;
    st.bytes += size;
  }
  if (st.ti >= st.tables.length) {
    st.done = true;
    st.finished = now();
    const manifest = {
      id: st.id,
      started: st.started,
      finished: st.finished,
      chunks: st.chunk,
      bytes: st.bytes,
      keepDays: ttl / 86400,
      tables: st.tables.map((x) => ({ name: x.name, sql: x.sql, rows: x.rows }))
    };
    await env.BACKUPS.put(`bk:m:${st.id}`, JSON.stringify(manifest), {
      expirationTtl: ttl,
      metadata: { started: st.started, finished: st.finished, chunks: st.chunk, bytes: st.bytes, rows: st.tables.reduce((a, x) => a + x.rows, 0), keepDays: ttl / 86400 }
    });
  }
  await env.BACKUPS.put("bk:state", JSON.stringify(st));
  return st;
}
async function adminBackups(env) {
  if (!env.BACKUPS) return json({ connected: false, backups: [] });
  const [list, st] = await Promise.all([env.BACKUPS.list({ prefix: "bk:m:" }), env.BACKUPS.get("bk:state", "json")]);
  const backups = list.keys.map((k) => ({ id: k.name.slice(5), ...k.metadata || {} })).sort((a, b) => b.started - a.started);
  const progress2 = st && !st.done ? { id: st.id, started: st.started, tables: st.tables.length, tablesDone: st.ti, chunks: st.chunk } : null;
  return json({ connected: true, backups, progress: progress2 });
}
async function adminBackupPart(env, id, part2) {
  if (!env.BACKUPS || !/^\d{12}$/.test(id)) return err("Not found.", 404);
  const v = await env.BACKUPS.get(part2 === null ? `bk:m:${id}` : `bk:c:${id}:${part2}`);
  return v === null ? err("Not found.", 404) : new Response(v, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}
var ERRORS_TABLE = "CREATE TABLE IF NOT EXISTS errors (sig TEXT PRIMARY KEY, kind TEXT NOT NULL, path TEXT, message TEXT NOT NULL, detail TEXT, ua TEXT, user_id INTEGER, count INTEGER NOT NULL, first_t INTEGER NOT NULL, last_t INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0)";
var ERROR_DAYS = 30;
async function errorCleanup(env) {
  await env.DB.prepare(ERRORS_TABLE).run();
  await env.DB.prepare("DELETE FROM errors WHERE last_t < ?").bind(now() - ERROR_DAYS * 864e5).run();
}
async function logError(env, kind, path, message, detail, ua, userId) {
  try {
    if (!env.DB) return;
    message = String(message || "Unknown error").slice(0, 300);
    detail = detail ? String(detail).slice(0, 1500) : null;
    path = String(path || "").replace(/\?.*$/, "").replace(/^\/(play|g|games|tournaments|rooms?|clubs?|duel|beta|api\/(?:rooms|online|games|tournaments|battles|duels|mistakes))\/[^/]+/, "/$1/\u2026").slice(0, 120);
    const sig = (await sha256([kind, path, message].join("|"))).slice(0, 24), t = now();
    await env.DB.prepare(ERRORS_TABLE).run();
    await env.DB.prepare("DELETE FROM errors WHERE last_t < ?").bind(t - ERROR_DAYS * 864e5).run();
    if (kind === "browser") {
      const n = await env.DB.prepare("SELECT SUM(first_t > ?2) AS lately, SUM(sig = ?1) AS known FROM errors WHERE kind = 'browser'").bind(sig, t - 36e5).first();
      if (!n.known && n.lately >= 200) return;
      if (!n.known) await env.DB.prepare("DELETE FROM errors WHERE sig IN (SELECT sig FROM errors WHERE kind = 'browser' ORDER BY last_t DESC LIMIT -1 OFFSET 999)").run();
    }
    await env.DB.prepare(`INSERT INTO errors (sig, kind, path, message, detail, ua, user_id, count, first_t, last_t) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      ON CONFLICT(sig) DO UPDATE SET count = count + 1, last_t = excluded.last_t, detail = excluded.detail, ua = excluded.ua, user_id = excluded.user_id, seen = 0`).bind(sig, kind, path, message, detail, ua ? String(ua).slice(0, 200) : null, userId || null, t, t).run();
  } catch (e) {
    console.log("logError failed", e && e.message);
  }
}
async function browserError(request, env) {
  let b;
  try {
    b = await readJson(request);
  } catch (e) {
    return json({ ok: false });
  }
  const u = await currentUser(request, env).catch(() => null);
  await logError(env, "browser", b.path, b.message, [b.source, b.stack].filter(Boolean).join("\n"), request.headers.get("user-agent"), u && u.id);
  return json({ ok: true });
}
async function adminErrors(env) {
  await env.DB.prepare(ERRORS_TABLE).run();
  const { results } = await env.DB.prepare("SELECT sig, kind, path, message, detail, ua, count, first_t, last_t, seen FROM errors ORDER BY last_t DESC LIMIT 60").all();
  return json({ errors: results, unseen: results.filter((r) => !r.seen).length });
}
async function adminErrorsAction(request, env) {
  await env.DB.prepare(ERRORS_TABLE).run();
  const b = await readJson(request);
  if (b.action === "seen") await env.DB.prepare("UPDATE errors SET seen = 1").run();
  else if (b.action === "clear") await env.DB.prepare("DELETE FROM errors").run();
  return adminErrors(env);
}
var noticesReady = false;
async function ensureNotices(env) {
  if (noticesReady) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS notices (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT, created_at INTEGER NOT NULL, seen_at INTEGER)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_notices_user ON notices(user_id, seen_at)")
  ]);
  noticesReady = true;
}
async function nextNotice(env, user, zone2) {
  await ensureNotices(env);
  if (user.role !== "admin") {
    try {
      await ensurePlanTables(env);
      await ensureReviewed(env);
      proFree(env) ? await freeNotice(env, user.id, now()) : await trialNotice(env, user.id, now(), zone2 || "Asia/Kolkata", FREE_LIMITS);
    } catch (e) {
      await logError(env, "server", "trial notice", e && e.message, e && e.stack);
    }
  }
  return await env.DB.prepare("SELECT id, kind, title, body FROM notices WHERE user_id = ? AND seen_at IS NULL ORDER BY id LIMIT 1").bind(user.id).first() || sparkQuestion(env, user.id);
}
async function sparkSetting(request, env, user) {
  if (request.method === "POST") {
    const { on } = await readJson(request);
    if (typeof on !== "boolean") return err("Bad choice.");
    if (on && !sparkAsks(env)) return err("We don\u2019t use players\u2019 games for Spark any more.", 409);
    await setSparkChoice(env, user.id, on, now());
  }
  return json(await sparkChoice(env, user.id));
}
async function noticeSeen(request, env, user) {
  await ensureNotices(env);
  const id = parseInt((await readJson(request)).id, 10);
  if (!(id > 0)) return err("Bad notice.");
  await env.DB.prepare("UPDATE notices SET seen_at = ? WHERE id = ? AND user_id = ? AND seen_at IS NULL").bind(now(), id, user.id).run();
  return json({ ok: true });
}
var CONTACT_TABLE = "CREATE TABLE IF NOT EXISTS contact_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, user_id INTEGER, name TEXT, reply_to TEXT, topic TEXT, message TEXT NOT NULL, ip_hash TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0)";
var TURNSTILE_SITE_KEY = "0x4AAAAAAG8dFCORg9ngeTNo";
var TURNSTILE_HOSTS = ["checkblitz.com", "www.checkblitz.com"];
async function turnstileProblem(request, env, token, action) {
  if (!env.TURNSTILE_SECRET) return null;
  if (typeof token !== "string" || !token || token.length > 2048) return err("The spam check wasn\u2019t finished. Please reload the page and try again.", 403);
  let r;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      signal: AbortSignal.timeout(1e4),
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: request.headers.get("cf-connecting-ip") || "" })
    });
    r = await res.json();
  } catch (e) {
    console.error("Turnstile: could not reach siteverify", String(e));
    return err("The spam check isn\u2019t answering right now. Please try again in a minute.", 503);
  }
  if (r.success && r.action === action && TURNSTILE_HOSTS.includes(r.hostname)) return null;
  const codes = r["error-codes"] || [];
  console.error("Turnstile: refused", JSON.stringify({ codes, action: r.action, hostname: r.hostname }));
  if (codes.some((c) => c === "invalid-input-secret" || c === "missing-input-secret")) return err("The spam check isn\u2019t set up correctly on our side. Please try again later.", 503);
  return err("The spam check didn\u2019t pass. Please try again.", 403);
}
async function contactPage(res, env) {
  const on = !!env.TURNSTILE_SECRET;
  const r = new Response((await res.text()).replace("__TURNSTILE_KEY__", on ? TURNSTILE_SITE_KEY : ""), res);
  if (on) for (const h of ["Cross-Origin-Opener-Policy", "Cross-Origin-Embedder-Policy"]) r.headers.delete(h);
  return r;
}
async function ticketOf(m) {
  const bytes2 = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`ticket:${m.id}:${m.t}:${m.ip_hash}`)));
  return "CB-" + [...bytes2.slice(0, 6)].map((x) => "23456789BCDFGHJKMNPQRSTVWXZ"[x % 27]).join("");
}
async function contactSend(request, env) {
  const b = await readJson(request);
  if (b.website) return json({ ok: true, reply: contactReply("other", null, String(b.email || "").slice(0, 120)) });
  const message = String(b.message || "").trim();
  if (message.length < 5) return err("Please write a message.");
  if (message.length > 3e3) return err("Please keep your message under 3,000 characters.");
  const replyTo = String(b.email || "").trim().slice(0, 120);
  if (replyTo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyTo)) return err("That email address doesn\u2019t look right.");
  await env.DB.prepare(CONTACT_TABLE).run();
  const ipHash = (await sha256("contact:" + networkOf(request))).slice(0, 32), t = now();
  const topic2 = ["help", "payment", "refund", "bug", "idea", "other"].includes(b.topic) ? b.topic : "other";
  const u = await currentUser(request, env).catch(() => null);
  const sent = async (m) => json({ ok: true, reply: contactReply(topic2, u && u.username, replyTo, await ticketOf(m)) });
  const same2 = "SELECT id, t, ip_hash FROM contact_messages WHERE ip_hash = ? AND t > ? AND topic = ? AND message = ? AND reply_to IS ? AND (user_id IS NULL OR ? IS NULL OR user_id = ?)", sameIs = [ipHash, t - 864e5, topic2, message, replyTo || null, u && u.id, u && u.id];
  const here = await env.DB.prepare(same2).bind(...sameIs).first();
  if (here) {
    if (u) await env.DB.prepare("UPDATE contact_messages SET user_id = ? WHERE id = ? AND user_id IS NULL").bind(u.id, here.id).run();
    return sent(here);
  }
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM contact_messages WHERE ip_hash = ? AND t > ?").bind(ipHash, t - 864e5).first();
  if (n.n >= 5) return err("You\u2019ve sent a lot of messages today. Please try again tomorrow.", 429);
  const spam = await turnstileProblem(request, env, b.turnstile, "contact");
  if (spam) return spam;
  await env.DB.prepare(`INSERT INTO contact_messages (t, user_id, name, reply_to, topic, message, ip_hash) SELECT ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (${same2})`).bind(t, u ? u.id : null, String(b.name || "").trim().slice(0, 80) || null, replyTo || null, topic2, message, ipHash, ...sameIs).run();
  return sent(await env.DB.prepare(same2).bind(...sameIs).first());
}
function thanksFor(m) {
  const said2 = Array.from(m.message.replace(/\s+/g, " ").trim());
  return {
    title: m.topic === "idea" ? "Thank you for your idea! It\u2019s now part of CheckBlitz." : "Thank you for telling us! The problem you wrote about is fixed.",
    quote: "You wrote: \u201C" + (said2.length > 90 ? said2.slice(0, 90).join("").trim() + "\u2026" : said2.join("")) + "\u201D"
  };
}
async function adminMessages(env) {
  await env.DB.prepare(CONTACT_TABLE).run();
  const { results } = await env.DB.prepare(`SELECT m.id, m.t, m.ip_hash, m.name, m.reply_to, m.topic, m.message, m.done, u.username FROM contact_messages m LEFT JOIN users u ON u.id = m.user_id
    ORDER BY m.done > 0, m.t DESC LIMIT 100`).all();
  return json({ emails: await complaintList(env), messages: await Promise.all(results.map(async ({ ip_hash, ...m }) => ({ ...m, ticket: await ticketOf({ ...m, ip_hash }), thanks: thanksFor(m) }))), open: results.filter((m) => !m.done).length });
}
async function adminMessageAction(request, env) {
  await env.DB.prepare(CONTACT_TABLE).run();
  const b = await readJson(request), id = parseInt(b.id, 10);
  if (b.action === "done") await env.DB.prepare("UPDATE contact_messages SET done = 1 WHERE id = ? AND done = 0").bind(id).run();
  else if (b.action === "thank") {
    const m = await env.DB.prepare("SELECT m.topic, m.message, m.done, u.id AS uid FROM contact_messages m LEFT JOIN users u ON u.id = m.user_id WHERE m.id = ?").bind(id).first();
    if (!m) return err("That message is gone.", 404);
    if (!m.uid) return err("This message didn\u2019t come from an account, so there is nobody to show a thank-you to.");
    const note = String(b.note || "").trim();
    if (note.length > 300) return err("Please keep the note under 300 characters.");
    await ensureNotices(env);
    const th = thanksFor(m);
    await env.DB.batch([
      env.DB.prepare("INSERT INTO notices (user_id, kind, title, body, created_at) SELECT user_id, 'fixed', ?, ?, ? FROM contact_messages WHERE id = ? AND done < 2").bind(th.title, th.quote + (note ? "\n" + note : ""), now(), id),
      env.DB.prepare("UPDATE contact_messages SET done = 2 WHERE id = ?").bind(id)
    ]);
  } else if (b.action === "delete") await env.DB.prepare("DELETE FROM contact_messages WHERE id = ?").bind(id).run();
  return adminMessages(env);
}
var worker_default = {
  // An email to complaints@checkblitz.com.
  email: (message, env) => complaintEmail(message, env, { now, hash: async (s) => (await sha256(s)).slice(0, 32), ticketOf, logError }),
  // Cron trigger (see wrangler.jsonc): add finished games from World Championships and other top events.
  async scheduled(event, env, ctx) {
    if (!env.DB) return;
    if (event.cron === REMINDER_CRON) {
      ctx.waitUntil(sendDailyReminders(env).catch((e) => console.log("reminders failed", e && e.message)));
      return;
    }
    ctx.waitUntil(importTopEvents(env).catch((e) => console.log("top-event import failed", e && e.message)));
    ctx.waitUntil(updateNews(env, LICHESS_UA).catch((e) => logError(env, "server", "cron: chess events", e && e.message, e && e.stack)));
    ctx.waitUntil(complaintCleanup(env, now()).catch((e) => logError(env, "server", "cron: complaint emails", e && e.message, e && e.stack)));
    if (resetMode(env)) ctx.waitUntil(resetCleanup(env, now()).catch((e) => logError(env, "server", "cron: reset links", e && e.message, e && e.stack)));
    ctx.waitUntil(errorCleanup(env).catch((e) => console.log("error clean-up failed", e && e.message)));
    ctx.waitUntil(challengeCleanup(env).catch((e) => logError(env, "server", "cron: challenges", e && e.message, e && e.stack)));
    ctx.waitUntil(watchCleanup(env).catch((e) => logError(env, "server", "cron: watchers", e && e.message, e && e.stack)));
    ctx.waitUntil(guestCleanup(env).then(() => duelCleanup(env)).catch((e) => logError(env, "server", "cron: guests", e && e.message, e && e.stack)));
    ctx.waitUntil(turnCleanup(env).catch((e) => logError(env, "server", "cron: alerts", e && e.message, e && e.stack)));
    ctx.waitUntil(roomCleanup(env).catch((e) => logError(env, "server", "cron: rooms", e && e.message, e && e.stack)));
    ctx.waitUntil(ensureNotices(env).then(() => closeSeasons(env, now())).catch((e) => logError(env, "server", "cron: leagues", e && e.message, e && e.stack)));
    ctx.waitUntil(ensureNotices(env).then(() => tellAboutLetters(env, now())).catch((e) => logError(env, "server", "cron: letters", e && e.message, e && e.stack)));
    ctx.waitUntil(backupStep(env).catch((e) => logError(env, "backup", "cron", e && e.message, e && e.stack)));
  },
  async fetch(request, env, ctx) {
    let res;
    try {
      res = await handle(request, env, ctx);
    } catch (e) {
      if (ctx) ctx.waitUntil(logError(env, "server", new URL(request.url).pathname, e && e.message, e && e.stack, request.headers.get("user-agent")));
      const read2 = request.method === "GET" || request.method === "HEAD";
      if (read2 && !new URL(request.url).pathname.startsWith("/api/")) return protect(new Response(restingHtml(), { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "retry-after": "300" } }), "/");
      return new Response("Something went wrong. Please try again in a minute.", { status: 500, headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    res = protect(res, new URL(request.url).pathname);
    try {
      const url = new URL(request.url);
      if (request.method === "GET" && env.DB && ctx && res.status === 200 && !url.pathname.startsWith("/api/") && (res.headers.get("content-type") || "").includes("text/html")) ctx.waitUntil(logVisit(request, env, url).catch(() => {
      }));
    } catch (e) {
    }
    return samePage(request, res);
  }
};
function protect(res, path) {
  if (res.status === 101) return res;
  const r = new Response(res.body, res), h = r.headers;
  h.set("X-Content-Type-Options", "nosniff");
  if (!h.has("Referrer-Policy")) h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  if (path !== "/embed/daily") {
    h.set("X-Frame-Options", "SAMEORIGIN");
    if (!h.has("Content-Security-Policy")) h.set("Content-Security-Policy", "frame-ancestors 'self'");
  }
  return r;
}
async function handle(request, env, ctx, gated) {
  {
    const url = new URL(request.url);
    let path = url.pathname;
    if (!gated && env.DB && BETA().touches(path)) return BETA().gate(request, env, path, () => handle(request, env, ctx, true));
    const host = url.hostname;
    if ((host.endsWith(".workers.dev") || host === "www.checkblitz.com" || host === "checkblitz.com" && url.protocol === "http:") && (request.method === "GET" || request.method === "HEAD")) {
      return Response.redirect("https://checkblitz.com" + url.pathname + url.search, 301);
    }
    {
      const pg = path.match(/^\/api\/public\/game\/(\d+)$/);
      if (pg && env.DB) {
        const g = await env.DB.prepare(`SELECT white, black, result, year, event, moves FROM db_games WHERE id = ? AND source IN ${PUBLIC_SOURCES}`).bind(parseInt(pg[1], 10)).first();
        return g ? json(g) : err("Game not found.", 404);
      }
    }
    if (path.startsWith("/api/")) {
      if (!env.DB) return err("Database not connected.", 503);
      try {
        return await handleApi(request, env, path, ctx);
      } catch (e) {
        if (!(e && e.message === "Expected JSON")) {
          const p = logError(env, "server", path, e && e.message, e && e.stack, request.headers.get("user-agent"));
          if (ctx) ctx.waitUntil(p);
          else await p;
        }
        return e && e.message === "Expected JSON" ? err("Expected JSON.") : err("Something went wrong.", 500);
      }
    }
    if ((path.startsWith("/engine/") || path.startsWith("/data/")) && request.method === "GET") return isolate(await env.ASSETS.fetch(request));
    if (/^\/pieces\/[a-z-]+\/[wb][KQRBNP]\.svg$/.test(path) && request.method === "GET") {
      const r = isolate(await env.ASSETS.fetch(request));
      if (r.ok) r.headers.set("cache-control", "public, max-age=86400");
      return r;
    }
    if ((path === "/manifest.webmanifest" || path === "/sw.js" || /^\/icons\/[a-z0-9-]+\.png$/.test(path)) && request.method === "GET") {
      const r = isolate(await env.ASSETS.fetch(request));
      if (path === "/sw.js") r.headers.set("cache-control", "no-cache");
      if (path === "/manifest.webmanifest") r.headers.set("content-type", "application/manifest+json");
      return r;
    }
    if (/^\/landing\/[a-z-]+\.webp$/.test(path) && request.method === "GET") {
      const r = isolate(await env.ASSETS.fetch(request));
      if (r.ok) r.headers.set("cache-control", "public, max-age=86400");
      return r;
    }
    if (/^\/video\/[a-z0-9-]+\.mp4$/.test(path) && (request.method === "GET" || request.method === "HEAD")) return videoFile(env, request);
    if ((path === "/embed/daily" || path === "/embed") && (request.method === "GET" || request.method === "HEAD")) {
      const res = await env.ASSETS.fetch(new Request(new URL(path === "/embed" ? "/embedinfo" : "/embed", url).toString(), { headers: request.headers }));
      const r = new Response(res.body, res);
      r.headers.set("Cross-Origin-Resource-Policy", "cross-origin");
      if (path === "/embed/daily") {
        r.headers.set("Content-Security-Policy", "frame-ancestors *");
        r.headers.set("Cache-Control", "public, max-age=600");
        r.headers.delete("X-Frame-Options");
      }
      return r;
    }
    if (path === "/sitemap-games.xml" && env.DB) return gamesSitemap(env);
    if (env.DB && (path === "/games" || path === "/games/")) return gamesIndex(env, request);
    if (path === "/islands") return Response.redirect(new URL("/", request.url).toString(), 302);
    if (path === "/videos" || path === "/videos/") return Response.redirect(new URL("/puzzles", request.url).toString(), 302);
    {
      const vm = path.match(/^\/v\/(\d+)$/);
      if (vm && env.DB) return videoPuzzlePage(env, request, parseInt(vm[1], 10));
    }
    {
      const pm = path.match(PP_PAGE);
      if (pm && env.DB && (request.method === "GET" || request.method === "HEAD")) return PP().show(request, env, await currentUser(request, env), pm[1], url.origin);
    }
    {
      const dm = path.match(DU_PAGE);
      if (dm && env.DB && (request.method === "GET" || request.method === "HEAD")) return DU().show(request, env, await currentUser(request, env), dm[1], url.origin);
    }
    {
      const gm = path.match(/^\/games\/(\d+)(?:-[a-z0-9-]*)?$/);
      if (gm && env.DB) return gamePage(env, request, parseInt(gm[1], 10));
    }
    if (path === "/robots.txt") return new Response(`User-agent: *
Allow: /$
Allow: /level$
Allow: /find-my-elo$
Allow: /embed$
Allow: /privacy
Allow: /credits
Allow: /terms$
Allow: /refunds$
Allow: /contact$
Allow: /game-of-the-week$
Allow: /vision$
Allow: /opening-quiz$
Allow: /api/gotw$
Allow: /openings/
Allow: /learn/
Allow: /puzzles$
Allow: /lessons$
Allow: /learning$
Allow: /playing$
Allow: /other$
Allow: /whats-new$
Allow: /school$
Allow: /opening-study$
Allow: /traps$
Allow: /mates$
Allow: /two-minute-lesson$
Allow: /two-players$
Allow: /won-game$
Allow: /story$
Allow: /legends$
Allow: /endgames$
Allow: /endgames/ladder$
Allow: /endgames/tablebase$
Allow: /coords$
Allow: /analysis$
Allow: /games
Allow: /tour$
Allow: /video/
Allow: /v/
Allow: /gif$
Allow: /challenge$
Allow: /data/
Allow: /sitemap.xml
Allow: /pieces/
Allow: /icons/
Allow: /landing/
Disallow: /

Sitemap: ${url.origin}/sitemap.xml
Sitemap: ${url.origin}/sitemap-games.xml
`, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
    if (path === "/sitemap.xml") return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${url.origin}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>
  <url><loc>${url.origin}/privacy</loc><changefreq>yearly</changefreq><priority>0.3</priority></url>
</urlset>
`, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
    const clean3 = path.replace(/\.html$/, "").replace(/\/index$/, "/") || "/";
    if (BETA_PATH.test(path) && env.DB) return BETA().show(request, env, clean3.replace(/(.)\/$/, "$1"));
    if (clean3 === "/year" && request.method === "GET") {
      if (!env.DB) return noDbPage();
      return await currentUser(request, env) ? page(env, request, "/year") : redirect("/login?next=/year");
    }
    if (path === "/openings" || path === "/learn") return Response.redirect(new URL(path + "/", request.url).toString(), 301);
    if (/^\/g\/[A-Za-z0-9_-]{8,20}\.jpg$/.test(path) && request.method === "GET") return env.DB ? shareImage(env, path.slice(3, -4)) : noDbPage();
    if (/^\/g\/[A-Za-z0-9_-]{8,20}$/.test(path) && request.method === "GET") return env.DB ? sharePageWithPreview(await page(env, request, "/share"), env, path.slice(3), url.origin) : noDbPage();
    if (/^\/battle\/[A-Za-z0-9_-]{6,20}$/.test(path) && request.method === "GET") {
      if (!env.DB) return noDbPage();
      const u = await currentUser(request, env);
      return redirect(u ? "/puzzles?battle=" + path.slice(8) : "/login?signup=1&next=" + encodeURIComponent(path));
    }
    if (/^\/tournaments\/[A-Za-z0-9_-]{6,20}$/.test(path) && request.method === "GET") {
      if (!env.DB) return noDbPage();
      const u = await currentUser(request, env);
      return u ? page(env, request, "/tournaments") : redirect("/login?signup=1&next=" + encodeURIComponent(path));
    }
    if (/^\/(room|club)\/[A-Za-z0-9-]{1,20}$|^\/(room|club)s\/[A-Za-z0-9_-]{12}$/.test(path) && request.method === "GET") {
      if (!env.DB) return noDbPage();
      const u = await currentUser(request, env);
      return u ? page(env, request, "/rooms") : redirect("/login?signup=1&next=" + encodeURIComponent(path));
    }
    if (/^\/play\/[A-Za-z0-9_-]{6,20}$/.test(path) && request.method === "GET") {
      if (!env.DB) return noDbPage();
      const u = await currentUser(request, env), id = path.slice(6);
      await ensureExtraTables(env);
      if (!u && !await isLinkGame(env, id) && !await friendGuest(request, env)) return redirect("/login?next=" + encodeURIComponent(path));
      const res = await page(env, request, "/play");
      return u ? res : invitePage(res, env, id, url.origin);
    }
    if (clean3 === "/holiday" && env.DB) return await currentUser(request, env) ? page(env, request, "/holiday") : publicPage(await page(env, request, "/holiday"), url.origin);
    const isPage = clean3 === "/guest" || clean3 === "/" || clean3 === "/board" || clean3 === "/learning" || clean3 === "/playing" || clean3 === "/other" || clean3 === "/whats-new" || clean3 === "/login" || clean3 === "/reset-password" || clean3 === "/admin" || clean3 === "/admin/puzzle" || clean3 === "/stats" || clean3 === "/database" || clean3 === "/bughouse" || clean3 === "/puzzles" || clean3 === "/endgames" || clean3 === "/lessons" || clean3 === "/clock" || clean3 === "/two-players" || clean3 === "/offline" || clean3 === "/profile" || clean3 === "/settings" || clean3 === "/friends" || clean3 === "/rivals" || clean3 === "/coords" || clean3 === "/vision" || clean3 === "/coach" || clean3 === "/coach/ask" || clean3 === "/ladder" || clean3 === "/opening-study" || clean3 === "/traps" || clean3 === "/mates" || clean3 === "/two-minute-lesson" || clean3 === "/won-game" || clean3 === "/puzzle-maker" || clean3 === "/story" || clean3 === "/quests" || clean3 === "/passport" || clean3 === "/legends" || clean3 === "/legends/you" || clean3 === "/games/guess" || clean3 === "/find-my-elo" || clean3 === "/opening-quiz" || clean3 === "/achievements" || clean3 === "/analysis" || clean3 === "/repertoire" || clean3 === "/play" || clean3 === "/tournaments" || clean3 === "/rooms" || clean3 === "/clubs" || clean3 === "/endgames/ladder" || clean3 === "/endgames/tablebase" || clean3 === "/tablebase" || clean3 === "/blindfold" || clean3 === "/tour" || clean3 === "/privacy" || clean3 === "/credits" || clean3 === "/terms" || clean3 === "/refunds" || clean3 === "/contact" || clean3 === "/game-of-the-week" || clean3 === "/report" || clean3 === "/training" || clean3 === "/school" || clean3 === "/pro" || clean3 === "/gif" || clean3 === "/challenge" || clean3 === "/level" || clean3 === "/leaderboard" || clean3 === "/leagues" || clean3 === "/embed" || /^\/(invite|games)(\/|$)/.test(clean3);
    if (!isPage) {
      if (clean3 === "/favicon.ico") return Response.redirect(new URL("/icons/favicon-32.png", request.url).toString(), 302);
      return nothingHere(request);
    }
    if (!env.DB) return noDbPage();
    let user, resting = false;
    try {
      user = await currentUser(request, env);
    } catch (e) {
      if (!GUEST_PAGES.has(clean3) && !OPEN_PAGES.has(clean3)) throw e;
      user = null;
      resting = true;
      if (ctx) ctx.waitUntil(logError(env, "server", path, e && e.message, e && e.stack, request.headers.get("user-agent")).catch(() => {
      }));
    }
    if (clean3 === "/login") {
      const nx = url.searchParams.get("next");
      return user ? redirect(nx && /^\/[A-Za-z0-9/_?=&%.,+~-]*$/.test(nx) && !nx.startsWith("//") ? nx : "/") : withGoogle(env, await page(env, request, "/login"));
    }
    if (clean3 === "/reset-password") return resetMode(env) ? withGoogle(env, await page(env, request, "/login")) : redirect("/login");
    if (clean3 === "/tour") return publicPage(await page(env, request, "/tour"), url.origin);
    if (clean3 === "/credits") return publicPage(await page(env, request, "/credits"), url.origin);
    if (clean3 === "/contact") return contactPage(await publicPage(await page(env, request, clean3), url.origin), env);
    if (clean3 === "/terms" || clean3 === "/refunds" || clean3 === "/privacy") return sparkWords(env, await mailWords(env, await sellerWords(env, await payWords(env, await freeWords(env, await publicPage(await page(env, request, clean3), url.origin))))));
    if (clean3 === "/game-of-the-week") return publicPage(await page(env, request, "/gotw"), url.origin);
    if (clean3 === "/guest") {
      const keep = new URLSearchParams();
      for (const k of ["practice", "fen", "side", "strength", "coach", "ladder", "findelo"]) if (url.searchParams.get(k)) keep.set(k, url.searchParams.get(k).slice(0, 120));
      const side = ["/learning", "/playing"].find((p) => p === url.searchParams.get("to"));
      const to = side || "/board" + (keep.toString() ? "?" + keep.toString() : "");
      return user ? redirect(to) : new Response(null, { status: 302, headers: { location: to, "set-cookie": GUEST_COOKIE } });
    }
    const inv = clean3.match(/^\/invite\/([A-Za-z0-9_-]{3,20})$/);
    if (inv) return new Response(null, { status: 302, headers: { location: user ? "/" : "/login?signup=1&ref=" + inv[1], "set-cookie": `cb_ref=${inv[1]}; Path=/; Max-Age=2592000; SameSite=Lax; Secure` } });
    const guest = resting || !user && getCookie(request, "cb_guest") === "1";
    if (clean3 === "/" && BOARD_LINK.test(url.search)) return redirect("/board" + url.search);
    if (!user && clean3 === "/" && !guest) return publicPage(await page(env, request, "/welcome"), url.origin);
    if (clean3 === "/gif") return page(env, request, "/gif");
    if (!user && !GUEST_PAGES.has(clean3)) return redirect("/login?next=" + encodeURIComponent(clean3 + url.search));
    if (clean3 === "/admin") return user.role === "admin" ? page(env, request, "/admin") : redirect("/");
    if (clean3 === "/admin/puzzle") return user.role === "admin" ? page(env, request, "/post") : redirect("/");
    if (clean3 === "/stats") return page(env, request, "/stats");
    if (clean3 === "/database") return page(env, request, "/database");
    if (clean3 === "/bughouse") return page(env, request, "/bughouse");
    if (clean3 === "/puzzles") return page(env, request, "/puzzles");
    if (clean3 === "/puzzle-maker") return page(env, request, "/puzzle-maker");
    if (clean3 === "/endgames/ladder") return page(env, request, "/endgame-ladder");
    if (clean3 === "/endgames/tablebase") return page(env, request, "/tablebase");
    if (clean3 === "/tablebase") return redirect("/endgames/tablebase" + new URL(request.url).search);
    if (clean3 === "/endgames") return page(env, request, "/endgames");
    if (clean3 === "/lessons") return page(env, request, "/lessons");
    if (clean3 === "/clock") return page(env, request, "/clock");
    if (clean3 === "/two-players") return page(env, request, "/two-players");
    if (clean3 === "/offline") return page(env, request, "/offline");
    if (clean3 === "/profile") return page(env, request, "/profile");
    if (clean3 === "/settings") return withGoogle(env, await page(env, request, "/settings"));
    if (clean3 === "/friends") return page(env, request, "/friends");
    if (clean3 === "/rivals") return page(env, request, "/rivals");
    if (clean3 === "/coords") return page(env, request, "/coords");
    if (clean3 === "/vision") return page(env, request, "/vision");
    if (clean3 === "/coach") return page(env, request, "/coach");
    if (clean3 === "/coach/ask") return page(env, request, "/ask-coach");
    if (clean3 === "/ladder") return page(env, request, "/ladder");
    if (clean3 === "/story") return page(env, request, "/story");
    if (clean3 === "/quests") return page(env, request, "/quests");
    if (clean3 === "/passport") return page(env, request, "/passport");
    if (clean3 === "/legends") return page(env, request, "/legends");
    if (clean3 === "/legends/you") return page(env, request, "/past-self");
    if (clean3 === "/games/guess") return page(env, request, "/guess");
    if (clean3 === "/find-my-elo") return page(env, request, "/find-my-elo");
    if (clean3 === "/opening-quiz") return page(env, request, "/quiz");
    if (clean3 === "/achievements") return page(env, request, "/achievements");
    if (clean3 === "/blindfold") return page(env, request, "/blindfold");
    if (clean3 === "/report") return page(env, request, "/report");
    if (clean3 === "/training") return page(env, request, "/training");
    if (clean3 === "/school") return freeWords(env, await page(env, request, "/school"));
    if (clean3 === "/opening-study") return page(env, request, "/opening-study");
    if (clean3 === "/traps") return page(env, request, "/traps");
    if (clean3 === "/mates") return page(env, request, "/mates");
    if (clean3 === "/two-minute-lesson") return page(env, request, "/two-minute-lesson");
    if (clean3 === "/won-game") return page(env, request, "/won-game");
    if (clean3 === "/pro") {
      const r = await payWords(env, await freeWords(env, await page(env, request, "/pro")));
      r.headers.delete("x-page-version");
      if (paymentsOn(env)) for (const h of ["Cross-Origin-Opener-Policy", "Cross-Origin-Embedder-Policy"]) r.headers.delete(h);
      return r;
    }
    if (clean3 === "/challenge") return page(env, request, "/challenge");
    if (clean3 === "/level") return page(env, request, "/level");
    if (clean3 === "/leaderboard") return page(env, request, "/leaderboard");
    if (clean3 === "/leagues") return page(env, request, "/leagues");
    if (clean3 === "/board") return page(env, request, "/");
    if (clean3 === "/learning" || clean3 === "/playing" || clean3 === "/other" || clean3 === "/whats-new") {
      const r = await page(env, request, clean3);
      if (!user && !guest) r.headers.append("set-cookie", GUEST_COOKIE);
      return r;
    }
    if (clean3 === "/analysis") return page(env, request, "/analysis");
    if (clean3 === "/repertoire") return page(env, request, "/repertoire");
    if (clean3 === "/play") return page(env, request, "/play");
    if (clean3 === "/tournaments") return page(env, request, "/tournaments");
    if (clean3 === "/rooms" || clean3 === "/clubs") return page(env, request, "/rooms");
    return page(env, request, "/home");
  }
}
export {
  worker_default as default
};
