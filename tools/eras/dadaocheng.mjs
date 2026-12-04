// 產生 public/data/eras/dadaocheng.json（大稻埕・永樂町 1930 → 今日迪化街，app.js 街景引擎）。執行：node tools/eras/dadaocheng.mjs
// 地圖：public/dadaocheng-map.js（tools/maps/dadaocheng-map.mjs）。座標：臺北府城地圖本地公尺（原點 121.5128E、25.0412N），x 往東、z 往南。
// 街道配置參考使用者原創作品《島都物語》（1920–30 年代永樂町街道還原）與 OSM；建物都用積木重建，不用 AI 生成模型。
import { writeFileSync } from 'node:fs';
import { readOsm, DIHUA, FOCUS, SITES, BANK, hash, r2, project } from '../maps/dadaocheng-osm.mjs';

readOsm();   // 填 SITES.market、SITES.temple
const centre = p => p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]);
const inPoly = ([x, z], P) => { let on = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) on = !on; } return on; };
const area2 = p => p.reduce((a, v, i) => a + v[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * v[1], 0);

// 迪化街精緻段兩側的立面店屋（臨街 20 m；後段由地圖的 pastBuildings 接上）。巷口留空，市場、城隍廟前不蓋
const LANES = [-1443, -1490, -1534, -1540, -1589, -1597, -1605];   // 迪化街一段 14、32、46 巷、永昌街、72 巷、72 巷 8 弄 與迪化街交會的 z（約）
const nearSite = Q => [SITES.market, SITES.temple].some(P => Q.some(q => inPoly(q, P)) || P.some(q => inPoly(q, Q)) || Q.some(q => P.some(s => Math.hypot(s[0] - q[0], s[1] - q[1]) < 3)));
const SIGNS_1930 = ['茶行', '布莊', '南北貨', '參藥行', '米行', '金紙', '糕餅', '洋雜貨', '乾貨', '綢緞', '藥材', '茶棧'];
const SIGNS_TODAY = ['南北貨', '布行', '中藥', '茶', '乾貨', '咖啡', '花布', '藝埕', '茶行', '漢藥'];
function shops(modern) {
  const list = []; let n = 0, acc = 0;
  for (let i = 0; i < DIHUA.length - 1; i++) {
    const [ax, az] = DIHUA[i], [bx, bz] = DIHUA[i + 1], Ls = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / Ls, uz = (bz - az) / Ls, vx = -uz, vz = ux;
    for (const side of [-1, 1]) for (let t = 0; t < Ls - 1;) {
      const s = acc + t, w = 4.8 + hash(++n + 400) * 1.6; t += w + .08;
      if (s < FOCUS.from || s + w > FOCUS.to) continue;
      const off = 4.6, d = 20;
      const p0 = [ax + ux * (t - w) + vx * side * off, az + uz * (t - w) + vz * side * off], p1 = [p0[0] + ux * w, p0[1] + uz * w];
      const p2 = [p1[0] + vx * side * d, p1[1] + vz * side * d], p3 = [p0[0] + vx * side * d, p0[1] + vz * side * d];
      if (LANES.some(z => Math.min(p0[1], p1[1]) - 3 < z && Math.max(p0[1], p1[1]) + 3 > z)) continue;
      let Q = [p0, p1, p2, p3].map(q => q.map(r2));
      if (nearSite(Q)) continue;
      if (area2(Q) > 0) Q = [Q[1], Q[0], Q[3], Q[2]];   // shophouse.js 會把逆時針輪廓反過來；先排好，臨街邊固定是第 0 邊
      const h = hash(n + 9), floors = h < .2 ? 1 : h < .78 ? 2 : 3;
      const finish = hash(n + 17) < .55 ? 'brick' : hash(n + 17) < .85 ? 'plaster' : 'tile';
      const signs = modern ? SIGNS_TODAY : SIGNS_1930, sign = hash(n + 23) < .45 ? signs[Math.floor(hash(n + 29) * signs.length)] : '';
      list.push({ p: Q, floors, finish, arcade: 2.2, sign, balcony: floors > 1 && hash(n + 31) < .4 });
    }
    acc += Ls;
  }
  return list;
}

// 永樂市場：1908 年開辦，日治時大稻埕最大的公設市場；這裡依今日永樂布業商場的地塊擺兩棟大棚（外觀示意）
const MK = centre(SITES.market), dir = Math.atan2(DIHUA[3][0] - DIHUA[2][0], DIHUA[3][1] - DIHUA[2][1]);   // 迪化街走向
const yawAlong = r2(dir * 1000) / 1000;
// 城隍廟：正面朝迪化街（西）
const TM = centre(SITES.temple).map(r2);
const TH = SITES.theatre;
// 河：岸線以西到 -900
const RIVER = [...BANK, [-900, BANK.at(-1)[1]], [-900, BANK[0][1]]];
const TAISHO = ['#2b2f35', '#e6e0d0', '#4d5b66', '#7a6650', '#c9c2b0', '#3a4a3c', '#3c4a6a'], MODERN = ['#1f2326', '#f2f2ee', '#3d5a80', '#b23a3a', '#8aa0b0', '#e0b84c', '#4f6b4f', '#7c7c84'];
const along = (s, side, o) => { const p = pointAt(s); return [r2(p.x + p.vx * side * o), r2(p.z + p.vz * side * o)]; };
function pointAt(s) {
  let acc = 0;
  for (let i = 0; i < DIHUA.length - 1; i++) {
    const [ax, az] = DIHUA[i], [bx, bz] = DIHUA[i + 1], l = Math.hypot(bx - ax, bz - az);
    if (s <= acc + l) { const t = (s - acc) / l, ux = (bx - ax) / l, uz = (bz - az) / l; return { x: ax + ux * l * t, z: az + uz * l * t, vx: -uz, vz: ux }; }
    acc += l;
  }
  const [x, z] = DIHUA.at(-1); return { x, z, vx: 1, vz: 0 };
}
const streetCrowd = (colors, count, seed) => ({ type: 'crowd', points: Array.from({ length: count }, (_, i) => along(FOCUS.from + hash(seed * 100 + i) * (FOCUS.to - FOCUS.from), 1, (hash(seed * 100 + i + 50) - .5) * 6)), colors, seed });
// 市場、廟埕前的人群
const marketFront = [r2(MK[0] - 26), r2(MK[1])];

const eras = [
  {
    id: '1930', year: '1930', world: 0, groups: ['river-1930', 'market-1930', 'temple', 'theatre', 'shops-1930', 'crowd-1930'],
    name: '大稻埕・永樂町', short: '永樂町通與永樂市場',
    story: '昭和初年的永樂町通（今迪化街），是全臺南北貨、布匹、茶葉、中藥材的集散街。兩側是面寬五六公尺、進深數十公尺的長條街屋，前店後居，紅磚與洗石子立面配亭仔腳。霞海城隍廟香火鼎盛，每年農曆五月十三的城隍遶境是臺北最熱鬧的祭典；隔壁的永樂市場是大稻埕最大的公設市場，巷子裡的永樂座（1924）上演歌仔戲、京戲與新劇。街西不遠就是淡水河岸，貴德街一帶的洋行、茶行面河而立。',
    evidence: [
      ['迪化街、延平北路、貴德街走向', 'A', 'OpenStreetMap（這些街道 1930 年代已存在，路寬略窄）'],
      ['霞海城隍廟位置', 'A', 'OpenStreetMap；1859 年建廟，原址至今'],
      ['永樂市場位置', 'B', '今永樂布業商場地塊（1908 年開辦的市場同址）；大棚外觀為示意'],
      ['永樂座位置', 'B', '迪化街一段 46 巷內（約 25.0549N、121.5091E）；劇院量體與立面為示意'],
      ['街屋立面', 'C', '依大稻埕街屋的紅磚、洗石子、亭仔腳類型示意，不是逐棟復原'],
      ['淡水河岸線', 'C', '示意：戰後築堤、闢環河道路前，貴德街西側即碼頭與河岸'],
      ['街道配置參考', 'B', '使用者原創作品《島都物語》的永樂町街道還原'],
    ],
  },
  {
    id: 'today', year: '今', world: 1, groups: ['temple-today', 'shops-today', 'crowd-today'],
    name: '大稻埕・迪化街', short: '老街與永樂市場',
    story: '迪化街一段大致保留了日治時期的街屋尺度與立面，是臺北最完整的老街之一，南北貨、布行、中藥行與文創小店並存；年節前的年貨大街人潮擠滿整條街。霞海城隍廟仍在原址，月老殿吸引大批求姻緣的旅客。永樂市場在 1985 年改建成九層樓的永樂布業商場，樓上是臺北最大的布市。永樂座早已拆除，河岸則被戰後築起的堤防與環河快速道路隔開。',
    evidence: [
      ['道路、建物', 'A', 'OpenStreetMap'],
      ['迪化街臨街店屋', 'C', '以同一套立面店屋示意（今日多數仍保留街屋尺度）'],
      ['永樂市場改建', 'A', '1982 年拆除舊市場，1985 年新大樓落成'],
      ['行人', 'C', '示意'],
    ],
  },
];

const groups = {
  'river-1930': { world: 0, items: [
    { type: 'surface', points: RIVER, y: .2, mat: '@water', period: 10 },
    { type: 'strip', points: BANK, w: 3, y: .26, mat: '@quay' },
    // 河上的戎克船與小舢舨（示意）
    ...[[-560, -1520, .1], [-610, -1650, -.2], [-540, -1880, .05], [-590, -2050, .3]].map(([x, z, yaw], i) => ({ type: 'box', at: [x, z], y: .7, size: [4 + i % 2 * 2, 1.2, 14 + i % 2 * 6], mat: '@boat', yaw })),
  ] },
  'market-1930': { world: 0, items: [
    { type: 'surface', points: SITES.market, y: .14, mat: '@dirt', period: 6 },
    { type: 'hall', at: [r2(MK[0] - 4), r2(MK[1] - 12)], size: [26, 58, 5.2], yaw: yawAlong, wall: '#b07a5c', roof: { color: '#5f5953', roughness: .85, double: true }, text: '永樂市場' },
    { type: 'hall', at: [r2(MK[0] + 22), r2(MK[1] + 12)], size: [18, 40, 4.6], yaw: yawAlong, wall: '#a8826a', clerestory: false },
  ] },
  temple: { world: 0, items: [{ type: 'temple', at: TM, size: [11, 13], yaw: r2(Math.PI / 2 * 1000) / 1000, text: '城隍廟' }] },
  'temple-today': { world: 1, items: [{ type: 'temple', at: TM, size: [11, 13], yaw: r2(Math.PI / 2 * 1000) / 1000, text: '城隍廟' }] },
  theatre: { world: 0, items: [
    { type: 'hall', at: TH.at, size: [TH.size[0], TH.size[1], 10.5], wall: '#d8c9ab', kind: 'plain', roof: { color: '#5d5650', roughness: .85, double: true }, rh: 5, clerestory: false },
    { type: 'box', at: [TH.at[0], r2(TH.at[1] + TH.size[1] / 2 + 1.15)], y: 7, size: [TH.size[0] * .7, 14, .8], mat: '@stucco' },
    { type: 'box', at: [TH.at[0], r2(TH.at[1] + TH.size[1] / 2 + 3.6)], y: 3.6, size: [TH.size[0] * .7, .3, 4], mat: '@stucco' },
    { type: 'sign', text: '永樂座', at: [TH.at[0], r2(TH.at[1] + TH.size[1] / 2 + 1.8)], y: 9.5, h: 4.2, yaw: 0, color: '#6b1f1a', ink: '#f2dfae' },
  ] },
  'shops-1930': { world: 0, items: [{ type: 'shophouses', list: shops(false), seed: 'dd30-' }] },
  'shops-today': { world: 1, items: [{ type: 'shophouses', list: shops(true), modern: true, seed: 'ddnow-' }] },
  'crowd-1930': { world: 0, items: [
    streetCrowd(TAISHO, 140, 31),
    { type: 'crowd', rect: { at: marketFront, size: [10, 50] }, count: 40, colors: TAISHO, seed: 32 },
    { type: 'crowd', rect: { at: [r2(TM[0] - 12), TM[1]], size: [8, 14] }, count: 18, colors: TAISHO, seed: 33 },
  ] },
  'crowd-today': { world: 1, items: [
    streetCrowd(MODERN, 120, 41),
    { type: 'crowd', rect: { at: [r2(TM[0] - 12), TM[1]], size: [8, 14] }, count: 22, colors: MODERN, seed: 43 },
  ] },
};

const out = {
  id: 'dadaocheng', title: '大稻埕', place: 'dadaocheng',
  note: '由 tools/eras/dadaocheng.mjs 產生，改配置請改產生器再執行。座標為臺北府城地圖本地公尺（public/dadaocheng-map.js）。',
  frame: { x: 0, y: 0, z: 0, yaw: 0 },
  materials: {
    water: { color: '#5f7d78', roughness: .15, metalness: .05, lift: 4 }, quay: { color: '#9d968a', tex: 'concrete', roughness: .95, lift: 4 },
    dirt: { color: '#c2af92', tex: 'gravel', roughness: .95, lift: 3 }, boat: { color: '#5a4636', roughness: .9 }, stucco: { color: '#e4dac6', roughness: .9 },
  },
  eras, groups,
};
writeFileSync(new URL('../../public/data/eras/dadaocheng.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log('寫出 public/data/eras/dadaocheng.json：', eras.map(e => e.year).join(' → '), '｜店屋', groups['shops-1930'].items[0].list.length);
