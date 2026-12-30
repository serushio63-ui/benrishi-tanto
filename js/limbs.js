/* 過去問を肢ごとの○×に分ける。画面には触らない。
   解説に5つの肢の○×がそろっている問題だけを分ける。id は「もとのid#肢」で、変えない（学習記録がつながっている） */
const NUM = ['ｲ', 'ﾛ', 'ﾊ', 'ﾆ', 'ﾎ'], HEAD = /^\s*[(（]([ｲﾛﾊﾆﾎ])[)）]\s*/;
const ASK = /(?:次の(?:\s*[(（]ｲ[)）]\s*[～〜~]\s*[(（]ﾎ[)）]の)?うち、?)?(?:最も)?(?:正しい|誤っている|適切な|不適切な)もの[^。]*か。/;
/* 肢ごとの解説 → [肢, ○×, 理由]。理由が2行以上でもよい */
const parts = t => {
  const why = [];
  for (const l of (t || '').split('\n')) { const m = l.match(/^\s*[(（]?([ｲﾛﾊﾆﾎ]|[1-5])[)）]?\s*([○×])\s*(.*)$/); if (m) why.push([m[1], m[2], m[3]]); else if (why.length) why.at(-1)[2] += '\n' + l; }
  return why;
};
export function split(c) {
  const why = parts(c.why), bk = parts(c.book?.why);
  if (why.length !== 5) return [];
  let lead = [], text = [];
  if (why[0][0] === '1') { lead = [c.q]; text = c.choices; if (text.length !== 5 || why.some((w, i) => w[0] !== String(i + 1))) return []; }
  else {
    for (const l of c.q.split('\n')) { const m = l.match(HEAD); if (m && m[1] === NUM[text.length]) text.push(l.replace(HEAD, '')); else if (text.length) text[text.length - 1] += '\n' + l; else lead.push(l); }
    if (text.length !== 5 || why.some((w, i) => w[0] !== NUM[i])) return [];
  }
  const q0 = lead.join('\n').trim(), q = ASK.test(q0) ? q0.replace(ASK, '次の記述は正しいか。') : q0 + '\nこの肢が当てはまるなら○、当てはまらないなら×。';
  return why.map(([k, a, t], i) => {
    const near = c.refs.filter(r => { const [n, ...b] = r.split(':')[1].split('_'); return new RegExp(`(^|[^0-9])${n}条${b.map(x => 'の' + x).join('')}(?!の[0-9])`).test(t); });
    return { id: `${c.id}#${k}`, of: c.id, limb: k, kind: 'limb', tf: true, subject: c.subject, topic: c.topic, year: c.year, no: c.no, lead: q, q: text[i].trim(), choices: ['○', '×'], answer: a === '○' ? 0 : 1, why: t, refs: near.length ? near : c.refs, check: c.check, stale: c.stale, from: c.from, book: bk[i]?.[0] === k ? { title: c.book.title, why: `${bk[i][1]}　${bk[i][2]}` } : undefined };
  });
}
