// 片場聲音：全片音軌＝依各鏡年代、天氣、時刻自動配的環境音＋轉場音效＋（選用）自己的配樂。
// 全部用 Web Audio 程式合成（噪音、濾波、振盪器），沒有任何音效檔，所以沒有授權問題、也不必下載。
// 構想借自 make-the-film（Apache-2.0）「用程式依時間表合成同步音效、混進影片」；程式是自己寫的。
//   ‧ soundPlan(doc, tl)：純函式，算出每一段要哪些環境音床（bed）與哪些時間點的音效（hit）→ 可在 Node 測試
//   ‧ renderSoundtrack(plan, opts)：用 OfflineAudioContext 一次算出整部片的 AudioBuffer（預覽、錄影共用，所以聽到的就是錄到的）
// 同一份場景每次算出來的聲音一樣（亂數用固定種子）。

export const AUDIO_DEFAULT = { on: true, amb: 0.8, sfx: 0.8, music: null };
export const MUSIC_DEFAULT = { name: '', vol: 0.7, fadeIn: 1, fadeOut: 2, duck: true, offset: 0, loop: true };
/** 環境音床：[名稱, 說明] */
export const BEDS = {
  rain: ['雨聲', '下雨'], wind: ['風聲', '起霧、揚塵、陰天'], birds: ['鳥叫', '白天'], cicadas: ['蟬鳴', '夏日正午前後晴天'], insects: ['蟲鳴', '夜裡'],
  crowd: ['人聲', '街上有人的年代場景'], traffic: ['車流', '現代'], market: ['市集叫賣', '清代、日治白天熱鬧時'],
};
/** 音效：[名稱, 說明] */
export const HITS = { bell: ['人力車鈴', '日治街上'], horn: ['火車汽笛', '場景有車站或鐵軌'], whoosh: ['甩鏡風聲', '甩鏡轉場'], shutter: ['快門', '定格轉場'], boom: ['低鳴', '黑場轉場'], chime: ['鈴音', '白閃轉場'], blip: ['像素音', '網點溶解、像素化、光圈轉場'], scooter: ['機車', '現代街上'], drop: ['落地聲', '建造鏡每棟建物長完'] };

