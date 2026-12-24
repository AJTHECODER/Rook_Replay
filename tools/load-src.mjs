// Loads a file of src/ in Node, with the packages of this folder (src/ has none of its own).
import { build } from 'esbuild';
import { fileURLToPath } from 'url';
export async function loadSrc(name) {
  const r = await build({ entryPoints: [fileURLToPath(new URL('../src/' + name, import.meta.url))], bundle: true, format: 'esm', write: false, loader: { '.json': 'json' }, nodePaths: [fileURLToPath(new URL('./node_modules', import.meta.url))] });
  return import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'));
}
