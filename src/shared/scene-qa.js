// 場景品質關卡（純函式，Node 可測；說明 docs/scene-qa.md）。
// 借鏡葦沢かもめ「Claude Code＋Blender MCP 做寫實喫茶店」一文的兩個做法（只借構想，程式自寫）：
//   ① 道具互相穿插檢查：每件東西量出「地面上的輪廓＋高度範圍」，兩兩比對是否互相插進去；另查浮在空中、陷進地面。
//   ② 預算：先訂每個景點的面數、繪圖次數、每張毫秒上限，量出實際值再比，超過就擋。
//
// 一件東西（solid）：{ id, label, hull: [[x,z]…]（凸包，逆／順時針皆可）, y0, y1, ground?, owner?, overlap? }
//   owner：同一個 owner 的零件彼此不比（例：同一棟建物的牆與屋頂本來就接在一起）
//   overlap：true 表示這件本來就要和別的東西疊（例：銅像站在噴水池中央），不列入穿插
//   ground：這件的底面應該在哪個高度（預設 0）

export const TOL = { clash: 0.15, float: 0.25, sink: 0.25, rest: 0.3 };

/** 二維凸包（Andrew monotone chain），回傳逆時針點列 */
export function hull2d(pts) {
  const p = [...new Map(pts.map(q => [q[0].toFixed(3) + ',' + q[1].toFixed(3), q])).values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo.at(-2), lo.at(-1), q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.slice().reverse()) { while (up.length >= 2 && cross(up.at(-2), up.at(-1), q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

export const area2d = P => Math.abs(P.reduce((a, q, i) => { const r = P[(i + 1) % P.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2;

/**
 * 兩個凸多邊形在地面上的分離軸結果：正值＝互相插入多深（最小穿透），負值＝分開多遠（沿最能分開的軸）。
 */
export function sat2d(A, B) {
  if (A.length < 3 || B.length < 3) return -Infinity;
  let best = Infinity;
  for (const P of [A, B]) for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-9) continue;
    const nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
    const proj = Q => { let lo = Infinity, hi = -Infinity; for (const q of Q) { const d = q[0] * nx + q[1] * nz; if (d < lo) lo = d; if (d > hi) hi = d; } return [lo, hi]; };
    const [a0, a1] = proj(A), [b0, b1] = proj(B), o = Math.min(a1, b1) - Math.max(a0, b0);
    if (o < best) best = o;
  }
  return best;
}
/** 互相插入多深（不相交回傳 0） */
export const penetration2d = (A, B) => Math.max(0, sat2d(A, B));

/** 長方形（中心、寬深、轉角）→ 四角點；yaw 與 three.js rotation.y 相同方向 */
export function rectHull([x, z], w, d, yaw = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([u, v]) => [x + u * c + v * s, z - u * s + v * c]);
}
/** 圓柱 → 正多邊形 */
export const circleHull = ([x, z], r, n = 12) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * Math.PI * 2) * r, z + Math.sin(i / n * Math.PI * 2) * r]);

const solidOk = s => s && s.hull?.length >= 3 && Number.isFinite(s.y0) && Number.isFinite(s.y1) && s.y1 > s.y0;

/**
 * 穿插檢查：回傳 [{ kind: 'clash', a, b, depth, y }]（depth＝地面上插進去幾公尺，y＝重疊的高度）。
 * 只算兩件都是實體、高度範圍重疊、地面輪廓也重疊超過 tol 的。
 * allow：[[idA, idB]]（或 'idA|idB'）兩件明知會疊的組合。
 */
export function findClashes(solids, { tol = TOL.clash, allow = [] } = {}) {
  const ok = solids.filter(solidOk), seen = new Map();
  const allowed = new Set(allow.map(p => (Array.isArray(p) ? p : String(p).split('|')).slice().sort().join('|')));
  // 先用外框粗篩（照 x 排序掃描），避免 n² 次分離軸
  const box = ok.map(s => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of s.hull) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } return { s, x0, x1, z0, z1 }; }).sort((a, b) => a.x0 - b.x0);
  for (let i = 0; i < box.length; i++) {
    const A = box[i];
    for (let j = i + 1; j < box.length && box[j].x0 < A.x1 - tol; j++) {
      const B = box[j], a = A.s, b = B.s;
      if (B.z0 >= A.z1 - tol || A.z0 >= B.z1 - tol) continue;
      if (a.owner != null && a.owner === b.owner) continue;
      if (a.overlap || b.overlap) continue;
      if (allowed.has([a.id, b.id].sort().join('|'))) continue;
      const y = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0), t = Math.max(tol, a.tol || 0, b.tol || 0);   // 行人、樹幹擦到牆邊不算
      if (y <= t) continue;
      const depth = penetration2d(a.hull, b.hull);
      if (depth <= t) continue;
      // 同一對圖項（例：城牆的二十段 × 城門）只報一次，留最深的
      const pair = [a.owner ?? a.id, b.owner ?? b.id].sort().join('|'), f = { kind: 'clash', a: a.id, b: b.id, la: a.label, lb: b.label, depth: +depth.toFixed(2), y: +y.toFixed(2) };
      if (!seen.has(pair) || seen.get(pair).depth < f.depth) seen.set(pair, f);
    }
  }
  return [...seen.values()].sort((p, q) => q.depth - p.depth);
}

