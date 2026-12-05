// 全臺立體地景引擎：全臺預先切好的圖磚，鏡頭看到哪裡就載到哪裡（四分樹 LOD）。
// 地形：AWS Terrain Tiles（Terrarium）；建物、道路、水域、土地覆蓋、地名：OpenStreetMap 經 OpenMapTiles 切片（OpenFreeMap 提供）。
// 每張圖磚在背景執行緒（tile-worker.js）下載與生成，主執行緒只組 three.js 物件。場景 API 同 docs/scene-contract.md。
import * as T from 'three';
import { governRenderer } from '../shared/render-governor.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { Post } from '../yuanshan/post.js';
import { facadeMaterial } from '../streetscape/build.js';
import { makeFrame, selectTiles, rootTiles, tileKey, tileSize, covers, parentOf, MAX_Z, TAIWAN } from './tiles.js';
import { SOURCES, resolveVector, pruneTileCache } from './sources.js';
import { patchPop, popDepth, popStart, clearUniforms } from './pop.js';
import { OSM_CREDIT, OMT_CREDIT, stampGLB, creditLine } from '../shared/credits.js';
import { requireSupporter } from '../shared/supporter.js';
import { createEraGrow, eraScrubber, TRANSITION } from '../shared/era-grow.js';
import { AU, atmo, palette, WEATHER_ATMO, makeClouds } from './atmo.js';
import { createHistory } from './history.js';
import { buildEpochs, epochMix, clearRects, loadEpochModels } from './epochs.js';
import { createFlyer } from './fly.js';
import { createPilot, cameraPose, makeCraft, poseCraft, PixelShader, AIRFRAMES, VIEWS } from './flight.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { sky as skyAt, todayTW, doyOf, dateOfDoy, fmtMD } from './astro.js';
import { createNightSky } from './sky.js';
import { createForest } from './forest.js';
import { DEFAULT_HOUR } from './start.js';
import { patchWater, patchTerrain, createCloudSea, WU } from './water.js';

const mmToFov = mm => 2 * Math.atan(12 / mm) * 180 / Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 地名標籤（透明底、白邊字）
function labelTexture(text, kind) {
  const big = kind === 'city' ? 1.25 : kind === 'town' ? 1.05 : kind === 'peak' ? 0.9 : 0.85;
  const fs = Math.round(44 * big), c = document.createElement('canvas'), g = c.getContext('2d');
  g.font = `700 ${fs}px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`;
  const w = Math.ceil(g.measureText(text).width) + 28 + (kind === 'peak' || kind === 'station' ? fs : 0); c.width = w; c.height = fs + 24;
  g.font = `700 ${fs}px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`; g.textBaseline = 'middle'; g.lineJoin = 'round';
  let x = 14; if (kind === 'peak' || kind === 'station') { g.fillStyle = kind === 'peak' ? '#7a4a2a' : '#a34730'; g.beginPath(); if (kind === 'peak') { g.moveTo(x, c.height / 2 + fs * 0.32); g.lineTo(x + fs * 0.4, c.height / 2 - fs * 0.34); g.lineTo(x + fs * 0.8, c.height / 2 + fs * 0.32); } else g.arc(x + fs * 0.38, c.height / 2, fs * 0.3, 0, 7); g.fill(); x += fs; }
  g.strokeStyle = 'rgba(20,28,26,.78)'; g.lineWidth = 7; g.strokeText(text, x, c.height / 2); g.fillStyle = kind === 'city' ? '#fff8e6' : '#f4f1e8'; g.fillText(text, x, c.height / 2);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.minFilter = T.LinearFilter; t.generateMipmaps = false;
  return { tex: t, w: c.width, h: c.height };
}

