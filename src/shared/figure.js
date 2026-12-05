// 3D 年代行人「素體」（人物造型庫第二期）：Blender 手工低面數人形（tools/blender/figure_base.py → public/models/figure-m|f.glb）
// 加骨架蒙皮，取代第一期的積木部位；服裝件（outfits.js 的 kit）不變，載入時把素體權重「傳遞」到每件衣服上。
//
// 一大群人怎麼畫得快：每種東西（男素體、女素體、每種服裝件、每種髮型）一組 InstancedMesh，
// 每人一列「骨頭貼圖」（11 根骨頭的矩陣＋8 個身體分區的顏色），頂點著色器自己做蒙皮（instanced skinning），
// 所以 220 個會彎膝、擺手的人仍只要十幾個 draw call。
// 瀏覽器載不到 GLB（或 Node 測試）時，crowd.js 自動退回第一期積木人。

import { T } from './three-ns.js';
import { PIECES, HAIRS, splitPiece, slotColor, geometries, piecesOf } from './outfits.js';

// 骨頭順序（著色器用索引）與關節位置（網站座標：x 右、y 上、+z 臉朝向；和 figure_base.py 的 JOINTS 對應）
export const BONES = ['hips', 'torso', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'thighR', 'shinR'];
export const JOINT = { hips: [0, 0, 0], torso: [0, 0, 0], head: [0, 0, 0], armL: [-0.2, 1.43, 0], armR: [0.2, 1.43, 0], foreL: [-0.2, 1.14, 0], foreR: [0.2, 1.14, 0], thighL: [-0.088, 0.9, 0], thighR: [0.088, 0.9, 0], shinL: [-0.088, 0.44, 0], shinR: [0.088, 0.44, 0] };
// 身體分區（每人各自一個顏色）：0 皮膚 1 上身 2 上臂 3 前臂 4 臀胯 5 大腿 6 小腿 7 腳
export const REGIONS = 8;
const BI = Object.fromEntries(BONES.map((b, i) => [b, i]));
export const ROW_TEXELS = BONES.length * 4 + REGIONS;   // 每人一列：骨頭矩陣（4 texel）＋分區顏色

/** 依骨頭權重最大的那根＋位置分區 */
export function regionOf(bone, x, y) {
  if (bone === 'head' || y > 1.45) return 0;
  if (bone === 'foreL' || bone === 'foreR') return y < 0.86 ? 0 : 3;
  if (bone === 'armL' || bone === 'armR') return 2;
  if (bone === 'thighL' || bone === 'thighR') return 5;
  if (bone === 'shinL' || bone === 'shinR') return y < 0.1 ? 7 : 6;
  return y < 0.97 ? 4 : 1;
}

/** 一個人的 8 個分區顏色（第一期的 legs / arms / feet 規則，換成分區上色） */
export function regionColors(look) {
  const { kit, colors } = look;
  const legC = kit.legs === 'skin' ? colors.s : kit.legs === 'shorts' ? colors.b : slotColor(kit.legs || 'b', colors);
  const shinC = kit.legs === 'shorts' ? colors.s : legC;
  const fore = kit.arms === 'short' || kit.arms === 'bare' ? colors.s : colors.t, upper = kit.arms === 'bare' ? colors.s : colors.t;
  const foot = kit.feet === 'bare' ? colors.s : '#2a2622';
  // 穿裙子、長袍的人：腰臀和大腿用那件裙子的顏色，裙頭、開衩不會透出一圈皮膚或別的顏色
  const skirt = (kit.pieces || []).map(splitPiece).find(([id]) => /^(skirt|longskirt|robe|hakama|qipao|kimono|coat)$/.test(id));
  const under = skirt ? slotColor(skirt[1], colors) : null;
  const pelvis = under || legC, thigh = kit.legs === 'skin' && under ? under : legC;
  return [colors.s, colors.t, upper, fore, pelvis, thigh, shinC, foot];
}

