// 產生 public/dadaocheng-map.js（大稻埕街區地圖 window.DADAOCHENG，app.js 街景引擎用）。執行：node tools/maps/dadaocheng-map.mjs
// 來源：tools/maps/dadaocheng-osm.txt（OSM，© OpenStreetMap contributors，ODbL）。座標同臺北府城地圖（原點 121.5128E、25.0412N）。
// 今世界：OSM 道路與建物（迪化街精緻段的臨街建物除外，改由年代場景的立面店屋代替，昔今同一套街屋）。
// 昔世界（pastRoads／pastBuildings）：去掉戰後的環河道路與堤防，沿 1930 年代既有街道排連棟街屋（示意 C）。
import { writeFileSync } from 'node:fs';
import { readOsm, inRiver, CANAL, CANAL_CORRIDOR, inRiver1884, CANAL_1884, CANAL_1884_CORRIDOR, PONDS_1884, pondRing, CREEKS_1884, ROADS_1884, FARMS_1884, QING_ROAD, DIHUA, FOCUS, SITES, POSTWAR_ROAD, dihuaX, backX, roadWidth, project, distToLine, hash, r2 } from './dadaocheng-osm.mjs';

const osm = readOsm();
const area = p => Math.abs(p.reduce((a, q, i) => { const r = p[(i + 1) % p.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0) / 2);
const centre = p => p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]);
const ring = p => (p.length > 3 && p[0][0] === p.at(-1)[0] && p[0][1] === p.at(-1)[1]) ? p.slice(0, -1) : p;
const inPoly = ([x, z], P) => { let on = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) on = !on; } return on; };
// 迪化街精緻段的臨街帶（兩側 30 m 內）：今昔都由年代場景的立面店屋負責
export const inFocusStrip = c => { const p = project(c, DIHUA); return p.d < 30 && p.s > FOCUS.from - 4 && p.s < FOCUS.to + 4; };

const roads = osm.roads.map(r => ({ id: r.id, name: r.name, type: r.type, width: roadWidth(r), points: r.points }));
const buildings = [];
for (const b of osm.buildings) {
  const p = ring(b.points), a = area(p), c = centre(p);
  if (a < 10 || b.type === 'construction') continue;
  if (b.name === '霞海城隍廟') continue;   // 廟由年代場景的 temple 圖項蓋（燕尾脊）
  if (inFocusStrip(c) && b.name !== '永樂布業商場') continue;
  const h = b.height || (b.levels ? b.levels * 3.3 : a < 60 ? 4 + hash(a) * 3 : a < 200 ? 7 + hash(a) * 6 : 10 + hash(a) * 14);
  buildings.push({ id: b.id, name: b.name, type: b.type, height: r2(h), points: p });
}

// ── 昔世界 1930 ──
// 西寧北路南段（南京西路到 72 巷）在 1930 年代是河道（CANAL），不是路：拿掉這段，北段從河道盡頭接起
const onCanal = q => distToLine(q, CANAL) < 2 && q[1] > CANAL.at(-1)[1] - 4;
const pastRoads = roads.filter(r => !POSTWAR_ROAD.test(r.name) && !['trunk', 'trunk_link'].includes(r.type) && !r.points.every(inRiver))
  .map(r => r.name === '西寧北路' ? { ...r, points: r.points.filter(q => !onCanal(q)) } : r).filter(r => r.points.length > 1);
