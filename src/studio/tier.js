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
