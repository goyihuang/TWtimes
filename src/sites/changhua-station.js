// 彰化站房：全站共用的同一組積木模型（3D 年代場景 ?place=changhua、現代街景、圖鑑對照都從這裡取）。
// 四代站房依館藏舊照比例手工拼成（不用 AI 生成模型）；改外觀只改這個檔，所有用到彰化站的地方一起更新。
// 本地座標：x 沿站房長軸（面向正面往右為 +x）、z 朝站前廣場、y 向上；原點為 OSM 彰化車站外框中心。
//   1905 第一代：明治 38 年縱貫線通車的木造平房站，四坡瓦頂與整排雨庇（〈建於明治37年彰化站第一代站房〉照片）
//   1918 第二代：木造腰折大屋頂三棟並列，中央山牆三個橢圓窗、唐破風玄關（日治明信片〈彰化停車場〉）
//   1959 第三代：鋼筋混凝土，中央塔樓格子窗、兩層側翼、前方連續弧形雨庇（民國 48 年照片）
//   2019／2026 外觀：同一棟第三代站房，2019 為米褐面磚與棕色壁柱，2021 年後換深灰框與菱格玻璃立面
import * as T from 'three';
import { blockKit, drawTexture } from './block-kit.js';

export * from './changhua-station-geo.js';

// ── 貼圖 ──
const texCache = new Map();
const once = (key, f) => { if (!texCache.has(key)) texCache.set(key, f()); return texCache.get(key); };
function signTex(text, { w = 1024, h = 160, bg = '#e9e4d6', fg = '#1f3f7a', font = '900 120px "Noto Serif TC","Songti TC",serif', sub, subFont = '700 52px sans-serif', halo } = {}) {
  return once('sign' + text + bg + fg + font + (sub || '') + (halo || ''), () => drawTexture(w, h, (g, W, H) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, W, H); } else g.clearRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const put = (t, f, y, mw, lw) => { g.font = f; if (halo) { g.strokeStyle = halo; g.lineWidth = lw; g.strokeText(t, W / 2, y, mw); } g.fillStyle = fg; g.fillText(t, W / 2, y, mw); };
    put(text, font, sub ? H * 0.38 : H * 0.54, W * 0.96, 22);
    if (sub) put(sub, subFont, H * 0.8, W * 0.9, 12);
  }));
}
// 1918 中央山牆：真壁（木骨外露）與三個橢圓窗
const halfTimber = () => once('ht', () => drawTexture(512, 256, (g, W, H) => {
  g.fillStyle = '#e6dcc4'; g.fillRect(0, 0, W, H); g.strokeStyle = '#4a382b'; g.lineWidth = 9;
  g.strokeRect(5, 5, W - 10, H - 10);
  for (const x of [W * 0.25, W * 0.5, W * 0.75]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  g.beginPath(); g.moveTo(0, H * 0.62); g.lineTo(W, H * 0.62); g.stroke();
  g.lineWidth = 6; for (let i = 0; i < 4; i++) { const x0 = i * W / 4; g.beginPath(); g.moveTo(x0, H * 0.62); g.lineTo(x0 + W / 8, H); g.lineTo(x0 + W / 4, H * 0.62); g.stroke(); }
  for (const x of [W * 0.25, W * 0.5, W * 0.75]) {
    g.fillStyle = '#4a382b'; g.beginPath(); g.ellipse(x, H * 0.32, 46, 30, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2e3a3c'; g.beginPath(); g.ellipse(x, H * 0.32, 38, 23, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#cfc5ae'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 38, H * 0.32); g.lineTo(x + 38, H * 0.32); g.moveTo(x, H * 0.32 - 23); g.lineTo(x, H * 0.32 + 23); g.stroke(); g.strokeStyle = '#4a382b'; g.lineWidth = 9;
  }
}));
// 小窗格（木框）帶
const windowBand = (frame, glass, n = 8) => once('wb' + frame + glass + n, () => drawTexture(512, 64, (g, W, H) => {
  g.fillStyle = frame; g.fillRect(0, 0, W, H);
  for (let i = 0; i < n; i++) { const x = 6 + i * (W - 12) / n; g.fillStyle = glass; g.fillRect(x + 4, 8, (W - 12) / n - 8, H - 16); g.fillStyle = frame; g.fillRect(x + (W - 12) / n / 2 - 2, 8, 4, H - 16); g.fillRect(x + 4, H / 2 - 2, (W - 12) / n - 8, 4); }
}));
// 1959 塔樓：混凝土格子窗（每格一扇小窗）
const towerGrid = (frame, glass) => once('tg' + frame + glass, () => drawTexture(256, 384, (g, W, H) => {
  g.fillStyle = frame; g.fillRect(0, 0, W, H);
  const cols = 8, rows = 14;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { g.fillStyle = (i * 7 + j * 3) % 11 === 0 ? '#53646a' : glass; g.fillRect(4 + i * (W - 8) / cols + 3, 4 + j * (H - 8) / rows + 3, (W - 8) / cols - 6, (H - 8) / rows - 6); }
}));
// 側翼二樓橫向帶窗
const ribbonWin = (frame, glass, mullion) => once('rw' + frame + glass + mullion, () => drawTexture(512, 128, (g, W, H) => {
  g.fillStyle = frame; g.fillRect(0, 0, W, H); g.fillStyle = glass; g.fillRect(0, 14, W, H - 28);
  g.fillStyle = mullion; for (let x = 0; x < W; x += W / 8) g.fillRect(x, 14, 5, H - 28); g.fillRect(0, H * 0.45, W, 4);
}));
// 2021 改造：塔樓菱格玻璃屏
const diamondScreen = () => once('ds', () => drawTexture(512, 512, (g, W, H) => {
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#8fa6b0'); gr.addColorStop(1, '#5f7680'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(240,244,240,.85)'; g.lineWidth = 6;
  for (let k = -4; k <= 8; k++) { g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64 + 256, H); g.stroke(); g.beginPath(); g.moveTo(k * 64 + 256, 0); g.lineTo(k * 64, H); g.stroke(); }
  g.strokeStyle = 'rgba(30,40,44,.55)'; g.lineWidth = 3; for (let x = 0; x < W; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
}));
// 2021 改造：側翼玻璃磚窗
const glassBlock = () => once('gb', () => drawTexture(256, 256, (g, W, H) => {
  g.fillStyle = '#bfc3bf'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 3 ? '#e9ece8' : '#dfe4e2'; g.fillRect(i * 32 + 2, j * 32 + 2, 28, 28); }
}));

