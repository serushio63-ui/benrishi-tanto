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
assert.equal(read('sw.js'), made(), 'sw.js が古い。node tools/build.mjs を動かす');
console.log(`ok（条文問題 ${checked}問を照合）`);
