// 彰化站與扇形車庫各年代街景：地面、道路、街廓、鐵道、月臺、樹、路燈、人車。
// 世界座標沿用 public/changhua-map.js（OSM 轉公尺，x 東、z 南）；站房與月臺用站房本地座標（src/sites/changhua-station-geo.js）。
// 歷史街屋只以現代主要道路兩側的建物外框位置「示意密度」，高度與外觀依年代推估，非測繪成果。
import * as T from 'three';
import { impostorTrees, impostorSupported } from '../shared/impostor-trees.js';
import { rng, merge, tex, facadeTextures, groundTexture, glowTex, ribbon, obb, extrudeFootprint, roofCap, paint } from '../tainan/kit.js';
import { wallFor } from '../streetscape/build.js';
import { createCrowd } from '../shared/crowd.js';
import { buildTraffic, canopyGeo, palmGeo } from '../tainan/scenery.js';
import { loopOf } from '../tainan/lanes.js';
import { STATION_AT, YAW, stationToWorld, worldToStation, ROUNDHOUSE_PIVOT } from '../sites/changhua-station-geo.js';
import { buildStation } from '../sites/changhua-station.js';
import { buildRoundhouse, inRoundhouse } from '../sites/changhua-roundhouse.js';
import { trainSet } from '../sites/rolling-stock.js';
import { blockKit } from '../sites/block-kit.js';

// 月臺（站房本地座標 z 範圍；軌道中心見 TRACKS）。OSM 月臺與軌道彼此對不齊，依軌道位置重新配置
export const TRACKS = [-16.4, -25.7, -28.8, -38.6, -43.8];
export const PLATFORMS = [{ z0: -14.8, z1: -13.2, x0: -95, x1: 120, h: 0.9 }, { z0: -24.1, z1: -18.0, x0: -110, x1: 130, h: 0.9 }, { z0: -37.0, z1: -30.4, x0: -100, x1: 110, h: 0.9 }];
const MAIN = /^(中正路|光復路|三民路|長安街|彰美路|民生路|和平路|辭修路|成功路)/;
const SKIP_ROADS = new Set(['footway', 'steps', 'path', 'cycleway', 'corridor', 'pedestrian']);

function std(o) { return new T.MeshStandardMaterial({ roughness: 0.85, ...o }); }
function shade(o, cast = true) { o.traverse(m => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = true; } }); return o; }
function instanced(geo, mat, mats, colors) {
  const m = new T.InstancedMesh(geo, mat, mats.length); mats.forEach((x, i) => m.setMatrixAt(i, x));
  if (colors) colors.forEach((c, i) => m.setColorAt(i, new T.Color(c))); m.castShadow = m.receiveShadow = true; return m;
}
const M4 = (x, y, z, ry = 0, s = 1, sy = s) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0)), new T.Vector3(s, sy, s));
function boxG(w, h, d, x, y, z, c) { const g = new T.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); return paint(g, c); }
function cylG(r0, r1, h, x, y, z, c, seg = 10) { const g = new T.CylinderGeometry(r1, r0, h, seg); g.translate(x, y + h / 2, z); return paint(g, c); }
const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z); };
const distTo = (x, z, lines) => { let d = Infinity; for (const l of lines) for (let i = 1; i < l.points.length; i++) d = Math.min(d, segDist(x, z, l.points[i - 1], l.points[i])); return d; };
const centroid = p => [p.reduce((s, v) => s + v[0], 0) / p.length, p.reduce((s, v) => s + v[1], 0) / p.length];
const polyArea = p => { let a = 0; for (let i = 0; i < p.length; i++) { const [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length]; a += ax * bz - bx * az; } return Math.abs(a / 2); };
// 站房、月臺、軌道一帶（站房本地座標）
const inStationZone = (x, z, pad = 0) => { const [u, v] = worldToStation(x, z); return u > -130 - pad && u < 150 + pad && v > -66 - pad && v < 20 + pad; };
const inPlaza = (x, z) => { const [u, v] = worldToStation(x, z); return u > -48 && u < 52 && v > 12 && v < 96; };
const isRoundhouseTrack = l => l.points.some(([x, z]) => Math.hypot(x - ROUNDHOUSE_PIVOT[0], z - ROUNDHOUSE_PIVOT[1]) < 75);

// 站房本地座標系的群組（廣場、月臺、站房掛在這裡）
function stationFrame() { const g = new T.Group(); g.position.set(STATION_AT[0], 0, STATION_AT[1]); g.rotation.y = YAW; return g; }

