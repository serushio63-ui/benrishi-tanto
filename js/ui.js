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
  d.replaceChildren(el('div.sh', {}, el('div.shh', {}, past.length && btn('戻る', back) || null, el('h2', {}, title), btn('閉じる', () => d.close())), ...body));
  if (!d.open) d.showModal(); d.scrollTop = 0;
  d.onclick = e => { if (e.target === d) d.close(); }; d.onclose = () => { past = []; };
};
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
