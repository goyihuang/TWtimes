// 積木火車頭與車廂（彰化扇形車庫、月臺共用）。長軸沿 +z（車頭朝 +z），軌距 1067 mm，原點在軌道中心地面。
// 車型為「示意」：比例參照臺鐵蒸汽機車、柴電機車、電聯車照片，不指涉特定編號的細部。
import * as T from 'three';
import { blockKit } from './block-kit.js';

const M = {
  black: { color: 0x1d1f1f, roughness: 0.45, metalness: 0.45, wet: true },
  steel: { color: 0x3a3d3d, roughness: 0.5, metalness: 0.5 },
  red: { color: 0x8e2a22, roughness: 0.5, metalness: 0.2 },
  brass: { color: 0xb8923e, roughness: 0.35, metalness: 0.8 },
  orange: { color: 0xd8692a, roughness: 0.5, metalness: 0.15, wet: true },
  yellow: { color: 0xe8c234, roughness: 0.5 },
  cream: { color: 0xece4cf, roughness: 0.5, wet: true },
  blue: { color: 0x2e5d8e, roughness: 0.5, wet: true },
  white: { color: 0xeeeeea, roughness: 0.4, metalness: 0.25, wet: true },
  stripe: { color: 0x1f4fa8, roughness: 0.5 },
  glass: { color: 0x26343a, roughness: 0.15, metalness: 0.3, glass: 0xfff0c8 },
  lamp: { color: 0xfff3d0, roughness: 0.3, glass: 0xfff3d0 },
  wood: { color: 0x5b3b2a, roughness: 0.8, wet: true },
};

