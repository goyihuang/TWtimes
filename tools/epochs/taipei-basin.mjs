// 產生 public/data/epochs/taipei-basin.json（臺北盆地與府城：康熙臺北湖 → 湖退開墾 → 府城六時代 → 今，全在同一個鳥瞰視角）。執行：node tools/epochs/taipei-basin.mjs
// 康熙臺北湖一代沿用 tools/epochs/taipei-lake.json（手寫資料），其餘各代由本檔產生。
// 城門位置、立面方位取 OSM 城門輪廓外接矩形；城牆走向依拆城後的三線道（今中華路、忠孝西路、中山南路、愛國西路）。
// 城門模型：tools/blender/taipei_gates.py → public/models/tpe-gate-*.glb。時代層格式見 docs/epochs.md。
import { writeFileSync, readFileSync } from 'node:fs';
import { QING_STREETS, QING_PATHS, QING_COMPOUNDS, QING_FARMS, QING_PONDS } from '../maps/taipei-qing.mjs';
const LAKE = JSON.parse(readFileSync(new URL('./taipei-lake.json', import.meta.url)));

const r6 = x => Math.round(x * 1e6) / 1e6;
const M_LAT = 110574, M_LNG = 111320 * Math.cos(25.04 * Math.PI / 180);
// 以某點為原點、東／北公尺位移
const off = ([lng, lat], e, n) => [r6(lng + e / M_LNG), r6(lat + n / M_LAT)];
const dist = (a, b) => Math.hypot((b[0] - a[0]) * M_LNG, (b[1] - a[1]) * M_LAT);
const bearing = (a, b) => Math.atan2((b[1] - a[1]) * M_LAT, (b[0] - a[0]) * M_LNG) * 180 / Math.PI;   // 由東往北（度）

// ── 城門（OSM：北門 way 238316480、東門 209580573、南門 245993047、小南門 246651384；西門依「臺北府城西門（寶成門）原址」node 5173474719）──
// rot：立面長軸方位（度，由東往北），模型正面（本地 -z）朝城外；size：城台寬×深（m）
const G = {
  bei:  { at: [121.511224, 25.047729], rot: -15, size: [15.0, 11.4], name: '北門・承恩門' },
  dong: { at: [121.517677, 25.039024], rot: -105, size: [17.6, 13.5], name: '東門・景福門' },
  nan:  { at: [121.515021, 25.035126], rot: 172, size: [21.0, 15.0], name: '南門・麗正門', clear: [34, 20] },
  xnan: { at: [121.508085, 25.036910], rot: 155, size: [13.5, 12.5], name: '小南門・重熙門' },
  xi:   { at: [121.508540, 25.042110], rot: 75, size: [17.0, 13.0], name: '西門・寶成門' },
};
// 城門本地座標（u 沿立面、v 朝城外，公尺）→ [經度, 緯度]
const GP = (g, u, v) => { const t = g.rot * Math.PI / 180; return off(g.at, u * Math.cos(t) - v * Math.sin(t), u * Math.sin(t) + v * Math.cos(t)); };
const gate = (k, url, label = true) => ({ type: 'model', url: `models/${url}.glb`, at: G[k].at, rot: G[k].rot, ...(label ? { name: G[k].name, labelLift: 26 } : {}) });
const CLEAR = Object.values(G).filter(g => g !== G.xi).map(g => ({ at: g.at, size: g.clear || [g.size[0] + 6, g.size[1] + 6], rot: g.rot }));

