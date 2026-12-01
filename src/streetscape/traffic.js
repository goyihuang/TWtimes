// 現代街景的車流：OSM 道路 → 車道網，一台一台模擬（跟車、紅綠燈、轉彎、離開範圍再從邊界進來）。
//
// 構想取自 Theo Tillberg〈Codevember 2026 · 04 Tangle〉（MIT 授權）：車子沿車道跑、用 IDM 跟車模型保持距離、
// 路口有號誌、晚上只剩車頭燈與紅色尾燈、車量隨時刻變化。這裡依臺灣街道自行改寫成較小的版本：
//   ‧ 靠右行駛；主要道路雙向各 2 線，巷道 1 線；單行道照 OSM oneway
//   ‧ 車種：機車（最多，靠路邊騎）、轎車、小型車、休旅車、計程車（黃）、公車、小貨車
//   ‧ 主要道路交會的路口設紅綠燈，兩相位輪流；巷子接大馬路不設
//   ‧ 車量：早晚尖峰最多、深夜很少（依片場時刻）
//   ‧ 晚上車身照常、另外亮車頭燈（暖白）與尾燈（紅），交給 bloom 發光
// 效能：全部車子共 2 × 車種數個 draw call；模擬每幀 O(車數)，桌機上限 240 台、手機 110 台。
// 不改 OSM 資料、不影響其他圖層；網址 traffic=0 或面板「車流」可關。

import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TRAFFIC_CREDIT = '車流模擬構想：Theo Tillberg〈Codevember 2026 · 04 Tangle〉MIT（依說明改寫）';

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const key = (p) => p[0].toFixed(1) + ',' + p[1].toFixed(1);

