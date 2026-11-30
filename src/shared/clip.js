// 短片輸出：把場景錄成 9:16（短影音）、4:5、1:1 或 16:9 的影片，自動蓋上資料出處。
// 參考 papercraft 的 capture.py（固定格式尺寸、鏡頭時間軸），改成在瀏覽器裡直接錄：
//   1. 畫布暫時改成目標比例、提高像素比，讓畫面以接近 1080×1920 的解析度渲染
//   2. 每次後製組合器畫完一幀，就複製到輸出畫布並蓋出處
//   3. 輸出畫布 captureStream → MediaRecorder（支援 MP4 的瀏覽器錄 MP4，否則 WebM）
// 運鏡：緩緩環繞、推近、升空拉遠、定鏡；可加「紙雕彈起開場」「縮時」與「年代轉場」（一鏡到底從舊年代長成新年代）。
// 逐格算圖（frame-render.js，借鏡 CineMap）：支援 WebCodecs 的瀏覽器改成一格一格算、直接編成 MP4，
// 不受電腦快慢影響、不掉格；不支援時退回即時錄影。
import { stampCredits, creditsOf } from './credits.js';
import { canFrameRender, virtualClock, openEncoder, frameCount, eraPosAt } from './frame-render.js';

export const CLIP_SIZES = { '9:16': [1080, 1920], '4:5': [1080, 1350], '1:1': [1080, 1080], '16:9': [1920, 1080] };
export const CLIP_MOVES = { orbit: '緩緩環繞', push: '推近', rise: '升空拉遠', still: '定鏡' };
const ease = t => t * t * (3 - 2 * t);
export function pickMime(isOk = t => globalThis.MediaRecorder?.isTypeSupported?.(t)) {
  for (const t of ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']) if (isOk(t)) return t;
  return '';
}
export const canRecord = api => !!(api?.post?.composer && api.renderer && api.camera && globalThis.MediaRecorder && HTMLCanvasElement.prototype.captureStream && pickMime());

/** 鏡頭在時間 t（0–1）的位置：回傳相對注視點的 [方位角增量, 距離倍率, 俯角增量(弧度)] */
export function movePose(move, t) {
  const e = ease(Math.min(1, Math.max(0, t)));
  if (move === 'orbit') return [e * 0.7, 1, 0];
  // 推近、拉遠的距離用等比（指數）內插，像 CineMap／neuroglancer 的縮放：遠近變化看起來等速，不會尾段突然衝過去
  if (move === 'push') return [e * 0.12, Math.pow(0.62, e), -0.08 * e];
  if (move === 'rise') return [e * 0.25, 0.75 * Math.pow(1.6 / 0.75, e), 0.22 * e];
  return [0, 1, 0];
}

/**
 * 開始錄影。opts：{ aspect, seconds, move, pop, lapse, name, exact, fps, eraTo, timeline }
 *   exact：逐格算圖（預設：瀏覽器支援就用）；fps：逐格算圖的每秒格數（30 或 60）
 *   eraTo＋timeline：年代轉場，時間軸（timeline.js）從目前年代平滑走到第 eraTo 個年代
 * 回傳 { stop(), done: Promise<{ blob, name, mime, exact }> }
 */
export function recordClip(api, opts, status = () => { }) {
  const { aspect = '9:16', seconds = 10, move = 'orbit', pop = false, lapse = false, name = 'twtimes', fps = 30, timeline = null } = opts;
  const exact = (opts.exact ?? true) && canFrameRender();
  const [W, H] = CLIP_SIZES[aspect] || CLIP_SIZES['9:16'];
  const canvas = api.renderer.domElement, parent = canvas.parentElement, comp = api.post.composer, cam = api.camera, ctl = api.controls;
  const saved = { css: canvas.style.cssText, pr: api.renderer.getPixelRatio(), render: comp.render, spin: ctl?.autoRotate };
  // 1. 畫布改成目標比例，置中
  const pw = parent.clientWidth, ph = parent.clientHeight, r = W / H;
  const bw = pw / ph > r ? ph * r : pw, bh = bw / r;
  Object.assign(canvas.style, { position: 'absolute', left: (pw - bw) / 2 + 'px', top: (ph - bh) / 2 + 'px', width: bw + 'px', height: bh + 'px' });
  api.renderer.setPixelRatio(Math.min(3, Math.max(1, H / bh)));
  document.body.classList.add('clip-recording');
  dispatchEvent(new Event('resize'));
  // 2. 輸出畫布：後製組合器每畫完一幀就複製過來並蓋出處
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const g = out.getContext('2d'), credits = creditsOf(api);
  let recording = false;
  comp.render = function (...a) {
    saved.render.apply(this, a);
    if (recording) { g.drawImage(canvas, 0, 0, canvas.width, canvas.height, 0, 0, W, H); stampCredits(out, credits); }
  };
  // 3. 運鏡起點與年代轉場
  const walk = !!api.state?.walk, tg = ctl?.target?.clone(), off = tg ? cam.position.clone().sub(tg) : null;
  const R0 = off?.length() || 1, az0 = off ? Math.atan2(off.x, off.z) : 0, el0 = off ? Math.asin(Math.min(1, Math.max(-1, off.y / R0))) : 0;
  const h0 = +api.state?.hour || 12;
  const n = api.eras?.length || 0, eraFrom = timeline ? Math.round(timeline.pos) : (api.state?.era ?? 0);
  const eraTo = timeline && n > 1 && opts.eraTo != null && +opts.eraTo !== eraFrom ? Math.min(n - 1, Math.max(0, +opts.eraTo)) : null;
  if (ctl) ctl.autoRotate = false;
  timeline?.stopTour?.();
  /** 影片進度 t（0–1）的畫面：鏡位、時刻、年代 */
  function pose(t) {
    if (!walk && off && move !== 'still') {
      const [da, k, de] = movePose(move, t), el = Math.min(1.45, Math.max(0.03, el0 + de)), R = R0 * k;
      cam.position.set(tg.x + Math.sin(az0 + da) * Math.cos(el) * R, tg.y + Math.sin(el) * R, tg.z + Math.cos(az0 + da) * Math.cos(el) * R);
      ctl.target.copy(tg); ctl.update?.();
    }
    if (lapse && api.setHour) api.setHour((h0 + Math.min(1, t) * 3) % 24);
    if (eraTo != null) timeline.preview(eraPosAt(t, eraFrom, eraTo));
    api.redraw?.();
  }
  let stopped = false, resolve, reject;
  const done = new Promise((res, rej) => { resolve = res; reject = rej; });
  function restore() {
    recording = false; comp.render = saved.render;
    canvas.style.cssText = saved.css; api.renderer.setPixelRatio(saved.pr); document.body.classList.remove('clip-recording');
    if (ctl) ctl.autoRotate = saved.spin; dispatchEvent(new Event('resize'));
    if (eraTo != null) timeline.commit(eraTo);
  }
  const fileName = ext => `${name}-${aspect.replace(':', 'x')}.${ext}`;

  // ── 逐格算圖 ──
  async function runExact() {
    let enc;
    try { enc = await openEncoder(out, { fps }); } catch (err) { console.warn('逐格算圖不可用，改即時錄影：', err); return runRealtime(); }
    const N = frameCount(seconds, fps), clock = virtualClock(fps);
    let i = 0;
    try {
      pose(0); if (pop) api.replayPop?.();
      recording = true;
      for (; i < N && !stopped; i++) {
        pose(i / Math.max(1, N - 1));
        await clock.step();
        await enc.add(i);
        if (i % 5 === 0) status(`逐格算圖 ${i + 1} / ${N} 格（${Math.round(i / N * 100)}%）`);
      }
    } catch (err) { clock.stop(); restore(); enc.cancel(); reject(err); return; }
    clock.stop(); restore();
    if (!i) { enc.cancel(); resolve(null); return; }
    status('封裝 MP4…');
    const blob = await enc.finish();
    resolve({ blob, mime: 'video/mp4', name: fileName('mp4'), exact: true, frames: i, fps });
  }

  // ── 即時錄影（舊做法）──
  function runRealtime() {
    const mime = pickMime(), stream = out.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 12e6 }), chunks = [];
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    let raf = 0, t0 = 0, ended = false;
    const step = now => {
      if (ended) return;
      const t = (now - t0) / 1000 / seconds;
      pose(t);
      status(`錄影中 ${Math.min(seconds, (now - t0) / 1000).toFixed(1)} / ${seconds} 秒（${aspect}）`);
      if (t >= 1 || stopped) return end();
      raf = requestAnimationFrame(step);
    };
    const end = () => {
      if (ended) return; ended = true; cancelAnimationFrame(raf);
      rec.onstop = () => {
        restore();
        const ext = mime.includes('mp4') ? 'mp4' : 'webm';
        resolve({ blob: new Blob(chunks, { type: mime.split(';')[0] }), mime, name: fileName(ext), exact: false });
      };
      rec.state !== 'inactive' ? rec.stop() : rec.onstop();
    };
    realtimeEnd = end;
    pose(0);
    requestAnimationFrame(now => {
      if (stopped) return end();
      if (pop) api.replayPop?.();
      recording = true; rec.start(500); t0 = now; raf = requestAnimationFrame(step);
    });
  }
  let realtimeEnd = null;
  // 等畫布換好尺寸（兩幀）再開始
  requestAnimationFrame(() => requestAnimationFrame(() => { exact ? runExact() : runRealtime(); }));
  return { stop() { stopped = true; realtimeEnd?.(); }, done, exact };
}
