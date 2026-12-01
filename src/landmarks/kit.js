// 地標程序化組件：用幾個「建築語彙」零件（台基、牆體、柱廊、階梯、欄杆、中式曲面屋頂、攢尖頂、寶頂、塔樓）
// 拼出可辨認的地標建物，取代 OSM 的平頂方塊。全部是程式產生（不用外部模型檔），可隨網頁即時生成、匯出 GLB。
// 尺寸單位公尺；UV 一律以公尺計，材質貼圖再用 repeat 換算成「一個開間 × 一層樓」。
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const hasDOM = typeof document !== 'undefined';
const texCache = new Map();
function canvasTex(key, w, h, draw, srgb = true) {
  if (!hasDOM) return null;
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 16; if (srgb) t.colorSpace = T.SRGBColorSpace;
  texCache.set(key, t); return t;
}
function rnd(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const speckle = (g, W, H, base, amp, n, seed) => { const r = rnd(seed); for (let i = 0; i < n; i++) { const v = base + (r() - 0.5) * amp; g.fillStyle = `rgba(${v},${v},${v},.35)`; g.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 3); } };

// ── 貼圖 ──
// 立面一格（bay × floor）：wall 底色、brick 紅磚、band 白色飾帶（辰野式）、win 窗（矩形／拱形）、quoin 隅石
export function facadeTex(o) {
  const key = 'f:' + JSON.stringify(o);
  const W = 256, H = 256;
  const day = canvasTex(key, W, H, (g) => {
    g.fillStyle = o.wall || '#eeeae0'; g.fillRect(0, 0, W, H);
    if (o.brick) { // 英式砌法：一皮順一皮丁
      g.fillStyle = o.mortar || '#c9b9a6'; g.fillRect(0, 0, W, H);
      const r = rnd(7); const rows = 22, bh = H / rows;
      for (let j = 0; j < rows; j++) { const L = j % 2 ? 26 : 13, off = j % 4 === 1 ? L / 2 : 0; for (let x = -off; x < W; x += L) { const k = 0.85 + r() * 0.3; const [cr, cg, cb] = o.brick; g.fillStyle = `rgb(${cr * k | 0},${cg * k | 0},${cb * k | 0})`; g.fillRect(x + 1, j * bh + 1, L - 2, bh - 2); } }
    } else speckle(g, W, H, 200, 60, 700, 3);
    if (o.grooves) { g.fillStyle = 'rgba(0,0,0,.10)'; for (let y = 0; y < H; y += H / o.grooves) g.fillRect(0, y, W, 3); }
    if (o.band) { g.fillStyle = o.band; g.fillRect(0, H - 30, W, 30); g.fillRect(0, H * 0.42, W, 14); }
    if (o.quoin) { g.fillStyle = o.quoin; for (let y = 0; y < H; y += 32) g.fillRect(0, y, (y / 32) % 2 ? 22 : 34, 26); }
    if (o.win) {
      const ww = W * (o.winW || 0.42), wh = H * (o.winH || 0.5), x = (W - ww) / 2, y = H * (o.winY ?? 0.2);
      if (o.frame) { g.fillStyle = o.frame; const f = 10; if (o.arch) { g.beginPath(); g.moveTo(x - f, y + wh + f); g.lineTo(x - f, y + ww / 2); g.arc(W / 2, y + ww / 2, ww / 2 + f, Math.PI, 0); g.lineTo(x + ww + f, y + wh + f); g.fill(); } else g.fillRect(x - f, y - f, ww + 2 * f, wh + 2 * f); g.fillRect(x - f - 6, y + wh + f - 4, ww + 2 * f + 12, 10); }
      g.fillStyle = o.glass || '#2e3a42';
      if (o.arch) { g.beginPath(); g.moveTo(x, y + wh); g.lineTo(x, y + ww / 2); g.arc(W / 2, y + ww / 2, ww / 2, Math.PI, 0); g.lineTo(x + ww, y + wh); g.fill(); } else g.fillRect(x, y, ww, wh);
      g.fillStyle = o.mullion || 'rgba(235,232,220,.85)'; g.fillRect(W / 2 - 3, y + (o.arch ? ww / 2 : 0), 6, wh - (o.arch ? ww / 2 : 0)); g.fillRect(x, y + wh * 0.55, ww, 5);
    }
  });
  const night = o.win ? canvasTex(key + ':n', 64, 64, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const ww = w * (o.winW || 0.42), wh = h * (o.winH || 0.5); g.fillStyle = o.lit || '#ffcf8f'; g.fillRect((w - ww) / 2, h * (o.winY ?? 0.2), ww, wh);
  }) : null;
  return { day, night };
}
// 琉璃瓦：沿坡向的筒瓦條紋（u 沿簷口、v 沿坡）
export function tileTex(color = '#2f5f9e', stripe = 0.32) {
  return canvasTex('tile:' + color, 128, 128, (g, W, H) => {
    g.fillStyle = color; g.fillRect(0, 0, W, H);
    const c = new T.Color(color), dark = c.clone().multiplyScalar(0.72).getStyle(), hi = c.clone().lerp(new T.Color('#ffffff'), 0.12).getStyle();
    for (let x = 0; x < W; x += W / 4) { g.fillStyle = dark; g.fillRect(x, 0, W / 4 * stripe, H); g.fillStyle = hi; g.fillRect(x + W / 4 * 0.55, 0, W / 4 * 0.14, H); }
    g.fillStyle = 'rgba(0,0,0,.12)'; for (let y = 0; y < H; y += H / 4) g.fillRect(0, y, W, 4);
  });
}
export function stoneTex(color = '#e9e6de', joints = 4) {
  return canvasTex('stone:' + color + joints, 128, 128, (g, W, H) => {
    g.fillStyle = color; g.fillRect(0, 0, W, H); speckle(g, W, H, 210, 50, 500, 11);
    g.fillStyle = 'rgba(80,70,60,.18)'; for (let j = 0; j < joints; j++) { g.fillRect(0, j * H / joints, W, 2); const off = j % 2 ? W / 2 : 0; g.fillRect(off, j * H / joints, 2, H / joints); }
  });
}

