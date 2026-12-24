// tools/load-src.mjs for the tests, with the packages of this folder: the automatic checks don't install those of tools/.
import { build } from 'esbuild';
import { fileURLToPath } from 'url';
export async function loadSrc(name) {
  const r = await build({ entryPoints: [fileURLToPath(new URL('../src/' + name, import.meta.url))], bundle: true, format: 'esm', write: false, loader: { '.json': 'json' }, nodePaths: [fileURLToPath(new URL('./node_modules', import.meta.url))] });
  return import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'));
}
