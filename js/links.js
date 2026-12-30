/* 文の中の「第二十九条の二」などを見つけて、どの法令のどの条かを決める。画面には触らない。
   はっきり決められない物（民法、規則、条約、旧法、よその法律の読み替えの中）は、リンクにしない */
const NAMES = { '特許協力条約に基づく国際出願等に関する法律': 'pct', '不正競争防止法': 'ucpa', '実用新案法': 'utility', '特許法': 'patent', '意匠法': 'design', '商標法': 'trademark', '著作権法': 'copyright' };
const SHORT = { 特: 'patent', 実: 'utility', 意: 'design', 商: 'trademark' };
const K = '〇一二三四五六七八九十百', D = '0-9０-９';
const NAME = new RegExp(`${Object.keys(NAMES).join('|')}|[一-龠ァ-ヶー]+(?:法律|法|条約|協定|議定書)`, 'g');
const OTHER = /(?:法|令|則|規程|条約|協定|議定書|法律|規約|附則|ＰＣＴ|PCT|改正前|旧|施規|施令)$/;
const JOIN = /^(?:第[〇一二三四五六七八九十百]+[項号]|[〇一二三四五六七八九十]+[項号]|前段|後段|本文|ただし書|各号|から|まで|、|・|及び|又は|若しくは|並びに)*$/;
const VAGUE = /旧|改正|条約|協定|議定書|ＰＣＴ|PCT|規則|施規|施令|施行令|民法|民訴|民事|刑|商法|会社法|行政|独占|大正|明治|昭和|平成|[A-ZＡ-Ｚ]{3}|ヲ/;

export function num(s) {
  s = s.normalize('NFKC'); if (/^\d+$/.test(s)) return +s;
  if (!/[十百]/.test(s)) return +[...s].map(c => K.indexOf(c)).join('');
  let n = 0, d = 0; for (const c of s) { if (c === '百') { n += (d || 1) * 100; d = 0; } else if (c === '十') { n += (d || 1) * 10; d = 0; } else d = K.indexOf(c); }
  return n + d;
}
const inq = s => { const i = s.lastIndexOf('「'); return i > s.lastIndexOf('」') ? i : -1; };   // どのかぎかっこの中か
const val = m => num(m[1]) + (m[2] ? num(m[2].split('の')[1]) / 100 : 0);
const bare = s => { let p; do { p = s; s = s.replace(/（[^（）]*）/g, ''); } while (s !== p); return s; };

/* own: この文のある法令。self: この条の番号。order: 条の番号の並び（前条・次条のため）。
   book: 青本や審査基準の文。st は、同じ条の中で「同法」を引きつぐための入れ物 */
export function links(text, { own, self, order, book, st = {} }) {
  const re = new RegExp(book ? `第?([${K}]+|[${D}]+)条((?:の(?:[${K}]+|[${D}]+)(?![${K}${D}項号つ点者年月日種回]))*)` : `第([${K}]+)条((?:の[${K}]+)*)|[前次]条`, 'g');
  const names = [...text.matchAll(NAME)].filter(m => !/(方法|同法|[合違適]法)$/.test(m[0])).map(m => { const k = Object.keys(NAMES).find(x => m[0].endsWith(x)); return { i: m.index, q: inq(text.slice(0, m.index)), key: k && !/[旧新]/.test(m[0].slice(0, -k.length)) && !/[旧新]$/.test(text.slice(0, m.index)) ? NAMES[k] : null }; });
  const foreign = !book && /読み替え/.test(text) && names.some(n => n.key !== own);
  const out = []; let at = 0, ni = 0, depth = 0, seen = 0; const prev = [];   // prev は、かっこの深さごとの直前の条
  const old = book && (text.match(/民事訴訟法|民訴法/g) || []).length > 4;                // 民事訴訟法の説明が主の所（特許法151条など）
  const put = (m, ref) => { if (m.index > at) out.push(text.slice(at, m.index)); out.push({ t: m[0], ref }); at = m.index + m[0].length; };
  for (const m of text.matchAll(re)) {
    const head = text.slice(0, m.index), q = inq(head), quoted = q >= 0; let same = null;      // かぎかっこの中の「同法」は、その中の法令だけを指す
    while (ni < names.length && names[ni].i < m.index) { if (names[ni].q < 0) st.last = names[ni].key; ni++; }
    if (quoted) for (const x of names) if (x.q === q && x.i < m.index) same = x.key; else if (x.i > m.index) break;
    for (; seen < m.index; seen++) { if (text[seen] === '（') prev[++depth] = null; else if (text[seen] === '）') depth = Math.max(0, depth - 1); }
    if (!m[1]) {
      const i = order?.indexOf(self) ?? -1, n = i < 0 ? null : order[i + (m[0] === '前条' ? -1 : 1)];
      if (n && !quoted && !/(同法|[法令則約])$/.test(head)) { put(m, `${own}:${n}`); prev[depth] = { end: at, key: own }; }
      continue;
    }
    const h = head.replace(/（[^（）]*）$/, ''), nm = Object.keys(NAMES).find(k => h.endsWith(k)); let key;
    if (nm) key = /[旧新]$/.test(h.slice(0, -nm.length)) ? null : NAMES[nm];
    else if (/同法$/.test(h)) key = book ? null : (quoted ? same : st.last) ?? null;
    else if (/この法律$/.test(h)) key = own;
    else if (book && SHORT[h.slice(-1)] && !/[一-龠]$/.test(h.slice(0, -1))) key = /旧法との関係〕[^\n]*$/.test(head) ? null : SHORT[h.slice(-1)];
    else if (OTHER.test(h)) key = null;
    else if (prev[depth] && JOIN.test(bare(text.slice(prev[depth].end, m.index)))) { const q = prev[depth]; key = q.key === own || (q.key && !q.lent && val(m) > q.n) ? q.key : null; }   // 「第十五条において準用する特許法第三十八条又は第六十八条」の後ろや、番号が戻る所は、元の法令かもしれない
    else if (book) {
      const a = Math.max(head.lastIndexOf('。'), head.lastIndexOf('\n')) + 1, b = text.slice(m.index).search(/[。\n]/), s = text.slice(a, b < 0 ? undefined : m.index + b);
      key = old || VAGUE.test(s) || [...s.matchAll(NAME)].some(x => !/(方法|[合違適]法)$/.test(x[0]) && !(NAMES[x[0]] === own)) ? null : own;
    } else key = quoted && foreign ? null : own;
    const foot = nm || /同法$/.test(h);
    prev[depth] = { end: m.index + m[0].length, key, n: val(m), lent: foot ? /条[^、。（）]*において(読み替えて)?準用する[^、。（）]*$/.test(bare(h)) : prev[depth]?.lent };
    if (!key) continue;
    const n = [num(m[1]), ...(m[2] ? m[2].slice(1).split('の').map(num) : [])].join('_');
    if (key === own && (n === self || (order && !order.includes(n)))) continue;
    put(m, `${key}:${n}`);
  }
  for (; ni < names.length; ni++) if (names[ni].q < 0) st.last = names[ni].key;
  if (at < text.length) out.push(text.slice(at));
  return out;
}
