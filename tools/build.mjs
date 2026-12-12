import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';

const app = await build({
  entryPoints: ['../src/app.js'], bundle: true, format: 'iife', minify: true, write: false,
  target: ['es2020'], loader: { '.json': 'json' },
});
const appJs = app.outputFiles[0].text;
const sf = readFileSync('node_modules/stockfish/src/stockfish.asm.js', 'utf8');
for (const [name, s] of [['app', appJs], ['stockfish', sf]]) {
  if (/<\/script/i.test(s)) throw new Error(name + ' contains </script');
}
let html = readFileSync('../src/template.html', 'utf8');
html = html.replace('/*__STOCKFISH__*/', () => sf).replace('/*__APP__*/', () => appJs);
mkdirSync('../public', { recursive: true });
writeFileSync('../public/index.html', html);
for (const f of ['login.html', 'admin.html']) writeFileSync('../public/' + f, readFileSync('../src/' + f, 'utf8'));
writeFileSync('../public/_worker.js', readFileSync('../src/worker.js', 'utf8'));
console.log('index.html', (html.length / 1024).toFixed(0), 'KB');
