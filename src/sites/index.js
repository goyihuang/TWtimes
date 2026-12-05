// 地點共用資產登記表：一個地點的主角建物只做一份，所有功能都從這裡拿。
//   - 3D 年代場景（?place=tainan、station、taipei…）：原場景自己的建模
//   - 現代街景（?place=osm&id=…）：放上同一個模型的「今日」外觀，取代 OSM 方塊；時間軸前段列出該場景的歷史年代，點了直接前往
//   - 圖鑑今昔對照、年代記、地點檔案：截圖與連結都指向同一個 3D 場景（scene），不另做一套
// 新增地點：做好模型與 geo（位置、方位、外框）→ 在下面加一筆 → npm test。說明見 docs/sites.md。
import * as TAINAN from './tainan-station-geo.js';
import { ERAS as TAINAN_ERAS } from '../tainan/eras.js';
import * as CHANGHUA from './changhua-station-geo.js';
import { ERAS as CHANGHUA_ERAS } from '../changhua/eras.js';
import * as KEELUNG from './keelung-station-geo.js';
import { ERAS as KEELUNG_ERAS } from '../keelung/eras.js';
import { ERAS as ANPING_ERAS } from '../anping/eras.js';
import { TAICHUNG, TAIPEI, KAOHSIUNG } from './legacy-geo.js';

import { ERA_PARAM } from '../shared/registry.js';

// 年代場景網址：參數（year／era）照 ERA_PARAM，與年代記、地點檔案同一套
const q = (scene, id) => `./?place=${scene}&${ERA_PARAM[scene] || 'era'}=${encodeURIComponent(id)}`;
const legacy = id => () => import('./legacy-build.js').then(m => m.buildLegacy(id));

export const SITES = [
  {
    id: 'tainan-station', name: '臺南驛（1936 第二代站房）', place: 'tainan-station', scene: 'tainan',
    geo: TAINAN, eras: TAINAN_ERAS, height: 19, grade: 'A', year: 1936, eraHref: e => q('tainan', e.id),
    load: () => import('./tainan-station.js'),
    sources: ['與「臺南驛前」五年代 3D 場景共用同一個 Blender 模型（tools/blender/tainan_station_1936.py）', '外觀依該場景最新年代（2026 修復停擺、鷹架包覆）', '外框與方位：OSM relation 6477070'],
  },
  {
    id: 'taichung-station', name: '臺中驛（1917 紅磚站房＋2016 高架新站）', place: 'taichung-station', scene: 'station',
    geo: TAICHUNG, eraFile: 'taichung-station', height: 37, grade: 'B', year: 1917, eraHref: e => q('station', e.id),
    build: legacy('taichung-station'),
    sources: ['與「臺中驛」六時代 3D 場景共用同一個建模程式（public/landmark.js makeStation）', '平面依 OSM 對齊、立面依臺中市文化資產處資料與老照片判讀', '高架新站月臺與屋頂依 OSM 與航照'],
  },
  {
    id: 'taipei-station', name: '臺北車站（1989 第五代站房）', place: 'taipei-station', scene: 'taipei',
    geo: TAIPEI, eraFile: 'taipei-station', height: 42, grade: 'B', year: 1989, eraHref: e => q('taipei', e.id),
    build: legacy('taipei-station'),
    sources: ['與「臺北車站五代站房」3D 場景共用同一個建模程式（public/taipei-station.js 第五代）', '平面依 OSM 現站外框、立面依照片推估'],
  },
  {
    id: 'kaohsiung-station', name: '高雄車站（帝冠式站房與今日站區）', place: 'kaohsiung-station', scene: 'kaohsiung',
    geo: KAOHSIUNG, height: 49, grade: 'B', year: 1941, eraHref: e => q('kaohsiung', e.id), dropLast: false,
    eras: [{ id: 'past', year: '1940 年代', name: '高雄驛', en: 'TAKAO STATION · 1940s', story: '1941 年落成的帝冠式高雄驛與站前廣場。', evidence: [] }],
    build: legacy('kaohsiung-station'),
    sources: ['與「高雄驛」3D 場景共用同一個建模程式（public/kaohsiung-station.js）', '屋頂與雙塔依 OSM 外框、立面依照片判讀'],
  },
  // 只接時間軸（街區尺度的場景，主角是整條街或整座城，現代街景沿用 OSM）
  {
    id: 'anping-zeelandia', name: '安平古堡・熱蘭遮城與大員市鎮', place: 'anping-zeelandia', scene: 'anping',
    eras: ANPING_ERAS, eraHref: e => q('anping', e.id), sources: ['「安平古堡」四年代 3D 場景（src/anping/）'],
  },
  {
    id: 'dadaocheng', name: '大稻埕・迪化街', place: 'taipei-dihua', scene: 'dadaocheng',
    eraFile: 'dadaocheng', eraHref: e => q('dadaocheng', e.id), sources: ['「大稻埕・迪化街」年代場景（public/data/eras/dadaocheng.json）'],
  },
  {
    id: 'changhua-station', name: '彰化車站（1959 第三代站房）', place: 'changhua-station', scene: 'changhua',
    geo: CHANGHUA, eras: CHANGHUA_ERAS, height: 18, grade: 'A', year: 1959, eraHref: e => q('changhua', e.id),
    load: () => import('./changhua-station.js'),
    sources: ['與「彰化站・扇形車庫」五年代 3D 場景共用同一個積木模型（src/sites/changhua-station.js）', '外觀依該場景最新年代（2021 年後新立面）', '外框與方位：OSM way「彰化車站」'],
  },
  {
    id: 'changhua-roundhouse', name: '彰化扇形車庫（1922）', place: 'changhua-station', scene: 'changhua', sceneShot: 'roundhouse', timeline: false, nearRadius: 520,   // 同一場景，時間軸由上一筆列出；車庫在站房東北約 480 m
    geo: CHANGHUA.ROUNDHOUSE_GEO, eras: CHANGHUA_ERAS, eraHref: e => q('changhua', e.id), height: 11, grade: 'A', year: 1922,
    load: () => import('./changhua-roundhouse.js'),
    sources: ['與「彰化站・扇形車庫」3D 場景共用同一個積木模型（src/sites/changhua-roundhouse.js）', '十二股庫門依 OSM 軌道末端、庫深依 OSM 外框'],
  },
  // 基隆車站不在 101 清單：地點用今昔地景資料庫那筆（scene-registry 標 street: true，背景下載會補現代街區）
  {
    id: 'keelung-station', name: '基隆車站（五代站房）', place: 'keelung-station', scene: 'keelung',
    geo: KEELUNG, eras: KEELUNG_ERAS, height: 24, grade: 'B', year: 1908, eraHref: e => q('keelung', e.id),
    load: () => import('./keelung-station.js'),
    sources: ['與「基隆車站・五代站房」3D 場景共用同一組積木（src/sites/keelung-station.js）；1908 驛舍依 1/200 立面圖建模', '外觀依該場景最新年代（第四代站房改作 ANIVERSE、2015 南站與北站）', '外框與方位：OSM「Aniverse Keelung」、基隆車站南站、北站、城際轉運站'],
  },
];

