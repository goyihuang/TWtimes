// OSM 地上／地下判斷（src/streetscape/rules.js aboveGround）＋產生後的地圖檢查。
// 起因：臺北車站街景「今」年代，地下車站、捷運站、地下街（只標 layer=-1/-2）被擠出成 20–30 m 的大方塊，蓋住站前廣場與忠孝西路。
// 執行：node tests/osm-rules.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aboveGround } from '../src/streetscape/rules.js';

assert.equal(aboveGround({ building: 'yes' }), true);
assert.equal(aboveGround({ building: 'transportation', layer: '-1', name: '捷運台北車站' }), false);
assert.equal(aboveGround({ building: 'retail', layer: '-2', 'building:levels': '0', name: '台北地下街' }), false);
assert.equal(aboveGround({ building: 'yes', location: 'underground' }), false);
assert.equal(aboveGround({ building: 'no' }), false);
// 誤標 layer=-1 但有樓層數的地上建物（台北凱撒大飯店）仍保留
assert.equal(aboveGround({ building: 'hotel', layer: '-1', 'building:levels': '20' }), true);
assert.equal(aboveGround({ building: 'roof', layer: '2' }), true);

// 產生後的臺北府城地圖：來源裡所有地下建物都不能出現在 public/taipeicity-map.js
const src = JSON.parse(readFileSync(new URL('../public/data/taipei-city.osm.json', import.meta.url)));
const mapText = readFileSync(new URL('../public/taipeicity-map.js', import.meta.url), 'utf8');
const map = JSON.parse(mapText.slice(mapText.indexOf('{'), mapText.lastIndexOf('}') + 1));
const ids = new Set(map.buildings.map(b => b.id));
const under = src.ways.filter(([, t]) => (t.building || t['building:part']) && !aboveGround(t)).map(([id, t]) => [String(id), t.name || '']);
assert.ok(under.length >= 8, '來源應含地下車站與地下街');
for (const [id, name] of under) assert.ok(!ids.has(id), `地下建物 ${id} ${name} 不應擠出成地上量體（重跑 node tools/maps/taipei-city-map.mjs）`);

// 所有 OSM 管線都要用同一個判斷，不各寫一份
for (const f of ['src/streetscape/build.js', 'src/tainan/osm.js', 'tools/maps/taipei-city-map.mjs'])
  assert.match(readFileSync(new URL('../' + f, import.meta.url), 'utf8'), /aboveGround\(/, f + ' 應使用 aboveGround()');
// 背景下載也要保留 location 標籤，否則 location=underground 判斷不到
assert.match(readFileSync(new URL('../scripts/fetch-osm.mjs', import.meta.url), 'utf8'), /'location'/);
console.log('osm-rules: ok（地下建物 ' + under.length + ' 筆已排除）');
