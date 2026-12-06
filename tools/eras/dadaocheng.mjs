// 產生 public/data/eras/dadaocheng.json（大稻埕・永樂町 1930 → 今日迪化街，app.js 街景引擎）。執行：node tools/eras/dadaocheng.mjs
// 地圖：public/dadaocheng-map.js（tools/maps/dadaocheng-map.mjs）。座標：臺北府城地圖本地公尺（原點 121.5128E、25.0412N），x 往東、z 往南。
// 街道配置參考使用者原創作品《島都物語》（1920–30 年代永樂町街道還原）與 OSM；建物都用積木重建，不用 AI 生成模型。
import { readFileSync, writeFileSync } from 'node:fs';
import { readOsm, roadWidth as WIDTH_OF, LAOHAO, DIHUA, FOCUS, SITES, BANK, CANAL, CANAL_W, inRiver, BANK_1884, CANAL_1884, CANAL_1884_W, PONDS_1884, pondRing, CREEKS_1884, DITCHES_1884, FARMS_1884, PIERS_1884, dihuaX, backX, inRiver1884, hash, r2, project, distToLine } from '../maps/dadaocheng-osm.mjs';

readOsm();   // 填 SITES.market、SITES.temple
const centre = p => p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]);
const inPoly = ([x, z], P) => { let on = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) on = !on; } return on; };
const area2 = p => p.reduce((a, v, i) => a + v[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * v[1], 0);

// 迪化街精緻段兩側的立面店屋（臨街 20 m；後段由地圖的 pastBuildings 接上）。巷口留空，市場、城隍廟前不蓋
const LANES = [-1443, -1490, -1534, -1540, -1589, -1597, -1605];   // 迪化街一段 14、32、46 巷、永昌街、72 巷、72 巷 8 弄 與迪化街交會的 z（約）
// 精緻段內與迪化街交會的路（民生西路、歸綏街、涼州街、各巷）：沿線位置 s 前後留空
const CROSS = (() => { const o = readOsm(), out = []; for (const r of o.roads) { if (r.name === '迪化街一段') continue; for (const q of r.points) { const p = project(q, DIHUA); if (p.d < 9 && p.s > FOCUS.from && p.s < FOCUS.to) out.push([p.s, (WIDTH_OF(r) / 2) + 1.5]); } } return out; })();
const nearSite = Q => [SITES.market, SITES.temple].some(P => Q.some(q => inPoly(q, P)) || P.some(q => inPoly(q, Q)) || Q.some(q => P.some(s => Math.hypot(s[0] - q[0], s[1] - q[1]) < 3)));
// 招牌：《島都物語》配置圖的店家（喫茶店、布料店、中藥行、名產店、茶棧、西藥店）與遊戲裡的招牌，加上大稻埕常見行業
// 1930 年代永樂町店舖地圖（使用者提供，類似大稻埕商店街圖）上讀得到的店名＋《島都物語》遊戲招牌；逐棟位置未對（C），只取店名
const SIGNS_1930 = ['乾元藥行', '神農氏大藥房', '福民醫院', '高田商店', '新集益', '東西藥房', '同益號', '利源商店', '大山商店', '萬國茶莊', '錦記製茶', '南興洋行', '林謙記', '榮茂商會', '瑞竹商店', '興進商店', '周源成', '稻新醫院', '寶來軒', '永樂茶棧', '高砂名產店', '烏龍名茶', '川島商行', '喫茶店'];
const SIGNS_TODAY = ['南北貨', '布行', '中藥', '茶行', '乾貨', '咖啡', '花布', '藝埕', '漢藥', '茶棧'];
// 2026-12-04 依《島都物語》遊戲畫面與 1923 年迪化街明信片修正：街道較寬（立面間約 12 m）、兩側明溝，
// 二三層樓房為主、平頂女兒牆／欄杆／巴洛克山頭（不是三角山牆），紅磚、洗石子、灰色石材混搭，亭仔腳只有部分
export const FRONT_OFF = 6, FRONT_DEPTH = 18.5;
const signsOut = { 0: [], 1: [] }, signHouse = { 0: [], 1: [] };   // signHouse：每塊招牌掛在第幾棟店屋（1945 燒毀的店屋招牌一起拿掉）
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
      if (CROSS.some(([c, h]) => s + w > c - h && s < c + h)) continue;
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
        signHouse[+modern].push(list.length - 1);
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
const cross = (a, b, c, d) => { const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (!den) return null;
  const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den, u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [r2(a[0] + t * (b[0] - a[0])), r2(a[1] + t * (b[1] - a[1]))] : null; };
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
  // 南口新段跨過貴德街：較寬的石板橋
  for (const r of D.pastRoads.filter(r => r.name === '貴德街')) for (let i = 0; i < r.points.length - 1; i++) for (let j = 0; j < CANAL.length - 1; j++) {
    const X = cross(r.points[i], r.points[i + 1], CANAL[j], CANAL[j + 1]);
    if (X) out.push({ at: X, yaw: r2(Math.atan2(r.points[i + 1][0] - r.points[i][0], r.points[i + 1][1] - r.points[i][1]) * 1000) / 1000, w: 6, stone: true });
  }
  return out;
})();
// 河道在陸地上的一段（南口伸進淡水河，岸壁只做到岸邊）；水面多伸進河裡 2 m 接住河面
const CANAL_LAND = CANAL.map((p, i, A) => { if (!inRiver(p)) return p; const q = A[i === 0 ? 1 : i - 1]; let lo = 0, hi = 1; for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2, x = [p[0] + (q[0] - p[0]) * m, p[1] + (q[1] - p[1]) * m]; if (inRiver(x)) lo = m; else hi = m; } return [r2(p[0] + (q[0] - p[0]) * hi), r2(p[1] + (q[1] - p[1]) * hi)]; })
  .filter((p, i, A) => !i || p[0] !== A[i - 1][0] || p[1] !== A[i - 1][1]);
