// 夜巡伏魔：純邏輯（Node 可直接測試）。座標、鬼怪擺放、血量、升級、存檔、資料檢查。
// 說明 docs/game.md「夜巡伏魔」；資料 public/data/game/yokai-taipei.json。

// ── 座標：OSM 檔用「微度」整數（相對 origin），這裡換成公尺，x 向東、y 向南（畫面座標） ──
export const ORIGIN = [121.504, 25.0335];                // [lng, lat]，與 data/taipei-city.osm.json 相同
const LAT0 = 25.04;
export const KX = 111320 * Math.cos(LAT0 * Math.PI / 180) * 1e-6;   // 每微度經度幾公尺（約 0.1009）
export const KY = 110574 * 1e-6;                                      // 每微度緯度幾公尺（約 0.1106）

/** 建立投影：clip = [x0, y0, x1, y1]（微度）。回傳 { W, H, fromU(x,y), fromLL(lat,lng) } */
export function makeProj(clip) {
  const [x0, y0, x1, y1] = clip;
  const fromU = (x, y) => [(x - x0) * KX, (y1 - y) * KY];
  return {
    W: (x1 - x0) * KX, H: (y1 - y0) * KY,
    fromU,
    fromLL: (lat, lng) => fromU((lng - ORIGIN[0]) * 1e6, (lat - ORIGIN[1]) * 1e6),
  };
}

// ── 亂數（固定種子：每個人的鬼都藏在同一個地方） ──
export function rng(seed) {
  let s = seed | 0;
  return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// ── 格子：建物不能走、道路附近適合放東西 ──
export const CELL = 2;      // 每格 2 公尺
export function makeGrid(W, H) {
  const gw = Math.ceil(W / CELL), gh = Math.ceil(H / CELL);
  return { gw, gh, block: new Uint8Array(gw * gh), road: new Uint8Array(gw * gh) };
}
export const cellOf = (g, x, y) => { const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); return cx < 0 || cy < 0 || cx >= g.gw || cy >= g.gh ? -1 : cy * g.gw + cx; };
export const blocked = (g, x, y) => { const i = cellOf(g, x, y); return i < 0 || g.block[i] === 1; };
export const onRoad = (g, x, y) => { const i = cellOf(g, x, y); return i >= 0 && g.road[i] === 1 && g.block[i] === 0; };

/** 把多邊形（公尺）塗進格子（掃描線） */
export function fillPoly(g, arr, pts, v = 1) {
  let minY = Infinity, maxY = -Infinity;
  for (const p of pts) { if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1]; }
  const cy0 = Math.max(0, Math.floor(minY / CELL)), cy1 = Math.min(g.gh - 1, Math.floor(maxY / CELL));
  for (let cy = cy0; cy <= cy1; cy++) {
    const y = (cy + 0.5) * CELL, xs = [];
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c0 = Math.max(0, Math.ceil(xs[k] / CELL - 0.5)), c1 = Math.min(g.gw - 1, Math.floor(xs[k + 1] / CELL - 0.5));
      for (let cx = c0; cx <= c1; cx++) arr[cy * g.gw + cx] = v;
    }
  }
}
/** 沿折線塗一條寬 w 公尺的帶子 */
export function strokeLine(g, arr, pts, w, v = 1) {
  const r = w / 2;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(len / CELL));
    for (let k = 0; k <= n; k++) {
      const x = ax + (bx - ax) * k / n, y = ay + (by - ay) * k / n;
      for (let dy = -r; dy <= r; dy += CELL) for (let dx = -r; dx <= r; dx += CELL) {
        if (dx * dx + dy * dy > r * r + 1) continue;
        const c = cellOf(g, x + dx, y + dy); if (c >= 0) arr[c] = v;
      }
    }
  }
}

/** 從 (x,y) 往外找最近一個「可以走」的格子中心（prefer 道路）；找不到回 null */
export function nearestFree(g, x, y, { road = false, maxR = 80 } = {}) {
  const ok = (px, py) => road ? onRoad(g, px, py) : !blocked(g, px, py);
  if (ok(x, y)) return [x, y];
  for (let r = CELL; r <= maxR; r += CELL) {
    const n = Math.max(8, Math.round(2 * Math.PI * r / CELL));
    for (let k = 0; k < n; k++) {
      const a = k / n * Math.PI * 2, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (ok(px, py)) return [px, py];
    }
  }
  return null;
}

