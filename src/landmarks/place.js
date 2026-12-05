// 把登記的地標放進現代街景：對位（OSM 同名建物或經緯度）、建模、移除腳印內重疊的 OSM 方塊。
import * as T from 'three';
import { LANDMARKS } from './registry.js';
import { BUILDERS } from './models.js';
import { createKit } from './kit.js';
import { projector } from '../streetscape/osm.js';
import { obbOf } from '../streetscape/roofs.js';
import { modelSites, footprintsOf, loadSiteModel } from '../sites/index.js';

const ringOf = pts => { const p = pts.slice(); const a = p[0], b = p[p.length - 1]; if (p.length > 2 && a[0] === b[0] && a[1] === b[1]) p.pop(); return p; };
const area = pts => { let s = 0; for (let i = 0; i < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length]; s += ax * bz - bx * az; } return Math.abs(s / 2); };
const centroid = pts => { let x = 0, z = 0; for (const p of pts) { x += p[0]; z += p[1]; } return [x / pts.length, z / pts.length]; };
function inside([x, z], pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
const headingDir = h => [Math.sin(h * Math.PI / 180), -Math.cos(h * Math.PI / 180)]; // x 東、z 南

// 找 OSM 同名建物（取面積最大的一筆）
export function matchWay(ways, names) {
  let best = null;
  for (const w of ways) {
    const t = w.tags; if (!(t.building || t['building:part'])) continue;
    if (!names.includes(t.name) && !names.includes(t['name:zh'])) continue;
    const a = area(ringOf(w.pts)); if (!best || a > best.a) best = { w, a };
  }
  return best?.w || null;
}

// 決定位置與旋轉：回傳 { x, z, rotY, fit:{len,wid}|null, how }
// 找座標附近最高、腳印不大的建物或分件（台北 101 的塔身分件沒有名字）
export function tallestNear(ways, x0, z0, { maxArea = 6000, within = 150 } = {}) {
  let best = null;
  for (const w of ways) {
    const t = w.tags; if (!(t.building || t['building:part'])) continue;
    if (Number(t.min_height) > 0 || Number(t['building:min_level']) > 0) continue;
    const h = Number(t.height) || 0; if (!h) continue;
    const r = ringOf(w.pts), c = centroid(r); if (Math.hypot(c[0] - x0, c[1] - z0) > within || area(r) > maxArea) continue;
    if (!best || h > best.h) best = { w, h };
  }
  return best?.w || null;
}

export function locate(L, ways, P) {
  let w = L.names?.length === 0 ? null : matchWay(ways, L.names || [L.name]);
  if (!w && L.tallest && P && Number.isFinite(L.lat)) { const [x, z] = P(L.lat, L.lng); w = tallestNear(ways, x, z, L.tallest); }
  const want = headingDir(L.heading ?? 180);
  if (w) {
    const o = obbOf(ringOf(w.pts));
    if (o.len < 400) {
      // 正面朝向：外接矩形四個軸向中最接近 heading 的一個
      let best = null;
      for (let k = 0; k < 4; k++) { const a = o.ang + k * Math.PI / 2, d = [Math.cos(a), Math.sin(a)], dot = d[0] * want[0] + d[1] * want[1]; if (!best || dot > best.dot) best = { dot, d, k }; }
      const long = best.k % 2 === 1; // 正面方向垂直長邊 → 立面沿長邊
      return { x: o.cx, z: o.cz, rotY: Math.atan2(best.d[0], best.d[1]), fit: { L: long ? o.len : o.wid, W: long ? o.wid : o.len }, how: 'OSM', way: w };
    }
  }
  if (!P || !Number.isFinite(L.lat)) return null;
  const [x, z] = P(L.lat, L.lng);
  return { x, z, rotY: Math.atan2(want[0], want[1]), fit: null, how: '座標' };
}

export function placeLandmarks(data, { origin, radius = 350, clay = false, landmarks = true, list } = {}) {
  const placed = [];
  if (!landmarks) return { placed };
  const P = origin ? projector(origin[0], origin[1]) : null;
  for (const L of list || LANDMARKS) {
    const build = BUILDERS[L.builder]; if (!build) continue;
    const at = locate(L, data.ways, P); if (!at) continue;
    if (Math.hypot(at.x, at.z) > radius * 1.25) continue;
    if (L.fit && !at.fit) continue; // 依腳印縮放的地標一定要有 OSM 腳印
    const kit = createKit({ clay });
    const params = { ...(L.params || {}), ...(L.fit && at.fit ? { L: Math.max(20, at.fit.L - 14), W: Math.max(16, at.fit.W - 14) } : {}) };
    const res = build(kit, params);
    const { group, mats, night } = kit.finish(L.id);
    group.position.set(at.x, 0, at.z); group.rotation.y = at.rotY; group.userData.landmark = L.id;
    const c = Math.cos(at.rotY), s = Math.sin(at.rotY);
    const ring = res.footprint.map(([x, z]) => [at.x + x * c + z * s, at.z - x * s + z * c]);
    // 腳印內的 OSM 建物（含同名那筆、它的分件）一律隱藏
    for (const w of data.ways) {
      const t = w.tags; if (!(t.building || t['building:part'])) continue;
      if (w === at.way || inside(centroid(ringOf(w.pts)), ring)) w.landmark = L.id;
    }
    placed.push({ id: L.id, name: L.name, group, mats, night, ring, height: res.height, x: at.x, z: at.z, how: at.how, grade: L.grade || 'C', credit: (L.sources || []).join('；') });
  }
  // 地點共用資產（與 3D 年代場景同一個模型，例如臺南驛、臺中驛）：位置、方位照該場景的登記，不靠 OSM 猜
  if (P && !list) for (const site of modelSites()) {
    const pose = site.geo.worldPose(P); if (Math.hypot(pose.cx, pose.cz) > radius * 1.25) continue;
    const c = Math.cos(pose.rotY), s = Math.sin(pose.rotY);
    const rings = footprintsOf(site).map(fp => fp.map(([x, z]) => [pose.x + x * c + z * s, pose.z - x * s + z * c]));
    for (const w of data.ways) {
      const t = w.tags; if (!(t.building || t['building:part'])) continue;
      const r = ringOf(w.pts); if (r.length < 3) continue;
      // 腳印中心在外框內、或一半以上的頂點在外框內（OSM 把站房拆成好幾段時）
      if (rings.some(ring => inside(centroid(r), ring) || r.filter(p => inside(p, ring)).length * 2 >= r.length)) w.landmark = site.id;
    }
    const group = new T.Group(); group.position.set(pose.x, 0, pose.z); group.rotation.y = pose.rotY; group.userData.landmark = site.id; group.userData.site = site.id;
    const glass = [];
    if (typeof document !== 'undefined') loadSiteModel(site, null, { glass }).then(m => { if (clay) m.traverse(o => { if (o.isMesh) o.material = new T.MeshStandardMaterial({ color: '#bab6ad', roughness: 0.9 }); }); group.add(m); }).catch(e => console.warn('共用模型載入失敗', site.id, e));
    placed.push({ id: site.id, name: site.name, group, mats: [], night: [], glass, ring: rings[0], rings, height: site.height, x: pose.cx, z: pose.cz, how: '共用模型', grade: site.grade, credit: site.sources.join('；'), site: site.id, scene: site.scene });
  }
  return { placed };
}
