// 地點共用資產：同一棟主角建物在 3D 年代場景與現代街景用同一個模型、同一個位置；OSM 拆段的建物要接回完整外框
import fs from 'node:fs';
import { SITES, modernEra, sitesForPlace, modelSites, footprintsOf, pastErasForPlace, siteForScene } from '../src/sites/index.js';
import { ERA_PARAM, placeKey, sceneEraHref } from '../src/shared/registry.js';
import { placeDirectory } from '../src/shared/places.js';
import { buildDossier } from '../src/shared/place-dossier.js';
import { fromCompact, stitchRelations, projector } from '../src/streetscape/osm.js';
import { placeLandmarks } from '../src/landmarks/place.js';
import { toLocal } from '../src/tainan/osm.js';
const assert = (c, m) => { if (!c) { console.error('✗ ' + m); process.exit(1); } };

// 1. OSM 多邊形關係拆段 → 接成封閉環（正向、反向、接不起來保留）
{
  const seg = (rel, pts) => ({ tags: { building: 'yes', _rel: rel }, pts });
  const out = stitchRelations([seg(1, [[0, 0], [10, 0]]), seg(1, [[10, 10], [10, 0]]), seg(1, [[10, 10], [0, 10], [0, 0]]), seg(2, [[50, 0], [60, 0]])]);
  const r1 = out.filter(w => w.tags._rel === 1);
  assert(r1.length === 1 && r1[0].stitched && r1[0].pts.length === 5, '三段（含反向）接成一個封閉環');
  assert(out.filter(w => w.tags._rel === 2).length === 1, '接不起來的段落照舊保留');
}
// 2. 真實資料：臺南車站 relation 6477070 原本 6 段，接回一棟
{
  const d = JSON.parse(fs.readFileSync(new URL('../public/data/tainan-station.osm.json', import.meta.url)));
  const raw = d.ways.filter(([, t]) => t._rel === 6477070).length;
  const st = fromCompact(d, 22.997143, 120.212582).ways.filter(w => w.tags._rel === 6477070);
  assert(raw >= 2 && st.length === 1 && st[0].stitched, `臺南車站 ${raw} 段 → 1 個完整外框`);
}
// 3. 共用資產登記
const site = SITES.find(s => s.id === 'tainan-station');
assert(site && sitesForPlace('tainan-station').length === 1 && modernEra(site).id === '2026', '臺南驛登記、現代街景用最新年代（2026）');
const json = f => JSON.parse(fs.readFileSync(new URL('../public/data/' + f, import.meta.url)));
const registry = json('scene-registry.json'), places = json('places-101.json');
const readEras = f => Promise.resolve(json(`eras/${f}.json`));
for (const s of SITES) {
  if (s.geo?.MODELS) assert(Object.values(s.geo.MODELS).every(f => fs.existsSync(new URL('../public/models/' + f, import.meta.url))), `${s.id} 模型檔存在`);
  assert(s.sources?.length && s.scene && s.place && (s.eras?.length || s.eraFile), `${s.id} 有依據、場景、地點與年代`);
  assert(places.places.some(p => p.id === s.place) || registry.scenes.some(r => r.id === s.place && r.street && r.status === 'live'), `${s.id} 的地點 ${s.place} 在全臺地點清單（或今昔地景標了 street）`);
  const reg = registry.scenes.find(r => placeKey(r) === s.scene);
  assert(reg && reg.status === 'live', `${s.id} 的場景 ?place=${s.scene} 已上線`);
  assert(ERA_PARAM[s.scene], `${s.id} 場景的年代參數有登記`);
  if (s.place !== reg.id) assert(places.places.find(p => p.id === s.place).scene === reg.id, `${s.place} 在清單上標了 scene: ${reg.id}（地點選單合成一筆）`);
}
for (const s of modelSites()) {
  const fps = footprintsOf(s);
  assert(fps.length && fps.every(r => r.length >= 3), `${s.id} 有外框（拿掉重疊的 OSM 方塊）`);
  const pose = s.geo.worldPose(projector(registry.scenes.find(r => placeKey(r) === s.scene).lat, registry.scenes.find(r => placeKey(r) === s.scene).lng));
  assert(Math.hypot(pose.cx, pose.cz) < (s.nearRadius || 60), `${s.id} 放在地點附近（離中心 ${Math.hypot(pose.cx, pose.cz).toFixed(0)} m）`);
}
// 時間軸：每處的歷史年代都能直接開到那個場景的那一年
{
  const want = { 'taichung-station': ['./?place=station&year=1930', 5], 'taipei-station': ['./?place=taipei&year=1891', 4], 'kaohsiung-station': ['./?place=kaohsiung&era=past', 1],
    'changhua-station': ['./?place=changhua&era=1905', 4], 'anping-zeelandia': ['./?place=anping&era=1644', 3], 'taipei-dihua': ['./?place=dadaocheng&year=1884', 5], 'tainan-station': ['./?place=tainan&era=1920', 4], 'keelung-station': ['./?place=keelung&era=1891', 4] };
  for (const [place, [first, n]] of Object.entries(want)) {
    const eras = await pastErasForPlace(place, readEras);
    assert(eras.length === n && eras[0].goto === first, `${place} 街景時間軸 ${eras.length} 個歷史年代，第一個 ${eras[0]?.goto}`);
  }
  // 與年代記、地點檔案同一套網址
  for (const r of registry.scenes.filter(r => r.status === 'live' && /^\d{4}$/.test(String(r.eras?.[0]?.year)) && ERA_PARAM[placeKey(r)] && placeKey(r) !== 'yuanshan'))
    assert(sceneEraHref(r, r.eras[0]) === `${r.entry}&${ERA_PARAM[placeKey(r)]}=${r.eras[0].year}`, `${r.id} 地點檔案的年代連結`);
  assert(siteForScene('station')?.place === 'taichung-station' && siteForScene('roundhouse')?.place === 'changhua-station', '年代記、對照頁找得到今天的街景');
}
// 地點選單：迪化街・大稻埕與大稻埕年代場景合成一筆，現代街景開 taipei-dihua
{
  const { items } = placeDirectory(places.places, registry.scenes);
  const dd = items.filter(i => i.id === 'dadaocheng' || i.id === 'taipei-dihua');
  assert(dd.length === 1 && dd[0].modern === './?place=osm&id=taipei-dihua', '大稻埕在地點選單只有一筆，現代街景接 taipei-dihua');
  const D = buildDossier({ lat: 25.0556, lng: 121.5102 }, { registry, places });
  assert(D.modernHref === './?place=osm&id=taipei-dihua' && !D.near.places.some(o => o.p.id === 'taipei-dihua'), '地點檔案：現代街景開清單地點、不重複列');
  assert(D.eras.flatMap(e => e.items).some(i => i.href === './?place=dadaocheng&year=1884'), '地點檔案：年代直接開到那一年');
}
// 4. 位置一致：街景擺放的原點、正面方向，與年代場景的本地座標系相同
{
  const P = projector(22.997143, 120.212582), pose = site.geo.worldPose(P);
  const c = Math.cos(pose.rotY), s = Math.sin(pose.rotY);
  // 年代場景本地 (10, 20) 在街景世界座標 → 轉回經緯度 → 再 toLocal 應回到 (10, 20)
  const wx = pose.x + 10 * c + 20 * s, wz = pose.z - 10 * s + 20 * c;
  const lng = 120.212582 + wx / (111320 * Math.cos(22.997143 * Math.PI / 180)), lat = 22.997143 - wz / 110540;
  const [lx, lz] = toLocal(lng, lat);
  assert(Math.abs(lx - 10) < 0.3 && Math.abs(lz - 20) < 0.3, `街景與年代場景座標一致（${lx.toFixed(2)}, ${lz.toFixed(2)}）`);
}
// 5. 現代街景：站房位置放共用模型，OSM 的車站方塊被拿掉
{
  const d = JSON.parse(fs.readFileSync(new URL('../public/data/tainan-station.osm.json', import.meta.url)));
  const data = fromCompact(d, 22.997143, 120.212582);
  const { placed } = placeLandmarks(data, { origin: [22.997143, 120.212582], radius: 350 });
  const p = placed.find(x => x.id === 'tainan-station');
  assert(p && p.how === '共用模型' && p.scene === 'tainan', '臺南車站街景放上共用站房模型');
  assert(data.ways.filter(w => w.tags._rel === 6477070).every(w => w.landmark === 'tainan-station'), 'OSM 車站外框隱藏');
  const far = placeLandmarks(fromCompact(d, 22.997143, 120.212582), { origin: [23.02, 120.23], radius: 350 }).placed;
  assert(!far.some(x => x.id === 'tainan-station'), '遠處的街景不放');
}
console.log(`sites：${SITES.length} 處共用資產檢查通過`);
