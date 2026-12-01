// 產生 public/taipeicity-map.js（臺北府城街區地圖，app.js 街景引擎用）。執行：node tools/maps/taipei-city-map.mjs
// 來源：public/data/taipei-city.osm.json（OSM，© OpenStreetMap contributors，ODbL；城牆範圍 121.504–121.521E、25.0335–25.050N）。
// 座標：原點 ORIGIN，x 往東、z 往南，公尺（與 taipei-map.js 相同的換算）。
// 另外產生「昔」世界專用的 pastRoads／pastBuildings：清代城內街道與沿街街屋（model.js 在昔世界優先使用）。
import { readFileSync, writeFileSync } from 'node:fs';
import { aboveGround } from '../../src/streetscape/rules.js';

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
// 開放廣場（府城地圖本地公尺 [x0, z0, x1, z1]）：臺北車站南廣場
const PLAZAS = [[330, -647, 560, -556]];
const area = p => Math.abs(p.reduce((a, q, i) => { const r = p[(i + 1) % p.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0) / 2);
const hash = n => ((Math.sin(n * 12.9898) * 43758.5453) % 1 + 1) % 1;

const roads = [], buildings = [], grass = [];
for (const [id, t, pts] of src.ways) {
  const p = pts.map(q => local(ll(q)));
  if (t.highway && WIDTH[t.highway] && p.length > 1) roads.push({ id: String(id), name: t.name || '', type: t.highway, width: WIDTH[t.highway], points: p });
  else if ((t.building || t['building:part']) && p.length > 3 && aboveGround(t) && t.building !== 'roof' && !GATES.has(id) && !inStation(id, pts.map(ll))) {
    const ring = p.slice(0, -1), a = area(ring), lv = parseFloat(t['building:levels']);
    // 沒標高度：依面積推估。站前廣場上的捷運出入口、棚架（沒有樓層標籤）以前被估成 7–21 m，看起來像樓房擋在車站前，改成 4–5 m
    const c = ring.reduce((s, q) => [s[0] + q[0] / ring.length, s[1] + q[1] / ring.length], [0, 0]);
    const onPlaza = PLAZAS.some(([x0, z0, x1, z1]) => c[0] > x0 && c[0] < x1 && c[1] > z0 && c[1] < z1);
    const h = parseFloat(t.height) || (lv ? lv * 3.3 : onPlaza || a < 40 ? 3.6 + hash(id) * 1.4 : a < 120 ? 7 + hash(id) * 4 : a < 600 ? 11 + hash(id) * 10 : 16 + hash(id) * 18);
    buildings.push({ id: String(id), name: t.name || '', type: t.building || 'yes', height: Math.round(h * 10) / 10, points: ring });
  } else if (t.leisure === 'park' && p.length > 3) grass.push(p.slice(0, -1));
}

// ── 清代城內（昔世界）：依使用者素材的府城復原模型俯瞰圖描點（tools/maps/taipei-qing.mjs）──
// 街屋只排在模型上有連棟街屋的街（西門街、北門街、府前街、府後街、撫臺街、府署前街），城南、城東是水田、零星農舍與水塘。
import { G, QING_STREETS, QING_PATHS, QING_COMPOUNDS, QING_FARMS } from './taipei-qing.mjs';
const pastRoads = [...QING_STREETS.map(([name, path], i) => ({ id: 'qing' + i, name, type: 'residential', width: 7, points: path.map(local) })),
  ...QING_PATHS.map(([name, path], i) => ({ id: 'qingp' + i, name, type: 'service', width: 3.5, points: path.map(local) }))];
// 沿街街屋：兩側連棟，面寬 4.5–6 m、進深 14–18 m，離道路中心 4.5 m；離城門 34 m 內不蓋；密度依模型
const pastBuildings = [];
let n = 0;
const r2 = q => q.map(v => Math.round(v * 100) / 100);
const nearGate = q => Object.values(G).some(g => { const a = local(g); return Math.hypot(a[0] - q[0], a[1] - q[1]) < 34; });
const COMP = QING_COMPOUNDS.map(c => { const [x, z] = local(c.at), t = -c.rot * Math.PI / 180; return { x, z, c: Math.cos(t), s: Math.sin(t), hw: c.w / 2 + 4, hd: c.d / 2 + 4 }; });
const inCompound = ([x, z]) => COMP.some(k => { const dx = x - k.x, dz = z - k.z, u = dx * k.c + dz * k.s, v = -dx * k.s + dz * k.c; return Math.abs(u) < k.hw && Math.abs(v) < k.hd; });
for (const [, path, density] of QING_STREETS) {
  const P = path.map(local);
  for (let i = 0; i < P.length - 1; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, vx = -uz, vz = ux;
    for (const side of [-1, 1]) {
      for (let s = 3; s < L - 3;) {
        const w = 4.5 + hash(++n) * 1.5, d = 14 + hash(n + 7) * 4, off = 4.5, c = [ax + ux * (s + w / 2) + vx * side * (off + d / 2), az + uz * (s + w / 2) + vz * side * (off + d / 2)];
        if (!nearGate(c) && !inCompound(c) && hash(n + 3) < density * 0.93) {
          const p0 = [ax + ux * s + vx * side * off, az + uz * s + vz * side * off], p1 = [p0[0] + ux * w, p0[1] + uz * w];
          const p2 = [p1[0] + vx * side * d, p1[1] + vz * side * d], p3 = [p0[0] + vx * side * d, p0[1] + vz * side * d];
          pastBuildings.push({ id: 'qh' + n, name: '', type: 'house', height: 4, points: [p0, p1, p2, p3].map(r2) });
        }
        s += w + (hash(n + 11) > 0.92 ? 3 : 0.15);
      }
    }
  }
}
// 矩形（中心 x,z、寬 w 沿街廓方位、深 d、方位 rot 度）
const rect = (x, z, w, d, rot) => { const t = -rot * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([u, v]) => r2([x + u * c - v * s, z + u * s + v * c])); };
// 衙署、廟宇院落：正堂、前門、左右廂，院內留空
for (const k of QING_COMPOUNDS) {
  const [cx, cz] = local(k.at), t = -k.rot * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), W = k.w, D = k.d;
  const at = (u, v) => [cx + u * c - v * s, cz + u * s + v * c];
  const H = (u, v, w, d, h, i) => { const [x, z] = at(u, v); pastBuildings.push({ id: `qc${k.name}${i}`, name: k.name, type: 'civic', height: h, points: rect(x, z, w, d, k.rot) }); };
  H(0, -D / 2 + 5, W * 0.7, 10, 6.5, 0);                 // 正堂（北）
  H(0, D * 0.05, W * 0.5, 9, 5.5, 1);                    // 中堂
  H(0, D / 2 - 4, W * 0.45, 8, 5, 2);                    // 前門（南）
  H(-W / 2 + 4, 0, 8, D * 0.75, 4.5, 3);                 // 左廂
  H(W / 2 - 4, 0, 8, D * 0.75, 4.5, 4);                  // 右廂
}
// 田間零星農舍（三合院量體示意）
QING_FARMS.forEach((f, i) => { const [x, z] = local(f); pastBuildings.push({ id: 'qf' + i, name: '', type: 'house', height: 4, points: rect(x, z, 14, 9, -14) }); pastBuildings.push({ id: 'qfw' + i, name: '', type: 'house', height: 3.6, points: rect(x - 5.5, z + 7, 4, 8, -14) }); });

const landmarks = [['北門・承恩門', 'beimen', G.bei], ['東門・景福門', 'dongmen', G.dong], ['南門・麗正門', 'nanmen', G.nan], ['小南門・重熙門', 'xiaonanmen', G.xnan], ['西門・寶成門', 'ximen', G.xi]]
  .map(([name, code, g]) => { const [x, z] = local(g); return { name, code, x, z, lon: g[0], lat: g[1] }; });
const out = { roads, buildings, rails: [], water: [], bounds: [-860, -980, 830, 870], origin: ORIGIN, attribution: '© OpenStreetMap contributors · ODbL 1.0', trees: [], plazas: [], grass, landmarks, pastRoads, pastBuildings };
writeFileSync(new URL('../../public/taipeicity-map.js', import.meta.url), '// 臺北府城街區。OpenStreetMap contributors, ODbL 1.0。由 tools/maps/taipei-city-map.mjs 產生。Local metres east and south.\nwindow.TAIPEICITY=' + JSON.stringify(out) + ';\n');
console.log(`taipeicity-map.js：道路 ${roads.length}、建物 ${buildings.length}、清代街屋 ${pastBuildings.length}、公園 ${grass.length}`);