// ── 工具：以公尺計 UV 的幾何 ──
function meterBox(w, h, d) {
  const g = new T.BoxGeometry(w, h, d); const uv = g.attributes.uv;
  const sz = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * sz[f][0], uv.getY(i) * sz[f][1]); }
  g.translate(0, h / 2, 0); return g;
}
// 直立稜柱（多邊形腳印 ring 逆時針，[x,z]），u 沿周長、v 高度
function prismGeo(ring, h, cap = true) {
  const pos = [], nor = [], uv = []; let run = 0;
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length], L = Math.hypot(bx - ax, bz - az); if (L < 1e-4) continue;
    const nx = (bz - az) / L, nz = -(bx - ax) / L; // 逆時針（x 東 z 南）外法線
    const P = [[ax, 0, az, run, 0], [bx, 0, bz, run + L, 0], [bx, h, bz, run + L, h], [ax, h, az, run, h]];
    for (const k of [0, 2, 1, 0, 3, 2]) { pos.push(P[k][0], P[k][1], P[k][2]); nor.push(nx, 0, nz); uv.push(P[k][3], P[k][4]); }
    run += L;
  }
  if (cap) { const tris = T.ShapeUtils.triangulateShape(ring.map(([x, z]) => new T.Vector2(x, z)), []); for (const t of tris) for (const k of [t[0], t[2], t[1]]) { pos.push(ring[k][0], h, ring[k][1]); nor.push(0, 1, 0); uv.push(ring[k][0], ring[k][1]); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  return g;
}
export const rectRing = (w, d) => [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]];
// 切角方形（chamfer）／正 n 邊形（半徑 R、第一個頂點角度 a0）
export const chamferRing = (w, d, c) => [[-w / 2 + c, d / 2], [w / 2 - c, d / 2], [w / 2, d / 2 - c], [w / 2, -d / 2 + c], [w / 2 - c, -d / 2], [-w / 2 + c, -d / 2], [-w / 2, -d / 2 + c], [-w / 2, d / 2 - c]];
export const ngonRing = (n, R, a0 = Math.PI / n) => Array.from({ length: n }, (_, i) => { const a = a0 - i * 2 * Math.PI / n; return [R * Math.cos(a), R * Math.sin(a)]; });

