// 把 OSM 街廓變成 three.js 場景：建物（程序化臺灣街屋立面）、道路、人行道、鐵道、水域、綠地、行道樹、
// 頂樓水塔與加蓋、路燈。全部依種子決定，種子相同 → 同一個場景（可分享、可重現）。
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, ribbon as kitRibbon, obb, glowTex } from '../tainan/kit.js';
import { FLOOR, BAY, heightOf, roadWidth, MAJOR, WALKWAY, num, aboveGround } from './rules.js';
import { roofOf, emitRoof, parseColour } from './roofs.js';
import { placeLandmarks } from '../landmarks/place.js';
import { impostorTrees } from '../shared/impostor-trees.js';
import { createTraffic } from './traffic.js';
import { createCrowd } from '../shared/crowd.js';
import { resolveOverlaps } from './overlaps.js';
export { resolveOverlaps };
export { FLOOR, BAY, heightOf, roadWidth };

// 平面幾何一律朝上（逐三角形檢查繞向；down=true 則朝下）
export function faceUp(g, down = false) {
  const p = g.attributes.position, ix = g.index ? g.index.array : null, n = ix ? ix.length : p.count;
  const v = i => (ix ? ix[i] : i);
  for (let i = 0; i < n; i += 3) {
    const a = v(i), b = v(i + 1), c = v(i + 2);
    const ux = p.getX(b) - p.getX(a), uz = p.getZ(b) - p.getZ(a), wx = p.getX(c) - p.getX(a), wz = p.getZ(c) - p.getZ(a);
    const ny = uz * wx - ux * wz; // (u × w).y
    if ((ny < 0) !== down && ny !== 0) { if (ix) { ix[i + 1] = c; ix[i + 2] = b; } else for (const k of ['position', 'normal', 'uv']) { const at = g.attributes[k]; if (!at) continue; for (let d = 0; d < at.itemSize; d++) { const t = at.array[(i + 1) * at.itemSize + d]; at.array[(i + 1) * at.itemSize + d] = at.array[(i + 2) * at.itemSize + d]; at.array[(i + 2) * at.itemSize + d] = t; } } }
  }
  const nn = g.attributes.normal; if (nn) for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, down ? -1 : 1, 0);
  return g;
}
const ribbon = (...a) => faceUp(kitRibbon(...a));


// ── 幾何工具 ──
const closeRing = pts => { const p = pts.slice(); const a = p[0], b = p[p.length - 1]; if (p.length > 2 && Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6) p.pop(); return p; };
export const areaOf = pts => { let s = 0; for (let i = 0; i < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length]; s += ax * bz - bx * az; } return s / 2; };
const centroid = pts => { let x = 0, z = 0; for (const p of pts) { x += p[0]; z += p[1]; } return [x / pts.length, z / pts.length]; };
export function inside([x, z], pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
function offsetLine(pts, d) {
  return pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; return [p[0] - dz / L * d, p[1] + dx / L * d]; });
}
// 只保留範圍內的折線段（範圍外的路段切掉）
function clipRuns(pts, R) { const runs = []; let cur = []; for (const p of pts) { if (Math.hypot(p[0], p[1]) <= R) cur.push(p); else { if (cur.length > 1) runs.push(cur); cur = []; } } if (cur.length > 1) runs.push(cur); return runs; }
function walkLine(pts, step, fn) { let carry = step / 2; for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az); if (!L) continue; let t = carry; while (t < L) { fn(ax + (bx - ax) * t / L, az + (bz - az) * t / L, (bx - ax) / L, (bz - az) / L); t += step; } carry = t - L; } }
function flatPoly(pts, y) {
  const ring = closeRing(pts); if (ring.length < 3) return null;
  const v2 = ring.map(([x, z]) => new T.Vector2(x, z));
  let tris; try { tris = T.ShapeUtils.triangulateShape(v2, []); } catch { return null; }
  if (!tris.length) return null;
  const pos = new Float32Array(ring.length * 3), uv = new Float32Array(ring.length * 2);
  ring.forEach(([x, z], i) => { pos.set([x, y, z], i * 3); uv.set([x / 8, z / 8], i * 2); });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  const idx = []; for (const [a, b, c] of tris) idx.push(a, b, c); g.setIndex(idx); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(ring.length * 3), 3));
  return faceUp(g);
}
const mergeOr = list => { const gs = list.filter(Boolean).map(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; }); return gs.length ? mergeGeometries(gs, false) : null; };

