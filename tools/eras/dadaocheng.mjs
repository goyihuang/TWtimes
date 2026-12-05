// 產生 public/data/eras/dadaocheng.json（大稻埕・永樂町 1930 → 今日迪化街，app.js 街景引擎）。執行：node tools/eras/dadaocheng.mjs
// 地圖：public/dadaocheng-map.js（tools/maps/dadaocheng-map.mjs）。座標：臺北府城地圖本地公尺（原點 121.5128E、25.0412N），x 往東、z 往南。
// 街道配置參考使用者原創作品《島都物語》（1920–30 年代永樂町街道還原）與 OSM；建物都用積木重建，不用 AI 生成模型。
import { readFileSync, writeFileSync } from 'node:fs';
import { readOsm, DIHUA, FOCUS, SITES, BANK, CANAL, CANAL_W, BANK_1884, CANAL_1884, CANAL_1884_W, PONDS_1884, pondRing, inRiver1884, hash, r2, project, distToLine } from '../maps/dadaocheng-osm.mjs';

readOsm();   // 填 SITES.market、SITES.temple
const centre = p => p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]);
const inPoly = ([x, z], P) => { let on = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) on = !on; } return on; };
const area2 = p => p.reduce((a, v, i) => a + v[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * v[1], 0);

// 迪化街精緻段兩側的立面店屋（臨街 20 m；後段由地圖的 pastBuildings 接上）。巷口留空，市場、城隍廟前不蓋
const LANES = [-1443, -1490, -1534, -1540, -1589, -1597, -1605];   // 迪化街一段 14、32、46 巷、永昌街、72 巷、72 巷 8 弄 與迪化街交會的 z（約）
const nearSite = Q => [SITES.market, SITES.temple].some(P => Q.some(q => inPoly(q, P)) || P.some(q => inPoly(q, Q)) || Q.some(q => P.some(s => Math.hypot(s[0] - q[0], s[1] - q[1]) < 3)));
// 招牌：《島都物語》配置圖的店家（喫茶店、布料店、中藥行、名產店、茶棧、西藥店）與遊戲裡的招牌，加上大稻埕常見行業
// 1930 年代永樂町店舖地圖（使用者提供，類似大稻埕商店街圖）上讀得到的店名＋《島都物語》遊戲招牌；逐棟位置未對（C），只取店名
const SIGNS_1930 = ['乾元藥行', '神農氏大藥房', '福民醫院', '高田商店', '新集益', '東西藥房', '同益號', '利源商店', '大山商店', '萬國茶莊', '錦記製茶', '南興洋行', '林謙記', '榮茂商會', '瑞竹商店', '興進商店', '周源成', '稻新醫院', '寶來軒', '永樂茶棧', '高砂名產店', '烏龍名茶', '川島商行', '喫茶店'];
const SIGNS_TODAY = ['南北貨', '布行', '中藥', '茶行', '乾貨', '咖啡', '花布', '藝埕', '漢藥', '茶棧'];
// 2026-12-04 依《島都物語》遊戲畫面與 1923 年迪化街明信片修正：街道較寬（立面間約 12 m）、兩側明溝，
// 二三層樓房為主、平頂女兒牆／欄杆／巴洛克山頭（不是三角山牆），紅磚、洗石子、灰色石材混搭，亭仔腳只有部分
export const FRONT_OFF = 6, FRONT_DEPTH = 18.5;
const signsOut = { 0: [], 1: [] };
function shops(modern) {
  const list = []; let n = 0, acc = 0;
  for (let i = 0; i < DIHUA.length - 1; i++) {
    const [ax, az] = DIHUA[i], [bx, bz] = DIHUA[i + 1], Ls = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / Ls, uz = (bz - az) / Ls, vx = -uz, vz = ux;
    for (const side of [-1, 1]) for (let t = 0; t < Ls - 1;) {
      const s = acc + t, w = 4.8 + hash(++n + 400) * 1.8; t += w + .08;
      if (s < FOCUS.from || s + w > FOCUS.to) continue;
      const off = FRONT_OFF, d = FRONT_DEPTH;
      const p0 = [ax + ux * (t - w) + vx * side * off, az + uz * (t - w) + vz * side * off], p1 = [p0[0] + ux * w, p0[1] + uz * w];
      const p2 = [p1[0] + vx * side * d, p1[1] + vz * side * d], p3 = [p0[0] + vx * side * d, p0[1] + vz * side * d];
      if (LANES.some(z => Math.min(p0[1], p1[1]) - 3 < z && Math.max(p0[1], p1[1]) + 3 > z)) continue;
      let Q = [p0, p1, p2, p3].map(q => q.map(r2));
      if (nearSite(Q)) continue;
      if (area2(Q) > 0) Q = [Q[1], Q[0], Q[3], Q[2]];   // shophouse.js 會把逆時針輪廓反過來；先排好，臨街邊固定是第 0 邊
      const h = hash(n + 9), floors = h < .1 ? 1 : h < .58 ? 2 : 3;
      const f = hash(n + 17), finish = f < .45 ? 'brick' : f < .75 ? 'plaster' : 'tile';
      const pr = hash(n + 37), parapet = pr < .35 ? 'crest' : pr < .6 ? 'balustrade' : 'flat';
      const parapetColor = finish === 'brick' ? (hash(n + 41) < .5 ? '#ddd3bf' : '#b8b2a6') : finish === 'tile' ? '#b9b8b0' : '#e4dac4';
      list.push({ p: Q, floors, finish, arcade: hash(n + 43) < .3 ? 2.2 : 0, parapet, parapetColor, awning: hash(n + 47) < .55, balcony: floors > 1 && hash(n + 31) < .35 });
      // 直立招牌（垂直街面、往街心伸出），一半的店家掛
      if (hash(n + 23) < .55) {
        const names = modern ? SIGNS_TODAY : SIGNS_1930, text = names[Math.floor(hash(n + 29) * names.length)];
        const nx = -vx * side, nz = -vz * side, at = [r2(p0[0] + ux * w * .2 + nx * .9), r2(p0[1] + uz * w * .2 + nz * .9)];
        signsOut[+modern].push({ type: 'sign', text, at, y: r2(floors > 1 ? 5.4 : 3.2), h: r2(text.length * 1.05 + .3), yaw: r2(Math.atan2(-nz, nx) * 1000) / 1000, color: ['#1f2a33', '#5a1f1a', '#f0e6cf', '#2f3d2e'][Math.floor(hash(n + 51) * 4)], ink: hash(n + 51) < .75 && hash(n + 51) >= .5 ? '#1c1c1c' : '#f3ecd8' });
      }
    }
    acc += Ls;
  }
  return list;
}
// 街邊明溝（兩側，立面前 0.6 m）與電線桿（東側）
const sideLine = (side, o) => { const pts = []; for (let s = FOCUS.from; s <= FOCUS.to; s += 12) pts.push(along(s, side, o)); return pts; };

// 永樂市場：1908 年開辦，日治時大稻埕最大的公設市場；這裡依今日永樂布業商場的地塊擺兩棟大棚（外觀示意）
const MK = centre(SITES.market), dir = Math.atan2(DIHUA[3][0] - DIHUA[2][0], DIHUA[3][1] - DIHUA[2][1]);   // 迪化街走向
const yawAlong = r2(dir * 1000) / 1000;
// 城隍廟：正面朝迪化街（西）
const TM = centre(SITES.temple).map(r2);
const TH = SITES.theatre;
// 河：岸線以西到 -900
const RIVER = [...BANK, [-900, BANK.at(-1)[1]], [-900, BANK[0][1]]];
// 港町河道（1945 航照對位，約今西寧北路南段）：水面、兩岸石砌、岸邊土路；巷子接到河道處架石板橋
const offsetLine = (P, o) => P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [r2(p[0] - (b[1] - a[1]) / L * o), r2(p[1] + (b[0] - a[0]) / L * o)]; });
const CANAL_BRIDGES = (() => {
  const geo = readFileSync(new URL('../../public/dadaocheng-map.js', import.meta.url), 'utf8');
  const D = JSON.parse(geo.slice(geo.indexOf('=') + 1).trim().replace(/;$/, ''));
  const out = [];
  for (const r of D.pastRoads) {
    if (/^(南京西路|西寧北路)$/.test(r.name)) continue;   // 河道南端口在南京西路路面下
    for (const q of [r.points[0], r.points.at(-1)]) {
      if (distToLine(q, CANAL) > 4) continue;
      // 橋沿著巷子方向跨過河道（巷口端點就在河道中線附近）
      const o = q === r.points[0] ? r.points[1] : r.points.at(-2);
      out.push({ at: q, yaw: r2(Math.atan2(o[0] - q[0], o[1] - q[1]) * 1000) / 1000, w: Math.min(4, r.width) });
    }
  }
  return out;
})();
// 河道上某個 z 的中線 x 與走向
const canalAt = z => { for (let i = 0; i < CANAL.length - 1; i++) { const a = CANAL[i], b = CANAL[i + 1]; if (z <= a[1] && z >= b[1]) { const t = (z - a[1]) / (b[1] - a[1]); return [r2(a[0] + t * (b[0] - a[0])), z, r2(Math.atan2(b[0] - a[0], b[1] - a[1]) * 1000) / 1000]; } } };
// 石砌岸壁：沿河道兩側的矮牆（水面在牆頂下約 0.7 m），巷口石板橋處留缺口
const polyLen = P => P.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - P[i][0], q[1] - P[i][1]), 0);
function subLine(P, s0, s1) {   // 折線上沿線長 s0 到 s1 的一段
  const out = []; let acc = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), at = t => [r2(a[0] + (b[0] - a[0]) * t), r2(a[1] + (b[1] - a[1]) * t)];
    if (acc + l >= s0 && acc <= s1) { if (!out.length) out.push(at(Math.max(0, (s0 - acc) / l))); if (acc + l <= s1) out.push(b.map(r2)); else { out.push(at((s1 - acc) / l)); break; } }
    acc += l;
  }
  return out;
}
const CANAL_WALLS = [1, -1].flatMap(side => {
  const P = offsetLine(CANAL, side * (CANAL_W / 2 + .35)), L = polyLen(P);
  const gaps = CANAL_BRIDGES.map(b => { const s = project(b.at, P).s, h = b.w / 2 + 1.4; return [s - h, s + h]; }).sort((a, b) => a[0] - b[0]);
  const runs = []; let s0 = 0;
  for (const [a, b] of gaps) { if (a - s0 > 1.5) runs.push([s0, a]); s0 = Math.max(s0, b); }
  if (L - s0 > 1.5) runs.push([s0, L]);
  return runs.map(([a, b]) => ({ type: 'wall', points: subLine(P, a, b), h: .95, w: .7, mat: '@canalwall', cap: '@stone', crenel: false }));
});
// ── 清末 1884 ──
const RIVER_1884 = [...BANK_1884, [-900, BANK_1884.at(-1)[1]], [-900, BANK_1884[0][1]]];
const QING_GEO = (() => { const geo = readFileSync(new URL('../../public/dadaocheng-map.js', import.meta.url), 'utf8'); return JSON.parse(geo.slice(geo.indexOf('=') + 1).trim().replace(/;$/, '')); })();
// 小巷走到水道邊就架木板橋
const QING_BRIDGES = QING_GEO.pastRoads.filter(r => !r.layer && /巷$/.test(r.name)).flatMap(r => [[r.points[0], r.points[1]], [r.points.at(-1), r.points.at(-2)]])
  .filter(([q]) => distToLine(q, CANAL_1884) < CANAL_1884_W / 2 + 3)
  .map(([q, o]) => { const c = project(q, CANAL_1884); void c; return { at: q, yaw: r2(Math.atan2(o[0] - q[0], o[1] - q[1]) * 1000) / 1000 }; });
