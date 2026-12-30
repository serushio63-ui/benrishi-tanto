/* 部品。文字は必ず textContent で入れる */
import { words } from './words.js';
export const $ = s => document.querySelector(s);
export function el(tag, a = {}, ...kids) {
  const [t, ...cls] = tag.split('.'), e = document.createElement(t || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(a)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'value') e.value = v;
    else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter(x => x !== undefined && x !== null && x !== false)); return e;
}
export const btn = (t, f, cls = 'btn', a = {}) => el('button.' + cls, { type: 'button', onclick: f, ...a }, t);
export const sel = (opts, value, f) => { const s = el('select', { onchange: () => f(s.value) }, opts.map(([v, t]) => el('option', { value: v }, t))); s.value = value; return s; };
export const field = (t, e) => el('label.field', {}, el('span', {}, t), e);
/* 小窓。deep で開くと重なり、「戻る」で前の中身（読んでいた所も）に戻る */
let past = [];
const put = (title, body) => {
  const d = $('#sheet');
  /* 片手で届くように、押す物は下に固定する。中身のうち .nav の物（前の条・次の条）も下に並べる */
  const all = body.flat(9), nav = all.filter(x => x?.classList?.contains('nav'));
  d.replaceChildren(el('div.sh', {}, el('div.shh', {}, el('h2', { tabindex: -1, autofocus: true }, title)), ...all.filter(x => !nav.includes(x)),
    el('div.shb', {}, past.length > 0 && btn('戻る', back), nav.map(n => [...n.children]), btn('閉じる', () => d.close(), 'btn.x'))));
  pull(d);
  if (!d.open) d.showModal(); d.scrollTop = 0;
  d.onclick = e => { if (e.target === d) d.close(); }; d.onclose = () => { past = []; };
};
/* 小窓を指ではらう。下へ：閉じる（一番上を読んでいる時。題と下のボタンの所からは、いつでも）。横へ：条文・青本などを切り替える。
   iPhoneは最初の動きで止めないとスクロールが始まってしまうので、向きは最初の1回で決める */
/* 閉じるまでの遊び（px）。SLACK までは動かさない。FAR まで下げて離すと閉じる（下のボタンの所からは、画面の端が近いので BAR）。
   すばやくはらう時も QUICK は要る。スクロールが止まった直後（REST ミリ秒）は、続けて読んでいるとみて閉じない */
const SLACK = 24, FAR = 150, BAR = 48, QUICK = 90, REST = 350;
/* 文を選んでいる間は、はらう操作をしない */
const picking = () => { const g = getSelection(); return !!g && !g.isCollapsed; };
let pulls;
function pull(d) {
  if (pulls) return; pulls = true; let s = null, moved = -REST;
  const over = () => { d.style.transform = ''; d.classList.remove('let'); s = null; };
  const enough = ms => s.way === 'down' && s.dy > Math.abs(s.dx) * 1.5 && (s.dy > (s.bar ? BAR : FAR) || (s.dy > QUICK && s.dy / ms > .8));
  d.addEventListener('scroll', () => { moved = performance.now(); }, { passive: true });
  d.addEventListener('touchstart', e => {
    const t = e.touches[0]; if (e.touches.length > 1 || e.target.closest('input,select,textarea,.hlb') || picking()) return over();
    s = { x: t.clientX, y: t.clientY, dx: 0, dy: 0, at: e.timeStamp, calm: performance.now() - moved > REST, bar: !!e.target.closest('.shb'), any: !!e.target.closest('.shh,.shb'), way: '' };
  }, { passive: true });
  d.addEventListener('touchmove', e => {
    if (!s) return; if (e.touches.length > 1) return over();
    s.dx = e.touches[0].clientX - s.x; s.dy = e.touches[0].clientY - s.y;
    if (!s.way) {
      if (Math.abs(s.dx) < 3 && Math.abs(s.dy) < 3) return;               // 長押しの指のふるえで、文を選ぶのを止めてしまわない
      if (picking() || e.timeStamp - s.at > 450) return over();            // 長押し（文を選ぶ）
      s.way = Math.abs(s.dx) > Math.abs(s.dy) ? (d.querySelector('.seg') && s.x > 24 ? 'side' : 'none') : s.dy > 0 && (s.any || (d.scrollTop <= 0 && s.calm)) && !d.querySelector('textarea') ? 'down' : 'none';
    }
    if (s.way === 'none') return; if (e.cancelable) e.preventDefault(); if (picking()) return over();
    if (s.way === 'down') { d.style.transform = `translateY(${Math.max(0, s.dy - SLACK) * .7}px)`; d.classList.toggle('let', enough(Infinity)); }
  }, { passive: false });
  d.addEventListener('touchend', e => {
    if (!s) return; const { way, dx, dy } = s, shut = enough(e.timeStamp - s.at); over();
    if (shut) d.close();
    if (way === 'side' && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) { const b = [...d.querySelectorAll('.seg button')], n = b[b.findIndex(x => x.getAttribute('aria-pressed') === 'true') + (dx < 0 ? 1 : -1)]; n?.click(); }
  });
  d.addEventListener('touchcancel', over);
}
function back() { const d = $('#sheet'), [n, y] = past.pop(); d.replaceChildren(n); d.scrollTop = y; }
export function sheet(title, ...body) { past = []; put(title, body); }
export function deep(title, ...body) { const d = $('#sheet'); if (d.open) past.push([d.firstChild, d.scrollTop]); put(title, body); }
/* 開いている小窓の中身だけを入れ替える（前の条・次の条） */
export const swap = (title, ...body) => put(title, body);
/* 小窓をいったん閉じて、あとで同じ所に戻す */
export function hold() { const d = $('#sheet'), n = d.firstChild, y = d.scrollTop, p = past; d.onclose = null; d.close(); past = [];
  return () => { put('', []); past = p; d.replaceChildren(n); d.scrollTop = y; }; }
let tm; export function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tm); tm = setTimeout(() => e.classList.remove('on'), 3200); }
export const paras = t => el('div.txt', {}, t.split('\n').filter(Boolean).map(x => x === '【Point】' ? el('p.pt', {}, 'Point') : el('p', {}, words(x))));
/* 解説。本から起こした物には本の場所を添え、別に解説がある時は、たたんで並べる */
export const whys = c => [c.why && paras(c.why), c.from && el('p.sub', {}, `本の解説：${c.from}`), c.book && el('details.reveal', {}, el('summary', {}, `本の解説（${c.book.title}）`), paras(c.book.why))];
export const hm = ms => { const m = Math.round(ms / 60000); return m < 60 ? `${m}分` : `${Math.floor(m / 60)}時間${m % 60 ? m % 60 + '分' : ''}`; };
export const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
export function download(name, text) {
  const f = new File([text], name, { type: 'application/json' });
  if (navigator.maxTouchPoints && navigator.canShare?.({ files: [f] })) return navigator.share({ files: [f] }).catch(() => {});
  const u = URL.createObjectURL(f), a = el('a', { href: u, download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
}
