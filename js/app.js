/* 起動と4つの画面（今日・選んで解く・進み具合・条文）と設定 */
import { $, el, btn, sel, field, sheet, toast, hm, pct, download } from './ui.js';
import { S, load, save, today, num, str, left, dump, restore, putPack, dropPack } from './store.js';
import { SUBJECTS, KINDS, PASS, SOLID } from './config.js';
import { init, refresh, CARDS, LIMBS, LAWS, PACKS, check } from './data.js';
import { todays, weave, pick, pickLimbs, topics, streak, subjects, weakest, topicName } from './plan.js';
import { start, key } from './quiz.js';
import { lawScreen, applySize } from './laws.js';
import { noteScreen } from './notes.js';
import { years, yearName, era, ofYear, grid, openPast, mark } from './past.js';

const TABS = { home: ['今日', home], pick: ['選んで解く', pickScreen], stat: ['進み具合', stat], law: ['条文', lawScreen], note: ['ノート', noteScreen] };
let tab = 'home', drawn = '';
function draw(to = tab, keep) {
  tab = to; drawn = today(); const v = $('#view'); v.replaceChildren();
  $('#tabs').replaceChildren(...Object.entries(TABS).map(([k, [t]]) => btn(t, () => draw(k), 'tab', k === tab ? { 'aria-current': 'page' } : {})));
  TABS[tab][1](v); if (!keep) scrollTo(0, 0);
}
const solve = list => start(list, () => draw(tab, true));

/* ---- 今日 ---- */
function home(v) {
  const p = todays(), d = S.d[today()] || { n: 0, ok: 0, ms: 0 }, n = p.due.length + p.fresh.length, l = left(), max = S.set.minutes * 60000;
  v.append(el('div.days', {}, el('div', {}, l > 0 ? ['試験まで ', el('b.num', {}, l), ' 日'] : l === 0 ? el('b', { style: 'font-size:34px' }, '今日が試験日') : '試験日が過ぎています'), btn('設定', settings)), calendar());
  if (!S.set.examFixed) v.append(el('p.sub', {}, `試験日は仮の ${jp(S.set.exam)} です。公告が出たら設定で直せます。`));
  const card = el('div.today', {});
  if (n) card.append(el('h2', {}, d.n ? `あと${n}問で今日の分が終わります` : `今日は${n}問`), el('p.sub', {}, `復習 ${p.due.length}問・新しい問題 ${p.fresh.length}問（目安 ${hm(n * p.sec * 1000)}）`));
  else card.append(el('h2', {}, '今日の分は終わりました'), el('p.sub', {}, p.unseen ? '余力があれば「選んで解く」で先へ進めます。残りの時間は講座や過去問にどうぞ。' : '新しい問題もすべて終わっています。'));
  if (p.over) card.append(el('p.sub', {}, `時間に収まらない復習が${p.over}問あり、明日に回します。`));
  card.append(el('div.meter', {}, el('i', { style: `width:${Math.min(100, d.ms / max * 100)}%` })), el('p.sub.num', {}, `このアプリで ${hm(d.ms)} ／ 1日の目標 ${hm(max)}`));
  if (n) card.append(btn(d.n ? '続きをはじめる' : '今日の分をはじめる', () => solve(weave(p.due, p.fresh)), 'go'));
  v.append(card);
  if (LIMBS.length) v.append(btn('すきま時間に、過去問の○×を10問', () => solve(pickLimbs({ n: 10 }).list), 'btn', { style: 'width:100%;margin-top:12px' }));
  const seen = CARDS.filter(c => S.c[c.id]).length, solid = CARDS.filter(c => S.c[c.id]?.[1] >= SOLID).length;
  v.append(el('div.facts', {}, fact(`${streak()}日`, '続けて勉強'), fact(`${solid}問`, '定着した問題'), fact(`${pct(seen, CARDS.length)}%`, 'ひと通り解いた')));
}
const fact = (a, b) => el('div', {}, el('b.num', {}, a), el('span', {}, b));
const jp = s => { const [y, m, d] = s.split('-'); return `${y}年${+m}月${+d}日`; };