// ── 立面材質：一張 MeshStandardMaterial，著色器依 fuv（u＝沿牆開間、v＝樓層）畫窗、店面、招牌帶、鐵窗；夜間窗光 ──
export function facadeMaterial() {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, envMapIntensity: 0.6 });
  const uni = { uNight: { value: 0 }, uClay: { value: 0 }, uWet: { value: 0 }, uHour: { value: 23 } };
  m.userData.uniforms = uni;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 fuv; attribute float fst; varying vec2 vF; varying float vUp; varying float vSt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = fuv; vUp = normal.y; vSt = fst;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vF; varying float vUp; varying float vSt; uniform float uNight, uClay, uWet, uHour;
      float fh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float bx(vec2 c, float x0, float x1, float y0, float y1){ return step(x0, c.x) * step(c.x, x1) * step(y0, c.y) * step(c.y, y1); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 fEmit = vec3(0.); float fGlass = 0.;
      // 夜裡窗戶一盞盞熄：21 點後住家漸暗到 1 點半只剩少數、清晨 5 點起又亮；約五分之一是辦公／工作場所，燈亮得比較久；
      // 店面 22 點前後打烊，少數 24 小時店整夜亮（構想來自 Codevember 04 Tangle，MIT）
      float hh = uHour < 12. ? uHour + 24. : uHour;
      float pHome = hh < 21. ? .55 : hh < 25.5 ? mix(.55, .07, (hh - 21.) / 4.5) : hh < 29. ? .06 : hh < 31. ? mix(.06, .32, (hh - 29.) / 2.) : .32;
      float shopOpen = 1. - smoothstep(21.6, 23., hh) + smoothstep(30.5, 33., hh);
      if (uClay < .5) {
        float roof = step(.5, vUp);
        vec2 c = fract(vF), id = floor(vF); float fl = id.y, bld = floor(vF.x / 997.);
        float hb = fh(vec2(bld, 7.1)), hw = fh(id + 0.37), hs = fh(vec2(id.x, bld) + 3.3);
        float work = step(.8, fh(vec2(bld, 3.7))), pUp = mix(pHome, .78 - .3 * smoothstep(22., 26., hh), work);
        // 屋頂：水泥、防水漆斑
        if (roof > .5 && vSt > 8.5) { diffuseColor.rgb *= .9 + .14 * fh(floor(vF * 2.)); }
        else if (roof > .5) { diffuseColor.rgb = mix(diffuseColor.rgb * .6, vec3(.37,.37,.355), .75) * (.86 + .2 * fh(floor(vF * 2.))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42,.52,.5), step(.82, hb) * .45); }
        else if (vSt > 2.5) {
          // 玻璃帷幕：藍灰玻璃、細豎框、每層一道窗下牆；白天反光，夜裡辦公樓層亮燈
          float mull = max(step(.93, fract(vF.x * 2.)), step(.9, c.y)), spand = bx(c, 0., 1., 0., .16);
          vec3 gl = mix(vec3(.2,.36,.4), vec3(.38,.54,.58), fh(vec2(id.x * .25, fl) + bld) * .5 + c.y * .35);
          diffuseColor.rgb = mix(gl, diffuseColor.rgb * .85, clamp(mull + spand, 0., 1.));
          fGlass = (1. - mull) * (1. - spand); fEmit = vec3(.95, .9, .78) * fGlass * step(fh(id + bld), mix(pHome, .7, work)) * .35;
        }
        else if (vSt > .5) {
          // 古蹟／公共建築（OSM historic、heritage、brick、紅褐色 building:colour）：紅磚砌縫或洗石子、白色窗框與樓層飾帶，不畫店招鐵窗
          float brick = step(vSt, 1.5);
          vec2 bc = vec2(vF.x * 14. + step(.5, fract(vF.y * 11.)) * .5, vF.y * 22.);
          float mortar = max(step(.86, fract(bc.y)), step(.92, fract(bc.x)));
          diffuseColor.rgb *= mix(1., (.86 + .2 * fh(floor(bc))) * (1. - mortar * .28), brick);
          float win = bx(c, .3, .7, .22, .78), frame = bx(c, .24, .76, .17, .84) - win, band = bx(c, 0., 1., .0, .07) + bx(c, 0., 1., .9, 1.);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93,.91,.86), clamp(frame + band, 0., 1.) * (brick * .9 + .35));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16,.19,.21), win);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.85,.84,.8), win * max(step(.94, 1. - abs(c.x - .5) * 2.), step(.95, 1. - abs(c.y - .55) * 12.)));
          fGlass = win; fEmit = vec3(1., .82, .55) * win * step(fh(id + bld), .45 * (1. - smoothstep(21., 22.5, hh) + smoothstep(31., 32., hh)) + .05) * .5;
        }
        else if (fl < .5) {
          // 一樓：店面玻璃、鐵捲門、招牌帶
          float glass = bx(c, .06, .94, 0., .64), shutter = step(.72, hs) * glass, band = bx(c, 0., 1., .7, .94) * step(.25, hb + .3 * hs);
          vec3 sc = hs < .2 ? vec3(.72,.14,.11) : hs < .4 ? vec3(.12,.27,.6) : hs < .55 ? vec3(.88,.68,.14) : hs < .7 ? vec3(.12,.46,.32) : vec3(.92,.91,.86);
          diffuseColor.rgb = mix(diffuseColor.rgb * .78, vec3(.13,.15,.16), glass * (1. - shutter));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62,.63,.6) * (.85 + .15 * step(.5, fract(c.y * 14.))), shutter);
          diffuseColor.rgb = mix(diffuseColor.rgb, sc, band);
          fGlass = glass * (1. - shutter);
          fEmit = (vec3(1., .84, .62) * glass * (1. - shutter) * step(.3, hw) * .5 + sc * band * .4) * max(clamp(shopOpen, 0., 1.), step(.9, hs));
        } else {
          // 樓上：窗、窗台、鐵窗（約半數）、冷氣
          float win = bx(c, .17, .83, .3, .82), bars = step(.5, hw) * win * max(step(.88, fract(c.x * 6.)), step(.86, fract(c.y * 5.)));
          float ac = step(.84, hw) * bx(c, .62, .8, .14, .28);
          diffuseColor.rgb *= 1. - .1 * bx(c, .14, .86, .26, .3);
          diffuseColor.rgb *= 1. - .06 * max(step(.9, fract(vF.x * 18.)), step(.84, fract(vF.y * 9.)));   // 二丁掛磁磚縫
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17,.2,.22), win);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33,.34,.33), bars);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86,.86,.84), ac);
          fGlass = win * (1. - bars);
          fEmit = vec3(1., .76, .48) * win * (1. - bars * .6) * step(fh(id + bld), pUp) * .45;
        }
        diffuseColor.rgb *= 1. - .12 * fh(floor(vF * vec2(1., 3.))) * (1. - roof);
      }
      diffuseColor.rgb *= 1. - uWet * .25;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor * (1. - uWet * .5), .12, fGlass);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += fEmit * uNight;');
  };
  m.customProgramCacheKey = () => 'twtimes-facade-v5';
  return m;
}

