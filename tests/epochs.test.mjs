// 時代層資料：每個 public/data/epochs/*.json 的格式、座標範圍與年代內插
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { epochMix } from '../src/world/epochs.js';
const dir = new URL('../public/data/epochs/', import.meta.url);
const TYPES = { water: ['polygon'], wall: ['path'], gates: ['points'], settlement: ['polygon'], label: ['at', 'text'], model: ['url', 'at'], buildings: ['items'], surface: [], road: ['path'], trees: [], statue: ['at'], scaffold: ['at', 'size'] };
const inTW = ([lng, lat]) => lng > 119 && lng < 122.5 && lat > 21.5 && lat < 26.5;
for (const f of readdirSync(dir).filter(f => f.endsWith('.json'))) {
  const d = JSON.parse(readFileSync(new URL(f, dir)));
  assert.equal(d.id + '.json', f, `${f}：id 與檔名一致`);
  assert(d.eras?.length >= 2, `${f}：至少兩個年代`);
  assert(new Set(d.eras.map(e => e.id)).size === d.eras.length, `${f}：年代 id 不重複`);
  for (const e of d.eras) {
    for (const k of ['id', 'year', 'name', 'story']) assert(e[k], `${f} ${e.id}：缺 ${k}`);
    for (const ev of e.evidence || []) assert(['A', 'B', 'C'].includes(ev[1]), `${f} ${e.id}：可信度只能是 A／B／C`);
    for (const c of e.clear || []) assert(inTW(c.at) && c.size?.length === 2, `${f} ${e.id}：清空區要有 at 與 size`);
    for (const L of [...(e.layers || []), ...(d.shared || [])]) {
      assert(TYPES[L.type], `${f} ${e.id}：未知圖層 ${L.type}`);
      for (const k of TYPES[L.type]) assert(L[k], `${f} ${e.id} ${L.type}：缺 ${k}`);
      if (L.type === 'surface') assert(L.polygon || L.ellipse || L.hexes, `${f} ${e.id} surface：要有 polygon、ellipse 或 hexes`);
      if (L.type === 'model') assert(existsSync(new URL('../public/' + L.url, import.meta.url)), `${f}：找不到模型 ${L.url}`);
      const pts = [...(L.polygon || L.path || L.line || []), ...(L.points || []).map(p => Array.isArray(p) ? p : p.at), ...(L.items || []).map(it => it.at)];
      for (const o of [L.at, L.ellipse?.at, L.hexes?.at]) if (o) pts.push(o);
      assert(pts.every(inTW), `${f} ${e.id} ${L.type}：座標要是 [經度, 緯度] 且在臺灣範圍`);
      if (L.polygon) assert(L.polygon.length >= 3, `${f} ${e.id}：多邊形至少三點`);
    }
  }
  console.log(`ok ${f}：${d.eras.map(e => e.year + ' ' + e.name).join(' → ')}`);
}
// 內插：臺北盆地 湖（modern 0）→ 府城六時代 → 今（1）
const tp = JSON.parse(readFileSync(new URL('taipei-basin.json', dir)));
const last = tp.eras.length - 1, i66 = tp.eras.findIndex(e => e.year === '1966');
assert.deepEqual(tp.eras.map(e => e.year), ['1697', '1884', '1900', '1905', '1966', '1977', '2017'], '臺北城六時代併在臺北盆地同一場景');
assert.equal(epochMix(tp, 0).modern, 0); assert.equal(epochMix(tp, last).modern, 1);
assert.equal(epochMix(tp, i66 - 0.5).modern, 0.275, '1905 與 1966 之間');
assert(epochMix(tp, i66 - 0.5).land > epochMix(tp, i66).land && epochMix(tp, i66 - 0.5).land < epochMix(tp, i66 - 1).land, '地表改色跟著淡掉');
assert(['qing', 'today'].every(id => tp.eras.some(e => e.id === id)), '舊網址的 era=qing／today 仍有效');
for (const u of ['tpe-gate-beimen', 'tpe-gate-dongmen-1966']) assert(tp.eras.some(e => e.layers.some(L => L.url === `models/${u}.glb`)), `用到 ${u}`);
// 清空區：臺中車站 1960（無）→ 2015（收起 OSM 的新舊站房）半途應為一半
const tc = JSON.parse(readFileSync(new URL('taichung-station.json', dir)));
const i15 = tc.eras.findIndex(e => e.id === '2015');
assert.deepEqual(epochMix(tc, i15).clear, [1, 1]); assert.deepEqual(epochMix(tc, i15 - 0.5).clear, [0.5, 0.5]); assert.deepEqual(epochMix(tc, 0).clear, [0, 0]);
assert(tc.shared?.some(L => L.url === 'models/station1917.glb'), '臺中車站各代共用 1917 站房模型（鐘塔尖頂版本）');
console.log('epochs：資料格式與內插檢查通過');
