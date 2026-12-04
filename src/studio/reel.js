// 片場「主版＋副版」輸出（純資料與計算，可在 Node 測試）。
//   ‧ 主版：場景檔裡的畫幅（今昔影片以 16:9 為主：網站、FB 貼文、YouTube）
//   ‧ 副版：同一份剪輯另出 9:16 直式（IG、限動、Reels、Shorts）或 1:1 方形，自動重新構圖，不必重剪
//   ‧ 片頭標題卡、片尾卡、浮水印：doc.brand（全片共用，主版副版一起套）
import { SENSOR_W, aspectOf } from './shot.js';

/** 副版：[名稱, 畫幅] */
export const VARIANTS = { main: ['主版（場景畫幅）', null], vertical: ['直式副版 9:16（IG／限動／Reels／Shorts）', '9:16'], square: ['方形副版 1:1（貼文）', '1:1'] };
/** 重新構圖鬆緊：0＝焦距不變（看到較多天空地面），1＝主版畫面正中間裁一塊（最緊）；預設取中間 */
export const REFRAME = { wide: ['寬：焦距不變，上下看得多', 0], balance: ['平衡（建議）', 0.5], tight: ['緊：等同裁主版中間', 1] };
/**
 * 平台安全區（1080×1920 直式的比例，約略值）：上／下／左／右被帳號名、說明文字、按鈕蓋住的範圍。
 * 各平台介面常改，這裡取各家創作者指南常見的建議值，留一點餘裕。
 */
export const SAFE_ZONES = {
  ig: ['Instagram Reels／限動', { top: 0.13, bottom: 0.24, left: 0.06, right: 0.14 }],
  fb: ['Facebook Reels', { top: 0.14, bottom: 0.25, left: 0.06, right: 0.14 }],
  yt: ['YouTube Shorts', { top: 0.12, bottom: 0.22, left: 0.06, right: 0.16 }],
  tt: ['TikTok', { top: 0.09, bottom: 0.26, left: 0.06, right: 0.15 }],
};
export const SITE_URL = 'twtimes.pages.dev';
export const BRAND_DEFAULT = { title: '', sub: '', titleSec: 2.5, end: '', endSub: '今昔時空 ' + SITE_URL, endSec: 2.5, mark: true, safe: 'ig', reframe: 'balance', coverT: null, pixel: 0 };

const num = (v, d, a, b) => { const n = Number(v); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
const str = (v, m) => typeof v === 'string' ? v.slice(0, m) : '';
/** 檢查 doc.brand */
export function normalizeBrand(b) {
  b = b && typeof b === 'object' ? b : {};
  return { title: str(b.title, 40), sub: str(b.sub, 60), titleSec: num(b.titleSec, 2.5, 1, 8), end: str(b.end, 40), endSub: typeof b.endSub === 'string' ? b.endSub.slice(0, 60) : BRAND_DEFAULT.endSub, endSec: num(b.endSec, 2.5, 1, 8),
    mark: b.mark !== false, safe: SAFE_ZONES[b.safe] ? b.safe : 'ig', reframe: REFRAME[b.reframe] ? b.reframe : 'balance', coverT: b.coverT == null || b.coverT === '' ? null : num(b.coverT, null, 0, 3600), pixel: [0, 4, 6, 9].includes(+b.pixel) ? +b.pixel : 0 };
}

/** 主版畫幅 → 副版畫幅時焦距要乘多少（鬆緊 k：0 焦距不變，1 正好裁主版中間） */
export function reframeFactor(fromAspect, toAspect, k = 0.5) {
  const A1 = aspectOf(fromAspect), A2 = aspectOf(toAspect);
  if (A1 === A2) return 1;
  // 片場的感光片長邊固定 36 mm：焦距 f 時長邊半角正切 18/f
  const half = (f, A) => A >= 1 ? [SENSOR_W / 2 / f, SENSOR_W / 2 / f / A] : [SENSOR_W / 2 / f * A, SENSOR_W / 2 / f];
  const [tx, ty] = half(1, A1);
  // 副版畫面完全落在主版裡面、又盡量大：寬受 tx 限制、高受 ty 限制
  const tx2 = Math.min(tx, ty * A2), long2 = A2 >= 1 ? tx2 : tx2 / A2;
  const tight = (SENSOR_W / 2) / long2; // 焦距 1 時的倍數
  return Math.pow(tight, Math.min(1, Math.max(0, k)));
}
/** 一鏡改成副版畫幅：每格焦距乘上倍數（主體＝看的目標點不動），回傳新物件 */
export function reframeShot(shot, toAspect, k = 0.5) {
  const f = reframeFactor(shot.aspect, toAspect, k), fx = v => Math.round(Math.min(600, Math.max(8, (+v || 35) * f)) * 10) / 10;
  return { ...shot, aspect: toAspect, focal: fx(shot.focal), keys: (shot.keys || []).map(key => ({ ...key, focal: fx(key.focal) })), cam: shot.cam ? { ...shot.cam, focal: fx(shot.cam.focal) } : shot.cam };
}
/** 整部片的副版鏡頭（不動原檔）；variant 是 VARIANTS 的鍵 */
export function variantShots(doc, variant, k) {
  const to = VARIANTS[variant]?.[1];
  if (!to) return doc.shots;
  return doc.shots.map(s => reframeShot(s, to, k ?? REFRAME[normalizeBrand(doc.brand).reframe][1]));
}

const ease = p => p * p * (3 - 2 * p);
/**
 * 全片時間 t 的片頭片尾狀態：{ title: 0–1, end: 0–1 }（不透明度）。
 * 片頭：開頭 titleSec 秒，最後 0.6 秒淡出；片尾：最後 endSec 秒，前 0.8 秒淡入。沒字就 0。
 */
export function cardsAt(brand, t, total) {
  const b = normalizeBrand(brand), out = { title: 0, end: 0 };
  if (b.title && t < b.titleSec) out.title = ease(Math.min(1, (b.titleSec - t) / 0.6));
  const endLen = Math.min(b.endSec, total * 0.5);
  if ((b.end || b.endSub) && total > 0 && t > total - endLen) out.end = ease(Math.min(1, (t - (total - endLen)) / Math.min(0.8, endLen)));
  return out;
}
/** 浮水印、字幕等要避開的邊界（比例）。橫式只留一般邊界 */
export function safeInsets(W, H, brand) {
  if (W >= H) return { top: 0.05, bottom: 0.06, left: 0.04, right: 0.04 };
  return SAFE_ZONES[normalizeBrand(brand).safe][1];
}
