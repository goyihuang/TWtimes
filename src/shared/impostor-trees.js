// 八面體看板樹（octahedral impostors）：街景裡的樹看起來像細緻的立體樹，畫起來卻只要一張卡片。
//
// 做法（構想取自 Kvyverse〈Octahedral Impostors Tutorial in three.js TSL〉，作者以 CC BY 4.0 授權；
// 這裡是依其說明自行改寫成 WebGL／GLSL 版，程式碼不是照抄）：
//   1. 載入場景時，用程式生成一棵細緻的樹（樹幹分枝＋上千片葉叢），從上半球 8×8＝64 個方向各拍一張，
//      拍進一張貼圖（顏色＋法線兩張）。只拍一次，同一種樹所有場景共用，不必下載任何檔案。
//   2. 每棵樹在畫面上只是一張朝向鏡頭的四邊形；著色器依鏡頭方向挑最近的 3 張照片混合，
//      法線貼圖讓樹冠跟著太陽、時刻、天氣受光，陰影也跟著樹形走。
//   3. 沿用原本的 InstancedMesh（位置、旋轉、大小、每棵顏色都不變），年代轉場、拍照、線稿風格照常可用。
//
// 樹種：broad（行道樹，樟樹／欒樹一類的團狀樹冠）、banyan（榕樹，寬冠＋氣根）、palm（大王椰子）。
// 用法：
//   const im = impostorTrees(renderer, T, 'banyan', count);   // 不支援時回傳 null，呼叫端保留原本的樹
//   im.setMatrixAt(i, m4); im.setColorAt(i, col); …
// 樹的原點在樹幹底部，單位公尺；scale 1 時 broad 約 7 m 高、banyan 約 9 m、palm 約 15 m。

import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const N = 8;   // 每邊幾張（8×8＝64 個方向）
export const IMPOSTOR_CREDIT = '八面體看板樹技法：Kvyverse〈Octahedral Impostors Tutorial〉CC BY 4.0（依說明改寫）';
export const TREE_KINDS = ['broad', 'banyan', 'palm'];

// ── 小工具 ──
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const lowEndDevice = () => { try { return matchMedia('(max-width: 760px)').matches || (navigator.hardwareConcurrency || 8) <= 4; } catch { return false; } };
/** 這台裝置能不能用（需要 WebGL2；?trees=box 可強制關掉，方便比較效能） */
export function impostorSupported(renderer) {
  try { if (new URLSearchParams(location.search).get('trees') === 'box') return false; } catch { }
  return !!renderer?.capabilities?.isWebGL2;
}

