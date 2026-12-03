// 逐格算圖：借鏡 CineMap（janelia-cellmap，「先在即時畫面取景，再交給算圖器一格一格算出影片」）的做法，
// 但不用 Blender，直接在瀏覽器裡做：
//   1. 虛擬時鐘：暫時接管 requestAnimationFrame、performance.now、Date.now，
//      每一格只往前走 1/fps 秒。場景自己的動畫（行人、轉場長出、天氣、煙火）都照虛擬時間走，
//      所以電腦再慢，影片裡的速度也是對的，不會掉格、不會忽快忽慢。
//   2. 每算完一格，把輸出畫布交給 WebCodecs 編碼（mediabunny 封裝成 MP4），而不是即時錄螢幕。
// 瀏覽器沒有 WebCodecs（或不能編 H.264）時，呼叫端改用原本的即時錄影（MediaRecorder）。

/** 這個瀏覽器能不能逐格算圖（只檢查 API 是否存在；能否編該尺寸由 openEncoder 再確認） */
export const canFrameRender = () => typeof globalThis.VideoEncoder === 'function' && typeof globalThis.VideoFrame === 'function';

/**
 * 接管時間。回傳 { step(): Promise<number>, now, stop() }。
 * step() 讓虛擬時間前進一格，執行這一格排隊的 requestAnimationFrame 回呼，回傳這一格的虛擬時間（毫秒）。
 * 每一格之間仍會讓出一次真正的畫面更新（讓貼圖、圖磚等非同步載入能進來、頁面不會卡死）。
 */
export function virtualClock(fps = 30, w = globalThis) {
  const perf = w.performance, real = { raf: w.requestAnimationFrame, caf: w.cancelAnimationFrame, now: perf.now, dateNow: Date.now };
  const t0 = real.now.call(perf), d0 = real.dateNow();
  let vt = t0, seq = 0, queue = new Map(), stopped = false;
  w.requestAnimationFrame = cb => { const id = ++seq; queue.set(id, cb); return id; };
  w.cancelAnimationFrame = id => { queue.delete(id); };
  perf.now = () => vt;
  Date.now = () => d0 + (vt - t0);
  const yieldReal = () => new Promise(res => (real.raf ? real.raf.call(w, () => res()) : setTimeout(res, 0)));
  return {
    get now() { return vt; },
    async step() {
      if (stopped) return vt;
      await yieldReal();
      vt += 1000 / fps;
      const cbs = [...queue.values()]; queue = new Map();
      for (const cb of cbs) { try { cb(vt); } catch (err) { console.error(err); } }
      return vt;
    },
    stop() {
      if (stopped) return; stopped = true;
      w.requestAnimationFrame = real.raf; w.cancelAnimationFrame = real.caf; perf.now = real.now; Date.now = real.dateNow;
      // 還沒執行的回呼交還給真正的 requestAnimationFrame，場景的繪圖迴圈才不會斷
      for (const cb of queue.values()) real.raf.call(w, cb);
      queue.clear();
    },
  };
}

/**
 * 開一個 MP4 編碼器，畫面來源是 canvas。回傳 { add(i), finish(): Promise<Blob>, cancel(), codec }。
 * 優先 H.264（各平台都能播），不行就 VP9 / AV1（仍包在 MP4 裡）。都不行就丟錯，讓呼叫端退回即時錄影。
 */
export async function openEncoder(canvas, { fps = 30, bitrate, audio = null } = {}) {
  const mb = await import('mediabunny');
  const W = canvas.width, H = canvas.height;
  const codec = await mb.getFirstEncodableVideoCodec(['avc', 'vp9', 'av1'], { width: W, height: H });
  if (!codec) throw new Error('這個瀏覽器不能編碼 ' + W + '×' + H + ' 的影片');
  const target = new mb.BufferTarget();
  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const source = new mb.CanvasSource(canvas, { codec, bitrate: bitrate || Math.round(W * H * fps * 0.2), keyFrameInterval: 2, latencyMode: 'quality' });
  output.addVideoTrack(source, { frameRate: fps });
  // 音軌（選用）：整段 AudioBuffer，跟著畫面每格往前餵，影音交錯寫入
  let asrc = null, fed = 0, acodec = null;
  if (audio) {
    acodec = await mb.getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: audio.numberOfChannels, sampleRate: audio.sampleRate });
    if (acodec) { asrc = new mb.AudioBufferSource({ codec: acodec, quality: mb.QUALITY_HIGH }); output.addAudioTrack(asrc); }
  }
  const feed = async upTo => {
    if (!asrc) return;
    while (fed < Math.min(upTo, audio.duration) - 1e-6) { const b = Math.min(fed + 1, audio.duration), chunk = sliceAudio(audio, fed, b); if (chunk) await asrc.add(chunk); fed = b; }
  };
  await output.start();
  return {
    codec, audioCodec: acodec,
    async add(i) { await source.add(i / fps, 1 / fps); await feed((i + 1) / fps); },
    async finish() { source.close(); if (asrc) { await feed(Infinity); asrc.close(); } await output.finalize(); return new Blob([target.buffer], { type: 'video/mp4' }); },
    cancel: () => output.cancel().catch(() => { }),
  };
}

function sliceAudio(buf, t0, t1) {
  const sr = buf.sampleRate, a = Math.max(0, Math.floor(t0 * sr)), b = Math.min(buf.length, Math.floor(t1 * sr)); if (b <= a) return null;
  const out = new AudioBuffer({ length: b - a, numberOfChannels: buf.numberOfChannels, sampleRate: sr });
  for (let c = 0; c < buf.numberOfChannels; c++) out.copyToChannel(buf.getChannelData(c).subarray(a, b), c);
  return out;
}

/**
 * 成品自動檢查：重新讀一次 MP4，回傳 { duration, hasVideo, hasAudio, audioDuration }。
 * 構想借自 make-the-film（Apache-2.0）「輸出後用 ffprobe 檢查長度與音軌」，改用 mediabunny 在瀏覽器裡讀。
 */
export async function probeClip(blob) {
  const mb = await import('mediabunny');
  const input = new mb.Input({ source: new mb.BlobSource(blob), formats: mb.ALL_FORMATS });
  const v = await input.getPrimaryVideoTrack(), a = await input.getPrimaryAudioTrack();
  return { duration: await input.computeDuration(), hasVideo: !!v, hasAudio: !!a, audioDuration: a ? await a.computeDuration() : 0 };
}

/** 影片總格數（至少 1 格） */
export const frameCount = (seconds, fps = 30) => Math.max(1, Math.round(seconds * fps));

/**
 * 年代轉場：影片進度 t（0–1）時時間軸該停的位置（小數年代）。
 * 開頭與結尾各留一段停在起訖年代，中間平滑過渡；跨好幾個年代時依序經過。
 */
export function eraPosAt(t, from, to, hold = 0.22) {
  const u = Math.min(1, Math.max(0, (t - hold) / Math.max(1e-6, 1 - 2 * hold)));
  const e = u * u * (3 - 2 * u);
  return from + (to - from) * e;
}
