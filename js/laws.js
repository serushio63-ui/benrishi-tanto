/* 条文を読む画面と小窓 */
import { el, btn, sel, sheet, toast } from './ui.js';
import { law, lawName, artLabel, docsOf, LAWS } from './data.js';

export function article(key, a, head = true) {
  const box = el('div.law', { id: `a-${a.n}` });
  if (head) box.append(el('h3', {}, `${a.t}${a.c ? `（${a.c}）` : ''}`));
  for (const [n, ss, its] of a.p) {
    box.append(el('p', {}, n ? n + '　' : '', ss.join('')));
    if (its.length) box.append(el('ol', {}, its.map(([d, t, x]) => el(`li.d${Math.min(d, 3)}`, {}, `${t}　${x}`))));
  }
  for (const d of docsOf(`${key}:${a.n}`)) box.append(el('div.doc', {}, el('b', {}, d.title || d.from), el('p', {}, d.text)));
  return box;
}
export async function openArticle(ref) {
  const [key, n] = ref.split(':');
  try {
    const l = await law(key), a = l.articles.find(x => x.n === n);
    if (!a) return toast('この条文は、今の法令に見当たりません');
    sheet(`${l.name} ${artLabel(ref)}`, el('p.sub', {}, [a.c, ...a.ch].filter(Boolean).join('／')), article(key, a, false),
      el('p.sub', { style: 'margin-top:18px' }, `e-Gov法令検索（${l.asof} 施行時点）を加工`));
  } catch (e) { toast(e.message); }
}
/* 「29の2」「29-2」「第二十九条」ではなく、算用数字だけを番号とみなす */
export const artNo = s => { const m = s.normalize('NFKC').trim().match(/^第?(\d+)条?((?:[のノ_-]\d+)*)$/); return m && m[1] + m[2].replace(/[のノ-]/g, '_'); };

let at = 'patent', word = '';
export function lawScreen(view) {
  const out = el('div'), q = el('input', { type: 'search', placeholder: '条番号（29の2）か言葉（通常実施権）', 'aria-label': '条文を探す', value: word, enterkeyhint: 'search' });
  let turn = 0, wait;
  const draw = async () => {
    const my = ++turn; let l;
    try { l = await law(at); } catch (e) { out.replaceChildren(el('p', {}, e.message)); return; }
    if (my !== turn) return;
    const w = word.trim(), no = artNo(w);
    let list = l.articles;
    if (no) list = list.filter(a => a.n === no || a.n.startsWith(no + '_'));
    else if (w) list = list.filter(a => (a.c + JSON.stringify(a.p)).includes(w));
    const box = el('ul.list'); let ch = '';
    for (const a of list) {
      const c = a.ch.join('／');
      if (c !== ch) { ch = c; box.append(el('li.sub', { style: 'padding:22px 0 6px' }, c)); }
      box.append(el('li', {}, btn([el('span', {}, a.t), el('small', {}, a.c || a.p[0][1].join('').slice(0, 40))], () => openArticle(`${at}:${a.n}`), 'item')));
    }
    out.replaceChildren(el('p.sub', { style: 'margin-top:12px' }, list.length ? `${list.length}条` : 'あてはまる条文がありません。言葉を短くするか、ほかの法令を選んでください。'), box);
  };
  q.addEventListener('input', () => { word = q.value; clearTimeout(wait); wait = setTimeout(draw, 150); });
  view.append(el('h1', { style: 'font-size:24px;margin-bottom:14px' }, '条文'), sel(LAWS.map(l => [l.key, l.name]), at, v => { at = v; draw(); }), el('div', { style: 'height:10px' }), q, out);
  draw();
}
export { lawName };
