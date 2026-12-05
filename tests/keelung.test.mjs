// 基隆車站五代站房場景（src/keelung、src/sites/keelung-*）：年代資料、鏡位、積木模型、座標、共用資產與入口
import fs from 'node:fs';
import * as T from 'three';
import { ERAS, SHOTS } from '../src/keelung/eras.js';
import { buildStation, FOOTPRINTS, FIRST_LOCAL } from '../src/sites/keelung-station.js';
import { stationToWorld, worldToStation, STATION_AT, FIRST_AT, worldPose, ORIGIN, MODELS } from '../src/sites/keelung-station-geo.js';
import { siteById } from '../src/sites/index.js';
import { projector } from '../src/streetscape/osm.js';
const assert = (c, m) => { if (!c) { console.error('✗ ' + m); process.exit(1); } };

// 1. 年代：五代站房各一個年代，由早到晚、有故事與依據
assert(ERAS.map(e => e.id).join() === '1891,1900,1935,1970,2026', '五個年代');
assert(ERAS.map(e => e.station).join() === 'qing,meiji,1908,1967,2015', '五代站房依序出現');
for (const e of ERAS) {
  assert(e.name && e.story.length > 40 && e.evidence.length >= 3 && e.evidence.every(([, g]) => 'ABC'.includes(g)), `${e.id} 有故事與依據（A/B/C）`);
  assert(e.grade && e.blocks && e.rails && e.shore, `${e.id} 調色、街屋、軌道、海岸設定`);
}
assert(ERAS.filter(e => e.shore === 'old').map(e => e.id).join() === '1891,1900', '築港前（1891、1900）用舊海岸線');
assert(ERAS.at(-1).rails === 'under', '今日月臺在地下一樓');

// 2. 鏡位：id 不重複，含第一代站址與正上方配置圖
assert(new Set(SHOTS.map(s => s.id)).size === SHOTS.length && ['front', 'platform', 'first', 'aerial', 'plan'].every(id => SHOTS.some(s => s.id === id)), '鏡位齊全');
assert(SHOTS.every(s => s.pos.length === 3 && s.target.length === 3 && s.mm >= 14), '鏡位格式');
assert(SHOTS.findIndex(s => s.id === 'aerial') === 7 && SHOTS.findIndex(s => s.id === 'plan') === 8, '對照頁鏡位編號（空拍 7、配置圖 8）');

// 3. 座標：本地 ↔ 世界互逆；第一代站址在今站北方約 650 m；街景原點與場景一致
{
  const [x, z] = stationToWorld(12, -7), [u, v] = worldToStation(x, z);
  assert(Math.abs(u - 12) < 1e-9 && Math.abs(v + 7) < 1e-9, '站房本地座標互逆');
  const d = Math.hypot(FIRST_AT[0] - STATION_AT[0], FIRST_AT[1] - STATION_AT[1]);
  assert(d > 550 && d < 750 && FIRST_AT[1] < STATION_AT[1], `第一、二代站址在今站北方 ${d.toFixed(0)} m`);
  const [fx, fz] = stationToWorld(...FIRST_LOCAL); assert(Math.hypot(fx - FIRST_AT[0], fz - FIRST_AT[1]) < 0.2, '第一代站址本地座標');
  const pose = worldPose(projector(25.1316, 121.7384));
  assert(Math.hypot(pose.x - STATION_AT[0], pose.z - STATION_AT[1]) < 0.5, `街景原點與場景一致（${pose.x.toFixed(2)}, ${pose.z.toFixed(2)}）`);
  assert(Math.abs(ORIGIN.lat - 25.1323) < 0.001 && Math.abs(ORIGIN.lon - 121.7394) < 0.001, '站房經緯度（今 ANIVERSE）');
  assert(fs.existsSync('public/models/' + MODELS['1908']), '1908 驛舍模型檔存在');
}

// 4. 積木：每代都蓋得出來、位置對、面數在預算內（1908 驛舍是 GLB，測試時不載，只量雨棚）
for (const e of ERAS) {
  const g = buildStation(e, {}), b = new T.Box3().setFromObject(g); let tris = 0, meshes = 0;
  g.traverse(o => { if (o.isMesh) { meshes++; tris += o.geometry.attributes.position.count / 3; } });
  const c = b.getCenter(new T.Vector3());
  if (e.station === 'qing' || e.station === 'meiji') assert(Math.hypot(c.x - FIRST_LOCAL[0], c.z - FIRST_LOCAL[1]) < 90, `${e.id} 站房在牛稠港口`);
  if (e.station === '1967') assert(b.max.x - b.min.x > 40 && b.max.y > 9 && b.max.y < 24, `${e.id} 第四代站房（含北側舊雨棚、屋頂站名牌） ${(b.max.x - b.min.x).toFixed(1)} m 寬、${b.max.y.toFixed(1)} m 高`);
  if (e.station === '2015') assert(b.max.x - b.min.x > 300, '第五代南站到北站橫跨三百多公尺');
  assert(meshes < 40 && tris < 40000, `${e.id} 站房 ${meshes} 個網格、${tris | 0} 面`);
}
assert(FOOTPRINTS.length === 5 && FOOTPRINTS.every(f => f.length >= 4), '街景要拿掉的外框（站房、南站、轉運站、北站、雨棚）');

// 5. 圖資：港灣水域、碼頭、道路、示意街屋
{
  const m = JSON.parse(fs.readFileSync('public/data/keelung-map.json', 'utf8'));
  assert(m.water.length > 10 && m.piers.length > 5 && m.roads.length > 200 && m.rails.length > 5, `圖資：道路 ${m.roads.length}、軌道 ${m.rails.length}、碼頭 ${m.piers.length}`);
  assert(m.tile.length > 100 && m.row.length > 300 && m.fill.length > 300, '各年代示意街屋');
}

// 6. 共用資產登記與入口
assert(siteById('keelung-station')?.scene === 'keelung', '基隆車站登記為共用資產');
const html = fs.readFileSync('index.html', 'utf8'), app = fs.readFileSync('public/app.js', 'utf8');
assert(/place==='keelung'\?import\('\.\/src\/keelung\/platform\.js'\)/.test(html) && /'keelung'/.test(html.match(/const mod=\[[^\]]+\]/)[0]), '首頁 ?place=keelung 進新場景');
assert(/MODULE_PLACES=\[[^\]]*'keelung'/.test(app), '舊引擎認得 keelung 是獨立場景');
const reg = JSON.parse(fs.readFileSync('public/data/scene-registry.json', 'utf8')).scenes.find(s => s.id === 'keelung-station');
assert(reg.status === 'live' && reg.entry === './?place=keelung' && reg.eras.length === 5 && reg.street && fs.existsSync('public/' + reg.thumbnail), '今昔地景：已上線、五個年代、有小圖、現代街景要下載');
const cmp = JSON.parse(fs.readFileSync('public/data/compare.json', 'utf8')).scenes.find(s => s.id === 'keelung-station');
assert(cmp && cmp.place === 'keelung' && cmp.text === 'keelung' && cmp.eras.length === 5, '今昔對照指向新場景');
console.log(`keelung：${ERAS.length} 年代、${SHOTS.length} 鏡位、五代站房積木檢查通過`);
