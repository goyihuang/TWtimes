// 基隆車站各年代街景：山坡地形、港灣水面、碼頭、道路、街屋、鐵道、月臺、樹、路燈、船、人車。
// 世界座標沿用 public/data/keelung-map.json（OSM 轉公尺，x 東、z 南）；站房與月臺用站房本地座標（src/sites/keelung-station-geo.js）。
// 歷史街屋、港岸線、船隻為示意（信心度 C），依今日街道與 1898、1932 年地圖推估，非測繪成果。
import * as T from 'three';
import { impostorTrees, impostorSupported } from '../shared/impostor-trees.js';
import { rng, merge, tex, facadeTextures, groundTexture, glowTex, ribbon, obb, extrudeFootprint, roofCap, paint } from '../tainan/kit.js';
import { createCrowd } from '../shared/crowd.js';
import { buildTraffic, canopyGeo } from '../tainan/scenery.js';
import { loopOf } from '../tainan/lanes.js';
import { STATION_AT, YAW, FIRST_AT, BASIN, stationToWorld, worldToStation } from '../sites/keelung-station-geo.js';
import { buildStation, FIRST_LOCAL } from '../sites/keelung-station.js';
import { trainSet } from '../sites/rolling-stock.js';
import { blockKit } from '../sites/block-kit.js';

// 月臺（站房本地座標，日治到 2015 年地面月臺；第五代在地下一樓，不畫）
export const TRACKS = [-27, -42, -47.5];
export const PLATFORMS = [{ z0: -23.2, z1: -13.6, x0: -24, x1: 150, h: 0.9 }, { z0: -38.6, z1: -30.4, x0: -6, x1: 140, h: 0.9 }];
const MAIN = /^(忠[一二三四]路|中山[一二]路|港西街|孝[一二三四]路|愛[一二三四]路|仁[一二三四五]路|中正路|信[一二]路)/;
// 1891、1900：築港前的西岸海岸線（今港西街、中山一路一帶是海灘與淺灘；1898 年港圖比例推估）
export const OLD_SHORE = [[150, -20], [196, 3], [236, -63], [325, -211], [247, -256], [325, -385], [348, -423], [437, -570], [528, -722], [534, -732], [485, -761], [431, -763], [372, -742], [356, -704], [316, -650], [268, -560], [220, -430], [178, -300], [152, -170], [140, -80]];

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
const centroid = p => [p.reduce((s, v) => s + v[0], 0) / p.length, p.reduce((s, v) => s + v[1], 0) / p.length];
const polyArea = p => { let a = 0; for (let i = 0; i < p.length; i++) { const [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length]; a += ax * bz - bx * az; } return Math.abs(a / 2); };
export const inPoly = (x, z, P) => { let on = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) on = !on; } return on; };
const polyDist = (x, z, P) => { let d = Infinity; for (let i = 0; i < P.length; i++) d = Math.min(d, segDist(x, z, P[i], P[(i + 1) % P.length])); return d; };
// 站房、月臺、軌道一帶（站房本地座標）
const inStationZone = (x, z, pad = 0) => { const [u, v] = worldToStation(x, z); return u > -140 - pad && u < 250 + pad && v > -75 - pad && v < 46 + pad; };
const nearFirst = (x, z, r = 60) => Math.hypot(x - FIRST_AT[0], z - FIRST_AT[1]) < r;

// ── 地形：盆底以西是山坡（中山區、獅球嶺），遠處一圈山；港內水面高度 0 ──
const WEST = BASIN.slice(0, 7);   // 盆底西緣（由南往北）
export function makeTerrain(water) {
  const noise = (x, z) => Math.sin(x * 0.013 + z * 0.007) * 0.5 + Math.sin(x * 0.031 - z * 0.023) * 0.3 + Math.sin(z * 0.05 + x * 0.011) * 0.2;
  const westDist = (x, z) => {   // 盆底西緣以西多遠（以東為負）
    let best = Infinity, side = -1;
    for (let i = 1; i < WEST.length; i++) { const d = segDist(x, z, WEST[i - 1], WEST[i]); if (d < best) { best = d; const [ax, az] = WEST[i - 1], [bx, bz] = WEST[i]; side = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) > 0 ? -1 : 1; } }
    return best * side;
  };
  return (x, z) => {
    const d = westDist(x, z) - 30, far = Math.hypot((x - 300) * 0.9, z + 150) - 1050;
    let h = 0;
    if (d > 0) h = 78 * (1 - Math.exp(-d / 110)) + noise(x, z) * 10 * Math.min(1, d / 60);
    if (far > 0) h = Math.max(h, 130 * (1 - Math.exp(-far / 260)) + noise(z, x) * 14);
    if (h <= 0) return 0;
    if (water && (x > 120 || z < -800)) { const wd = inPoly(x, z, water) ? 0 : polyDist(x, z, water); h *= Math.min(1, wd / 90); }
    return h;
  };
}

