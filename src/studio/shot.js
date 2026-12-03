// 片場鏡頭數學（純函式，不碰 three.js，可在 Node 測試）
//   ‧ 焦距 ↔ 視角：以全片幅感光元件（36 × 24 mm）換算，畫面比例決定垂直視角
//   ‧ 鏡頭路徑：關鍵影格 {t, pos, target, focal, roll}，位置與注視點用向心 Catmull-Rom 曲線，焦距與滾轉用平滑插值
//   ‧ 運鏡範本：推軌、橫移、升降、環繞、搖攝、定鏡，從目前鏡位產生關鍵影格

export const SENSOR_W = 36;
export const ASPECTS = { '2.39': ['2.39:1 寬銀幕', 2.39], '1.85': ['1.85:1 遮幅', 1.85], '16:9': ['16:9 電視／網路', 16 / 9], '4:3': ['4:3 老電影', 4 / 3], '9:16': ['9:16 直式短片', 9 / 16], '1:1': ['1:1 方形', 1] };
export const aspectOf = k => (ASPECTS[k] || ASPECTS['16:9'])[1];
export const LENSES = [14, 18, 24, 28, 35, 50, 85, 100, 135, 200];
export const MOVES = { dolly: '推軌（前進）', pullback: '拉遠（後退）', truck: '橫移', crane: '升降（上升）', orbit: '環繞', pan: '搖攝', still: '定鏡',
  tilt: '直搖（由下往上）', zoom: '變焦推近（鏡頭不動）', dollyzoom: '希區柯克變焦（主體不變、背景拉開）', handheld: '手持（微微晃動往前走）', timelapse: '縮時（定鏡看時間流過）' };
/** 運鏡選單分組（借鏡 Motion Prompt 的分類；轉場在 edit.js TRANSITIONS） */
export const MOVE_GROUPS = [['鏡頭移動', ['dolly', 'pullback', 'truck', 'pan', 'tilt', 'crane', 'orbit', 'zoom', 'dollyzoom']], ['拍攝風格與時間', ['handheld', 'timelapse', 'still']]];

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
    case 'tilt': {
      // 鏡頭位置不動，注視點由低往高（先看地面／街道，再抬頭看建物）
      const d = len(fwd) || 10;
      return [k(0, pos, add(target, [0, -d * 0.32, 0])), k(T, pos, add(target, [0, d * 0.28, 0]))];
    }
    case 'zoom': return [k(0, pos, target), k(T, pos, target, Math.min(600, focal * 2))];
    case 'dollyzoom': {
      // 希區柯克變焦：往後退、同時拉長焦距，焦距／距離比固定 → 主體大小不變、背景越來越壓縮
      const D0 = len(fwd) || 10, back = Math.min(dist * 1.5, D0 * 2), D1 = D0 + back, n = mul(fwd, 1 / D0);
      return [k(0, pos, target), k(T, sub(pos, mul(n, back)), target, Math.min(600, Math.round(focal * D1 / D0 * 10) / 10))];
    }
    case 'handheld': {
      // 手持：慢慢往前走，每 0.5 秒一格小幅、固定的晃動（每次算都一樣）
      const n = Math.max(2, Math.round(T * 2)), out = [], jit = (i, a) => Math.sin(i * 12.9898 + a * 78.233) * 43758.5453 % 1;
      for (let i = 0; i <= n; i++) {
        const u = i / n, w = i === 0 || i === n ? 0.4 : 1, walk = mul(f, dist * 0.35 * u);
        const p = add(add(pos, walk), [jit(i, 1) * 0.07 * w, jit(i, 2) * 0.05 * w, jit(i, 3) * 0.07 * w]), g = add(add(target, walk), [jit(i, 4) * 0.12 * w, jit(i, 5) * 0.1 * w, 0]);
        out.push({ t: +(T * u).toFixed(3), pos: p.map(v => +v.toFixed(3)), target: g.map(v => +v.toFixed(3)), focal, roll: +(roll + jit(i, 6) * 1.6 * w).toFixed(2) });
      }
      return out;
    }
    default: return [k(0, pos, target), k(T, pos, target)]; // still、timelapse（縮時由 lapseTo 推時間）
  }
}
/** 縮時的結束時刻：清晨推到天亮、白天推到入夜、傍晚推到深夜（時刻不跨午夜） */
export const lapseEnd = hour => hour < 5 ? 7.5 : hour < 15 ? Math.min(20.5, hour + 9) : hour < 20 ? 22.5 : 24;

