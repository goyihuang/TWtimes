// 3D 年代行人換裝（共用）：一套「服裝件」積木，依衣櫥人物的 kit 資料組出那個年代的穿著。
//
// 衣櫥 public/data/wardrobe.json 每位人物有 kit：
//   { g: 'm'|'f', age: 'child'|'baby'?, hair: 髮型, arms: 'long'|'short'|'wide', legs: 'b'|'t'|'skin'|'shorts'|色碼, feet: 'shoe'|'bare',
//     pieces: ['件名:色位', …], w: 出現在街上的權重（0＝只在片場單獨放，不混進路人） }
//   色位：t 上衣、b 下身、a 配件（＝ palette 三色）、h 頭髮、s 皮膚、w 白、k 黑，或直接寫 #色碼。
// 固定主角 public/data/cast.json：lead.kit3d（髮型、髮色、膚色、性別）＋每個自己的造型 look.kit（含 colors）；
//   換穿衣櫥服裝時用那位衣櫥人物的 kit，頭髮顏色與膚色保留主角自己的。
// 街景行人（crowd.js）、片場人物、衣櫥頁 3D 試衣都讀這裡，所以同一位人物在哪裡看都穿一樣。
// 部位座標：腳底 y=0、人高約 1.66 m、臉朝 +z；身上的件跟著軀幹（torso）動，帽子頭髮跟著頭（head）。
// 不用 AI 生成模型；之後第二期 Blender 手工素體可替換這裡的幾何，kit 資料不變。

import { T, mergeGeos } from './three-ns.js';
import { autoLook, leadById, WARDROBE_LOOK } from './cast.js';

// ── 幾何小工具（頂點色：白＝乘上每人顏色；固定色直接寫進頂點）──
export function tint(g, c = 0xffffff) {
  g = g.index ? g.toNonIndexed() : g;
  const col = new T.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
  g.setAttribute('color', new T.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
}
const merge = mergeGeos;
export const cyl = (rt, rb, h, y, seg = 7, c = 0xffffff, sz = 1, open = false) => tint(new T.CylinderGeometry(rt, rb, h, seg, 1, open).scale(1, 1, sz).translate(0, y, 0), c);
const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, c = 0xffffff, w = 8, h = 6) => tint(new T.SphereGeometry(r, w, h).scale(sx, sy, sz).translate(x, y, z), c);
const box = (w, h, d, x, y, z, c = 0xffffff) => tint(new T.BoxGeometry(w, h, d).translate(x, y, z), c);
// 去掉臉前方的半球殼（頭髮後半、兩側）：phi 在 +z（臉）附近的那一段不畫
const shell = (r, theta, y, z = -0.012, sx = 0.97, sy = 1.06, sz = 1.05, gap = 1.7) =>
  tint(new T.SphereGeometry(r, 10, 6, Math.PI / 2 + gap / 2, Math.PI * 2 - gap, 0, theta).scale(sx, sy, sz).translate(0, y, z));
const SKIN_FIX = 0xd9b08f, SHOE = 0x2a2622;

// ── 素體：軀幹、頭、手臂三種袖子、小腿兩種（鞋／赤腳）──
export function bodyParts() {
  const torso = merge([
    cyl(0.165, 0.165, 0.26, 0.96, 8, 0xffffff, 0.7),         // 腰臀
    cyl(0.19, 0.155, 0.36, 1.25, 8, 0xffffff, 0.62),        // 胸
    cyl(0.12, 0.19, 0.05, 1.455, 8, 0xffffff, 0.62),        // 肩
  ]);
  const head = merge([cyl(0.045, 0.05, 0.1, 1.5, 6, 0xc69a76), ball(0.1, 0, 1.6, 0.005, 0.92, 1.12, 1, 0xffffff, 9, 7)]);
  const hand = () => ball(0.042, 0, -0.6, 0.01, 1, 1, 1, SKIN_FIX, 6, 4);
  const arm = merge([cyl(0.058, 0.046, 0.58, -0.29, 7), hand()]);                                         // 長袖
  const armShort = merge([cyl(0.062, 0.056, 0.24, -0.12, 7), cyl(0.046, 0.04, 0.36, -0.4, 6, SKIN_FIX), hand()]); // 短袖
  const armWide = merge([cyl(0.06, 0.1, 0.55, -0.28, 8), hand()]);                                          // 寬袖（大襟衫、道袍、藍衫）
  const thigh = cyl(0.092, 0.07, 0.48, -0.22, 8);
  const shin = merge([cyl(0.068, 0.05, 0.44, -0.2, 8), box(0.11, 0.08, 0.26, 0, -0.435, 0.05, SHOE)]);
  const shinBare = merge([cyl(0.068, 0.05, 0.44, -0.2, 8), box(0.1, 0.06, 0.24, 0, -0.44, 0.05, SKIN_FIX)]);
  return { torso, head, arm, armShort, armWide, thigh, shin, shinBare };
}

