// 全臺文化資產圖層（立體）：約三千處畫成一組 three.js 點（依類別上色、白邊圓點、固定螢幕大小），
// 篩選即時更新；點擊附近的點開資料卡，重疊時列出清單讓使用者挑（同文化財總覽 WebGIS 的展開做法）。
// 高度跟著已載入的地形圖磚定期重算，點會貼在地面上。
import * as T from 'three';
import { HERITAGE_CATS, catById, toObj, filterHeritage } from '../shared/heritage.js';

export async function loadHeritage(base = document.baseURI, src = 'data/heritage/tw-heritage.json') {
  const doc = await fetch(new URL(src, base)).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  return { ...doc, items: doc.items.map(toObj) };
}

/** 也給寺廟圖層用：opts.colorOf（每點顏色）、opts.filter（篩選函式）、opts.name、opts.size（點大小） */
export function createHeritageLayer(api, doc, { colorOf = h => catById[h.cat]?.color || '#888', filter: filterFn = filterHeritage, name = 'heritage', size = 9 } = {}) {
  const { scene, camera, frame } = api;
  const all = doc.items, n = all.length;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), vis = new Float32Array(n), sel = new Float32Array(n);
  const world = all.map(h => frame.toWorld(h.lng, h.lat));
  const c = new T.Color();
  all.forEach((h, i) => { const [x, z] = world[i]; pos.set([x, 0, z], i * 3); c.set(colorOf(h)); col.set([c.r, c.g, c.b], i * 3); vis[i] = 1; });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
  geo.setAttribute('aVis', new T.BufferAttribute(vis, 1)); geo.setAttribute('aSel', new T.BufferAttribute(sel, 1));
  const uSize = { value: size * Math.min(2, devicePixelRatio || 1) }, uOp = { value: 1 };
  const mat = new T.ShaderMaterial({
    uniforms: { uSize, uOp }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 color; attribute float aVis; attribute float aSel; uniform float uSize; varying vec3 vC; varying float vS;
      void main(){ vC = color; vS = aSel; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv;
        float far = clamp(-mv.z / 300000., 0., 1.); gl_PointSize = aVis * uSize * (1. + aSel * .7) * (1. - far * .35); if (aVis < .5) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: `uniform float uOp; varying vec3 vC; varying float vS;
      void main(){ vec2 p = gl_PointCoord * 2. - 1.; float r = length(p); if (r > 1.) discard;
        vec3 ring = mix(vec3(1.), vec3(1., .82, .35), vS); vec3 col = r > .68 ? ring : vC;
        gl_FragColor = vec4(col, uOp * (1. - smoothstep(.92, 1., r))); }`,
  });
  const pts = new T.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 25; pts.name = name; scene.add(pts);

  // 貼地：每秒重算鏡頭附近（及全臺俯瞰時全部）的高度；地形還沒載到的先放在 0
  let lastLift = 0;
  function lift(force) {
    const now = performance.now(); if (!force && now - lastLift < 1000) return; lastLift = now;
    const cp = camera.position, rng = Math.max(20000, cp.y * 4);
    for (let i = 0; i < n; i++) { const [x, z] = world[i]; if (!force && Math.abs(x - cp.x) > rng && Math.abs(z - cp.z) > rng) continue; pos[i * 3 + 1] = api.heightAt(x, z) + 6; }
    geo.attributes.position.needsUpdate = true;
  }

  // 篩選
  let current = all, filter = {};
  function setFilter(f) {
    filter = f; current = filterFn(all, f); const keep = new Set(current);
    all.forEach((h, i) => { vis[i] = keep.has(h) ? 1 : 0; });
    geo.attributes.aVis.needsUpdate = true; return current;
  }
  function select(h) { sel.fill(0); if (h) sel[all.indexOf(h)] = 1; geo.attributes.aSel.needsUpdate = true; }

  // 點選：投影到螢幕找游標附近的點；14px 內有好幾處就回傳清單
  const V = new T.Vector3();
  function pick(clientX, clientY, canvas, radius = 14) {
    if (!pts.visible) return [];
    const r = canvas.getBoundingClientRect(), mx = clientX - r.left, my = clientY - r.top, out = [];
    for (let i = 0; i < n; i++) {
      if (!vis[i]) continue;
      V.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).project(camera); if (V.z > 1) continue;
      const sx = (V.x * 0.5 + 0.5) * r.width, sy = (-V.y * 0.5 + 0.5) * r.height, d = Math.hypot(sx - mx, sy - my);
      if (d <= radius) out.push({ h: all[i], d });
    }
    return out.sort((a, b) => a.d - b.d).map(o => o.h);
  }
  // 拖曳不算點擊
  let down = null;
  const canvas = api.renderer.domElement;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5 || performance.now() - down.t > 600) return;
    if (e.__mapPicked) return;   // 同一次點擊只給一個圖層（寺廟、文化資產疊在一起時先註冊的優先）
    const hits = pick(e.clientX, e.clientY, canvas); if (hits.length) { e.__mapPicked = true; layer.onPick?.(hits, e); }
  });
  // 游標移到點上變手指
  canvas.addEventListener('pointermove', e => { if (e.buttons || !pts.visible) return; canvas.style.cursor = pick(e.clientX, e.clientY, canvas, 9).length ? 'pointer' : ''; });

  (function loop() { if (pts.visible) lift(false); requestAnimationFrame(loop); })();
  setTimeout(() => lift(true), 1500);

  const layer = {
    items: all, cats: HERITAGE_CATS, doc,
    get visible() { return pts.visible; },
    setVisible(v) { pts.visible = !!v; if (v) lift(true); },
    setOpacity(o) { uOp.value = o; },
    setFilter, select, pick, get current() { return current; }, get filter() { return filter; },
    onPick: null,
  };
  return layer;
}
