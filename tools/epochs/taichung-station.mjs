// 產生 public/data/epochs/taichung-station.json（臺中車站六時代）。執行：node tools/epochs/taichung-station.mjs
// 配置用「站房座標」寫：原點＝1917 站房（OSM 輪廓外接矩形中心），u 沿站房長軸（往東北東為正），v 朝站前廣場（往西北為正），單位公尺。
// 寫出時換成 [經度, 緯度]，時代層格式見 docs/epochs.md。
import { writeFileSync } from 'node:fs';

const O = [120.685267, 24.136915], AX = 23.3;               // 1917 站房中心、長軸方位（度，由東往北），取自 OSM way 223056023
const NEW = { at: [120.686703, 24.137327], rot: 24.1 };       // 2016 高架新站，OSM way 442234244 外接矩形中心
const mx = 111320 * Math.cos(O[1] * Math.PI / 180), my = 110574, a = AX * Math.PI / 180;
const r6 = x => Math.round(x * 1e6) / 1e6;
const P = (u, v) => [r6(O[0] + (u * Math.cos(a) - v * Math.sin(a)) / mx), r6(O[1] + (u * Math.sin(a) + v * Math.cos(a)) / my)];
const poly = pts => pts.map(([u, v]) => P(u, v));
const rect = (u0, u1, v0, v1) => poly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
const path = pts => pts.map(([u, v]) => P(u, v));
const item = (u, v, w, d, h, o = {}) => ({ at: P(u, v), size: [w, d, h], rot: AX + (o.turn || 0), ...o, turn: undefined });

// ── 共用的地面配置 ──
const PLAZA = [[-88, 12], [96, 12], [96, 70], [60, 86], [20, 90], [-20, 90], [-55, 80], [-80, 56], [-92, 30]];
const JIANGUO = [[-320, 21], [-150, 22], [-112, 30], [-84, 54], [-54, 80], [-14, 92], [30, 93], [80, 108], [140, 128], [180, 190]];
const BLVD = [[-14, 92], [-38, 175], [-76, 300]];              // 中正路（今臺灣大道）
const ZHONGSHAN = [[-84, 54], [-170, 130], [-280, 230]];       // 中山路
const RAILS = v => path([[-320, v], [330, v]]);
const SOUTH = [[-300, -85], [300, -85], [300, -260], [-300, -260]];
const SETTLE = (seed, pts, n, h, o = {}) => ({ type: 'settlement', seed, count: n, angle: AX, size: o.size || [8, 14], height: h, wall: o.wall || '#c9b89a', roof: o.roof || '#6a5446', polygon: poly(pts) });
const BLOCKS = [
  [[-150, 132], [-60, 132], [-60, 220], [-150, 220]],          // 中正路西側（臨廣場一排留給 1960 的大樓）
  [[-300, 40], [-130, 40], [-130, 100], [-300, 100]],          // 建國路北、中山路西
  [[-14, 130], [110, 130], [110, 270], [-34, 270]],            // 中正路東側
  [[150, 150], [300, 150], [300, 270], [190, 270]],            // 建國路東北
];
const oldRoads = (dirt) => [
  { type: 'road', path: path(JIANGUO), width: 14, color: dirt ? '#a99a7c' : '#454648' },
  { type: 'road', path: path(BLVD), width: 22, color: dirt ? '#a99a7c' : '#454648' },
  { type: 'road', path: path(ZHONGSHAN), width: 14, color: dirt ? '#a99a7c' : '#4a4b4c' },
  ...[-26, -31, -38, -43, -50].map(v => ({ type: 'road', path: RAILS(v), width: 2.2, color: '#4b4038' })),
  { type: 'road', path: RAILS(-34.5), width: 4, color: '#bdb6a6', lift: 0.6 },   // 島式月台
  { type: 'road', path: RAILS(-46.5), width: 4, color: '#bdb6a6', lift: 0.6 },
];
const yard = (h = 4) => ({ type: 'buildings', wall: '#8c7a64', roof: '#5c5048', face: 'none', items: [
  item(-150, -4, 42, 14, h, { roofType: 'gable' }), item(-210, -4, 40, 14, h, { roofType: 'gable' }),   // 站房西側的貨物倉庫
  item(140, -6, 60, 16, h, { roofType: 'gable' }), item(215, -6, 50, 16, h, { roofType: 'gable' }),
] });
const platforms = { type: 'buildings', roof: '#6d5c4a', items: [-34.5, -46.5].map(v => item(10, v, 220, 6, 0.5, { lift: 3.6, roofType: 'canopy' })) };