// place: { id, name, nameEn, city, lat, lng }；epochs：時代層資料（src/world/epochs.js，選配）
export async function createWorld(canvas, ui = {}, place, epochs = null) {
  const status = ui.status || (() => { });
  const lowEnd = matchMedia('(max-width: 760px)').matches || (navigator.hardwareConcurrency || 8) <= 4;
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); }
  catch (e) { status('此裝置無法啟用 WebGL，請開啟瀏覽器硬體加速後重新整理。'); throw e; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, lowEnd ? 1.25 : 1.75));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.85;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(mmToFov(28), 1, 1, 100000);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, maxPolarAngle: Math.PI * 0.49, minDistance: 8, maxDistance: 900000, screenSpacePanning: false, zoomToCursor: true, zoomSpeed: 1.4 });
  const post = new Post(renderer, scene, camera, lowEnd ? 'low' : 'high');
  // 圓山式調色：暖調、略低飽和、暗角、細紙紋；時代層會再依年代覆寫
  const GRADE = { sat: 1.0, con: 1.08, warm: 0.32, sepia: 0.02, lift: 0.03, vig: 0.4, grain: 0.03, paper: 0.12, teal: 0.12 };
  post.setGrade(GRADE);

  // ── 狀態（網址參數可還原）──
  const q = new URLSearchParams(location.search);
  const qn = (k, a, b, d) => { const v = Number(q.get(k)); return q.has(k) && q.get(k) !== '' && Number.isFinite(v) ? clamp(v, a, b) : d; };
  const ll = (q.get('ll') || '').split(',').map(Number);
  const start = ll.length === 2 && ll.every(Number.isFinite) && ll[0] > TAIWAN.s && ll[0] < TAIWAN.n && ll[1] > TAIWAN.w && ll[1] < TAIWAN.e ? { lat: ll[0], lng: ll[1] } : { lat: place.lat, lng: place.lng };
  const state = {
    era: 0, shot: 0, mm: qn('mm', 14, 135, 28), hour: qn('t', 0, 23.75, DEFAULT_HOUR), weather: ['clear', 'cloudy', 'rain', 'fog'].includes(q.get('w')) ? q.get('w') : 'clear', walk: false, night: 0,
    seed: qn('seed', 1, 9999, 1) | 0, heightScale: qn('hs', 0.5, 2, 1), roadScale: qn('rs', 0.6, 1.6, 1), exaggeration: qn('ex', 1, 3, 1), detail: qn('det', 0.5, 2, lowEnd ? 0.75 : 1), cs: qn('cs', 0, 3500, 0),
    clay: q.get('clay') === '1', trees: q.get('trees') !== '0', forest: q.get('forest') !== '0', labels: q.get('labels') !== '0',
    pop: q.has('pop') ? q.get('pop') !== '0' : !matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
  state.date = /^\d{4}-\d{2}-\d{2}$/.test(q.get('date') || '') ? q.get('date') : todayTW();
  const frame = makeFrame(start.lat, start.lng);

  // ── 天空、光源、海面 ──
  const sky = new Sky(); scene.add(sky); const su = sky.material.uniforms;
  const sun = new T.DirectionalLight(0xfff1dc, 3); sun.castShadow = true; const sm = lowEnd ? 2048 : 4096; sun.shadow.mapSize.set(sm, sm);
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.08; scene.add(sun, sun.target);
  const hemi = new T.HemisphereLight(0xcfe0f2, 0x8a7a62, 0.6); scene.add(hemi);
  const forest = createForest({ sun, hemi });   // 山區大片樹林（看板樹）
  const pmrem = new T.PMREMGenerator(renderer), envScene = new T.Scene(), envSky = new Sky(); envSky.scale.setScalar(1000); envScene.add(envSky);
  let envRT = null;
  const sea = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x2f5562, roughness: 0.12, metalness: 0.1, envMapIntensity: 1.1 }));
  sea.position.y = -0.3; sea.receiveShadow = true; scene.add(sea); patchWater(sea.material); atmo(sea.material);
  const clouds = makeClouds(lowEnd ? 45 : 80); scene.add(clouds); const CU = clouds.userData.U;
  // 雲海：?cs=<雲頂海拔公尺>（0 關閉）；故事導覽站點也能指定
  const cloudSea = createCloudSea(CU); scene.add(cloudSea.mesh);
  const RN = lowEnd ? 2500 : 6000, rainPos = new Float32Array(RN * 6);
  for (let i = 0; i < RN; i++) { const x = (Math.random() - 0.5) * 140, y = Math.random() * 60, z = (Math.random() - 0.5) * 140; rainPos.set([x, y, z, x + 0.05, y + 0.9, z + 0.03], i * 6); }
  const rainGeo = new T.BufferGeometry(); rainGeo.setAttribute('position', new T.BufferAttribute(rainPos, 3));
  const rain = new T.LineSegments(rainGeo, new T.LineBasicMaterial({ color: 0xc8d6de, transparent: true, opacity: 0.4, fog: false })); rain.frustumCulled = false; rain.visible = false; scene.add(rain);

  // ── 共用材質 ──
  const fm = facadeMaterial();
  const roadMat = (color, rough = 0.9, factor = -2) => new T.MeshStandardMaterial({ color, roughness: rough, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: factor, polygonOffsetUnits: factor * 2 });
  const mats = { asphalt: roadMat(0x4c4e4b), minor: roadMat(0x5c5d59), path: roadMat(0xb9ad96, 0.9, -3), rail: roadMat(0x5f5850, 1, -3), pier: new T.MeshStandardMaterial({ color: 0xa8a49b, roughness: 0.9 }), crown: new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), trunk: new T.MeshStandardMaterial({ color: 0x5a4a3a }) };
  const wetMats = [mats.asphalt, mats.minor, mats.path, mats.rail].map(m => ({ m, rough: m.roughness, color: m.color.clone() }));
  const crownGeo = (() => { const g = new T.IcosahedronGeometry(2.6, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.82 + 0.3 * Math.sin(p.getX(i) * 2.1 + p.getZ(i) * 1.7); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.85, p.getZ(i) * k); } g.computeVertexNormals(); g.translate(0, 4.6, 0); return g; })();
  const trunkGeo = new T.CylinderGeometry(0.16, 0.24, 3, 6).translate(0, 1.5, 0), pierGeo = new T.BoxGeometry(1.8, 1, 1.8).translate(0, 0.5, 0);
  for (const m of [fm, ...Object.values(mats)]) atmo(m);
  // 古地圖貼地形（中研院百年歷史地圖）：?hist=<圖層 id>&hop=<透明度>；modern=0 隱藏現代建物與立體道路
  const hist = createHistory({ onChange: () => { dirty = true; } });
  state.hist = hist.layers.some(l => l.id === q.get('hist')) ? q.get('hist') : null; state.histOp = qn('hop', 0.1, 1, 0.85); state.modern = q.get('modern') !== '0';
  hist.set(state.hist, state.histOp);
  const terrainMats = new Set();
  // 紙雕彈起：建物、樹的頂點著色器依開始時間縮放高度（pop.js）；陰影深度材質同步
  const uPopNow = { value: 0 }, uKeep = { value: 1 }, uClear = clearUniforms(T);
  patchPop(T, fm, 'bld', uPopNow, uKeep, uClear); patchPop(T, mats.crown, 'inst', uPopNow, uKeep, uClear); patchPop(T, mats.trunk, 'inst', uPopNow, uKeep, uClear);
  const depthBld = popDepth(T, 'bld', uPopNow, uKeep, uClear), depthInst = popDepth(T, 'inst', uPopNow, uKeep, uClear);
  // 時代層的地表改色：把現代土地利用（住宅灰、道路）洗成水田或荒野的顏色，保留地形明暗
  const uLand = { value: 0 }, uLandTint = { value: new T.Color('#8a9a6a') };
  // 水面年代：湖（water 圖層多邊形）範圍內、水位以上 H 公尺內的地形往下壓到水面下，湖面與平原不再同高打架閃爍
  // uSink：x 水位、y H、z 強度（隨時間軸內插）；uLake：多邊形世界座標（最多 32 點，只取第一個 water 圖層）
  const uSink = { value: new T.Vector3(0, 1, 0) }, uLake = { value: Array.from({ length: 32 }, () => new T.Vector2()) }, uLakeN = { value: 0 };
  function patchLand(m) {
    m.onBeforeCompile = sh => {
      sh.uniforms.uLand = uLand; sh.uniforms.uLandTint = uLandTint; sh.uniforms.uSink = uSink; sh.uniforms.uLake = uLake; sh.uniforms.uLakeN = uLakeN;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uSink; uniform vec2 uLake[32]; uniform int uLakeN;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (uSink.z > 0. && uLakeN > 2) {
          vec2 q = (modelMatrix * vec4(transformed, 1.)).xz; bool inLake = false;
          for (int i = 0, j = 31; i < 32; j = i++) { if (i >= uLakeN) break; vec2 a = uLake[i], b = uLake[j == 31 ? uLakeN - 1 : j];
            if ((a.y > q.y) != (b.y > q.y) && q.x < (b.x - a.x) * (q.y - a.y) / (b.y - a.y) + a.x) inLake = !inLake; }
          if (inLake) { float t = clamp((uSink.x + uSink.y - transformed.y) / uSink.y, 0., 1.); transformed.y -= uSink.z * (uSink.y + 2.) * t; }
        }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLand; uniform vec3 uLandTint;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n{ float l = dot(diffuseColor.rgb, vec3(.299, .587, .114)); vec3 nat = uLandTint * (.35 + 1.25 * l); float wat = smoothstep(.03, .09, diffuseColor.b - diffuseColor.r); diffuseColor.rgb = mix(diffuseColor.rgb, nat, uLand * (1. - wat)); }');
    };
    m.customProgramCacheKey = () => 'land';
  }
  // 依焦點距離排開始時間；off：直接完成
  function popTimes(t, now, on = state.pop) {
    const g = t.group; if (!g) return;
    const tx = controls.target.x, tz = controls.target.z;
    for (const o of g.children) {
      if (o.name === 'buildings') { const a = o.geometry.attributes.pop, A = a.array; for (let i = 0; i < A.length; i += 4) A[i + 3] = on ? popStart(now, A[i + 1], A[i + 2], t.ox, t.oz, tx, tz) : -100; a.needsUpdate = true; }
      else if (o.isInstancedMesh && o.geometry.attributes.aPop) { const a = o.geometry.attributes.aPop, A = a.array, m = o.instanceMatrix.array; for (let i = 0; i < A.length; i++) A[i] = on ? popStart(now + 0.25, m[i * 16 + 12], m[i * 16 + 14], t.ox, t.oz, tx, tz) : -100; a.needsUpdate = true; }
    }
  }

  // ── 圖磚管理 ──
  let vecURL = null;
  try { vecURL = await resolveVector(); } catch (e) { console.warn(e); status('街道與建物圖磚暫時連不上，先顯示地形。'); }
  const workers = Array.from({ length: lowEnd ? 2 : Math.min(4, Math.max(2, (navigator.hardwareConcurrency || 4) - 2)) }, () => new Worker(new URL('./tile-worker.js', import.meta.url), { type: 'module' }));
  const tiles = new Map(); // key → { z,x,y, state:'loading'|'ready'|'error', group, grid, N, S, ox, oz, stats, labels, used }
  const queue = []; let busy = 0, gen = 1;
  const world = new T.Group(); scene.add(world);
  const labelGroup = new T.Group(); scene.add(labelGroup);
  const optsFor = z => ({ vector: !!vecURL, exaggeration: state.exaggeration, texSize: z >= 14 ? (lowEnd ? 512 : 1024) : z >= 11 ? 512 : 256, seed: state.seed, heightScale: state.heightScale, roadScale: state.roadScale, trees: state.trees, treeMax: lowEnd ? 1500 : 3500, forest: state.forest, forestDensity: lowEnd ? 0.5 : 1, clay: state.clay });
  const pending = new Map();
  workers.forEach(w => w.onmessage = e => onTile(e.data));
  let rr = 0;
  function pump() {
    while (busy < workers.length * 2 && queue.length) {
      const t = queue.shift(); if (t.state !== 'queued') continue;
      t.state = 'loading'; busy++;
      const [ox, oz, S] = frame.tileOrigin(t.z, t.x, t.y); Object.assign(t, { ox, oz, S });
      const w = workers[rr++ % workers.length]; pending.set(t.key, { w, gen: t.gen });
      w.postMessage({ key: t.key, z: t.z, x: t.x, y: t.y, S, vecURL, demURL: SOURCES.terrain.url, opts: { ...optsFor(t.z), ox: t.x * S, oz: t.y * S } });
    }
  }
  function onTile(r) {
    busy--; const t = tiles.get(r.key), p = pending.get(r.key); pending.delete(r.key);
    if (!t || !p || p.gen !== t.gen) { r.bitmap?.close?.(); pump(); return; }
    if (r.error) { t.state = r.error === 'abort' ? 'none' : 'error'; t.err = r.error; t.retry = performance.now() + 8000; pump(); return; }
    assemble(t, r); t.state = 'ready'; pump(); dirty = true;
  }
  function assemble(t, r) {
    const g = new T.Group(); g.position.set(t.ox, 0, t.oz); g.name = t.key;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(r.terrain.position, 3)); geo.setAttribute('normal', new T.BufferAttribute(r.terrain.normal, 3)); geo.setAttribute('uv', new T.BufferAttribute(r.terrain.uv, 2)); geo.setIndex(new T.BufferAttribute(r.terrain.index, 1));
    geo.computeBoundingSphere();
    const tex = new T.Texture(r.bitmap); tex.flipY = false; tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 16; tex.needsUpdate = true; tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping;
    const tm = new T.MeshStandardMaterial({ map: state.clay ? null : tex, color: state.clay ? 0xd9d6cf : 0xffffff, roughness: 0.96, side: T.DoubleSide });
    tm.userData.tex = tex; terrainMats.add(tm); if (epochs) patchLand(tm); if (!state.clay) patchTerrain(tm); hist.patch(tm); atmo(tm);
    const ground = new T.Mesh(geo, tm); ground.receiveShadow = true; ground.castShadow = t.z >= 12; tm.shadowSide = T.BackSide; g.add(ground); // 地形不投影（雙面材質會把自己整片遮暗）；山的明暗由貼圖裡的地形陰影負責
    if (r.buildings && r.buildings.position.length) {
      const bg = new T.BufferGeometry();
      for (const [k, n] of [['position', 3], ['normal', 3], ['fuv', 2], ['color', 3], ['pop', 4]]) bg.setAttribute(k, new T.BufferAttribute(r.buildings[k], n));
      bg.computeBoundingSphere(); const bm = new T.Mesh(bg, fm); bm.castShadow = bm.receiveShadow = true; bm.name = 'buildings'; bm.customDepthMaterial = depthBld; bm.visible = state.modern; g.add(bm);
    }
    if (r.roads) for (const k of ['asphalt', 'minor', 'path', 'rail']) {
      const a = r.roads[k]; if (!a?.position.length) continue;
      const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.BufferAttribute(a.position, 3)); rg.setAttribute('normal', new T.BufferAttribute(a.normal, 3)); rg.computeBoundingSphere();
      const m = new T.Mesh(rg, mats[k]); m.receiveShadow = true; m.renderOrder = 2; m.name = 'roads'; m.visible = state.modern; g.add(m);
    }
    const piers = r.roads?.piers?.data;
    if (piers?.length) { const n = piers.length / 4, im = new T.InstancedMesh(pierGeo, mats.pier, n), m4 = new T.Matrix4(); for (let i = 0; i < n; i++) im.setMatrixAt(i, m4.makeScale(1, piers[i * 4 + 3], 1).setPosition(piers[i * 4], piers[i * 4 + 1], piers[i * 4 + 2])); im.castShadow = true; im.computeBoundingSphere(); im.name = 'roads'; im.visible = state.modern; g.add(im); }
    if (r.trees?.length) {
      const n = r.trees.length / 4, cg = crownGeo.clone(), tg = trunkGeo.clone(), ap = new T.InstancedBufferAttribute(new Float32Array(n), 1); cg.setAttribute('aPop', ap); tg.setAttribute('aPop', ap);
      const ci = new T.InstancedMesh(cg, mats.crown, n), ti = new T.InstancedMesh(tg, mats.trunk, n), m4 = new T.Matrix4(), qq = new T.Quaternion(), col = new T.Color(), up = new T.Vector3(0, 1, 0);
      for (let i = 0; i < n; i++) { const s = r.trees[i * 4 + 3]; m4.compose(new T.Vector3(r.trees[i * 4], r.trees[i * 4 + 1] - 0.3, r.trees[i * 4 + 2]), qq.setFromAxisAngle(up, i * 2.4), new T.Vector3(s, s * (0.9 + (i % 7) * 0.05), s)); ci.setMatrixAt(i, m4); ti.setMatrixAt(i, m4); ci.setColorAt(i, col.setHSL(0.24 + (i % 11) * 0.007, 0.3 + (i % 5) * 0.04, 0.2 + (i % 9) * 0.014)); }
      ci.castShadow = ti.castShadow = true; ci.receiveShadow = true; ci.customDepthMaterial = ti.customDepthMaterial = depthInst; ci.computeBoundingSphere(); ti.computeBoundingSphere(); ci.name = 'trees'; ti.name = 'trees'; ci.visible = ti.visible = state.trees; g.add(ci, ti);
    }
    if (r.forest?.length) { const fm2 = forest.build(r.forest, t.z); if (fm2) { fm2.name = 'trees'; fm2.visible = state.trees; g.add(fm2); } }
    Object.assign(t, { tm, histId: null, group: g, grid: r.grid, N: r.N, stats: r.stats, labels: r.labels, vecError: r.vecError });
    g.visible = false; world.add(g);
    popTimes(t, time);
  }
  function disposeTile(t) {
    if (t.group) { world.remove(t.group); t.group.traverse(o => { if (o.isMesh || o.isInstancedMesh) { if (o.geometry !== crownGeo && o.geometry !== trunkGeo && o.geometry !== pierGeo) o.geometry.dispose(); if (o.material?.userData?.tex) { o.material.userData.tex.dispose(); const hu = o.material.userData.histU?.tHist.value; if (hu?.isCanvasTexture) hu.dispose(); terrainMats.delete(o.material); o.material.dispose(); } } }); }
    for (const l of t.sprites || []) { labelGroup.remove(l); l.material.map.dispose(); l.material.dispose(); }
    if (t.state === 'loading') { const p = pending.get(t.key); p?.w.postMessage({ cancel: t.key }); }
    tiles.delete(t.key);
  }
  function want(z, x, y, prio) {
    const key = tileKey(z, x, y); let t = tiles.get(key);
    if (!t) { t = { key, z, x, y, state: 'none', gen }; tiles.set(key, t); }
    t.used = frameNo; t.prio = prio;
    if ((t.state === 'none' || (t.state === 'error' && performance.now() > t.retry))) { t.state = 'queued'; t.gen = gen; queue.push(t); }
    return t;
  }

  // 高度查詢：最細的已載入圖磚（與網格三角形一致）
  function heightAt(x, z) {
    const mx = x / frame.k + frame.mx0, my = z / frame.k + frame.my0;
    for (let zz = MAX_Z; zz >= 8; zz--) {
      const S = tileSize(zz), tx = Math.floor(mx / S), ty = Math.floor(my / S), t = tiles.get(tileKey(zz, tx, ty));
      if (!t || t.state !== 'ready') continue;
      const N = t.N, cell = t.S / N, lx = x - t.ox, lz = z - t.oz, fx = clamp(lx / cell, 0, N - 1e-6), fz = clamp(lz / cell, 0, N - 1e-6), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, W = N + 1, G = t.grid;
      const a = G[j * W + i], b = G[j * W + i + 1], c = G[(j + 1) * W + i], d = G[(j + 1) * W + i + 1];
      return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
    }
    return 0;
  }

  // 每次鏡頭變動：選圖磚、排隊下載、決定顯示哪些（缺的先用已載入的上一層或下一層補）
  let frameNo = 0, dirty = true, shown = new Set(), labelsShown = new Map();
  const roots = rootTiles();
  function updateTiles() {
    frameNo++;
    const c = camera.position, sel = selectTiles(frame, [c.x, c.y, c.z], { detail: state.detail, roots, groundY: heightAt(c.x, c.z) });
    const tgt = controls.target;
    const prio = (z, x, y) => { const [ox, oz, S] = frame.tileOrigin(z, x, y); return Math.hypot(ox + S / 2 - tgt.x, oz + S / 2 - tgt.z) / S - z * 0.5; };
    const vis = new Set();
    for (const [z, x, y] of sel) {
      const t = want(z, x, y, prio(z, x, y));
      if (t.state === 'ready') { vis.add(t); continue; }
      // 先找已載入的子圖磚（拉遠時），再找祖先（拉近時）
      const kids = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => tiles.get(tileKey(z + 1, x * 2 + a, y * 2 + b)));
      if (z < MAX_Z && kids.every(k => k?.state === 'ready')) { kids.forEach(k => { k.used = frameNo; vis.add(k); }); continue; }
      let p = [z, x, y];
      while (p[0] > 8) { p = parentOf(p); const a = tiles.get(tileKey(...p)); if (a?.state === 'ready') { a.used = frameNo; vis.add(a); break; } }
    }
    // 祖先與子孫同時顯示會重疊：有祖先時藏起子孫
    const list = [...vis];
    for (const t of list) if (list.some(a => a !== t && a.z < t.z && covers([a.z, a.x, a.y], [t.z, t.x, t.y]))) vis.delete(t);
    queue.sort((a, b) => a.prio - b.prio); pump();
    for (const t of shown) if (!vis.has(t) && t.group) t.group.visible = false;
    for (const t of vis) t.group.visible = true;
    shown = vis;
    hist.update(vis);
    // 快取上限：超過就丟最久沒用到的
    if (tiles.size > 260) { const old = [...tiles.values()].filter(t => !vis.has(t) && t.used < frameNo - 2).sort((a, b) => a.used - b.used); for (const t of old.slice(0, tiles.size - 220)) disposeTile(t); }
    updateLabels(vis);
    const loading = [...tiles.values()].filter(t => t.state === 'loading' || t.state === 'queued').length;
    ui.onLoad?.(loading);
    if (loading) status(`載入圖磚中…（還有 ${loading} 張）`); else if (statusIdle) status(statusIdle());
  }
  // 地名：只顯示目前可見圖磚的標籤，同名同地點去重
  function updateLabels(vis) {
    const keep = new Set();
    if (state.labels) for (const t of vis) {
      if (!t.labels?.length) continue;
      if (!t.sprites) t.sprites = t.labels.slice(0, t.z >= 14 ? 14 : 24).map(l => {
        const { tex, w, h } = labelTexture(l.n, l.kind), sp = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: true, depthWrite: false, transparent: true, fog: false }));
        const s = 0.00032; sp.scale.set(w * s, h * s, 1); sp.material.sizeAttenuation = false; sp.center.set(0.5, 0); sp.renderOrder = 20;
        sp.position.set(t.ox + l.x, l.y + 12, t.oz + l.z); sp.userData = { id: l.n + '@' + Math.round((t.ox + l.x) / 800) + ',' + Math.round((t.oz + l.z) / 800), kind: l.kind, rank: l.rank };
        return sp;
      });
      for (const sp of t.sprites) { if (keep.has(sp.userData.id)) continue; keep.add(sp.userData.id); if (!sp.parent) labelGroup.add(sp); sp.visible = true; labelsShown.set(sp.userData.id, sp); }
    }
    for (const sp of [...labelGroup.children]) if (!keep.has(sp.userData.id) || ![...vis].some(t => t.sprites?.includes(sp))) { sp.visible = false; labelGroup.remove(sp); }
  }
  function reloadAll(onlyZ14 = false) {
    gen++;
    for (const t of [...tiles.values()]) if (!onlyZ14 || t.z >= MAX_Z) { disposeTile(t); shown.delete(t); }
    queue.length = 0; dirty = true;
  }

  // ── 天氣與時刻 ──
  function climate() {
    // 光色依太陽高度角內插（與圓山場景同一套色票），天氣改變霾、低霧、雲與明暗
    const sk = skyAt(state.date, state.hour, frame.lat0, frame.lng0); state.sky = sk;
    const v = new T.Vector3(...sk.sun.v), elev = sk.sun.alt, w = state.weather, W = WEATHER_ATMO[w] || WEATHER_ATMO.clear, P = palette(elev), dark = W.dark;
    const day = T.MathUtils.smoothstep(elev, -6, 8), golden = 1 - T.MathUtils.smoothstep(elev, 4, 30);
    const overcast = w === 'rain' ? 1 : w === 'cloudy' ? 0.6 : w === 'fog' ? 0.5 : 0;
    state.night = 1 - day; state.sun = v; state.W = W; state.golden = golden;
    for (const u of [su, envSky.material.uniforms]) { u.sunPosition.value.copy(v).multiplyScalar(1000); u.turbidity.value = 2.4 + W.haze * 1.5 + dark * 6; u.rayleigh.value = 1.5 + golden * 0.9 + W.haze * 0.2 - dark * 0.8; u.mieCoefficient.value = 0.004 + W.haze * 0.0025; u.mieDirectionalG.value = 0.84; }
    sun.color.copy(P.sun); sun.intensity = P.sunI * 1.45 * (1 - dark * 0.78) * (1 - overcast * 0.15);
    // 夜裡主光改由月亮（依月相與月亮高度）；月亮在地平線下時只剩微弱天光
    if (state.night > 0.5) {
      const mUp = T.MathUtils.smoothstep(sk.moon.alt, 0, 25) * sk.illum;
      sun.color.set('#9cb4e6'); sun.intensity = (0.18 + 0.55 * mUp) * (1 - dark * 0.6);
      if (sk.moon.alt > 2) state.sun = new T.Vector3(...sk.moon.v);
    }
    state.starVis = T.MathUtils.smoothstep(-elev, 5, 13) * (1 - dark) * (w === 'clear' ? 1 : w === 'cloudy' ? 0.35 : 0);
    hemi.color.copy(P.hemiS).lerp(new T.Color('#8a9096'), dark * 0.6); hemi.groundColor.copy(P.hemiG); hemi.intensity = P.hemiI * (1 + dark * 0.6) * 0.85;
    renderer.toneMappingExposure = 0.66 * (state.night > 0.5 ? 1.6 : 1) * (1 - dark * 0.08);
    const fogCol = P.fog.clone().lerp(new T.Color(state.night > 0.5 ? '#1a2029' : '#9ea6ab'), dark * 0.65);
    state.fogCol = fogCol; state.fogK = 1;
    sky.visible = w !== 'fog' && w !== 'rain'; scene.background = sky.visible ? null : fogCol;
    scene.fog = new T.FogExp2(fogCol, 0.0001);
    AU.uSunDir.value.copy(v.y < 0.03 ? v.clone().setY(0.03).normalize() : v);
    AU.uSunScatter.value.copy(P.scat).lerp(fogCol, dark * 0.7);
    AU.uMistCol.value.copy(P.mist).lerp(fogCol, dark * 0.5);
    CU.uSunCol.value.copy(P.sun).multiplyScalar(state.night > 0.5 ? 0.15 : 1.1); CU.uAmb.value.copy(P.hemiS).multiplyScalar(state.night > 0.5 ? 0.25 : 1);
    CU.uCover.value = W.cloud; CU.uDark.value = dark; CU.uFog.value.copy(fogCol); clouds.visible = w !== 'fog';
    fm.userData.uniforms.uNight.value = state.night; fm.userData.uniforms.uWet.value = w === 'rain' ? 1 : w === 'fog' ? 0.3 : 0;
    const wet = w === 'rain' ? 1 : 0; for (const { m, rough, color } of wetMats) { m.roughness = rough * (1 - wet * 0.75); m.color.copy(color).multiplyScalar(1 - wet * 0.3); }
    rain.visible = w === 'rain';
    post.bloom.strength = 0.12 + state.night * 0.32; post.bloom.threshold = 2.4 - state.night * 1.3; post.bloom.radius = 0.5;
    forest.sync(state.sun, state.exaggeration);
    updateEnv();
  }
  let envTimer = 0; function updateEnv() { clearTimeout(envTimer); envTimer = setTimeout(() => { envRT?.dispose(); envRT = pmrem.fromScene(envScene, 0.02); scene.environment = envRT.texture; scene.environmentIntensity = 0.06 + (1 - state.night) * 0.24; }, 60); }

  // ── 鏡位：以目前焦點為中心；「全臺」看整座島 ──
  const shots = [{ name: '鳥瞰街區' }, { name: '斜俯近景' }, { name: '街口人眼' }, { name: '城市遠望' }, { name: '全臺俯瞰' }];
  function lookFrom(target, dist, pitchDeg, headingDeg) {
    const p = pitchDeg * Math.PI / 180, h = headingDeg * Math.PI / 180;
    controls.target.copy(target); camera.position.set(target.x - Math.sin(h) * Math.cos(p) * dist, target.y + Math.sin(p) * dist, target.z + Math.cos(h) * Math.cos(p) * dist);
    controls.update(); dirty = true;
  }
  function setFocal(mm) { state.mm = mm; camera.fov = mmToFov(mm); camera.updateProjectionMatrix(); }
  function heading() { const d = new T.Vector3().subVectors(controls.target, camera.position); return Math.atan2(d.x, -d.z) * 180 / Math.PI; }
  function setShot(i) {
    exitWalk(); state.shot = i; const tg = controls.target.clone(); tg.y = heightAt(tg.x, tg.z);
    const hd = heading();
    if (i === 0) lookFrom(tg, 950, 48, hd);
    else if (i === 1) lookFrom(tg, 320, 28, hd);
    else if (i === 2) { lookFrom(tg, 60, 8, hd); enterWalk(); }
    else if (i === 3) lookFrom(tg, 9000, 22, hd);
    else if (i === 4) { const [x, z] = frame.toWorld(120.95, 23.65); lookFrom(new T.Vector3(x, 0, z), 520000, 62, 0); }
    if (i !== 2) setFocal(i === 4 ? 35 : 28);
    ui.onShot?.(i);
  }
  // 飛行（fly.js，GSAP）：遠距離先拉高再落下；拖曳或滾輪中斷
  let flyer = null;
  function flyView({ ll, d = 950, pt = 48, hd = null }, opts) {
    exitWalk(); const [x, z] = frame.toWorld(ll[1], ll[0]);
    return flyer.fly({ x, z, d, pt, hd: hd ?? heading() }, opts);
  }
  function flyTo(lat, lng, dist = 950) { return flyView({ ll: [lat, lng], d: dist }); }

  // ── 漫步：貼地人眼高度 ──
  const keys = new Set(); let yaw = 0, pitch = 0, drag = null, stick = null;
  const EYE = 1.65;
  function enterWalk() {
    state.walk = true; controls.enabled = false;
    const d = new T.Vector3().subVectors(controls.target, camera.position); yaw = Math.atan2(d.x, d.z); pitch = 0;
    const p = controls.target; camera.position.set(p.x, heightAt(p.x, p.z) + EYE, p.z); ui.onWalk?.(true); dirty = true;
  }
  function exitWalk() { if (!state.walk) return; state.walk = false; controls.enabled = true; controls.target.copy(camera.position).addScaledVector(new T.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), 12); controls.target.y = heightAt(controls.target.x, controls.target.z); controls.update(); ui.onWalk?.(false); }
  addEventListener('keydown', e => { if (state.walk && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) { keys.add(e.key.toLowerCase()); if (e.key.startsWith('Arrow')) e.preventDefault(); } });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  canvas.addEventListener('pointerdown', e => { if (!state.walk) return; canvas.setPointerCapture(e.pointerId); const r = canvas.getBoundingClientRect(); if (e.pointerType === 'touch' && e.clientX - r.left < r.width / 2) stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; else drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointermove', e => { if (stick && e.pointerId === stick.id) { stick.dx = (e.clientX - stick.x) / 60; stick.dy = (e.clientY - stick.y) / 60; } else if (drag && e.pointerId === drag.id) { yaw -= (e.clientX - drag.x) * 0.004; pitch = clamp(pitch - (e.clientY - drag.y) * 0.004, -1.2, 1.2); drag.x = e.clientX; drag.y = e.clientY; } });
  const endPtr = e => { if (stick?.id === e.pointerId) stick = null; if (drag?.id === e.pointerId) drag = null; };
  canvas.addEventListener('pointerup', endPtr); canvas.addEventListener('pointercancel', endPtr);
  function walkStep(dt) {
    let f = 0, s = 0; const run = keys.has('shift') ? 4 : 1;
    if (keys.has('w') || keys.has('arrowup')) f += 1; if (keys.has('s') || keys.has('arrowdown')) f -= 1;
    if (keys.has('a')) s -= 1; if (keys.has('d')) s += 1;
    if (keys.has('arrowleft') || keys.has('q')) yaw += dt * 1.6; if (keys.has('arrowright') || keys.has('e')) yaw -= dt * 1.6;
    if (stick) { f -= clamp(stick.dy, -1, 1); s += clamp(stick.dx, -1, 1); }
    const sp = 4.5 * run * dt, fx = Math.sin(yaw), fz = Math.cos(yaw);
    const x = camera.position.x + (fx * f - fz * s) * sp, z = camera.position.z + (fz * f + fx * s) * sp, y = heightAt(x, z) + EYE;
    camera.position.set(x, y, z);
    camera.lookAt(x + Math.sin(yaw) * Math.cos(pitch), y + Math.sin(pitch), z + Math.cos(yaw) * Math.cos(pitch));
    if (f || s) dirty = true;
  }

  // ── 空拍模式（flight.js；儀表與按鍵在 flight-ui.js）──
  const flight = { pilot: null, craft: null, view: 'chase', input: {}, pose: null, pixel: false };
  const pixelPass = new ShaderPass(PixelShader); pixelPass.enabled = false; post.composer.addPass(pixelPass);
  function setPixel(on) { flight.pixel = !!on; pixelPass.enabled = flight.pixel; dirty = true; }
  function enterFlight(kind = 'plane') {
    if (!AIRFRAMES[kind]) kind = 'plane';
    exitWalk(); flyer?.stop(); controls.autoRotate = false; state.orbit = false; ui.onOrbit?.(false);
    if (flight.pilot) exitFlight(true);
    const t = controls.target, d = new T.Vector3().subVectors(t, camera.position), yaw0 = Math.atan2(d.x, d.z);
    const g = heightAt(t.x, t.z), camAlt = camera.position.y - heightAt(camera.position.x, camera.position.z);
    // 從目前焦點後方起飛：飛機離地 160–1500 m、空拍機 40–300 m（從全臺俯瞰進來時也不會在太空）
    const alt = kind === 'plane' ? clamp(camAlt * 0.5, 160, 1500) : clamp(camAlt * 0.3, 40, 300), back = kind === 'plane' ? alt * 1.2 : alt * 0.8;
    const x = t.x - Math.sin(yaw0) * back, z = t.z - Math.cos(yaw0) * back;
    flight.pilot = createPilot({ kind, x, z, y: Math.max(g, heightAt(x, z)) + alt, yaw: yaw0, heightAt });
    flight.view = VIEWS[kind][0][0];
    flight.craft = makeCraft(kind); scene.add(flight.craft);
    controls.enabled = false; state.flight = kind; setFocal(kind === 'plane' ? 24 : 20);
    ui.onFlight?.(kind); dirty = true;
  }
  function exitFlight(silent) {
    if (!flight.pilot) return;
    const p = flight.pilot, f = p.forward(); scene.remove(flight.craft); flight.craft.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); flight.craft = null; flight.pilot = null;
    state.flight = null; camera.up.set(0, 1, 0);
    // 回到環繞：焦點放在前方地面
    const dist = clamp(p.agl() * 1.6, 120, 6000), tx = p.pos.x + Math.sin(p.yaw) * dist * 0.6, tz = p.pos.z + Math.cos(p.yaw) * dist * 0.6;
    controls.target.set(tx, heightAt(tx, tz), tz); camera.position.copy(p.pos).addScaledVector(f, -8); camera.position.y += 10;
    controls.enabled = true; controls.update(); setFocal(28);
    if (!silent) ui.onFlight?.(null); dirty = true;
  }
  const _up = new T.Vector3(), _f = new T.Vector3();
  function flightStep(dt) {
    const p = flight.pilot; p.step(dt, flight.input); flight.input.look = 0;
    flight.craft.userData.spin?.(dt); poseCraft(flight.craft, p);
    const pose = flight.pose = cameraPose(p, flight.view, flight.pose || undefined);
    const cg = heightAt(pose.pos.x, pose.pos.z) + 2; if (pose.pos.y < cg) pose.pos.y = cg;
    camera.position.copy(pose.pos); camera.up.set(0, 1, 0); camera.lookAt(pose.look);
    if (pose.roll) { _f.subVectors(pose.look, pose.pos).normalize(); _up.set(0, 1, 0).applyAxisAngle(_f, -pose.roll); camera.up.copy(_up); camera.lookAt(pose.look); }
    flight.craft.visible = pose.showCraft;
    // 焦點（霧、陰影、圖磚優先順序用）放在前方地面
    const ahead = clamp(p.agl() * 1.2, 80, 4000), tx = p.pos.x + Math.sin(p.yaw) * ahead, tz = p.pos.z + Math.cos(p.yaw) * ahead;
    controls.target.set(tx, heightAt(tx, tz), tz);
    dirty = true;
  }

  // ── 中心標記（景點名稱）──
  const pin = new T.Group(); scene.add(pin);
  if (place.name) {
    const { tex, w, h } = labelTexture(place.name, 'city');
    const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false, transparent: true, fog: false })); sp.scale.set(w * 0.0004, h * 0.0004, 1); sp.center.set(0.5, 0); sp.material.sizeAttenuation = false; sp.renderOrder = 30;
    const stem = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 1, 6), new T.MeshBasicMaterial({ color: 0xa34730, depthTest: false, transparent: true, opacity: 0.8 })); stem.renderOrder = 30;
    pin.add(sp, stem); pin.userData = { sp, stem };
    const [px, pz] = frame.toWorld(place.lng, place.lat); pin.position.set(px, 0, pz);
  }

  // ── 渲染 ──
  function resize() { const { width, height } = canvas.getBoundingClientRect(); if (!width || !height) return; renderer.setSize(width, height, false); post.setSize(width, height, renderer.getPixelRatio()); pixelPass.uniforms.uRes.value.set(width * renderer.getPixelRatio(), height * renderer.getPixelRatio()); pixelPass.uniforms.uBlock.value = Math.max(2, Math.round(3.5 * renderer.getPixelRatio())); camera.aspect = width / height; camera.updateProjectionMatrix(); }
  new ResizeObserver(resize).observe(canvas); resize();
  controls.addEventListener('change', () => { dirty = true; });
  let nightSky = null;
  const clock = new T.Clock(); let time = 0, lastUpdate = 0, statusIdle = null;
  function frameLoop() {
    const dt = Math.min(0.05, clock.getDelta()); time += dt;
    if (flight.pilot) flightStep(dt); else if (state.walk) walkStep(dt); else {
      controls.update();
      // 焦點貼地、鏡頭不鑽進地面
      const gy = heightAt(controls.target.x, controls.target.z); if (Math.abs(controls.target.y - gy) > 0.5) { const d = gy - controls.target.y; controls.target.y += d * 0.25; camera.position.y += d * 0.25; }
      const cg = heightAt(camera.position.x, camera.position.z) + 3; if (camera.position.y < cg) camera.position.y = cg;
    }
    const alt = Math.max(2, camera.position.y - heightAt(camera.position.x, camera.position.z));
    // 高空俯瞰時近平面跟著拉遠，深度精度才夠，海面與海床不會互相閃爍
    camera.near = clamp(alt * 0.04, 0.4, 25000); camera.far = clamp(alt * 260 + 60000, 60000, 1500000); camera.updateProjectionMatrix();
    sky.position.copy(camera.position); sky.scale.setScalar(camera.far * 0.8);
    sea.position.x = camera.position.x; sea.position.z = camera.position.z; sea.position.y = -Math.max(0.3, alt * 0.00004); sea.scale.setScalar(camera.far * 2);
    scene.fog.density = 1 / Math.max(2500, alt * 9 + camera.position.distanceTo(controls.target) * 1.5) * state.fogK;
    // 大氣：霾的距離尺度隨鏡頭高度放大（全臺俯瞰時仍看得到島形），低霧以焦點地面為霧底
    { const W = state.W || WEATHER_ATMO.clear, viewD = camera.position.distanceTo(controls.target), gy = heightAt(controls.target.x, controls.target.z);
      const dawn = Math.exp(-Math.pow((state.hour - 6.6) / 1.3, 2)) + 0.6 * Math.exp(-Math.pow((state.hour - 18.2) / 1.1, 2));
      AU.uHaze.value = W.haze * 0.3 / Math.max(4000, viewD * 2.5 + alt * 1.5);
      const thick = clamp(18 + viewD * 0.035, 18, 900);
      AU.uMist.value.set((W.mist + dawn * 1.2) * 0.07 / Math.max(600, viewD), gy - thick * 0.3, thick, 0);
      const cAlt = camera.position.y; CU.uFade.value = 1 - T.MathUtils.smoothstep(cAlt, 25000, 60000); CU.uScale.value = clamp(1 + cAlt / 12000, 1, 4);
      CU.uCenter.value.copy(camera.position); CU.uTime.value = time; clouds.visible = state.weather !== 'fog' && CU.uFade.value > 0.01;
      // 晨昏光芒：太陽在畫面內才開
      const sp = camera.position.clone().addScaledVector(AU.uSunDir.value, 10000).project(camera), gu = post.grade.uniforms;
      const vis = sp.z < 1 && Math.abs(sp.x) < 1.3 && Math.abs(sp.y) < 1.3 ? (1 - (state.W?.dark || 0)) * (state.night > 0.5 ? 0 : 1) * (0.35 + 0.65 * (state.golden || 0)) : 0;
      gu.uSun.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5); gu.uSunVis.value += (vis - gu.uSunVis.value) * 0.1; gu.uSunCol.value.copy(AU.uSunScatter.value); }
    // 陰影跟著焦點
    const fd = state.walk ? 300 : clamp(camera.position.distanceTo(controls.target) * 0.9, 200, 3200), f0 = state.walk ? camera.position : controls.target;
    if (state.sun) { sun.position.copy(f0).addScaledVector(state.sun, fd * 3); sun.target.position.copy(f0); Object.assign(sun.shadow.camera, { left: -fd, right: fd, top: fd, bottom: -fd, near: fd * 0.5, far: fd * 6 }); sun.shadow.camera.updateProjectionMatrix(); }
    if (pin.userData.sp) { const h = clamp(camera.position.distanceTo(pin.position) * 0.06, 20, 4000); pin.position.y = heightAt(pin.position.x, pin.position.z); pin.userData.sp.position.y = h + 3; pin.userData.stem.scale.set(clamp(h / 60, 0.5, 30), h, clamp(h / 60, 0.5, 30)); pin.userData.stem.position.y = h / 2; pin.visible = !state.walk && !state.atlasPins && !document.body.classList.contains('clean-view'); }
    labelGroup.visible = state.labels && state.modernLabels !== false && !document.body.classList.contains('clean-view');
    WU.uTime.value = time; WU.uDetail.value = state.hist ? 0.3 : 1; WU.uExag.value = state.exaggeration; WU.uCanopy.value = state.trees && state.forest && !state.clay ? 1 : 0; WU.uWave.value = state.weather === 'rain' ? 1.8 : state.weather === 'cloudy' ? 1.3 : 1;
    cloudSea.update(state.cs * state.exaggeration, camera);
    nightSky?.update(state.sky, frame.lat0, state.starVis || 0, camera.far * 0.7, camera.position, time);
    stepEpochs(dt);
    if (rain.visible) { const p = rainGeo.attributes.position.array; for (let i = 0; i < p.length; i += 6) { p[i + 1] -= dt * 26; p[i + 4] -= dt * 26; if (p[i + 1] < 0) { p[i + 1] += 60; p[i + 4] += 60; } } rainGeo.attributes.position.needsUpdate = true; rain.position.set(camera.position.x, camera.position.y - 30, camera.position.z); }
    if ((dirty && time - lastUpdate > 0.15) || time - lastUpdate > 1) { dirty = false; lastUpdate = time; updateTiles(); }
    post.grade.uniforms.uTime.value = time; uPopNow.value = time;
    post.composer.render(dt);
  }

  // ── 依據表、分享、匯出 ──
  const credits = [OSM_CREDIT, OMT_CREDIT, '地形 Mapzen／AWS Terrain Tiles'];
  const era = { id: 'now', year: '現況', name: '島嶼全景', en: 'TAIWAN ATLAS', story: '', evidence: [] };
  function nearStats() { let b = 0, g = 0; for (const t of shown) if (t.z >= MAX_Z && t.stats) { b += t.stats.buildings; g += t.stats.guessed; } return { b, g }; }
  statusIdle = () => { const { b, g } = nearStats(), [lng, lat] = frame.toLngLat(controls.target.x, controls.target.z); return `${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E｜海拔 ${Math.round(heightAt(controls.target.x, controls.target.z) / state.exaggeration)} m｜近景 ${b.toLocaleString()} 棟建物（${g.toLocaleString()} 棟高度為推估）`; };
  function updateEvidence() {
    if (epochs) return;   // 時代層的依據表來自資料檔
    const { b, g } = nearStats();
    const HL = state.hist && hist.layers.find(l => l.id === state.hist);
    era.story = HL?.kind === 'lens' ? HL.story : state.hist ? `古地圖「${hist.layers.find(l => l.id === state.hist)?.label}」貼在地形上（中研院臺灣百年歷史地圖，CC BY-NC）；山形與河道可以和今日對照。` : '搜尋地名或點景點標記就能飛過去；「古地圖」把中研院百年歷史地圖貼到山形上。圖磚看到哪裡載到哪裡，近景約 2–4 公里內長出立體建物，可切換平面地圖。';
    era.evidence = [
      ['道路、建物外框、水域、土地覆蓋、地名', 'A', `OpenStreetMap（經 OpenMapTiles 切片，${SOURCES.vector.name} 提供）`],
      ['地形高低', 'A', `${SOURCES.terrain.name}（約 30 公尺網格；起伏倍率 ${state.exaggeration}×）`],
      ['建物高度', b && (b - g) / b > 0.5 ? 'B' : 'C', b ? `近景 ${b} 棟中 ${b - g} 棟取自 OSM 高度／樓層，${g} 棟依面積與街區密度推估` : '有 OSM 高度或樓層者照用，其餘依面積與街區密度推估'],
      ['立面、行道樹、林木', 'C', '程序化示意，非實景'],
    ];
    ui.onEra?.(0);
  }
  function shareURL() {
    const u = new URL(location.href), S = (k, v, d) => { if (v === d) u.searchParams.delete(k); else u.searchParams.set(k, v); };
    const [lng, lat] = frame.toLngLat(controls.target.x, controls.target.z), dist = camera.position.distanceTo(controls.target);
    const pt = Math.asin(clamp((camera.position.y - controls.target.y) / dist, -1, 1)) * 180 / Math.PI;
    u.searchParams.set('place', 'tw'); u.searchParams.set('ll', `${lat.toFixed(5)},${lng.toFixed(5)}`);
    if (epochs) { u.searchParams.set('epochs', epochs.id); u.searchParams.set('era', epochs.eras[state.era].id); }
    u.searchParams.set('d', Math.round(dist)); u.searchParams.set('hd', Math.round(heading())); u.searchParams.set('pt', Math.round(pt));
    S('t', state.hour, DEFAULT_HOUR); S('w', state.weather, 'clear'); S('mm', state.mm, 28); S('seed', state.seed, 1); S('hs', state.heightScale, 1); S('rs', state.roadScale, 1); S('ex', state.exaggeration, 1);
    S('pop', state.pop ? '1' : '0', '1'); S('clay', state.clay ? '1' : '0', '0'); S('trees', state.trees ? '1' : '0', '1'); S('labels', state.labels ? '1' : '0', '1'); S('walk', state.walk ? '1' : '0', '0'); S('fly', state.flight || '', '');
    S('orbit', state.orbit ? '1' : '0', '0'); S('date', state.date, todayTW()); S('cs', String(state.cs), '0'); S('hist', state.hist || '', ''); S('hop', state.hist ? state.histOp.toFixed(2) : '0.85', '0.85'); S('modern', state.modern ? '1' : '0', '1');
    u.searchParams.delete('shot'); u.searchParams.delete('cam');
    return u.href;
  }
  function snapshot() { grow.finish(); post.composer.render(0); const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height; c.getContext('2d').drawImage(canvas, 0, 0); return c; }
  async function exportGLB() {
    if (!requireSupporter('3D 模型（GLB）')) return;
    status('匯出 GLB 中…');
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
    const root = new T.Group(); for (const t of shown) if (t.z >= 13 && t.group) root.add(t.group.clone());
    const buf = stampGLB(await new GLTFExporter().parseAsync(root, { binary: true, onlyVisible: true }), creditLine(credits));
    const [lng, lat] = frame.toLngLat(controls.target.x, controls.target.z);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'model/gltf-binary' })); a.download = `taiwan-3d-${lat.toFixed(4)}_${lng.toFixed(4)}.glb`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    status('已匯出近景圖磚（地形、建物、道路）。資料 © OpenStreetMap contributors、地形 Mapzen／AWS Terrain Tiles，發表時須標示。');
  }


  // ── 時代層（選配，src/world/epochs.js）：同一片地形上疊不同年代；現代建物、道路、地名依年代沉下或長回 ──
  const epochEras = epochs ? epochs.eras.map(e => ({ id: e.id, year: e.year, name: e.name, en: e.en, story: e.story, evidence: e.evidence || [], goto: e.goto })) : null;
  let ep = null, eraPos = 0, eraTarget = 0, scrubbing = false;
  const clearList = epochs ? clearRects(epochs) : [];
  const grow = createEraGrow(T);
  const roadMats = [mats.asphalt, mats.minor, mats.path, mats.rail, mats.pier];
  function epochLabel(text, kind) {
    const { tex, w, h } = labelTexture(text, kind === 'village' ? 'town' : kind), sp = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false, transparent: true, fog: false }));
    sp.scale.set(w * 0.00034, h * 0.00034, 1); sp.material.sizeAttenuation = false; sp.center.set(0.5, 0); sp.renderOrder = 22; return sp;
  }
  function applyMix() {
    if (!epochs) return;
    const m = epochMix(epochs, eraPos);
    clearList.forEach((c, i) => { const [x, z] = frame.toWorld(...c.at), r = (c.rot || 0) * Math.PI / 180; uClear.A.value[i].set(x, z, Math.cos(r), Math.sin(r)); uClear.B.value[i].set(c.size[0] / 2, c.size[1] / 2, m.clear[i]); });
    uSink.value.set(m.water.level * state.exaggeration, 24 * state.exaggeration, m.water.amount);
    uKeep.value = m.modern; uLand.value = m.land; uLandTint.value.set(m.tintA).lerp(new T.Color(m.tintB), m.k);
    const show = m.modern > 0.5; for (const mm of roadMats) mm.visible = show;
    state.modernLabels = show; dirty = true;
  }
  const epochCenter = () => state.walk ? camera.position : controls.target;
  function applyEra(i) { state.era = i; ep?.groups.forEach((g, j) => g.visible = j === i); ui.onEra?.(i); }
  function mood(i) { const m = epochs?.eras[i]?.mood; if (!m) return; if (m.hour != null) { state.hour = m.hour; ui.onHour?.(m.hour); } if (m.weather) { state.weather = m.weather; ui.onWeather?.(m.weather); } climate(); }
  // 年代帶 goto：這個年代在街景引擎（例如臺北盆地 → 城門近景），選到就換頁，同一條時間軸接下去
  function gotoEra(i) { const g = epochs?.eras[i]?.goto; if (!g) return false; location.href = new URL(g, location.href).href; return true; }
  // 年代鏡位（era.view）：切換年代時鏡頭滑到該年代的鏡位；拖曳時間軸時跟著內插，湖退、城起、城拆在同一個視角連續演變
  let glide = null, viewReady = false;
  const eraView = i => { const v = epochs?.eras[i]?.view; if (!v?.ll) return null; const [x, z] = frame.toWorld(v.ll[1], v.ll[0]); return { x, z, d: v.d ?? 950, pt: v.pt ?? 40, hd: v.hd ?? heading() }; };
  function curView() { const t = controls.target, d = camera.position.distanceTo(t); return { x: t.x, z: t.z, d, pt: Math.asin(clamp((camera.position.y - t.y) / d, -1, 1)) * 180 / Math.PI, hd: heading() }; }
  function mixView(a, b, k) { const e = (u, v) => u + (v - u) * k, dh = ((b.hd - a.hd) % 360 + 540) % 360 - 180; return { x: e(a.x, b.x), z: e(a.z, b.z), d: Math.exp(e(Math.log(a.d), Math.log(b.d))), pt: e(a.pt, b.pt), hd: a.hd + dh * k }; }
  function showView(v) { lookFrom(new T.Vector3(v.x, heightAt(v.x, v.z), v.z), v.d, v.pt, v.hd); }
  function glideTo(i, sec = 2.6) { const v = eraView(i); if (!v || state.walk) return; glide = { a: curView(), b: v, t: 0, sec }; }
  const stopGlide = () => { glide = null; };
  flyer = createFlyer({ getView: curView, setView: showView, canvas });
  canvas.addEventListener('pointerdown', stopGlide); canvas.addEventListener('wheel', stopGlide, { passive: true });
  function stepGlide(dt) {
    if (!glide) return; glide.t += dt; const u = Math.min(1, glide.t / glide.sec), k = u * u * (3 - 2 * u);
    showView(mixView(glide.a, glide.b, k)); if (u >= 1) glide = null;
  }
  function setEra(i, animate = true) {
    if (!epochs || !ep) { ui.onEra?.(0); return; }
    i = clamp(i | 0, 0, epochs.eras.length - 1);
    if (gotoEra(i)) return;
    const from = ep.groups[state.era];
    grow.finish();
    // 第一次（載入時）若網址指定了鏡位 d，就不改鏡頭
    if (!animate) { const v = eraView(i); if (v && !state.walk && (viewReady || !q.has('d'))) showView(v); viewReady = true; } else glideTo(i);
    if (!animate || TRANSITION.mode === 'cut' || i === state.era) { applyEra(i); eraPos = eraTarget = i; applyMix(); mood(i); return; }
    applyEra(i); grow.start(from, ep.groups[i], epochCenter(), { ground: 0 }); eraTarget = i; mood(i);
  }
  const scrubber = eraScrubber({ grow, group: i => ep.groups[i], center: epochCenter, apply: applyEra, current: () => state.era, opts: () => ({ ground: 0 }), blend: (a, b, k) => { eraPos = a + k; eraTarget = eraPos; applyMix(); const va = eraView(a), vb = eraView(b); if (va && vb && !state.walk) { glide = null; showView(mixView(va, vb, k)); } } });
  function stepEpochs(dt) {
    if (!epochs) return;
    stepGlide(dt);
    if (grow.update(dt)) dirty = true;
    if (!scrubbing && eraPos !== eraTarget) {
      const d = eraTarget - eraPos, v = dt / Math.max(0.3, TRANSITION.seconds) * Math.max(1, Math.abs(d));
      eraPos = Math.abs(d) <= v ? eraTarget : eraPos + Math.sign(d) * v; applyMix();
    }
  }

  // ── 初始鏡頭 ──
  climate();
  createNightSky(scene).then(n => { nightSky = n; }).catch(e => console.warn('星表載入失敗', e));
  const [sx, sz] = frame.toWorld(start.lng, start.lat);
  const V = epochs?.view || place.view || {};
  lookFrom(new T.Vector3(sx, 0, sz), qn('d', 10, 900000, V.d ?? 950), qn('pt', 3, 89, V.pt ?? 48), qn('hd', -360, 360, V.hd ?? -20));
  setFocal(state.mm);
  // 先等焦點附近的地形載入，再交給使用者（最多 12 秒）
  status('載入全臺地形與街道圖磚…');
  updateTiles();
  await new Promise(res => { const t0 = performance.now(); const tick = () => { updateTiles(); const far = camera.position.distanceTo(controls.target) > 60000, ready = far ? shown.size > 0 && ![...tiles.values()].some(t => t.state === 'loading' || t.state === 'queued') : [...shown].some(t => t.z >= 12); if (ready || performance.now() - t0 > 12000) res(); else setTimeout(tick, 150); }; tick(); });
  controls.target.y = heightAt(controls.target.x, controls.target.z); lookFrom(controls.target.clone(), qn('d', 10, 900000, V.d ?? 950), qn('pt', 3, 89, V.pt ?? 48), qn('hd', -360, 360, V.hd ?? -20));
  if (epochs) {
    await loadEpochModels(epochs);
    const lake = epochs.eras.flatMap(e => e.layers || []).find(L => L.type === 'water');
    if (lake) { const pts = lake.polygon.slice(0, 32); pts.forEach(([lng, lat], i) => uLake.value[i].set(...frame.toWorld(lng, lat))); uLakeN.value = pts.length; }
    ep = buildEpochs(epochs, { T, toWorld: (lng, lat) => frame.toWorld(lng, lat), heightAt, ex: state.exaggeration, label: epochLabel, water: m => { if (!m.userData.water) { m.userData.water = true; patchWater(m); atmo(m); } } });
    ep.groups.forEach(g => scene.add(g)); scene.add(ep.shared);
    const eq = q.get('era'), ei = epochs.eras.findIndex(e => e.id === eq);
    let e0 = ei >= 0 ? ei : /^\d+$/.test(eq || '') ? Math.min(epochs.eras.length - 1, +eq) : (epochs.start ?? 0);
    if (epochs.eras[e0]?.goto) e0 = Math.max(0, epochs.eras.findIndex(e => !e.goto));   // 起始年代不換頁
    state.era = e0; setEra(e0, false);
    if (q.has('t')) state.hour = qn('t', 0, 23.75, DEFAULT_HOUR); if (q.has('w')) state.weather = q.get('w'); climate();
    // 更多地形圖磚載入後重新貼地一次（城牆、房舍的高度）
    setTimeout(() => { if (!grow.active && !scrubbing) ep.rebuild(); dirty = true; }, 7000);
  }
  if (q.get('walk') === '1') enterWalk();
  // 自動環繞（?orbit=1）：繞焦點慢慢轉；一操作就停
  controls.autoRotateSpeed = -0.35;
  const setOrbit = on => { controls.autoRotate = !!on && !state.walk; state.orbit = controls.autoRotate; ui.onOrbit?.(state.orbit); dirty = true; };
  canvas.addEventListener('pointerdown', () => { if (state.orbit) setOrbit(false); });
  if (q.get('orbit') === '1') setOrbit(true);
  governRenderer(renderer, { resize });
  renderer.setAnimationLoop(frameLoop);
  setTimeout(() => pruneTileCache().then(n => n && console.info(`圖磚快取：清掉 ${n} 筆過期或超量項目`)), 8000);
  updateEvidence(); setInterval(() => { if (!document.hidden) updateEvidence(); }, 4000);

  const later = (fn => { let t = 0; return f => { clearTimeout(t); t = setTimeout(f, 350); }; })();
  const toggle = (id, label, title, key, fn) => ({ id, label, title, on: () => state[key], set: v => { state[key] = v; fn(v); } });
  function replayPop() { const now = time; for (const t of shown) if (t.z >= MAX_Z) popTimes(t, now + 0.1, true); }
  return {
    renderer, scene, camera, controls, post, state, sun, eras: epochEras || [era], shots, frame, tiles, heightAt, flyTo, credits: () => { const L = state.hist && hist.layers.find(l => l.id === state.hist); return L?.credit ? [...credits, L.credit] : credits; }, replayPop,
    epochs, get epochGroups() { return ep?.groups; },
    ...(epochs ? { grow, THREE: T, transitions: ['grow', 'cut'], scrub(a, b, k) { if (epochs.eras[a]?.goto || epochs.eras[b]?.goto) return; scrubbing = true; scrubber.scrub(a, b, k); }, endScrub(t) { if (gotoEra(t)) return; scrubbing = false; scrubber.endScrub(t); eraTarget = t; mood(t); glideTo(t, 0.8); } } : {}),
    focusLatLng() { const [lng, lat] = frame.toLngLat(controls.target.x, controls.target.z); return { lat, lng, name: place.name || '', hour: state.hour, size: clamp(camera.position.distanceTo(controls.target) * 0.6, 100, 1000) }; },
    get shown() { return shown; },
    stats: () => ({ ...nearStats(), tiles: shown.size, loading: [...tiles.values()].filter(t => t.state === 'loading' || t.state === 'queued').length, errors: [...tiles.values()].filter(t => t.state === 'error').map(t => t.key + ':' + t.err), vecErrors: [...shown].filter(t => t.vecError).length }),
    walkHint: 'W A S D／方向鍵移動・拖曳轉向・Shift 快走｜手機：左半邊拖曳前進、右半邊轉向',
    weathers: { clear: '晴天', cloudy: '多雲', rain: '雨天', fog: '霧' },
    setEra, setShot, setFocal, snapshot, shareURL,
    setHour(h) { state.hour = h; climate(); }, setDate(d) { if (/^\d{4}-\d{2}-\d{2}$/.test(d)) { state.date = d; climate(); } }, setCloudSea(h) { state.cs = clamp(+h || 0, 0, 3500); }, get cloudSea() { return state.cs; }, setWeather(w) { state.weather = w; climate(); },
    // 島嶼全景整合：古地圖、現代建物開關、視角換算（給 2D 地圖切換用）
    historyLayers: hist.layers,
    setHistory(id, op) { state.hist = hist.layers.some(l => l.id === id) ? id : null; if (op != null) state.histOp = op; hist.set(state.hist, state.histOp); dirty = true; },
    setHistoryOpacity(op) { state.histOp = op; hist.setOpacity(op); },
    setModern(on) { state.modern = on; for (const t of tiles.values()) t.group?.traverse(o => { if (o.name === 'buildings' || o.name === 'roads') o.visible = on; }); },
    view() { const [lng, lat] = frame.toLngLat(controls.target.x, controls.target.z), d = camera.position.distanceTo(controls.target); return { lat, lng, d, hd: heading() }; },
    toggleWalk() { if (flight.pilot) exitFlight(); state.walk ? exitWalk() : enterWalk(); return state.walk; },
    // 空拍模式：enter('plane'|'drone')、exit()、input（每幀由儀表填）、pilot、view、像素風
    flight: {
      native: true, enter: enterFlight, exit: () => exitFlight(), get on() { return !!flight.pilot; }, get pilot() { return flight.pilot; }, get input() { return flight.input; },
      get view() { return flight.view; }, setView(v) { if (flight.pilot && VIEWS[flight.pilot.kind].some(([k]) => k === v)) flight.view = v; },
      get pixel() { return flight.pixel; }, setPixel, toLngLat: (x, z) => frame.toLngLat(x, z), toWorld: (lng, lat) => frame.toWorld(lng, lat),
    },
    // 鏡頭：飛行、目前鏡位（經緯度）、自動環繞
    flyView, stopFly: () => flyer.stop(), setOrbit, setSpin: setOrbit, get spin() { return !!state.orbit; },
    cameraView() { const v = curView(), [lng, lat] = frame.toLngLat(v.x, v.z); return { ll: [lat, lng], d: v.d, pt: v.pt, hd: v.hd }; },
    zoom(f) { if (state.walk) { setFocal(clamp(state.mm / f, 14, 135)); return; } camera.position.sub(controls.target).multiplyScalar(f).add(controls.target); controls.update(); dirty = true; },
    params: [
      { id: 'doy', label: '日期', min: 1, max: 365, step: 1, format: v => fmtMD(dateOfDoy(v, +state.date.slice(0, 4))), get: () => doyOf(state.date), set: v => { state.date = dateOfDoy(v, +state.date.slice(0, 4)); climate(); } },
      { id: 'cs', label: '雲海高度', min: 0, max: 3000, step: 50, format: v => v > 0 ? `${v} m` : '關', get: () => state.cs, set: v => { state.cs = v; } },
      { id: 'ex', label: '地形起伏', min: 1, max: 3, step: 0.25, unit: '×', get: () => state.exaggeration, set: v => { state.exaggeration = v; later(() => reloadAll()); } },
      { id: 'hs', label: '推估樓高', min: 0.5, max: 2, step: 0.05, unit: '×', get: () => state.heightScale, set: v => { state.heightScale = v; later(() => reloadAll(true)); } },
      { id: 'rs', label: '路寬', min: 0.6, max: 1.6, step: 0.05, unit: '×', get: () => state.roadScale, set: v => { state.roadScale = v; later(() => reloadAll(true)); } },
      { id: 'det', label: '遠近細緻度', min: 0.5, max: 2, step: 0.25, unit: '×', get: () => state.detail, set: v => { state.detail = v; dirty = true; } },
    ],
    toggles: [
      toggle('clay', '白模檢視', '建物與地面改成單一白色，方便看量體與光影', 'clay', v => { fm.userData.uniforms.uClay.value = v ? 1 : 0; for (const m of terrainMats) { m.map = v ? null : m.userData.tex; m.color.set(v ? 0xd9d6cf : 0xffffff); m.needsUpdate = true; } reloadAll(true); }),
      toggle('trees', '樹木', '林地、公園與校園的樹', 'trees', v => { for (const t of tiles.values()) t.group?.traverse(o => { if (o.name === 'trees') o.visible = v; }); if (v) reloadAll(true); }),
      toggle('labels', '地名', '城鎮、山峰與車站名稱', 'labels', () => { dirty = true; }),
      toggle('pop', '紙雕彈起', '圖磚載入時建物與樹像立體書一樣從地面彈起', 'pop', v => { if (!v) for (const t of tiles.values()) popTimes(t, 0, false); }),
    ],
    actions: [
      { label: '重擲推估高度', title: '沒有 OSM 高度的建物換一組推估樓層', run: () => { state.seed = (state.seed % 9999) + 1; reloadAll(true); status(`種子 #${state.seed}：重擲近景建物的推估高度`); } },
      { label: '重播彈起', title: '近景建物與樹從焦點往外依序彈起（拍片開場用）', run: () => { replayPop(); status('紙雕彈起：從焦點往外依序彈起'); } },
      { label: '匯出 GLB', title: '下載目前近景（地形、建物、道路）的 3D 模型，可帶進 Blender 搭景', run: exportGLB },
    ],
  };
}