// 土堤：水道兩岸的低矮土石堤（橋處留缺口），讓水面看起來低於地面
const QING_BANKS = [1, -1].flatMap(side => {
  const P = offsetLine(CANAL_1884, side * (CANAL_1884_W / 2 + .5)), L = polyLen(P);
  const gaps = QING_BRIDGES.map(b => { const s = project(b.at, P).s; return [s - 3.2, s + 3.2]; }).sort((a, b) => a[0] - b[0]);
  const runs = []; let s0 = 0;
  for (const [a, b] of gaps) { if (a - s0 > 1.5) runs.push([s0, a]); s0 = Math.max(s0, b); }
  if (L - s0 > 1.5) runs.push([s0, L]);
  return runs.map(([a, b]) => ({ type: 'wall', points: subLine(P, a, b), h: .7, w: 1, mat: '@mudbank', cap: '@grassbank', crenel: false }));
});
const canal84At = z => { for (let i = 0; i < CANAL_1884.length - 1; i++) { const a = CANAL_1884[i], b = CANAL_1884[i + 1]; if (z <= a[1] && z >= b[1]) { const t = (z - a[1]) / (b[1] - a[1]); return [r2(a[0] + t * (b[0] - a[0])), z, r2(Math.atan2(b[0] - a[0], b[1] - a[1]) * 1000) / 1000]; } } };
const boatWithCrates = ([x, z, yaw, n, off = 0]) => { x = r2(x + Math.cos(yaw) * off); z = r2(z - Math.sin(yaw) * off); return [
  { type: 'box', at: [x, z], y: .4, size: [1.5, .35, 5.5], mat: '@boat', yaw },
  ...Array.from({ length: n }, (_, k) => ({ type: 'box', at: [r2(x + Math.sin(yaw) * (k - (n - 1) / 2) * 1.1), r2(z + Math.cos(yaw) * (k - (n - 1) / 2) * 1.1)], y: .82, size: [.9, .5, .95], mat: '@teabox', yaw })),
]; };
const QING_BOATS = [[-1400, 3, -2], [-1472, 2, 2], [-1520, 3, -2], [-1622, 2, 2], [-1690, 3, -1.5], [-1760, 2, 2]].map(([z, n, off]) => [...canal84At(z), n, off]);
// 戎克船：河上船身＋兩根桅杆＋帆（示意）
const JUNKS = [[-520, -1450, .1], [-505, -1560, -.15], [-540, -1640, .2], [-510, -1760, 0], [-545, -1890, -.1], [-520, -2010, .15]];
const junk = ([x, z, yaw], i) => [
  { type: 'box', at: [x, z], y: .8, size: [5, 1.4, 16], mat: '@boat', yaw },
  { type: 'box', at: [r2(x - Math.sin(yaw) * 5.5), r2(z - Math.cos(yaw) * 5.5)], y: 2.1, size: [4.4, 1.2, 4], mat: '@boat', yaw },
  ...[[2, 11], [-3, 8]].flatMap(([o, h]) => { const mx = r2(x + Math.sin(yaw) * o), mz = r2(z + Math.cos(yaw) * o); return [
    { type: 'cylinder', at: [mx, mz], y: 1.5 + h / 2, r: .16, h, mat: '@mast' },
    { type: 'box', at: [mx, mz], y: 1.5 + h * .55, size: [.08, h * .62, h * .45], mat: '@junksail', yaw: r2(yaw + (i % 2 ? .25 : -.25)) },
  ]; }),
];
// 田：今延平北路以東多是水田（田埂分隔），避開池塘
const PADDIES = [];
for (let x = -235; x < 150; x += 24) for (let z = -1345; z > -2190; z -= 20) {
  const c = [x + 11, z - 9]; if (x < -120 && (z > -1420 || z < -1880)) continue;
  if (PONDS_1884.some(p => Math.hypot((c[0] - p.at[0]) / (p.r[0] + 16), (c[1] - p.at[1]) / (p.r[1] + 14)) < 1)) continue;
  if (x < -120 && distToLine(c, DIHUA) < 60) continue;
  PADDIES.push({ type: 'surface', rect: { at: c.map(r2), size: [22.6, 18.6] }, y: .1, mat: hash(x * 7 + z) > .3 ? '@paddy' : '@paddydry', period: 6 });
}
// 南北貨市集：南街（今迪化街）兩側騎樓前一路擺攤，攤前堆米袋、茶簍
const qingStalls = () => Array.from({ length: 34 }, (_, i) => { const s = 20 + i * 15.5, side = i % 2 ? 1 : -1, p = pointAt(s);
  return { type: 'stall', at: along(s, side, 3.6), yaw: r2(Math.atan2(-p.vz, p.vx) * 1000) / 1000 + (side > 0 ? 0 : 0), size: [2.6, 1.6], canvas: ['#cdbb94', '#b9a27a', '#d8c9a6', '#a88f68'][i % 4] }; })
  .filter(it => !inRiver1884(it.at) && Math.hypot(it.at[0] - TM[0], it.at[1] - TM[1]) > 12);