// 站房本地座標系的群組（廣場、月臺、站房掛在這裡）
function stationFrame() { const g = new T.Group(); g.position.set(STATION_AT[0], 0, STATION_AT[1]); g.rotation.y = YAW; return g; }
// 幾何依地形抬高（道路、軌道）
function drape(geo, H, lift = 0) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + H(p.getX(i), p.getZ(i)) + lift); p.needsUpdate = true; geo.computeVertexNormals(); return geo; }

// ═════ 年代街景 ═════
export function buildEra(era, map, { renderer, hooks = {}, glb = null } = {}) {
  const g = new T.Group(); g.name = 'era-' + era.id;
  const r = rng(Number(era.year) * 7 + 5), nightMats = [], wetMats = [], glows = [], movers = [];
  const wet = m => { wetMats.push({ m, rough: m.roughness, color: m.color.clone() }); return m; };
  const local = stationFrame(); g.add(local);
  const old = Number(era.year) < 1950, qing = era.shore === 'old';
  const waterPolys = qing ? [map.water, OLD_SHORE] : [map.water];
  const isWater = (x, z) => waterPolys.some(P => inPoly(x, z, P));
  const H = makeTerrain(map.water);

  // ── 地面與山坡（一張網格，山坡頂點上色成林地）──
  const SZ = 3200, N = 160, gg = new T.PlaneGeometry(SZ, SZ, N, N); gg.rotateX(-Math.PI / 2); gg.translate(260, 0, -300);
  const gp = gg.attributes.position, cols = new Float32Array(gp.count * 3), base = new T.Color(era.roads === 'asphalt' ? 0xd8d2c2 : era.roads === 'gravel' ? 0xcabd9f : 0xbfa983), hill = new T.Color();
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), z = gp.getZ(i), h = H(x, z); gp.setY(i, h);
    const k = Math.min(1, h / 6); hill.setHSL(0.27 + Math.sin(x * 0.02) * 0.03, 0.32, 0.26 + Math.sin(z * 0.03 + x * 0.01) * 0.03 + Math.min(0.08, h / 900));
    const c = base.clone().lerp(hill, k); cols.set([c.r, c.g, c.b], i * 3);
  }
  gg.setAttribute('color', new T.BufferAttribute(cols, 3)); gg.computeVertexNormals();
  const groundMat = wet(std({ map: tex(era.roads === 'asphalt' ? 'brushed_concrete_03.jpg' : 'gravel_road.jpg', 260), vertexColors: true, roughness: 0.95 }));
  const ground = new T.Mesh(gg, groundMat); ground.receiveShadow = true; g.add(ground);

  // ── 港灣水面 ──
  const waterMat = new T.MeshStandardMaterial({ color: old ? 0x3f6a6c : 0x2f5a66, roughness: 0.18, metalness: 0.15, transparent: true, opacity: 0.94 });
  for (const P of waterPolys) { const wg = roofCap(P, 0.06); g.add(new T.Mesh(wg, waterMat)); }
  // 岸邊石砌（今日）／沙灘（築港前）
  if (!qing) {
    const quay = [];
    for (const pier of map.piers) { const p = pier.points; quay.push(extrudeFootprint(p, 1.5, 4, 1.5, -0.3)); const top = roofCap(p, 1.2); quay.push(top); }
    if (quay.length) g.add(shade(new T.Mesh(merge(quay.map(q => paint(q, 0xb7b1a3))), wet(std({ vertexColors: true, roughness: 0.9, side: T.DoubleSide }))), false));
  } else {
    const sand = []; const P = OLD_SHORE; for (let i = 0; i < P.length - 1; i++) sand.push(ribbon([P[i], P[i + 1]], 14, 0.08, 6));
    g.add(shade(new T.Mesh(merge(sand), std({ color: 0xc9b48c, roughness: 1 })), false));
  }

  // ── 站前廣場（站房本地座標）──
  if (era.station !== 'qing' && era.station !== 'meiji') {
    const plazaMat = wet(std({ map: tex(era.roads === 'asphalt' ? 'plaza-pavers.jpg' : 'gravel_road.jpg', 1), color: era.roads === 'asphalt' ? 0xcfc8b8 : 0xcbbb9a, roughness: 0.85 }));
    const pg = new T.PlaneGeometry(90, 40); pg.rotateX(-Math.PI / 2); pg.translate(0, 0.05, 28);
    { const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 90 / 6, uv.getY(i) * 40 / 6); }
    local.add(shade(new T.Mesh(pg, plazaMat), false));
  }
  if (era.id === '2026') {   // 國門廣場、南站廣場、海洋廣場等鋪面
    const sq = map.squares.filter(s => s.name).map(s => paint(roofCap(s.points, 0.09), 0xd4cdbd));
    if (sq.length) g.add(shade(new T.Mesh(merge(sq), wet(std({ map: tex('plaza-pavers.jpg', 1), vertexColors: true, roughness: 0.85 }))), false));
  }

  // ── 道路 ──
  const roads = pickRoads(era, map.roads, isWater);
  const roadMat = wet(std({ map: tex(era.roads === 'asphalt' ? 'worn_asphalt.jpg' : 'gravel_road.jpg', 1), color: era.roads === 'earth' ? 0xa88d6c : era.roads === 'gravel' ? 0xb4a587 : 0x76777b, roughness: era.roads === 'asphalt' ? 0.9 : 0.97 }));
  const roadG = [], curbG = [], lineG = [], deckG = [], pierG = [];
  for (const rd of roads) {
    const w = rd.width || 6;
    if (rd.bridge && rd.type === 'motorway_link') {   // 高架道路：橋面＋橋墩
      const y = 6 + 1.5 * Math.max(0, rd.layer - 1); deckG.push(drape(ribbon(rd.points, w, y, 10), () => 0)); deckG.push(drape(ribbon(rd.points, w + 0.6, y - 0.9, 10), () => 0));
      for (let i = 1; i < rd.points.length; i++) { const [ax, az] = rd.points[i - 1], [bx, bz] = rd.points[i], L = Math.hypot(bx - ax, bz - az); for (let d = 0; d < L; d += 24) pierG.push(boxG(1.6, y - 0.9, 1.6, ax + (bx - ax) * d / L, 0, az + (bz - az) * d / L, 0xb9b5aa)); }
      continue;
    }
    roadG.push(drape(ribbon(rd.points, w, 0.06, 10), H));
    if (era.roads === 'asphalt' && rd.type !== 'service' && w >= 7) {
      for (const s of [-1, 1]) { const off = offset(rd.points, s * (w / 2 + 1.4)); curbG.push(drape(ribbon(off, 2.8, 0.12, 4), H)); }
      if (w > 9) lineG.push(drape(ribbon(rd.points, 0.15, 0.075, 1), H));
    }
  }
  if (roadG.length) g.add(shade(new T.Mesh(merge(roadG), roadMat), false));
  if (curbG.length) g.add(shade(new T.Mesh(merge(curbG), wet(std({ color: 0xbdb8ab, roughness: 0.9 }))), false));
  if (lineG.length) g.add(new T.Mesh(merge(lineG), std({ color: 0xe8e2cf, roughness: 0.6 })));
  if (deckG.length) g.add(shade(new T.Mesh(merge(deckG), wet(std({ map: tex('worn_asphalt.jpg', 1), color: 0x8a8a86, roughness: 0.9, side: T.DoubleSide })))));
  if (pierG.length) g.add(shade(new T.Mesh(merge(pierG), std({ vertexColors: true, roughness: 0.9 }))));

  // ── 街屋 ──
  buildBlocks(g, era, map, r, nightMats, H, isWater);
  if (era.piers && era.id !== '2026') warehouses(g, era, map, r);

  // ── 鐵道 ──
  buildRail(g, local, era, map, wet, r, hooks, H);

  // ── 站房 ──
  local.add(buildStation(era, hooks, glb));

  // ── 船 ──
  boats(g, era, r, movers, waterPolys);

  // ── 樹：山坡林地、街樹 ──
  const trees = [], street = [];
  const tr = rng(31);
  for (let i = 0; i < 2600; i++) {
    const x = -700 + tr() * 2000, z = -1500 + tr() * 2200, h = H(x, z);
    if (h < 4 || isWater(x, z)) continue;
    trees.push([x, h - 0.5, z, 0.9 + tr() * 0.9]);
  }
  for (const rd of roads.filter(x => MAIN.test(x.name || '') && !x.bridge)) for (let i = 1; i < rd.points.length; i++) {
    const [ax, az] = rd.points[i - 1], [bx, bz] = rd.points[i], L = Math.hypot(bx - ax, bz - az), w = rd.width || 6;
    for (let d = 6; d < L; d += old ? 22 : 14) for (const s of [-1, 1]) {
      const t = d / L, x = ax + (bx - ax) * t - (bz - az) / L * s * (w / 2 + 2.2), z = az + (bz - az) * t + (bx - ax) / L * s * (w / 2 + 2.2);
      if (inStationZone(x, z, 4) || (Math.abs(worldToStation(x, z)[0]) < 48 && worldToStation(x, z)[1] < 90) || isWater(x, z) || r() > (old ? 0.3 : 0.55)) continue;
      street.push([x, H(x, z), z, 0.75 + r() * 0.35]);
    }
  }
  const all = trees.concat(street);
  if (renderer && impostorSupported(renderer)) {
    const yaw = () => new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), r() * 6.28);
    const im = impostorTrees(renderer, T, 'broad', all.length);
    if (im) { all.forEach(([x, y, z, s], i) => { im.setMatrixAt(i, new T.Matrix4().compose(new T.Vector3(x, y, z), yaw(), new T.Vector3(s * 1.2, s * 1.2 * (0.85 + r() * 0.3), s * 1.2))); im.setColorAt(i, new T.Color().setHSL(0.24 + r() * 0.08, 0.3 + r() * 0.25, 0.7 + r() * 0.2)); }); g.add(im); all.length = 0; }
  }
  if (all.length) {
    const cm = [[], [], []];
    for (const [x, y, z, s] of all) cm[(r() * 3) | 0].push(new T.Matrix4().compose(new T.Vector3(x, y + 5.2 * s, z), new T.Quaternion().setFromEuler(new T.Euler(0, r() * 6, 0)), new T.Vector3(4.2 * s, 3.8 * s, 4.2 * s)));
    cm.forEach((list, i) => list.length && g.add(instanced(canopyGeo(i * 11 + 3, r), std({ vertexColors: true, roughness: 0.9 }), list)));
  }

  // ── 路燈 ──
  if (era.id !== '1891') {
    const lampPts = [];
    for (const x of [-32, -14, 14, 32]) lampPts.push(stationToWorld(x, 44));
    for (const rd of roads.filter(x => MAIN.test(x.name || '') && !x.bridge)) for (let i = 1; i < rd.points.length; i++) {
      const [ax, az] = rd.points[i - 1], [bx, bz] = rd.points[i], L = Math.hypot(bx - ax, bz - az), w = rd.width || 6;
      for (let d = 10; d < L; d += old ? 42 : 30) { const t = d / L, x = ax + (bx - ax) * t - (bz - az) / L * (w / 2 + 0.9), z = az + (bz - az) * t + (bx - ax) / L * (w / 2 + 0.9); if (!inStationZone(x, z, 3) && !isWater(x, z) && H(x, z) < 1) lampPts.push([x, z]); }
    }
    const Hh = old ? 4.6 : era.year < 2000 ? 7.5 : 9;
    const poleG = old ? merge([cylG(0.13, 0.08, Hh, 0, 0, 0, 0x2f322e, 8), cylG(0.24, 0.24, 0.6, 0, 0, 0, 0x2f322e, 8), boxG(0.9, 0.08, 0.08, 0, Hh - 0.2, 0, 0x2f322e)]) : merge([cylG(0.14, 0.1, Hh, 0, 0, 0, 0x8c918f, 8), boxG(1.8, 0.12, 0.12, 0.9, Hh - 0.1, 0, 0x8c918f), boxG(0.7, 0.16, 0.36, 1.75, Hh - 0.25, 0, 0x6c706f)]);
    g.add(instanced(poleG, std({ vertexColors: true, roughness: 0.5, metalness: 0.5 }), lampPts.map(p => M4(p[0], 0, p[1]))));
    const bulbM = new T.MeshStandardMaterial({ color: 0xfff4dd, emissive: 0xffc27a, emissiveIntensity: 0.1 }); nightMats.push({ m: bulbM, k: 8, kind: 'bulb' });
    const bo = old ? [0, Hh + 0.15] : [1.75, Hh - 0.38];
    g.add(instanced(old ? new T.SphereGeometry(0.28, 12, 8) : new T.BoxGeometry(0.6, 0.06, 0.3), bulbM, lampPts.map(p => M4(p[0] + bo[0], bo[1], p[1]))));
    const poolM = new T.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0, color: 0xffd9a0 });
    const pool = new T.PlaneGeometry(1, 1); pool.rotateX(-Math.PI / 2);
    g.add(instanced(pool, poolM, lampPts.map(p => M4(p[0] + bo[0], 0.16, p[1], 0, old ? 10 : 15, 1)))); glows.push(poolM);
  }

  // ── 人與車 ──
  if (era.traffic) {
    const lanes = laneLoops(roads.filter(x => MAIN.test(x.name || '') && !x.bridge && x.type !== 'service' && (x.width || 6) >= 7));
    if (lanes.length) buildTraffic(g, era, r, movers, lanes, false);
  }
  const crowdEra = +era.year >= 2000 ? 'now' : era.id === '1970' ? '1970' : String(era.year);   // 年份直接換算衣櫥格（1891 清末辮子長袍、1935 日治摩登）
  const [fu, fv] = FIRST_LOCAL;
  const zones = era.station === 'qing' || era.station === 'meiji'
    ? [{ x0: fu - 14, x1: fu + 14, z0: fv - 11, z1: fv - 5, y: 0 }, { x0: fu - 10, x1: fu + 10, z0: fv + 6, z1: fv + 14, y: 0 }]
    : [{ x0: -36, x1: 36, z0: 14, z1: 44, y: 0 }, { x0: -18, x1: 140, z0: PLATFORMS[0].z0 + 0.6, z1: PLATFORMS[0].z1 - 0.6, y: era.rails === 'under' ? 0 : 0.9 }];
  if (era.rails === 'under') zones[1] = { x0: -120, x1: -60, z0: -38, z1: -20, y: 0 };   // 南站前
  const crowd = createCrowd({ zones: [zones[0], zones[0], zones[1]], count: old ? 60 : 120, seed: Number(era.year), era: crowdEra, idle: 0.3 });
  local.add(crowd.group); movers.push(dt => crowd.update(dt));
  return { group: g, nightMats, wetMats, glows, movers };
}

