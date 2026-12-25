// The sets of move sounds. Every sound is worked out here from scratch when it is first needed: no recordings and nobody
// else's work, so they are free to use anywhere, also in videos. Each set has a move, a capture, a check and the end of a game.
export const SOUND_SETS = { wood: { label: 'Wood' }, marble: { label: 'Marble' }, soft: { label: 'Soft' }, classic: { label: 'Classic' } };
// Wood until the player picks another set.
export const soundSet = name => (SOUND_SETS[name] ? name : 'wood');

// A thing that is struck rings at a few pitches at once, and each dies away at its own speed.
// parts: [pitch in Hz, strength, seconds until it has faded to a third]. soft: seconds until the hit is at its loudest.
const ring = (at, strength, parts, soft = .0006) => ({ at, strength, parts, soft });
// The short scrape of the touch itself. bright: 0 dull, 1 sharp.
const touch = (at, strength, fade, bright) => ({ at, strength, fade, bright });
// The plain tones CheckBlitz had until December 2026.
const beep = (at, pitch, seconds, strength, shape = 'triangle') => ({ at, pitch, seconds, strength, shape });

// A piece put down on a wooden board: a low knock from the board and a short clack from the piece.
const onWood = (at, v = 1, p = 1) => [
  ring(at, v, [[172 * p, .9, .034], [391 * p, 1, .026], [742 * p, .62, .017], [1240 * p, .42, .011], [2130 * p, .22, .006]]),
  touch(at, .5 * v, .0022, .35)];
const woodOnWood = (at, v) => [ring(at, v, [[905, .7, .015], [1480, 1, .012], [2390, .55, .008], [3650, .25, .005]]), touch(at, .35 * v, .0012, .6)];
const woodBar = (at, f, v) => ring(at, v, [[f, 1, .2], [f * 3.95, .2, .045], [f * 9.6, .05, .012]], .0012);
// Stone rings higher and longer.
const onMarble = (at, v = 1, p = 1) => [
  ring(at, v, [[238 * p, .75, .022], [1130 * p, .5, .02], [2210 * p, 1, .026], [3490 * p, .55, .02], [5120 * p, .3, .014], [7300 * p, .12, .008]]),
  touch(at, .3 * v, .001, .9)];
const stoneOnStone = (at, v) => [ring(at, v, [[2870, 1, .034], [4310, .7, .026], [6150, .4, .017], [8200, .15, .01]]), touch(at, .25 * v, .0008, 1)];
const stoneBar = (at, f, v) => ring(at, v, [[f, 1, .3], [f * 2.76, .28, .11], [f * 5.4, .1, .04]], .0008);
// Felt under the piece: a low, round bump.
const onFelt = (at, v = 1, p = 1) => [ring(at, v, [[150 * p, 1, .045], [280 * p, .8, .032], [470 * p, .45, .02]], .004), touch(at + .001, .3 * v, .012, .05)];
const hum = (at, f, v) => ring(at, v, [[f, 1, .26], [f * 2, .1, .12]], .009);

// level: the loudest point, set so that all sets sound about equally loud.
const RECIPES = {
  classic: {
    move: { seconds: .09, parts: [beep(0, 330, .07, .14)] },
    capture: { seconds: .16, parts: [beep(0, 180, .1, .08, 'square'), beep(.02, 120, .12, .12)] },
    check: { seconds: .23, parts: [beep(0, 660, .09, .12), beep(.09, 880, .12, .12)] },
    end: { seconds: .58, parts: [beep(0, 523, .3, .1, 'sine'), beep(.08, 659, .3, .08, 'sine'), beep(.16, 784, .4, .08, 'sine')] },
  },
  wood: {
    move: { level: .20, seconds: .25, parts: onWood(0) },
    capture: { level: .18, seconds: .32, parts: [...woodOnWood(0, .8), ...onWood(.055, 1, .88)] },
    check: { level: .13, seconds: 1.3, parts: [...onWood(0, .8), woodBar(.1, 587, .6), woodBar(.21, 784, .65)] },
    end: { level: .18, seconds: 1.9, parts: [...onWood(0, .9, .9), woodBar(.16, 392, .6), woodBar(.3, 523, .6), woodBar(.44, 659, .6), woodBar(.62, 784, .65), woodBar(.62, 262, .45)] },
  },
  marble: {
    move: { level: .15, seconds: .22, parts: onMarble(0) },
    capture: { level: .15, seconds: .32, parts: [...stoneOnStone(0, .75), ...onMarble(.06, 1, .9)] },
    check: { level: .15, seconds: 1.8, parts: [...onMarble(0, .8), stoneBar(.1, 1047, .5), stoneBar(.21, 1397, .5)] },
    end: { level: .20, seconds: 2.4, parts: [...onMarble(0, .9, .9), stoneBar(.16, 523, .55), stoneBar(.3, 784, .5), stoneBar(.44, 1047, .5), stoneBar(.62, 1319, .5), stoneBar(.62, 659, .4)] },
  },
  soft: {
    move: { level: .34, seconds: .36, parts: onFelt(0) },
    capture: { level: .34, seconds: .4, parts: [...onFelt(0, .7, 1.45), ...onFelt(.075, 1, .85)] },
    check: { level: .15, seconds: 1.7, parts: [...onFelt(0, .8), hum(.09, 440, .4), hum(.22, 587, .4)] },
    end: { level: .20, seconds: 2.2, parts: [...onFelt(0, .8, .9), hum(.16, 294, .45), hum(.32, 370, .4), hum(.48, 440, .4), hum(.66, 587, .4)] },
  },
};
export const SOUND_KINDS = Object.keys(RECIPES.classic);

