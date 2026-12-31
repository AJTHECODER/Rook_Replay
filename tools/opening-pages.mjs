// Opening pages for search engines: /openings/ (all opening families) and /openings/<family>/ (every named
// variation of one family, with its moves). Plain static pages, built from data/openings.json (the Lichess
// chess-openings list, CC0) and served straight from Cloudflare without the Worker.
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { Chess } from 'chessops/chess';
import { parseSan } from 'chessops/san';
import { makeUci } from 'chessops/util';
import BEST from './opening-texts.mjs';
import MORE from './opening-texts-more.mjs';

const TEXTS = { ...MORE, ...BEST };

const SITE = 'https://checkblitz.com';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slug = name => name.toLowerCase().replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// Openings that also have a practice line on the main page (src/openings.js).
const PRACTICE = {
  'Italian Game': 'italian', 'Ruy Lopez': 'ruy', 'Scotch Game': 'scotch', 'English Opening': 'english', 'Sicilian Defense': 'najdorf',
  'French Defense': 'french', 'Caro-Kann Defense': 'caro', 'Scandinavian Defense': 'scandi', "Queen's Gambit Declined": 'qgd',
  "Queen's Gambit": 'qg', "Queen's Gambit Accepted": 'qg', "King's Indian Defense": 'kid', 'London System': 'london',
};
const PRACTICE_NAME = { italian: 'Italian Game', ruy: 'Ruy Lopez', scotch: 'Scotch Game', english: 'English Opening', najdorf: 'Sicilian Najdorf',
  french: 'French Defence', caro: 'Caro-Kann Defence', scandi: 'Scandinavian Defence', qgd: "Queen's Gambit Declined", qg: "Queen's Gambit", kid: "King's Indian Defence", london: 'London System' };

