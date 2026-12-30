/* 問題を解く画面。同じ回の中で、間違えた問題は数問後にもう一度出す */
import { el, btn, $, toast, paras, hm, pct, sheet, field, whys } from './ui.js';
import { words } from './words.js';
import { S, save, today, num, left } from './store.js';
import { SUBJECTS, KINDS, RETRY_AFTER, TEXTBOOK } from './config.js';
import { next, WRONG, UNSURE, SURE } from './srs.js';
import { log } from './plan.js';
import { lawName, artLabel, byId } from './data.js';
import { openArticle } from './laws.js';
import { openPast, pastName, era } from './past.js';
import { asTf } from './limbs.js';

let run = null, over = () => {};
export const running = () => !!run;
export const current = () => run?.now;      // 今出ている問題（テスト用）
export function start(cards, onEnd) {
  if (!cards.length) return toast('あてはまる問題がありません');
  over = onEnd; run = { q: cards.map(c => ({ c: asTf(c), again: false })), total: cards.length, done: 0, n: 0, ok: 0, ms: 0, missed: new Map() };
  document.body.style.overflow = 'hidden'; $('#quiz').hidden = false; show();
}
function close() { settle(); $('#quiz').hidden = true; $('#quiz').replaceChildren(); document.body.style.overflow = ''; run = null; over(); }
/* 答えた分を記録する。閉じた時は、当たりを「迷った」として残す */
function settle(grade) {
  const p = run?.pending; if (!p) return; run.pending = null;
  const g = p.ok ? (grade ?? UNSURE) : WRONG, id = p.c.id, isNew = !S.c[id];
  log(p.c, p.ok, isNew, p.ms, p.again, p.end); run.ms += Math.min(p.ms, 180000);
  if (!p.again) { S.c[id] = next(S.c[id], g, num(today()), left()); if (p.dk) S.c[id][5] = 1; run.n++; if (p.ok) run.ok++; }
  if (p.ok) run.done++; else { run.missed.set(id, p.c.raw || p.c); run.q.splice(Math.min(RETRY_AFTER, run.q.length), 0, { c: p.c, again: true }); }
  if (!save()) toast('端末の空きが足りず、記録を保存できませんでした。設定から書き出してください');
}
const holes = (t, fill) => t.split('［　　］').flatMap((x, i) => i ? [el('span.hole' + (fill ? '.f' : ''), {}, fill || '\u3000'), x] : [x]);
const cut = (t, f) => words(holes(t, f));

