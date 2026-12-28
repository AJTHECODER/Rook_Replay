// Writes a film (src/film.js) as an MP4 video with H.264 pictures, which Instagram, YouTube and every phone accept.
// The browser's own video encoder does the work (WebCodecs); Mediabunny (MPL 2.0) puts the result into an MP4 file.
import { Output, Mp4OutputFormat, BufferTarget, EncodedVideoPacketSource, EncodedPacket } from 'mediabunny';

// What to try, best first. Every picture is written, also while nothing moves: Instagram asks for at least 23 a second.
// level: the H.264 level that allows this size and speed, as in the last two digits of the codec's name.
const UHD = { scale: 2, fps: 60, bitrate: 60_000_000, level: '34' };
const HD = [{ scale: 1, fps: 60, bitrate: 20_000_000, level: '2a' }, { scale: 1, fps: 30, bitrate: 12_000_000, level: '28' }];
const PROFILES = ['avc1.6400', 'avc1.4d00', 'avc1.42e0'];

const settings = (profile, q, w, h) => ({ codec: profile + q.level, width: w * q.scale, height: h * q.scale, bitrate: q.bitrate, framerate: q.fps, latencyMode: 'quality', avc: { format: 'annexb' } });
async function choices(w, h, qualities) {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return [];
  const out = [];
  for (const q of qualities) for (const profile of PROFILES) {
    const config = settings(profile, q, w, h);
    try { if ((await VideoEncoder.isConfigSupported(config)).supported) out.push(config); } catch (e) {}
  }
  return out;
}
export const canMakeVideo = async () => (await choices(1080, 1920, HD)).length > 0;
export const canMake4K = async () => (await choices(1080, 1920, [UHD])).length > 0;

// Waits for a promise, but not for ever: some browsers say they can encode and then never answer.
const within = (ms, promise, what) => { let timer; return Promise.race([promise, new Promise((_, no) => { timer = setTimeout(() => no(new Error(what)), ms); })]).finally(() => clearTimeout(timer)); };

// Gives the file and what it became: a browser that says it can make 4K, but can't, still makes Full HD.
export async function filmToVideo(film, { uhd = false, progress = () => {}, stopped = () => false } = {}) {
  let problem = new Error('no encoder');
  for (const config of await choices(film.shape.w, film.shape.h, uhd ? [UHD, ...HD] : HD)) {
    try {
      const blob = await encode(film, config, progress, stopped);
      if (blob) await plays(blob, film.duration / 1000);
      return blob && { blob, uhd: config.width > film.shape.w, fps: config.framerate };
    } catch (e) { problem = e; }
  }
  throw problem;
}

// Lets the page go on for a moment. Not with setTimeout, which browsers slow down a lot when the tab is in the background.
const breath = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
const answer = encoder => new Promise(r => { const t = setTimeout(done, 500); function done() { clearTimeout(t); encoder.removeEventListener('dequeue', done); r(); } encoder.addEventListener('dequeue', done); });

// The times of the video's pictures, and whether something changed since the one before.
function schedule(film, fps) {
  const total = Math.round(film.duration * fps / 1000), moves = film.frames.map(f => [f.start, f.start + f.slide + f.settle, f.start + f.slide]), out = [];
  let m = 0, wasMoving = true, over = false, landed = -1;
  for (let n = 0; n < total; n++) {
    const t = n * 1000 / fps;
    while (m + 1 < moves.length && moves[m + 1][0] <= t) m++;
    const moving = t < moves[m][1], ended = t >= film.frames[film.frames.length - 1].endAt;
    // A piece on its way can leave tiny specks behind: the picture in which it lands is written whole, which wipes them out.
    const lands = t >= moves[m][2] && landed < m; if (lands) landed = m;
    out.push({ t, whole: lands, changed: moving || wasMoving || ended !== over });
    wasMoving = moving; over = ended;
  }
  return out;
}

async function encode(film, config, progress, stopped) {
  const { width, height } = config, canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  film.inMemory = true;
  const fps = config.framerate, pictures = schedule(film, fps), chunks = [], queue = config.width > 1080 ? 3 : 6;
  let shown = null; // the canvas as a video picture: used again while nothing changes, which saves reading the canvas
  // The encoder gets a finished copy of the pixels, never the canvas itself. A canvas lives in the graphics chip, and on some
  // computers a hardware encoder read it before it was ready: black blocks in single pictures, always just after drawing.
  const finished = () => {
    const { data } = ctx.getImageData(0, 0, width, height);
    try { return new VideoFrame(data, { format: 'RGBX', codedWidth: width, codedHeight: height, timestamp: 0 }); } catch (e) { return new VideoFrame(canvas, { timestamp: 0 }); } // a browser that doesn't take pixels
  };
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
      if (p.changed || !shown) { film.draw(ctx, p.t); if (shown) shown.close(); shown = finished(); }
      const picture = new VideoFrame(shown, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
      const key = p.whole || i - lastKey >= fps * 2; if (key) lastKey = i;
      try { encoder.encode(picture, { keyFrame: key }); } finally { picture.close(); }
      // Let the encoder keep up, so that a long game doesn't fill the phone's memory.
      do {
        await (encoder.encodeQueueSize > queue ? answer(encoder) : breath());
        if (failed) throw failed;
        if (stopped()) return null;
        if (encoder.encodeQueueSize > queue && performance.now() - heard > 15000) throw new Error('the video encoder stopped answering');
      } while (encoder.encodeQueueSize > queue);
      if (i % 10 === 0) progress(i / pictures.length);
    }
    await within(20000, encoder.flush(), 'the video encoder stopped answering');
    if (failed) throw failed;
  } finally { if (shown) shown.close(); if (encoder.state !== 'closed') encoder.close(); }
  if (chunks.length !== pictures.length || !meta) throw new Error('the video encoder lost pictures');

  // Firefox moves the time of each picture by one: when they come in order, go by our own list.
  const ordered = chunks.every((c, i) => !i || c.t > chunks[i - 1].t);
  // A description that comes with raw ("Annex B") pictures can be wrong, also in Firefox. Without it Mediabunny makes its own.
  const d = chunks[0].data, raw = !d[0] && !d[1] && (d[2] === 1 || (!d[2] && d[3] === 1)), { description, ...plain } = meta;
  const decoderConfig = raw ? plain : meta;
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const source = new EncodedVideoPacketSource('avc');
  output.addVideoTrack(source, { frameRate: fps });
  await output.start();
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    await source.add(new EncodedPacket(c.data, c.key ? 'key' : 'delta', ordered ? i / fps : c.t / 1e6, 1 / fps), i ? undefined : { decoderConfig });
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
