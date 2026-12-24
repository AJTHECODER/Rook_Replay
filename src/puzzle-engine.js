// Stockfish for the puzzle maker: one question at a time, answered with a list of moves, best first.
export function readLines(want) { // collects the engine's output for one question
  const byDepth = new Map();
  return {
    add(l) {
      const m = l.match(/ depth (\d+) .*?multipv (\d+) score (cp|mate) (-?\d+)(.*?) pv (.+)/);
      if (!m || m[5].includes('bound')) return;
      const pv = m[6].trim().split(' '), d = byDepth.get(+m[1]) || byDepth.set(+m[1], []).get(+m[1]);
      d[m[2] - 1] = { uci: pv[0], pv, [m[3]]: +m[4] };
    },
    // The deepest look that was finished, so that moves are only compared with moves looked at as deeply.
    result() {
      const depths = [...byDepth.keys()].sort((a, b) => b - a), full = d => byDepth.get(d).filter(Boolean).length;
      const most = Math.min(want, Math.max(0, ...depths.map(full)));
      const d = depths.find(x => full(x) >= most && most > 0);
      return d === undefined ? [] : byDepth.get(d);
    },
  };
}
export const commands = (fen, { lines = 1, ms = 3000, only }) => ['setoption name MultiPV value ' + lines, 'position fen ' + fen, `go depth 22 movetime ${ms}` + (only ? ' searchmoves ' + only.join(' ') : '')];

export function browserEngine() {
  let w = null, waiting = null;
  const stop = why => { if (w) w.terminate(); w = null; if (waiting) { const x = waiting; waiting = null; clearTimeout(x.timer); x.fail(new Error(why)); } };
  function start() {
    w = new Worker('/engine/stockfish-19-lite-single.js');
    w.onerror = () => stop('The checker could not start.');
    w.onmessage = e => {
      const l = String(e.data); if (!waiting) return;
      if (!l.startsWith('bestmove')) { waiting.got.add(l); return; }
      const x = waiting, list = x.got.result(); waiting = null; clearTimeout(x.timer);
      if (list.length) x.ok(list); else x.fail(new Error('The checker gave no answer.'));
    };
    w.postMessage('uci');
  }
  return {
    ask: (fen, o) => new Promise((ok, fail) => {
      if (!w) start();
      // The first question also waits for the engine to load.
      waiting = { ok, fail, got: readLines(o.lines || 1), timer: setTimeout(() => stop('The checker took too long.'), (o.ms || 3000) + 45000) };
      for (const c of commands(fen, o)) w.postMessage(c);
    }),
    stop: () => stop('stopped'),
  };
}
