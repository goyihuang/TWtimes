// 積木建物工具：用方塊、稜柱、四坡頂、腰折屋頂等程序化零件手工拼建物（不用 AI 生成模型）。
// 同一材質的零件最後合併成一個網格，繪圖次數少。座標單位公尺，y 向上。
// 用法：const k = blockKit(T, MATS, hooks); k.box('wall', w, h, d, x, y, z); …; return k.finish('名稱');
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const keep = ['position', 'normal', 'uv'];
function clean(g) {
  g = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}
// 三角形列表（每 3 點一面）→ 幾何，UV 用世界平面座標（貼圖每 tile 公尺重複）
function tris(pts, tile = 2) {
  const pos = new Float32Array(pts.length * 3), uv = new Float32Array(pts.length * 2);
  pts.forEach((p, i) => { pos.set(p, i * 3); });
  for (let i = 0; i < pts.length; i += 3) {
    const a = new T.Vector3(...pts[i]), b = new T.Vector3(...pts[i + 1]), c = new T.Vector3(...pts[i + 2]);
    const n = new T.Vector3().subVectors(b, a).cross(new T.Vector3().subVectors(c, a)).normalize();
    const up = Math.abs(n.y) > 0.9 ? new T.Vector3(0, 0, 1) : new T.Vector3(0, 1, 0), u = new T.Vector3().crossVectors(up, n).normalize(), v = new T.Vector3().crossVectors(n, u);
    for (let k = 0; k < 3; k++) { const p = new T.Vector3(...pts[i + k]); uv[(i + k) * 2] = p.dot(u) / tile; uv[(i + k) * 2 + 1] = p.dot(v) / tile; }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}

/**
 * MATS：{ 鍵: { color, roughness, metalness, map, glass, wet, emissive, side, transparent, opacity } }
 * hooks.glass：會在夜間發光的材質（窗、招牌）；hooks.wet：雨天變濕的材質
 */
export function blockKit(MATS, hooks = {}) {
  const parts = new Map(), extra = [];
  let frame = new T.Matrix4();   // 目前的局部座標（place() 設定）
  const add = (key, g) => { if (!MATS[key]) throw Error('block-kit 沒有材質 ' + key); g.applyMatrix4(frame); if (!parts.has(key)) parts.set(key, []); parts.get(key).push(clean(g)); return g; };
  const k = {
    /** 之後的零件都放在 (x, y, z) 並繞 y 轉 ry 的局部座標；不帶參數回到原點 */
    place(x = 0, y = 0, z = 0, ry = 0) { frame = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ry), new T.Vector3(1, 1, 1)); return k; },
    /** 方塊：y 為底面高度 */
    box(key, w, h, d, x, y, z, ry = 0) { const g = new T.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y + h / 2, z); add(key, g); return k; },
    /** 圓柱（直立）：y 為底面 */
    cyl(key, r0, r1, h, x, y, z, seg = 12) { const g = new T.CylinderGeometry(r1, r0, h, seg); g.translate(x, y + h / 2, z); add(key, g); return k; },
    /** 橫躺圓柱：軸沿 x（車輪）或 z（鍋爐） */
    cylX(key, r, len, x, y, z, seg = 16) { const g = new T.CylinderGeometry(r, r, len, seg); g.rotateZ(Math.PI / 2); g.translate(x, y, z); add(key, g); return k; },
    cylZ(key, r, len, x, y, z, seg = 16) { const g = new T.CylinderGeometry(r, r, len, seg); g.rotateX(Math.PI / 2); g.translate(x, y, z); add(key, g); return k; },
    /** 兩點之間的梁柱（方截面 w×d） */
    beam(key, a, b, w, d = w) {
      const A = new T.Vector3(...a), B = new T.Vector3(...b), v = B.clone().sub(A), g = new T.BoxGeometry(w, v.length(), d);
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.clone().normalize())); g.translate(...A.lerp(B, 0.5).toArray()); add(key, g); return k;
    },
    /** 斷面在 x-y 平面（pts 為 [x, y] 環），沿 z 擠出 depth，置中在 z0 */
    prism(key, pts, depth, z0 = 0) {
      const g = new T.ExtrudeGeometry(new T.Shape(pts.map(p => new T.Vector2(...p))), { depth, bevelEnabled: false, curveSegments: 1 });
      g.translate(0, 0, z0 - depth / 2); add(key, g); return k;
    },
    /** 斷面在 z-y 平面，沿 x 擠出 */
    prismX(key, pts, len, x0 = 0) {
      const g = new T.ExtrudeGeometry(new T.Shape(pts.map(([z, y]) => new T.Vector2(z, y))), { depth: len, bevelEnabled: false, curveSegments: 1 });
      g.rotateY(Math.PI / 2); g.translate(x0 - len / 2, 0, 0); add(key, g); return k;
    },
    /** 任意三角面（[[x,y,z]…]，每三點一面，雙面材質不必在意方向） */
    tris(key, pts, tile) { add(key, tris(pts, tile)); return k; },
    quad(key, a, b, c, d, tile) { add(key, tris([a, b, c, a, c, d], tile)); return k; },
    /**
     * 四坡頂：底面 w（x）× d（z）在高度 y，屋脊高 h、屋脊長 ridge（預設 w-d，45° 四坡）
     * ridgeAxis 'x' 屋脊沿 x；'z' 沿 z
     */
    hip(key, w, d, h, x, y, z, { ridge, axis = w >= d ? 'x' : 'z', tile = 2 } = {}) {
      const W = w / 2, D = d / 2, P = [];
      if (axis === 'x') {
        const r = Math.max(0, ridge ?? (w - d)) / 2, a = [x - W, y, z - D], b = [x + W, y, z - D], c = [x + W, y, z + D], e = [x - W, y, z + D], r0 = [x - r, y + h, z], r1 = [x + r, y + h, z];
        P.push(e, c, r1, e, r1, r0, b, a, r0, b, r0, r1, a, e, r0, c, b, r1);
      } else {
        const r = Math.max(0, ridge ?? (d - w)) / 2, a = [x - W, y, z - D], b = [x + W, y, z - D], c = [x + W, y, z + D], e = [x - W, y, z + D], r0 = [x, y + h, z - r], r1 = [x, y + h, z + r];
        P.push(c, b, r0, c, r0, r1, a, e, r1, a, r1, r0, e, c, r1, b, a, r0);
      }
      add(key, tris(P, tile)); return k;
    },
    /** 切妻（兩坡）：屋脊沿 axis，山牆兩端三角另給 gableKey（不給就用同材質） */
    gable(key, w, d, h, x, y, z, { axis = 'x', gableKey, tile = 2 } = {}) {
      const W = w / 2, D = d / 2, P = [], G = [];
      if (axis === 'x') {
        const r0 = [x - W, y + h, z], r1 = [x + W, y + h, z];
        P.push([x - W, y, z + D], [x + W, y, z + D], r1, [x - W, y, z + D], r1, r0, [x + W, y, z - D], [x - W, y, z - D], r0, [x + W, y, z - D], r0, r1);
        G.push([x - W, y, z - D], [x - W, y, z + D], r0, [x + W, y, z + D], [x + W, y, z - D], r1);
      } else {
        const r0 = [x, y + h, z - D], r1 = [x, y + h, z + D];
        P.push([x + W, y, z + D], [x + W, y, z - D], r0, [x + W, y, z + D], r0, r1, [x - W, y, z - D], [x - W, y, z + D], r1, [x - W, y, z - D], r1, r0);
        G.push([x - W, y, z + D], [x + W, y, z + D], r1, [x + W, y, z - D], [x - W, y, z - D], r0);
      }
      add(key, tris(P, tile)); add(gableKey || key, tris(G, tile)); return k;
    },
    /** 腰折屋頂（日式「腰折／入母屋」大屋頂的簡化）：下段陡坡內縮 inset 升高 h1，上段緩四坡升高 h2 */
    mansard(key, w, d, h1, h2, inset, x, y, z, opts = {}) {
      const W = w / 2, D = d / 2, w2 = W - inset, d2 = D - inset, y1 = y + h1, P = [];
      const lo = [[x - W, y, z + D], [x + W, y, z + D], [x + W, y, z - D], [x - W, y, z - D]], hi = [[x - w2, y1, z + d2], [x + w2, y1, z + d2], [x + w2, y1, z - d2], [x - w2, y1, z - d2]];
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; P.push(lo[i], lo[j], hi[j], lo[i], hi[j], hi[i]); }
      add(key, tris(P, opts.tile || 2));
      k.hip(key, w2 * 2, d2 * 2, h2, x, y1, z, opts); return k;
    },
    /** 平面貼圖板（招牌、立面圖樣）：面向 +z，mat 為現成材質 */
    panel(material, w, h, x, y, z, ry = 0) {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), material); m.position.set(x, y, z); m.rotation.y = ry;
      m.applyMatrix4(frame); extra.push(m); return m;
    },
    /** 直接放一個現成物件（會套用目前的 place 座標） */
    object(o) { o.applyMatrix4(frame); extra.push(o); return o; },
    finish(name) {
      const grp = new T.Group(); grp.name = name;
      for (const [key, list] of parts) {
        const spec = MATS[key], { glass, wet, ...opts } = spec;
        const m = spec.isMaterial ? spec : new T.MeshStandardMaterial({ roughness: 0.82, ...opts, side: opts.side ?? T.DoubleSide });
        if (glass) { m.emissive = new T.Color(glass === true ? 0xffc887 : glass); m.emissiveIntensity = 0; (hooks.glass || []).push(m); }
        if (wet) (hooks.wet || []).push({ m, rough: m.roughness, color: m.color.clone() });
        const mesh = new T.Mesh(mergeGeometries(list, false), m); mesh.name = name + ':' + key; mesh.castShadow = !spec.transparent; mesh.receiveShadow = true; grp.add(mesh);
      }
      for (const o of extra) { o.traverse?.(c => { if (c.isMesh) { c.castShadow = c.castShadow ?? true; c.receiveShadow = true; } }); grp.add(o); }
      return grp;
    },
  };
  return k;
}

// 畫布貼圖（瀏覽器才有 document；Node 測試時回傳 null）
export function drawTexture(w, h, draw, repeat = [1, 1]) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 8; return t;
}