/** 蒸汽機車（含煤水車），長約 17 m */
export function steamLoco(hooks = {}, { tender = true } = {}) {
  const k = blockKit(M, hooks);
  // 鍋爐、煙室、煙囪、汽包、駕駛室
  k.box('black', 2.3, 0.4, 11.4, 0, 0.95, 0.6);
  k.cylZ('black', 0.82, 7.0, 0, 2.35, 1.9, 20);
  k.box('steel', 1.8, 1.8, 1.0, 0, 1.45, 5.6);
  k.cyl('black', 0.32, 0.38, 1.1, 0, 3.1, 4.9, 12).cyl('steel', 0.44, 0.44, 0.12, 0, 4.18, 4.9, 12);
  k.cyl('black', 0.42, 0.42, 0.7, 0, 3.1, 2.2, 12).cyl('brass', 0.34, 0.34, 0.5, 0, 3.1, 0.6, 12);
  k.box('black', 2.7, 2.5, 2.8, 0, 1.35, -2.9).box('steel', 3.0, 0.16, 3.2, 0, 3.85, -2.9);
  k.box('glass', 0.06, 0.8, 1.1, 1.36, 2.6, -2.7).box('glass', 0.06, 0.8, 1.1, -1.36, 2.6, -2.7);
  k.box('red', 2.4, 0.3, 0.2, 0, 0.75, 6.2).box('lamp', 0.4, 0.4, 0.2, 0, 3.35, 6.12);
  k.box('steel', 0.5, 0.6, 2.4, 0.95, 1.5, 4.1).box('steel', 0.5, 0.6, 2.4, -0.95, 1.5, 4.1);   // 汽缸
  for (const z of [3.0, 1.45, -0.1]) for (const s of [-1, 1]) k.cylX('red', 0.75, 0.12, s * 0.62, 0.78, z);
  for (const s of [-1, 1]) k.box('steel', 0.08, 0.16, 3.6, s * 0.72, 0.78, 1.45);
  if (tender) {
    k.box('black', 2.6, 2.3, 6.2, 0, 0.95, -8.1).box('black', 2.2, 0.5, 4.6, 0, 3.25, -8.6);
    for (const z of [-6.2, -7.4, -9.0, -10.2]) for (const s of [-1, 1]) k.cylX('red', 0.45, 0.12, s * 0.62, 0.48, z);
  }
  return k.finish('蒸汽機車');
}
/** 柴電機車（橘色車身、車頭黃黑斜紋），長約 14 m */
export function dieselLoco(hooks = {}, { color = 'orange' } = {}) {
  const k = blockKit(M, hooks);
  k.box('steel', 2.6, 0.5, 13.6, 0, 0.75, 0);
  k.box(color, 2.0, 2.2, 9.6, 0, 1.25, -1.6).box(color, 2.8, 2.7, 2.6, 0, 1.25, 4.6);
  k.box('glass', 2.5, 0.8, 0.08, 0, 2.95, 5.92).box('glass', 0.06, 0.8, 1.6, 1.41, 2.95, 4.6).box('glass', 0.06, 0.8, 1.6, -1.41, 2.95, 4.6);
  k.box('yellow', 2.82, 1.0, 0.1, 0, 1.3, 5.92).box('black', 0.5, 1.0, 0.11, -0.7, 1.3, 5.93).box('black', 0.5, 1.0, 0.11, 0.6, 1.3, 5.93);
  k.box('lamp', 0.36, 0.3, 0.1, 0, 4.0, 5.92).box('steel', 2.9, 0.12, 2.8, 0, 3.95, 4.6);
  for (let z = -5.5; z < 2.5; z += 0.6) for (const s of [-1, 1]) k.box('steel', 0.04, 0.9, 0.12, s * 1.01, 2.2, z);
  for (const z of [-4.6, -3.4, 2.4, 3.6]) for (const s of [-1, 1]) k.cylX('black', 0.5, 0.12, s * 0.62, 0.5, z);
  return k.finish('柴電機車');
}
/** 客車一節（steam：木造褐色、postwar：藍色、emu：白底藍帶電聯車），長 20 m */
export function coach(kind = 'emu', hooks = {}, { cab = false } = {}) {
  const k = blockKit(M, hooks), body = kind === 'steam' ? 'wood' : kind === 'postwar' ? 'blue' : 'white';
  k.box(body, 2.9, 3.1, 19.6, 0, 0.95, 0).box('steel', 2.8, 0.25, 19.4, 0, 4.05, 0);
  for (let z = -8.4; z <= 8.4; z += 1.4) for (const s of [-1, 1]) k.box('glass', 0.05, 0.85, 1.0, s * 1.46, 2.5, z);
  if (kind === 'emu') for (const s of [-1, 1]) k.box('stripe', 0.04, 0.22, 19.6, s * 1.47, 1.9, 0);
  if (kind === 'postwar') for (const s of [-1, 1]) k.box('cream', 0.04, 0.25, 19.6, s * 1.47, 3.6, 0);
  if (cab) k.box('glass', 2.4, 1.0, 0.06, 0, 2.6, 9.82).box('lamp', 0.3, 0.2, 0.06, -0.9, 1.5, 9.82).box('lamp', 0.3, 0.2, 0.06, 0.9, 1.5, 9.82);
  for (const z of [-7, 7]) k.box('steel', 2.3, 0.7, 2.6, 0, 0.25, z);
  return k.finish('客車');
}
/** 一列車：機車 + n 節車廂，沿 +z 排列（車頭在 z=0 往 -z 延伸） */
export function trainSet(kind, n, hooks = {}) {
  const g = new T.Group(); let z = 0;
  if (kind === 'emu') { for (let i = 0; i < n; i++) { const c = coach('emu', hooks, { cab: i === 0 }); if (i === n - 1) c.rotation.y = Math.PI; c.position.z = z - 10; g.add(c); z -= 20.4; } return g; }
  const loco = kind === 'steam' ? steamLoco(hooks) : dieselLoco(hooks);
  loco.position.z = kind === 'steam' ? -6.4 : -7; g.add(loco); z = kind === 'steam' ? -17.6 : -14.4;
  for (let i = 0; i < n; i++) { const c = coach(kind === 'steam' ? 'steam' : 'postwar', hooks); c.position.z = z - 10; g.add(c); z -= 20.4; }
  return g;
}
