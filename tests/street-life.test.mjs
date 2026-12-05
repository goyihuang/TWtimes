// 街景人車擬真：車頭朝行進方向（不倒退走）、靠右行駛、圓環逆時針；行人分件走路、年代配色（不需要 WebGL）
import fs from 'fs';
import * as T from 'three';
import { tainanLanes, laneAt } from '../src/tainan/lanes.js';
import { createTraffic, vehicleShape } from '../src/streetscape/traffic.js';
import { createCrowd, eraPalette } from '../src/shared/crowd.js';
const assert = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1 } else console.log('ok', m) };
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

// ── 臺南驛前：車頭方向＝行進方向 ──
// 模型車頭 +x，繞 y 轉 a 之後車頭朝 (cos a, −sin a)
for (const era of [{ plaza: 'roundabout', roads: 'asphalt' }, { plaza: 'earth', roads: 'earth' }]) {
  let bad = 0, n = 0;
  for (const ln of tainanLanes(era)) for (let u = 0; u < ln.loop.len; u += 3) {
    const [x, z, a] = laneAt(ln, u), [x2, z2] = laneAt(ln, u + 1);
    const vx = x2 - x, vz = z2 - z, L = Math.hypot(vx, vz); if (L < 0.5 || L > 2) continue;   // 跳過循環接頭（從另一端重新進場）
    n++; if ((Math.cos(a) * vx - Math.sin(a) * vz) / L < 0.9) bad++;
  }
  assert(n > 100 && bad === 0, `臺南（${era.plaza}）車頭都朝行進方向，沒有倒退走（${n} 點檢查）`);
}
const lanes = tainanLanes({ plaza: 'roundabout', roads: 'asphalt' });
const east = lanes.filter(l => laneAt(l, 10)[2] === 0 || Math.abs(laneAt(l, 10)[2]) < 0.01), west = lanes.filter(l => Math.abs(Math.abs(laneAt(l, 10)[2]) - Math.PI) < 0.01);
assert(east.length === 2 && west.length === 2 && Math.min(...east.map(l => laneAt(l, 10)[1])) > Math.max(...west.map(l => laneAt(l, 10)[1])), '北門路靠右：往 +x 的兩線在 +z 側（駕駛右手邊）');
{ const ring = lanes.find(l => l.id === 'ring'); let area = 0; for (let u = 0; u < ring.loop.len; u += 2) { const [x, z] = laneAt(ring, u), [x2, z2] = laneAt(ring, u + 2); area += x * z2 - x2 * z; }
  assert(area < 0, '圓環逆時針繞（俯視、x 右 z 下時面積為負）'); }

// ── 現代街景：車頭方向＝行進方向、方向燈、尾燈 ──
const drives = [{ run: [[-300, 0], [0, 0], [300, 0]], width: 16, major: true, oneway: 0 }, { run: [[0, -300], [0, 0], [0, 300]], width: 12, major: true, oneway: 0 }];
const tr = createTraffic(drives, { seed: 5, radius: 250 }); tr.warm(30);
const before = new Map(tr.cars.filter(c => c.on).map(c => [c, [c.px, c.pz]]));
for (let i = 0; i < 10; i++) tr.update(0.05);
let ok = 0, bad = 0; for (const [c, [x, z]] of before) { if (!c.on) continue; const vx = c.px - x, vz = c.pz - z, L = Math.hypot(vx, vz); if (L < 0.3) continue; if ((Math.sin(c.yaw) * vx + Math.cos(c.yaw) * vz) / L > 0.8) ok++; else bad++; }
assert(ok > 20 && bad <= ok * 0.03, `現代街景車頭朝行進方向（${ok} 台對、${bad} 台在轉彎中）`);
let blinks = 0; for (let i = 0; i < 400; i++) { tr.update(0.05); blinks += tr.cars.filter(c => c.on && c.blink).length; }
assert(blinks > 0, '路口轉彎會打方向燈');
for (const id of ['sedan', 'hatch', 'suv', 'taxi', 'truck', 'bus', 'scooter']) {
  const v = vehicleShape(id); v.body.computeBoundingBox(); v.head.computeBoundingBox(); v.tail.computeBoundingBox(); v.left.computeBoundingBox(); v.right.computeBoundingBox();
  assert(v.head.boundingBox.min.z > 0 && v.tail.boundingBox.max.z < 0 && v.left.boundingBox.max.x > 0 && v.right.boundingBox.min.x < 0, `${id}：車頭燈在前（+z）、尾燈在後、左方向燈在 +x（駕駛左手）`);
}
{ const v = vehicleShape('sedan'), p = v.body.attributes.position, c = v.body.attributes.color; let gz = 0, n = 0;   // 玻璃（深色）重心偏後＝引擎蓋在前
  for (let i = 0; i < p.count; i++) if (c.getX(i) < 0.2 && p.getY(i) > 0.9) { gz += p.getZ(i); n++; }
  assert(n && gz / n < 0, '轎車車窗偏後、引擎蓋在前，看得出車頭'); }

// ── 行人 ──
const routes = [{ pts: [[-50, 5], [50, 5]], y: 0.06, width: 1.8 }];
const crowd = createCrowd({ routes, count: 40, seed: 2 });
for (let i = 0; i < 300; i++) crowd.update(1 / 30);
assert(crowd.count === 40 && crowd.group.children.length >= 8 && crowd.group.children.length <= 30 && crowd.group.children.every(m => m.isInstancedMesh), `行人 40 人、每種部位／服裝件一組 InstancedMesh（${crowd.group.children.length} 組）`);
assert(crowd.people.every(p => Number.isFinite(p.x) && Math.abs(p.z - 5) < 2.2), '行人都在人行道上');
let close = 0; for (const a of crowd.people) for (const b of crowd.people) if (a !== b && Math.hypot(a.x - b.x, a.z - b.z) < 0.3) close++;
assert(close <= 4, `行人會互相讓路（貼在一起 ${close / 2} 對）`);
{ const walkers = crowd.people.filter(p => !p.idle && p.wait <= 0 && p.v > 0.5); const right = walkers.filter(p => (p.z - 5) * p.dir > 0);
  assert(walkers.length > 10 && right.length >= walkers.length * 0.8, `行人靠右走（${right.length}/${walkers.length}）`); }
const legs = crowd.group.getObjectByName('crowd-thigh'), m = new T.Matrix4(), m2 = new T.Matrix4(); legs.getMatrixAt(0, m); legs.getMatrixAt(1, m2);
assert(!m.equals(m2), '左右腿姿勢不同（有在走路）');
const wardrobe = JSON.parse(read('public/data/wardrobe.json'));
const p36 = eraPalette('1936', wardrobe);
assert(p36.old && p36.list.length >= 4 && p36.list.some(c => c.g === 'f') && p36.list.some(c => c.g === 'm'), '1936 年代配色取自衣櫥（日治摩登），分男女');
assert(eraPalette('now', wardrobe).old === false, '現代用現代配色');
assert(read('src/streetscape/build.js').includes('createCrowd(') && read('src/tainan/scenery.js').includes('createCrowd('), '現代街景、臺南驛前都接上會走路的行人');
assert(read('src/shared/wonder-kit.js').includes('Tripo 參考模型') && !/\.glb/.test(read('src/shared/wonder-kit.js')), '人力車是積木重建（只參考比例，不載 AI 模型）');
