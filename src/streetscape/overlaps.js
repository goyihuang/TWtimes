// 建物重疊整理（純函式，Node 可測試；tests/overlaps.test.mjs）。座標：本地公尺 [x, z]
import { num } from './rules.js';
const closeRing = pts => { const p = pts.slice(); const a = p[0], b = p[p.length - 1]; if (p.length > 2 && Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6) p.pop(); return p; };
const areaOf = pts => { let s = 0; for (let i = 0; i < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length]; s += ax * bz - bx * az; } return s / 2; };
const centroid = pts => { let x = 0, z = 0; for (const p of pts) { x += p[0]; z += p[1]; } return [x / pts.length, z / pts.length]; };
function inside([x, z], pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }

/**
 * 建物重疊整理（避免「只剩屋頂」「被別棟蓋住」「兩片牆互相閃爍」）：
 * ‧ hasParts：外框裡貼地的 building:part 蓋滿外框一半以上才不畫外框（OSM 慣例）；只畫了雨遮、屋頂這類懸空分件時外框照畫，
 *   不然整棟只剩一片浮在半空的屋頂
 * ‧ capTop：分件都懸空但疊起來蓋滿外框時，外框只當基座畫到最低分件底部
 * ‧ dupe：同一塊地重複畫兩次（形心幾乎重疊、面積差 10% 內）只留標籤多的那筆
 * ‧ podium：沒有高度資料、裡面又包了兩棟以上建物的大外框（社區、市場、校園的整片基地），推估高度壓到一層，不把裡面的房子整個罩住
 */
export function resolveOverlaps(ways) {
  const B = [];
  for (const w of ways) {
    const t = w.tags; if (!(t.building || t['building:part']) || t._inner || w.pts.length < 3) continue;
    const ring = closeRing(w.pts); if (ring.length < 3) continue;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of ring) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    B.push({ w, ring, c: centroid(ring), A: Math.abs(areaOf(ring)), box: [x0, x1, z0, z1], part: !!t['building:part'] && !t.building, ground: !(num(t.min_height) > 0) && !(num(t['building:min_level']) > 0), tagged: num(t.height) > 0 || num(t['building:levels']) > 0, nt: Object.keys(t).length });
  }
  const inBox = (p, b) => p[0] >= b[0] && p[0] <= b[1] && p[1] >= b[2] && p[1] <= b[3];
  // 用格子加速：每格 60 m
  const G = 60, grid = new Map(), key = (i, j) => i * 100003 + j;
  for (const b of B) { const i = Math.floor(b.c[0] / G), j = Math.floor(b.c[1] / G), k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b); }
  const near = b => { const out = []; for (let i = Math.floor(b.box[0] / G); i <= Math.floor(b.box[1] / G); i++) for (let j = Math.floor(b.box[2] / G); j <= Math.floor(b.box[3] / G); j++) { const L = grid.get(key(i, j)); if (L) out.push(...L); } return out; };
  for (const b of B) {
    if (b.part) continue;
    let partArea = 0, anyPart = 0, minBase = Infinity, kids = 0;
    for (const o of near(b)) {
      if (o === b || !inBox(o.c, b.box) || !inside(o.c, b.ring)) continue;
      if (o.part) {
        if (o.ground) partArea += o.A;
        // 外框能畫到的高度：懸空分件的底部，或貼地分件的頂（取最低）
        const ot = o.w.tags, oTop = num(ot.height) || (num(ot['building:levels']) ? num(ot['building:levels']) * 3.2 : 0);
        anyPart += o.A; minBase = Math.min(minBase, o.ground ? (oTop || Infinity) : (num(ot.min_height) ?? num(ot['building:min_level']) * 3.2));
        // 分件沒標的顏色、材質、用途沿用外框（台北 101 各節分件只標樓層，用途與顏色標在外框上）
        const pt = o.w.tags, bt = b.w.tags;
        for (const k of ['building:colour', 'roof:colour', 'building:material', 'roof:material']) if (pt[k] == null && bt[k] != null) pt[k] = bt[k];
        if (!pt._parentType && bt.building && bt.building !== 'yes') pt._parentType = bt.building;
        continue;
      }
      if (o.A > b.A * 0.9 && o.A < b.A * 1.1 && Math.hypot(o.c[0] - b.c[0], o.c[1] - b.c[1]) < 2) { if (!o.w.dupe && (o.nt > b.nt || (o.nt === b.nt && o.w.id < b.w.id))) b.w.dupe = true; continue; }
      if (o.A < b.A * 0.8) kids++;
    }
    b.w.hasParts = partArea > b.A * 0.5;
    // 分件疊起來蓋滿外框（台北 101 一節一節往上疊），外框只畫到最低分件的底部當基座，不再整棟拉成 508 m 的大方塊
    if (!b.w.hasParts && anyPart > b.A * 0.5 && minBase > 0 && minBase < Infinity) b.w.capTop = minBase;
    b.w.podium = !b.tagged && kids >= 2;
  }
  return ways;
}

