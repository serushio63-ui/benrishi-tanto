/* 過去問を肢ごとの○×に分け、基本問題を○×の形にする。画面には触らない。
   過去問は、解説に5つの肢の○×がそろっている問題と、公式の正答だけで全部の肢の○×が決まる問題を分ける（「いくつあるか」は決まらないので分けない）。id は「もとのid#肢」で、変えない（学習記録がつながっている） */
const NUM = ['ｲ', 'ﾛ', 'ﾊ', 'ﾆ', 'ﾎ'], HEAD = /^\s*[(（]([ｲﾛﾊﾆﾎ])[)）]\s*/;
const ASK = /(?:次の(?:\s*[(（]ｲ[)）]\s*[～〜~]\s*[(（][ﾎﾆ][)）]の)?うち、?)?(?:最も)?(?:正しい|誤っている|適切な|不適切な)もの[^。]*か。/;
/* 肢ごとの解説 → [肢, ○×, 理由]。理由が2行以上でもよい */
const parts = t => {
  const why = [];
  for (const l of (t || '').split('\n')) { const m = l.match(/^\s*[(（]?([ｲﾛﾊﾆﾎ]|[1-5])[)）]?\s*([○×])\s*(.*)$/); if (m) why.push([m[1], m[2], m[3]]); else if (why.length) why.at(-1)[2] += '\n' + l; }
  return why;
};
/* 解説が無い問題：正答から決まる○× → [肢, ○×, 理由]。決まらなければ null */
function official(c) {
  const head = c.q.split('\n').filter(l => /どれか/.test(l)).join(''), good = /(?:正しい|最も適切な)もの/.test(head), bad = /(?:誤っている|最も不適切な)もの/.test(head);
  if (good === bad || c.choices.length !== 5) return null; const say = hit => hit === good ? '○' : '×', note = `公式の正答から分けた○×です。${/^解説はまだ|^$/.test(c.why || '') ? '解説はまだありません。' : '解説は「もとの問題」にあります。'}正答は${c.year}年の試験当時の法律によります。`;
  if (c.choices.every(x => /^[(（][ｲﾛﾊﾆﾎ][)）]と[(（][ｲﾛﾊﾆﾎ][)）]$/.test(x))) return /組/.test(head) && !c.also ? NUM.map(k => [k, say(c.choices[c.answer].includes(k)), note]) : null;
  if (!c.choices.every(x => /。[）)]?$/.test(x.trim())) || c.q.split('\n').some(l => HEAD.test(l))) return null;
  return c.choices.map((_, i) => [String(i + 1), say(i === c.answer || !!c.also?.includes(i)), note]);
}
/* 基本問題（条文から機械的に作った物）を○×の形にする。半分は正しい言葉、半分は誤った言葉を入れる。id は同じ */
export function asTf(c, rnd = Math.random) {
  if (c.tf || c.kind === 'past') return c;
  const yes = rnd() < .5, no = c.choices.map((_, i) => i).filter(i => i !== c.answer), x = c.choices[yes ? c.answer : no[Math.floor(rnd() * no.length)]], y = c.choices[c.answer], cap = c.kind === 'cap';
  return { ...c, raw: c, tf: true, choices: ['○', '×'], answer: yes ? 0 : 1, q: cap ? `${c.q.replace(/は、何についての条文か。$/, '')}の見出しは「${x}」である。` : c.q.replaceAll('［　　］', x), fix: yes ? '' : cap ? `見出しは「${y}」` : `「${x}」ではなく「${y}」`, src: cap ? '' : c.src };
}
export function split(c) {
  let why = parts(c.why); const bk = parts(c.book?.why), known = why.length === 5 || (why.length === 4 && why[0][0] === NUM[0]);
  if (!known) why = official(c); if (!why) return [];
  let lead = [], text = [];
  if (why[0][0] === '1') { lead = [c.q]; text = c.choices; if (text.length !== 5 || why.some((w, i) => w[0] !== String(i + 1))) return []; }
  else {
    for (const l of c.q.split('\n')) { const m = l.match(HEAD); if (m && m[1] === NUM[text.length]) text.push(l.replace(HEAD, '')); else if (text.length) text[text.length - 1] += '\n' + l; else lead.push(l); }
    if (text.length !== why.length || why.some((w, i) => w[0] !== NUM[i])) return [];
  }
  const q0 = lead.join('\n').trim(), NOT = /(該当し|理由が)ないものは、?(?:どれ|いくつある)か。/;       // 「～しないもの」を選ぶ問題は、○×が逆に読めないよう、「～するか」と聞く
  const q = NOT.test(q0) ? q0.replace(/次の(?:\s*[(（]ｲ[)）]\s*[～〜~]\s*[(（][ﾎﾆ][)）]の)?うち、?/, '').replace(NOT, (_, k) => (k === '理由が' ? '理由がある' : '該当する') + 'か。') : ASK.test(q0) ? q0.replace(ASK, '次の記述は正しいか。') : q0 + '\nこの肢が当てはまるなら○、当てはまらないなら×。';
  return why.map(([k, a, t], i) => {
    const near = c.refs.filter(r => { const [n, ...b] = r.split(':')[1].split('_'); return new RegExp(`(^|[^0-9])${n}条${b.map(x => 'の' + x).join('')}(?!の[0-9])`).test(t); });
    return { id: `${c.id}#${k}`, of: c.id, limb: k, kind: 'limb', tf: true, subject: c.subject, topic: c.topic, year: c.year, no: c.no, lead: q, q: text[i].trim(), choices: ['○', '×'], answer: a === '○' ? 0 : 1, why: t, refs: near.length ? near : c.refs, check: c.check, bare: !known || undefined, stale: c.stale, rev: c.rev, from: c.from, book: bk[i]?.[0] === k ? { title: c.book.title, why: `${bk[i][1]}　${bk[i][2]}` } : undefined };
  });
}