function offset(P, o) { return P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - (b[1] - a[1]) / L * o, p[1] + (b[0] - a[0]) / L * o]; }); }

// 各年代有哪些路：築港前只有老街（奠濟宮、崁仔頂一帶）；日治市區改正後是今日街道（不含戰後高架、陸橋）
function pickRoads(era, list, isWater) {
  return list.filter(rd => {
    if (rd.tunnel || rd.type === 'footway' || rd.type === 'busway' && era.id !== '2026') return false;
    if (rd.type === 'motorway_link' || rd.bridge) return !!era.elevated && rd.type === 'motorway_link';
    if (rd.points.some(([x, z]) => isWater(x, z))) return false;
    if (era.shore === 'old') { const [cx, cz] = centroid(rd.points); return MAIN.test(rd.name || '') && cz > 150 && cx > 120; }
    if (era.id === '1935') return rd.type !== 'service' || MAIN.test(rd.name || '');
    return true;
  });
}

// 主要道路 → 車道循環：每條路兩個方向各一線（靠右），走到盡頭從頭再進場
function laneLoops(roads) {
  const lanes = [];
  for (const rd of roads) {
    const p = rd.points; if (p.length < 2) continue;
    let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (len < 60) continue;
    for (const dir of [1, -1]) { const pts = dir > 0 ? p : p.slice().reverse(); lanes.push({ id: rd.id + (dir > 0 ? 'f' : 'b'), loop: loopOf(offset(pts, (rd.width || 6) / 4)), wrap: true }); }
  }
  return lanes;
}

