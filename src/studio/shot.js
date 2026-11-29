// 片場鏡頭數學（純函式，不碰 three.js，可在 Node 測試）
//   ‧ 焦距 ↔ 視角：以全片幅感光元件（36 × 24 mm）換算，畫面比例決定垂直視角
//   ‧ 鏡頭路徑：關鍵影格 {t, pos, target, focal, roll}，位置與注視點用向心 Catmull-Rom 曲線，焦距與滾轉用平滑插值
//   ‧ 運鏡範本：推軌、橫移、升降、環繞、搖攝、定鏡，從目前鏡位產生關鍵影格

export const SENSOR_W = 36;
export const ASPECTS = { '2.39': ['2.39:1 寬銀幕', 2.39], '1.85': ['1.85:1 遮幅', 1.85], '16:9': ['16:9 電視／網路', 16 / 9], '4:3': ['4:3 老電影', 4 / 3], '9:16': ['9:16 直式短片', 9 / 16], '1:1': ['1:1 方形', 1] };
export const aspectOf = k => (ASPECTS[k] || ASPECTS['16:9'])[1];
export const LENSES = [14, 18, 24, 28, 35, 50, 85, 100, 135, 200];
export const MOVES = { dolly: '推軌（前進）', pullback: '拉遠（後退）', truck: '橫移', crane: '升降（上升）', orbit: '環繞', pan: '搖攝', still: '定鏡' };

const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = a => Math.hypot(a[0], a[1], a[2]);

/** 焦距（mm）→ 垂直視角（度）。橫式以感光元件寬 36 mm 為水平；直式（aspect < 1）以 36 mm 為垂直 */
export function focalToVFov(focal, aspect = 16 / 9) {
  const f = clamp(+focal || 35, 4, 1200);
  if (aspect < 1) return deg(2 * Math.atan(SENSOR_W / (2 * f)));
  const h = 2 * Math.atan(SENSOR_W / (2 * f));
  return deg(2 * Math.atan(Math.tan(h / 2) / aspect));
}
/** 垂直視角（度）→ 焦距（mm），focalToVFov 的反函式 */
export function vFovToFocal(vfov, aspect = 16 / 9) {
  const v = rad(clamp(vfov, 1, 170));
  if (aspect < 1) return SENSOR_W / (2 * Math.tan(v / 2));
  const h = 2 * Math.atan(Math.tan(v / 2) * aspect);
  return SENSOR_W / (2 * Math.tan(h / 2));
}
export const smooth = t => t * t * (3 - 2 * t);

// 向心 Catmull-Rom（alpha = 0.5），p0..p3 為三維點，回傳 p1→p2 間 u（0–1）的點
function catmull(p0, p1, p2, p3, u) {
  const tj = (ti, a, b) => ti + Math.pow(Math.max(1e-6, len(sub(b, a))), 0.5);
  const t0 = 0, t1 = tj(t0, p0, p1), t2 = tj(t1, p1, p2), t3 = tj(t2, p2, p3), t = t1 + (t2 - t1) * u;
  const lerp = (a, b, ta, tb) => add(mul(a, (tb - t) / (tb - ta)), mul(b, (t - ta) / (tb - ta)));
  const A1 = lerp(p0, p1, t0, t1), A2 = lerp(p1, p2, t1, t2), A3 = lerp(p2, p3, t2, t3);
  const B1 = lerp(A1, A2, t0, t2), B2 = lerp(A2, A3, t1, t3);
  return lerp(B1, B2, t1, t2);
}
const ext = (pts, i) => i < 0 ? sub(mul(pts[0], 2), pts[1] || pts[0]) : i >= pts.length ? sub(mul(pts[pts.length - 1], 2), pts[pts.length - 2] || pts[pts.length - 1]) : pts[i];

/** 依時間排序並去掉同時間重複的影格 */
export function sortKeys(keys = []) {
  const out = [];
  for (const k of [...keys].filter(k => k && Array.isArray(k.pos) && Array.isArray(k.target)).sort((a, b) => a.t - b.t)) {
    if (out.length && Math.abs(out[out.length - 1].t - k.t) < 1e-4) out[out.length - 1] = k; else out.push(k);
  }
  return out;
}

/**
 * 取鏡頭路徑在時間 t（秒）的鏡位。ease：'smooth'（每段起訖減速）或 'linear'（等速）。
 * 回傳 { pos, target, focal, roll }；少於一個影格回傳 null。
 */