const CANAL_MOUTH = (() => { const [a, b] = CANAL_LAND, L = Math.hypot(a[0] - b[0], a[1] - b[1]); return [[r2(a[0] + (a[0] - b[0]) / L * 2), r2(a[1] + (a[1] - b[1]) / L * 2)], ...CANAL_LAND]; })();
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
// 河岸石岸在河道口斷開
const QUAY = (() => { const s0 = project(CANAL_LAND[0], BANK).s, h = CANAL_W / 2 + 3, L = polyLen(BANK); return [subLine(BANK, 0, s0 - h), subLine(BANK, s0 + h, L)]; })();
const CANAL_WALLS = [1, -1].flatMap(side => {
  const P = offsetLine(CANAL_LAND, side * (CANAL_W / 2 + .35)), L = polyLen(P);
  const gaps = CANAL_BRIDGES.map(b => { const s = project(b.at, P).s, h = b.w / 2 + (b.stone ? 3.2 : 1.4); return [s - h, s + h]; }).sort((a, b) => a[0] - b[0]);
  const runs = []; let s0 = 0;
  for (const [a, b] of gaps) { if (a - s0 > 1.5) runs.push([s0, a]); s0 = Math.max(s0, b); }
  if (L - s0 > 1.5) runs.push([s0, L]);
  return runs.map(([a, b]) => ({ type: 'wall', points: subLine(P, a, b), h: .95, w: .7, mat: '@canalwall', cap: '@stone', crenel: false }));
});
// ── 清末 1884 ──
const RIVER_1884 = [...BANK_1884, [-900, BANK_1884.at(-1)[1]], [-900, BANK_1884[0][1]]];
const QING_GEO = (() => { const geo = readFileSync(new URL('../../public/dadaocheng-map.js', import.meta.url), 'utf8'); return JSON.parse(geo.slice(geo.indexOf('=') + 1).trim().replace(/;$/, '')); })();
// 小巷走到水道邊就架木板橋
const QING_BRIDGES = QING_GEO.pastRoads.filter(r => (!r.layer || r.layer === '1884') && /巷$/.test(r.name)).flatMap(r => [[r.points[0], r.points[1]], [r.points.at(-1), r.points.at(-2)]])
  .filter(([q]) => distToLine(q, CANAL_1884) < CANAL_1884_W / 2 + 3)
  .map(([q, o]) => ({ at: q, yaw: r2(Math.atan2(o[0] - q[0], o[1] - q[1]) * 1000) / 1000, w: 3 }))
  // 建昌街（今貴德街）跨過水道南口：較寬的石板橋
  .concat((() => { const out = []; for (const r of QING_GEO.pastRoads.filter(r => r.name === '貴德街')) for (let i = 0; i < r.points.length - 1; i++) for (let j = 0; j < CANAL_1884.length - 1; j++) {
    const [a, b] = [r.points[i], r.points[i + 1]], [c, d] = [CANAL_1884[j], CANAL_1884[j + 1]], den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (!den) continue;
    const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den, u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) out.push({ at: [r2(a[0] + t * (b[0] - a[0])), r2(a[1] + t * (b[1] - a[1]))], yaw: r2(Math.atan2(b[0] - a[0], b[1] - a[1]) * 1000) / 1000, w: 6, stone: true });
  } return out; })());
// 水道在陸地上的一段（兩端出口伸進淡水河，土堤只做到岸邊）；水面多伸進河裡 2 m 接住河面
const CANAL84_LAND = CANAL_1884.map((p, i, A) => { if (!inRiver1884(p)) return p; const q = A[i === 0 ? 1 : i - 1]; let lo = 0, hi = 1; for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2, x = [p[0] + (q[0] - p[0]) * m, p[1] + (q[1] - p[1]) * m]; if (inRiver1884(x)) lo = m; else hi = m; } return [r2(p[0] + (q[0] - p[0]) * hi), r2(p[1] + (q[1] - p[1]) * hi)]; })
  .filter((p, i, A) => !i || p[0] !== A[i - 1][0] || p[1] !== A[i - 1][1]);
