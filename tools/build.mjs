/* sw.js のファイル一覧と版を作り直す。ファイルを変えたら、公開の前に必ず動かす */
import { readFileSync, readdirSync, writeFileSync } from 'fs'; import { createHash } from 'crypto'; import { fileURLToPath } from 'url';
const root = fileURLToPath(new URL('../', import.meta.url)).replaceAll('\\', '/');      // Windowsでも動くように
export function made() {
  const ls = d => readdirSync(root + d, { withFileTypes: true }).flatMap(f => f.isDirectory() ? ls(d + f.name + '/') : [d + f.name]).sort();
  const files = ['index.html', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-512.png', ...ls('css/'), ...ls('js/'), ...ls('data/')];
  const h = createHash('sha1'); for (const f of files) h.update(f).update(readFileSync(root + f));
  return `/* tools/build.mjs が作る。手で直さない */
const V = 'benrishi-${h.digest('hex').slice(0, 12)}';
const FILES = ${JSON.stringify(['./', ...files], null, 1)};
/* 新しい版は、全部そろってから入れ替わる（js は開いた時に全部読み終わっているので、新旧は混ざらない）。読み直しは js/app.js */
addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('benrishi-') && x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', e => { if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))); });
`;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { writeFileSync(root + 'sw.js', made()); console.log('sw.js を作り直しました'); }
