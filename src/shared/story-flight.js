// 故事頁「捲動穿越年代」（story.html）的純計算（Node 可測）：捲動進度 → 影片進度 → 目前年代。
// 與場景內的「故事模式」（story.js）不同：這裡是獨立頁面、畫面是預先算好的飛行影片。
// 影片由 tools/story/render-flight.mjs 算出：n 個年代分 n-1 段，每段前 hold 停在舊年代、後面長出下一個年代。

/** 捲動進度 p（0–1）→ 影片進度 u（0–1）。最後 tail 留給最後一個年代停留，不然它只在最末一格出現。 */
export function scrollToVideo(p, tail = 0.12) {
  const c = Math.max(0, Math.min(1, p));
  return Math.min(1, c / (1 - tail));
}

/** 影片進度 u → 畫面上的年代索引（長到一半以上就算新年代） */
export function eraAt(u, n, hold = 0.35) {
  if (n <= 1) return 0;
  const segs = n - 1, x = Math.max(0, Math.min(1, u)) * segs;
  const s = Math.min(segs - 1, Math.floor(x)), lk = x - s;
  if (u >= 1) return n - 1;
  return lk >= hold + (1 - hold) / 2 ? s + 1 : s;
}

/** 第 i 個年代停留畫面的捲動位置（0–1），點年代刻度時捲過去 */
export function scrollForEra(i, n, hold = 0.35, tail = 0.12) {
  if (n <= 1 || i <= 0) return 0;
  if (i >= n - 1) return 1;
  const u = (i + hold / 2) / (n - 1);   // 該年代停留段的中間
  return u * (1 - tail);
}

/** 3D 網址加上年代：entry 例 './?place=station' → './?place=station&year=1930' */
export function eraEntry(entry, yearId, param = 'year') {
  if (!entry) return null;
  const [path, qs = ''] = entry.split('?');
  const q = new URLSearchParams(qs); q.set(param, yearId);
  return `${path}?${q}`;
}
