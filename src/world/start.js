// 島嶼全景的起始鏡位（純函式，tests/world-start.test.mjs 測）。
//   ?place=tw              → 全島鳥瞰（island）
//   ?place=tw&id=X         → 先全島、再飛進 X（intro）；偏好減少動態時直接落在 X
//   帶 ll 或 d、或時代層   → 照網址，不飛入
export const ISLAND_VIEW = { lat: 23.65, lng: 120.95, view: { d: 520000, pt: 62, hd: 0 } };
/** 島嶼全景預設時刻：下午三點半，全年都在日落前（冬至臺灣日落約 17:05，17 點已近全黑） */
export const DEFAULT_HOUR = 15.5;

export function worldStart(q, { epochs = false, reducedMotion = false } = {}) {
  if (epochs) return { island: false, intro: false };
  const pinned = q.has('ll') || q.has('d');
  if (!q.get('id') && !pinned) return { island: true, intro: false };
  return { island: false, intro: !!q.get('id') && !pinned && !reducedMotion };
}