/** 景別（依鏡頭到注視點距離與焦距估算畫面能涵蓋的高度） */
export function shotSize(distance, focal, aspect = 16 / 9) {
  const h = 2 * distance * Math.tan(rad(focalToVFov(focal, aspect)) / 2);
  return h < 0.6 ? '特寫' : h < 1.4 ? '近景' : h < 2.6 ? '中景' : h < 6 ? '全景' : h < 30 ? '遠景' : '大遠景';
}

// ── 空拍（無人機）運鏡：繞著一個主體自動算出整段關鍵影格 ──
//   center：主體中心 [x,y,z]；from：目前攝影機位置（決定從哪一側開始）；radius：與主體的水平距離；height：飛行高度（公尺，離地）
export const DRONES = {
  orbitRise: ['環繞拉升', '繞著主體轉半圈，同時慢慢升高'],
  reveal: ['揭幕上升', '從低處看著地面，升起後才看見主體'],
  flyover: ['飛越', '從一側飛過主體正上方到另一側'],
  dive: ['俯衝推進', '從高空斜斜衝向主體'],
  spiral: ['螺旋下降', '一邊繞一邊降低、靠近'],
  topdown: ['正上方俯視', '垂直往下拍，畫面慢慢旋轉、升高'],
  dronie: ['拉高遠離', '從主體旁邊往後上方退開，看見整個街區'],
  sweep: ['低空弧線', '在屋頂高度沿弧線掃過主體'],
};
const ring = (c, a, r, y) => [c[0] + Math.sin(a) * r, y, c[2] + Math.cos(a) * r];

/** 空拍運鏡 → 關鍵影格（等速播放最自然，建議 ease 用 'linear'） */
export function makeDrone(kind, { center = [0, 0, 0], from = null, focal = 24, roll = 0 } = {}, { seconds = 12, radius = 60, height = 40 } = {}) {
  const c = center.map(Number), T = Math.max(2, +seconds || 12), r = Math.max(4, +radius || 60), h = Math.max(3, +height || 40), gy = c[1];
  const f = from || [c[0], gy + h, c[2] + r];
  const a0 = Math.atan2(f[0] - c[0], f[2] - c[2]) || 0;
  const k = (t, pos, target, fo = focal) => ({ t: +t.toFixed(3), pos: pos.map(v => +v.toFixed(3)), target: target.map(v => +v.toFixed(3)), focal: fo, roll });
  const steps = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n, T * i / n));
  switch (kind) {
    case 'orbitRise': return steps(6, (u, t) => k(t, ring(c, a0 + u * Math.PI, r, gy + h * (0.35 + 0.85 * u)), c));
    case 'reveal': {
      // 起點在主體前方低處、鏡頭朝下看地面；上升時鏡頭抬起對準主體
      const p0 = ring(c, a0, r * 0.75, gy + 2.5), look0 = ring(c, a0, r * 0.55, gy);
      return [k(0, p0, look0), k(T * 0.45, ring(c, a0, r * 0.78, gy + h * 0.45), [c[0], gy + h * 0.05, c[2]]), k(T, ring(c, a0, r * 0.85, gy + h), c)];
    }
    case 'flyover': {
      const d = [-Math.sin(a0), 0, -Math.cos(a0)];   // 從 from 那一側飛向對面
      return steps(4, (u, t) => {
        const s = (u - 0.5) * 2 * r, p = [c[0] - d[0] * -s, gy + h, c[2] - d[2] * -s];
        const ahead = [p[0] + d[0] * h * 1.1, gy, p[2] + d[2] * h * 1.1];
        return k(t, p, u < 0.5 ? [c[0] + (ahead[0] - c[0]) * u * 2, gy, c[2] + (ahead[2] - c[2]) * u * 2] : ahead);
      });
    }
    case 'dive': return [k(0, ring(c, a0, r * 1.4, gy + h * 1.6), c), k(T * 0.55, ring(c, a0, r * 0.8, gy + h * 0.7), c), k(T, ring(c, a0, r * 0.32, gy + Math.max(2.5, h * 0.12)), [c[0], gy + Math.max(2, h * 0.1), c[2]])];
    case 'spiral': return steps(8, (u, t) => k(t, ring(c, a0 + u * Math.PI * 2, r * (1 - 0.45 * u), gy + h * (1.5 - 1.2 * u)), c));
    case 'topdown': {
      const H = Math.max(h * 1.5, r * 1.1);
      // 正下方時 lookAt 會失去方向，所以注視點偏 1 m，偏移的方向轉一圈＝畫面旋轉
      return steps(4, (u, t) => k(t, [c[0], gy + H * (1 + 0.3 * u), c[2]], ring(c, a0 + Math.PI + u * Math.PI / 2, 1, gy)));
    }
    case 'dronie': return [k(0, ring(c, a0, r * 0.22, gy + 3), c), k(T * 0.5, ring(c, a0, r * 0.75, gy + h * 0.6), c), k(T, ring(c, a0, r * 1.45, gy + h * 1.35), c)];
    case 'sweep': return steps(4, (u, t) => k(t, ring(c, a0 - Math.PI * 0.3 + u * Math.PI * 0.6, r, gy + h * 0.55), c));
    default: return [k(0, f, c), k(T, f, c)];
  }
}

