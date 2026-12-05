// 量舊場景站房的外框（現代街景用來拿掉重疊的 OSM 方塊）：用 src/sites/legacy-build.js 同一套建模，
// 取 2.5 m 以上的頂點、3 m 格子分群，每群取凸包；高架站、大屋頂這種大而鏤空的量體切成 40 m 方塊各自取凸包。
// 用法：npm run dev（另開視窗）→ node tools/sites/footprints.mjs [http://localhost:5173/] → 寫入 src/sites/legacy-footprints.js
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] || 'http://localhost:5173/';
const SOLID = ['taipei-station'];   // 實心大量體：整群一個凸包就好

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.goto(base + 'about.html');
await page.waitForTimeout(3000); await page.waitForLoadState('networkidle');   // vite 第一次預先打包相依套件會重新整理頁面
const out = await page.evaluate(async ({ SOLID }) => {
  const { BUILDERS, buildLegacy, THREE: T } = await import('/src/sites/legacy-build.js');
  const hull = pts => { pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); const lo = [], up = []; for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); } for (const p of pts.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); } return lo.slice(0, -1).concat(up.slice(0, -1)); };
  const area = h => { let a = 0; for (let i = 0; i < h.length; i++) { const p = h[i], q = h[(i + 1) % h.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a / 2); };
  const res = {};
  for (const id of Object.keys(BUILDERS)) {
    const g = await buildLegacy(id); g.updateMatrixWorld(true);
    const v = new T.Vector3(), m = new T.Matrix4(), cells = new Map(), C = 3;
    g.traverse(o => { if (!o.isMesh) return; const pos = o.geometry.attributes.position, n = o.isInstancedMesh ? o.count : 1;
      for (let j = 0; j < n; j++) { if (o.isInstancedMesh) { o.getMatrixAt(j, m); m.premultiply(o.matrixWorld); } else m.copy(o.matrixWorld);
        for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m); if (v.y < 2.5) continue; const k = Math.floor(v.x / C) + ',' + Math.floor(v.z / C); if (!cells.has(k)) cells.set(k, []); const a = cells.get(k); if (a.length < 12) a.push([v.x, v.z]); } } });
    const seen = new Set(), rings = [];
    for (const key of cells.keys()) {
      if (seen.has(key)) continue; const st = [key], pts = []; seen.add(key);
      while (st.length) { const c = st.pop(); pts.push(...cells.get(c)); const [x, z] = c.split(',').map(Number); for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const n = (x + dx) + ',' + (z + dz); if (cells.has(n) && !seen.has(n)) { seen.add(n); st.push(n); } } }
      const h = hull(pts);
      if (area(h) < 4000 || SOLID.includes(id)) { rings.push(h); continue; }
      const tiles = new Map(); for (const p of pts) { const k = Math.floor(p[0] / 40) + ',' + Math.floor(p[1] / 40); if (!tiles.has(k)) tiles.set(k, []); tiles.get(k).push(p); }
      for (const tp of tiles.values()) rings.push(hull(tp));
    }
    const simp = h => { const r = []; for (const p of h) { const q = r[r.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 2.5) r.push(p.map(Math.round)); } return r; };
    res[id] = rings.filter(h => area(h) > 30).sort((a, b) => area(b) - area(a)).map(simp).filter(h => h.length >= 3);
  }
  return res;
}, { SOLID });
await browser.close();
const body = Object.entries(out).map(([id, rings]) => `  '${id}': [\n${rings.map(r => '    ' + JSON.stringify(r)).join(',\n')},\n  ],`).join('\n');
fs.writeFileSync(new URL('../../src/sites/legacy-footprints.js', import.meta.url), `// 由 tools/sites/footprints.mjs 產生，請勿手改。舊場景站房在原場景地圖本地座標（公尺，x 東、z 南）的外框。\nexport const FOOTPRINTS = {\n${body}\n};\n`);
for (const [id, r] of Object.entries(out)) console.log(id, r.length, '個外框');
