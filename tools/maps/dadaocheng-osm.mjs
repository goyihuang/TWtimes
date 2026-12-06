// 讀 tools/maps/dadaocheng-osm.txt（大稻埕 OSM 摘錄，© OpenStreetMap contributors，ODbL）＋大稻埕場景共用的街道、地標位置。
// 給 tools/maps/dadaocheng-map.mjs（街區地圖）與 tools/eras/dadaocheng.mjs（年代資料）共用。
// 座標：臺北府城地圖本地公尺（原點 121.5128E、25.0412N，x 往東、z 往南），與 public/taipeicity-map.js 相同。
import { readFileSync } from 'node:fs';

export const ORIGIN = [121.5128, 25.0412], MX = 100850, MZ = 111320;
export const r2 = v => Math.round(v * 100) / 100;
export const L = ([lng, lat]) => [r2((lng - ORIGIN[0]) * MX), r2(-(lat - ORIGIN[1]) * MZ)];
export const hash = n => ((Math.sin(n * 12.9898) * 43758.5453) % 1 + 1) % 1;

export function readOsm() {
  const roads = [], buildings = [], parks = [];
  const lines = readFileSync(new URL('./dadaocheng-osm.txt', import.meta.url), 'utf8').split('\n');
  let n = 0;
  for (const line of lines) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [kind, name, info, coords] = line.split('|');
    const pts = []; let x = 0, z = 0;
    coords.trim().split(/\s+/).forEach((s, i) => { const [a, b] = s.split(',').map(Number); if (i === 0) { x = a; z = b; } else { x += a; z += b; } pts.push([x, z]); });
    n++;
    if (kind === 'b') { const [lv, h, type] = info.split('/'); buildings.push({ id: 'dd' + n, name, levels: +lv || 0, height: +h || 0, type: type || 'yes', points: pts }); }
    else if (kind === 'p' || kind.startsWith('l:')) parks.push({ name, kind, points: pts });
    else roads.push({ id: 'ddr' + n, name, type: kind, points: pts });
  }
  const byName = k => buildings.find(b => b.name === k)?.points;
  SITES.market = byName('永樂布業商場'); SITES.temple = byName('霞海城隍廟');
  return { roads, buildings, parks };
}

// 點到折線距離、折線上投影（回傳距離、沿線長度）
export function project(c, P) {
  let best = { d: Infinity, s: 0 }, acc = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz, l = Math.sqrt(l2) || 1;
    const t = Math.max(0, Math.min(1, ((c[0] - a[0]) * dx + (c[1] - a[1]) * dz) / (l2 || 1)));
    const d = Math.hypot(c[0] - a[0] - t * dx, c[1] - a[1] - t * dz);
    if (d < best.d) best = { d, s: acc + t * l };
    acc += l;
  }
  return best;
}
export const distToLine = (c, P) => project(c, P).d;

