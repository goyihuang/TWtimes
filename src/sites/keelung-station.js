// 基隆車站五代站房：全站共用的同一組模型（3D 年代場景 ?place=keelung、現代街景、圖鑑對照都從這裡取）。
// 依使用者素材資料夾的舊照、立面圖比例手工以積木拼成（不用 AI 生成模型）；第三代用 Blender 腳本建的 GLB。
// 本地座標：x 沿站房長軸（面向正面往右為 +x，朝東北沿鐵道）、z 朝站前（港西街）；原點為第三、四代站房原址。
//   qing  第一代 1891：劉銘傳鐵路「雞籠火車票房」，閩南式長屋、馬背山牆、木柱簷廊（1895 年日軍畫報、地形圖）
//   meiji 第二代 1895–1908：同址（牛稠港口）日本木造瓦頂站房，56 坪（站史）
//   1908  第三代：鐘塔、馬薩屋頂紅磚站房（public/models/keelung-station-1908.glb，tools/blender/specs/keelung-station-1908.json）
//   1967  第四代：鋼筋混凝土平頂站房、大挑簷、屋頂站名牌（1967-01-23 落成）；2019 停用後改作 ANIVERSE 體驗館
//   2015  第五代：南站（波浪頂、菱格玻璃）、北站、2024 城際轉運站；月臺在地下一樓
import * as T from 'three';
import { blockKit, drawTexture } from './block-kit.js';
import { YAW, worldToStation, FIRST_AT } from './keelung-station-geo.js';

export * from './keelung-station-geo.js';

// 第一、二代站房在本地座標的位置（今站東北約 630 m、西側 125 m，牛稠港口）
export const FIRST_LOCAL = worldToStation(...FIRST_AT).map(v => Math.round(v * 10) / 10);
// 第五代各棟外框（本地座標，由 OSM 外框簡化，tools/maps/keelung-map.mjs 的同一份資料）
export const SOUTH = [[-129.7, -66.8], [-130.1, -46.6], [-106.8, -47], [-99.9, -45.4], [-91.4, -41.2], [-84.8, -41.8], [-76.3, -47.1], [-73.2, -57.3], [-74.7, -63.4], [-82.7, -72.5], [-93.5, -72.9], [-110, -67.3]];
export const TERMINAL = [[-21.5, -8.2], [-36.7, -8.1], [-37.2, -37.3], [-34.1, -47.4], [-25.1, -64.9], [4.4, -47.8], [105.2, -48.2], [161.2, -48.9], [161.2, -39.4], [157.7, -33.7], [110.6, -33.9], [68.5, -33.6], [68.6, -27.7], [42.5, -28], [43.4, -9.7]];
export const NORTH = [[243.8, -57.9], [210, -68.7], [176, -68.7], [168.8, -59.5], [162.2, -53], [162.9, -31.1], [183.8, -42.9], [195.6, -31.4], [244.4, -32.4]];
export const CANOPY = [63.7, 94.5, -22.5, -14.3];   // 舊站雕花雨棚月臺（u0, u1, v0, v1）
// 現代街景要拿掉 OSM 方塊的範圍（第四代站房、南站、北站、轉運站、雨棚）
export const FOOTPRINTS = [[[-24, -12], [24, -12], [24, 12], [-24, 12]], SOUTH, TERMINAL, NORTH, [[62, -24], [96, -24], [96, -13], [62, -13]]];