const qingSacks = st0 => st0.flatMap((st, i) => i % 3 ? [] : [{ type: 'box', at: [r2(st.at[0] + 1.6), r2(st.at[1] + 1)], y: .3, size: [1.4, .6, 1], mat: '@sack' }]);
const QING = ['#2f3a4f', '#1f2226', '#5b6470', '#3c4a5e', '#7a6a52', '#4a3f35', '#26344a'];
const TEA_BOATS = [[-1432, 3], [-1467, 2], [-1505, 3], [-1543, 2]].map(([z, n]) => [...canalAt(z), n]);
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
const marketFront = [-249, -1530];

const eras = [
  {
    id: '1884', year: '1884', world: 0, groups: ['town-1884', 'river-1884', 'fields-1884', 'market-1884', 'temple', 'crowd-1884'],
    name: '大稻埕・南街', short: '清末茶市與南北貨',
    story: '清法戰爭那年（1884），大稻埕已是北臺灣最熱鬧的商港。淡水河邊的建昌街（今貴德街）一帶，洋行與茶館收購烏龍茶，揀茶女工坐滿騎樓；南街、中北街（今迪化街）兩側是一兩層的閩南式紅瓦街屋，南北貨、米、糖、藥材的攤子擺到路中間。河上停滿戎克船，今天西寧北路一帶還是一條寬水道，泥沙尚未淤積，運茶的小舟從田間池塘與水道一路划到河邊碼頭。霞海城隍廟（1859）已是街上的信仰中心；再往東走就是一片水田。',
    evidence: [
      ['霞海城隍廟位置', 'A', 'OpenStreetMap；1859 年建廟，原址至今'],
      ['南街、中北街、建昌街走向', 'B', '今迪化街一段、貴德街的走向（清末已成街）'],
      ['水道、池塘、河岸線', 'C', '依使用者提供的清末大稻埕地圖示意；使用者說明清代今西寧北路一帶泥沙未淤積、水道與水池更多'],
      ['茶葉與南北貨市集', 'B', '使用者說明清法戰爭時已有很多南北貨市集與茶葉買賣；攤位與船隻位置為示意'],
      ['街屋', 'C', '一兩層閩南式紅瓦街屋示意，不是逐棟復原'],
      ['水田', 'C', '示意：街區以東多為水田'],
    ],
  },
  {
    id: '1930', year: '1930', world: 0, groups: ['town-1930', 'river-1930', 'market-1930', 'temple', 'tank-1930', 'theatre', 'shops-1930', 'street-1930', 'crowd-1930'],
    name: '大稻埕・永樂町', short: '永樂町通與永樂市場',
    story: '昭和初年的永樂町通（今迪化街），是全臺南北貨、布匹、茶葉、中藥材的集散街。兩側是面寬五六公尺、進深數十公尺的長條街屋，前店後居，二三層的紅磚與洗石子立面，樓頂是女兒牆、欄杆或巴洛克山頭，滿街直立招牌、電線桿與帆布攤。霞海城隍廟香火鼎盛，每年農曆五月十三的城隍遶境是臺北最熱鬧的祭典；隔壁的永樂市場是大稻埕最大的公設市場，巷子裡的永樂座（1924）上演歌仔戲、京戲與新劇。街西不遠就是淡水河岸，貴德街一帶的洋行、茶行面河而立；港町與永樂町之間還有一條河道，小舟載著茶箱往返茶行與碼頭。',
    evidence: [
      ['迪化街、延平北路、貴德街走向', 'A', 'OpenStreetMap（這些街道 1930 年代已存在，路寬略窄）'],
      ['霞海城隍廟位置', 'A', 'OpenStreetMap；1859 年建廟，原址至今'],
      ['永樂市場', 'B', '今永樂布業商場地塊（1908 年開辦的市場同址）；石圍牆、門柱與長條本館依 1931 年入口照片推估比例'],
      ['霞海城隍廟外觀', 'B', '依日治正面照片與建築圖解：拜殿、正殿兩落燕尾脊、南側偏殿、旁邊圓筒水塔'],
      ['店招名稱', 'B', '1930 年代永樂町店舖地圖上的店名與《島都物語》招牌；逐棟位置為示意'],
      ['永樂座位置', 'B', '迪化街一段 46 巷內（約 25.0549N、121.5091E）；劇院量體與立面為示意'],
      ['街屋立面', 'C', '依 1923 年明信片、今昔永樂町街景與《島都物語》畫面的樓高、女兒牆與立面類型示意，不是逐棟復原'],
      ['港町河道', 'B', '1945 年航照（中研院臺北市百年歷史地圖）對位，約今西寧北路南段；當年以小舟運茶葉（使用者說明）；石岸、石板橋、船隻為示意'],
      ['淡水河岸線', 'C', '示意：戰後築堤、闢環河道路前，貴德街西側即碼頭與河岸'],
      ['街道配置參考', 'B', '使用者原創作品《島都物語》的永樂町街道還原'],
    ],
  },
  {
    id: 'today', year: '今', world: 1, groups: ['temple-today', 'shops-today', 'street-today', 'crowd-today'],
    name: '大稻埕・迪化街', short: '老街與永樂市場',
    story: '迪化街一段大致保留了日治時期的街屋尺度與立面，是臺北最完整的老街之一，南北貨、布行、中藥行與文創小店並存；年節前的年貨大街人潮擠滿整條街。霞海城隍廟仍在原址，月老殿吸引大批求姻緣的旅客。永樂市場在 1985 年改建成九層樓的永樂布業商場，樓上是臺北最大的布市。永樂座早已拆除，河岸則被戰後築起的堤防與環河快速道路隔開。當年運茶小舟往來的港町河道也已填平，就是今天的西寧北路。',
    evidence: [
      ['道路、建物', 'A', 'OpenStreetMap'],
      ['迪化街臨街店屋', 'C', '以同一套立面店屋示意（今日多數仍保留街屋尺度）'],
      ['西寧北路（舊河道）', 'B', '1945 年航照上的河道位置與今西寧北路南段重合'],
      ['永樂市場改建', 'A', '1982 年拆除舊市場，1985 年新大樓落成'],
      ['行人', 'C', '示意'],
    ],
  },
];