function play(sanLine) {
  const pos = Chess.default(), ucis = [];
  for (const s of sanLine.split(' ').filter(Boolean)) { const m = parseSan(pos, s); if (!m) return null; ucis.push(makeUci(m)); pos.play(m); }
  return { pos, ucis };
}
const numbered = sanLine => sanLine.split(' ').map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}.` : '') + s).join(' ');
const ROLE = { pawn: 'P', knight: 'N', bishop: 'B', rook: 'R', queen: 'Q', king: 'K' };
function diagram(pos, label) {
  let cells = '';
  for (let r = 7; r >= 0; r--) for (let f = 0; f < 8; f++) {
    const sq = r * 8 + f, p = pos.board.get(sq);
    cells += `<i class="${(r + f) % 2 ? 'l' : 'd'}">${p ? `<img src="/pieces/cburnett/${p.color[0]}${ROLE[p.role]}.svg" alt="">` : ''}</i>`;
  }
  return `<div class="board" role="img" aria-label="${esc(label)}">${cells}</div>`;
}
const LOOK = readFileSync(new URL('../src/look.css', import.meta.url), 'utf8'); // the colours and letters of the whole site
const CSS = `body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 var(--body)}
a{color:var(--accent)}.wrap{max-width:900px;margin:0 auto;padding:20px 20px 60px}
.top{display:flex;align-items:center;gap:14px;flex-wrap:wrap}.brand{font-size:20px;font-weight:800;text-decoration:none;color:var(--text);margin-right:auto}
.btn{display:inline-block;text-decoration:none;font-weight:700;border-radius:10px;padding:9px 16px;border:1px solid var(--line);color:var(--text);background:var(--panel)}
.btn.primary{background:var(--go);border-color:var(--go);color:var(--on-go)}h1{font-size:32px;margin:24px 0 6px;line-height:1.2}h2{font-size:20px;margin:28px 0 8px}
.muted{color:var(--muted)}.hero{display:flex;gap:24px;flex-wrap:wrap;align-items:flex-start;margin-top:24px}.hero h1{margin-top:0}.hero>div:first-child{flex:1;min-width:260px}
.board{width:280px;height:280px;flex:0 0 280px;display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(8,1fr);border-radius:6px;overflow:hidden;flex:none}
.board i{display:block;position:relative}.board i.l{background:var(--light)}.board i.d{background:var(--dark)}.board img{width:100%;height:100%;display:block}
.moves{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:14px}.ctas{display:flex;gap:10px;flex-wrap:wrap;margin:14px 0}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{text-align:left;padding:7px 8px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--muted);font-weight:600}td.eco{white-space:nowrap;color:var(--muted)}.cols{columns:3 230px;column-gap:24px}.cols a{display:block;break-inside:avoid;padding:3px 0}
.cols small{color:var(--muted)}ul{padding-left:22px;margin:0 0 12px}.plans{display:grid;grid-template-columns:1fr 1fr;gap:0 32px}@media(max-width:640px){.plans{grid-template-columns:1fr}}footer{margin-top:40px;font-size:13px;color:var(--muted)}
@media print{.board{-webkit-print-color-adjust:exact;print-color-adjust:exact}.btn.primary{background:none;border-color:#777;color:#111}}`;
const page = ({ title, desc, path, body }) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#1d0e15"><title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${path}"><link rel="icon" href="/icons/favicon-32.png" type="image/png">
<meta property="og:type" content="website"><meta property="og:site_name" content="CheckBlitz"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}${path}"><meta property="og:image" content="${SITE}/icons/icon-512.png">
<script>(function(){var t='light';try{t=localStorage.getItem('cb-theme')||'light'}catch(e){}if(t==='auto')t=window.matchMedia&&matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';document.documentElement.setAttribute('data-theme',t)})()</script><style>${CSS}</style><style>${LOOK}</style></head><body><main class="wrap">
<div class="top"><a class="brand" href="/">CheckBlitz</a><a class="btn" href="/learn/">Chess guides</a><a class="btn" href="/openings/">All openings</a><a class="btn primary" href="/guest">Play now</a></div>
${body}
<footer><a href="/credits">Credits</a> · <a href="/privacy">Privacy</a></footer>
</main></body></html>
`;

// The words about one of the best-known openings (opening-texts.mjs). fams: the openings that have a page.
const START = encodeURIComponent('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
const onBoard = sanLine => `<a class="moves" href="/analysis?fen=${START}&amp;moves=${play(sanLine).ucis.join(',')}">${esc(numbered(sanLine))}</a>`;
function mistake([bad, answer, why]) {
  const there = play(`${bad} ${answer}`).pos, n = bad.split(' ').length, number = Math.ceil(n / 2) + (n % 2 ? '…' : '.'), reply = (n % 2 ? number : `${n / 2 + 1}.`) + answer;
  return `<h2>A common mistake</h2>
<div class="hero"><div><p>${onBoard(bad)}?</p><p>${esc(why)}</p><p>The answer is <b>${esc(reply)}</b>, as on the board here.</p></div>${diagram(there, `Position after ${numbered(`${bad} ${answer}`)}`)}</div>
`;
}
function words(fam, T, fams) {
  for (const o of T.see) if (!fams.has(o)) throw new Error(`opening-texts.mjs, ${fam}: no page for ${o}`);
  const ul = list => `<ul>${list.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
  // Openings that lead here from their own "Similar openings", so that every page can be reached from more than the list.
  const from = Object.keys(TEXTS).filter(o => o !== fam && TEXTS[o].see.includes(fam) && !T.see.includes(o)).slice(0, 6 - T.see.length);
  return `<h2>The idea</h2>
${T.idea.map(p => `<p>${esc(p)}</p>`).join('\n')}
<div class="plans"><div><h2>White’s plan</h2>${ul(T.white)}</div><div><h2>Black’s plan</h2>${ul(T.black)}</div></div>
<h2>${T.lines.length > 1 ? 'Lines to know' : 'A line to know'}</h2>
${T.lines.map(([name, moves, say]) => `<p><b>${esc(name)}.</b> ${onBoard(moves)}<br>${esc(say)}</p>`).join('\n')}
${T.mistake ? mistake(T.mistake) : ''}<h2>Is it for you?</h2>
<p>${esc(T.suits)}</p>
<p>${T.study ? `Learn it move by move in the <a href="/opening-study#${T.study}">opening study</a>. ` : ''}Similar openings: ${[...T.see, ...from].map(o => `<a href="/openings/${slug(o)}/">${esc(o)}</a>`).join(', ')}. For quick wins, look at the <a href="/traps">opening traps</a>.</p>`;
}

export function buildOpeningPages(dataPath, outDir) {
  const all = JSON.parse(readFileSync(dataPath, 'utf8')); // [eco, name, "SAN SAN ..."]
  const fams = new Map();
  for (const [eco, name, moves] of all) {
    const fam = name.split(':')[0].trim();
    if (!fams.has(fam)) fams.set(fam, []);
    fams.get(fam).push({ eco, name, moves });
  }
  for (const name of Object.keys(TEXTS)) if (!fams.has(name)) throw new Error(`opening-texts.mjs: no opening ${name}`);
  for (const name of fams.keys()) if (!TEXTS[name]) throw new Error(`opening-texts-more.mjs: no words for ${name}`);
  mkdirSync(outDir, { recursive: true });
  const index = [], urls = [];
  for (const [fam, lines] of fams) {
    lines.sort((a, b) => a.moves.split(' ').length - b.moves.split(' ').length || a.name.localeCompare(b.name));
    const T = TEXTS[fam], main = { ...(lines.find(l => l.name === fam) || lines[0]), ...(T.start ? { moves: T.start } : {}) };
    const played = play(main.moves);
    if (!played) continue;
    const s = slug(fam), path = `/openings/${s}/`;
    const ecos = [...new Set(lines.map(l => l.eco))].sort();
    const ecoText = ecos.length === 1 ? `ECO code ${ecos[0]}` : `ECO codes ${ecos[0]}–${ecos[ecos.length - 1]}`;
    const n = lines.length;
    const practice = PRACTICE[fam];
    const analysis = `/analysis?fen=${encodeURIComponent('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')}&moves=${played.ucis.join(',')}`;
    const rows = lines.map(l => {
      const p = play(l.moves);
      const link = p ? `/analysis?fen=${encodeURIComponent('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')}&moves=${p.ucis.join(',')}` : null;
      return `<tr><td>${esc(l.name.includes(':') ? l.name.slice(l.name.indexOf(':') + 1).trim() : 'Main line')}</td><td class="moves">${link ? `<a href="${esc(link)}">${esc(numbered(l.moves))}</a>` : esc(numbered(l.moves))}</td><td class="eco">${esc(l.eco)}</td></tr>`;
    }).join('');
    const title = `${fam}: idea, plans and ${n === 1 ? 'moves' : 'all variations'} | CheckBlitz`;
    const desc = `${fam} for White and Black: ${numbered(main.moves)}. The idea, both plans, ${T.lines.length > 1 ? 'the lines' : 'a line'} to know${T.mistake ? ', a common mistake' : ''} and ${n === 1 ? 'who it suits' : `all ${n} named variations with their moves`}.`;
    const body = `<div class="hero"><div>
<h1>${esc(fam)}</h1>
<p class="moves">${esc(numbered(main.moves))}</p>
<p>The ${esc(fam)} (${esc(ecoText)}) begins with the moves above. CheckBlitz knows ${n} named variation${n === 1 ? '' : 's'} of it, listed below with their moves. Click any line to play it through on the free analysis board with Stockfish.</p>
<div class="ctas"><a class="btn primary" href="${esc(analysis)}">Open on the analysis board</a>${practice ? `<a class="btn" href="/guest?practice=${practice}">Practise the ${esc(PRACTICE_NAME[practice])} against Stockfish</a>` : ''}<a class="btn" href="/guest">Play a game</a></div>
</div>${diagram(played.pos, `Position after ${numbered(main.moves)}`)}</div>
${words(fam, T, fams)}
<h2>${n === 1 ? 'The named variation' : `All ${n} variations`}</h2>
<table><thead><tr><th>Variation</th><th>Moves</th><th>ECO</th></tr></thead><tbody>${rows}</tbody></table>`;
    mkdirSync(`${outDir}/${s}`, { recursive: true });
    writeFileSync(`${outDir}/${s}/index.html`, page({ title, desc, path, body }));
    index.push({ fam, s, n, first: main.moves.split(' ')[0], moves: main.moves });
    urls.push(path);
  }
  // The index page, grouped by White's first move.
  const groups = new Map();
  for (const o of index) { const k = ['e4', 'd4', 'c4', 'Nf3'].includes(o.first) ? `1.${o.first}` : 'Other first moves'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(o); }
  const order = ['1.e4', '1.d4', '1.c4', '1.Nf3', 'Other first moves'];
  const total = index.reduce((t, o) => t + o.n, 0);
  const body = `<h1>Chess openings</h1>
<p>All ${index.length} opening families and ${total.toLocaleString('en')} named variations, with their moves. Pick one to see every variation, play it through on the analysis board, or practise it against Stockfish.</p>
${order.filter(k => groups.has(k)).map(k => `<h2>${esc(k)}</h2><div class="cols">${groups.get(k).sort((a, b) => a.fam.localeCompare(b.fam)).map(o => `<a href="/openings/${o.s}/">${esc(o.fam)} <small>${o.n} · ${esc(numbered(o.moves))}</small></a>`).join('')}</div>`).join('')}`;
  writeFileSync(`${outDir}/index.html`, page({ title: `Chess openings: all ${index.length} openings and ${total.toLocaleString('en')} variations | CheckBlitz`,
    desc: `Every chess opening and its named variations with the moves: ${index.length} openings, ${total.toLocaleString('en')} variations. Play through any line on a free analysis board.`, path: '/openings/', body }));
  return ['/openings/', ...urls];
}
