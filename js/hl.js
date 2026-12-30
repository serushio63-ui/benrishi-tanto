/* 自分で付ける色（ハイライト）。文を選ぶと小窓の下に色のボタンが出る。付けた所を押すと、色を変えるか消せる。
   記録の形は S.h = { 場所: { r: 条, t: 資料の題, a: [[始まり, 終わり, 色, 文], …] } }。
   場所は、条文なら 'patent:29'、資料なら 'doc:…'。始まりと終わりは、もとの文での番号。
   改正や資料の入れ替えで番号がずれた時は、控えてある文と同じ所を探して付ける。見つからなくても記録は残す */
import { el, toast, $ } from './ui.js';
import { S, save } from './store.js';
export const COLORS = { y: '黄', b: '青', p: '桃' };
const info = new WeakMap();
export const docKey = d => `doc:${d.id || `${d.ref}|${d.title}`}`;

/* もとの文での場所。無ければ null */
export function find([s, e, , q], text) {
  if (text.slice(s, e) === q) return [s, e];
  let best = -1; for (let i = text.indexOf(q); i >= 0; i = text.indexOf(q, i + 1)) if (best < 0 || Math.abs(i - s) < Math.abs(best - s)) best = i;
  return best < 0 ? null : [best, best + q.length];
}
/* a の s〜e を色 c にする（c が無ければ消す）。同じ色と重なればつなぎ、違う色とは後から付けたほうを残す */
export function paintOver(a, s, e, c, text) {
  const out = [];
  for (const h of a) {
    const at = find(h, text); if (!at) { out.push(h); continue; }
    const [x, y] = at; if (y <= s || x >= e) { out.push([x, y, h[2], h[3]]); continue; }
    if (h[2] === c) { s = Math.min(s, x); e = Math.max(e, y); continue; }
    if (x < s) out.push([x, s, h[2], text.slice(x, s)]); if (y > e) out.push([e, y, h[2], text.slice(e, y)]);
  }
  if (c) out.push([s, e, c, text.slice(s, e)]);
  return out.filter(h => h[3].trim()).sort((p, q) => p[0] - q[0]);
}

/* 色を付けられる所にする。中の [data-at] は、その行の、もとの文での始まり */
export function markable(box, key, text, meta = {}) { box.dataset.h = key; info.set(box, { text, meta }); draw(box); return box; }
function draw(box) {
  const { text } = info.get(box);
  for (const m of box.querySelectorAll('mark')) m.replaceWith(...m.childNodes); box.normalize();
  const a = (S.h[box.dataset.h]?.a || []).map(h => [find(h, text), h]).filter(([at]) => at); if (!a.length) return;
  for (const b of box.querySelectorAll('[data-at]')) {
    let n = +b.dataset.at; const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT), ts = []; while (w.nextNode()) ts.push(w.currentNode);
    for (const t of ts) {
      const s0 = n, v = t.data; n += v.length; const out = []; let k = 0;
      for (const [[s, e], h] of a) { const x = Math.max(s - s0, 0), y = Math.min(e - s0, v.length); if (x >= y || x < k) continue; if (x > k) out.push(v.slice(k, x)); out.push(el(`mark.${h[2]}`, { 'data-s': h[0] }, v.slice(x, y))); k = y; }
      if (out.length) { if (k < v.length) out.push(v.slice(k)); t.replaceWith(...out); }
    }
  }
}

/* 選んだ所 → [[箱, 始まり, 終わり], …] */
function picked() {
  const g = getSelection(); if (!g?.rangeCount || g.isCollapsed) return [];
  const r = g.getRangeAt(0), out = [];
  for (const box of document.querySelectorAll('#sheet [data-h]')) {
    if (!r.intersectsNode(box)) continue; let s = Infinity, e = -1;
    for (const b of box.querySelectorAll('[data-at]')) {
      if (!r.intersectsNode(b)) continue; const all = document.createRange(); all.selectNodeContents(b); const c = all.cloneRange(), len = b.textContent.length;
      let x = 0, y = len;
      if (r.compareBoundaryPoints(Range.START_TO_START, all) > 0) { c.setEnd(r.startContainer, r.startOffset); x = c.toString().length; }
      if (r.compareBoundaryPoints(Range.END_TO_END, all) < 0) { c.setStart(all.startContainer, all.startOffset); c.setEnd(r.endContainer, r.endOffset); y = c.toString().length; }
      if (x < y) { s = Math.min(s, +b.dataset.at + x); e = Math.max(e, +b.dataset.at + y); }
    }
    if (e < 0) continue; const t = info.get(box).text; while (s < e && !t[s].trim()) s++; while (e > s && !t[e - 1].trim()) e--;
    if (s < e) out.push([box, s, e]);
  }
  return out;
}
function put(list, c) {
  for (const [box, s, e] of list) { const k = box.dataset.h, { text, meta } = info.get(box), a = paintOver(S.h[k]?.a || [], s, e, c, text); if (a.length) S.h[k] = { ...meta, a }; else delete S.h[k]; }
  if (!save()) toast('端末の空きが足りず、保存できませんでした');
  const keys = new Set(list.map(x => x[0].dataset.h)); for (const b of document.querySelectorAll('#sheet [data-h]')) if (keys.has(b.dataset.h)) draw(b);
  document.dispatchEvent(new Event('marked'));
}
export const has = ([box, s, e]) => (S.h[box.dataset.h]?.a || []).some(h => { const at = find(h, info.get(box).text); return at && at[0] < e && at[1] > s; });

/* 色のボタン。iPhoneの「コピー」などの吹き出しと重ならないよう、小窓の下に出す */
let bar, tap = false, wait;
function hide() { clearTimeout(wait); bar?.remove(); bar = null; tap = false; }
function open(list) {
  clearTimeout(wait); bar?.remove(); const foot = $('#sheet .shb'); if (!foot) return;
  const b = (t, c, cls) => el('button.' + cls, { type: 'button', 'aria-label': c ? `${t}色を付ける` : '色を消す', onclick: () => { hide(); getSelection()?.removeAllRanges(); put(list, c); } }, t);
  bar = el('div.hlb', { role: 'group', 'aria-label': 'ハイライト' }, Object.entries(COLORS).map(([c, t]) => b(t, c, c)), list.some(has) && b('消す', null, 'del')); foot.append(bar);
}
if (typeof document !== 'undefined') {
document.addEventListener('selectionchange', () => {
  const list = picked(); if (list.length) { tap = false; open(list); } else if (bar && !tap) { clearTimeout(wait); wait = setTimeout(hide, 350); }   // ボタンを押すと先に選択が外れることがあるので、少し待つ
});
document.addEventListener('click', e => {
  if (e.target.closest?.('.hlb')) return; const m = e.target.closest?.('#sheet mark');
  if (!m || e.target.closest('a')) { if (tap) hide(); return; }
  if (picked().length) return;
  const box = m.closest('[data-h]'), h = S.h[box.dataset.h].a.find(h => h[0] === +m.dataset.s), at = h && find(h, info.get(box).text); if (at) { open([[box, ...at]]); tap = true; }
});
}
