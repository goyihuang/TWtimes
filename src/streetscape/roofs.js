// OSM 屋頂形狀（Simple 3D Buildings：roof:shape、roof:height、roof:levels、roof:colour、roof:orientation）。
// 現代街景原本每棟都是平頂方塊；這裡依標籤加上斜屋頂、圓頂、攢尖頂，臺灣廟宇（building=temple）預設燕尾脊紅瓦。
// 純幾何（不碰 DOM），Node 可測試。輸入：逆時針環 ring、牆頂 eave、屋頂高 rh。輸出：三角形頂點（push 回呼）。
import { ShapeUtils, Vector2 } from 'three';
import { num, FLOOR } from './rules.js';

export const ROOF_SHAPES = ['flat', 'gabled', 'hipped', 'half-hipped', 'pyramidal', 'skillion', 'dome', 'onion', 'round', 'gambrel', 'mansard', 'saltbox', 'temple'];

const CSS = { red: '#a4432f', darkred: '#7d2d22', brown: '#7a5a43', grey: '#7b7f80', gray: '#7b7f80', darkgrey: '#55595b', darkgray: '#55595b', lightgrey: '#b7b9b6', lightgray: '#b7b9b6', black: '#33363a', white: '#e8e6df', green: '#5f7f62', darkgreen: '#3e5a44', blue: '#4e6f93', darkblue: '#2f4a6d', orange: '#c0693a', yellow: '#d3a93f', gold: '#c99a3c', silver: '#a9b0b3', maroon: '#6e2a24', beige: '#d8c9a6', tan: '#c2a178', teal: '#3f7d7a' };
export function parseColour(v) {
  if (!v) return null; const s = String(v).trim().toLowerCase();
  if (/^#?[0-9a-f]{6}$/.test(s)) return s[0] === '#' ? s : '#' + s;
  if (/^#[0-9a-f]{3}$/.test(s)) return '#' + [...s.slice(1)].map(c => c + c).join('');
  return CSS[s.replace(/[\s_-]/g, '')] || null;
}

// 廟宇：標了 temple/shrine、或宗教設施；OSM 上很多廟只標 building=yes＋名字，名字以寺／宮／廟／祠結尾且不高的也算
const TEMPLE_NAME = /(寺|宮|廟|祠|宮殿|大殿|正殿|前殿|後殿|三川殿|拜殿|鐘樓|鼓樓)$/;
const isTemple = t => t.building === 'temple' || t.building === 'shrine' || (t.amenity === 'place_of_worship' && /taoist|buddhist|chinese_folk|confucian/.test(t.religion || ''))
  || (TEMPLE_NAME.test(t.name || '') && !/博物|大樓|飯店|車站|醫院|學校|故宮/.test(t.name) && !(num(t.height) > 25) && !(num(t['building:levels']) > 5));

// 決定屋頂：{ shape, rh, color, across }；flat 表示維持平頂
export function roofOf(t, area, wallH) {
  let shape = String(t['roof:shape'] || '').toLowerCase();
  if (!shape && isTemple(t)) shape = 'temple';
  if (!shape || !ROOF_SHAPES.includes(shape) || shape === 'flat') return { shape: 'flat', rh: 0 };
  const span = Math.sqrt(Math.max(area, 1));
  let rh = num(t['roof:height']);
  if (rh == null && num(t['roof:levels']) != null) rh = num(t['roof:levels']) * FLOOR * 0.85;
  if (rh == null) rh = shape === 'dome' || shape === 'onion' ? span * 0.45 : shape === 'skillion' ? Math.min(3, span * 0.15) : shape === 'temple' ? Math.min(6, span * 0.32) : Math.min(9, span * 0.3);
  rh = Math.min(rh, Math.max(1.5, wallH * (shape === 'temple' ? 0.75 : 0.6)));
  const mat = String(t['roof:material'] || '');
  const color = parseColour(t['roof:colour']) || (shape === 'temple' ? '#cf5f2c' : /metal|copper/.test(mat) ? '#6f8a86' : /tile/.test(mat) ? '#9c4d33' : shape === 'dome' || shape === 'onion' ? '#8b989a' : '#86584a');
  return { shape, rh, color, across: t['roof:orientation'] === 'across' };
}

// OBB（最小外接矩形），與 tainan/kit.js 的 obb 相同算法；回傳 u 軸（長邊）角度
export function obbOf(pts) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length]; const ang = Math.atan2(bz - az, bx - ax), c = Math.cos(ang), s = Math.sin(ang);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of pts) { const u = x * c + z * s, v = -x * s + z * c; x0 = Math.min(x0, u); x1 = Math.max(x1, u); z0 = Math.min(z0, v); z1 = Math.max(z1, v); }
    const area = (x1 - x0) * (z1 - z0); if (!best || area < best.area) best = { area, ang, x0, x1, z0, z1 };
  }
  let { ang, x0, x1, z0, z1 } = best;
  if (x1 - x0 < z1 - z0) { ang += Math.PI / 2; [x0, x1, z0, z1] = [z0, z1, -x1, -x0]; } // 讓 u 為長邊
  const c = Math.cos(ang), s = Math.sin(ang), u = (x0 + x1) / 2, v = (z0 + z1) / 2;
  return { cx: u * c - v * s, cz: u * s + v * c, len: x1 - x0, wid: z1 - z0, ang, area: (x1 - x0) * (z1 - z0) };
}