export const siteById = id => SITES.find(s => s.id === id) || null;
// 地點（places-101 的 id）對應的共用資產
export const sitesForPlace = place => SITES.filter(s => s.place === place);
// 3D 場景（網址 place=）對應的地點：年代記、地點檔案用來接「今天的街景」
export const siteForScene = key => SITES.find(s => s.scene === key) || (key === 'roundhouse' ? siteById('changhua-station') : null);
export const streetHref = site => './?place=osm&id=' + encodeURIComponent(site.place);
// 有模型可以放進現代街景的
export const modelSites = () => SITES.filter(s => s.geo && (s.load || s.build));
// 現代街景用哪個年代的外觀：資料檔裡最後一個年代（場景更新年代，街景跟著變）
export const modernEra = site => site.eras[site.eras.length - 1];
// 外框（本地座標）：一個或多個
export const footprintsOf = site => site.geo.FOOTPRINTS || [site.geo.FOOTPRINT];

// 年代清單：寫在登記表裡，或讀場景的年代資料檔（public/data/eras/<eraFile>.json）。read 可換成 Node 讀檔。
const fetchEras = f => fetch(new URL(`data/eras/${f}.json`, document.baseURI)).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
export async function siteEras(site, read = fetchEras) {
  if (site.eras) return site.eras;
  const def = await read(site.eraFile);
  return def.eras.map(e => ({ id: e.id, year: e.year, name: e.name, en: e.en || '', story: e.story || '', evidence: e.evidence || [] }));
}
// 現代街景時間軸前段：這個地點所有精緻場景的歷史年代（最後一個年代＝今日，就是街景本身，略過）
export async function pastErasForPlace(place, read) {
  const out = [];
  for (const site of sitesForPlace(place)) {
    if (!site.scene || site.timeline === false) continue;
    let list; try { list = await siteEras(site, read); } catch (e) { console.warn('年代資料讀取失敗', site.id, e); continue; }
    if (site.dropLast !== false) list = list.slice(0, -1);
    for (const e of list) out.push({ ...e, site: site.id, goto: site.eraHref(e) });
  }
  return out;
}

// 把共用模型載入、依年代穿衣，回傳 three.js Group（瀏覽器才呼叫）
const cache = new Map();
export async function loadSiteModel(site, era, hooks = {}) {
  if (site.build) return site.build();   // 每次重新蓋一份，不共用快取
  era = era || modernEra(site);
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
