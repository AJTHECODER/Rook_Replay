// Lets players hear a set of move sounds when they pick it in the account menu (src/nav.html), on any page.
// tools/build.mjs makes this a file of its own, which the menu fetches when "Pieces and colours" is opened.
import { audioContext } from './sound.js';
import { SOUND_KINDS, soundSet, startSound } from './sound-sets.js';

const STARTS = [0, .5, 1.05, 1.8]; // a move, a capture, a check and the end of a game
let playing = [];
export function stop() { for (const s of playing) s.stop(); playing = []; }
// volume: 0 to 1
export function preview(set, volume) {
  stop();
  const ctx = audioContext(); if (!ctx) return;
  playing = SOUND_KINDS.map((kind, i) => startSound(ctx, soundSet(set), kind, volume, STARTS[i]));
}