// ── 載入素體（GLB）→ { m, f }：geometry 有 position、normal、skinIndex（換成 BONES 順序）、skinWeight、region、color(白) ──
let figP = null;
export function loadFigures(base) {
  if (figP) return figP;
  if (typeof document === 'undefined') return (figP = Promise.resolve(null));
  // 舊引擎頁面（window.THREE 有 public/gltf-loader.js 掛上的 GLTFLoader）用同一份 three 載入，不另載 npm 版
  figP = (T.GLTFLoader ? Promise.resolve({ GLTFLoader: T.GLTFLoader }) : import('three/addons/loaders/GLTFLoader.js')).then(({ GLTFLoader }) => {
    const L = new GLTFLoader(), url = k => new URL(`models/figure-${k}.glb`, base || document.baseURI).href;
    const one = k => new Promise((res, rej) => L.load(url(k), g => res(fromGLTF(g.scene)), undefined, rej));
    return Promise.all([one('m'), one('f')]).then(([m, f]) => ({ m, f }));
  }).catch(err => { console.warn('素體載入失敗，用積木人', err); return null; });
  return figP;
}

/** 從 GLTF 場景取出素體網格，骨頭索引換成 BONES 順序，加上分區 */
export function fromGLTF(scene) {
  let sk = null; scene.updateMatrixWorld(true); scene.traverse(o => { if (o.isSkinnedMesh && !sk) sk = o; });
  if (!sk) throw new Error('GLB 裡沒有蒙皮網格');
  const g = sk.geometry.clone(); g.applyMatrix4(sk.matrixWorld);
  const map = sk.skeleton.bones.map(b => BI[b.name] ?? 0);
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = g.attributes.position.count;
  const idx = new Float32Array(n * 4), wt = new Float32Array(n * 4), reg = new Float32Array(n), col = new Float32Array(n * 3).fill(1);
  for (let i = 0; i < n; i++) {
    let best = 0, bw = -1;
    for (let k = 0; k < 4; k++) { const b = map[si.getComponent(i, k)], w = sw.getComponent(i, k); idx[i * 4 + k] = b; wt[i * 4 + k] = w; if (w > bw) { bw = w; best = b; } }
    reg[i] = regionOf(BONES[best], g.attributes.position.getX(i), g.attributes.position.getY(i));
  }
  // 用目前的 three（T）重建幾何：載入器的 three 版本可能和場景不同
  const out = new T.BufferGeometry();
  const flat = a => { const A = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { A[i * 3] = a.getX(i); A[i * 3 + 1] = a.getY(i); A[i * 3 + 2] = a.getZ(i); } return A; };   // 可能是交錯緩衝
  out.setAttribute('position', new T.BufferAttribute(flat(g.attributes.position), 3));
  out.setAttribute('normal', new T.BufferAttribute(flat(g.attributes.normal), 3));
  if (g.index) out.setIndex(new T.BufferAttribute(Uint32Array.from(g.index.array), 1));
  return finishBody(out, idx, wt, reg, col);
}
function finishBody(g, idx, wt, reg, col) {
  g.setAttribute('skinIndex', new T.BufferAttribute(idx, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(wt, 4));
  g.setAttribute('region', new T.BufferAttribute(reg, 1)); g.setAttribute('color', new T.BufferAttribute(col, 3));
  return g;
}

// ── 權重傳遞：服裝件每個頂點抄最近素體頂點的骨頭權重（Robust Weight Transfer 的最簡版）──
function nearestTransfer(piece, body, limit) {
  const p = piece.attributes.position, b = body.attributes.position, bi = body.attributes.skinIndex.array, bw = body.attributes.skinWeight.array;
  const n = p.count, idx = new Float32Array(n * 4), wt = new Float32Array(n * 4);
  // 依高度分桶加速
  const buckets = new Map(), key = y => Math.round(y * 20);
  for (let j = 0; j < b.count; j++) { const k = key(b.getY(j)); (buckets.get(k) || buckets.set(k, []).get(k)).push(j); }
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = key(y); let best = -1, bd = Infinity;
    for (let d = -2; d <= 2; d++) for (const j of buckets.get(k + d) || []) {
      const dd = (b.getX(j) - x) ** 2 + (b.getY(j) - y) ** 2 + (b.getZ(j) - z) ** 2; if (dd < bd) { bd = dd; best = j; }
    }
    if (best < 0 || (limit && !limit(bi, best))) { idx[i * 4] = BI.torso; wt[i * 4] = 1; continue; }
    for (let c = 0; c < 4; c++) { idx[i * 4 + c] = bi[best * 4 + c]; wt[i * 4 + c] = bw[best * 4 + c]; }
  }
  return [idx, wt];
}
const rigid = (n, bone) => { const idx = new Float32Array(n * 4), wt = new Float32Array(n * 4); for (let i = 0; i < n; i++) { idx[i * 4] = BI[bone]; wt[i * 4] = 1; } return [idx, wt]; };

