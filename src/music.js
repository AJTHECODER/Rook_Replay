// The music of the site and the speaker button at the top of every page (tools/music.mjs puts both in).
// It is on from the start and goes round without an end. Browsers keep a page silent until the first tap, so that is when
// it begins, and only then the file is fetched. The button turns it off and on again and opens the volume.
// It is quiet by itself on the pages for games and puzzles (QUIET), unless the player presses the button there or
// chooses "Play music all the time". The choices are kept in this browser.
// The tune is made by tools/music/make_music.py. Its file starts LEAD seconds before the loop and ends LEAD seconds after
// it, because browsers add a little silence at the edges of an mp3. For another tune, change the file and SECONDS.
(function () {
  var FILE = '__MUSIC__', LEAD = 0.25, SECONDS = 1440 / 28; // Sneaky Knight: 96 beats, 112 a minute
  var quietPage = document.documentElement.hasAttribute('data-quiet'); // a page that says so itself
  var QUIET = /^\/(board|two-players|play\/.+|p\/.+|puzzles|bughouse|find-my-elo|blindfold|vision|coords|opening-quiz|level|training|lessons|two-minute-lesson|learn\/.+|won-game|duel\/.+|v\/.+|mates|school|opening-study|traps|repertoire|endgames|games\/guess|clock)(\/|$)/;
  window.cbAtBoard = quietPage || QUIET.test(location.pathname) || /^\/(analysis|puzzle-maker)(\/|$)/.test(location.pathname); // the messages at the top of the page (src/nav.html) wait on these pages too, and on two more with a board
  var box = document.getElementById('cb-music'), Audio = window.AudioContext || window.webkitAudioContext;
  if (!box || !Audio) return;
  var button = document.getElementById('music-btn'), panel = document.getElementById('music-panel'), slider = document.getElementById('music-vol'), all = document.getElementById('music-all');
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function keep(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var on = read('cb-music') !== 'off', always = read('cb-music-always') === '1', volume = read('cb-music-volume') === null ? 60 : Math.max(0, Math.min(100, +read('cb-music-volume') || 0));
  var quiet = quietPage || QUIET.test(location.pathname), pressed = false, film = null, first = null;
  var ctx, tune, source, gain, from = 0, since = 0;
  box.hidden = false;

  function wanted() { return on && !film && (always || pressed || !(quiet || (first && first.open))); }
  function level() { var v = volume / 100; return v * v * 1.6; } // steps that sound even; 1 is the file as it is, at about 80
  function show() { button.setAttribute('aria-pressed', String(!!source)); slider.value = volume; all.checked = always; }
  function load() {
    if (!tune) {
      tune = fetch(FILE, { priority: 'low' }).then(function (r) { if (!r.ok) throw new Error('music ' + r.status); return r.arrayBuffer(); })
        .then(function (data) { return new Promise(function (yes, no) { ctx.decodeAudioData(data, yes, no); }); });
      tune.catch(function () { tune = null; });
    }
    return tune;
  }
  function place() { return source ? (from + ctx.currentTime - since) % SECONDS : from; }
  function start() {
    if (source) return;
    if (!ctx) ctx = new Audio();
    // Before the first tap resume() doesn't finish; the tap tries again.
    ctx.resume().then(function () { if (wanted()) return load(); }).then(function (sound) {
      if (!sound || source || !wanted()) return;
      gain = ctx.createGain(); gain.gain.setValueAtTime(0, ctx.currentTime); gain.gain.linearRampToValueAtTime(level(), ctx.currentTime + 0.8);
      source = ctx.createBufferSource(); source.buffer = sound; source.loop = true; source.loopStart = LEAD; source.loopEnd = LEAD + SECONDS;
      source.connect(gain); gain.connect(ctx.destination); since = ctx.currentTime; source.start(0, LEAD + from); show();
      if (document.hidden) ctx.suspend();
    }).catch(function () {});
  }
  function stop() {
    if (!source) return;
    from = place(); gain.gain.cancelScheduledValues(ctx.currentTime); gain.gain.setTargetAtTime(0, ctx.currentTime, 0.08); source.stop(ctx.currentTime + 0.5);
    source = null; show();
  }
  function update() { if (wanted()) start(); else stop(); show(); }

  function open(yes) { panel.hidden = !yes; button.setAttribute('aria-expanded', String(yes)); }
  button.addEventListener('click', function () {
    on = !source; if (on) pressed = true;
    keep('cb-music', on ? 'on' : 'off'); update(); open(true);
  });
  function setVolume(v) {
    volume = Math.max(0, Math.min(100, v)); keep('cb-music-volume', volume); slider.value = volume;
    if (source) { gain.gain.cancelScheduledValues(ctx.currentTime); gain.gain.setTargetAtTime(level(), ctx.currentTime, 0.05); }
  }
  slider.addEventListener('input', function () { setVolume(+slider.value); });
  document.getElementById('music-less').addEventListener('click', function () { setVolume(volume - 10); });
  document.getElementById('music-more').addEventListener('click', function () { setVolume(volume + 10); });
  function setAlways(yes) { always = yes; keep('cb-music-always', yes ? '1' : '0'); if (!yes) pressed = false; update(); }
  all.addEventListener('change', function () { setAlways(all.checked); });
  window.cbMusic = { always: function (yes) { if (yes !== undefined) setAlways(yes); return always; } }; // for the Settings page
  addEventListener('click', function (e) { if (!box.contains(e.target)) open(false); }, true);
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) { open(false); button.focus(); } });

  // A phone can refuse it (a call is going on): the next tap tries again.
  function goOn() { ctx.resume().catch(function () {}); }
  // The first tap on the page starts it, unless that tap opens another page.
  ['click', 'keydown'].forEach(function (ev) {
    addEventListener(ev, function (e) {
      if (e.target.closest && e.target.closest('a, #cb-music')) return;
      if (source) { if (ctx.state !== 'running' && !document.hidden) goOn(); } // stopped by a phone call
      else if (wanted()) start();
    }, true);
  });
  // Silent while the page is out of sight, and while a video with sound plays.
  document.addEventListener('visibilitychange', function () { if (ctx && source) { if (document.hidden) ctx.suspend(); else goOn(); } });
  addEventListener('play', function (e) { if (e.target.tagName === 'VIDEO' && !e.target.muted) { film = e.target; update(); } }, true);
  ['pause', 'ended'].forEach(function (ev) { addEventListener(ev, function (e) { if (film && e.target === film) { film = null; update(); } }, true); });
  // The first puzzle of new visitors is in a box further down the page (src/welcome.html).
  document.addEventListener('DOMContentLoaded', function () {
    first = document.getElementById('first-puzzle');
    if (first && window.MutationObserver) new MutationObserver(update).observe(first, { attributes: true, attributeFilter: ['open'] });
  });
  // The next page goes on where this one stopped.
  try { from = (+sessionStorage.getItem('cb-music-at') || 0) % SECONDS; } catch (e) {}
  addEventListener('pagehide', function () { try { sessionStorage.setItem('cb-music-at', place().toFixed(2)); } catch (e) {} });
  show();
  if (wanted()) start();
})();
