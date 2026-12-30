/* 問題・条文・持ちこみの資料をそろえる。

   持ちこみの資料（端末にだけ置く）の形:
   { format:'benrishi-pack', id:'tanto-r7', name:'令和7年度 短答', source:'出典',
     cards:[{ id, kind:'past', subject, topic, year:2025, no:1, q, choices:[..5つ], answer:0, also:[1]（正解が2つある時の、もう1つ）,
              why:'解説', refs:['patent:29'], stale:false（法改正で答えが変わる）, check:false（要確認） }],
     docs:[{ refs:['patent:29']（ref でもよい。無くてもよい）, title:'青本 第29条', text:'…', note:'注意書き' }],
     limbs:[{ id:'past.2016.tokujitsu.12#ｲ'（もとの問題のid#肢）, subject, topic, year, no, q, answer:0（○）か1（×）, why, refs }]（1肢だけの過去問。もとの問題が無くてもよい。同じ肢がもうあれば、解説の無い時だけ補う）,
     books:[{ of:'past.2025.tokujitsu.1'（どの過去問か）, title:'上巻 1〜3ページ', why:'1 ×　…'（肢ごと）, refs }] }
   books に q・choices・answer もあれば、本が法改正に合わせて直した問題（改題）として入れ替え、印（rev）を付ける。
   books は手持ちの本の解説。まだ解説の無い過去問では解説の代わりに、ある過去問では並べて見せる */
import { SUBJECTS, KINDS } from './config.js';
import { packs, putPack } from './store.js';
import { split } from './limbs.js';
export let CARDS = [], LAWS = [], PACKS = [], LIMBS = [];   // LIMBS は過去問を肢ごとに分けた○×。CARDS には入れない
export const byId = new Map();
const docs = new Map(), laws = new Map(), NOWHY = /^(解説はまだありません|$)/;
let base = [];
const get = async u => { const r = await fetch(u); if (!r.ok) throw Error(`${u} を読めませんでした（${r.status}）`); return r.json(); };

export async function init() {
  [base, LAWS] = await Promise.all([get('data/cards.json'), get('data/laws.json')]);
  await refresh();
}
export async function refresh() {
  try { PACKS = await packs(); } catch { PACKS = []; }
  CARDS = [...PACKS.flatMap(p => p.cards || []), ...base];
  byId.clear(); docs.clear();
  for (const c of CARDS) { c.refs ||= c.ref ? [c.ref] : []; byId.set(c.id, c); }
  for (const p of PACKS) for (const b of p.books || []) { const c = byId.get(b.of); if (!c) continue;
    if (b.q) { Object.assign(c, { q: b.q, choices: b.choices, answer: b.answer, why: '', rev: true, stale: false, check: false, refs: b.refs || [] }); delete c.also; }
    if (NOWHY.test(c.why || '')) { c.why = b.why; c.from = b.title; } else c.book = b;
    if (!c.refs.length) c.refs = b.refs || []; }
  LIMBS = CARDS.filter(c => c.kind === 'past' && c.year).flatMap(split); for (const c of LIMBS) byId.set(c.id, c);
  for (const p of PACKS) for (const l of p.limbs || []) { const had = byId.get(l.id);
    if (!had) { const c = { ...l, kind: 'limb', tf: true, of: l.id.split('#')[0], limb: l.id.split('#')[1], lead: '次の記述は正しいか。', choices: ['○', '×'], refs: l.refs || [], from: p.name }; LIMBS.push(c); byId.set(c.id, c); }
    else if (had.bare && had.answer === l.answer) Object.assign(had, { why: l.why, refs: l.refs?.length ? l.refs : had.refs, bare: undefined, from: p.name }); }
  for (const p of PACKS) for (const d of p.docs || []) for (const r of d.refs || (d.ref ? [d.ref] : [])) docs.set(r, [...(docs.get(r) || []), d]);
}
export const docsOf = ref => docs.get(ref) || [];
export const law = key => { if (!laws.has(key)) laws.set(key, get(`data/laws/${key}.json`).catch(e => { laws.delete(key); throw e; })); return laws.get(key); };
export const lawName = ref => LAWS.find(l => l.key === ref.split(':')[0])?.name || '';
export const artLabel = ref => { const [a, ...b] = ref.split(':')[1].split('_'); return `第${a}条${b.map(x => 'の' + x).join('')}`; };