function mats(era, hooks) {
  const roofTex = typeof document !== 'undefined' ? new T.TextureLoader().load('textures/roof_09.jpg', t => { t.colorSpace = T.SRGBColorSpace; }) : null;
  if (roofTex) { roofTex.wrapS = roofTex.wrapT = T.RepeatWrapping; }
  const skin = era.skin || era.station;
  return {
    // 1905／1918 木造
    plaster: { color: 0xe3dac5, roughness: 0.9, wet: true },
    timber: { color: 0x4d3b2e, roughness: 0.75, wet: true },
    wainscot: { color: 0x6b5847, roughness: 0.8 },
    shingle: { color: era.station === '1905' ? 0x58585a : 0x7b776e, map: roofTex, roughness: 0.85, wet: true },
    tin: { color: 0x8a8d87, roughness: 0.45, metalness: 0.4, wet: true },
    crest: { color: 0x3d3b38, roughness: 0.7 },
    glassOld: { color: 0x2d3a3c, roughness: 0.25, metalness: 0.2, glass: 0xffc47c },
    stone: { color: 0xb9b2a2, roughness: 0.9, wet: true },
    white: { color: 0xf1efe8, roughness: 0.6 },
    red: { color: 0xb3261e, roughness: 0.5 },
    // 1959 以後混凝土
    conc: { color: skin === '2019' ? 0xd7c4a0 : skin === '2026' ? 0x5d6366 : 0xe4dfd1, roughness: 0.88, wet: true },
    concLight: { color: skin === '2026' ? 0xe9e7e1 : skin === '2019' ? 0xcbb894 : 0xd9d3c3, roughness: 0.85, wet: true },
    pilaster: { color: skin === '2019' ? 0x8b6a4c : skin === '2026' ? 0x3f4446 : 0xd2ccbc, roughness: 0.8 },
    shell: { color: skin === '2026' ? 0xf3f1ec : skin === '2019' ? 0xe0d3b6 : 0xe9e4d6, roughness: 0.7, wet: true },
    column: { color: skin === '2026' ? 0xd4d0c8 : skin === '2019' ? 0xc9b48e : 0xdcd6c6, roughness: 0.8 },
    dark: { color: 0x2b3236, roughness: 0.4, metalness: 0.2, glass: 0xffd29a },
    rail: { color: 0x9a9e9c, roughness: 0.4, metalness: 0.7 },
  };
}