// ── 車種（沿 +z 為車頭，原點在車底中心）──
function box(w, h, l, x, y, z, c) { const g = new T.BoxGeometry(w, h, l); g.translate(x, y + h / 2, z); return paint(g, c); }
function wheel(r, w, x, z, c = 0x1d1d1f) { const g = new T.CylinderGeometry(r, r, w, 10); g.rotateZ(Math.PI / 2); g.translate(x, r, z); return paint(g, c); }
function paint(g, c) { const col = new T.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; }
const BODY = 0xffffff, GLASS = 0x1b2228, DARK = 0x2a2a2c;
function carShape(L, W, H, { cabin = 0.55, cabinOff = -0.05, hood = 0.42, bed = false, bus = false } = {}) {
  const body = [], lights = [], wb = L * 0.32, r = bus ? 0.5 : 0.33;
  if (bus) {
    body.push(box(W, H - 0.45, L, 0, 0.4, 0, BODY), box(W + 0.02, 1.0, L * 0.86, 0, 1.55, -L * 0.02, GLASS), box(W * 0.9, 1.3, 0.05, 0, 1.2, L / 2, GLASS));
  } else if (bed) {
    body.push(box(W, H * 0.5, L * 0.3, 0, 0.35, L * 0.33, BODY), box(W * 0.98, H * 0.28, L * 0.18, 0, 0.35 + H * 0.5, L * 0.36, GLASS), box(W, H * 0.62, L * 0.62, 0, 0.4, -L * 0.17, 0xd9d6cf));
  } else {
    body.push(box(W, H * 0.42, L, 0, 0.28, 0, BODY));
    const cl = L * cabin; body.push(box(W * 0.9, H * 0.4, cl, 0, 0.28 + H * 0.42, L * cabinOff, GLASS), box(W * 0.86, 0.06, cl * 0.92, 0, 0.28 + H * 0.82, L * cabinOff, BODY));
    void hood;
  }
  for (const s of [-1, 1]) for (const z of [wb, -wb]) body.push(wheel(r, 0.24, s * (W / 2 - 0.08), z));
  for (const s of [-1, 1]) {
    lights.push(box(0.26, 0.12, 0.04, s * (W / 2 - 0.25), bus ? 0.7 : 0.55, L / 2, 0xfff1d6));
    lights.push(box(0.22, 0.12, 0.04, s * (W / 2 - 0.22), bus ? 0.9 : 0.6, -L / 2, 0xff2a1e));
  }
  return { body: mergeGeometries(body), lights: mergeGeometries(lights) };
}
function scooterShape() {
  const body = [], lights = [];
  body.push(wheel(0.24, 0.1, 0, 0.62), wheel(0.24, 0.1, 0, -0.62));
  body.push(box(0.36, 0.34, 1.0, 0, 0.3, -0.18, BODY), box(0.3, 0.6, 0.18, 0, 0.3, 0.55, BODY), box(0.5, 0.05, 0.05, 0, 1.0, 0.55, DARK));
  // 騎士：腿、上身、安全帽
  body.push(box(0.36, 0.42, 0.5, 0, 0.64, -0.1, 0x3b3f46), box(0.4, 0.6, 0.3, 0, 1.0, -0.15, 0xffffff), box(0.27, 0.27, 0.3, 0, 1.62, -0.12, 0xf2f2f2));
  lights.push(box(0.14, 0.1, 0.04, 0, 0.82, 0.66, 0xfff1d6), box(0.16, 0.08, 0.04, 0, 0.62, -0.7, 0xff2a1e));
  return { body: mergeGeometries(body), lights: mergeGeometries(lights) };
}
const PAINT = ['#f2f2f0', '#f2f2f0', '#1c1d20', '#8a8f94', '#b9bdc0', '#5a6670', '#7a1f22', '#23365a', '#c9c3b8', '#3d4a3f'];
const SCOOTER = ['#e9e9e6', '#1d1e22', '#a8adb2', '#8a1d22', '#2f5d8c', '#d8c9a8', '#6a8f6e', '#f0c7d0'];
const TYPES = [
  { id: 'scooter', w: 0.36, L: 1.8, v0: 13, T: 0.8, shape: scooterShape, colors: SCOOTER, side: 0.9 },
  { id: 'sedan', w: 0.22, L: 4.7, v0: 14, T: 1.3, shape: () => carShape(4.7, 1.82, 1.45), colors: PAINT },
  { id: 'hatch', w: 0.12, L: 3.9, v0: 13, T: 1.3, shape: () => carShape(3.9, 1.72, 1.52, { cabin: 0.6, cabinOff: -0.1 }), colors: PAINT },
  { id: 'suv', w: 0.12, L: 4.6, v0: 13.5, T: 1.4, shape: () => carShape(4.6, 1.88, 1.72, { cabin: 0.62, cabinOff: -0.08 }), colors: PAINT },
  { id: 'taxi', w: 0.08, L: 4.7, v0: 14, T: 1.1, shape: () => carShape(4.7, 1.82, 1.45), colors: ['#f5c400'] },
  { id: 'truck', w: 0.05, L: 6.0, v0: 11, T: 1.6, shape: () => carShape(6.0, 2.05, 2.5, { bed: true }), colors: ['#f2f2f0', '#2f5d8c', '#3e6b3f'], major: true },
  { id: 'bus', w: 0.05, L: 11, v0: 10.5, T: 1.8, shape: () => carShape(11, 2.5, 3.2, { bus: true }), colors: ['#e7e4da', '#3f7f5a', '#2f63a8'], major: true },
];