/* 勉強を始めた日（最大12週前）から試験日までのマス目。1列が1週間 */
function calendar() {
  const t = num(today()), ex = Math.max(t, num(S.set.exam)), days = Object.keys(S.d).filter(k => S.d[k].n).map(num);
  const from = Math.max(t - 84, Math.min(t, ...days)), to = Math.min(ex, from + 370), dow = n => new Date(n * 864e5).getUTCDay();
  const box = el('div.cal', { role: 'img', 'aria-label': `勉強した日 ${days.length}日、試験まで${ex - t}日` });
  for (let i = dow(from); i > 0; i--) box.append(el('i.x'));
  for (let n = from; n <= to; n++) {
    const r = (S.d[str(n)]?.ms || 0) / (S.set.minutes * 60000), did = S.d[str(n)]?.n;
    box.append(el('i' + (did ? (r >= .66 ? '.c' : r >= .33 ? '.b' : '.a') : n < t ? '.past' : '') + (n === t ? '.now' : '') + (n === ex && n !== t ? '.exam' : '')));
  }
  return box;
}

/* ---- 選んで解く ---- */
const f = { subject: '', topic: '', kind: '', year: '', only: '', n: 20, stale: false };
function pickScreen(v) {
  const ys = years();
  const go = btn('', () => solve(pick(f).list), 'go', { style: 'margin-top:22px' });
  const count = () => { const r = pick(f); go.textContent = r.total ? `${r.list.length}問をはじめる（全${r.total}問から）` : 'あてはまる問題がありません'; go.disabled = !r.total; };
  const set = (k, redraw) => x => { f[k] = k === 'n' ? +x : x; if (k === 'subject') f.topic = ''; redraw ? draw('pick', true) : count(); };
  v.append(el('h1', { style: 'font-size:24px;margin-bottom:12px' }, '選んで解く'), el('div.seg', { role: 'group', 'aria-label': '選び方' }, [['', '条件で選ぶ'], ['no', '過去問の番号'], ['limb', '肢ごとの○×']].map(([k, t]) => btn(t, () => { f.by = k; draw('pick', true); }, 'sg', { 'aria-pressed': String((f.by || '') === k) }))));
  if (f.by === 'limb') return byLimb(v); if (f.by) return byNumber(v, ys);
  v.append(
    field('出し方', sel([['', 'すべて'], ['weak', '間違えたことのある問題'], ['new', 'まだ解いていない問題']], f.only, set('only'))),
    field('科目', sel([['', 'すべての科目'], ...Object.entries(SUBJECTS).map(([k, s]) => [k, s.name])], f.subject, set('subject', true))));
  if (f.subject) v.append(field('内容', sel([['', 'すべて'], ...[...topics(f.subject)].sort((a, b) => b[0].startsWith('past|') - a[0].startsWith('past|')).map(([k, n]) => [k, `${topicName(k)}（${n}）`])], f.topic, set('topic'))));
  const has = new Set(CARDS.map(c => c.kind));
  v.append(field('問題の種類', sel([['', 'すべて'], ...Object.entries(KINDS).filter(([k]) => has.has(k))], f.kind, set('kind'))));
  if (ys.length) v.append(field('過去問の年度', sel([['', 'すべて'], ...ys.map(y => [y, yearName(y)])], f.year, set('year'))));
  else v.append(el('p.sub', { style: 'margin-top:14px' }, '過去問の資料を設定から読み込むと、ここで年度も選べます。'));
  v.append(field('問題数', sel([[10, '10問'], [20, '20問'], [60, '60問（本試験と同じ数）'], [0, 'すべて']], f.n, set('n'))));
  if (CARDS.some(c => c.stale)) v.append(el('label.check', {}, el('input', { type: 'checkbox', checked: f.stale, onchange: e => { f.stale = e.target.checked; count(); } }), '法改正で答えが変わる問題も出す'));
  v.append(go); count();
}

