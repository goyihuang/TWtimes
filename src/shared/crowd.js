// 會走路的行人群（共用）：積木手工低面數人形，頭、身體、雙臂、大腿、小腿分件，走路時擺手、抬腿、彎膝、上下起伏。
//
// ‧ 換裝：每人一套造型（src/shared/outfits.js），長袍、大襟衫、袴、旗袍、水手領、斗笠、瓜皮帽、辮子、盤髻…
//   依場景年代從衣櫥資料（public/data/wardrobe.json 每位人物的 kit 與 palette）挑人穿；同一種件全部行人共用一組 InstancedMesh
// ‧ 兩種走法：route（沿人行道折線來回走、靠右讓路）與 wander（在區域內挑目的地走過去、停一下再走）；
//   另有 spots（站在指定位置，可原地踏步）給片場固定主角與衣櫥 3D 試衣
// ‧ 避讓：附近 2 m 內前方有人就往自己右手邊讓、放慢；同一區不會穿過彼此
// 不用 AI 生成模型；面數：每人約 330–600 面。

import { T } from './three-ns.js';
import { crowdLooks, dressList, periodsOfEra, MODERN_PALETTES, ACTS, splitPiece } from './outfits.js';
import { loadFigures, dressSkinned, figureMaterials, boneTexture, writeBones, writeRegions, regionColors } from './figure.js';

// 場景天氣：下雨時所有跟著天氣的行人群（followWeather，預設是）七成撐傘。場景引擎換天氣時呼叫 setCrowdWeather
let weatherRain = false;
export function setCrowdWeather(w) { weatherRain = w === 'rain' || w === true; }

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// 年代配色（舊介面，保留給其他地方用）：衣櫥資料的 palette = [上衣, 下身, 配件]
const OLD = [['#e3dac5', '#3a4140', '#2a2a2a'], ['#aeac9d', '#4a4c46', '#3b2a1e'], ['#1f2a44', '#c9b38a', '#2b2b2b'], ['#75868a', '#3f474f', '#a99a76'], ['#e9e1cf', '#7c2f3a', '#2b2b2b'], ['#5d6b74', '#c9b994', '#3e3a33']];
/** 依年代取一組配色清單（每項 [上衣, 下身, 配件]）。wardrobe 沒載入時用內建配色。 */
export function eraPalette(era, wardrobe) {
  const ids = periodsOfEra(era);
  if (!ids) return { list: MODERN_PALETTES, old: false };
  if (!wardrobe?.personas) return { list: OLD, old: true };
  const list = wardrobe.personas.filter(p => ids.includes(p.period) && Array.isArray(p.palette)).map(p => Object.assign([...p.palette], { g: p.kit?.g || (/女|girl|woman|lady/.test((p.who?.zh || '') + (p.id || '')) ? 'f' : 'm') }));
  return { list: list.length ? list : MODERN_PALETTES, old: true };
}
// 穿長袍、長裙、袴、旗袍的人步子小一點（腿不會從裙子穿出來）
const LONG = /^(robe|longskirt|hakama|kimono|qipao|coat)(:|$)/, SHORT = /^skirt(:|$)/;
export const legSwing = kit => (kit.pieces || []).some(s => LONG.test(s)) ? 0.24 : (kit.pieces || []).some(s => SHORT.test(s)) ? 0.32 : 0.42;
let wardrobeP = null;
/** 衣櫥資料（只載一次） */
export function loadWardrobe() {
  if (!wardrobeP) wardrobeP = (typeof fetch === 'function' && typeof document !== 'undefined' ? fetch(new URL('data/wardrobe.json', document.baseURI)).then(r => r.ok ? r.json() : null).catch(() => null) : Promise.resolve(null));
  return wardrobeP;
}

/**
 * routes：[{ pts: [[x,z]…], y, width }]（人行道中心線，沿線來回走）
 * zones：[{ x0, x1, z0, z1, y }]（在區域內閒逛）
 * spots：[{ x, z, y, yaw, walk }]（站定位置；walk＝原地踏步）——片場主角、衣櫥試衣用
 * era：場景年代（'now'、'1936'、'qing'、'jp-modern'、或四位數年份）；looks：直接指定每人造型（outfits.js makeLook / leadLook）
 */
