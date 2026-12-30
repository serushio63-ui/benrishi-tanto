/* 日本語を言葉の切れ目でだけ折る。折ってよい所に <wbr> を入れ、css の keep-all と組で使う。文字そのものは変えない */
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('ja', { granularity: 'word' }) : null;
if (seg && typeof document !== 'undefined') document.documentElement.classList.add('kire');
const HEAD = /^[、。，．,.・：；:;！？!?）)」』】〕〉》｝}\]ー々ゝゞ…‥％%～〜ぁぃぅぇぉっゃゅょァィゥェォッャュョ]/, OPEN = /[（(「『【〔〈《｛{\[]$/;
const TAIL = /^(?:[ぁ-ん]|から|まで|より|ので|など|ない|なく|なる|なり|れる|られ|たり|だけ|では|には|とは|のみ)$/;   // 前の言葉に付ける、短いひらがな
const KAN = /^[一-龠]$/;   // 「刊行物」の「物」のような、漢字1字の終わり
const NUM = /[第〇一二三四五六七八九十百千0-9０-９]$/, UNIT = /^[〇一二三四五六七八九十百千0-9０-９条項号年月日人回つ]/;
/* 折ってよい位置（文字の番号）の集まり */
export function cuts(t) {
  const r = new Set(); if (!seg) return r; let prev = '';
  for (const { segment: s, index: i } of seg.segment(t)) { if (i && !HEAD.test(s) && !OPEN.test(prev) && !TAIL.test(s) && !(KAN.test(s) && /[一-龠々]$/.test(prev)) && !(NUM.test(prev) && UNIT.test(s))) r.add(i); prev = s; }
  return r;
}
/* 文字と部品（リンクや穴）の並び → <wbr> を入れた並び */
export function words(...list) {
  const xs = list.flat(9).filter(x => x !== null && x !== undefined && x !== false), txt = x => typeof x === 'string' ? x : x.textContent, at = cuts(xs.map(txt).join('')); if (!at.size) return xs;
  const out = [], wbr = () => document.createElement('wbr'); let n = 0;
  for (const x of xs) {
    const t = txt(x); if (at.has(n)) out.push(wbr());
    if (typeof x !== 'string') out.push(x); else { let a = 0; for (let i = 1; i < t.length; i++) if (at.has(n + i)) { out.push(t.slice(a, i), wbr()); a = i; } out.push(t.slice(a)); }
    n += t.length;
  }
  return out;
}