/** 依 x 排序掃描，回傳外框（地面上）相交或相距 pad 以內的配對 [i, j]，給穿插與相連檢查共用 */
function nearPairs(list, pad, fn) {
  const box = list.map((s, i) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of s.hull) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } return { i, x0, x1, z0, z1 }; }).sort((a, b) => a.x0 - b.x0);
  for (let i = 0; i < box.length; i++) {
    const A = box[i];
    for (let j = i + 1; j < box.length && box[j].x0 <= A.x1 + pad; j++) {
      const B = box[j];
      if (B.z0 > A.z1 + pad || A.z0 > B.z1 + pad) continue;
      fn(A.i, B.i);
    }
  }
}

/**
 * 浮空與陷入。
 * 浮空：把「互相碰到」（高度範圍與地面輪廓都在 rest 以內）的東西連成一團，整團最低點比地面高出 float 以上 → 這團浮在空中。
 *   這樣掛在牆上的招牌、架在柱子上的屋頂都不算浮空（和牆、柱子連在一起），只有真的什麼都沒碰到的才算。
 * 陷入：同一件（owner）最低點比地面低 sink 以上（地下道等刻意的，在 solid 標 underground）。
 */
export function findFloatSink(solids, { float = TOL.float, sink = TOL.sink, rest = TOL.rest } = {}) {
  const S = solids.filter(solidOk), out = [], up = S.map((_, i) => i);
  const find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  nearPairs(S, rest, (i, j) => {
    const a = S[i], b = S[j];
    if (a.y0 > b.y1 + rest || b.y0 > a.y1 + rest) return;
    if (sat2d(a.hull, b.hull) < -rest) return;
    up[find(i)] = find(j);
  });
  const groups = new Map();
  S.forEach((s, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(s); });
  for (const g of groups.values()) {
    if (g.some(s => s.hanging)) continue;
    const low = g.reduce((m, s) => s.y0 - (s.ground ?? 0) < m.y0 - (m.ground ?? 0) ? s : m);
    const gap = low.y0 - (low.ground ?? 0);
    if (gap > float) out.push({ kind: 'float', a: low.id, la: low.label, gap: +gap.toFixed(2), n: g.length });
  }
  const byOwner = new Map();
  for (const s of S) { const k = s.owner ?? s.id; if (!byOwner.has(k) || s.y0 < byOwner.get(k).y0) byOwner.set(k, s); }
  for (const s of byOwner.values()) if (!s.underground && s.y0 < (s.ground ?? 0) - sink) out.push({ kind: 'sink', a: s.id, la: s.label, depth: +((s.ground ?? 0) - s.y0).toFixed(2) });
  return out;
}

