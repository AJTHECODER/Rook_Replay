// The owner's Instagram poster (/admin/instagram, only for the owner's account). Pictures are turned into JPEGs here, because Instagram takes
// nothing else. The posting itself is in src/instagram.js.
import { captionProblem, filesProblem, LIMITS } from './instagram.js';

const $ = id => document.getElementById(id), BASE = '/api/admin/instagram';
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
let chosen = [], cover = 0, name = '', busy = false; // chosen: { file, url }

async function api(path = '', method = 'GET', body) {
  const raw = body instanceof Blob;
  const r = await fetch(BASE + path, { method, ...(body ? { body: raw ? body : JSON.stringify(body), headers: { 'content-type': raw ? 'application/octet-stream' : 'application/json' } } : {}) });
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(b.error || 'Something went wrong. Please try again.');
  return b;
}
const say = (text, bad) => { $('note').textContent = text; $('note').classList.toggle('bad', !!bad); };
const time = t => new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const later = () => document.querySelector('[name=when]:checked').value === 'later';

// ------------------------------------------------------------ choosing files
async function picture(file) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch (e) { throw new Error(`“${file.name}” can’t be opened as a picture.`); }
  const { width: w, height: h } = bmp, shape = w / h;
  if (w < 320) throw new Error(`“${file.name}” is too small. It must be at least 320 pixels wide.`);
  if (shape < 0.799 || shape > 1.911) throw new Error(`“${file.name}” is too ${shape < 1 ? 'tall' : 'wide'} for Instagram. A square picture always works.`);
  if (file.type === 'image/jpeg' && w <= 1440 && file.size <= LIMITS.picture) return { file, shape };
  const c = document.createElement('canvas'), k = Math.min(1, 1440 / w);
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  return { file: await new Promise(ok => c.toBlob(ok, 'image/jpeg', .93)), shape };
}
const video = file => new Promise((ok, no) => {
  const v = $('video');
  v.onloadedmetadata = () => v.duration < 3 ? no(new Error('The video is too short. Instagram wants at least 3 seconds.')) : v.duration > 900 ? no(new Error('The video is too long. Instagram takes 15 minutes at most.')) : ok({ file });
  v.onerror = () => no(new Error('This video can’t be opened. Try an MP4.'));
  v.src = URL.createObjectURL(file);
});
function draw() {
  const isVideo = chosen[0] && chosen[0].file.type.startsWith('video/');
  $('video').hidden = $('cover').hidden = !isVideo; $('pictures').hidden = !chosen.length || isVideo;
  $('pictures').replaceChildren(...(isVideo ? [] : chosen).map((c, i) => {
    const f = document.createElement('figure'), img = new Image(), cap = document.createElement('figcaption'), n = document.createElement('span');
    img.src = c.url ||= URL.createObjectURL(c.file); img.alt = `Picture ${i + 1}`; n.textContent = i + 1;
    const move = (text, label, to) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.setAttribute('aria-label', label); b.disabled = to < 0 || to >= chosen.length;
      b.onclick = () => { [chosen[i], chosen[to]] = [chosen[to], chosen[i]]; draw(); }; return b;
    };
    if (chosen.length > 1) cap.append(move('‹', `Move picture ${i + 1} earlier`, i - 1), n, move('›', `Move picture ${i + 1} later`, i + 1));
    f.append(img, cap); return f;
  }));
}
$('files').onchange = async () => {
  const files = [...$('files').files].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  for (const c of chosen) if (c.url) URL.revokeObjectURL(c.url);
  chosen = []; cover = 0; $('cover-now').textContent = 'Cover: the first moment'; say(''); $('video').removeAttribute('src'); draw();
  if (!files.length) return;
  $('submit').disabled = true;
  try {
    const videos = files.filter(f => f.type.startsWith('video/'));
    if (videos.length && files.length > 1) throw new Error('Choose one video, or only pictures.');
    if (files.length > LIMITS.pictures) throw new Error(`A swipe set can have ${LIMITS.pictures} pictures at most.`);
    const got = []; for (const f of files) got.push(await (videos.length ? video(f) : picture(f)));
    const problem = filesProblem(got.map(c => ({ type: c.file.type, size: c.file.size })));
    if (problem) throw new Error(problem);
    chosen = got;
    if (got.some(c => Math.abs(c.shape - got[0].shape) > .02)) say('These pictures have different shapes. Instagram cuts them all to the shape of the first one.');
  } catch (e) { say(e.message, true); $('files').value = ''; }
  $('submit').disabled = false; draw();
};
$('set-cover').onclick = () => { cover = Math.round($('video').currentTime * 1000); $('cover-now').textContent = `Cover: ${(cover / 1000).toFixed(1)} seconds in`; };
$('caption').oninput = () => { $('count').textContent = `${[...$('caption').value].length} of ${LIMITS.caption} characters`; };

