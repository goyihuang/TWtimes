// 今昔片場：場景檔、鏡頭數學、建物庫登記（純函式，不開瀏覽器）
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { emptyDoc, normalize, history, snap, rowAlong } from '../src/studio/doc.js';
import { focalToVFov, vFovToFocal, sampleShot, shotLength, makeMove, MOVES, pathPoints, shotSize, aspectOf } from '../src/studio/shot.js';
import { ASSETS, CATS, ERAS, assetById, paramsOf, filterAssets, registerAsset } from '../src/studio/catalog.js';
import { TEMPLATES } from '../src/studio/templates.js';
const near = (a, b, e = 1e-6) => assert(Math.abs(a - b) < e, `${a} ≠ ${b}`);

// 焦距：50mm 全片幅水平約 39.6°；反函式要對得回去
near(2 * Math.atan(18 / 50) * 180 / Math.PI, 39.5978, 1e-3);
for (const f of [14, 35, 85, 200]) for (const A of [2.39, 16 / 9, 9 / 16]) near(vFovToFocal(focalToVFov(f, A), A), f, 1e-6);
assert(focalToVFov(24, 16 / 9) > focalToVFov(85, 16 / 9), '廣角視角要比較大');

// 鏡頭路徑：經過每個關鍵影格、超出範圍夾住、空的回傳 null
const keys = [{ t: 0, pos: [0, 2, 0], target: [0, 2, -10], focal: 24 }, { t: 4, pos: [10, 2, 0], target: [10, 2, -10], focal: 50 }, { t: 8, pos: [10, 8, 10], target: [0, 2, 0], focal: 35, roll: 6 }];
assert.equal(sampleShot([], 1), null);
assert.deepEqual(sampleShot(keys, 4).pos, [10, 2, 0]);
assert.deepEqual(sampleShot(keys, -1).pos, [0, 2, 0]);
assert.deepEqual(sampleShot(keys, 99).target, [0, 2, 0]);
near(sampleShot(keys, 2, 'linear').focal, 37);
near(sampleShot(keys, 2, 'smooth').focal, 37);
assert(sampleShot(keys, 1, 'smooth').focal < sampleShot(keys, 1, 'linear').focal, '緩進：前段比等速慢');
assert.equal(shotLength(keys), 8);
assert.equal(pathPoints(keys, 10).length, 11);
for (const m of Object.keys(MOVES)) { const k = makeMove(m, { pos: [0, 1.7, 20], target: [0, 3, 0], focal: 35 }, { seconds: 6, dist: 10 }); assert(k.length >= 2, m); assert.equal(shotLength(k), 6, m); }
const dolly = makeMove('dolly', { pos: [0, 1.7, 20], target: [0, 1.7, 0] }, { dist: 10 });
assert.deepEqual(dolly[1].pos.map(v => Math.round(v)), [0, 2, 10], '推軌往注視點前進');
assert.equal(shotSize(3, 35, aspectOf('16:9')), '中景'); assert.equal(shotSize(8, 35, aspectOf('16:9')), '全景');

// 場景檔：補欄位、丟掉未知圖項、限制範圍
const { doc, dropped } = normalize({ title: 'x', env: { hour: 99, weather: 'snow' }, items: [{ asset: 'road', at: [1, 2], scale: 999 }, { asset: 'ufo' }], shot: { keys: [{ t: 1, pos: [0, 0, 0], target: [1, 1, 1] }, { bad: 1 }] } }, id => !!assetById[id]);
assert.equal(doc.env.hour, 24); assert.equal(doc.env.weather, 'clear'); assert.equal(doc.items.length, 1); assert.deepEqual(dropped, ['ufo']); assert.equal(doc.items[0].scale, 20); assert.equal(doc.shot.keys.length, 1);
assert.equal(normalize(null).doc.items.length, 0);
const h = history(); const d0 = emptyDoc('a'); h.push(d0); const d1 = { ...d0, title: 'b' }; h.push(d1);
assert.equal(h.undo().title, 'a'); assert.equal(h.redo().title, 'b'); assert.equal(snap(1.26, 0.5), 1.5);
const row = rowAlong('shophouse', [0, 0], [30, 0], { gap: 6 }); assert.equal(row.length, 5); near(row[0].yaw, 180);

// 建物庫：每筆都有類別、年代、建法；GLB 檔要存在；參數預設值在範圍內
const ids = new Set();
for (const a of ASSETS) {
  assert(!ids.has(a.id), '重複 id ' + a.id); ids.add(a.id);
  assert(CATS[a.cat], a.id + ' 類別'); assert(a.era.length && a.era.every(e => ERAS[e]), a.id + ' 年代');
  assert(a.build || a.glb, a.id + ' 沒有建法');
  if (a.glb) assert(existsSync(new URL('../public/' + a.glb, import.meta.url)), a.glb + ' 不存在');
  const p = paramsOf(a, {});
  for (const [k, d] of Object.entries(a.params || {})) { assert.equal(p[k], d.def, `${a.id}.${k} 預設`); if (d.type === 'range') assert(d.def >= d.min && d.def <= d.max, `${a.id}.${k} 範圍`); if (d.type === 'select') assert(d.options.some(o => o[0] === d.def), `${a.id}.${k} 選項`); }
}
assert.equal(paramsOf(assetById.shophouse, { floors: 99, finish: 'gold' }).floors, 12);
assert.equal(paramsOf(assetById.shophouse, { finish: 'gold' }).finish, 'brick');
assert(filterAssets(ASSETS, { cat: 'gate' }).every(a => a.cat === 'gate'));
assert(filterAssets(ASSETS, { era: 'qing' }).some(a => a.id === 'gate-beimen'));
assert(filterAssets(ASSETS, { q: '北門' }).length >= 1);
registerAsset({ id: 'test-x', name: '測試', cat: 'prop', era: ['any'], params: {}, build: () => null }); assert(assetById['test-x']);
assert.throws(() => registerAsset({ id: 'bad' }));

// 範本：每個都能產生合法場景，物件都在建物庫裡
for (const [k, t] of Object.entries(TEMPLATES)) { const { doc: d, dropped: x } = normalize(t.make(), id => !!assetById[id]); assert.equal(x.length, 0, k); assert(d.items.length, k); }
console.log(`studio：鏡頭數學、場景檔、建物庫 ${ASSETS.length} 筆、範本 ${Object.keys(TEMPLATES).length} 個檢查通過`);
