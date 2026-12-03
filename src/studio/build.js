// 片場「建造短片」（純資料與計算，可在 Node 測試）。借鏡 manifest（MIT, Kaivenofficial）的五幕公式與「一份時間表驅動畫面、計數器、音效」，程式自己寫。
//   ‧ 建造鏡（shot.build = true）：整個底景與物件照 era-grow.js 的波紋從地面長出來，畫面上的計數器與每棟落地的「叮」聲讀同一份清單（buildSchedule）
//   ‧ 五幕模板（fiveActs）：輸入（俯視＋標題）→ 建造（長出＋計數）→ 開關（縮時點燈）→ 俯衝（空拍衝進街區）→ 結尾（真數字＋出處）
//   ‧ 拍前節奏檢查（pacingCheck）：開頭 1.5 秒內要有動作、每 3 秒要有新東西、計數器不能停太久、結尾數字要是真資料
//   ‧ 像素風（pixelate）：每格取「多數決」顏色，不是平均，邊緣乾淨（借 agent-sprite-forge 的構想，自己重寫）

/** era-grow.js 的波紋參數（要跟著色器一致） */
export const GROW = { band: 0.62, jit: 0.2 };
const smooth = k => k * k * (3 - 2 * k);
/** 進度 k（0–1）時的波紋前緣 F（與 era-grow update 相同公式） */
export const growFront = k => smooth(Math.min(1, Math.max(0, k))) * (1 + GROW.jit + GROW.band);
/** 水平距離 → 正規化距離（與著色器 gArrive 相同：近處拉長、遠處壓縮） */
export const growDist = (dist, R) => Math.sqrt(1 - Math.exp(-Math.max(0, dist) / Math.max(1, R)));
/** 某棟建物在進度 k 時長完了沒（取雜訊平均 0.5） */
export const grownAt = (dist, R, k) => growFront(k) - growDist(dist, R) - 0.5 * GROW.jit >= GROW.band * 0.92;
/** 建造鏡的進度：鏡頭前 85% 的時間長完，最後留一點時間看全貌 */
export const buildProgress = (local, len) => len > 0 ? Math.min(1, Math.max(0, local / (len * 0.85))) : 1;

/**
 * 時間表：每棟建物長完的「鏡頭內時間」（秒），排序好。dists：各棟到波紋中心的水平距離（公尺）；len：建造鏡長度。
 * 二分搜尋每棟長完的進度 k，換成秒數。計數器、叮聲、拍前檢查都讀這一份。
 */
export function buildSchedule(dists, R, len) {
  const at = d => { let a = 0, b = 1; if (!grownAt(d, R, 1)) return null; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (grownAt(d, R, m)) b = m; else a = m; } return b * len * 0.85; };
  return dists.map(at).filter(t => t != null).sort((x, y) => x - y).map(t => Math.round(t * 1000) / 1000);
}
/** 鏡頭內時間 t 時已經長完幾棟 */
export function countAt(schedule, t) { let a = 0, b = schedule.length; while (a < b) { const m = (a + b) >> 1; if (schedule[m] <= t) a = m + 1; else b = m; } return a; }
/** 叮聲：同一時間太多棟就合併，最多 maxHits 聲；回傳 [{ t, gain }]（鏡頭內時間） */
export function buildHits(schedule, { maxHits = 36, minGap = 0.09 } = {}) {
  const out = []; let last = -1;
  const step = Math.max(1, Math.ceil(schedule.length / maxHits));
  for (let i = 0; i < schedule.length; i += step) { const t = schedule[i]; if (t - last >= minGap) { out.push({ t, gain: 0.28 + 0.22 * (i / Math.max(1, schedule.length)) }); last = t; } }
  return out;
}

/**
 * 五幕模板：回傳 5 個鏡頭的設定（交給片場用 makeMove／makeDrone 生成影格）。
 * info：{ place, year, count（真的建物數）, center:[x,y,z], radius, hour, credits:[] , now:2025 }
 */
export function fiveActs(info) {
  const { place = '這裡', year = '', count = 0, hour = 15, now = new Date().getFullYear() } = info;
  const y = +String(year).match(/\d{4}/)?.[0] || 0, gap = y ? now - y : 0;
  const dusk = hour < 15 ? 16.5 : hour;
  return {
    brand: { title: `${place}${y ? ' ' + y : ''}`, sub: '一棟一棟蓋回來', end: [place.length <= 6 ? place : '', count ? `建物 ${count.toLocaleString('en-US')} 件` : '', gap > 0 ? `距今 ${gap} 年` : ''].filter(Boolean).join('・'), endSub: '今昔時空 twtimes.pages.dev' },
    shots: [
      { name: '一 輸入', note: '第一格就是原始素材：俯視全區、片頭標題', drone: 'topdown', sec: 3, look: { hour }, build: false, trans: { kind: 'dip', dur: 0.8 } },
      { name: '二 建造', note: `建物一棟棟長出來，計數器爬到 ${count} 件`, drone: 'orbitRise', sec: 8, look: { hour }, build: true, trans: { kind: 'dissolve', dur: 0.6 } },
      { name: '三 開關', note: '縮時：天色變暗、路燈與店家一路亮起來', move: 'timelapse', sec: 4, look: { hour: dusk }, lapseTo: 19.6, build: false, trans: { kind: 'match', dur: 0 } },
      { name: '四 俯衝', note: '空拍斜斜衝進街區', drone: 'dive', sec: 4, look: { hour: 19.6 }, build: false, trans: { kind: 'whip', dur: 0.4 } },
      { name: '五 結尾', note: '拉高遠離，結尾數字（全部來自場景資料）', drone: 'dronie', sec: 5, look: { hour: 19.6 }, build: false, trans: { kind: 'dissolve', dur: 0.8 } },
    ],
    subs: [], // 片頭標題卡已經寫了地點年代，不再疊字幕
  };
}