// 參數化曲面 → 三角網（f(s,t) 回傳 [x,y,z]；s 沿簷口、t 由簷口到屋脊）
export function surface(f, ns, nt) {
  const pos = [], uv = [], idx = [];
  const len = new Float32Array((ns + 1) * (nt + 1)), alongT = new Float32Array((ns + 1) * (nt + 1));
  const P = []; for (let j = 0; j <= nt; j++) for (let i = 0; i <= ns; i++) P.push(f(i / ns, j / nt));
  for (let j = 0; j <= nt; j++) for (let i = 0; i <= ns; i++) { const k = j * (ns + 1) + i; if (i) { const a = P[k - 1], b = P[k]; len[k] = len[k - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); } if (j) { const a = P[k - ns - 1], b = P[k]; alongT[k] = alongT[k - ns - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); } }
  for (let k = 0; k < P.length; k++) { pos.push(...P[k]); uv.push(len[k], alongT[k]); }
  for (let j = 0; j < nt; j++) for (let i = 0; i < ns; i++) { const a = j * (ns + 1) + i, b = a + 1, c = a + ns + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g.toNonIndexed();
}

// ── 中式曲面屋頂 ──
// 廡殿（hip）、歇山（xieshan）、硬山（gable）。L × W 為簷口內的屋身（不含出簷），H 屋頂高，over 出簷，lift 翼角起翹。
// 剖面「舉折」：y = H·t^1.6（簷口平緩、近屋脊陡），翼角依位置起翹。
export function chineseRoof({ L, W, H, over = 2, lift = 1.2, type = 'hip', gable = 0.42, n = 10, curve = 1.6, droop = 0.25, ridgeH = 0.9 }) {
  const Xe = L / 2 + over, Ze = W / 2 + over, prof = t => H * Math.pow(t, curve);
  const liftAt = (x, z, t) => lift * Math.pow(Math.min(1, Math.abs(x) / Xe, Math.abs(z) / Ze), 5) * Math.pow(1 - t, 1.5);
  const yAt = (x, z, t) => prof(t) + liftAt(x, z, t) - over * droop * (1 - t);
  const ridge = type === 'hip' ? Math.max(0.5, (L - W) / 2) : type === 'xieshan' ? Math.max(L / 2 - W * gable * 0.5, L * 0.18) : Xe;
  const parts = [];
  // 前後坡
  for (const sg of [1, -1]) {
    parts.push(surface((s, t) => {
      const xr = type === 'gable' ? Xe : type === 'xieshan' ? (t < gable ? Xe + (ridge - Xe) * t / gable : ridge) : Xe + (ridge - Xe) * t;
      const x = (s * 2 - 1) * xr * sg, z = sg * Ze * (1 - t);
      return [x, yAt(x, z, t), z];
    }, n * 2, n));
  }
  if (type !== 'gable') for (const sg of [1, -1]) {
    // 兩側坡（歇山只到 gable 高度，上方是山花）
    const tMax = type === 'xieshan' ? gable : 1;
    parts.push(surface((s, tt) => {
      const t = tt * tMax, xr = type === 'xieshan' ? Xe + (ridge - Xe) * t / gable : Xe + (ridge - Xe) * t, zr = Ze * (1 - t);
      const z = -(s * 2 - 1) * zr * sg, x = sg * xr;
      return [x, yAt(x, z, t), z];
    }, n, Math.max(2, Math.round(n * tMax))));
  }
  const g = mergeGeometries(parts.map(p => { p.deleteAttribute('normal'); return p; }), false); g.computeVertexNormals();
  // 山花（歇山）或山牆（硬山）：立面三角
  const gab = [];
  if (type !== 'hip') {
    const t0 = type === 'xieshan' ? gable : 0, gx = type === 'xieshan' ? ridge : L / 2;
    for (const sg of [1, -1]) {
      const pos = [], N = 10, x = sg * gx, Z0 = Ze * (1 - t0), y0 = yAt(x, Z0, t0) - 0.3;
      const curve = []; for (let i = 0; i <= N; i++) { const t = t0 + (1 - t0) * i / N, z = Ze * (1 - t); curve.push([-z, yAt(x, z, t)]); }
      for (let i = N - 1; i >= 0; i--) { const [z, y] = curve[i]; curve.push([-z, y]); }
      const poly = [[-Z0, y0], ...curve, [Z0, y0]];
      for (let i = 0; i < poly.length - 1; i++) pos.push(x, y0, 0, x, poly[i][1], poly[i][0], x, poly[i + 1][1], poly[i + 1][0]);
      const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); q.computeVertexNormals();
      const uvs = []; for (let i = 0; i < pos.length; i += 3) uvs.push(pos[i + 2], pos[i + 1]); q.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); gab.push(q);
    }
  }
  // 正脊與垂脊（細長方塊），正脊兩端鴟吻以小方塊示意
  const rid = [];
  const rl = type === 'gable' ? Xe * 2 : ridge * 2; const rb = new T.BoxGeometry(rl + 0.6, ridgeH, ridgeH * 0.8); rb.translate(0, H + ridgeH * 0.4, 0); rid.push(rb);
  if (ridgeH > 0.5) for (const sg of [1, -1]) { const e = new T.BoxGeometry(0.8, ridgeH * 2, 0.9); e.translate(sg * (rl / 2 + 0.2), H + ridgeH, 0); rid.push(e); }
  return { roof: g, gables: gab.length ? mergeGeometries(gab, false) : null, ridge: mergeGeometries(rid.map(x => x.toNonIndexed()), false), y: yAt };
}

