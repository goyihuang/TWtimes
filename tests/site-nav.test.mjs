// 全站頁首主選單：每一頁同一組選單、連結帶上景點（src/shared/site-nav.js、tools/site/nav-html.mjs）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NAV_ITEMS, navHrefs, footerLinks, FOOTER_SKIP } from '../src/shared/site-nav.js';
import { navHTML, brandHTML } from '../tools/site/nav-html.mjs';

const pages = { 'index.html': {}, 'map.html': { world: 'to3d' }, 'chronicle.html': {}, 'compare.html': {}, 'studio.html': {}, 'buildings.html': {}, 'about.html': {}, 'videos.html': {}, 'story.html': {}, 'learn.html': {}, 'terms.html': {}, 'wardrobe.html': {}, 'zukan.html': {}, 'buildlog.html': {} };
for (const [file, ids] of Object.entries(pages)) {
  const html = readFileSync(file, 'utf8');
  assert.ok(html.includes(`<!-- site-nav -->${brandHTML}${navHTML(ids)}<!-- /site-nav -->`), `${file} 的頁首選單和產生器不一致：請執行 node tools/site/nav-html.mjs`);
  assert.ok(html.includes('src/shared/site-nav.css'), `${file} 沒載入 site-nav.css`);
  assert.equal((html.match(/class="site-nav"/g) || []).length, 1, `${file} 只能有一組主選單`);
}
assert.deepEqual(NAV_ITEMS.map(x => x[0]), ['scene', 'world', 'zukan', 'chronicle', 'studio', 'videos']);

// 連結帶上景點
assert.deepEqual(navHrefs(), { scene: './', world: './?place=tw', zukan: './zukan.html', chronicle: './chronicle.html', studio: './studio.html', videos: './videos.html' });
const h = navHrefs({ sceneId: 'tainan-station', last3d: '?place=tainan&year=1936&shot=2' });
assert.equal(h.scene, './?place=tainan&year=1936&shot=2');
assert.equal(h.world, './?place=tw&id=tainan-station');
assert.equal(h.videos, './videos.html?place=tainan-station');
// 全臺立體不算「上次的 3D 街景」；奇怪的字串不採用
assert.equal(navHrefs({ last3d: '?place=tw&id=x' }).scene, './');
assert.equal(navHrefs({ last3d: 'javascript:alert(1)' }).scene, './');
// 手機底部分頁列：六項等寬、預留安全區；頁尾連結都是站內存在的頁面
const css = readFileSync('src/shared/site-nav.css', 'utf8');
assert.match(css, /grid-template-columns:repeat\(6,1fr\)/, '手機主選單應為六欄底部分頁列');
assert.match(css, /--site-tabbar/, '要提供 --site-tabbar 給各頁避開底部');
assert.equal(NAV_ITEMS.length, 6, '底部分頁列寫死六欄，主選單項目數變了要一起改');
for (const [href] of footerLinks()) { const f = href.replace(/^\.\//, '').replace(/\?.*$/, '') || 'index.html'; assert.ok(readFileSync(f, 'utf8').length > 0, '頁尾連到不存在的頁面 ' + href); }
assert.deepEqual(FOOTER_SKIP, ['scene', 'world', 'studio']);
// 地圖頁的瀏覽方式不可再叫「圖鑑」（和主選單的圖鑑撞名）
assert.ok(!/data-mode-tab="atlas"[^>]*><b>圖鑑/.test(readFileSync('map.html', 'utf8')), '地圖頁分頁不可叫圖鑑');
console.log('site-nav ok');
