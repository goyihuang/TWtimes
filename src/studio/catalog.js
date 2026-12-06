// 片場建物庫：每個圖項是一筆登記 { id, name, cat, era, year, note, credit, origin, params, build }。
// build(T, p, ctx) 回傳 Object3D（正面朝本地 +Z、底面在 y=0、水平置中）；GLB 這類非同步的圖項先回傳空群組，載完再放進去。
// 要加新建物：在 ASSETS 加一筆（或從外部呼叫 registerAsset），不用改編輯器。params 會自動長出檢視器的欄位。
import { OSM_CREDIT } from '../shared/credits.js';
import { LANDMARKS } from '../landmarks/registry.js';
import { BUILDERS } from '../landmarks/models.js';
import { createKit } from '../landmarks/kit.js';
import GEN from './gen-assets.json' with { type: 'json' };
import { createCrowd } from '../shared/crowd.js';
import { leadLook, makeLook, MODERN_KITS, MODERN_PALETTES } from '../shared/outfits.js';
import { buildStation as buildChanghuaStation } from '../sites/changhua-station.js';
import { buildSite as buildChanghuaRoundhouse } from '../sites/changhua-roundhouse.js';
import { ERAS as CHANGHUA_ERAS } from '../changhua/eras.js';

export const CATS = { shop: '街屋', landmark: '站房地標', gate: '城門城牆', block: '量體', ground: '道路地坪', nature: '植栽水景', prop: '街道道具', people: '人物' };
export const ERAS = { qing: '清代', japan: '日治', postwar: '戰後', now: '現代', any: '通用' };

const SIGNS_OLD = ['茶莊', '米行', '布莊', '雜貨商行', '吳服店', '藥房', '金紙舖', '洋服店', '寫真館', '菓子舖'];
const SIGNS_NEW = ['便利商店', '手搖飲', '眼鏡行', '早餐店', '藥局', '書店', '機車行', '咖啡'];
const R = (min, max, step, def, label, unit = '') => ({ type: 'range', min, max, step, def, label, unit });
const S = (options, def, label) => ({ type: 'select', options, def, label });
const B = (def, label) => ({ type: 'bool', def, label });
const TXT = (def, label, max = 12) => ({ type: 'text', def, label, max });
const C = (def, label) => ({ type: 'color', def, label });
const ERA_OPT = [['old', '日治（1930 年代）'], ['new', '現代']];
const FINISH = [['brick', '紅磚'], ['tile', '面磚'], ['plaster', '洗石子灰泥']];

// ── 共用小工具 ──
function tools(T) {
  const geo = { box: new T.BoxGeometry(1, 1, 1), cyl: new T.CylinderGeometry(1, 1, 1, 16), ball: new T.SphereGeometry(1, 16, 12) };
  const mats = new Map();
  const mat = (color, o = {}) => { const k = color + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new T.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.05, ...o })); return mats.get(k); };
  const tex = (name, rx, ry) => { if (!window.streetTexture) return null; const t = window.streetTexture(name).clone(); t.needsUpdate = true; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); return t; };
  const put = (g, geometry, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new T.Mesh(geometry, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const box = (g, m, x, y, z, w, h, d) => put(g, geo.box, m, x, y + h / 2, z, w, h, d);
  const cyl = (g, m, x, y, z, r, h) => put(g, geo.cyl, m, x, y + h / 2, z, r, h, r);
  const beam = (g, m, a, b, r) => { const A = new T.Vector3(...a), Bv = new T.Vector3(...b), L = A.distanceTo(Bv), o = new T.Mesh(geo.cyl, m); o.position.copy(A).add(Bv).multiplyScalar(0.5); o.scale.set(r, L, r); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), Bv.clone().sub(A).normalize()); o.castShadow = true; g.add(o); return o; };
  const plane = (g, m, w, d, y = 0.02, x = 0, z = 0) => { const o = new T.Mesh(new T.PlaneGeometry(w, d), m); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); o.receiveShadow = true; g.add(o); return o; };
  return { geo, mat, tex, put, box, cyl, beam, plane };
}
const surfaceMat = (T, t, kind, w, d) => {
  const spec = { dirt: ['#b9a483', 'gravel', 5], gravel: ['#a79d8b', 'gravel', 4], asphalt: ['#8a8985', 'asphalt', 6], pavers: ['#d0b29a', 'pavers', 3], concrete: ['#c3bdb0', 'concrete', 4], grass: ['#7f9a5c', 'gravel', 4], terrazzo: ['#cfc6b3', 'concrete', 3] }[kind] || ['#b9a483', 'gravel', 5];
  return new T.MeshStandardMaterial({ color: spec[0], map: t.tex(spec[1], w / spec[2], d / spec[2]), roughness: 0.95 });
};

/** 把群組水平置中（底面放在 y=0）；只用在同步蓋好的建物 */
export function centerOnGround(T, obj, { keepY = false } = {}) {
  obj.updateMatrixWorld(true);
  const b = new T.Box3().setFromObject(obj); if (b.isEmpty()) return obj;
  const c = b.getCenter(new T.Vector3()), holder = new T.Group();
  obj.position.x -= c.x; obj.position.z -= c.z; if (!keepY) obj.position.y -= b.min.y;
  holder.add(obj); return holder;
}

function shopHouse(T, p, idx = 0) {
  const w = p.width, d = p.depth, modern = p.era === 'new';
  const pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  window.__studioMap = { roads: [{ type: 'primary', width: 10, points: [[-500, d / 2 + 6], [500, d / 2 + 6]] }], buildings: [] };
  const building = { id: String(p.seed ?? 7) + '-' + idx, points: pts };
  const g = window.makeShopHouse(T, building, { floors: p.floors, finish: p.finish, arcade: p.arcade, balcony: p.balcony, sign: p.sign }, modern);
  window.__studioMap = null;
  return g;
}