// 河道兩岸也排街屋（臨水的一排）；其他街的街屋不可伸進河道
const canal = { id: 'canal', name: '港町河道', type: 'canal', width: CANAL_CORRIDOR, points: CANAL };
// 連棟街屋：沿街兩側排，面寬 4.5–6 m；迪化街進深 26–36 m（大稻埕長條街屋），其他街 12–20 m
const STREETS = [
  [/^迪化街一段$/, .95, [26, 36], [7, 10.5]], [/延平北路/, .92, [16, 24], [6.5, 10]], [/貴德街/, .85, [14, 20], [6.5, 9]],
  [/港町河道/, .85, [10, 16], [5, 8]],
  [/南京西路|民生西路|歸綏街|涼州街|民樂街|永昌街|西寧北路|甘谷街|塔城街|長安西路/, .8, [12, 18], [4, 7.5]],
];
const avoid = [SITES.market, SITES.temple].map(P => ({ P, pad: 3 }));
const T = SITES.theatre, theatreBox = [[T.at[0] - T.size[0] / 2 - 3, T.at[1] - T.size[1] / 2 - 3], [T.at[0] + T.size[0] / 2 + 3, T.at[1] - T.size[1] / 2 - 3], [T.at[0] + T.size[0] / 2 + 3, T.at[1] + T.size[1] / 2 + 3], [T.at[0] - T.size[0] / 2 - 3, T.at[1] + T.size[1] / 2 + 3]];
avoid.push({ P: theatreBox, pad: 0 });
// 1930 年代已有的地標建物沿用 OSM 輪廓（陳天來故居 1923）
const KEEP = ['陳天來故居', '大稻埕辜宅', '新芳春'];
const pastBuildings = osm.buildings.filter(b => KEEP.includes(b.name)).map(b => ({ id: b.id, name: b.name, type: 'house', height: b.name === '陳天來故居' ? 11 : 8, points: ring(b.points) }));
const placed = pastBuildings.map(b => b.points);
const GRID = 20, grid = new Map(), key = (x, z) => Math.floor(x / GRID) + ',' + Math.floor(z / GRID);
const index = P => { const c = centre(P); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const k = key(c[0] + i * GRID, c[1] + j * GRID); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(P); } };
placed.forEach(index);
const clash = P => { const c = centre(P); const near = grid.get(key(c[0], c[1])) || []; return near.some(Q => P.some(q => inPoly(q, Q)) || Q.some(q => inPoly(q, P)) || inPoly(c, Q)); };
const nearOtherRoad = (P, self) => [...pastRoads, canal].some(r => r !== self && P.some(q => distToLine(q, r.points) < r.width / 2 + .4));
let n = 0;
for (const [re, density, [d0, d1], [h0, h1]] of STREETS) for (const road of [...pastRoads, canal].filter(r => re.test(r.name))) {
  const P = road.points, off = road.width / 2 + .6, dihua = road.name === '迪化街一段';
  let acc = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], Ls = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / Ls, uz = (bz - az) / Ls, vx = -uz, vz = ux;
    for (const side of [-1, 1]) for (let t = 1.5; t < Ls - 1.5;) {
      const w = 4.5 + hash(++n) * 1.5; let d = d0 + hash(n + 5) * (d1 - d0), o = off;
      // 精緻段：臨街 20 m 交給立面店屋，這裡只蓋後段
      if (dihua && acc + t > FOCUS.from && acc + t < FOCUS.to) { o = off + 19.3; d = Math.max(6, d - 19); }
      const p0 = [ax + ux * t + vx * side * o, az + uz * t + vz * side * o], p1 = [p0[0] + ux * w, p0[1] + uz * w];
      const p2 = [p1[0] + vx * side * d, p1[1] + vz * side * d], p3 = [p0[0] + vx * side * d, p0[1] + vz * side * d];
      const Q = [p0, p1, p2, p3].map(q => q.map(r2));
      t += w + (hash(n + 11) > .93 ? 3 : .15);
      if (hash(n + 3) > density) continue;
      if (avoid.some(a => Q.some(q => inPoly(q, a.P)) || a.P.some(q => inPoly(q, Q)) || Q.some(q => a.P.some(z => Math.hypot(z[0] - q[0], z[1] - q[1]) < a.pad)))) continue;
      // 其他街的街屋不可伸進迪化街精緻段的臨街 25 m（那裡是立面店屋）
      if (!dihua && Q.some(q => { const pr = project(q, DIHUA); return pr.d < 26 && pr.s > FOCUS.from - 6 && pr.s < FOCUS.to + 6; })) continue;
      if (Q.some(inRiver) || nearOtherRoad(Q, road) || clash(Q)) continue;
      const h = r2(h0 + hash(n + 7) * (h1 - h0));
      pastBuildings.push({ id: 'ddh' + n, name: '', type: 'house', height: h, points: Q }); index(Q);
    }
    acc += Ls;
  }
}