// 腰簷（重簷的下層簷）：外圈 L×W（含出簷）往內上升到內圈 Li×Wi，高 h，翼角起翹 lift
export function pentRoof({ L, W, Li, Wi, h, lift = 0.8 }) {
  const Xo = L / 2, Zo = W / 2, Xi = Li / 2, Zi = Wi / 2, parts = [];
  const y = (t, corner) => h * Math.pow(t, 1.4) + lift * corner * Math.pow(1 - t, 1.5);
  for (const sg of [1, -1]) {
    parts.push(surface((s, t) => { const xr = Xo + (Xi - Xo) * t, x = (s * 2 - 1) * xr * sg, z = sg * (Zo + (Zi - Zo) * t); return [x, y(t, Math.pow(Math.abs(s * 2 - 1), 6)), z]; }, 16, 4));
    parts.push(surface((s, t) => { const zr = Zo + (Zi - Zo) * t, z = -(s * 2 - 1) * zr * sg, x = sg * (Xo + (Xi - Xo) * t); return [x, y(t, Math.pow(Math.abs(s * 2 - 1), 6)), z]; }, 10, 4));
  }
  const g = mergeGeometries(parts.map(p => { p.deleteAttribute('normal'); return p; }), false); g.computeVertexNormals(); return g;
}

// 攢尖頂（n 邊形，八角形等）：R 簷口外接半徑、H 高、lift 起翹
export function pyramidRoof({ n = 8, R, H, lift = 0.8, a0 = Math.PI / 8 }) {
  const parts = [];
  const pts = Array.from({ length: n + 1 }, (_, i) => { const a = a0 + i * 2 * Math.PI / n; return [R * Math.cos(a), R * Math.sin(a)]; });
  for (let i = 0; i < n; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    parts.push(surface((s, t) => {
      const ex = ax + (bx - ax) * s, ez = az + (bz - az) * s, x = ex * (1 - t), z = ez * (1 - t);
      const corner = Math.pow(Math.abs(s * 2 - 1), 6);
      return [x, H * Math.pow(t, 1.5) + lift * corner * Math.pow(1 - t, 1.5) - 0.4 * (1 - t), z];
    }, 6, 8));
  }
  const g = mergeGeometries(parts.map(p => { p.deleteAttribute('normal'); return p; }), false); g.computeVertexNormals();
  // 垂脊
  const rid = [];
  for (let i = 0; i < n; i++) { const [x, z] = pts[i]; const L = Math.hypot(x, z, H); const b = new T.BoxGeometry(0.5, 0.5, L * 0.98); b.lookAt(new T.Vector3(-x, H, -z)); b.translate(x / 2, H / 2 + 0.2, z / 2); rid.push(b.toNonIndexed()); }
  return { roof: g, ridge: mergeGeometries(rid, false) };
}

