/* 復習の間隔。画面にも保存にも触らない計算だけ。
   記録の形: [次の日, 間隔, 伸び率, 続けて正解した数, 間違えた数]（日は通し番号） */
export const WRONG = 0, UNSURE = 1, SURE = 2;

/* today: 今日の通し番号、left: 試験までの日数（過ぎていれば0以下） */
export function next(c, grade, today, left) {
  let [due, ivl, ease, run, miss] = c || [today, 0, 2.3, 0, 0];
  if (grade === WRONG) return [today + 1, 1, r(Math.max(1.3, ease - .2)), 0, miss + 1];
  if (c && due > today) return c;           // 期日より前に当てても、間隔は延ばさない
  if (!run || !ivl) ivl = grade === SURE ? (miss ? 2 : 3) : 1;
  else ivl = Math.max(ivl + 1, Math.round(ivl * (grade === SURE ? ease : 1.2)));
  ease = r(grade === SURE ? Math.min(2.8, ease + .05) : Math.max(1.3, ease - .1));
  if (left > 1) ivl = Math.min(ivl, Math.max(1, Math.floor(left / 2)));   // 試験の前に必ずもう一度会う
  return [today + ivl, ivl, ease, run + 1, miss];
}
const r = x => Math.round(x * 100) / 100;

/* 1日に始める新しい問題の数。期日までに終わる数と、使える時間の小さいほう */
export function newPerDay({ unseen, left, before, due, minutes, secPer }) {
  if (!unseen) return 0;
  const pace = Math.ceil(unseen / Math.max(1, left - before));
  const room = Math.floor((minutes * 60 - due * secPer) / secPer);
  return Math.max(0, Math.min(unseen, pace, room));
}

/* 科目の出題数の割合どおりに、新しい問題を混ぜて並べる */
export function mix(groups, weight, n) {
  const q = Object.entries(groups).filter(([, a]) => a.length).map(([k, a]) => ({ a, w: weight[k] || 1, i: 0 }));
  const out = [];
  while (out.length < n) {
    const g = q.filter(x => x.i < x.a.length).sort((x, y) => (x.i + 1) / x.w - (y.i + 1) / y.w)[0];
    if (!g) break;
    out.push(g.a[g.i++]);
  }
  return out;
}
