// 建物檢視器：建物身分表、與片場建物庫共用模型、縮圖、篩選排序、連結、品質關卡（純函式，不開瀏覽器）
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { assetById } from '../src/studio/catalog.js';
import { LANDMARKS } from '../src/landmarks/registry.js';
import { validate, filterBuildings, sortBuildings, facets, linksFor, sizeText, qualityCheck, passed } from '../src/buildings/library.js';

const data = JSON.parse(readFileSync(new URL('../public/data/buildings.json', import.meta.url)));
const scenes = JSON.parse(readFileSync(new URL('../public/data/scene-registry.json', import.meta.url))).scenes.map(s => s.id);
const thumbs = JSON.parse(readFileSync(new URL('../public/thumbs/buildings/index.json', import.meta.url)));

// 身分表合法，而且每個版本都指到片場建物庫裡真的有的模型（模型只有一份）
assert.deepEqual(validate(data, id => !!assetById[id]), []);
for (const b of data.buildings) {
  if (b.scene) assert(scenes.includes(b.scene), `${b.id}：scene ${b.scene} 不在 scene-registry`);
  assert(existsSync(new URL(`../public/thumbs/buildings/${b.id}.jpg`, import.meta.url)), `${b.id} 沒有縮圖：執行 node tools/buildings/thumbs.mjs`);
  assert(thumbs[b.id]?.size?.length === 3, `${b.id} 縮圖索引沒有尺寸`);
  assert(passed(qualityCheck(b, { size: thumbs[b.id].size, minY: thumbs[b.id].minY, tris: thumbs[b.id].tris, bytes: thumbs[b.id].bytes })), `${b.id} 沒過品質關卡`);
}
// 現代街景的程序化地標、基隆驛都要出現在建物庫與檢視器
for (const L of LANDMARKS) { assert(assetById['lm-' + L.id], '片場缺地標 ' + L.id); assert(data.buildings.some(b => b.versions.some(v => v.asset === 'lm-' + L.id)), '檢視器缺地標 ' + L.id); }
assert(assetById['keelung-1908']?.glb, '片場缺基隆驛');
for (const id of data.featured) assert(data.buildings.some(b => b.id === id), 'featured 有不存在的 ' + id);

// 檢查器會擋下壞資料
const bad = { types: ['車站'], buildings: [{ id: 'X', name: '', city: '臺北市', type: '火車', status: '?', grade: 'D', summary: 's', sources: [], versions: [{ asset: 'nope', year: 1990, street: 'javascript:alert(1)' }, { asset: 'nope', year: 1900 }] }] };
const errs = validate(bad, id => !!assetById[id]);
for (const k of ['id 只能', '缺 name', '類型', '可信度', '狀態', '沒有出處', '建物庫沒有', '依年份', '街景網址']) assert(errs.some(e => e.includes(k)), '沒擋到：' + k);

// 篩選、排序、分面
const all = data.buildings;
assert(filterBuildings(all, { type: '城門' }).every(b => b.type === '城門'));
assert(filterBuildings(all, { era: { from: 1683, to: 1894 } }).some(b => b.id === 'taipei-beimen'));
assert(!filterBuildings(all, { era: { from: 1683, to: 1894 } }).some(b => b.id === 'cks-memorial-hall'));
assert.equal(filterBuildings(all, { q: '1908' })[0].id, 'keelung-station');
assert.equal(sortBuildings(all, 'featured', null, data.featured)[0].id, data.featured[0]);
assert.equal(sortBuildings(all, 'year')[0].versions[0].year, Math.min(...all.flatMap(b => b.versions.map(v => v.year))));
assert.equal(sortBuildings(all, 'height', b => thumbs[b.id]?.size)[0].id, 'cks-memorial-hall');
assert(facets(all).city.find(([c]) => c === '臺北市')[1] >= 5);

// 連結：街景、片場（帶參數）、對照、年代記
const tp = all.find(b => b.id === 'taipei-station'), L = linksFor(tp, 2);
assert.equal(L.street, './?place=taipei&generation=3');
assert.equal(L.studio, './studio.html?asset=taipei-station-3');
assert.equal(L.compare, './compare.html?scene=taipei-station');
assert.equal(L.chronicle, './chronicle.html#sc=taipei-station');
assert.equal(L.self, './buildings.html?id=taipei-station&v=2');
const sh = linksFor(all.find(b => b.id === 'shophouse'), 1);
assert.deepEqual(JSON.parse(new URLSearchParams(sh.studio.split('?')[1]).get('params')).era, 'new');
assert.equal(linksFor(tp, 99).street, './?place=taipei&generation=5', '版本超出範圍要夾住');

// 品質關卡：單位錯、浮在空中、面數過多
assert.equal(sizeText([12.34, 5.67, 3]), '12 × 5.7 × 3 m');
const kb = all.find(b => b.id === 'keelung-station');
assert(!passed(qualityCheck(kb, { size: [4700, 2500, 2400], minY: 0, tris: 100 })), '公分當公尺要擋');
assert(qualityCheck(kb, { size: [47, 25, 24], minY: 3, tris: 100 }).some(c => c.label === '貼地' && c.ok === 'warn'));
assert(!passed(qualityCheck(kb, { size: [47, 25, 24], minY: 0, tris: 900000 })));
assert(!passed(qualityCheck({ ...kb, sources: [] }, null)), '沒有出處不能進街景');
// 建物解剖（anatomy.js）：分層狀態、拆層位移、標籤資料
import('../src/buildings/anatomy.js').then(({ layerState, explodeOffset }) => {
  assert.deepEqual(layerState('shell', 3, 2, false), { visible: false, ghost: false }, '只看 2F 時 3F 要藏起來');
  assert.deepEqual(layerState('shell', 2, 2, false), { visible: true, ghost: true }, '正在看的那層外殼要透明');
  assert.deepEqual(layerState('in', 1, 0, true), { visible: true, ghost: false }, '透視只影響外殼');
  assert.equal(explodeOffset(1, 1), 0); assert.equal(explodeOffset(3, .5, 10), 10);
  for (const b of all.filter(b => b.anatomy)) {
    for (const l of b.anatomy.labels) { assert(l.n && l.title && l.text && l.at?.length === 3 && l.level >= 1, `${b.id} 標籤 ${l.n} 欄位不全`); }
    assert(existsSync(new URL('../public/' + assetById[b.versions[0].asset].glb, import.meta.url)), b.id + ' 解剖模型檔不存在');
  }
});
console.log(`buildings：${all.length} 棟、${all.reduce((n, b) => n + b.versions.length, 0)} 個年代版本，檢查通過`);
