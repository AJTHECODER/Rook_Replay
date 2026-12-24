// Which puzzle belongs to which day: for the Puzzles page, the owner's page with the pictures to post and
// tools/check-daily.mjs. src/minipuzzle.js has the same rule for the box on other websites. Links to a day are posted on
// YouTube, so a change here, or in the puzzle files, would make old links open a different puzzle: tests/post.spec.mjs
// watches for that.
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function addDays(key, n) { const d = new Date(key + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export const isDay = key => { const t = /^20\d\d-\d\d-\d\d$/.test(key || '') ? Date.parse(key + 'T00:00:00Z') : NaN; return !isNaN(t) && new Date(t).toISOString().slice(0, 10) === key; };
// A day that has begun somewhere on Earth: a link posted in India at midnight also works in America, where it is
// still the day before, and nobody can look further ahead than that.
export const hasBegun = key => isDay(key) && key <= new Date(Date.now() + 14 * 3600000).toISOString().slice(0, 10);

// loadBand(rating) gives the puzzles of one file, with their moves in a list.
export async function puzzleOf(key, loadBand) {
  let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const list = (await loadBand(1300 + (h % 6) * 100)).filter(p => p.moves.length >= 4); // rated 1300 to 1899
  return list[h % list.length];
}