// ── 葉叢、棕櫚葉貼圖（畫布程序生成，灰階，顏色由頂點色決定）──
function leafTexture(T) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = rng(7);
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * S * 0.36, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d;
    const L = 16 + r() * 16, v = 150 + r() * 105 | 0;
    g.save(); g.translate(x, y); g.rotate(r() * Math.PI * 2); g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath(); g.ellipse(0, 0, L * 0.5, L * 0.22, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = `rgba(60,60,60,.35)`; g.lineWidth = 1; g.beginPath(); g.moveTo(-L * 0.45, 0); g.lineTo(L * 0.45, 0); g.stroke(); g.restore();
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = T.LinearFilter; return t;
}
function frondTexture(T) {
  const W = 128, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), r = rng(3);
  g.strokeStyle = '#cfcfcf'; g.lineWidth = 7; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke();
  // 羽狀小葉：實心細長葉片，斜向葉尖，夠粗才不會在拍照時被削掉
  for (let y = 6; y < H - 4; y += 9) {
    const k = y / H, L = (W / 2 - 2) * Math.sin(Math.min(1, k * 1.1 + 0.08) * Math.PI * 0.92) + 8, v = 160 + r() * 90 | 0;
    g.fillStyle = `rgb(${v},${v},${v})`;
    for (const s of [-1, 1]) { g.save(); g.translate(W / 2, y); g.rotate(s * (0.95 + r() * 0.2)); g.beginPath(); g.ellipse(0, L / 2, 4.2, L / 2, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = T.LinearFilter; return t;
}

// ── 細緻樹的程序生成（只用來拍照，不會進場景）──
function colorize(T, geo, col) { const n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) col(i, a); geo.setAttribute('color', new T.BufferAttribute(a, 3)); return geo; }
function limb(T, a, b, r0, r1, col) {
  const d = new T.Vector3().subVectors(b, a), L = d.length(), g = new T.CylinderGeometry(r1, r0, L, 7, 1, true);
  g.translate(0, L / 2, 0); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z);
  const c = new T.Color(col); return colorize(T, g, (i, arr) => { const k = 0.85 + ((i * 7) % 5) * 0.04; arr.set([c.r * k, c.g * k, c.b * k], i * 3); });
}
// 一叢葉：三張互相交叉的貼圖片；法線用「從樹冠中心往外」，受光才會像一團樹冠而不是一片片紙
function leafCluster(T, p, size, center, col, r, ao) {
  const parts = [];
  for (let k = 0; k < 3; k++) {
    const g = new T.PlaneGeometry(size, size); g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(r() * Math.PI, r() * Math.PI, r() * Math.PI)));
    g.translate(p.x, p.y, p.z);
    const pos = g.attributes.position, nor = g.attributes.normal, out = new T.Vector3();
    for (let i = 0; i < pos.count; i++) { out.set(pos.getX(i), pos.getY(i), pos.getZ(i)).sub(center).multiply(new T.Vector3(1, 1.4, 1)).normalize(); const fn = new T.Vector3(nor.getX(i), nor.getY(i), nor.getZ(i)); out.lerp(fn.multiplyScalar(Math.sign(fn.dot(out)) || 1), 0.25).normalize(); nor.setXYZ(i, out.x, out.y, out.z); }
    const c = new T.Color(col); parts.push(colorize(T, g, (i, arr) => arr.set([c.r * ao, c.g * ao, c.b * ao], i * 3)));
  }
  return parts;
}
function buildTree(T, kind, seed = 1) {
  const r = rng(seed * 977 + kind.length * 31), wood = [], leaves = [], V = (x, y, z) => new T.Vector3(x, y, z);
  const green = (h, s, l) => new T.Color().setHSL(h + (r() - 0.5) * 0.03, s, l * (0.9 + r() * 0.2));
  if (kind === 'palm') {
    // 大王椰子：灰白平滑樹幹（中段微鼓）、綠色冠莖、16 片拱垂羽狀葉
    const H = 12.5, seg = 10; let prev = V(0, 0, 0);
    for (let i = 1; i <= seg; i++) { const y = H * i / seg, k = i / seg, cur = V(Math.sin(k * 1.3) * 0.25, y, 0); const rad = 0.3 + 0.07 * Math.sin(k * Math.PI) - k * 0.04; wood.push(limb(T, prev, cur, rad + 0.01, rad, 0xb9b3a6)); prev = cur; }
    wood.push(limb(T, prev, V(prev.x, H + 2.2, 0), 0.3, 0.26, 0x6f8a3c));
    const top = V(prev.x, H + 2.2, 0), parts = [];
    for (let f = 0; f < 16; f++) {
      const a = f / 16 * Math.PI * 2 + r() * 0.3, up = [1.35, 0.85, 0.35][f % 3] + r() * 0.15, L = 5.2 + r() * 0.8, segs = 9, w = 2.6;
      const pos = [], uv = [], nor = [], col = [], idx = [], c = green(0.26, 0.42, 0.33);
      for (let s = 0; s <= segs; s++) {
        const t = s / segs, ang = up - t * t * 2.2, horiz = Math.cos(ang), d = t * L;
        const cx = top.x + Math.cos(a) * d * horiz, cy = top.y + Math.sin(ang) * d * 0.7 + 0.2, cz = top.z + Math.sin(a) * d * horiz;
        const side = V(-Math.sin(a), 0, Math.cos(a)), ww = w * (0.35 + Math.sin(Math.min(1, t * 1.2) * Math.PI) * 0.65) * 0.5;
        for (const sgn of [-1, 1]) { pos.push(cx + side.x * ww * sgn * 0.8, cy - ww * 0.6, cz + side.z * ww * sgn * 0.8); uv.push(sgn < 0 ? 0 : 1, 1 - t); const n = V(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4).normalize(); nor.push(n.x, n.y, n.z); const ao = 0.75 + t * 0.3; col.push(c.r * ao, c.g * ao, c.b * ao); }
        if (s < segs) { const b = s * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); parts.push(g);
    }
    return { wood: mergeGeometries(wood), leaves: mergeGeometries(parts), map: 'frond' };
  }
  const banyan = kind === 'banyan';
  const trunkH = banyan ? 2.2 : 2.6, crownR = banyan ? [6.2, 2.9, 6.2] : [3.2, 2.7, 3.2], crownY = banyan ? 6.0 : 5.0;
  const center = V(0, crownY, 0);
  wood.push(limb(T, V(0, 0, 0), V(0, trunkH, 0), banyan ? 0.75 : 0.3, banyan ? 0.6 : 0.26, banyan ? 0x6b5d4c : 0x5e4c3b));
  if (banyan) for (let k = 0; k < 5; k++) { const a = k / 5 * 6.28 + r(); wood.push(limb(T, V(Math.cos(a) * 1.0, 0, Math.sin(a) * 1.0), V(Math.cos(a) * 0.35, 1.4, Math.sin(a) * 0.35), 0.28, 0.2, 0x6b5d4c)); }
  // 分枝：主枝往外上方，再分兩次，枝端長葉叢
  const tips = [];
  const grow = (a, dir, len, rad, depth) => {
    const b = a.clone().addScaledVector(dir, len); wood.push(limb(T, a, b, rad, rad * 0.7, banyan ? 0x6b5d4c : 0x5e4c3b));
    if (depth === 0) { tips.push(b); return; }
    const n = depth === 2 ? (banyan ? 7 : 4) : 2;
    for (let i = 0; i < n; i++) {
      const az = (depth === 2 ? i / n * Math.PI * 2 : Math.atan2(dir.z, dir.x) + (i - 0.5) * 1.2) + (r() - 0.5) * 0.6;
      const el = depth === 2 ? (banyan ? 0.25 + r() * 0.25 : 0.7 + r() * 0.3) : 0.35 + r() * 0.5;
      const nd = V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
      grow(b, nd, len * (banyan ? 0.72 : 0.65), rad * 0.62, depth - 1);
    }
  };
  grow(V(0, trunkH * 0.6, 0), V(0, 1, 0), banyan ? 1.6 : 1.4, banyan ? 0.55 : 0.24, 2);
  // 氣根：從主枝垂下的細根
  if (banyan) for (let k = 0; k < 26; k++) { const t = tips[(r() * tips.length) | 0], x = t.x * (0.4 + r() * 0.5), z = t.z * (0.4 + r() * 0.5), y0 = crownY - 1.2 - r(); wood.push(limb(T, V(x, y0, z), V(x + (r() - 0.5) * 0.2, 0.4 + r() * 2.5, z + (r() - 0.5) * 0.2), 0.035, 0.02, 0x7a6a55)); }
  // 葉叢：填滿橢球樹冠，外層多、內層少；內層暗一點（等於烘進環境遮蔽）
  const nClusters = banyan ? 300 : 180, base = banyan ? [0.27, 0.42, 0.24] : [0.24, 0.4, 0.3];
  for (let i = 0; i < nClusters; i++) {
    let p; for (let t = 0; t < 12; t++) { p = V((r() * 2 - 1), (r() * 2 - 1), (r() * 2 - 1)); if (p.lengthSq() < 1) break; }
    const dist = Math.pow(p.length(), 0.5); p.normalize().multiplyScalar(dist);
    // 頂部微隆、底部稍平
    const q = V(p.x * crownR[0], (p.y < 0 ? p.y * 0.75 : p.y) * crownR[1], p.z * crownR[2]).add(center);
    const ao = 0.55 + 0.45 * Math.min(1, dist) * (0.75 + 0.25 * (p.y * 0.5 + 0.5));
    leaves.push(...leafCluster(T, q, (banyan ? 2.2 : 1.9) * (0.8 + r() * 0.4), center, green(...base), r, ao));
  }
  return { wood: mergeGeometries(wood), leaves: mergeGeometries(leaves), map: 'leaf' };
}

// ── 拍照（烘焙）──
const BAKES = new WeakMap();   // renderer → Map(kind → bake)
function hemiDecode(T, gx, gy) {
  const fx = gx * 2 - 1, fy = gy * 2 - 1, px = (fx + fy) / 2, pz = (fy - fx) / 2;
  return new T.Vector3(px, 1 - Math.abs(px) - Math.abs(pz), pz).normalize();
}
function bake(renderer, T, kind) {
  let per = BAKES.get(renderer); if (!per) { per = new Map(); BAKES.set(renderer, per); }
  if (per.has(kind)) return per.get(kind);
  const cell = lowEndDevice() ? 96 : 192, size = cell * N;
  const tree = buildTree(T, kind, 1), tex = tree.map === 'frond' ? frondTexture(T) : leafTexture(T);
  const box = new T.Box3().setFromBufferAttribute(tree.wood.attributes.position).union(new T.Box3().setFromBufferAttribute(tree.leaves.attributes.position));
  const center = box.getCenter(new T.Vector3()); center.x = 0; center.z = 0;
  let R = 0; for (const g of [tree.wood, tree.leaves]) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) R = Math.max(R, Math.hypot(p.getX(i), p.getY(i) - center.y, p.getZ(i))); }
  R *= 1.02;
  const mkRT = () => { const rt = new T.WebGLRenderTarget(size, size, { type: T.UnsignedByteType, depthBuffer: true, samples: 4, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter }); rt.texture.colorSpace = T.NoColorSpace; return rt; };
  const albedo = mkRT(), normal = mkRT();
  // 顏色：不受光（受光交給場景）；法線：物件空間法線打包成 0–1，a＝有沒有東西
  const nrmMat = useMap => new T.ShaderMaterial({
    uniforms: { map: { value: tex } }, side: T.DoubleSide, defines: useMap ? { USE_LEAF: '' } : {},
    vertexShader: 'varying vec3 vN; varying vec2 vUv; void main(){ vN = normal; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform sampler2D map; varying vec3 vN; varying vec2 vUv; void main(){\n#ifdef USE_LEAF\nif (texture2D(map, vUv).a < .5) discard;\n#endif\nvec3 n = normalize(vN);\n#ifndef USE_LEAF\nif (!gl_FrontFacing) n = -n;\n#endif\ngl_FragColor = vec4(n * .5 + .5, 1.); }',
  });
  const woodMesh = new T.Mesh(tree.wood), leafMesh = new T.Mesh(tree.leaves), sc = new T.Scene(); sc.add(woodMesh, leafMesh);
  const pass = [
    [albedo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }), new T.MeshBasicMaterial({ vertexColors: true, map: tex, alphaTest: 0.5, side: T.DoubleSide })],
    [normal, nrmMat(false), nrmMat(true)],
  ];
  const cam = new T.OrthographicCamera(-R, R, R, -R, 0.01, R * 4);
  const prev = { rt: renderer.getRenderTarget(), cc: renderer.getClearColor(new T.Color()), ca: renderer.getClearAlpha(), auto: renderer.autoClear, sm: renderer.shadowMap.autoUpdate };
  renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
  for (const [rt, wm, lm] of pass) {
    woodMesh.material = wm; leafMesh.material = lm;
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(true, true, false);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const F = hemiDecode(T, i / (N - 1), j / (N - 1));
      cam.position.copy(center).addScaledVector(F, R * 2); cam.up.set(0, 1, 0); cam.lookAt(center); cam.updateMatrixWorld();
      rt.viewport.set(i * cell, j * cell, cell, cell); rt.scissor.set(i * cell, j * cell, cell, cell); rt.scissorTest = true;
      renderer.setRenderTarget(rt); renderer.clear(false, true, false); renderer.render(sc, cam);
    }
    rt.scissorTest = false; rt.viewport.set(0, 0, size, size); rt.scissor.set(0, 0, size, size);
  }
  renderer.setRenderTarget(prev.rt); renderer.setClearColor(prev.cc, prev.ca); renderer.autoClear = prev.auto; renderer.shadowMap.autoUpdate = prev.sm;
  for (const [, wm, lm] of pass) { wm.dispose(); lm.dispose(); }
  tree.wood.dispose(); tree.leaves.dispose(); tex.dispose();
  const out = { albedo: albedo.texture, normal: normal.texture, R, cy: center.y, kind, cell };
  per.set(kind, out); return out;
}