// ═════ 年代街景 ═════
export function buildEra(era, map, { renderer, hooks = {} } = {}) {
  const g = new T.Group(); g.name = 'era-' + era.id;
  const r = rng(Number(era.year) * 7 + 3), nightMats = [], wetMats = [], glows = [], movers = [];
  const wet = m => { wetMats.push({ m, rough: m.roughness, color: m.color.clone() }); return m; };
  const local = stationFrame(); g.add(local);
  const old = Number(era.year) < 1950;

  // ── 地面 ──
  const groundMat = wet(std({ map: tex(era.roads === 'asphalt' ? 'brushed_concrete_03.jpg' : 'gravel_road.jpg', 200), color: era.roads === 'earth' ? 0xb9a47f : era.roads === 'gravel' ? 0xc2b393 : 0xd0c6ae, roughness: 0.95 }));
  const ground = new T.Mesh(new T.PlaneGeometry(2400, 2400), groundMat); ground.rotation.x = -Math.PI / 2; ground.position.set(80, 0, -20); ground.receiveShadow = true; g.add(ground);
  // 1905：城外還有大片田地（1935 空照仍可見），以綠色田塊示意
  if (era.id === '1905') {
    const fields = [], fr = rng(9);
    for (let i = 0; i < 140; i++) { const x = -420 + fr() * 900, z = -520 + fr() * 900; if (Math.hypot(x - 120, z - 260) < 230 || inStationZone(x, z, 30)) continue; const f = new T.PlaneGeometry(30 + fr() * 30, 18 + fr() * 24); f.rotateX(-Math.PI / 2); f.rotateY(YAW + (fr() < 0.5 ? 0 : Math.PI / 2)); f.translate(x, 0.03, z); fields.push(paint(f, [0x8fa25e, 0x9fae6a, 0x7f9a58, 0xa9a76b][(fr() * 4) | 0])); }
    g.add(shade(new T.Mesh(merge(fields), std({ vertexColors: true, roughness: 1 })), false));
  }

  // ── 站前廣場（站房本地座標）──
  const plazaMat = wet(std({ map: tex(era.plaza === 'earth' ? 'gravel_road.jpg' : era.plaza === 'gravel' ? 'gravel_road.jpg' : 'plaza-pavers.jpg', 1), color: era.plaza === 'earth' ? 0xb89f78 : era.plaza === 'gravel' ? 0xcbbb9a : era.plaza === 'asphalt' ? 0x8c8b86 : 0xd8d0c0, roughness: 0.85 }));
  const pg = new T.PlaneGeometry(96, era.plaza === 'roundabout' ? 34 : 60); pg.rotateX(-Math.PI / 2); pg.translate(2, 0.045, era.plaza === 'roundabout' ? 30 : 43);
  { const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 96 / 6, uv.getY(i) * 60 / 6); }
  local.add(shade(new T.Mesh(pg, plazaMat), false));
  if (era.plaza === 'roundabout') {
    // 站前圓環（OSM 廣場外框 squares[0]）：草地、花壇、大王椰子
    const isl = map.squares?.[0];
    if (isl) {
      const kerb = new T.Mesh(roofCap(isl, 0.3), wet(std({ color: 0xbdb6a6, roughness: 0.85 }))); g.add(shade(kerb, false));
      const [ix, iz] = centroid(isl), inner = isl.map(([x, z]) => [ix + (x - ix) * 0.9, iz + (z - iz) * 0.9]);
      g.add(shade(new T.Mesh(roofCap(inner, 0.38), std({ color: 0x5f7f3c, roughness: 1 })), false));
      const flowers = []; for (let k = 0; k < 160; k++) { const t = r(), [ax, az] = inner[(t * inner.length) | 0], s = 0.55 + r() * 0.25; flowers.push(M4(ix + (ax - ix) * s, 0.42, iz + (az - iz) * s, r() * 3, 0.5 + r() * 0.4)); }
      g.add(instanced(new T.IcosahedronGeometry(0.6, 1), std({ roughness: 0.9 }), flowers, flowers.map(() => [0xc7384a, 0xe8b13a, 0xd96b8f, 0xf0e6d2, 0x8a4fa8][(r() * 5) | 0])));
    }
  }
  if (era.gate) {   // 站前石柱與鐵欄杆（第一代站房照片）
    const k = blockKit({ stone: { color: 0xaaa392, roughness: 0.95, wet: true }, iron: { color: 0x2d302e, roughness: 0.5, metalness: 0.5 } }, hooks);
    for (const x of [-46, -30, -14, 14, 30, 46]) k.box('stone', 1.3, 2.1, 1.3, x, 0, 62).box('stone', 1.55, 0.3, 1.55, x, 2.1, 62);
    for (const [a, b] of [[-46, -14], [14, 46]]) { k.box('stone', b - a, 0.6, 0.6, (a + b) / 2, 0, 62); for (let x = a + 0.4; x < b; x += 0.35) k.box('iron', 0.05, 1.1, 0.05, x, 0.6, 62); k.box('iron', b - a, 0.06, 0.06, (a + b) / 2, 1.65, 62); }
    local.add(k.finish('站前石柱'));
  }

  // ── 道路 ──
  const roads = (map.roads || []).filter(rd => !SKIP_ROADS.has(rd.type) && (era.blocks === 'osm' || era.blocks === 'postwar' ? true : era.blocks === 'shophouse' ? rd.type !== 'service' : rd.type === 'tertiary'));
  const roadMat = wet(std({ map: tex(era.roads === 'asphalt' ? 'worn_asphalt.jpg' : 'gravel_road.jpg', 1), color: era.roads === 'earth' ? 0xa88d6c : era.roads === 'gravel' ? 0xb4a587 : 0x76777b, roughness: era.roads === 'asphalt' ? 0.9 : 0.97 }));
  const roadG = [], curbG = [], lineG = [];
  for (const rd of roads) {
    const w = rd.width || 6; roadG.push(ribbon(rd.points, w, 0.06, 10));
    if (era.roads === 'asphalt' && rd.type !== 'service') {
      for (const s of [-1, 1]) { const off = rd.points.map((p, i) => { const a = rd.points[Math.max(0, i - 1)], b = rd.points[Math.min(rd.points.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - (b[1] - a[1]) / L * s * (w / 2 + 1.4), p[1] + (b[0] - a[0]) / L * s * (w / 2 + 1.4)]; }); curbG.push(ribbon(off, 2.8, 0.12, 4)); }
      if (w > 7) lineG.push(ribbon(rd.points, 0.15, 0.075, 1));
    }
  }
  if (roadG.length) g.add(shade(new T.Mesh(merge(roadG), roadMat), false));
  if (curbG.length) g.add(shade(new T.Mesh(merge(curbG), wet(std({ color: 0xbdb8ab, roughness: 0.9 }))), false));
  if (lineG.length) g.add(new T.Mesh(merge(lineG), std({ color: 0xe8e2cf, roughness: 0.6 })));

  // ── 街廓 ──
  buildBlocks(g, era, map, roads, r, nightMats);

  // ── 鐵道 ──
  const rails = (map.rails || []).filter(l => l.type !== 'disused' && (era.roundhouse || !isRoundhouseTrack(l)));
  buildRail(g, local, era, rails, wet, r, hooks);

  // ── 扇形車庫 ──
  const rh = buildRoundhouse(era, hooks); g.add(rh.group); movers.push(...rh.movers);
  if (era.waterTower) {   // 給水塔與煤水臺（位置示意）
    const k = blockKit({ iron: { color: 0x3b403d, roughness: 0.6, metalness: 0.5 }, tank: { color: 0x4f5650, roughness: 0.6, metalness: 0.4, wet: true }, coal: { color: 0x2a2826, roughness: 1 }, conc: { color: 0xb9b19d, roughness: 0.95, wet: true } }, hooks);
    for (const [dx, dz] of [[-2, -2], [2, -2], [2, 2], [-2, 2]]) k.box('iron', 0.3, 9, 0.3, 125 + dx, 0, -215 + dz);
    k.cyl('tank', 3.2, 3.2, 3.6, 125, 9, -215, 20).cyl('iron', 3.4, 0.4, 0.8, 125, 12.6, -215, 20);
    k.box('conc', 14, 2.6, 5, 120, 0, -240).box('coal', 12, 1.2, 4, 120, 2.6, -240);
    g.add(k.finish('給水塔'));
  }

  // ── 樹、棕櫚 ──
  const trees = [], palms = [];
  for (const rd of roads.filter(x => MAIN.test(x.name || '') && x.type !== 'service')) for (let i = 1; i < rd.points.length; i++) {
    const [ax, az] = rd.points[i - 1], [bx, bz] = rd.points[i], L = Math.hypot(bx - ax, bz - az), w = rd.width || 6;
    for (let d = 6; d < L; d += old ? 18 : 12) for (const s of [-1, 1]) {
      const t = d / L, x = ax + (bx - ax) * t - (bz - az) / L * s * (w / 2 + 2.2), z = az + (bz - az) * t + (bx - ax) / L * s * (w / 2 + 2.2);
      if (inStationZone(x, z, 4) || inPlaza(x, z) || inRoundhouse(x, z, 8) || distTo(x, z, rails) < 6) continue;
      if (r() < (old ? 0.45 : 0.7)) trees.push([x, z, 0.8 + r() * 0.45]);
    }
  }
  if (era.palms) {
    for (let x = -40; x <= 44; x += 12) if (Math.abs(x) > 9) { const [X, Z] = stationToWorld(x, 15.6); palms.push([X, Z, 1 + r() * 0.1]); }
    const isl = map.squares?.[0]; if (isl) { const [ix, iz] = centroid(isl); for (let k = 0; k < 10; k++) { const [ax, az] = isl[(k * isl.length / 10) | 0]; palms.push([ix + (ax - ix) * 0.7, iz + (az - iz) * 0.7, 0.95 + r() * 0.12]); } }
  }
  if (old) for (const [x, z, s] of [[-44, 22, 1.4], [46, 24, 1.2], [-52, 40, 1.1]]) { const [X, Z] = stationToWorld(x, z); trees.push([X, Z, s]); }   // 明信片：站房兩側大樹
  if (renderer && impostorSupported(renderer)) {
    const yaw = () => new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), r() * 6.28);
    const imp = (kind, list, f) => { if (!list.length) return true; const im = impostorTrees(renderer, T, kind, list.length); if (!im) return false; list.forEach((t, i) => { im.setMatrixAt(i, f(t)); im.setColorAt(i, new T.Color().setHSL(0.22 + r() * 0.1, 0.25 + r() * 0.3, 0.82 + r() * 0.22)); }); g.add(im); return true; };
    const okB = imp('broad', trees.filter(t => t[2] < 1.25), ([x, z, s]) => new T.Matrix4().compose(new T.Vector3(x, 0, z), yaw(), new T.Vector3(s * 1.15, s * 1.15 * (0.9 + r() * 0.25), s * 1.15)));
    const okY = imp('banyan', trees.filter(t => t[2] >= 1.25), ([x, z, s]) => new T.Matrix4().compose(new T.Vector3(x, 0, z), yaw(), new T.Vector3(s * 0.8, s * 0.8, s * 0.8)));
    if (okB && okY) trees.length = 0;
    if (imp('palm', palms, ([x, z, s]) => new T.Matrix4().compose(new T.Vector3(x, 0.3, z), yaw(), new T.Vector3(s, s, s)))) palms.length = 0;
  }
  if (trees.length) {
    const tm = [], cm = [[], [], []];
    for (const [x, z, s] of trees) { tm.push(M4(x, 0, z, 0, s)); cm[(r() * 3) | 0].push(new T.Matrix4().compose(new T.Vector3(x, 5.6 * s, z), new T.Quaternion().setFromEuler(new T.Euler(0, r() * 6, 0)), new T.Vector3(4.2 * s, 3.6 * s * (0.9 + r() * 0.3), 4.2 * s))); }
    g.add(instanced(cylG(0.35, 0.22, 5.2, 0, 0, 0, 0x5a4636, 7), std({ color: 0x5a4636, roughness: 0.95 }), tm));
    cm.forEach((list, i) => list.length && g.add(instanced(canopyGeo(i * 11 + 3, r), std({ vertexColors: true, roughness: 0.9 }), list)));
  }
  if (palms.length) g.add(instanced(palmGeo(), std({ vertexColors: true, roughness: 0.85, side: T.DoubleSide }), palms.map(([x, z, s]) => M4(x, 0.3, z, r() * 6, s))));

  // ── 路燈 ──
  // 站前正面鏡位的視線上不放路燈（擋住站房正中）
  const inFrontView = (x, z) => { const [u, v] = worldToStation(x, z); return Math.abs(u) < 7 && v > 20 && v < 80; };
  const lampPts = [];
  for (const x of [-44, -29, 31, 46]) lampPts.push(stationToWorld(x, era.plaza === 'roundabout' ? 47 : 72));
  for (const rd of roads.filter(x => MAIN.test(x.name || '') && x.type !== 'service')) for (let i = 1; i < rd.points.length; i++) {
    const [ax, az] = rd.points[i - 1], [bx, bz] = rd.points[i], L = Math.hypot(bx - ax, bz - az), w = rd.width || 6;
    for (let d = 10; d < L; d += old ? 40 : 30) { const t = d / L, x = ax + (bx - ax) * t - (bz - az) / L * (w / 2 + 0.9), z = az + (bz - az) * t + (bx - ax) / L * (w / 2 + 0.9); if (!inStationZone(x, z, 3) && !inRoundhouse(x, z, 5) && distTo(x, z, rails) > 5 && !inFrontView(x, z)) lampPts.push([x, z]); }
  }
  const H = old ? 4.6 : era.year < 2000 ? 7.5 : 9;
  const poleG = old ? merge([cylG(0.13, 0.08, H, 0, 0, 0, 0x2f322e, 8), cylG(0.24, 0.24, 0.6, 0, 0, 0, 0x2f322e, 8), boxG(0.9, 0.08, 0.08, 0, H - 0.2, 0, 0x2f322e)]) : merge([cylG(0.14, 0.1, H, 0, 0, 0, 0x8c918f, 8), boxG(1.8, 0.12, 0.12, 0.9, H - 0.1, 0, 0x8c918f), boxG(0.7, 0.16, 0.36, 1.75, H - 0.25, 0, 0x6c706f)]);
  const yawOf = ([x, z]) => Math.atan2(x - STATION_AT[0], z - STATION_AT[1]);
  g.add(instanced(poleG, std({ vertexColors: true, roughness: 0.5, metalness: 0.5 }), lampPts.map(p => M4(p[0], 0, p[1], yawOf(p)))));
  const bulbM = new T.MeshStandardMaterial({ color: 0xfff4dd, emissive: 0xffc27a, emissiveIntensity: 0.1 }); nightMats.push({ m: bulbM, k: 8, kind: 'bulb' });
  const bulbOff = old ? [0, H + 0.15] : [1.75, H - 0.38];
  const bulbAt = p => [p[0] + Math.cos(yawOf(p)) * bulbOff[0], p[1] - Math.sin(yawOf(p)) * bulbOff[0]];   // 燈臂沿桿子本地 +x
  g.add(instanced(old ? new T.SphereGeometry(0.28, 12, 8) : new T.BoxGeometry(0.6, 0.06, 0.3), bulbM, lampPts.map(p => { const [x, z] = bulbAt(p); return M4(x, bulbOff[1], z, yawOf(p)); })));
  const poolM = new T.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0, color: 0xffd9a0 });
  const pool = new T.PlaneGeometry(1, 1); pool.rotateX(-Math.PI / 2);
  g.add(instanced(pool, poolM, lampPts.map(p => { const [x, z] = bulbAt(p); return M4(x, 0.16, z, 0, old ? 10 : 15, 1); }))); glows.push(poolM);

  // ── 站房 ──
  local.add(buildStation(era, hooks));

  // ── 人與車 ──
  const lanes = laneLoops(roads.filter(x => MAIN.test(x.name || '') && x.type !== 'service' && (x.width || 6) >= 6));
  if (lanes.length) buildTraffic(g, { ...era, roads: era.roads }, r, movers, lanes, false);
  const n = old ? 80 : 130;
  const zones = [{ x0: -40, x1: 42, z0: 14, z1: era.plaza === 'roundabout' ? 40 : 52, y: 0 }, { x0: -60, x1: 60, z0: PLATFORMS[1].z0 + 0.6, z1: PLATFORMS[1].z1 - 0.6, y: 0.9 }];
  const crowd = createCrowd({ zones: [zones[0], zones[0], zones[0], zones[1]], count: n, seed: Number(era.year), era: era.id === '2019' || era.id === '2026' ? 'now' : era.id === '1959' ? '1970' : era.id === '1905' ? '1900' : '1936', idle: 0.3 });
  local.add(crowd.group); movers.push(dt => crowd.update(dt));
  if (era.roundhouse === 'modern') {   // 扇形車庫參觀人潮（觀景臺前空地）
    const c2 = createCrowd({ zones: [{ x0: 178, x1: 196, z0: -248, z1: -236, y: 0 }], count: 36, seed: 7 + Number(era.year), era: 'now', idle: 0.5 });
    g.add(c2.group); movers.push(dt => c2.update(dt));
  }
  return { group: g, nightMats, wetMats, glows, movers };
}

