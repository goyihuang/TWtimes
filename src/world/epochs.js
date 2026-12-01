// 時代層：把「某地不同年代的樣貌」寫成資料，疊在全臺立體地景（現代底稿）上。
// 新增一個年代只要在 public/data/epochs/<id>.json 加一筆，不必寫程式。格式見 docs/epochs.md。
//
// 每個年代：
//   { id, year, name, en, story, evidence: [[項目, A|B|C, 依據]],
//     modern: 0–1（現代建物、道路、樹、地名顯示多少；0 = 全收起），
//     land: { tint: '#色碼', amount: 0–1 }（地表改色：把現代土地利用的灰色洗成水田、荒野的顏色），
//     mood: { hour, weather }（選配：切到這個年代時的時刻天氣），
//     view: { ll: [緯度, 經度], d, pt, hd }（選配：故事模式的鏡位），
//     layers: [圖層…] }
// 圖層 type：
//   water      { polygon: [[經度, 緯度]…], level: 公尺, color }          湖、潟湖、舊河道：水面平放在 level，地形高於水面處自然露出
//   wall       { path: [[經度, 緯度]…], closed, height, width, color }   城牆、堤防、鐵道路堤
//   gates      { points: [{ at: [經度, 緯度], name }], size, color, roof } 城門、砲台、廟宇等單點建物（帶名稱標籤）
//   settlement { polygon, count, seed, size: [最小, 最大], height: [最小, 最大], wall, roof }  聚落：在範圍內散布低矮房舍
//   label      { at: [經度, 緯度], text, kind: 'city'|'town'|'village'|'water' }
// 街區尺度（車站、廣場）另有：
//   model      { url, at, rot, scale, name }          以公尺建模的 glTF 地標（原點在輪廓中心、正面朝本地 -z），rot 為長軸方位（度，由東往北）
//   buildings  { items: [{ at, size: [寬, 深, 高], rot, lift, name, wall, roof }], wall, roof, roofType: 'flat'|'hip', floor }  單棟量體，牆面自動畫窗
//   surface    { polygon | ellipse: { at, r: [長, 短], rot } | hexes: { at, r, list: [[du, dv]…], rot }, color, lift }   貼地鋪面：廣場、草地、水池
//   road       { path, width, color, lift }           貼地帶狀：道路、鐵軌、月台
//   trees      { points | polygon+count+seed, size }  行道樹
//   statue     { at, height, color, name }            銅像（基座＋人像）
//   scaffold   { at, size: [長, 深, 高], rot, step }  施工鷹架（格狀線框）
// 年代另可給 clear: [{ at, size: [長, 深], rot }]：這個年代把矩形內的現代建物與樹收起來（換成自建模型時避免重疊）。
// 檔案頂層 shared: [圖層…]：每個年代都在、不參與轉場的常駐物件（例如各代都保留的站房）。
import earcut from 'earcut';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const rng = seed => { let s = (seed >>> 0) || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909), s ^= s >>> 16) >>> 0) / 4294967296; };
const inside = (x, z, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };

export async function loadEpochs(id) {
  if (!/^[\w-]+$/.test(id || '')) return null;
  const r = await fetch(`data/epochs/${id}.json`); if (!r.ok) throw new Error(`時代層 ${id} 讀取失敗（${r.status}）`);
  return r.json();
}

// 先載入所有 model 圖層用到的 glTF（建群組時同步取用）
const models = new Map();
export async function loadEpochModels(def) {
  const urls = new Set(); for (const L of [...(def.shared || []), ...def.eras.flatMap(e => e.layers || [])]) if (L.type === 'model') urls.add(L.url);
  const loader = new GLTFLoader();
  await Promise.all([...urls].filter(u => !models.has(u)).map(u => loader.loadAsync(u).then(g => models.set(u, g.scene)).catch(err => console.warn('時代層模型載入失敗', u, err))));
}
// 方位：rot（度，由東往北）→ three 的 rotation.y（世界 x 向東、z 向南）
const rotY = deg => (deg || 0) * Math.PI / 180;