// 寬袖：從手肘張開到手腕的喇叭袖，跟著前臂動（取代第一期的 armWide 積木手臂）
function sleeveWide() {
  const parts = [-1, 1].map(s => new T.CylinderGeometry(0.05, 0.085, 0.32, 9, 1, true).translate(s * 0.204, 0.99, 0).toNonIndexed());
  const g = new T.BufferGeometry(), n = parts[0].attributes.position.count;
  for (const a of ['position', 'normal']) { const arr = new Float32Array(n * 6); arr.set(parts[0].attributes[a].array); arr.set(parts[1].attributes[a].array, n * 3); g.setAttribute(a, new T.BufferAttribute(arr, 3)); }
  g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 6).fill(1), 3));
  const idx = new Float32Array(n * 8), wt = new Float32Array(n * 8);
  for (let i = 0; i < 2 * n; i++) { idx[i * 4] = i < n ? BI.foreL : BI.foreR; wt[i * 4] = 1; }
  g.setAttribute('skinIndex', new T.BufferAttribute(idx, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(wt, 4));
  return g;
}

const cache = new Map();
/** 某件衣服（或髮型）綁好骨頭的幾何；性別不同素體不同，所以分開快取 */
export function skinnedPiece(kind, id, F, g) {
  const k = kind + ':' + id + ':' + g; if (cache.has(k)) return cache.get(k);
  let geo;
  if (kind === 'sleeve') geo = sleeveWide();
  else {
    const G = geometries(), src = kind === 'h' ? G.hairs[id] : G.pieces[id], P = PIECES[id];
    geo = src.clone(); const n = geo.attributes.position.count;
    let w;
    if (kind === 'h' || P.bone === 'head') w = rigid(n, 'head');
    else if (P.rigid || ['bag', 'backpack', 'handbag', 'parasol', 'apron'].includes(id)) w = rigid(n, P.bone);
    else {
      // 上身的件抄最近素體的權重（領子、背心會跟著肩膀動）；腰以下的長衣、裙子給臀部（不會被雙腿撕開）
      const [idx, wt] = nearestTransfer(geo, F[g], (bi, j) => F[g].attributes.position.getY(j) > 1.0);
      const pos = geo.attributes.position;
      for (let i = 0; i < n; i++) if (pos.getY(i) < 1.0) { idx.fill(0, i * 4, i * 4 + 4); wt.fill(0, i * 4, i * 4 + 4); idx[i * 4] = BI.hips; wt[i * 4] = 1; }
      w = [idx, wt];
    }
    geo.setAttribute('skinIndex', new T.BufferAttribute(w[0], 4)); geo.setAttribute('skinWeight', new T.BufferAttribute(w[1], 4));
  }
  cache.set(k, geo); return geo;
}