/* 過去問を(ｲ)(ﾛ)(ﾊ)に分けて、1つずつ○×で解く */
const g = { subject: '', only: '', n: 10 };
function byLimb(v) {
  if (!LIMBS.length) return v.append(el('p.sub', { style: 'margin-top:16px' }, '解説の付いた過去問の資料を読み込むと、肢ごとに解けます。「今日」の右上の「設定」→「資料を読み込む」で kakomon.json を選んでください。'));
  const go = btn('', () => solve(pickLimbs(g).list), 'go', { style: 'margin-top:22px' }), ys = [...new Set(LIMBS.map(c => c.year))].sort((a, b) => b - a);
  const count = () => { const r = pickLimbs(g); go.textContent = r.total ? `${r.list.length}問をはじめる（全${r.total}問から）` : 'あてはまる問題がありません'; go.disabled = !r.total; }, set = k => x => { g[k] = k === 'n' ? +x : x; count(); };
  v.append(el('p.sub', { style: 'margin-top:12px' }, `1問の5つの肢を、1つずつ○×で答えます。解説のある${ys.map(era).join('・')}の問題から出ます。一度解いた肢は「今日の分」の復習にも入ります。`),
    field('出し方', sel([['', 'おまかせ（復習、まだの順）'], ['new', 'まだ解いていない肢'], ['weak', '間違えたことのある肢']], g.only, set('only'))),
    field('科目', sel([['', 'すべての科目'], ...Object.entries(SUBJECTS).map(([k, s]) => [k, s.name])], g.subject, set('subject'))), field('問題数', sel([[5, '5問'], [10, '10問'], [20, '20問'], [50, '50問'], [0, 'すべて']], g.n, set('n'))), go); count();
}

/* 年度と番号から選ぶ。押した問題から、その科目の終わりまで順に出る */
let yr = 0;
function byNumber(v, ys) {
  if (!ys.length) return v.append(el('p.sub', { style: 'margin-top:16px' }, '過去問の資料がまだ入っていません。「今日」の右上の「設定」→「資料を読み込む」で kakomon.json を選んでください。'));
  if (!ys.includes(yr)) yr = ys[0];
  const all = Object.keys(SUBJECTS).flatMap(k => ofYear(yr, k)), ng = all.filter(c => mark(c) === 'ng');
  v.append(field('年度', sel(ys.map(y => [y, yearName(y)]), yr, x => { yr = +x; draw('pick', true); })), el('p.sub', { style: 'margin-top:12px' }, '番号を押すと、その問題から科目の終わりまで順に出ます。途中でやめても、答えた分は残ります。'),
    grid(yr, c => solve(ofYear(yr, c.subject).filter(x => x.no >= c.no))),
    el('div.row', { style: 'margin-top:22px' }, btn(`${era(yr)}を通しで解く（${all.length}問）`, () => solve(all)), ng.length > 0 && btn(`最後に間違えた${ng.length}問`, () => solve(ng))));
}

