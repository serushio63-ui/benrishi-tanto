/* 過去問：年度の名前、条文から探す、番号の表、問題を1つだけ見る小窓 */
import { el, btn, deep, hold, whys } from './ui.js';
import { words } from './words.js';
import { S } from './store.js';
import { SUBJECTS, SOLID } from './config.js';
import { CARDS, LIMBS, byId, artLabel, lawName } from './data.js';
import { start, running } from './quiz.js';
import { openArticle } from './laws.js';

export const era = y => y >= 2019 ? `令和${y === 2019 ? '元' : y - 2018}年度` : `平成${y - 1988}年度`;
export const yearName = y => `${era(y)}（${y}年）`;
export const pastName = c => `${era(c.year)} ${SUBJECTS[c.subject].name} 第${c.no}問${c.limb ? `(${c.limb})` : ''}`;
export const years = () => [...new Set(CARDS.map(c => c.year).filter(Boolean))].sort((a, b) => b - a);
export const ofYear = (y, s) => CARDS.filter(c => c.year === +y && (!s || c.subject === s)).sort((a, b) => a.no - b.no);
const newest = (a, b) => b.year - a.year || a.no - b.no;

/* その条が解説の根拠になっている問題と、根拠がまだ無い問題のうち同じテーマの物 */
export function pastOf(ref) {
  const all = [...CARDS.filter(c => c.kind === 'past' && c.year), ...LIMBS.filter(c => !byId.has(c.of))], hit = all.filter(c => c.refs.includes(ref)).sort(newest), th = new Set(hit.map(c => c.subject + '|' + c.topic));
  return { hit, near: all.filter(c => !c.refs.length && th.has(c.subject + '|' + c.topic)).sort(newest) };
}
/* 解いた様子。続けて正解した数が0なら、最後は間違えている */
export const mark = c => { const s = S.c[c.id]; return !s ? '' : !s[3] ? 'ng' : s[1] >= SOLID ? 'solid' : 'seen'; };
const SAY = { '': 'まだ', ng: '最後は不正解', seen: '最後は正解', solid: '定着' };
export const item = c => btn([el('span', {}, pastName(c)), el('small', {}, `${c.topic}／${SAY[mark(c)]}`)], () => openPast(c), 'item');

export function grid(y, f) {
  return el('div', {}, Object.entries(SUBJECTS).map(([k, s]) => { const a = ofYear(y, k); return a.length ? el('section.nos', {}, el('h3', {}, s.name), el('div.grid', {}, a.map(c => btn(`${c.no}`, () => f(c), 'no' + (mark(c) ? '.' + mark(c) : ''), { 'aria-label': `${pastName(c)}、${SAY[mark(c)]}` })))) : null; }),
    el('div.key', {}, Object.entries(SAY).map(([k, t]) => el('span', {}, el('i.no' + (k ? '.' + k : '')), t))));
}
/* 肢を渡すと、もとの問題を開く */
export function openPast(c) {
  if (c.of) c = byId.get(c.of) || c;
  const limbs = LIMBS.filter(x => x.of === c.id), go = list => { const back = hold(); start(list, () => { document.dispatchEvent(new Event('studied')); back(); }); };
  const right = [c.answer, ...(c.also || [])], ans = el('details.reveal', {}, el('summary', {}, '答えと解説を見る'),
    el('p', {}, el('b', {}, `正解は${c.tf ? c.choices[c.answer] : right.map(k => k + 1).join('と')}`)), whys(c),
    el('div.row', {}, c.refs.map(r => btn(`${lawName(r)} ${artLabel(r)}`, () => openArticle(r)))));
  deep(pastName(c), el('div.tags', {}, el('span', {}, c.topic), el('span', {}, SAY[mark(c)]), c.stale && el('span.w', {}, '法改正で答えが変わる問題'), c.rev && el('span', {}, '改題（今の法律に合わせた形）'), c.check && el('span.w', {}, '解説は要確認')),
    c.lead && el('p.lead', {}, words(c.lead)), el('p.stem', {}, words(c.q)), el('ol.opts', {}, c.choices.map((x, i) => el('li', {}, el('em.num', {}, `${i + 1}`), el('span', {}, words(x))))),
    !running() && [btn('この問題を解く', () => go([c]), 'go', { style: 'margin:18px 0 8px' }), limbs.length > 0 && btn('肢ごとの○×で解く（5問）', () => go(limbs), 'btn', { style: 'width:100%' })], ans);
}
