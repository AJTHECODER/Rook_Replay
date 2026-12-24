// The music on the opening screen, behind the small button in its corner (tools/islands.mjs). It is off until someone
// presses the button, and the file is only fetched then. The choice is kept in this browser.
// The tune is made by tools/music/make_music.py. Its file starts LEAD seconds before the loop and ends LEAD seconds after
// it, because browsers add a little silence at the edges of an mp3. For another tune, change the file and SECONDS.
(function () {
  var KEY = 'cb-music', FILE = '__MUSIC__', LEAD = 0.25, SECONDS = 1440 / 26; // 96 beats, 104 a minute
  var button = document.getElementById('music'), Audio = window.AudioContext || window.webkitAudioContext;
  if (!button || !Audio) return;
  button.hidden = false;
  var ctx, tune, source, gain, wanted = false;
  try { wanted = localStorage.getItem(KEY) === '1'; } catch (e) {}

  function show() { button.setAttribute('aria-pressed', String(!!source)); }
  function remember() { try { if (wanted) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch (e) {} }
  // The volume from Settings counts here too.
  function volume() { try { var v = JSON.parse(localStorage.getItem('rook-replay-settings')).volume; return v == null ? 1 : Math.max(0, Math.min(1, v / 100)); } catch (e) { return 1; } }
  function load() {
    if (!tune) {
      tune = fetch(FILE).then(function (r) { if (!r.ok) throw new Error('music ' + r.status); return r.arrayBuffer(); })
        .then(function (data) { return new Promise(function (yes, no) { ctx.decodeAudioData(data, yes, no); }); });
      tune.catch(function () { tune = null; });
    }
    return tune;
  }
  // Browsers keep a page silent until it is tapped: then resume() doesn't finish, and the next tap tries again.
  function start() {
    if (!ctx) ctx = new Audio();
    ctx.resume().then(function () { if (wanted) return load(); }).then(function (sound) {
      if (!sound || !wanted || source) return;
      gain = ctx.createGain(); gain.gain.setValueAtTime(0, ctx.currentTime); gain.gain.linearRampToValueAtTime(volume(), ctx.currentTime + 0.6);
      source = ctx.createBufferSource(); source.buffer = sound; source.loop = true; source.loopStart = LEAD; source.loopEnd = LEAD + SECONDS;
      source.connect(gain); gain.connect(ctx.destination); source.start(0, LEAD); show();
    }).catch(function () {});
  }
  function stop() {
    if (!source) return;
    gain.gain.cancelScheduledValues(ctx.currentTime); gain.gain.setTargetAtTime(0, ctx.currentTime, 0.08); source.stop(ctx.currentTime + 0.5);
    source = null; show();
  }
  button.addEventListener('click', function () { wanted = !source; remember(); if (wanted) start(); else stop(); });
  // Someone who left the music on hears it again from their first tap, unless that tap opens another page.
  ['click', 'keydown'].forEach(function (ev) {
    addEventListener(ev, function (e) { if (wanted && !source && !(e.target.closest && e.target.closest('a, #music'))) start(); }, true);
  });
  // Quiet while the page is out of sight.
  document.addEventListener('visibilitychange', function () { if (ctx && source) { if (document.hidden) ctx.suspend(); else ctx.resume(); } });
  if (wanted) start();
})();
