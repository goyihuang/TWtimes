// 片場作品分享（純資料與計算，可在 Node 測試）：觀看連結、編輯連結、社群分享網址、分享文字、網址長度提醒。
//   ‧ 觀看連結 studio.html?watch=1#s=…：打開只看片（全螢幕畫面、▶ 播放、片頭片尾、浮水印），不必懂片場；下方「在片場打開改一改」
//   ‧ 編輯連結 studio.html#s=…：原本的分享網址，打開就是同一個搭景與鏡頭
//   ‧ 場景整份壓縮在 # 後面，不經過伺服器；免費版成品照樣蓋網址浮水印（tier.js），分享頁的畫面也一樣
import { SITE_URL } from './reel.js';

export const SITE = '今昔時空';
/** 網址片段太長時，部分社群會截斷或拒收（約略值，保守取） */
export const LINK_LIMITS = { warn: 8000, bad: 30000 };

/** 觀看／編輯連結。base：目前頁面網址（會去掉 ? 與 #）；enc：encodeShare 的字串 */
export function shareLinks(base, enc) {
  const u = String(base || '').replace(/[?#].*$/, '');
  return { watch: `${u}?watch=1#s=${enc}`, edit: `${u}#s=${enc}` };
}
/** 網址是不是觀看模式 */
export const isWatch = search => new URLSearchParams(search || '').get('watch') === '1';

/** 分享文字：片名（或場景名）＋地點年代＋站名 */
export function shareText(doc) {
  const b = doc?.brand || {}, set = doc?.set;
  const title = (b.title || doc?.title || '').trim();
  const year = set ? String(set.eras?.find(e => e.id === set.era)?.year || set.year || '').match(/\d{4}/)?.[0] || '' : '';
  const place = (set?.name || '').trim();
  const parts = [title || place || '今昔片場作品'];
  if (place && !parts[0].includes(place)) parts.push(place);
  if (year && !parts.join('').includes(year)) parts.push(year);
  return `${parts.join('・')}｜用${SITE}片場拍的 3D 今昔短片`;
}

/** 各社群的分享網址（只開對方的分享視窗，不經過本站伺服器） */
export function shareTargets(url, text) {
  const e = encodeURIComponent, u = e(url), t = e(text);
  return {
    fb: ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${u}`],
    threads: ['Threads', `https://www.threads.net/intent/post?text=${e(text + ' ' + url)}`],
    line: ['LINE', `https://social-plugins.line.me/lineit/share?url=${u}`],
    x: ['X', `https://twitter.com/intent/tweet?text=${t}&url=${u}`],
  };
}

/** 網址長度提醒：null＝沒問題，否則回傳 { level: 'warn'|'bad', text } */
export function linkCheck(url) {
  const n = String(url || '').length;
  if (n > LINK_LIMITS.bad) return { level: 'bad', text: `網址有 ${(n / 1024).toFixed(0)} KB，太長了，社群和通訊軟體多半會截斷。建議改用「存檔」傳場景檔，或錄成影片再分享。` };
  if (n > LINK_LIMITS.warn) return { level: 'warn', text: `網址有 ${(n / 1024).toFixed(1)} KB，有些 App 會截斷；分享前先自己點一次確認打得開。物件很多時，影片檔最保險。` };
  return null;
}

/** 觀看頁的資訊列：片長、鏡數、地點年代、網址 */
export function watchInfo(doc, total) {
  const n = (doc?.shots || []).length, set = doc?.set;
  const year = set ? String(set.eras?.find(e => e.id === set.era)?.year || set.year || '').match(/\d{4}/)?.[0] || '' : '';
  return [set?.name, year, `${n} 鏡`, `${Math.round(total || 0)} 秒`].filter(Boolean).join('・') + `｜${SITE_URL}`;
}