export function createCrowd({ routes = [], zones = [], spots = [], count = 120, seed = 1, era = 'now', looks = null, idle = 0.18, blocked = null, figures = true, followWeather = true, shadows = true } = {}) {
  const r = rng(seed * 97 + 13), group = new T.Group(); group.name = 'crowd';
  const api = { group, people: [], update() { }, dispose() { }, dress() { }, get count() { return 0; } };
  routes = routes.filter(R => R.pts.length >= 2).map(R => { const cum = [0]; for (let i = 1; i < R.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(R.pts[i][0] - R.pts[i - 1][0], R.pts[i][1] - R.pts[i - 1][1])); return { ...R, cum, len: cum[cum.length - 1] }; }).filter(R => R.len > 6);
  // 只有 spots：人數＝站位數；和 routes／zones 混用：站位另外加在 count 之上（舊街景的「等人的人」）
  const nS = spots.length;
  if (nS && !routes.length && !zones.length) count = nS; else count += nS;
  // route.n：這條路固定幾個人（其餘依長度隨機分）
  const quota = []; for (const R of routes) for (let k = 0; k < (R.n || 0); k++) quota.push(R);
  if (!routes.length && !zones.length && !spots.length) return api;
  const totalLen = routes.reduce((s, R) => s + R.len, 0);
  const pickRoute = () => { let x = r() * totalLen; for (const R of routes) if ((x -= R.len) <= 0) return R; return routes[0]; };
  const people = [];
  const BONES = ['torso', 'head', 'armL', 'armR', 'foreL', 'foreR', 'thighL', 'thighR', 'shinL', 'shinR'];
  for (let i = 0; i < count; i++) {
    const p = {
      look: null, woman: false, scale: 1, wide: 1,
      speed: 1.05 + r() * 0.45, stride: 0.68 + r() * 0.1, phase: r() * 6.28, x: 0, z: 0, y: 0, yaw: r() * 6.28, v: 0, side: 0, sideT: 0, wait: 0, idle: r() < idle,
      B: Object.fromEntries(BONES.map(b => [b, new T.Matrix4()])),
    };
    if (i < nS) {
      const S = spots[i]; Object.assign(p, { S, x: S.x || 0, z: S.z || 0, y: S.y || 0, yaw: S.yaw || 0, idle: !S.walk, speed: 1.1, stride: 0.72 });
    } else if (routes.length && (quota.length || i % 5 || !zones.length)) {
      const R = quota.length ? quota.shift() : pickRoute(); Object.assign(p, { R, s: r() * R.len, dir: r() < 0.5 ? 1 : -1, lane: (0.25 + r() * 0.45) * Math.min(1, (R.width || 2) / 2.4) });
    } else if (zones.length) {
      const Z = zones[(r() * zones.length) | 0]; Object.assign(p, { Z, x: Z.x0 + r() * (Z.x1 - Z.x0), z: Z.z0 + r() * (Z.z1 - Z.z0), y: Z.y || 0 }); p.tx = p.x; p.tz = p.z;
    } else continue;
    people.push(p);
  }
  const N = people.length;
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  // 換裝：同一種件（key）全部人共用一組 InstancedMesh；換衣服時重建這些 InstancedMesh（幾何是共用快取，不 dispose）
  // 兩種畫法：素體（第二期，Blender 手工人形＋骨頭貼圖蒙皮）載到之前、或 Node 測試時，用第一期積木人
  let meshes = [], F = null, tex = null, figMat = null;
  const col = new T.Color(), ident = new T.Matrix4();
  // 下雨：七成的人撐傘（舊年代油紙傘、現代各色雨傘）；本來就拿東西的人不撐
  let rain = false, base = null;
  const OIL = ['#c9a35a', '#b8873e', '#8f3a2c', '#d8c08a'], UMB = ['#1d2433', '#2c4a6e', '#7a2430', '#3d5a40', '#e8e4da', '#3b3b40', '#c9a227'];
  const rainy = (L, i) => {
    const k = L.kit, h = (i * 2654435761 >>> 0) % 100;
    if (k.act || h >= 70 || (k.pieces || []).some(x => splitPiece(x)[0] === 'parasol')) return L;
    const pal = L.id && !L.lead ? OIL : UMB;
    return { ...L, kit: { ...k, act: 'umbrella', actColor: pal[h % pal.length] } };
  };
  api.setRain = on => { on = !!on; if (on === rain) return; rain = on; if (base) dress(base); };
  function dress(list) {
    base = list; const src = list;
    if (rain) list = list.map((L, i) => rainy(L, i));
    for (const m of meshes) { group.remove(m.mesh); m.mesh.dispose(); }
    const byKey = new Map();
    people.forEach((p, i) => {
      const L = list[i % list.length]; p.look = L; p.act = ACTS[L.kit.act] || null; p.legSwing = legSwing(L.kit); p.woman = L.woman; p.scale = L.scale; p.wide = F ? 1 : L.kit.age ? 1 : p.woman ? 0.9 : 1.04;
      const items = F ? dressSkinned(L, F) : dressList(L);
      for (const d of items) { let e = byKey.get(d.key); if (!e) byKey.set(d.key, e = { geo: d.geo, key: d.key, region: F && d.color == null, list: [] }); e.list.push([i, d.bone, d.color]); }
      if (F) writeRegions(tex, i, regionColors(L));
    });
    meshes = [...byKey.values()].map(e => {
      const m = new T.InstancedMesh(e.geo, F ? (e.region ? figMat.body.mat : figMat.piece.mat) : mat, e.list.length); m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      m.castShadow = shadows && !e.key.startsWith('h:'); m.receiveShadow = false; m.frustumCulled = false; m.name = 'crowd-' + e.key;
      if (F) {
        m.customDepthMaterial = figMat.body.depth;
        const rows = new Float32Array(e.list.length); e.list.forEach(([i], j) => { rows[j] = i; m.setMatrixAt(j, ident); });
        const g = new T.BufferGeometry(); g.setIndex(e.geo.index); for (const [k, a] of Object.entries(e.geo.attributes)) g.setAttribute(k, a); g.setAttribute('aRow', new T.InstancedBufferAttribute(rows, 1)); m.geometry = g;   // 每組自己的 aRow，頂點資料共用
      }
      if (!e.region) { e.list.forEach(([, , c], j) => m.setColorAt(j, col.set(c))); if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      group.add(m); return { mesh: m, list: e.list };
    });
    api.looks = src; api.skinned = !!F;
    if (api.ready) api.update(0);
  }
  // 素體載入後改用蒙皮人形（同一批人、同一套衣服）
  if (figures) loadFigures().then(f => {
    if (!f || api.disposed) return;
    F = f; tex = boneTexture(N); figMat = { body: figureMaterials(tex, true), piece: figureMaterials(tex, false) };
    dress(api.looks);
  });
  api.dress = dress;
  dress(looks || crowdLooks(era, null, N, seed));
  if (!looks && periodsOfEra(era)) loadWardrobe().then(w => { if (w) dress(crowdLooks(era, w, N, seed)); });

  // 位置：route 走法沿折線＋橫向偏移（靠右）
  const o = {};
  function along(R, s, out) {
    const c = R.cum; let i = 1; while (i < c.length - 1 && c[i] < s) i++;
    const a = R.pts[i - 1], b = R.pts[i], seg = c[i] - c[i - 1] || 1, t = Math.max(0, Math.min(1, (s - c[i - 1]) / seg));
    out.x = a[0] + (b[0] - a[0]) * t; out.z = a[1] + (b[1] - a[1]) * t; out.dx = (b[0] - a[0]) / seg; out.dz = (b[1] - a[1]) / seg; return out;
  }
  // 空間格：找附近的人做避讓
  const CELL = 2.5, grid = new Map(), gk = (x, z) => ((Math.floor(x / CELL) + 4096) * 8192 + Math.floor(z / CELL) + 4096);
  const root = new T.Matrix4(), tm = new T.Matrix4(), rm = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), v3 = new T.Vector3(), sc = new T.Vector3();
  const local = (x, y, z, rx, rz = 0) => tm.makeTranslation(x, y, z).multiply(rm.makeRotationFromEuler(eul.set(rx, 0, rz)));
  const eul = new T.Euler();
  let clock = 0;
  api.update = (dt) => {
    dt = Math.min(dt || 0, 0.1); clock += dt;
    if (followWeather && weatherRain !== rain) api.setRain(weatherRain);
    grid.clear(); for (const p of people) { const k = gk(p.x, p.z); (grid.get(k) || grid.set(k, []).get(k)).push(p); }
    for (let i = 0; i < N; i++) {
      const p = people[i];
      if (p.S) {   // 站定（原地踏步）
        p.v += ((p.S.walk ? p.speed : 0) - p.v) * (1 - Math.exp(-dt * 3));
        p.x = p.S.x || 0; p.z = p.S.z || 0; p.y = p.S.y || 0; p.yaw = p.S.yaw || 0;
      } else {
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
      }
      // 步伐：一個循環走兩步
      const gait = Math.min(1, p.v / 0.9);
      p.phase += p.v * dt / (p.stride * p.scale) * Math.PI;
      const ph = p.phase, sn = Math.sin(ph), cs = Math.cos(ph), breathe = (1 - gait) * 0.006 * Math.sin(clock * 1.7 + p.speed * 9);
      const bob = gait * 0.022 * Math.cos(2 * ph) + breathe;
      root.compose(v3.set(p.x, p.y + bob * p.scale, p.z), q.setFromAxisAngle(up, p.yaw), sc.set(p.scale * p.wide, p.scale, p.scale));
      const lean = gait * 0.06, B = p.B;
      B.torso.multiplyMatrices(root, local(0, 0.88, 0, lean, gait * 0.025 * sn)).multiply(tm.makeTranslation(0, -0.88, 0));
      const look = p.S ? 0 : (1 - gait) * 0.35 * Math.sin(clock * 0.4 + p.phase);
      B.head.multiplyMatrices(B.torso, tm.makeTranslation(0, 1.5, 0)).multiply(rm.makeRotationY(look)).multiply(tm.makeTranslation(0, -1.5, 0));
      for (const [s, sg] of [['L', -1], ['R', 1]]) {
        const w = sg * sn;   // 左腳往前時左手往後
        // 手臂（掛在肩上；寬袖、長袍的人手擺小一點）
        const swing = p.look?.kit.arms === 'wide' ? 0.3 : 0.42, pose = p.act?.[s];   // 拿東西的那隻手固定姿勢（撐傘、扶扁擔、提籃）
        const ax = pose ? pose[0] + gait * 0.03 * cs : gait * (p.act?.swing ?? swing) * w + 0.02, fx = pose ? pose[1] : -(0.12 + gait * 0.4 * Math.max(0, -w));
        B['arm' + s].multiplyMatrices(root, tm.makeTranslation(0, 0.88, 0)).multiply(rm.makeRotationX(lean)).multiply(tm.makeTranslation(sg * 0.2, 1.43 - 0.88, 0)).multiply(rm.makeRotationFromEuler(eul.set(ax, 0, sg * (pose ? 0.03 : 0.07))));
        // 前臂（素體才有手肘）：往前擺時手肘彎多一點
        B['fore' + s].copy(B['arm' + s]).multiply(tm.makeTranslation(0, -0.29, 0)).multiply(rm.makeRotationX(fx));
        // 大腿、小腿（膝蓋在擺腿時彎）
        const th = -gait * (p.legSwing || 0.42) * w, kn = 0.06 + gait * 0.85 * Math.pow(Math.max(0, sg * cs), 1.4) * 0.9;
        B['thigh' + s].multiplyMatrices(root, tm.makeTranslation(sg * 0.088, 0.9, 0)).multiply(rm.makeRotationX(th));
        B['shin' + s].copy(B['thigh' + s]).multiply(tm.makeTranslation(0, -0.46, 0)).multiply(rm.makeRotationX(kn));
      }
      if (F) writeBones(tex, i, B, root);
    }
    if (F) { tex.needsUpdate = true; return; }
    for (const { mesh, list } of meshes) { for (let j = 0; j < list.length; j++) mesh.setMatrixAt(j, people[list[j][0]].B[list[j][1]]); mesh.instanceMatrix.needsUpdate = true; }
  };
  api.ready = true;
  api.update(0.016);
  api.people = people;
  Object.defineProperty(api, 'count', { get: () => N });
  api.dispose = () => { api.disposed = true; for (const m of meshes) { m.mesh.dispose(); if (F) m.mesh.geometry.dispose(); } mat.dispose(); tex?.dispose(); };
  return api;
}
