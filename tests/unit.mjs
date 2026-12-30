import assert from 'assert'; import { readFileSync } from 'fs';
import { next, newPerDay, mix, WRONG, UNSURE, SURE } from '../js/srs.js'; import { made } from '../tools/build.mjs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
/* 間隔 */
let c = next(null, SURE, 100, 200), gaps = [c[1]]; for (let i = 0; i < 4; i++) { c = next(c, SURE, c[0], 200); gaps.push(c[1]); }
assert(gaps.every((g, i) => !i || g > gaps[i - 1]), '当て続けると間隔が延びる'); assert.equal(gaps[0], 3);
assert.deepEqual(next(c, WRONG, c[0], 200).slice(0, 2), [c[0] + 1, 1], '間違えたら明日');
assert.equal(next([110, 10, 2.3, 2, 0], SURE, 105, 200)[0], 110, '期日前に当てても延ばさない');
assert(next([100, 60, 2.8, 5, 0], SURE, 100, 20)[1] <= 10, '試験の前に必ずもう一度');
assert(next([100, 10, 2.3, 2, 0], UNSURE, 100, 200)[1] < next([100, 10, 2.3, 2, 0], SURE, 100, 200)[1]);
assert.equal(next([100, 1, 2.1, 0, 1], SURE, 100, -5)[1], 2, '試験日を過ぎても動く');
/* 1日の数 */
assert.equal(newPerDay({ unseen: 1000, left: 130, before: 30, due: 0, minutes: 120, secPer: 60 }), 10);
assert.equal(newPerDay({ unseen: 1000, left: 130, before: 30, due: 118, minutes: 120, secPer: 60 }), 2, '復習が多い日は新しい問題を減らす');
assert.equal(newPerDay({ unseen: 1000, left: 130, before: 30, due: 500, minutes: 120, secPer: 60 }), 0);
const m = mix({ a: Array(99).fill('a'), b: Array(99).fill('b') }, { a: 20, b: 10 }, 30); assert.equal(m.filter(x => x === 'a').length, 20);
assert.equal(mix({ a: ['a'] }, {}, 9).length, 1);
/* 条文の中のリンク：文は変えず、必ずある条だけを指す */
import { links, num } from '../js/links.js'; import { readdirSync } from 'fs';
assert.deepEqual(['百二十一', '二〇', '一八四', '37', '十'].map(num), [121, 20, 184, 37, 10]);
const to = (t, o = {}) => links(t, { own: 'design', self: '1', ...o }).filter(x => x.ref).map(x => x.ref).join();
assert.equal(to('第十五条第一項において準用する特許法第三十八条又は第六十八条第三項において準用する特許法第二十五条'), 'design:15,patent:38,patent:25', '元の法律に戻るかもしれない所は付けない');
assert.equal(to('特許法第三条及び第五条（期間）の規定、第六条'), 'patent:3,patent:5,design:6');
assert.equal(to('民事訴訟法第九十一条、第九十二条、条約第四条、旧特許法第三条'), '');
assert.equal(to('特許法の規定による。同法第二十九条の二'), 'patent:29_2');
assert.equal(to('旧法では五条に規定されていた。二九条の二を参照。', { book: true }), 'design:29_2');
{ const L = {}, all = []; for (const f of readdirSync(new URL('../data/laws/', import.meta.url))) { const l = JSON.parse(read('data/laws/' + f)); L[l.key] = l; }
  for (const l of Object.values(L)) for (const a of l.articles) { const st = {}; for (const p of a.p) for (const t of [p[1].join(''), ...p[2].map(i => i[2])]) { const r = links(t, { own: l.key, self: a.n, order: l.articles.map(x => x.n), st }); assert.equal(r.map(x => x.t ?? x).join(''), t); all.push(...r.filter(x => x.ref)); } }
  assert(all.length > 4000); for (const x of all) { const [k, n] = x.ref.split(':'); assert(L[k].articles.some(a => a.n === n), x.ref); } }
