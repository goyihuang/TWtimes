/* 今昔街影：離線快取（Service Worker）。說明 docs/offline.md。
 * 改寫自 tiny-maps 的 site/sw.js 的做法（MIT，© marselnenaj），程式為本站重寫，出處另記在 docs/offline.md。
 *
 * 只處理本站（同網域）的 GET。外部圖磚、YouTube、Overpass 都不經手：
 *   全臺立體地景的圖磚由 src/world/tile-worker.js 自己存（twtimes-tiles-v1），OSM 街區由 src/streetscape/osm.js 存（twtimes-osm-v1）。
 *
 * 四種策略：
 *   page    頁面（HTML）：先上網（3.5 秒沒回應就用存檔），離線時用存檔，沒存過就給 offline.html
 *   asset   打包後帶雜湊的檔（assets/*-雜湊.js|css）：內容永遠不變，有存檔直接用
 *   fresh   沒帶雜湊的程式與資料（*.js、data/*.json）：先上網、離線用存檔（避免新版頁面配到舊版程式）
 *   static  圖片、模型、貼圖、字型、預先下載的 OSM 街區：先給存檔、背景再更新（stale-while-revalidate）
 * 不碰：/api/（支持者通行證）、影片與分段下載（Range）、非 GET。
 */
const V = 'v1';
const PREFIX = 'tw-sw-';
const CACHES = { page: `${PREFIX}page-${V}`, asset: `${PREFIX}asset-${V}`, fresh: `${PREFIX}fresh-${V}`, static: `${PREFIX}static-${V}` };
// 每種最多存幾筆（超過就刪最早存的）。static 含模型與 101 處街區檔，約 100–200 MB 上限。
const LIMIT = { page: 60, asset: 400, fresh: 300, static: 900 };
const MAX_BYTES = 40e6;                // 單檔超過 40 MB 不存
const PAGE_TIMEOUT = 3500;
const PRECACHE = ['offline.html', 'favicon.svg', 'icon-192.png', 'site.webmanifest'];

const STATIC_EXT = /\.(png|jpe?g|webp|avif|gif|svg|ico|glb|gltf|bin|ktx2|hdr|woff2?|ttf|otf|mp3|ogg|wav|webmanifest)$/i;

/** 依網址決定策略；null = 不經手。純函式，tests/offline.test.mjs 直接測。 */
function route(url, { method = 'GET', mode = '', range = false, origin = '', scope = '' } = {}) {
  if (method !== 'GET' || range) return null;
  const u = new URL(url);
  if (origin && u.origin !== origin) return null;
  const path = scope && u.href.startsWith(scope) ? '/' + u.href.slice(scope.length).replace(/[?#].*$/, '') : u.pathname;
  if (/^\/(api|functions)\//.test(path) || /\/cdn-cgi\//.test(path)) return null;
  if (/\.(mp4|webm|mov|m4v)$/i.test(path)) return null;
  if (u.searchParams.has('nosw')) return null;
  if (mode === 'navigate' || /\.html$/i.test(path) || path.endsWith('/')) return 'page';
  if (/^\/assets\/.+-[\w-]{6,}\.(js|css|mjs)$/.test(path)) return 'asset';
  if (/^\/data\/osm\//.test(path)) return 'static';
  if (STATIC_EXT.test(path)) return 'static';
  if (/\.(js|mjs|css|json|geojson|txt|md)$/i.test(path)) return 'fresh';
  return null;
}
/** 頁面存檔的鍵：去掉 ?參數 與 #，同一頁不同景點共用一份（index.html?place=osm&id=… 都存成 index.html） */
function pageKey(url) { const u = new URL(url); u.search = ''; u.hash = ''; return u.href; }

self.TW_SW = { route, pageKey, CACHES, LIMIT, V };

const okToStore = (r) => r && r.ok && r.status === 200 && (r.type === 'basic' || r.type === 'default') && !(Number(r.headers.get('content-length')) > MAX_BYTES);

async function trim(name) {
  const c = await caches.open(name), keys = await c.keys(), kind = Object.keys(CACHES).find(k => CACHES[k] === name);
  const over = keys.length - (LIMIT[kind] || 300);
  for (let i = 0; i < over; i++) await c.delete(keys[i]);
}
async function put(name, key, res) {
  if (!okToStore(res)) return;
  try { const c = await caches.open(name); await c.put(key, res); if (Math.random() < 0.1) await trim(name); } catch { /* 空間不足就算了 */ }
}
const withTimeout = (p, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('timeout')), ms); p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); no(e); }); });

