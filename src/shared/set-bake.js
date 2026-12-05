// 把目前 3D 場景（某地點、某年代、含節日換裝）烘成一份 GLB，交給片場當「場景底景」。
//   ‧ 片場用隱藏的同源 iframe 開場景頁，等場景 API 就緒後呼叫 window.twBakeSet()（scene-panel.js 掛上）。
//   ‧ 根節點：api.exportRoot()（臺南、安平、全臺街景）；首頁舊引擎（app.js，舊版 three）用目前的世界 currentWorld。
//   ‧ 舊版 three 的物件沒有 pivot 欄位，npm 版 GLTFExporter 會誤判，先補 null（只在匯出期間）。
//   ‧ 節日換裝的燈籠串、燈籠架、滿月一起帶走；煙火、鴿群這類會動的小互動不帶。
//   ‧ userData 不帶（舊引擎在這裡掛整張地圖資料）；光源不帶（片場有自己的太陽與路燈）；只看得見的物件。
import { creditsOf } from './credits.js';
import { swapTreesForExport } from './impostor-trees.js';

export const BAKE_VERSION = 1;

const CANVAS_SLOTS = ['normalMap', 'metalnessMap', 'roughnessMap'];
const drawable = im => typeof im?.getContext === 'function' || im?.tagName === 'IMG' || im?.tagName === 'CANVAS' ||
  (typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap) || (typeof OffscreenCanvas !== 'undefined' && im instanceof OffscreenCanvas);

/** 會被 GLTFExporter 拿去 drawImage 的貼圖：資料型 image 暫時換成畫布（RGBA 8 位元）或先拿掉；回傳還原函式 */
export function dataMapsToCanvas(roots, doc = globalThis.document) {
  const undo = [], made = new Map();
  for (const r of roots) r.traverse(o => {
    if (!o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) for (const k of CANVAS_SLOTS) {
      const t = m?.[k], im = t?.image;
      if (!t || !im || drawable(im)) continue;
      if (!made.has(t)) made.set(t, toCanvas(im, doc));
      const cv = made.get(t);
      if (cv) { if (t.image !== cv) { const old = t.image; t.image = cv; undo.push(() => { t.image = old; }); } }
      else { m[k] = null; undo.push(() => { m[k] = t; }); }
    }
  });
  return () => { for (const f of undo.reverse()) f(); };
}

function toCanvas(im, doc) {
  const { data, width: w, height: h } = im || {};
  if (!doc || !(w > 0) || !(h > 0) || !data || data.length < w * h * 3) return null;
  const n = data.length / (w * h);
  if (!(data instanceof Uint8Array || data instanceof Uint8ClampedArray || Object.prototype.toString.call(data).match(/Uint8(Clamped)?Array/)) || (n !== 3 && n !== 4)) return null;
  const px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0, j = 0; i < w * h; i++, j += n) { px[i * 4] = data[j]; px[i * 4 + 1] = data[j + 1]; px[i * 4 + 2] = data[j + 2]; px[i * 4 + 3] = n === 4 ? data[j + 3] : 255; }
  const cv = doc.createElement('canvas'); cv.width = w; cv.height = h;
  cv.getContext('2d').putImageData(new ImageData(px, w, h), 0, 0);
  return cv;
}

/** 目前場景要烘的根節點（可能多個） */
export function bakeRoots(api) {
  const roots = [];
  const main = api.exportRoot?.() || window.streetAtlas?.currentWorld || null;
  if (main) roots.push(main);
  const fest = api.scene?.getObjectByName?.('festival-theme');
  if (fest && fest.visible !== false) roots.push(fest);
  return roots;
}

// 等貼圖都載完（街屋立面、地面材質是非同步載入的），最多等 timeout 毫秒
export async function texturesReady(roots, timeout = 9000) {
  const t0 = performance.now();
  for (;;) {
    let pending = 0;
    for (const r of roots) r.traverse(o => {
      if (!o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) for (const k of ['map', 'emissiveMap', 'normalMap']) {
        const img = m?.[k]?.image; if (img && 'complete' in img && !img.complete) pending++;
      }
    });
    if (!pending || performance.now() - t0 > timeout) return pending;
    await new Promise(r => setTimeout(r, 150));
  }
}

