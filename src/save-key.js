// A finished game is sent with a key of its own. When the answer is lost and the page tries again, the key is the same,
// so the server keeps the game once.
export const newSaveKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
// The same key for the same game. Four numbers of 32 bits (cyrb128).
export function saveKeyFor(...what) {
  const h = [1779033703, 3144134277, 1013904242, 2773480762];
  const by = [597399067, 2869860233, 951274213, 2716044179], text = what.join('|');
  const mix = () => { for (let j = 0; j < 4; j++) h[j] = h[(j + 1) % 4] ^ Math.imul(h[j] ^ (h[j] >>> 15), by[j]); };
  for (let i = 0; i < text.length; i++) { const k = text.charCodeAt(i); for (let j = 0; j < 4; j++) h[j] = h[(j + 1) % 4] ^ Math.imul(h[j] ^ k, by[j]); } // one after the other: all four at once forgets the start of a long text, and with it which game this is
  mix(); mix();
  return h.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