// 1930 才有的路和街屋放進「1930」圖層（model.js 合併成「層:1930」群組，年代場景在清末收起）
for (const b of pastBuildings) b.layer = '1930';
for (const r of pastRoads) if (!QING_ROAD.test(r.name)) r.layer = '1930';

// ── 昔世界 清末 1884 ── 一兩層閩南街屋（紅瓦兩坡），沿南街、建昌街與小巷排；避開城隍廟、寬水道、池塘與河
pastRoads.push(...ROADS_1884);
const qingRoads = pastRoads.filter(r => !r.layer || r.layer === '1884'), canal84 = { id: 'canal84', name: '水道', width: CANAL_1884_CORRIDOR, points: CANAL_1884 };
const STREETS_1884 = [[/^迪化街一段$/, .92, [14, 26], [4.2, 7]], [/貴德街/, .8, [10, 16], [4, 6.5]], [/^後街$/, .85, [10, 16], [3.8, 6]], [/^清末/, .8, [8, 12], [3.6, 5.5]], [/巷$/, .55, [7, 11], [3.6, 5]], [/水道/, .5, [8, 12], [3.6, 5]]];
const avoid84 = [{ P: SITES.temple, pad: 3 }, ...PONDS_1884.map(p => ({ P: pondRing(p, 3), pad: 0 })), ...FARMS_1884.map(([x, z]) => ({ P: [[x - 14, z - 22], [x + 14, z - 22], [x + 14, z + 12], [x - 14, z + 12]], pad: 0 }))];
const creeks84 = CREEKS_1884.map(c => ({ id: 'creek', name: '溝圳', width: c.w + 4, points: c.points }));
const grid84 = new Map(), index84 = P => { const c = centre(P); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const k = key(c[0] + i * GRID, c[1] + j * GRID); if (!grid84.has(k)) grid84.set(k, []); grid84.get(k).push(P); } };
const clash84 = P => { const c = centre(P); return (grid84.get(key(c[0], c[1])) || []).some(Q => P.some(q => inPoly(q, Q)) || Q.some(q => inPoly(q, P)) || inPoly(c, Q)); };
const near84 = (P, self) => [...qingRoads, canal84, ...creeks84].some(r => r !== self && P.some(q => distToLine(q, r.points) < r.width / 2 + .4));
let qing = 0;
const qingLots = [], MAIN_1884 = { '迪化街一段': { two: .55, brick: .6, swallow: .12, tea: .3 }, '貴德街': { two: .5, brick: .7, swallow: .1, tea: .5 }, '後街': { two: .2, brick: .4, swallow: .04, tea: .15 }, '水道': { two: .25, brick: .5, swallow: .05, tea: .6 } };
for (const [re, density, [d0, d1], [h0, h1]] of STREETS_1884) for (const road of [...qingRoads, canal84].filter(r => re.test(r.name))) {
  const P = road.points, off = road.width / 2 + .6;
  for (let i = 0; i < P.length - 1; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], Ls = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / Ls, uz = (bz - az) / Ls, vx = -uz, vz = ux;
    for (const side of [-1, 1]) for (let t = 1.5; t < Ls - 1.5;) {
      const w = 4.2 + hash(++n) * 1.6, d = d0 + hash(n + 5) * (d1 - d0);
      const p0 = [ax + ux * t + vx * side * off, az + uz * t + vz * side * off], p1 = [p0[0] + ux * w, p0[1] + uz * w];
      const p2 = [p1[0] + vx * side * d, p1[1] + vz * side * d], p3 = [p0[0] + vx * side * d, p0[1] + vz * side * d];
      const Q = [p0, p1, p2, p3].map(q => q.map(r2));
      t += w + (hash(n + 11) > .9 ? 3.5 : .15);
      if (hash(n + 3) > density) continue;
      if (avoid84.some(a => Q.some(q => inPoly(q, a.P)) || a.P.some(q => inPoly(q, Q)) || Q.some(q => a.P.some(z => Math.hypot(z[0] - q[0], z[1] - q[1]) < a.pad)))) continue;
      if (Q.some(inRiver1884) || near84(Q, road) || clash84(Q)) continue;
      index84(Q);
      // 主街（南街、建昌街、後街）的臨街店屋交給年代場景的 qingshops 蓋細節版；其他小巷維持簡化街屋
      const main = MAIN_1884[road.name];
      if (main) {
        const nx = (Q[3][0] - Q[0][0]) / d, nz = (Q[3][1] - Q[0][1]) / d, k = hash(n + 21);
        qingLots.push({ at: [r2((Q[0][0] + Q[1][0]) / 2), r2((Q[0][1] + Q[1][1]) / 2)], yaw: r2(Math.atan2(nx, nz) * 1000) / 1000, w: r2(w - .08), d: r2(d),
          f: hash(n + 31) < main.two ? 2 : 1, wall: hash(n + 41) < main.brick ? 'brick' : 'lime', sign: hash(n + 51) < .72 ? Math.floor(hash(n + 61) * 16) : -1,
          open: hash(n + 71) < .45 ? 1 : 0, swallow: hash(n + 81) < main.swallow ? 1 : 0, goods: k < main.tea ? 'tea' : k < main.tea + .2 ? 'sack' : '' });
        continue;
      }
      pastBuildings.push({ id: 'qh' + n, name: '', type: 'house', height: r2(h0 + hash(n + 7) * (h1 - h0)), points: Q, layer: '1884', style: 'minnan' }); qing++;
    }
  }
}