function buildBlocks(g, era, map, r, nightMats, H, isWater) {
  const kind = era.blocks;
  const facKind = kind === 'osm' ? 'modern' : kind === 'postwar' ? 'postwar' : 'shophouse';
  const { day, night } = facadeTextures(facKind), gtex = groundTexture(facKind === 'modern' ? 'modern' : 'old');
  const wallM = new T.MeshStandardMaterial({ map: day, vertexColors: true, roughness: 0.85, side: T.DoubleSide, emissiveMap: night, emissive: 0xffffff, emissiveIntensity: 0 });
  nightMats.push({ m: wallM, k: 1.1, kind: 'window' });
  const groundM = new T.MeshStandardMaterial({ map: gtex, vertexColors: true, roughness: 0.8, side: T.DoubleSide });
  const roofM = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: T.DoubleSide });
  const tileRoofM = new T.MeshStandardMaterial({ map: tex('roof_09.jpg', 1), vertexColors: true, roughness: 0.8, side: T.DoubleSide });
  const TINT = { tile: [0xd8d0bd, 0xcfc4ab, 0xb8a58a], row: [0xe1d6bd, 0xd3c3a2, 0xcab9a0, 0xe4dccb, 0xbfb299], postwar: [0xe3ddcf, 0xd2cfc2, 0xc9c1ae, 0xb8bfba, 0xd9d2bf], osm: [0xe6e2d8, 0xd5d2ca, 0xc9c4b8, 0xb9bcb8, 0xd9cfbd, 0xa9aca8, 0xe2d6c0] }[kind];
  const ROOF_C = [0xa9a69f, 0x9c9990, 0xb5b0a6, 0x8f8d87, 0xa39b8e], ROOF_SHEET = [0x3f6f9a, 0x4f8a8b, 0xb5523f, 0xd9d6cf, 0x6b7f5a, 0x3d5f86];
  const walls = [], grounds = [], roofs = [], tileRoofs = [];
  const list = kind === 'tile' ? map.tile : kind === 'row' ? map.row : kind === 'postwar' ? map.fill.map(b => ({ ...b, height: Math.min(b.height, 4 * 3.3) })).concat(osmList(map, 18)) : map.fill.concat(osmList(map, 999));
  for (const b of list) {
    const p = b.points; if (p.length < 3) continue;
    const [cx, cz] = centroid(p);
    if (inStationZone(cx, cz) || isWater(cx, cz) || (era.shore === 'old' && nearFirst(cx, cz, 70))) continue;
    if (kind === 'tile' && r() < 0.25) continue;
    const y0 = H(cx, cz) - (H(cx, cz) > 0.5 ? 2 : 0), h = b.height || 9.9, col = TINT[(r() * TINT.length) | 0], floor0 = 3.6, bay = kind === 'osm' ? 3.2 : 3.8;
    const lift = q => { q.translate(0, y0, 0); return q; };
    grounds.push(paint(lift(extrudeFootprint(p, Math.min(h, floor0) + (y0 < 0 ? 2 : 0), bay, floor0, y0 < 0 ? -2 : 0)), col));
    if (h > floor0 + 0.5) walls.push(paint(lift(extrudeFootprint(p, h - floor0, bay, 3.4, floor0)), col));
    if (kind === 'tile' || (kind === 'row' && r() < 0.5)) {
      const o = obb(p), rise = Math.min(o.wid, 9) * 0.32, sh = new T.Shape([new T.Vector2(-o.wid / 2 - 0.4, 0), new T.Vector2(o.wid / 2 + 0.4, 0), new T.Vector2(0, rise)]);
      const rg = new T.ExtrudeGeometry(sh, { depth: o.len + 0.6, bevelEnabled: false }); rg.translate(0, 0, -(o.len + 0.6) / 2); rg.rotateY(Math.PI / 2 - o.ang); rg.translate(o.cx, h + y0, o.cz);
      const uv = rg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3); tileRoofs.push(paint(rg, kind === 'tile' ? 0x9a6a55 : 0x77736c));
    } else {
      roofs.push(paint(lift(roofCap(p, h)), ROOF_C[(r() * ROOF_C.length) | 0]));
      if (kind === 'row') walls.push(paint(lift(extrudeFootprint(p, 0.9, bay, 3.5, h)), col));
      else if (kind === 'osm' && h < 30 && polyArea(p) < 900 && r() < 0.3) { const o = obb(p), sg = new T.BoxGeometry(o.len * 0.6, 2.6, o.wid * 0.7); sg.rotateY(-o.ang); sg.translate(o.cx, h + y0 + 1.3, o.cz); roofs.push(paint(sg, ROOF_SHEET[(r() * ROOF_SHEET.length) | 0])); }
    }
  }
  if (grounds.length) g.add(shade(new T.Mesh(merge(grounds), groundM)));
  if (walls.length) g.add(shade(new T.Mesh(merge(walls), wallM)));
  if (roofs.length) g.add(shade(new T.Mesh(merge(roofs), roofM)));
  if (tileRoofs.length) g.add(shade(new T.Mesh(merge(tileRoofs), tileRoofM)));
}
// OSM 建物（站房群另外蓋，略過）；缺高度的以 3–6 層推估
const SKIP = /基隆車站|轉運站|Aniverse|雕花雨棚|號誌樓|國門廣場玻璃屋/;
function osmList(map, maxH) {
  return map.buildings.filter(b => !SKIP.test(b.name || '') && b.type !== 'roof').map(b => {
    const [cx, cz] = centroid(b.points), h = b.height || (3 + ((Math.abs(cx * 7 + cz * 13) | 0) % 4)) * 3.3;
    return { ...b, height: Math.min(h, maxH) };
  });
}
// 西岸碼頭倉庫（日治築港後；示意）
function warehouses(g, era, map, r) {
  const k = blockKit({ wall: { color: era.id === '1935' ? 0xb46a4f : 0xc9c3b4, roughness: 0.9, wet: true }, roof: { color: 0x5c605e, roughness: 0.7, metalness: 0.2, wet: true } });
  for (const name of ['西2碼頭', '西3碼頭', '西4碼頭', '西1碼頭']) {
    const p = map.piers.find(x => x.name === name)?.points; if (!p) continue;
    const o = obb(p), n = Math.max(1, Math.floor(o.len / 45));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n - 0.5, cx = o.cx + Math.cos(o.ang) * t * o.len, cz = o.cz + Math.sin(o.ang) * t * o.len, w = Math.min(18, o.wid * 0.45);
      k.place(cx, 1.2, cz, -o.ang).box('wall', o.len / n - 5, 7, w, 0, 0, -o.wid * 0.18).gable('roof', o.len / n - 4, w + 1, 3, 0, 7, -o.wid * 0.18, { axis: 'x', gableKey: 'wall' });
    }
  }
  k.place(); g.add(k.finish('碼頭倉庫'));
}