// 主要道路 → 車道循環：每條路兩個方向各一線（靠右），走到盡頭從頭再進場
function laneLoops(roads) {
  const lanes = [];
  for (const rd of roads) {
    const p = rd.points; if (p.length < 2) continue;
    let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (len < 60) continue;
    for (const dir of [1, -1]) {
      const pts = dir > 0 ? p : p.slice().reverse(), off = (rd.width || 6) / 4;
      const shifted = pts.map((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [q[0] - (b[1] - a[1]) / L * off, q[1] + (b[0] - a[0]) / L * off]; });
      lanes.push({ id: rd.id + (dir > 0 ? 'f' : 'b'), loop: loopOf(shifted), wrap: true });
    }
  }
  return lanes;
}

function buildBlocks(g, era, map, roads, r, nightMats) {
  const kind = era.blocks, tint = { tile: [0xc9b897, 0xb9a785, 0xd4c4a2], shophouse: [0xe1d6bd, 0xd3c3a2, 0xcab9a0, 0xe4dccb, 0xbfb299], postwar: [0xe3ddcf, 0xd2cfc2, 0xc9c1ae, 0xb8bfba, 0xd9d2bf] }[kind];
  const facKind = kind === 'osm' ? 'modern' : kind === 'postwar' ? 'postwar' : 'shophouse';
  const { day, night } = facadeTextures(facKind), gtex = groundTexture(facKind === 'modern' ? 'modern' : 'old');
  const wallM = new T.MeshStandardMaterial({ map: day, vertexColors: true, roughness: 0.85, side: T.DoubleSide, emissiveMap: night, emissive: 0xffffff, emissiveIntensity: 0 });
  nightMats.push({ m: wallM, k: 1.1, kind: 'window' });
  const groundM = new T.MeshStandardMaterial({ map: gtex, vertexColors: true, roughness: 0.8, side: T.DoubleSide });
  const roofM = new T.MeshStandardMaterial({ color: kind === 'osm' ? 0xffffff : 0x9a968c, vertexColors: kind === 'osm', roughness: 0.95, side: T.DoubleSide });
  const tileRoofM = new T.MeshStandardMaterial({ map: tex('roof_09.jpg', 1), color: 0x6c6a66, roughness: 0.8, side: T.DoubleSide });
  const ROOF_CONCRETE = [0xa9a69f, 0x9c9990, 0xb5b0a6, 0x8f8d87, 0xa39b8e], ROOF_SHEET = [0x3f6f9a, 0x4f8a8b, 0xb5523f, 0xd9d6cf, 0x6b7f5a, 0x3d5f86];
  const walls = [], grounds = [], roofs = [], tileRoofs = [], sheets = [];
  const main = roads.filter(x => MAIN.test(x.name || '') && x.type !== 'service');
  const railLines = map.rails || [], skip = new Set(era.skip || []);
  for (const b of map.buildings || []) {
    if (/彰化車站|扇形車庫$/.test(b.name || '') || skip.has(b.name)) continue;
    const p = b.points.slice(); if (p.length > 3 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1]) p.pop(); if (p.length < 3) continue;
    const [cx, cz] = centroid(p), area = polyArea(p);
    if (inStationZone(cx, cz) || inRoundhouse(cx, cz, 2) || inPlaza(cx, cz)) continue;
    if (distTo(cx, cz, railLines) < (kind === 'osm' ? 4 : 10)) continue;
    let h, levels;
    if (kind === 'osm') {
      const known = b.height && Math.abs(b.height - 9.9) > 0.01;   // 9.9 是預設值（缺高度）
      levels = known ? b.height / 3.3 : 3 + ((Math.abs(cx * 7 + cz * 13) | 0) % 3) + (area > 700 ? 1 : 0); h = known ? b.height : levels * 3.3;
      if (b.name === '扇形車庫停車場') h = 13.2;
    } else {
      if (area > (kind === 'postwar' ? 2600 : 900) || area < 25) continue;
      const d = distTo(cx, cz, main); if (d > (kind === 'postwar' ? 55 : kind === 'shophouse' ? 28 : 18)) continue;
      if (kind === 'tile' && r() < 0.45) continue;
      levels = kind === 'tile' ? 1 : kind === 'shophouse' ? (r() < 0.25 ? 3 : 2) : 2 + (r() * 3 | 0);
      h = kind === 'tile' ? 4 : levels * 3.5;
    }
    const col = kind === 'osm' ? new T.Color(wallFor({}, h, r)).getHex() : tint[(r() * tint.length) | 0], floor0 = 3.6, bay = kind === 'osm' ? 3.2 : 3.8;
    grounds.push(paint(extrudeFootprint(p, Math.min(h, floor0), bay, floor0), col));
    if (h > floor0 + 0.5) walls.push(paint(extrudeFootprint(p, h - floor0, bay, kind === 'osm' ? 3.4 : 3.5, floor0), col));
    if (kind === 'tile') {
      const o = obb(p), rise = Math.min(o.wid, 9) * 0.32, sh = new T.Shape([new T.Vector2(-o.wid / 2 - 0.5, 0), new T.Vector2(o.wid / 2 + 0.5, 0), new T.Vector2(0, rise)]);
      const rg = new T.ExtrudeGeometry(sh, { depth: o.len + 0.8, bevelEnabled: false }); rg.translate(0, 0, -(o.len + 0.8) / 2); rg.rotateY(Math.PI / 2 - o.ang); rg.translate(o.cx, h, o.cz);
      const uv = rg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3); tileRoofs.push(rg);
    } else if (kind === 'osm') {
      roofs.push(paint(roofCap(p, h), ROOF_CONCRETE[(r() * ROOF_CONCRETE.length) | 0]));
      if (h < 24 && area > 40 && area < 900 && r() < 0.32) { const o = obb(p), sg = new T.BoxGeometry(o.len * 0.6, 2.6, o.wid * 0.7); sg.rotateY(-o.ang); sg.translate(o.cx, h + 1.3, o.cz); sheets.push(paint(sg, ROOF_SHEET[(r() * ROOF_SHEET.length) | 0])); }
    } else {
      roofs.push(roofCap(p, h));
      if (kind === 'shophouse') walls.push(paint(extrudeFootprint(p, 0.9, bay, 3.5, h), col));
    }
  }
  if (grounds.length) g.add(shade(new T.Mesh(merge(grounds), groundM)));
  if (walls.length) g.add(shade(new T.Mesh(merge(walls), wallM)));
  if (roofs.length) g.add(shade(new T.Mesh(merge(roofs), roofM)));
  if (tileRoofs.length) g.add(shade(new T.Mesh(merge(tileRoofs), tileRoofM)));
  if (sheets.length) g.add(shade(new T.Mesh(merge(sheets), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 }))));
}