// 田中三合院：正身（北）＋東西護龍，一層閩南紅瓦
for (const [i, [x, z]] of FARMS_1884.entries()) {
  const R = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(q => q.map(r2));
  [R(x - 10, z - 12, x + 10, z - 5), R(x - 10, z - 5, x - 5, z + 8), R(x + 5, z - 5, x + 10, z + 8)].forEach((Q, k) =>
    pastBuildings.push({ id: `farm${i}-${k}`, name: '', type: 'house', height: k ? 3.4 : 4.2, points: Q, layer: '1884', style: 'minnan' }));
  qing += 3;
}

// ── 清末街廓內部（2026-12-06 第六輪）── 臨街店屋後面原本是一大片空地；清末大稻埕街廓很密：店屋後落、焙茶間、茶倉、
// 小厝、菜園、水井與樹。沿主街與水道 70 m 內，每 10 m 一格試放（避開路、巷、溝圳、池塘、城隍廟、三合院與已排的店屋，
// 巷道留 1.6 m 走道）。房子進「1884」圖層（閩南街屋），菜園／井／樹給年代場景的 qingYards。位置與用途都是示意 C。
const qingYards = [];
const mainQing = [...qingRoads.filter(r => /^(迪化街一段|貴德街|後街)$|^清末/.test(r.name)), canal84];
const nearest = c => { let best = { d: Infinity }; for (const r of mainQing) for (let i = 0; i < r.points.length - 1; i++) { const a = r.points[i], b = r.points[i + 1], d = distToLine(c, [a, b]); if (d < best.d) best = { d, ux: b[0] - a[0], uz: b[1] - a[1] }; } const L = Math.hypot(best.ux, best.uz) || 1; return { d: best.d, ux: best.ux / L, uz: best.uz / L }; };
const nearLane = P => [...qingRoads, canal84, ...creeks84].some(r => P.some(q => distToLine(q, r.points) < r.width / 2 + 1.6));
let fill = 0;
for (let z = -1290; z > -2320; z -= 10) for (let x = -520; x < -150; x += 10) {
  const m = fill * 7 + Math.round(x * 3 + z * 7), c = [x + (hash(m + 1) - .5) * 5, z + (hash(m + 2) - .5) * 5];
  const near = nearest(c); if (near.d > 70 || inRiver1884(c)) continue;
  const roll = hash(m + 3), kind = roll < .5 ? 'store' : roll < .7 ? 'hut' : 'yard';
  const [w, d] = kind === 'store' ? [7 + hash(m + 4) * 5, 5 + hash(m + 5) * 3] : kind === 'hut' ? [4 + hash(m + 4) * 1.5, 4.5 + hash(m + 5) * 1.5] : [6 + hash(m + 4) * 4, 5 + hash(m + 5) * 3];
  const { ux, uz } = near, vx = -uz, vz = ux, hw = w / 2, hd = d / 2;
  const Q = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => [r2(c[0] + ux * a + vx * b), r2(c[1] + uz * a + vz * b)]);
  if (Q.some(inRiver1884) || nearLane(Q) || clash84(Q)) continue;
  if (avoid84.some(a => Q.some(q => inPoly(q, a.P)) || a.P.some(q => inPoly(q, Q)))) continue;
  index84(Q); fill++;
  if (kind === 'yard') { qingYards.push({ at: c.map(r2), yaw: r2(Math.atan2(ux, uz) * 1000) / 1000, w: r2(w), d: r2(d), k: hash(m + 6) < .55 ? 'veg' : hash(m + 6) < .8 ? 'well' : 'tree' }); continue; }
  pastBuildings.push({ id: 'qb' + fill, name: '', type: 'house', height: r2(kind === 'store' ? 4.2 + hash(m + 7) * 1.4 : 3.1 + hash(m + 7) * .6), points: Q, layer: '1884', style: 'minnan' }); qing++;
}

