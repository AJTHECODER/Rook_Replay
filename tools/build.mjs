import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'fs';

const app = await build({
  entryPoints: ['../src/app.js'], bundle: true, format: 'iife', minify: true, write: false,
  target: ['es2020'], loader: { '.json': 'json' },
  nodePaths: [new URL('./node_modules', import.meta.url).pathname],
});
const appJs = app.outputFiles[0].text;
for (const [name, s] of [['app', appJs]]) {
  if (/<\/script/i.test(s)) throw new Error(name + ' contains </script');
}
let html = readFileSync('../src/template.html', 'utf8');
html = html.replace('/*__APP__*/', () => appJs);
mkdirSync('../public', { recursive: true });
writeFileSync('../public/index.html', html);
for (const f of ['login.html', 'admin.html', 'stats.html']) writeFileSync('../public/' + f, readFileSync('../src/' + f, 'utf8'));
writeFileSync('../public/_worker.js', readFileSync('../src/worker.js', 'utf8'));
console.log('index.html', (html.length / 1024).toFixed(0), 'KB');
mkdirSync('../public/engine', { recursive: true });
for (const f of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) copyFileSync('node_modules/stockfish/bin/' + f, '../public/engine/' + f);
mkdirSync('../public/engine/fairy', { recursive: true });
for (const f of ['stockfish.js', 'stockfish.wasm', 'stockfish.worker.js']) copyFileSync('node_modules/fairy-stockfish-nnue.wasm/' + f, '../public/engine/fairy/' + f);
