// Writes a film (src/film.js) as an MP4 video with H.264 pictures, which Instagram, YouTube and every phone accept.
// The browser's own video encoder does the work (WebCodecs); Mediabunny (MPL 2.0) puts the result into an MP4 file.
import { Output, Mp4OutputFormat, BufferTarget, EncodedVideoPacketSource, EncodedPacket } from 'mediabunny';

const FPS = 30, REST = 3; // while nothing moves, every third picture is enough
const PROFILES = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028'];

const settings = (codec, w, h) => ({ codec, width: w, height: h, bitrate: 9_000_000, framerate: FPS, latencyMode: 'quality', avc: { format: 'annexb' } });
async function choices(w, h) {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return [];
  const out = [];
  for (const codec of PROFILES) try { if ((await VideoEncoder.isConfigSupported(settings(codec, w, h))).supported) out.push(settings(codec, w, h)); } catch (e) {}
  return out;
}
export const canMakeVideo = async () => (await choices(1080, 1920)).length > 0;

// Waits for a promise, but not for ever: some browsers say they can encode and then never answer.
const within = (ms, promise, what) => { let timer; return Promise.race([promise, new Promise((_, no) => { timer = setTimeout(() => no(new Error(what)), ms); })]).finally(() => clearTimeout(timer)); };

export async function filmToVideo(film, { progress = () => {}, stopped = () => false } = {}) {
  let problem = new Error('no encoder');
  for (const config of await choices(film.shape.w, film.shape.h)) {
    try {
      const blob = await encode(film, config, progress, stopped);
      if (blob) await plays(blob, film.duration / 1000);
      return blob;
    } catch (e) { problem = e; }
  }
  throw problem;
}

// Lets the page go on for a moment. Not with setTimeout, which browsers slow down a lot when the tab is in the background.
const breath = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
const answer = encoder => new Promise(r => { const t = setTimeout(done, 500); function done() { clearTimeout(t); encoder.removeEventListener('dequeue', done); r(); } encoder.addEventListener('dequeue', done); });

// The pictures of the video as numbers of 1/30 second, and whether something changed since the one before.
function schedule(film) {
  const total = Math.round(film.duration * FPS / 1000), moves = film.frames.map(f => [f.start, f.start + f.slide + f.settle]), out = [];
  let m = 0, wasMoving = true, since = 0, over = false;
  for (let n = 0; n < total; n++) {
    const t = n * 1000 / FPS;
    while (m + 1 < moves.length && moves[m + 1][0] <= t) m++;
    const moving = t < moves[m][1], ended = t >= film.frames[film.frames.length - 1].endAt;
    const changed = moving || wasMoving || ended !== over;
    if (changed || ++since >= REST || n === total - 1) { out.push({ n, t, changed }); since = 0; }
    wasMoving = moving; over = ended;
  }
  return { total, pictures: out };
}

async function encode(film, config, progress, stopped) {
  const canvas = document.createElement('canvas'); canvas.width = config.width; canvas.height = config.height;
  const ctx = canvas.getContext('2d', { alpha: false });
  const { total, pictures } = schedule(film), chunks = [];
  let failed = null, meta = null, heard = performance.now(), lastKey = -Infinity;
  const encoder = new VideoEncoder({
    output(chunk, m) {
      heard = performance.now(); if (m && m.decoderConfig && !meta) meta = m.decoderConfig;
      const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); chunks.push({ data, key: chunk.type === 'key', t: chunk.timestamp });
    },
    error(e) { failed = e; },
  });
  try {
    encoder.configure(config);
    for (let i = 0; i < pictures.length; i++) {
      const p = pictures[i];
      if (p.changed) film.draw(ctx, p.t);
      const picture = new VideoFrame(canvas, { timestamp: Math.round(p.n * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
      const key = p.n - lastKey >= FPS * 2; if (key) lastKey = p.n;
      try { encoder.encode(picture, { keyFrame: key }); } finally { picture.close(); }
      // Let the encoder keep up, so that a long game doesn't fill the phone's memory.
      do {
        await (encoder.encodeQueueSize > 6 ? answer(encoder) : breath());
        if (failed) throw failed;
        if (stopped()) return null;
        if (encoder.encodeQueueSize > 6 && performance.now() - heard > 15000) throw new Error('the video encoder stopped answering');
      } while (encoder.encodeQueueSize > 6);
      if (i % 10 === 0) progress(i / pictures.length);
    }
    await within(20000, encoder.flush(), 'the video encoder stopped answering');
    if (failed) throw failed;
  } finally { if (encoder.state !== 'closed') encoder.close(); }
  if (chunks.length !== pictures.length || !meta) throw new Error('the video encoder lost pictures');

  // Firefox moves the time of each picture by one: when they come in order, go by our own list.
  const ordered = chunks.every((c, i) => !i || c.t > chunks[i - 1].t);
  // A description that comes with raw ("Annex B") pictures can be wrong, also in Firefox. Without it Mediabunny makes its own.
  const d = chunks[0].data, raw = !d[0] && !d[1] && (d[2] === 1 || (!d[2] && d[3] === 1)), { description, ...plain } = meta;
  const decoderConfig = raw ? plain : meta;
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const source = new EncodedVideoPacketSource('avc');
  output.addVideoTrack(source, { frameRate: FPS });
  await output.start();
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i], next = i + 1 < pictures.length ? pictures[i + 1].n : total;
    const at = ordered ? pictures[i].n / FPS : c.t / 1e6, length = ordered ? (next - pictures[i].n) / FPS : 1 / FPS;
    await source.add(new EncodedPacket(c.data, c.key ? 'key' : 'delta', at, length), i ? undefined : { decoderConfig });
  }
  await output.finalize();
  return new Blob([output.target.buffer], { type: 'video/mp4' });
}

// Opens the finished video, so that nobody downloads one that doesn't play.
async function plays(blob, seconds) {
  const v = document.createElement('video'), url = URL.createObjectURL(blob);
  v.muted = true; v.playsInline = true; v.preload = 'auto';
  try {
    await within(12000, new Promise((yes, no) => { v.onloadeddata = yes; v.onerror = () => no(new Error('the video does not play')); v.src = url; v.load(); }), 'the video does not open');
    if (!v.videoWidth || Math.abs(v.duration - seconds) > 1) throw new Error('the video is not complete');
  } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}
