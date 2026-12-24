// The speaker button at the top of the pages, and its script (src/music.js). It goes where a page has <!--MUSIC-->.
import { createHash } from 'crypto';
import { readFileSync } from 'fs';

const read = f => readFileSync(new URL('../src/' + f, import.meta.url));
// The number in the address changes with the tune, so nobody keeps an old one.
const FILE = '/data/music/home.mp3?v=' + createHash('sha256').update(read('music/home.mp3')).digest('hex').slice(0, 10);
const HTML = `<div id="cb-music" hidden>
<button id="music-btn" type="button" aria-label="Music" title="Music" aria-pressed="false" aria-expanded="false" aria-controls="music-panel"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z" fill="currentColor"/><path class="on" d="M15.5 9a4.2 4.2 0 0 1 0 6M18.3 6.2a8.2 8.2 0 0 1 0 11.6"/><path class="off" d="M16 9.5l5 5M21 9.5l-5 5"/></svg></button>
<div id="music-panel" hidden><div class="vol"><button id="music-less" type="button" aria-label="Quieter" title="Quieter">−</button><input id="music-vol" type="range" min="0" max="100" step="5" aria-label="Music volume"><button id="music-more" type="button" aria-label="Louder" title="Louder">+</button></div>
<label><input id="music-all" type="checkbox"><span>Play music all the time</span></label><p>Also during games and puzzles</p></div>
</div>
<script>
${read('music.js').toString().replace('__MUSIC__', FILE)}</script>`;
export const withMusic = html => html.replace('<!--MUSIC-->', () => HTML);
