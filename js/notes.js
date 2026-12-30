/* ノート：間違えた問題と根拠の条文、条文の印とメモ */
import { el, btn, sel, field, paras, deep, toast, $, whys } from './ui.js';
import { S, save } from './store.js';
import { SUBJECTS, KINDS, SOLID } from './config.js';
import { byId, LAWS, law, lawName, artLabel } from './data.js';
import { start, note } from './quiz.js';
import { openArticle, openMark, articleBody, sizeBtn } from './laws.js';
import { COLORS } from './hl.js';
import { openPast, pastName } from './past.js';

/* ---- 間違えた問題 ---- */
const f = { by: '', subject: '', all: false, color: '' };
/* 最後に間違えた物が先。その次は、間違えた数の多い順 */
export const missed = (subject, all) => Object.entries(S.c).filter(([id, s]) => s[4] > 0 && (all || s[1] < SOLID) && byId.has(id) && (!subject || byId.get(id).subject === subject))
  .sort(([, a], [, b]) => !!a[3] - !!b[3] || b[4] - a[4]).map(([id]) => byId.get(id));
const title = c => c.year ? pastName(c) : c.refs[0] ? `${lawName(c.refs[0])} ${artLabel(c.refs[0])}` : KINDS[c.kind];
const short = c => (c.kind === 'cap' ? `見出しは「${c.choices[c.answer]}」` : c.src || c.q).replace(/\s+/g, ' ').slice(0, 46);
function entry(c) {
  const s = S.c[c.id], box = el('details.miss', {}, el('summary', {}, el('span', {}, el('b', {}, title(c)), el('small', {}, `${short(c)}…`), el('small', {}, `${s[4]}回間違い・${s[3] ? '最後は正解' : s[5] ? '最後は「分からない」' : '最後は不正解'}`))));
  box.addEventListener('toggle', () => {
    if (!box.open || box.children.length > 1) return;
    const right = [c.answer, ...(c.also || [])], m = S.m[c.id];
    box.append(el('div', {}, c.kind === 'past' ? el('p', {}, `正解は${right.map(k => k + 1).join('と')}：${right.map(k => c.choices[k]).join('／')}`) : c.kind === 'limb' ? [paras(c.q), el('p', {}, `答えは ${c.choices[c.answer]}`)] : c.kind === 'cap' ? null : paras(c.src || c.q),
      whys(c), m && el('p.memo', {}, [m.loc, m.t].filter(Boolean).join('\n')),
      el('div.row', {}, c.refs.map(r => btn(`${artLabel(r)}を読む`, () => openArticle(r))), c.year && btn('問題を見る', () => openPast(c)), btn('解き直す', () => start([c], done)), btn('メモ', () => note(c)))));
  });
  return el('li', {}, box);
}
const done = () => document.dispatchEvent(new Event('studied'));
function missScreen(v, redraw) {
  const list = missed(f.subject, f.all), any = Object.values(S.c).some(s => s[4] > 0);
  if (!any) return v.append(el('p.sub', { style: 'margin-top:16px' }, '間違えた問題は、根拠の条文といっしょに、ひとりでにここへ集まります。'));
  v.append(field('科目', sel([['', 'すべての科目'], ...Object.entries(SUBJECTS).map(([k, s]) => [k, s.name])], f.subject, x => { f.subject = x; redraw(); })),
    el('label.check', {}, el('input', { type: 'checkbox', checked: f.all, onchange: e => { f.all = e.target.checked; redraw(); } }), '定着した問題も出す'),
    list.length ? btn(`上から${Math.min(20, list.length)}問を解き直す`, () => start(list.slice(0, 20), done), 'go', { style: 'margin:10px 0' }) : el('p.sub', {}, 'あてはまる問題はありません。'),
    el('p.sub', {}, `${list.length}問${list.length > 200 ? '（上から200問まで出しています）' : ''}`), el('ul.list', {}, list.slice(0, 200).map(entry)));
}

/* ---- 条文の印とメモ（S.a の形は { 'patent:29': { s: 印なら1, t: メモ } }） ---- */
const inOrder = (list, of) => { const o = LAWS.map(l => l.key), n = r => r.split(':')[1].split('_').map(Number);
  return list.sort((p, q) => { const a = of(p), b = of(q); if (!a || !b) return !a - !b; const i = o.indexOf(a.split(':')[0]) - o.indexOf(b.split(':')[0]); if (i) return i; const x = n(a), y = n(b); for (let k = 0; k < 4; k++) if ((x[k] || 0) !== (y[k] || 0)) return (x[k] || 0) - (y[k] || 0); return 0; }); };