// ── 城牆：從西北角順時針，經過五座城門 ──
const NW = [121.50985, 25.04800], NE = [121.51945, 25.04565], SE = [121.51672, 25.03488], SW = [121.50695, 25.03735];
const WALL = [NW, G.bei.at, [121.5150, 25.04680], NE, [121.51860, 25.04270], G.dong.at, [121.51700, 25.03650], SE, G.nan.at, [121.51080, 25.03570], G.xnan.at, SW, G.xi.at];
const WEST = [SW, G.xi.at, NW];                                    // 1900 年先拆的西側城牆
const REST = [NW, G.bei.at, [121.5150, 25.04680], NE, [121.51860, 25.04270], G.dong.at, [121.51700, 25.03650], SE, G.nan.at, [121.51080, 25.03570], G.xnan.at, SW];
// 鳥瞰距離 1.5 公里以上：牆身用淺石色、牆頂深色，寬度放大到 6 m 才看得出輪廓（實寬約 3.8 m）
const wall = (path, closed) => ({ type: 'wall', path, closed, height: 4.8, width: 6, color: '#c2b8a3', cap: '#6e665a' });
// 護城河：城牆外約 14 m
const cx = WALL.reduce((a, p) => a + p[0], 0) / WALL.length, cy = WALL.reduce((a, p) => a + p[1], 0) / WALL.length;
const outward = (p, m) => { const e = (p[0] - cx) * M_LNG, n = (p[1] - cy) * M_LAT, d = Math.hypot(e, n); return off(p, e / d * m, n / d * m); };
const moat = (path, closed) => ({ type: 'road', path: closed ? [...path, path[0]].map(p => outward(p, 14)) : path.map(p => outward(p, 14)), width: 12, color: '#4a6f78', lift: 0.06 });
// 甕城：城門外的半圓小城（北門、東門照片可見）
const weng = (g, depth, half) => ({ type: 'wall', path: [GP(g, -g.size[0] / 2 - 1, 1), GP(g, -half, depth * 0.75), GP(g, -half * 0.55, depth), GP(g, half * 0.55, depth), GP(g, half, depth * 0.75), GP(g, g.size[0] / 2 + 1, 1)], height: 4.6, width: 3.2, color: '#968c7b', cap: '#7a7163' });

// 三線道：城牆原址的林蔭大道（兩排行道樹）
const along = (path, closed, step, side) => {
  const P = closed ? [...path, path[0]] : path, out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], L = dist(a, b), n = Math.max(1, Math.round(L / step)), t = bearing(a, b) * Math.PI / 180;
    for (let k = 0; k < n; k++) { const p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]; out.push(off(p, -Math.sin(t) * side, Math.cos(t) * side)); }
  }
  // 城門處留空
  return out.filter(p => Object.values(G).every(g => dist(p, g.at) > 22));
};
const RING = [...WALL];
const sanxian = (color) => [
  { type: 'road', path: [...RING, RING[0]], width: 40, color, lift: 0.08 },
  { type: 'trees', points: along(RING, true, 14, 9), size: 0.9, color: '#5d7a45', seed: 3 },
  { type: 'trees', points: along(RING, true, 14, -9), size: 0.9, color: '#5d7a45', seed: 4 },
];