const SHOPS_1930 = shops(false), SHOPS_TODAY = shops(true);   // 先排店屋：直立招牌（signsOut）在這裡產生
const groups = {
  'river-1930': { world: 0, items: [
    { type: 'surface', points: RIVER, y: .2, mat: '@water', period: 10 },
    { type: 'strip', points: BANK, w: 3, y: .26, mat: '@quay' },
    { type: 'strip', points: offsetLine(CANAL, CANAL_W / 2 + 2.6), w: 3.4, y: .17, mat: '@dirt', period: 6 },
    { type: 'strip', points: offsetLine(CANAL, -CANAL_W / 2 - 2.6), w: 3.4, y: .17, mat: '@dirt', period: 6 },
    { type: 'strip', points: CANAL, w: CANAL_W + .6, y: .23, mat: '@canal', period: 7 },
    { type: 'merged', items: CANAL_WALLS },
    ...CANAL_BRIDGES.map(b => ({ type: 'box', at: b.at, y: .5, size: [b.w, 1, CANAL_W + 3.4], mat: '@stone', yaw: b.yaw })),
    // 運茶小舟：河道當年用小舟把茶葉運到河岸的茶行與碼頭（使用者說明）；船上堆茶箱
    ...TEA_BOATS.flatMap(([x, z, yaw, n]) => [
      { type: 'box', at: [x, z], y: .4, size: [1.4, .35, 5], mat: '@boat', yaw },
      ...Array.from({ length: n }, (_, k) => ({ type: 'box', at: [r2(x + Math.sin(yaw) * (k - (n - 1) / 2) * 1.1), r2(z + Math.cos(yaw) * (k - (n - 1) / 2) * 1.1)], y: .82, size: [.9, .5, .95], mat: '@teabox', yaw })),
    ]),
    // 河上的戎克船與小舢舨（示意）
    ...[[-560, -1520, .1], [-610, -1650, -.2], [-540, -1880, .05], [-590, -2050, .3]].map(([x, z, yaw], i) => ({ type: 'box', at: [x, z], y: .7, size: [4 + i % 2 * 2, 1.2, 14 + i % 2 * 6], mat: '@boat', yaw })),
  ] },
  'river-1884': { world: 0, items: [
    { type: 'surface', points: RIVER_1884, y: .2, mat: '@water', period: 10 },
    { type: 'strip', points: BANK_1884, w: 4, y: .18, mat: '@dirt', period: 6 },
    // 寬水道（今西寧北路一帶，泥沙未淤積前）與田間池塘
    { type: 'strip', points: CANAL_1884, w: CANAL_1884_W + .8, y: .23, mat: '@canal', period: 7 },
    { type: 'merged', items: [...QING_BANKS, ...QING_BRIDGES.map(b => ({ type: 'box', at: b.at, y: .35, size: [3, .7, CANAL_1884_W + 3.6], mat: '@plank', yaw: b.yaw }))] },
    ...PONDS_1884.flatMap(p => [
      { type: 'surface', points: pondRing(p, 2.2), y: .15, mat: '@grassbank', period: 5 },
      { type: 'surface', points: pondRing(p), y: .23, mat: '@canal', period: 7 },
    ]),
    { type: 'merged', items: [...QING_BOATS.flatMap(boatWithCrates), ...JUNKS.flatMap(junk)] },
  ] },
  'fields-1884': { world: 0, items: [{ type: 'merged', items: PADDIES }] },
  'market-1884': { world: 0, items: [{ type: 'merged', items: (st => [...st, ...qingSacks(st)])(qingStalls()) }] },
  'town-1884': { world: 0, adopt: ['層:1884'] },
  'town-1930': { world: 0, adopt: ['層:1930'] },
  'crowd-1884': { world: 0, items: [
    streetCrowd(QING, 150, 51),
    { type: 'crowd', rect: { at: [r2(TM[0] - 12), TM[1]], size: [8, 14] }, count: 20, colors: QING, seed: 53 },
  ] },
  // 永樂市場：依《島都物語》—紅磚市場本館（兩坡頂，山牆朝迪化街）、前院石柱鐵門與圍牆，院子裡滿是帆布攤販
  'market-1930': { world: 0, items: [
    { type: 'surface', points: SITES.market, y: .14, mat: '@dirt', period: 6 },
    // 1931 年市場入口照片：長條斜屋頂本館（長邊順著街）、方整石圍牆、門柱寫市場名、門旁大樹
    { type: 'hall', at: [-228, -1530], size: [20, 62, 5.4], yaw: 0.088, wall: '#cfc6b4', kind: 'win', roof: { color: '#5e5a55', roughness: .85, double: true }, rh: 4.6 },
    { type: 'box', at: [-262, -1508], y: 1.1, size: [.6, 2.2, 36], mat: '@stone' },
    { type: 'box', at: [-262, -1557], y: 1.1, size: [.6, 2.2, 30], mat: '@stone' },
    ...[-1526.5, -1541.5].map(z => ({ type: 'box', at: [-262, z], y: 1.9, size: [1.1, 3.8, 1.1], mat: '@stone' })),
    ...[-1526.5, -1541.5].map(z => ({ type: 'box', at: [-262, z], y: 3.95, size: [1.4, .3, 1.4], mat: '@stone' })),
    { type: 'sign', text: '永樂市場', at: [-262.7, -1526.5], y: 2.2, h: 2.4, yaw: -1.571, color: '#d9d2c2', ink: '#2a2a2a' },
    { type: 'tree', at: [-266, -1546], scale: 1.6 },
    { type: 'merged', items: [...Array.from({ length: 14 }, (_, i) => ({ type: 'stall', at: [-255 + (i % 2) * 7 + (i % 4 > 1 ? 1.2 : 0), -1497 - Math.floor(i / 2) * 9], yaw: 1.571, size: [2.8, 2], canvas: ['#d9ccad', '#c9a978', '#e2d8c2', '#b89a6a'][i % 4] })),
    ...Array.from({ length: 8 }, (_, i) => ({ type: 'box', at: [-246 + (i % 3) * 1.2, -1548 - i * 2.2], y: .35, size: [1.1, .7, .7], mat: '@sack' }))] },
  ] },
  'street-1930': { world: 0, items: [
    { type: 'strip', points: sideLine(1, FRONT_OFF - .6), w: .7, y: .2, mat: '@gutter' },
    { type: 'strip', points: sideLine(-1, FRONT_OFF - .6), w: .7, y: .2, mat: '@gutter' },
    ...signsOut[0],
    // 電線桿與街邊攤販（遊戲畫面裡沿街的帆布攤）合併成少數網格
    { type: 'merged', items: [{ type: 'poles', points: sideLine(1, FRONT_OFF - 1.4), step: 28, h: 8.5 }, ...Array.from({ length: 10 }, (_, i) => { const s = FOCUS.from + 20 + i * 31, side = i % 2 ? 1 : -1; return { type: 'stall', at: along(s, side, FRONT_OFF - 3.3), yaw: r2(Math.atan2(-pointAt(s).vz, pointAt(s).vx) * 1000) / 1000, size: [2.6, 1.6], canvas: ['#d9ccad', '#c9a978', '#e2d8c2'][i % 3] }; })] },
  ] },
  'street-today': { world: 1, items: [...signsOut[1]] },
  // 霞海城隍廟：依正面老照片、建築圖解與等角插畫—主殿面寬約 7 m（拜殿＋較高的正殿兩落燕尾脊），南側偏殿；日治時偏殿旁有圓筒水塔
  temple: { world: 0, items: [
    { type: 'temple', at: [TM[0], r2(TM[1] - 2.6)], size: [7, 13], yaw: 1.571, side: -1, sideW: 5, text: '城隍廟' },
  ] },
  // 日治時偏殿旁的圓筒水塔（清末沒有）
  'tank-1930': { world: 0, items: [
    { type: 'box', at: [-256, -1590.5], y: 2.6, size: [4.4, 5.2, 4.4], mat: '@brickgrey' },
    { type: 'cylinder', at: [-256, -1590.5], y: 6.2, r: 2.3, h: 2, mat: '@tank' },
    { type: 'cylinder', at: [-256, -1590.5], y: 7.9, r: 2.1, h: 1.4, mat: '@tank' },
  ] },
  'temple-today': { world: 1, items: [{ type: 'temple', at: [TM[0], r2(TM[1] - 2.6)], size: [7, 13], yaw: 1.571, side: -1, sideW: 5, sideText: true, text: '城隍廟' }] },
  theatre: { world: 0, items: [
    { type: 'hall', at: TH.at, size: [TH.size[0], TH.size[1], 10.5], wall: '#d8c9ab', kind: 'plain', roof: { color: '#5d5650', roughness: .85, double: true }, rh: 5, clerestory: false },
    { type: 'box', at: [TH.at[0], r2(TH.at[1] + TH.size[1] / 2 + 1.15)], y: 7, size: [TH.size[0] * .7, 14, .8], mat: '@stucco' },
    { type: 'box', at: [TH.at[0], r2(TH.at[1] + TH.size[1] / 2 + 3.6)], y: 3.6, size: [TH.size[0] * .7, .3, 4], mat: '@stucco' },
    { type: 'sign', text: '永樂座', at: [TH.at[0], r2(TH.at[1] + TH.size[1] / 2 + 1.8)], y: 9.5, h: 4.2, yaw: 0, color: '#6b1f1a', ink: '#f2dfae' },
  ] },
  'shops-1930': { world: 0, items: [{ type: 'shophouses', list: SHOPS_1930, seed: 'dd30-' }] },
  'shops-today': { world: 1, items: [{ type: 'shophouses', list: SHOPS_TODAY, modern: true, seed: 'ddnow-' }] },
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
    teabox: { color: '#9b7a4e', roughness: .9 },
    canal: { color: '#2f4a46', roughness: .12, metalness: .25, waves: .7, lift: 5 },
    mudbank: { color: '#7c6f58', tex: 'gravel', roughness: .95 }, grassbank: { color: '#7f8f5e', roughness: .95, lift: 3 }, plank: { color: '#7a5f42', roughness: .9 },
    paddy: { color: '#7f9a5a', roughness: .6, metalness: .05, lift: 2 }, paddydry: { color: '#a4a06a', roughness: .9, lift: 2 },
    mast: { color: '#5a4636', roughness: .9 }, junksail: { color: '#8a5a3a', roughness: .95, double: true },
    canalwall: { color: '#7d776c', tex: 'concrete', roughness: .95 },
    water: { color: '#4b6b68', roughness: .12, metalness: .2, waves: .5, lift: 4 }, quay: { color: '#9d968a', tex: 'concrete', roughness: .95, lift: 4 },
    dirt: { color: '#c2af92', tex: 'gravel', roughness: .95, lift: 3 }, boat: { color: '#5a4636', roughness: .9 }, stucco: { color: '#e4dac6', roughness: .9 },
    stone: { color: '#cfc8b8', tex: 'concrete', roughness: .95 }, gutter: { color: '#5e584e', roughness: .9, lift: 5 }, sack: { color: '#cbb994', roughness: .95 }, brickgrey: { color: '#9a8a7a', tex: 'brick', roughness: .95 }, tank: { color: '#8a7f70', roughness: .7, metalness: .2 },
  },
  eras, groups,
};
writeFileSync(new URL('../../public/data/eras/dadaocheng.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log('寫出 public/data/eras/dadaocheng.json：', eras.map(e => e.year).join(' → '), '｜店屋', groups['shops-1930'].items[0].list.length);
