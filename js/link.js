/* 「今日の記録」へ、その日に解いた時間・問題数・正解数を送る。利用者のGoogleに置いた受け渡し役（今日の記録の js/gcal.js のスクリプト）に預けるだけ。
   つなぎ先と合言葉は学習記録とは別に置き、書き出しに入れない。つないだ日より前の分は送らない */
import { S, today } from './store.js';
const KEY = 'benrishi-link', DAYS = 14, WAIT = 25000;
const blank = () => ({ url: '', key: '', since: '', at: 0, error: '', sent: {} });
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
export const L = { ...blank(), ...read() };
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(L)); } catch {} };
export const linked = () => !!L.key;
export const split = t => { const m = String(t).trim().match(/^(https:\/\/script\.google\.com\/[\w./-]+\/exec)#(in-[0-9a-f]{36})$/); return m && { url: m[1], key: m[2] }; };
/* 1日分。t は解いていた時間帯 [始め, 終わり, 実際に解いていた長さ] */
export const pack = (k, d) => ({ day: k, ms: Math.round(d.ms || 0), n: d.n || 0, ok: d.ok || 0, t: (d.t || []).slice(-100) });
export const waiting = () => Object.keys(S.d).filter(k => k >= L.since && S.d[k].ms > 0).sort().slice(-DAYS).map(k => pack(k, S.d[k])).filter(x => JSON.stringify(x) !== L.sent[x.day]);
async function post(days, to = L) {
  let t; try { t = await (await fetch(to.url, { method: 'POST', body: JSON.stringify({ do: 'put', key: to.key, from: 'study', days }), keepalive: true, signal: AbortSignal.timeout(WAIT) })).text(); } catch { throw Error('Googleにつながりませんでした。電波のある所で、もう一度送ります'); }
  let o; try { o = JSON.parse(t); } catch { throw Error('Googleのスクリプトが前の形です。「今日の記録」の設定からコピーし、貼り替えてデプロイし直してください'); }
  if (!o.ok) throw Error('つなぐ内容が合いません。「今日の記録」の設定でコピーし直して、もう一度つないでください');
}
let busy = null;
export const send = () => busy ??= (async () => {
  if (!linked()) return false;
  const days = waiting(); if (!days.length) return true;
  const key = L.key;
  try {
    await post(days); if (key !== L.key) return false;
    for (const x of days) L.sent[x.day] = JSON.stringify(x);
    for (const k of Object.keys(L.sent).sort().slice(0, -DAYS)) delete L.sent[k];
    L.at = Date.now(); L.error = ''; keep(); return true;
  } catch (e) { L.error = e.message; keep(); return false; }
})().finally(() => { busy = null; });
/* つなぐ。空の1回を送って、合言葉が通るかを先に確かめる */
export async function join(text) {
  const x = split(text); if (!x) throw Error('つなぐ内容がコピーされていません。「今日の記録」の設定で「つなぐ内容をコピー」を押してください');
  await post([], x); Object.assign(L, blank(), x, { since: L.since || today() }); keep(); return send();
}
export function leave() { Object.assign(L, blank()); try { localStorage.removeItem(KEY); } catch {} }
export function init() { document.addEventListener('visibilitychange', () => send()); addEventListener('online', () => send()); send(); }
