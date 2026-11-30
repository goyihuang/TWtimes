// 片場「自動街景」：依物件之間的鄰接關係自動補上街道細節（構想參考 Little City 依鄰接決定建物的做法）。
//   街屋相鄰排成一列 → 整排騎樓接成同一個深度（亭仔腳連續），門前長出一條人行道緣石，兩端立路燈
//   車站站房前面空著 → 自動鋪一塊站前廣場，兩側種椰子樹
// 純函式（可在 Node 測試）：輸入場景物件與每個物件的平面尺寸，輸出要補上的「自動物件」。
// 座標：公尺，[x, z]；物件正面朝本地 +Z；yaw 是度。

const RAD = Math.PI / 180;
export const SHOP_ASSETS = new Set(['shophouse', 'shop-row']);
export const STATION_RE = /^(taichung-1917|taichung-2016|taipei-station-\d|tainan-1900|tainan-1936|keelung-1908|lm-.*station.*)$/;
export const GROUND_ASSETS = new Set(['plaza', 'road', 'rail', 'paddy', 'water']);

const wrap = d => ((d % 360) + 540) % 360 - 180;
/** 把世界座標 p 換到物件 o 的本地座標（x：沿正面往右，z：往正面前方） */
export function toLocal(o, p) {
  const dx = p[0] - o.at[0], dz = p[1] - o.at[1], a = (o.yaw || 0) * RAD, c = Math.cos(a), s = Math.sin(a);
  return [dx * c - dz * s, dx * s + dz * c];
}
export function toWorld(o, l) {
  const a = (o.yaw || 0) * RAD, c = Math.cos(a), s = Math.sin(a);
  return [o.at[0] + l[0] * c + l[1] * s, o.at[1] - l[0] * s + l[1] * c];
}

/** 街屋的本地尺寸 [面寬, 進深] 與騎樓深度 */
export function shopSize(it) {
  const p = it.params || {};
  if (it.asset === 'shop-row') return { w: (p.count ?? 6) * (p.width ?? 5), d: p.depth ?? 12, arcade: p.arcade ?? 2, era: p.era || 'old' };
  return { w: p.width ?? 5, d: p.depth ?? 12, arcade: p.arcade ?? 2, era: p.era || 'old' };
}

/**
 * items：片場物件 [{ id, asset, at, yaw, params }]
 * sizeOf(it) → [寬, 深]（站房等建物，從模型量；量不到回傳 null）
 * 回傳 { arcade: Map(id → 統一後的騎樓深度), rows: [...], plazas: [...], extras: [{ asset, at, yaw, params, auto }] }
 */