// 產生屋頂三角形。tri(a,b,c, kind)：a/b/c 為 [x,y,z]，kind = 'roof' | 'wall'（山牆三角形用牆色）
// 腳印與外接矩形差太多（L 形、不規則）的建物，斜屋頂蓋不準，改回平頂（回傳 false）
export function emitRoof(ring, eave, roof, tri) {
  const { shape, rh } = roof;
  const o = obbOf(ring), fill = Math.abs(polyArea(ring)) / Math.max(o.area, 1e-6);
  const round = shape === 'dome' || shape === 'onion';
  if (!round && fill < 0.78) return emitInsetRoof(ring, eave, roof, tri);
  const c = Math.cos(o.ang), s = Math.sin(o.ang);
  const W = (u, y, v) => [o.cx + u * c - v * s, y, o.cz + u * s + v * c];
  let a = o.len / 2, b = o.wid / 2; // a：長邊半長（u）、b：短邊半寬（v）
  const top = eave + rh;
  const quad = (p, q, r, t, k = 'roof') => { tri(p, q, r, k); tri(p, r, t, k); };
  if (round) {
    // 圓頂：以腳印等積圓為底，經線 16、緯線 8
    const R = Math.sqrt(Math.abs(polyArea(ring)) / Math.PI) * (fill > 0.7 ? 1 : 0.9), N = 18, M = 8;
    const prof = k => { const t = k / M; if (shape === 'onion') { const r = t < 0.55 ? 1 + 0.28 * Math.sin(t / 0.55 * Math.PI) : (1 - (t - 0.55) / 0.45) ** 1.6 * 0.92; return [R * r, eave + rh * t]; } const th = t * Math.PI / 2; return [R * Math.cos(th), eave + rh * Math.sin(th)]; };
    const cx = o.cx, cz = o.cz;
    for (let k = 0; k < M; k++) { const [r0, y0] = prof(k), [r1, y1] = prof(k + 1); for (let i = 0; i < N; i++) { const t0 = i / N * 2 * Math.PI, t1 = (i + 1) / N * 2 * Math.PI; const P = (r, y, t) => [cx + r * Math.cos(t), y, cz + r * Math.sin(t)]; quad(P(r0, y0, t0), P(r0, y0, t1), P(r1, y1, t1), P(r1, y1, t0)); } }
    return true;
  }
  if (roof.across && (shape === 'gabled' || shape === 'round')) { // 屋脊改沿短邊
    const W0 = W; const sw = (u, y, v) => W0(-v, y, u); return emitBox(sw, b, a, eave, top, shape, quad, tri);
  }
  return emitBox(W, a, b, eave, top, shape, quad, tri);
}