// 車輛：在 u／v 範圍內排一列（固定亂數），小量體表示汽車、公車
const cars = (seed, list, colors) => { let k = seed; const r = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  return { type: 'buildings', face: 'none', roof: '#2b2b2b', items: list.map(([u, v, bus]) => item(u, v, bus ? 10 : 4.4, bus ? 2.5 : 1.8, bus ? 3 : 1.5, { wall: colors[Math.floor(r() * colors.length)], roof: bus ? '#e8e4da' : '#3a3a3a', turn: bus ? 0 : (r() < 0.5 ? 0 : 90) })) }; };
const OLD = { type: 'model', url: 'models/station1917.glb', at: P(0, 0), rot: AX, name: '臺中驛（1917 紅磚站房）', labelLift: 38 };
const NEWM = { type: 'model', url: 'models/station2016.glb', at: NEW.at, rot: NEW.rot, name: '臺中車站（2016 高架新站）', labelLift: 46 };
const CLR_OLD = { at: P(0, 0), size: [64, 34], rot: AX }, CLR_NEW = { at: NEW.at, size: [326, 122], rot: NEW.rot };
const ARCH = '「1917 紅磚站房」用 2026-11 退場前的 Blender 模型（tools/blender/station1917.py），鐘塔尖頂、中央山牆三扇高拱窗，使用者確認為正確版本';