/* 肢ごとの○×：5つそろわない物は分けない。○×と理由は解説のとおり */
import { split } from '../js/limbs.js';
const pq = { id: 'p1', kind: 'past', subject: 'isho', year: 2024, no: 2, refs: ['design:3', 'design:3_2'], q: '意匠権に関し、次の(ｲ)～(ﾎ)のうち、誤っているものは、いくつあるか。\nただし書き。\n(ｲ) あ\nつづき\n(ﾛ) い\n(ﾊ) う\n(ﾆ) え\n(ﾎ) お', choices: ['１つ', '２つ', '３つ', '４つ', '５つ'], answer: 0, why: '(ｲ) ○　3条の2による。\n(ﾛ) ×　理由\n(ﾊ) ○　理由\n(ﾆ) ○　理由\n(ﾎ) ○　理由' };
const sp = split(pq); assert.deepEqual(sp.map(x => x.answer), [0, 1, 0, 0, 0]); assert.equal(sp[0].q, 'あ\nつづき'); assert.deepEqual(sp[0].refs, ['design:3_2']); assert.equal(sp[1].id, 'p1#ﾛ'); assert.equal(sp[0].lead, '意匠権に関し、次の記述は正しいか。\nただし書き。');
assert.equal(split({ ...pq, q: '次の(ｲ)～(ﾎ)のうち、「実施」に該当しないものは、いくつあるか。\n(ｲ)a\n(ﾛ)b\n(ﾊ)c\n(ﾆ)d\n(ﾎ)e' })[0].lead, '「実施」に該当するか。');      // ○は「該当する」
assert.deepEqual(split({ ...pq, why: '解説はまだありません。' }), []); assert.deepEqual(split({ ...pq, why: pq.why.split('\n').slice(1).join('\n') }), []);
assert.equal(split({ ...pq, q: '次のうち、正しいものはどれか。', choices: ['a', 'b', 'c', 'd', 'e'], why: '1 ×　x\n2 ×　x\n3 ×　x\n4 ○　x\n5 ×　x' })[3].q, 'd');
/* 解説の無い問題は、正答だけで決まる時に限って分ける */
import { asTf } from '../js/limbs.js';
{ const c = { ...pq, why: '解説はまだありません。', year: 2021, answer: 2, choices: ['あ。', 'い。', 'う。', 'え。', 'お。'] }, say = (q, o = {}) => split({ ...c, q, ...o }).map(x => x.choices[x.answer]).join('');
  assert.equal(say('次のうち、正しいものは、どれか。'), '××○××'); assert.equal(say('次のうち、誤っているものは、どれか。'), '○○×○○'); assert.equal(say('次のうち、最も不適切なものは、どれか。'), '○○×○○'); assert.equal(say('次のうち、正しいものは、どれか。', { also: [3] }), '××○○×');
  assert.equal(say('次のうち、正しいものは、いくつあるか。'), ''); assert.equal(say('空欄に入る最も適切なものは、どれか。', { choices: ['①甲', '②乙', '③丙', '④丁', '⑤戊'] }), '');
  const kumi = '正しいものの組合せは、どれか。\n(ｲ)a\n(ﾛ)b\n(ﾊ)c\n(ﾆ)d\n(ﾎ)e', ch = ['(ｲ)と(ﾛ)', '(ｲ)と(ﾊ)', '(ﾛ)と(ﾎ)', '(ﾊ)と(ﾆ)', '(ﾆ)と(ﾎ)']; assert.equal(say(kumi, { choices: ch }), '×○××○'); assert.equal(split({ ...c, q: kumi, choices: ch })[1].id, 'p1#ﾛ'); }
/* 基本問題を○×にする：○は条文のとおり、×は違う文 */
for (const c of JSON.parse(read('data/cards.json')).cards || JSON.parse(read('data/cards.json'))) for (const v of [0, .99]) { const t = asTf(c, () => v); assert(t.tf && t.choices.join('') === '○×' && t.id === c.id && !t.q.includes('［'), c.id); if (!c.tf && c.kind !== 'cap') assert.equal(t.q === c.src, t.answer === 0, c.id); }
/* ハイライト：重ねた時、本文がずれた時 */
import { paintOver, find } from '../js/hl.js';
{ const t = 'あいうえおかきくけこ', on = (a, s, e, c) => paintOver(a, s, e, c, t), y = on([], 2, 6, 'y'); assert.deepEqual(y, [[2, 6, 'y', 'うえおか']]);
  assert.deepEqual(on(y, 4, 8, 'y'), [[2, 8, 'y', 'うえおかきく']]); assert.deepEqual(on(y, 3, 4, 'b'), [[2, 3, 'y', 'う'], [3, 4, 'b', 'え'], [4, 6, 'y', 'おか']]); assert.deepEqual(on(y, 0, 4, null), [[4, 6, 'y', 'おか']]); assert.deepEqual(on(y, 0, 9, null), []);
  assert.deepEqual(find(y[0], 'んん' + t), [4, 8]); assert.equal(find(y[0], 'んん'), null); assert.deepEqual(paintOver(y, 0, 1, 'b', 'んん'), [[0, 1, 'b', 'ん'], y[0]]); }
