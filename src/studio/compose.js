// 片場全片合成（瀏覽器 2D 畫布）：3D 畫面 → 轉場 → 字幕 → 出處。
// 預覽（疊在畫面上的 #filmFx 畫布）與錄影（輸出畫布）用同一套，所以看到的就是錄到的。
// 轉場拿「上一鏡最後一格」的定格畫面（cut）蓋在這一鏡上面合成；網點溶解、光圈借用 pixel-transition.js 的圖樣。
import { revealed } from '../shared/pixel-transition.js';
import { cardsAt, safeInsets, normalizeBrand, SAFE_ZONES, SITE_URL } from './reel.js';
import { pixelate, pixelBlock } from './build.js';

const ease = p => p * p * (3 - 2 * p);
// 免費版輸出一定蓋網址浮水印（tier.js）；片場依通行證設定，支持者才看 brand.mark
let forcedMark = false;
export const setForcedMark = v => { forcedMark = !!v; };

/** 建一個合成器：{ frame(g, W, H, src, state), cut(), clear() } */
export function createComposer() {
  const pix = document.createElement('canvas'), prev = document.createElement('canvas'), held = document.createElement('canvas'), tmp = document.createElement('canvas'), mask = document.createElement('canvas');
  let hasPrev = false, hasHeld = false;
  const fit = (c, W, H) => { if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } };
  return {
    /** 換鏡那一刻呼叫：把上一鏡最後一格（乾淨的 3D 畫面）存成定格畫面 */
    cut() { if (!hasPrev) return; fit(held, prev.width, prev.height); held.getContext('2d').drawImage(prev, 0, 0); hasHeld = true; },
    clear() { hasPrev = hasHeld = false; },
    get hasHeld() { return hasHeld; },
    /**
     * 畫一格。src：3D 畫布（或 null 表示 g 上已經畫好）；state：{ fx, subs, credits(g,W,H), brand（片頭片尾卡／浮水印）, t, total（全片時間） }
     */
    frame(g, W, H, src, { fx = null, subs = [], credits = null, freezeLook = true, brand = null, t = 0, total = 0, counter = null } = {}) {
      if (src) g.drawImage(src, 0, 0, W, H);
      // 像素風：每格多數決顏色，放大不平滑（文字、字幕之後才畫，保持清楚）
      const blk = brand && fx?.kind !== 'freeze' ? pixelBlock(normalizeBrand(brand).pixel, W, H) : 0;
      if (blk) { const im = g.getImageData(0, 0, W, H), p = pixelate(im.data, W, H, blk); fit(pix, p.w, p.h); pix.getContext('2d').putImageData(new ImageData(p.data, p.w, p.h), 0, 0); g.save(); g.imageSmoothingEnabled = false; g.drawImage(pix, 0, 0, p.w * blk, p.h * blk); g.restore(); }
      // 記下乾淨的這一格，給下一次換鏡當定格畫面（定格期間不覆蓋）
      if (fx?.kind !== 'freeze') { fit(prev, W, H); prev.getContext('2d').drawImage(g.canvas, 0, 0, W, H); hasPrev = true; }
      if (fx) drawFx(g, W, H, fx, freezeLook);
      const ins = safeInsets(W, H, brand);
      if (brand) { const c = cardsAt(brand, t, total); if (c.title) drawTitleCard(g, W, H, brand, c.title, ins); if (c.end) drawEndCard(g, W, H, brand, c.end, ins); }
      for (const s of subs) drawSub(g, W, H, s, ins);
      if (counter) drawCounter(g, W, H, counter, ins);
      if (forcedMark || (brand && normalizeBrand(brand).mark)) drawWatermark(g, W, H, ins);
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
export function drawSub(g, W, H, s, ins = null) {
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
    const x = W * Math.max(0.06, ins?.left || 0), y = H * (ins && W < H ? 1 - ins.bottom - 0.03 : W < H ? 0.78 : 0.86) - h;
    g.fillStyle = 'rgba(20,26,23,.78)'; g.fillRect(x, y, w, h); g.fillStyle = '#d1ab68'; g.fillRect(x, y, fs * 0.18, h);
    g.fillStyle = '#f6efdc'; lines.forEach((l, i) => g.fillText(l, x + pad, y + pad * 0.55 + fs + i * lh));
  } else {
    const fs = Math.round(S * 0.05); g.font = `600 ${fs}px ${SANS}`;
    const lines = wrap(g, s.text, W * (ins && W < H ? 1 - ins.left - ins.right : 0.86)), lh = fs * 1.3, yb = H * (ins && W < H ? 1 - ins.bottom - 0.02 : W < H ? 0.8 : 0.9), xc = ins && W < H ? W * (ins.left + (1 - ins.left - ins.right) / 2) : W / 2;
    g.lineWidth = fs * 0.18; g.strokeStyle = 'rgba(0,0,0,.85)'; g.fillStyle = '#fff';
    lines.forEach((l, i) => { const y = yb - (lines.length - 1 - i) * lh; g.strokeText(l, xc, y); g.fillText(l, xc, y); });
  }
  g.restore();
}

/** 片頭標題卡：畫面下半壓暗，大標＋副標（直式放在安全區中間偏下） */
export function drawTitleCard(g, W, H, brand, a, ins) {
  const b = normalizeBrand(brand), S = Math.min(W, H), vert = W < H;
  g.save(); g.globalAlpha = a;
  const gr = g.createLinearGradient(0, H * 0.35, 0, H); gr.addColorStop(0, 'rgba(10,14,12,0)'); gr.addColorStop(1, 'rgba(10,14,12,.72)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const fs = Math.round(S * (vert ? 0.1 : 0.085)), x = W * Math.max(0.07, ins.left + 0.02), maxW = W * (1 - Math.max(0.07, ins.left + 0.02) - Math.max(0.07, ins.right + 0.02));
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = fs * 0.3;
  g.font = `700 ${fs}px ${SERIF}`; const lines = wrap(g, b.title, maxW), lh = fs * 1.18;
  const fs2 = Math.round(fs * 0.42); g.font = `500 ${fs2}px ${SANS}`; const sub = b.sub ? wrap(g, b.sub, maxW) : [];
  const yEnd = H * (1 - ins.bottom) - fs2 * 0.6, blockH = lines.length * lh + (sub.length ? fs2 * 0.9 + sub.length * fs2 * 1.35 : 0);
  let y = yEnd - blockH + fs;
  g.fillStyle = '#d1ab68'; g.fillRect(x, y - fs * 1.25, fs * 1.4, Math.max(2, fs * 0.07));
  g.font = `700 ${fs}px ${SERIF}`; g.fillStyle = '#fffaf0'; for (const l of lines) { g.fillText(l, x, y); y += lh; }
  if (sub.length) { y += fs2 * 0.9 - lh + fs2 * 1.1; g.font = `500 ${fs2}px ${SANS}`; g.fillStyle = 'rgba(246,239,220,.92)'; for (const l of sub) { g.fillText(l, x, y); y += fs2 * 1.35; } }
  g.restore();
}
/** 片尾卡：畫面慢慢變暗，置中結尾字＋網址 */
export function drawEndCard(g, W, H, brand, a, ins) {
  const b = normalizeBrand(brand), S = Math.min(W, H);
  g.save(); g.globalAlpha = a * 0.82; g.fillStyle = '#0c100e'; g.fillRect(0, 0, W, H);
  g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'middle';
  const cy = H * (ins.top + (1 - ins.top - ins.bottom) / 2), cx = W * (ins.left + (1 - ins.left - ins.right) / 2), maxW = W * (1 - ins.left - ins.right) * 0.9;
  const fs = Math.round(S * 0.075), fs2 = Math.round(S * 0.036);
  g.font = `700 ${fs}px ${SERIF}`; const lines = b.end ? wrap(g, b.end, maxW) : [];
  const total = lines.length * fs * 1.2 + (b.endSub ? fs2 * 2.2 : 0); let y = cy - total / 2 + fs * 0.6;
  g.fillStyle = '#fffaf0'; for (const l of lines) { g.fillText(l, cx, y); y += fs * 1.2; }
  if (b.endSub) { g.fillStyle = '#d1ab68'; g.fillRect(cx - fs2 * 1.2, y - fs * 0.35, fs2 * 2.4, Math.max(2, fs2 * 0.1)); g.font = `500 ${fs2}px ${SANS}`; g.fillStyle = 'rgba(246,239,220,.95)'; g.fillText(b.endSub, cx, y + fs2 * 0.7, maxW); }
  g.restore();
}
/** 浮水印：左上角（安全區內）小字網址，半透明 */
export function drawWatermark(g, W, H, ins) {
  const S = Math.min(W, H), fs = Math.max(10, Math.round(S * 0.026));
  g.save(); g.font = `700 ${fs}px ${SERIF}`; g.textAlign = 'left'; g.textBaseline = 'top'; g.globalAlpha = 0.72;
  g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = fs * 0.35; g.fillStyle = '#fffaf0';
  const x = W * Math.max(0.03, ins.left), y = H * Math.max(0.03, ins.top);
  g.fillText('今昔時空', x, y); g.font = `500 ${Math.round(fs * 0.62)}px ${SANS}`; g.fillText(SITE_URL, x, y + fs * 1.15);
  g.restore();
}
/** 預覽用：平台安全區（被帳號名、按鈕、說明文字蓋住的地方）畫成斜線區 */
export function drawSafeZones(g, W, H, key) {
  const z = SAFE_ZONES[key]?.[1]; if (!z || W >= H) return;
  g.save(); g.fillStyle = 'rgba(220,60,60,.18)'; g.strokeStyle = 'rgba(255,120,120,.8)'; g.lineWidth = Math.max(1, W / 400); g.setLineDash([W / 80, W / 120]);
  const t = H * z.top, bt = H * z.bottom, l = W * z.left, r = W * z.right;
  g.fillRect(0, 0, W, t); g.fillRect(0, H - bt, W, bt); g.fillRect(0, t, l, H - t - bt); g.fillRect(W - r, t, r, H - t - bt);
  g.strokeRect(l, t, W - l - r, H - t - bt);
  g.setLineDash([]); g.fillStyle = 'rgba(255,235,235,.9)'; g.font = `600 ${Math.round(W * 0.03)}px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(`${SAFE_ZONES[key][0]} 安全區外（會被介面蓋住）`, W / 2, t / 2, W * 0.9);
  g.restore();
}

/** 建造計數器：右上角大數字（安全區內），數字與「長完的建物」同一份時間表 */
export function drawCounter(g, W, H, { value, label = '件建物', alpha = 1 }, ins) {
  const S = Math.min(W, H), fs = Math.round(S * 0.11), fs2 = Math.round(S * 0.032);
  const x = W * (1 - Math.max(0.05, ins.right + 0.02)), y = H * Math.max(0.06, ins.top + 0.01);
  g.save(); g.globalAlpha = Math.max(0, Math.min(1, alpha)); g.textAlign = 'right'; g.textBaseline = 'top';
  g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = fs * 0.25;
  g.font = `700 ${fs}px ${SERIF}`; g.fillStyle = '#fffaf0'; g.fillText(Number(value || 0).toLocaleString('en-US'), x, y);
  g.font = `600 ${fs2}px ${SANS}`; g.fillStyle = '#d1ab68'; g.fillText(label, x, y + fs * 1.05);
  g.restore();
}
