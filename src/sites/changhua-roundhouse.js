// 彰化扇形車庫（1922 年 10 月啟用，十二股）與轉車臺：全站共用的積木模型。
// 世界座標沿用 public/changhua-map.js（x 東、z 南）。庫門位置取 OSM 每一股軌道末端，深度依 OSM 車庫外框（約 27 m）。
// 外觀依照片：每股一個大開口、上方一排高窗、粗柱分隔，屋頂每股一支圓筒排煙口（現存，2025 年微改造後仍在使用）。
import * as T from 'three';
import { blockKit, drawTexture } from './block-kit.js';
import { ROUNDHOUSE_PIVOT } from './changhua-station-geo.js';
import { steamLoco, dieselLoco } from './rolling-stock.js';

// 十二股庫門（OSM 軌道末端，由西往東）
export const BAY_MOUTHS = [[143.95, -264.59], [146.77, -268.27], [150.48, -272], [153.83, -274.66], [157.81, -277.13], [161.15, -278.45], [165.3, -279.14], [169.61, -279.85], [174, -279.36], [178.26, -278.85], [181.54, -277.4], [185.23, -275.4]];
export const DEPTH = 27;           // 庫深（庫門到後牆）
export const TURNTABLE_R = 9.8;    // 轉車臺半徑（OSM）
export const LOOKOUT = [182.06, -261.47];

const [cx, cz] = ROUNDHOUSE_PIVOT;
export const bayAngle = i => { const [x, z] = BAY_MOUTHS[i]; return Math.atan2(x - cx, cz - z); };   // 從轉車臺看，0 = 正北，向東為正
export const bayRadius = i => Math.hypot(BAY_MOUTHS[i][0] - cx, BAY_MOUTHS[i][1] - cz);
export const radial = (a, r) => [cx + Math.sin(a) * r, cz - Math.cos(a) * r];

const clerestory = () => drawTexture(256, 64, (g, W, H) => {
  g.fillStyle = '#d8d2bf'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 6; i++) { g.fillStyle = '#5d7179'; g.fillRect(6 + i * 41.5, 8, 35, H - 16); g.fillStyle = '#d8d2bf'; g.fillRect(6 + i * 41.5 + 16, 8, 3, H - 16); g.fillRect(6 + i * 41.5, H / 2 - 1, 35, 3); }
});

/**
 * 依年代蓋扇形車庫：era.roundhouse = false（尚未興建）／'1922'／'modern'
 * 回傳 { group, movers }；movers 為每格更新函式（轉車臺緩慢轉動）
 */