function signMat(tex, hooks, glow = true) {
  const m = new T.MeshStandardMaterial({ map: tex, transparent: !!tex && tex.__alpha, roughness: 0.55, emissiveMap: glow ? tex : null, emissive: glow ? 0xffffff : 0x000000, emissiveIntensity: 0 });
  if (glow) { m.userData.sign = true; (hooks.glass || []).push(m); }
  return m;
}

// ── 第一代（1905）──
function station1905(k) {
  k.box('wainscot', 38, 1.1, 11, 0, 0, -1)
    .box('plaster', 38, 3.1, 11, 0, 1.1, -1)
    .hip('shingle', 41.5, 14.2, 3.4, 0, 4.2, -1, { tile: 3 });
  for (let x = -17; x <= 17; x += 3.4) { k.box('timber', 0.24, 4.2, 0.3, x - 1.7, 0, 4.6); if (Math.abs(x) > 3) k.box('glassOld', 1.6, 1.7, 0.1, x, 1.6, 4.56); }
  // 整排雨庇（細柱、鐵皮）
  k.quad('tin', [-19, 3.65, 4.6], [19, 3.65, 4.6], [19, 3.05, 9.2], [-19, 3.05, 9.2]);
  for (let x = -18.5; x <= 18.6; x += 3.7) k.box('timber', 0.18, 3.05, 0.18, x, 0, 9.0);
  // 中央入口小山牆
  k.gable('tin', 7, 5.2, 1.4, 0, 3.6, 7.2, { axis: 'z', gableKey: 'plaster' });
  for (const x of [-3.3, 3.3]) k.box('timber', 0.24, 3.6, 0.24, x, 0, 9.7);
  k.box('timber', 6.8, 0.3, 0.3, 0, 3.4, 9.7);
  k.box('glassOld', 4.4, 2.6, 0.1, 0, 0, 4.56);
  return { sign: { text: '彰化驛', at: [0, 4.35, 9.86], w: 2.6, h: 0.75, bg: '#efe6cf', fg: '#3a2a1c' } };
}

