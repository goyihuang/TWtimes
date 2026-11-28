// 時代層資料：每個 public/data/epochs/*.json 的格式、座標範圍與年代內插
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { epochMix } from '../src/world/epochs.js';
const dir = new URL('../public/data/epochs/', import.meta.url);
const TYPES = { water: ['polygon'], wall: ['path'], gates: ['points'], settlement: ['polygon'], label: ['at', 'text'] };
const inTW = ([lng, lat]) => lng > 119 && lng < 122.5 && lat > 21.5 && lat < 26.5;
for (const f of readdirSync(dir).filter(f => f.endsWith('.json'))) {
  const d = JSON.parse(readFileSync(new URL(f, dir)));
  assert.equal(d.id + '.json', f, `${f}：id 與檔名一致`);
  assert(d.eras?.length >= 2, `${f}：至少兩個年代`);
  assert(new Set(d.eras.map(e => e.id)).size === d.eras.length, `${f}：年代 id 不重複`);
  for (const e of d.eras) {
    for (const k of ['id', 'year', 'name', 'story']) assert(e[k], `${f} ${e.id}：缺 ${k}`);
    for (const ev of e.evidence || []) assert(['A', 'B', 'C'].includes(ev[1]), `${f} ${e.id}：可信度只能是 A／B／C`);
    for (const L of e.layers || []) {
      assert(TYPES[L.type], `${f} ${e.id}：未知圖層 ${L.type}`);
      for (const k of TYPES[L.type]) assert(L[k], `${f} ${e.id} ${L.type}：缺 ${k}`);
      const pts = L.polygon || L.path || (L.points || []).map(p => p.at) || []; if (L.at) pts.push(L.at);
      assert(pts.every(inTW), `${f} ${e.id} ${L.type}：座標要是 [經度, 緯度] 且在臺灣範圍`);
      if (L.polygon) assert(L.polygon.length >= 3, `${f} ${e.id}：多邊形至少三點`);
    }
  }
  console.log(`ok ${f}：${d.eras.map(e => e.year + ' ' + e.name).join(' → ')}`);
}
// 內插：臺北盆地 湖（modern 0）→ 府城（0）→ 今（1）
const tp = JSON.parse(readFileSync(new URL('taipei-basin.json', dir)));
assert.equal(epochMix(tp, 0).modern, 0); assert.equal(epochMix(tp, 2).modern, 1);
assert.equal(epochMix(tp, 1.5).modern, 0.5, '府城與今之間一半');
assert(epochMix(tp, 1.5).land > 0 && epochMix(tp, 1.5).land < epochMix(tp, 1).land, '地表改色跟著淡掉');
console.log('epochs：資料格式與內插檢查通過');