const eras = [
  {
    id: '1930', year: '1930', name: '昭和初年・泥土站前廣場', en: 'TAICHŪ STATION · 1930',
    story: '1917 年落成的第二代臺中驛：紅磚白帶的辰野式站房，屋脊上立著鐘塔。站前是一片沒有鋪面的泥土廣場，人力車、腳踏車在雨庇下等客；四周多是一、二層的木造與磚造店屋，大正町通（今臺灣大道）從廣場筆直通往市區。',
    evidence: [['站房外形、位置', 'A', '1917 落成，今國定古蹟；位置依 OSM 輪廓（way 223056023）。' + ARCH], ['泥土廣場、人力車', 'B', '日治時期明信片與舊照常見；使用者提供的 1930 參考圖（疑為上色或生成，只作構圖參考）'], ['周邊店屋', 'C', '示意：以固定亂數在街廓內散布一至二層房舍，不是逐棟考證'], ['道路線形', 'C', '依今日建國路、臺灣大道、中山路線形回推']],
    modern: 0, land: { tint: '#a39274', amount: 0.75 }, mood: { hour: 9.5, weather: 'clear' },
    view: { ll: P(0, 70).slice().reverse(), d: 330, pt: 32, hd: 150 },
    layers: [
      { type: 'surface', polygon: poly(PLAZA), color: '#b7a584' },
      ...oldRoads(true), yard(5),
      ...BLOCKS.map((b, i) => SETTLE(31 + i, b, 190, [3.5, 7.5], { size: [6, 11] })),
      SETTLE(41, SOUTH, 420, [3.5, 6.5], { size: [6, 11] }),
      { type: 'trees', points: path([[-80, 20], [-70, 75], [88, 22], [90, 64], [-100, 60]]), size: 1.1 },
      { type: 'label', at: P(0, 50), text: '站前廣場（泥土）', kind: 'village', lift: 6 },
      { type: 'label', at: P(-40, 190), text: '大正町通', kind: 'village', lift: 12 },
    ],
  },
  {
    id: '1950', year: '1950', name: '戰後初期・鋪上柏油', en: 'TAICHUNG STATION · 1950',
    story: '戰後站名改為「臺中車站」，站房外觀沿用日治原樣，屋頂插上國旗。廣場鋪上柏油、畫出停車格，公路局客運站在廣場東側營業，汽車、三輪車與腳踏車越來越多；四周店屋開始翻成二、三層樓。',
    evidence: [['站房沿用', 'A', '第二代站房一直使用到 2016 年高架新站啟用'], ['廣場鋪面、停車格', 'C', '依使用者提供的 1950 參考圖構圖（疑為生成或上色），年份與範圍未考證'], ['客運站位置', 'C', '示意：依參考圖構圖放在廣場東側；實際建物與啟用年待查'], ['周邊店屋', 'C', '示意']],
    modern: 0, land: { tint: '#9c9077', amount: 0.65 }, mood: { hour: 10.5, weather: 'clear' },
    view: { ll: P(-10, 80).slice().reverse(), d: 300, pt: 34, hd: 160 },
    layers: [
      { type: 'surface', polygon: poly(PLAZA), color: '#5f605e' },
      cars(3, [[-60, 24], [-52, 24], [-44, 24], [-30, 60, 1], [30, 26], [40, 26], [48, 26], [60, 60, 1], [10, 70]], ['#2f3a40', '#3c3a36', '#6b7d6a', '#24282c']),
      ...oldRoads(false), yard(5), platforms,
      { type: 'buildings', wall: '#d8d2c4', roof: '#7b746a', items: [item(112, 42, 30, 14, 8, { name: '公路局客運站（位置示意）' })] },
      ...BLOCKS.map((b, i) => SETTLE(51 + i, b, 200, [4, 10], { size: [6, 11], wall: '#cbbfa8', roof: '#5d5853' })),
      SETTLE(61, SOUTH, 430, [4, 9], { wall: '#cbbfa8', roof: '#5d5853' }),
      { type: 'trees', points: path([[-80, 20], [-70, 75], [88, 22], [90, 64], [-100, 60]]), size: 1.2 },
    ],
  },
  {
    id: '1960', year: '1960', name: '站前圓環・銅像噴水池', en: 'TAICHUNG STATION · 1960s',
    story: '1960 年代的站前廣場中央是一座圓環：草地上立著銅像，旁邊是幾座六角形噴水池，汽車與公車繞著圓環行駛。右前方是掛著直立招牌的復興大飯店，左邊有弧形立面的商業大樓與客運站，站前已是臺中最熱鬧的交通樞紐。',
    evidence: [['圓環、銅像、六角噴水池', 'B', '1960 年代彩色照片（使用者提供的 1960 參考圖，構圖與留存照片一致）；確切興建、拆除年份待查'], ['銅像人物', 'C', '照片看不清，未考證'], ['復興大飯店', 'B', '照片中招牌「復興大飯店 FUHSING HOTEL」可辨；位置與樓高依照片推估（C）'], ['弧形商業大樓、客運站', 'C', '依照片構圖示意'], ['周邊店屋', 'C', '示意']],
    modern: 0, land: { tint: '#9a9282', amount: 0.55 }, mood: { hour: 14.5, weather: 'cloudy' },
    view: { ll: P(30, 95).slice().reverse(), d: 280, pt: 30, hd: 175 },
    layers: [
      { type: 'surface', polygon: poly(PLAZA), color: '#666661' },
      cars(7, [[-44, 30], [-36, 30], [30, 32, 1], [44, 22], [52, 22], [60, 22], [-30, 80], [26, 84, 1], [-60, 62], [70, 66]], ['#2f4a5c', '#cfc9b8', '#7a9a8a', '#3b3f44', '#8a3a30']),
      { type: 'surface', ellipse: { at: P(0, 52), r: [25, 22], rot: AX }, color: '#a9a49a', lift: 0.16 },
      { type: 'surface', ellipse: { at: P(0, 52), r: [22.5, 19.5], rot: AX }, color: '#6d8a4c', lift: 0.2 },
      { type: 'surface', hexes: { at: P(4, 54), r: 3.4, rot: AX, list: [[0, 0], [6.2, 0], [12.4, 0], [3.1, -5.4], [9.3, -5.4]] }, color: '#7fb3c2', rim: '#e6e2d8', lift: 0.3, water: true },
      { type: 'statue', at: P(-9, 52), height: 7, name: '銅像' },
      { type: 'trees', polygon: poly([[-18, 40], [-14, 64], [18, 66], [20, 40]]), count: 9, seed: 9, size: 0.45, color: '#3e5d36' },
      ...oldRoads(false), yard(6), platforms,
      { type: 'buildings', wall: '#d9d4c8', roof: '#6c6a66', items: [
        item(112, 42, 30, 14, 12, { name: '客運站（示意）' }),
        item(48, 114, 46, 16, 11, { face: 'glass', wall: '#cfc8b8', name: '弧形立面商業大樓（示意）' }),
        item(-78, 114, 22, 18, 30, { wall: '#c9c3b6', name: '復興大飯店' }),
        item(-112, 110, 26, 14, 9, { face: 'shop', wall: '#e2dccc' }),
      ] },
      ...BLOCKS.map((b, i) => SETTLE(71 + i, b, 210, [5, 13], { size: [6, 12], wall: '#cfc6b2', roof: '#5f5b57' })),
      SETTLE(81, SOUTH, 440, [5, 12], { wall: '#cfc6b2', roof: '#5f5b57' }),
    ],
  },
  {
    id: '2015', year: '2015', name: '紅磚廣場與拱門', en: 'TAICHUNG STATION · 2015',
    story: '高架化工程進行中，但旅客仍從 1917 年的老站房進出。站前廣場改成紅磚鋪面，四組磚柱拱門排成方陣，中間立著公共藝術；計程車沿雨庇排班，四周已是十幾層的大樓。',
    evidence: [['紅磚廣場、拱門', 'B', '使用者提供的 2015 參考圖（構圖與網路照片一致）；拱門數量、間距為示意'], ['公共藝術', 'C', '依照片位置示意，作品名稱待查'], ['周邊大樓', 'B', 'OpenStreetMap 現況建物（2015 年後新建者未剔除）'], ['新站量體已隱藏', 'B', '2016 年 10 月新站才啟用，這個年代收起 OSM 裡的新站輪廓']],
    modern: 1, clear: [CLR_OLD, CLR_NEW], mood: { hour: 11, weather: 'clear' },
    view: { ll: P(0, 85).slice().reverse(), d: 300, pt: 34, hd: 155 },
    layers: [
      { type: 'surface', polygon: poly(PLAZA), color: '#a8806a' },
      { type: 'surface', polygon: rect(-60, 70, 30, 76), color: '#c29a82', lift: 0.16 },
      // 四組磚柱拱門：每組五根磚柱＋頂梁
      { type: 'buildings', wall: '#8c4a36', roof: '#8c4a36', face: 'none', items: [[-40, 40], [40, 40], [-40, 66], [40, 66]].flatMap(([u, v]) => [
        ...[-8, -4, 0, 4, 8].map(du => item(u + du, v, 1.1, 1.1, 4.2, { wall: '#9a5238' })),
        item(u, v, 17.5, 1.6, 0.7, { lift: 4.2, wall: '#e2d6c2', roof: '#d8cbb5' }),
      ]) },
      { type: 'statue', at: P(0, 30), height: 6, color: '#7c2f24', base: '#3a3634', name: '公共藝術（示意）' },
      { type: 'trees', points: path([[-60, 30], [-60, 52], [-60, 74], [70, 30], [70, 52], [70, 74], [-20, 52], [20, 52], [0, 76]]), size: 0.75, color: '#5a7a3c' },
      platforms,
    ],
  },
  {
    id: '2017', year: '2017', name: '高架新站啟用・二期施工', en: 'TAICHUNG STATION · 2017',
    story: '2016 年 10 月 16 日高架新站啟用，鐵道升上高架，老站房退下第一線。新站「蝴蝶展翅」的大拱頂下還圍著鷹架，第二期工程持續進行；站前廣場改成公車轉運站，老站與新站並立。',
    evidence: [['新站啟用日', 'A', '2016-10-16 臺中車站高架新站啟用'], ['新站外形', 'B', '本專案 Blender 依照片重建（tools/blender/station2016.py），位置依 OSM 輪廓（way 442234244）'], ['鷹架範圍', 'C', '依使用者提供的 2017 參考圖示意'], ['公車轉運候車亭', 'C', '依參考圖示意']],
    modern: 1, clear: [CLR_OLD, CLR_NEW], mood: { hour: 10, weather: 'clear' },
    view: { ll: P(40, 95).slice().reverse(), d: 420, pt: 33, hd: 165 },
    layers: [
      NEWM,
      { type: 'scaffold', at: P(150, -10), size: [130, 50, 26], rot: NEW.rot, step: 4 },
      { type: 'surface', polygon: poly(PLAZA), color: '#8f8f8a' },
      { type: 'buildings', roof: '#d9dcdc', items: [item(0, 52, 60, 8, 0.4, { lift: 3.4, roofType: 'canopy' }), item(0, 68, 60, 8, 0.4, { lift: 3.4, roofType: 'canopy' })] },
      { type: 'trees', points: path([[-60, 30], [-40, 36], [-20, 40], [60, 30], [70, 50]]), size: 0.7 },
    ],
  },
  {
    id: '2025', year: '2025', name: '新站完工・開闊廣場', en: 'TAICHUNG STATION · 2025',
    story: '新站全部完工，舊站房修復成鐵道文化園區的一部分。站前廣場拆掉轉運站，整理成開闊的步行廣場：淺色鋪面、紅色橢圓圖紋與大片草坪，老站房的紅磚與新站的銀色大屋頂一前一後，百年來第一次讓出整片視野。',
    evidence: [['新站完工', 'B', '高架新站分期完工'], ['廣場、紅色橢圓圖紋', 'C', '依使用者提供的 2025 參考圖（疑為生成或合成）示意，未與實際設計圖核對'], ['舊站房', 'A', ARCH], ['周邊大樓', 'B', 'OpenStreetMap 現況建物']],
    modern: 1, clear: [CLR_OLD, CLR_NEW], mood: { hour: 15.5, weather: 'clear' },
    view: { ll: P(-20, 110).slice().reverse(), d: 460, pt: 36, hd: 150 },
    layers: [
      NEWM,
      { type: 'surface', polygon: poly(PLAZA), color: '#d3cec4' },
      { type: 'surface', ellipse: { at: P(-8, 54), r: [46, 24], rot: AX - 8 }, color: '#6f9450', lift: 0.16 },
      { type: 'surface', ellipse: { at: P(-6, 52), r: [32, 14], rot: AX - 8 }, color: '#b4473d', lift: 0.2 },
      { type: 'trees', points: path([[-70, 26], [-76, 46], [-70, 70], [60, 26], [82, 50], [-40, 82], [40, 84]]), size: 0.9, color: '#4c7a3a' },
    ],
  },
];

const def = {
  id: 'taichung-station', title: '臺中車站六時代', titleEn: 'TAICHUNG STATION · SIX ERAS',
  place: { name: '臺中車站', lat: 24.13745, lng: 120.6849 },
  view: { d: 260, pt: 30, hd: 155 }, start: 0,
  note: '由 tools/epochs/taichung-station.mjs 產生，請改產生器再重新執行。格式見 docs/epochs.md。座標為 [經度, 緯度]。',
  shared: [OLD],
  eras,
};
// 清掉 item() 裡的 turn: undefined
const out = JSON.stringify(def, (k, v) => (k === 'turn' ? undefined : v), 1);
writeFileSync(new URL('../../public/data/epochs/taichung-station.json', import.meta.url), out + '\n');
console.log('寫出 public/data/epochs/taichung-station.json：' + eras.map(e => e.year).join(' → '));
