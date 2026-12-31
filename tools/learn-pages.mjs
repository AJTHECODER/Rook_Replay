// Guide pages for search engines: /learn/ (index) and /learn/<slug>/ for every lesson (checkmate patterns,
// tactics, the pieces, special rules, opening principles) and every endgame lesson. Plain static pages built
// from src/lesson-data.json and src/endgame-lessons.js, served straight from Cloudflare without the Worker.
// Each page teaches the idea in full (free to read for everyone) and links to the interactive lesson.
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';
import { makeSanAndPlay } from 'chessops/san';

import WORDS from './learn-more.mjs';
const SITE = 'https://checkblitz.com';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slugify = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\(.*?\)/g, '').replace(/^defend:\s*/, '')
  .replace(/['’.!]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^the-/, '').replace(/^-|-$/g, '');
// Puzzle themes the puzzles page can open directly (?theme=).
const PUZZLE_THEMES = new Set(readFileSync(new URL('../src/puzzles.js', import.meta.url), 'utf8').match(/const THEMES = \[([\s\S]*?)\];/)[1]
  .match(/\['(\w+)'/g).map(s => s.slice(2, -1)));

// Names people actually search for.
const PIECE_TITLE = {
  'board-king': ['The chessboard and how the king moves', 'chessboard-and-king'], rook: ['How the rook moves in chess', 'how-the-rook-moves'],
  bishop: ['How the bishop moves in chess', 'how-the-bishop-moves'], queen: ['How the queen moves in chess', 'how-the-queen-moves'],
  knight: ['How the knight moves in chess', 'how-the-knight-moves'], pawn: ['How the pawn moves in chess', 'how-the-pawn-moves'],
};
// Endgame guide names, as people search for them (the page address stays based on the lesson title).
const EG_TITLE = {
  'q-mate': 'How to checkmate with a queen', 'rr-mate': 'Two-rook checkmate: the ladder', 'r-mate': 'How to checkmate with a rook',
  'bb-mate': 'How to checkmate with two bishops', 'bn-mate': 'How to checkmate with bishop and knight', 'nn-mate': 'Checkmate with two knights (with a pawn)',
  'nn-defend': 'Can two knights checkmate? How to defend', 'kp-win': 'King and pawn vs king: how to win', 'kp-draw': 'King and pawn vs king: how to draw',
  breakthrough: 'The pawn breakthrough', outside: 'The outside passed pawn', reti: 'Réti\'s endgame study (1921)', saavedra: 'The Saavedra position (1895)',
  lucena: 'The Lucena position: how to win a rook endgame', philidor: 'The Philidor position: how to draw a rook endgame', 'rook-pawn': 'Rook against a pawn',
  'q-pawn': 'Queen against a pawn on the seventh rank', 'wrong-bishop': 'The wrong bishop: a famous drawn endgame',
};
const LESSON_TITLE = { check: 'Check in chess: three ways to get out of check', 'opening-center': 'Take the centre: a chess opening principle',
  'opening-develop': 'Develop your pieces: a chess opening principle', 'opening-castle': 'Castle early: a chess opening principle' };
const SECTIONS = [
  ['Checkmate patterns', 'checkmates', 'Famous checkmate patterns with real examples: back-rank mate, smothered mate, Arabian mate, Anastasia\'s mate and many more.'],
  ['Endgames', 'endgames', 'How to checkmate with a queen, rooks, bishops or knights, and the key pawn and rook endgames every player should know.'],
  ['Tactics', 'tactics', 'Forks, pins, skewers, discovered attacks and the other tricks that win games.'],
  ['The pieces', 'pieces', 'How every chess piece moves, for complete beginners.'],
  ['Special rules', 'rules', 'Check, castling, en passant, checkmate and stalemate explained.'],
  ['Opening principles', 'opening', 'The three rules for a good start to every game.'],
];

function setupPos(fen) { return Chess.fromSetup(parseFen(fen).unwrap()).unwrap(); }
// "1.Nf6 a2 2.Rh7#" (or "38...Nf3+ 39.Kh1 Rxh2#"), from a FEN and UCI moves.
function sanLine(fen, ucis) {
  const pos = setupPos(fen), out = [];
  let n = pos.fullmoves;
  ucis.forEach((u, i) => {
    const m = parseUci(u); if (!m) throw new Error('bad move ' + u + ' in ' + fen);
    const white = pos.turn === 'white';
    const san = makeSanAndPlay(pos, m);
    if (san === '--') throw new Error('illegal move ' + u + ' in ' + fen);
    out.push(white ? `${n}.${san}` : i === 0 ? `${n}...${san}` : san);
    if (!white) n++;
  });
  return { text: out.join(' '), pos };
}
function mateInOne(fen) {
  const pos = setupPos(fen), res = [];
  for (const [from, dests] of pos.allDests()) for (const to of dests) {
    const p = pos.clone(), m = { from, to };
    const piece = pos.board.get(from);
    if (piece.role === 'pawn' && (to >> 3 === 7 || to >> 3 === 0)) m.promotion = 'queen';
    p.play(m); if (p.isCheckmate()) res.push(m.promotion ? `${'abcdefgh'[from & 7]}${(from >> 3) + 1}${'abcdefgh'[to & 7]}${(to >> 3) + 1}q` : `${'abcdefgh'[from & 7]}${(from >> 3) + 1}${'abcdefgh'[to & 7]}${(to >> 3) + 1}`);
  }
  return res;
}
const ROLE = { pawn: 'P', knight: 'N', bishop: 'B', rook: 'R', queen: 'Q', king: 'K' };
function diagram(pos, label, flip) {
  let cells = '';
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const r = flip ? i : 7 - i, f = flip ? 7 - j : j, sq = r * 8 + f, p = pos.board.get(sq);
    cells += `<i class="${(r + f) % 2 ? 'l' : 'd'}">${p ? `<img src="/pieces/cburnett/${p.color[0]}${ROLE[p.role]}.svg" width="45" height="45" alt="">` : ''}</i>`;
  }
  return `<div class="board" role="img" aria-label="${esc(label)}">${cells}</div>`;
}
const analysisLink = (fen, moves = []) => `/analysis?fen=${encodeURIComponent(fen)}${moves.length ? '&moves=' + moves.join(',') : ''}`;

const LOOK = readFileSync(new URL('../src/look.css', import.meta.url), 'utf8'); // the colours and letters of the whole site
const CSS = `body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 var(--body)}
a{color:var(--accent)}.wrap{max-width:900px;margin:0 auto;padding:20px 20px 60px}
.top{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.brand{font-size:20px;font-weight:800;text-decoration:none;color:var(--text);margin-right:auto}
.btn{display:inline-block;text-decoration:none;font-weight:700;border-radius:10px;padding:9px 16px;border:1px solid var(--line);color:var(--text);background:var(--panel)}
.btn.primary{background:var(--go);border-color:var(--go);color:var(--on-go)}h1{font-size:32px;margin:24px 0 6px;line-height:1.2}h2{font-size:21px;margin:30px 0 8px}h3{font-size:17px;margin:0 0 6px}
.muted{color:var(--muted)}.crumb{font-size:14px;margin-top:18px}.hero{display:flex;gap:24px;flex-wrap:wrap;align-items:flex-start}.hero>div:first-child{flex:1;min-width:260px}
.board{width:280px;height:280px;display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(8,1fr);border-radius:6px;overflow:hidden;flex:none}
.board.sm{width:220px;height:220px}.board i{display:block}.board i.l{background:var(--light)}.board i.d{background:var(--dark)}.board img{width:100%;height:100%;display:block}
.moves{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:14px}.ctas{display:flex;gap:10px;flex-wrap:wrap;margin:16px 0}
.ex{display:flex;gap:20px;flex-wrap:wrap;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:16px;margin:14px 0}.ex>div:last-child{flex:1;min-width:240px}
details{margin-top:10px}summary{cursor:pointer;font-weight:700;color:var(--accent)}details .board{margin-top:10px}
.goal{display:inline-block;font-size:13px;font-weight:700;border-radius:999px;padding:2px 10px;background:var(--panel);border:1px solid var(--line);color:var(--muted)}
ol,ul{padding-left:22px}li{margin:4px 0}.notes li b{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:14px}
.cols{columns:3 230px;column-gap:24px}.cols a{display:block;break-inside:avoid;padding:3px 0}footer{margin-top:40px;font-size:13px;color:var(--muted)}
@media print{.board{-webkit-print-color-adjust:exact;print-color-adjust:exact}.btn.primary{background:none;border-color:#777;color:#111}}`;
const page = ({ title, desc, path, body }) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#1d0e15"><title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${path}"><link rel="icon" href="/icons/favicon-32.png" type="image/png">
<meta property="og:type" content="article"><meta property="og:site_name" content="CheckBlitz"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}${path}"><meta property="og:image" content="${SITE}/landing/og.jpg">
<script>(function(){var t='light';try{t=localStorage.getItem('cb-theme')||'light'}catch(e){}if(t==='auto')t=window.matchMedia&&matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';document.documentElement.setAttribute('data-theme',t)})()</script><style>${CSS}</style><style>${LOOK}</style></head><body><main class="wrap">
<div class="top"><a class="brand" href="/">CheckBlitz</a><a class="btn" href="/learn/">All guides</a><a class="btn" href="/openings/">Openings</a><a class="btn primary" href="/guest">Play now</a></div>
${body}
<footer>CheckBlitz by Rook_Replay · <a href="/learn/">Chess guides</a> · <a href="/openings/">Openings</a> · <a href="/credits">Credits</a> · <a href="/privacy">Privacy</a> · <a href="/contact">Contact</a></footer>
</main></body></html>
`;
const short = (s, n = 158) => s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1)) + '…';

function guides() {
  const lessons = JSON.parse(readFileSync(new URL('../src/lesson-data.json', import.meta.url), 'utf8'));
  const egSrc = readFileSync(new URL('../src/endgame-lessons.js', import.meta.url), 'utf8').replace(/export const /g, 'const ');
  const EG = new Function(egSrc + '\nreturn LESSONS;')();
  const items = [];
  const sectionOf = g => ({ 'Checkmate patterns': 'Checkmate patterns', Tactics: 'Tactics', 'The pieces': 'The pieces', 'Special rules': 'Special rules',
    'Opening principles': 'Opening principles', 'Endgame ideas': 'Endgames' }[g]);
  for (const l of lessons) {
    const [title, slug] = PIECE_TITLE[l.id] || [LESSON_TITLE[l.id] || l.title, slugify(l.title)];
    items.push({ kind: 'lesson', l, title, slug, section: sectionOf(l.group) || 'Tactics' });
  }
  for (const l of EG) items.push({ kind: 'endgame', l, title: EG_TITLE[l.id] || l.title.replace(/^Defend:\s*/, ''), slug: slugify(l.title), section: 'Endgames' });
  const seen = new Set();
  for (const it of items) { if (seen.has(it.slug)) throw new Error('duplicate guide slug ' + it.slug); seen.add(it.slug); }
  return items;
}
const nameOf = (o, i, all) => { const short = x => x.title.replace(/:.*/, ''); return all.filter(x => short(x) === short(o)).length > 1 ? o.title : short(o); };
// For other pages: links to the guides of some sections.
export const guideLinks = (...sections) => guides().filter(o => sections.includes(o.section)).map((o, i, all) => `<a href="/learn/${o.slug}/">${esc(nameOf(o, i, all))}</a>`).join(', ');

export async function buildLearnPages(outDir) {
  const items = guides();
  const link = slug => { const o = items.find(o => o.slug === slug); if (!o) throw new Error('learn-more.mjs: no guide ' + slug); return `<a href="/learn/${o.slug}/">${esc(o.title)}</a>`; };
  Object.keys(WORDS).forEach(link);

  mkdirSync(outDir, { recursive: true });
  const urls = [];
  for (const it of items) {
    const path = `/learn/${it.slug}/`;
    const siblings = items.filter(o => o.section === it.section && o !== it);
    const related = `<h2>More ${esc(it.section.toLowerCase())}</h2><div class="cols">${siblings.map(o => `<a href="/learn/${o.slug}/">${esc(o.title)}</a>`).join('')}</div>`;
    const crumb = `<div class="crumb muted"><a href="/learn/">Chess guides</a> › <a href="/learn/#${SECTIONS.find(s => s[0] === it.section)[1]}">${esc(it.section)}</a></div>`;
    let title, desc, body;
    if (it.kind === 'lesson') {
      const l = it.l;
      const fixed = PIECE_TITLE[l.id] || LESSON_TITLE[l.id];
      const name = fixed ? it.title : it.title.replace(/\s*\(.*?\)\s*/g, ' ').trim();
      title = LESSON_TITLE[l.id] ? `${it.title} | CheckBlitz` : fixed ? `${it.title}: explained with examples | CheckBlitz` : `${name} in chess: explained with examples | CheckBlitz`;
      desc = short(`${l.text.join(' ')}`);
      const exs = l.exercises.map((e, i) => {
        const pos = setupPos(e.fen), flip = pos.turn === 'black';
        let ans = e.moves || (e.accept && [e.accept[0]]) || (e.goal === 'mate' ? mateInOne(e.fen).slice(0, 1) : []);
        let line = null, endPos = null;
        if (ans.length) { const r = sanLine(e.fen, ans); line = r.text; endPos = r.pos; }
        const others = e.accept && e.accept.length > 1 ? e.accept.slice(1).map(u => sanLine(e.fen, [u]).text) : [];
        return `<div class="ex">${diagram(pos, `Example ${i + 1}: ${e.prompt}`, flip)}<div>
<h3>${l.exercises.length > 1 ? `Example ${i + 1}` : 'Try it'}</h3><p>${esc(e.prompt)}</p>${e.hint ? `<p class="muted">Hint: ${esc(e.hint)}</p>` : ''}
<details><summary>Show the answer</summary>${line ? `<p class="moves">${esc(line)}</p>` : ''}${others.length ? `<p class="muted">Also good: <span class="moves">${esc(others.join(', '))}</span></p>` : ''}<p>${esc(e.after || '')}</p>
${endPos ? diagram(endPos, 'Position after the answer', flip).replace('class="board"', 'class="board sm"') : ''}</details>
<p><a href="${esc(analysisLink(e.fen))}">Set this position up on the analysis board</a></p></div></div>`;
      }).join('');
      const theme = l.puzzles && PUZZLE_THEMES.has(l.puzzles) ? l.puzzles : null;
      body = `${crumb}<h1>${esc(name)}</h1>
${l.text.map(p => `<p>${esc(p)}</p>`).join('')}
<div class="ctas"><a class="btn primary" href="/lessons?l=${esc(l.id)}">Practise it in the interactive lesson</a>${theme ? `<a class="btn" href="/puzzles?mode=themes&theme=${theme}">Puzzles: ${esc(name)}</a>` : ''}<a class="btn" href="/guest">Play a game</a></div>
<h2>${l.exercises.length > 1 ? `${l.exercises.length} examples` : 'Example'}</h2>
<p class="muted">Try to find the move yourself before you open the answer.</p>
${exs}
${WORDS[it.slug] ? `<h2>In your own games</h2>\n${WORDS[it.slug][0].map(p => `<p>${esc(p)}</p>`).join('\n')}\n<p>These belong together: ${WORDS[it.slug][1].map(link).join(', ')}.</p>\n` : ''}${related}`;
    } else {
      const l = it.l, pos = setupPos(l.fen), flip = pos.turn === 'black';
      title = `${it.title} | Chess endgame guide | CheckBlitz`;
      desc = short(`${l.explain.idea} ${l.text}`);
      const ucis = l.demo.split(' ').filter(Boolean);
      const demo = sanLine(l.fen, ucis);
      // Notes shown after the move they belong to.
      const p2 = setupPos(l.fen), sans = [];
      let n = p2.fullmoves;
      for (let i = 0; i < ucis.length; i++) { const w = p2.turn === 'white'; const s = makeSanAndPlay(p2, parseUci(ucis[i])); sans.push(w ? `${n}.${s}` : `${n}...${s}`); if (!w) n++; }
      const notes = Object.entries(l.notes || {}).map(([k, v]) => [+k, v]).filter(([k]) => k < sans.length).sort((a, b) => a[0] - b[0]);
      const goalName = { mate: 'Goal: checkmate', promote: 'Goal: make a queen', draw: `Goal: hold the draw${l.survive ? ` for ${l.survive} moves` : ''}` }[l.goal];
      body = `${crumb}<div class="hero"><div>
<h1>${esc(it.title)}</h1><p><span class="goal">${esc(goalName)}</span> <span class="muted">${pos.turn === 'white' ? 'White' : 'Black'} to move</span></p>
<p>${esc(l.text)}</p>
<div class="ctas"><a class="btn primary" href="/endgames?l=${esc(l.id)}">Try it against Stockfish</a><a class="btn" href="${esc(analysisLink(l.fen))}">Analysis board</a></div>
</div>${diagram(pos, `Starting position: ${it.title}`, flip)}</div>
<h2>The idea</h2><p>${esc(l.explain.idea)}</p>
<h2>How to do it</h2><ol>${l.explain.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
${l.explain.mistakes && l.explain.mistakes.length ? `<h2>Common mistakes</h2><ul>${l.explain.mistakes.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
<h2>Example line</h2><p class="moves">${esc(demo.text)}</p>
${notes.length ? `<ul class="notes">${notes.map(([k, v]) => `<li><b>${esc(sans[k])}</b> ${esc(v)}</li>`).join('')}</ul>` : ''}
<p><a href="${esc(analysisLink(l.fen, ucis))}">Play through this line on the analysis board</a></p>
${diagram(demo.pos, 'Final position of the example line', flip).replace('class="board"', 'class="board sm"')}
${related}`;
    }
    mkdirSync(`${outDir}/${it.slug}`, { recursive: true });
    writeFileSync(`${outDir}/${it.slug}/index.html`, page({ title, desc, path, body }));
    urls.push(path);
  }
  const body = `<h1>Chess guides</h1>
<p>Free guides to ${items.length} chess ideas, each with examples you can try yourself: checkmate patterns, endgames, tactics and the rules. Every guide links to an interactive lesson where you play the moves.</p>
${SECTIONS.map(([name, id, blurb]) => { const list = items.filter(o => o.section === name); return list.length ? `<h2 id="${id}">${esc(name)}</h2><p class="muted">${esc(blurb)}</p><div class="cols">${list.map(o => `<a href="/learn/${o.slug}/">${esc(o.title)}</a>`).join('')}</div>` : ''; }).join('')}`;
  writeFileSync(`${outDir}/index.html`, page({ title: `Chess guides: ${items.length} checkmate patterns, endgames and tactics | CheckBlitz`,
    desc: `Free chess guides with examples: ${items.filter(o => o.section === 'Checkmate patterns').length} checkmate patterns, ${items.filter(o => o.section === 'Endgames').length} endgames, ${items.filter(o => o.section === 'Tactics').length} tactics, and how every piece moves.`, path: '/learn/', body }));
  return ['/learn/', ...urls];
}
