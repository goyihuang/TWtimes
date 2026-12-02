// 地標建造器：每個函式在「本地座標」蓋一棟建物（正面朝 +z、地面 y=0、單位公尺），
// 回傳 { footprint（本地腳印環，用來移除重疊的 OSM 方塊）, height }。尺寸依公開資料與照片比例推估，見 registry.js 的 sources。
import * as T from 'three';
import { facadeTex, tileTex, stoneTex, chineseRoof, pyramidRoof, pentRoof, rectRing, chamferRing, ngonRing } from './kit.js';

const DS = T.DoubleSide;

// ── 中正紀念堂：方形台基＋白色堂身＋藍琉璃瓦八角重簷攢尖頂＋金色寶頂；正面 89 階 ──
export function cksHall(k) {
  k.mat('granite', { color: '#d6d3cc', map: stoneTex('#d9d6cf', 3), repeat: [6, 3], roughness: 0.85 })
    .mat('marble', { color: '#f3f1ec', map: stoneTex('#f4f2ed', 5), repeat: [8, 4], roughness: 0.6 })
    .mat('wall', { color: '#fbfaf6', map: facadeTex({ wall: '#fbfaf6', grooves: 0 }).day, repeat: [6, 6], roughness: 0.55 })
    .mat('blue', { color: '#8d9cc0', map: tileTex('#1f3f7d'), repeat: [2.6, 2.6], roughness: 0.5, metalness: 0.05, side: DS, envMapIntensity: 0.7 })
    .mat('band', { color: '#1d3f78', roughness: 0.5, side: DS })
    .mat('gold', { color: '#d8ab45', roughness: 0.28, metalness: 0.85 })
    .mat('door', { color: '#18283f', roughness: 0.5, metalness: 0.2 });
  // 台基：兩層
  k.box('granite', 82, 2.4, 82, 0, 0, 0);
  k.prism('marble', chamferRing(74, 74, 6), 12.6, 0, 2.4, 0);
  for (let y = 4.5; y < 14.6; y += 2.1) k.prism('granite', chamferRing(74.12, 74.12, 6), 0.12, 0, y, 0, 0, false); // 橫向石縫
  k.rail('marble', chamferRing(73, 73, 6).concat([chamferRing(73, 73, 6)[0]]).filter(([x, z]) => !(z > 30 && Math.abs(x) < 16)), 1.1, 2.6, 15);
  // 堂身：切角方形白牆
  const body = chamferRing(44, 44, 7);
  k.prism('wall', body, 19, 0, 15, 0);
  k.box('wall', 13.5, 16.5, 1.2, 0, 15, 22.3); // 正門門框
  k.box('door', 9, 13.5, 0.6, 0, 15, 23.1);
  for (const sx of [-1, 1]) k.box('wall', 1.6, 19, 1.4, sx * 14, 15, 22.1);  // 正面壁柱
  k.prism('band', chamferRing(45.2, 45.2, 7.3), 1.6, 0, 33.4, 0); // 簷下斗拱帶
  // 下層簷（八角）、鼓座、上層簷、寶頂
  const lo = pyramidRoof({ n: 8, R: 29, H: 15, lift: 1.4 }); k.put('blue', lo.roof, 0, 34.6, 0).put('band', lo.ridge, 0, 34.6, 0);
  k.prism('wall', ngonRing(8, 20.5), 7, 0, 38.5, 0);
  k.prism('band', ngonRing(8, 20.62), 3.2, 0, 40.4, 0, 0, false); // 鼓座藍色格窗帶
  k.prism('band', ngonRing(8, 21.3), 1.2, 0, 45.5, 0);
  const up = pyramidRoof({ n: 8, R: 24.5, H: 17.5, lift: 1.6 }); k.put('blue', up.roof, 0, 46.4, 0).put('band', up.ridge, 0, 46.4, 0);
  k.lathe('gold', [[0, 0], [2.4, 0], [2.6, 0.8], [1.6, 1.6], [2.2, 2.6], [1.9, 3.6], [0.9, 4.3], [0.5, 5.4], [0.15, 6.6], [0, 6.8]], 16, 0, 63.6, 0);
  // 正面階梯：兩道並排，中間白色斜坡（御路）；高 15 m、深 34 m
  const H = 15, D = 34, z0 = 36.6;
  for (const sx of [-1, 1]) k.stairs('marble', 12.4, H, D, 46, sx * 7.9, 0, z0);
  k.stairs('granite', 3.4, H + 0.5, D, 24, 0, 0, z0);
  for (const sx of [-1, 1]) k.stairs('marble', 1.4, H + 1.1, D, 24, sx * 14.8, 0, z0);
  // 平台前緣兩側欄杆
  for (const sx of [-1, 1]) k.rail('marble', [[sx * 15.5, 36.8], [sx * 36, 36.8]], 1.1, 2.6, 15);
  return { footprint: [[-41, 41 + D], [41, 41 + D], [41, -41], [-41, -41]].map(([x, z]) => [x, z]), height: 70.4 };
}