/* 読み込む前に、形を確かめる。おかしな物は1件も入れない */
export function check(p) {
  const bad = m => { throw Error(m); };
  if (p?.format !== 'benrishi-pack') bad('資料のファイルではありません');
  if (!p.id || !p.name) bad('資料の id か name がありません');
  if (!Array.isArray(p.cards || []) || !Array.isArray(p.docs || []) || !Array.isArray(p.books || [])) bad('cards か docs か books の形が違います');
  const ids = new Set();
  (p.cards || []).forEach((c, i) => {
    const at = `${i + 1}問目：`;
    if (typeof c.id !== 'string' || ids.has(c.id)) bad(at + 'id が無いか、重なっています'); ids.add(c.id);
    if (base.some(b => b.id === c.id) || PACKS.some(o => o.id !== p.id && o.cards?.some(x => x.id === c.id))) bad(at + 'ほかの資料と id が重なっています');
    if (!SUBJECTS[c.subject]) bad(at + 'subject が違います');
    if (!KINDS[c.kind]) bad(at + 'kind が違います');
    if (typeof c.q !== 'string' || !Array.isArray(c.choices) || c.choices.length < 2 || !Number.isInteger(c.answer) || !(c.answer in c.choices) || (c.also && !(Array.isArray(c.also) && c.also.every(i => i in c.choices)))) bad(at + '問題文・選択肢・答えの形が違います');
    if (c.refs && !(Array.isArray(c.refs) && c.refs.every(okRef))) bad(at + 'refs の形が違います');
  });
  if (!Array.isArray(p.limbs || [])) bad('limbs の形が違います');
  (p.limbs || []).forEach((c, i) => { if (!/^[^#]+#[ｲﾛﾊﾆﾎ1-5]$/.test(c?.id) || !SUBJECTS[c.subject] || typeof c.q !== 'string' || ![0, 1].includes(c.answer) || typeof c.why !== 'string' || (c.refs && !(Array.isArray(c.refs) && c.refs.every(okRef)))) bad(`${i + 1}件目の肢の形が違います`); });
  (p.docs || []).forEach((d, i) => { if (typeof d?.text !== 'string' || typeof d.title !== 'string' || (d.ref && !okRef(d.ref)) || (d.refs && !(Array.isArray(d.refs) && d.refs.every(okRef)))) bad(`${i + 1}件目の文書の形が違います`); });
  (p.books || []).forEach((b, i) => { if (typeof b?.of !== 'string' || typeof b.title !== 'string' || typeof b.why !== 'string' || (b.q !== undefined && !(typeof b.q === 'string' && Array.isArray(b.choices) && b.choices.length === 5 && b.answer in b.choices)) || (b.refs && !(Array.isArray(b.refs) && b.refs.every(okRef)))) bad(`${i + 1}件目の本の解説の形が違います`); });
  return p;
}
/* まとめて読み込む（フォルダごとでも、何枚か選んでも）。同じ id の資料は入れ替え、前と同じ中身は飛ばす。だめな物があっても、ほかは入れる */
export async function takeAll(files) {
  const out = { added: [], updated: [], same: [], bad: [] }, todo = new Map();
  for (const f of files) {
    if (!/\.json$/i.test(f.name)) continue;
    try {
      const t = await f.text(), p = JSON.parse(t);
      if (p?.format === 'benrishi-backup') { out.bad.push([f.name, '学習記録のファイルなので飛ばしました']); continue; }
      const had = todo.get(p?.id); if (had && had.at >= f.lastModified) continue;                       // 「〇〇 2.json」のような写しは、新しい方だけ
      p.sig = [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(t)))].map(x => x.toString(16).padStart(2, '0')).join('');
      todo.set(p.id || f.name, { name: f.name, p, at: f.lastModified });
    } catch (e) { out.bad.push([f.name, e instanceof SyntaxError ? '中身を読めませんでした' : e.message]); }
  }
  let left = [...todo.values()], again = true;
  while (left.length && again) {                                                                         // 先に別の資料を入れ替えると通る物があるので、進むうちはくり返す
    const next = []; again = false;
    for (const x of left) {
      const old = PACKS.find(o => o.id === x.p?.id);
      if (old && old.sig === x.p.sig) { out.same.push(x.p.name); continue; }
      try { check(x.p); await putPack(x.p); PACKS = [...PACKS.filter(o => o.id !== x.p.id), x.p]; out[old ? 'updated' : 'added'].push(x.p.name); again = true; }
      catch (e) { x.why = e.message; next.push(x); }
    }
    left = next;
  }
  out.bad.push(...left.map(x => [x.name, x.why])); await refresh(); return out;
}
const okRef = r => typeof r === 'string' && /^[a-z-]+:\d+(_\d+)*$/.test(r) && LAWS.some(l => l.key === r.split(':')[0]);