/**
 * 拍前節奏檢查（manifest 的規則改寫）。tl：edit.js timeline；doc：場景檔；extra：{ counts: [{ k, schedule }] }
 * 回傳 [{ pass: true|false|null, text }]（null＝提醒）
 */
export function pacingCheck(doc, tl, { schedules = {}, moving = () => true } = {}) {
  const rows = [], segs = tl.segs; if (!segs.length) return rows;
  // 1. 開頭 1.5 秒內要有東西動（第一鏡有運鏡）或有標題／字幕
  const first = segs[0], early = (doc.subs || []).some(s => s.t0 < 1.5) || !!doc.brand?.title;
  rows.push({ pass: moving(doc.shots[first.k]) || early, text: '開頭 1.5 秒內有動作或標題' });
  // 2. 每 3 秒要有新東西：換鏡、字幕出現、計數跳動；運鏡中的鏡頭也算
  const events = [0, ...segs.map(g => g.start), ...(doc.subs || []).map(s => s.t0), tl.total].sort((a, b) => a - b);
  for (const [k, sch] of Object.entries(schedules)) { const g = segs.find(x => x.k === +k); if (g) for (const t of sch) events.push(g.start + t - g.in); }
  events.sort((a, b) => a - b);
  let worst = 0, at = 0; for (let i = 1; i < events.length; i++) { const d = events[i] - events[i - 1]; if (d > worst) { worst = d; at = events[i - 1]; } }
  const stillLong = segs.filter(g => g.len > 3 && !moving(doc.shots[g.k]));
  rows.push({ pass: worst <= 6 && !stillLong.length ? true : null, text: worst > 6 ? `第 ${at.toFixed(1)} 秒起 ${worst.toFixed(1)} 秒沒有換鏡、字幕或計數，短影音觀眾可能滑走` : stillLong.length ? `${stillLong.map(g => '第 ' + (g.k + 1) + ' 鏡').join('、')} 超過 3 秒沒有運鏡` : '每 3 秒左右都有新東西（換鏡、字幕、計數或運鏡）' });
  // 3. 計數器不能停太久（建造鏡裡相鄰兩棟長完的間隔）
  for (const [k, sch] of Object.entries(schedules)) {
    let gap = 0; for (let i = 1; i < sch.length; i++) gap = Math.max(gap, sch[i] - sch[i - 1]);
    if (sch.length) rows.push({ pass: gap <= 1 ? true : null, text: gap <= 1 ? `第 ${+k + 1} 鏡計數器一路在跳（共 ${sch.length} 件）` : `第 ${+k + 1} 鏡計數器停了 ${gap.toFixed(1)} 秒，可把建造鏡縮短或鏡頭拉遠一點` });
  }
  // 4. 結尾數字要是真資料：片尾字裡的數字都要能在場景資料找到
  const end = doc.brand?.end || '', nums = (end.match(/\d[\d,]*/g) || []).map(s => +s.replace(/,/g, ''));
  if (nums.length) {
    const real = new Set([...Object.values(schedules).map(s => s.length), +String(doc.set?.year || '').match(/\d{4}/)?.[0] || -1, ...(doc.set?.eras || []).map(e => +String(e.year).match(/\d{4}/)?.[0] || -1)]);
    const yr = +String(doc.set?.year || '').match(/\d{4}/)?.[0] || 0; if (yr) for (let n = 2020; n <= 2040; n++) real.add(n - yr);
    const bad = nums.filter(n => !real.has(n));
    rows.push({ pass: !bad.length, text: bad.length ? `片尾數字 ${bad.join('、')} 在場景資料裡找不到，請確認來源` : '片尾數字都來自場景資料' });
  }
  return rows;
}

/**
 * 像素風：把影像切成 block×block 的格子，每格取出現最多的顏色（顏色先量化到每色 levels 階），
 * 輸出 w×h（格數）的小圖資料，放大時關掉平滑就是乾淨的像素畫。data：RGBA Uint8ClampedArray（W×H）
 */
export function pixelate(data, W, H, block, levels = 24) {
  const w = Math.ceil(W / block), h = Math.ceil(H / block), out = new Uint8ClampedArray(w * h * 4), q = 255 / (levels - 1), cnt = new Map();
  for (let by = 0; by < h; by++) for (let bx = 0; bx < w; bx++) {
    cnt.clear(); let best = 0, bestKey = 0;
    const x1 = Math.min(W, (bx + 1) * block), y1 = Math.min(H, (by + 1) * block);
    for (let y = by * block; y < y1; y++) for (let x = bx * block; x < x1; x++) {
      const i = (y * W + x) * 4, key = (Math.round(data[i] / q) * levels + Math.round(data[i + 1] / q)) * levels + Math.round(data[i + 2] / q);
      const c = (cnt.get(key) || 0) + 1; cnt.set(key, c); if (c > best) { best = c; bestKey = key; }
    }
    const o = (by * w + bx) * 4, b = bestKey % levels, g = Math.floor(bestKey / levels) % levels, r = Math.floor(bestKey / levels / levels);
    out[o] = Math.round(r * q); out[o + 1] = Math.round(g * q); out[o + 2] = Math.round(b * q); out[o + 3] = 255;
  }
  return { w, h, data: out };
}
/** 像素風強度 → 每格幾個像素（以短邊 1080 為準） */
export const PIXEL_LEVELS = { 0: '關', 4: '細', 6: '中', 9: '粗' };
export const pixelBlock = (level, W, H) => level ? Math.max(2, Math.round(level * Math.min(W, H) / 1080)) : 0;