// ── 貼圖 ──
const texCache = new Map();
const once = (key, f) => { if (!texCache.has(key)) texCache.set(key, f()); return texCache.get(key); };
function signTex(text, { w = 1024, h = 200, bg = '#f2f0ea', fg = '#1f4fa8', font = '900 120px "Noto Sans TC","Noto Serif TC",sans-serif', sub, subFont = '700 54px sans-serif', logo } = {}) {
  return once(['s', text, w, h, bg, fg, font, sub, logo].join('|'), () => drawTexture(w, h, (g, W, H) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, W, H); } else g.clearRect(0, 0, W, H);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font;
    const x = logo ? W * 0.56 : W / 2;
    g.fillText(text, x, sub ? H * 0.38 : H * 0.54, W * 0.8);
    if (sub) { g.font = subFont; g.fillText(sub, x, H * 0.8, W * 0.8); }
    if (logo) { const r = H * 0.32, cx = W * 0.1, cy = H / 2; g.lineWidth = r * 0.22; g.strokeStyle = fg; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); g.font = `900 ${r * 1.3}px sans-serif`; g.fillText('工', cx, cy + r * 0.05); }
  }));
}
// 白磚／大理石牆＋帶窗（第四代）
const marbleBand = (wall, glass) => once('mb' + wall + glass, () => drawTexture(512, 256, (g, W, H) => {
  g.fillStyle = wall; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(0,0,0,.08)'; g.lineWidth = 2; for (let x = 0; x < W; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y < H; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.fillStyle = glass; g.fillRect(0, H * 0.56, W, H * 0.2);
  g.fillStyle = 'rgba(230,232,228,.9)'; for (let x = 0; x < W; x += W / 8) g.fillRect(x, H * 0.56, 4, H * 0.2);
}));
// 南站菱格玻璃幕牆
const diamondGlass = () => once('dg', () => drawTexture(512, 256, (g, W, H) => {
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#41545e'); gr.addColorStop(1, '#26333a'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(225,232,236,.75)'; g.lineWidth = 3;
  for (let k = -8; k <= 16; k++) { g.beginPath(); g.moveTo(k * 48, 0); g.lineTo(k * 48 + 128, H); g.stroke(); g.beginPath(); g.moveTo(k * 48 + 128, 0); g.lineTo(k * 48, H); g.stroke(); }
}));
// 木格窗、木板壁
const woodWall = (board, frame) => once('ww' + board + frame, () => drawTexture(256, 128, (g, W, H) => {
  g.fillStyle = board; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 2; for (let y = 0; y < H; y += 10) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.fillStyle = frame; g.fillRect(W * 0.3, H * 0.25, W * 0.4, H * 0.45); g.fillStyle = '#2c3536'; g.fillRect(W * 0.32, H * 0.28, W * 0.36, H * 0.39);
  g.fillStyle = frame; g.fillRect(W * 0.49, H * 0.28, 4, H * 0.39); g.fillRect(W * 0.32, H * 0.46, W * 0.36, 3);
}));