export const marked = () => inOrder(Object.keys(S.a).filter(r => LAWS.some(l => l.key === r.split(':')[0])), r => r);
export const starOf = ref => S.a[ref]?.s ? '★ ' : '';
function put(ref, o) { const a = { ...S.a[ref], ...o }; if (!a.s) delete a.s; if (!a.t) delete a.t; if (Object.keys(a).length) S.a[ref] = a; else delete S.a[ref]; if (!save()) toast('端末の空きが足りず、保存できませんでした'); document.dispatchEvent(new Event('marked')); }
/* 条文の小窓に置く、印とメモのボタンと、メモの文 */
export function tools(ref) {
  const memo = el('p.memo'), say = () => { const a = S.a[ref] || {}; star.textContent = a.s ? '★ 印あり' : '☆ 印'; star.setAttribute('aria-pressed', String(!!a.s)); pen.textContent = a.t ? 'メモを直す' : 'メモ'; memo.textContent = a.t || ''; memo.hidden = !a.t; };
  const star = btn('', () => { put(ref, { s: S.a[ref]?.s ? 0 : 1 }); say(); }, 'btn', { 'aria-label': 'この条に印を付ける' });
  const pen = btn('', () => { const t = el('textarea', { rows: 6, value: S.a[ref]?.t || '' }); deep('条文のメモ', field(`${lawName(ref)} ${artLabel(ref)}`, t), btn('保存する', () => { put(ref, { t: t.value.trim() }); say(); $('#sheet .shb .btn').click(); }, 'go', { style: 'margin-top:16px' })); });
  say(); return { star, pen, memo };
}
async function readAll(refs) {
  const parts = [];
  for (const r of refs) { const [k, n] = r.split(':'); let l; try { l = await law(k); } catch (e) { return toast(e.message); } const a = l.articles.find(x => x.n === n); if (a) parts.push(el('section.read', {}, el('h3', {}, btn(`${l.name} ${artLabel(r)}${a.c ? `（${a.c}）` : ''}`, () => openArticle(r), 'item')), S.a[r]?.t && el('p.memo', {}, S.a[r].t), articleBody(l, a))); }
  deep(`印とメモの条文（${parts.length}条）`, el('div.tool', {}, sizeBtn()), parts);
}
function markScreen(v) {
  const refs = marked();
  if (!refs.length) return v.append(el('p.sub', { style: 'margin-top:16px' }, '条文を開いて「☆ 印」か「メモ」を押すと、ここに集まります。'));
  v.append(btn(`${refs.length}条をまとめて読む`, () => readAll(refs), 'go', { style: 'margin:16px 0 10px' }),
    el('ul.list', {}, refs.map(r => el('li', {}, btn([el('span', {}, `${starOf(r)}${lawName(r)} ${artLabel(r)}`), S.a[r].t && el('small', {}, S.a[r].t.slice(0, 80))], () => openArticle(r), 'item')))));
}
/* ---- ハイライト（付ける所と記録の形は js/hl.js） ---- */
function hlScreen(v, redraw) {
  const all = inOrder(Object.entries(S.h), ([, h]) => h.r);
  if (!all.length) return v.append(el('p.sub', { style: 'margin-top:16px' }, '条文・青本・審査基準の文を長押しして選ぶと、下に色のボタンが出ます。色を付けた所は、ここに集まります。'));
  const list = all.map(([k, h]) => [k, h, h.a.filter(x => !f.color || x[2] === f.color)]).filter(x => x[2].length), n = list.reduce((s, x) => s + x[2].length, 0);
  v.append(field('色', sel([['', 'すべての色'], ...Object.entries(COLORS)], f.color, x => { f.color = x; redraw(); })), el('p.sub', { style: 'margin-top:10px' }, n ? `${n}か所` : 'この色を付けた所はありません。'),
    ...list.map(([k, h, a]) => el('section.hls', {}, el('h3', {}, [h.r && `${lawName(h.r)} ${artLabel(h.r)}`, h.t].filter(Boolean).join('　')), el('ul.list', {}, a.map(x => el('li', {}, btn(el('span', {}, el('mark.' + x[2], {}, x[3].length > 120 ? x[3].slice(0, 120) + '…' : x[3]), el('small', {}, COLORS[x[2]])), () => openMark(k, h, x[0]), 'item')))))));
}
export function noteScreen(v) {
  const box = el('div'), draw = () => { box.replaceChildren(el('div.seg', { role: 'group', 'aria-label': 'ノートの種類' }, [['', '間違えた問題'], ['mark', '印とメモ'], ['hl', 'ハイライト']].map(([k, t]) => btn(t, () => { f.by = k; draw(); }, 'sg', { 'aria-pressed': String(f.by === k) })))); f.by === 'hl' ? hlScreen(box, draw) : f.by ? markScreen(box) : missScreen(box, draw); };
  v.append(el('h1', { style: 'font-size:24px;margin-bottom:12px' }, 'ノート'), box); draw();
}
