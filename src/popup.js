// A pop-up with a picture on top: at a daily limit (src/plan.js) and the offer to install the app (src/app-offer.js).
const css = id => `#${id} { box-sizing:border-box; width:min(420px, calc(100vw - 24px)); max-height:calc(100dvh - 20px); overflow-y:auto; padding:0; border:1px solid var(--line); border-radius:12px; background:var(--panel); color:var(--text); text-align:center; outline:none; font-size:16px; line-height:1.45; }
#${id}::backdrop { background:rgba(20,8,14,.72); }
#${id} svg { display:block; width:100%; height:auto; } #${id} .in { padding:18px 20px 20px; }
#${id} h2 { margin:0; padding:0; color:var(--text); font-size:25px; line-height:1.2; text-transform:none; letter-spacing:0; } #${id} p { margin:8px 0 0; color:var(--muted); } #${id} p.more { margin-top:12px; color:var(--text); } #${id} p.more b { color:var(--gold); font-size:18px; }
#${id} .go, #${id} .shut { box-sizing:border-box; display:flex; align-items:center; justify-content:center; width:100%; min-height:46px; margin:10px 0 0; padding:8px 14px; border:1px solid transparent; border-radius:8px; font:700 16px/1.25 var(--body); text-decoration:none; cursor:pointer; }
#${id} .go { margin-top:16px; background:var(--go); color:var(--on-go); } #${id} .shut { background:none; border-color:var(--line); color:var(--text); }
@media (max-width:359px) { #${id} h2 { font-size:21px; } }
@media (max-height:600px) { #${id} svg { height:110px; } #${id} .in { padding:12px 18px 14px; } #${id} h2 { font-size:21px; } }`;
// inside: the picture and <div class="in"> with an <h2>, a <div class="text"> and the buttons. The .shut button, Escape and a tap beside it close it.
export function popup(id, inside, cls = '') {
  const d = document.createElement('dialog'); d.id = id; d.className = cls; d.tabIndex = -1;
  d.innerHTML = `<style>${css(id)}</style>${inside}`;
  d.querySelector('h2').id = id + '-title'; d.querySelector('.text').id = id + '-text';
  d.setAttribute('aria-labelledby', id + '-title'); d.setAttribute('aria-describedby', id + '-text');
  d.querySelector('.shut').onclick = () => d.close();
  // Beside it: only a press that also began there, and not the second click of a double click on the button that opened it.
  const opened = Date.now(); let beside = false;
  const outside = e => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
  d.onpointerdown = e => { beside = outside(e) && Date.now() - opened > 400; };
  d.onclick = e => { if (beside && outside(e)) d.close(); };
  d.onkeydown = e => e.stopPropagation(); // the board behind it has keys of its own
  d.onclose = () => d.remove();
  document.body.append(d); d.showModal(); d.focus(); // on no button yet: the message is read first
  return d;
}