// ── 中國宮殿式（國家戲劇院、國家音樂廳、圓山大飯店等）：白色台基＋紅柱迴廊＋重簷黃琉璃瓦 ──
// p: { L, W（屋身長寬，不含台基）, H（總高）, roof: 'hip' 廡殿 | 'xieshan' 歇山, tile 瓦色, col 柱色 }
export function palaceHall(k, p) {
  const L = p.L ?? 90, W = p.W ?? 60, H = p.H ?? 36, base = Math.max(3, H * 0.16);
  k.mat('marble', { color: '#f2efe7', map: stoneTex('#f3f0e8', 4), repeat: [6, 3], roughness: 0.6 })
    .mat('col', { color: p.col || '#a8271e', roughness: 0.55 })
    .mat('wall', { color: '#ffffff', map: facadeTex({ wall: '#a8271e', win: true, frame: '#d8b25a', glass: '#3a2a20', winW: 0.62, winH: 0.72, winY: 0.12, lit: '#ffd59a' }).day, nightMap: facadeTex({ wall: '#a8271e', win: true, frame: '#d8b25a', glass: '#3a2a20', winW: 0.62, winH: 0.72, winY: 0.12, lit: '#ffd59a' }).night, repeat: [4.6, 6], roughness: 0.6 })
    .mat('tile', { color: '#ffffff', map: tileTex(p.tile || '#d6a128'), repeat: [1.3, 1.3], roughness: 0.35, metalness: 0.06, side: DS, envMapIntensity: 1.2 })
    .mat('beam', { color: '#2f6b6a', roughness: 0.6, side: DS })
    .mat('ridge', { color: p.tile ? new T.Color(p.tile).multiplyScalar(0.8) : '#b9861d', roughness: 0.4 });
  // 台基＋前方大階梯
  k.box('marble', L + 14, base, W + 14, 0, 0, 0);
  k.rail('marble', [[-L / 2 - 6.6, W / 2 + 6.6], [-6, W / 2 + 6.6]], 1.1, 2.4, base); k.rail('marble', [[6, W / 2 + 6.6], [L / 2 + 6.6, W / 2 + 6.6], [L / 2 + 6.6, -W / 2 - 6.6], [-L / 2 - 6.6, -W / 2 - 6.6], [-L / 2 - 6.6, W / 2 + 6.6]], 1.1, 2.4, base);
  k.stairs('marble', 11, base, base * 2, Math.round(base / 0.17), 0, 0, W / 2 + 7);
  // 迴廊紅柱
  const ch = H * 0.36, cols = [];
  const nx = Math.max(4, Math.round(L / 6)), nz = Math.max(3, Math.round(W / 6));
  for (let i = 0; i <= nx; i++) { const x = -L / 2 + L * i / nx; cols.push([x, W / 2], [x, -W / 2]); }
  for (let j = 1; j < nz; j++) { const z = -W / 2 + W * j / nz; cols.push([L / 2, z], [-L / 2, z]); }
  for (const [x, z] of cols) k.cyl('col', 0.7, 0.75, ch, 12, x, base, z);
  k.prism('wall', rectRing(L - 6, W - 6), ch, 0, base, 0);           // 內側牆面（紅牆金框窗）
  k.prism('beam', rectRing(L + 1, W + 1), 1.6, 0, base + ch, 0);     // 額枋（青綠彩畫）
  // 下層簷
  const y1 = base + ch + 1.6;
  k.put('tile', pentRoof({ L: L + 7, W: W + 7, Li: L - 6, Wi: W - 6, h: H * 0.09, lift: 1.1 }), 0, y1 - 0.6, 0);
  // 上層屋身＋上層屋頂
  const y2 = y1 + H * 0.09 - 0.6, uh = H * 0.1;
  k.prism('wall', rectRing(L - 6, W - 6), uh, 0, y2, 0); k.prism('beam', rectRing(L - 5.4, W - 5.4), 1.2, 0, y2 + uh, 0);
  const rH = H - (y2 + uh + 1.2) - 0.9;
  const r = chineseRoof({ L: L - 6, W: W - 6, H: Math.max(4, rH), over: 4.2, lift: 1.6, type: p.roof === 'xieshan' ? 'xieshan' : 'hip', ridgeH: 1.3 });
  const yr = y2 + uh + 1.2; k.put('tile', r.roof, 0, yr, 0); if (r.gables) k.put('col', r.gables, 0, yr, 0); k.put('ridge', r.ridge, 0, yr, 0);
  return { footprint: rectRing(L + 14, W + 14 + base * 4).map(([x, z]) => [x, z + base * 2]), height: H };
}

