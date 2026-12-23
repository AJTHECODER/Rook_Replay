// Stockfish for the checks in this folder.
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { makeUci } from 'chessops/util';

export class Engine {
  constructor() {
    this.p = spawn('node', [fileURLToPath(new URL('../public/engine/stockfish-19-lite-single.js', import.meta.url))], { stdio: ['pipe', 'pipe', 'inherit'] });
    let buf = '';
    this.p.stdout.on('data', d => { buf += d; for (let i; (i = buf.indexOf('\n')) >= 0; buf = buf.slice(i + 1)) if (this.line) this.line(buf.slice(0, i)); });
  }
  send(s) { this.p.stdin.write(s + '\n'); }
  ready() { return new Promise(res => { this.line = l => { if (l.startsWith('readyok')) res(this); }; this.send('uci'); this.send('isready'); }); }
  // The n best moves: centipawns for the side to move (a mate is 10000 minus the moves to it) and the line.
  best(fen, depth, n = 1) {
    return new Promise(res => {
      const list = [];
      this.line = l => {
        const m = l.match(/multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)/);
        if (m) list[m[1] - 1] = { score: m[2] === 'cp' ? +m[3] : m[3] > 0 ? 10000 - m[3] : -10000 - m[3], pv: m[4].trim().split(' ') };
        if (l.startsWith('bestmove')) res(list);
      };
      this.send('setoption name MultiPV value ' + n); this.send('position fen ' + fen); this.send(`go depth ${depth} movetime 8000`);
    });
  }
}
// A move as people write it: castling is the king's two steps (chessops writes king takes rook).
export function uciOf(pos, m) {
  const u = makeUci(m), k = pos.board.get(m.from), t = k.role === 'king' && pos.board.get(m.to);
  return t && t.color === k.color ? u.slice(0, 2) + (m.to > m.from ? 'g' : 'c') + u[1] : u;
}