function buildRail(g, local, era, map, wet, r, hooks, H) {
  const old = Number(era.year) < 1950;
  const lines = [];   // 世界座標折線
  const L = pts => pts.map(([u, v]) => stationToWorld(u, v));
  // 獅球嶺方向的幹線（OSM 地面段，各年代共用）
  const south = map.rails.filter(l => l.type === 'rail' && !l.tunnel);
  lines.push(...south.map(l => l.points));
  if (era.rails === 'qing') {
    // 清代舊線：今站一帶沿西岸往北，到牛稠港口第一代站房
    const [fu, fv] = FIRST_LOCAL;
    lines.push(L([[-183, -44], [-60, -36], [120, -34], [320, -60], [480, -100], [fu - 40, fv - 6], [fu + 40, fv - 6]]));
  } else if (era.rails === 'jp') {
    for (const v of TRACKS) lines.push(L([[-183, -44], [-150, v], [v === TRACKS[0] ? 152 : 145, v]]));
    lines.push(...map.rails.filter(l => l.type === 'abandoned').map(l => l.points));   // 臨港線
  } else {
    // 第五代：月臺在地下，地面只見南端引道（開挖段）
  }
  const ballast = [], steel = [];
  for (const P of lines) {
    ballast.push(drape(ribbon(P, 3.4, 0.07, 3), H));
    for (const s of [-0.534, 0.534]) steel.push(drape(ribbon(offset(P, s), 0.09, 0.19, 1), H));
  }
  if (ballast.length) g.add(shade(new T.Mesh(merge(ballast), wet(std({ map: tex('gravel_road.jpg', 1), color: 0x8d877c, roughness: 1 }))), false));
  if (steel.length) g.add(new T.Mesh(merge(steel), std({ color: 0x8a8076, roughness: 0.3, metalness: 0.85 })));
  const sl = [];
  for (const P of lines) for (let i = 1; i < P.length; i++) {
    const [ax, az] = P[i - 1], [bx, bz] = P[i], Ls = Math.hypot(bx - ax, bz - az), a = Math.atan2(bx - ax, bz - az);
    for (let d = 0.3; d < Ls; d += 0.7) { const x = ax + (bx - ax) * d / Ls, z = az + (bz - az) * d / Ls; if (inStationZone(x, z, 80) || nearFirst(x, z, 120)) sl.push(M4(x, 0.13 + H(x, z), z, a)); }
  }
  if (sl.length) g.add(instanced(new T.BoxGeometry(2.1, 0.12, 0.22), std({ color: Number(era.year) < 1980 ? 0x5a4636 : 0x8c8a84, roughness: 0.95 }), sl));
  // 月臺與雨棚（日治～1970，站房本地座標）
  if (era.rails === 'jp') {
    const k = blockKit({ plat: { color: 0xb8b0a0, roughness: 0.85, wet: true }, edge: { color: 0xe7e1d0, roughness: 0.7 }, post: { color: old ? 0x4d3b2e : 0x6b6a62, roughness: 0.6 }, canopy: { color: old ? 0x6f6a60 : 0x8c8a80, roughness: 0.6, metalness: 0.2, wet: true }, sign: { color: 0xece6d4, roughness: 0.6 } }, hooks);
    for (const p of PLATFORMS) {
      const Lp = p.x1 - p.x0, cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2, w = p.z1 - p.z0;
      k.box('plat', Lp, p.h, w, cx, 0, cz);
      for (const z of [p.z0 + 0.2, p.z1 - 0.2]) k.box('edge', Lp, 0.02, 0.35, cx, p.h, z);
      const c0 = p === PLATFORMS[0] ? 0 : 10, c1 = p === PLATFORMS[0] ? 60 : 110;   // 第一月臺北段是雕花雨棚（站房模型）
      for (let x = c0; x <= c1; x += 6) k.box('post', 0.25, 3.4, 0.25, x, p.h, cz);
      if (old) k.gable('canopy', c1 - c0 + 1, w + 0.6, 1.0, (c0 + c1) / 2, p.h + 3.4, cz, { axis: 'x', tile: 3 }); else k.box('canopy', c1 - c0 + 1, 0.22, w + 0.8, (c0 + c1) / 2, p.h + 3.4, cz);
      k.box('sign', 2.4, 0.6, 0.06, (c0 + c1) / 2, p.h + 2.6, cz);
    }
    local.add(k.finish('月臺'));
  }
  // 列車
  if (era.train && era.rails !== 'under') {
    if (era.rails === 'qing') {
      const [fu, fv] = FIRST_LOCAL, tr = trainSet('steam', 3, hooks); tr.rotation.y = -Math.PI / 2 + 0.03; tr.position.set(fu - 2, 0.2, fv - 6); tr.scale.setScalar(0.82); local.add(tr);
    } else {
      const tr = trainSet(era.train, 5, hooks); tr.rotation.y = Math.PI / 2; tr.position.set(120, 0.2, TRACKS[0]); local.add(tr);
      const t2 = trainSet(era.train === 'diesel' ? 'diesel' : 'steam', 3, hooks); t2.rotation.y = Math.PI / 2; t2.position.set(100, 0.2, TRACKS[1]); local.add(t2);
    }
  } else if (era.rails === 'under') {
    // 南端引道上一列電聯車往獅球嶺方向
    const P = map.rails.find(l => l.type === 'rail' && !l.tunnel && l.points.length > 8)?.points;
    if (P) { const [ax, az] = P[2], [bx, bz] = P[5], tr = trainSet('emu', 4, hooks); tr.position.set(ax, 0.2 + H(ax, az), az); tr.rotation.y = Math.atan2(bx - ax, bz - az); g.add(tr); }
  }
}

