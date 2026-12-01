// 換年代的像素風轉場：網點溶解、像素化、光圈、菱形、百葉窗。所有場景共用（npm three 與舊版 app.js 都可）。
//
// 構想來自 kumi0708〈Pixel Art Transitions Lab〉與 SpriteCook〈Pixel Art Screen Transitions〉的介紹
// （該專案沒有授權檔，所以只借構想，程式是自己寫的）：
//   ‧ 遮罩以「遊戲像素」為單位計算（預設 6 CSS px 一格），邊緣是方塊，不會糊
//   ‧ 進度分格跳動（每秒約 16 格），有像素遊戲的節奏感
//   ‧ 不產生新顏色：每一格不是舊畫面就是新畫面
//
// 做法：換年代前一刻把畫布拍下來（場景都開了 preserveDrawingBuffer），疊一張 2D 畫布在上面，
// 年代立刻換好，再依圖樣把舊畫面一格一格拿掉。只有轉場那 1–2 秒在跑，結束就移除，不影響平常效能。
//
// 用法：screenTransition(canvas, { mode: 'dither', seconds: 1.4 })；要在年代切換「之前」呼叫（還沒重畫）。

export const SCREEN_MODES = { dither: '網點溶解', pixel: '像素化', iris: '光圈', diamond: '菱形', shutter: '百葉窗' };
export const isScreenMode = m => Object.prototype.hasOwnProperty.call(SCREEN_MODES, m);

// 8×8 Bayer 矩陣（0–63）
const BAYER = (() => { const m = [[0]]; let b = m; for (let n = 1; n < 8; n *= 2) { const s = b.length, nb = []; for (let y = 0; y < s * 2; y++) { nb.push([]); for (let x = 0; x < s * 2; x++) nb[y].push(4 * b[y % s][x % s] + [0, 2, 3, 1][(y >= s) * 2 + (x >= s)]); } b = nb; } return b; })();

/** 某一格在進度 p（0–1）時是否已換成新畫面。gx, gy：格座標；gw, gh：格數；cx, cy：圓心（格） */
export function revealed(mode, p, gx, gy, gw, gh, cx = gw / 2, cy = gh / 2) {
  if (p >= 1) return true; if (p <= 0) return false;
  switch (mode) {
    case 'dither': return (BAYER[gy & 7][gx & 7] + 0.5) / 64 < p;
    case 'iris': { const R = Math.hypot(Math.max(cx, gw - cx), Math.max(cy, gh - cy)); return Math.hypot(gx + 0.5 - cx, gy + 0.5 - cy) < p * (R + 1); }
    case 'diamond': {
      // 8 格一個菱形，由左往右依序長大
      const S = 8, lx = (gx % S) - S / 2 + 0.5, ly = (gy % S) - S / 2 + 0.5, delay = Math.floor(gx / S) / Math.max(1, Math.ceil(gw / S)) * 0.5;
      const q = Math.max(0, Math.min(1, (p - delay) / 0.5)); return Math.abs(lx) + Math.abs(ly) < q * (S + 0.5);
    }
    case 'shutter': { const S = 6, ly = gy % S; return ly < p * S; }
    default: return p >= 0.5;
  }
}

let active = null;
/** 播放轉場。回傳 Promise（結束時 resolve）。不支援或使用者偏好減少動態時直接 resolve。 */
export function screenTransition(canvas, { mode = 'dither', seconds = 1.4, cell = 6, center = null } = {}) {
  active?.stop();
  if (!canvas || !isScreenMode(mode) || typeof document === 'undefined') return Promise.resolve();
  const rect = canvas.getBoundingClientRect(); if (!rect.width || !rect.height) return Promise.resolve();
  const dpr = Math.min(1.5, devicePixelRatio || 1), W = Math.round(rect.width * dpr), H = Math.round(rect.height * dpr);
  const snap = document.createElement('canvas'); snap.width = W; snap.height = H;
  try { snap.getContext('2d').drawImage(canvas, 0, 0, W, H); } catch { return Promise.resolve(); }
  const ov = document.createElement('canvas'); ov.width = W; ov.height = H; ov.setAttribute('aria-hidden', 'true'); ov.className = 'tw-pixel-transition';
  // 緊貼在畫布後面（同一層），所以場景上的按鈕、標題仍在轉場畫面之上
  Object.assign(ov.style, { position: 'absolute', left: canvas.offsetLeft + 'px', top: canvas.offsetTop + 'px', width: rect.width + 'px', height: rect.height + 'px', pointerEvents: 'none', imageRendering: 'pixelated' });
  if (canvas.parentElement && canvas.offsetParent) canvas.after(ov);
  else { Object.assign(ov.style, { position: 'fixed', left: rect.left + 'px', top: rect.top + 'px', zIndex: 5 }); document.body.appendChild(ov); }
  const g = ov.getContext('2d'), c = Math.max(2, Math.round(cell * dpr)), gw = Math.ceil(W / c), gh = Math.ceil(H / c);
  const mask = document.createElement('canvas'); mask.width = gw; mask.height = gh; const mg = mask.getContext('2d'), img = mg.createImageData(gw, gh);
  const small = document.createElement('canvas'), sg = small.getContext('2d');
  const cx = center ? center[0] * gw : gw / 2, cy = center ? center[1] * gh : gh / 2;
  const dur = Math.max(0.5, seconds) * 1000, t0 = performance.now(), STEPS = Math.max(8, Math.round(seconds * 16));
  let raf = 0, done;
  const finish = () => { cancelAnimationFrame(raf); ov.remove(); if (active?.ov === ov) active = null; done?.(); };
  const pixelate = (src, block) => {
    const w = Math.max(1, Math.round(W / block)), h = Math.max(1, Math.round(H / block)); small.width = w; small.height = h;
    sg.imageSmoothingEnabled = true; sg.drawImage(src, 0, 0, w, h);
    g.imageSmoothingEnabled = false; g.clearRect(0, 0, W, H); g.drawImage(small, 0, 0, W, H);
  };
  const step = () => {
    const raw = Math.min(1, (performance.now() - t0) / dur), p = Math.floor(raw * STEPS) / STEPS;
    if (raw >= 1) { finish(); return; }
    if (mode === 'pixel') {
      // 前半：舊畫面方塊越來越大；後半：新畫面（即時）方塊越來越小
      const k = p < 0.5 ? p * 2 : (1 - p) * 2, block = Math.max(1, Math.round(1 + k * k * 40 * dpr));
      try { pixelate(p < 0.5 ? snap : canvas, block); } catch { finish(); return; }
    } else {
      const d = img.data;
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) d[(y * gw + x) * 4 + 3] = revealed(mode, p, x, y, gw, gh, cx, cy) ? 0 : 255;
      mg.putImageData(img, 0, 0);
      g.globalCompositeOperation = 'copy'; g.imageSmoothingEnabled = false; g.drawImage(mask, 0, 0, W, H);
      g.globalCompositeOperation = 'source-in'; g.drawImage(snap, 0, 0);
      g.globalCompositeOperation = 'source-over';
    }
    raf = requestAnimationFrame(step);
  };
  step();
  active = { ov, stop: finish };
  return new Promise(res => { done = res; });
}
/** 轉場時間：像素轉場比「建物長出」短，取全站設定的 0.45 倍（0.6–2.6 秒） */
export const screenSeconds = s => Math.max(0.6, Math.min(2.6, (+s || 3.2) * 0.45));
