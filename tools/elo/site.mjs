// The bots' rules and Find my Elo's sums, as the site has them, for use in Node.
import { readFileSync } from 'fs';
import { build } from 'esbuild';

export const src = f => new URL('../../src/' + f, import.meta.url).pathname;
// A few of the bots' rules live inside app.js, which only runs in a browser: take them out of it.
const app = readFileSync(src('app.js'), 'utf8'), names = ['finishMode', 'nonMatingMove', 'obviousMoves', 'isEndgame', 'opponentBareKing'];
const cut = n => { const i = app.indexOf(`function ${n}(`); return app.slice(i, app.indexOf('\n}\n', i) + 3); };
const { outputFiles } = await build({ bundle: true, write: false, format: 'esm', nodePaths: [new URL('../node_modules', import.meta.url).pathname], stdin: { resolveDir: src(''), contents: `
  import { attacks } from 'chessops/attacks'; import { parseUci, makeUci } from 'chessops/util';
  const VALUES = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 }, HARD_MATE_ELO = 1500, state = { variant: 'standard' };
  ${names.map(cut).join('\n')}
  export { ${names.join(', ')} };
  export * from './sacrifice.js'; export * from './elo-find.js';` } });
export const S = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
