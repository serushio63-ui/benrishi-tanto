/* 部品。文字は必ず textContent で入れる */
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
/* 一番上まで読み戻した所から下へはらうと、小窓が閉じる */
let pulls;
function pull(d) {
  if (pulls) return; pulls = true; let x0, y0, y = 0, on = false;
  const end = ok => { d.style.transform = ''; if (on && ok && y > 90) d.close(); on = false; y0 = undefined; y = 0; };
  d.addEventListener('touchstart', e => { y0 = undefined; if (e.touches.length === 1 && d.scrollTop <= 0 && !e.target.closest('input,select') && !d.querySelector('textarea')) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } }, { passive: true });
  d.addEventListener('touchmove', e => {
    if (y0 === undefined) return; if (e.touches.length > 1) return end(false);
    y = e.touches[0].clientY - y0; const x = Math.abs(e.touches[0].clientX - x0);
    if (!on) { if (Math.max(Math.abs(y), x) < 6) return; if (y <= x) { y0 = undefined; return; } on = true; }
    e.preventDefault(); d.style.transform = `translateY(${Math.max(0, y)}px)`;
  }, { passive: false });
  d.addEventListener('touchend', () => end(true)); d.addEventListener('touchcancel', () => end(false));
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
export const paras = t => el('div.txt', {}, t.split('\n').filter(Boolean).map(x => el(x === '【Point】' ? 'p.pt' : 'p', {}, x === '【Point】' ? 'Point' : x)));
/* 解説。本から起こした物には本の場所を添え、別に解説がある時は、たたんで並べる */
export const whys = c => [c.why && paras(c.why), c.from && el('p.sub', {}, `本の解説：${c.from}`), c.book && el('details.reveal', {}, el('summary', {}, `本の解説（${c.book.title}）`), paras(c.book.why))];
export const hm = ms => { const m = Math.round(ms / 60000); return m < 60 ? `${m}分` : `${Math.floor(m / 60)}時間${m % 60 ? m % 60 + '分' : ''}`; };
export const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
export function download(name, text) {
  const f = new File([text], name, { type: 'application/json' });
  if (navigator.maxTouchPoints && navigator.canShare?.({ files: [f] })) return navigator.share({ files: [f] }).catch(() => {});
  const u = URL.createObjectURL(f), a = el('a', { href: u, download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
}