/**
 * 空拍航線：在地圖上點的幾個點 [[x,z],…] → 等速飛行的關鍵影格。
 *   height：飛行高度；speed：每秒公尺；look：'ahead'（看前進方向、略往下）、'target'（一直看著 target）、'down'（垂直俯拍）
 *   rise：開頭從地面升起；ground：地面高度
 */
export function flightPath(points, { height = 40, speed = 8, look = 'ahead', target = null, rise = false, focal = 24, roll = 0, ground = 0, tilt = 0.45 } = {}) {
  const P = (points || []).filter(p => Array.isArray(p) && p.length >= 2 && p.every(Number.isFinite));
  if (P.length < 2) return [];
  const pos = P.map(([x, z]) => [x, ground + height, z]);
  if (rise) pos.unshift([P[0][0], ground + 2.5, P[0][1]]);
  const dirAt = i => {
    const a = pos[Math.max(0, i - 1)], b = pos[Math.min(pos.length - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[2] - a[2]; const L = Math.hypot(dx, dz);
    if (L < 1e-6) { const n = pos[Math.min(pos.length - 1, i + 2)]; dx = n[0] - a[0]; dz = n[2] - a[2]; }
    const M = Math.hypot(dx, dz) || 1; return [dx / M, dz / M];
  };
  const v = Math.max(0.5, +speed || 8);
  let t = 0;
  return pos.map((p, i) => {
    if (i) t += Math.max(0.4, Math.hypot(p[0] - pos[i - 1][0], p[1] - pos[i - 1][1], p[2] - pos[i - 1][2]) / v);
    const [dx, dz] = dirAt(i), hh = p[1] - ground;
    let g;
    if (look === 'target' && Array.isArray(target)) g = [...target];
    else if (look === 'down') g = [p[0] + dx, ground, p[2] + dz];
    else { const ahead = Math.max(12, hh / Math.max(0.1, tilt)); g = [p[0] + dx * ahead, ground + Math.max(0, hh - ahead * tilt), p[2] + dz * ahead]; }
    return { t: +t.toFixed(3), pos: p.map(x => +x.toFixed(3)), target: g.map(x => +x.toFixed(3)), focal, roll };
  });
}