const num = (v, d, a, b) => { const n = Number(v); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
export function normalizeAudio(a) {
  if (!a || typeof a !== 'object') return { ...AUDIO_DEFAULT };
  const m = a.music && typeof a.music === 'object' ? {
    name: typeof a.music.name === 'string' ? a.music.name.slice(0, 80) : '', vol: num(a.music.vol, 0.7, 0, 1), fadeIn: num(a.music.fadeIn, 1, 0, 10), fadeOut: num(a.music.fadeOut, 2, 0, 10),
    duck: a.music.duck !== false, offset: num(a.music.offset, 0, 0, 3600), loop: a.music.loop !== false,
  } : null;
  return { on: a.on !== false, amb: num(a.amb, 0.8, 0, 1), sfx: num(a.sfx, 0.8, 0, 1), music: m };
}

/** 鏡頭的年代：清代 qing／日治 japan／戰後 postwar／現代 now。先看底景年代的西元年，再看調色 */
export function eraOf(look = {}, setYear = '') {
  const y = +String(setYear ?? '').match(/\d{4}/)?.[0];
  if (y) return y < 1895 ? 'qing' : y < 1945 ? 'japan' : y < 1980 ? 'postwar' : 'now';
  return { qing: 'qing', showa: 'japan', fade60: 'postwar', film85: 'postwar', now: 'now' }[look.lut] || 'now';
}
/** 某一鏡要哪些環境音床與音量（0–1） */
export function bedsFor({ era = 'now', hour = 12, weather = 'clear', fog = 0 } = {}, { station = false } = {}) {
  const night = hour < 5.5 || hour >= 19, dusk = !night && (hour < 7 || hour >= 17.5), b = {};
  if (weather === 'rain') b.rain = 0.9;
  if (weather === 'fog' || weather === 'dust' || weather === 'cloudy' || fog > 0.3) b.wind = weather === 'dust' ? 0.7 : 0.4;
  else b.wind = 0.12;
  if (night) b.insects = weather === 'rain' ? 0.25 : 0.7;
  else if (weather !== 'rain') { b.birds = dusk ? 0.6 : 0.35; if (hour >= 10 && hour <= 16 && weather === 'clear') b.cicadas = 0.35; }
  const busy = night ? 0.25 : weather === 'rain' ? 0.35 : 0.65;
  if (era === 'now') { b.traffic = night ? 0.4 : 0.75; b.crowd = busy * 0.6; }
  else { b.crowd = busy; if (!night && weather !== 'rain' && (era === 'qing' || era === 'japan')) b.market = 0.35; }
  if (station) b.crowd = Math.max(b.crowd, busy);
  return b;
}

// 固定種子亂數（mulberry32）
export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

/**
 * 全片聲音計畫。tl＝edit.js timeline(doc)。回傳 { total, beds:[{ kind, t0, t1, gain }], hits:[{ kind, t, gain }], duck:[[t0,t1]] }
 * 每段的環境音床各自淡入淡出（跨鏡 0.4 秒交叉）；人力車鈴、機車、汽笛依年代與場景隨機（固定種子）散落。
 */
export function soundPlan(doc, tl, { extraHits = [] } = {}) {
  const beds = [], hits = [], set = doc.set, items = doc.items || [];
  const station = items.some(i => /station|taichung-\d|tainan-19|keelung|rail/.test(i.asset)) || /station|tainan|taipei|keelung|kaohsiung|changhua/.test(set?.src || '');
  for (const g of tl.segs) {
    // 目前在編輯的那一鏡，氣氛以場景現在的設定為準（look 只在換鏡時才記回去）
    const sh = doc.shots[g.k], lk = g.k === doc.active ? { ...(sh.look || {}), ...(doc.env || {}), era: set?.era ?? sh.look?.era } : { ...(doc.env || {}), ...(sh.look || {}) };
    const year = set ? (set.eras?.find(e => e.id === lk.era)?.year ?? (lk.era == null ? set.year : '')) : '';
    const era = eraOf(lk, year), t0 = g.start - g.hold, t1 = g.start + g.len;
    for (const [kind, gain] of Object.entries(bedsFor({ era, hour: lk.hour, weather: lk.weather, fog: lk.fog }, { station }))) beds.push({ kind, t0, t1, gain });
    const R = rng(hash(sh.id + era + lk.weather)), night = lk.hour < 5.5 || lk.hour >= 19;
    const scatter = (kind, every, gain) => { for (let t = g.start + R() * every; t < t1 - 0.3; t += every * (0.6 + R() * 0.8)) hits.push({ kind, t: +t.toFixed(3), gain }); };
    if (era === 'japan' && lk.weather !== 'rain' && !night) scatter('bell', 4.5, 0.5);
    if (era === 'now' && !night) scatter('scooter', 5, 0.45);
    if (station && g.len >= 3 && R() < 0.7) hits.push({ kind: 'horn', t: +(g.start + 0.8 + R() * (g.len - 2)).toFixed(3), gain: era === 'now' ? 0.35 : 0.5 });
    // 轉場音效
    const tr = g.trans?.kind;
    if (tr === 'whip') hits.push({ kind: 'whoosh', t: Math.max(0, g.start - 0.12), gain: 0.8 });
    else if (tr === 'freeze') hits.push({ kind: 'shutter', t: g.start - g.hold, gain: 0.8 });
    else if (tr === 'dip') hits.push({ kind: 'boom', t: Math.max(0, g.start - g.trans.dur / 2), gain: 0.6 });
    else if (tr === 'white') hits.push({ kind: 'chime', t: Math.max(0, g.start - 0.1), gain: 0.5 });
    else if (tr === 'dither' || tr === 'pixel' || tr === 'iris') hits.push({ kind: 'blip', t: g.start, gain: 0.45 });
  }
  hits.push(...extraHits.map(h => ({ kind: h.kind || 'drop', t: +(+h.t).toFixed(3), gain: h.gain ?? 0.4 })));
  hits.sort((a, b) => a.t - b.t);
  // 底部字幕（旁白、對白）時配樂壓低
  const duck = (doc.subs || []).filter(s => s.style === 'bottom').map(s => [s.t0, s.t1]);
  return { total: tl.total, beds, hits, duck };
}

/** 配樂的音量曲線（不含整體音量）：淡入、淡出、字幕時壓低到 0.35；回傳 [[t, gain]] 折線點 */
export function musicEnvelope(total, { fadeIn = 1, fadeOut = 2, duck = true } = {}, ranges = []) {
  const pts = [[0, fadeIn > 0 ? 0 : 1], [Math.min(total, fadeIn), 1]], low = 0.35, ramp = 0.3;
  if (duck) for (const [a, b] of ranges) { if (b <= 0 || a >= total) continue; pts.push([Math.max(0, a - ramp), 1], [a, low], [Math.min(total, b), low], [Math.min(total, b + ramp), 1]); }
  pts.push([Math.max(0, total - fadeOut), 1], [total, fadeOut > 0 ? 0 : 1]);
  pts.sort((p, q) => p[0] - q[0]);
  // 淡出期間的點要再乘上淡出比例；淡入同理
  return pts.map(([t, g]) => [t, g * Math.min(1, fadeIn > 0 ? t / fadeIn : 1, fadeOut > 0 ? (total - t) / fadeOut : 1)]);
}

// ── 以下需要瀏覽器（OfflineAudioContext）──

/** 算出整部片的音軌。opts：{ amb, sfx, music:{ buffer, vol, fadeIn, fadeOut, duck, offset, loop }, sampleRate } */
export async function renderSoundtrack(plan, { amb = 0.8, sfx = 0.8, music = null, sampleRate = 48000 } = {}) {
  const total = Math.max(0.2, plan.total), ctx = new OfflineAudioContext(2, Math.ceil(total * sampleRate), sampleRate);
  const master = ctx.createDynamicsCompressor(); master.threshold.value = -14; master.ratio.value = 3; master.connect(ctx.destination);
  const noise = makeNoise(ctx), R = rng(hash(JSON.stringify(plan.beds.length) + plan.total));
  const ambBus = ctx.createGain(); ambBus.gain.value = amb * 0.9; ambBus.connect(master);
  const sfxBus = ctx.createGain(); sfxBus.gain.value = sfx; sfxBus.connect(master);
  for (const b of plan.beds) bed(ctx, noise, b, ambBus, R);
  for (const h of plan.hits) if (h.t < total) hit(ctx, noise, h, sfxBus, R);
  if (music?.buffer) {
    const g = ctx.createGain(), env = musicEnvelope(total, music, plan.duck);
    g.gain.setValueAtTime(env[0][1] * music.vol, 0); for (const [t, v] of env.slice(1)) g.gain.linearRampToValueAtTime(v * music.vol, t);
    g.connect(master);
    const src = ctx.createBufferSource(); src.buffer = music.buffer; src.loop = !!music.loop; src.connect(g);
    src.start(0, Math.min(music.offset || 0, Math.max(0, music.buffer.duration - 0.1)));
  }
  return ctx.startRendering();
}

function makeNoise(ctx) {
  // 白噪音與粉紅噪音各 4 秒，迴圈播放時用不同起點避免聽出重複
  const len = ctx.sampleRate * 4, R = rng(7), white = ctx.createBuffer(1, len, ctx.sampleRate), pink = ctx.createBuffer(1, len, ctx.sampleRate), brown = ctx.createBuffer(1, len, ctx.sampleRate);
  const w = white.getChannelData(0), p = pink.getChannelData(0), br = brown.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < len; i++) {
    const x = R() * 2 - 1; w[i] = x;
    b0 = 0.99765 * b0 + x * 0.099046; b1 = 0.963 * b1 + x * 0.2965164; b2 = 0.57 * b2 + x * 1.0526913; p[i] = (b0 + b1 + b2 + x * 0.1848) * 0.2;
    last = (last + 0.02 * x) / 1.02; br[i] = last * 3.5;
  }
  return { white, pink, brown };
}
function loopSrc(ctx, buf, R) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = 0; s.loopEnd = buf.duration; s._off = R() * buf.duration; return s; }
function envGain(ctx, t0, t1, gain, fade = 0.4) {
  const g = ctx.createGain(); g.gain.setValueAtTime(0, Math.max(0, t0 - fade)); g.gain.linearRampToValueAtTime(gain, t0 + fade * 0.5);
  g.gain.setValueAtTime(gain, Math.max(t0 + fade * 0.5, t1 - fade * 0.5)); g.gain.linearRampToValueAtTime(0, t1 + fade * 0.5); return g;
}
function filt(ctx, type, f, q = 0.7) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
function lfo(ctx, freq, depth, target, t0, t1, base = 0) {
  const o = ctx.createOscillator(), d = ctx.createGain(); o.frequency.value = freq; d.gain.value = depth; o.connect(d); d.connect(target); target.value = base; o.start(t0); o.stop(t1); return o;
}
/** 一段環境音床 */
function bed(ctx, N, { kind, t0, t1, gain }, out, R) {
  const g = envGain(ctx, t0, t1, gain); g.connect(out);
  const start = s => { s.start(Math.max(0, t0 - 0.4), s._off || 0); s.stop(t1 + 0.4); };
  if (kind === 'rain') {
    const s = loopSrc(ctx, N.white, R), hp = filt(ctx, 'highpass', 900), lp = filt(ctx, 'lowpass', 7000), v = ctx.createGain(); v.gain.value = 0.32;
    s.connect(hp).connect(lp).connect(v).connect(g); start(s);
    const s2 = loopSrc(ctx, N.brown, R), v2 = ctx.createGain(); v2.gain.value = 0.25; s2.connect(filt(ctx, 'lowpass', 500)).connect(v2).connect(g); start(s2);
  } else if (kind === 'wind') {
    const s = loopSrc(ctx, N.brown, R), bp = filt(ctx, 'bandpass', 380, 0.6), v = ctx.createGain(); s.connect(bp).connect(v).connect(g); start(s);
    lfo(ctx, 0.11 + R() * 0.05, 0.25, v.gain, Math.max(0, t0 - 0.4), t1 + 0.4, 0.45); lfo(ctx, 0.07, 160, bp.frequency, Math.max(0, t0 - 0.4), t1 + 0.4, 380);
  } else if (kind === 'crowd' || kind === 'market') {
    // 人聲：幾個語音頻帶的粉紅噪音，各自慢慢起伏，聽起來像遠處的交談
    for (const [f, q] of kind === 'crowd' ? [[420, 2.2], [760, 2.6], [1250, 3], [2300, 3.5]] : [[600, 4], [950, 5], [1500, 5]]) {
      const s = loopSrc(ctx, N.pink, R), bp = filt(ctx, 'bandpass', f, q), v = ctx.createGain(); s.connect(bp).connect(v).connect(g); start(s);
      lfo(ctx, 0.6 + R() * 2.4, 0.3, v.gain, Math.max(0, t0 - 0.4), t1 + 0.4, kind === 'crowd' ? 0.55 : 0.4);
    }
  } else if (kind === 'traffic') {
    const s = loopSrc(ctx, N.brown, R), lp = filt(ctx, 'lowpass', 260), v = ctx.createGain(); v.gain.value = 0.7; s.connect(lp).connect(v).connect(g); start(s);
    lfo(ctx, 0.05 + R() * 0.04, 0.25, v.gain, Math.max(0, t0 - 0.4), t1 + 0.4, 0.7);
  } else if (kind === 'insects') {
    // 蟋蟀：4.5 kHz 正弦被方波快速開關（每秒約 3 串、每串 4 聲）
    for (const f of [4300, 4700 + R() * 300]) {
      const o = ctx.createOscillator(), v = ctx.createGain(), am = ctx.createOscillator(), amg = ctx.createGain(), sl = ctx.createOscillator(), slg = ctx.createGain();
      o.frequency.value = f; am.type = 'square'; am.frequency.value = 28 + R() * 6; amg.gain.value = 0.5; sl.type = 'square'; sl.frequency.value = 0.8 + R() * 0.6; slg.gain.value = 0.5;
      const a = ctx.createGain(); a.gain.value = 0.5; am.connect(amg).connect(a.gain); const b = ctx.createGain(); b.gain.value = 0.5; sl.connect(slg).connect(b.gain);
      v.gain.value = 0.05; o.connect(a).connect(b).connect(v).connect(g);
      const st = Math.max(0, t0 - 0.4); for (const x of [o, am, sl]) { x.start(st); x.stop(t1 + 0.4); }
    }
  } else if (kind === 'cicadas') {
    const s = loopSrc(ctx, N.white, R), bp = filt(ctx, 'bandpass', 5200, 3), v = ctx.createGain(); v.gain.value = 0.35; s.connect(bp).connect(v).connect(g); start(s);
    const am = ctx.createOscillator(), amg = ctx.createGain(); am.frequency.value = 55; amg.gain.value = 0.35; am.connect(amg).connect(v.gain); am.start(Math.max(0, t0 - 0.4)); am.stop(t1 + 0.4);
  } else if (kind === 'birds') {
    // 鳥叫：隨機短促的上滑音
    for (let t = t0 + R() * 1.2; t < t1; t += 0.5 + R() * 2.2) {
      const n = 1 + Math.floor(R() * 3), f = 2200 + R() * 1800;
      for (let j = 0; j < n; j++) {
        const o = ctx.createOscillator(), v = ctx.createGain(), s = t + j * (0.09 + R() * 0.05), d = 0.06 + R() * 0.08;
        o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(f * (1.2 + R() * 0.5), s + d);
        v.gain.setValueAtTime(0, s); v.gain.linearRampToValueAtTime(0.12, s + 0.01); v.gain.exponentialRampToValueAtTime(0.001, s + d);
        o.connect(v).connect(g); o.start(s); o.stop(s + d + 0.02);
      }
    }
  }
}
/** 一個音效 */
function hit(ctx, N, { kind, t, gain }, out, R) {
  const g = ctx.createGain(); g.gain.value = gain; g.connect(out);
  const tone = (f, s, d, type = 'sine', peak = 0.3) => { const o = ctx.createOscillator(), v = ctx.createGain(); o.type = type; o.frequency.value = f; v.gain.setValueAtTime(0, s); v.gain.linearRampToValueAtTime(peak, s + 0.005); v.gain.exponentialRampToValueAtTime(0.0005, s + d); o.connect(v).connect(g); o.start(s); o.stop(s + d + 0.05); return o; };
  const burst = (s, d, f, q, peak) => { const n = ctx.createBufferSource(); n.buffer = N.white; const bp = filt(ctx, 'bandpass', f, q), v = ctx.createGain(); v.gain.setValueAtTime(peak, s); v.gain.exponentialRampToValueAtTime(0.0005, s + d); n.connect(bp).connect(v).connect(g); n.start(s, R() * 3); n.stop(s + d + 0.02); return bp; };
  if (kind === 'bell') { for (let j = 0; j < 2; j++) { const s = t + j * 0.16; tone(2093, s, 0.7, 'sine', 0.22); tone(3389, s, 0.45, 'sine', 0.1); tone(5010, s, 0.2, 'sine', 0.05); } }
  else if (kind === 'horn') { for (const f of [311, 370, 466]) { const o = ctx.createOscillator(), v = ctx.createGain(), lp = filt(ctx, 'lowpass', 1400); o.type = 'sawtooth'; o.frequency.value = f; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.09, t + 0.12); v.gain.setValueAtTime(0.09, t + 1.1); v.gain.linearRampToValueAtTime(0, t + 1.6); o.connect(lp).connect(v).connect(g); o.start(t); o.stop(t + 1.7); } }
  else if (kind === 'scooter') { const o = ctx.createOscillator(), v = ctx.createGain(), lp = filt(ctx, 'lowpass', 900); o.type = 'sawtooth'; o.frequency.setValueAtTime(85, t); o.frequency.linearRampToValueAtTime(120, t + 0.9); o.frequency.linearRampToValueAtTime(70, t + 2.2); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.08, t + 0.8); v.gain.linearRampToValueAtTime(0, t + 2.2); o.connect(lp).connect(v).connect(g); o.start(t); o.stop(t + 2.3); }
  else if (kind === 'whoosh') { const bp = burst(t, 0.45, 400, 1.2, 0.9); bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(3200, t + 0.25); bp.frequency.exponentialRampToValueAtTime(600, t + 0.45); }
  else if (kind === 'shutter') { burst(t, 0.03, 3000, 1, 0.9); burst(t + 0.07, 0.05, 1800, 1, 0.7); }
  else if (kind === 'boom') { const o = tone(70, t, 1.6, 'sine', 0.5); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(42, t + 1.4); }
  else if (kind === 'chime') { [1568, 2093, 2637].forEach((f, j) => tone(f, t + j * 0.06, 1.2, 'sine', 0.12)); }
  else if (kind === 'drop') { tone(880 + Math.round(gain * 400), t, 0.18, 'triangle', 0.09); tone(1760, t + 0.01, 0.08, 'sine', 0.03); }
  else if (kind === 'blip') { [523, 659, 784, 1047].forEach((f, j) => tone(f, t + j * 0.07, 0.12, 'square', 0.05)); }
}

// ── 自己的配樂：只存在這台電腦的瀏覽器（IndexedDB），不寫進場景檔與分享網址（音樂多半有版權）──
const DB = 'twtimes-music';
const idb = () => new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
export async function musicPut(name, blob) { const db = await idb(); await new Promise((res, rej) => { const tx = db.transaction('files', 'readwrite'); tx.objectStore('files').put({ name, blob }, name); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
export async function musicGet(name) { if (!name) return null; const db = await idb(); return new Promise(res => { const r = db.transaction('files').objectStore('files').get(name); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); }
