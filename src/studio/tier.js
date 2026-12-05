// 片場輸出分級（純資料，可在 Node 測試）。片場所有功能免費；只差在輸出的「方便性」。
//   免費：長邊最多 1280 px（720p）、浮水印一定要有、一支最長 60 秒
//   支持者（src/shared/supporter.js 通行證）：最高 3840 px（4K）、浮水印可關、一支最長 600 秒
export const TIERS = {
  free: { name: '免費', maxRes: '720', maxSec: 60, markLocked: true },
  supporter: { name: '支持者', maxRes: '2160', maxSec: 600, markLocked: false },
};
const T = (t) => TIERS[t] || TIERS.free;
/** 這個解析度（RES 的鍵：'540'、'720'…）這個等級能不能用 */
export const resAllowed = (key, tier) => +key <= +T(tier).maxRes;
/** 選了不能用的解析度就降到這個等級的最高 */
export const clampRes = (key, tier) => resAllowed(key, tier) ? String(key) : T(tier).maxRes;
/** 輸出時浮水印要不要蓋（免費版一定蓋） */
export const markOn = (brand, tier) => T(tier).markLocked || brand?.mark !== false;
/** 這次能錄幾秒；cut＝有沒有被截短 */
export function filmLimit(total, tier) { const max = T(tier).maxSec; return { sec: Math.min(total, max), cut: total > max + 1e-6, max }; }

/**
 * 哪些下載免費可用（2026-12-05 使用者定：免費只留帶網址浮水印的短片，其餘下載都要支持者）。
 *   video：影片（720p、浮水印、60 秒）── 免費也能下載，等於幫網站宣傳
 *   photo、cover、glb、track、prompt、vocab、package：支持者限定
 *   自己的作品檔（存檔 .studio.json、字幕 .srt）不算下載素材，一律可用
 */
export const DOWNLOADS = {
  video: ['影片', 'free'], photo: ['照片', 'supporter'], cover: ['封面圖', 'supporter'], glb: ['3D 模型（GLB）', 'supporter'],
  track: ['鏡頭軌跡', 'supporter'], prompt: ['AI 提示詞', 'supporter'], vocab: ['運鏡詞表', 'supporter'], package: ['鏡頭包素材', 'supporter'],
};
export const canDownload = (kind, tier) => (DOWNLOADS[kind]?.[1] || 'supporter') === 'free' || tier === 'supporter';