/** 擺鬼：地點鬼依資料座標（建物、故事、或 ll），街頭鬼用固定種子撒在道路上、彼此隔開 */
export function placeSpirits(D, { proj, grid, buildings = {}, stories = {} }) {
  const out = [];
  const where = s => s.ll || (s.building && buildings[s.building] && [buildings[s.building].lat, buildings[s.building].lng]) || (s.story && stories[s.story]?.place?.ll);
  for (const s of D.spirits) {
    const ll = where(s); if (!ll) continue;
    const [x, y] = proj.fromLL(ll[0], ll[1]);
    const p = nearestFree(grid, x, y, { road: true, maxR: 60 }) || nearestFree(grid, x, y) || [x, y];
    out.push({ ...s, story: s.story, x: p[0], y: p[1], home: [p[0], p[1]], landmark: true });
  }
  const st = D.street, r = rng(st.seed), kinds = Object.entries(st.kinds).flatMap(([k, n]) => Array(n).fill(k));
  // 種子洗牌
  for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  const used = { fierce: 0, sly: 0, meek: 0 }, margin = 30;
  let tries = 0;
  while (out.length < D.spirits.length + st.count && tries++ < 20000) {
    const x = margin + r() * (proj.W - margin * 2), y = margin + r() * (proj.H - margin * 2);
    if (!onRoad(grid, x, y)) continue;
    const gap = tries < 15000 ? st.spacing : st.spacing / 2;
    if (out.some(o => Math.hypot(o.x - x, o.y - y) < gap)) continue;
    const kind = kinds[out.length - D.spirits.length], names = st.names[kind], n = used[kind]++;
    out.push({ id: `st-${String(out.length - D.spirits.length + 1).padStart(2, '0')}`, name: names[n % names.length] + (n >= names.length ? '二號' : ''), kind, say: st.says[kind][n % st.says[kind].length], x, y, home: [x, y] });
  }
  return out;
}

// ── 血量：用「半滴」當單位，3 滴血 = 6 ──
export const HALF = 1;
export const baseHearts = 3;
export function maxHp(save) { return (baseHearts + (save.perks?.heart || 0) + (save.hearts || 0)) * 2; }
export function hurt(hp) { return Math.max(0, hp - HALF); }
export function heal(hp, amount, max) { return Math.min(max, hp + amount); }

// ── 等級：升到 n 級要累積 15·n·(n+1) 經驗 ──
export const xpFor = n => 15 * n * (n + 1);
export function levelOf(xp) { let n = 0; while (xp >= xpFor(n + 1)) n++; return n + 1; }

/** 目前能力（存檔裡的永久能力 → 數值） */
export function stats(save, D) {
  const p = save.perks || {}, w = D.weapons.find(x => x.id === (save.weapon || 'fu')) || D.weapons[0];
  const gourd = save.gourd ? 1 : 0, compassBox = save.compass ? 1 : 0;
  return {
    maxHp: maxHp(save),
    dmg: (w.dmg || 1) + (p.atk || 0),
    cd: (w.cd || 0.45) * Math.pow(0.85, p.rate || 0),
    shots: w.shots || 1, spread: w.spread || 0.18, pierce: !!w.pierce,
    speed: 9 * (1 + 0.12 * (p.speed || 0)),
    sight: 42 + 14 * (p.sight || 0),
    radar: 220 + 80 * (p.sight || 0),
    suckTime: 1.2 * Math.pow(0.8, (p.suck || 0) + gourd),
    suckRange: 12 + 3 * ((p.suck || 0) + gourd),
    compassMax: 6 * (1 + 0.4 * ((p.compass || 0) + compassBox)),
    coins: (save.weapons || []).includes('coins'),
  };
}

/** 升級時抽三個還沒滿級的能力（固定種子：同一級抽到的一樣） */
export function perkChoices(save, D, level) {
  const r = rng(9973 * level + 7), pool = D.perks.filter(p => (save.perks?.[p.id] || 0) < p.max);
  const out = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  return out;
}

