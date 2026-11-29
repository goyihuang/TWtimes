// 產生 public/taipeicity-map.js（臺北府城街區地圖，app.js 街景引擎用）。執行：node tools/maps/taipei-city-map.mjs
// 來源：public/data/taipei-city.osm.json（OSM，© OpenStreetMap contributors，ODbL；城牆範圍 121.504–121.521E、25.0335–25.050N）。
// 座標：原點 ORIGIN，x 往東、z 往南，公尺（與 taipei-map.js 相同的換算）。
// 另外產生「昔」世界專用的 pastRoads／pastBuildings：清代城內街道與沿街街屋（model.js 在昔世界優先使用）。
import { readFileSync, writeFileSync } from 'node:fs';

export const ORIGIN = [121.5128, 25.0412], MX = 100850, MZ = 111320;
export const local = ([lng, lat]) => [Math.round((lng - ORIGIN[0]) * MX * 100) / 100, Math.round(-(lat - ORIGIN[1]) * MZ * 100) / 100];

const src = JSON.parse(readFileSync(new URL('../../public/data/taipei-city.osm.json', import.meta.url)));
const [ox, oy] = src.origin, k = src.scale;
const ll = ([x, y]) => [ox + x * k, oy + y * k];
const WIDTH = { trunk: 18, primary: 14, secondary: 12, tertiary: 8, unclassified: 6, residential: 6, living_street: 5, pedestrian: 6, service: 4, trunk_link: 8, primary_link: 8, secondary_link: 7, tertiary_link: 6, cycleway: 2.5 };
const GATES = new Set([209580573, 238316480, 245993047, 246651384]);   // OSM 城門輪廓：改用城門模型（年代場景）
// 臺北車站（OSM 23641610）與站體周邊附屬棚架：改用歷代站房模型（taipei-station.js）。範圍同舊臺北站前地圖（原點 121.517, 25.04775）的站區矩形
const TP0 = [121.517, 25.04775], tpLocal = ([lng, lat]) => [(lng - TP0[0]) * MX, -(lat - TP0[1]) * MZ];
const inStation = (id, pts) => { if (id === 23641610) return true; const c = pts.reduce((a, q) => { const t = tpLocal(q); return [a[0] + t[0] / pts.length, a[1] + t[1] / pts.length]; }, [0, 0]); return c[0] > -332 && c[0] < 103 && c[1] > -83 && c[1] < 72; };
const area = p => Math.abs(p.reduce((a, q, i) => { const r = p[(i + 1) % p.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0) / 2);
const hash = n => ((Math.sin(n * 12.9898) * 43758.5453) % 1 + 1) % 1;

const roads = [], buildings = [], grass = [];
for (const [id, t, pts] of src.ways) {
  const p = pts.map(q => local(ll(q)));
  if (t.highway && WIDTH[t.highway] && p.length > 1) roads.push({ id: String(id), name: t.name || '', type: t.highway, width: WIDTH[t.highway], points: p });
  else if ((t.building || t['building:part']) && p.length > 3 && !GATES.has(id) && !inStation(id, pts.map(ll))) {
    const ring = p.slice(0, -1), a = area(ring), lv = parseFloat(t['building:levels']);
    const h = parseFloat(t.height) || (lv ? lv * 3.3 : a < 120 ? 7 + hash(id) * 4 : a < 600 ? 11 + hash(id) * 10 : 16 + hash(id) * 18);
    buildings.push({ id: String(id), name: t.name || '', type: t.building || 'yes', height: Math.round(h * 10) / 10, points: ring });
  } else if (t.leisure === 'park' && p.length > 3) grass.push(p.slice(0, -1));
}

// ── 清代城內街道（昔世界）：依今日沿襲清代街路的道路概略定線 ──
// 西門街＝衡陽路、北門街＝博愛路北段、府前街＝重慶南路北段、府後街＝館前路南段、文武街＝貴陽街一段以北概略、
// 南門街、東門街、小南門街為城門往城內的直路。均為示意（C）。
import { G, QING_STREETS } from './taipei-qing.mjs';
const pastRoads = QING_STREETS.map(([name, path], i) => ({ id: 'qing' + i, name, type: 'residential', width: 7, points: path.map(local) }));
// 沿街街屋：兩側連棟，面寬 4.5–6 m、進深 14–18 m，離道路中心 4.5 m；離城門 30 m 內不蓋
const pastBuildings = [];
let n = 0;
const nearGate = q => Object.values(G).some(g => { const a = local(g); return Math.hypot(a[0] - q[0], a[1] - q[1]) < 34; });
for (const [name, path] of QING_STREETS) {
  const P = path.map(local);
  for (let i = 0; i < P.length - 1; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, vx = -uz, vz = ux;
    for (const side of [-1, 1]) {
      for (let s = 6; s < L - 6;) {
        const w = 4.5 + hash(++n) * 1.5, d = 14 + hash(n + 7) * 4, off = 4.5, c = [ax + ux * (s + w / 2), az + uz * (s + w / 2)];
        if (!nearGate(c) && hash(n + 3) > 0.12) {
          const p0 = [ax + ux * s + vx * side * off, az + uz * s + vz * side * off], p1 = [p0[0] + ux * w, p0[1] + uz * w];
          const p2 = [p1[0] + vx * side * d, p1[1] + vz * side * d], p3 = [p0[0] + vx * side * d, p0[1] + vz * side * d];
          const r2 = q => q.map(v => Math.round(v * 100) / 100);
          pastBuildings.push({ id: 'qh' + n, name: '', type: 'house', height: 4, points: [p0, p1, p2, p3].map(r2) });
        }
        s += w + (hash(n + 11) > 0.9 ? 3 : 0.15);
      }
    }
  }
}
// 衙署、廟宇（院落量體示意）：布政使司衙門、臺北府署、考棚、文廟、天后宮
const COMPOUNDS = [['布政使司衙門', [121.5101, 25.0432], 70, 55], ['臺北府署', [121.5122, 25.0450], 50, 45], ['考棚', [121.5148, 25.0405], 45, 40], ['文廟', [121.5150, 25.0372], 55, 50], ['天后宮', [121.5156, 25.0425], 32, 40]];
for (const [name, at, w, d] of COMPOUNDS) {
  const [cx, cz] = local(at), H = (x0, z0, x1, z1, h, i) => pastBuildings.push({ id: `qc${name}${i}`, name, type: 'civic', height: h, points: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(q => q.map(v => Math.round(v * 100) / 100)) });
  H(cx - w / 2, cz - d / 2, cx + w / 2, cz - d / 2 + 8, 6.5, 0);           // 正堂
  H(cx - w / 2, cz + d / 2 - 7, cx + w / 2, cz + d / 2, 5, 1);             // 前門
  H(cx - w / 2, cz - d / 2 + 10, cx - w / 2 + 7, cz + d / 2 - 9, 4.5, 2);  // 左廂
  H(cx + w / 2 - 7, cz - d / 2 + 10, cx + w / 2, cz + d / 2 - 9, 4.5, 3);  // 右廂
}

const landmarks = [['北門・承恩門', 'beimen', G.bei], ['東門・景福門', 'dongmen', G.dong], ['南門・麗正門', 'nanmen', G.nan], ['小南門・重熙門', 'xiaonanmen', G.xnan], ['西門・寶成門', 'ximen', G.xi]]
  .map(([name, code, g]) => { const [x, z] = local(g); return { name, code, x, z, lon: g[0], lat: g[1] }; });
const out = { roads, buildings, rails: [], water: [], bounds: [-860, -980, 830, 870], origin: ORIGIN, attribution: '© OpenStreetMap contributors · ODbL 1.0', trees: [], plazas: [], grass, landmarks, pastRoads, pastBuildings };
writeFileSync(new URL('../../public/taipeicity-map.js', import.meta.url), '// 臺北府城街區。OpenStreetMap contributors, ODbL 1.0。由 tools/maps/taipei-city-map.mjs 產生。Local metres east and south.\nwindow.TAIPEICITY=' + JSON.stringify(out) + ';\n');
console.log(`taipeicity-map.js：道路 ${roads.length}、建物 ${buildings.length}、清代街屋 ${pastBuildings.length}、公園 ${grass.length}`);