export function buildRoundhouse(era, hooks = {}) {
  const group = new T.Group(); group.name = '彰化扇形車庫'; const movers = [];
  if (!era.roundhouse) return { group, movers };
  const modern = era.roundhouse === 'modern';
  const k = blockKit({
    conc: { color: modern ? 0xddd3b6 : 0xcdc4ac, roughness: 0.9, wet: true },
    pillar: { color: modern ? 0xb9b3a3 : 0xc1b9a2, roughness: 0.9, wet: true },
    roof: { color: modern ? 0x8d8a80 : 0x77736a, roughness: 0.95, wet: true },
    inside: { color: 0x24221f, roughness: 1, side: T.DoubleSide },
    vent: { color: modern ? 0xe2dccb : 0xc8bfa8, roughness: 0.85 },
    ventcap: { color: 0x6a6a64, roughness: 0.7 },
    pit: { color: 0x6c675c, roughness: 1, wet: true },
    ring: { color: 0x9b968a, roughness: 0.9 },
    deck: { color: 0x34393a, roughness: 0.6, metalness: 0.4 },
    rail: { color: 0x7c766e, roughness: 0.35, metalness: 0.8 },
    sign: { color: 0xc9201e, roughness: 0.6 },
    railing: { color: 0x3f4a4a, roughness: 0.5, metalness: 0.6 },
    deckwood: { color: 0x8a6a4c, roughness: 0.9 },
  }, hooks);
  const n = BAY_MOUTHS.length, A = [...Array(n).keys()].map(bayAngle);
  const edge = i => i <= 0 ? A[0] - (A[1] - A[0]) / 2 : i >= n ? A[n - 1] + (A[n - 1] - A[n - 2]) / 2 : (A[i - 1] + A[i]) / 2;
  const R = 29.4, back = R + DEPTH, H = 7.6;
  const at = (a, r, y) => { const [x, z] = radial(a, r); return [x, y, z]; };
  for (let i = 0; i < n; i++) {
    const a0 = edge(i), a1 = edge(i + 1), am = A[i];
    // 屋頂（前高後低）與屋簷、後牆、地坪
    k.quad('roof', at(a0, R - 0.6, H + 0.4), at(a1, R - 0.6, H + 0.4), at(a1, back + 0.4, H - 0.9), at(a0, back + 0.4, H - 0.9), 3);
    k.quad('conc', at(a0, R - 0.6, H - 0.6), at(a1, R - 0.6, H - 0.6), at(a1, R - 0.6, H + 0.4), at(a0, R - 0.6, H + 0.4));
    k.quad('conc', at(a0, back, 0), at(a1, back, 0), at(a1, back, H - 0.9), at(a0, back, H - 0.9));
    k.quad('inside', at(a0, R, 0.03), at(a1, R, 0.03), at(a1, back, 0.03), at(a0, back, 0.03));
    k.quad('inside', at(a0, R + 0.4, H - 1.6), at(a1, R + 0.4, H - 1.6), at(a1, back, H - 1.6), at(a0, back, H - 1.6));   // 庫內天花（暗）
    k.quad('inside', at(a0, back - 0.15, 0), at(a1, back - 0.15, 0), at(a1, back - 0.15, H - 1.6), at(a0, back - 0.15, H - 1.6));   // 後牆內面（暗）
    // 庫門上方橫梁
    k.quad('conc', at(a0, R - 0.3, 5.3), at(a1, R - 0.3, 5.3), at(a1, R - 0.3, 5.75), at(a0, R - 0.3, 5.75));
    // 柱（每股左緣一支，最後一股兩支）與庫內隔柱
    for (const a of i === n - 1 ? [a0, a1] : [a0]) {
      const [x, z] = radial(a, R - 0.2); k.box('pillar', 0.75, H - 0.6, 0.85, x, 0, z, -a);
      for (const r of [R + 9, R + 18]) { const [px, pz] = radial(a, r); k.box('pillar', 0.42, H - 1.6, 0.42, px, 0, pz, -a); }
    }
    if (i === 0 || i === n - 1) { const e = i === 0 ? a0 : a1; k.quad('conc', at(e, R - 0.2, 0), at(e, back, 0), at(e, back, H - 0.9), at(e, R - 0.6, H + 0.4)); }
    // 屋頂排煙口
    const [vx, vz] = radial(am, R + 8.5), roofY = H + 0.4 - 1.3 * (8.5 + 0.6) / (DEPTH + 1);
    k.cyl('vent', 0.82, 0.78, 2.6, vx, roofY - 0.2, vz, 14).cyl('ventcap', 1.0, 1.0, 0.28, vx, roofY + 2.4, vz, 14).cyl('vent', 0.7, 0.5, 0.5, vx, roofY + 2.68, vz, 14);
    // 庫內軌道
    for (const s of [-0.534, 0.534]) { const o = [Math.cos(am) * s, Math.sin(am) * s]; const p = radial(am, R - 0.5), q = radial(am, back - 0.5); k.beam('rail', [p[0] + o[0], 0.15, p[1] + o[1]], [q[0] + o[0], 0.15, q[1] + o[1]], 0.08, 0.12); }
    // 股道編號（紅字小牌，現況照片可見）
    if (modern) { const [sx, sz] = radial(am, R - 0.66); k.box('sign', 0.4, 0.5, 0.06, sx, 5.38, sz, -am); }
  }
  // 高窗帶（貼圖）
  const tx = clerestory();
  if (tx) {
    const m = new T.MeshStandardMaterial({ map: tx, roughness: 0.6, side: T.DoubleSide, emissive: 0xffd49a, emissiveMap: tx, emissiveIntensity: 0 }); (hooks.glass || []).push(m);
    for (let i = 0; i < n; i++) {
      const a0 = edge(i) + 0.008, a1 = edge(i + 1) - 0.008, p = at(a0, R - 0.36, 5.75), q = at(a1, R - 0.36, 5.75);
      const g = new T.BufferGeometry(); const top = 6.95;
      g.setAttribute('position', new T.Float32BufferAttribute([...p, ...q, q[0], top, q[2], ...p, q[0], top, q[2], p[0], top, p[2]], 3));
      g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2)); g.computeVertexNormals();
      k.object(new T.Mesh(g, m));
    }
  }
  // 轉車臺：坑、環軌、橋（會轉）
  const ringG = new T.RingGeometry(TURNTABLE_R, TURNTABLE_R + 0.6, 64); ringG.rotateX(-Math.PI / 2); ringG.translate(cx, 0.12, cz); k.object(new T.Mesh(ringG, new T.MeshStandardMaterial({ color: 0x9b968a, roughness: 0.9 })));
  const pitG = new T.CircleGeometry(TURNTABLE_R, 64); pitG.rotateX(-Math.PI / 2); pitG.translate(cx, 0.025, cz); k.object(new T.Mesh(pitG, new T.MeshStandardMaterial({ color: 0x5e594f, roughness: 1 })));
  const circ = new T.TorusGeometry(TURNTABLE_R - 1.1, 0.06, 4, 96); circ.rotateX(Math.PI / 2); circ.translate(cx, 0.06, cz); k.object(new T.Mesh(circ, new T.MeshStandardMaterial({ color: 0x7c766e, metalness: 0.8, roughness: 0.4 })));
  // 2008 年後的觀景臺（現況）
  if (modern) {
    k.place(LOOKOUT[0], 0, LOOKOUT[1], 0.4);
    k.box('deckwood', 6, 0.25, 4, 0, 2.6, 0);
    for (const x of [-2.8, 2.8]) for (const z of [-1.8, 1.8]) k.box('railing', 0.16, 2.6, 0.16, x, 0, z);
    for (const z of [-1.95, 1.95]) k.box('railing', 6, 0.06, 0.06, 0, 3.8, z);
    for (const x of [-2.95, 2.95]) k.box('railing', 0.06, 0.06, 4, x, 3.8, 0);
    k.beam('deckwood', [3.2, 0.1, 1.2], [7.2, 2.6, 1.2], 1.2, 0.18);
    k.place();
  }
  group.add(k.finish('扇形車庫'));

  // 轉車臺橋：每 70 秒對準下一股，停 25 秒
  const bridge = blockKit({ deck: { color: 0x34393a, roughness: 0.6, metalness: 0.4 }, rail: { color: 0x8d877d, roughness: 0.35, metalness: 0.8 }, cab: { color: modern ? 0x6c8a6a : 0x4f5a50, roughness: 0.7 } }, hooks);
  bridge.box('deck', 3.0, 0.16, TURNTABLE_R * 2 - 0.3, 0, 0.04, 0).box('cab', 1.6, 2.1, 1.6, 2.4, 0.2, TURNTABLE_R - 2);
  for (const s of [-0.534, 0.534]) bridge.box('rail', 0.08, 0.12, TURNTABLE_R * 2 - 0.4, s, 0.2, 0);
  for (const s of [-1.5, 1.5]) bridge.box('rail', 0.06, 0.06, TURNTABLE_R * 2 - 0.4, s, 1.05, 0);
  const deck = bridge.finish('轉車臺'); deck.position.set(cx, 0, cz); group.add(deck);
  const stops = [3, 7, 9, 5]; let t = 0;
  const angleAt = tt => { const leg = 70, i = Math.floor(tt / leg) % stops.length, u = (tt % leg) / leg, a = A[stops[i]], b = A[stops[(i + 1) % stops.length]]; const m = Math.min(1, Math.max(0, (u - 0.36) / 0.64)); return a + (b - a) * (m * m * (3 - 2 * m)); };
  const spin = dt => { t += dt; deck.rotation.y = -angleAt(t); };
  spin(0); movers.push(spin);

  // 庫內機車：era.locos = [[股, 'steam'|'diesel'|'dieselBlue'], …]（照片可見 CK124、DT668 等蒸汽機車與 R 型柴電機車；位置為示意）
  for (const [i, kind] of era.locos || []) {
    const loco = kind === 'steam' ? steamLoco(hooks) : dieselLoco(hooks, { color: kind === 'dieselBlue' ? 'blue' : 'orange' });
    const [x, z] = radial(A[i], R + 6.5); loco.position.set(x, 0.18, z); loco.rotation.y = -A[i]; group.add(loco);   // 車頭朝庫門
  }
  return { group, movers };
}

// 扇形車庫範圍（站房以外的碰撞與 OSM 方塊移除用）：轉車臺中心為圓心的扇環
export function inRoundhouse(x, z, pad = 0) {
  const r = Math.hypot(x - cx, z - cz), a = Math.atan2(x - cx, cz - z), n = BAY_MOUTHS.length;
  const a0 = bayAngle(0) - 0.08, a1 = bayAngle(n - 1) + 0.08;
  return r > 29.4 - 1 - pad && r < 29.4 + DEPTH + 1 + pad && a > a0 && a < a1;
}

// 共用登記表介面：以轉車臺為原點（現代街景用）
export function buildSite(era, hooks) { const { group } = buildRoundhouse(era, hooks); group.position.set(-cx, 0, -cz); const g = new T.Group(); g.add(group); return g; }