function signMat(tex, hooks, glow = true) {
  const m = new T.MeshStandardMaterial({ map: tex, transparent: !!tex, alphaTest: 0.05, roughness: 0.55, emissiveMap: glow ? tex : null, emissive: glow ? 0xffffff : 0x000000, emissiveIntensity: 0 });
  if (glow) { m.userData.sign = true; (hooks.glass || []).push(m); }
  return m;
}
const MATS = skin => ({
  // 清代、明治
  lime: { color: 0xe6e0d0, roughness: 0.95, wet: true },
  adobe: { color: 0xb59a7a, roughness: 0.95, wet: true },
  brickR: { color: 0xa45a43, roughness: 0.9, wet: true },
  redTile: { color: 0x9b5a45, roughness: 0.85, wet: true },
  greyTile: { color: 0x55585a, roughness: 0.8, wet: true },
  timber: { color: 0x4d3b2e, roughness: 0.75, wet: true },
  board: { color: 0x7a5f47, roughness: 0.85, wet: true },
  plank: { color: 0x6b5545, roughness: 0.9, wet: true },
  pile: { color: 0x3f3328, roughness: 0.9 },
  glassOld: { color: 0x2d3a3c, roughness: 0.25, metalness: 0.2, glass: 0xffc47c },
  stone: { color: 0xa9a291, roughness: 0.9, wet: true },
  // 第四代
  marble: { color: skin === 'aniverse' ? 0xc9ccca : 0xeeece4, roughness: 0.55, wet: true },
  fascia: { color: skin === 'aniverse' ? 0x9fa3a1 : 0xd9d6cc, roughness: 0.7, wet: true },
  soffit: { color: 0xbab6aa, roughness: 0.8 },
  column: { color: skin === 'aniverse' ? 0x8d918f : 0xdad6ca, roughness: 0.7 },
  dark: { color: 0x27302f, roughness: 0.3, metalness: 0.3, glass: 0xffd29a },
  steel: { color: 0x9aa0a0, roughness: 0.4, metalness: 0.7, wet: true },
  steelDark: { color: 0x4d5354, roughness: 0.45, metalness: 0.6 },
  roofMetal: { color: 0xc5c9c8, roughness: 0.35, metalness: 0.6, wet: true },
  glassBlue: { color: 0x334652, roughness: 0.12, metalness: 0.5, glass: 0xcfe0ff, transparent: false },
  panel: { color: 0x8e9596, roughness: 0.5, metalness: 0.35, wet: true },
  conc: { color: 0xd4d1c8, roughness: 0.85, wet: true },
  iron: { color: 0x2f3b38, roughness: 0.55, metalness: 0.5 },
  ironRoof: { color: 0x5e6a66, roughness: 0.6, metalness: 0.3, wet: true },
  plat: { color: 0xb8b0a0, roughness: 0.85, wet: true },
});