// ------------------------------------------------------------ posting
for (const r of document.getElementsByName('when')) r.onchange = () => {
  $('at').hidden = !later(); $('submit').textContent = later() ? 'Schedule' : 'Post now';
  if (later() && !$('at').value) { const d = new Date(Math.ceil((Date.now() + 3600000) / 300000) * 300000); $('at').value = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
};
const ask = on => { $('sure').hidden = !on; $('go').hidden = on; };
$('form').noValidate = true;
$('form').onsubmit = e => {
  e.preventDefault(); if (busy) return;
  const problem = !chosen.length ? 'Choose a video or a picture first.' : captionProblem($('caption').value.trim()) || (later() && !(new Date($('at').value) > new Date()) ? 'Choose a time that is still to come.' : '');
  if (problem) return say(problem, true);
  say('');
  if (later()) return send();
  $('sure-text').textContent = `This goes on @${name} right away, for everyone to see. Post it?`; ask(true); $('yes').focus();
};
$('no').onclick = () => { ask(false); $('submit').focus(); };
$('yes').onclick = () => { ask(false); send(); };
async function send() {
  const at = later() ? +new Date($('at').value) : 0;
  busy = true; $('submit').disabled = $('files').disabled = true;
  let id = '', sent = false;
  try {
    const made = await api('', 'POST', { caption: $('caption').value.trim(), cover, files: chosen.map(c => ({ type: c.file.type, size: c.file.size })) });
    id = made.id;
    const all = chosen.reduce((a, c) => a + c.file.size, 0); let done = 0;
    for (const [n, { file }] of chosen.entries()) for (let i = 0; i * made.part < file.size; i++) {
      say(`Uploading… ${Math.round(done / all * 100)}%`);
      const piece = file.slice(i * made.part, (i + 1) * made.part);
      await api(`/${id}/${n}/${i}`, 'PUT', piece); done += piece.size;
    }
    const r = await api(`/${id}/send`, 'POST', { at }); sent = true;
    $('form').reset(); chosen = []; draw(); $('count').textContent = ''; $('at').hidden = true; $('at').value = ''; $('submit').textContent = 'Post now';
    say(at ? `Scheduled for ${time(r.at)}. You can close this page.` : 'Handed over to Instagram. A video can take a few minutes, and you can close this page.');
  } catch (e) {
    say(e.message, true);
    if (id && !sent) api('/' + id, 'DELETE').catch(() => {});
  }
  busy = false; $('submit').disabled = $('files').disabled = false;
  if (sent) { await load().catch(() => {}); if (!at) follow(id); }
}
// Keeps a post going until it is out. Without this page the timed job does the same, every five minutes.
const following = new Set();
async function follow(id) {
  if (following.has(id)) return;
  following.add(id);
  for (let i = 0; i < 120; i++) {
    const p = await api(`/${id}/step`, 'POST', {}).catch(e => e.message === 'Not found.' ? 'gone' : null); // gone: it was cancelled
    if (p === 'gone') break;
    if (p && (p.status === 'posted' || p.status === 'failed')) { say(p.status === 'posted' ? 'It’s on Instagram!' : 'Instagram didn’t take the post. See below.', p.status !== 'posted'); break; }
    await sleep(5000);
  }
  following.delete(id);
  load().catch(() => {});
}

// ------------------------------------------------------------ the list
const KINDS = { reel: 'Reel', picture: 'Picture', swipe: 'Swipe set' };
function row(p) {
  const d = document.createElement('div'), head = document.createElement('p'), text = document.createElement('p'), acts = document.createElement('div');
  d.className = 'post'; text.className = 'muted'; acts.className = 'acts';
  const b = document.createElement('b'), due = p.post_at <= Date.now();
  b.textContent = KINDS[p.kind]; head.append(b, ' · ' + (p.status === 'posted' ? `posted ${time(p.posted_at)}` : p.status === 'failed' ? 'not posted' : due ? 'going out now' : time(p.post_at)) + (p.by_claude ? ' · added by Claude' : ''));
  text.textContent = p.caption.length > 140 ? p.caption.slice(0, 140) + '…' : p.caption || '(no text)';
  d.append(head, text);
  if (p.error) { const e = document.createElement('p'); e.className = p.status === 'failed' ? 'bad' : 'muted'; e.textContent = p.error; d.append(e); }
  const button = (label, act) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = label; x.onclick = async () => { x.disabled = true; try { await act(); } catch (e) { say(e.message, true); } load().catch(() => {}); }; acts.append(x); };
  if (p.status === 'failed') button('Try again', async () => { await api(`/${p.id}/retry`, 'POST', {}); follow(p.id); });
  if (p.status === 'failed' || p.status === 'waiting') button(p.status === 'failed' ? 'Delete' : 'Cancel', async () => { await api('/' + p.id, 'DELETE'); say(p.status === 'failed' ? 'Deleted.' : 'Cancelled. It will not be posted.'); });
  if (p.permalink && /^https:\/\/www\.instagram\.com\//.test(p.permalink)) { const a = document.createElement('a'); a.href = p.permalink; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'See it on Instagram'; acts.append(a); }
  if (acts.childNodes.length) d.append(acts);
  return d;
}
async function load() {
  const r = await api();
  name = r.username || '';
  $('off').hidden = r.on; $('form').hidden = !name; $('list').hidden = !r.posts.length;
  $('who').textContent = !r.on ? 'Your own way to post on Instagram.' : r.problem || `Posts go straight to @${name}.`;
  $('who').className = r.problem ? 'info' : 'how';
  $('posts').replaceChildren(...r.posts.map(row));
  if (name) for (const p of r.posts) if (['waiting', 'publishing'].includes(p.status) && p.post_at <= Date.now()) follow(p.id);
}
load().catch(e => { $('who').textContent = e.message; $('who').className = 'info'; });
