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
const i66 = tp.eras.findIndex(e => e.year === '1966');
assert.deepEqual(tp.eras.map(e => e.year), ['1697', '1884', '1900', '1905', '1966', '1977', '2017'], '臺北城六時代併在臺北盆地同一場景');
assert.equal(epochMix(tp, 0).modern, 0); assert.equal(epochMix(tp, 1).modern, 0);
assert(['qing', 'today'].every(id => tp.eras.some(e => e.id === id)), '舊網址的 era=qing／today 仍有效');
assert(tp.eras[1].layers.some(L => L.url === 'models/tpe-gate-beimen.glb'), '1884 府城全景放五城門模型');
// 跨引擎：1900 之後換到街景（城門近景），兩邊年代 id、順序一致
const tw = JSON.parse(readFileSync(new URL('../public/data/eras/taipei-walls.json', import.meta.url)));
assert.deepEqual(tw.eras.map(e => e.id), tp.eras.map(e => e.id), '臺北盆地與城門近景年代一致');
tp.eras.forEach((e, i) => assert.equal(!!e.goto, !tw.eras[i].goto, `${e.id}：恰好一邊是本體、另一邊 goto`));
assert(tp.eras.filter(e => e.goto).every(e => e.goto === `./?place=beimen&year=${e.id}`));
// 清空區：某年代收起 OSM 的建物，半途應為一半（內嵌小範例）
const cl = { at: [120.68, 24.13], size: [40, 20] };
const fx = { eras: [{ id: 'a' }, { id: 'b', clear: [cl] }] };
assert.deepEqual(epochMix(fx, 1).clear, [1]); assert.deepEqual(epochMix(fx, 0.5).clear, [0.5]); assert.deepEqual(epochMix(fx, 0).clear, [0]);
console.log('epochs：資料格式與內插檢查通過');