// ── 車道網 ──
// drives：[{ run: [[x,z]…], width, major, oneway: 0|1|-1, lift }]
export function buildNetwork(drives) {
  const count = new Map();
  for (const d of drives) for (const p of d.run) { const k = key(p); count.set(k, (count.get(k) || 0) + 1); }
  const edges = [];
  for (const d of drives) {
    let start = 0;
    for (let i = 1; i < d.run.length; i++) {
      if (i < d.run.length - 1 && count.get(key(d.run[i])) < 2) continue;
      const pts = d.run.slice(start, i + 1); start = i;
      let len = 0; const cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
      if (len < 1) continue;
      edges.push({ pts, cum, len, a: key(pts[0]), b: key(pts[pts.length - 1]), d });
    }
  }
  const links = [], out = new Map();
  const add = (e, rev) => {
    const pts = rev ? [...e.pts].reverse() : e.pts, cum = rev ? e.cum.map(c => e.len - c).reverse() : e.cum;
    const oneway = e.d.oneway !== 0, lanes = oneway ? (e.d.major ? 2 : 1) : (e.d.major && e.d.width >= 12 ? 2 : 1);
    const laneW = Math.min(3.4, Math.max(2.4, e.d.width / (oneway ? lanes : lanes * 2)));
    const L = { pts, cum, len: e.len, from: rev ? e.b : e.a, to: rev ? e.a : e.b, lanes, laneW, oneway, major: e.d.major, lift: e.d.lift || 0, rev: null, id: links.length };
    links.push(L); (out.get(L.from) || out.set(L.from, []).get(L.from)).push(L); return L;
  };
  for (const e of edges) {
    if (e.d.oneway === 1) add(e, false);
    else if (e.d.oneway === -1) add(e, true);
    else { const f = add(e, false), b = add(e, true); f.rev = b; b.rev = f; }
  }
  // 號誌：主要道路交會（3 條以上主要道路路段相接）；巷子接大馬路不設
  const signals = new Map(), majorDeg = new Map();
  for (const e of edges) if (e.d.major) for (const k of [e.a, e.b]) majorDeg.set(k, (majorDeg.get(k) || 0) + 1);
  for (const [k, n] of majorDeg) if (n >= 3) signals.set(k, { ref: null, offset: (k.length * 7.3 + k.charCodeAt(0)) % 40 });
  for (const L of links) {
    const s = signals.get(L.to); if (!s) continue;
    const n = L.pts.length, dx = L.pts[n - 1][0] - L.pts[n - 2][0], dz = L.pts[n - 1][1] - L.pts[n - 2][1];
    const ax = ((Math.atan2(dz, dx) % Math.PI) + Math.PI) % Math.PI;
    if (s.ref == null) s.ref = ax;
    const diff = Math.abs(ax - s.ref), d = Math.min(diff, Math.PI - diff);
    L.phase = d < Math.PI / 4 ? 0 : 1; L.signal = s;
  }
  return { links, out, signals };
}

/** 在 s 處的位置與方向（沿 polyline） */
function sample(L, s, o) {
  const c = L.cum; let i = 1; while (i < c.length - 1 && c[i] < s) i++;
  const a = L.pts[i - 1], b = L.pts[i], seg = c[i] - c[i - 1] || 1, t = Math.max(0, Math.min(1, (s - c[i - 1]) / seg));
  const dx = (b[0] - a[0]) / seg, dz = (b[1] - a[1]) / seg;
  o.x = a[0] + (b[0] - a[0]) * t; o.z = a[1] + (b[1] - a[1]) * t; o.dx = dx; o.dz = dz; return o;
}

// 車量（0–1）：早晚尖峰最多、白天中等、深夜很少
export function density(h) {
  const g = (c, w) => Math.exp(-((h - c) ** 2) / (2 * w * w));
  return Math.max(0.12, Math.min(1, 0.18 + 0.82 * Math.max(g(8, 1.3), g(18, 1.8)) + 0.45 * (h > 9.5 && h < 16.5 ? 1 : 0) - 0.06 * (h < 5 ? 1 : 0)));
}
// 號誌：60 秒一循環，兩相位各 27 秒綠＋3 秒全紅
const CYCLE = 60;
function green(L, t) {
  if (!L.signal) return true;
  const p = ((t + L.signal.offset) % CYCLE + CYCLE) % CYCLE;
  return L.phase === 0 ? p < 27 : p >= 30 && p < 57;
}