const LEADS = [['xiaotai', '小臺'], ['kikumoto', '映菊'], ['aya', '素衣'], ['haru', '清禾'], ['lin-father', '懷遠（1935 父）'], ['lin-mother', '靜嫻（1935 母）'], ['lin-baby', '念安（1935 嬰兒）']];
const LEAD_LOOKS = [['auto', '依這一鏡年代自動換裝'], ['own', '自己的造型（小臺＝穿越版現代制服）'], ['1885', '清末'], ['1910', '日治初期'], ['1930', '日治摩登'], ['1942', '戰時'], ['1955', '戰後']];
const CROWD_ERAS = [['auto', '依這一鏡年代'], ['1660', '荷西・明鄭'], ['1800', '清領前中期'], ['1885', '清末'], ['1910', '日治初期'], ['1930', '日治摩登'], ['1942', '戰時'], ['1955', '戰後'], ['now', '現代']];

export const ASSETS = [
  // ── 街屋（沿用首頁「街屋工坊」的 shophouse.js，可改樓層、騎樓、外牆、陽台、招牌）──
  { id: 'shophouse', name: '騎樓街屋', cat: 'shop', era: ['japan', 'now'], year: '1910s–今', note: '首頁「街屋工坊」同一套街屋：日治版有山牆、拱窗與條紋遮陽；現代版有鐵窗、冷氣與鐵捲門。', origin: { href: './?place=station', label: '臺中舊城街景' },
    params: { era: S(ERA_OPT, 'old', '年代樣式'), width: R(3.5, 16, 0.5, 5, '面寬', 'm'), depth: R(6, 24, 1, 12, '進深', 'm'), floors: R(1, 12, 1, 2, '樓層'), arcade: R(0, 3, 0.25, 2, '騎樓深度', 'm'), finish: S(FINISH, 'brick', '外牆'), balcony: B(false, '立面陽台'), sign: TXT('茶莊', '招牌'), seed: R(1, 99, 1, 7, '外觀變化') },
    build: (T, p) => shopHouse(T, p) },
  { id: 'shop-row', name: '整排街屋', cat: 'shop', era: ['japan', 'now'], year: '1910s–今', note: '一次排一整排連棟街屋，樓層、外牆、招牌自動錯落。放好後可整排移動、旋轉。', origin: { href: './?place=station', label: '臺中舊城街景' },
    params: { era: S(ERA_OPT, 'old', '年代樣式'), count: R(2, 14, 1, 6, '棟數'), width: R(3.5, 10, 0.5, 5, '每棟面寬', 'm'), depth: R(6, 20, 1, 12, '進深', 'm'), floors: R(1, 8, 1, 2, '基本樓層'), vary: R(0, 3, 1, 1, '樓層起伏'), arcade: R(0, 3, 0.25, 2, '騎樓深度', 'm'), finish: S([['mix', '混搭'], ...FINISH], 'mix', '外牆'), balcony: B(true, '陽台（隔棟）'), signs: B(true, '招牌'), seed: R(1, 99, 1, 11, '外觀變化') },
    build(T, p) {
      const g = new T.Group(), n = p.count, rng = (i, k) => ((p.seed * 9301 + i * 49297 + k * 233) % 233280) / 233280;
      for (let i = 0; i < n; i++) {
        const fl = Math.max(1, p.floors + Math.round((rng(i, 1) - 0.5) * 2 * p.vary));
        const fin = p.finish === 'mix' ? ['brick', 'tile', 'plaster'][Math.floor(rng(i, 2) * 3)] : p.finish;
        const names = p.era === 'new' ? SIGNS_NEW : SIGNS_OLD, sign = p.signs ? names[Math.floor(rng(i, 3) * names.length)] : '';
        const h = shopHouse(T, { ...p, floors: fl, finish: fin, sign, balcony: p.balcony && i % 2 === 1, seed: p.seed + i }, i);
        h.position.x = (i - (n - 1) / 2) * p.width; g.add(h);
      }
      return g;
    } },

  // ── 站房地標 ──
  { id: 'taichung-1917', name: '臺中驛（1917 紅磚站房）', cat: 'landmark', era: ['japan', 'postwar'], year: '1917', note: '臺中驛精緻站房模型（landmark.js），含地面月臺與雨棚。平面依 OSM 對齊、立面依老照片判讀。', credit: OSM_CREDIT, origin: { href: './?place=station&year=1930', label: '臺中驛六時代' },
    params: {}, build: T => window.makeStation(T, false, { elevated: false }) },
  { id: 'taichung-2016', name: '臺中車站（舊站＋2016 高架新站）', cat: 'landmark', era: ['now'], year: '2016', note: '保存的紅磚舊站房加上 2016 年啟用的高架新站。', credit: OSM_CREDIT, origin: { href: './?place=station&year=2025', label: '臺中驛六時代' },
    params: {}, build: T => window.makeStation(T, true) },
  ...[1, 2, 3, 4, 5].map(gen => ({ id: 'taipei-station-' + gen, name: '臺北車站・' + ['第一代火車碼頭', '第二代臺北停車場', '第三代館前路舊站', '第四代臨時站', '第五代現站'][gen - 1], cat: 'landmark', era: [['qing'], ['japan'], ['japan', 'postwar'], ['postwar'], ['now']][gen - 1], year: ['1891', '1901', '1941', '1986', '1989'][gen - 1],
    note: '臺北車站五代站房（taipei-station.js），立面依各代照片推估。', credit: OSM_CREDIT, origin: { href: './?place=taipei', label: '臺北車站五代' },
    params: {}, build: T => { const g = new T.Group(); window.addTaipeiStation(T, g, gen === 5, gen); return centerOnGround(T, g, { keepY: true }); } })),
  { id: 'tainan-1900', name: '臺南停車場（1900 木造站房）', cat: 'landmark', era: ['japan'], year: '1900', note: '臺南第一代站房 GLB（Blender 建模）。', glb: 'models/tainan-1900.glb', origin: { href: './?place=tainan', label: '臺南驛前' }, params: {} },
  { id: 'tainan-1936', name: '臺南驛（1936 現存站房）', cat: 'landmark', era: ['japan', 'postwar', 'now'], year: '1936', note: '臺南驛第二代站房 GLB，二樓曾為鐵道飯店。', glb: 'models/tainan-1936.glb', origin: { href: './?place=tainan', label: '臺南驛前' }, params: {} },
  { id: 'tainan-prefecture-1916', name: '臺南州廳（1916）', cat: 'landmark', era: ['japan', 'postwar', 'now'], year: '1916', note: '森山松之助設計的臺南州廳（今國立臺灣文學館）GLB。', glb: 'models/tainan-prefecture-1916.glb', origin: { href: './?place=tainan', label: '臺南' }, params: {} },
  { id: 'tainan-canopy', name: '月臺雨棚（臺南驛）', cat: 'landmark', era: ['japan', 'postwar'], year: '1936', note: '臺南驛月臺的鋼構雨棚 GLB。', glb: 'models/tainan-canopy.glb', origin: { href: './?place=tainan', label: '臺南驛前' }, params: {} },

  { id: 'keelung-1908', name: '基隆驛（1908 第三代站房）', cat: 'landmark', era: ['japan', 'postwar'], year: '1908', note: '依 1/200 正、背立面圖與彩色明信片建模（specs/keelung-station-1908.json）；比例以一樓約 5 m 推估，全寬約 37 m，深度依 168 坪推估。中央曲面屋頂、圓老虎窗、雨庇鐵花還沒做。', glb: 'models/keelung-station-1908.glb', params: {} },
  { id: 'zhongshan-hall-1936', name: '臺北公會堂（1936，今中山堂）', cat: 'landmark', era: ['japan', 'postwar', 'now'], year: '1936', note: '照原設計 1F／2F 平面圖與正面立面圖建模（tools/blender/zhongshan_hall_1936.py）：車寄→廣間→大集會室→舞臺→後棟光復廳，前後向長斜屋頂；外殼分樓層，可在建物檢視器透視與拆層。', glb: 'models/zhongshan-hall-1936.glb', params: {} },
  { id: 'zhongshan-hall-1945-site', name: '臺北公會堂與周邊街廓（1945）', cat: 'landmark', era: ['japan', 'postwar'], year: '1945', note: '公會堂加 1945 航照上的前廣場、後方中華路與縱貫鐵路、北鄰官署與周邊街屋（周邊是示意，可信度 C）。', glb: 'models/zhongshan-hall-1945-site.glb', params: {} },
  // 1947 年臺北城內（戰後初期）四棟：tools/blender/taipei_1947.py，臺北府城街景 1947 年代與建物檢視器共用
  { id: 'monopoly-taipei-branch', name: '專賣局臺北分局（1947，今彰化銀行）', cat: 'landmark', era: ['japan', 'postwar'], year: '1947', note: '三層磚造、一樓騎樓五根粗紋方柱、白色腰帶、成對直窗、女兒牆上兩座小塔；依正面立面圖與舊照建模（tools/blender/taipei_1947.py），寬深是推估。', glb: 'models/monopoly-taipei-branch.glb', params: {} },
  { id: 'taipei-city-hall-1940', name: '臺北市役所／臺灣行政長官公署（1940，今行政院）', cat: 'landmark', era: ['japan', 'postwar', 'now'], year: '1940', note: '日字形、兩翼三層內凹陽台白柱列、翼端圓弧、轉角入口棟四層兩根白色巨柱，褐色面磚（行政院官網描述＋舊照）；尺寸推估。', glb: 'models/taipei-city-hall-1940.glb', params: {} },
  { id: 'taipei-radio-1931', name: '臺北放送局演奏所／臺灣廣播電臺（1931，今二二八國家紀念館）', cat: 'landmark', era: ['japan', 'postwar', 'now'], year: '1931', note: '米黃灰泥兩層洋館：一樓三拱前廊、二樓外廊立柱欄杆、紅瓦出簷、右側四柱車寄與小塔（現存建築＋舊照）；側翼與後側是推估。', glb: 'models/taipei-radio-1931.glb', params: {} },
  { id: 'monopoly-bureau-1922', name: '專賣局廳舍（1922，今臺灣菸酒公司）', cat: 'landmark', era: ['japan', 'postwar', 'now'], year: '1922', note: '用 OSM 輪廓擠出兩層紅磚白帶量體＋轉角塔，是量體示意（立面細部還沒做）。', credit: OSM_CREDIT, glb: 'models/monopoly-bureau-1922.glb', params: {} },
  // 彰化站四代站房＋扇形車庫：與 3D 年代場景 ?place=changhua、全臺街景同一組積木模型（src/sites/changhua-*.js）
  ...[['changhua-1905', '彰化驛（1905 第一代木造站房）', ['japan'], '1905', '1905', '縱貫線通車時的木造平房站：四坡瓦頂、整排雨庇、山牆玄關（館藏照片比例推估）。'],
    ['changhua-1918', '彰化驛（1918 第二代唐破風站房）', ['japan'], '1918', '1935', '三棟腰折大屋頂並列、中央山牆三個橢圓窗、唐破風玄關（日治明信片〈彰化停車場〉）。'],
    ['changhua-1959', '彰化車站（1959 第三代站房）', ['postwar'], '1959', '1959', '鋼筋混凝土站房：中央塔樓格子窗、兩層側翼、前方連續弧形雨庇（民國 48 年照片）。'],
    ['changhua-2021', '彰化車站（2021 新立面・現況）', ['now'], '2021', '2026', '同一棟第三代站房，2021 年後換深灰框與菱格玻璃立面。']]
    .map(([id, name, era, year, eraId, note]) => ({ id, name, cat: 'landmark', era, year, note: note + '積木手工重建，與彰化站 3D 年代場景共用同一個模型。', credit: OSM_CREDIT, origin: { href: './?place=changhua&era=' + eraId, label: '彰化站五年代' },
      params: {}, build: T => centerOnGround(T, buildChanghuaStation(CHANGHUA_ERAS.find(e => e.id === eraId))) })),
  { id: 'changhua-roundhouse-1922', name: '彰化扇形車庫（1922）', cat: 'landmark', era: ['japan', 'postwar', 'now'], year: '1922', note: '十二股扇形車庫與轉車臺，庫門依 OSM 軌道末端、庫深依 OSM 外框。與彰化站 3D 年代場景共用同一個積木模型。', credit: OSM_CREDIT, origin: { href: './?place=roundhouse&era=1935', label: '彰化扇形車庫' },
    params: {}, build: T => centerOnGround(T, buildChanghuaRoundhouse(CHANGHUA_ERAS.find(e => e.id === '1935'))) },
  // ── 全臺街景的程序化地標（src/landmarks，街景與片場同一套建造器）──
  ...LANDMARKS.map(L => ({ id: 'lm-' + L.id, name: L.name, cat: 'landmark', era: L.year < 1945 ? ['japan', 'postwar', 'now'] : ['postwar', 'now'], year: String(L.year),
    note: '全臺街景裡取代 OSM 方塊的程序化地標。' + (L.sources || []).join('；') + '。', credit: OSM_CREDIT, origin: L.place ? { href: './?place=osm&id=' + L.place, label: '全臺街景' } : undefined, params: {},
    build: T => { const k = createKit(); BUILDERS[L.builder](k, { ...(L.params || {}) }); return centerOnGround(T, k.finish(L.id).group); } })),

  // ── 城門城牆（臺北府城 GLB）──
  ...[['beimen', '北門・承恩門', ['qing', 'japan', 'postwar', 'now'], '1884', '唯一保持清代原貌的城門'],
    ['dongmen-qing', '東門・景福門（清代）', ['qing', 'japan'], '1884', '清代閩南式城樓'], ['dongmen-1966', '東門・景福門（1966 改建）', ['postwar', 'now'], '1966', '1966 年改建為北方宮殿式'],
    ['nanmen-qing', '南門・麗正門（清代）', ['qing', 'japan'], '1884', '清代城樓'], ['nanmen-1966', '南門・麗正門（1966 改建）', ['postwar', 'now'], '1966', '1966 年改建'],
    ['xiaonanmen-qing', '小南門・重熙門（清代）', ['qing', 'japan'], '1884', '清代城樓'], ['xiaonanmen-1966', '小南門・重熙門（1966 改建）', ['postwar', 'now'], '1966', '1966 年改建'],
    ['ximen-qing', '西門・寶成門', ['qing', 'japan'], '1884', '1905 年拆除']]
    .map(([k, name, era, year, note]) => ({ id: 'gate-' + k, name, cat: 'gate', era, year, note: '臺北府城城門 GLB：' + note + '。', glb: `models/tpe-gate-${k}.glb`, origin: { href: './?place=beimen', label: '臺北府城' }, params: {} })),
  { id: 'city-wall', name: '城牆段（含雉堞）', cat: 'gate', era: ['qing', 'japan'], year: '1884', note: '年代場景圖項「wall」：一段直城牆，頂上雉堞。', origin: { href: './?place=beimen', label: '臺北府城' },
    params: { length: R(6, 120, 2, 30, '長度', 'm'), h: R(2, 10, 0.5, 5, '高度', 'm'), w: R(1, 8, 0.5, 4, '厚度', 'm'), mat: C('#a8a296', '石色') },
    build: (T, p, ctx) => kitItem(T, ctx, { type: 'wall', points: [[-p.length / 2, 0], [p.length / 2, 0]], h: p.h, w: p.w, mat: p.mat }) },

  // ── 量體（年代場景 building 圖項：素牆、窗格、玻璃帷幕）──
  { id: 'block', name: '建物量體', cat: 'block', era: ['any'], year: '', note: '方盒建物，可改長寬高與立面（窗格、玻璃帷幕、素牆）。用來補遠景或後期合成的替身。',
    params: { w: R(3, 80, 1, 16, '面寬', 'm'), d: R(3, 80, 1, 14, '進深', 'm'), h: R(3, 120, 1, 12, '高度', 'm'), kind: S([['win', '窗格'], ['glass', '玻璃帷幕'], ['plain', '素牆']], 'win', '立面'), wall: C('#d6d0c2', '牆色'), roof: C('#77746c', '屋頂色') },
    build: (T, p, ctx) => kitItem(T, ctx, { type: 'building', at: [0, 0], size: [p.w, p.d, p.h], kind: p.kind, wall: p.wall, roof: p.roof }) },
  { id: 'scaffold', name: '鷹架與防塵網', cat: 'block', era: ['postwar', 'now'], year: '', note: '施工中的鷹架（年代場景 scaffold 圖項）。',
    params: { w: R(4, 60, 1, 14, '寬', 'm'), d: R(4, 60, 1, 10, '深', 'm'), h: R(4, 60, 1, 14, '高', 'm'), net: C('#6f8a7a', '網色') },
    build: (T, p, ctx) => kitItem(T, ctx, { type: 'scaffold', min: [-p.w / 2, -p.d / 2], max: [p.w / 2, p.d / 2], h: p.h, net: p.net }) },

  // ── 道路地坪 ──
  { id: 'road', name: '街道（路面＋人行道）', cat: 'ground', era: ['any'], year: '', note: '一段直路：路面寬、人行道寬可調（拍攝用的「街寬」）。現代柏油可加標線。',
    params: { length: R(10, 300, 5, 80, '長度', 'm'), width: R(3, 40, 0.5, 10, '路面寬', 'm'), walk: R(0, 8, 0.5, 2, '人行道寬', 'm'), surface: S([['dirt', '泥土'], ['gravel', '碎石'], ['asphalt', '柏油'], ['pavers', '石板'], ['concrete', '水泥']], 'dirt', '路面'), lines: B(false, '車道標線') },
    build(T, p) {
      const t = tools(T), g = new T.Group(), L = p.length, W = p.width;
      const road = t.plane(g, surfaceMat(T, t, p.surface, W, L), W, L, 0.03); road.material.polygonOffset = true; road.material.polygonOffsetFactor = -1;
      if (p.walk > 0) for (const s of [-1, 1]) { t.box(g, surfaceMat(T, t, 'concrete', p.walk, L), s * (W / 2 + p.walk / 2), 0, 0, p.walk, 0.16, L); t.box(g, t.mat('#9d998f'), s * (W / 2 + 0.06), 0, 0, 0.12, 0.18, L); }
      if (p.lines) { const m = t.mat('#ece9df', { roughness: 0.6 }); for (let z = -L / 2 + 2; z < L / 2 - 2; z += 9) t.plane(g, m, 0.15, 4.5, 0.045, 0, z + 2.25); for (const s of [-1, 1]) t.plane(g, t.mat('#e8c04a', { roughness: 0.6 }), 0.12, L, 0.045, s * (W / 2 - 0.4)); }
      return g;
    } },
  { id: 'plaza', name: '廣場地坪', cat: 'ground', era: ['any'], year: '', note: '一塊方形地坪（站前廣場、廟埕、空地）。',
    params: { w: R(5, 200, 1, 40, '寬', 'm'), d: R(5, 200, 1, 30, '深', 'm'), surface: S([['dirt', '泥土'], ['pavers', '石板'], ['concrete', '水泥'], ['asphalt', '柏油'], ['grass', '草地'], ['terrazzo', '磨石子']], 'pavers', '鋪面') },
    build(T, p) { const t = tools(T), g = new T.Group(); const o = t.plane(g, surfaceMat(T, t, p.surface, p.w, p.d), p.w, p.d, 0.025); o.material.polygonOffset = true; o.material.polygonOffsetFactor = -2; return g; } },
  { id: 'rail', name: '鐵軌（窄軌 1067 mm）', cat: 'ground', era: ['japan', 'postwar', 'now'], year: '1908–', note: '碎石道床、枕木、雙軌。',
    params: { length: R(10, 300, 5, 60, '長度', 'm'), tracks: R(1, 4, 1, 1, '股數'), sleeper: S([['wood', '木枕'], ['concrete', '水泥枕']], 'wood', '枕木') },
    build(T, p) {
      const t = tools(T), g = new T.Group(), L = p.length, ballast = t.mat('#8a8173'), steel = t.mat('#5b5650', { metalness: 0.6, roughness: 0.4 }), sl = t.mat(p.sleeper === 'wood' ? '#6e5743' : '#a8a397');
      for (let k = 0; k < p.tracks; k++) {
        const x = (k - (p.tracks - 1) / 2) * 4.2; t.box(g, ballast, x, 0, 0, 3.2, 0.25, L);
        const im = new T.InstancedMesh(t.geo.box, sl, Math.floor(L / 0.6)), o = new T.Object3D();
        for (let i = 0; i < im.count; i++) { o.position.set(x, 0.3, -L / 2 + 0.3 + i * 0.6); o.scale.set(2.1, 0.12, 0.2); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }
        im.castShadow = im.receiveShadow = true; g.add(im);
        for (const s of [-1, 1]) t.box(g, steel, x + s * 0.57, 0.36, 0, 0.07, 0.14, L);
      }
      return g;
    } },
  { id: 'paddy', name: '稻田（水田）', cat: 'nature', era: ['qing', 'japan', 'postwar'], year: '', note: '一方水田，田埂與秧苗列。府城外、臺北盆地早期的田野。',
    params: { w: R(10, 200, 5, 40, '寬', 'm'), d: R(10, 200, 5, 30, '深', 'm'), stage: S([['water', '灌水插秧'], ['green', '青苗'], ['gold', '黃熟']], 'green', '時節') },
    build(T, p) {
      const t = tools(T), g = new T.Group(), col = { water: '#7d9a92', green: '#7f9a4c', gold: '#c3a752' }[p.stage];
      t.plane(g, t.mat('#6d6a52'), p.w, p.d, 0.02); t.plane(g, t.mat(col, { roughness: p.stage === 'water' ? 0.15 : 0.95, metalness: p.stage === 'water' ? 0.1 : 0 }), p.w - 0.8, p.d - 0.8, 0.05);
      if (p.stage !== 'water') { const m = t.mat(p.stage === 'gold' ? '#b89a46' : '#6f8d3f'), n = Math.floor((p.w - 1) / 0.6), im = new T.InstancedMesh(t.geo.box, m, n), o = new T.Object3D(); for (let i = 0; i < n; i++) { o.position.set(-p.w / 2 + 0.7 + i * 0.6, 0.18, 0); o.scale.set(0.22, p.stage === 'gold' ? 0.4 : 0.26, p.d - 1.2); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } im.receiveShadow = true; g.add(im); }
      for (const [x, z, w, d] of [[0, -p.d / 2, p.w, 0.5], [0, p.d / 2, p.w, 0.5], [-p.w / 2, 0, 0.5, p.d], [p.w / 2, 0, 0.5, p.d]]) t.box(g, t.mat('#8a7d5c'), x, 0, z, w, 0.22, d);
      return g;
    } },
  { id: 'water', name: '河道／護城河', cat: 'nature', era: ['any'], year: '', note: '一段水道：水面與兩側土堤或石砌護岸。',
    params: { length: R(10, 300, 5, 60, '長度', 'm'), width: R(2, 60, 1, 10, '水面寬', 'm'), bank: S([['earth', '土堤'], ['stone', '石砌']], 'stone', '護岸'), color: C('#5f7d78', '水色') },
    build(T, p) {
      const t = tools(T), g = new T.Group(); t.plane(g, new T.MeshStandardMaterial({ color: p.color, roughness: 0.08, metalness: 0.2 }), p.width, p.length, -0.25);
      for (const s of [-1, 1]) t.box(g, t.mat(p.bank === 'stone' ? '#9a948a' : '#7e7356'), s * (p.width / 2 + 0.4), -1, 0, 0.8, 1.15, p.length);
      t.plane(g, t.mat('#4e5450'), p.width, p.length, -0.9); return g;
    } },
  { id: 'tree', name: '行道樹', cat: 'nature', era: ['any'], year: '', note: '闊葉樹（年代場景 tree 圖項，葉片照片貼圖）。', params: { scale: R(0.5, 3, 0.1, 1.2, '大小') }, build: (T, p, ctx) => kitItem(T, ctx, { type: 'tree', at: [0, 0], scale: p.scale }) },
  { id: 'palm', name: '椰子樹', cat: 'nature', era: ['japan', 'postwar', 'now'], year: '', note: '大王椰子（日治以來的站前、官署行道樹）。', params: { scale: R(0.5, 2.5, 0.1, 1.2, '大小') }, build: (T, p, ctx) => kitItem(T, ctx, { type: 'tree', at: [0, 0], scale: p.scale, palm: true }) },
  { id: 'fountain', name: '噴水池', cat: 'nature', era: ['japan', 'postwar'], year: '', note: '六角噴水池（臺中站前、臺北站前都有過）。', params: { r: R(2, 10, 0.5, 4, '半徑', 'm'), sides: R(4, 12, 1, 6, '邊數'), jet: B(true, '水柱') }, build: (T, p, ctx) => kitItem(T, ctx, { type: 'fountain', at: [0, 0], r: p.r, sides: p.sides, jet: p.jet }) },

  // ── 街道道具 ──
  { id: 'lamp', name: '路燈', cat: 'prop', era: ['japan', 'postwar', 'now'], year: '', note: '夜晚會亮。日治鑄鐵燈柱（球形燈罩）或現代 LED 燈桿。',
    params: { style: S([['showa', '日治鑄鐵燈'], ['modern', '現代燈桿']], 'showa', '樣式'), h: R(3, 12, 0.5, 4.5, '高度', 'm'), warm: C('#ffcf8a', '燈色') },
    build(T, p) {
      const t = tools(T), g = new T.Group(), iron = t.mat('#33352f', { metalness: 0.5, roughness: 0.5 }), H = p.h;
      const glow = new T.MeshStandardMaterial({ color: '#fff6e0', emissive: p.warm, emissiveIntensity: 0, roughness: 0.3 });
      if (p.style === 'showa') { t.cyl(g, iron, 0, 0, 0, 0.16, 0.5); t.cyl(g, iron, 0, 0.5, 0, 0.07, H - 0.9); t.cyl(g, iron, 0, H - 0.45, 0, 0.13, 0.12); const b = t.put(g, t.geo.ball, glow, 0, H - 0.05, 0, 0.32, 0.36, 0.32); b.castShadow = false; t.cyl(g, iron, 0, H + 0.28, 0, 0.1, 0.1); }
      else { t.cyl(g, t.mat('#8d918f', { metalness: 0.6, roughness: 0.4 }), 0, 0, 0, 0.09, H); t.beam(g, t.mat('#8d918f', { metalness: 0.6 }), [0, H - 0.1, 0], [0, H, 1.6], 0.05); const b = t.box(g, glow, 0, H - 0.12, 1.7, 0.3, 0.1, 0.7); b.castShadow = false; }
      const light = new T.PointLight(p.warm, 0, 22, 1.6); light.position.set(0, H - 0.2, p.style === 'showa' ? 0 : 1.7); g.add(light);
      g.userData.nightLight = { light, glow, power: 18 };
      return g;
    } },
  { id: 'pole', name: '電線桿', cat: 'prop', era: ['japan', 'postwar', 'now'], year: '', note: '木桿（日治）或水泥桿，橫擔與礙子。', params: { kind: S([['wood', '木桿'], ['concrete', '水泥桿']], 'wood', '材質'), h: R(5, 14, 0.5, 8, '高度', 'm') },
    build(T, p) { const t = tools(T), g = new T.Group(), m = t.mat(p.kind === 'wood' ? '#5f4b38' : '#b3afa5'); t.cyl(g, m, 0, 0, 0, 0.13, p.h); for (const y of [p.h - 0.6, p.h - 1.3]) { t.box(g, m, 0, y, 0, 1.8, 0.1, 0.1); for (const x of [-0.75, -0.25, 0.25, 0.75]) t.cyl(g, t.mat('#e8e4d8', { roughness: 0.3 }), x, y + 0.1, 0, 0.04, 0.12); } return g; } },
  { id: 'rickshaw', name: '人力車', cat: 'prop', era: ['japan'], year: '1900s–1950s', note: '日治站前排班的人力車。', params: { hood: B(true, '車篷'), seat: C('#824a3e', '座墊') },
    build(T, p) {
      const t = tools(T), g = new T.Group(), wood = t.mat('#74583d'), rim = t.mat('#474840', { metalness: 0.3 });
      for (const s of [-1, 1]) { const w = new T.Mesh(new T.TorusGeometry(0.62, 0.035, 6, 28), rim); w.rotation.y = Math.PI / 2; w.position.set(s * 0.69, 0.63, 0); w.castShadow = true; g.add(w); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 6; t.beam(g, t.mat('#958b74'), [s * 0.69, 0.63 + Math.sin(a) * 0.6, Math.cos(a) * 0.6], [s * 0.69, 0.63 - Math.sin(a) * 0.6, -Math.cos(a) * 0.6], 0.012); } t.beam(g, wood, [s * 0.5, 0.64, -0.4], [s * 0.45, 0.78, 2.6], 0.045); }
      t.box(g, t.mat(p.seat), 0, 0.85, -0.05, 1.0, 0.18, 0.7); t.box(g, t.mat(p.seat), 0, 0.95, -0.4, 1.0, 0.65, 0.12); t.box(g, wood, 0, 0.7, 0.45, 0.9, 0.06, 0.6);
      if (p.hood) { const hood = new T.Mesh(new T.CylinderGeometry(0.6, 0.6, 1.05, 14, 1, true, 0, Math.PI), t.mat('#2f2c28', { side: T.DoubleSide })); hood.rotation.z = Math.PI / 2; hood.rotation.y = Math.PI / 2; hood.position.set(0, 1.4, -0.35); hood.scale.set(1, 1, 0.8); hood.castShadow = true; g.add(hood); }
      return g;
    } },
  { id: 'car', name: '汽車', cat: 'prop', era: ['postwar', 'now'], year: '', note: '轎車量體（年代場景 car 圖項）。', params: { color: C('#3a3f44', '車色') }, build: (T, p, ctx) => kitItem(T, ctx, { type: 'car', at: [0, 0], color: p.color }) },
  { id: 'bus', name: '公車／客運', cat: 'prop', era: ['postwar', 'now'], year: '', note: '大客車量體。', params: { color: C('#3f6f8a', '車色') }, build: (T, p, ctx) => kitItem(T, ctx, { type: 'car', at: [0, 0], color: p.color, bus: true }) },
  { id: 'vsign', name: '直式招牌', cat: 'prop', era: ['japan', 'postwar', 'now'], year: '', note: '直立的店招（年代場景 sign 圖項）。', params: { text: TXT('旅社', '文字', 8), h: R(1, 6, 0.25, 3, '高度', 'm'), color: C('#7a2a22', '底色'), ink: C('#f3ecd8', '字色'), y: R(2, 20, 0.5, 5, '離地', 'm') },
    build: (T, p, ctx) => kitItem(T, ctx, { type: 'sign', at: [0, 0], text: p.text || '　', h: p.h, y: p.y, color: p.color, ink: p.ink }) },
  { id: 'statue', name: '銅像台座', cat: 'prop', era: ['japan', 'postwar'], year: '', note: '廣場中央的銅像與台座（年代場景 statue 圖項）。', params: { h: R(3, 14, 0.5, 7, '高度', 'm') }, build: (T, p, ctx) => kitItem(T, ctx, { type: 'statue', at: [0, 0], h: p.h }) },
  { id: 'crate', name: '方塊（自由道具）', cat: 'prop', era: ['any'], year: '', note: '可改尺寸與顏色的方塊：攤車、貨箱、圍籬、遮擋物都能先用它代替。', params: { w: R(0.2, 20, 0.1, 1.2, '寬', 'm'), h: R(0.2, 20, 0.1, 1, '高', 'm'), d: R(0.2, 20, 0.1, 1.2, '深', 'm'), color: C('#a08360', '顏色') },
    build(T, p) { const t = tools(T), g = new T.Group(); t.box(g, t.mat(p.color), 0, 0, 0, p.w, p.h, p.d); return g; } },

  // ── 人物 ──
  { id: 'standin', name: '演員站位', cat: 'people', era: ['any'], year: '', note: '走位用的替身：身高可調，頭頂有名牌、腳下有朝向箭頭。對鏡頭景別、視線最方便。',
    params: { label: TXT('A', '名牌', 6), h: R(1, 2.1, 0.01, 1.7, '身高', 'm'), color: C('#d2573c', '顏色') },
    build(T, p) {
      const t = tools(T), g = new T.Group(), m = t.mat(p.color, { roughness: 0.6 }), H = p.h;
      const body = new T.Mesh(new T.CapsuleGeometry(H * 0.13, H * 0.5, 6, 14), m); body.position.y = H * 0.13 + H * 0.25 + 0.02; body.castShadow = true; g.add(body);
      t.put(g, t.geo.ball, m, 0, H - H * 0.07, 0, H * 0.075, H * 0.085, H * 0.075);
      t.box(g, t.mat('#f4efe2'), 0, H * 0.82, H * 0.06, H * 0.1, H * 0.03, H * 0.05);
      const arrow = new T.Mesh(new T.ConeGeometry(0.18, 0.5, 3), t.mat('#f4efe2')); arrow.rotation.x = Math.PI / 2; arrow.position.set(0, 0.04, 0.55); arrow.scale.set(1, 1, 0.15); g.add(arrow);
      const c = document.createElement('canvas'); c.width = 256; c.height = 96; const x = c.getContext('2d'); x.fillStyle = p.color; x.fillRect(0, 0, 256, 96); x.fillStyle = '#fff'; x.font = 'bold 64px "Noto Sans TC",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(p.label || '', 128, 50);
      const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthTest: false })); s.scale.set(0.8, 0.3, 1); s.position.y = H + 0.35; s.userData.editorOnly = true; g.add(s);
      return g;
    } },
  { id: 'lead3d', name: '固定主角（3D 換裝）', cat: 'people', era: ['any'], year: '', note: '影片固定主角的 3D 替身（cast.json）：依這一鏡的年代自動換上那個年代的衣服（小臺換學生服），也能選穿越版或指定年代。服裝件與衣櫥、街景行人同一套。',
    params: { lead: S(LEADS, 'xiaotai', '主角'), look: S(LEAD_LOOKS, 'auto', '服裝'), pose: S([['stand', '站著'], ['walk', '原地走路']], 'stand', '動作') },
    build: (T, p, ctx) => leadFigure(T, p, ctx) },
  { id: 'crowd-era', name: '行人（依年代換裝）', cat: 'people', era: ['any'], year: '', note: '一群會走路的路人，衣服從臺灣年代衣櫥挑：清末長袍辮子、日治摩登旗袍西裝、戰時もんぺ、戰後白衣黑裙…「依這一鏡年代」會跟著鏡頭年代換。',
    params: { era: S(CROWD_ERAS, 'auto', '年代'), count: R(4, 60, 1, 16, '人數'), w: R(4, 60, 1, 14, '範圍寬', 'm'), d: R(4, 60, 1, 10, '範圍深', 'm'), seed: R(1, 99, 1, 3, '換一批') },
    build: (T, p, ctx) => eraCrowd(T, p, ctx) },
  { id: 'crowd-old', name: '行人（日治街頭）', cat: 'people', era: ['japan'], year: '1930s', note: '首頁街景同一套會走路的行人（pedestrians.js），播放鏡頭時跟著動。', origin: { href: './?place=taipei', label: '臺北車站' }, params: {},
    build: T => crowd(T, false, 'taipei-early') },
  { id: 'crowd-now', name: '行人（現代街頭）', cat: 'people', era: ['now'], year: '今', note: '現代裝扮的行人群，播放鏡頭時跟著動。', origin: { href: './?place=kaohsiung', label: '高雄車站' }, params: {},
    build: T => crowd(T, true, 'kaohsiung') },
];

