/* 条文を読む画面と小窓 */
import { el, btn, sel, deep, swap, toast } from './ui.js';
import { S, save } from './store.js';
import { links } from './links.js';
import { words } from './words.js';
import { markable, docKey } from './hl.js';
import { pastOf, item } from './past.js';
import { tools, starOf } from './notes.js';
import { law, lawName, artLabel, docsOf, LAWS, PACKS } from './data.js';

/* 文字の大きさ。条文・青本・審査基準に効く */
const SIZES = [['小', 15], ['中', 17], ['大', 20], ['特大', 24]];
const size = () => Math.min(SIZES.length - 1, Math.max(0, S.set.size | 0));
export const applySize = () => document.documentElement.style.setProperty('--fs', SIZES[size()][1] + 'px');
export const sizeBtn = () => btn(`文字 ${SIZES[size()][0]}`, e => { S.set.size = (size() + 1) % SIZES.length; save(); applySize(); e.currentTarget.textContent = `文字 ${SIZES[size()][0]}`; }, 'btn', { 'aria-label': '文字の大きさを変える' });

const linked = (text, o, head = '') => words(head, links(text, o).map(x => x.ref ? el('a.ref', { href: '#', onclick: e => { e.preventDefault(); openArticle(x.ref); } }, x.t) : x));
export function articleBody(l, a) {
  const o = { own: l.key, self: a.n, order: l.articles.map(x => x.n), st: {} };
  const box = el('div.law', { id: `a-${a.n}` }, a.p.map(([n, ss, its]) => [el(n ? 'p.k' : 'p', {}, linked(ss.join(''), o, n ? n + '　' : '')), its.length ? el('ol', {}, its.map(([d, t, x]) => el(`li.d${Math.min(d, 3)}`, {}, linked(x, o, `${t}　`)))) : null]));
  let n = 0; const text = [...box.querySelectorAll('p,li')].map(b => { b.dataset.at = n; n += b.textContent.length + 1; return b.textContent; }).join('\n');
  return markable(box, `${l.key}:${a.n}`, text, { r: `${l.key}:${a.n}` });
}
const metaOf = d => ({ r: d.ref || d.refs?.[0], t: d.title });
const starts = t => { let n = 0; return t.split('\n').map(l => { const s = n; n += l.length + 1; return s; }); };       // 行ごとの始まりの番号
const docBody = (d, order) => { const r = d.ref || d.refs?.[0], [own, self] = r ? r.split(':') : []; return [d.note && el('p.warn', {}, d.note), markable(el('div', {}, lines(own ? links(d.text, { own, self, order, book: true }) : [d.text], starts(d.text))), docKey(d), d.text, metaOf(d))]; };
/* リンクを付けた文を、行ごとに分ける */
function lines(parts, at) {
  const out = [[]];
  for (const x of parts) { if (x.ref) { out.at(-1).push(el('a.ref', { href: '#', onclick: e => { e.preventDefault(); openArticle(x.ref); } }, x.t)); continue; } x.split('\n').forEach((s, i) => { if (i) out.push([]); if (s) out.at(-1).push(s); }); }
  return out.map((a, i) => a.length > 0 && el(a.length === 1 && /^〔.{1,30}$/.test(a[0]) ? 'h4' : 'p', { 'data-at': at[i] }, words(a))).filter(Boolean);
}
/* 青本の〔字句の解釈〕だけを取り出す → [言葉, 説明, 説明の行ごとの始まりの番号, 言葉の始まりの番号]。説明が2段落以上なら改行でつなぐ */
export function terms(text) {
  const out = [], at = starts(text); let on = false;
  for (const [i, l] of text.split('\n').entries()) { if (l.startsWith('〔')) { on = l.startsWith('〔字句の解釈〕'); continue; } if (!on || !l.trim()) continue; const m = l.match(/^\s*[0-9０-９]*\s*〈(.+?)〉(.*)$/); if (m) out.push([m[1], m[2], [at[i] + l.length - m[2].length], at[i] + l.indexOf('〈') + 1]); else if (out.length) { out.at(-1)[1] += '\n' + l; out.at(-1)[2].push(at[i]); } else out.push(['', l, [at[i]], at[i]]); }
  return out;
}
const orderOf = async ref => { try { return (await law(ref.split(':')[0])).articles.map(a => a.n); } catch { return undefined; } };
async function openDoc(d) {
  const r = d.ref || d.refs?.[0], order = r && await orderOf(r);
  deep(d.ref ? `${lawName(d.ref)} ${artLabel(d.ref)}` : d.title, el('div.bar1', {}, el('p.sub', {}, d.ref ? d.title : ''), sizeBtn()), el('div.law', {}, docBody(d, order)), el('div.row', { style: 'margin-top:18px' }, (d.refs || (d.ref ? [d.ref] : [])).map(r => btn(`${lawName(r)} ${artLabel(r)}`, () => openArticle(r)))));
}