export function createTraffic(drives, { seed = 1, lowEnd = false, radius = 350 } = {}) {
  const net = buildNetwork(drives), r = rng(seed * 31 + 7), group = new T.Group(); group.name = 'traffic';
  const api = { group, net, cars: [], update() { }, setNight() { }, setHour() { }, dispose() { }, get active() { return 0; } };
  const majorLinks = net.links.filter(L => L.major), allLen = net.links.reduce((s, L) => s + L.len * L.lanes, 0);
  if (!net.links.length || allLen < 80) return api;
  const farR = Math.max(...net.links.map(L => Math.hypot(...L.pts[0])));
  const entries = net.links.filter(L => Math.hypot(...L.pts[0]) > farR * 0.85);
  const MAX = Math.min(lowEnd ? 110 : 240, Math.round(allLen / 16));
  // 車種分配（大車只在有主要道路時出現）
  const types = TYPES.filter(t => !t.major || majorLinks.length);
  const wsum = types.reduce((s, t) => s + t.w, 0);
  const pick = () => { let x = r() * wsum; for (const t of types) if ((x -= t.w) <= 0) return t; return types[0]; };
  const cars = [];
  for (let i = 0; i < MAX; i++) cars.push({ type: pick(), idx: 0, link: null, lane: 0, s: 0, v: 0, next: null, on: false, px: 0, pz: 0, yaw: 0, init: false, jitter: r() });
  // 每個車種一組 InstancedMesh：車身（每台顏色）＋燈（夜間）
  const meshes = new Map();
  const bodyMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.15 });
  const lightMat = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: true });
  for (const t of types) {
    const list = cars.filter(c => c.type === t); if (!list.length) continue;
    const g = t.shape(), body = new T.InstancedMesh(g.body, bodyMat, list.length), lights = new T.InstancedMesh(g.lights, lightMat, list.length);
    body.castShadow = true; body.receiveShadow = true; lights.visible = false; body.name = 'traffic-' + t.id;
    body.instanceMatrix.setUsage(T.DynamicDrawUsage); lights.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const col = new T.Color(); list.forEach((c, i) => { c.idx = i; body.setColorAt(i, col.set(t.colors[(r() * t.colors.length) | 0])); });
    body.frustumCulled = lights.frustumCulled = false;
    group.add(body, lights); meshes.set(t, { body, lights, n: list.length });
  }

  const laneOff = (L, lane, c) => {
    const side = c.type.side && lane === L.lanes - 1 ? Math.min(c.type.side, L.laneW * 0.32) : 0;   // 機車靠路邊
    return (L.oneway ? (lane - (L.lanes - 1) / 2) * L.laneW : (lane + 0.5) * L.laneW) + side + (c.jitter - 0.5) * 0.3;
  };
  const occupancy = new Map();   // link.id*4+lane → 車子（依 s 由大到小）
  const lk = (L, lane) => L.id * 4 + lane;
  function chooseNext(L, c) {
    const opts = (net.out.get(L.to) || []).filter(n => n !== L.rev);
    if (!opts.length) return L.rev && Math.hypot(...L.pts[L.pts.length - 1]) < radius * 1.15 ? L.rev : null;   // 死巷迴轉；出界就離開
    const big = c.type.major, w = opts.map(n => (n.major ? (big ? 4 : 2) : (big ? 0.15 : 1)) * (0.6 + r()));
    let best = 0; for (let i = 1; i < opts.length; i++) if (w[i] > w[best]) best = i; return opts[best];
  }
  function place(c, edge = false) {
    for (let tries = 0; tries < 30; tries++) {
      // 從邊界進來的優先選出發點在範圍外緣的路段
      const src = edge && entries.length ? entries : (c.type.major && majorLinks.length ? majorLinks : net.links);
      const L = src[(r() * src.length) | 0], lane = (r() * L.lanes) | 0, s = edge ? r() * Math.min(10, L.len) : r() * L.len;
      const occ = occupancy.get(lk(L, lane)) || [];
      if (occ.some(o => Math.abs(o.s - s) < 9)) continue;
      Object.assign(c, { link: L, lane, s, v: c.type.v0 * (0.4 + r() * 0.4), on: true, init: false }); c.next = chooseNext(L, c);
      occ.push(c); occupancy.set(lk(L, lane), occ); return true;
    }
    c.on = false; return false;
  }
  let want = 0, simT = r() * CYCLE, started = false;
  const tmp = {}, m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), pos = new T.Vector3(), one = new T.Vector3(1, 1, 1), zero = new T.Vector3(0, 0, 0);
  api.setHour = h => { want = Math.round(MAX * density(h)); };
  api.setHour(15.5);
  let night = 0;
  api.setNight = n => { night = n; lightMat.color.setScalar(1 + n * 5); for (const { lights } of meshes.values()) lights.visible = n > 0.18; };
  Object.defineProperty(api, 'active', { get: () => cars.filter(c => c.on).length });
  api.cars = cars;

  const S0 = 2.2, AMAX = 1.8, BDEC = 2.6;
  api.update = (dt) => {
    if (!dt) return; dt = Math.min(dt, 0.1); simT += dt;
    // 依時刻增減車量
    let on = 0; for (const c of cars) if (c.on) on++;
    for (const c of cars) { if (on >= want) break; if (!c.on && place(c, started)) on++; }
    started = true;
    // 重新整理每條車道的順序
    for (const arr of occupancy.values()) arr.length = 0;
    for (const c of cars) if (c.on) { const k = lk(c.link, c.lane); (occupancy.get(k) || occupancy.set(k, []).get(k)).push(c); }
    for (const arr of occupancy.values()) arr.sort((a, b) => b.s - a.s);
    let excess = on - want;
    for (const arr of occupancy.values()) {
      for (let i = 0; i < arr.length; i++) {
        const c = arr[i], L = c.link, t = c.type;
        let gap = Infinity, dv = 0;
        if (i > 0) { const a = arr[i - 1]; gap = a.s - c.s - (a.type.L + t.L) / 2; dv = c.v - a.v; }
        else if (c.next) {
          const nOcc = occupancy.get(lk(c.next, Math.min(c.lane, c.next.lanes - 1)));
          const last = nOcc && nOcc.length ? nOcc[nOcc.length - 1] : null;
          if (last) { gap = L.len - c.s + last.s - (last.type.L + t.L) / 2; dv = c.v - last.v; }
        }
        // 紅燈：停在停止線（路段終點前 5 m）；已過線就走
        if (L.signal && !green(L, simT)) { const stop = L.len - 5 - t.L / 2 - c.s; if (stop > -0.5 && stop < gap) { gap = Math.max(0.1, stop); dv = c.v; } }
        // 沒有下一段（出界）：照常開出去
        const v0 = t.v0 * (L.major ? 1 : 0.62) * (0.9 + c.jitter * 0.2);
        const sStar = S0 + Math.max(0, c.v * t.T + c.v * dv / (2 * Math.sqrt(AMAX * BDEC)));
        const acc = AMAX * (1 - (c.v / v0) ** 4 - (gap === Infinity ? 0 : (sStar / Math.max(gap, 0.1)) ** 2));
        c.v = Math.max(0, c.v + acc * dt); c.s += c.v * dt;
        // 進入下一段
        while (c.on && c.s >= c.link.len) {
          const nx = c.next;
          if (!nx || (excess > 0 && Math.hypot(...c.link.pts[c.link.pts.length - 1]) > radius * 0.8)) { c.on = false; if (nx) excess--; break; }
          c.s -= c.link.len; c.link = nx; c.lane = Math.min(c.lane, nx.lanes - 1); c.next = chooseNext(nx, c);
        }
      }
    }
    // 畫出來
    for (const c of cars) {
      const M = meshes.get(c.type); if (!M) continue;
      if (!c.on) { m4.compose(pos.set(0, -50, 0), q.identity(), zero); M.body.setMatrixAt(c.idx, m4); M.lights.setMatrixAt(c.idx, m4); c.init = false; continue; }
      const L = c.link; sample(L, Math.min(c.s, L.len), tmp);
      const off = laneOff(L, c.lane, c), x = tmp.x - tmp.dz * off, z = tmp.z + tmp.dx * off, yaw = Math.atan2(tmp.dx, tmp.dz);
      if (!c.init) { c.px = x; c.pz = z; c.yaw = yaw; c.init = true; }
      // 平滑：轉彎與換車道不會瞬間跳動
      const k = 1 - Math.exp(-dt * 9); c.px += (x - c.px) * k; c.pz += (z - c.pz) * k;
      let dy = yaw - c.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); c.yaw += dy * (1 - Math.exp(-dt * 7));
      m4.compose(pos.set(c.px, L.lift + 0.02, c.pz), q.setFromAxisAngle(up, c.yaw), one);
      M.body.setMatrixAt(c.idx, m4); M.lights.setMatrixAt(c.idx, m4);
    }
    for (const M of meshes.values()) { M.body.instanceMatrix.needsUpdate = true; M.lights.instanceMatrix.needsUpdate = true; }
  };
  // 開場先跑幾秒，車子不會全部擠在起點
  api.warm = (sec = 20) => { for (let t = 0; t < sec; t += 0.1) api.update(0.1); };
  api.dispose = () => { for (const { body, lights } of meshes.values()) { body.geometry.dispose(); lights.geometry.dispose(); body.dispose(); lights.dispose(); } bodyMat.dispose(); lightMat.dispose(); };
  return api;
}