// 船：清代帆船與舢舨、日治蒸汽船、戰後貨輪、今日郵輪與貨櫃船（示意）
function boats(g, era, r, movers, waterPolys) {
  const k = blockKit({ hull: { color: era.ships === 'junk' ? 0x5b4434 : 0x2c3134, roughness: 0.7, wet: true }, hullR: { color: 0x8e2a22, roughness: 0.7 }, deck: { color: 0xe6e1d4, roughness: 0.7 }, sail: { color: 0xc9b48a, roughness: 0.95 }, funnel: { color: 0xc8a13a, roughness: 0.6 }, box: { color: 0x3f6f9a, roughness: 0.7 }, box2: { color: 0xb5523f, roughness: 0.7 }, white: { color: 0xf3f2ee, roughness: 0.5 } });
  const spots = [[420, -380, 0.55], [520, -300, 0.6], [360, -560, 0.5], [600, -520, 0.62], [470, -150, 0.6], [700, -760, 0.6], [380, -200, 0.55], [560, -660, 0.58]];
  const inW = (x, z) => waterPolys.some(P => inPoly(x, z, P));
  spots.forEach(([x, z, a], i) => {
    if (!inW(x, z)) return;
    k.place(x, 0, z, a + (r() - 0.5) * 0.3);
    if (era.ships === 'junk') {
      if (i % 2) { k.box('hull', 3, 1.2, 14, 0, -0.3, 0).box('hull', 3.4, 1.2, 3, 0, 0.6, -6); k.box('sail', 0.1, 9, 5, 0, 1.6, 0.5).cyl('hull', 0.15, 0.12, 11, 0, 0.9, -1.5, 6); }
      else k.box('hull', 1.6, 0.6, 6, 0, -0.1, 0);
    } else if (era.ships === 'steam') {
      k.box('hull', 10, 4, 70, 0, -1.5, 0).box('deck', 9, 3, 18, 0, 2.5, 4).cyl('funnel', 1.3, 1.3, 6, 0, 5.5, 2, 12).cyl('hull', 0.2, 0.2, 16, 0, 2.5, -20, 6).cyl('hull', 0.2, 0.2, 14, 0, 2.5, 24, 6);
    } else if (era.ships === 'cargo') {
      k.box(i % 2 ? 'hullR' : 'hull', 14, 5, 95, 0, -2, 0).box('deck', 12, 6, 12, 0, 3, -36).cyl('funnel', 1.6, 1.6, 5, 0, 9, -38, 12);
      for (const zz of [-12, 8, 28]) k.cyl('hull', 0.3, 0.3, 12, 0, 3, zz, 6);
    } else {
      if (i === 0) { k.box('white', 30, 10, 260, 0, -3, 0).box('white', 26, 22, 200, 0, 7, -10).box('box', 26.2, 1.2, 200, 0, 18, -10).cyl('hullR', 3, 3, 7, 0, 29, -60, 16); }
      else { k.box('hull', 18, 6, 120, 0, -2.5, 0).box('white', 16, 10, 10, 0, 3.5, -52); for (let j = 0; j < 9; j++) k.box(j % 3 ? 'box' : 'box2', 15, 5.2, 11, 0, 3.5, -38 + j * 10.5); }
    }
  });
  k.place(); if (spots.length) g.add(k.finish('船'));
  if (!['junk', 'steam'].includes(era.ships)) return;
  // 一艘慢慢移動的小舢舨
  const boat = new T.Mesh(new T.BoxGeometry(1.4, 0.6, 5.5), new T.MeshStandardMaterial({ color: 0x5b4434, roughness: 0.8 })); boat.castShadow = true; g.add(boat);
  let t = r() * 100; movers.push(dt => { t += dt * 0.02; const x = 430 + Math.sin(t) * 90, z = -420 + Math.cos(t * 0.7) * 160; boat.position.set(x, 0.2, z); boat.rotation.y = t; });
}