// 迪化街一段（永樂町通）：南京西路口往北過涼州街到 342 巷以北，OSM 中心線
export const DIHUA = [[-256, -1399], [-263, -1408], [-265, -1419], [-280, -1589], [-299, -1748], [-313, -1893], [-318, -1900], [-340, -2042], [-351, -2151], [-360, -2437]];
// 精緻段（立面店屋）：南京西路口以北到 312 巷以北，含永樂市場、霞海城隍廟，北段到老好（迪化街一段 300 號，約沿線 850 m、西側）
export const FOCUS = { from: 14, to: 930 };   // 沿 DIHUA 的長度（m）
// 地標位置（場景本地公尺）
export const SITES = {
  // market、temple 由 readOsm() 依名稱取 OSM 輪廓：永樂布業商場（1908 年市場同一塊地）、霞海城隍廟
  theatre: { at: [-352, -1508], size: [26, 34] },   // 永樂座：迪化街一段 46 巷內（約 25.05494N、121.50914E），量體示意
};
// 1930 年代不存在的路：環河快速道路、環河北路、堤外道路（戰後堤防與河濱新生地）
export const POSTWAR_ROAD = /環河|堤外|忠孝橋|匝道/;
export const WIDTH = { trunk: 18, primary: 14, secondary: 12, tertiary: 8, unclassified: 6, residential: 6, living_street: 5, pedestrian: 6, service: 4, trunk_link: 8 };
export const roadWidth = r => r.name === '迪化街一段' ? 10 : WIDTH[r.type] || 4;
// 1930 年代淡水河岸（示意 C）：貴德街（港町）西側是碼頭與河岸，戰後才築堤、填出環河道路。由南往北
export const BANK = [[-500, -1180], [-505, -1300], [-490, -1400], [-487, -1560], [-484, -1745], [-455, -1800], [-448, -1950], [-445, -2150], [-440, -2400]];
// 點在河岸線西側（河裡）
export const inRiver = ([x, z]) => { for (let i = 0; i < BANK.length - 1; i++) { const a = BANK[i], b = BANK[i + 1]; if (z <= a[1] && z >= b[1]) { const t = (z - a[1]) / (b[1] - a[1]); return x < a[0] + t * (b[0] - a[0]); } } return false; };
// 1930 年代港町與永樂町之間的河道（大稻埕舊排水溝渠）：依 1945 年航照（中研院臺北市百年歷史地圖）對位，
// 約在今西寧北路從南京西路往北到迪化街一段 72 巷一帶，戰後填平成路。由南往北；CANAL_W＝水面寬，CANAL_CORRIDOR＝含石岸與岸邊小路
// 南口（2026-12-06 使用者要接通淡水河）：沿南京西路南側往西出河，跨過貴德街（位置示意 C）
export const CANAL = [[-516, -1333], [-490, -1336], [-470, -1339], [-442, -1344], [-422, -1351], [-413, -1362], [-407, -1420], [-401, -1479], [-395, -1537], [-390, -1572], [-383, -1586]];
export const CANAL_W = 6, CANAL_CORRIDOR = 12;
export const inCanal = (c, pad = 0) => { const p = project(c, CANAL); return p.d < CANAL_CORRIDOR / 2 + pad; };

// ── 清末 1884（清法戰爭時）──依使用者提供的清末大稻埕地圖（授權未確認，只當對位參考）示意 C：
// 河岸比 1930 更貼近建昌街（貴德街）；今西寧北路一帶泥沙還沒淤積，水道更寬、更長，往北接到今民生西路以北，東邊田間還有幾個池塘
export const BANK_1884 = BANK.map(([x, z]) => [x + 12, z]);
export const inRiver1884 = ([x, z]) => { for (let i = 0; i < BANK_1884.length - 1; i++) { const a = BANK_1884[i], b = BANK_1884[i + 1]; if (z <= a[1] && z >= b[1]) { const t = (z - a[1]) / (b[1] - a[1]); return x < a[0] + t * (b[0] - a[0]); } } return false; };
// 兩端都接到淡水河（2026-12-06 使用者：水道要和淡水河連通，船運茶進出）：南口在建昌街南段（過街處架橋），北口在今民生西路以北
export const CANAL_1884 = [[-506, -1294], [-472, -1301], [-446, -1309], [-430, -1318], [-416, -1362], [-407, -1420], [-401, -1479], [-395, -1537], [-389, -1590], [-386, -1650], [-384, -1710], [-392, -1770], [-404, -1830], [-419, -1848], [-438, -1858], [-462, -1863]];
export const CANAL_1884_W = 11, CANAL_1884_CORRIDOR = 17;
export const PONDS_1884 = [
  { at: [-176, -1462], r: [15, 10] }, { at: [-150, -1655], r: [19, 12] }, { at: [-205, -1835], r: [12, 9] },
  { at: [-345, -1975], r: [10, 7] }, { at: [-330, -1440], r: [8, 6] },
  // 第二版（2026-12-06）：照清末地圖補上街區邊緣與田間更多不規則的埤塘（位置示意 C）
  { at: [-222, -1392], r: [16, 11] }, { at: [-120, -1560], r: [13, 9] }, { at: [-62, -1722], r: [17, 11] }, { at: [32, -1478], r: [12, 8] },
  { at: [-110, -1905], r: [14, 10] }, { at: [62, -1952], r: [18, 12] }, { at: [-248, -2100], r: [12, 8] }, { at: [-282, -2252], r: [15, 9] },
  { at: [-382, -1880], r: [9, 6] }, { at: [118, -1660], r: [11, 8] }, { at: [-20, -2200], r: [16, 10] },
];
// 埤塘外形：橢圓加上兩層起伏，不要每個都是正橢圓
export const pondRing = ({ at, r }, pad = 0, n = 28) => { const h = hash(at[0] * 3.1 + at[1]) * 6; return Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, k = 1 + .13 * Math.sin(3 * a + h) + .07 * Math.sin(5 * a + h * 2.3); return [r2(at[0] + Math.cos(a) * (r[0] * k + pad)), r2(at[1] + Math.sin(a) * (r[1] * k + pad))]; }); };
// 田間溝圳（由上游往下游），w＝水面寬：南邊一條從東邊田裡流進街尾埤塘；北邊一條橫過中北街注入淡水河；中間兩條串起埤塘
export const CREEKS_1884 = [
  { w: 4, points: [[150, -1600], [92, -1584], [40, -1542], [-10, -1524], [-60, -1492], [-118, -1458], [-170, -1428], [-206, -1404]] },
  { w: 5, points: [[140, -2100], [82, -2062], [22, -2040], [-40, -2002], [-110, -1986], [-180, -1990], [-250, -1980], [-310, -1975], [-370, -1984], [-450, -1995]] },
  { w: 3, points: [[-62, -1710], [-86, -1650], [-118, -1570], [-120, -1520], [-118, -1458]] },
  { w: 3, points: [[62, -1940], [30, -1880], [-20, -1820], [-50, -1735]] },
];
// 田間灌溉小溝（只是窄水面）
export const DITCHES_1884 = [[[-40, -1530], [-40, -1990]], [[80, -1590], [80, -2055]], [[140, -1610], [140, -2090]]];
// 中北街（今迪化街）以東七十公尺的後街，和串起兩街、通到水道與河邊的小巷（清末地圖上街廓比今天密，位置示意 C）
export const dihuaX = z => { const P = [[-256, -1399], [-263, -1408], [-265, -1419], [-280, -1589], [-299, -1748], [-313, -1893], [-318, -1900], [-340, -2042], [-351, -2151], [-360, -2437]];
  if (z >= P[0][1]) return P[0][0]; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1]; if (z <= a[1] && z >= b[1]) return a[0] + (z - a[1]) / (b[1] - a[1]) * (b[0] - a[0]); } return P.at(-1)[0]; };