// 城內、城外聚落（固定亂數示意）
const SETTLE = (seed, polygon, count, o = {}) => ({ type: 'settlement', seed, count, polygon, angle: o.angle ?? -15, size: o.size || [10, 17], height: o.height || [3.5, 6], wall: o.wall || '#cdbb9c', roof: o.roof || '#8c4f3a' });
const MANKA = [[121.4945, 25.042], [121.5045, 25.0415], [121.505, 25.0335], [121.4985, 25.03], [121.493, 25.0335]];
const DADAO_EARLY = [[121.5080, 25.0580], [121.5115, 25.0580], [121.5118, 25.0545], [121.5083, 25.0543]];   // 1853 剛建街的大稻埕（今迪化街南段一帶）
const DADAO = [[121.5065, 25.064], [121.5135, 25.064], [121.514, 25.053], [121.5075, 25.0525]];
const towns = [SETTLE(23, MANKA, 620, { angle: 5, wall: '#cdb898', roof: '#874a35' }), SETTLE(24, DADAO, 560, { angle: 0, wall: '#cfbb98', roof: '#8a4c36' })];
// 城內配置：依府城復原模型（tools/maps/taipei-qing.mjs）——街屋只沿西門街、北門街、府前街等西北半部街道連棟，東南多為水田與零星農舍
const hsh = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const inComp = p => QING_COMPOUNDS.some(k => { const t = k.rot * Math.PI / 180, dx = (p[0] - k.at[0]) * M_LNG, dz = (p[1] - k.at[1]) * M_LAT, u = dx * Math.cos(t) + dz * Math.sin(t), v = -dx * Math.sin(t) + dz * Math.cos(t); return Math.abs(u) < k.w / 2 + 4 && Math.abs(v) < k.d / 2 + 4; });
const nearGate = p => Object.values(G).some(g => dist(p, g.at) < 34);
const qingTown = (grow = 1, roof = '#8c4f3a') => {
  const rows = [], halls = [], farms = []; let n = 0;
  for (const [, path, dens] of QING_STREETS) for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], L = dist(a, b), t = bearing(a, b), tr = t * Math.PI / 180, m = Math.floor(L / 6.5);
    for (let k = 0; k < m; k++) for (const side of [-1, 1]) {
      n++; const f = (k + 0.5) / m, depth = 11 + hsh(n) * 6, c = off([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], -Math.sin(tr) * side * (3.5 + depth / 2), Math.cos(tr) * side * (3.5 + depth / 2));
      if (nearGate(c) || inComp(c) || hsh(n + 7) > dens * grow * 0.93) continue;
      rows.push({ at: c, size: [6, Math.round(depth * 10) / 10, Math.round((3.6 + hsh(n + 3) * 2.2) * 10) / 10], rot: Math.round(t * 10) / 10 });
    }
  }
  for (const k of QING_COMPOUNDS) {
    const t = k.rot * Math.PI / 180, P = (u, v) => off(k.at, u * Math.cos(t) - v * Math.sin(t), u * Math.sin(t) + v * Math.cos(t)), rot = Math.round((k.rot + 90) * 10) / 10;
    // 院落：沿深度方向（v）由南往北 前門、中堂、正堂，兩側廂房
    halls.push({ at: P(0, -k.d * 0.42), size: [k.w * 0.5, 5, 4.2], rot: k.rot, name: k.name, labelLift: 10 });
    halls.push({ at: P(0, -k.d * 0.05), size: [k.w * 0.62, 9, 5.4], rot: k.rot });
    halls.push({ at: P(0, k.d * 0.33), size: [k.w * 0.72, 10, 6.4], rot: k.rot });
    halls.push({ at: P(-k.w * 0.4, 0), size: [k.d * 0.6, 5, 4], rot });
    halls.push({ at: P(k.w * 0.4, 0), size: [k.d * 0.6, 5, 4], rot });
  }
  QING_FARMS.forEach((p, i) => { farms.push({ at: p, size: [12, 7, 3.6], rot: -14 }); farms.push({ at: off(p, 8, -6), size: [7, 6, 3.2], rot: 76 }); });
  return [
    ...QING_PONDS.map(o => ({ type: 'surface', ellipse: { at: o.at, r: o.r, rot: -14 }, color: '#5f8088', water: true, lift: 0.15 })),
    ...QING_PATHS.map(([, path]) => ({ type: 'road', path, width: 3.5, color: '#bfae88', lift: 0.1 })),
    ...QING_STREETS.map(([, path]) => ({ type: 'road', path, width: 7, color: '#b3a48a', lift: 0.12 })),
    { type: 'buildings', wall: '#cdbb9c', roof, roofType: 'gable', face: 'none', items: rows },
    { type: 'buildings', wall: '#d8cbb2', roof: '#9a3f2c', roofType: 'hip', face: 'none', items: halls },
    { type: 'buildings', wall: '#c9b48e', roof: '#8a7a5a', roofType: 'gable', face: 'none', items: farms },
  ];
};
const labels = (extra = []) => [
  { type: 'label', at: [121.5132, 25.0414], text: '臺北府城', kind: 'city', lift: 70 },
  { type: 'label', at: [121.4995, 25.0372], text: '艋舺', kind: 'city', lift: 45 },
  { type: 'label', at: [121.5100, 25.0590], text: '大稻埕', kind: 'city', lift: 45 },
  { type: 'label', at: [121.4985, 25.0500], text: '淡水河', kind: 'town', lift: 20 },
  ...extra,
];