/** 規則比對：'wall-*·wall' 這種萬用字元樣式（* 任意字），比對 solid 的 label */
export const globMatch = (pat, text) => new RegExp('^' + String(pat).split('*').map(x => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$').test(text || '');

/**
 * 套用一份規則（public/data/scene-qa.json 的 eras.<id>）：
 *   allow: [{ a, b, why }]  兩種東西明知會疊（例：城門嵌在城牆裡），不列入穿插
 *   underground: [樣式]     本來就埋進地面；hanging: [樣式] 本來就懸空
 *   known: [{ a, b?, kind, why }]  已知、還沒修的問題：不擋，但列在報告裡提醒
 * 回傳 { errors, known }：errors 會擋（測試失敗），known 只提醒。
 */
export function checkScene(solids, rule = {}) {
  const S = solids.map(s => ({ ...s, underground: s.underground || (rule.underground || []).some(p => globMatch(p, s.label)), hanging: s.hanging || (rule.hanging || []).some(p => globMatch(p, s.label)) }));
  const by = new Map(S.map(s => [s.id, s]));
  const pairOk = (f, list) => list.some(r => (globMatch(r.a, f.la) && globMatch(r.b ?? r.a, f.lb ?? '')) || (globMatch(r.a, f.lb ?? '') && globMatch(r.b ?? r.a, f.la)));
  const all = [...findClashes(S), ...findFloatSink(S)];
  const errors = [], known = [];
  for (const f of all) {
    if (f.kind === 'clash' && pairOk(f, rule.allow || [])) continue;
    const k = (rule.known || []).find(r => (r.kind || 'clash') === f.kind && (f.kind === 'clash' ? pairOk(f, [r]) : globMatch(r.a, f.la)));
    (k ? known : errors).push(k ? { ...f, why: k.why } : f);
  }
  return { errors, known, count: S.length, by };
}

/** 一句話說明（給品質關卡清單、主控台） */
export function describe(f) {
  if (f.kind === 'clash') return `${f.la || f.a} 和 ${f.lb || f.b} 互相插進去 ${f.depth} m`;
  if (f.kind === 'float') return `${f.la || f.a}${f.n > 1 ? `（連在一起的 ${f.n} 件）` : ''} 浮在空中 ${f.gap} m`;
  if (f.kind === 'sink') return `${f.la || f.a} 陷進地面 ${f.depth} m`;
  return JSON.stringify(f);
}

/**
 * three.js 物件 → solids：每個網格（InstancedMesh 每個分身）一件，量世界座標的地面凸包與高度。
 * T 傳入 three（新舊版都可以）。略過樹葉片、半透明（水柱、玻璃罩）、線段。大網格抽樣頂點（凸包只看外圍，抽樣後仍準到公分）。
 */
export function objectSolids(root, T, { label = '', owner, soft = o => o.geometry?.type === 'PlaneGeometry' || o.material?.transparent } = {}) {
  const out = [], v = new T.Vector3(), m4 = new T.Matrix4(), mi = new T.Matrix4();
  root.updateMatrixWorld(true);
  let k = 0;
  root.traverse(o => {
    if (!o.isMesh || soft(o)) return;
    const pos = o.geometry?.attributes?.position; if (!pos) return;
    const mats = o.isInstancedMesh ? Array.from({ length: o.count }, (_, i) => (o.getMatrixAt(i, mi), m4.multiplyMatrices(o.matrixWorld, mi).clone())) : [o.matrixWorld];
    const step = pos.count > 2000 ? Math.floor(pos.count / 400) : 1;
    for (const M of mats) {
      const pts = []; let y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i < pos.count; i += step) { v.fromBufferAttribute(pos, i).applyMatrix4(M); pts.push([v.x, v.z]); if (v.y < y0) y0 = v.y; if (v.y > y1) y1 = v.y; }
      const hull = hull2d(pts);
      if (hull.length < 3 || y1 - y0 < 0.02) continue;
      const id = `${label || 'part'}#${k++}`;
      out.push({ id, label: o.name ? `${label}${label ? '·' : ''}${o.name}` : label || id, owner: owner ?? id, hull, y0, y1 });
    }
  });
  return out;
}

// ── 預算：每個景點的面數、繪圖次數、每張毫秒 ──
export const DEFAULT_BUDGET = { tris: 1500000, calls: 1500, frameMs: 33 };

/** 景點的預算：scene-budget.json 的 default 疊上該景點的覆寫 */
export function budgetFor(cfg, key) { return { ...DEFAULT_BUDGET, ...(cfg?.default || {}), ...(cfg?.scenes?.[key] || {}) }; }

/**
 * 量測值 m：{ tris, calls, frameMs? }（frameMs 取中位數；軟體繪圖量不準，可省略）
 * 回傳 qualityCheck 格式 [{ ok: true|false|'warn', label, detail }]；超過預算 = false，超過八成 = warn。
 */
export function budgetCheck(m, budget) {
  const out = [], fmt = n => Math.round(n).toLocaleString('en');
  const rate = (v, max) => v > max ? false : v > max * 0.8 ? 'warn' : true;
  if (m?.tris != null) out.push({ ok: rate(m.tris, budget.tris), label: '面數', detail: `${fmt(m.tris)} / ${fmt(budget.tris)} 三角面（一張畫面，含陰影）` });
  if (m?.calls != null) out.push({ ok: rate(m.calls, budget.calls), label: '繪圖次數', detail: `${fmt(m.calls)} / ${fmt(budget.calls)} 次` });
  if (m?.frameMs != null) out.push({ ok: rate(m.frameMs, budget.frameMs), label: '每張時間', detail: `${m.frameMs.toFixed(1)} / ${budget.frameMs} ms（約 ${Math.round(1000 / Math.max(1, m.frameMs))} 張／秒）` });
  return out;
}

/** 一串每張量測 → 中位數（避免載入當下的尖峰） */
export function median(xs) { const a = xs.filter(Number.isFinite).sort((p, q) => p - q); if (!a.length) return null; const k = a.length >> 1; return a.length % 2 ? a[k] : (a[k - 1] + a[k]) / 2; }