// ── 年代換裝人物（src/shared/outfits.js）──
let castP = null;
const castData = () => (castP ||= Promise.all([fetch('data/cast.json').then(r => r.json()), fetch('data/wardrobe.json').then(r => r.json())]).catch(() => [null, null]));
const yearOf = ctx => { try { return String(ctx?.year?.() ?? ''); } catch { return ''; } };
const crowdYear = y => { const n = parseInt(y, 10); return !Number.isFinite(n) || n >= 1970 ? 'now' : String(n); };
function animateBy(holder, c) {   // 片場給的是時間（播放時為鏡頭時間），換成每幀間隔
  let last = null; holder.userData.animate = t => { const dt = last == null ? 0 : Math.min(0.1, Math.abs(t - last)); last = t; c.update(dt); };
}
function leadFigure(T, p, ctx) {
  const holder = new T.Group(), placeholder = makeLook(MODERN_KITS[5], MODERN_PALETTES[1], Math.random, { exact: true });
  const c = createCrowd({ spots: [{ x: 0, z: 0, yaw: 0, walk: p.pose === 'walk' }], looks: [placeholder] });
  holder.add(c.group); animateBy(holder, c);
  castData().then(([cast, wardrobe]) => {
    if (!cast) return;
    const lookId = p.look === 'own' ? cast.leads.find(l => l.id === p.lead)?.looks.find(k => !k.auto)?.id : 'auto';
    const year = p.look === 'auto' ? yearOf(ctx) : p.look === 'own' ? '' : p.look;
    const L = leadLook(cast, wardrobe, p.lead, lookId, year); if (L) { c.dress([L]); holder.userData.look = L; }
  });
  return holder;
}
function eraCrowd(T, p, ctx) {
  const era = p.era === 'auto' ? crowdYear(yearOf(ctx)) : p.era, holder = new T.Group();
  const c = createCrowd({ zones: [{ x0: -p.w / 2, x1: p.w / 2, z0: -p.d / 2, z1: p.d / 2, y: 0 }], count: p.count, seed: p.seed, era, idle: 0.25 });
  holder.add(c.group); animateBy(holder, c); return holder;
}