// ── 第二代（1918 起）──
function station1918(k, hooks) {
  // 兩側大屋（腰折頂）
  for (const s of [-1, 1]) {
    const cx = s * 14.75;
    k.box('wainscot', 14.5, 1.0, 15, cx, 0, -1.2).box('plaster', 14.5, 6.2, 15, cx, 1.0, -1.2);
    for (let x = -6; x <= 6; x += 3) k.box('timber', 0.22, 7.2, 0.26, cx + x, 0, 6.32);
    k.box('timber', 14.6, 0.3, 0.3, cx, 4.8, 6.35).box('timber', 14.6, 0.3, 0.3, cx, 6.9, 6.35);
    k.mansard('shingle', 16.6, 17.2, 5.6, 1.0, 3.9, cx, 7.2, -1.2, { axis: 'x', ridge: 6.2, tile: 3 });
    for (let x = -3.1; x <= 3.1; x += 0.62) k.box('crest', 0.36, 0.32, 0.5, cx + x, 13.8, -1.2);
  }
  // 中央棟：山牆較高、前凸
  k.box('wainscot', 15, 1.0, 17.4, 0, 0, -0.4).box('plaster', 15, 8.6, 17.4, 0, 1.0, -0.4);
  k.mansard('shingle', 16.2, 19.4, 4.6, 1.3, 3.0, 0, 9.6, -0.4, { axis: 'x', ridge: 6.8, tile: 3 });
  for (let x = -3.4; x <= 3.4; x += 0.62) k.box('crest', 0.36, 0.32, 0.5, x, 15.5, -0.4);
  for (const x of [-3.8, 3.8]) k.cyl('crest', 0.06, 0.04, 1.3, x, 15.8, -0.4, 6);
  const ht = halfTimber();
  if (ht) k.panel(new T.MeshStandardMaterial({ map: ht, roughness: 0.85 }), 14.6, 5.0, 0, 7.05, 8.42);
  // 兩側上層一排小窗
  const wb = windowBand('#4d3b2e', '#33413f', 8);
  if (wb) for (const s of [-1, 1]) { const m = new T.MeshStandardMaterial({ map: wb, roughness: 0.4, emissive: 0xffc47c, emissiveMap: wb, emissiveIntensity: 0 }); (hooks.glass || []).push(m); k.panel(m, 12.8, 1.45, s * 14.75, 5.85, 6.36); }
  // 一樓門窗
  for (const s of [-1, 1]) for (let x = 2; x < 13; x += 3) k.box('glassOld', 1.9, 2.4, 0.1, s * (7.5 + x), 1.2, 6.33);
  // 整排雨庇與兩側延伸
  k.quad('tin', [-35, 4.35, 6.4], [35, 4.35, 6.4], [35, 3.75, 11.2], [-35, 3.75, 11.2]);
  for (let x = -34.5; x <= 34.6; x += 4.6) if (Math.abs(x) > 4.8) k.box('timber', 0.22, 3.75, 0.22, x, 0, 11.0);
  for (const s of [-1, 1]) {
    k.box('plaster', 12.4, 3.9, 9, s * 28.3, 0, 0.6).gable('shingle', 13.4, 10.4, 2.2, s * 28.3, 3.9, 0.6, { axis: 'x', gableKey: 'plaster', tile: 3 });
    for (let x = 23; x < 34; x += 2.8) k.box('glassOld', 1.6, 2.0, 0.1, s * x, 1.0, 5.15);
  }
  // 唐破風玄關
  const pts = [];
  for (let i = 0; i <= 24; i++) { const x = -5 + i * 10 / 24, q = x / 5; pts.push([x, 5.0 + 1.55 * Math.exp(-q * q * 4.5) - 0.25 * q * q]); }
  for (let i = 24; i >= 0; i--) { const [x, y] = pts[i]; pts.push([x, y - 0.38]); }
  k.prism('shingle', pts.slice(0, 25).concat(pts.slice(25)), 4.6, 10.2);
  k.prism('timber', pts.slice(0, 25).map(([x, y]) => [x * 0.97, y - 0.3]).concat(pts.slice(0, 25).reverse().map(([x, y]) => [x * 0.97, y - 0.62])), 0.3, 12.55);
  for (const x of [-4.2, 4.2]) for (const z of [8.4, 12.3]) k.box('timber', 0.36, 4.9, 0.36, x, 0, z);
  k.box('timber', 8.8, 0.32, 0.32, 0, 4.6, 12.3);
  for (const x of [-3.4, 3.4]) { for (let j = 0; j < 6; j++) k.box('timber', 0.06, 1.2, 0.06, x - 0.5 + j * 0.2, 0, 12.25); k.box('timber', 1.2, 0.08, 0.08, x, 1.15, 12.25); }
  k.box('glassOld', 5.4, 3.6, 0.1, 0, 0, 8.44);
  // 右側派出所亭與郵筒（明信片可見）
  k.cyl('white', 1.25, 1.25, 2.8, 31.5, 0, 14.6, 6).cyl('white', 1.6, 0.05, 1.1, 31.5, 2.8, 14.6, 6).box('glassOld', 1.4, 1.0, 0.1, 31.5, 1.4, 15.85);
  k.cyl('red', 0.28, 0.28, 1.35, 26.6, 0, 13.6, 12).cyl('crest', 0.34, 0.34, 0.12, 26.6, 1.35, 13.6, 12);
  return { sign: null };
}