/* ---- 進み具合 ---- */
let of = '';
function stat(v) {
  const ys = years(); if (of > 0 && !ys.includes(+of)) of = '';
  const s = subjects(), p = subjects(of), n = Object.values(s).reduce((a, o) => a + o.n, 0);
  v.append(el('h1', { style: 'font-size:24px' }, '進み具合'));
  v.append(el('section', {}, el('h2', {}, '科目ごとの進み方'), ys.length > 0 && sel([['', 'すべての問題'], ...ys.map(y => [y, `過去問 ${yearName(y)}`]), ...(LIMBS.length ? [['limb', '過去問の肢ごとの○×']] : []), ['law', '条文問題']], of, x => { of = x; draw('stat', true); }), Object.entries(p).filter(([, o]) => o.all).map(([k, o]) => el('div.bar', {}, el('div', {}, el('span', {}, SUBJECTS[k].name), el('span.sub.num', {}, `${o.seen} / ${o.all}問${of > 0 ? `・最後に正解 ${o.hit}問` : ''}`)),
    el('div.track', {}, el('i.seen', { style: `width:${o.all ? o.seen / o.all * 100 : 0}%` }), el('i.solid', { style: `width:${o.all ? o.solid / o.all * 100 : 0}%` })))),
    el('div.key', {}, el('span', {}, el('i', { style: 'background:var(--l3)' }), `定着（次の復習まで${SOLID}日以上）`), el('span', {}, el('i', { style: 'background:var(--l1)' }), '一度は解いた')), of > 0 && [el('h3.h', {}, `${era(+of)}の問題（押すと中身が見られます）`), grid(+of, openPast)]));
  const sum = Object.entries(s).reduce((a, [k, o]) => o.n ? [a[0] + o.ok / o.n * SUBJECTS[k].n, a[1] + SUBJECTS[k].n] : a, [0, 0]);
  v.append(el('section', {}, el('h2', {}, '最近30日の正答率'), n ? [Object.entries(s).map(([k, o]) => el('div.bar', {}, el('div', {}, el('span', {}, SUBJECTS[k].name), el('span.num', {}, o.n ? `${pct(o.ok, o.n)}%` : 'まだ'), ),
    el('div.track', {}, el('i.solid', { style: `width:${pct(o.ok, o.n)}%` }), el('u', { style: `left:${PASS.each}%` })))),
    el('p.sub', { style: 'margin-top:10px' }, `縦線は科目ごとの下限の${PASS.each}%。出題数で重みを付けた全体は${pct(sum[0], sum[1])}%${sum[1] < 60 ? '（解いた科目だけ）' : ''}で、合格の基準は${PASS.all}%です。条文問題は本試験より易しいので、合否の予想ではありません。`)]
    : el('p.sub', {}, '問題を解くと、科目ごとの正答率がここに出ます。')));
  const t = num(today()), ds = Array.from({ length: 14 }, (_, i) => S.d[str(t - 13 + i)]?.ms || 0), top = Math.max(S.set.minutes * 60000, ...ds);
  v.append(el('section', {}, el('h2', {}, '14日間の時間'), el('div.cols', { role: 'img', 'aria-label': `14日間で${hm(ds.reduce((a, b) => a + b))}` }, ds.map(x => el('i', { style: `height:${x / top * 100}%` }))),
    el('div.colx.num', { 'aria-hidden': 'true' }, ds.map((_, i) => el('span', {}, +str(t - 13 + i).slice(8)))), el('p.sub', { style: 'margin-top:8px' }, `合計 ${hm(ds.reduce((a, b) => a + b))}。一番上が${hm(top)}です。`)));
  const w = weakest();
  v.append(el('section', {}, el('h2', {}, '苦手な所'), w.length ? el('ul.list', {}, w.map(o => el('li', {}, btn([el('span', {}, topicName(o.key)), el('small.num', {}, `${o.n}問で${o.miss}回間違い。押すと解き直せます`)],
    () => solve(pick({ subject: o.c.subject, topic: o.key, only: 'weak', n: 20 }).list), 'item')))) : el('p.sub', {}, '間違えた問題があると、多い順にここへ並びます。')));
}

