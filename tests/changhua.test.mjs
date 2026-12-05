// 彰化站・扇形車庫五年代場景（src/changhua、src/sites/changhua-*）：年代資料、鏡位、積木模型、共用引擎設定
import fs from 'node:fs';
import * as T from 'three';
import { ERAS, SHOTS } from '../src/changhua/eras.js';
import { buildStation } from '../src/sites/changhua-station.js';
import { buildRoundhouse, BAY_MOUTHS, inRoundhouse, bayAngle } from '../src/sites/changhua-roundhouse.js';
import { stationToWorld, worldToStation, STATION_AT, ROUNDHOUSE_PIVOT, worldPose, ORIGIN } from '../src/sites/changhua-station-geo.js';
import { siteById } from '../src/sites/index.js';
import { projector } from '../src/streetscape/osm.js';
const assert = (c, m) => { if (!c) { console.error('✗ ' + m); process.exit(1); } };

// 1. 年代：由早到晚、有依據；1905 沒有扇形車庫（1922 才啟用）
assert(ERAS.map(e => e.id).join() === '1905,1935,1959,2019,2026', '五個年代');
for (const e of ERAS) {
  assert(e.name && e.story.length > 40 && e.evidence.length >= 3 && e.evidence.every(([, g]) => 'ABC'.includes(g)), `${e.id} 有故事與依據（A/B/C）`);
  assert(e.grade && ['1905', '1918', '1959'].includes(e.station), `${e.id} 站房世代與調色`);
}
assert(!ERAS[0].roundhouse && ERAS.slice(1).every(e => e.roundhouse), '扇形車庫 1922 才有：1905 沒有，之後都有');
assert(ERAS.every(e => (e.locos || []).every(([i]) => i >= 0 && i < 12)), '庫內機車停在 1–12 股');

// 2. 鏡位：id 不重複，含扇形車庫與正上方配置圖
assert(new Set(SHOTS.map(s => s.id)).size === SHOTS.length && ['front', 'roundhouse', 'turntable', 'plan'].every(id => SHOTS.some(s => s.id === id)), '鏡位齊全');
assert(SHOTS.every(s => s.pos.length === 3 && s.target.length === 3 && s.mm >= 14), '鏡位格式');

// 3. 座標：站房本地 ↔ 世界互逆；街景擺放位置與年代場景一致
{
  const [x, z] = stationToWorld(12, -7), [u, v] = worldToStation(x, z);
  assert(Math.abs(u - 12) < 1e-9 && Math.abs(v + 7) < 1e-9, '站房本地座標互逆');
  const lat0 = 24.0833, lng0 = 120.5385, pose = worldPose(projector(lat0, lng0));
  assert(Math.hypot(pose.x - STATION_AT[0], pose.z - STATION_AT[1]) < 0.05, `街景原點與場景一致（${pose.x.toFixed(2)}, ${pose.z.toFixed(2)}）`);
  assert(Math.abs(ORIGIN.lat - 24.0816) < 0.001 && Math.abs(ORIGIN.lon - 120.5384) < 0.001, '站房經緯度');
}

// 4. 積木模型：每代都蓋得出來、尺寸對得上 OSM 外框、面數在預算內
for (const e of ERAS) {
  const g = buildStation(e, {}), b = new T.Box3().setFromObject(g); let tris = 0, meshes = 0;
  g.traverse(o => { if (o.isMesh) { meshes++; tris += o.geometry.attributes.position.count / 3; } });
  const len = b.max.x - b.min.x;
  assert(len > (e.station === '1905' ? 36 : 60) && len < 76 && b.max.y > 7 && b.max.y < 25, `${e.id} 站房尺寸 ${len.toFixed(1)} × 高 ${b.max.y.toFixed(1)} m`);
  assert(meshes < 40 && tris < 30000, `${e.id} 站房 ${meshes} 個網格、${tris | 0} 面`);
}
{
  const rh = buildRoundhouse(ERAS[1], {}); let tris = 0; rh.group.traverse(o => { if (o.isMesh) tris += o.geometry.attributes.position.count / 3; });
  assert(BAY_MOUTHS.length === 12, '十二股');
  assert(rh.movers.length === 1 && tris < 60000, `扇形車庫＋轉車臺 ${tris | 0} 面，轉車臺會轉`);
  assert(rh.group.children.filter(c => /機車/.test(c.name)).length === ERAS[1].locos.length, '庫內機車數量');
  for (let i = 1; i < 12; i++) assert(bayAngle(i) > bayAngle(i - 1), '股道由西往東排列');
  const [mx, mz] = BAY_MOUTHS[6], [px, pz] = ROUNDHOUSE_PIVOT, out = [px + (mx - px) * 1.4, pz + (mz - pz) * 1.4];
  assert(inRoundhouse(...out) && !inRoundhouse(px, pz), '車庫範圍判斷（庫內是、轉車臺不是）');
  assert(buildRoundhouse(ERAS[0], {}).group.children.length === 0, '1905 不蓋車庫');
}

// 5. 共用資產登記與入口
assert(siteById('changhua-station')?.scene === 'changhua' && siteById('changhua-roundhouse')?.scene === 'changhua', '彰化站房、扇形車庫登記為共用資產');
const html = fs.readFileSync('index.html', 'utf8'), app = fs.readFileSync('public/app.js', 'utf8');
assert(/place==='changhua'\|\|place==='roundhouse'\?import\('\.\/src\/changhua\/platform\.js'\)/.test(html), '首頁 ?place=changhua／roundhouse 進新場景');
assert(/places\[i\]\.city==='changhua'/.test(app), '舊引擎切到彰化時整頁換到新場景（一地點一入口）');
const cmp = JSON.parse(fs.readFileSync('public/data/compare.json', 'utf8')).scenes.filter(s => s.id.startsWith('changhua'));
assert(cmp.length === 2 && cmp.every(s => s.place === 'changhua' && s.text === 'changhua'), '今昔對照兩筆都指向新場景');
console.log(`changhua：${ERAS.length} 年代、${SHOTS.length} 鏡位、站房與扇形車庫模型檢查通過`);
