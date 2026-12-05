// 產生 public/data/keelung-map.json（基隆車站一帶街區，基隆驛年代場景 src/keelung 用）。執行：node tools/maps/keelung-map.mjs
// 來源：tools/maps/keelung-osm.txt（OSM，© OpenStreetMap contributors，ODbL）。
// 座標：本地公尺，x 東、z 南，原點 121.7384E 25.1316N，比例與現代街景 projector() 相同（src/streetscape/osm.js），
// 所以年代場景、現代街景兩邊的站房擺放位置一致。
// 除了 OSM 道路、建物、軌道、港區水域，另外產生三組「示意」建物（非測繪，信心度 C）：
//   fill  ：OSM 缺建物的街廓（基隆 OSM 建物不齊），沿現代道路補 3–8 層街屋
//   row   ：1930 年代市區改正後的二、三層店屋（沿市區道路）
//   tile  ：清末至明治初期的一層瓦厝（崁仔頂、奠濟宮一帶老街與車站附近）
import { readFileSync, writeFileSync } from 'node:fs';

const OSM_K = [100780, 110760];                        // keelung-osm.txt 取得時用的比例
const LAT0 = 25.1316, LNG0 = 121.7384, KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KZ = 110540;   // projector() 比例
const SX = KX / OSM_K[0], SZ = KZ / OSM_K[1];
const r1 = v => Math.round(v * 10) / 10;
const hash = n => ((Math.sin(n * 12.9898) * 43758.5453) % 1 + 1) % 1;

// ── 讀 OSM 摘錄 ──
const rows = [];
for (const line of readFileSync(new URL('./keelung-osm.txt', import.meta.url), 'utf8').split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [kind, name, info = '', coords] = line.split('|');
  let x = 0, z = 0; const pts = [];
  coords.trim().split(/\s+/).forEach((s, i) => { const [a, b] = s.split(',').map(Number); if (i === 0) { x = a; z = b; } else { x += a; z += b; } pts.push([r1(x * SX), r1(z * SZ)]); });
  rows.push({ kind, name, info: info.split('/'), pts });
}
const ring = p => (p.length > 3 && p[0][0] === p.at(-1)[0] && p[0][1] === p.at(-1)[1]) ? p.slice(0, -1) : p;
const area = p => Math.abs(p.reduce((a, q, i) => { const r = p[(i + 1) % p.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0) / 2);
const centre = p => p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]);
const inPoly = ([x, z], P) => { let on = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) on = !on; } return on; };
const segD = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L)); return Math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1]); };
const lineD = (p, P) => { let d = Infinity; for (let i = 1; i < P.length; i++) d = Math.min(d, segD(p, P[i - 1], P[i])); return d; };

// 車站本地座標（與 src/sites/keelung-station-geo.js 相同）
import { worldToStation, FIRST_AT, BASIN } from '../../src/sites/keelung-station-geo.js';
const inStationZone = ([x, z], pad = 0) => { const [u, v] = worldToStation(x, z); return u > -90 - pad && u < 200 + pad && v > -62 - pad && v < 40 + pad; };
const nearFirst = ([x, z], r) => Math.hypot(x - FIRST_AT[0], z - FIRST_AT[1]) < r;

const W = { primary: 16, secondary: 13, tertiary: 11, tertiary_link: 6, unclassified: 7, residential: 7, living_street: 5, service: 4.5, pedestrian: 6, busway: 7, motorway_link: 8, track: 3, footway: 2.4 };
const roads = [], rails = [], buildings = [], piers = [], squares = [];
let water = null, n = 0;
for (const r of rows) {
  n++;
  if (r.kind === 'b' || r.kind === 'bp') {
    const p = ring(r.pts), a = area(p); if (a < 8) continue;
    const [lv, h, type] = r.info;
    const height = +h || (+lv ? +lv * 3.3 : 0);
    buildings.push({ id: 'k' + n, name: r.name, type: r.kind === 'bp' ? 'part' : (type || 'yes'), height: r1(height), levels: +lv || 0, points: p });
  } else if (r.kind.startsWith('r:')) {
    const type = r.kind.slice(2); if (!['rail', 'abandoned', 'platform', 'construction'].includes(type)) continue;
    rails.push({ id: 'kr' + n, name: r.name, type, tunnel: r.info[1] === 'yes' && r.info[2] === '-1', bridge: r.info[2] === '1', points: type === 'platform' ? ring(r.pts) : r.pts });
  } else if (r.kind === 'l:harbour') water = ring(r.pts);
  else if (r.kind === 'm:pier') piers.push({ name: r.name, points: ring(r.pts) });
  else if (r.kind === 'p' || (r.kind === 'pedestrian' && /廣場/.test(r.name))) squares.push({ name: r.name, points: ring(r.pts) });
  else if (W[r.kind]) {
    const [lanes, br, layer] = r.info;
    if (r.kind === 'footway' && br !== 'yes') continue;
    roads.push({ id: 'kd' + n, name: r.name, type: r.kind, width: r.kind === 'tertiary' && +lanes >= 4 ? 15 : W[r.kind], bridge: br === 'yes' && +layer > 0, tunnel: br === 'yes' && +layer < 0, layer: +layer || 0, points: r.pts });
  }
}
if (!water) throw Error('缺基隆港水域');

