// 古地圖貼地形：把中研院「臺灣百年歷史地圖」圖磚（CC BY-NC）拼成每張地形圖磚的第二層貼圖，
// 在地形材質裡依透明度疊在現代地表上。圖磚是同一套 Web Mercator XYZ，所以與地形圖磚一一對位。
// 2026-11-29 在使用者瀏覽器從 github.io 實測：中研院圖磚允許跨網域讀取，可當 WebGL 貼圖。
import * as T from 'three';
import { HISTORY_LAYERS, historyLayersFor } from '../atlas/layers.js';
import { dataLenses } from './data-lens.js';
import { landcoverLenses } from './landcover.js';

export { HISTORY_LAYERS };
const BLANK = (() => { const t = new T.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; })();

/** 一張地形圖磚 z/x/y 要抓哪些中研院圖磚：回傳 [{ z, x, y, dx, dy, size, sx, sy, sw }]（畫到 size² 畫布上的位置；sx,sy,sw 為來源裁切） */
export function histPlan(z, x, y, maxNative, size) {
  const extra = z >= 13 ? 2 : 1, hz = Math.min(maxNative, z + extra);
  if (hz >= z) {
    const n = 2 ** (hz - z), cell = size / n, out = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out.push({ z: hz, x: x * n + i, y: y * n + j, dx: i * cell, dy: j * cell, size: cell, sx: 0, sy: 0, sw: 256 });
    return out;
  }
  // 地形圖磚比古地圖最細層級還細：取祖先圖磚的一角放大
  const n = 2 ** (z - hz), ax = Math.floor(x / n), ay = Math.floor(y / n), sw = 256 / n;
  return [{ z: hz, x: ax, y: ay, dx: 0, dy: 0, size, sx: (x - ax * n) * sw, sy: (y - ay * n) * sw, sw }];
}

export function createHistory({ onChange, base } = {}) {
  const uOp = { value: 0 };
  // 古地圖＋資料上色（data-lens.js，kind: 'lens'，自己在 canvas 上畫，不抓圖磚）共用同一個貼圖槽
  // 中研院古地圖只在學習區（?learn=1）；資料上色（開放資料）到處都有
  const LAYERS = [...historyLayersFor(), ...dataLenses(base), ...landcoverLenses(base)];
  let layer = null, busy = 0; const MAX = 4;
  const imgCache = new Map(); // url → Promise<ImageBitmap|null>
  const img = url => {
    if (!imgCache.has(url)) {
      imgCache.set(url, fetch(url).then(r => r.ok ? r.blob() : null).then(b => b && b.size > 1200 ? createImageBitmap(b) : null).catch(() => null));
      if (imgCache.size > 600) imgCache.delete(imgCache.keys().next().value);
    }
    return imgCache.get(url);
  };
  async function load(t) {
    const L = layer, size = t.z >= 14 ? 1024 : t.z >= 11 ? 512 : 256;
    if (L.draw) {
      const c = document.createElement('canvas'); c.width = c.height = size;
      const any = await L.draw(c.getContext('2d'), t.z, t.x, t.y, size);
      if (layer !== L || !t.tm) return;
      const U = t.tm.userData.histU; if (!U) return;
      U.tHist.value?.dispose?.();
      if (!any) { U.tHist.value = BLANK; onChange?.(); return; }   // 也要通知：沒有內容的圖磚載完後，下一批才會排進來
      const tex = new T.CanvasTexture(c); tex.flipY = false; tex.colorSpace = T.SRGBColorSpace; tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping;
      U.tHist.value = tex; onChange?.(); return;
    }
    const plan = histPlan(t.z, t.x, t.y, L.maxNativeZoom || 16, size);
    const bmps = await Promise.all(plan.map(p => img(L.url.replace('{z}', p.z).replace('{x}', p.x).replace('{y}', p.y))));
    if (layer !== L || !t.tm) return;
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    let any = false;
    plan.forEach((p, i) => { const b = bmps[i]; if (!b) return; any = true; g.drawImage(b, p.sx, p.sy, p.sw, p.sw, p.dx, p.dy, p.size, p.size); });
    const U = t.tm.userData.histU; if (!U) return;
    U.tHist.value?.dispose?.();
    if (!any) { U.tHist.value = BLANK; onChange?.(); return; }   // 也要通知：沒有內容的圖磚載完後，下一批才會排進來
    // 地形網格的 uv 是 v=0 在北邊（tile-worker.js），和底圖 ImageBitmap 一樣不翻轉；CanvasTexture 預設 flipY 會上下顛倒
    const tex = new T.CanvasTexture(c); tex.flipY = false; tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 16; tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping;
    U.tHist.value = tex; onChange?.();
  }
  return {
    uOp, layers: LAYERS,
    get id() { return layer?.id || null; },
    /** 地形材質加上古地圖層 */
    patch(m) {
      const U = { tHist: { value: BLANK }, uHistOp: uOp }; m.userData.histU = U;
      const prev = m.onBeforeCompile;
      m.onBeforeCompile = (sh, r) => {
        prev?.call(m, sh, r); Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vHistUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHistUv = uv;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vHistUv; uniform sampler2D tHist; uniform float uHistOp;')
          .replace('#include <map_fragment>', '#include <map_fragment>\nif (uHistOp > 0.0) { vec4 hc = texture2D(tHist, vHistUv); diffuseColor.rgb = mix(diffuseColor.rgb, hc.rgb, hc.a * uHistOp); }');
      };
      const key0 = m.customProgramCacheKey?.bind(m);
      m.customProgramCacheKey = () => (key0 ? key0() : '') + '|hist';
    },
    /** 換圖層（null 關閉）；opacity 0–1 */
    set(id, opacity) {
      const L = LAYERS.find(l => l.id === id) || null;
      if (opacity != null) uOp.value = L ? opacity : 0;
      if (L === layer) { if (!L) uOp.value = 0; return; }
      layer = L; if (!L) uOp.value = 0;
    },
    setOpacity(o) { if (layer) uOp.value = o; },
    /** 每次選完圖磚呼叫：替還沒有本圖層貼圖的可見圖磚排隊載入 */
    update(visible) {
      if (!layer) return;
      const list = [...visible].filter(t => t.tm && t.histId !== layer.id).sort((a, b) => b.z - a.z);
      for (const t of list) {
        if (busy >= MAX) break;
        t.histId = layer.id; busy++;
        load(t).finally(() => { busy--; });
      }
    },
    pending(visible) { return layer ? [...visible].filter(t => t.tm && t.histId !== layer.id).length : 0; },
  };
}