/* 折る所：句読点や閉じかっこの前、言葉や条番号の途中では折らない */
import { cuts } from '../js/words.js';
{ const cut = t => { const c = [...cuts(t)].sort((a, b) => a - b); return [0, ...c].map((x, i) => t.slice(x, c[i])); };
  const a = cut('この法律は、発明の保護及び利用を図ることにより、発明を奨励し'); assert(a.length > 5 && a.every(x => !/^[、。を]/.test(x)), a.join('|'));
  assert(cut('頒布された刊行物に記載された発明').some(x => x.startsWith('刊行物'))); assert(cut('特許法第二十九条第一項の規定（以下「甲」という。）').every(x => !/^[）」。条項]/.test(x) && !/[（「第]$/.test(x)));
  for (const l of Object.values(JSON.parse(read('data/laws/patent.json')).articles.slice(0, 60))) for (const p of l.p) { const t = p[1].join(''); assert.equal(cut(t).join(''), t); } }
/* 本の解説：肢ごとに並べる。Point の行は前の肢につく */
{ const s = split({ ...pq, book: { title: '本 1ページ', why: 'ｲﾛﾊﾆﾎ'.split('').map((k, i) => `(${k}) ${i === 1 ? '×' : '○'}　1条\n文\n【Point】\n要点${k}`).join('\n') } }); assert.equal(s[1].book.why, '×　1条\n文\n【Point】\n要点ﾛ'); assert.equal(s[1].why, '理由'); assert.equal(split(pq)[0].book, undefined); }
/* 問題が条文どおりか、条文の側から突き合わせる */
const cards = JSON.parse(read('data/cards.json')), laws = {}; let checked = 0;
for (const l of JSON.parse(read('data/laws.json'))) laws[l.key] = JSON.parse(read(`data/laws/${l.key}.json`));
for (const c of cards) {
  const [k, n] = c.ref.split(':'), a = laws[k].articles.find(x => x.n === n); assert(a, c.id);
  assert(new Set(c.choices).size === c.choices.length && c.choices[c.answer], c.id + ' 選択肢');
  if (c.kind === 'cap') { assert.equal(a.c, c.choices[c.answer]); assert.equal(laws[k].articles.filter(x => c.choices.includes(x.c)).length, 4, c.id + ' 見出しが重なる'); }
  else {
    const all = a.p.flatMap(p => [...p[1], ...p[2].map(x => x[2])]); assert(all.includes(c.src), c.id + ' 条文に無い文');
    if (c.tf) assert.equal(c.q === c.src, c.answer === 0, c.id + ' ○×');
    else { assert.equal(c.q.replaceAll('［　　］', c.choices[c.answer]), c.src, c.id); for (const x of c.choices) if (x !== c.choices[c.answer]) assert.notEqual(c.q.replaceAll('［　　］', x), c.src); }
  }
  checked++;
}
/* 「今日の記録」へ送る1日分：時間帯のまとめ方、つなぐ内容の確かめ、つないだ日より前は送らない */
{ globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  const { log } = await import('../js/plan.js'), st = await import('../js/store.js'), k = await import('../js/link.js'), M = 6e4, T = Date.now(), c = { id: 'x', kind: 'term', subject: 'isho' }, d = st.day();
  log(c, true, true, M, false, T); log(c, false, false, M, false, T + 3 * M); log(c, true, false, 9 * M, true, T + 30 * M);
  assert.deepEqual(d.t, [[T - M, T + 3 * M, 2 * M], [T + 27 * M, T + 30 * M, 3 * M]]); assert.equal(d.ms, 5 * M); assert.equal(d.n, 2);
  const url = 'https://script.google.com/macros/s/A_b-1/exec', key = 'in-' + 'a1'.repeat(18); assert.deepEqual(k.split(` ${url}#${key}\n`), { url, key });
  for (const t of ['', url, `${url}#${'a1'.repeat(18)}`, `https://evil.example/exec#${key}`, `https://script.google.com.evil.jp/a/exec#${key}`]) assert.equal(k.split(t), null, t);
  st.S.d['2000-01-01'] = { n: 1, ok: 1, ms: M }; k.L.since = st.today(); assert.deepEqual(k.waiting(), [{ day: st.today(), ms: 5 * M, n: 2, ok: 1, t: d.t }]); k.L.sent[st.today()] = JSON.stringify(k.waiting()[0]); assert.deepEqual(k.waiting(), []); }
assert.equal(read('sw.js'), made(), 'sw.js が古い。node tools/build.mjs を動かす');
console.log(`ok（条文問題 ${checked}問を照合）`);