// 沒有 building:colour 時的外牆色：臺灣常見的二丁掛磁磚（米、褐、赭、灰、粉）與洗石子、水泥；高樓多灰米色
const WALLS = ['#d8c6a5', '#cdb48f', '#b9906d', '#a8765a', '#c79a82', '#d9cfbd', '#b4aea2', '#9d9a92', '#e2dacb', '#c4b8a3', '#a58e78', '#d3c0a8', '#bfa58f', '#8f9a9c'];
const TALL_WALLS = ['#d9d2c3', '#c9c3b5', '#b8b5ad', '#a9a69e', '#d6cab4', '#c2b59e', '#9ea6a8', '#e4dfd4'];
export const wallFor = (t, h, r) => { const L = h > 30 ? TALL_WALLS : WALLS; return parseColour(t['building:colour']) || L[Math.floor(r() * L.length)]; };

// 立面風格：0 臺灣街屋（店面、鐵窗、冷氣）；1 紅磚古蹟（磚縫＋白窗框飾帶）；2 洗石子／公共建築（白窗框，無店招）
const HSL = {};
// 3 玻璃帷幕（building:material=glass，或 40 公尺以上的辦公／商業／旅館、60 公尺以上的高樓）
export function facadeStyle(t, color, h = 0) {
  const mat = t['building:material'] || '';
  if (/brick/.test(mat)) return 1;
  if (/glass/.test(mat)) return 3;
  if (!t.historic && !t.heritage && ((h >= 40 && ['office', 'commercial', 'hotel', 'retail'].includes(t.building || t._parentType || t['building:part'])) || h >= 60)) return 3;
  color.getHSL(HSL);
  const reddish = HSL.s > 0.25 && (HSL.h < 0.07 || HSL.h > 0.95) && HSL.l < 0.6;
  const civic = t.historic || t.heritage || ['government', 'public', 'civic', 'museum', 'train_station', 'church', 'cathedral', 'university', 'school', 'courthouse'].includes(t.building || t['building:part']) || /stone|plaster|concrete/.test(mat);
  if (reddish && (civic || t['building:colour'])) return 1;
  return civic ? 2 : 0;
}

