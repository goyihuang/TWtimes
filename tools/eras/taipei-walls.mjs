// 產生 public/data/eras/taipei-walls.json（臺北府城・城門近景，app.js 街景引擎）。執行：node tools/eras/taipei-walls.mjs
// 臺北車站與五城門的近景（街景入口）；整體故事在 public/data/epochs/taipei-basin.json 的鳥瞰時間軸，從那裡點進來。
// 臺北車站歷代站房用 taipei-station.js（tpstation 圖項），位置是舊臺北站前地圖原點在本場景的位置。
// 座標：場景本地公尺 [x, z]，原點與 public/taipeicity-map.js 相同（121.5128E, 25.0412N），x 往東、z 往南。
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
import { QING_STREETS, QING_PATHS, QING_PONDS } from '../maps/taipei-qing.mjs';

const ORIGIN = [121.5128, 25.0412], MX = 100850, MZ = 111320;
const r2 = v => Math.round(v * 100) / 100;
const L = ([lng, lat]) => [r2((lng - ORIGIN[0]) * MX), r2(-(lat - ORIGIN[1]) * MZ)];

// 城門（OSM 輪廓外接矩形中心；rot＝立面方位，度，由東往北 → yaw 弧度）
const G = {
  bei: { at: [121.511224, 25.047729], rot: -15 }, dong: { at: [121.517677, 25.039024], rot: -105 }, nan: { at: [121.515021, 25.035126], rot: 172 },
  xnan: { at: [121.508085, 25.036910], rot: 155 }, xi: { at: [121.508540, 25.042110], rot: 75 },
};
const TP = L([121.517, 25.04775]);
const station = gen => ({ type: 'tpstation', gen, at: TP });
const gate = (k, file) => ({ type: 'model', url: `models/${file}.glb`, at: L(G[k].at), yaw: r2(G[k].rot * Math.PI / 180 * 1000) / 1000, name: file });

// 城牆走向（今中華路、忠孝西路、中山南路、愛國西路）
const NW = [121.50985, 25.04800], NE = [121.51945, 25.04565], SE = [121.51672, 25.03488], SW = [121.50695, 25.03735];
const RING = [NW, G.bei.at, [121.5150, 25.04680], NE, [121.51860, 25.04270], G.dong.at, [121.51700, 25.03650], SE, G.nan.at, [121.51080, 25.03570], G.xnan.at, SW, G.xi.at].map(L);
const REST = [NW, G.bei.at, [121.5150, 25.04680], NE, [121.51860, 25.04270], G.dong.at, [121.51700, 25.03650], SE, G.nan.at, [121.51080, 25.03570], G.xnan.at, SW].map(L);
const WEST = [SW, G.xi.at, NW].map(L);
const cx = RING.reduce((a, p) => a + p[0], 0) / RING.length, cz = RING.reduce((a, p) => a + p[1], 0) / RING.length;
const outward = (p, m) => { const dx = p[0] - cx, dz = p[1] - cz, d = Math.hypot(dx, dz); return [r2(p[0] + dx / d * m), r2(p[1] + dz / d * m)]; };
// 平行偏移（三線道的兩側慢車道）
const offset = (path, m) => path.map((p, i) => {
  const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
  return [r2(p[0] - dz / l * m), r2(p[1] + dx / l * m)];
});
const closed = p => [...p, p[0]];
// 城門附近 230 m 內的行道樹（三線道兩排），每 12 m 一棵
function treesNear(path, side) {
  const out = [], gates = Object.values(G).map(g => L(g.at));
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 6; s < l; s += 12) {
      const p = [a[0] + (b[0] - a[0]) * s / l, a[1] + (b[1] - a[1]) * s / l], q = [r2(p[0] - (b[1] - a[1]) / l * side), r2(p[1] + (b[0] - a[0]) / l * side)];
      const d = Math.min(...gates.map(g => Math.hypot(g[0] - q[0], g[1] - q[1])));
      if (d > 26 && d < 230) out.push(q);
    }
  }
  return out;
}
// 1977 忠孝橋引道：沿忠孝西路架高，在北門北、南兩側落地（示意）
function deck(path, h0, h1, w) {
  const P = path.map(L), items = [], segs = []; let total = 0;
  for (let i = 0; i < P.length - 1; i++) { const l = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); segs.push([P[i], P[i + 1], total, l]); total += l; }
  for (const [a, b, s0, l] of segs) {
    const n = Math.max(1, Math.round(l / 8)), yaw = r2(-Math.atan2(b[1] - a[1], b[0] - a[0]) * 1000) / 1000;
    for (let k = 0; k < n; k++) {
      const t = (k + .5) / n, at = [r2(a[0] + (b[0] - a[0]) * t), r2(a[1] + (b[1] - a[1]) * t)], h = h0 + (h1 - h0) * (s0 + l * t) / total;
      if (h > .5) items.push({ type: 'box', at, y: r2(h - .6), size: [r2(l / n + .4), 1.2, w], mat: '@deck', yaw });
      if (h > .5) items.push({ type: 'box', at, y: r2(h + .55), size: [r2(l / n + .4), .9, .35], mat: '@deck', yaw });
      if (h > 3 && k % 3 === 1) items.push({ type: 'box', at, y: r2((h - 1.2) / 2), size: [1.8, r2(h - 1.2), w * .5], mat: '@pier', yaw });
    }
  }
  return items;
}
const RAMP_MAIN = [[121.5062, 25.04842], [121.5080, 25.04833], [121.5098, 25.04822]];
const RAMP_A = [[121.5098, 25.04822], [121.51112, 25.04818], [121.51180, 25.04790], [121.51240, 25.04754], [121.51330, 25.04730], [121.51420, 25.04708]];
const RAMP_B = [[121.5098, 25.04822], [121.51030, 25.04760], [121.51080, 25.04715], [121.51140, 25.04690], [121.51200, 25.04670]];