/* ---- 設定 ---- */
function settings() {
  const exam = el('input', { type: 'date', value: S.set.exam }), min = el('input', { type: 'number', inputmode: 'numeric', min: 5, max: 720, value: S.set.minutes });
  const ask = (accept, f) => { const i = el('input', { type: 'file', accept, onchange: async () => { try { await f(JSON.parse(await i.files[0].text())); } catch (e) { toast(e instanceof SyntaxError ? 'ファイルの中身を読めませんでした' : e.message); } } }); i.click(); };
  sheet('設定', field('試験日', exam), field('1日に使う時間（分）', min),
    btn('保存する', () => {
      const m = +min.value; if (!exam.value || !(m >= 5 && m <= 720)) return toast('試験日と、5〜720分の時間を入れてください');
      if (exam.value !== S.set.exam) S.set.examFixed = true;
      S.set.exam = exam.value; S.set.minutes = m; save(); $('#sheet').close(); draw(tab, true); toast('設定を保存しました');
    }, 'go', { style: 'margin-top:16px' }),
    el('section', {}, el('h2', {}, '過去問や青本などの資料'), el('p.sub', {}, '資料はこの端末にだけ置かれます。'),
      el('ul.list', {}, PACKS.map(p => el('li', { style: 'display:flex;align-items:center;gap:10px;padding:6px 0' }, el('span', { style: 'flex:1;min-width:0' }, p.name, el('small', {}, `${p.cards?.length || 0}問・文書${p.docs?.length || 0}件${p.books?.length ? `・本の解説${p.books.length}問ぶん` : ''}`)),
        btn('外す', async () => { if (!confirm(`「${p.name}」を外しますか。解いた記録は残ります。`)) return; await dropPack(p.id); await refresh(); settings(); draw(tab, true); }, 'btn', { style: 'flex:none;width:auto;padding:0 16px' })))),
      btn('資料を読み込む', () => ask('.json,application/json', async p => { check(p); await putPack(p); await refresh(); settings(); draw(tab, true); toast(`「${p.name}」を読み込みました`); }), 'btn', { style: 'margin-top:10px' })),
    el('section', {}, el('h2', {}, '学習記録'), el('p.sub', { style: 'margin-bottom:10px' }, '記録はこの端末にだけあります。ときどき書き出しておくと安心です。'), el('div.row', {}, btn('書き出す', () => download(`benrishi-${today()}.json`, dump())),
      btn('読み込む', () => ask('.json,application/json', o => { if (!confirm('今の学習記録を、ファイルの中身に入れ替えますか。')) return; restore(o); applySize(); $('#sheet').close(); draw(); toast('学習記録を読み込みました'); })))),
    el('section', {}, el('h2', {}, '条文の出典'), el('p.sub', {}, '条文は「e-Gov法令検索」のデータを加工して作っています。条文問題は、その文を機械的に穴埋めや○×にしたものです。', el('a', { href: 'https://laws.e-gov.go.jp/', target: '_blank', rel: 'noopener', style: 'color:var(--main)' }, 'e-Gov法令検索')),
      el('p.sub', { style: 'margin-top:8px' }, LAWS.map(l => `${l.name}（${l.asof}）`).join('、') + '。日付は施行時点。')));
}

/* ---- 起動 ---- */
load(); applySize();
addEventListener('keydown', key);
document.addEventListener('marked', () => { if (tab === 'note') draw(tab, true); });
document.addEventListener('studied', () => { if (tab !== 'law') draw(tab, true); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && drawn && drawn !== today() && $('#quiz').hidden && !$('#sheet').open) draw(); });
try { await init(); draw(); navigator.storage?.persist?.(); }
catch (e) { $('#view').replaceChildren(el('h1', { style: 'font-size:22px' }, '開けませんでした'), el('p', {}, e.message), btn('もう一度', () => location.reload(), 'go', { style: 'margin-top:16px' })); }
/* 新しい版：裏でひとそろい集まったら入れ替わる。何も開いていなければ、その場で読み直す。解いている間や小窓が開いている間は、次に開いた時 */
if ('serviceWorker' in navigator && /^https:|^http:\/\/localhost/.test(location.href)) {
  const sw = navigator.serviceWorker, had = !!sw.controller; let fresh = false;
  const swap = () => { if (fresh && !$('#sheet').open && $('#quiz').hidden) location.reload(); };
  sw.addEventListener('controllerchange', () => { if (had) { fresh = true; swap(); } });
  sw.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (document.hidden) swap(); else r.update().catch(() => {}); })).catch(() => {});
}