// ── 第一代：雞籠火車票房（閩南式長屋，73 坪）──
// 本地座標以站房為中心（ox, oz），長軸沿 x；簷廊朝 -z（鐵道側）
function stationQing(k, ox, oz) {
  k.place(ox, 0, oz);
  // 主屋 30 × 8 m：土埆牆抹白灰、紅瓦兩坡頂
  k.box('stone', 30.6, 0.45, 8.6, 0, 0, 0).box('lime', 30, 3.5, 8, 0, 0.45, 0).gable('redTile', 31.2, 9.4, 2.6, 0, 3.95, 0, { axis: 'x', gableKey: 'lime', tile: 2.5 });
  // 馬背：山牆頂圓弧（閩南）
  for (const x of [-15.1, 15.1]) k.cylX('lime', 0.75, 0.5, x, 6.15, 0, 12);
  // 鐵道側簷廊：方磚柱、延伸的瓦頂
  k.quad('redTile', [-15.6, 4.1, -4.1], [15.6, 4.1, -4.1], [15.6, 3.25, -7.2], [-15.6, 3.25, -7.2], 2.5);
  for (let x = -14.4; x <= 14.5; x += 3.6) k.box('brickR', 0.5, 3.25, 0.5, x, 0.45, -6.9);
  for (let x = -12.6; x <= 12.6; x += 3.6) { k.box('timber', 1.9, 2.4, 0.12, x, 0.6, -4.05); }
  // 西端兩棟山牆朝外的附屋（畫報可見三面山牆並列）
  for (const [x, z] of [[-21, -1.5], [-21, 6.5]]) {
    k.box('lime', 8, 3.3, 6.6, x, 0.45, z).gable('redTile', 8.8, 7.4, 2.3, x, 3.75, z, { axis: 'x', gableKey: 'lime', tile: 2.5 });
    k.cylX('lime', 0.6, 0.45, x - 4.4, 5.75, z, 12);
    k.box('glassOld', 0.12, 1.2, 1.1, x - 4.06, 2.2, z);
  }
  // 貨物（米袋、木桶）
  for (let i = 0; i < 10; i++) k.box('adobe', 0.9, 0.45, 0.6, -9 + (i % 5) * 1.0, 0.45 + Math.floor(i / 5) * 0.45, -9.2);
  for (let i = 0; i < 4; i++) k.cyl('board', 0.4, 0.4, 0.9, 6 + i * 1.0, 0, -9.4, 10);
  k.place();
}
// ── 第二代：明治木造站房（56 坪）──
function stationMeiji(k, ox, oz) {
  k.place(ox, 0, oz);
  k.box('stone', 22.6, 0.5, 9.2, 0, 0, 0).box('board', 22, 3.6, 8.6, 0, 0.5, 0);
  for (let x = -10.5; x <= 10.6; x += 3) k.box('timber', 0.2, 3.6, 9.0, x, 0.5, 0);
  k.hip('greyTile', 24.4, 11, 3.0, 0, 4.1, 0, { axis: 'x', tile: 2.5 });
  k.box('timber', 24.4, 0.3, 0.6, 0, 7.0, 0);
  // 正面入口山牆（朝 +z 港側）
  k.box('board', 6, 3.6, 3, 0, 0.5, 5.6).gable('greyTile', 7, 4.2, 1.8, 0, 4.1, 5.8, { axis: 'z', gableKey: 'board', tile: 2.5 });
  k.box('glassOld', 3.2, 2.6, 0.1, 0, 0.5, 7.15);
  for (const s of [-1, 1]) for (let x = 3.5; x < 10.5; x += 2.4) k.box('glassOld', 1.4, 1.7, 0.1, s * x, 1.6, 4.35);
  // 鐵道側月臺雨庇
  k.box('plat', 60, 0.8, 6, 6, 0, -8.4);
  k.quad('ironRoof', [-17, 3.9, -4.4], [29, 3.9, -4.4], [29, 3.4, -10.2], [-17, 3.4, -10.2], 3);
  for (let x = -16; x <= 28; x += 4) k.box('timber', 0.2, 2.6, 0.2, x, 0.8, -9.8);
  k.place();
}
// ── 鐵路棧橋（第一、二代：從站旁伸進港內，貨物直接上船）──
function trestle(k, ox, oz, len, w = 6) {
  k.place(ox, 0, oz);
  k.box('plank', w, 0.4, len, 0, 1.6, len / 2);
  for (let z = 2; z < len; z += 4) for (const x of [-w / 2 + 0.4, 0, w / 2 - 0.4]) k.box('pile', 0.35, 3.0, 0.35, x, -1.2, z);
  for (const x of [-0.53, 0.53]) k.box('steelDark', 0.08, 0.15, len, x, 2.0, len / 2);
  for (let z = 0.5; z < len; z += 0.8) k.box('timber', 2.1, 0.1, 0.22, 0, 2.0, z);
  k.place();
}
// ── 第四代（1967）：平頂、白色大理石、整排帶窗、大挑簷、中央入口雨庇、屋頂站名牌 ──
function station1967(k, hooks, skin) {
  const W = 43.4, D = 17.4, H = 9.6;
  k.box('marble', W, H, D, 0, 0, 0);
  // 大挑簷：上緣平板、外緣斜面板（照片：簷口斜面、底面淺色）
  k.box('soffit', W + 6, 0.35, D + 6, 0, H, 0).box('fascia', W + 6.4, 1.4, 0.4, 0, H, D / 2 + 3.1).box('fascia', W + 6.4, 1.4, 0.4, 0, H, -D / 2 - 3.1);
  for (const s of [-1, 1]) k.box('fascia', 0.4, 1.4, D + 6.4, s * (W / 2 + 3.1), H, 0);
  k.quad('fascia', [-W / 2 - 3.2, H + 1.4, D / 2 + 3.3], [W / 2 + 3.2, H + 1.4, D / 2 + 3.3], [W / 2 + 1, H + 2.2, D / 2 + 1], [-W / 2 - 1, H + 2.2, D / 2 + 1]);
  k.box('fascia', W + 2, 0.3, D + 2, 0, H + 1.9, 0);
  // 中央入口雨庇與方柱
  k.box('fascia', 18, 0.9, 4.6, 0, 4.4, D / 2 + 2.3);
  for (const x of [-7.5, -2.5, 2.5, 7.5]) k.box('column', 0.9, 4.4, 0.9, x, 0, D / 2 + 4);
  for (let x = -7; x <= 7; x += 3.5) k.box('dark', 3.0, 3.4, 0.1, x, 0, D / 2 + 0.06);
  // 一樓門窗
  for (const s of [-1, 1]) for (let x = 11; x < 21; x += 3.2) k.box('dark', 2.6, 2.2, 0.1, s * x, 1.0, D / 2 + 0.06);
  // 屋頂站名牌支架、天線
  k.box('steelDark', 0.2, 2.6, 0.2, -5.5, H + 2.2, 0).box('steelDark', 0.2, 2.6, 0.2, 5.5, H + 2.2, 0);
  k.cyl('steelDark', 0.12, 0.05, 9, -15, H + 2.2, -4, 6);
  const tx = marbleBand(skin === 'aniverse' ? '#c9ccca' : '#eeece4', skin === 'aniverse' ? '#4f5f66' : '#5c6c70');
  if (tx) { const m = new T.MeshStandardMaterial({ map: tx, roughness: 0.4, emissive: 0xffd49a, emissiveMap: tx, emissiveIntensity: 0 }); (hooks.glass || []).push(m); k.panel(m, W - 1, H - 4.4, 0, 4.4 + (H - 4.4) / 2, D / 2 + 0.05); }
  return skin === 'aniverse'
    ? { sign: { text: 'ANIVERSE', sub: '基隆 元宇宙體驗館', at: [0, H + 4.6, 0.3], w: 13, h: 2.6, bg: '#1c2a4a', fg: '#e8f0ff' }, clock: [0, 7.8, D / 2 + 0.1] }
    : { sign: { text: '基隆車站', sub: 'Keelung Station', at: [0, H + 4.6, 0.3], w: 13, h: 2.6, bg: '#f4f3ee', fg: '#1f4fa8', logo: true }, clock: [0, 7.8, D / 2 + 0.1] };
}
// ── 舊站雕花雨棚月臺（日治時期鑄鐵雨棚；第四代沿用，今保存）──
function oldCanopy(k) {
  const [u0, u1, v0, v1] = CANOPY, cz = (v0 + v1) / 2, L = u1 - u0, cx = (u0 + u1) / 2, w = v1 - v0;
  for (let x = u0 + 1; x <= u1 - 0.5; x += 4.3) { k.box('iron', 0.22, 3.6, 0.22, x, 0.9, cz); k.beam('iron', [x, 3.6, cz], [x, 4.4, cz - w / 2 + 0.6], 0.1).beam('iron', [x, 3.6, cz], [x, 4.4, cz + w / 2 - 0.6], 0.1); }
  k.gable('ironRoof', L + 1, w + 0.8, 0.9, cx, 4.4, cz, { axis: 'x', tile: 3 });
}
// ── 第五代南站：菱格玻璃量體＋波浪大屋頂＋圓筒電梯塔 ──
function southStation(k, hooks) {
  const P = SOUTH, cx = P.reduce((s, p) => s + p[0], 0) / P.length, cz = P.reduce((s, p) => s + p[1], 0) / P.length;
  const ring = (s, y) => P.map(([x, z]) => [cx + (x - cx) * s, y, cz + (z - cz) * s]);
  // 玻璃量體 10.5 m 高（貼圖面）
  const tx = diamondGlass();
  const glassM = new T.MeshStandardMaterial({ map: tx, roughness: 0.15, metalness: 0.45, emissive: 0xbfd4ff, emissiveMap: tx, emissiveIntensity: 0, side: T.DoubleSide });
  (hooks.glass || []).push(glassM);
  const pos = [], uv = []; let run = 0;
  const lo = ring(0.94, 0), hi = ring(0.94, 10.5);
  for (let i = 0; i < lo.length; i++) {
    const j = (i + 1) % lo.length, a = lo[i], b = lo[j], A = hi[i], B = hi[j], L = Math.hypot(b[0] - a[0], b[2] - a[2]);
    pos.push(...a, ...b, ...B, ...a, ...B, ...A); uv.push(run / 12, 0, (run + L) / 12, 0, (run + L) / 12, 1, run / 12, 0, (run + L) / 12, 1, run / 12, 1); run += L;
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  k.object(new T.Mesh(g, glassM));
  // 二樓樓板與屋頂下的桁架
  const slab = ring(0.94, 10.5); k.tris('conc', fan(slab), 4);
  // 波浪屋頂：外框放大 1.18，高度沿長軸起伏 15–18 m
  const roofY = (x) => 15.6 + 1.6 * Math.sin((x - cx) / 28 * Math.PI);
  const R = ring(1.18, 0).map(([x, , z]) => [x, roofY(x), z]), Rc = [cx, roofY(cx) + 0.8, cz];
  const tri = []; for (let i = 0; i < R.length; i++) tri.push(Rc, R[i], R[(i + 1) % R.length]);
  k.tris('roofMetal', tri, 6);
  for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length]; k.quad('steel', a, b, [b[0], b[1] - 0.9, b[2]], [a[0], a[1] - 0.9, a[2]]); }
  // 斜撐（V 形鋼柱）
  for (let i = 0; i < slab.length; i += 1) { const s = slab[i], r = R[i]; k.beam('steel', s, r, 0.35).beam('steel', s, [(r[0] + R[(i + 1) % R.length][0]) / 2, r[1], (r[2] + R[(i + 1) % R.length][2]) / 2], 0.3); }
  // 圓筒玻璃電梯塔（照片左側）
  const [ex, ez] = P[1];
  k.cyl('glassBlue', 3.4, 3.4, 21, ex + 2, 0, ez + 3, 24).cyl('panel', 3.6, 3.6, 3.2, ex + 2, 21, ez + 3, 24);
  // 站前人工平台（往孝四路）
  k.box('conc', 30, 0.6, 12, cx + 20, 6.2, cz + 26);
  for (const x of [-10, 0, 10]) k.box('column', 0.8, 6.2, 0.8, cx + 20 + x, 0, cz + 30);
  return { sign: { text: '基隆車站', sub: 'Keelung Station · South', at: [cx + 6, 12.6, P[8][1] + 1.2], w: 12, h: 2.4, bg: null, fg: '#3a6fe0', ry: 0 } };
}
function fan(P) { const c = P.reduce((s, p) => [s[0] + p[0] / P.length, s[1] + p[1] / P.length, s[2] + p[2] / P.length], [0, 0, 0]), out = []; for (let i = 0; i < P.length; i++) out.push(c, P[i], P[(i + 1) % P.length]); return out; }
function prismFoot(k, key, P, y0, h, roofKey = key) {
  for (let i = 0; i < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length]; k.quad(key, [ax, y0, az], [bx, y0, bz], [bx, y0 + h, bz], [ax, y0 + h, az], 3); }
  k.tris(roofKey, fan(P.map(([x, z]) => [x, y0 + h, z])), 4);
}
// ── 北站（地面一層出入口，主要設施在地下）、城際轉運站（2024）──
function northStation(k) {
  prismFoot(k, 'glassBlue', NORTH.map(([x, z]) => [x, z]), 0, 4.6, 'roofMetal');
  k.box('roofMetal', 30, 0.5, 20, 205, 5.2, -48).box('steel', 0.4, 5.2, 0.4, 192, 0, -40).box('steel', 0.4, 5.2, 0.4, 218, 0, -40);
}
function terminal(k) {
  prismFoot(k, 'panel', TERMINAL, 0, 13.2, 'conc');
  // 立面橫向玻璃帶
  for (let i = 0; i < TERMINAL.length; i++) { const [ax, az] = TERMINAL[i], [bx, bz] = TERMINAL[(i + 1) % TERMINAL.length], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < 8) continue; const nx = dz / L * 0.08, nz = -dx / L * 0.08; for (const y of [3.4, 7.4, 11]) k.quad('glassBlue', [ax + nx, y, az + nz], [bx + nx, y, bz + nz], [bx + nx, y + 1.6, bz + nz], [ax + nx, y + 1.6, az + nz], 3); }
}

