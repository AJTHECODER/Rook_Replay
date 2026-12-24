// The site's own Stockfish, run in Node: for fitting and testing Find my Elo (see README.md).
import { spawn } from 'child_process';
import { createInterface } from 'readline';
import { fileURLToPath } from 'url';

const FILE = fileURLToPath(new URL('../node_modules/stockfish/bin/stockfish-19-lite-single.js', import.meta.url));
export class Engine {
  constructor() { this.p = spawn('node', [FILE], { stdio: ['pipe', 'pipe', 'ignore'] }); createInterface({ input: this.p.stdout }).on('line', l => this.on && this.on(l)); }
  send(s) { this.p.stdin.write(s + '\n'); }
  wait(start) { return new Promise(r => { this.on = l => { if (l.startsWith(start)) { this.on = null; r(); } }; }); }
  async init(options) {
    this.send('uci'); await this.wait('uciok');
    for (const k in options) this.send(`setoption name ${k} value ${options[k]}`);
    this.send('isready'); await this.wait('readyok');
  }
  // -> { bestmove, lines: [{ score: { type, value }, pv }] }
  search(fen, go) {
    return new Promise(done => {
      const lines = new Map();
      this.on = l => {
        const t = l.split(' ');
        if (t[0] === 'info' && t.includes('pv') && !l.includes('bound')) {
          const i = t.indexOf('score');
          lines.set(+t[t.indexOf('multipv') + 1] || 1, { score: { type: t[i + 1], value: +t[i + 2] }, pv: t.slice(t.indexOf('pv') + 1) });
        } else if (t[0] === 'bestmove') { this.on = null; done({ bestmove: t[1], lines: [...lines.entries()].sort((a, b) => a[0] - b[0]).map(x => x[1]) }); }
      };
      this.send('position fen ' + fen); this.send('go ' + go);
    });
  }
  quit() { this.p.kill(); }
}