// 建物：一個合併幾何（位置、法線、fuv、頂點色）
function buildings(ways, P, r) {
  // 多邊形關係的中庭（內環）：依關係 id 分組
  const holes = new Map();
  for (const w of ways) if (w.tags._inner) { const h = closeRing(w.pts); if (h.length > 2) { if (!holes.has(w.tags._inner)) holes.set(w.tags._inner, []); holes.get(w.tags._inner).push(h); } }
  const pos = [], nor = [], fuv = [], col = [], fst = [], info = [];
  const rpos = [], rnor = [], rcol = []; // 斜屋頂、圓頂、山牆（另一個網格，不畫窗）
  const color = new T.Color(), rc = new T.Color(), ridgeC = new T.Color('#e3dccd');
  for (const w of ways) {
    const t = w.tags; if (!(t.building || t['building:part']) || !aboveGround(t)) continue;
    if (t.building && w.hasParts) continue;
    if (w.dupe) continue;
    if (w.landmark) continue; // 由地標模型取代
    let ring = closeRing(w.pts); if (ring.length < 3) continue;
    let A = areaOf(ring); if (Math.abs(A) < 6) continue;
    const c = centroid(ring); if (Math.hypot(c[0], c[1]) > P.radius * 1.05) continue;
    if (A < 0) { ring = ring.slice().reverse(); A = -A; }  // 統一逆時針（x 東 z 南的平面上）
    const myHoles = t._rel && holes.has(t._rel) ? holes.get(t._rel).filter(hh => inside(centroid(hh), ring)).map(hh => areaOf(hh) > 0 ? hh.slice().reverse() : hh) : [];
    if (myHoles.length) A -= myHoles.reduce((s2, hh) => s2 + Math.abs(areaOf(hh)), 0);
    const { h: h1, y0, guessed } = heightOf(t, A, r); const h0 = guessed && w.podium ? Math.min(h1, FLOOR + 0.6) : h1; let h = guessed ? h0 * P.heightScale : h0;
    if (w.capTop) h = Math.max(2.5, Math.min(h, w.capTop - y0));
    const top = y0 + h, uOff = Math.floor(r() * 400) * 997;
    color.set(wallFor(t, h, r));
    if (P.clay) color.set('#bab6ad');
    // 屋頂形狀：有 roof:shape（或廟宇）就把屋頂高度從總高扣掉，牆只到簷口
    const roof = roofOf(t, A, h); let eave = top;
    if (roof.shape !== 'flat' && !myHoles.length) {
      eave = top - roof.rh; if (eave - y0 < 2) eave = y0 + Math.min(2, h * 0.5);
      rc.set(P.clay ? '#c4c0b6' : roof.color);
      const cx0 = centroid(ring), n = new T.Vector3(), e1 = new T.Vector3(), e2 = new T.Vector3();
      const ok = emitRoof(ring, eave, { ...roof, rh: top - eave }, (a, b, c, kind) => {
        e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); e2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); n.crossVectors(e1, e2).normalize();
        if (kind === 'roof') { if (n.y < 0) n.negate(); }
        else { const mx = (a[0] + b[0] + c[0]) / 3 - cx0[0], mz = (a[2] + b[2] + c[2]) / 3 - cx0[1]; if (n.x * mx + n.z * mz < 0) n.negate(); }
        const k = kind === 'wall' ? color : kind === 'ridge' ? ridgeC : rc;
        for (const p of [a, b, c]) { rpos.push(...p); rnor.push(n.x, n.y, n.z); rcol.push(k.r, k.g, k.b); }
      });
      if (!ok) eave = top;
    }
    const wallTop = eave;
    const style = facadeStyle(t, color, h), push = (x, y, z, nx, ny, nz, u, v) => { pos.push(x, y, z); nor.push(nx, ny, nz); fuv.push(u, v); col.push(color.r, color.g, color.b); fst.push(style); };
    // 牆：逆時針環的外法線 = (dz, -dx)
    let run = 0;
    for (const lp of [ring, ...myHoles]) for (let i = 0; i < lp.length; i++) {
      const [ax, az] = lp[i], [bx, bz] = lp[(i + 1) % lp.length], L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
      const nx = (bz - az) / L, nz = -(bx - ax) / L, u0 = uOff + Math.round(run / BAY), u1 = u0 + Math.max(1, Math.round(L / BAY)); run += L;
      const v0 = y0 / FLOOR, vt = wallTop / FLOOR; // 樓層由地面起算（分件 min_height 不會在半空畫店面）
      push(ax, y0, az, nx, 0, nz, u0, v0); push(bx, wallTop, bz, nx, 0, nz, u1, vt); push(bx, y0, bz, nx, 0, nz, u1, v0);
      push(ax, y0, az, nx, 0, nz, u0, v0); push(ax, wallTop, az, nx, 0, nz, u0, vt); push(bx, wallTop, bz, nx, 0, nz, u1, vt);
    }
    // 屋頂（平頂；斜屋頂已另外畫，這裡只在簷口補一片底，避免從下方看穿）
    let tris = []; const all = ring.concat(...myHoles); try { tris = T.ShapeUtils.triangulateShape(ring.map(([x, z]) => new T.Vector2(x, z)), myHoles.map(hh => hh.map(([x, z]) => new T.Vector2(x, z)))); } catch { }
    // 平頂：OSM 有 roof:colour（屋頂花園、彩色鐵皮、琉璃瓦）就照標的顏色畫（fst=9 告訴著色器別再混成水泥灰）
    const flatRoof = !P.clay && wallTop >= top - 0.01 && parseColour(t['roof:colour']);
    if (flatRoof) rc.set(flatRoof);
    for (const tri of tris) {
      const [a, b, c] = tri.map(k => all[k]); const ny = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
      for (const [x, z] of ny >= 0 ? [a, b, c] : [a, c, b]) { if (flatRoof) { pos.push(x, wallTop, z); nor.push(0, 1, 0); fuv.push(x / 3 + uOff, z / 3); col.push(rc.r, rc.g, rc.b); fst.push(9); } else push(x, wallTop, z, 0, 1, 0, x / 3 + uOff, z / 3); }
    }
    info.push({ ring, top: wallTop, peak: top, roof: wallTop < top ? roof.shape : 'flat', area: A, floors: Math.round(h / FLOOR), guessed, name: t.name, c });
  }
  let roofGeo = null;
  if (rpos.length) { roofGeo = new T.BufferGeometry(); roofGeo.setAttribute('position', new T.Float32BufferAttribute(rpos, 3)); roofGeo.setAttribute('normal', new T.Float32BufferAttribute(rnor, 3)); roofGeo.setAttribute('color', new T.Float32BufferAttribute(rcol, 3)); roofGeo.computeBoundingSphere(); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('fuv', new T.Float32BufferAttribute(fuv, 2)); g.setAttribute('fst', new T.Float32BufferAttribute(fst, 1)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return { geometry: g, info, roofGeo };
}

const dashTex = (() => { const c = document.createElement('canvas'); c.width = 8; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 8, 36); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; return t; })();
// 地面／路面的細微雜訊：底色接近白（貼圖會乘上材質顏色，原本 #808080 讓沙色地面整片變深褐，與 rokehan 明亮的沙米地面差最多）
const noiseTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = rng(9); g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { const v = 205 + r() * 50; g.fillStyle = `rgba(${v},${v},${v},${0.25 + r() * 0.3})`; g.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 3); } for (let i = 0; i < 18; i++) { g.strokeStyle = `rgba(150,150,150,${0.06 + r() * 0.08})`; g.lineWidth = 3 + r() * 12; g.beginPath(); g.moveTo(r() * 256, 0); g.lineTo(r() * 256, 256); g.stroke(); } const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; return t; })();