// Adds one fading pitch. Each step follows from the two before it, which is much quicker than a sine for every step.
function addPitch(out, rate, at, pitch, strength, fade, soft, seconds) {
  if (pitch > rate * .45) return;
  const from = Math.round(at * rate), w = 2 * Math.PI * pitch / rate, r = Math.exp(-1 / (fade * rate)), a = 2 * r * Math.cos(w), b = r * r;
  const n = Math.min(out.length - from, Math.ceil((seconds || fade * 9) * rate)), up = soft * rate;
  let y1 = -Math.sin(w) / r * strength, y2 = -Math.sin(2 * w) / b * strength; // so that it starts at 0, like a sine
  for (let i = 0; i < n; i++) {
    const y = a * y1 - b * y2; y2 = y1; y1 = y;
    out[from + i] += i < up ? y * i / up : y;
  }
}
// The samples of one sound, between -1 and 1. The same every time.
export function renderSound(set, kind, rate) {
  const { level, seconds, parts } = RECIPES[set][kind], out = new Float32Array(Math.ceil(seconds * rate));
  let seed = 64;
  for (const p of parts) {
    if (p.shape) { // from its strength down to almost nothing in p.seconds, as the browser's own tones do
      const fade = p.seconds / Math.log(p.strength / .0001);
      for (let k = 1; k * p.pitch < 12000 && (k === 1 || p.shape !== 'sine'); k += 2)
        addPitch(out, rate, p.at, p.pitch * k, p.strength * (p.shape === 'sine' ? 1 : p.shape === 'square' ? 4 / Math.PI / k : 8 / (Math.PI * k) ** 2 * (k % 4 === 1 ? 1 : -1)), fade, 0, p.seconds);
    } else if (p.parts) for (const [pitch, strength, fade] of p.parts) addPitch(out, rate, p.at, pitch, strength * p.strength, fade, p.soft);
    else {
      const from = Math.round(p.at * rate), n = Math.min(out.length - from, Math.ceil(p.fade * 7 * rate)), k = 1 - Math.exp(-2 * Math.PI * (500 + 7500 * p.bright) / rate);
      for (let i = 0, y = 0; i < n; i++) {
        seed = (seed * 16807) % 2147483647;
        y += k * (seed / 1073741823.5 - 1 - y); out[from + i] += y * p.strength * Math.exp(-i / (p.fade * rate)) * Math.min(1, i / (.0004 * rate));
      }
    }
  }
  if (level) { let top = 0; for (const v of out) top = Math.max(top, Math.abs(v)); for (let i = 0; i < out.length; i++) out[i] *= level / top; }
  const tail = Math.min(out.length, Math.round(.02 * rate)); for (let i = 1; i <= tail; i++) out[out.length - i] *= (i - 1) / tail; // no click where it stops
  return out;
}

const ready = new Map();
// Plays a sound after `wait` seconds. A real piece never lands twice in quite the same way, so moves and captures vary a little.
export function startSound(ctx, set, kind, volume, wait = 0) {
  const key = set + ' ' + kind;
  if (!ready.has(key)) {
    const samples = renderSound(set, kind, ctx.sampleRate), b = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    b.getChannelData(0).set(samples); ready.set(key, b);
  }
  const s = ctx.createBufferSource(), g = ctx.createGain(), vary = set !== 'classic' && (kind === 'move' || kind === 'capture');
  s.buffer = ready.get(key); if (vary) s.playbackRate.value = .97 + Math.random() * .06;
  g.gain.value = volume * (vary ? .9 + Math.random() * .1 : 1);
  s.connect(g).connect(ctx.destination); s.start(ctx.currentTime + wait);
  return s;
}
