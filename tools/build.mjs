import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync } from 'fs';

// Bundle a page script and inline it into its HTML template.
async function page(entry, template, out) {
  const res = await build({
    entryPoints: ['../src/' + entry], bundle: true, format: 'iife', minify: true, write: false,
    target: ['es2020'], loader: { '.json': 'json' },
    nodePaths: [new URL('./node_modules', import.meta.url).pathname],
  });
  const js = res.outputFiles[0].text;
  if (/<\/script/i.test(js)) throw new Error(entry + ' contains </script');
  const html = readFileSync('../src/' + template, 'utf8').replace('/*__APP__*/', () => js);
  writeFileSync('../public/' + out, html);
  console.log(out, (html.length / 1024).toFixed(0), 'KB');
}

mkdirSync('../public', { recursive: true });
await page('app.js', 'template.html', 'index.html');
await page('database.js', 'database.html', 'database.html');
await page('bughouse.js', 'bughouse.html', 'bughouse.html');
await page('puzzles.js', 'puzzles.html', 'puzzles.html');
await page('endgames.js', 'endgames.html', 'endgames.html');
for (const f of ['login.html', 'admin.html', 'stats.html']) writeFileSync('../public/' + f, readFileSync('../src/' + f, 'utf8'));
writeFileSync('../public/_worker.js', readFileSync('../src/worker.js', 'utf8'));
mkdirSync('../public/engine', { recursive: true });
for (const f of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) copyFileSync('node_modules/stockfish/bin/' + f, '../public/engine/' + f);
mkdirSync('../public/engine/fairy', { recursive: true });
for (const f of ['stockfish.js', 'stockfish.wasm', 'stockfish.worker.js']) copyFileSync('node_modules/fairy-stockfish-nnue.wasm/' + f, '../public/engine/fairy/' + f);
mkdirSync('../public/data', { recursive: true });
copyFileSync('../src/openings-data.json', '../public/data/openings.json');
copyFileSync('../src/famous-games.json', '../public/data/famous.json');
mkdirSync('../public/data/puzzles', { recursive: true });
for (const f of readdirSync('../src/puzzle-data')) copyFileSync('../src/puzzle-data/' + f, '../public/data/puzzles/' + f);