/**
 * 依資料建出每個年代的 three 群組。ctx：{ T, toWorld(lng, lat) → [x, z], heightAt(x, z), ex（地形起伏倍率）, label(text, kind) → Sprite }
 * 回傳 { groups: [Group…], rebuild() }：rebuild 在地形圖磚載入更多後重新貼地
 */
export function buildEpochs(def, ctx) {
  const { T } = ctx;
  const groups = def.eras.map(() => { const g = new T.Group(); g.visible = false; return g; });
  const shared = new T.Group(); shared.name = 'epoch-shared';
  const mats = new Map();
  const mat = (color, extra = {}) => { const k = color + JSON.stringify(extra); if (!mats.has(k)) mats.set(k, new T.MeshStandardMaterial({ color, roughness: 0.85, ...extra })); return mats.get(k); };

  function water(L) {
    const pts = L.polygon.map(([lng, lat]) => ctx.toWorld(lng, lat)), y = (L.level ?? 3) * ctx.ex;
    const tri = earcut(pts.flat()), pos = new Float32Array(pts.length * 3);
    pts.forEach(([x, z], i) => pos.set([x, y, z], i * 3));
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(tri); g.computeVertexNormals(); for (let i = 1; i < g.attributes.normal.array.length; i += 3) g.attributes.normal.array[i] = Math.abs(g.attributes.normal.array[i]);
    const m = new T.Mesh(g, mat(L.color || '#4f7a7c', { roughness: 0.15, metalness: 0.05, envMapIntensity: 1.2, side: T.DoubleSide })); m.receiveShadow = true; m.name = 'epoch-water'; ctx.water?.(m.material);   // 主程式可替水面加波紋（water.js）
    return m;
  }
  function wall(L) {
    const g = new T.Group(), h = (L.height ?? 5), w = L.width ?? 4, m = mat(L.color || '#8f8576'), cap = mat(L.cap || '#6e665a');
    const pts = L.path.map(([lng, lat]) => ctx.toWorld(lng, lat)); if (L.closed) pts.push(pts[0]);
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(len / 40));
      for (let j = 0; j < n; j++) {
        // 每 40 m 一段，各自貼地（地形起伏時不會懸空）
        const a = j / n, b = (j + 1) / n, xa = x0 + (x1 - x0) * a, za = z0 + (z1 - z0) * a, xb = x0 + (x1 - x0) * b, zb = z0 + (z1 - z0) * b;
        const cx = (xa + xb) / 2, cz = (za + zb) / 2, gy = Math.min(ctx.heightAt(xa, za), ctx.heightAt(xb, zb), ctx.heightAt(cx, cz));
        const seg = new T.Mesh(new T.BoxGeometry(len / n + w * 0.5, h + 2, w), m); seg.position.set(cx, gy + (h + 2) / 2 - 2, cz); seg.rotation.y = -Math.atan2(zb - za, xb - xa);
        seg.castShadow = seg.receiveShadow = true; g.add(seg);
        // 雉堞（城垛）
        const top = new T.Mesh(new T.BoxGeometry(len / n + w * 0.5, 0.9, w * 0.35), cap); top.position.set(cx, gy + h + 0.45, cz); top.rotation.y = seg.rotation.y;
        top.translateZ(w * 0.33); top.castShadow = true; g.add(top);
      }
    }
    return g;
  }
  function gates(L) {
    const g = new T.Group(), s = L.size ?? 14, base = mat(L.color || '#a39a88'), roof = mat(L.roof || '#5b4a3c'), hall = mat(L.hall || '#9a4a35');
    for (const p of L.points) {
      const [x, z] = ctx.toWorld(...p.at), y = ctx.heightAt(x, z), k = new T.Group(); k.position.set(x, y, z); k.rotation.y = (p.rot || 0) * Math.PI / 180;
      const b = new T.Mesh(new T.BoxGeometry(s, s * 0.55, s * 0.8), base); b.position.y = s * 0.275;
      const h = new T.Mesh(new T.BoxGeometry(s * 0.7, s * 0.32, s * 0.5), hall); h.position.y = s * 0.71;
      const r = new T.Mesh(new T.ConeGeometry(s * 0.62, s * 0.34, 4, 1), roof); r.position.y = s * 1.04; r.rotation.y = Math.PI / 4; r.scale.set(1.1, 1, 0.8);
      for (const o of [b, h, r]) { o.castShadow = o.receiveShadow = true; k.add(o); }
      if (p.name) { const sp = ctx.label(p.name, 'village'); sp.position.set(0, s * 1.5, 0); k.add(sp); }
      g.add(k);
    }
    return g;
  }
  function settlement(L) {
    const poly = L.polygon.map(([lng, lat]) => ctx.toWorld(lng, lat)), r = rng(L.seed || 7), n = L.count ?? 120;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const [smin, smax] = L.size || [6, 12], [hmin, hmax] = L.height || [3, 5];
    const body = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat(L.wall || '#d8ccb4'), n);
    const top = new T.InstancedMesh(new T.ConeGeometry(0.74, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0), mat(L.roof || '#7a5040'), n);
    const m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), ang = (L.angle || 0) * Math.PI / 180;
    let k = 0;
    for (let tries = 0; k < n && tries < n * 30; tries++) {
      const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (!inside(x, z, poly)) continue;
      const w = smin + r() * (smax - smin), d = w * (0.55 + r() * 0.5), h = hmin + r() * (hmax - hmin), y = ctx.heightAt(x, z) - 0.3;
      q.setFromAxisAngle(up, ang + (r() < 0.8 ? 0 : Math.PI / 2) + (r() - 0.5) * 0.15);
      body.setMatrixAt(k, m4.compose(new T.Vector3(x, y, z), q, new T.Vector3(w, h, d)));
      top.setMatrixAt(k, m4.compose(new T.Vector3(x, y + h, z), q, new T.Vector3(w * 1.05, h * 0.55, d * 1.1)));
      k++;
    }
    body.count = top.count = k; body.castShadow = top.castShadow = true; body.receiveShadow = true;
    body.computeBoundingSphere(); top.computeBoundingSphere();
    const g = new T.Group(); g.add(body, top); return g;
  }
  function label(L) { const [x, z] = ctx.toWorld(...L.at), sp = ctx.label(L.text, L.kind || 'town'); sp.position.set(x, ctx.heightAt(x, z) + (L.lift ?? 30), z); return sp; }
  const at = (ll, lift = 0) => { const [x, z] = ctx.toWorld(...ll); return [x, ctx.heightAt(x, z) + lift, z]; };
  function model(L) {
    const src = models.get(L.url), g = new T.Group(); if (!src) return g;
    const o = src.clone(true); o.traverse(c => { if (c.isMesh) c.castShadow = c.receiveShadow = true; });
    const [x, y, z] = at(L.at, L.lift || 0); g.position.set(x, y, z); g.rotation.y = rotY(L.rot); if (L.scale) g.scale.setScalar(L.scale);
    g.add(o); g.name = 'epoch-model';
    if (L.name) { const sp = ctx.label(L.name, 'village'); sp.position.set(0, L.labelLift ?? 40, 0); g.add(sp); }
    return g;
  }
  // 牆面窗格貼圖（每層 3.4 m；UV 以公尺計）
  const winTex = new Map();
  function windows(wall, kind) {
    const key = wall + kind; if (winTex.has(key)) return winTex.get(key);
    const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d');
    x.fillStyle = wall; x.fillRect(0, 0, 64, 64);
    if (kind === 'shop') { x.fillStyle = 'rgba(30,26,22,.78)'; x.fillRect(6, 18, 52, 30); x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(6, 52, 52, 4); }
    else if (kind === 'glass') { x.fillStyle = 'rgba(40,58,70,.85)'; x.fillRect(0, 10, 64, 46); x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(30, 10, 2, 46); }
    else if (kind !== 'none') { x.fillStyle = 'rgba(32,34,36,.72)'; x.fillRect(14, 16, 36, 30); x.fillStyle = 'rgba(255,255,255,.22)'; x.fillRect(14, 48, 36, 3); x.fillRect(31, 16, 2, 30); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 16;
    const m = new T.MeshStandardMaterial({ map: t, roughness: 0.85 }); winTex.set(key, m); return m;
  }
  function boxUV(geo, w, h, d, bay, floor) {
    const uv = geo.attributes.uv; // 面順序 +x,-x,+y,-y,+z,-z，每面 4 點
    const span = [d, d, w, w, w, w], tall = [h, h, d, d, h, h];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * span[f] / bay, uv.getY(i) * tall[f] / floor); }
    uv.needsUpdate = true; return geo;
  }
  function buildings(L) {
    const g = new T.Group();
    for (const it of L.items) {
      const [w, d, h] = it.size, wall = it.wall || L.wall || '#cfc6b4', roofC = it.roof || L.roof || '#6e6258', kind = it.face || L.face || 'win', floor = L.floor || 3.4;
      const [x, y, z] = at(it.at, it.lift || 0), k = new T.Group(); k.position.set(x, y - (it.lift ? 0 : 0.3), z); k.rotation.y = rotY(it.rot ?? L.rot);
      const wm = windows(wall, kind), rm = mat(roofC);
      const body = new T.Mesh(boxUV(new T.BoxGeometry(w, h, d), w, h, d, it.bay || 3.6, floor).translate(0, h / 2, 0), [wm, wm, rm, rm, wm, wm]);
      body.castShadow = body.receiveShadow = true; k.add(body);
      const rt = it.roofType || L.roofType || 'flat';
      if (rt === 'hip' || rt === 'gable') {
        const rh = Math.min(w, d) * (rt === 'hip' ? 0.32 : 0.4), r = new T.Mesh(new T.ConeGeometry(0.7071, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0), rm);
        r.scale.set(w * 1.08, rh, d * 1.12); r.position.y = h; r.castShadow = true; k.add(r);
      } else if (rt === 'canopy') { body.material = [rm, rm, rm, rm, rm, rm]; }
      if (it.sign) { const sp = ctx.label(it.sign, 'village'); sp.position.set(0, h + 4, 0); k.add(sp); }
      if (it.name) { const sp = ctx.label(it.name, 'village'); sp.position.set(0, h + (it.labelLift ?? 6), 0); k.add(sp); }
      g.add(k);
    }
    return g;
  }
  // 貼地鋪面：polygon（[經度, 緯度]）或 ellipse／hexes（公尺，繞中心旋轉）
  function flat(pts, y, color, extra = {}) {
    const tri = earcut(pts.flat()), pos = new Float32Array(pts.length * 3); pts.forEach(([x, z], i) => pos.set([x, y, z], i * 3));
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setIndex(tri); geo.computeVertexNormals();
    const n = geo.attributes.normal.array; for (let i = 0; i < n.length; i += 3) { n[i] = 0; n[i + 1] = 1; n[i + 2] = 0; }
    const m = new T.Mesh(geo, mat(color, { side: T.DoubleSide, envMapIntensity: 0.3, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, ...extra })); m.receiveShadow = true; m.renderOrder = 3; return m;
  }
  function ring(cx, cz, rx, rz, rot, n = 48, phase = 0) { const c = Math.cos(rot), s = Math.sin(rot), out = []; for (let i = 0; i < n; i++) { const a = phase + i / n * Math.PI * 2, u = Math.cos(a) * rx, v = Math.sin(a) * rz; out.push([cx + u * c + v * s, cz - u * s + v * c]); } return out; }
  function surface(L) {
    const lift = L.lift ?? 0.12, extra = L.water ? { roughness: 0.1, metalness: 0.1 } : {};
    if (L.polygon) { const pts = L.polygon.map(ll => ctx.toWorld(...ll)), cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length; return flat(pts, ctx.heightAt(cx, cz) + lift, L.color || '#b8ad98', extra); }
    if (L.ellipse) { const [x, y, z] = at(L.ellipse.at, lift); return flat(ring(x, z, L.ellipse.r[0], L.ellipse.r[1] ?? L.ellipse.r[0], rotY(L.ellipse.rot)), y, L.color || '#6f8f4f', extra); }
    if (L.hexes) {
      const g = new T.Group(), [x, y, z] = at(L.hexes.at, lift), r = rotY(L.hexes.rot), c = Math.cos(r), s = Math.sin(r);
      for (const [du, dv] of L.hexes.list) { const hx = x + du * c + dv * s, hz = z - du * s + dv * c; g.add(flat(ring(hx, hz, L.hexes.r, L.hexes.r, r, 6, Math.PI / 6), y, L.color || '#6aa0b0', extra)); if (L.rim) g.add(flat(ring(hx, hz, L.hexes.r + 0.5, L.hexes.r + 0.5, r, 6, Math.PI / 6), y - 0.04, L.rim)); }
      return g;
    }
    return new T.Group();
  }
  function road(L) {
    const pts = L.path.map(ll => ctx.toWorld(...ll)), hw = (L.width ?? 8) / 2, lift = L.lift ?? 0.1, pos = [], idx = [];
    pts.forEach(([x, z], i) => {
      const [xa, za] = pts[Math.max(0, i - 1)], [xb, zb] = pts[Math.min(pts.length - 1, i + 1)], dx = xb - xa, dz = zb - za, l = Math.hypot(dx, dz) || 1, nx = -dz / l * hw, nz = dx / l * hw, y = ctx.heightAt(x, z) + lift;
      pos.push(x + nx, y, z + nz, x - nx, y, z - nz); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    });
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const n = geo.attributes.normal.array; for (let i = 0; i < n.length; i += 3) { n[i] = 0; n[i + 1] = 1; n[i + 2] = 0; }
    const m = new T.Mesh(geo, mat(L.color || '#6b6a64', { side: T.DoubleSide, envMapIntensity: 0.3, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 })); m.receiveShadow = true; m.renderOrder = 4; return m;
  }
  function trees(L) {
    let pts = (L.points || []).map(ll => ctx.toWorld(...ll));
    if (L.polygon) { const poly = L.polygon.map(ll => ctx.toWorld(...ll)), r = rng(L.seed || 5); let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } for (let t = 0; pts.length < (L.count ?? 20) && t < 4000; t++) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (inside(x, z, poly)) pts.push([x, z]); } }
    if (L.line) { const a = ctx.toWorld(...L.line[0]), b = ctx.toWorld(...L.line[1]), n = L.count ?? 8; for (let i = 0; i < n; i++) { const k = n === 1 ? 0.5 : i / (n - 1); pts.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); } }
    const n = pts.length, s = L.size ?? 1, r = rng((L.seed || 5) + 1);
    const crown = new T.InstancedMesh(new T.IcosahedronGeometry(2.4, 1).scale(1, L.palm ? 0.5 : 0.9, 1).translate(0, L.palm ? 7 : 4.6, 0), mat(L.color || '#4f6b3a', { flatShading: true }), n);
    const trunk = new T.InstancedMesh(new T.CylinderGeometry(0.16, 0.24, L.palm ? 7 : 3.4, 6).translate(0, L.palm ? 3.5 : 1.7, 0), mat('#5a4a3a'), n), m4 = new T.Matrix4(), q = new T.Quaternion();
    pts.forEach(([x, z], i) => { const k = s * (0.8 + r() * 0.4); m4.compose(new T.Vector3(x, ctx.heightAt(x, z) - 0.2, z), q.setFromAxisAngle(new T.Vector3(0, 1, 0), r() * 6), new T.Vector3(k, k, k)); crown.setMatrixAt(i, m4); trunk.setMatrixAt(i, m4); });
    crown.castShadow = trunk.castShadow = true; crown.computeBoundingSphere(); trunk.computeBoundingSphere(); const g = new T.Group(); g.add(crown, trunk); return g;
  }
  function statue(L) {
    const g = new T.Group(), [x, y, z] = at(L.at), h = L.height ?? 7, stone = mat(L.base || '#e4e0d6'), bronze = mat(L.color || '#3b3a36', { metalness: 0.4, roughness: 0.5 });
    const parts = [[new T.BoxGeometry(3.2, 0.8, 3.2), stone, 0.4], [new T.BoxGeometry(1.8, h * 0.55, 1.8), stone, 0.8 + h * 0.275], [new T.CylinderGeometry(0.42, 0.55, h * 0.32, 10), bronze, 0.8 + h * 0.55 + h * 0.16], [new T.SphereGeometry(0.34, 10, 8), bronze, 0.8 + h * 0.87 + 0.3]];
    for (const [geo, m, py] of parts) { const o = new T.Mesh(geo, m); o.position.y = py; o.castShadow = o.receiveShadow = true; g.add(o); }
    g.position.set(x, y, z); if (L.name) { const sp = ctx.label(L.name, 'village'); sp.position.set(0, h + 4, 0); g.add(sp); }
    return g;
  }
  function scaffold(L) {
    const [x, y, z] = at(L.at), [len, dep, hgt] = L.size, st = L.step || 4, pos = [];
    const xs = [], zs = [], ys = []; for (let u = -len / 2; u <= len / 2 + 0.01; u += st) xs.push(u); for (let v = -dep / 2; v <= dep / 2 + 0.01; v += st) zs.push(v); for (let h = 0; h <= hgt + 0.01; h += st * 0.75) ys.push(h);
    // 外圍四面與頂面的格線（內部留空，免得整片糊掉）
    for (const h of ys) { for (const v of [zs[0], zs.at(-1)]) pos.push(xs[0], h, v, xs.at(-1), h, v); for (const u of [xs[0], xs.at(-1)]) pos.push(u, h, zs[0], u, h, zs.at(-1)); }
    for (const u of xs) for (const v of [zs[0], zs.at(-1)]) pos.push(u, 0, v, u, hgt, v);
    for (const v of zs) for (const u of [xs[0], xs.at(-1)]) pos.push(u, 0, v, u, hgt, v);
    for (let i = 0; i < xs.length - 1; i += 2) for (const v of [zs[0], zs.at(-1)]) pos.push(xs[i], 0, v, xs[i + 1], hgt * 0.5, v);
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    const o = new T.LineSegments(geo, new T.LineBasicMaterial({ color: L.color || '#9aa3a8', transparent: true, opacity: 0.75 }));
    o.position.set(x, y, z); o.rotation.y = rotY(L.rot); return o;
  }
  const B = { water, wall, gates, settlement, label, model, buildings, surface, road, trees, statue, scaffold };

  function build() {
    for (const o of [...shared.children]) { shared.remove(o); }
    for (const L of def.shared || []) { const f = B[L.type]; if (f) shared.add(f(L)); }
    def.eras.forEach((e, i) => {
      const g = groups[i];
      for (const o of [...g.children]) { g.remove(o); o.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.isSprite) { c.material.map?.dispose(); c.material.dispose(); } }); }
      for (const L of e.layers || []) { const f = B[L.type]; if (f) g.add(f(L)); else console.warn('未知的時代層圖層', L.type); }
    });
  }
  build();
  return { groups, shared, rebuild: build };
}

