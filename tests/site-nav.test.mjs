// 全站頁首主選單：每一頁同一組選單、連結帶上景點（src/shared/site-nav.js、tools/site/nav-html.mjs）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NAV_ITEMS, navHrefs } from '../src/shared/site-nav.js';
import { navHTML, brandHTML } from '../tools/site/nav-html.mjs';

const pages = { 'index.html': {}, 'map.html': { world: 'to3d' }, 'chronicle.html': {}, 'compare.html': {}, 'studio.html': {}, 'buildings.html': {}, 'about.html': {}, 'videos.html': {}, 'story.html': {}, 'learn.html': {}, 'terms.html': {}, 'wardrobe.html': {} };
for (const [file, ids] of Object.entries(pages)) {
  const html = readFileSync(file, 'utf8');
  assert.ok(html.includes(`<!-- site-nav -->${brandHTML}${navHTML(ids)}<!-- /site-nav -->`), `${file} 的頁首選單和產生器不一致：請執行 node tools/site/nav-html.mjs`);
  assert.ok(html.includes('src/shared/site-nav.css'), `${file} 沒載入 site-nav.css`);
  assert.equal((html.match(/class="site-nav"/g) || []).length, 1, `${file} 只能有一組主選單`);
}
assert.deepEqual(NAV_ITEMS.map(x => x[0]), ['scene', 'world', 'compare', 'chronicle', 'buildings', 'story', 'studio', 'videos']);

// 連結帶上景點
assert.deepEqual(navHrefs(), { scene: './', world: './?place=tw', compare: './compare.html', chronicle: './chronicle.html', buildings: './buildings.html', story: './story.html', studio: './studio.html', videos: './videos.html' });
const h = navHrefs({ sceneId: 'tainan-station', last3d: '?place=tainan&year=1936&shot=2' });
assert.equal(h.scene, './?place=tainan&year=1936&shot=2');
assert.equal(h.world, './?place=tw&id=tainan-station');
assert.equal(h.compare, './compare.html?scene=tainan-station');
assert.equal(h.videos, './videos.html?place=tainan-station');
// 全臺立體不算「上次的 3D 街景」；奇怪的字串不採用
assert.equal(navHrefs({ last3d: '?place=tw&id=x' }).scene, './');
assert.equal(navHrefs({ last3d: 'javascript:alert(1)' }).scene, './');
console.log('site-nav ok');
