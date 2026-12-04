// 今昔對照與 3D 場景的網址對應（compare.html、場景面板、拍攝工具共用）。
// 資料：public/data/compare.json。年代的 `scene` 是 3D 場景時間軸上的年代 id；鏡位的 `shot` 是 3D 場景鏡位清單的序號（從 0 起）。

// 這個年代、這個鏡位在 3D 場景的網址
export function threeURL(scene, era, angle) {
  const q = new URLSearchParams({ place: scene.place, ...(era.q || { [scene.eraParam || 'year']: era.scene }) });
  if (angle && Number.isInteger(angle.shot)) q.set('shot', String(angle.shot + (scene.shotBase || 0)));
  return './?' + q;
}

// 寫實圖（AI 生成，已對齊 3D 同鏡位，tools/compare/align_real.py）：這個景點有沒有、這一格有沒有
export const hasReal = scene => scene.eras.some(e => e.real && Object.keys(e.real).length);
export const realPath = (era, angle) => era.real?.[angle.id] || null;

// 這一格的影像：look='real' 且有寫實圖就用寫實圖；否則資料檔指定（館藏照片、情境圖），再否則用拍攝工具的 3D 畫面
export function imagePath(scene, era, angle, look) {
  if (look === 'real' && realPath(era, angle)) return realPath(era, angle);
  if (era.img?.[angle.id]) return era.img[angle.id];
  if (angle.fallback && era.img?.[angle.fallback]) return era.img[angle.fallback];   // 例：只有第三代有站場全景，其他代用鳥瞰
  if (angle.render === false) return null;
  return `compare/${scene.id}/${era.id}-${angle.id}.jpg`;
}

// 對照頁網址
export function compareURL(scene, { left, right, angle, mode, look } = {}) {
  const q = new URLSearchParams({ scene: scene.id });
  if (left) q.set('left', left); if (right) q.set('right', right);
  if (angle) q.set('angle', angle); if (mode) q.set('mode', mode); if (look) q.set('look', look);
  return './compare.html?' + q;
}

// 3D 場景 → 對照頁：依目前地點、年代與鏡位，找出對照場景、右圖年代與鏡位
export function fromThree(scenes, place, eraId, shot) {
  const scene = scenes.find(s => s.place === place); if (!scene) return null;
  // 對照沒有這個年代（例：臺北 1905）就找年份最接近的
  const yr = id => /^\d{3,4}/.test(id) ? parseInt(id, 10) : id === 'past' ? 0 : 9999;
  let right = scene.eras.find(e => e.scene === eraId);
  if (!right) right = scene.eras.reduce((b, e) => Math.abs(yr(e.scene) - yr(eraId)) < Math.abs(yr(b.scene) - yr(eraId)) ? e : b);
  let left = scene.eras.find(e => e.id === scene.left) || scene.eras[0];
  if (left === right) left = scene.eras.find(e => e !== right) || left;
  // 優先找有 3D 畫面的鏡位對上目前鏡位
  const angle = scene.angles.find(a => a.render !== false && a.shot === shot) || scene.angles.find(a => a.render !== false) || scene.angles[0];
  return compareURL(scene, { left: left.id, right: right.id, angle: angle.id });
}