/** 素體版的「這個人要畫哪些東西」：[{ key, geo, color }]（color＝null 表示素體，用分區顏色） */
export function dressSkinned(look, F) {
  const { kit, colors } = look, g = kit.g === 'f' ? 'f' : 'm', out = [{ key: 'body-' + g, geo: F[g], color: null }];
  if (kit.arms === 'wide') out.push({ key: 'sleeve:' + g, geo: skinnedPiece('sleeve', 'wide', F, g), color: colors.t });
  let hideHair = false;
  for (const s of piecesOf(kit)) {
    const [id, slot] = splitPiece(s), P = PIECES[id]; if (!P) continue;
    if (P.hideHair) hideHair = true;
    out.push({ key: `p:${id}:${g}`, geo: skinnedPiece('p', id, F, g), color: slotColor(slot, colors) });
  }
  const hair = kit.hair || 'short';
  if (!hideHair && HAIRS[hair]) out.push({ key: 'h:' + hair, geo: skinnedPiece('h', hair, F, 'm'), color: colors.h });
  return out;
}

// ── 著色器：每人一列骨頭貼圖，頂點自己蒙皮 ──
const PARS = /* glsl */`
attribute float aRow; attribute vec4 skinIndex; attribute vec4 skinWeight;
#ifdef FIG_REGION
attribute float region;
#endif
uniform highp sampler2D uFig;
mat4 figBone(float b) { int x = int(b) * 4, y = int(aRow); return mat4(texelFetch(uFig, ivec2(x, y), 0), texelFetch(uFig, ivec2(x + 1, y), 0), texelFetch(uFig, ivec2(x + 2, y), 0), texelFetch(uFig, ivec2(x + 3, y), 0)); }
mat4 figSkin() { return skinWeight.x * figBone(skinIndex.x) + skinWeight.y * figBone(skinIndex.y) + skinWeight.z * figBone(skinIndex.z) + skinWeight.w * figBone(skinIndex.w); }
`;
function patch(shader, tex, { normals = true } = {}) {
  shader.uniforms.uFig = { value: tex };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\n' + PARS)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nmat4 figM = figSkin(); transformed = (figM * vec4(transformed, 1.0)).xyz;');
  if (normals) shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize((figSkin() * vec4(objectNormal, 0.0)).xyz);');
  shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
#ifdef FIG_REGION
vColor.rgb = texelFetch(uFig, ivec2(${BONES.length * 4} + int(region), int(aRow)), 0).rgb;
#endif`);
}
/** 素體／服裝件共用材質（region＝素體用分區顏色） */
export function figureMaterials(tex, region) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  if (region) mat.defines = { FIG_REGION: '' };
  mat.onBeforeCompile = s => patch(s, tex);
  mat.customProgramCacheKey = () => 'fig' + (region ? 'r' : '');
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
  depth.onBeforeCompile = s => patch(s, tex, { normals: false });
  depth.customProgramCacheKey = () => 'figd';
  return { mat, depth };
}

/** 骨頭貼圖：每人一列 */
export function boneTexture(n) {
  const data = new Float32Array(ROW_TEXELS * 4 * Math.max(1, n));
  const tex = new T.DataTexture(data, ROW_TEXELS, Math.max(1, n), T.RGBAFormat, T.FloatType);
  tex.magFilter = tex.minFilter = T.NearestFilter; tex.needsUpdate = true;
  return tex;
}
const inv = Object.fromEntries(BONES.map(b => [b, new T.Matrix4().makeTranslation(-JOINT[b][0], -JOINT[b][1], -JOINT[b][2])]));
const tmp = new T.Matrix4(), colr = new T.Color();
/** 把一個人的骨頭（crowd.js 算好的 B：身體座標或關節座標 → 世界）寫進貼圖第 row 列 */
export function writeBones(tex, row, B, root) {
  const d = tex.image.data, o = row * ROW_TEXELS * 4;
  for (let i = 0; i < BONES.length; i++) {
    const b = BONES[i], m = b === 'hips' ? root : B[b];
    tmp.multiplyMatrices(m, inv[b]); d.set(tmp.elements, o + i * 16);
  }
}
export function writeRegions(tex, row, cols) {
  const d = tex.image.data, o = row * ROW_TEXELS * 4 + BONES.length * 16;
  cols.forEach((c, i) => { colr.set(c); d[o + i * 4] = colr.r; d[o + i * 4 + 1] = colr.g; d[o + i * 4 + 2] = colr.b; d[o + i * 4 + 3] = 1; });
}
