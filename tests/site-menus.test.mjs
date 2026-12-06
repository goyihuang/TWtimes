// 第二期整頓：主選單下拉（NAV_SUB）連到的頁面都存在、與首頁四扇門涵蓋相同頁面；3D 頁的開發工具預設藏起來
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { NAV_ITEMS, NAV_SUB } from '../src/shared/site-nav.js';
import { DOORS } from '../src/home/home-data.js';

for (const [k] of NAV_ITEMS) assert.ok(NAV_SUB[k]?.length, '主選單 ' + k + ' 沒有下拉');
const page = h => h.replace(/^\.\//, '').replace(/[?#].*$/, '') || 'index.html';
const subs = Object.values(NAV_SUB).flat();
for (const [h, t, d] of subs) {
  assert.ok(t && d, '下拉每一項要有名稱與一句說明');
  if (h === '#places') continue;
  assert.ok(existsSync(page(h)), '下拉連到不存在的頁面 ' + h);
}
// 首頁四扇門裡的每一頁，主選單（主項目或下拉）也要到得了
const navPages = new Set([...NAV_ITEMS.map(x => page(x[2])), ...subs.map(x => page(x[0]))]);
for (const d of DOORS) for (const [h] of d.links) if (!h.startsWith('#')) assert.ok(navPages.has(page(h)), '主選單到不了 ' + h);
const html = readFileSync('index.html', 'utf8');
assert.match(html, /id="exportAtlas" hidden/, '匯出 Atlas 鏡位預設隱藏');
assert.match(readFileSync('src/shared/scene-switcher.js', 'utf8'), /get\('places'\) === '1'/, '?places=1 要打開去哪走走');
console.log('site-menus ok');
