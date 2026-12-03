// 片場全片合成（瀏覽器 2D 畫布）：3D 畫面 → 轉場 → 字幕 → 出處。
// 預覽（疊在畫面上的 #filmFx 畫布）與錄影（輸出畫布）用同一套，所以看到的就是錄到的。
// 轉場拿「上一鏡最後一格」的定格畫面（cut）蓋在這一鏡上面合成；網點溶解、光圈借用 pixel-transition.js 的圖樣。
import { revealed } from '../shared/pixel-transition.js';

const ease = p => p * p * (3 - 2 * p);

/** 建一個合成器：{ frame(g, W, H, src, state), cut(), clear() } */
export function createComposer() {
  const prev = document.createElement('canvas'), held = document.createElement('canvas'), tmp = document.createElement('canvas'), mask = document.createElement('canvas');
  let hasPrev = false, hasHeld = false;
  const fit = (c, W, H) => { if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } };
  return {
    /** 換鏡那一刻呼叫：把上一鏡最後一格（乾淨的 3D 畫面）存成定格畫面 */
    cut() { if (!hasPrev) return; fit(held, prev.width, prev.height); held.getContext('2d').drawImage(prev, 0, 0); hasHeld = true; },
    clear() { hasPrev = hasHeld = false; },
    get hasHeld() { return hasHeld; },
    /**
     * 畫一格。src：3D 畫布（或 null 表示 g 上已經畫好）；state：{ fx, subs, credits(g,W,H) }
     */
    frame(g, W, H, src, { fx = null, subs = [], credits = null, freezeLook = true } = {}) {
      if (src) g.drawImage(src, 0, 0, W, H);
      // 記下乾淨的這一格，給下一次換鏡當定格畫面（定格期間不覆蓋）
      if (fx?.kind !== 'freeze') { fit(prev, W, H); prev.getContext('2d').drawImage(g.canvas, 0, 0, W, H); hasPrev = true; }
      if (fx) drawFx(g, W, H, fx, freezeLook);
      for (const s of subs) drawSub(g, W, H, s);
      credits?.(g, W, H);
    },
  };

  function drawFx(g, W, H, { kind, p }, freezeLook) {
    const q = ease(Math.min(1, Math.max(0, p)));
    g.save();
    if (kind === 'dip' || kind === 'white') {
      // p 0→0.5 變暗（上一鏡），0.5→1 變亮（下一鏡）
      g.globalAlpha = p < 0.5 ? ease(p * 2) : ease((1 - p) * 2);
      g.fillStyle = kind === 'white' ? '#fffaf0' : '#000'; g.fillRect(0, 0, W, H);
    } else if (kind === 'freeze') {
      // 定格：畫面是上一鏡最後一格（3D 畫面停住），慢慢褪成泛黃老照片，開頭閃一下白
      if (freezeLook) {
        fit(tmp, W, H); const t = tmp.getContext('2d'); t.drawImage(g.canvas, 0, 0, W, H);
        const f = Math.min(1, p * 1.8); g.filter = `sepia(${0.85 * f}) contrast(${1 + 0.12 * f}) brightness(${1 - 0.05 * f})`; g.drawImage(tmp, 0, 0); g.filter = 'none';
        if (p < 0.15) { g.globalAlpha = 0.7 * (1 - p / 0.15); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); }
      }
    } else if (hasHeld) {
      if (kind === 'dissolve') { g.globalAlpha = 1 - q; g.drawImage(held, 0, 0, W, H); }
      else if (kind === 'whip') {
        // 甩鏡：舊畫面往左甩出、新畫面從右邊甩進來，加水平拖影
        fit(tmp, W, H); const t = tmp.getContext('2d'); t.drawImage(g.canvas, 0, 0, W, H);
        g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
        const off = q * W, blur = Math.sin(Math.PI * p) * W * 0.06;
        for (let j = 0; j < 6; j++) {
          const d = (j - 2.5) * blur; g.globalAlpha = 1 / 3;
          g.drawImage(held, -off + d, 0, W, H); g.drawImage(tmp, W - off + d, 0, W, H);
        }
      } else if (kind === 'pixel') {
        // 前半：舊畫面越來越大的方塊；後半：新畫面方塊越來越小
        const src = p < 0.5 ? held : null, k = p < 0.5 ? p * 2 : (1 - p) * 2, block = Math.max(1, Math.round(2 + k * Math.min(W, H) / 14));
        fit(tmp, Math.max(1, Math.round(W / block)), Math.max(1, Math.round(H / block)));
        const t = tmp.getContext('2d'); t.imageSmoothingEnabled = true; t.drawImage(src || g.canvas, 0, 0, tmp.width, tmp.height);
        g.imageSmoothingEnabled = false; g.drawImage(tmp, 0, 0, W, H);
      } else if (kind === 'dither' || kind === 'iris') {
        // 還沒換掉的格子畫舊畫面：遮罩以格為單位，放大時不平滑，邊緣是方塊
        const cell = Math.max(3, Math.round(Math.min(W, H) / 140)), gw = Math.ceil(W / cell), gh = Math.ceil(H / cell);
        fit(mask, gw, gh); const mg = mask.getContext('2d'), img = mg.createImageData(gw, gh);
        const stepP = Math.floor(p * 18) / 18; // 分格跳動，像素遊戲的節奏
        for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (!revealed(kind, stepP, x, y, gw, gh)) img.data[(y * gw + x) * 4 + 3] = 255;
        mg.putImageData(img, 0, 0);
        fit(tmp, W, H); const t = tmp.getContext('2d'); t.clearRect(0, 0, W, H); t.drawImage(held, 0, 0, W, H);
        t.globalCompositeOperation = 'destination-in'; t.imageSmoothingEnabled = false; t.drawImage(mask, 0, 0, W, H); t.globalCompositeOperation = 'source-over';
        g.drawImage(tmp, 0, 0);
      }
    }
    g.restore();
  }
}

