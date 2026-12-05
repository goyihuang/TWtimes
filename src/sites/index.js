// 地點共用資產登記表：一個地點的主角建物只做一份，所有功能都從這裡拿。
//   - 3D 年代場景（?place=tainan）：每個年代用 dressStation(模型, 年代) 穿上當年外觀
//   - 現代街景（?place=osm&id=…）：自動放上同一個模型的「最新年代」外觀，取代 OSM 方塊
//   - 圖鑑今昔對照、年代記、地點檔案：截圖與連結都指向同一個 3D 場景（scene），不另做一套
// 新增地點：做好模型與 *-geo.js（位置、方位、外框）→ 在下面加一筆 → npm test。
import * as TAINAN from './tainan-station-geo.js';
import { ERAS as TAINAN_ERAS } from '../tainan/eras.js';
import * as CHANGHUA from './changhua-station-geo.js';
import { ERAS as CHANGHUA_ERAS } from '../changhua/eras.js';

export const SITES = [
  {
    id: 'tainan-station', name: '臺南驛（1936 第二代站房）', place: 'tainan-station', scene: 'tainan',
    geo: TAINAN, eras: TAINAN_ERAS, height: 19, grade: 'A', year: 1936,
    load: () => import('./tainan-station.js'),
    sources: ['與「臺南驛前」五年代 3D 場景共用同一個 Blender 模型（tools/blender/tainan_station_1936.py）', '外觀依該場景最新年代（2026 修復停擺、鷹架包覆）', '外框與方位：OSM relation 6477070'],
  },
  {
    id: 'changhua-station', name: '彰化車站（1959 第三代站房）', place: 'changhua-station', scene: 'changhua',
    geo: CHANGHUA, eras: CHANGHUA_ERAS, height: 18, grade: 'A', year: 1959,
    load: () => import('./changhua-station.js'),
    sources: ['與「彰化站・扇形車庫」五年代 3D 場景共用同一個積木模型（src/sites/changhua-station.js）', '外觀依該場景最新年代（2021 年後新立面）', '外框與方位：OSM way「彰化車站」'],
  },
  {
    id: 'changhua-roundhouse', name: '彰化扇形車庫（1922）', place: 'changhua-station', scene: 'changhua', sceneShot: 'roundhouse',
    geo: CHANGHUA.ROUNDHOUSE_GEO, eras: CHANGHUA_ERAS, height: 11, grade: 'A', year: 1922,
    load: () => import('./changhua-roundhouse.js'),
    sources: ['與「彰化站・扇形車庫」3D 場景共用同一個積木模型（src/sites/changhua-roundhouse.js）', '十二股庫門依 OSM 軌道末端、庫深依 OSM 外框'],
  },
];

export const siteById = id => SITES.find(s => s.id === id) || null;
// 地點（places-101 的 id）對應的共用資產
export const sitesForPlace = place => SITES.filter(s => s.place === place);
// 現代街景用哪個年代的外觀：資料檔裡最後一個年代（場景更新年代，街景跟著變）
export const modernEra = site => site.eras[site.eras.length - 1];

// 把共用模型載入、依年代穿衣，回傳 three.js Group（瀏覽器才呼叫）
const cache = new Map();
export async function loadSiteModel(site, era = modernEra(site), hooks = {}) {
  const mod = await site.load();
  if (mod.buildSite) return mod.buildSite(era, hooks);   // 積木程序化模型（彰化）：不需要 GLB
  const file = site.geo.MODELS[era.station] || Object.values(site.geo.MODELS)[0];
  if (!cache.has(file)) {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    cache.set(file, new GLTFLoader().loadAsync(new URL('models/' + file, document.baseURI).href).then(g => g.scene));
  }
  const src = await cache.get(file);
  const g = mod.dressStation(src, era, hooks);
  g.traverse(o => { if (o.isMesh) o.geometry = o.geometry.clone(); });   // 街景重建時會 dispose 幾何，不能共用快取那份
  return g;
}