// ── 服裝件：bone＝跟著哪個部位動（torso 軀幹、head 頭）；hideHair＝戴上就不畫頭髮（頭巾、鐵盔）──
const HAT_Y = 1.69;
export const PIECES = {
  // 下身、長衣（掛在腰上，跟軀幹一起擺）
  skirt: { bone: 'torso', label: '及膝裙', geo: () => cyl(0.17, 0.27, 0.5, 0.7, 9, 0xffffff, 0.8) },
  longskirt: { bone: 'torso', label: '長裙', geo: () => cyl(0.17, 0.3, 0.86, 0.52, 10, 0xffffff, 0.82) },
  robe: { bone: 'torso', label: '長袍', geo: () => cyl(0.18, 0.29, 0.94, 0.55, 10, 0xffffff, 0.8) },
  hakama: { bone: 'torso', label: '袴', geo: () => cyl(0.19, 0.33, 0.9, 0.57, 12, 0xffffff, 0.86) },
  qipao: { bone: 'torso', label: '旗袍', geo: () => merge([cyl(0.168, 0.2, 0.84, 0.55, 9, 0xffffff, 0.74), cyl(0.165, 0.168, 0.1, 1.02, 8, 0xffffff, 0.72)]) },
  kimono: { bone: 'torso', label: '和服', geo: () => cyl(0.18, 0.22, 0.96, 0.55, 10, 0xffffff, 0.78) },
  coat: { bone: 'torso', label: '及膝長衫', geo: () => cyl(0.19, 0.25, 0.52, 0.8, 10, 0xffffff, 0.76) },
  jacket: { bone: 'torso', label: '短衣下擺', geo: () => cyl(0.195, 0.215, 0.26, 0.92, 9, 0xffffff, 0.74) },
  vest: { bone: 'torso', label: '背心馬甲', geo: () => cyl(0.197, 0.2, 0.42, 1.2, 8, 0xffffff, 0.66) },
  sash: { bone: 'torso', label: '腰帶', geo: () => cyl(0.172, 0.172, 0.06, 0.99, 9, 0xffffff, 0.74) },
  obi: { bone: 'torso', label: '和服腰帶', geo: () => cyl(0.19, 0.19, 0.16, 1.05, 9, 0xffffff, 0.72) },
  apron: { bone: 'torso', label: '圍裙', geo: () => box(0.3, 0.55, 0.012, 0, 0.74, 0.2) },
  // 上身配件
  'collar-wide': { bone: 'torso', label: '大平領', geo: () => cyl(0.2, 0.24, 0.035, 1.455, 12, 0xffffff, 0.7) },
  'collar-sailor': { bone: 'torso', label: '水手領', geo: () => merge([box(0.3, 0.22, 0.015, 0, 1.36, -0.112), tint(new T.CylinderGeometry(0.16, 0.2, 0.06, 10, 1, true, Math.PI * 0.62, Math.PI * 1.76).scale(1, 1, 0.66).translate(0, 1.44, 0))]) },
  tie: { bone: 'torso', label: '領帶／領結', geo: () => box(0.045, 0.2, 0.012, 0, 1.32, 0.112) },
  bow: { bone: 'torso', label: '蝴蝶結', geo: () => box(0.12, 0.05, 0.02, 0, 1.4, 0.112) },
  cape: { bone: 'torso', label: '披肩雲肩', geo: () => cyl(0.14, 0.25, 0.14, 1.42, 12, 0xffffff, 0.68) },
  towel: { bone: 'torso', label: '頸上毛巾', geo: () => cyl(0.1, 0.13, 0.05, 1.48, 8, 0xffffff, 0.8) },
  bag: { bone: 'torso', label: '斜背書包', geo: () => merge([box(0.2, 0.17, 0.06, 0.2, 0.92, 0.04), tint(new T.BoxGeometry(0.03, 0.62, 0.012).rotateZ(-0.72).translate(0.0, 1.2, 0.118))]) },
  backpack: { bone: 'torso', label: '後背包', geo: () => box(0.26, 0.34, 0.12, 0, 1.2, -0.17) },
  handbag: { bone: 'torso', label: '手提包', geo: () => box(0.16, 0.12, 0.06, -0.24, 0.82, 0.02) },
  // 帽子頭巾（掛在頭上）
  'hat-fedora': { bone: 'head', label: '紳士帽', geo: () => merge([cyl(0.17, 0.17, 0.014, HAT_Y + 0.012, 14), cyl(0.098, 0.106, 0.1, HAT_Y + 0.06, 10), cyl(0.107, 0.107, 0.022, HAT_Y + 0.03, 10, 0x2a2a2a)]) },
  'hat-wide': { bone: 'head', label: '寬簷帽', geo: () => merge([cyl(0.24, 0.24, 0.014, HAT_Y + 0.01, 16), cyl(0.1, 0.11, 0.13, HAT_Y + 0.07, 10)]) },
  'hat-bamboo': { bone: 'head', label: '斗笠', geo: () => merge([tint(new T.ConeGeometry(0.31, 0.15, 14, 1, true).translate(0, HAT_Y + 0.09, 0)), tint(new T.ConeGeometry(0.31, 0.15, 14, 1, true).rotateX(Math.PI).translate(0, HAT_Y + 0.09, 0))]) },
  'cap-student': { bone: 'head', label: '學生帽', geo: () => merge([cyl(0.11, 0.105, 0.075, HAT_Y + 0.02, 10), cyl(0.113, 0.113, 0.016, HAT_Y + 0.06, 10, 0x1a1a1a), box(0.16, 0.012, 0.09, 0, HAT_Y - 0.012, 0.1, 0x151515)]) },
  'cap-big': { bone: 'head', label: '大盤帽', geo: () => merge([cyl(0.108, 0.106, 0.06, HAT_Y + 0.01, 10, 0x1a1a1a), cyl(0.15, 0.11, 0.04, HAT_Y + 0.06, 12), box(0.16, 0.012, 0.09, 0, HAT_Y - 0.016, 0.1, 0x151515)]) },
  'cap-ball': { bone: 'head', label: '棒球帽', geo: () => merge([tint(new T.SphereGeometry(0.112, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, HAT_Y - 0.035, 0)), box(0.15, 0.01, 0.1, 0, HAT_Y - 0.03, 0.11)]) },
  'cap-melon': { bone: 'head', label: '瓜皮帽', geo: () => merge([tint(new T.SphereGeometry(0.111, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.48).translate(0, HAT_Y - 0.06, -0.004)), ball(0.018, 0, HAT_Y + 0.055, 0, 1, 1, 1, 0xa8322b, 6, 4)]) },
  'cap-square': { bone: 'head', label: '方巾烏紗', geo: () => merge([box(0.19, 0.15, 0.2, 0, HAT_Y + 0.02, -0.01), box(0.21, 0.03, 0.04, 0, HAT_Y + 0.06, -0.12)]) },
  'hat-official': { bone: 'head', label: '清官暖帽', geo: () => merge([cyl(0.16, 0.11, 0.07, HAT_Y + 0.02, 12), cyl(0.1, 0.11, 0.07, HAT_Y + 0.05, 10, 0xa32a22), ball(0.025, 0, HAT_Y + 0.105, 0, 1, 1, 1, 0xc9a45c, 6, 4)]) },
  'scarf-head': { bone: 'head', label: '頭巾', hideHair: true, geo: () => tint(new T.SphereGeometry(0.115, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.56).scale(0.98, 1.05, 1.06).translate(0, 1.615, -0.012)) },
  bonnet: { bone: 'head', label: '白麻小帽', hideHair: true, geo: () => shell(0.118, Math.PI * 0.62, 1.62, -0.02, 0.98, 1.05, 1.05, 1.4) },
  helmet: { bone: 'head', label: '盔', hideHair: true, geo: () => merge([tint(new T.SphereGeometry(0.13, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).translate(0, 1.62, 0)), ball(0.02, 0, 1.76, 0, 1, 1.6, 1)]) },
  // 原住民族服飾件（第三期）：頭帶、羽冠、花環、項鍊珠串、斜背小袋（阿美 alufo 情人袋、檳榔袋）、胸前橫紋、下擺飾帶、腰裙
  headband: { bone: 'head', label: '頭帶額帶', geo: () => cyl(0.112, 0.112, 0.045, 1.655, 12, 0xffffff, 1.04, true) },
  'feather-crown': { bone: 'head', label: '羽冠', geo: () => merge([cyl(0.115, 0.115, 0.06, 1.66, 12, 0xffffff, 1.04, true), ...[-0.5, -0.25, 0, 0.25, 0.5].map(a => tint(new T.ConeGeometry(0.022, 0.3, 4).scale(1, 1, 0.35).rotateZ(-a * 0.5).translate(Math.sin(a) * 0.1, 1.82, -0.02 + Math.cos(a) * 0.03), 0xf2efe6))]) },
  'flower-crown': { bone: 'head', label: '花環頭飾', geo: () => merge(Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2; return ball(0.026, Math.sin(a) * 0.112, 1.69, Math.cos(a) * 0.115 - 0.01, 1, 0.8, 1, 0xffffff, 6, 4); })) },
  beads: { bone: 'torso', label: '珠串項鍊', geo: () => merge(Array.from({ length: 14 }, (_, i) => { const a = (i / 13 - 0.5) * Math.PI * 1.15; return ball(0.018, Math.sin(a) * 0.15, 1.36 + (1 - Math.cos(a)) * 0.09, Math.cos(a) * 0.112, 1, 1, 1, 0xffffff, 5, 4); })) },
  pouch: { bone: 'torso', rigid: true, label: '斜背小袋', geo: () => merge([box(0.15, 0.16, 0.03, -0.21, 0.9, 0.05), tint(new T.BoxGeometry(0.025, 0.66, 0.01).rotateZ(0.7).translate(-0.02, 1.2, 0.118))]) },
  stripes: { bone: 'torso', label: '胸前橫紋', geo: () => merge([cyl(0.193, 0.19, 0.035, 1.3, 9, 0xffffff, 0.64), cyl(0.188, 0.185, 0.035, 1.2, 9, 0xffffff, 0.64), cyl(0.18, 0.176, 0.035, 1.1, 9, 0xffffff, 0.66)]) },
  hem: { bone: 'torso', label: '裙襬飾帶（及膝裙）', geo: () => cyl(0.268, 0.276, 0.07, 0.48, 12, 0xffffff, 0.82) },
  'hem-long': { bone: 'torso', label: '裙襬飾帶（長裙）', geo: () => cyl(0.296, 0.304, 0.09, 0.14, 12, 0xffffff, 0.84) },
  kilt: { bone: 'torso', label: '腰裙', geo: () => cyl(0.18, 0.24, 0.3, 0.84, 10, 0xffffff, 0.78) },
  // 動作道具（kit.act 擺手臂；道具綁軀幹，身體座標就是拿著的位置）
  umbrella: { bone: 'torso', rigid: true, label: '雨傘', geo: () => merge([tint(new T.ConeGeometry(0.5, 0.2, 12, 1, true).translate(0, 0.1, 0).rotateX(-0.12).translate(0.1, 1.86, 0.14)), cyl(0.009, 0.009, 0.92, 0, 4, 0x2e2a26).rotateX(-0.3).translate(0.16, 1.55, 0.3)]) },
  pole: { bone: 'torso', rigid: true, label: '扁擔挑籃', geo: () => merge([
    cyl(0.018, 0.018, 1.7, 0, 5, 0xb09a62).rotateX(Math.PI / 2).translate(0.17, 1.47, 0.05),
    ...[-0.7, 0.8].flatMap(z => [cyl(0.17, 0.14, 0.24, 0.62, 10, 0xffffff).translate(0.17, 0, z), cyl(0.004, 0.004, 0.74, 1.11, 3, 0x6b5a3e).translate(0.17, 0, z)]),
  ]) },
  basket: { bone: 'torso', rigid: true, label: '提籃', geo: () => merge([cyl(0.15, 0.12, 0.16, 0.68, 10).translate(-0.25, 0, 0.1), tint(new T.TorusGeometry(0.12, 0.008, 4, 10, Math.PI).translate(-0.25, 0.76, 0.1))]) },
  parasol: { bone: 'torso', label: '陽傘', geo: () => merge([tint(new T.ConeGeometry(0.42, 0.16, 12, 1, true).translate(0.22, 1.98, 0.1)), cyl(0.008, 0.008, 0.95, 1.5, 4, 0x3a3027).translate(0.22, 0, 0.1)]) },
};

