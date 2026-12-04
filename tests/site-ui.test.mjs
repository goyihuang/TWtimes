// 全站互動層與 3D 舊街景按需載入（src/shared/site-ui.*、index.html loadLegacyCity、public/legacy-landmarks.js）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { collect, render } from '../tools/maps/legacy-landmarks.mjs';
import { prefetchRules } from '../src/shared/site-ui.js';

// 每一頁都載入 site-ui.css（緊接 site-nav.css）
for (const f of ['index.html', 'map.html', 'chronicle.html', 'compare.html', 'studio.html', 'buildings.html', 'about.html', 'videos.html', 'story.html']) {
  const s = readFileSync(f, 'utf8');
  assert.ok(s.includes('src/shared/site-nav.css"><link rel="stylesheet" href="./src/shared/site-ui.css">'), `${f} 沒載入 site-ui.css`);
}

// 地點定位小檔要和五份城市圖資一致（改圖資後要重跑 node tools/maps/legacy-landmarks.mjs）
assert.equal(readFileSync('public/legacy-landmarks.js', 'utf8'), render(collect()), 'public/legacy-landmarks.js 過期：請執行 node tools/maps/legacy-landmarks.mjs');
const list = collect();
assert.equal(list.length, 13, 'app.js 的 13 個地點都要有定位點');
assert.deepEqual(list.map(l => l.code).filter(Boolean).slice(0, 5), ['station', 'miyahara', 'plaza', 'changhua', 'roundhouse']);

// index.html：城市圖資不在開場清單裡，由 loadLegacyCity 依目前城市補上；舊臺北站前圖不再下載
const idx = readFileSync('index.html', 'utf8');
const all = idx.match(/const all=(.*?),light=/)[1];
for (const f of ['changhua-map.js', 'kaohsiung-map.js', 'taipeicity-map.js', 'taipei-map.js', 'dadaocheng-map.js']) assert.ok(!all.includes(f), `開場不應載 ${f}`);
assert.ok(all.includes('legacy-landmarks.js') && all.includes('...CITY_FILES[city]'));
assert.ok(idx.includes('window.loadLegacyCity='));
const app = readFileSync('public/app.js', 'utf8');
assert.ok(app.includes('get map(){return window.CHANGHUA}') && app.includes('window.loadLegacyCity(cityOf(i))'), 'app.js 換城市前要先補載圖資');
assert.ok(app.includes('landmarks=window.LEGACY_LANDMARKS'));

// 預先下載只抓連結（不預先執行 3D 頁），不抓目前這頁
const r = prefetchRules();
assert.ok(r.prefetch && !r.prerender);
assert.match(JSON.stringify(r), /aria-current/);

// 動態一律可被「減少動態效果」關掉
const css = readFileSync('src/shared/site-ui.css', 'utf8');
assert.match(css, /prefers-reduced-motion:reduce/);
assert.match(css, /@view-transition\{navigation:auto\}/);
console.log('site-ui ok');