// ── 示意建物 ──
const occupied = buildings.map(b => b.points);
const GRID = 25, grid = new Map(), key = (x, z) => Math.floor(x / GRID) + ',' + Math.floor(z / GRID);
const index = P => { const c = centre(P); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = key(c[0] + i * GRID, c[1] + j * GRID); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(P); } };
occupied.forEach(index);
const clash = (P, only = null) => { const c = centre(P); const near = only ? only.filter(Q => Math.abs(Q[0][0] - c[0]) < 40 && Math.abs(Q[0][1] - c[1]) < 40) : (grid.get(key(c[0], c[1])) || []); return near.some(Q => P.some(q => inPoly(q, Q)) || Q.some(q => inPoly(q, P)) || inPoly(c, Q)); };
const groundRoads = roads.filter(r => !r.bridge && !r.tunnel && r.type !== 'motorway_link');
const onRoad = (P, self) => groundRoads.some(r => r !== self && !(self.name && r.name === self.name && r.width === self.width) && P.some(q => lineD(q, r.points) < r.width / 2 + 0.6));
const onRail = P => rails.some(r => r.type !== 'platform' && P.some(q => lineD(q, r.points) < (r.type === 'abandoned' ? 4 : 7)));
const bad = P => P.some(q => inPoly(q, water) || !inPoly(q, BASIN) || inStationZone(q, 4) || nearFirst(q, 45) || piers.some(pr => inPoly(q, pr.points)) || squares.some(s => inPoly(q, s.points)));

// 沿街排一列建物：面寬 w0–w1、進深 d0–d1，回傳外框列表
function streetRow(road, { w = [5, 8], d = [12, 18], density = 0.85, seed = 0, extra = null, avoidOsm = true }) {
  const out = [], P = road.points, off = road.width / 2 + 1.2;
  for (let i = 0; i < P.length - 1; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], Ls = Math.hypot(bx - ax, bz - az); if (Ls < 6) continue;
    const ux = (bx - ax) / Ls, uz = (bz - az) / Ls, vx = -uz, vz = ux;
    for (const side of [-1, 1]) for (let t = 1.5; t < Ls - 1.5;) {
      const k = ++seed * 7 + i * 131 + (side > 0 ? 17 : 0) + road.points.length * 3, ww = w[0] + hash(k) * (w[1] - w[0]), dd = d[0] + hash(k + 5) * (d[1] - d[0]);
      const p0 = [ax + ux * t + vx * side * off, az + uz * t + vz * side * off], p1 = [p0[0] + ux * ww, p0[1] + uz * ww];
      const Q = [p0, p1, [p1[0] + vx * side * dd, p1[1] + vz * side * dd], [p0[0] + vx * side * dd, p0[1] + vz * side * dd]].map(q => q.map(r1));
      t += ww + (hash(k + 11) > 0.92 ? 3 : 0.2);
      if (t > Ls - 0.5 || hash(k + 3) > density) continue;
      if (bad(Q) || onRail(Q) || onRoad(Q, road) || (avoidOsm && clash(Q)) || (extra && clash(Q, extra))) continue;
      out.push(Q); if (extra) extra.push(Q); else index(Q);
    }
  }
  return out;
}
const CITY = /^(忠|孝|仁|愛|信|義)[一二三四五]路|中正路|中山[一二]路|港西街|南榮路|成功[一二]路|安一路|崇法街|獅球路|光[一二]路|華[一二三四五六]街|新民路|新生路|公園街|自來街|西定路|定國街|崁仔頂|安樂路/;
const fill = [], row = [], tile = [];
for (const road of groundRoads.filter(r => ['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street'].includes(r.type))) {
  for (const Q of streetRow(road, { w: [5, 9], d: [12, 20], density: 0.9, seed: fill.length * 3 })) {
    const c = centre(Q), lv = 3 + Math.floor(hash(c[0] * 3 + c[1]) * 5); fill.push({ levels: lv, height: r1(lv * 3.2), points: Q });
  }
}
// 1930 年代：市區改正街道兩側的二、三層店屋（避開 OSM 現存建物外框也無妨，舊年代不畫 OSM 建物）
const rowTaken = [];
for (const road of groundRoads.filter(r => CITY.test(r.name) && r.type !== 'service')) {
  for (const Q of streetRow(road, { w: [4.5, 6.5], d: [12, 20], density: 0.9, seed: 500 + row.length, extra: rowTaken, avoidOsm: false })) {
    const c = centre(Q), lv = hash(c[0] + c[1] * 7) < 0.3 ? 3 : 2; row.push({ levels: lv, height: r1(lv * 3.6), points: Q });
  }
}
// 清末到明治：老街（奠濟宮、崁仔頂一帶，z > 150、x > 150）與車站周邊的一層瓦厝
const tileTaken = [];
for (const road of groundRoads.filter(r => CITY.test(r.name) && r.type !== 'service')) {
  const c = centre(road.points), old = c[1] > 150 && c[0] > 120;
  if (!old) continue;
  for (const Q of streetRow(road, { w: [4, 6], d: [10, 16], density: 0.75, seed: 900 + tile.length, extra: tileTaken, avoidOsm: false })) tile.push({ levels: 1, height: 4, points: Q });
}

const out = {
  note: '基隆車站一帶街區（© OpenStreetMap contributors，ODbL）。由 tools/maps/keelung-map.mjs 從 tools/maps/keelung-osm.txt 產生，不要手改。fill／row／tile 是示意建物（信心度 C），非測繪。',
  origin: { lat: LAT0, lng: LNG0 }, roads, rails, buildings, piers, squares, water, fill, row, tile,
};
writeFileSync(new URL('../../public/data/keelung-map.json', import.meta.url), JSON.stringify(out));
console.log(`keelung-map.json：道路 ${roads.length}、軌道 ${rails.length}、OSM 建物 ${buildings.length}、碼頭 ${piers.length}、廣場 ${squares.length}；示意 fill ${fill.length}、row ${row.length}、tile ${tile.length}`);