export function autoStreet(items, sizeOf = () => null) {
  const shops = items.filter(it => SHOP_ASSETS.has(it.asset));
  // 1. 找相鄰的街屋：朝向一樣（±8°）、正面對齊（前後差 < 1.5 m）、側邊貼著（間隙 −0.8～1.5 m）
  const parent = new Map(shops.map(s => [s.id, s.id]));
  const find = id => { while (parent.get(id) !== id) { parent.set(id, parent.get(parent.get(id))); id = parent.get(id); } return id; };
  for (let i = 0; i < shops.length; i++) for (let j = i + 1; j < shops.length; j++) {
    const a = shops[i], b = shops[j];
    if (Math.abs(wrap((a.yaw || 0) - (b.yaw || 0))) > 8) continue;
    const A = shopSize(a), B = shopSize(b), [lx, lz] = toLocal(a, b.at);
    const fa = A.d / 2, fb = B.d / 2;   // 正面位置（本地 z）
    if (Math.abs(lz + fb - fa) > 1.5) continue;
    const gap = Math.abs(lx) - (A.w + B.w) / 2;
    if (gap < -0.8 || gap > 1.5) continue;
    parent.set(find(a.id), find(b.id));
  }
  const groups = new Map();
  for (const s of shops) { const r = find(s.id); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(s); }

  const arcade = new Map(), rows = [], extras = [];
  for (const g of groups.values()) {
    if (g.length < 2 && g[0].asset !== 'shop-row') continue;
    const ref = g[0], sizes = g.map(shopSize);
    // 整排騎樓同一個深度：取最深的；全部都沒有騎樓就給 2 m（亭仔腳）
    const depth = Math.max(...sizes.map(s => s.arcade)) || 2;
    if (g.length > 1) for (const s of g) arcade.set(s.id, depth);
    // 整排的範圍（以第一棟的本地座標）
    let x0 = Infinity, x1 = -Infinity, front = -Infinity;
    g.forEach((s, i) => { const [lx, lz] = toLocal(ref, s.at); x0 = Math.min(x0, lx - sizes[i].w / 2); x1 = Math.max(x1, lx + sizes[i].w / 2); front = Math.max(front, lz + sizes[i].d / 2); });
    const len = x1 - x0, mid = (x0 + x1) / 2, curbZ = front + 0.9, old = sizes.filter(s => s.era === 'old').length >= g.length / 2;
    rows.push({ ids: g.map(s => s.id), depth, len, a: toWorld(ref, [x0, front]), b: toWorld(ref, [x1, front]) });
    // 人行道緣石（一條長方塊）
    extras.push({ asset: 'crate', at: toWorld(ref, [mid, curbZ]), yaw: ref.yaw || 0, params: { w: +len.toFixed(2), h: 0.16, d: 1.6, color: old ? '#b9ab90' : '#bdb8ad' }, auto: 'curb' });
    // 路燈：兩端，長的每 15 m 加一盞（單獨一個「整排街屋」物件通常已自己擺了路燈，只補緣石）
    if (g.length < 2) continue;
    const n = Math.max(2, Math.round(len / 15) + 1);
    for (let k = 0; k < n; k++) {
      const x = x0 + 0.6 + (len - 1.2) * (n === 1 ? 0.5 : k / (n - 1));
      extras.push({ asset: 'lamp', at: toWorld(ref, [x, curbZ + 0.5]), yaw: ref.yaw || 0, params: { style: old ? 'showa' : 'modern', h: old ? 4.5 : 7 }, auto: 'lamp' });
    }
  }

  // 2. 站房前面沒有地坪就鋪廣場
  const plazas = [];
  const grounds = items.filter(it => GROUND_ASSETS.has(it.asset));
  for (const st of items.filter(it => STATION_RE.test(it.asset))) {
    const sz = sizeOf(st); if (!sz) continue;
    const [w, d] = sz, pw = Math.max(36, Math.min(160, w * 1.15)), pd = Math.max(24, Math.min(70, w * 0.55));
    const c = toWorld(st, [0, d / 2 + pd / 2 + 1]);
    // 已經有地坪蓋住廣場中心，就不補
    const covered = grounds.some(gd => { const [lx, lz] = toLocal(gd, c), p = gd.params || {}; const gw = p.w ?? p.width ?? 10, gl = p.d ?? p.length ?? 40; return Math.abs(lx) < gw / 2 && Math.abs(lz) < gl / 2; });
    if (covered) continue;
    const old = /1917|1900|1908|station-[12]/.test(st.asset);
    plazas.push({ forId: st.id, at: c, w: pw, d: pd });
    extras.push({ asset: 'plaza', at: c, yaw: st.yaw || 0, params: { w: +pw.toFixed(1), d: +pd.toFixed(1), surface: old ? 'terrazzo' : 'pavers' }, auto: 'plaza' });
    for (const s of [-1, 1]) for (const k of [0.25, 0.75]) extras.push({ asset: 'palm', at: toWorld(st, [s * (pw / 2 - 2), d / 2 + 1 + pd * k]), yaw: 0, params: { scale: 1.3 }, auto: 'palm' });
  }
  return { arcade, rows, plazas, extras };
}
