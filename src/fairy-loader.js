// Loads Fairy-Stockfish (the engine for the chess variants and Bughouse).
// It runs in several threads, and if one of its helper files does not arrive the engine never reports an
// error: it just stays silent. So the files are fetched first, starting has a time limit, and a failed
// start is tried once more with fresh copies of the files.
const DIR = '/engine/fairy/';
const FILES = ['stockfish.js', 'stockfish.worker.js', 'stockfish.wasm'];
const START_LIMIT = 12000; // ms to start once the files are here

const withLimit = (promise, ms, what) => {
  let timer;
  const limit = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(what)), ms); });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
};

async function fetchFiles(fresh) {
  if (fresh && 'caches' in window) {
    // Drop the offline cache's copies, in case one of them is the problem.
    try {
      for (const k of await caches.keys()) {
        const c = await caches.open(k);
        await Promise.all(FILES.map(f => c.delete(DIR + f)));
      }
    } catch (e) { /* no offline cache */ }
  }
  await Promise.all(FILES.map(async f => {
    const r = await fetch(DIR + f, fresh ? { cache: 'reload' } : {});
    if (!r.ok) throw new Error(`${f} answered ${r.status}`);
    await r.arrayBuffer();
  }));
}

function loadScript() {
  if (window.Stockfish) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = DIR + 'stockfish.js';
    s.onload = res;
    s.onerror = () => { s.remove(); rej(new Error('stockfish.js did not load')); };
    document.head.appendChild(s);
  });
}

async function attempt(fresh) {
  await fetchFiles(fresh);
  await loadScript();
  return withLimit(startEngine(), START_LIMIT, 'the engine did not start in time');
}
// The engine asks to be allowed up to 2 GB (it uses far less). Some iPhones refuse that, so ask for less until one is accepted.
function engineMemory() {
  for (const maximum of [32768, 16384, 8192, 4096]) {
    try { return new WebAssembly.Memory({ initial: 2048, maximum, shared: true }); } catch (e) { /* try less */ }
  }
  return null;
}
// Ready only once it answers: the module can load while the threads behind it are dead.
async function startEngine() {
  const opts = { locateFile: f => DIR + f }, wasmMemory = engineMemory();
  if (wasmMemory) opts.wasmMemory = wasmMemory;
  const mod = await window.Stockfish(opts);
  await new Promise(res => {
    const onLine = line => { if (String(line).startsWith('readyok')) { mod.removeMessageListener(onLine); res(); } };
    mod.addMessageListener(onLine);
    mod.postMessage('isready');
  });
  return mod;
}

// Failures go to the site's error list (admin page), so they can be seen without a visitor reporting them.
function reportFailure(message) {
  try {
    fetch('/api/errors', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: location.pathname, message: ('Variant engine: ' + message).slice(0, 300), source: '', stack: '' }) }).catch(() => {});
  } catch (e) { /* offline */ }
}

// The stand-in for browsers where Fairy-Stockfish can't run: multi-variant Stockfish 10 in one plain worker.
// It knows every variant on the site except Bughouse.
export function loadSimpleVariantEngine() {
  const worker = new Worker('/engine/variants/stockfish.wasm.js');
  const answered = new Promise((res, rej) => {
    worker.onmessage = e => { if (String(e.data).startsWith('readyok')) res(worker); };
    worker.onerror = () => rej(new Error('the stand-in engine did not load'));
    worker.postMessage('isready');
  });
  return withLimit(answered, 60000, 'the stand-in engine did not start in time').catch(e => {
    worker.terminate();
    reportFailure(String((e && e.message) || e));
    throw e;
  });
}

export async function loadFairy() {
  try {
    if (typeof crossOriginIsolated !== 'undefined' && !crossOriginIsolated) throw new Error('page is not cross-origin isolated');
    try { return await attempt(false); }
    catch (e) { return await attempt(true); }
  } catch (e) {
    reportFailure(String((e && e.message) || e));
    throw e;
  }
}