// ── 髮型（頭髮色，跟著頭動）──
const CAP = () => tint(new T.SphereGeometry(0.108, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.95, 1.05, 1.04).translate(0, 1.615, -0.012));
export const HAIRS = {
  short: { label: '短髮', geo: CAP },
  bob: { label: '鮑伯短髮', geo: () => merge([CAP(), shell(0.118, Math.PI * 0.72, 1.6, -0.014, 1, 1.08, 1.05, 1.5), box(0.17, 0.03, 0.03, 0, 1.67, 0.095)]) },
  long: { label: '長髮', geo: () => merge([CAP(), shell(0.117, Math.PI * 0.7, 1.6, -0.014, 1, 1.06, 1.04, 1.6), box(0.2, 0.32, 0.045, 0, 1.42, -0.09)]) },
  ponytail: { label: '馬尾', geo: () => merge([CAP(), cyl(0.03, 0.018, 0.26, 1.5, 6).translate(0, 0, -0.13), ball(0.035, 0, 1.64, -0.12)]) },
  bun: { label: '盤髻', geo: () => merge([CAP(), ball(0.062, 0, 1.6, -0.118, 1.1, 0.9, 0.9)]) },
  topknot: { label: '束髮高髻', geo: () => merge([CAP(), ball(0.05, 0, 1.74, -0.02, 1, 1.1, 1)]) },
  queue: { label: '辮子', geo: () => merge([tint(new T.SphereGeometry(0.108, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.95, 1.05, 1.04).rotateX(-0.75).translate(0, 1.6, -0.05)), cyl(0.022, 0.012, 0.6, 1.25, 5).translate(0, 0, -0.11)]) },
  braids: { label: '雙麻花辮', geo: () => merge([CAP(), cyl(0.024, 0.016, 0.3, 1.43, 5).translate(0.085, 0, 0.02), cyl(0.024, 0.016, 0.3, 1.43, 5).translate(-0.085, 0, 0.02)]) },
  curly: { label: '及肩捲髮', geo: () => merge([CAP(), shell(0.125, Math.PI * 0.74, 1.59, -0.016, 1.06, 1.12, 1.08, 1.5)]) },
  tonsure: { label: '剃頂髮', geo: () => shell(0.109, Math.PI * 0.55, 1.6, -0.01, 0.98, 1.0, 1.03, 1.3) },
};