async function page(event) {
  const req = event.request, key = pageKey(req.url);
  const net = fetch(req).then(res => { if (okToStore(res) && !res.redirected) event.waitUntil(put(CACHES.page, key, res.clone())); return res; });
  try { return await withTimeout(net, PAGE_TIMEOUT); }
  catch {
    const hit = await caches.match(key, { cacheName: CACHES.page, ignoreVary: true });
    if (hit) { event.waitUntil(net.catch(() => { })); return hit; }
    try { return await net; }   // 慢但還在下載：繼續等
    catch { return (await caches.match(new URL('offline.html', self.registration.scope).href, { ignoreVary: true })) || new Response('離線中，這一頁還沒存過。', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } }); }
  }
}
async function asset(event) {
  const req = event.request, hit = await caches.match(req, { cacheName: CACHES.asset, ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req); event.waitUntil(put(CACHES.asset, req, res.clone())); return res;
}
async function fresh(event) {
  const req = event.request;
  try { const res = await fetch(req); event.waitUntil(put(CACHES.fresh, req, res.clone())); return res; }
  catch (e) { const hit = await caches.match(req, { cacheName: CACHES.fresh, ignoreVary: true }); if (hit) return hit; throw e; }
}
async function stale(event) {
  const req = event.request, hit = await caches.match(req, { cacheName: CACHES.static, ignoreVary: true });
  const net = fetch(req).then(res => { event.waitUntil(put(CACHES.static, req, res.clone())); return res; });
  if (hit) { event.waitUntil(net.catch(() => { })); return hit; }
  return net;
}
const HANDLERS = { page, asset, fresh, static: stale };

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHES.static).then(c => c.addAll(PRECACHE.map(p => new URL(p, self.registration.scope).href))).catch(() => { }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  // 只清本檔建立的舊版快取（tw-sw-*）；twtimes-tiles-v1、twtimes-osm-v1 是各引擎自己的，不動
  const keep = new Set(Object.values(CACHES));
  event.waitUntil(caches.keys().then(names => Promise.all(names.filter(n => n.startsWith(PREFIX) && !keep.has(n)).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const kind = route(req.url, { method: req.method, mode: req.mode, range: req.headers.has('range'), origin: self.location.origin, scope: self.registration.scope });
  if (kind) event.respondWith(HANDLERS[kind](event));
});
self.addEventListener('message', (event) => {
  const d = event.data || {};
  // 「清除離線存檔」：刪掉本檔的快取（引擎自己的圖磚、街區快取另由頁面清）
  if (d.type === 'tw-clear') event.waitUntil(caches.keys().then(n => Promise.all(n.filter(x => x.startsWith(PREFIX)).map(x => caches.delete(x)))).then(() => event.source?.postMessage({ type: 'tw-cleared' })));
  // 「把這一處存起來離線看」：頁面把它用到的網址送過來，存進對應的快取
  if (d.type === 'tw-save' && Array.isArray(d.urls)) event.waitUntil(Promise.all(d.urls.slice(0, 400).map(async (u) => {
    const kind = route(u, { origin: self.location.origin, scope: self.registration.scope }); if (!kind) return;
    try { const res = await fetch(u); await put(CACHES[kind], kind === 'page' ? pageKey(u) : u, res); } catch { }
  })).then(() => event.source?.postMessage({ type: 'tw-saved', n: d.urls.length })));
});