// ── 忠孝橋臺北端引道（1977–2016）：沿忠孝西路架高，在北門兩側分岔落地（示意）──
const deck = (path, h0, h1, width = 12) => {
  const items = [], piers = [];
  const segs = []; let total = 0; for (let i = 0; i < path.length - 1; i++) { const L = dist(path[i], path[i + 1]); segs.push([path[i], path[i + 1], total, L]); total += L; }
  for (const [a, b, s0, L] of segs) {
    const n = Math.max(1, Math.round(L / 10)), rot = Math.round(bearing(a, b) * 10) / 10;
    for (let k = 0; k < n; k++) {
      const m = [r6(a[0] + (b[0] - a[0]) * (k + 0.5) / n), r6(a[1] + (b[1] - a[1]) * (k + 0.5) / n)], s = (s0 + L * (k + 0.5) / n) / total, h = h0 + (h1 - h0) * s;
      if (h > 0.6) items.push({ at: m, size: [L / n + 0.6, width, 1.2], rot, lift: Math.round(h * 10) / 10 });
      if (h > 3 && k % 3 === 1) piers.push({ at: m, size: [1.8, width * 0.55, Math.round(h * 10) / 10], rot });
    }
  }
  return [{ type: 'buildings', wall: '#8f8c84', roof: '#b9b5ab', face: 'none', items }, { type: 'buildings', wall: '#9c998f', roof: '#9c998f', face: 'none', items: piers }];
};
const RAMP_MAIN = [[121.5040, 25.04852], [121.5070, 25.04836], [121.5098, 25.04822]];
const RAMP_A = [[121.5098, 25.04822], [121.51112, 25.04818], [121.51180, 25.04790], [121.51240, 25.04754], [121.51330, 25.04730], [121.51420, 25.04708]];
const RAMP_B = [[121.5098, 25.04822], [121.51030, 25.04760], [121.51080, 25.04715], [121.51140, 25.04690], [121.51200, 25.04670]];
const ramps = [...deck(RAMP_MAIN, 9, 9), ...deck(RAMP_A, 9, 0, 10), ...deck(RAMP_B, 9, 0, 9)];