// ── 總統府（舊臺灣總督府，1919）：日字形平面、紅磚白飾帶（辰野式）、中央塔樓 60 m、正面朝東 ──
export function presidentialOffice(k) {
  const brickCol = [150, 58, 44];
  const brick = facadeTex({ brick: brickCol, band: '#efe8da', win: true, frame: '#efe8da', glass: '#24313a', winW: 0.36, winH: 0.5, winY: 0.16 });
  const brickArch = facadeTex({ brick: brickCol, band: '#efe8da', win: true, frame: '#efe8da', glass: '#24313a', winW: 0.4, winH: 0.58, winY: 0.12, arch: true });
  const stone = facadeTex({ wall: '#ece6d8', grooves: 5, win: true, arch: true, frame: '#d9d1bf', glass: '#2a3238', winW: 0.42, winH: 0.58, winY: 0.18 });
  const arcade = facadeTex({ wall: '#f1ece0', win: true, arch: true, glass: '#1e2428', winW: 0.62, winH: 0.8, winY: 0.12, mullion: 'rgba(0,0,0,0)', lit: '#ffd9a0' });
  k.mat('brick', { color: '#ffffff', map: brick.day, nightMap: brick.night, repeat: [4.2, 4.6], roughness: 0.85 })
    .mat('brickArch', { color: '#ffffff', map: brickArch.day, nightMap: brickArch.night, repeat: [4.2, 4.6], roughness: 0.85 })
    .mat('stone', { color: '#ffffff', map: stone.day, nightMap: stone.night, repeat: [4.2, 5.4], roughness: 0.75 })
    .mat('arcade', { color: '#ffffff', map: arcade.day, nightMap: arcade.night, repeat: [6.4, 7.2], roughness: 0.7 })
    .mat('trim', { color: '#f2ede2', roughness: 0.65 })
    .mat('slate', { color: '#ffffff', map: tileTex('#5c6468', 0.2), repeat: [1, 1], roughness: 0.6, side: DS })
    .mat('copper', { color: '#7f9c92', roughness: 0.5, metalness: 0.35 })
    .mat('flag', { color: '#c9c5bd', metalness: 0.6, roughness: 0.4 });
  const G = 5.4, F = 4.6, NF = 3, eave = G + F * NF; // 簷口約 19.2 m
  const wing = (x, z, w, d, rotY = 0, roofH = 5.5) => {
    k.box('stone', w, G, d, x, 0, z, rotY); k.box('brick', w, F * NF, d, x, G, z, rotY);
    k.box('trim', w + 0.8, 0.5, d + 0.8, x, G - 0.3, z, rotY); k.box('trim', w + 1.4, 1.1, d + 1.4, x, eave, z, rotY);
    const r = chineseRoof({ L: rotY ? d : w, W: rotY ? w : d, H: roofH, over: 0.7, lift: 0, curve: 1, droop: 0, type: 'hip', ridgeH: 0.4 });
    k.put('slate', r.roof, x, eave + 1.1, z); k.put('trim', r.ridge, x, eave + 1.1, z);
  };
  const L = 140, D = 85, t = 16;
  wing(0, D / 2 - t / 2, L, t);                                   // 正面（東）翼
  wing(0, -D / 2 + t / 2, L, t);                                  // 背面翼
  wing(-L / 2 + t / 2, 0, t, D - 2 * t, Math.PI / 2 * 0);         // 兩側翼
  wing(L / 2 - t / 2, 0, t, D - 2 * t);
  wing(0, 0, 18, D - 2 * t);                                      // 中央縱翼（日字中槓）
  // 正面突出：兩端角樓、兩處中段突出
  for (const sx of [-1, 1]) {
    const x = sx * (L / 2 - 9);
    k.box('stone', 18, G, t + 3, x, 0, D / 2 - t / 2 + 1.5); k.box('brickArch', 18, F * NF + 2.4, t + 3, x, G, D / 2 - t / 2 + 1.5);
    k.box('trim', 19.4, 1.2, t + 4.4, x, eave + 2.4, D / 2 - t / 2 + 1.5);
    const p = chineseRoof({ L: 18, W: t + 3, H: 8, over: 0.6, lift: 0, curve: 1, droop: 0, type: 'hip', ridgeH: 0.4 }); k.put('slate', p.roof, x, eave + 3.6, D / 2 - t / 2 + 1.5);
    const xm = sx * 34; k.box('brickArch', 12, F * NF, 2, xm, G, D / 2 + 1); k.box('stone', 12, G, 2, xm, 0, D / 2 + 1);
    k.box('trim', 13, 1.6, 3, xm, eave, D / 2 + 1);
    for (const ex of [-1, 1]) k.box('trim', 1.2, eave, 1.2, xm + ex * 6, 0, D / 2 + 2); // 白色壁柱
  }
  // 中央塔樓：基座 → 塔身 → 鐘樓 → 頂亭 → 旗桿（頂高 60 m）
  const tz = D / 2 - 4;
  k.box('stone', 24, G, 22, 0, 0, tz + 3); k.box('brickArch', 24, F * NF + 3, 22, 0, G, tz + 3); k.box('trim', 25.4, 1.4, 23.4, 0, eave + 3, tz + 3);
  k.box('brickArch', 14, 21, 14, 0, eave + 4.4, tz); // 塔身 23.6 → 44.6
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('trim', 1.6, 21, 1.6, sx * 6.6, eave + 4.4, tz + sz * 6.6); // 白色隅柱
  k.box('trim', 15.6, 1.2, 15.6, 0, 44.6, tz);
  k.box('arcade', 12, 5.6, 12, 0, 45.8, tz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl('trim', 0.7, 0.7, 5.6, 10, sx * 5.6, 45.8, tz + sz * 5.6);
  k.box('trim', 13.4, 1, 13.4, 0, 51.4, tz);
  const cap = pyramidRoof({ n: 4, R: 9, H: 4.2, lift: 0, a0: Math.PI / 4 }); k.put('copper', cap.roof, 0, 52.4, tz);
  k.box('trim', 3.4, 2.2, 3.4, 0, 55.4, tz); k.put('copper', pyramidRoof({ n: 4, R: 2.8, H: 1.6, lift: 0, a0: Math.PI / 4 }).roof, 0, 57.6, tz);
  k.cyl('flag', 0.08, 0.12, 4.2, 6, 0, 59, tz);
  // 正門車廳（三拱門廊）＋上方陽台欄杆
  k.box('arcade', 22, 7.2, 9, 0, 0, D / 2 + 13.6);
  k.box('trim', 23, 0.9, 10, 0, 7.2, D / 2 + 13.6);
  k.rail('trim', [[-11, D / 2 + 18.4], [11, D / 2 + 18.4]], 1, 1.8, 8.1);
  return { footprint: [[-L / 2 - 1, D / 2 + 19], [L / 2 + 1, D / 2 + 19], [L / 2 + 1, -D / 2 - 1], [-L / 2 - 1, -D / 2 - 1]], height: 60.8 };
}

// ── 台北 101：斜收的基座＋8 節「花開」倒梯形塔節（每節 8 層）＋觀景台＋頂部＋塔尖 508 m；四面如意（古錢）裝飾 ──
// OSM 的 101 塔身只有一塊 0→386 m 的柱體（沒有分節），所以和總統府一樣用程序化模型取代
export function taipei101(k) {
  k.mat('glass', { color: '#3f8a83', roughness: 0.28, metalness: 0.35, envMapIntensity: 0.9 })
    .mat('frame', { color: '#cfd9d4', roughness: 0.5, metalness: 0.2 })
    .mat('gold', { color: '#d9ad48', roughness: 0.3, metalness: 0.8 })
    .mat('steel', { color: '#c9cdd0', roughness: 0.35, metalness: 0.7 });
  // 方形斷面（四角切角），rb：底邊半寬、rt：頂邊半寬
  const frustum = (key, rb, rt, h, y) => {
    const ring = (r) => chamferRing(r * 2, r * 2, r * 0.22);
    const A = ring(rb), B = ring(rt), pos = [];
    for (let i = 0; i < A.length; i++) {
      const a = A[i], b = A[(i + 1) % A.length], c = B[(i + 1) % B.length], d = B[i];
      pos.push(a[0], 0, a[1], b[0], 0, b[1], c[0], h, c[1], a[0], 0, a[1], c[0], h, c[1], d[0], h, d[1]);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    k.put(key, g, 0, y, 0);
    k.prism('frame', ring(Math.max(rb, rt) + 0.25), 0.8, 0, y + (rb > rt ? 0 : h - 0.8), 0); // 節與節之間的白色框
  };
  // 基座：0 → 100 m，底寬 62 m 收到 46 m（25 層）
  frustum('glass', 31, 23, 100, 0);
  // 如意古錢：四面、約 100 m 高、直徑 9 m、中間方孔
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, x = Math.sin(a) * 24.2, z = Math.cos(a) * 24.2;
    const g = new T.RingGeometry(1.6, 4.6, 24, 1); g.rotateY(a); k.put('gold', g, x, 93, z);
    const sq = new T.RingGeometry(1.1, 1.6, 4, 1, Math.PI / 4); sq.rotateY(a); k.put('gold', sq, x, 93, z);
  }
  // 8 節塔節：每節 35.2 m，底窄頂寬（往外斜出）
  for (let i = 0; i < 8; i++) frustum('glass', 20.5, 25, 35.2, 100 + i * 35.2);
  const y8 = 100 + 8 * 35.2; // 381.6
  frustum('glass', 22, 20, 9, y8);            // 觀景台（89–91 層）
  frustum('glass', 13, 11, 48, y8 + 9);       // 頂部（92–101 層）
  frustum('steel', 8, 6.5, 9, y8 + 57);       // 塔尖底座
  k.cyl('steel', 0.35, 1.8, 60, 12, 0, y8 + 66, 0); // 塔尖至 508 m
  return { footprint: chamferRing(64, 64, 14), height: 508 };
}

export const BUILDERS = { cksHall, palaceHall, presidentialOffice, taipei101 };