/** 烘焙：回傳 { glb: ArrayBuffer, meta }。opts.maxTex：貼圖最大邊長 */
export async function bakeSet(api, { maxTex = 1024 } = {}) {
  api.grow?.finish?.(); window.eraGrow?.finish?.();
  const roots = bakeRoots(api);
  if (!roots.length) throw new Error('這個場景沒有可帶走的模型');
  await texturesReady(roots);
  // 先換上看板樹的代理模型再補 pivot：代理是匯出前才加進場景的，晚一步補會漏掉，匯出時讀 undefined.x 失敗
  //（2026-12-06 片場大稻埕底景「Cannot read properties of undefined (reading 'x')」）
  const restoreTrees = swapTreesForExport(roots);
  const patched = [], hidden = [];
  for (const r of roots) r.traverse(o => {
    if (o.pivot === undefined) { o.pivot = null; patched.push(o); }
    // 光源、精靈圖（文字標籤）、會動的煙火點雲不帶
    if (o.visible && (o.isLight || o.isSprite || o.isPoints || o.userData?.noBake)) { o.visible = false; hidden.push(o); }
  });
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  // 舊引擎的場景在匯出期間還會陸續加物件（等上面 import 時就可能插進來），逐一補會漏：
  // 直接在舊版 Object3D 的原型上補 pivot = null，匯出完再拿掉
  const protos = [];
  for (const r of roots) r.traverse(o => {
    let pr = Object.getPrototypeOf(o);
    while (pr && !Object.prototype.hasOwnProperty.call(pr, 'traverse')) pr = Object.getPrototypeOf(pr);
    if (pr && !('pivot' in pr) && !protos.includes(pr)) { pr.pivot = null; protos.push(pr); }
  });
  // 舊引擎有些法線貼圖是 DataTexture（image 是 {data,width,height}），GLTFExporter 重做法線貼圖時直接 drawImage 會失敗
  //（2026-12-05 大稻埕 1884／1923／1930 年代「Failed to execute 'drawImage'…」）：匯出期間暫時換成畫布，做不了就先拿掉
  const swapped = dataMapsToCanvas(roots);
  let glb;
  try {
    const ex = new GLTFExporter();
    // userData 會寫進 GLB 的 extras：舊引擎把整張街區地圖掛在這裡（臺中驛多 60 MB），片場用不到，整個略過
    ex.register(writer => { writer.serializeUserData = () => { }; return {}; });
    glb = await ex.parseAsync(roots.length === 1 ? roots[0] : roots, { binary: true, onlyVisible: true, maxTextureSize: maxTex });
  } finally {
    restoreTrees();
    swapped();
    for (const o of patched) delete o.pivot;
    for (const pr of protos) delete pr.pivot;
    for (const o of hidden) o.visible = true;
  }
  return { glb, meta: bakeMeta(api) };
}

/** 場景的地點、年代、時刻天氣、目前鏡位與出處 */
export function bakeMeta(api) {
  const s = api.state || {}, era = api.eras?.[s.era] || null, cam = api.camera;
  let pos = null, target = null, fov = null;
  if (cam) {
    pos = cam.position.toArray();
    const t = api.controls?.target;
    if (t) target = t.toArray();
    else { const d = cam.getWorldDirection(new cam.position.constructor()); target = cam.position.clone().addScaledVector(d, 40).toArray(); }
    fov = cam.fov;
  }
  return {
    version: BAKE_VERSION,
    era: era ? { index: s.era, id: era.id, year: era.year, name: era.name } : null,
    hour: Number.isFinite(+s.hour) ? +s.hour : null, weather: s.weather || null,
    theme: window.twThemes?.current || null,
    cam: pos ? { pos, target, fov } : null,
    credits: creditsOf(api),
  };
}