function crowd(T, modern, city) {
  const c = window.makePedestrians(T, modern, city), h = centerOnGround(T, c.group, { keepY: true });
  h.userData.animate = t => c.update(t); return h;
}

// 年代場景（era-scene.js）的共用建構器：一個 kit 給整個建物庫用，材質會共用
function kitItem(T, ctx, it) { const g = new T.Group(); ctx.kit.add(g, it); return g; }

// ── AI 生成模型（tools/gen3d/import.mjs 登記在 gen-assets.json）──
for (const g of GEN.assets || []) ASSETS.push({ id: g.id, name: g.name, cat: g.cat || 'landmark', era: g.era, year: g.year || '', glb: g.glb, params: {},
  note: `由照片以 ${g.generator || 'AI'} 生成、再整理比例與面數的模型（品質依原照片而定）。${g.note || ''}出處：${g.source}。授權：${g.license || '限非商業使用'}。`, generated: true, license: g.license || '限非商業使用' });

export const assetById = Object.fromEntries(ASSETS.map(a => [a.id, a]));
/** 外部擴充：登記新圖項（同 id 會覆蓋） */
export function registerAsset(a) { if (!a?.id || (!a.build && !a.glb)) throw new Error('圖項需要 id 與 build 或 glb'); const i = ASSETS.findIndex(x => x.id === a.id); if (i >= 0) ASSETS[i] = a; else ASSETS.push(a); assetById[a.id] = a; }
/** 圖項參數：補上預設值、限制範圍 */
export function paramsOf(asset, raw = {}) {
  const out = {};
  for (const [k, d] of Object.entries(asset?.params || {})) {
    const v = raw[k];
    if (d.type === 'range') { const n = Number(v); out[k] = Number.isFinite(n) ? Math.min(d.max, Math.max(d.min, n)) : d.def; }
    else if (d.type === 'select') out[k] = d.options.some(o => o[0] === v) ? v : d.def;
    else if (d.type === 'bool') out[k] = typeof v === 'boolean' ? v : d.def;
    else if (d.type === 'color') out[k] = /^#[0-9a-f]{6}$/i.test(v) ? v : d.def;
    else out[k] = typeof v === 'string' ? v.slice(0, d.max || 20) : d.def;
  }
  return out;
}
/** 建物庫搜尋：文字比對名稱與說明，cat / era 篩選 */
export function filterAssets(list, { q = '', cat = '', era = '' } = {}) {
  const s = q.trim().toLowerCase();
  return list.filter(a => (!cat || a.cat === cat) && (!era || a.era.includes(era) || a.era.includes('any')) && (!s || (a.name + a.note + (a.year || '')).toLowerCase().includes(s)));
}