// 所有年代用到的清空區（不重複，最多 8 個）
export function clearRects(def) {
  const out = [], seen = new Set();
  for (const e of def.eras) for (const c of e.clear || []) { const k = JSON.stringify(c); if (!seen.has(k) && out.length < 8) { seen.add(k); out.push(c); } }
  return out;
}
// 年代之間的連續量（現代建物多少、地表改色）在拖曳時內插；p 為小數年代位置
export function epochMix(def, p) {
  const n = def.eras.length, a = Math.max(0, Math.min(n - 1, Math.floor(p))), b = Math.min(n - 1, a + 1), k = Math.max(0, Math.min(1, p - a));
  const A = def.eras[a], Bq = def.eras[b], lerp = (u, v) => u + (v - u) * k;
  const mA = A.modern ?? 1, mB = Bq.modern ?? 1, lA = A.land?.amount ?? 0, lB = Bq.land?.amount ?? 0;
  const has = (e, c) => (e.clear || []).some(x => JSON.stringify(x) === JSON.stringify(c)) ? 1 : 0;
  const clear = clearRects(def).map(c => lerp(has(A, c), has(Bq, c)));
  // 水面：有 water 圖層的年代，地形在水位附近往下壓（避免平原與水面幾乎同高時互相閃爍）
  const wl = e => (e.layers || []).find(L => L.type === 'water'), wA = wl(A), wB = wl(Bq);
  const water = { level: (wA || wB)?.level ?? 0, amount: lerp(wA ? 1 : 0, wB ? 1 : 0) };
  return { water, clear, modern: lerp(mA, mB), land: lerp(lA, lB), tintA: A.land?.tint || Bq.land?.tint || '#8a9a6a', tintB: Bq.land?.tint || A.land?.tint || '#8a9a6a', k, a, b };
}