// ── 著色器：把每棵樹的四邊形轉成朝向鏡頭的卡片，挑 3 張照片混合 ──
const PARS = /* glsl */`
uniform sampler2D tImpAlb; uniform sampler2D tImpNrm; uniform float uImpR; uniform float uImpCY;
varying vec2 vImpUV0; varying vec2 vImpUV1; varying vec2 vImpUV2;
varying vec2 vImpC0; varying vec2 vImpC1; varying vec2 vImpC2; varying vec3 vImpW;
varying vec3 vImpAx; varying vec3 vImpAy; varying vec3 vImpAz;
`;
const VERT_PARS = PARS + /* glsl */`
vec3 impDecode(vec2 g){ vec2 f = g * 2. - 1.; float px = (f.x + f.y) * .5, pz = (f.y - f.x) * .5; return normalize(vec3(px, 1. - abs(px) - abs(pz), pz)); }
vec2 impUV(vec2 cell, vec3 Ol, vec3 Vl){
  vec3 F = impDecode(cell / ${(N - 1).toFixed(1)});
  vec3 R = normalize(cross(vec3(0., 1., 0.), F)); vec3 U = cross(F, R);
  vec3 P = Ol - Vl * dot(Ol, F) / max(dot(Vl, F), .25);
  return vec2(dot(P, R), dot(P, U)) / (2. * uImpR) + .5;
}
`;
const VERT = /* glsl */`
mat4 impM = modelMatrix;
#ifdef USE_INSTANCING
impM = impM * instanceMatrix;
#endif
vec3 impAx = impM[0].xyz, impAy = impM[1].xyz, impAz = impM[2].xyz;
float impSx = length(impAx), impSy = length(impAy), impSz = length(impAz);
impAx /= impSx; impAy /= impSy; impAz /= impSz;
vec3 impC = (impM * vec4(0., uImpCY, 0., 1.)).xyz;
mat4 impVI = inverse(viewMatrix);
vec3 impV = isOrthographic ? normalize(impVI[2].xyz) : normalize(impVI[3].xyz - impC);
vec3 impVl = vec3(dot(impV, impAx), max(dot(impV, impAy), 0.), dot(impV, impAz));
impVl = normalize(impVl + vec3(0., 1e-4, 0.));
// 方向 → 8×8 格子座標，找所在三角形的 3 張照片與權重
float impS = abs(impVl.x) + abs(impVl.y) + abs(impVl.z);
vec2 impP = impVl.xz / impS;
vec2 impG = clamp(vec2(impP.x - impP.y, impP.x + impP.y) * .5 + .5, 0., 1.) * ${(N - 1).toFixed(1)};
vec2 impCell = min(floor(impG), vec2(${(N - 2).toFixed(1)})); vec2 impF = impG - impCell;
if (impF.x + impF.y < 1.) { vImpC0 = impCell; vImpC1 = impCell + vec2(1., 0.); vImpC2 = impCell + vec2(0., 1.); vImpW = vec3(1. - impF.x - impF.y, impF.x, impF.y); }
else { vImpC0 = impCell + 1.; vImpC1 = impCell + vec2(0., 1.); vImpC2 = impCell + vec2(1., 0.); vImpW = vec3(impF.x + impF.y - 1., 1. - impF.x, 1. - impF.y); }
// 卡片：垂直於視線，大小＝樹的外接球
vec3 impRv = cross(vec3(0., 1., 0.), impV); impRv = length(impRv) < 1e-3 ? normalize(impVI[0].xyz) : normalize(impRv);
vec3 impUv = cross(impV, impRv);
vec2 impCorner = vec2(position.x, position.y - uImpCY) / uImpR;
float impScale = max(impSx, max(impSy, impSz));
vec3 impO = (impRv * impCorner.x + impUv * impCorner.y) * uImpR * impScale;
vec3 impOl = vec3(dot(impO, impAx) / impSx, dot(impO, impAy) / impSy, dot(impO, impAz) / impSz);
vImpUV0 = impUV(vImpC0, impOl, impVl); vImpUV1 = impUV(vImpC1, impOl, impVl); vImpUV2 = impUV(vImpC2, impOl, impVl);
vImpAx = impAx; vImpAy = impAy; vImpAz = impAz;
vec3 transformed = (inverse(impM) * vec4(impC + impO, 1.)).xyz;
`;
const FRAG_PARS = PARS + /* glsl */`
vec4 impTex(sampler2D t, vec2 uv, vec2 cell){
  if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) return vec4(0.);
  return texture2D(t, (cell + uv) / ${N.toFixed(1)});
}
`;
const FRAG_MAP = /* glsl */`
vec4 impA0 = impTex(tImpAlb, vImpUV0, vImpC0), impA1 = impTex(tImpAlb, vImpUV1, vImpC1), impA2 = impTex(tImpAlb, vImpUV2, vImpC2);
float impAlpha = vImpW.x * impA0.a + vImpW.y * impA1.a + vImpW.z * impA2.a;
vec3 impCol = (vImpW.x * impA0.rgb + vImpW.y * impA1.rgb + vImpW.z * impA2.rgb) / max(impAlpha, 1e-3);
#ifdef IMP_CLAY
impCol = vec3(dot(impCol, vec3(.3, .59, .11)) * 1.5 + .25);
#endif
diffuseColor.rgb *= impCol; diffuseColor.a *= impAlpha;
`;
const FRAG_NORMAL = /* glsl */`
float faceDirection = 1.0;
vec4 impN0 = impTex(tImpNrm, vImpUV0, vImpC0), impN1 = impTex(tImpNrm, vImpUV1, vImpC1), impN2 = impTex(tImpNrm, vImpUV2, vImpC2);
vec3 impN = vImpW.x * (impN0.rgb * 2. - impN0.a) + vImpW.y * (impN1.rgb * 2. - impN1.a) + vImpW.z * (impN2.rgb * 2. - impN2.a);
impN = length(impN) < 1e-3 ? vec3(0., 1., 0.) : normalize(impN);
vec3 normal = normalize((viewMatrix * vec4(normalize(impN.x * vImpAx + impN.y * vImpAy + impN.z * vImpAz), 0.)).xyz);
normal = normalize(normal + vec3(0., .35, .45));   // 葉子透光：背光面不會死黑
vec3 nonPerturbedNormal = normal;
`;