export function sampleShot(keys, t, ease = 'smooth') {
  const K = sortKeys(keys); if (!K.length) return null;
  if (K.length === 1 || t <= K[0].t) return pick(K[0]);
  if (t >= K[K.length - 1].t) return pick(K[K.length - 1]);
  let i = 0; while (i < K.length - 2 && t > K[i + 1].t) i++;
  const a = K[i], b = K[i + 1], raw = (t - a.t) / Math.max(1e-6, b.t - a.t), u = ease === 'linear' ? raw : smooth(raw);
  const P = K.map(k => k.pos), G = K.map(k => k.target);
  return {
    pos: catmull(ext(P, i - 1), P[i], P[i + 1], ext(P, i + 2), u),
    target: catmull(ext(G, i - 1), G[i], G[i + 1], ext(G, i + 2), u),
    focal: (a.focal ?? 35) + ((b.focal ?? 35) - (a.focal ?? 35)) * u,
    roll: (a.roll ?? 0) + ((b.roll ?? 0) - (a.roll ?? 0)) * u,
  };
}
const pick = k => ({ pos: [...k.pos], target: [...k.target], focal: k.focal ?? 35, roll: k.roll ?? 0 });
export const shotLength = keys => { const K = sortKeys(keys); return K.length ? K[K.length - 1].t : 0; };

/** 取樣整條路徑成折線（給編輯視角畫線） */
export function pathPoints(keys, steps = 120) {
  const K = sortKeys(keys); if (K.length < 2) return K.map(k => k.pos);
  const T = shotLength(K), out = [];
  for (let s = 0; s <= steps; s++) out.push(sampleShot(K, K[0].t + (T - K[0].t) * s / steps, 'linear').pos);
  return out;
}

/**
 * 運鏡範本：從起始鏡位（pos、target、focal）產生關鍵影格。dist：移動距離（公尺），seconds：長度
 */
export function makeMove(move, { pos, target, focal = 35, roll = 0 }, { seconds = 8, dist = 12 } = {}) {
  const fwd = sub(target, pos), flat = [fwd[0], 0, fwd[2]], fl = Math.hypot(flat[0], flat[2]) || 1, f = [flat[0] / fl, 0, flat[2] / fl], right = [-f[2], 0, f[0]];
  const k = (t, p, g, fo = focal) => ({ t, pos: p, target: g, focal: fo, roll });
  const T = seconds, H = T / 2;
  switch (move) {
    case 'dolly': return [k(0, pos, target), k(T, add(pos, mul(f, dist)), add(target, mul(f, dist)))];
    case 'pullback': return [k(0, pos, target), k(T, sub(pos, mul(f, dist)), target)];
    case 'truck': return [k(0, pos, target), k(T, add(pos, mul(right, dist)), add(target, mul(right, dist)))];
    case 'crane': return [k(0, pos, target), k(H, add(pos, [0, dist * 0.45, 0]), target), k(T, add(sub(pos, mul(f, dist * 0.3)), [0, dist, 0]), target)];
    case 'orbit': {
      const off = sub(pos, target), r = Math.hypot(off[0], off[2]) || 1, a0 = Math.atan2(off[0], off[2]), out = [];
      for (let i = 0; i <= 4; i++) { const a = a0 + (i / 4) * Math.min(Math.PI * 1.5, dist / r * 2); out.push(k(T * i / 4, [target[0] + Math.sin(a) * r, pos[1], target[2] + Math.cos(a) * r], target)); }
      return out;
    }
    case 'pan': {
      const d = len(fwd) || 10, a0 = Math.atan2(fwd[0], fwd[2]), span = rad(50), out = [];
      for (let i = 0; i <= 2; i++) { const a = a0 - span / 2 + span * i / 2; out.push(k(T * i / 2, pos, [pos[0] + Math.sin(a) * d, target[1], pos[2] + Math.cos(a) * d])); }
      return out;
    }
    default: return [k(0, pos, target), k(T, pos, target)];
  }
}

/** 景別（依鏡頭到注視點距離與焦距估算畫面能涵蓋的高度） */
export function shotSize(distance, focal, aspect = 16 / 9) {
  const h = 2 * distance * Math.tan(rad(focalToVFov(focal, aspect)) / 2);
  return h < 0.6 ? '特寫' : h < 1.4 ? '近景' : h < 2.6 ? '中景' : h < 6 ? '全景' : h < 30 ? '遠景' : '大遠景';
}