const GATE_EV = ['城門外形', 'B', '本專案 Blender 依使用者素材照片重建（tools/blender/taipei_gates.py）；城台平面取 OSM 輪廓，高度依照片人物比例推估'];
const eras = [
  {
    id: '1891', year: '1891', world: 0, groups: ['fields', 'streets', 'wall-full', 'moat-full', 'gates-qing', 'ximen', 'st1'], name: '臺北府城', short: '城牆完整・火車碼頭',
    story: '府城完工後第七年。劉銘傳興建的鐵路通車，在北門外設「臺北火車碼頭」（大稻埕站），木造站房坐落在城北的田野裡。五座城門與完整的城牆、護城河都還在，城內沿西門街、府前街是兩排低矮街屋。',
    evidence: [['臺北火車碼頭', 'B', '1891 年基隆—臺北段通車；站房外形與位置依本專案臺北車站第一代重建（taipei-generations.js）'], ['城牆、五城門', 'B', '同 1884 府城全景'], ['城內街屋', 'C', '示意']],
  },
  {
    id: '1900', year: '1900', world: 0, groups: ['fields', 'streets', 'wall-rest', 'moat', 'west-road', 'gates-qing', 'ximen', 'st2'], name: '臺北府城', short: '拆城開始・西牆先倒',
    story: '日本統治第五年，總督府以市區改正為名開始拆城：最先拆的是面向艋舺的西側城牆，城石拿去砌下水道與官舍；甕城也在這幾年拆掉。北、東、南三面城牆和五座城門暫時還在，城內沿著西門街、府前街是兩排低矮的街屋，衙署之間還有大片水田。',
    evidence: [['西側城牆先拆', 'B', '1900 年起拆除西城牆，1904 年前全部拆完'], ['五座城門位置', 'A', '北、東、南、小南門取 OSM 輪廓；西門依原址紀念位置（OSM node 5173474719）'], ['北門外形', 'A', '單簷碉堡式、紅磚牆、圓窗，現存原貌'], ['東、南、西門外形', 'B', '日治初期照片：封閉城樓、正面圓窗、重簷歇山燕尾脊'], ['小南門外形', 'B', '1896 年照片：開敞式城樓、燕尾脊'], ['城高、城寬', 'B', '文獻約一丈五尺（4.8 m）、一丈二尺（3.8 m）'], ['城內街屋、衙署', 'C', '沿清代街道（今衡陽路、博愛路、重慶南路北段等）以連棟街屋示意，衙署為院落量體'], ['護城河', 'C', '以城牆外 14 m 示意']],
  },
  {
    id: '1905', year: '1905', world: 0, groups: ['fields', 'streets', 'sanxian', 'gates-qing', 'st2'], name: '臺北府城', short: '西門拆除・三線道',
    story: '城牆在 1904 年前全部拆完，原址開成中間車道、兩側慢車道、以兩排行道樹分隔的「三線道」。1905 年西門寶成門也被拆掉，是五門中唯一消失的一座。其餘四門孤立在林蔭大道上，像城市的紀念碑。',
    evidence: [['西門 1905 年拆除', 'A', '寶成門是唯一被拆的城門，原址在今衡陽路與中華路口'], ['三線道', 'A', '日治市區改正，於城牆原址闢建林蔭大道；道寬、行道樹間距為示意'], GATE_EV, ['城內街屋', 'C', '示意']],
  },
  {
    id: '1947', year: '1947', world: 1, groups: ['gates-qing-m', 'st3', 'rail-postwar', 'town-1947', 'bldg-1947'], hideOsm: true, name: '臺北城內', short: '戰後初期・長官公署時代',
    story: '日本投降後第二年。總督府改稱介壽館，臺北市役所成了臺灣省行政長官公署，專賣局、廣播電臺都換上新的機關名稱繼續運作。城內大多是兩三層的磚造街屋與騎樓，東門、南門、小南門仍是清代原貌，臺北車站是 1941 年的第三代站房。',
    evidence: [['行政長官公署（舊臺北市役所，今行政院）', 'B', '行政院官網描述與舊照；翼長、高度推估（tools/blender/taipei_1947.py）'], ['專賣局臺北分局（今彰化銀行）', 'B', '正面立面圖與舊照；寬深推估'], ['臺灣廣播電臺（今二二八國家紀念館）', 'B', '現存建築與舊照；朝向依 OSM 輪廓推估'], ['專賣局廳舍（今臺灣菸酒公司）', 'C', 'OSM 輪廓擠出量體示意'], ['臺北公會堂（中山堂）', 'A', '原設計圖（建物檢視器同一模型）'], ['周邊街屋', 'C', '用今日 OSM 輪廓降到 12 m 以下示意，不是當年實際街景']],
  },
  {
    id: '1966', year: '1966', world: 1, groups: ['gates-modern', 'st3', 'rail-postwar', 'town-1966'], hideOsm: true, name: '臺北城門', short: '三門改建北方宮殿式',
    story: '1966 年臺北市政府以整頓市容、配合觀光為由，把東門、南門、小南門的閩南式城樓拆掉，改建成綠琉璃瓦、紅柱、白色雉堞的北方宮殿式，只留下石砌城台。北門沒有動，成為唯一保留清代原貌的城門。',
    evidence: [['改建年份與範圍', 'A', '1966 年東、南、小南門改建，北門未改（國定古蹟說明）'], ['改建後外形', 'A', '依現況照片：綠琉璃瓦歇山頂、黃色脊飾、紅柱、白色雉堞'], ['周邊建物', 'C', '用今日 OSM 輪廓與樓高，但超過 15 m 的壓低（1966 年城內多為 2–4 層）；不是當年實際街景']],
  },
  {
    id: '1977', year: '1977', world: 1, groups: ['gates-modern', 'ramp', 'st3', 'rail-postwar', 'town-1977'], hideOsm: true, name: '臺北城門', short: '北門被引道包圍',
    story: '1976 年開工的忠孝橋，臺北端的引道沿著忠孝西路架高，在北門兩側分岔落地。此後近四十年，北門被困在高架橋與車流之間，只能從橋下仰望。',
    evidence: [['引道包圍北門', 'A', '1976 年開工的忠孝橋臺北端匝道（使用者素材照片）；2016 年拆除'], ['引道線形、高度', 'C', '示意：沿忠孝西路架高約 9 m，於北門北側、南側各一支落地'], ['周邊建物', 'C', '用今日 OSM 輪廓與樓高，超過 30 m 的壓低示意']],
  },
  {
    id: '1986', year: '1986', world: 1, groups: ['gates-modern', 'ramp', 'st4', 'rail-postwar', 'town-1986'], hideOsm: true, name: '臺北車站・北門', short: '鐵路地下化・臨時站',
    story: '1986 年館前路的第三代站房拆除，鐵路地下化工程期間改用臨時站。北門仍被忠孝橋引道圍住；1989 年第四代（今日）站房啟用。',
    evidence: [['臨時站', 'B', '依本專案臺北車站第四代重建（taipei-generations.js）'], ['引道', 'C', '同 1977'], ['周邊建物', 'C', '用今日 OSM 輪廓與樓高，超過 50 m 的壓低（新光摩天大樓 1993 年才完工）']],
  },
  {
    id: 'today', year: '2017', world: 1, groups: ['gates-modern', 'plaza', 'st5'], name: '臺北城門', short: '引道拆除・北門廣場',
    story: '2016 年忠孝橋引道拆除，2017 年北門廣場完工，北門重新露出全貌，與鐵道部、郵政博物館連成一片。四座城門仍立在當年的城牆線上，今天的中華路、忠孝西路、中山南路、愛國西路就是一百多年前的城牆。',
    evidence: [['引道拆除、北門廣場', 'A', '2016 年 2 月拆除忠孝橋引道；2017 年北門廣場啟用'], ['道路、建物', 'A', 'OpenStreetMap'], ['廣場鋪面範圍', 'C', '示意']],
  },
];