/* 1条の小窓。条文・青本・審査基準・過去問を上で切り替える */
const BOOK = ['patent', 'utility', 'design', 'trademark', 'pct'];     // 青本に解説のある法令
export async function openArticle(ref, show = deep, to) {          // to は { tab: 開く所, s: 色を付けた所の番号 }
  const [key, n] = ref.split(':'); let l;
  try { l = await law(key); } catch (e) { return toast(e.message); }
  const i = l.articles.findIndex(x => x.n === n), a = l.articles[i], order = l.articles.map(x => x.n);
  if (!a) return toast('この条文は、今の法令に見当たりません');
  const groups = new Map(); if (BOOK.includes(key)) groups.set('青本', []);
  for (const d of docsOf(ref)) { const k = d.title.split(/[\s　]/)[0]; groups.set(k, [...(groups.get(k) || []), d]); }
  const { hit, near } = pastOf(ref), body = el('div'), tabs = { 条文: () => [articleBody(l, a), el('p.sub', { style: 'margin-top:18px' }, `e-Gov法令検索（${l.asof} 施行時点）を加工`)] };
  const says = (groups.get('青本') || []).flatMap(d => terms(d.text).map(t => [...t, d]));
  for (const [k, ds] of groups) {
    tabs[k] = () => ds.length ? el('div.law', {}, ds.length === 1 ? [el('p.sub', {}, ds[0].title), docBody(ds[0], order)] : ds.map(d => el('details.doc', {}, el('summary', {}, d.title), docBody(d, order))))
    : el('p.sub', {}, PACKS.some(p => p.docs?.some(d => d.title.startsWith(k))) ? `${k}に、この条だけの解説はありません。` : `${k}の資料がまだ入っていません。「今日」の右上の「設定」→「資料を読み込む」で、${k}のファイル（aohon22.json）を選んでください。`);
    if (k === '青本' && says.length) tabs.語句 = () => el('div.law', {}, el('p.sub', {}, '青本の〔字句の解釈〕から'), [...new Set(says.map(x => x[4].note).filter(Boolean))].map(n => el('p.warn', {}, n)), says.map(([w, t, ats, wat, d]) => markable(el('section.say', {}, w && el('h3', { 'data-at': wat }, w), lines(links(t, { own: key, self: n, order, book: true }), ats)), docKey(d), d.text, metaOf(d))));
  }
  tabs[`過去問 ${hit.length || ''}`.trim()] = () => hit.length ? [el('h3.h', {}, 'この条文が根拠の問題'), el('ul.list', {}, hit.map(c => el('li', {}, item(c)))),
    near.length > 0 && el('details.near', {}, el('summary', {}, `同じテーマのほかの年度（${near.length}問）`), el('p.sub', {}, '解説がまだ無い年度です。この条文が問われているとは限りません。'), el('ul.list', {}, near.map(c => el('li', {}, item(c)))))]
    : el('p.sub', {}, PACKS.some(p => p.cards?.some(c => c.kind === 'past')) ? 'この条文を根拠にした過去問は、解説のある年度には見当たりません。' : '過去問の資料がまだ入っていません。「設定」→「資料を読み込む」で kakomon.json を選んでください。');
  const seg = el('div.seg', { role: 'group', 'aria-label': '見る物' }, Object.keys(tabs).map((k, j) => btn(k, e => pick(e.currentTarget, k), 'sg', { 'aria-pressed': String(!j) })));
  let cur = '条文'; const pos = {};                          // 切り替えても、それぞれ読んでいた所に戻る
  function pick(b, k) { const d = document.querySelector('#sheet'); if (k === cur) return; pos[cur] = d.scrollTop; for (const x of seg.children) x.setAttribute('aria-pressed', String(x === b)); body.replaceChildren(...[tabs[k]()].flat(9).filter(Boolean)); cur = k; d.scrollTop = pos[k] || 0; }
  body.append(...tabs.条文());
  const { star, pen, memo } = tools(ref);
  const go = (j, t) => l.articles[j] ? btn(t, () => openArticle(`${key}:${l.articles[j].n}`, swap)) : null;
  show(`${l.name} ${artLabel(ref)}`, el('p.sub', {}, [a.c, ...a.ch].filter(Boolean).join('／')), el('div.tool', {}, star, pen, sizeBtn()), memo, seg, body, el('div.row.nav', {}, go(i - 1, '前の条'), go(i + 1, '次の条')));
  if (to) { const b = [...seg.children].find(x => x.textContent === to.tab); if (b) pick(b, to.tab); goMark(to.s); }
}
const goMark = s => { const m = document.querySelector(`#sheet mark[data-s="${s}"]`); if (!m) return; const d = m.closest('details'); if (d) d.open = true; m.scrollIntoView({ block: 'center' }); };
/* ノートのハイライトから、その所を開く */
export async function openMark(key, h, s) {
  if (!key.startsWith('doc:')) return openArticle(h.r, deep, { tab: '条文', s });
  const d = PACKS.flatMap(p => p.docs || []).find(d => docKey(d) === key); if (!d) return toast('この資料は、今は入っていません');
  if (d.ref) return openArticle(d.ref, deep, { tab: d.title.split(/[\s　]/)[0], s });
  await openDoc(d); goMark(s);
}
/* 「29の2」「29-2」「第二十九条」ではなく、算用数字だけを番号とみなす */
export const artNo = s => { const m = s.normalize('NFKC').trim().match(/^第?(\d+)条?((?:[のノ_-]\d+)*)$/); return m && m[1] + m[2].replace(/[のノ-]/g, '_'); };