function buildRail(g, local, era, rails, wet, r, hooks) {
  const old = Number(era.year) < 1950;
  // 道碴與鋼軌（沿 OSM 軌道折線）
  const ballast = [], steel = [];
  for (const l of rails) {
    ballast.push(ribbon(l.points, 3.4, 0.07, 3));
    for (const s of [-0.534, 0.534]) {
      const off = l.points.map((p, i) => { const a = l.points[Math.max(0, i - 1)], b = l.points[Math.min(l.points.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - (b[1] - a[1]) / L * s, p[1] + (b[0] - a[0]) / L * s]; });
      steel.push(ribbon(off, 0.09, 0.19, 1));
    }
  }
  if (ballast.length) g.add(shade(new T.Mesh(merge(ballast), wet(std({ map: tex('gravel_road.jpg', 1), color: 0x8d877c, roughness: 1 }))), false));
  if (steel.length) g.add(new T.Mesh(merge(steel), std({ color: 0x8a8076, roughness: 0.3, metalness: 0.85 })));
  // 枕木（站區與車庫附近才畫）
  const sl = [];
  for (const l of rails) for (let i = 1; i < l.points.length; i++) {
    const [ax, az] = l.points[i - 1], [bx, bz] = l.points[i], L = Math.hypot(bx - ax, bz - az), a = Math.atan2(bx - ax, bz - az);
    for (let d = 0.3; d < L; d += 0.7) { const x = ax + (bx - ax) * d / L, z = az + (bz - az) * d / L; if (inStationZone(x, z, 60) || Math.hypot(x - ROUNDHOUSE_PIVOT[0], z - ROUNDHOUSE_PIVOT[1]) < 110) sl.push(M4(x, 0.13, z, a)); }
  }
  if (sl.length) g.add(instanced(new T.BoxGeometry(2.1, 0.12, 0.22), std({ color: Number(era.year) < 1980 ? 0x5a4636 : 0x8c8a84, roughness: 0.95 }), sl));
  // 月臺與雨棚（站房本地座標）
  const k = blockKit({
    plat: { color: 0xb8b0a0, roughness: 0.85, wet: true }, edge: { color: Number(era.year) > 1990 ? 0xe9c43a : 0xe7e1d0, roughness: 0.7 },
    post: { color: old ? 0x4d3b2e : Number(era.year) > 2000 ? 0x7d8a8e : 0x6b6a62, roughness: 0.6, metalness: old ? 0 : 0.4 },
    canopy: { color: old ? 0x6f6a60 : Number(era.year) > 2000 ? 0xa9b0ae : 0x8c8a80, roughness: 0.6, metalness: old ? 0.1 : 0.3, wet: true },
    sign: { color: 0xece6d4, roughness: 0.6 }, wire: { color: 0x2f3233, roughness: 0.5, metalness: 0.6 }, mast: { color: 0x8f9493, roughness: 0.5, metalness: 0.5 },
    bridge: { color: Number(era.year) > 2000 ? 0xd9dcd8 : 0xb3ab98, roughness: 0.8, wet: true }, glassB: { color: 0x7f969c, roughness: 0.2, metalness: 0.3, glass: 0xfff0d0 },
  }, hooks);
  for (const p of PLATFORMS) {
    const L = p.x1 - p.x0, cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2, w = p.z1 - p.z0;
    k.box('plat', L, p.h, w, cx, 0, cz);
    for (const z of [p.z0 + 0.2, p.z1 - 0.2]) if (!(p.z1 === -13.2 && z > -14)) k.box('edge', L, 0.02, 0.35, cx, p.h, z);
    // 雨棚：舊年代木柱人字頂（光復初期月臺照片），1959 後鋼柱單坡
    if (w > 3) {
      const cl = Math.min(L * 0.55, 120), c0 = cx - cl / 2 - 10;
      for (let x = c0; x <= c0 + cl; x += 6) k.box('post', 0.25, 3.4, 0.25, x, p.h, cz);
      if (old) k.gable('canopy', cl + 1, w + 0.6, 1.0, c0 + cl / 2, p.h + 3.4, cz, { axis: 'x', tile: 3 });
      else k.box('canopy', cl + 1, 0.22, w + 0.8, c0 + cl / 2, p.h + 3.4, cz);
      k.box('sign', 2.4, 0.6, 0.06, c0 + cl / 2 + 6, p.h + 2.6, cz);
    } else { for (let x = -40; x <= 40; x += 6) k.box('post', 0.22, 3.0, 0.22, x, p.h, -13.6); k.box('canopy', 84, 0.2, 2.6, 0, p.h + 3.0, -14.2); }
  }
  // 跨站天橋（1959 年以後；2024 年天橋延伸到扇形車庫停車場）
  if (!old) {
    const bx = 22;
    k.box('bridge', 4.2, 0.6, 48, bx, 6.8, -36).box('glassB', 0.1, 2.2, 48, bx - 2.05, 7.4, -36).box('glassB', 0.1, 2.2, 48, bx + 2.05, 7.4, -36).box('bridge', 4.6, 0.3, 48.4, bx, 9.6, -36);
    for (const p of PLATFORMS.slice(1)) k.box('bridge', 3.4, 6.8, 5, bx, p.h, (p.z0 + p.z1) / 2);
    for (const z of [-14, -58]) k.box('bridge', 4, 6.8, 4, bx, 0, z);
  }
  // 架空線（1979 西部幹線電氣化以後）
  if (era.catenary) {
    for (let x = -110; x <= 140; x += 50) { k.box('mast', 0.35, 8.2, 0.35, x, 0, -11.5).box('mast', 0.35, 8.2, 0.35, x, 0, -62).box('mast', 0.18, 0.25, 50.5, x, 7.6, -36.8); }
    for (const z of TRACKS) k.box('wire', 250, 0.035, 0.035, 15, 6.4, z).box('wire', 250, 0.035, 0.035, 15, 7.0, z);
  }
  local.add(k.finish('月臺'));
  // 列車：停靠第一、二月臺間的股道
  if (era.train) {
    const tr = trainSet(era.train, era.train === 'emu' ? 6 : 4, hooks); tr.rotation.y = Math.PI / 2; tr.position.set(70, 0.2, TRACKS[0]); local.add(tr);
    if (era.train !== 'emu' || era.roundhouse) { const t2 = trainSet(era.id === '2019' || era.id === '2026' ? 'diesel' : 'steam', 3, hooks); t2.rotation.y = -Math.PI / 2; t2.position.set(-60, 0.2, TRACKS[2]); local.add(t2); }
  }
}