const SERIF = 'Georgia, "Noto Serif TC", "PMingLiU", "Songti TC", serif';
const SANS = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
/** 自動換行（中文逐字、英文逐詞），回傳行陣列 */
function wrap(g, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const ch of para.match(/[A-Za-z0-9'’-]+\s*|./gu) || ['']) {
      if (line && g.measureText(line + ch).width > maxW) { out.push(line.trimEnd()); line = ch.trimStart(); } else line += ch;
    }
    out.push(line);
  }
  return out;
}
/** 畫一條字幕。直式畫面字大一點（以短邊計算） */
export function drawSub(g, W, H, s) {
  const S = Math.min(W, H), a = Math.max(0, Math.min(1, s.alpha ?? 1)); if (!a) return;
  g.save(); g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  if (s.style === 'title') {
    const fs = Math.round(S * 0.085); g.font = `700 ${fs}px ${SERIF}`;
    const lines = wrap(g, s.text, W * 0.84), lh = fs * 1.25, y0 = H / 2 - (lines.length - 1) * lh / 2 + fs * 0.35;
    g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = fs * 0.4; g.fillStyle = '#fffaf0';
    lines.forEach((l, i) => g.fillText(l, W / 2, y0 + i * lh));
  } else if (s.style === 'caption') {
    // 左下角地點年代牌：深色底、金色細線
    const fs = Math.round(S * 0.042); g.font = `700 ${fs}px ${SERIF}`; g.textAlign = 'left';
    const lines = wrap(g, s.text, W * 0.6), lh = fs * 1.3, pad = fs * 0.7, w = Math.max(...lines.map(l => g.measureText(l).width)) + pad * 2, h = lines.length * lh + pad * 1.1;
    const x = W * 0.06, y = H * (W < H ? 0.78 : 0.86) - h;
    g.fillStyle = 'rgba(20,26,23,.78)'; g.fillRect(x, y, w, h); g.fillStyle = '#d1ab68'; g.fillRect(x, y, fs * 0.18, h);
    g.fillStyle = '#f6efdc'; lines.forEach((l, i) => g.fillText(l, x + pad, y + pad * 0.55 + fs + i * lh));
  } else {
    const fs = Math.round(S * 0.05); g.font = `600 ${fs}px ${SANS}`;
    const lines = wrap(g, s.text, W * 0.86), lh = fs * 1.3, yb = H * (W < H ? 0.8 : 0.9);
    g.lineWidth = fs * 0.18; g.strokeStyle = 'rgba(0,0,0,.85)'; g.fillStyle = '#fff';
    lines.forEach((l, i) => { const y = yb - (lines.length - 1 - i) * lh; g.strokeText(l, W / 2, y); g.fillText(l, W / 2, y); });
  }
  g.restore();
}
