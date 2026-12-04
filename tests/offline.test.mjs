// 離線快取（public/sw.js、src/shared/offline.js）：路由策略與頁面端工具
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { sameOriginUrls, formatMB } from '../src/shared/offline.js';

// 在假的 Service Worker 環境裡載入 sw.js，取出 route／pageKey
const listeners = {};
const self = { addEventListener: (t, f) => { listeners[t] = f; }, location: { origin: 'https://twtimes.pages.dev' }, registration: { scope: 'https://twtimes.pages.dev/' } };
vm.runInNewContext(readFileSync('public/sw.js', 'utf8'), { self, URL, Response: class { }, caches: {}, fetch() { }, setTimeout, clearTimeout });
const { route, pageKey, CACHES, LIMIT } = self.TW_SW;
assert.ok(listeners.install && listeners.activate && listeners.fetch && listeners.message, 'sw.js 要掛 install／activate／fetch／message');

const O = { origin: 'https://twtimes.pages.dev', scope: 'https://twtimes.pages.dev/' };
const R = (u, o = {}) => route(u, { ...O, ...o });
assert.equal(R('https://twtimes.pages.dev/?place=osm&id=ximending', { mode: 'navigate' }), 'page');
assert.equal(R('https://twtimes.pages.dev/map', { mode: 'navigate' }), 'page');
assert.equal(R('https://twtimes.pages.dev/chronicle.html'), 'page');
assert.equal(R('https://twtimes.pages.dev/assets/main-BxY12_ab.js'), 'asset', 'vite 帶雜湊的檔永久快取');
assert.equal(R('https://twtimes.pages.dev/assets/site-ui-Ab3dEf9.css'), 'asset');
assert.equal(R('https://twtimes.pages.dev/app.js'), 'fresh', '沒帶雜湊的程式要先上網');
assert.equal(R('https://twtimes.pages.dev/data/places-101.json'), 'fresh');
assert.equal(R('https://twtimes.pages.dev/data/osm/ximending.json'), 'static', '預先下載的 OSM 街區可先用存檔');
assert.equal(R('https://twtimes.pages.dev/models/keelung-1908.glb'), 'static');
assert.equal(R('https://twtimes.pages.dev/thumbs/tainan.jpg'), 'static');
// 不經手
assert.equal(R('https://tiles.openfreemap.org/planet/20251201/14/13700/7000.pbf'), null, '外部圖磚交給 tile-worker 自己的快取');
assert.equal(R('https://overpass-api.de/api/interpreter'), null);
assert.equal(R('https://twtimes.pages.dev/api/supporter/check'), null, '支持者 API 不能快取');
assert.equal(R('https://twtimes.pages.dev/series/ep01/reel.mp4'), null, '影片不存');
assert.equal(R('https://twtimes.pages.dev/data/places-101.json', { method: 'POST' }), null);
assert.equal(R('https://twtimes.pages.dev/models/a.glb', { range: true }), null, '分段下載不經手');
assert.equal(R('https://twtimes.pages.dev/?nosw=1', { mode: 'navigate' }), null);
// GitHub Pages 子路徑
assert.equal(route('https://goyihuang.github.io/twtimes/assets/x-12345678.js', { origin: 'https://goyihuang.github.io', scope: 'https://goyihuang.github.io/twtimes/' }), 'asset');
// 同一頁不同景點共用一份存檔
assert.equal(pageKey('https://twtimes.pages.dev/?place=osm&id=a#x'), 'https://twtimes.pages.dev/');
// 快取名稱都以 tw-sw- 開頭（啟用時只清自己的，不動引擎的 twtimes-tiles-v1／twtimes-osm-v1）
for (const n of Object.values(CACHES)) assert.ok(n.startsWith('tw-sw-'));
assert.ok(LIMIT.static >= 500 && LIMIT.page >= 30);
const sw = readFileSync('public/sw.js', 'utf8');
assert.ok(sw.includes("n.startsWith(PREFIX)") && !/caches\.delete\(['"]twtimes-/.test(sw), '不可清掉引擎自己的快取');
assert.ok(sw.includes('MIT') && sw.includes('tiny-maps'), '註明借鏡來源與授權');

// 頁面端
assert.deepEqual(sameOriginUrls([
  'https://twtimes.pages.dev/?place=osm#cam', { name: 'https://twtimes.pages.dev/assets/a-1234abcd.js' }, { name: 'https://tiles.openfreemap.org/x.pbf' },
  { name: 'https://twtimes.pages.dev/api/supporter' }, { name: 'https://twtimes.pages.dev/assets/a-1234abcd.js' }, { name: 'https://twtimes.pages.dev/v.mp4' },
], 'https://twtimes.pages.dev'), ['https://twtimes.pages.dev/?place=osm', 'https://twtimes.pages.dev/assets/a-1234abcd.js']);
assert.equal(formatMB(2.5e6), '2.5 MB'); assert.equal(formatMB(1.2e9), '1.2 GB');
// 每頁都會註冊（site-ui.js 的 enhanceSite），遊戲頁自己註冊；離線頁存在
assert.ok(readFileSync('src/shared/site-ui.js', 'utf8').includes('registerOffline('));
assert.ok(readFileSync('src/game/main.js', 'utf8').includes('registerOffline('));
assert.ok(readFileSync('public/offline.html', 'utf8').includes('目前離線'));
console.log('offline ok');
