// 會走路的行人群（共用）：積木手工低面數人形，頭、身體、雙臂、大腿、小腿分件，走路時擺手、抬腿、彎膝、上下起伏。
//
// ‧ 每個部位一組 InstancedMesh（全部行人共 8 個 draw call），每人用自己的顏色（上衣、下身、頭髮／帽子、膚色）
// ‧ 兩種走法：route（沿人行道折線來回走、靠右讓路）與 wander（在區域內挑目的地走過去、停一下再走）
// ‧ 避讓：附近 2 m 內前方有人就往自己右手邊讓、放慢；同一區不會穿過彼此
// ‧ 年代配色：palette 由 eraPalette() 從衣櫥資料（public/data/wardrobe.json 的 palette：上衣、下身、配件）挑
// 不用 AI 生成模型；面數：每人約 330 面。

import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function tint(g, c) {   // 頂點色：衣服白（乘上每人顏色）、鞋子深色
  const col = new T.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
  g.setAttribute('color', new T.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
}
const cyl = (rt, rb, h, y, seg = 7, c = 0xffffff, sz = 1) => tint(new T.CylinderGeometry(rt, rb, h, seg).scale(1, 1, sz).translate(0, y, 0), c);

// 部位（原點在關節，人高約 1.66 m）
function parts() {
  const torso = mergeGeometries([
    cyl(0.165, 0.165, 0.26, 0.96, 8, 0xffffff, 0.7),         // 腰臀
    cyl(0.19, 0.155, 0.36, 1.25, 8, 0xffffff, 0.62),        // 胸
    cyl(0.12, 0.19, 0.05, 1.455, 8, 0xffffff, 0.62),        // 肩
  ]);
  const head = mergeGeometries([cyl(0.045, 0.05, 0.1, 1.5, 6, 0xc69a76), tint(new T.SphereGeometry(0.1, 9, 7).scale(0.92, 1.12, 1).translate(0, 1.6, 0.005), 0xffffff)]);
  const hair = tint(new T.SphereGeometry(0.108, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.95, 1.05, 1.04).translate(0, 1.615, -0.012), 0xffffff);
  const arm = mergeGeometries([cyl(0.058, 0.046, 0.58, -0.29, 7), tint(new T.SphereGeometry(0.042, 6, 4).translate(0, -0.6, 0.01), 0xd9b08f)]);
  const thigh = cyl(0.092, 0.07, 0.48, -0.22, 8);
  const shin = mergeGeometries([cyl(0.068, 0.05, 0.44, -0.2, 8), tint(new T.BoxGeometry(0.11, 0.08, 0.26).translate(0, -0.435, 0.05), 0x2a2622)]);
  const skirt = cyl(0.17, 0.27, 0.5, -0.2, 9, 0xffffff, 0.8);
  const hat = mergeGeometries([cyl(0.2, 0.2, 0.015, 1.7, 12), cyl(0.1, 0.11, 0.09, 1.745, 10)]);
  return { torso, head, hair, arm, thigh, shin, skirt, hat };
}

// 年代配色：衣櫥資料的 palette = [上衣, 下身, 配件]
const MODERN = [['#2b2f33', '#3a4a5c', '#1d1d1f'], ['#e9e9e4', '#2f3b4a', '#2a2a2a'], ['#5a7fa3', '#d6c6a2', '#2a2a2a'], ['#9c5a4c', '#2b2f33', '#1d1d1f'], ['#d6c6a2', '#3d4a3f', '#3a3027'], ['#6b7d8f', '#20242a', '#2a2a2a'], ['#f2f0ea', '#6a7c8f', '#2a2a2a'], ['#3d5a4b', '#c9c3b8', '#2a2a2a'], ['#8a6e5e', '#2b2b30', '#1d1d1f'], ['#c9b994', '#454b52', '#2a2a2a']];
const OLD = [['#e3dac5', '#3a4140', '#2a2a2a'], ['#aeac9d', '#4a4c46', '#3b2a1e'], ['#1f2a44', '#c9b38a', '#2b2b2b'], ['#75868a', '#3f474f', '#a99a76'], ['#e9e1cf', '#7c2f3a', '#2b2b2b'], ['#5d6b74', '#c9b994', '#3e3a33']];
const PERIODS_OF = { '1900': ['jp-early', 'qing-late'], '1920': ['jp-early', 'jp-modern'], '1936': ['jp-modern', 'jp-early'], '1944': ['jp-war'], '1970': ['postwar'], qing: ['qing-late', 'qing-early'], dutch: ['dutch', 'ming'] };
/** 依年代取一組配色清單（每項 [上衣, 下身, 配件, 帽?]）。wardrobe 沒載入時用內建現代配色。 */
export function eraPalette(era, wardrobe) {
  const ids = PERIODS_OF[era];
  if (!ids) return { list: MODERN, hats: 0, skirts: 0.32, old: false };
  if (!wardrobe?.personas) return { list: OLD, hats: 0.3, skirts: 0.4, old: true };
  // 依人物性別分開挑（衣櫥 who 有「女」的是女性），男生不會穿到女學生的袴
  const list = wardrobe.personas.filter(p => ids.includes(p.period) && Array.isArray(p.palette)).map(p => Object.assign([...p.palette], { g: /女|girl|woman|lady/.test((p.who?.zh || '') + (p.id || '')) ? 'f' : 'm' }));
  if (era === '1970') list.push(...MODERN.slice(0, 5));
  return { list: list.length ? list : MODERN, hats: era === '1970' ? 0.08 : 0.35, skirts: era === '1970' ? 0.45 : 0.75, old: era !== '1970' };
}
let wardrobeP = null;
/** 衣櫥資料（只載一次） */
export function loadWardrobe() {
  if (!wardrobeP) wardrobeP = (typeof fetch === 'function' ? fetch(new URL('data/wardrobe.json', document.baseURI)).then(r => r.ok ? r.json() : null).catch(() => null) : Promise.resolve(null));
  return wardrobeP;
}
const SKIN = ['#c69a76', '#bb8e71', '#d0a586', '#b68968', '#cc9d7b'];
const HAIR = ['#1f1d1b', '#2b2826', '#35312d', '#24211f', '#4a4039'];

/**
 * routes：[{ pts: [[x,z]…], y, width }]（人行道中心線，沿線來回走）
 * zones：[{ x0, x1, z0, z1, y }]（在區域內閒逛）
 */
export function createCrowd({ routes = [], zones = [], count = 120, seed = 1, era = 'now', palette = eraPalette(era), idle = 0.18, blocked = null } = {}) {
  const r = rng(seed * 97 + 13), group = new T.Group(); group.name = 'crowd';
  const api = { group, people: [], update() { }, dispose() { }, get count() { return 0; } };
  routes = routes.filter(R => R.pts.length >= 2).map(R => { const cum = [0]; for (let i = 1; i < R.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(R.pts[i][0] - R.pts[i - 1][0], R.pts[i][1] - R.pts[i - 1][1])); return { ...R, cum, len: cum[cum.length - 1] }; }).filter(R => R.len > 6);
  if (!routes.length && !zones.length) return api;
  const totalLen = routes.reduce((s, R) => s + R.len, 0);
  const pickRoute = () => { let x = r() * totalLen; for (const R of routes) if ((x -= R.len) <= 0) return R; return routes[0]; };
  const people = [];
  for (let i = 0; i < count; i++) {
    const woman = r() < 0.5;
    const p = {
      top: new T.Color(), bottom: new T.Color(), acc: new T.Color(), skin: new T.Color(SKIN[(r() * SKIN.length) | 0]), hairC: new T.Color(HAIR[(r() * HAIR.length) | 0]),
      woman, pick: r(), pick2: r(), pick3: r(), scale: (woman ? 0.93 : 0.99) + r() * 0.1, wide: woman ? 0.9 : 1.04,
      speed: 1.05 + r() * 0.45, stride: 0.68 + r() * 0.1, phase: r() * 6.28, x: 0, z: 0, y: 0, yaw: r() * 6.28, v: 0, side: 0, sideT: 0, wait: 0, idle: r() < idle,
    };
    if (routes.length && (i % 5 || !zones.length)) {
      const R = pickRoute(); Object.assign(p, { R, s: r() * R.len, dir: r() < 0.5 ? 1 : -1, lane: (0.25 + r() * 0.45) * Math.min(1, (R.width || 2) / 2.4) });
    } else if (zones.length) {
      const Z = zones[(r() * zones.length) | 0]; Object.assign(p, { Z, x: Z.x0 + r() * (Z.x1 - Z.x0), z: Z.z0 + r() * (Z.z1 - Z.z0), y: Z.y || 0 }); p.tx = p.x; p.tz = p.z;
    } else continue;
    people.push(p);
  }
  const N = people.length, G = parts();
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  const mk = (geo, n, name) => { const m = new T.InstancedMesh(geo, mat, n); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false; m.name = 'crowd-' + name; group.add(m); return m; };
  const M = { torso: mk(G.torso, N, 'torso'), head: mk(G.head, N, 'head'), hair: mk(G.hair, N, 'hair'), hat: mk(G.hat, N, 'hat'), arm: mk(G.arm, N * 2, 'arm'), thigh: mk(G.thigh, N * 2, 'thigh'), shin: mk(G.shin, N * 2, 'shin'), skirt: mk(G.skirt, N, 'skirt') };
  M.hat.castShadow = M.hair.castShadow = false;
  const skinLeg = new T.Color('#c9a184');
  function paint(pal) {
    for (const p of people) {
      const mine = pal.list.filter(c => !c.g || c.g === (p.woman ? 'f' : 'm')), L = mine.length ? mine : pal.list;
      const c = L[(p.pick * L.length) | 0]; p.top.set(c[0]); p.bottom.set(c[1]); p.acc.set(c[2] || '#2a2a2a');
      p.skirt = p.woman && p.pick2 < pal.skirts; p.hat = !p.woman && p.pick3 < pal.hats;
    }
    people.forEach((p, i) => {
    M.torso.setColorAt(i, p.top); M.head.setColorAt(i, p.skin); M.hair.setColorAt(i, p.hairC); M.hat.setColorAt(i, p.acc); M.skirt.setColorAt(i, p.bottom);
    for (const k of [0, 1]) { M.arm.setColorAt(i * 2 + k, p.top); M.thigh.setColorAt(i * 2 + k, p.skirt ? skinLeg : p.bottom); M.shin.setColorAt(i * 2 + k, p.skirt ? skinLeg : p.bottom); }
  });
    for (const m of Object.values(M)) if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
  paint(palette);
  if (PERIODS_OF[era]) loadWardrobe().then(w => { if (w) { paint(eraPalette(era, w)); api.update(0); } });

  // 位置：route 走法沿折線＋橫向偏移（靠右）
  const o = {};
  function along(R, s, out) {
    const c = R.cum; let i = 1; while (i < c.length - 1 && c[i] < s) i++;
    const a = R.pts[i - 1], b = R.pts[i], seg = c[i] - c[i - 1] || 1, t = Math.max(0, Math.min(1, (s - c[i - 1]) / seg));
    out.x = a[0] + (b[0] - a[0]) * t; out.z = a[1] + (b[1] - a[1]) * t; out.dx = (b[0] - a[0]) / seg; out.dz = (b[1] - a[1]) / seg; return out;
  }
  // 空間格：找附近的人做避讓
  const CELL = 2.5, grid = new Map(), gk = (x, z) => ((Math.floor(x / CELL) + 4096) * 8192 + Math.floor(z / CELL) + 4096);
  const root = new T.Matrix4(), tm = new T.Matrix4(), rm = new T.Matrix4(), m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), v3 = new T.Vector3(), sc = new T.Vector3(), hide = new T.Matrix4().makeScale(0, 0, 0);
  const local = (x, y, z, rx, rz = 0) => tm.makeTranslation(x, y, z).multiply(rm.makeRotationFromEuler(eul.set(rx, 0, rz)));
  const eul = new T.Euler(), sm = new T.Matrix4(), hm = new T.Matrix4();
  let clock = 0;
  api.update = (dt) => {
    dt = Math.min(dt || 0, 0.1); clock += dt;
    grid.clear(); for (const p of people) { const k = gk(p.x, p.z); (grid.get(k) || grid.set(k, []).get(k)).push(p); }
    for (let i = 0; i < N; i++) {
      const p = people[i];
      let want = p.idle || p.wait > 0 ? 0 : p.speed, fx = 0, fz = 0;
      if (p.wait > 0) p.wait -= dt;
      // 前進方向
      let hx, hz;
      if (p.R) { along(p.R, p.s, o); hx = o.dx * p.dir; hz = o.dz * p.dir; }
      else { const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz); if (d < 0.4) { if (p.wait <= 0 && !p.idle) { p.wait = 1 + r() * 5; p.tx = p.Z.x0 + r() * (p.Z.x1 - p.Z.x0); p.tz = p.Z.z0 + r() * (p.Z.z1 - p.Z.z0); } want = 0; hx = Math.sin(p.yaw); hz = Math.cos(p.yaw); } else { hx = dx / d; hz = dz / d; } }
      // 避讓：前方 2 m 內有人 → 往右讓、放慢
      let sideT = 0;
      const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const arr = grid.get((cx + a + 4096) * 8192 + cz + b + 4096); if (!arr) continue;
        for (const n of arr) {
          if (n === p) continue; const dx = n.x - p.x, dz = n.z - p.z, d2 = dx * dx + dz * dz; if (d2 > 4 || d2 < 1e-6) continue;
          const d = Math.sqrt(d2), ahead = (dx * hx + dz * hz) / d;
          if (d < 0.55) { fx -= dx / d * (0.55 - d) * 3; fz -= dz / d * (0.55 - d) * 3; }   // 太近：互推
          if (ahead > 0.5 && want > 0) { sideT += 0.7 * (1 - d / 2); if (d < 1.1 && (n.v < p.v * 0.6 || n.wait > 0 || n.idle)) want *= 0.55; }
        }
      }
      p.v += (want - p.v) * (1 - Math.exp(-dt * 3));
      if (p.R) {
        p.sideT = Math.min(1.1, sideT); p.side += (p.sideT - p.side) * (1 - Math.exp(-dt * 2.5));
        p.s += p.v * p.dir * dt;
        if (p.s < 0 || p.s > p.R.len) { p.s = Math.max(0, Math.min(p.R.len, p.s)); p.dir *= -1; p.wait = 0.5 + r() * 2.5; }
        along(p.R, p.s, o);
        const lat = (p.lane + p.side) * p.dir, nx = o.x - o.dz * lat, nz = o.z + o.dx * lat;   // 靠右走
        p.x = nx; p.z = nz; p.y = p.R.y || 0;
      } else {
        const sx = hx + fx - hz * sideT * 0.8, sz = hz + fz + hx * sideT * 0.8;   // 往右手邊讓
        const sl = Math.hypot(sx, sz) || 1; let nx = p.x + sx / sl * p.v * dt + fx * dt * 0.3, nz = p.z + sz / sl * p.v * dt + fz * dt * 0.3;
        if (blocked && blocked(nx, nz)) { nx = p.x; nz = p.z; p.tx = p.Z.x0 + r() * (p.Z.x1 - p.Z.x0); p.tz = p.Z.z0 + r() * (p.Z.z1 - p.Z.z0); }
        p.x = Math.min(p.Z.x1, Math.max(p.Z.x0, nx)); p.z = Math.min(p.Z.z1, Math.max(p.Z.z0, nz));
      }
      // 轉身有轉速上限，不會瞬間轉向
      if (p.v > 0.05 || p.R) { const ty = Math.atan2(hx - hz * (p.R ? 0 : sideT * 0.5), hz + hx * (p.R ? 0 : sideT * 0.5)); let d = Math.atan2(Math.sin(ty - p.yaw), Math.cos(ty - p.yaw)); const mx = 4 * dt; p.yaw += Math.max(-mx, Math.min(mx, d)); }
      // 步伐：一個循環走兩步
      const gait = Math.min(1, p.v / 0.9);
      p.phase += p.v * dt / (p.stride * p.scale) * Math.PI;
      const ph = p.phase, sn = Math.sin(ph), cs = Math.cos(ph), breathe = (1 - gait) * 0.006 * Math.sin(clock * 1.7 + p.speed * 9);
      const bob = gait * 0.022 * Math.cos(2 * ph) + breathe;
      root.compose(v3.set(p.x, p.y + bob * p.scale, p.z), q.setFromAxisAngle(up, p.yaw), sc.set(p.scale * p.wide, p.scale, p.scale));
      const lean = gait * 0.06;
      m4.multiplyMatrices(root, local(0, 0.88, 0, lean, gait * 0.025 * sn)).multiply(tm.makeTranslation(0, -0.88, 0));
      M.torso.setMatrixAt(i, m4); M.skirt.setMatrixAt(i, p.skirt ? sm.copy(m4).multiply(tm.makeTranslation(0, 0.9, 0)) : hide);
      const look = (1 - gait) * 0.35 * Math.sin(clock * 0.4 + p.phase);
      hm.multiplyMatrices(m4, tm.makeTranslation(0, 1.5, 0)).multiply(rm.makeRotationY(look)).multiply(tm.makeTranslation(0, -1.5, 0));
      M.head.setMatrixAt(i, hm); M.hair.setMatrixAt(i, p.hat ? hide : hm); M.hat.setMatrixAt(i, p.hat ? hm : hide);
      for (const [k, sg] of [[0, -1], [1, 1]]) {
        const w = sg * sn;   // 左腳往前時左手往後
        // 手臂（掛在肩上）
        m4.multiplyMatrices(root, tm.makeTranslation(0, 0.88, 0)).multiply(rm.makeRotationX(lean)).multiply(tm.makeTranslation(sg * 0.2, 1.43 - 0.88, 0)).multiply(rm.makeRotationFromEuler(eul.set(gait * 0.42 * w + 0.02, 0, sg * 0.07)));
        M.arm.setMatrixAt(i * 2 + k, m4);
        // 大腿、小腿（膝蓋在擺腿時彎）
        const th = -gait * 0.42 * w, kn = 0.06 + gait * 0.85 * Math.pow(Math.max(0, sg * cs), 1.4) * 0.9;
        m4.multiplyMatrices(root, tm.makeTranslation(sg * 0.088, 0.9, 0)).multiply(rm.makeRotationX(th));
        M.thigh.setMatrixAt(i * 2 + k, m4);
        m4.multiply(tm.makeTranslation(0, -0.46, 0)).multiply(rm.makeRotationX(kn));
        M.shin.setMatrixAt(i * 2 + k, m4);
      }
    }
    for (const m of Object.values(M)) m.instanceMatrix.needsUpdate = true;
  };
  api.update(0.016);
  api.people = people;
  Object.defineProperty(api, 'count', { get: () => N });
  api.dispose = () => { for (const m of Object.values(M)) { m.geometry.dispose(); m.dispose(); } mat.dispose(); };
  return api;
}