// ── 主函式 ──
// params: { seed, heightScale, roadScale, radius, clay, trees, props }
export function buildStreet(data, params) {
  const P = { traffic: true, people: true, lowEnd: false, seed: 1, heightScale: 1, roadScale: 1, radius: 350, clay: false, trees: true, props: true, landmarks: true, origin: null, landmarkList: null, ...params };
  const r = rng(P.seed * 7919 + 13), root = new T.Group(); root.name = 'streetscape';
  const mats = [], wetMats = [], nightMats = [];
  const std = (o, wet = false) => { const m = new T.MeshStandardMaterial({ roughness: 0.9, ...o }); mats.push(m); if (wet) wetMats.push({ m, rough: m.roughness, color: m.color.clone() }); return m; };
  const add = (geo, mat, { shadow = true, cast = false, order = 0 } = {}) => { if (!geo) return null; const me = new T.Mesh(geo, mat); me.receiveShadow = shadow; me.castShadow = cast; me.renderOrder = order; root.add(me); return me; };
  const R = P.radius;

  // 建物重疊整理：分件、重複外框、整片基地外框（見 resolveOverlaps）
  resolveOverlaps(data.ways);
  const LM = placeLandmarks(data, { origin: P.origin, radius: R, clay: P.clay, landmarks: P.landmarks, list: P.landmarkList });

  // 地面
  const ground = new T.Mesh(new T.CircleGeometry(R * 2.4, 72).rotateX(-Math.PI / 2), std({ color: P.clay ? 0xb9b6ae : 0xc9bea6, map: P.clay ? null : noiseTex }, true));
  if (ground.material.map) { ground.material.map = noiseTex.clone(); ground.material.map.repeat.set(R / 6, R / 6); }
  ground.receiveShadow = true; ground.position.y = -0.02; root.add(ground);

  // 面狀：水域、綠地、停車場、月臺
  const area = { water: [], grass: [], wood: [], park: [], parking: [], platform: [] };
  for (const w of data.ways) {
    const t = w.tags, closed = w.pts.length > 3;
    if (!closed) continue;
    const c = centroid(w.pts); if (Math.hypot(c[0], c[1]) > R * 1.8) continue;
    if (t.natural === 'water' || t.waterway === 'riverbank' || t.water) area.water.push(w.pts);
    else if (t.natural === 'wood' || t.landuse === 'forest') area.wood.push(w.pts);
    else if (t.leisure === 'park' || t.leisure === 'garden' || t.landuse === 'recreation_ground' || t.landuse === 'cemetery') area.park.push(w.pts);
    else if (t.landuse === 'grass' || t.landuse === 'meadow' || t.natural === 'grassland' || t.natural === 'scrub' || t.leisure === 'pitch' || t.leisure === 'playground') area.grass.push(w.pts);
    else if (t.amenity === 'parking' && !t.building) area.parking.push(w.pts);
    else if (t.railway === 'platform' || t.public_transport === 'platform') area.platform.push(w.pts);
  }
  const waterMat = std({ color: 0x33555c, roughness: 0.06, metalness: 0.1, envMapIntensity: 1.2 });
  add(mergeOr(area.park.map(p => flatPoly(p, 0.02))), std({ color: P.clay ? 0xd2d6cc : 0x76a650 }), { order: 1 });
  add(mergeOr(area.grass.map(p => flatPoly(p, 0.025))), std({ color: P.clay ? 0xd2d6cc : 0x84b55c }), { order: 1 });
  add(mergeOr(area.wood.map(p => flatPoly(p, 0.02))), std({ color: P.clay ? 0xc9cec3 : 0x55704a }), { order: 1 });
  add(mergeOr(area.parking.map(p => flatPoly(p, 0.03))), std({ color: 0x8d8a83 }, true), { order: 1 });
  add(mergeOr(area.platform.map(p => { const g = flatPoly(p, 1.05); return g; })), std({ color: 0xbcb6a8 }, true), { cast: true });
  add(mergeOr(area.water.map(p => flatPoly(p, 0.04))), waterMat, { order: 2 });

  // 線狀：道路、人行道、標線、鐵道、河道
  const footRuns = [], roads = [], walks = [], sides = [], lines = [], ballast = [], rails = [], rivers = [], bridges = [], streetSpots = [], drives = [];
  for (const w of data.ways) {
    const t = w.tags;
    if (t.highway && t.area !== 'yes' && t.tunnel !== 'yes' && !(num(t.layer) < 0) && t.highway !== 'construction' && t.highway !== 'proposed') {
      const width = roadWidth(t, P.roadScale), lift = t.bridge && num(t.layer) >= 1 ? num(t.layer) * 6.5 : 0;
      for (const run of clipRuns(w.pts, R * 1.6)) {
        const drivable = !WALKWAY.has(t.highway) && !['service', 'bus_stop', 'platform', 'corridor', 'elevator', 'bridleway'].includes(t.highway) && t.access !== 'no' && t.motor_vehicle !== 'no';
        if (drivable) drives.push({ run, width, lift, major: MAJOR.has(t.highway), oneway: t.oneway === 'yes' || t.oneway === '1' || t.junction === 'roundabout' || t.highway === 'motorway' ? 1 : t.oneway === '-1' ? -1 : 0 });
        if (lift) { bridges.push({ run, width, lift }); continue; }
        if (WALKWAY.has(t.highway)) { walks.push(ribbon(run, width, 0.07, 4)); if (t.highway !== 'steps' && t.highway !== 'track') footRuns.push({ pts: run, y: 0.07, width }); continue; }
        roads.push(ribbon(run, width, 0.09, 10));
        if (MAJOR.has(t.highway) || t.highway === 'residential' || t.highway === 'unclassified') sides.push(ribbon(run, width + 3.6, 0.055, 4));
        if (MAJOR.has(t.highway) && t.oneway !== 'yes') lines.push(ribbon(run, 0.18, 0.1, 9));
        if (MAJOR.has(t.highway)) streetSpots.push({ run, width, major: true });
        else if (t.highway === 'residential' || t.highway === 'living_street') streetSpots.push({ run, width, major: false });
      }
    } else if (t.highway && t.area === 'yes' && w.pts.length > 3) walks.push(flatPoly(w.pts, 0.06));
    else if (t.railway && t.railway !== 'platform' && t.tunnel !== 'yes' && !(num(t.layer) < 0)) {
      for (const run of clipRuns(w.pts, R * 1.6)) { ballast.push(ribbon(run, 3.4, 0.06, 4)); rails.push(ribbon(offsetLine(run, 0.72), 0.09, 0.22, 4), ribbon(offsetLine(run, -0.72), 0.09, 0.22, 4)); }
    } else if (t.waterway && !['riverbank', 'dam', 'weir'].includes(t.waterway) && t.tunnel !== 'culvert') {
      const width = num(t.width) || { river: 24, canal: 12, stream: 5, drain: 3.5, ditch: 2 }[t.waterway] || 4;
      for (const run of clipRuns(w.pts, R * 1.8)) rivers.push(ribbon(run, width, 0.045, 10));
    }
  }
  const asphalt = std({ color: P.clay ? 0xb5b3ad : 0x6c6f71, roughness: 0.92, map: P.clay ? null : noiseTex.clone() }, true);
  if (asphalt.map) asphalt.map.repeat.set(1, 1);
  asphalt.polygonOffset = true; asphalt.polygonOffsetFactor = -2; asphalt.polygonOffsetUnits = -2;
  const side = std({ color: P.clay ? 0xd0cec6 : 0xa9a397, roughness: 0.9 }, true); side.polygonOffset = true; side.polygonOffsetFactor = -1; side.polygonOffsetUnits = -1;
  const walkM = std({ color: P.clay ? 0xd0cec6 : 0xc4b9a5, roughness: 0.88 }, true); walkM.polygonOffset = true; walkM.polygonOffsetFactor = -3; walkM.polygonOffsetUnits = -3;
  const lineM = new T.MeshStandardMaterial({ color: 0xf2efe6, alphaMap: dashTex, transparent: true, alphaTest: 0.5, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); mats.push(lineM);
  add(mergeOr(sides), side, { order: 2 }); add(mergeOr(roads), asphalt, { order: 3 }); add(mergeOr(walks), walkM, { order: 3 });
  if (!P.clay) add(mergeOr(lines), lineM, { order: 4 });
  add(mergeOr(ballast), std({ color: 0x8a8378, roughness: 1 }), { order: 2 });
  add(mergeOr(rails), std({ color: 0x5d5a57, metalness: 0.7, roughness: 0.4 }));
  add(mergeOr(rivers), waterMat, { order: 2 });

  // 高架道路：橋面＋橋墩
  if (bridges.length) {
    const deck = [], piers = [];
    for (const { run, width, lift } of bridges) {
      const top = ribbon(run, width, lift, 10); deck.push(top);
      deck.push(faceUp(kitRibbon(run, width, lift - 1.2, 10), true));
      walkLine(run, 32, (x, z) => { const g = new T.BoxGeometry(1.6, lift - 1.2, 1.6); g.translate(x, (lift - 1.2) / 2, z); piers.push(g); });
    }
    add(mergeOr(deck), asphalt, { cast: true });
    add(mergeOr(piers), std({ color: 0xa8a49b }), { cast: true });
  }

  // 建物
  const fm = facadeMaterial(); if (P.clay) fm.userData.uniforms.uClay.value = 1;
  const B = buildings(data.ways, P, r);
  const bm = new T.Mesh(B.geometry, fm); bm.castShadow = bm.receiveShadow = true; bm.name = 'buildings'; root.add(bm);
  nightMats.push(fm); mats.push(fm);
  if (B.roofGeo) { const rm = new T.Mesh(B.roofGeo, std({ vertexColors: true, roughness: 0.8, side: T.DoubleSide })); rm.castShadow = rm.receiveShadow = true; rm.name = 'roofs'; root.add(rm); }
  // 地標：程序化重建模型（src/landmarks/）
  for (const L of LM.placed) { root.add(L.group); mats.push(...L.mats); nightMats.push(...L.night.map(m => ({ win: m }))); if (L.glass) nightMats.push({ glass: L.glass }); }
  for (const L of LM.placed) for (const ring of L.rings || [L.ring]) B.info.push({ ring, top: L.height, area: 0, floors: 0, guessed: false, name: L.name, c: [L.x, L.z], landmark: true });

  // 建物網格索引（行道樹避開建物）
  const cell = 20, grid = new Map();
  for (const b of B.info) { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of b.ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) { const k = i + ',' + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b); } }
  const blocked = (x, z) => (grid.get(Math.floor(x / cell) + ',' + Math.floor(z / cell)) || []).some(b => inside([x, z], b.ring));

  // 頂樓水塔、加蓋鐵皮屋（臺灣街景的天際線特徵）
  const tanks = [], sheds = [];
  if (P.props && !P.clay) for (const b of B.info) {
    if (b.floors < 2 || b.floors > 10 || b.area < 35 || (b.roof && b.roof !== 'flat')) continue;
    const o = obb(b.ring);
    if (r() < 0.5) { const s = Math.min(o.len, o.wid); const dx = (r() - 0.5) * o.len * 0.4, dz = (r() - 0.5) * o.wid * 0.4; const c = Math.cos(o.ang), si = Math.sin(o.ang); tanks.push([o.cx + dx * c - dz * si, b.top, o.cz + dx * si + dz * c, s > 8 ? 1 : 0.8]); }
    if (b.floors >= 3 && b.floors <= 7 && r() < 0.24 && o.len > 5 && o.wid > 4) sheds.push([o.cx, b.top, o.cz, o.len * (0.45 + r() * 0.3), o.wid * (0.5 + r() * 0.3), o.ang, r()]);
  }
  if (tanks.length) {
    const g = mergeOr([new T.CylinderGeometry(0.75, 0.75, 1.5, 14).translate(0, 2.05, 0), new T.BoxGeometry(1.5, 1.3, 1.5).translate(0, 0.65, 0)]);
    const im = new T.InstancedMesh(g, std({ color: 0xd8dcdc, metalness: 0.55, roughness: 0.35 }), tanks.length); const m4 = new T.Matrix4();
    tanks.forEach(([x, y, z, s], i) => im.setMatrixAt(i, m4.compose(new T.Vector3(x, y, z), new T.Quaternion(), new T.Vector3(s, s, s)))); im.castShadow = true; root.add(im);
  }
  if (sheds.length) {
    const g = new T.BoxGeometry(1, 2.7, 1).translate(0, 1.35, 0);
    const im = new T.InstancedMesh(g, std({ color: 0xffffff, roughness: 0.55, metalness: 0.3 }), sheds.length); const m4 = new T.Matrix4(), q = new T.Quaternion(), col = new T.Color();
    const SHED = ['#7d97a6', '#9fb3a3', '#b9bdb8', '#6f8fa0', '#c9b98f'];
    sheds.forEach(([x, y, z, l, w, a, k], i) => { im.setMatrixAt(i, m4.compose(new T.Vector3(x, y, z), q.setFromAxisAngle(new T.Vector3(0, 1, 0), -a), new T.Vector3(l, 1, w))); im.setColorAt(i, col.set(SHED[Math.floor(k * SHED.length)])); });
    im.castShadow = im.receiveShadow = true; root.add(im);
  }

  // 行道樹、公園樹、單株樹
  const trees = [];
  if (P.trees) {
    // 第 4 欄是樹種：公園、林地混一些榕樹；主要道路偶有大王椰子（臺灣街道常見）
    for (const n of data.nodes) if (Math.hypot(...n.p) < R * 1.4) trees.push([n.p[0], n.p[1], 0.9 + r() * 0.5, /palm|Roystonea|Cocos/i.test(n.tags?.genus || n.tags?.species || '') ? 'palm' : /Ficus|榕/.test(n.tags?.genus || n.tags?.species || n.tags?.['species:zh'] || '') ? 'banyan' : 'broad']);
    for (const w of data.ways) if (w.tags.natural === 'tree_row') walkLine(w.pts, 7, (x, z) => { if (Math.hypot(x, z) < R * 1.4) trees.push([x, z, 0.8 + r() * 0.4, 'broad']); });
    for (const [list, per] of [[area.park, 110], [area.wood, 45]]) for (const p of list) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const n = Math.min(260, Math.abs(areaOf(closeRing(p))) / per);
      for (let k = 0, tries = 0; k < n && tries < n * 4; tries++) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (inside([x, z], p) && Math.hypot(x, z) < R * 1.4 && !blocked(x, z)) { const banyan = r() < 0.28; trees.push([x, z, (0.9 + r() * 0.7) * (banyan ? 0.75 : 1), banyan ? 'banyan' : 'broad']); k++; } }
    }
    for (const { run, width, major } of streetSpots) if (major || r() < 0.3) { const palm = major && r() < 0.16; walkLine(run, palm ? 9 : major ? 11 : 15, (x, z, dx, dz) => {
      for (const s of [1, -1]) { if (r() > 0.62) continue; const d = width / 2 + 1.3; const tx = x - dz * d * s, tz = z + dx * d * s; if (Math.hypot(tx, tz) < R * 1.2 && !blocked(tx, tz)) trees.push([tx, tz, palm ? 0.8 + r() * 0.25 : 0.75 + r() * 0.35, palm ? 'palm' : 'broad']); }
    }); }
  }
  if (trees.length) {
    const list = trees.slice(0, 5000), m4 = new T.Matrix4(), q = new T.Quaternion(), col = new T.Color(), up = new T.Vector3(0, 1, 0);
    // 八面體看板樹（src/shared/impostor-trees.js）；不支援時退回原本的低模樹
    const kinds = {}; for (const t of list) (kinds[t[3]] ||= []).push(t);
    const made = P.renderer ? Object.entries(kinds).map(([kind, L]) => {
      const im = impostorTrees(P.renderer, T, kind, L.length, { clay: P.clay }); if (!im) return null;
      L.forEach(([x, z, s], i) => { m4.compose(new T.Vector3(x, 0, z), q.setFromAxisAngle(up, r() * 6.28), new T.Vector3(s, s * (0.9 + r() * 0.25), s)); im.setMatrixAt(i, m4); if (!P.clay) im.setColorAt(i, col.setHSL(0.22 + r() * 0.1, 0.25 + r() * 0.3, 0.8 + r() * 0.25)); });
      mats.push(im.material, im.customDepthMaterial); wetMats.push({ m: im.material, rough: im.material.roughness, color: im.material.color.clone() }); root.add(im); return im;
    }) : [null];
    if (made.some(m => !m)) {
      for (const m of made) if (m) { root.remove(m); }
      const crown = new T.IcosahedronGeometry(2.6, 1), trunk = new T.CylinderGeometry(0.16, 0.24, 3, 6).translate(0, 1.5, 0);
      const p = crown.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.82 + 0.3 * Math.sin(p.getX(i) * 2.1 + p.getZ(i) * 1.7); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.82, p.getZ(i) * k); } crown.computeVertexNormals(); crown.translate(0, 4.6, 0);
      const ci = new T.InstancedMesh(crown, std({ color: P.clay ? 0xdfe2da : 0xffffff, roughness: 0.95, flatShading: true }), list.length), ti = new T.InstancedMesh(trunk, std({ color: P.clay ? 0xd4d1c9 : 0x5a4a3a }), list.length);
      list.forEach(([x, z, s], i) => { m4.compose(new T.Vector3(x, 0, z), q.setFromAxisAngle(up, r() * 6.28), new T.Vector3(s, s * (0.9 + r() * 0.3), s)); ci.setMatrixAt(i, m4); ti.setMatrixAt(i, m4); if (!P.clay) ci.setColorAt(i, col.setHSL(0.24 + r() * 0.08, 0.32 + r() * 0.2, 0.24 + r() * 0.12)); });
      ci.castShadow = ti.castShadow = true; ci.receiveShadow = true; root.add(ci, ti);
    }
  }

  // 路燈（夜間發光，交給 bloom）
  const lamps = [];
  if (P.props) for (const { run, width, major } of streetSpots) if (major) walkLine(run, 30, (x, z, dx, dz) => { const d = width / 2 + 0.6; const lx = x - dz * d, lz = z + dx * d; if (Math.hypot(lx, lz) < R * 1.3 && !blocked(lx, lz)) lamps.push([lx, lz, Math.atan2(dz, dx)]); });
  if (lamps.length) {
    const pole = mergeOr([new T.CylinderGeometry(0.09, 0.13, 8, 6).translate(0, 4, 0), new T.BoxGeometry(1.6, 0.12, 0.12).translate(-0.7, 7.9, 0)]);
    const bulbM = new T.MeshStandardMaterial({ color: 0xfff4dc, emissive: 0xffd9a0, emissiveIntensity: 0 }); mats.push(bulbM); nightMats.push({ lamp: bulbM });
    const pi = new T.InstancedMesh(pole, std({ color: 0x6d726f, metalness: 0.6, roughness: 0.45 }), lamps.length), bi = new T.InstancedMesh(new T.BoxGeometry(0.7, 0.18, 0.32).translate(-1.35, 7.8, 0), bulbM, lamps.length);
    const m4 = new T.Matrix4(), q = new T.Quaternion();
    lamps.forEach(([x, z, a], i) => { m4.compose(new T.Vector3(x, 0, z), q.setFromAxisAngle(new T.Vector3(0, 1, 0), -a + Math.PI / 2), new T.Vector3(1, 1, 1)); pi.setMatrixAt(i, m4); bi.setMatrixAt(i, m4); });
    pi.castShadow = true; root.add(pi, bi);
    // 路燈光池（夜間疊加在地面）
    const poolM = new T.MeshBasicMaterial({ map: glowTex, color: 0xffc98a, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }); mats.push(poolM); nightMats.push({ pool: poolM });
    const pool = new T.InstancedMesh(new T.PlaneGeometry(13, 13).rotateX(-Math.PI / 2).translate(-1.3, 0.12, 0), poolM, lamps.length);
    lamps.forEach(([x, z, a], i) => pool.setMatrixAt(i, m4.compose(new T.Vector3(x, 0, z), q.setFromAxisAngle(new T.Vector3(0, 1, 0), -a + Math.PI / 2), new T.Vector3(1, 1, 1)))); pool.renderOrder = 5; root.add(pool);
  }

  // 街口人眼鏡位：離中心最近的主要道路點
  let eye = null, best = Infinity;
  for (const { run, major } of streetSpots) for (const [x, z] of run) { const d = Math.hypot(x, z) + (major ? 0 : 25); if (d < best && d > 25) { best = d; eye = [x, z]; } }

  // 車流（src/streetscape/traffic.js）：只在現代街景；traffic=false 時不建
  const traffic = P.traffic !== false && !P.clay ? createTraffic(drives, { seed: P.seed, radius: R, lowEnd: P.lowEnd }) : null;
  if (traffic) { root.add(traffic.group); traffic.warm(25); }
  // 行人（src/shared/crowd.js）：走在主要道路與巷道兩側人行道、以及步道上；靠右走、互相讓路
  let crowd = null;
  if (P.people !== false && !P.clay) {
    const near = R * 0.75, routes = [...footRuns];
    for (const { run, width } of streetSpots) {
      if (!run.some(([x, z]) => Math.hypot(x, z) < near)) continue;
      for (const sg of [-1, 1]) routes.push({ pts: offsetLine(run, sg * (width / 2 + 0.9)), y: 0.06, width: 1.8 });
    }
    const inside = routes.filter(rt => rt.pts.some(([x, z]) => Math.hypot(x, z) < near));
    crowd = createCrowd({ routes: inside, count: P.lowEnd ? 90 : 220, seed: P.seed, era: 'now', idle: 0.12 });
    if (crowd.count) root.add(crowd.group); else crowd = null;
  }
  const stats = { people: crowd?.count || 0, cars: traffic?.cars.length || 0, landmarks: LM.placed.map(l => ({ id: l.id, name: l.name, credit: l.credit, grade: l.grade, site: l.site || null })), roofs: B.info.filter(b => b.roof && b.roof !== 'flat').length, buildings: B.info.length, guessed: B.info.filter(b => b.guessed).length, trees: Math.min(trees.length, 5000), roads: roads.length, tanks: tanks.length, lamps: lamps.length, tallest: B.info.reduce((m, b) => Math.max(m, b.peak || b.top), 0) };
  return {
    root, stats, eye, wetMats,
    setNight(n) { fm.userData.uniforms.uNight.value = n; for (const x of nightMats) { if (x.win) x.win.emissiveIntensity = n * 1.6; if (x.lamp) x.lamp.emissiveIntensity = n * 6; if (x.pool) x.pool.opacity = n * 0.55; if (x.glass) for (const m of x.glass) m.emissiveIntensity = n * 0.55; } traffic?.setNight(n); },
    traffic,
    /** 片場時刻：窗戶熄燈、車量 */
    setClock(h) { fm.userData.uniforms.uHour.value = h; traffic?.setHour(h); },
    crowd,
    update(dt) { traffic?.update(dt); crowd?.update(dt); },
    setWet(w) { fm.userData.uniforms.uWet.value = w; for (const { m, rough, color } of wetMats) { m.roughness = rough * (1 - w * 0.75); m.color.copy(color).multiplyScalar(1 - w * 0.35); } },
    dispose() { traffic?.dispose(); crowd?.dispose(); root.traverse(o => { o.geometry?.dispose?.(); }); for (const m of mats) { m.map?.dispose?.(); m.dispose(); } },
  };
}