// ── 組裝器 ──
// k.mat(key, opts)：登記材質；k.put(key, geo, x, y, z, rotY)：放零件；k.finish() → Group（每種材質合併一個網格）
export function createKit({ clay = false } = {}) {
  const defs = new Map(), bins = new Map(), night = [];
  const kit = {
    mat(key, o) {
      if (defs.has(key)) return kit;
      const { tile, map, nightMap, repeat = [1, 1], ...rest } = o;
      const m = new T.MeshStandardMaterial({ roughness: 0.8, metalness: 0, ...rest });
      if (clay) { m.color.set('#cfcbc2'); m.metalness = 0; }
      else if (map) { m.map = map.clone(); m.map.needsUpdate = true; m.map.repeat.set(1 / repeat[0], 1 / repeat[1]); m.map.colorSpace = T.SRGBColorSpace; }
      if (nightMap && !clay) { m.emissiveMap = nightMap.clone(); m.emissiveMap.needsUpdate = true; m.emissiveMap.repeat.set(1 / repeat[0], 1 / repeat[1]); m.emissive = new T.Color('#ffffff'); m.emissiveIntensity = 0; night.push(m); }
      m.name = key; defs.set(key, m); return kit;
    },
    put(key, geo, x = 0, y = 0, z = 0, rotY = 0) {
      if (!geo) return kit;
      const g = (geo.index ? geo.toNonIndexed() : geo.clone());
      for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
      if (!g.attributes.uv) g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (!g.attributes.normal) g.computeVertexNormals();
      if (rotY) g.rotateY(rotY); g.translate(x, y, z);
      if (!bins.has(key)) bins.set(key, []); bins.get(key).push(g); return kit;
    },
    box(key, w, h, d, x, y, z, rotY) { return kit.put(key, meterBox(w, h, d), x, y, z, rotY); },
    prism(key, ring, h, x, y, z, rotY, cap) { return kit.put(key, prismGeo(ring, h, cap), x, y, z, rotY); },
    cyl(key, rt, rb, h, seg, x, y, z) { const g = new T.CylinderGeometry(rt, rb, h, seg, 1, false); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * Math.PI * rb, uv.getY(i) * h); g.translate(0, h / 2, 0); return kit.put(key, g, x, y, z); },
    lathe(key, prof, seg, x, y, z) { return kit.put(key, new T.LatheGeometry(prof.map(([r, h]) => new T.Vector2(r, h)), seg), x, y, z); },
    // 階梯：寬 w、總高 h、總深 d、n 階，往 +z 下降（頂端在 z=0）
    stairs(key, w, h, d, n, x, y, z, rotY = 0) { const parts = []; for (let i = 0; i < n; i++) { const sh = h * (n - i) / n, g = meterBox(w, sh, d / n); g.translate(0, 0, (i + 0.5) * d / n); parts.push(g.toNonIndexed()); } return kit.put(key, mergeGeometries(parts, false), x, y, z, rotY); },
    // 欄杆：沿折線放扶手＋望柱
    rail(key, pts, h = 1.1, step = 2.4, y = 0) {
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), a = Math.atan2(bz - az, bx - ax);
        kit.box(key, L, 0.25, 0.3, (ax + bx) / 2, y + h - 0.25, (az + bz) / 2, -a); kit.box(key, L, 0.25, 0.25, (ax + bx) / 2, y, (az + bz) / 2, -a);
        const n = Math.max(1, Math.round(L / step)); for (let k = 0; k <= n; k++) { const t = k / n; kit.box(key, 0.32, h + 0.25, 0.32, ax + (bx - ax) * t, y, az + (bz - az) * t, -a); }
        const m = Math.max(2, Math.round(L / 0.6)); for (let k = 0; k < m; k++) { const t = (k + 0.5) / m; kit.box(key, 0.12, h - 0.3, 0.12, ax + (bx - ax) * t, y + 0.25, az + (bz - az) * t, -a); }
      }
      return kit;
    },
    finish(name) {
      const group = new T.Group(); group.name = name || 'landmark';
      for (const [key, list] of bins) {
        const g = mergeGeometries(list, false); if (!g) continue; g.computeBoundingSphere();
        const me = new T.Mesh(g, defs.get(key) || new T.MeshStandardMaterial({ color: '#ff00ff' })); me.castShadow = me.receiveShadow = true; me.name = key; group.add(me);
      }
      return { group, mats: [...defs.values()], night };
    },
  };
  return kit;
}
