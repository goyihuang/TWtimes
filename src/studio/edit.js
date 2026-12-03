// 片場剪輯（純資料與時間計算，可在 Node 測試）：把分鏡表排成一條「全片時間軸」。
//   ‧ 每鏡可裁頭尾：in／out（秒，鏡頭自己的時間；null＝從頭／到最後一格）
//   ‧ 每鏡可設「進場轉場」trans：{ kind, dur }，是從上一鏡切到這一鏡的方式
//   ‧ 全片字幕 doc.subs：[{ id, t0, t1, text, style }]，時間是全片時間
// 鏡頭之間不重疊（每一刻只算一個鏡頭的 3D 畫面），轉場靠上一鏡最後一格的「定格畫面」在 2D 畫布上合成，
// 所以兩鏡不同年代的底景也能溶接，不必同時載入兩個場景。定格（freeze）會在兩鏡之間多停 dur 秒。

/** 轉場種類：[名稱, 預設秒數, 說明] */
export const TRANSITIONS = {
  cut: ['硬切', 0, '直接換鏡'],
  match: ['匹配剪接', 0, '同一個構圖直接換年代（自動對齊上一鏡最後一格）'],
  dissolve: ['溶接', 1, '上一鏡慢慢淡出、疊到下一鏡'],
  dip: ['黑場', 1, '先暗到全黑，再亮出下一鏡'],
  white: ['白閃', 0.6, '閃白光換鏡（老照片、回憶）'],
  whip: ['甩鏡', 0.4, '鏡頭快速甩開、帶出下一鏡'],
  freeze: ['定格', 1.2, '上一鏡最後一格停住、褪成老照片，再切下一鏡'],
  dither: ['網點溶解', 1.2, '像素網點一格一格換成下一鏡（換年代）'],
  pixel: ['像素化', 1, '畫面變成馬賽克再清楚回來'],
  iris: ['光圈', 1, '從中間圓形打開下一鏡'],
};
export const SUB_STYLES = { bottom: '底部字幕', title: '置中大標題', caption: '左下地點年代牌' };
export const MAX_SUBS = 200;

