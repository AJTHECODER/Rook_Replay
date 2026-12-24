// A finished game is sent with a key of its own. When the answer is lost and the page tries again, the key is the same,
// so the server keeps the game once.
export const newSaveKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
