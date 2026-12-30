/* 学習の記録（localStorage）と、読み込んだ資料（IndexedDB）。どちらも端末の中だけ */
import { EXAM, MINUTES, DAY_START } from './config.js';
const KEY = 'benrishi-v1';
const blank = () => ({ v: 1, c: {}, d: {}, m: {}, a: {}, h: {}, set: { exam: EXAM, examFixed: false, minutes: MINUTES, size: 1 } });
export let S = blank();
export function load() {
  const t = localStorage.getItem(KEY);
  if (t) try { S = merge(JSON.parse(t)); } catch { localStorage.setItem(KEY + '-broken', t); }   // 読めない記録も捨てない
}
const merge = o => { const b = blank(); return { ...b, ...o, set: { ...b.set, ...o.set } }; };
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch { return false; }
}
export const dump = () => JSON.stringify({ format: 'benrishi-backup', at: new Date().toISOString(), data: S });
export function restore(o) {
  if (o?.format !== 'benrishi-backup' || typeof o.data?.c !== 'object' || typeof o.data?.d !== 'object') throw Error('学習記録のファイルではありません');
  S = merge(o.data); if (!save()) throw Error('端末の空きが足りず、保存できませんでした');
}

/* 日付。通し番号は、夏時間などでずれないようUTCで数える */
export const today = (t = Date.now()) => { const d = new Date(t - DAY_START * 36e5); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const p2 = n => String(n).padStart(2, '0');
export const num = s => Math.round(Date.parse(s + 'T00:00:00Z') / 864e5);
export const str = n => new Date(n * 864e5).toISOString().slice(0, 10);
export const left = () => num(S.set.exam) - num(today());
export const day = (k = today()) => S.d[k] ||= { n: 0, ok: 0, nw: 0, ms: 0, s: {} };

/* 資料 */
const db = () => new Promise((ok, no) => {
  const q = indexedDB.open('benrishi', 1);
  q.onupgradeneeded = () => q.result.createObjectStore('packs', { keyPath: 'id' });
  q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error);
});
const run = async (mode, f) => {
  const d = await db();
  return new Promise((ok, no) => {
    const t = d.transaction('packs', mode), q = f(t.objectStore('packs'));
    t.oncomplete = () => { d.close(); ok(q.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); };
  });
};
export const packs = () => run('readonly', s => s.getAll());
export const putPack = p => run('readwrite', s => s.put(p));
export const dropPack = id => run('readwrite', s => s.delete(id));