/** 收妖規則：乖乖靈直接收；其他要先打暈 */
export const canCapture = g => !g.caught && (g.kind === 'meek' || g.stun > 0);

// ── 寶箱 ──
export function openChest(save, chest) {
  if (save.chests?.[chest.id]) return null;
  save.chests = { ...(save.chests || {}), [chest.id]: 1 };
  const k = chest.gives;
  if (k === 'heart') save.hearts = (save.hearts || 0) + 1;
  else if (k === 'gourd') save.gourd = 1;
  else if (k === 'compass') save.compass = 1;
  else { save.weapons = [...new Set([...(save.weapons || ['fu']), k])]; if (k !== 'coins') save.weapon = k; }
  return k;
}

// ── 存檔（這台裝置的 localStorage） ──
export const SAVE_KEY = 'tw-yokai-v1';
export const freshSave = () => ({ caught: {}, xp: 0, level: 1, perks: {}, weapons: ['fu'], weapon: 'fu', chests: {}, hearts: 0, cleared: false });
export function loadSave(store = globalThis.localStorage) {
  try { const v = JSON.parse(store?.getItem(SAVE_KEY) || 'null'); return v && typeof v === 'object' ? { ...freshSave(), ...v } : freshSave(); } catch { return freshSave(); }
}
export function writeSave(save, store = globalThis.localStorage) { try { store?.setItem(SAVE_KEY, JSON.stringify(save)); } catch { } }

/** 收服一隻：記錄、加經驗；回傳 { fresh, levelUp } */
export function catchSpirit(save, g, D) {
  if (save.caught[g.id]) return { fresh: false, levelUp: 0 };
  save.caught[g.id] = Date.now();
  const before = levelOf(save.xp);
  save.xp += (D.kinds[g.kind]?.xp || 10) + (g.landmark ? 15 : 0);
  const after = levelOf(save.xp);
  return { fresh: true, levelUp: after - before };
}
export const caughtCount = save => Object.keys(save.caught || {}).length;

// ── 資料檢查 ──
export function validateYokai(D, { buildings = {}, stories = {} } = {}) {
  const err = [], ids = new Set();
  if (!D?.spirits?.length) err.push('沒有地點鬼');
  const kinds = Object.keys(D.kinds || {});
  for (const k of ['fierce', 'sly', 'meek']) if (!kinds.includes(k)) err.push('缺鬼怪種類 ' + k);
  for (const s of D.spirits || []) {
    if (ids.has(s.id)) err.push('重複 id ' + s.id); ids.add(s.id);
    if (!kinds.includes(s.kind)) err.push(`${s.id} 種類不明`);
    if (!s.ll && !(s.building && buildings[s.building])) err.push(`${s.id} 沒有位置（建物 ${s.building || '無'}）`);
    if (s.building && !buildings[s.building]) err.push(`${s.id} 的建物 ${s.building} 不在 buildings.json`);
    if (s.story && !stories[s.story]) err.push(`${s.id} 的故事 ${s.story} 不在 chronicle.json`);
    if (!s.building && !s.story) err.push(`${s.id} 沒有連到地點故事或建物`);
  }
  const st = D.street || {};
  const sum = Object.values(st.kinds || {}).reduce((a, b) => a + b, 0);
  if (sum !== st.count) err.push(`街頭鬼種類加總 ${sum} ≠ ${st.count}`);
  for (const k of Object.keys(st.kinds || {})) if (!st.names?.[k]?.length || !st.says?.[k]?.length) err.push('街頭鬼缺名字或台詞 ' + k);
  if ((D.spirits?.length || 0) + (st.count || 0) < D.goal) err.push('鬼怪總數比過關門檻少');
  if (D.goal < 50) err.push('過關門檻至少 50 隻');
  const wIds = new Set((D.weapons || []).map(w => w.id));
  for (const c of D.chests || []) {
    if (!buildings[c.building]) err.push(`寶箱 ${c.id} 的建物不在 buildings.json`);
    if (!['heart', 'gourd', 'compass'].includes(c.gives) && !wIds.has(c.gives)) err.push(`寶箱 ${c.id} 給的東西不明：${c.gives}`);
  }
  if (!D.fictional) err.push('要標明角色與鬼怪是虛構（fictional: true）');
  return err;
}