/**
 * 依年代蓋出站房群（站房本地座標）。era.station：qing／meiji／1908／1967／2015；era.skin：第四代外觀（aniverse）。
 * glb：第三代 GLB 場景（three.js Object3D，可省略時用簡化外形）
 */
export function buildStation(era, hooks = {}, glb = null) {
  const st = era.station || '2015', skin = st === '2015' ? 'aniverse' : era.skin || '1967';
  const k = blockKit(MATS(skin), hooks), signs = [];
  const [fx, fz] = FIRST_LOCAL;
  if (st === 'qing') { stationQing(k, fx, fz); trestle(k, fx + 6, fz + 10, 70); }
  if (st === 'meiji') { stationMeiji(k, fx, fz); trestle(k, fx + 8, fz + 10, 130); }
  if (st === '1908' || st === '1967') oldCanopy(k);
  if (st === '1967' || st === '2015') signs.push(station1967(k, hooks, st === '2015' ? 'aniverse' : skin));
  if (st === '2015') { oldCanopy(k); signs.push(southStation(k, hooks)); northStation(k); terminal(k); }
  const g = k.finish('基隆站房-' + st);
  if (st === '1908') g.add(glb ? dress1908(glb, hooks) : new T.Group());
  if (typeof document === 'undefined') return g;
  for (const info of signs) {
    if (info.sign) {
      const s = info.sign, tx = signTex(s.text, { bg: s.bg, fg: s.fg, sub: s.sub, logo: s.logo, h: 220 });
      const m = new T.Mesh(new T.PlaneGeometry(s.w, s.h), signMat(tx, hooks)); m.position.set(...s.at); if (s.ry) m.rotation.y = s.ry; g.add(m);
      if (s.bg) { const back = m.clone(); back.rotation.y = Math.PI; back.position.z -= 0.05; g.add(back); }
    }
    if (info.clock) { const c = new T.Mesh(new T.CircleGeometry(0.9, 32), new T.MeshStandardMaterial({ color: 0xf6f4ee, roughness: 0.4 })); c.position.set(...info.clock); g.add(c); const r = new T.Mesh(new T.RingGeometry(0.88, 1.0, 32), new T.MeshStandardMaterial({ color: 0x3b3f41 })); r.position.copy(c.position); r.position.z += 0.01; g.add(r); }
  }
  return g;
}

// 第三代 GLB：長軸沿 x，原點在一樓中心。Blender 規格的正面在 +y，匯出 glTF 後朝 -z（月臺側雨庇朝 +z），
// 所以轉半圈：正面（中央門廊、兩側前廊）朝站前廣場 +z，整排雨庇朝月臺
export function dress1908(src, hooks = {}) {
  const s = src.clone(true); s.rotation.y += Math.PI;
  s.traverse(o => {
    if (!o.isMesh) return; o.castShadow = o.receiveShadow = true;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    const out = list.map(m => { const c = m.clone(); if (/glass/.test(c.name)) { c.emissive = new T.Color(0xffc887); c.emissiveIntensity = 0; (hooks.glass || []).push(c); } if (/brick|roof|wall|base/.test(c.name)) (hooks.wet || []).push({ m: c, rough: c.roughness, color: c.color.clone() }); return c; });
    o.material = Array.isArray(o.material) ? out : out[0];
  });
  return s;
}

// 共用登記表（src/sites/index.js）的介面：現代街景用最新年代（第五代，全積木，不需要 GLB）
export const buildSite = (era, hooks) => buildStation(era, hooks);
export const STATION_YAW = YAW;