const GATE_SRC = '城門外形：本專案 Blender 依照片重建（tools/blender/taipei_gates.py）；城台平面取 OSM 輪廓，高度依照片人物比例推估';
const eras = [
  LAKE,
  {
    id: '1853', year: '1853', name: '湖退・艋舺與大稻埕', en: 'THE LAKE RECEDES · 1853',
    story: '湖在十八世紀慢慢淤淺，漢人沿淡水河開墾成一片水田，瑠公圳等水圳把新店溪的水引進盆地。河港艋舺是全臺第三大城（「一府二鹿三艋舺」）；1853 年頂下郊拚之後，落敗的同安人往北遷到大稻埕另起街市。這時府城還沒蓋，日後的城址只是艋舺與大稻埕之間的田地。',
    evidence: [['湖淤成水田', 'B', '雍正、乾隆年間方志與地圖已不見大湖，盆地低地陸續開墾（學界對湖的消失年代仍有爭論）'], ['艋舺、大稻埕', 'A', '1853 年頂下郊拚後同安人遷居大稻埕'], ['水田範圍、街屋', 'C', '示意：以固定亂數散布房舍']],
    modern: 0, land: { tint: '#7f9554', amount: 0.9 }, mood: { hour: 10, weather: 'clear' },
    view: { ll: [25.0480, 121.5095], d: 4600, pt: 35, hd: -21 },
    layers: [
      SETTLE(23, MANKA, 520, { angle: 5, wall: '#cdb898', roof: '#874a35' }), SETTLE(25, DADAO_EARLY, 120, { angle: 0, wall: '#cfbb98', roof: '#8a4c36' }),
      { type: 'label', at: [121.5132, 25.0414], text: '（日後的府城址）', kind: 'village', lift: 30 },
      { type: 'label', at: [121.4995, 25.0372], text: '艋舺', kind: 'city', lift: 45 },
      { type: 'label', at: [121.5100, 25.0590], text: '大稻埕', kind: 'town', lift: 40 },
      { type: 'label', at: [121.4985, 25.0500], text: '淡水河', kind: 'town', lift: 20 },
    ],
  },
  {
    id: 'qing', year: '1884', name: '建城・石城五門', en: 'TAIPEI WALLED CITY · 1884',
    story: '康熙年間的湖早已淤成水田。1879 年設臺北府，1882 年動工、1884 年石城完工：周長約 4.5 公里，城高約一丈五尺，開東、西、南、北、小南五門。北門、東門外還有半圓的甕城，城外繞著護城河。城內衙署之間多是空地與水田，熱鬧的是城外西邊的艋舺與北邊的大稻埕。',
    evidence: [['城牆走向', 'B', '1900–1904 年拆除後原址成為三線道，即今中華路、忠孝西路、中山南路、愛國西路；依現代路線重建'], ['五座城門位置、方位', 'A', '北門、東門、南門、小南門現存，取 OSM 輪廓；西門依原址紀念位置（OSM node 5173474719）'], ['北門外形', 'A', '單簷碉堡式城樓、紅磚牆、圓窗，為現存原貌。' + GATE_SRC], ['東門、南門、西門外形', 'B', '依日治初期照片：封閉城樓、正面圓窗、重簷歇山燕尾脊；細部簡化'], ['小南門外形', 'B', '依 1896 年照片：開敞式城樓、燕尾脊'], ['甕城', 'B', '北門、東門甕城見於日治初期照片（東門甕城門額「巖疆保障」、北門「巖疆鎖鑰」）；平面形狀示意'], ['城高、城寬', 'B', '文獻記載約一丈五尺（4.8 m）、寬一丈二尺（3.8 m）'], ['護城河', 'C', '示意：以城牆外 14 m 繪出'], ['城內街道、衙署、廟宇', 'B', '依府城復原模型俯瞰圖描點，以五座城門對位換算（殘差約 10 m）；名稱對照《臺灣臺北城之圖》'], ['街屋、農舍外形', 'C', '示意：沿街連棟、院落以前門中堂正堂兩廂表示']],
    modern: 0, land: { tint: '#8f9a5c', amount: 0.85 }, mood: { hour: 16.2, weather: 'clear' },
    view: { ll: [25.0418, 121.5126], d: 1750, pt: 42, hd: -20 },
    clear: CLEAR,
    layers: [
      wall(WALL, true), moat(WALL, true), weng(G.bei, 30, 15), weng(G.dong, 34, 17),
      gate('bei', 'tpe-gate-beimen'), gate('dong', 'tpe-gate-dongmen-qing'), gate('nan', 'tpe-gate-nanmen-qing'), gate('xnan', 'tpe-gate-xiaonanmen-qing'), gate('xi', 'tpe-gate-ximen-qing'),
      ...qingTown(0.9), ...towns, ...labels(),
    ],
  },
  {
    id: '1900', year: '1900', name: '拆城開始・西牆先倒', en: 'THE WEST WALL COMES DOWN · 1900',
    story: '日本統治第五年，總督府以市區改正為名開始拆城：最先拆的是面向艋舺的西側城牆，城石拿去砌下水道、監獄與官舍。甕城也在這幾年間拆掉。其他三面城牆和五座城門暫時還在。',
    evidence: [['西側城牆先拆', 'B', '1900 年起拆除西城牆，1904 年前全部拆完（臺北市政府文化局、國家文化記憶庫）'], ['甕城拆除', 'B', '日治初期照片可見拆除前後對照；確切年份未定，示意與西牆同期'], ['城門外形', 'B', '同 1884'], ['城內配置', 'B', '同 1884，依府城復原模型'], ['街屋外形', 'C', '示意']],
    modern: 0, land: { tint: '#8f9a5c', amount: 0.8 }, mood: { hour: 9.5, weather: 'cloudy' },
    view: { ll: [25.0418, 121.5126], d: 1650, pt: 42, hd: -20 },
    clear: CLEAR,
    layers: [
      wall(REST, false), moat(REST, false), { type: 'road', path: WEST, width: 16, color: '#a39783', lift: 0.08 },
      gate('bei', 'tpe-gate-beimen'), gate('dong', 'tpe-gate-dongmen-qing'), gate('nan', 'tpe-gate-nanmen-qing'), gate('xnan', 'tpe-gate-xiaonanmen-qing'), gate('xi', 'tpe-gate-ximen-qing'),
      ...qingTown(1), ...towns, ...labels(),
    ],
  },
  {
    id: '1905', year: '1905', name: '西門拆除・三線道', en: 'BOULEVARD ON THE WALL LINE · 1905',
    story: '城牆在 1904 年前全部拆完，原址開成中間車道、兩側慢車道、以兩排行道樹分隔的「三線道」。1905 年西門寶成門也被拆掉，成為五門中唯一消失的一座。其餘四門孤立在三線道上，像城市的紀念碑。',
    evidence: [['西門 1905 年拆除', 'A', '寶成門是唯一被拆的城門，原址在今衡陽路與中華路口'], ['三線道', 'A', '日治市區改正，於城牆原址闢建林蔭大道；道寬約 40 m 為示意'], ['四座城門', 'B', '外形同 1884'], ['城內配置', 'B', '同 1884，依府城復原模型'], ['街屋外形', 'C', '示意']],
    modern: 0, land: { tint: '#929c62', amount: 0.75 }, mood: { hour: 8.5, weather: 'clear' },
    view: { ll: [25.0418, 121.5126], d: 1600, pt: 42, hd: -20 },
    clear: CLEAR,
    layers: [
      ...sanxian('#a99d86'),
      gate('bei', 'tpe-gate-beimen'), gate('dong', 'tpe-gate-dongmen-qing'), gate('nan', 'tpe-gate-nanmen-qing'), gate('xnan', 'tpe-gate-xiaonanmen-qing'),
      { type: 'label', at: G.xi.at, text: '西門原址（1905 拆除）', kind: 'town', lift: 18 },
      ...qingTown(1.05, '#6e5a4e'), ...towns, ...labels(),
    ],
  },
  {
    id: '1966', year: '1966', name: '三門改建北方宮殿式', en: 'THREE GATES REBUILT · 1966',
    story: '1966 年臺北市政府以整頓市容、配合觀光為由，把東門、南門、小南門的閩南式城樓拆掉，改建成綠琉璃瓦、紅柱、白色雉堞的北方宮殿式，只留下石砌城台。北門因為經費與交通計畫沒有動，成為唯一保留清代原貌的城門。',
    evidence: [['改建年份與範圍', 'A', '1966 年東門、南門、小南門改建，北門未改（國定古蹟說明）'], ['改建後外形', 'A', '依現況照片：綠琉璃瓦歇山頂、黃色脊飾、紅柱、白色雉堞'], ['城台尺寸', 'B', 'OSM 輪廓；南門 OSM 範圍含外圍台座，城台依照片縮小'], ['1966 年的街區', 'C', '以現代 OSM 建物降低高度示意，不是當年實際建物']],
    modern: 0.55, land: { tint: '#8a8a72', amount: 0.25 }, mood: { hour: 14, weather: 'clear' },
    view: { ll: [25.0410, 121.5130], d: 1500, pt: 42, hd: -20 },
    clear: CLEAR,
    layers: [
      gate('bei', 'tpe-gate-beimen'), gate('dong', 'tpe-gate-dongmen-1966'), gate('nan', 'tpe-gate-nanmen-1966'), gate('xnan', 'tpe-gate-xiaonanmen-1966'),
    ],
  },
  {
    id: '1977', year: '1977', name: '北門被引道包圍', en: 'NORTH GATE UNDER THE RAMPS · 1977',
    story: '1976 年開工的忠孝橋，臺北端的引道沿著忠孝西路架高，在北門兩側分岔落地。此後近四十年，北門被困在高架橋與車流之間，只能從橋下仰望。',
    evidence: [['引道興建與包圍北門', 'A', '1976 年開工的忠孝橋臺北端匝道（使用者素材照片）；2016 年拆除'], ['引道線形、高度', 'C', '示意：沿忠孝西路架高約 9 m，於北門北側、南側各一支落地'], ['城門', 'A', '北門原貌；東、南、小南門為 1966 年改建後外形']],
    modern: 0.8, land: { amount: 0 }, mood: { hour: 17.4, weather: 'cloudy' },
    view: { ll: [25.0474, 121.5113], d: 620, pt: 46, hd: -20 },
    clear: CLEAR,
    layers: [
      gate('bei', 'tpe-gate-beimen'), gate('dong', 'tpe-gate-dongmen-1966'), gate('nan', 'tpe-gate-nanmen-1966'), gate('xnan', 'tpe-gate-xiaonanmen-1966'),
      ...ramps,
    ],
  },
  {
    id: 'today', year: '2017', name: '引道拆除・北門廣場', en: 'NORTH GATE PLAZA · 2017',
    story: '2016 年忠孝橋引道拆除，2017 年北門廣場完工，北門重新露出全貌，與周邊的鐵道部、郵政博物館連成「西區門戶計畫」。四座城門仍立在當年的城牆線上，今天的道路就是一百多年前的城牆。',
    evidence: [['引道拆除、北門廣場', 'A', '2016 年 2 月拆除忠孝橋引道；2017 年北門廣場啟用'], ['現代建物與道路', 'A', 'OpenStreetMap'], ['廣場鋪面範圍', 'C', '示意']],
    modern: 1, land: { amount: 0 }, mood: { hour: 15.5, weather: 'clear' },
    view: { ll: [25.0474, 121.5113], d: 620, pt: 46, hd: -20 },
    clear: CLEAR,
    layers: [
      { type: 'surface', ellipse: { at: G.bei.at, r: [52, 40], rot: -15 }, color: '#c9c1b2', lift: 0.15 },
      gate('bei', 'tpe-gate-beimen'), gate('dong', 'tpe-gate-dongmen-1966'), gate('nan', 'tpe-gate-nanmen-1966'), gate('xnan', 'tpe-gate-xiaonanmen-1966'),
    ],
  },
];