export const BACK_1884 = [[-198, -1455], [-210, -1589], [-229, -1748], [-238, -1840]];
export const backX = z => { const P = BACK_1884; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1]; if (z <= a[1] && z >= b[1]) return a[0] + (z - a[1]) / (b[1] - a[1]) * (b[0] - a[0]); } return null; };
const lane = (name, x0, x1, z) => ({ id: 'q84-' + name + z, name, type: 'lane', width: 4, points: [[r2(x0), z], [r2(x1), z]], layer: '1884' });
export const ROADS_1884 = [
  { id: 'q84-back', name: '後街', type: 'lane', width: 5, points: BACK_1884, layer: '1884' },
  ...[-1470, -1530, -1650, -1700, -1790].map(z => lane('清末東巷', dihuaX(z) + 5, backX(z), z)),
  ...[-1665, -1705].map(z => lane('清末西巷', dihuaX(z) - 5, -388, z)),
  ...[-2050, -2112, -2165].map(z => lane('清末北巷', -425, dihuaX(z) + 34, z)),
];
// 田中的三合院農家（正身朝南、兩側護龍）與屋後竹圍
export const FARMS_1884 = [[-150, -1500], [-20, -1600], [40, -1700], [-150, -1780], [0, -1850], [100, -1800], [-170, -2050], [-60, -2120], [50, -2150], [110, -1500], [-90, -1380], [-200, -2190]];
// 河邊的木棧碼頭（渡頭）：x＝岸邊，z
export const PIERS_1884 = [[-476, -1420], [-475, -1500], [-474, -1600], [-472, -1690], [-436, -1940], [-434, -2050], [-433, -2112]];
// 清末已有的街：南街／中北街（今迪化街一段）、建昌街（今貴德街）與兩街之間通往河邊的小巷
export const QING_ROAD = /^(迪化街一段|貴德街)$|^迪化街一段\d+巷$/;
// 老好（迪化街一段 300 號，2027/1 聯展場地）：280 巷與 312 巷之間的西側（示意 C，門牌位置未逐戶核對）
export const LAOHAO = { s: 852, side: -1 };
