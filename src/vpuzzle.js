// Puzzle pages made from the YouTube Shorts (/v/<id>): the server fills in the page; this makes the board work.
import { mountPuzzle, MINI_CSS } from './minipuzzle.js';
const $ = id => document.getElementById(id);
const data = $('vp-data');
if (data) {
  document.head.insertAdjacentHTML('beforeend', `<style>${MINI_CSS}</style>`);
  const V = JSON.parse(data.textContent);
  let ctl = null, counted = false;
  const status = (t, kind = '') => { $('status').textContent = t; $('status').className = 'status ' + kind; };
  const start = () => {
    $('after').hidden = true;
    ctl = mountPuzzle($('board'), { id: 'v' + V.id, fen: V.fen, moves: V.moves }, {
      solverFirst: true, drag: true, onStatus: status,
      onDone: r => {
        const clean = r.solved && !r.helped;
        status(clean ? '🎉 Solved! Now watch the Short to see the idea.' : r.solved ? 'Solved, with a hint. Now watch the Short to see the idea.' : !r.shown ? 'Solved, but not on the first try. Now watch the Short to see the idea.' : 'That’s the solution. Watch the Short to see the idea explained.', clean ? 'good' : '');
        if (clean && !counted) { counted = true; fetch(`/api/video-puzzles/${V.id}/solved`, { method: 'POST' }).catch(() => {}); }
        $('after').hidden = false;
        $('after').innerHTML = `<div class="after"><a href="${V.watch}" target="_blank" rel="noopener">▶ Watch the Short</a><a class="ghost" href="/puzzles">More puzzles</a><a class="ghost" href="/board">Play a bot</a></div>`;
      },
    });
    window.__vp = { get state() { return ctl.state; }, moves: V.moves };
  };
  start();
  $('b-hint').onclick = () => ctl && ctl.hint();
  $('b-answer').onclick = () => ctl && ctl.showAnswer();
  $('b-again').onclick = start;
}
