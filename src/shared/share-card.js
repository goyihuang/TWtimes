// 分享圖：1600×900，畫面底部一條說明（景點、年代、年代名、出處、網址），貼到社群一看就知道是哪裡、哪一年、資料從哪來。
// 借鏡 usaciv（karpathy.ai/usaciv，MIT）的「Share → 下載 1600×900 PNG 附說明條」構想，程式為本專案自寫。
// 手機支援 Web Share（含檔案）時直接叫出分享選單，其他情況下載 JPG。
import { creditLine } from './credits.js';
import { requireSupporter } from './supporter.js';

export const CARD_W = 1600, CARD_H = 900;
const SERIF = 'Georgia, "Noto Serif TC", "PMingLiU", "Songti TC", serif';
const SANS = '"Microsoft JhengHei", "PingFang TC", "Noto Sans TC", Arial, sans-serif';

/** 網址顯示用：去掉 https:// 與太長的查詢字串 */
export function shortURL(href, max = 46) {
  let s = String(href || '').replace(/^https?:\/\//, '');
  if (s.length > max) s = s.slice(0, max - 1) + '…';
  return s;
}

/** 把字串截到指定寬度（用 measureText） */
function fit(g, text, width) {
  if (g.measureText(text).width <= width) return text;
  let t = text;
  while (t.length > 1 && g.measureText(t + '…').width > width) t = t.slice(0, -1);
  return t + '…';
}

/**
 * src：場景畫面（canvas）。info：{ place, year, era, credits: string[], url, site }
 * 回傳新的 1600×900 canvas（照片依比例裁滿，下方 150 px 說明條疊在照片上）
 */
export function makeShareCard(src, { place = '', year = '', era = '', credits = [], url = '', site = '今昔街影' } = {}) {
  const c = document.createElement('canvas'); c.width = CARD_W; c.height = CARD_H;
  const g = c.getContext('2d');
  g.fillStyle = '#1d3129'; g.fillRect(0, 0, CARD_W, CARD_H);
  if (src?.width && src?.height) {
    const s = Math.max(CARD_W / src.width, CARD_H / src.height), w = src.width * s, h = src.height * s;
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, (CARD_W - w) / 2, (CARD_H - h) / 2, w, h);
  }
  // 說明條：漸層壓暗，文字放在上面
  const BAR = 158, y0 = CARD_H - BAR;
  const grad = g.createLinearGradient(0, y0 - 70, 0, CARD_H);
  grad.addColorStop(0, 'rgba(18,28,24,0)'); grad.addColorStop(0.35, 'rgba(18,28,24,.72)'); grad.addColorStop(1, 'rgba(18,28,24,.9)');
  g.fillStyle = grad; g.fillRect(0, y0 - 70, CARD_W, BAR + 70);
  g.fillStyle = '#d1ab68'; g.fillRect(56, y0 + 20, 4, 96);              // 暖金色細線
  g.textBaseline = 'alphabetic';
  // 左：年代（大）＋景點名、年代名
  const L = 82, right = CARD_W - 56, leftW = 1000;
  g.fillStyle = '#d1ab68'; g.font = `700 64px ${SERIF}`;
  const yr = String(year || ''); g.fillText(yr, L, y0 + 82);
  const yw = yr ? g.measureText(yr).width + 26 : 0;
  g.fillStyle = '#fffdf5'; g.font = `700 46px ${SERIF}`;
  g.fillText(fit(g, place, leftW - yw), L + yw, y0 + 78);
  g.fillStyle = 'rgba(255,253,245,.82)'; g.font = `400 26px ${SANS}`;
  g.fillText(fit(g, era, leftW), L, y0 + 120);
  // 右：站名、網址、出處
  g.textAlign = 'right';
  g.fillStyle = '#fffdf5'; g.font = `700 30px ${SERIF}`; g.fillText(site, right, y0 + 58);
  g.fillStyle = '#d1ab68'; g.font = `500 22px ${SANS}`; g.fillText(fit(g, shortURL(url), 520), right, y0 + 92);
  const cr = creditLine(credits || []);
  if (cr) { g.fillStyle = 'rgba(255,253,245,.7)'; g.font = `400 17px ${SANS}`; g.fillText(fit(g, '出處：' + cr, 540), right, y0 + 124); }
  g.textAlign = 'left';
  return c;
}

/** 分享或下載：手機能分享檔案就叫出分享選單，否則下載 */
export async function deliverCard(canvas, { filename = '今昔街影.jpg', title = '', url = '' } = {}) {
  const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.9));
  if (!blob) return 'fail';
  const file = typeof File === 'function' ? new File([blob], filename, { type: 'image/jpeg' }) : null;
  const coarse = matchMedia?.('(pointer:coarse)').matches;
  if (coarse && file && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title, text: url ? `${title} ${url}` : title }); return 'shared'; }
    catch (e) { if (e?.name === 'AbortError') return 'cancel'; }
  }
  if (!requireSupporter('下載分享圖')) return 'cancel';
  const a = document.createElement('a'); a.download = filename; a.href = URL.createObjectURL(blob);
  document.body.append(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 4000);
  return 'download';
}
