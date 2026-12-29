/* 画面を通しで動かす。 SHOT=<フォルダ> を付けると画面写真も撮る */
const { chromium, devices } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), SHOT = process.env.SHOT, T = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/json' };
const srv = http.createServer((q, s) => { let f = decodeURIComponent(q.url.split('?')[0]); if (f === '/') f = '/index.html'; fs.readFile(root + f, (e, b) => { s.writeHead(e ? 404 : 200, { 'content-type': T[f.split('.').pop()] || 'text/plain' }); s.end(b); }); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const U = `http://localhost:${srv.address().port}/`, b = await chromium.launch(), errs = [];
  const open = async (o = {}) => { const x = await b.newContext({ ...devices['iPhone 13'], locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...o }), p = await x.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept()); await p.goto(U); await p.waitForSelector('.today'); return p; };
  const shot = (p, n) => SHOT && p.screenshot({ path: `${SHOT}/${n}.png` }), tab = (p, t) => p.click(`#tabs >> text=${t}`);
  const S = p => p.evaluate(() => JSON.parse(localStorage['benrishi-v1'] || '{}'));
  const ansOf = p => p.evaluate(async () => { const { byId } = await import('./js/data.js'); const q = document.querySelector('.stem').textContent, ch = [...document.querySelectorAll('.ch button')].map(b => b.querySelector('span')?.textContent ?? b.textContent);
    const lead = document.querySelector('.lead')?.textContent; const c = [...byId.values()].filter(c => c.q.replaceAll('［　　］', '\u3000') === q && c.choices.join() === ch.join() && (!c.lead || c.lead === lead))[0]; return { a: c.answer, id: c.id }; });
  const wide = p => p.evaluate(() => { const w = innerWidth; return [...document.querySelectorAll('main *,#quiz *,#sheet[open] *')].filter(e => e.getBoundingClientRect().right > w + 1).length; });
  const small = p => p.evaluate(() => [...document.querySelectorAll('button')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5).length);
  const clean = async p => assert(!/undefined|null|NaN|\[object/.test(await p.evaluate(() => document.body.innerText)), '余計な文字が出ている');
  const p = await open(); await shot(p, '1-home'); await clean(p);
  /* 1問目を間違え、数問後にもう一度出て、明日の復習になる */
  await p.click('text=今日の分をはじめる'); const first = await ansOf(p), n = await p.locator('.ch button').count(); await shot(p, '2-q');
  await p.locator('.ch button').nth((first.a + 1) % n).click(); await shot(p, '3-ng'); assert(await p.locator('text=不正解').count()); await clean(p); assert.equal(await wide(p), 0); assert.equal(await small(p), 0);
  await p.click('.foot .go'); let back = 0;
  for (let i = 2; i < 200; i++) { const x = await ansOf(p); if (x.id === first.id && !back) { back = i; assert(await p.locator('text=もう一度').count()); } await p.locator('.ch button').nth(x.a).click(); await clean(p); if (i === 3) { await shot(p, '4-ok'); await p.click('text=迷った'); } else await p.click('.foot .go'); if (await p.locator('text=終わりました').count()) break; }
  assert.equal(back, 7, '5問はさんで、もう一度'); await shot(p, '5-end'); let s = await S(p);
  const day = Object.keys(s.d)[0]; assert.equal(s.d[day].n, s.d[day].nw); assert.equal(s.d[day].ok, s.d[day].n - 1); assert.equal(s.c[first.id][4], 1); assert.equal(s.c[first.id][1], 1);
  await p.click('text=ホームへ'); assert(await p.locator('text=今日の分は終わりました').count()); await shot(p, '6-done');
  await p.reload(); await p.waitForSelector('.today'); assert(await p.locator('text=今日の分は終わりました').count(), '開き直しても増えない');
  /* 途中でやめても、答えた分は残る */
  await tab(p, '選んで解く'); assert.equal(await wide(p), 0); await shot(p, '7-pick'); await p.locator('select').nth(1).selectOption('shohyo'); await p.click('#view .go'); const y = await ansOf(p); await p.locator('.ch button').nth(y.a).click(); await p.click('text=メモと教材'); await p.fill('#sheet input', '特許 p.12'); await p.click('#sheet >> text=保存する'); await p.click('text=中断'); s = await S(p); assert(s.c[y.id]); assert.equal(s.m[y.id].loc, '特許 p.12');
  await tab(p, '進み具合'); assert.equal(await wide(p), 0); await shot(p, '8-stat');
  await tab(p, '条文'); await p.fill('input[type=search]', '29の2'); await p.click('.list >> text=第二十九条の二'); await p.waitForSelector('#sheet .law'); await clean(p); assert.equal(await wide(p), 0); await shot(p, '9-law'); await p.click('text=閉じる');
  /* 資料：おかしな物は断り、正しい物は年度別に出る */
  const load = async (btn, o) => { const [f] = await Promise.all([p.waitForEvent('filechooser'), p.click(`#sheet >> text=${btn}`)]); await f.setFiles({ name: 'a.json', mimeType: 'application/json', buffer: Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)) }); await p.waitForTimeout(250); };
  const card = { id: 'tst-1', kind: 'past', subject: 'joyaku', topic: '見本', year: 2025, no: 3, q: '見本の問題。\nどれが正しいか。', choices: ['あ<b>', 'い', 'う', 'え', 'お'], answer: 2, why: '見本の解説', refs: ['patent:29'], check: true };
  const pack = { format: 'benrishi-pack', id: 'tst', name: '見本', cards: [card, { ...card, id: 'tst-2', no: 4, stale: true }], docs: [{ ref: 'patent:29', title: '見本の文書', text: '〔趣旨〕\n本文', note: '注意書き' }, { title: '条の無い文書', text: '言葉さがし' }] };
  await tab(p, '今日'); await p.click('text=設定'); await shot(p, '10-set'); await load('資料を読み込む', { ...pack, cards: [{ ...card, answer: 9 }] }); assert(await p.locator('#toast >> text=形が違います').count()); await load('資料を読み込む', '{'); await load('資料を読み込む', pack); assert(await p.locator('#sheet >> text=2問・文書2件').count()); await p.click('text=閉じる');
  await tab(p, '選んで解く'); await p.locator('select').nth(1).selectOption(''); await p.locator('.field', { hasText: '年度' }).locator('select').selectOption('2025'); assert(await p.locator('text=1問をはじめる').count(), '法改正の問題は外れる'); await p.click('#view .go'); assert(await p.locator('text=2025年 第3問').count()); assert(await p.locator('text=解説は要確認').count()); await p.keyboard.press('3'); assert(await p.locator('text=見本の解説').count()); await shot(p, '11-past'); await p.click('text=第29条を読む'); await p.waitForSelector('text=見本の文書'); await p.click('#sheet >> text=閉じる'); await p.click('text=自信あり'); await p.click('text=ホームへ');
  await tab(p, '条文'); await p.selectOption('#view select', 'pack tst'); await p.fill('input[type=search]', 'さがし'); await p.click('.list >> text=条の無い文書'); await p.waitForSelector('#sheet >> text=言葉さがし'); await clean(p); await p.click('#sheet >> text=閉じる'); await p.fill('input[type=search]', '29'); await p.waitForSelector('.list >> text=特許法 第29条'); await tab(p, '今日');
  /* 記録の書き出しと読み込み、期日の来た復習 */
  const keep = await S(p); await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForSelector('.today'); await p.click('text=設定'); await load('読み込む >> nth=1', { format: 'benrishi-backup', data: keep }).catch(async () => {}); s = await S(p); assert.equal(Object.keys(s.c || {}).length, Object.keys(keep.c).length);
  const q = await open({ colorScheme: 'dark' });
  await q.evaluate(async () => { const { CARDS } = await import('./js/data.js'), st = await import('./js/store.js'), S = st.S, t = st.num(st.today()); CARDS.filter((_, i) => i % 3 === 0).forEach((c, i) => { S.c[c.id] = [t - 2 + i % 30, i % 4 ? 5 : 30, 2.3, 2, i % 5 ? 0 : 2]; }); for (let i = 1; i < 40; i++) if (i % 6) S.d[st.str(t - i)] = { n: 60, ok: 44, nw: 20, ms: 6e5 + (i * 7 % 11) * 6e5, s: { tokujitsu: [30, 22], isho: [10, 6], shohyo: [10, 8], chofu: [10, 5] } }; S.set.examFixed = true; st.save(); });
  await q.reload(); await q.waitForSelector('.today'); assert(/復習 [1-9]/.test(await q.textContent('.today'))); await shot(q, '12-dark'); await clean(q); await tab(q, '進み具合'); await clean(q); assert.equal(await wide(q), 0); if (SHOT) await q.screenshot({ path: SHOT + '/13-stat.png', fullPage: true });
  const l = await open({ viewport: { width: 320, height: 568 } }); assert.equal(await wide(l), 0); await l.click('text=今日の分をはじめる'); assert.equal(await wide(l), 0);
  /* 一度開けば、圏外でも開いて解ける */
  const o = await open(); await o.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; }); await o.reload(); await o.waitForSelector('.today'); await o.context().setOffline(true); await o.reload(); await o.waitForSelector('.today'); await tab(o, '条文'); await o.selectOption('#view select', 'copyright'); await o.click('.list >> text=第三十条 >> nth=0'); await o.waitForSelector('#sheet .law');
  assert.deepEqual(errs, []); console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