// 動作（kit.act）：道具＋手臂姿勢（crowd.js 依這裡擺手臂；arm＝[上臂前後, 前臂彎] 弧度，負＝往前）
export const ACTS = {
  umbrella: { label: '撐傘', piece: 'umbrella', R: [-0.35, -1.1] },
  pole: { label: '挑扁擔', piece: 'pole', R: [-0.9, -1.2], swing: 0.3 },
  basket: { label: '提籃子', piece: 'basket', L: [-0.08, -0.12] },
};

/** 一套 kit 實際要畫的服裝件（動作的道具自動加上；actColor 指定道具顏色） */
export function piecesOf(kit) {
  const A = kit.act && ACTS[kit.act], list = kit.pieces || [];
  if (!A || list.some(s => splitPiece(s)[0] === A.piece)) return list;
  return [...list, A.piece + ':' + (kit.actColor || (A.piece === 'umbrella' ? 'a' : '#a08850'))];
}

const SLOT = { t: 0, b: 1, a: 2 };
const FIXED = { w: '#efebe2', k: '#1b1b1d' };
/** 解析色位（t/b/a/h/s/w/k 或色碼）→ 色碼 */
export function slotColor(slot, colors) {
  if (!slot) return colors.t;
  if (slot[0] === '#') return slot;
  if (slot in SLOT) return colors[slot];
  if (slot === 'h') return colors.h; if (slot === 's') return colors.s;
  return FIXED[slot] || colors.t;
}
/** 'robe:b' → ['robe', 'b'] */
export const splitPiece = s => { const i = s.indexOf(':'); return i < 0 ? [s, 't'] : [s.slice(0, i), s.slice(i + 1)]; };

