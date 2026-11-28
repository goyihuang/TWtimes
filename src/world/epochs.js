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
import earcut from 'earcut';

const rng = seed => { let s = (seed >>> 0) || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909), s ^= s >>> 16) >>> 0) / 4294967296; };
const inside = (x, z, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };

export async function loadEpochs(id) {
  if (!/^[\w-]+$/.test(id || '')) return null;
  const r = await fetch(`data/epochs/${id}.json`); if (!r.ok) throw new Error(`時代層 ${id} 讀取失敗（${r.status}）`);
  return r.json();
}

/**
 * 依資料建出每個年代的 three 群組。ctx：{ T, toWorld(lng, lat) → [x, z], heightAt(x, z), ex（地形起伏倍率）, label(text, kind) → Sprite }
 * 回傳 { groups: [Group…], rebuild() }：rebuild 在地形圖磚載入更多後重新貼地
 */
export function buildEpochs(def, ctx) {
  const { T } = ctx;
  const groups = def.eras.map(() => { const g = new T.Group(); g.visible = false; return g; });
  const mats = new Map();
  const mat = (color, extra = {}) => { const k = color + JSON.stringify(extra); if (!mats.has(k)) mats.set(k, new T.MeshStandardMaterial({ color, roughness: 0.85, ...extra })); return mats.get(k); };

  function water(L) {
    const pts = L.polygon.map(([lng, lat]) => ctx.toWorld(lng, lat)), y = (L.level ?? 3) * ctx.ex;
    const tri = earcut(pts.flat()), pos = new Float32Array(pts.length * 3);
    pts.forEach(([x, z], i) => pos.set([x, y, z], i * 3));
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(tri); g.computeVertexNormals(); for (let i = 1; i < g.attributes.normal.array.length; i += 3) g.attributes.normal.array[i] = Math.abs(g.attributes.normal.array[i]);
    const m = new T.Mesh(g, mat(L.color || '#4f7a7c', { roughness: 0.15, metalness: 0.05, envMapIntensity: 1.2, side: T.DoubleSide })); m.receiveShadow = true; m.name = 'epoch-water';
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
  const B = { water, wall, gates, settlement, label };

  function build() {
    def.eras.forEach((e, i) => {
      const g = groups[i];
      for (const o of [...g.children]) { g.remove(o); o.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.isSprite) { c.material.map?.dispose(); c.material.dispose(); } }); }
      for (const L of e.layers || []) { const f = B[L.type]; if (f) g.add(f(L)); else console.warn('未知的時代層圖層', L.type); }
    });
  }
  build();
  return { groups, rebuild: build };
}

// 年代之間的連續量（現代建物多少、地表改色）在拖曳時內插；p 為小數年代位置
export function epochMix(def, p) {
  const n = def.eras.length, a = Math.max(0, Math.min(n - 1, Math.floor(p))), b = Math.min(n - 1, a + 1), k = Math.max(0, Math.min(1, p - a));
  const A = def.eras[a], Bq = def.eras[b], lerp = (u, v) => u + (v - u) * k;
  const mA = A.modern ?? 1, mB = Bq.modern ?? 1, lA = A.land?.amount ?? 0, lB = Bq.land?.amount ?? 0;
  return { modern: lerp(mA, mB), land: lerp(lA, lB), tintA: A.land?.tint || Bq.land?.tint || '#8a9a6a', tintB: Bq.land?.tint || A.land?.tint || '#8a9a6a', k, a, b };
}