// 自身陰影：投影卡片與畫面卡片都在樹中心，會把半棵樹蓋黑；查陰影時把點往太陽方向推一個樹半徑，
// 只吃到建物等外物的陰影
const WORLDPOS = /* glsl */`#include <worldpos_vertex>
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
{ vec3 impG = vec3(directionalShadowMatrix[0][0][2], directionalShadowMatrix[0][1][2], directionalShadowMatrix[0][2][2]); worldPosition.xyz -= normalize(impG) * uImpR * impScale; }
#endif
`;
function patch(sh, B, withNormal) {
  Object.assign(sh.uniforms, { tImpAlb: { value: B.albedo }, tImpNrm: { value: B.normal }, uImpR: { value: B.R }, uImpCY: { value: B.cy } });
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <begin_vertex>', VERT);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS).replace('#include <map_fragment>', FRAG_MAP);
  if (withNormal) {
    sh.vertexShader = sh.vertexShader.replace('#include <worldpos_vertex>', WORLDPOS);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', FRAG_NORMAL);
  }
}

const PROXY = {
  broad: { crown: [3.1, 2.6], cy: 5, trunk: [0.28, 3.2], leaf: 0x4f6b3a, wood: 0x5e4c3b },
  banyan: { crown: [6.2, 2.9], cy: 6, trunk: [0.65, 4.2], leaf: 0x46633a, wood: 0x6b5d4c },
  palm: { crown: [4, 1.3], cy: 14.4, trunk: [0.32, 14.5], leaf: 0x6a8a45, wood: 0xb9b3a6 },
};
/** 匯出前把看板樹換成低模替身，回傳還原函式。roots：Object3D 或陣列 */
export function swapTreesForExport(roots) {
  const done = [];
  for (const root of [].concat(roots || [])) root?.traverse?.(o => { if (o.userData?.impostor && o.userData.proxy && o.visible) done.push(o); });
  const swaps = done.map(o => { const px = o.userData.proxy(); o.parent.add(px); o.visible = false; return [o, px]; });
  return () => { for (const [o, px] of swaps) { px.removeFromParent(); px.geometry.dispose(); px.material.dispose(); px.dispose?.(); o.visible = true; } };
}