function emitBox(W, a, b, eave, top, shape, quad, tri) {
  const rh = top - eave;
  const E = [W(-a, eave, -b), W(a, eave, -b), W(a, eave, b), W(-a, eave, b)];
  switch (shape) {
    case 'gabled': case 'saltbox': {
      const r0 = W(-a, top, 0), r1 = W(a, top, 0);
      quad(E[0], r0, r1, E[1]); quad(E[2], r1, r0, E[3]);
      tri(E[1], r1, E[2], 'wall'); tri(E[3], r0, E[0], 'wall');
      return true;
    }
    case 'skillion': {
      const T0 = W(-a, top, -b), T1 = W(a, top, -b);
      quad(E[3], T0, T1, E[2]); quad(E[0], E[1], T1, T0, 'wall');
      tri(E[1], E[2], T1, 'wall'); tri(E[3], E[0], T0, 'wall');
      return true;
    }
    case 'pyramidal': {
      const P = W(0, top, 0);
      for (let i = 0; i < 4; i++) tri(E[i], P, E[(i + 1) % 4]);
      return true;
    }
    case 'round': {
      const N = 10;
      for (let i = 0; i < N; i++) {
        const t0 = Math.PI * i / N, t1 = Math.PI * (i + 1) / N, v0 = -b * Math.cos(t0), v1 = -b * Math.cos(t1), y0 = eave + rh * Math.sin(t0), y1 = eave + rh * Math.sin(t1);
        quad(W(-a, y0, v0), W(-a, y1, v1), W(a, y1, v1), W(a, y0, v0));
        tri(W(a, eave, 0), W(a, y0, v0), W(a, y1, v1), 'wall'); tri(W(-a, eave, 0), W(-a, y1, v1), W(-a, y0, v0), 'wall');
      }
      return true;
    }
    case 'gambrel': case 'mansard': {
      // 兩段坡：下段陡、上段緩（gambrel 兩端山牆、mansard 四面）
      const k = 0.62, br = b * 0.55, ar = shape === 'mansard' ? Math.max(0, a - b * 0.45) : a, ym = eave + rh * k;
      const M = [W(-ar, ym, -br), W(ar, ym, -br), W(ar, ym, br), W(-ar, ym, br)];
      const r0 = W(shape === 'mansard' ? -Math.max(0, a - b) : -a, top, 0), r1 = W(shape === 'mansard' ? Math.max(0, a - b) : a, top, 0);
      quad(E[0], M[0], M[1], E[1]); quad(E[2], M[2], M[3], E[3]);
      quad(M[0], r0, r1, M[1]); quad(M[2], r1, r0, M[3]);
      if (shape === 'mansard') { quad(E[1], M[1], M[2], E[2]); quad(E[3], M[3], M[0], E[0]); tri(M[1], r1, M[2]); tri(M[3], r0, M[0]); }
      else { quad(E[1], M[1], M[2], E[2], 'wall'); quad(E[3], M[3], M[0], E[0], 'wall'); tri(M[1], r1, M[2], 'wall'); tri(M[3], r0, M[0], 'wall'); }
      return true;
    }
    case 'temple': {
      // 臺灣廟宇：兩坡＋凹曲面（上陡下緩）＋屋脊兩端燕尾起翹；出簷 0.8 m
      const ov = 0.8, A = a + ov, B = b + ov, N = 5, y = t => eave - 0.35 + rh * (t ** 1.7) + 0.35 * t;
      for (let i = 0; i < N; i++) {
        const t0 = i / N, t1 = (i + 1) / N;
        for (const sg of [-1, 1]) {
          const v0 = sg * B * (1 - t0), v1 = sg * B * (1 - t1);
          const p = [W(-A, y(t0), v0), W(A, y(t0), v0), W(A, y(t1), v1), W(-A, y(t1), v1)];
          if (sg < 0) quad(p[0], p[3], p[2], p[1]); else quad(p[0], p[1], p[2], p[3]);
        }
        tri(W(a, eave, -b * (1 - t0)), W(a, y(t1), -b * (1 - t1)), W(a, y(t0), -b * (1 - t0)), 'wall');
      }
      tri(W(a, eave, -b), W(a, eave, b), W(a, top, 0), 'wall'); tri(W(-a, eave, b), W(-a, eave, -b), W(-a, top, 0), 'wall');
      // 屋脊：中段平直、兩端上揚分叉（燕尾），以薄板表示
      const S = 12, rid = 0.55;
      for (let i = 0; i < S; i++) {
        const u0 = -A - 0.6 + (2 * A + 1.2) * i / S, u1 = -A - 0.6 + (2 * A + 1.2) * (i + 1) / S;
        const lift = u => { const e = Math.max(0, Math.abs(u) / (A + 0.6) - 0.62) / 0.38; return 1.6 * e * e; };
        const y0 = top + lift(u0), y1 = top + lift(u1);
        quad(W(u0, y0, 0), W(u1, y1, 0), W(u1, y1 + rid, 0), W(u0, y0 + rid, 0), 'ridge'); quad(W(u1, y1, 0), W(u0, y0, 0), W(u0, y0 + rid, 0), W(u1, y1 + rid, 0), 'ridge');
      }
      return true;
    }
    default: { // hipped、half-hipped
      const r = Math.max(0, a - b * (shape === 'half-hipped' ? 0.5 : 1));
      const r0 = W(-r, top, 0), r1 = W(r, top, 0);
      quad(E[0], r0, r1, E[1]); quad(E[2], r1, r0, E[3]);
      tri(E[1], r1, E[2]); tri(E[3], r0, E[0]);
      return true;
    }
  }
}

