// Hindi and Tamil. tools/languages.mjs puts this at the top of the pages in LANGUAGE_PAGES and nowhere else.
// The page itself stays as it is, in English: this swaps the words on the screen, also those that src/app.js writes later,
// so code and links never need to know about languages. The words come from src/i18n/phrases.mjs.
(function () {
  var LANGS = __LANGS__, KEY = 'cb-lang';
  var lang = 'en', root = document.documentElement;
  try {
    // ?lang=hi in a link picks the language, so a page can be shared in it.
    var q = new URLSearchParams(location.search), asked = q.get('lang');
    if (asked === 'en' || LANGS[asked]) {
      localStorage.setItem(KEY, asked); q.delete('lang');
      history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
      lang = asked;
    } else lang = localStorage.getItem(KEY) || 'en';
  } catch (e) {}
  if (!LANGS[lang]) lang = 'en';

  // ------------------------------------------------ choosing: a small line on the opening screen and the log-in page, and the account menu
  function pick(code) { try { localStorage.setItem(KEY, code); } catch (e) {} location.reload(); }
  function choices(tag, cls) {
    var box = document.createElement(tag); box.className = cls; box.setAttribute('data-own-words', '');
    [['en', 'English']].concat(Object.keys(LANGS).map(function (c) { return [c, LANGS[c].name]; })).forEach(function (l) {
      var b = document.createElement('button'); b.type = 'button'; b.lang = l[0]; b.textContent = l[1]; b.dataset.lang = l[0];
      if (l[0] === lang) { b.className = 'on'; b.setAttribute('aria-pressed', 'true'); }
      b.onclick = function () { if (l[0] !== lang) pick(l[0]); };
      box.appendChild(b);
    });
    return box;
  }
  function addChoices() {
    var choose = document.querySelector('.choose'), box = document.querySelector('.box > .msg'), menu = document.getElementById('nv-colors-dd');
    if (choose) choose.appendChild(choices('div', 'cb-langs'));
    if (box) box.parentNode.appendChild(choices('div', 'cb-langs'));
    if (menu) {
      var h = document.createElement('div'); h.className = 'clr-h'; h.textContent = 'Language · भाषा · மொழி'; h.setAttribute('data-own-words', '');
      menu.insertAdjacentElement('afterend', h); h.insertAdjacentElement('afterend', choices('div', 'clr-row cb-lang-row'));
    }
  }
  if (lang === 'en') { document.addEventListener('DOMContentLoaded', addChoices); return; }

  // The words, and nothing on the screen until they are in place, so the page doesn't flash in English.
  // (look.css of this feature shows the page after 4 seconds whatever happens.)
  root.classList.add('cb-lang-wait');
  document.write('<script src="' + LANGS[lang].words + '"><\/script>');

  // ------------------------------------------------ finding the words for a text
  var exact, patterns, notes, found = new Map();
  var OPEN = '\u0001', SHUT = '\u0002'; // around the words inside a link, button or bold letters
  function setUp(W) {
    exact = new Map(W.exact); notes = W.notes;
    patterns = W.patterns.map(function (p) { return { re: new RegExp(p[0]), raw: p[1], out: p[2] }; });
  }
  function find(s) {
    if (exact.has(s)) return exact.get(s);
    for (var i = 0; i < patterns.length; i++) {
      var p = patterns[i], m = p.re.exec(s);
      if (m) return p.out.replace(/\{(\d)=?\}/g, function (_, n) { return p.raw[n - 1] ? m[n] : words(m[n]); });
    }
    // A picture in front ("🎓 Coach"), a rating behind ("Rookie Rio (400)"), or several parts ("Normal chess · Rated").
    var m2 = /^([^\p{L}\p{N}"“(\[{\u0001]+)(.+)$/u.exec(s), t;
    if (m2 && (t = find(m2[2])) !== null) return m2[1] + t;
    if ((m2 = /^(.+) (\(\d+\))$/.exec(s)) && (t = find(m2[1])) !== null) return t + ' ' + m2[2];
    if (s.indexOf(' · ') > 0) { var parts = s.split(' · '), out = parts.map(words); if (out.join() !== parts.join()) return out.join(' · '); }
    return null;
  }
  function look(s) { // null when there are no words for it
    if (!/[A-Za-z]{2}/.test(s)) return null;
    if (!found.has(s)) { if (found.size > 3000) found.clear(); found.set(s, find(s)); }
    return found.get(s);
  }
  function words(s) {
    var k = s.replace(/\s+/g, ' ').trim(), t = k ? look(k) : null;
    return t === null ? s : (/^\s/.test(s) ? ' ' : '') + t + (/\s$/.test(s) ? ' ' : '');
  }

  // ------------------------------------------------ putting them on the page, and taking them off again
  // What was changed is remembered with the English, so any part can go back to it.
  var texts = new WeakMap(), groups = new WeakMap(), attrs = new WeakMap();
  var SKIP = 'script,style,svg,textarea,[data-own-words],#ub-name,#rc-code,#rv-share-out,#moves .mv,#board .coord';
  var ATTRS = ['label', 'title', 'placeholder', 'aria-label', 'alt'];
  var english = false; // true while a part of the page that is only in English is open
  function en(n) { var r = texts.get(n); return r && r.out === n.data ? r.en : n.data; }
  function done(n) { var r = texts.get(n); return !!r && r.out === n.data; } // this may be the words of a whole sentence around it
  function setText(n, out) { var was = en(n); if (out !== n.data) { n.data = out; texts.set(n, { en: was, out: out }); } }
  var isText = function (n) { return n.nodeType === 3; }, isEl = function (n) { return n.nodeType === 1; };
  var BLOCK = /^(BR|DIV|P|UL|OL|LI|SECTION|TABLE|H[1-6]|FORM|SELECT|INPUT|SVG|VIDEO|IMG|DETAILS|SUMMARY)$/i;
  var only = function (el) { var c = el.childNodes; return c.length === 1 && isText(c[0]) ? c[0] : null; };

  // A sentence with links or bold letters in it: its words can come in another order than in English.
  function sentence(run) {
    var els = run.filter(isEl);
    if (!els.length || !run.some(function (n) { return isText(n) && /[A-Za-z]{2}/.test(en(n)); })) return null;
    var key = function (inside) { return run.map(function (n) { return isText(n) ? en(n) : OPEN + (inside && only(n) ? en(only(n)).trim() : '') + SHUT; }).join('').replace(/\s+/g, ' ').trim(); };
    var t = look(key(true)), inside = t !== null;
    if (!inside) t = look(key(false));
    if (t === null || t.indexOf(OPEN) < 0) return null;
    var out = [], at = 0, first = run[0], lead = isText(first) && /^\s/.test(en(first)) ? ' ' : '';
    t.split(/\u0001(\d)([^\u0002]*)\u0002/).forEach(function (part, i, all) {
      if (i % 3 === 0) { if (part || (!i && lead)) out.push((i ? '' : lead) + part); }
      else if (i % 3 === 1) { var el = els[part - 1]; out.push(el); if (inside && all[i + 1]) setText(only(el), all[i + 1]); }
    });
    return out.map(function (n) { return typeof n === 'string' ? document.createTextNode(n) : n; });
  }
  function one(el) { // the texts directly inside el
    if (el.closest(SKIP)) return;
    var g = groups.get(el), now = [].slice.call(el.childNodes);
    if (g) { if (same(g.out, now)) return; groups.delete(el); }
    var out = [], run = [], changed = false;
    function close() {
      var s = run.length > 1 ? sentence(run) : null;
      if (s) { changed = true; out = out.concat(s); }
      else { run.forEach(function (n) { if (isText(n) && !done(n)) setText(n, words(en(n))); }); out = out.concat(run); }
      run = [];
    }
    now.forEach(function (n) { if (isEl(n) && BLOCK.test(n.tagName)) { close(); out.push(n); } else if (isText(n) || isEl(n)) run.push(n); else out.push(n); });
    close();
    if (changed) { el.replaceChildren.apply(el, out); groups.set(el, { en: now, out: out }); }
  }
  function same(a, b) { return a.length === b.length && a.every(function (n, i) { return n === b[i]; }); }
  function attr(el) {
    if (el.closest(SKIP)) return;
    ATTRS.forEach(function (a) {
      var v = el.getAttribute(a); if (!v) return;
      var r = attrs.get(el) || {}, was = r[a] && r[a].out === v ? r[a].en : v, out = words(was);
      if (out !== v) { el.setAttribute(a, out); r[a] = { en: was, out: out }; attrs.set(el, r); }
    });
  }
  function all(top) {
    if (top.closest(SKIP)) return;
    [top].concat([].slice.call(top.querySelectorAll('*'))).forEach(function (el) { if (!el.closest('script,style,svg')) { one(el); attr(el); } });
  }
  function back(top) {
    [top].concat([].slice.call(top.querySelectorAll('*'))).forEach(function (el) {
      var g = groups.get(el), r = attrs.get(el);
      if (g) { if (same(g.out, [].slice.call(el.childNodes))) el.replaceChildren.apply(el, g.en); groups.delete(el); }
      el.childNodes.forEach(function (n) { if (isText(n)) { n.data = en(n); texts.delete(n); } });
      if (r) { for (var a in r) if (el.getAttribute(a) === r[a].out) el.setAttribute(a, r[a].en); attrs.delete(el); }
    });
  }

  // Game review, imported games, your own coach, the ladder, the story and blindfold training share the board page but are
  // only in English. While one is open the whole page is in English, with a note: never two languages mixed.
  var ONLY_ENGLISH = ['#review-wrap', '#ex-nav', '#ex-dialog', '#coach-talk', '#ladder-note'];
  function onlyEnglish() {
    if (ONLY_ENGLISH.some(function (s) { var el = document.querySelector(s); return el && !el.hidden; })) return true;
    var bar = document.getElementById('blind-bar'), label = document.getElementById('blind-label');
    return !!bar && !bar.hidden && /^🙈 Level/.test(label.textContent);
  }
  var note;
  function check() {
    var now = onlyEnglish(); if (now === english) return;
    english = now; root.lang = english ? 'en' : lang;
    if (english) back(document.body); else all(document.body);
    if (!note) {
      note = document.createElement('div'); note.className = 'cb-lang-note'; note.lang = lang; note.textContent = notes.part; note.setAttribute('data-own-words', '');
      var nav = document.getElementById('cb-nav'); if (nav) nav.insertAdjacentElement('afterend', note);
    }
    note.hidden = !english;
  }

  document.addEventListener('DOMContentLoaded', function () {
    try {
      addChoices();
      if (!window.CB_WORDS) return; // the words could not be loaded: the page stays in English
      setUp(window.CB_WORDS);
      root.lang = lang; document.title = words(document.title);
      var lead = document.querySelector('main > header .lead'), about = notes[location.pathname];
      if (lead && about) { var p = document.createElement('p'); p.className = 'lead cb-lang-about'; p.textContent = about; lead.insertAdjacentElement('afterend', p); }
      ['confirm', 'alert', 'prompt'].forEach(function (f) { var real = window[f]; window[f] = function (m) { if (!english) arguments[0] = words(String(m)); return real.apply(window, arguments); }; });
      all(document.body); check();
      var seen = new MutationObserver(function (list) {
        check();
        if (!english) {
          var once = new Set();
          list.forEach(function (m) {
            var el = isText(m.target) ? m.target.parentElement : m.target;
            if (!el || !el.isConnected) return;
            if (m.type === 'attributes') { if (m.attributeName !== 'hidden') attr(el); return; }
            if (!once.has(el)) { once.add(el); one(el); }
            m.addedNodes.forEach(function (n) { if (isEl(n) && n.isConnected && !once.has(n)) { once.add(n); all(n); } });
          });
        }
        seen.takeRecords(); // what was just changed here
      });
      seen.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS.concat('hidden') });
    } finally { root.classList.remove('cb-lang-wait'); }
  });
})();