// 土堤：水道兩岸的低矮土石堤（橋處留缺口），讓水面看起來低於地面
const ext = (a, b, m) => { const L = Math.hypot(a[0] - b[0], a[1] - b[1]); return [r2(a[0] + (a[0] - b[0]) / L * m), r2(a[1] + (a[1] - b[1]) / L * m)]; };
const CANAL84_MOUTHS = [ext(CANAL84_LAND[0], CANAL84_LAND[1], 2), ...CANAL84_LAND, ext(CANAL84_LAND.at(-1), CANAL84_LAND.at(-2), 2)];
const QING_BANKS = [1, -1].flatMap(side => {
  const P = offsetLine(CANAL84_LAND, side * (CANAL_1884_W / 2 + .5)), L = polyLen(P);
  const gaps = QING_BRIDGES.map(b => { const s = project(b.at, P).s; return [s - b.w / 2 - (b.stone ? 4 : 1.7), s + b.w / 2 + (b.stone ? 4 : 1.7)]; }).sort((a, b) => a[0] - b[0]);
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
const QING_BOATS = [[-1345, 3, 2], [-1400, 3, -2], [-1440, 2, 2], [-1472, 2, 2], [-1520, 3, -2], [-1565, 3, 2], [-1622, 2, 2], [-1660, 3, -2], [-1690, 3, -1.5], [-1735, 2, 2], [-1760, 2, 2], [-1805, 3, -2]].map(([z, n, off]) => [...canal84At(z), n, off])
  // 兩個出口：往河裡划出去的運茶小舟
  .concat([[-458, -1305, -1.35, 3, 0], [-487, -1298, -1.4, 2, 0], [-430, -1855, -1.8, 3, 0], [-452, -1861, -1.6, 2, 0]]);
// 挑夫與船夫（積木小人）：kind 'pole' 扁擔挑兩簍茶、'sack' 肩扛麻袋、'boat' 撐篙；yaw 為面向
const porter = ([x, z, yaw, kind, yb], i) => { const s = Math.sin(yaw), c = Math.cos(yaw), P = (f, r) => [r2(x + s * f + c * r), r2(z + c * f - s * r)], y0 = yb ?? (kind === 'boat' ? .6 : 0);
  const cloth = ['@coolie', '@coolie2', '@coolie3'][i % 3];
  return [
    { type: 'cylinder', at: [x, z], y: y0 + .42, r: .12, h: .84, mat: '@coolieleg' },
    { type: 'cylinder', at: [x, z], y: y0 + 1.12, r: .2, h: .62, mat: cloth },
    { type: 'cylinder', at: [x, z], y: y0 + 1.55, r: .11, h: .24, mat: '@skin' },
    { type: 'cylinder', at: [x, z], y: y0 + 1.7, r: .34, h: .06, mat: '@douli' },
    ...(kind === 'pole' ? [{ type: 'box', at: [x, z], y: y0 + 1.42, size: [1.9, .05, .05], mat: '@mast', yaw: r2(yaw) },
      ...[-.88, .88].flatMap(r => [{ type: 'cylinder', at: P(0, r), y: y0 + .62, r: .24, h: .42, mat: '@teabox' }, { type: 'box', at: P(0, r), y: y0 + 1.05, size: [.03, .7, .03], mat: '@mast' }])]
      : kind === 'sack' ? [{ type: 'box', at: P(-.12, 0), y: y0 + 1.5, size: [.62, .34, .42], mat: '@sack', yaw: r2(yaw) }]
      : [{ type: 'box', at: P(.35, .2), y: y0 + 1.3, size: [.05, 3.2, .05], mat: '@mast', yaw: r2(yaw) }]),
  ];
};
// 碼頭邊：每艘小舟旁岸上兩三人搬貨，船上一人撐篙；渡頭與出口也有人
const PORTERS = [];
QING_BOATS.forEach(([x, z, yaw, n, off], i) => {
  const s = Math.sin(yaw), c = Math.cos(yaw), side = off >= 0 ? 1 : -1, bx = x + c * off, bz = z - s * off;
  PORTERS.push([r2(bx - s * 1.6), r2(bz - c * 1.6), yaw + Math.PI, 'boat']);
  if (off === 0) return;
  const bank = CANAL_1884_W / 2 + 1.3 - Math.abs(off);
  // 岸上（土堤與店屋簷口之間約 3 m）：面朝店屋或水道走，扁擔順著水道方向
  for (let k = 0; k < 2 + (i % 2); k++) PORTERS.push([r2(bx + c * side * (bank + k * .3) + s * (k * 2.4 - 2.4)), r2(bz - s * side * (bank + k * .3) + c * (k * 2.4 - 2.4)), yaw + side * Math.PI / 2 * (k % 2 ? -1 : 1), k === 1 ? 'sack' : 'pole']);
});
PIERS_1884.forEach(([x, z], i) => { PORTERS.push([x - 6, z - .2, Math.PI / 2, 'sack', .73], [x - 13, z + .2, -Math.PI / 2, 'pole', .73], [x - 12, z + 3.4, 0, 'boat']); });
// 水道邊卸下的茶箱堆
const CRATE_STACKS = QING_BOATS.filter(b => b[4]).map(([x, z, yaw, n, off], i) => { const s = Math.sin(yaw), c = Math.cos(yaw), side = off >= 0 ? 1 : -1, d = CANAL_1884_W / 2 + 1.8, at = [r2(x + c * side * d + s * 5.2), r2(z - s * side * d + c * 5.2)];
  if (QING_BRIDGES.some(b => Math.hypot(b.at[0] - at[0], b.at[1] - at[1]) < b.w / 2 + 8.5)) return [];
  return [{ type: 'box', at, y: .4, size: [1.3, .8, 1.9], mat: '@teabox', yaw: r2(yaw) }, ...(i % 2 ? [{ type: 'box', at, y: 1.05, size: [.9, .5, 1.2], mat: '@teabox', yaw: r2(yaw + .2) }] : [])]; }).flat();
// 戎克船：河上船身＋兩根桅杆＋帆（示意）
const JUNKS = [[-532, -1312, .5], [-492, -1890, -.35], [-520, -1450, .1], [-505, -1560, -.15], [-540, -1640, .2], [-510, -1760, 0], [-545, -1890, -.1], [-520, -2010, .15]];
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
const nearCreek = (c, pad) => CREEKS_1884.some(k => distToLine(c, k.points) < k.w / 2 + pad);
for (let x = -330; x < 430; x += 24) for (let z = -1205; z > -2470; z -= 20) {
  const c = [x + 11, z - 9], bx = backX(c[1]);
  if (c[0] < dihuaX(c[1]) + 52 || (bx !== null && c[0] < bx + 40)) continue;
  if (PONDS_1884.some(p => Math.hypot((c[0] - p.at[0]) / (p.r[0] * 1.2 + 13), (c[1] - p.at[1]) / (p.r[1] * 1.2 + 11)) < 1)) continue;
  if (nearCreek(c, 9) || FARMS_1884.some(([fx, fz]) => Math.abs(c[0] - fx) < 25 && c[1] > fz - 36 && c[1] < fz + 22)) continue;
  PADDIES.push({ type: 'surface', rect: { at: c.map(r2), size: [22.6, 18.6] }, y: .1, mat: hash(x * 7 + z) > .3 ? '@paddy' : '@paddydry', period: 6 });
}
// 淡水河對岸（今三重一帶）也是一片田
for (let x = -1500; x < -930; x += 24) for (let z = -1165; z > -2470; z -= 20) PADDIES.push({ type: 'surface', rect: { at: [x + 11, z - 9], size: [22.6, 18.6] }, y: .1, mat: hash(x * 5 + z * 3) > .35 ? '@paddy' : '@paddydry', period: 6 });
// 溝圳：草岸＋水面；過中北街處架石板橋
const CREEK_ITEMS = CREEKS_1884.flatMap(k => [
  { type: 'strip', points: k.points, w: k.w + 2.6, y: .14, mat: '@grassbank', period: 5 },
  { type: 'strip', points: k.points, w: k.w, y: .22, mat: '@canal', period: 7 },
]);
const DITCH_ITEMS = DITCHES_1884.map(points => ({ type: 'strip', points, w: 1.3, y: .17, mat: '@canal', period: 5 }));
const CREEK_BRIDGES = (() => { const k = CREEKS_1884[1].points, out = []; for (let i = 0; i < k.length - 1; i++) { const [a, b] = [k[i], k[i + 1]], dx = dihuaX(a[1]); if ((a[0] - dx) * (b[0] - dx) <= 0) { const t = (dx - a[0]) / (b[0] - a[0]); out.push({ at: [r2(dx), r2(a[1] + t * (b[1] - a[1]))], yaw: r2(Math.atan2(b[0] - a[0], b[1] - a[1])) }); } } return out; })();
// 渡頭：岸邊伸進河裡的木棧橋＋繫在旁邊的小舟
const PIER_ITEMS = PIERS_1884.flatMap(([x, z], i) => [
  { type: 'box', at: [x - 8, z], y: .55, size: [18, .35, 3], mat: '@plank' },
  ...[-16, -10, -4].flatMap(dx => [-1.75, 1.75].map(dz => ({ type: 'cylinder', at: [x + dx, z + dz], y: .5, r: .14, h: 1.2, mat: '@mast' }))),
  { type: 'box', at: [x - 12, z + 3.4], y: .4, size: [5.5, .35, 1.5], mat: '@boat', yaw: 0 },
  ...(i % 2 ? [] : [{ type: 'box', at: [x - 11, z + 3.4], y: .8, size: [1, .5, 1], mat: '@teabox' }]),
]);
// 清末街廓內部的菜園、水井、樹（tools/maps/dadaocheng-map.mjs 排出 qingYards；2026-12-06 第六輪，示意 C）
const YARD_ITEMS = [], YARD_TREES = [];
for (const [i, Y] of (QING_GEO.qingYards || []).entries()) {
  const c = Math.cos(Y.yaw), sn = Math.sin(Y.yaw), off = a => [r2(Y.at[0] + c * a), r2(Y.at[1] - sn * a)];
  YARD_ITEMS.push({ type: 'box', at: Y.at, y: .07, size: [Y.d, .14, Y.w], mat: '@dirt', yaw: Y.yaw });
  if (Y.k === 'veg') for (let a = -Y.d / 2 + .9; a < Y.d / 2 - .5; a += 1.3) YARD_ITEMS.push({ type: 'box', at: off(a), y: .2, size: [.6, .26, Y.w - 1.2], mat: '@grassbank', yaw: Y.yaw });
  else if (Y.k === 'well') { YARD_ITEMS.push({ type: 'cylinder', at: Y.at, y: .4, r: .7, h: .8, mat: '@stone' }, { type: 'box', at: off(1.6), y: .35, size: [.5, .7, .5], mat: '@bucket', yaw: Y.yaw }); YARD_TREES.push(off(-Y.d / 2 + 1)); }
  else YARD_TREES.push(Y.at, ...(hash(i + 5) < .5 ? [off(Y.d / 2 - 1)] : []));
}
// 三合院屋後竹圍、院前曬穀埕
const FARM_TREES = FARMS_1884.flatMap(([x, z], i) => [[-12, -17], [-5, -18], [3, -17], [11, -16], [14, -8], [-14, -6]].filter((_, k) => hash(i * 9 + k) > .2).map(([dx, dz]) => [x + dx, z + dz]));
const FARM_YARDS = FARMS_1884.map(([x, z]) => ({ type: 'surface', rect: { at: [x, z + 2], size: [9.6, 12] }, y: .13, mat: '@dirt', period: 4 }));
// 細節店屋：避開城隍廟、水道木橋與溝圳石橋
const lotCorners = L => { const s = Math.sin(L.yaw), c = Math.cos(L.yaw); return [[-L.w / 2, -.8], [L.w / 2, -.8], [L.w / 2, L.d + .5], [-L.w / 2, L.d + .5]].map(([x, z]) => [L.at[0] + c * x + s * z, L.at[1] - s * x + c * z]); };
const NO_LOT = [{ box: [TM[0] - 9, TM[1] - 16, TM[0] + 9, TM[1] + 13] }, ...QING_BRIDGES.map(b => ({ at: b.at, r: b.stone ? 11 : 9 })), ...CREEK_BRIDGES.map(b => ({ at: b.at, r: 8 })), ...PIERS_1884.map(([x, z]) => ({ at: [x, z], r: 5 }))];
const QING_LOTS = QING_GEO.qingLots.filter(L => !lotCorners(L).concat([L.at]).some(([x, z]) => NO_LOT.some(n => n.box ? x > n.box[0] && x < n.box[2] && z > n.box[1] && z < n.box[3] : Math.hypot(x - n.at[0], z - n.at[1]) < n.r)));
// 南北貨市集：南街（今迪化街）兩側騎樓前一路擺攤，攤前堆米袋、茶簍
const qingStalls = () => Array.from({ length: 34 }, (_, i) => { const s = 20 + i * 15.5, side = i % 2 ? 1 : -1, p = pointAt(s);
  return { type: 'stall', at: along(s, side, 2.7), yaw: r2(Math.atan2(-p.vz, p.vx) * 1000) / 1000 + (side > 0 ? 0 : 0), size: [2.6, 1.6], canvas: ['#cdbb94', '#b9a27a', '#d8c9a6', '#a88f68'][i % 4] }; })
  .filter(it => !inRiver1884(it.at) && Math.hypot(it.at[0] - TM[0], it.at[1] - TM[1]) > 12);
const qingSacks = st0 => st0.flatMap((st, i) => i % 3 ? [] : [{ type: 'box', at: [r2(st.at[0] + 1.6), r2(st.at[1] + 1)], y: .3, size: [1.4, .6, 1], mat: '@sack' }]);
// ── 1915（市區改正前後）── 清末街區與新市街並存：水道收窄砌石岸、一半埤塘填平、東邊田裡闢新路蓋街屋、迪化街與貴德街部分店屋改建成紅磚洋樓立面
const NEW15 = { roads: QING_GEO.pastRoads.filter(r => r.layer === '1915'), blds: QING_GEO.pastBuildings.filter(b => b.layer === '1915').map(b => centre(b.points)) };
const near15 = (c, pad) => NEW15.blds.some(q => Math.hypot(q[0] - c[0], q[1] - c[1]) < pad) || NEW15.roads.some(r => distToLine(c, r.points) < r.width / 2 + pad - 4);
const PONDS_FILLED = PONDS_1884.map((p, i) => hash(i * 3.7 + 1) < .45 || near15(p.at, Math.max(...p.r) + 8));
const PADDIES_1915 = PADDIES.filter(it => it.rect.at[0] < -900 || !near15(it.rect.at, 16));
const CANAL15_W = 8;
const CANAL15_WALLS = [1, -1].flatMap(side => {
  const P = offsetLine(CANAL84_LAND, side * (CANAL15_W / 2 + .35)), L = polyLen(P);
  const gaps = QING_BRIDGES.map(b => { const s = project(b.at, P).s, h = b.w / 2 + (b.stone ? 4 : 1.7); return [s - h, s + h]; }).sort((a, b) => a[0] - b[0]);
  const runs = []; let s0 = 0;
  for (const [a, b] of gaps) { if (a - s0 > 1.5) runs.push([s0, a]); s0 = Math.max(s0, b); }
  if (L - s0 > 1.5) runs.push([s0, L]);
  return runs.map(([a, b]) => ({ type: 'wall', points: subLine(P, a, b), h: .95, w: .7, mat: '@canalwall', cap: '@stone', crenel: false }));
});
const KIM = QING_GEO.pastRoads.filter(r => r.name === '貴德街' && r.layer !== '1930');
const LOTS_1915 = QING_LOTS.filter(L => !lotCorners(L).some(q => inPoly(q, SITES.market)) && Math.hypot(L.at[0] - MK[0], L.at[1] - MK[1]) > 30).map((L, i) => {
  const k = hash(L.at[0] * 1.31 + L.at[1] * .71), onDihua = project(L.at, DIHUA).d < 12, onKim = KIM.some(r => distToLine(L.at, r.points) < 10);
  return (onDihua && k < .42) || (onKim && k < .55) ? { ...L, west: 1, f: 2, swallow: 0, open: hash(i + 7) < .6 ? 1 : 0 } : L;
});
const MIX_1915 = ['#2f3a4f', '#1f2226', '#5b6470', '#e6e0d0', '#7a6a52', '#2b2f35', '#c9c2b0', '#3c4a5e'];
const QING = ['#2f3a4f', '#1f2226', '#5b6470', '#3c4a5e', '#7a6a52', '#4a3f35', '#26344a'];
const TEA_BOATS = [[-1337, 2], [-1347, 3], [-1432, 3], [-1467, 2], [-1505, 3], [-1543, 2]].map(([z, n]) => [...canalAt(z), n]);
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
    id: '1884', year: '1884', world: 0, groups: ['town-1884', 'shops-1884', 'river-1884', 'fields-1884', 'yards-qing', 'market-1884', 'temple', 'crowd-1884'],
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
    id: '1915', year: '1915', world: 0, groups: ['town-1884', 'town-1915', 'shops-1915', 'river-1915', 'fields-1915', 'yards-qing', 'market-1884', 'market-1930', 'temple', 'crowd-1915'],
    name: '大稻埕・新舊交替', short: '清式街屋與洋樓並存',
    story: '日本統治二十年後，大稻埕正在換衣服。總督府推動市區改正，1911 年大颱風又吹垮不少土埆街屋，迪化街（當時的南街、中北街）與建昌街一間間改建成紅磚洋樓：一樓退出亭仔腳，二樓開拱窗，屋頂前面立起女兒牆。沒改建的閩南紅瓦店屋還夾在中間，新舊並排。1908 年永樂市場開辦。西邊的水道開始淤積，砌上石岸、收窄，田間的埤塘填掉一半；東邊的水田闢出新路，一排排新街屋從田裡長出來，到 1920 年代就連成後來的永樂町、太平町。',
    evidence: [
      ['霞海城隍廟位置', 'A', 'OpenStreetMap；1859 年建廟，原址至今'],
      ['市區改正、1911 年颱風後改建洋樓立面', 'B', '日治時期臺北市區改正與迪化街立面改建的一般歷史；改建比例與哪幾棟改建為示意'],
      ['永樂市場（1908 開辦）', 'B', '開辦年份；外觀沿用 1930 年代場景的示意'],
      ['水道收窄、埤塘填平', 'C', '介於使用者提供的清末地圖與 1945 航照之間的過渡示意'],
      ['東側新市街', 'C', '從 1930 年代路網挑一部分先蓋起來的示意，不是當年實測'],
    ],
  },
  {
    id: '1923', year: '1923', world: 0, groups: ['town-1930', 'river-1930', 'market-1930', 'temple', 'tank-1930', 'shops-1930', 'street-1930', 'festival-1923', 'crowd-1923'],
    name: '大稻埕・城隍祭', short: '霞海城隍遶境',
    story: '大正年間，每年農曆五月十三霞海城隍誕辰，是臺北最盛大的祭典，俗話說「五月十三人看人」。永樂町通家家戶戶掛起燈籠，神轎從廟前出發，八將、旗隊、鑼鼓與陣頭一路往南，兩側街屋的亭仔腳與樓上擠滿看熱鬧的人，各地信徒搭火車、坐船湧進大稻埕。這一年永樂座還沒蓋（1924 年開幕），市場前與廟埕擠得水洩不通。',
    evidence: [
      ['霞海城隍廟位置', 'A', 'OpenStreetMap；1859 年建廟，原址至今'],
      ['城隍遶境日期與盛況', 'B', '農曆五月十三霞海城隍誕辰遶境，日治時為臺北最大祭典（「五月十三人看人」）'],
      ['燈籠、神轎、八將、旗隊位置', 'C', '示意；氣氛參考使用者原創作品《島都物語》'],
      ['街屋、市場', 'C', '沿用 1930 年代場景（1923 明信片中街屋已多為二三層洋樓立面）'],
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
    id: '1945', year: '1945', world: 0, groups: ['town-1930', 'river-1930', 'market-1930', 'temple', 'tank-1930', 'theatre', 'shops-1945', 'street-1945', 'war-1945', 'crowd-1945'],
    name: '大稻埕・空襲', short: '臺北大空襲',
    story: '1945 年 5 月 31 日，美軍對臺北進行戰爭期間最猛烈的轟炸，城內總督府一帶受創最重，大稻埕也有街屋中彈起火。永樂町通上幾處店屋只剩焦黑的斷牆與瓦礫，濃煙往河岸飄；街上行人稀少，穿國民服、燈籠褲的居民在店前備著防火用水，市場前院挖了防空壕，廟埕堆起沙包。幾個月後戰爭結束，這條街慢慢恢復成南北貨的集散地。',
    evidence: [
      ['臺北大空襲日期', 'A', '1945 年 5 月 31 日美軍轟炸臺北'],
      ['大稻埕中彈位置與毀損棟數', 'C', '示意：只挑四處、各燒毀附近幾棟店屋，不是實際中彈紀錄'],
      ['防空壕、沙包、防火用水', 'C', '戰時常見設施，位置示意'],
      ['街屋、市場、永樂座', 'C', '沿用 1930 年代場景'],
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

// ── 1923 城隍祭（農曆五月十三霞海城隍遶境，參考《島都物語》）：跨街燈籠串、廟前到市場的遶境隊伍、兩側看熱鬧人潮；永樂座 1924 才開，不放 ──
const sOf = q => project(q, DIHUA).s, S_TEMPLE = r2(sOf(TM)), S_MARKET = r2(sOf(centre(SITES.market)));
const crossLine = (s, h = FRONT_OFF - .4) => [along(s, -1, h), along(s, 1, h)];
const yawAt = s => { const p = pointAt(s); return r2(Math.atan2(p.vx, p.vz) * 1000) / 1000; };   // 沿街方向（box 的 z 軸順著街）
const FEST_LINES = []; for (let s = FOCUS.from + 8; s < 560; s += 9) if (!CROSS.some(([c, h]) => Math.abs(s - c) < h + 1)) FEST_LINES.push(crossLine(s));
// 遶境隊伍：神轎（紅轎身＋頂）、八將（彩面，以亮色人群示意）、旗隊、鑼鼓；從廟前往南走在街心
const PROCESSION = (() => {
  const out = [], s0 = S_TEMPLE - 14;
  [0, 1].forEach(k => { const s = s0 - k * 26, [x, z] = along(s, 1, 0), yaw = yawAt(s);
    out.push({ type: 'box', at: [x, z], y: 1.55, size: [1.3, 1.5, 1.7], mat: '@sedan', yaw, name: 'sedan' }, { type: 'box', at: [x, z], y: 2.45, size: [1.6, .3, 2], mat: '@gold', yaw, name: 'sedan' },
      ...[-1, 1].map(side => ({ type: 'box', at: along(s, side * .75, 0), y: 1.05, size: [.1, .1, 4.4], mat: '@pole', yaw, name: 'sedan' }))); });
  for (let k = 0; k < 8; k++) { const s = s0 - 60 - k * 5, side = k % 2 ? 1 : -1, [x, z] = along(s, side, 1.6);
    out.push({ type: 'cylinder', at: [x, z], y: 2.6, r: .05, h: 5.2, mat: '@pole' }, { type: 'box', at: [r2(x), r2(z)], y: 4.4, size: [.05, 1.6, .9], mat: k % 3 ? '@flagred' : '@flaggold', yaw: yawAt(s) }); }
  return out;
})();
const FEST_CROWD = ['#c8302a', '#2a5a8a', '#e8d84a', '#1f2226', '#f0e6cf', '#3a7a4a', '#d9a43a'];
const crowdBand = (side, from, to, count, seed, cols) => ({ type: 'crowd', points: Array.from({ length: count }, (_, i) => along(from + hash(seed * 100 + i) * (to - from), side, 3 + hash(seed * 100 + i + 50) * 2.2)), colors: cols, seed });

// ── 1945 臺北大空襲（5 月 31 日）：部分店屋中彈燒毀（只剩斷牆與瓦礫、冒煙），其餘照舊；沙包、防火水桶、防空壕，行人稀少 ──
// 中彈位置為示意（C）：大稻埕受損比城內輕，這裡只挑四處、各毀掉附近幾棟
const HITS = [130, 395, 610, 790].map((s, i) => ({ s, side: i % 2 ? 1 : -1, r: 9 + i % 2 * 4 }));
const RUINED = new Set(SHOPS_1930.map((b, i) => [i, b]).filter(([, b]) => HITS.some(h => { const c = centre(b.p); const p = project(c, DIHUA); return Math.abs(p.s - h.s) < h.r && Math.sign(-(c[0] - pointAt(p.s).x) * pointAt(p.s).vx - (c[1] - pointAt(p.s).z) * pointAt(p.s).vz) === -h.side || Math.abs(p.s - h.s) < h.r * .45; })).map(([i]) => i));
const RUINS = [...RUINED].flatMap(i => { const Q = SHOPS_1930[i].p, n = 9000 + i, out = [];
  // 側牆與後牆剩下高低不齊的斷牆，臨街面只剩兩截
  for (const [a, b, k] of [[Q[1], Q[2], 1], [Q[2], Q[3], 2], [Q[3], Q[0], 3]]) out.push({ type: 'wall', points: [a, b], h: r2(1.4 + hash(n + k) * 3.6), w: .35, mat: hash(n + k + 5) < .5 ? '@charred' : '@brickburnt', crenel: false, name: 'ruin' });
  const [a, b] = [Q[0], Q[1]], m = t => [r2(a[0] + (b[0] - a[0]) * t), r2(a[1] + (b[1] - a[1]) * t)];
  out.push({ type: 'wall', points: [a, m(.22)], h: r2(2 + hash(n + 9) * 3), w: .35, mat: '@brickburnt', crenel: false, name: 'ruin' }, { type: 'wall', points: [m(.8), b], h: r2(1 + hash(n + 11) * 2), w: .35, mat: '@charred', crenel: false, name: 'ruin' });
  // 瓦礫：屋內散落的磚堆與焦黑木料
  const c = centre(Q);
  for (let k = 0; k < 7; k++) { const t = hash(n + 20 + k), u = hash(n + 40 + k), at = [r2(Q[0][0] + (Q[1][0] - Q[0][0]) * (.2 + t * .6) + (Q[3][0] - Q[0][0]) * (.15 + u * .6)), r2(Q[0][1] + (Q[1][1] - Q[0][1]) * (.2 + t * .6) + (Q[3][1] - Q[0][1]) * (.15 + u * .6))];
    out.push({ type: 'box', at, y: .35, size: [r2(.8 + hash(n + 60 + k) * 1.4), .7, r2(.8 + hash(n + 70 + k) * 1.2)], mat: k % 3 ? '@rubble' : '@charred', yaw: r2(hash(n + 80 + k) * 3), name: 'rubble' }); }
  void c; return out; });
const SMOKES = HITS.map((h, i) => ({ type: 'smoke', at: along(h.s, h.side, FRONT_OFF + 8), h: 34 + i * 6, n: 26, r: 2, opacity: .42, seed: 11 + i, drift: [10, -6] }));
const WAR_PROPS = [
  // 城隍廟前、市場口的沙包牆
  ...[-4, 4].map(o => ({ type: 'box', at: [r2(TM[0] - 8.5), r2(TM[1] + o)], y: .55, size: [1, 1.1, 3.2], mat: '@sack' })),
  { type: 'box', at: [-252, -1534], y: .55, size: [1, 1.1, 4], mat: '@sack' },
  // 防空壕：市場前院的覆土壕（土堆＋入口）
  { type: 'box', at: [-243, -1512], y: .7, size: [5, 1.4, 9], mat: '@earth', yaw: .09 }, { type: 'box', at: [-245.6, -1512], y: .55, size: [.4, 1.1, 1.2], mat: '@charred', yaw: .09 },
  // 防火用水桶：沿街每隔一段一個
  ...Array.from({ length: 16 }, (_, i) => { const s = FOCUS.from + 30 + i * 55, side = i % 2 ? 1 : -1; return { type: 'cylinder', at: along(s + 6, side, FRONT_OFF - 1), y: .45, r: .45, h: .9, mat: '@bucket' }; }),
];
const WAR = ['#6b6a4a', '#3e3a35', '#55524a', '#2f2d2a', '#7a7462', '#4a4a3e'];
const SHOPS_1945 = SHOPS_1930.filter((_, i) => !RUINED.has(i));
function streetItems(signs) { return [
    { type: 'strip', points: sideLine(1, FRONT_OFF - .6), w: .7, y: .2, mat: '@gutter' },
    { type: 'strip', points: sideLine(-1, FRONT_OFF - .6), w: .7, y: .2, mat: '@gutter' },
    ...signs,
    // 電線桿與街邊攤販（遊戲畫面裡沿街的帆布攤）合併成少數網格
    { type: 'merged', items: [{ type: 'poles', points: sideLine(1, FRONT_OFF - 1.8), step: 28, h: 8.5 }, // 電線桿在 sideLine 每個頂點（每 12 m）一根：攤子放在兩根桿子中間
    ...Array.from({ length: 10 }, (_, i) => [FOCUS.from + 12 * Math.round((20 + i * 31) / 12) + 6, i]).map(([s, i]) => { const side = i % 2 ? 1 : -1; return { type: 'stall', at: along(s, side, FRONT_OFF - 3.3), yaw: r2(Math.atan2(-pointAt(s).vz, pointAt(s).vx) * 1000) / 1000, size: [2.6, 1.6], canvas: ['#d9ccad', '#c9a978', '#e2d8c2'][i % 3] }; })] },
]; }
const groups = {
  'river-1930': { world: 0, items: [
    { type: 'surface', points: RIVER, y: .2, mat: '@water', period: 10 },
    ...QUAY.map(points => ({ type: 'strip', points, w: 3, y: .26, mat: '@quay' })),
    { type: 'strip', points: offsetLine(CANAL_LAND, CANAL_W / 2 + 2.6), w: 3.4, y: .17, mat: '@dirt', period: 6 },
    { type: 'strip', points: offsetLine(CANAL_LAND, -CANAL_W / 2 - 2.6), w: 3.4, y: .17, mat: '@dirt', period: 6 },
    { type: 'strip', points: CANAL_MOUTH, w: CANAL_W + .6, y: .23, mat: '@canal', period: 7 },
    { type: 'merged', items: CANAL_WALLS },
    ...CANAL_BRIDGES.map(b => ({ type: 'box', at: b.at, y: .5, size: [b.w, 1, CANAL_W + (b.stone ? 5 : 3.4)], mat: '@stone', yaw: b.yaw })),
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
    { type: 'strip', points: CANAL84_MOUTHS, w: CANAL_1884_W + .8, y: .23, mat: '@canal', period: 7 },
    { type: 'merged', items: [...QING_BANKS, ...QING_BRIDGES.map(b => ({ type: 'box', at: b.at, y: .35, size: [b.w, .7, CANAL_1884_W + 3.6], mat: b.stone ? '@stone' : '@plank', yaw: b.yaw }))] },
    ...PONDS_1884.flatMap(p => [
      { type: 'surface', points: pondRing(p, 2.2), y: .15, mat: '@grassbank', period: 5 },
      { type: 'surface', points: pondRing(p), y: .23, mat: '@canal', period: 7 },
    ]),
    { type: 'merged', items: [...QING_BOATS.flatMap(boatWithCrates), ...JUNKS.flatMap(junk), ...PIER_ITEMS, ...CRATE_STACKS] },
    { type: 'porters', items: PORTERS.flatMap(porter) },
  ] },
  'yards-qing': { world: 0, items: [
    { type: 'merged', items: [...YARD_ITEMS, { type: 'tree', points: YARD_TREES, scale: 1.05 }] },   // 樹也合併，不然一棵一次繪圖
  ] },
  'fields-1884': { world: 0, items: [
    { type: 'merged', items: [...PADDIES, ...FARM_YARDS] },
    { type: 'merged', items: [...CREEK_ITEMS, ...DITCH_ITEMS, ...CREEK_BRIDGES.map(b => ({ type: 'box', at: b.at, y: .4, size: [11, .6, 9], mat: '@stone', yaw: 0 }))] },
    { type: 'tree', points: FARM_TREES, scale: 1.25 },
  ] },
  'market-1884': { world: 0, items: [{ type: 'merged', items: (st => [...st, ...qingSacks(st)])(qingStalls()) }] },
  'town-1884': { world: 0, adopt: ['層:1884'] },
  // 主街臨街店屋（細節版，tools/maps/dadaocheng-map.mjs 排出 qingLots）＋街面鋪石板
  'shops-1884': { world: 0, items: [
    { type: 'qingshops', list: QING_LOTS },
    ...QING_GEO.pastRoads.filter(r => /^(迪化街一段|貴德街|後街)$/.test(r.name)).map(r => ({ type: 'strip', points: r.points, w: r.width + 1.4, y: .14, mat: '@slab', period: 3 })),
  ] },
  'town-1915': { world: 0, adopt: ['層:1915'] },
  'shops-1915': { world: 0, items: [
    { type: 'qingshops', list: LOTS_1915 },
    ...QING_GEO.pastRoads.filter(r => /^(迪化街一段|貴德街|後街)$/.test(r.name)).map(r => ({ type: 'strip', points: r.points, w: r.width + 1.4, y: .14, mat: '@slab', period: 3 })),
  ] },
  'river-1915': { world: 0, items: [
    { type: 'surface', points: RIVER_1884, y: .2, mat: '@water', period: 10 },
    { type: 'strip', points: BANK_1884, w: 4, y: .18, mat: '@dirt', period: 6 },
    { type: 'strip', points: CANAL84_MOUTHS, w: CANAL15_W + .6, y: .23, mat: '@canal', period: 7 },
    { type: 'merged', items: [...CANAL15_WALLS, ...QING_BRIDGES.map(b => ({ type: 'box', at: b.at, y: .4, size: [b.w, .8, CANAL15_W + 3], mat: '@stone', yaw: b.yaw }))] },
    ...PONDS_1884.flatMap((p, i) => PONDS_FILLED[i] ? [{ type: 'surface', points: pondRing(p, 1), y: .12, mat: '@dirt', period: 5 }] : [
      { type: 'surface', points: pondRing(p, 2.2), y: .15, mat: '@grassbank', period: 5 },
      { type: 'surface', points: pondRing(p), y: .23, mat: '@canal', period: 7 },
    ]),
    { type: 'merged', items: [...QING_BOATS.flatMap(boatWithCrates), ...JUNKS.filter((_, i) => i % 2 === 0).flatMap(junk), ...PIER_ITEMS, ...CRATE_STACKS] },
    { type: 'porters', items: PORTERS.flatMap(porter) },
  ] },
  'fields-1915': { world: 0, items: [
    { type: 'merged', items: [...PADDIES_1915, ...FARM_YARDS] },
    { type: 'merged', items: [...CREEK_ITEMS, ...DITCH_ITEMS, ...CREEK_BRIDGES.map(b => ({ type: 'box', at: b.at, y: .4, size: [11, .6, 9], mat: '@stone', yaw: 0 }))] },
    { type: 'tree', points: FARM_TREES, scale: 1.25 },
  ] },
  'crowd-1915': { world: 0, items: [
    streetCrowd(MIX_1915, 150, 81),
    { type: 'crowd', rect: { at: [r2(TM[0] - 12), TM[1]], size: [8, 14] }, count: 16, colors: MIX_1915, seed: 83 },
  ] },
  'town-1930': { world: 0, adopt: ['層:1930'] },
  'crowd-1884': { world: 0, items: [
    streetCrowd(QING, 150, 51),
    { type: 'crowd', rect: { at: [r2(TM[0] - 12), TM[1]], size: [8, 14] }, count: 20, colors: QING, seed: 53 },
    // 水道兩岸的碼頭人潮
    { type: 'crowd', points: QING_BOATS.filter(b => b[4]).flatMap(([x, z, yaw, n, off], i) => { const s = Math.sin(yaw), c = Math.cos(yaw), side = off >= 0 ? 1 : -1, d = CANAL_1884_W / 2 + 1.5; return [0, 1, 2].map(k => [r2(x + c * side * (d + k * .4) + s * (k * 3 - 4)), r2(z - s * side * (d + k * .4) + c * (k * 3 - 4))]); }), colors: QING, seed: 57 },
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
  'street-1930': { world: 0, items: streetItems(signsOut[0]) },
  'street-1945': { world: 0, items: streetItems(signsOut[0].filter((_, k) => !RUINED.has(signHouse[0][k]))) },
  // 老好（迪化街一段 300 號，2027/1 聯展場地）：門口一塊直立招牌（位置示意 C）
  'street-today': { world: 1, items: [...signsOut[1], (() => { const p = pointAt(LAOHAO.s), nx = -p.vx * LAOHAO.side, nz = -p.vz * LAOHAO.side; return { type: 'sign', text: '老好', at: along(LAOHAO.s, LAOHAO.side, FRONT_OFF - .9), y: 4.2, h: 2.4, yaw: r2(Math.atan2(-nz, nx) * 1000) / 1000, color: '#f3ead6', ink: '#2a2420', name: 'laohao' }; })()] },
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
  'festival-1923': { world: 0, items: [
    { type: 'lanterns', lines: FEST_LINES, h: 6.4, step: 1.3, sag: .5 },
    { type: 'merged', items: PROCESSION },
  ] },
  'crowd-1923': { world: 0, items: [
    crowdBand(-1, S_TEMPLE - 120, S_TEMPLE + 60, 170, 61, FEST_CROWD), crowdBand(1, S_TEMPLE - 120, S_TEMPLE + 60, 170, 62, FEST_CROWD),
    { type: 'crowd', rect: { at: [r2(TM[0] - 12), TM[1]], size: [8, 16] }, count: 50, colors: FEST_CROWD, seed: 63 },
    // 隊伍裡的八將與鑼鼓（街心）
    { type: 'crowd', points: Array.from({ length: 24 }, (_, i) => along(S_TEMPLE - 30 - i * 2.4, i % 2 ? .7 : -.7, 0)), colors: ['#d9a43a', '#c8302a', '#1f2226', '#f0e6cf'], seed: 64 },
    streetCrowd(TAISHO, 160, 65),
  ] },
  'shops-1945': { world: 0, items: [{ type: 'shophouses', list: SHOPS_1945, seed: 'dd30-' }] },
  'war-1945': { world: 0, items: [{ type: 'merged', items: [...RUINS, ...WAR_PROPS] }, ...SMOKES] },
  'crowd-1945': { world: 0, items: [streetCrowd(WAR, 70, 71), { type: 'crowd', rect: { at: [r2(TM[0] - 12), TM[1]], size: [8, 14] }, count: 8, colors: WAR, seed: 73 }] },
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
    sedan: { color: '#a8241c', roughness: .6 }, gold: { color: '#c9a03a', roughness: .4, metalness: .4 }, pole: { color: '#5a4636', roughness: .9 }, flagred: { color: '#b8322a', roughness: .9, double: true }, flaggold: { color: '#d9b03a', roughness: .9, double: true },
    charred: { color: '#2e2a26', roughness: 1 }, brickburnt: { color: '#6e4a3a', tex: 'brick', roughness: 1 }, rubble: { color: '#8a7a68', roughness: 1 }, earth: { color: '#7a6a50', tex: 'gravel', roughness: 1 }, bucket: { color: '#4a4a48', roughness: .6, metalness: .3 },
    teabox: { color: '#9b7a4e', roughness: .9 }, coolie: { color: '#3c4a5e', roughness: .95 }, coolie2: { color: '#5b6470', roughness: .95 }, coolie3: { color: '#7a6a52', roughness: .95 }, coolieleg: { color: '#2a2c30', roughness: .95 }, skin: { color: '#c9a58a', roughness: .8 }, douli: { color: '#c8b07a', roughness: .9 },
    canal: { color: '#2f4a46', roughness: .12, metalness: .25, waves: .7, lift: 5 },
    mudbank: { color: '#7c6f58', tex: 'gravel', roughness: .95 }, grassbank: { color: '#7f8f5e', roughness: .95, lift: 3 }, plank: { color: '#7a5f42', roughness: .9 },
    paddy: { color: '#7f9a5a', roughness: .6, metalness: .05, lift: 2 }, paddydry: { color: '#a4a06a', roughness: .9, lift: 2 },
    mast: { color: '#5a4636', roughness: .9 }, slab: { color: '#e3cfab', tex: 'pavers', repeat: [1, 1], roughness: .95, lift: 2 }, junksail: { color: '#8a5a3a', roughness: .95, double: true },
    canalwall: { color: '#7d776c', tex: 'concrete', roughness: .95 },
    water: { color: '#4b6b68', roughness: .12, metalness: .2, waves: .5, lift: 4 }, quay: { color: '#9d968a', tex: 'concrete', roughness: .95, lift: 4 },
    dirt: { color: '#c2af92', tex: 'gravel', roughness: .95, lift: 3 }, boat: { color: '#5a4636', roughness: .9 }, stucco: { color: '#e4dac6', roughness: .9 },
    stone: { color: '#cfc8b8', tex: 'concrete', roughness: .95 }, gutter: { color: '#5e584e', roughness: .9, lift: 5 }, sack: { color: '#cbb994', roughness: .95 }, brickgrey: { color: '#9a8a7a', tex: 'brick', roughness: .95 }, tank: { color: '#8a7f70', roughness: .7, metalness: .2 },
  },
  eras, groups,
};
writeFileSync(new URL('../../public/data/eras/dadaocheng.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log('寫出 public/data/eras/dadaocheng.json：', eras.map(e => e.year).join(' → '), '｜店屋', groups['shops-1930'].items[0].list.length);
