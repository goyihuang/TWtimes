// 3D 繪圖節流（臺南、安平、圓山、全臺街景、島嶼全景共用）。說明 docs/performance.md。
//   ① 畫面捲出視窗就暫停繪圖：手機上往下捲去看說明、資料時，3D 原本仍以每秒 60 張全速在畫，耗電又發燙。
//      瀏覽器分頁切走時 requestAnimationFrame 本來就會停，這裡補上「同一頁但看不到」的情況。
//   ② 自動解析度：連續卡頓（平均每張 > 38 ms）就把像素比降一階（最低 0.75），順了很久再升回來（不超過原本設定）。
//      錄短片時（body.clip-recording）不調整，避免影片中途變糊。網址有 ?q= 或自動化測試時不調整。
// 用法：renderer 建好、setAnimationLoop 之前呼叫 governRenderer(renderer, { resize })；resize 是場景原本的縮放函式（要一併更新後製）。
// 純函式 nextRatio 可在 Node 測試（tests/render-governor.test.mjs）。

export const SLOW_MS = 38, FAST_MS = 20, STEP = 0.25, MIN_RATIO = 0.75;

/** 依平均每張毫秒數決定下一個像素比。fastStreak：連續幾個「很順」的區間。 */
export function nextRatio({ ratio, max, avgMs, fastStreak = 0, min = MIN_RATIO }) {
  if (avgMs > SLOW_MS && ratio > min) return Math.max(min, +(ratio - STEP).toFixed(2));
  if (avgMs < FAST_MS && fastStreak >= 4 && ratio < max) return Math.min(max, +(ratio + STEP).toFixed(2));
  return ratio;
}

export function governRenderer(renderer, { canvas = renderer.domElement, resize = null, adapt = true, win = globalThis } = {}) {
  if (!renderer || renderer.__governed) return renderer?.__governed || null;
  const doc = win.document, q = new URLSearchParams(win.location?.search || '');
  const canAdapt = adapt && !!resize && !q.has('q') && !win.navigator?.webdriver;
  const state = { visible: true, ratio: renderer.getPixelRatio(), max: renderer.getPixelRatio(), avgMs: 0, paused: 0 };
  // 看不到就暫停（留 200px 緩衝，捲回來之前就先開始畫）
  if (win.IntersectionObserver && canvas) new win.IntersectionObserver(([e]) => { state.visible = e.isIntersecting; }, { rootMargin: '200px' }).observe(canvas);
  const full = () => !!doc?.fullscreenElement;
  let last = 0, sum = 0, n = 0, fastStreak = 0, coolUntil = 0;
  function sample(t) {
    const dt = last ? t - last : 0; last = t;
    if (!canAdapt || !dt || dt > 250 || doc?.body?.classList.contains('clip-recording') || t < coolUntil) return;
    sum += dt; n++;
    if (n < 90) return;
    state.avgMs = sum / n; sum = 0; n = 0;
    fastStreak = state.avgMs < FAST_MS ? fastStreak + 1 : 0;
    const r = nextRatio({ ratio: state.ratio, max: state.max, avgMs: state.avgMs, fastStreak });
    if (r !== state.ratio) {
      state.ratio = r; fastStreak = 0; coolUntil = t + 3000;
      renderer.setPixelRatio(r); resize();
    }
  }
  const orig = renderer.setAnimationLoop.bind(renderer);
  renderer.setAnimationLoop = fn => orig(fn ? (t, f) => {
    if (!state.visible && !full()) { state.paused++; last = 0; return; }
    sample(t); fn(t, f);
  } : null);
  renderer.__governed = state;
  win.__renderGovernor = state;   // 除錯用：在主控台看目前像素比、平均毫秒、暫停了幾張
  return state;
}