const num = (v, d, a = -Infinity, b = Infinity) => { const n = Number(v); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
const r2 = v => Math.round(v * 100) / 100;

/** 鏡頭的關鍵影格總長（最後一格的秒數；少於兩格＝0） */
export const keySpan = s => { const K = s?.keys || []; if (K.length < 2) return 0; let b = 0; for (const k of K) b = Math.max(b, +k.t || 0); return b; };

/** 檢查轉場欄位；無效或硬切回傳 null */
export function normalizeTrans(t) {
  if (!t || typeof t !== 'object' || !TRANSITIONS[t.kind] || t.kind === 'cut') return null;
  if (t.kind === 'match') return { kind: 'match', dur: 0 }; // 匹配剪接本身是硬切，靠構圖對齊
  return { kind: t.kind, dur: r2(num(t.dur, TRANSITIONS[t.kind][1], 0.1, 6)) };
}
/** 檢查一條字幕 */
export function normalizeSub(s, i = 0) {
  if (!s || typeof s !== 'object' || typeof s.text !== 'string' || !s.text.trim()) return null;
  const t0 = num(s.t0, 0, 0, 3600), t1 = num(s.t1, t0 + 3, 0, 3600);
  return { id: typeof s.id === 'string' && /^[\w-]{1,24}$/.test(s.id) ? s.id : 'u' + Date.now().toString(36) + i, t0: r2(t0), t1: r2(Math.max(t0 + 0.2, t1)), text: s.text.slice(0, 120), style: SUB_STYLES[s.style] ? s.style : 'bottom' };
}
export const normalizeSubs = list => (Array.isArray(list) ? list : []).map(normalizeSub).filter(Boolean).slice(0, MAX_SUBS).sort((a, b) => a.t0 - b.t0);

/** 這一鏡實際用到的片段：[in, out]，夾在關鍵影格範圍內，至少 0.2 秒 */
export function clipRange(s) {
  const span = keySpan(s); if (!span) return [0, 0];
  const a = Math.min(Math.max(0, num(s.in, 0)), Math.max(0, span - 0.2));
  const b = s.out == null ? span : Math.max(a + 0.2, Math.min(span, num(s.out, span)));
  return [r2(a), r2(b)];
}

/**
 * 全片時間軸。回傳 { segs, total }。
 * segs[i] = { k（第幾鏡）, start（全片時間）, len, in, out, trans（進場轉場或 null）, hold（定格：這一鏡開始前停住上一鏡的秒數） }
 * 沒有兩格以上影格的鏡頭跳過。第一鏡的進場轉場只有「黑場／白閃」有意義（從黑／白亮出來），其餘當硬切。
 */
export function timeline(doc) {
  const segs = []; let t = 0;
  (doc.shots || []).forEach((s, k) => {
    const [a, b] = clipRange(s); if (b - a <= 0) return;
    let trans = normalizeTrans(s.trans);
    if (!segs.length && trans && !['dip', 'white'].includes(trans.kind)) trans = null;
    const hold = trans?.kind === 'freeze' && segs.length ? trans.dur : 0;
    t += hold;
    segs.push({ k, start: r2(t), len: r2(b - a), in: a, out: b, trans, hold });
    t += b - a;
  });
  return { segs, total: r2(t) };
}

/**
 * 全片時間 t 對應到哪一鏡、鏡頭時間多少、轉場進度。
 * 回傳 { i, k, shotT, local, fx }；fx = { kind, p }（p 0→1）或 null。
 *   ‧ 定格期間：停在上一鏡最後一格（i 是上一鏡），fx.kind='freeze'
 *   ‧ 黑場／白閃：上一鏡最後 dur/2 秒變暗（p 0→0.5），下一鏡前 dur/2 秒變亮（p 0.5→1）
 *   ‧ 其他轉場：下一鏡前 dur 秒，p 從 0 到 1（合成時拿上一鏡定格畫面蓋在上面）
 */
export function locate(tl, t) {
  const S = tl.segs; if (!S.length) return null;
  t = Math.min(Math.max(0, t), tl.total);
  let i = 0; while (i < S.length - 1 && t >= S[i + 1].start - S[i + 1].hold) i++;
  const s = S[i];
  if (s.hold && t < s.start) {
    const prev = S[i - 1];
    return { i: i - 1, k: prev.k, shotT: prev.out, local: prev.len, fx: { kind: 'freeze', p: 1 - (s.start - t) / s.hold } };
  }
  const local = Math.min(s.len, Math.max(0, t - s.start)), shotT = r2(s.in + local);
  let fx = null;
  const tr = s.trans;
  if (tr && tr.kind !== 'freeze' && tr.dur > 0) {
    const half = tr.dur / 2;
    if ((tr.kind === 'dip' || tr.kind === 'white') && local < half) fx = { kind: tr.kind, p: 0.5 + 0.5 * local / half };
    else if (tr.kind !== 'dip' && tr.kind !== 'white' && local < tr.dur) fx = { kind: tr.kind, p: local / tr.dur };
  }
  // 下一鏡是黑場／白閃：這一鏡最後 dur/2 秒先變暗／變白
  const nx = S[i + 1];
  if (!fx && nx?.trans && (nx.trans.kind === 'dip' || nx.trans.kind === 'white')) {
    const half = nx.trans.dur / 2, left = s.len - local;
    if (left < half) fx = { kind: nx.trans.kind, p: 0.5 * (1 - left / half) };
  }
  return { i, k: s.k, shotT, local, fx };
}

/** 全片時間 t 正在顯示的字幕（含淡入淡出 alpha） */
export function subsAt(subs, t, fade = 0.25) {
  const out = [];
  for (const s of subs || []) if (t >= s.t0 && t < s.t1) out.push({ ...s, alpha: Math.min(1, (t - s.t0) / fade, (s.t1 - t) / fade) });
  return out;
}

const srtTime = sec => { const ms = Math.round(sec * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
/** 字幕 → SRT 文字（YouTube、剪映、Premiere 可匯入） */
export const toSRT = subs => normalizeSubs(subs).map((s, i) => `${i + 1}\n${srtTime(s.t0)} --> ${srtTime(s.t1)}\n${s.text}\n`).join('\n');
/** SRT 文字 → 字幕（匯入用；樣式一律底部字幕） */
export function fromSRT(text) {
  const tm = x => { const m = /(\d+):(\d+):(\d+)[,.](\d+)/.exec(x); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000 : NaN; };
  return normalizeSubs(String(text || '').replace(/\r/g, '').split(/\n\s*\n/).map(b => {
    const L = b.trim().split('\n'), i = L.findIndex(l => l.includes('-->')); if (i < 0) return null;
    const [a, c] = L[i].split('-->'); return { t0: tm(a), t1: tm(c), text: L.slice(i + 1).join('\n') };
  }));
}

/**
 * 匹配剪接：把這一鏡整段平移（位置、注視點），焦距等比例縮放，讓入點那一格的構圖正好等於上一鏡出點那一格。
 * sample(shot, t) → { pos, target, focal, roll }（傳 shot.js 的 sampleShot 包一層）。回傳新的 keys。
 */
export function matchKeys(prev, shot, sample) {
  const [, out] = clipRange(prev), [inn] = clipRange(shot);
  const A = sample(prev, out), B = sample(shot, inn); if (!A || !B) return shot.keys;
  const dp = [0, 1, 2].map(i => A.pos[i] - B.pos[i]), dt = [0, 1, 2].map(i => A.target[i] - B.target[i]), fr = (A.focal || 35) / (B.focal || 35), dr = (A.roll || 0) - (B.roll || 0);
  const rd = v => Math.round(v * 1000) / 1000;
  return (shot.keys || []).map(k => ({ ...k, pos: k.pos.map((v, i) => rd(v + dp[i])), target: k.target.map((v, i) => rd(v + dt[i])), focal: Math.round(Math.min(600, Math.max(8, (k.focal || 35) * fr)) * 10) / 10, roll: rd((k.roll || 0) + dr) }));
}