/** 檢查一組 kit；回傳錯誤清單 */
export function validateKit(kit, where = '') {
  const errs = [];
  if (!kit) return [`${where} 沒有 kit`];
  if (!['m', 'f'].includes(kit.g)) errs.push(`${where} g 要是 m 或 f`);
  if (kit.hair && !HAIRS[kit.hair]) errs.push(`${where} 髮型 ${kit.hair} 不存在`);
  if (kit.arms && !['long', 'short', 'wide', 'bare'].includes(kit.arms)) errs.push(`${where} 袖子 ${kit.arms} 不對`);
  if (kit.act && !ACTS[kit.act]) errs.push(`${where} 動作 ${kit.act} 不存在`);
  if (kit.feet && !['shoe', 'bare'].includes(kit.feet)) errs.push(`${where} 鞋 ${kit.feet} 不對`);
  if (kit.legs && !/^(t|b|a|k|w|skin|shorts|#[0-9a-f]{6})$/i.test(kit.legs)) errs.push(`${where} 腿 ${kit.legs} 不對`);
  for (const s of kit.pieces || []) {
    const [id, slot] = splitPiece(s);
    if (!PIECES[id]) errs.push(`${where} 服裝件 ${id} 不存在`);
    if (!/^(t|b|a|h|s|w|k|#[0-9a-f]{6})$/i.test(slot)) errs.push(`${where} ${id} 色位 ${slot} 不對`);
  }
  return errs;
}

// ── 現代路人（衣櫥「今天」格還沒有人物，先用內建）──
export const MODERN_PALETTES = [['#2b2f33', '#3a4a5c', '#1d1d1f'], ['#e9e9e4', '#2f3b4a', '#2a2a2a'], ['#5a7fa3', '#d6c6a2', '#2a2a2a'], ['#9c5a4c', '#2b2f33', '#1d1d1f'], ['#d6c6a2', '#3d4a3f', '#3a3027'], ['#6b7d8f', '#20242a', '#2a2a2a'], ['#f2f0ea', '#6a7c8f', '#2a2a2a'], ['#3d5a4b', '#c9c3b8', '#2a2a2a'], ['#8a6e5e', '#2b2b30', '#1d1d1f'], ['#c9b994', '#454b52', '#2a2a2a']];
export const MODERN_KITS = [
  { g: 'm', hair: 'short', arms: 'short', w: 3 },                                  // T 恤長褲
  { g: 'm', hair: 'short', arms: 'long', pieces: ['jacket:t'], w: 2 },             // 外套
  { g: 'm', hair: 'short', arms: 'short', legs: 'shorts', w: 1 },                  // 短褲
  { g: 'm', hair: 'short', arms: 'short', pieces: ['cap-ball:a'], w: 1 },          // 棒球帽
  { g: 'm', hair: 'short', arms: 'short', pieces: ['backpack:a'], w: 1.5 },        // 後背包
  { g: 'f', hair: 'long', arms: 'short', w: 2 },                                   // 長髮 T 恤牛仔褲
  { g: 'f', hair: 'ponytail', arms: 'short', pieces: ['skirt:b'], legs: 'skin', w: 1.5 },
  { g: 'f', hair: 'bob', arms: 'long', pieces: ['longskirt:b'], w: 1 },
  { g: 'f', hair: 'long', arms: 'short', pieces: ['backpack:a'], w: 1 },
  { g: 'f', hair: 'ponytail', arms: 'long', pieces: ['handbag:a'], w: 1 },
  // 第三期：上班族、制服學生、洋裝、長輩、外送、菜市場、遮陽傘、小孩
  { g: 'm', hair: 'short', arms: 'long', legs: '#2b2f36', pieces: ['jacket:#2b2f36', 'tie:#6b2a2a', 'handbag:k'], w: 1.2 },       // 西裝上班族
  { g: 'f', hair: 'bob', arms: 'long', legs: 'skin', pieces: ['jacket:#2b2f36', 'skirt:#2b2f36', 'handbag:a'], w: 0.8 },       // 套裝
  { g: 'm', hair: 'short', arms: 'short', legs: '#24324f', pieces: ['backpack:#24324f'], w: 1, palette: ['#f2f2ee', '#24324f', '#24324f'] },   // 高中男生制服
  { g: 'f', hair: 'ponytail', arms: 'short', legs: 'skin', pieces: ['skirt:#5a6f8f', 'bow:#7a2430', 'backpack:#24324f'], w: 1, palette: ['#f2f2ee', '#5a6f8f', '#24324f'] },  // 高中女生制服
  { g: 'f', hair: 'long', arms: 'short', legs: 'skin', pieces: ['qipao:t'], w: 0.8 },                                             // 連身洋裝
  { g: 'm', hair: 'short', hairColor: '#bdb9b1', arms: 'short', pieces: ['hat-wide:#c9b994'], w: 1 },                             // 戴漁夫帽的阿伯
  { g: 'f', hair: 'curly', hairColor: '#8f8a84', arms: 'short', act: 'basket', w: 1 },                                             // 提菜籃的阿嬤
  { g: 'm', hair: 'short', arms: 'long', pieces: ['helmet:#e8e4da', 'backpack:#2f8f6a'], w: 0.6 },                               // 外送員
  { g: 'f', hair: 'long', arms: 'short', act: 'umbrella', actColor: '#e8e4da', w: 0.8 },                                         // 撐遮陽傘
  { g: 'm', age: 'child', hair: 'short', arms: 'short', legs: 'shorts', pieces: ['cap-ball:a'], w: 0.6 },                       // 小孩
  { g: 'f', age: 'child', hair: 'ponytail', arms: 'short', legs: 'skin', pieces: ['skirt:b'], w: 0.5 },
];
// 衣櫥還沒載入時先用的舊年代路人（載入後換成衣櫥人物）
const OLD_KITS = [
  { g: 'm', hair: 'short', pieces: ['jacket:t'], palette: ['#e3dac5', '#3a4140', '#2a2a2a'] },
  { g: 'm', hair: 'short', pieces: ['jacket:t', 'hat-fedora:a'], palette: ['#aeac9d', '#4a4c46', '#3b2a1e'] },
  { g: 'f', hair: 'bun', pieces: ['jacket:t', 'longskirt:b'], arms: 'wide', palette: ['#5d6b74', '#c9b994', '#3e3a33'] },
  { g: 'f', hair: 'bob', pieces: ['skirt:b'], legs: 'skin', palette: ['#e9e1cf', '#7c2f3a', '#2b2b2b'] },
];

// 場景年代 → 衣櫥年代格（前面的格比較多人）
export const PERIODS_OF = { '1900': ['jp-early', 'qing-late'], '1920': ['jp-early', 'jp-modern'], '1936': ['jp-modern', 'jp-early'], '1944': ['jp-war'], '1970': ['postwar'], qing: ['qing-late', 'qing-early'], dutch: ['dutch', 'ming'], ming: ['ming', 'dutch'], 'qing-early': ['qing-early'], 'qing-late': ['qing-late', 'qing-early'], 'jp-early': ['jp-early', 'qing-late'], 'jp-modern': ['jp-modern', 'jp-early'], 'jp-war': ['jp-war'], postwar: ['postwar'] };
/** 年份（例如 1935）也可以：換算成年代格 */
export function periodsOfEra(era) {
  if (PERIODS_OF[era]) return PERIODS_OF[era];
  const y = parseInt(era, 10); if (!Number.isFinite(y) || String(era).length !== 4) return null;
  if (y >= 1970) return null;
  if (y >= 1945) return ['postwar']; if (y >= 1937) return ['jp-war']; if (y >= 1915) return ['jp-modern', 'jp-early'];
  if (y >= 1895) return ['jp-early', 'qing-late']; if (y >= 1874) return ['qing-late', 'qing-early']; if (y >= 1683) return ['qing-early'];
  if (y >= 1662) return ['ming', 'dutch']; return ['dutch', 'ming'];
}

const rnd = seed => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const SKINS = ['#c69a76', '#bb8e71', '#d0a586', '#b68968', '#cc9d7b'];
const HAIR_C = ['#1f1d1b', '#2b2826', '#35312d', '#24211f', '#4a4039'];
function jitter(hex, r, amt = 0.07) { const c = new T.Color(hex), h = {}; c.getHSL(h); c.setHSL(h.h, h.s, Math.max(0, Math.min(1, h.l + (r() - 0.5) * 2 * amt))); return '#' + c.getHexString(); }

/** 一個人的完整造型：{ kit, colors: {t,b,a,h,s}, scale, id, name } */
export function makeLook(kit, palette, r = Math.random, { exact = false, id = '', name = '', hairColor, skin } = {}) {
  const pal = palette || ['#888888', '#555555', '#2a2a2a'];
  const j = c => (exact ? c : jitter(c, r));
  const colors = { t: j(pal[0]), b: j(pal[1]), a: pal[2] || pal[1], h: hairColor || HAIR_C[(r() * HAIR_C.length) | 0], s: skin || SKINS[(r() * SKINS.length) | 0] };
  if (kit.hairColor) colors.h = kit.hairColor;
  const base = kit.age === 'baby' ? 0.42 : kit.age === 'child' ? 0.74 : kit.g === 'f' ? 0.95 : 1.0;
  return { kit, colors, scale: exact ? base : base * (0.97 + r() * 0.08), woman: kit.g === 'f', id, name };
}

/** 衣櫥人物 → 造型（街上路人會微調顏色深淺，片場／試衣 exact 不調） */
export const personaLook = (p, r, opt = {}) => makeLook(p.kit, p.palette, r, { id: p.id, name: p.name, ...opt });

/**
 * 依場景年代挑 n 位路人的造型：從衣櫥那幾格人物依 kit.w 權重抽，主要格佔七成。
 * wardrobe 沒載入時用內建舊年代積木；現代（或 1970 以後）用 MODERN_KITS，1970 混一半戰後人物。
 */
export function crowdLooks(era, wardrobe, n, seed = 1) {
  const r = rnd(seed * 131 + 7), out = [];
  const ids = periodsOfEra(era);
  const modern = () => { const k = pickW(MODERN_KITS, r); return makeLook(k, k.palette || MODERN_PALETTES[(r() * MODERN_PALETTES.length) | 0], r); };
  if (!ids) { for (let i = 0; i < n; i++) out.push(modern()); return out; }
  if (!wardrobe?.personas) { for (let i = 0; i < n; i++) { const k = OLD_KITS[(r() * OLD_KITS.length) | 0]; out.push(makeLook(k, k.palette, r)); } return out; }
  const pools = ids.map(id => wardrobe.personas.filter(p => p.period === id && p.kit && (p.kit.w ?? 1) > 0));
  for (let i = 0; i < n; i++) {
    if (era === '1970' && r() < 0.5) { out.push(modern()); continue; }
    const pool = pools.length > 1 && r() > 0.7 && pools[1].length ? pools[1] : pools[0].length ? pools[0] : pools.flat();
    if (!pool.length) { out.push(modern()); continue; }
    out.push(personaLook(pickW(pool.map(p => Object.assign({ w: p.kit.w ?? 1 }, { p })), r).p, r));
  }
  return out;
}
function pickW(list, r) { const tot = list.reduce((s, k) => s + (k.w ?? 1), 0); let x = r() * tot; for (const k of list) if ((x -= (k.w ?? 1)) <= 0) return k; return list[list.length - 1]; }

/**
 * 固定主角的 3D 造型。lookId：'auto'（依 year 換那個年代的衣櫥服裝）、自己的造型 id、或 'w-衣櫥人物id'。
 * 換穿衣櫥服裝時：衣服、髮型照衣櫥人物，髮色、膚色、身高照主角（同一個人換衣服）。
 */
export function leadLook(cast, wardrobe, leadId, lookId = 'auto', year = '') {
  const lead = leadById(cast, leadId); if (!lead?.kit3d) return null;
  const me = lead.kit3d;
  if (!lookId || lookId === 'auto') lookId = autoLook(wardrobe, lead, year) || lead.looks.find(k => !k.auto)?.id;
  const opt = { exact: true, id: lead.id, name: lead.name, hairColor: me.hairColor, skin: me.skin };
  let look;
  if (lookId?.startsWith(WARDROBE_LOOK)) {
    const p = wardrobe?.personas?.find(x => x.id === lookId.slice(WARDROBE_LOOK.length)); if (!p?.kit) return null;
    look = makeLook({ ...p.kit, g: me.g, age: me.age }, p.palette, Math.random, opt);
    look.outfit = p.name; look.period = p.period;
  } else {
    const k = lead.looks.find(x => x.id === lookId); if (!k?.kit) return null;
    const kit = { hair: me.hair, g: me.g, age: me.age, ...k.kit };
    look = makeLook(kit, [k.kit.colors?.t, k.kit.colors?.b, k.kit.colors?.a].map((c, i) => c || lead.palette?.[i] || '#777777'), Math.random, opt);
    look.outfit = k.label; look.period = k.period;
  }
  look.lookId = lookId; look.lead = lead.id; look.scale *= me.height || 1;
  return look;
}

// ── 幾何快取（每種件只建一次，所有人共用）──
let cache = null;
export function geometries() {
  if (cache) return cache;
  cache = { body: bodyParts(), pieces: {}, hairs: {} };
  for (const [k, v] of Object.entries(PIECES)) cache.pieces[k] = v.geo();
  for (const [k, v] of Object.entries(HAIRS)) cache.hairs[k] = v.geo();
  return cache;
}

/**
 * 一個造型要畫哪些東西：[{ key, geo, bone, color }]
 * key 一樣的放同一組 InstancedMesh（crowd.js），bone：torso / head / armL / armR / thighL / thighR / shinL / shinR
 */
export function dressList(look) {
  const G = geometries(), { kit, colors } = look, out = [];
  const arm = kit.arms === 'short' || kit.arms === 'bare' ? 'armShort' : kit.arms === 'wide' ? 'armWide' : 'arm';
  const armC = kit.arms === 'bare' ? colors.s : colors.t;
  const legC = kit.legs === 'skin' ? colors.s : kit.legs === 'shorts' ? colors.b : slotColor(kit.legs || 'b', colors);
  const shinC = kit.legs === 'shorts' ? colors.s : legC;
  const shin = kit.feet === 'bare' ? 'shinBare' : 'shin';
  out.push({ key: 'torso', geo: G.body.torso, bone: 'torso', color: colors.t });
  out.push({ key: 'head', geo: G.body.head, bone: 'head', color: colors.s });
  for (const s of ['L', 'R']) {
    out.push({ key: arm, geo: G.body[arm], bone: 'arm' + s, color: armC });
    out.push({ key: 'thigh', geo: G.body.thigh, bone: 'thigh' + s, color: legC });
    out.push({ key: shin, geo: G.body[shin], bone: 'shin' + s, color: shinC });
  }
  let hideHair = false;
  for (const s of piecesOf(kit)) {
    const [id, slot] = splitPiece(s), P = PIECES[id]; if (!P) continue;
    if (P.hideHair) hideHair = true;
    out.push({ key: 'p:' + id, geo: G.pieces[id], bone: P.bone, color: slotColor(slot, colors) });
  }
  const hair = kit.hair || 'short';
  if (!hideHair && G.hairs[hair]) out.push({ key: 'h:' + hair, geo: G.hairs[hair], bone: 'head', color: colors.h });
  return out;
}
