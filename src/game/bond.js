// 時光走讀：角色互動的純邏輯（出沒、好感、背包、禮物）。不碰畫面，可在 Node 測試（tests/game-bond.test.mjs）。
// 資料：public/data/game/companions.json；存檔：localStorage 'tw-bond-v1'（只在這台裝置）。
import { makeRng, dailyLuck } from '../shared/seed.js';

export const BOND_KEY = 'tw-bond-v1';

const blank = () => ({ c: {}, bag: {}, daily: {} });
const cOf = (s, id) => (s.c[id] ||= { pts: 0, met: {}, once: {}, given: [], seen: 0 });

export function loadBond(store = globalThis.localStorage) {
  try { const v = JSON.parse(store?.getItem(BOND_KEY) || 'null'); return v && v.c ? { ...blank(), ...v } : blank(); } catch { return blank(); }
}
export function saveBond(s, store = globalThis.localStorage) { try { store?.setItem(BOND_KEY, JSON.stringify(s)); } catch { } return s; }

/** 好感點數 → 等級（0＝還沒見過）；cap：這一期開放到幾級 */
export function levelOf(data, pts, cap = data.maxLevel || 5) {
  let lv = 0; for (const L of data.levels) if (pts >= L.need && L.lv <= cap) lv = L.lv;
  return lv;
}
/** 到下一級的進度：{ lv, next, need, have, ratio }；已到這一期上限時 next 為 null */
export function progress(data, pts) {
  const lv = levelOf(data, pts), cur = data.levels.find(L => L.lv === lv), nxt = data.levels.find(L => L.lv === lv + 1);
  const open = nxt && nxt.lv <= (data.maxLevel || 5);
  const base = cur ? cur.need : 0;
  return { lv, next: open ? nxt : null, have: pts, need: open ? nxt.need : base, ratio: open ? Math.min(1, (pts - base) / (nxt.need - base)) : 1 };
}

/** 今天她在不在、在哪：同一天每個人都一樣（日期種子），沒出現回傳 null */
export function encounter(comp, date = new Date()) {
  const rng = makeRng('meet|' + comp.id + '|' + dailyLuck(date));
  if (rng() >= (comp.chance ?? 0.5)) return null;
  return comp.spots[Math.floor(rng() * comp.spots.length)] || null;
}

/** 今天要說的話：依等級挑一段（同一天同一段） */
export function pickTalk(comp, lv, date = new Date()) {
  const pool = comp.talks[String(Math.max(1, Math.min(3, lv || 1)))] || [];
  return pool[Math.floor(makeRng('talk|' + comp.id + '|' + dailyLuck(date))() * pool.length)] || null;
}

/** 加好感：kind 是 points 的鍵；每種每天只算一次（送禮也是一天一次）。回傳實際加的分數 */
export function addPoints(data, s, id, kind, { date = new Date(), amount = null } = {}) {
  const c = cOf(s, id), day = dailyLuck(date), key = kind + '|' + day;
  if (c.once[key]) return 0;
  const n = amount ?? data.points[kind] ?? 0;
  c.once[key] = n; c.pts += n;
  if (kind === 'meet' || kind === 'findHidden') c.met[day] = 1;
  // 只留最近 60 天的每日紀錄
  const keys = Object.keys(c.once); if (keys.length > 300) for (const k of keys.sort((a, b) => a.split('|')[1] - b.split('|')[1]).slice(0, keys.length - 300)) delete c.once[k];
  return n;
}
export const metToday = (s, id, date = new Date()) => !!s.c[id]?.met?.[dailyLuck(date)];
export const pointsOf = (s, id) => s.c[id]?.pts || 0;

/** 每天第一次打開送一件年代小物；完成任務另得一件。回傳得到的物品 id 或 null */
export function dailyItem(data, s, reason = 'login', date = new Date()) {
  const day = dailyLuck(date), key = reason + '|' + day;
  if (s.daily[key]) return null;
  const rng = makeRng('item|' + reason + '|' + day), it = data.items[Math.floor(rng() * data.items.length)];
  s.daily[key] = it.id; s.bag[it.id] = (s.bag[it.id] || 0) + 1;
  return it.id;
}

/** 送禮：從背包拿走一件，依喜好加分（喜歡 giftLiked、不喜歡 0、其他 gift）；今天送過回傳 null */
export function giveGift(data, s, comp, itemId, date = new Date()) {
  if (!(s.bag[itemId] > 0)) return null;
  const c = cOf(s, comp.id), key = 'gift|' + dailyLuck(date);
  if (c.once[key] != null) return null;
  const mood = comp.likes.includes(itemId) ? 'liked' : comp.dislikes?.includes(itemId) ? 'meh' : 'ok';
  const n = mood === 'liked' ? data.points.giftLiked : mood === 'meh' ? 0 : data.points.gift;
  s.bag[itemId]--; if (!s.bag[itemId]) delete s.bag[itemId];
  c.once[key] = n; c.pts += n; c.given.push(itemId);
  return { mood, points: n };
}

/** 她回送的東西：已解鎖的（依等級） */
export const returnsFor = (comp, lv) => (comp.returns || []).filter(r => r.lv <= lv);
/** 她的家：解鎖了沒、目前是哪個階段 */
export function homeStage(comp, lv) {
  const st = (comp.home?.stages || []).filter(x => x.lv <= lv);
  return st.length ? st[st.length - 1] : null;
}

/** 資料檢查 */
export function validateCompanions(data, { diffIds = [], castIds = [] } = {}) {
  const err = [], items = new Set(data.items.map(i => i.id));
  if (!data.levels?.length || data.levels.some((L, i) => i && L.need <= data.levels[i - 1].need)) err.push('levels 的 need 要遞增');
  for (const c of data.companions) {
    if (castIds.length && !castIds.includes(c.cast)) err.push(`${c.id}: cast ${c.cast} 不在 cast.json`);
    for (const k of ['stand', 'face', 'name', 'about']) if (!c[k]) err.push(`${c.id}: 缺 ${k}`);
    for (const sp of c.spots) if (sp.where === 'diff' && diffIds.length && !diffIds.includes(sp.diff)) err.push(`${c.id}: 找不同 ${sp.diff} 不存在`);
    for (const i of [...c.likes, ...(c.dislikes || [])]) if (!items.has(i)) err.push(`${c.id}: 禮物 ${i} 不存在`);
    for (const lv of ['1', '2', '3']) {
      if (!(c.talks[lv]?.length >= 2)) err.push(`${c.id}: 第 ${lv} 級對話太少`);
      for (const t of c.talks[lv] || []) if (!t.say?.length || !t.ask || !(t.opts?.length >= 2) || t.opts.some(o => !o.t || !o.r)) err.push(`${c.id}: 第 ${lv} 級有對話缺欄位`);
    }
    if (c.bond === 'romance' && /^\d+ 歲$/.test(c.age) && parseInt(c.age, 10) < 18) err.push(`${c.id}: 未成年角色不能有戀愛線`);
  }
  return err;
}