// 湖、1853 的鏡位（同一個方位角，往府城逐代拉近）
LAKE.view = { ll: [25.0580, 121.5080], d: 8500, pt: 32, hd: -22 };

// 城門與車站近景：街景引擎的入口（不在時間軸上跳轉）；年代帶到街景裡最接近的那一代
const ENTRIES = { years: ['1891', '1900', '1905', '1966', '1977', '1986', 'today'], places: [
  { label: '走進臺北車站・北門近景', place: 'taipei' },
{ label: '走進東門近景', place: 'dongmen' }, { label: '走進南門近景', place: 'nanmen' },
  { label: '走進小南門近景', place: 'xiaonanmen' }, { label: '走進西門原址', place: 'ximen' },
] };

const out = {
  id: 'taipei-basin', title: '臺北盆地與府城', titleEn: 'TAIPEI BASIN · LAKE, WALLED CITY, METROPOLIS',
  note: '由 tools/epochs/taipei-basin.mjs 產生，請改產生器再執行。座標為 [經度, 緯度]；格式見 docs/epochs.md。',
  place: { name: '臺北盆地', lat: 25.058, lng: 121.508 }, view: { d: 8500, pt: 32, hd: -22 }, start: 0, entries: ENTRIES, eras,
};
writeFileSync(new URL('../../public/data/epochs/taipei-basin.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log('寫出 public/data/epochs/taipei-basin.json：', eras.map(e => e.year).join(' → '));
