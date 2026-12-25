// The sounds of the boards, in the set the player picked (sound-sets.js) and as loud as they want them.
import { audioContext } from './sound.js';
import { soundSet, startSound } from './sound-sets.js';
import { readSettings, volume } from './style.js';

const loudness = () => (readSettings().sound === false ? 0 : volume());
// kind: move, capture, check or end.
export function moveSound(kind) {
  const v = loudness(); if (!v) return;
  try { startSound(audioContext(), soundSet(readSettings().soundSet), kind, v); } catch (e) {}
}
// The sound for the move that led to this position. A checkmate has no check sound: the sound for the end comes with it.
export const moveKind = (pos, capture) => (pos.isCheck() && !pos.isCheckmate() ? 'check' : capture ? 'capture' : 'move');
// A plain tone: right, wrong, a message. These are the same in every set.
export function tone(pitch, seconds, shape = 'triangle', strength = .1, wait = 0) {
  const v = loudness(); if (!v) return;
  try {
    const ctx = audioContext(), t = ctx.currentTime + wait, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = shape; o.frequency.setValueAtTime(pitch, t);
    g.gain.setValueAtTime(Math.max(.0001, strength * v), t); g.gain.exponentialRampToValueAtTime(.0001, t + seconds);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + seconds + .02);
  } catch (e) {}
}