// 1947 年城內的歷史建物：[模型, 位置, yaw]。位置依 OSM 輪廓（taipeicity-map.js）；yaw 0＝正面朝南
const B47 = [
  ['monopoly-taipei-branch', [63, -488], -1.571],     // 重慶南路東側，正面朝西（OSM「彰化商業銀行」）
  ['taipei-city-hall-1940', [724, -525], -0.244],     // 原點在兩翼正面交角；北翼沿忠孝東路（約 14°），正面朝路口
  ['taipei-radio-1931', [269, 93], -1.825],           // 新公園內，長軸依 OSM 輪廓；正面朝西（朝向 C）
  ['monopoly-bureau-1922', [206.6, 817.8], 0],         // 模型本身就是 OSM 輪廓
  ['zhongshan-hall-1936', [-279.4, -214.6], 1.309],    // 正面朝東偏南 15°（OSM 輪廓長邊）；模型原點在車寄前緣
];
const B47_SKIP = [[30, -505, 90, -470], [690, -660, 850, -500], [240, 50, 300, 135], [150, 765, 268, 872], [-400, -300, -238, -168]];
const bounds = [[-860, -1200], [-860, 870], [830, 870], [830, -1200]];   // 北界延到 -1200：第一代火車碼頭在府城北邊約 1 km
const groups = {
  // 水田與水塘（水塘依府城復原模型）
  fields: { world: 0, items: [{ type: 'surface', points: bounds, y: .18, mat: '@paddy', period: 12 }, ...QING_PONDS.map(p => ({ type: 'surface', ring: { at: L(p.at), r: p.r, n: 20 }, y: .2, mat: '@water' }))] },
  // 清代城內街道（昔世界的路面在 0.1 m 以下，會被田地蓋住，所以在這裡另畫）
  streets: { world: 0, items: [...QING_STREETS.map(([, path]) => ({ type: 'strip', points: path.map(L), w: 7, y: .2, mat: '@dirt' })), ...QING_PATHS.map(([, path]) => ({ type: 'strip', points: path.map(L), w: 3.5, y: .2, mat: '@path' }))] },
  'wall-full': { world: 0, items: [{ type: 'wall', points: closed(RING), h: 4.8, w: 3.8, mat: '@wall', cap: '@wallcap' }] },
  'moat-full': { world: 0, items: [{ type: 'strip', points: closed(RING).map(p => outward(p, 14)), w: 7, y: .21, mat: '@water' }] },
  st1: { world: 0, items: [station(1)] }, st2: { world: 0, items: [station(2)] },
  st3: { world: 1, items: [station(3)] }, st4: { world: 1, items: [station(4)] }, st5: { world: 1, items: [station(5)] },
  'wall-rest': { world: 0, items: [{ type: 'wall', points: REST, h: 4.8, w: 3.8, mat: '@wall', cap: '@wallcap' }] },
  moat: { world: 0, items: [{ type: 'strip', points: REST.map(p => outward(p, 14)), w: 7, y: .21, mat: '@water' }] },
  'west-road': { world: 0, items: [{ type: 'strip', points: WEST, w: 14, y: .22, mat: '@dirt' }] },
  'gates-qing': { world: 0, items: [gate('bei', 'tpe-gate-beimen'), gate('dong', 'tpe-gate-dongmen-qing'), gate('nan', 'tpe-gate-nanmen-qing'), gate('xnan', 'tpe-gate-xiaonanmen-qing')] },
  ximen: { world: 0, items: [gate('xi', 'tpe-gate-ximen-qing')] },
  sanxian: { world: 0, items: [
    { type: 'strip', points: closed(RING), w: 14, y: .22, mat: '@dirt' },
    { type: 'strip', points: offset(closed(RING), 15), w: 7, y: .22, mat: '@dirt' },
    { type: 'strip', points: offset(closed(RING), -15), w: 7, y: .22, mat: '@dirt' },
    { type: 'tree', points: treesNear(closed(RING), 9.5), scale: .95 },
    { type: 'tree', points: treesNear(closed(RING), -9.5), scale: .95 },
  ] },
  'gates-modern': { world: 1, items: [gate('bei', 'tpe-gate-beimen'), gate('dong', 'tpe-gate-dongmen-1966'), gate('nan', 'tpe-gate-nanmen-1966'), gate('xnan', 'tpe-gate-xiaonanmen-1966')] },
  // 1941 年（第三代站房落成）四座城門仍是清代樣貌：今世界放一份清代城門
  'gates-qing-m': { world: 1, items: [gate('bei', 'tpe-gate-beimen'), gate('dong', 'tpe-gate-dongmen-qing'), gate('nan', 'tpe-gate-nanmen-qing'), gate('xnan', 'tpe-gate-xiaonanmen-qing')] },
  ramp: { world: 1, items: [...deck(RAMP_MAIN, 9, 9, 12), ...deck(RAMP_A, 9, 0, 10), ...deck(RAMP_B, 9, 0, 9)] },
  plaza: { world: 1, items: [{ type: 'surface', ring: { at: L(G.bei.at), r: [52, 40], n: 48 }, y: .24, mat: '@pavers', period: 3 }] },
};
// ── 臺北車站五代的站區地景（2026-11-30 使用者：鐵道與周邊太冷清、部分年代有不該存在的建物）──
// 只給 taipei-station.json 的年代用；府城時間軸不受影響。可信度：鐵道線形 B（依今中華路、市民大道的舊鐵道走廊；1891 線形依 1895／1897 年古地圖套疊）、街屋與行人 C（示意）。
const hsh = n => ((Math.sin(n * 12.9898) * 43758.5453) % 1 + 1) % 1;
// 沿路兩側（或單側）的連棟街屋：面寬 4.5–6 m、進深 12–16 m，離路中心 off m，依 density 留空
function rowHouses(path, sides, { density = .8, off = 5, h = [4, 6], seed = 1, skip = () => false } = {}) {
  const out = []; let n = seed * 1000;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1], Ls = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / Ls, uz = (bz - az) / Ls, vx = -uz, vz = ux;
    for (const side of sides) for (let t = 2; t < Ls - 2;) {
      const w = 4.5 + hsh(++n) * 1.5, d = 12 + hsh(n + 5) * 4;
      const p0 = [ax + ux * t + vx * side * off, az + uz * t + vz * side * off], p1 = [p0[0] + ux * w, p0[1] + uz * w];
      const p2 = [p1[0] + vx * side * d, p1[1] + vz * side * d], p3 = [p0[0] + vx * side * d, p0[1] + vz * side * d];
      const c = [(p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2];
      if (hsh(n + 3) < density && !skip(c)) out.push({ p: [p0, p1, p2, p3].map(q => q.map(r2)), h: r2(h[0] + hsh(n + 7) * (h[1] - h[0])) });
      t += w + (hsh(n + 11) > .9 ? 4 : .2);
    }
  }
  return out;
}
const near = (c, at, r) => Math.hypot(c[0] - at[0], c[1] - at[1]) < r;
// 舊鐵道走廊：北門西側往南沿今中華路到萬華，往東沿今市民大道（1989 年地下化前的平面鐵路）
const CORRIDOR = [[-290, -745], [-150, -772], [0, -776], [224, -772], [362, -790], [591, -812], [792, -779], [900, -770]];
const SOUTHLINE = [[-290, -745], [-318, -650], [-361, -540], [-450, -110], [-520, 74], [-600, 413], [-640, 520]];
// 1891 劉銘傳鐵路（依中研院 1895「臺北及大稻埕‧艋舺略圖」、1897「日據初期臺北市街圖」套疊）：
// 西端由淡水河岸彎進大稻埕停車場（今塔城街北段），往東南斜行，貼北城牆外到東北角，再往東去錫口。
// 當時往新竹是過淡水河，城西還沒有沿今中華路的鐵道（那是 1901 年改線）。
const LINE1891 = [[-640, -1080], [-532, -1132], [-466, -1179], [-399, -1206], [-293, -1172], [-161, -1116], [-55, -1000], [51, -881], [236, -788], [488, -642], [700, -536], [900, -440]];
// 機器局支線：從機器局東側接上幹線（1897 年圖）
const SPUR1891 = [[-226, -905], [-95, -901], [38, -881], [150, -836]];
// 清代機器局（1885）圍牆範圍，依 1897 年圖
const ARSENAL = [[-366, -1022], [-230, -1010], [-240, -805], [-366, -810]];
const distToLine = (c, line) => Math.min(...line.slice(1).map((b, i) => { const a = line[i], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((c[0] - a[0]) * dx + (c[1] - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(c[0] - a[0] - t * dx, c[1] - a[1] - t * dz); }));
const ST1 = [-243.05, -1156.2], ST2 = [224.57, -718.15], ST4 = [134.57, -724.15], ST5 = [435.07, -725.55];
const QING = ['#2f3a4a', '#1f2328', '#d8cfb8', '#4a5a6a', '#6b5a48'], TAISHO = ['#2b2f35', '#e6e0d0', '#4d5b66', '#7a6650', '#c9c2b0', '#3a4a3c'];
const SHOWA = ['#2a2d31', '#ece6d8', '#56606b', '#8c7356', '#b9c4cc', '#40513f', '#a2483e'], MODERN = ['#1f2326', '#f2f2ee', '#3d5a80', '#b23a3a', '#8aa0b0', '#e0b84c', '#4f6b4f', '#7c7c84'];
// 1941：今日 OSM 建物輪廓在執行時降成 2–4 層街屋（osmtown 圖項，不把輪廓寫進資料檔），代替今天的高樓
// 1945 年航照（臺北市都發局，轟炸前）：站北是一大片調車場（約 z -925～-776），站南、城內整片低矮街屋。
// 今日大樓輪廓切成 7×13 m 的小街屋補滿街廓（split），避免整區空地。
const YARD_SKIP = [-1e4, -915, 1e4, -752];
const TOWN41 = { center: ST2, r: 650, maxArea: 2200, split: [7, 13], minArea: 25, h: [6.5, 13.5], skip: [YARD_SKIP, [90, -770, 360, -640]] };
// 1966／1977／1986：用 OSM 實際樓高，但不超過該年代上限（cap），之後蓋的超高樓壓低示意
const CITYTOWN = (cap, avoid) => ({ type: 'osmtown', center: [0, 0], r: 3000, minArea: 25, cap, skip: [YARD_SKIP, [60, -770, 360, -640]], ...(avoid ? { avoid } : {}) });
// 有忠孝橋引道的年代：引道底下與兩側 3 m 不蓋街屋（場景品質關卡 2026-12-04 抓到街屋穿過橋面）
const RAMP_AVOID = [[RAMP_MAIN, 12], [RAMP_A, 10], [RAMP_B, 9]].map(([p, w]) => ({ points: p.map(L), w: w + 6 }));
const YARD = [[-250, -852], [150, -850], [420, -836], [710, -812]];
// 站東（今北平西路一帶）OSM 沒有建物輪廓（府城地圖把站區附屬建物排除），1945 年航照是整片小街屋：
// 沿與忠孝西路平行（約 15°）的巷道排連棟街屋，避開今日大路與鐵道
const TPMAP = (() => { const c = { window: {} }; vm.runInNewContext(readFileSync(new URL('../../public/taipeicity-map.js', import.meta.url), 'utf8'), c); return c.window.TAIPEICITY; })();
const BIGROADS = TPMAP.roads.filter(r => !['footway', 'path', 'steps', 'service', 'cycleway', 'pedestrian'].includes(r.type));
const nearRoad = c => BIGROADS.some(r => distToLine(c, r.points) < r.width / 2 + 3);
const EAST41 = [-728, -696, -664, -632, -600].map(z => [[400, z], [700, z + 81]]);

const ALONG1901 = [[-159, -700], [40, -694], [200, -690], [330, -690]], NORTHGATE_ROAD = [[-159, -727], [-130, -850], [-95, -1000], [-80, -1160], [-75, -1300]];
// 大稻埕往南的河溝頭街（1897 年圖）
const HEKOUTOU = [[-445, -830], [-440, -960], [-436, -1100]];
Object.assign(groups, {
  'rail-1891': { world: 0, items: [{ type: 'rail', points: LINE1891, tracks: 1 }, { type: 'rail', points: SPUR1891, tracks: 1 }] },
  'rail-1901': { world: 0, items: [{ type: 'rail', points: CORRIDOR, tracks: 2 }, { type: 'rail', points: SOUTHLINE, tracks: 2 }] },
  'rail-postwar': { world: 1, items: [{ type: 'rail', points: CORRIDOR, tracks: 4 }, { type: 'rail', points: SOUTHLINE, tracks: 2 }, { type: 'rail', points: YARD, tracks: 12, spacing: 5 }] },
  'town-1891': { world: 0, items: [
    { type: 'blocks', wall: '#b9a88c', kind: 'plain', roof: '#7a5a48', list: [
      ...rowHouses(HEKOUTOU, [-1, 1], { density: .8, seed: 1, h: [4, 5], skip: c => distToLine(c, LINE1891) < 22 }),
      ...rowHouses(NORTHGATE_ROAD, [-1, 1], { density: .7, seed: 2, h: [3.6, 4.8], skip: c => distToLine(c, LINE1891) < 24 || distToLine(c, SPUR1891) < 14 || near(c, L(G.bei.at), 24) }),
    ] },
    // 機器局：低圍牆＋四棟長條廠房
    { type: 'blocks', wall: '#9c8f7c', kind: 'plain', roof: '#5d5249', list: [
      ...ARSENAL.map((a, i) => { const b = ARSENAL[(i + 1) % 4], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), nx = -dz / l * .6, nz = dx / l * .6; return { p: [[a[0] - nx, a[1] - nz], [b[0] - nx, b[1] - nz], [b[0] + nx, b[1] + nz], [a[0] + nx, a[1] + nz]].map(q => q.map(r2)), h: 3 }; }),
      ...[[-990, 7], [-950, 6.5], [-900, 7.5], [-850, 6]].map(([z, h], i) => ({ p: [[-345, z], [-262 + i * 2, z - 4], [-262 + i * 2, z + 18], [-345, z + 22]].map(q => q.map(r2)), h })),
    ] },
    { type: 'crowd', rect: { at: [ST1[0] - 6, ST1[1] + 26], size: [40, 12] }, count: 24, colors: QING, seed: 11 },
    { type: 'crowd', rect: { at: [-92, -980], size: [8, 220] }, count: 30, colors: QING, seed: 12 },
  ] },
  'town-1901': { world: 0, items: [
    { type: 'blocks', wall: '#c7b59a', kind: 'win', roof: '#6f5c4c', list: rowHouses(ALONG1901, [1], { density: .7, seed: 3, h: [4.5, 7], skip: c => near(c, ST2, 45) || distToLine(c, REST) < 11 }) },
    { type: 'crowd', rect: { at: [ST2[0], ST2[1] + 30], size: [60, 22] }, count: 40, colors: TAISHO, seed: 13 },
    { type: 'tree', points: ALONG1901.slice(1).map(([x, z], i) => [x + 15 + i * 3, z + 12]), scale: .9 },
  ] },
  'town-1941': { world: 1, items: [
    { type: 'blocks', wall: '#cdbfa6', kind: 'win', roof: '#6a625a', list: EAST41.flatMap((path, i) => rowHouses(path, [1], { density: .92, off: 3.5, h: [6, 9.5], seed: 30 + i, skip: c => nearRoad(c) || distToLine(c, CORRIDOR) < 18 })) },
    { type: 'osmtown', ...TOWN41, part: [0, 3], wall: '#d9cdb5', roof: '#6f6a62' },
    { type: 'osmtown', ...TOWN41, part: [1, 3], wall: '#b98e6c', roof: '#5f5650' },
    { type: 'osmtown', ...TOWN41, part: [2, 3], wall: '#e5e1d6', roof: '#7c766c' },
    { type: 'tree', points: [...Array(16)].flatMap((_, i) => [[212, -655 + i * 11], [236, -655 + i * 11]]), scale: 1.05 },
    { type: 'crowd', rect: { at: [ST2[0], ST2[1] + 40], size: [80, 30] }, count: 70, colors: SHOWA, seed: 14 },
  ] },
  // 1986：收起今日 OSM（新光摩天大樓 1993 年才完工），用同樣輪廓降成 3–10 層
  'town-1966': { world: 1, items: [{ ...CITYTOWN(15), part: [0, 2], wall: '#d6cfc0', roof: '#75716a' }, { ...CITYTOWN(15), part: [1, 2], wall: '#c4b49c', roof: '#6c665e' }] },
  'town-1977': { world: 1, items: [{ ...CITYTOWN(30, RAMP_AVOID), part: [0, 2], wall: '#d8d4ca', roof: '#77746c' }, { ...CITYTOWN(30, RAMP_AVOID), part: [1, 2], wall: '#c9b9a2', roof: '#6e6a64' }] },
  // 1986：收起今日 OSM（新光摩天大樓 1993 年才完工），用 OSM 實際樓高但上限 50 m
  'town-1986': { world: 1, items: [{ ...CITYTOWN(50, RAMP_AVOID), part: [0, 2], wall: '#d8d4ca', roof: '#77746c' }, { ...CITYTOWN(50, RAMP_AVOID), part: [1, 2], wall: '#c9b9a2', roof: '#6e6a64' }] },
  // 1947 戰後初期：四棟新模型＋中山堂（tools/blender/taipei_1947.py、zhongshan_hall_1936.py）；周邊街屋避開這幾棟
  'town-1947': { world: 1, items: [{ ...CITYTOWN(12), skip: [...CITYTOWN(12).skip, ...B47_SKIP], part: [0, 2], wall: '#d3c6ae', roof: '#6f675d' }, { ...CITYTOWN(12), skip: [...CITYTOWN(12).skip, ...B47_SKIP], part: [1, 2], wall: '#b99a7c', roof: '#655d55' }] },
  'bldg-1947': { world: 1, items: B47.map(([url, at, yaw]) => ({ type: 'model', url: `models/${url}.glb`, at, yaw, name: url })) },
  'crowd-1986': { world: 1, items: [{ type: 'crowd', rect: { at: [ST4[0], ST4[1] + 34], size: [70, 26] }, count: 80, colors: MODERN, seed: 15 }] },
  'crowd-today': { world: 1, items: [
    { type: 'crowd', rect: { at: [ST5[0], ST5[1] + 95], size: [150, 26] }, count: 110, colors: MODERN, seed: 16 },
    { type: 'tree', points: [...Array(14)].map((_, i) => [ST5[0] - 78 + i * 12, ST5[1] + 112]), scale: 1.1 },
  ] },
});

// 府城每個年代連到「同一年的臺北車站」（五代站房時間軸，place=taipei）
const stationYear = { 1891: '1891', 1900: '1901', 1905: '1901', 1947: '1941', 1966: '1941', 1977: '1941', 1986: '1986', today: 'today' };
for (const e of eras) if (stationYear[e.id]) e.link = { label: '看這一年的臺北車站', href: `./?place=taipei&year=${stationYear[e.id]}` };
const out = {
  id: 'taipei-walls', title: '臺北府城', place: 'beimen',
  note: '由 tools/eras/taipei-walls.mjs 產生，改配置請改產生器再執行。座標為臺北府城地圖本地公尺（public/taipeicity-map.js）。',
  frame: { x: 0, y: 0, z: 0, yaw: 0 },
  materials: {
    paddy: { color: '#7f9152', roughness: .95, lift: 2 }, wall: { color: '#a8a296', tex: 'concrete', roughness: .95 }, wallcap: '#8a8174',
    water: { color: '#5f7d78', roughness: .15, metalness: .05, lift: 4 }, dirt: { color: '#c2af92', tex: 'gravel', roughness: .95, lift: 4 }, path: { color: '#cbbd9c', roughness: .95, lift: 4 },
    deck: { color: '#b4b1a9', tex: 'concrete', roughness: .9 }, pier: { color: '#a19e96', tex: 'concrete', roughness: .9 }, pavers: { color: '#cfc7b8', tex: 'pavers', roughness: .9, lift: 4 },
  },
  eras, groups,
};
writeFileSync(new URL('../../public/data/eras/taipei-walls.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log('寫出 public/data/eras/taipei-walls.json：', eras.map(e => e.year + (e.goto ? '→地形' : '')).join(' → '));

// ── 臺北車站：五代站房時間軸（place=taipei）──
// 2026-11-30 使用者決定：車站與府城分成兩條時間軸、用連結互跳。群組沿用上面 taipei-walls 的定義（同一張地圖只建一次），
// 這裡只列車站自己的年代；每個年代帶 view（鏡頭跟著該代站房，取自 taipei-generations.js 的站址與鏡位）。
const ctx = { window: {} }; vm.runInNewContext(readFileSync(new URL('../../public/taipei-generations.js', import.meta.url), 'utf8'), ctx);
const GEN = ctx.window.TAIPEI_GENERATIONS;
// 舊臺北站前地圖（原點 121.517, 25.04775）→ 本地圖座標
const tp = (x, z) => [r2(x + TP[0]), r2(z + TP[1])];
// 舊站前地圖的鏡位搬到府城地圖會卡進 OSM 建物（第三代：館前路東側樓房；第五代：忠孝西路南側大樓），改用視線無遮擋的鏡位
// （以 taipeicity-map.js 建物輪廓與高度逐點檢查視線，2026-11-30）
const OFFSET_FIX = { 3: [0, 6, 80], 5: [-24, 16, 138] };
const viewOf = (g, gen) => { const [x, z] = tp(g.x, g.z), [dx, y, dz] = OFFSET_FIX[gen] || g.offset; return { at: [r2(x + dx), y, r2(z + dz)], look: [x, g.height, z] }; };
const wallsYear = { 1: '1891', 2: '1900', 3: '1966', 4: '1986', 5: 'today' };
const STATION = [
  [1, '1891', 0, ['fields', 'streets', 'wall-full', 'moat-full', 'gates-qing', 'ximen', 'st1', 'rail-1891', 'town-1891'], [['城牆、城門', 'B', '同府城 1891 年'], ['鐵道線形、停車場與機器局位置', 'B', '中研院 1895、1897 年臺北古地圖套疊'], ['大稻埕街屋、行人', 'C', '示意']]],
  [2, '1901', 0, ['fields', 'streets', 'wall-rest', 'moat', 'west-road', 'gates-qing', 'ximen', 'st2', 'rail-1901', 'town-1901'], [['城牆', 'B', '西牆 1900 年起拆除'], ['鐵道走廊', 'B', '今中華路、市民大道的舊平面鐵路'], ['站前街屋、行人', 'C', '示意']]],
  [3, '1941', 1, ['gates-qing-m', 'st3', 'rail-postwar', 'town-1941'], [['鐵道走廊與站北調車場', 'B', '1945 年航照（臺北市都發局，轟炸前）'], ['周邊街屋', 'C', '依今日 OSM 輪廓降為 2–4 層、大樓輪廓切成小街屋示意；1945 年航照可見站南整片低矮街屋']], { hideOsm: true }],
  [4, '1986', 1, ['gates-modern', 'ramp', 'st4', 'rail-postwar', 'town-1986', 'crowd-1986'], [['忠孝橋引道', 'C', '示意'], ['鐵道', 'B', '1989 年地下化前仍為平面鐵路'], ['周邊建物', 'C', '用今日 OSM 輪廓與樓高，超過 50 m 的壓低（新光摩天大樓 1993 年才完工）'], ['站北調車場', 'B', '1945、1957 年航照（臺北市都發局）']], { hideOsm: true }],
  [5, 'today', 1, ['gates-modern', 'plaza', 'st5', 'crowd-today'], [['道路、建物', 'A', 'OpenStreetMap'], ['行人、行道樹', 'C', '示意']]],
];
const stationEras = STATION.map(([gen, id, world, groups, more, extra = {}]) => {
  const g = GEN[gen - 1];
  return {
    id, year: id === 'today' ? '今' : g.year, world, groups, name: g.name, short: g.short, story: g.note, view: viewOf(g, gen),
    evidence: [['站房外觀', gen === 4 ? 'B' : 'A', g.reference], ['站址', gen === 1 || gen === 4 ? 'B' : 'A', gen === 1 || gen === 4 ? '概略定位' : 'OpenStreetMap 與館前路軸線'], ...more],
    link: { label: '看這一年的北門與府城城牆', href: `./?place=beimen&year=${wallsYear[gen]}` }, ...extra,
  };
});
const stationOut = {
  id: 'taipei-station', title: '臺北車站', place: 'taipei', groupsFrom: 'taipei-walls', follow: true,
  note: '由 tools/eras/taipei-walls.mjs 產生。群組定義在 taipei-walls.json（同一張地圖），這裡只列五代站房年代與鏡位。',
  eras: stationEras,
};
writeFileSync(new URL('../../public/data/eras/taipei-station.json', import.meta.url), JSON.stringify(stationOut, null, 1) + '\n');
console.log('寫出 public/data/eras/taipei-station.json：', stationEras.map(e => e.year).join(' → '));
