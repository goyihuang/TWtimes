// 全臺地圖（立體為主）：古地圖圖磚對位、立體↔平面視角換算（純函式）
import assert from 'node:assert/strict';
import { histPlan, HISTORY_LAYERS } from '../src/world/history.js';
import { distToZoom, zoomToDist, mapHref } from '../src/world/atlas-overlay.js';

// z14 地形圖磚 → z16 的 4×4 張古地圖圖磚，拼滿 1024²
const p = histPlan(14, 13663, 7116, 16, 1024);
assert.equal(p.length, 16);
assert.deepEqual([p[0].z, p[0].x, p[0].y, p[0].dx, p[0].size], [16, 54652, 28464, 0, 256]);
assert.deepEqual([p.at(-1).x, p.at(-1).y, p.at(-1).dx, p.at(-1).dy], [54655, 28467, 768, 768]);
// 古地圖最細只到 z12（1934 臺灣全圖）：z14 圖磚取 z12 祖先的 1/4 角落放大
const q = histPlan(14, 13663, 7116, 12, 1024);
assert.equal(q.length, 1);
assert.deepEqual([q[0].z, q[0].x, q[0].y, q[0].sw], [12, 3415, 1779, 64]);
assert.deepEqual([q[0].sx, q[0].sy], [(13663 - 3415 * 4) * 64, (7116 - 1779 * 4) * 64]);
// 低層級只多抓一層（4 張）
assert.equal(histPlan(9, 427, 222, 16, 256).length, 4);
assert.ok(HISTORY_LAYERS.length >= 9 && HISTORY_LAYERS.every(l => l.url.includes('{z}') && l.maxNativeZoom));
// 視角換算：鳥瞰街區 950 m ≈ z14，來回一致
assert.equal(distToZoom(950), 14);
assert.equal(distToZoom(zoomToDist(11)), 11);
assert.equal(distToZoom(520000), 6);
assert.equal(mapHref({ lat: 25.07731, lng: 121.52579, d: 950 }, 'JM20K_1904', 'yuanshan'), './map.html#sel=yuanshan&v=25.0773%2C121.5258%2C14&hist=JM20K_1904');
console.log('ok 全臺地圖：古地圖對位、立體↔平面換算');
