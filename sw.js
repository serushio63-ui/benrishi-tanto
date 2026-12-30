/* tools/build.mjs が作る。手で直さない */
const V = 'benrishi-d93cab26c283';
const FILES = [
 "./",
 "index.html",
 "manifest.webmanifest",
 "icon.svg",
 "icon-180.png",
 "icon-512.png",
 "css/style.css",
 "js/app.js",
 "js/config.js",
 "js/data.js",
 "js/hl.js",
 "js/laws.js",
 "js/limbs.js",
 "js/link.js",
 "js/links.js",
 "js/notes.js",
 "js/past.js",
 "js/plan.js",
 "js/quiz.js",
 "js/srs.js",
 "js/store.js",
 "js/ui.js",
 "js/words.js",
 "data/cards.json",
 "data/laws.json",
 "data/laws/attorney.json",
 "data/laws/copyright.json",
 "data/laws/design.json",
 "data/laws/patent-order.json",
 "data/laws/patent-rule.json",
 "data/laws/patent.json",
 "data/laws/pct.json",
 "data/laws/trademark.json",
 "data/laws/ucpa.json",
 "data/laws/utility.json"
];
/* 新しい版は、全部そろってから入れ替わる（js は開いた時に全部読み終わっているので、新旧は混ざらない）。読み直しは js/app.js */
addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('benrishi-') && x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', e => { if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))); });