// 不規則腳印（L 形、廟宇群、多邊形古蹟）：把外框往內縮一圈當屋脊線，外圈到內圈是斜坡，內圈補平頂。
// 不是正確的直骨架，但任何凸／凹多邊形都能蓋出「有坡度的屋頂」，不再整片平頂方塊。內縮後若邊翻轉或自交就縮小再試，都不行才回平頂
export function insetRing(ring, d) {
  const n = ring.length, out = [];
  for (let i = 0; i < n; i++) {
    const p = ring[(i + n - 1) % n], c = ring[i], q = ring[(i + 1) % n];
    const l1 = Math.hypot(c[0] - p[0], c[1] - p[1]) || 1, l2 = Math.hypot(q[0] - c[0], q[1] - c[1]) || 1;
    const n1 = [-(c[1] - p[1]) / l1, (c[0] - p[0]) / l1], n2 = [-(q[1] - c[1]) / l2, (q[0] - c[0]) / l2]; // 逆時針環的內法線
    const k = 1 + n1[0] * n2[0] + n1[1] * n2[1]; if (k < 0.15) return null; // 太尖的角
    out.push([c[0] + d * (n1[0] + n2[0]) / k, c[1] + d * (n1[1] + n2[1]) / k]);
  }
  for (let i = 0; i < n; i++) { // 邊方向不能翻轉
    const a = ring[i], b = ring[(i + 1) % n], A = out[i], B = out[(i + 1) % n];
    if ((b[0] - a[0]) * (B[0] - A[0]) + (b[1] - a[1]) * (B[1] - A[1]) <= 0) return null;
  }
  if (polyArea(out) <= 0) return null;
  const X = (a, b, c, e) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) * o(a, b, e) < 0 && o(c, e, a) * o(c, e, b) < 0; };
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; if (X(out[i], out[(i + 1) % n], out[j], out[(j + 1) % n])) return null; }
  return out;
}
function emitInsetRoof(ring, eave, roof, tri) {
  if (ring.length > 80) return false;
  const span = Math.sqrt(Math.abs(polyArea(ring)));
  const want = Math.min(roof.rh / 0.6, span * 0.45);
  let d = want, inner = null;
  for (let k = 0; k < 7 && !inner; k++, d *= 0.72) inner = insetRing(ring, d);
  if (!inner || d < 0.8) return false;
  d /= 0.72;
  const y1 = eave + roof.rh * Math.min(1, d / want), n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n], A = inner[i], B = inner[(i + 1) % n];
    const P = [a[0], eave, a[1]], Q = [b[0], eave, b[1]], R = [B[0], y1, B[1]], S = [A[0], y1, A[1]];
    tri(P, Q, R, 'roof'); tri(P, R, S, 'roof');
  }
  let tris = []; try { tris = ShapeUtils.triangulateShape(inner.map(([x, z]) => new Vector2(x, z)), []); } catch { }
  for (const [i, j, k] of tris) tri([inner[i][0], y1, inner[i][1]], [inner[j][0], y1, inner[j][1]], [inner[k][0], y1, inner[k][1]], 'roof');
  return true;
}

function polyArea(pts) { let s = 0; for (let i = 0; i < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length]; s += ax * bz - bx * az; } return s / 2; }