// ── 第三代（1959）與 2019／2026 外觀 ──
function station1959(k, era, hooks) {
  const skin = era.skin || '1959';
  // 側翼兩層
  k.box('conc', 74, 9.6, 20, 0, 0, -3.2);
  k.box('concLight', 74.6, 0.7, 20.6, 0, 9.6, -3.2);
  // 塔樓
  k.box('conc', 16, 16.8, 18.6, 0, 0, -2.0);
  k.box('concLight', 16.8, 0.9, 19.2, 0, 16.8, -2.0);
  // 塔樓前框：1959／2019 為格子窗，2026 為深色框＋菱格玻璃屏
  const front = 7.32;
  k.box('concLight', 0.9, 13.0, 0.9, -7.6, 4.2, front).box('concLight', 0.9, 13.0, 0.9, 7.6, 4.2, front).box('concLight', 16.1, 0.9, 0.9, 0, 16.4, front);
  if (skin === '2026') {
    const ds = diamondScreen();
    if (ds) { const m = new T.MeshStandardMaterial({ map: ds, roughness: 0.25, metalness: 0.35, emissive: 0xfff0d8, emissiveMap: ds, emissiveIntensity: 0 }); (hooks.glass || []).push(m); k.panel(m, 14.3, 11.8, 0, 10.35, front + 0.48); }
  } else {
    const tg = towerGrid(skin === '2019' ? '#d9c9a8' : '#e6e1d3', skin === '2019' ? '#7e8f90' : '#6f8186');
    if (tg) { const m = new T.MeshStandardMaterial({ map: tg, roughness: 0.4, emissive: 0xffd49a, emissiveMap: tg, emissiveIntensity: 0 }); (hooks.glass || []).push(m); k.panel(m, 14.3, 11.8, 0, 10.35, front + 0.46); }
  }
  // 側翼二樓帶窗與壁柱
  const rw = skin === '2026' ? glassBlock() : ribbonWin(skin === '2019' ? '#d7c4a0' : '#e4dfd1', skin === '2019' ? '#6f8389' : '#5f7479', skin === '2019' ? '#d0cfc6' : '#c9c4b5');
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x0 = s * (8.6 + i * 7.1), cx = x0 + s * 3.55;
      if (rw) { const m = new T.MeshStandardMaterial({ map: rw, roughness: skin === '2026' ? 0.5 : 0.3, emissive: 0xffd49a, emissiveMap: rw, emissiveIntensity: 0 }); (hooks.glass || []).push(m); k.panel(m, 6.1, skin === '2026' ? 3.6 : 3.0, cx, 7.0, 6.83); }
      k.box('pilaster', 0.8, 9.6, 0.5, x0 + s * 7.1, 0, 6.85);
      if (skin === '2026') { k.box('pilaster', 6.9, 0.45, 0.4, cx, 5.0, 6.9).box('pilaster', 6.9, 0.45, 0.4, cx, 9.0, 6.9); }
    }
  }
  // 一樓門窗（雨庇後方）
  for (let x = -35; x <= 35; x += 3.2) if (Math.abs(x) > 3.5) k.box('dark', 2.6, 3.0, 0.1, x, 0.4, 6.82);
  k.box('dark', 6.5, 3.4, 0.1, 0, 0, 7.36);
  // 前方連續弧形雨庇：每跨一片淺拱殼，下緣圓弧（照片可見每跨一道「⌒」）
  const bays = 14, span = 74 / bays;
  for (let i = 0; i < bays; i++) {
    const x0 = -37 + i * span, pts = [];
    for (let j = 0; j <= 12; j++) { const t = j / 12, x = x0 + t * span; pts.push([x, 4.35 + 0.95 * Math.sin(t * Math.PI)]); }
    for (let j = 12; j >= 0; j--) { const t = j / 12, x = x0 + t * span; pts.push([x, 5.55 + 0.25 * Math.sin(t * Math.PI)]); }
    k.prism('shell', pts, 5.6, 9.6);
    k.box('column', 0.62, 4.35, 0.62, x0, 0, 12.0);
  }
  k.box('column', 0.62, 4.35, 0.62, 37, 0, 12.0);
  k.box('shell', 74.2, 0.25, 5.6, 0, 5.55, 9.6);
  // 屋頂：女兒牆欄杆（2026 照片可見）、水塔、2019 招牌
  if (skin === '2026') { for (const s of [-1, 1]) { for (let x = 9; x < 37; x += 1.6) k.box('rail', 0.06, 1.1, 0.06, s * x, 10.3, 6.6); k.box('rail', 28.4, 0.08, 0.08, s * 22.9, 11.35, 6.6); } }
  else { k.box('concLight', 3.2, 2.0, 2.4, -24, 10.3, -8).box('concLight', 3.2, 2.0, 2.4, 22, 10.3, -9); }
  const out = {};
  if (skin === '1959') {
    // 民國 48 年照片：塔頂一字排開「站車化彰」（由右向左讀），旗桿
    out.chars = { text: '彰化車站', rtl: true, y: 18.6, size: 1.9, gap: 3.4, fg: '#1d1d1d' };
    k.cyl('rail', 0.07, 0.05, 6, 0, 17.7, -1.0, 6);
  } else if (skin === '2019') {
    out.sign = { text: '彰化車站', sub: 'CHANGHUA STATION', at: [0, 15.2, front + 0.52], w: 14.2, h: 2.6, bg: '#dccfb1', fg: '#2c4fa0' };
    out.logos = [[-12.5, 7.0], [12.5, 7.0]];
  } else {
    out.sign = { text: '彰化車站', sub: 'Changhua Station', at: [0.4, 12.6, front + 0.56], w: 13.2, h: 3.4, bg: null, fg: '#1f5fd6', halo: 'rgba(240,244,250,.92)' };   // 藍字嵌在菱格玻璃後：加淺色描邊才讀得到
  }
  return out;
}

