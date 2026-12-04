// 建造日誌（buildlog.html、public/data/build-log.json、tools/build-log/capture.mjs）：資料格式、每張照片都在、效能預算
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { validateLog, stepUrl, shotFile, budgetReport, stepDeltas } from '../src/buildlog/log.js';

const log = JSON.parse(readFileSync('public/data/build-log.json', 'utf8'));
const index = JSON.parse(readFileSync('public/build-log/index.json', 'utf8'));
assert.deepEqual(validateLog(log), []);
// 壞資料要抓得到
assert.ok(validateLog({ landmarks: [{ id: 'x', name: 'x', place: 'x', shots: [{ id: 'a', name: 'a', cam: [1, 2] }], steps: [{ id: 's', date: '2026-1-1', ref: 'main', grade: 'D' }] }] }).length >= 4);

// 每一步、每個機位都有照片，且照片登記在 index.json
const places = new Set(JSON.parse(readFileSync('public/data/places-101.json', 'utf8')).places.map(p => p.id));
for (const L of log.landmarks) {
  assert.ok(places.has(L.place), `${L.id} 的 place 不在 101 處清單`);
  for (const st of L.steps) for (const sh of L.shots) {
    const f = shotFile(L, st, sh);
    assert.ok(existsSync('public/' + f), `缺照片 ${f}：執行 node tools/build-log/capture.mjs --landmark=${L.id} --step=${st.id}`);
    assert.equal(index[L.id]?.[`${st.id}/${sh.id}`]?.file, f);
  }
  if (L.building) assert.ok(JSON.parse(readFileSync('public/data/buildings.json', 'utf8')).buildings.some(b => b.id === L.building), `${L.id} 的 building 不在建物檢視器`);
}
// 效能關卡：最新一步每個機位都在預算內（預算同場景品質關卡）
const qa = JSON.parse(readFileSync('public/data/scene-qa.json', 'utf8'));
const budget = { tris: qa.budget?.default?.tris ?? 1500000, calls: qa.budget?.default?.calls ?? 1500 };
for (const r of budgetReport(log, index, budget)) assert.ok(r.ok, `${r.landmark} ${r.step} ${r.shot} 超過效能預算或沒拍：${r.tris} 面、${r.calls} 次`);

// 網址：固定鏡頭、關車流
const L0 = log.landmarks[0], u = new URLSearchParams(stepUrl(L0, L0.shots[0], { debug: true }).split('?')[1]);
assert.equal(u.get('place'), 'osm'); assert.equal(u.get('traffic'), '0'); assert.equal(u.get('cam').split(',').length, 6); assert.equal(u.get('debug'), '1');
assert.equal(stepDeltas(L0, index, L0.shots[0].id).length, L0.steps.length);

// 頁面掛上：建置清單、建物檢視器連過來
assert.ok(readFileSync('vite.config.js', 'utf8').includes("'buildlog.html'"));
assert.ok(readFileSync('buildings.html', 'utf8').includes('./buildlog.html'));
console.log('build-log：OK');
