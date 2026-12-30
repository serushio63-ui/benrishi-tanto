/* 今日の分、選んで解く分、進み具合の計算 */
import { S, today, num, str, left, day } from './store.js';
import { CARDS, LIMBS, byId, lawName } from './data.js';
import { SUBJECTS, FINISH_BEFORE, SOLID } from './config.js';
import { mix, newPerDay } from './srs.js';
const live = () => CARDS.filter(c => !c.stale);
const ORDER = ['past', 'def', 'term', 'cap', 'who', 'yen', 'deem', 'modal'];

/* 1問にかかる秒数。実際の平均を使い、はじめは60秒と見る */
export function secPer() {
  let n = 0, ms = 0;
  for (const k of Object.keys(S.d).sort().slice(-14)) { n += S.d[k].n; ms += S.d[k].ms; }
  return n >= 20 ? Math.min(180, Math.max(10, ms / n / 1000)) : 60;
}
export function todays() {
  const t = num(today()), all = live(), log = S.d[today()] || { n: 0, nw: 0 };
  const due = [...all, ...LIMBS.filter(c => !c.stale)].filter(c => S.c[c.id]?.[0] <= t).sort((a, b) => S.c[a.id][0] - S.c[b.id][0]);
  const unseen = all.filter(c => !S.c[c.id]);
  const sec = secPer(), max = Math.max(0, Math.floor(S.set.minutes * 60 / sec) - log.n);
  const goal = newPerDay({ unseen: unseen.length + log.nw, left: left(), before: FINISH_BEFORE, due: due.length + log.n - log.nw, minutes: S.set.minutes, secPer: sec });
  const g = {}; for (const c of unseen) (g[c.subject] ||= []).push(c);
  for (const k in g) g[k] = spread(g[k]);
  const fresh = mix(g, Object.fromEntries(Object.entries(SUBJECTS).map(([k, v]) => [k, v.n])), Math.max(0, goal - log.nw));
  const back = due.slice(0, max);
  return { due: back, over: due.length - back.length, fresh, sec, unseen: unseen.length };
}
/* 大事な種類から順に、同じ種類が続かないように1問ずつ取る */
function spread(list) {
  const g = ORDER.map(k => list.filter(c => c.kind === k)).filter(a => a.length), out = [];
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
export const topicName = k => k.startsWith('past|') ? `過去問 ${k.slice(5)}` : `${lawName(k.replace('|', ':'))} ${k.split('|')[1]}`;
export const topics = (subject, years) => {
  const m = new Map();
  for (const c of CARDS) if (c.subject === subject && (!years || c.year)) { const k = topicKey(c); m.set(k, (m.get(k) || 0) + 1); }
  return m;
};
/* 過去問は出題のテーマで、条文の問題は法令の章で分ける */
const topicKey = c => c.kind === 'past' ? `past|${c.topic || 'その他'}` : `${c.refs[0]?.split(':')[0] || ''}|${c.topic || 'その他'}`;
export function pick({ subject, topic, kind, year, only, n, stale }) {
  let a = CARDS.filter(c => (stale || !c.stale) && (!subject || c.subject === subject) && (!topic || topicKey(c) === topic) && (!kind || c.kind === kind) && (!year || c.year === +year));
  if (only === 'weak') a = a.filter(c => S.c[c.id]?.[4] > 0 && S.c[c.id][1] < SOLID).sort((x, y) => S.c[y.id][4] - S.c[x.id][4]);
  else if (only === 'new') a = a.filter(c => !S.c[c.id]);
  if (year) a.sort((x, y) => x.no - y.no); else if (only !== 'weak') a = shuffle(a);
  return { total: a.length, list: n ? a.slice(0, n) : a };
}
/* 肢ごとの○×。期日の来た物、まだの物、間違えた物の順に選ぶ（ほかは出し方のとおり） */
export function pickLimbs({ subject, only, n }) {
  const t = num(today()), a = shuffle(LIMBS.filter(c => !c.stale && (!subject || c.subject === subject))), s = c => S.c[c.id];
  const rank = c => !s(c) ? 1 : s(c)[0] <= t ? 0 : s(c)[4] && s(c)[1] < SOLID ? 2 : 3;
  const list = only === 'new' ? a.filter(c => !s(c)) : only === 'weak' ? a.filter(c => s(c)?.[4] > 0 && s(c)[1] < SOLID) : a.sort((x, y) => rank(x) - rank(y));
  return { total: list.length, list: n ? list.slice(0, n) : list };
}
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
  const want = c => !only || only === 'limb' || (only === 'law' ? c.kind !== 'past' : c.year === +only);
  for (const k in SUBJECTS) out[k] = { hit: 0, all: 0, seen: 0, solid: 0, n: 0, ok: 0 };
  for (const c of only > 0 ? CARDS : only === 'limb' ? LIMBS : live()) { if (!want(c)) continue; const o = out[c.subject], s = S.c[c.id]; o.all++; if (s) { o.seen++; if (s[3]) o.hit++; if (s[1] >= SOLID) o.solid++; } }
  for (const [d, v] of Object.entries(S.d)) if (num(d) >= from) for (const k in v.s) if (out[k]) { out[k].n += v.s[k][0]; out[k].ok += v.s[k][1]; }
  return out;
}
export function weakest(n = 5) {
  const m = new Map();
  for (const [id, s] of Object.entries(S.c)) {
    const c = byId.get(id); if (!c || c.of || c.stale || !s[4] || s[1] >= SOLID) continue;
    const k = topicKey(c), o = m.get(k) || { key: k, c, miss: 0, n: 0 }; o.miss += s[4]; o.n++; m.set(k, o);
  }
  return [...m.values()].sort((a, b) => b.miss - a.miss).slice(0, n);
}
/* 1回分の記録。やり直し（again）は時間だけ数える */
export function log(card, ok, isNew, ms, again) {
  const d = day(); d.ms += Math.min(ms, 180000);
  if (again) return;
  d.n++; if (ok) d.ok++; if (isNew) d.nw++;
  const s = d.s[card.subject] ||= [0, 0]; s[0]++; if (ok) s[1]++;
}