/** 依年代蓋出站房（站房本地座標）；hooks.glass／hooks.wet 收集夜燈與雨濕材質 */
export function buildStation(era, hooks = {}) {
  const k = blockKit(mats(era, hooks), hooks);
  const st = era.station || '1959';
  const info = st === '1905' ? station1905(k) : st === '1918' ? station1918(k, hooks) : station1959(k, era, hooks);
  const g = k.finish('彰化站房-' + (era.skin || st));
  if (typeof document === 'undefined') return g;
  if (info.sign) {
    const s = info.sign, tx = signTex(s.text, { bg: s.bg, fg: s.fg, sub: s.sub, halo: s.halo, h: s.sub ? 220 : 160 });
    const m = new T.Mesh(new T.PlaneGeometry(s.w, s.h), signMat(tx, hooks)); if (!s.bg) { m.material.transparent = true; }
    m.position.set(...s.at); g.add(m);
  }
  if (info.chars) {
    const c = info.chars, list = [...c.text]; if (c.rtl) list.reverse();
    list.forEach((ch, i) => { const m = new T.Mesh(new T.PlaneGeometry(c.size, c.size), signMat(signTex(ch, { w: 256, h: 256, bg: null, fg: c.fg, font: '900 210px "Noto Serif TC",serif' }), hooks, false)); m.material.transparent = true; m.position.set((i - (list.length - 1) / 2) * c.gap, c.y, 6.5); g.add(m); });
  }
  for (const [x, y] of info.logos || []) {
    const m = new T.Mesh(new T.CircleGeometry(0.75, 24), new T.MeshStandardMaterial({ color: 0xc8202a, roughness: 0.5 })); m.position.set(x, y, 7.12); g.add(m);
  }
  return g;
}

// 共用登記表（src/sites/index.js）的介面：程序化模型不需要 GLB，src 參數忽略
export const dressStation = (_src, era, hooks) => buildStation(era, hooks);
export const buildSite = buildStation;