function show() {
  const it = run.q.shift(); if (!it) return finish();
  run.now = it.c; const { c, again } = it, box = $('#quiz'), t0 = Date.now(); let gone = 0, off = 0;
  const vis = () => { if (document.hidden) off = Date.now(); else if (off) { gone += Date.now() - off; off = 0; } };
  document.addEventListener('visibilitychange', vis);
  const stem = el('p.stem', {}, cut(c.q)), after = el('div.ans', { 'aria-live': 'polite' }), foot = el('div.foot', { hidden: true });
  const ch = el('div.ch' + (c.tf ? '.tf' : ''), {}, c.choices.map((x, i) => btn(c.tf ? x : [el('em.num', {}, `${i + 1}`), el('span', {}, words(x))], () => answer(i), 'c', c.tf ? { 'aria-label': !c.raw ? x : i ? '誤り' : '正しい' } : {})));
  const dk = btn('分からない', () => answer(-1), 'btn.dk');       // 当てずっぽうを正解にしないため。記録は間違いと同じ扱いで、明日また出る
  const ref = c.refs[0];
  box.replaceChildren(
    el('div.qtop', {}, btn('中断', close), el('div.meter', {}, el('i', { style: `width:${pct(run.done, run.total)}%` })), el('span.sub.num', {}, `${run.done}/${run.total}`)),
    el('div.q', {}, el('div.tags', {}, el('span', {}, SUBJECTS[c.subject].name), el('span', {}, c.kind === 'past' || c.of ? KINDS[c.kind] : `基本問題（${KINDS[c.kind]}）`), c.year && el('span.num', {}, `${era(c.year)} 第${c.no}問${c.limb ? `(${c.limb})` : ''}`), c.kind !== 'cap' && ref && el('span', {}, lawName(ref)),
      again && el('span.w', {}, 'もう一度'), c.stale && el('span.w', {}, '法改正で答えが変わる問題'), c.rev && el('span', {}, '改題（今の法律に合わせた形）'), c.check && el('span.w', {}, '解説は要確認'), c.bare && el('span.w', {}, '解説はまだ')),
      c.lead && el('p.lead', {}, words(c.lead)), c.tf && c.raw && el('p.lead', {}, '条文の記述として正しいか。'), stem, c.more && el('ul.more', {}, c.more.map(x => el('li', {}, x))), ch, dk, after), foot);
  box.scrollTop = 0;
  function answer(i) {
    document.removeEventListener('visibilitychange', vis);
    const right = k => k === c.answer || !!c.also?.includes(k), ok = right(i); run.pending = { c, again, ok, dk: i < 0, ms: Date.now() - t0 - gone, end: Date.now() }; dk.remove();
    [...ch.children].forEach((b, k) => { b.disabled = true; if (right(k)) b.classList.add('ok'); else if (k === i) b.classList.add('ng'); });
    if (!c.tf) stem.replaceChildren(...cut(c.q, c.choices[c.answer]));
    const memo = S.m[c.id];
    after.append(el('div', {}, el('h2' + (ok ? '.ok' : i < 0 ? '' : '.ng'), {}, ok ? '正解' : i < 0 ? '答えを確かめましょう' : '不正解'),
      c.also && el('p', {}, `正解は${[c.answer, ...c.also].map(k => k + 1).join('と')}（公式の発表）`), c.fix && el('p', {}, c.fix), (c.of || c.kind === 'drill') && el('p', {}, `答えは ${c.choices[c.answer]}`), c.raw && !ok && !c.fix && el('p', {}, '条文のとおりの記述です'), whys(c), c.tf && c.fix && paras(c.src),
      el('div.row', {}, c.refs.map(r => btn(`${artLabel(r)}を読む`, () => openArticle(r))), byId.has(c.of) && btn('もとの問題', () => openPast(c)), btn(memo ? 'メモを開く' : 'メモと教材', () => note(c)))));
    foot.hidden = false;
    foot.replaceChildren(el('div', {}, ok && !again ? [btn('迷った', () => go(UNSURE)), btn('自信あり', () => go(SURE), 'go')] : btn('次へ', () => go(UNSURE), 'go')));
    foot.querySelector('.go').focus({ preventScroll: true });
    after.scrollIntoView({ block: after.offsetHeight > innerHeight * .5 ? 'start' : 'nearest' });       // 長い解説でも、正解・不正解が見える所から
  }
}
function go(g) { if (!run?.pending) return; settle(g); show(); }
export function note(c) {
  const m = S.m[c.id] || { t: '', loc: '' };
  const loc = el('input', { value: m.loc, placeholder: '例：短答過去問解説講座 特許 p.120' }), t = el('textarea', { rows: 5, value: m.t });
  sheet('メモと教材', field('アガルートの教材の場所', loc), el('a.btn', { href: TEXTBOOK, target: '_blank', rel: 'noopener', style: 'display:inline-block;margin-top:10px;text-decoration:none' }, 'デジタルブックを開く'), field('自分のメモ', t),
    btn('保存する', () => { if (loc.value.trim() || t.value.trim()) S.m[c.id] = { t: t.value, loc: loc.value.trim() }; else delete S.m[c.id]; toast(save() ? 'メモを保存しました' : '保存できませんでした'); $('#sheet').close(); }, 'go', { style: 'margin-top:18px' }));
}
function finish() {
  const r = run, tom = Object.values(S.c).filter(x => x[0] <= num(today()) + 1).length;
  $('#quiz').replaceChildren(el('div.q', { style: 'padding-top:calc(48px + env(safe-area-inset-top))' },
    el('h1', { style: 'font-size:28px' }, `${r.total}問、終わりました`),
    el('div.facts', {}, el('div', {}, el('b.num', {}, `${pct(r.ok, r.n)}%`), el('span', {}, '初回の正答率')), el('div', {}, el('b.num', {}, hm(r.ms)), el('span', {}, '解いた時間')), el('div', {}, el('b.num', {}, `${tom}問`), el('span', {}, '明日までの復習'))),
    r.missed.size ? el('section', {}, el('h2', {}, `間違えた・分からなかった${r.missed.size}問（明日また出ます）`), el('ul.list', {}, [...r.missed.values()].map(c => el('li', {}, btn([el('span', {}, c.year ? pastName(c) : c.kind === 'cap' ? `${lawName(c.refs[0])} ${artLabel(c.refs[0])}　${c.src}` : (c.src || c.q).slice(0, 70)), el('small', {}, SUBJECTS[c.subject].name)], () => c.year ? openPast(c) : c.refs[0] && openArticle(c.refs[0]), 'item')))))
      : el('p', { style: 'margin-top:24px' }, '全問、初回で正解です。'),
    btn('ホームへ', close, 'go', { style: 'margin-top:28px' })));
  $('#quiz').scrollTop = 0;
}
export const key = e => {
  if (!run || $('#sheet').open || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (e.key === '0') $('#quiz .dk')?.click();
  const n = +e.key; if (n >= 1 && n <= 5) $('#quiz').querySelectorAll('.ch button:not(:disabled)')[n - 1]?.click();
};
