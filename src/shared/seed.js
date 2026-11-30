// 種子網址（構想參考 Cold Smoke 的「同一個種子＝同一個場景」）：
// 同一個 luck 值，場景裡的小變化（貓睡在哪、鴿群落在哪、人力車何時經過、煙火顏色）都一樣，
// 所以分享網址就能還原「那一刻」。沒有指定時用今天的日期：每天來都有一點不同，同一天看到的一樣。

/** 字串 → 32 位元雜湊（FNV-1a） */
export function hash32(s) {
  let h = 0x811c9dc5;
  for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/** 可重現的亂數（mulberry32）：rng() → [0, 1) */
export function makeRng(seed) {
  let a = typeof seed === 'number' ? seed >>> 0 : hash32(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 今天的種子（當地日期 YYYYMMDD） */
export function dailyLuck(d = new Date()) {
  return String(d.getFullYear()) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
}

/** 只留英數與 - _，最多 24 字（網址參數） */
export const cleanLuck = v => String(v ?? '').replace(/[^\w-]/g, '').slice(0, 24);

/** 從一個主種子分出各物件自己的亂數（換一個物件不會影響其他物件） */
export const subRng = (luck, key) => makeRng(hash32(luck + '|' + key));