// ── 昔世界 1915（市區改正前後）── 清末街區還在，街區東邊的田開始闢新路、蓋新街屋：
// 從 1930 的路和街屋挑出東側新市街一帶（不碰清末街屋、小巷、溝圳、三合院），約六成先蓋起來，放進「1915」圖層
const zone15 = ([x, z]) => { const bx = backX(z); return z < -1385 && z > -2240 && x > dihuaX(z) + 56 && (bx === null || x > bx + 46); };
const farmBoxes = FARMS_1884.map(([x, z]) => [[x - 16, z - 24], [x + 16, z - 24], [x + 16, z + 14], [x - 16, z + 14]]);
const roads15 = pastRoads.filter(r => r.layer === '1930').flatMap(r => {
  const runs = []; let cur = [];
  for (const q of r.points) { if (zone15(q) && !farmBoxes.some(F => inPoly(q, F))) cur.push(q); else { if (cur.length > 1) runs.push(cur); cur = []; } }
  if (cur.length > 1) runs.push(cur);
  return runs.map((points, k) => ({ ...r, id: r.id + '-15' + k, points, layer: '1915' }));
});
const near15 = P => [...qingRoads.filter(r => r.layer !== '1930'), ...creeks84].some(r => P.some(q => distToLine(q, r.points) < r.width / 2 + .4));
const blds15 = pastBuildings.filter(b => b.layer === '1930' && !b.name && b.points.every(zone15) && hash(+String(b.id).replace(/\D/g, '') * 1.7 + 3) < .6
  && !near15(b.points) && !clash84(b.points) && !farmBoxes.some(F => b.points.some(q => inPoly(q, F)) || F.some(q => inPoly(q, b.points)))
  && !avoid84.some(a => b.points.some(q => inPoly(q, a.P)) || a.P.some(q => inPoly(q, b.points))))
  .map(b => ({ ...b, id: b.id + '-15', layer: '1915' }));
pastRoads.push(...roads15); pastBuildings.push(...blds15);

// 地點定位點（app.js places 的 dadaocheng；legacy-landmarks.js 從這裡抽）：霞海城隍廟前的迪化街
const LM = [-274, -1600];
const landmarks = [{ name: '大稻埕・迪化街', code: 'dadaocheng', x: LM[0], z: LM[1], lon: +(121.5128 + LM[0] / 100850).toFixed(6), lat: +(25.0412 - LM[1] / 111320).toFixed(6) }];
const out = { roads, buildings, water: [], pastRoads, pastBuildings, landmarks, qingLots, qingYards };
writeFileSync(new URL('../../public/dadaocheng-map.js', import.meta.url),
  '// 大稻埕街區（迪化街、延平北路、貴德街）。OpenStreetMap contributors, ODbL 1.0。由 tools/maps/dadaocheng-map.mjs 產生。Local metres east and south（原點同臺北府城地圖）。\n' +
  'window.DADAOCHENG=' + JSON.stringify(out) + ';\n');
console.log('1915 新市街：路', roads15.length, '街屋', blds15.length);
console.log('寫出 public/dadaocheng-map.js：道路', roads.length, '建物', buildings.length, '｜1930 道路', pastRoads.length, '街屋', pastBuildings.length - qing, '｜清末街屋', qing, '｜清末細節店屋', qingLots.length, '｜街廓內部填補', fill, '（菜園井樹', qingYards.length, '）');
