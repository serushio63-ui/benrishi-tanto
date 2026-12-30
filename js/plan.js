/* 今日の分、選んで解く分、進み具合の計算 */
import { S, today, num, str, left, day } from './store.js';
import { CARDS, LIMBS, byId, lawName } from './data.js';
import { SUBJECTS, FINISH_BEFORE, SOLID } from './config.js';
import { mix, newPerDay } from './srs.js';
const ORDER = ['past', 'drill', 'def', 'term', 'cap', 'who', 'yen', 'deem', 'modal'];

/* 1問にかかる秒数。実際の平均を使い、はじめは60秒と見る */
export function secPer() {
  let n = 0, ms = 0;
  for (const k of Object.keys(S.d).sort().slice(-14)) { n += S.d[k].n; ms += S.d[k].ms; }
  return n >= 20 ? Math.min(180, Math.max(10, ms / n / 1000)) : 60;
}
/* 問題の分け方。過去問は肢ごとの○×（LIMBS）が基本で、5つから選ぶ形は試験形式。基本問題は条文から機械的に作った物と、本の練習問題（drill。過去問でない、本だけの○×） */
export const isPast = c => c.kind === 'past' || c.kind === 'limb';
const basics = () => CARDS.filter(c => !isPast(c)), exams = () => CARDS.filter(c => c.kind === 'past');
export const pool = () => [...LIMBS, ...basics()].filter(c => !c.stale);
/* 今日の分。○×だけを出し、過去問と基本問題を分ける。新しい問題は、過去問と基本問題を半分ずつ（足りなければもう一方で埋める） */
export function todays() {
  const t = num(today()), all = pool(), log = S.d[today()] || { n: 0, nw: 0 }, isDue = c => S.c[c.id]?.[0] <= t;
  const due = all.filter(isDue).sort((a, b) => S.c[a.id][0] - S.c[b.id][0]), unseen = all.filter(c => !S.c[c.id]);
  const sec = secPer(), max = Math.max(0, Math.floor(S.set.minutes * 60 / sec) - log.n);
  const goal = newPerDay({ unseen: unseen.length + log.nw, left: left(), before: FINISH_BEFORE, due: due.length + log.n - log.nw, minutes: S.set.minutes, secPer: sec });
  const [up, ub] = [unseen.filter(isPast), unseen.filter(c => !isPast(c))], rest = Math.max(0, goal - log.nw), half = Math.ceil(goal / 2) - (log.nw - (log.nb || 0));
  let np = Math.min(up.length, rest, Math.max(0, half)); const nb = Math.min(ub.length, rest - np); np = Math.min(up.length, rest - nb);
  const fresh = (list, n, order) => { const g = {}; for (const c of list) (g[c.subject] ||= []).push(c); for (const k in g) g[k] = order(g[k]); return mix(g, Object.fromEntries(Object.entries(SUBJECTS).map(([k, v]) => [k, v.n])), n); };
  const back = due.slice(0, max);
  return { past: { due: back.filter(isPast), fresh: fresh(up, np, turns) }, basic: { due: back.filter(c => !isPast(c)), fresh: fresh(ub, nb, spread) }, over: due.length - back.length, sec, unseen: unseen.length, exam: exams().filter(c => !c.stale && isDue(c)) };
}
/* 肢：解説のある物、新しい年度の物から。同じ問題の肢が続かないように、1つ目の肢、2つ目の肢…の順 */
const place = c => 'ｲﾛﾊﾆﾎ12345'.indexOf(c.limb) % 5;
const turns = a => a.sort((x, y) => !!x.bare - !!y.bare || y.year - x.year || place(x) - place(y) || x.no - y.no);
/* 大事な種類から順に、同じ種類が続かないように1問ずつ取る */
function spread(list) {
  const g = [...new Set([...ORDER, ...list.map(c => c.kind)])].map(k => list.filter(c => c.kind === k)).filter(a => a.length), out = [];      // ORDER に無い種類も落とさない（落とすと、下のくり返しが終わらない）
  for (let i = 0; out.length < list.length; i++) for (const a of g) if (i < a.length) out.push(a[i]);
  return out;
}
/* 復習の間に新しい問題を混ぜる */
export function weave(due, fresh) {
  const out = [], every = fresh.length ? Math.max(1, Math.floor(due.length / fresh.length)) : 0;
  const a = [...due], b = [...fresh];
  while (a.length || b.length) { out.push(...a.splice(0, every || a.length || 1)); if (b.length) out.push(b.shift()); }
  return out;
}
export const topicName = k => k.startsWith('past|') ? `過去問 ${k.slice(5)}` : k.startsWith('drill|') ? `本の練習問題 ${k.slice(6)}` : `${lawName(k.replace('|', ':'))} ${k.split('|')[1]}`;
/* 選んで解く時の、もとになる問題。form は 'tf'（○×）か 'exam'（試験形式）、src は 'past' か 'basic' */
export const source = ({ form, src }) => form === 'exam' ? exams() : src === 'basic' ? basics() : LIMBS;
export const topics = o => {
  const m = new Map();
  for (const c of source(o)) if (c.subject === o.subject) { const k = topicKey(c); m.set(k, (m.get(k) || 0) + 1); }
  return m;
};
/* 過去問は出題のテーマで、条文の問題は法令の章で分ける */
const topicKey = c => isPast(c) ? `past|${c.topic || 'その他'}` : c.kind === 'drill' ? `drill|${c.topic || 'その他'}` : `${c.refs[0]?.split(':')[0] || ''}|${c.topic || 'その他'}`;
/* 出し方：おまかせは、復習の日が来た物、まだの物、間違えた物の順。年度を選んだ時は番号の順 */
export function pick(o) {
  const { subject, topic, kind, year, only, n, stale } = o, t = num(today()), s = c => S.c[c.id];
  let a = source(o).filter(c => (stale || !c.stale) && (!subject || c.subject === subject) && (!topic || topicKey(c) === topic) && (!kind || c.kind === kind) && (!year || c.year === +year));
  if (only === 'weak') a = a.filter(c => s(c)?.[4] > 0 && s(c)[1] < SOLID); else if (only === 'new') a = a.filter(c => !s(c));
  const rank = c => !s(c) ? 1 : s(c)[0] <= t ? 0 : s(c)[4] && s(c)[1] < SOLID ? 2 : 3, subs = Object.keys(SUBJECTS);
  if (year) a.sort((x, y) => subs.indexOf(x.subject) - subs.indexOf(y.subject) || x.no - y.no || (x.limb ? place(x) - place(y) : 0)); else { a = shuffle(a); if (only === 'weak') a.sort((x, y) => s(y)[4] - s(x)[4]); else a.sort((x, y) => rank(x) - rank(y)); }
  return { total: a.length, list: n ? a.slice(0, n) : a };
}
export const pickLimbs = o => pick({ form: 'tf', src: 'past', ...o });
const shuffle = a => { a = [...a]; for (let i = a.length; i > 1;) { const j = Math.floor(Math.random() * i--); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function streak() {
  let t = num(today()), n = 0;
  if (!S.d[str(t)]?.n) t--;
  while (S.d[str(t)]?.n) { n++; t--; }
  return n;
}
/* 科目ごと。正答率は、最近30日に初めて見せた時の結果だけ（すぐのやり直しは含まない） */
export function subjects(only) {
  const from = num(today()) - 29, out = {};
  const list = only > 0 ? CARDS.filter(c => c.year === +only) : pool().filter(c => !only || isPast(c) === (only === 'limb'));
  for (const k in SUBJECTS) out[k] = { hit: 0, all: 0, seen: 0, solid: 0, n: 0, ok: 0 };
  for (const c of list) { const o = out[c.subject], s = S.c[c.id]; o.all++; if (s) { o.seen++; if (s[3]) o.hit++; if (s[1] >= SOLID) o.solid++; } }
  for (const [d, v] of Object.entries(S.d)) if (num(d) >= from) for (const k in v.s) if (out[k]) { out[k].n += v.s[k][0]; out[k].ok += v.s[k][1]; }
  return out;
}
export function weakest(n = 5) {
  const m = new Map();
  for (const [id, s] of Object.entries(S.c)) {
    const c = byId.get(id); if (!c || c.stale || !s[4] || s[1] >= SOLID) continue;
    const k = topicKey(c), id2 = `${c.kind === 'past'} ${c.subject} ${k}`, o = m.get(id2) || { key: k, c, miss: 0, n: 0, list: [] }; o.miss += s[4]; o.n++; o.list.push(c); m.set(id2, o);
  }
  return [...m.values()].sort((a, b) => b.miss - a.miss).slice(0, n);
}
/* 解いていた時間帯 [始め, 終わり, 実際に解いていた長さ]。GAP より間が空いたら分ける。「今日の記録」で、勉強タイマーとの重なりを引くのに使う */
const GAP = 5 * 60000;
function span(d, ms, end) {
  if (!(ms > 0)) return; const t = d.t ||= [], last = t.at(-1), start = Math.round(end - ms);
  if (last && start - last[1] < GAP && end >= last[1]) { last[1] = Math.round(end); last[2] += Math.round(ms); } else t.push([start, Math.round(end), Math.round(ms)]);
}
/* 1回分の記録。やり直し（again）は時間だけ数える */
export function log(card, ok, isNew, ms, again, end = Date.now()) {
  const d = day(), used = Math.min(ms, 180000); d.ms += used; span(d, used, end);
  if (again) return;
  d.n++; if (ok) d.ok++; if (isNew) { d.nw++; if (!isPast(card)) d.nb = (d.nb || 0) + 1; }     // nb は、新しい問題のうちの基本問題
  const s = d.s[card.subject] ||= [0, 0]; s[0]++; if (ok) s[1]++;
}