/**
 * 建立一組看板樹（InstancedMesh）。renderer：場景的 WebGLRenderer；T：three 命名空間。
 * 不支援（WebGL1、?trees=box）時回傳 null，呼叫端保留原本的樹。
 * opts：roughness（預設 0.9）、shadow（是否投影，預設 true）、clay（白模：顏色改成淺灰）
 */
export function impostorTrees(renderer, T, kind, count, opts = {}) {
  if (!impostorSupported(renderer) || !count) return null;
  let B; try { B = bake(renderer, T, TREE_KINDS.includes(kind) ? kind : 'broad'); } catch (e) { console.warn('看板樹烘焙失敗，改用原本的樹', e); return null; }
  const R = B.R, cy = B.cy;
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute([-R, cy - R, 0, R, cy - R, 0, R, cy + R, 0, -R, cy + R, 0], 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.boundingBox = new T.Box3(new T.Vector3(-R, cy - R, -R), new T.Vector3(R, cy + R, R));
  geo.boundingSphere = new T.Sphere(new T.Vector3(0, cy, 0), R);
  const mat = new T.MeshStandardMaterial({ color: opts.clay ? 0xe4e6e0 : 0xffffff, roughness: opts.roughness ?? 0.9, metalness: 0, alphaTest: 0.5, side: T.DoubleSide });
  if (opts.clay) mat.defines = { IMP_CLAY: '' };
  mat.onBeforeCompile = sh => patch(sh, B, true);
  mat.customProgramCacheKey = () => 'impostor-tree-v1' + (opts.clay ? '-clay' : '');
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, alphaTest: 0.5, side: T.DoubleSide });
  depth.onBeforeCompile = sh => patch(sh, B, false);
  depth.customProgramCacheKey = () => 'impostor-tree-depth-v1';
  const mesh = new T.InstancedMesh(geo, mat, count);
  mesh.customDepthMaterial = depth;
  mesh.castShadow = opts.shadow !== false; mesh.receiveShadow = true;
  mesh.userData.impostor = kind; mesh.name = 'trees-' + kind;
  // 烘好的貼圖由同一個 renderer 共用，網格丟掉時只清自己的幾何與材質
  // 匯出 GLB／搬進片場時用的低模替身（看板樹靠著色器才成形，存成 GLB 會變方片）
  mesh.userData.proxy = () => {
    const P = PROXY[kind] || PROXY.broad, parts = [];
    const crown = new T.IcosahedronGeometry(1, 1); crown.scale(P.crown[0], P.crown[1], P.crown[0]); crown.translate(0, P.cy, 0);
    const trunk = new T.CylinderGeometry(P.trunk[0] * 0.8, P.trunk[0], P.trunk[1], 7); trunk.translate(0, P.trunk[1] / 2, 0);
    for (const [g, c] of [[crown, P.leaf], [trunk, P.wood]]) { g.deleteAttribute('uv'); const col = new T.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); parts.push(g.index ? g.toNonIndexed() : g); }
    const px = new T.InstancedMesh(mergeGeometries(parts), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), mesh.count);
    px.instanceMatrix.copy(mesh.instanceMatrix); if (mesh.instanceColor) px.instanceColor = mesh.instanceColor.clone();
    px.name = mesh.name + '-proxy'; return px;
  };
  const dispose = mesh.dispose?.bind(mesh);
  mesh.dispose = () => { dispose?.(); geo.dispose(); mat.dispose(); depth.dispose(); return mesh; };
  return mesh;
}