let at = 'patent', word = ''; const shown = new Set();       // 開いている章
export function lawScreen(view) {
  const out = el('div'), q = el('input', { type: 'search', placeholder: '条番号（29の2）か言葉（通常実施権）', 'aria-label': '条文を探す', value: word, enterkeyhint: 'search' });
  let turn = 0, wait;
  if (at.startsWith('pack ') && !PACKS.some(p => 'pack ' + p.id === at)) at = 'patent';
  const draw = async () => {
    const my = ++turn; let l;
    if (at.startsWith('pack ')) {
      const w = word.trim(), all = PACKS.find(p => 'pack ' + p.id === at)?.docs || [], no = artNo(w);
      const hit = all.filter(d => !w || (no ? (d.refs || [d.ref]).some(r => r && r.split(':')[1] === no) : (d.title + d.text).includes(w)));
      out.replaceChildren(el('p.sub', { style: 'margin-top:12px' }, hit.length ? `${hit.length}件` : 'あてはまる所がありません。言葉を短くしてみてください。'),
        el('ul.list', {}, hit.slice(0, 300).map(d => { const i = w && !no ? d.text.indexOf(w) : -1, r = d.ref || d.refs?.[0]; return el('li', {}, btn([el('span', {}, d.ref ? `${lawName(r)} ${artLabel(r)}` : d.title), el('small', {}, i >= 0 ? '…' + d.text.slice(Math.max(0, i - 18), i + 30) + '…' : d.ref ? d.title : '')], () => openDoc(d), 'item')); })),
        hit.length > 300 && el('p.sub', {}, '多いので300件まで出しています。言葉で絞ってください。') || '');
      return;
    }
    try { l = await law(at); } catch (e) { out.replaceChildren(el('p', {}, e.message)); return; }
    if (my !== turn) return;
    const w = word.trim(), no = artNo(w);
    let list = l.articles;
    if (no) list = list.filter(a => a.n === no || a.n.startsWith(no + '_'));
    else if (w) list = list.filter(a => (a.c + JSON.stringify(a.p)).includes(w));
    /* 章ごとにまとめる。ふだんは閉じておき、探している時は全部開く。中の節は見出しで区切る */
    const chs = new Map(); for (const a of list) { const c = a.ch[0] || ''; chs.set(c, [...(chs.get(c) || []), a]); }
    const rows = as => { const ul = el('ul.list'); let sec = ''; for (const a of as) { const s = a.ch.slice(1).join('／'); if (s !== sec) { sec = s; if (s) ul.append(el('li.sec', {}, s)); }
      ul.append(el('li', {}, btn([el('span', {}, starOf(`${at}:${a.n}`) + a.t), el('small', {}, a.c || a.p[0][1].join('').slice(0, 40))], () => openArticle(`${at}:${a.n}`), 'item'))); } return ul; };
    const box = el('div.chs', {}, [...chs].map(([c, as]) => {
      if (!c) return rows(as);
      const key = `${at} ${c}`, on = !!w || shown.has(key), from = artLabel(`${at}:${as[0].n}`), to = artLabel(`${at}:${as.at(-1).n}`);
      const d = el('details', { open: on }, el('summary', {}, el('span', {}, c, el('small', {}, w ? `${as.length}条` : `${from === to ? from : `${from}〜${to}`}　${as.length}条`)))); let made = false;
      const fill = () => { if (!made) { made = true; d.append(rows(as)); } }; if (on) fill();
      d.addEventListener('toggle', () => { if (d.open) fill(); else if (d.getBoundingClientRect().top < 0) d.scrollIntoView(); if (!w) shown[d.open ? 'add' : 'delete'](key); }); return d;
    }));
    out.replaceChildren(el('p.sub', { style: 'margin-top:12px' }, list.length ? `${list.length}条` : 'あてはまる条文がありません。言葉を短くするか、ほかの法令を選んでください。'), box);
  };
  q.addEventListener('input', () => { word = q.value; clearTimeout(wait); wait = setTimeout(draw, 150); });
  view.append(el('h1', { style: 'font-size:24px;margin-bottom:14px' }, '条文'), sel([...LAWS.map(l => [l.key, l.name]), ...PACKS.filter(p => p.docs?.length).map(p => ['pack ' + p.id, p.name])], at, v => { at = v; draw(); }), el('div', { style: 'height:10px' }), q, out);
  draw(); redraw = () => out.isConnected && draw();
}
let redraw = () => {};
document.addEventListener('marked', () => redraw());
export { lawName };
