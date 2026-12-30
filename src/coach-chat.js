// The free chat on /coach/ask: a small open language model that runs in the player's own browser, for questions about chess that the library
// (src/coach-library.js) has no answer for. Only for players who download it themselves. The question is answered on the device.
// The program is wllama (llama.cpp for browsers, public/engine/talk); the model is Qwen2.5 0.5B Instruct, from Hugging Face, always the same version.
import { LIBRARY, find } from './coach-know.js';
import { roomTextProblem as rude } from './text-check.js';

export const MB = 398;
const MODEL = 'https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF/resolve/41ba88dbac95fed2528c92514c131d73eb5a174b/Qwen2.5-0.5B-Instruct-Q4_K_M.gguf';
const HERE = '/engine/talk/', KEY = 'cb-coach-chat', TRY = 'cb-coach-chat-try';
const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, put = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };

// Not offered yet (31 December 2026): in tests it was often wrong. To offer it: true here, the lines about it in tools/build.mjs, and a word about it in
// src/privacy.html (Hugging Face sees the network address of who downloads it) and src/credits.html (wllama and llama.cpp: MIT, Qwen2.5: Apache 2.0).
export const OFFERED = false;
export const chatOn = () => OFFERED && get(KEY) === '1';
// The page was closed by the browser while the model was starting: this device has too little memory for it.
export const crashed = () => { const t = +get(TRY); return !!t && Date.now() - t > 2000; };
export const possible = () => OFFERED && typeof WebAssembly === 'object' && !!(navigator.storage && navigator.storage.getDirectory);
export async function room() { try { const { quota, usage } = await navigator.storage.estimate(); return quota - usage > (MB + 60) * 1e6; } catch (e) { return true; } }

let talk = null, starting = null, stopLoad = null;
const program = () => import(/* the file itself, not part of this page */ HERE + 'wllama.js');
async function make() {
  const { Wllama } = await program(), w = new Wllama({ default: HERE + 'wllama.wasm' }, { suppressNativeLog: true });
  w.setCompat({ wasm: HERE + 'wllama-safari.wasm' });
  return w;
}
// Downloads it the first time, and starts it. tell(part): 0 to 1 while it downloads.
export function start(tell = () => {}) {
  if (talk) return Promise.resolve();
  if (starting) return starting;
  stopLoad = new AbortController();
  starting = (async () => {
    const load = async more => { const w = await make(); try { await w.loadModelFromUrl(MODEL, { n_ctx: 1536, signal: stopLoad.signal, progressCallback: p => { tell(p.total ? p.loaded / p.total : 0); if (p.total && p.loaded >= p.total) put(TRY, String(Date.now())); }, ...more }); return w; } catch (e) { try { await w.exit(); } catch (x) {} throw e; } };
    if (chatOn()) put(TRY, String(Date.now()));
    try { talk = await load({}); } catch (e) { if (stopLoad.signal.aborted || /network|fetch|quota/i.test(e && (e.name + e.message))) throw e; talk = await load({ n_gpu_layers: 0 }); } // a graphics card that can't do it
    put(KEY, '1'); put(TRY, null);
    if (navigator.storage.persist) navigator.storage.persist().catch(() => {});
  })().catch(e => { put(TRY, null); throw e; }).finally(() => { starting = null; });
  return starting;
}
export const cancel = () => { if (stopLoad) stopLoad.abort(); };
export async function remove() {
  put(KEY, null); put(TRY, null);
  if (talk) { try { await talk.exit(); } catch (e) {} talk = null; }
  const { ModelManager } = await program(); await new ModelManager().clear();
}

// ------------------------------------------------------------ asking
const RULES = 'You are a friendly chess coach. Answer in 2 or 3 short, simple sentences. Use the facts. If the facts do not answer the question, say that you are not sure. Never write chess moves, names, dates or numbers that are not in the facts. Talk only about chess.';
export const factsFor = q => find(q).filter(x => x.score >= 0.2).slice(0, 3).map(x => `${x.e.title}: ${x.e.text}`);
const MOVE = /\b(?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|[a-h][1-8]|O-O(?:-O)?)\b[+#]?/g;
const KNOWN = new Set('White Black White’s Black’s Chess Checkmate King Queen Rook Bishop Knight Pawn Kings Queens Rooks Bishops Knights Pawns I'.split(' ')), same = s => String(s).replace(/['’]/g, '’').replace(/’s$/, '');
// The model makes things up when it doesn't know. Every sentence with a move, a number or a name that is not in the facts or the question is left out.
export function sift(reply, facts, question) {
  const given = same(facts.join(' ') + ' ' + question), low = given.toLowerCase(), has = w => low.includes(same(w).toLowerCase());
  const fine = String(reply).replace(/[*_#`<>]/g, '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+(?=[A-Z“"])/).filter(s => {
    if (!/[.!?]["”]?$/.test(s)) return false; // cut off in the middle
    if ((s.match(MOVE) || []).some(m => !given.includes(m.replace(/[+#]$/, '')))) return false;
    if ((s.replace(MOVE, ' ').match(/\d[\d.,]*\d|\d/g) || []).some(n => !low.includes(n))) return false;
    return !(s.replace(/^["“]?\S+/, '').match(/(?<![.!?:]\s)\b[A-Z][\p{L}’'-]+/gu) || []).some(w => !KNOWN.has(w) && !has(w));
  });
  const text = fine.slice(0, 4).join(' ');
  return text.length < 12 || /not sure|(do|does) not (say|mention|answer)|as an ai|language model/i.test(text) || rude(text) ? null : text;
}
// The answer, or null when there is none worth showing.
export async function chat(question) {
  await start();
  const facts = factsFor(question), r = await talk.createChatCompletion({ messages: [{ role: 'system', content: RULES }, { role: 'user', content: `Facts:\n${facts.join('\n') || 'none'}\n\nQuestion: ${question}` }], max_tokens: 130, temperature: 0.2 });
  return sift(r.choices[0].message.content, facts, question);
}
export const answers = LIBRARY.length;
