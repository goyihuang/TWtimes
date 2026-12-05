// 把目前 3D 場景（某地點、某年代、含節日換裝）烘成一份 GLB，交給片場當「場景底景」。
//   ‧ 片場用隱藏的同源 iframe 開場景頁，等場景 API 就緒後呼叫 window.twBakeSet()（scene-panel.js 掛上）。
//   ‧ 根節點：api.exportRoot()（臺南、安平、全臺街景）；首頁舊引擎（app.js，舊版 three）用目前的世界 currentWorld。
//   ‧ 舊版 three 的物件沒有 pivot 欄位，npm 版 GLTFExporter 會誤判，先補 null（只在匯出期間）。
//   ‧ 節日換裝的燈籠串、燈籠架、滿月一起帶走；煙火、鴿群這類會動的小互動不帶。
//   ‧ userData 不帶（舊引擎在這裡掛整張地圖資料）；光源不帶（片場有自己的太陽與路燈）；只看得見的物件。
import { creditsOf } from './credits.js';
import { swapTreesForExport } from './impostor-trees.js';

export const BAKE_VERSION = 1;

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
  const patched = [], hidden = [];
  for (const r of roots) r.traverse(o => {
    if (o.pivot === undefined) { o.pivot = null; patched.push(o); }
    // 光源、精靈圖（文字標籤）、會動的煙火點雲不帶
    if (o.visible && (o.isLight || o.isSprite || o.isPoints || o.userData?.noBake)) { o.visible = false; hidden.push(o); }
  });
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  let glb; const restoreTrees = swapTreesForExport(roots);
  try {
    const ex = new GLTFExporter();
    // userData 會寫進 GLB 的 extras：舊引擎把整張街區地圖掛在這裡（臺中驛多 60 MB），片場用不到，整個略過
    ex.register(writer => { writer.serializeUserData = () => { }; return {}; });
    glb = await ex.parseAsync(roots.length === 1 ? roots[0] : roots, { binary: true, onlyVisible: true, maxTextureSize: maxTex });
  } finally {
    restoreTrees();
    for (const o of patched) delete o.pivot;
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
