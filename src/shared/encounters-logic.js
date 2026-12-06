// 3D 場景偶遇泡泡的純邏輯（Node 可測）；畫面在 encounters.js。說明 docs/encounters.md。
import { eraYear } from './wonders.js';

export const SEEN_KEY = 'twtimes.encounter.v1';
export const eraYearOf = e => eraYear(e);

/** 泡泡的世界座標：[x,y,z]、"wonder:<章 id>"（wonders.json 那個章的圖項位置）、"focus"（一進場鏡頭看的地方）；lift 往上抬 */
export function resolveAnchor(b, wplace = {}, focus = null) {
  let p = null;
  if (Array.isArray(b.at)) p = b.at.length === 3 ? [...b.at] : [b.at[0], 0, b.at[1]];
  else if (b.at === 'focus' && focus) p = [...focus];
  else if (typeof b.at === 'string' && b.at.startsWith('wonder:')) {
    const id = b.at.slice(7), it = (wplace.items || []).find(x => x.stamp === id);
    const q = it && (it.at || it.spots?.[0] || it.from || it.points?.[0] || it.path?.[0]);
    if (q) p = q.length === 3 ? [...q] : [q[0], 0, q[1]];
  }
  if (p && b.lift) p[1] += b.lift;
  return p;
}

/** 現在可以冒這個泡泡嗎：年代、今天沒點過、章還沒蓋、任務還沒做、沒有接過同一個任務 */
export function eligible(b, { year = 2026, stamps = {}, game = {}, quests = [], companions = [], seen = {} } = {}) {
  if (b.years && (year < b.years[0] || year > b.years[1])) return false;
  if (seen[b.id]) return false;
  if (quests.some(q => q.id === 'enc-' + b.id)) return false;
  if (b.kind === 'find') return !!b.stamp && !stamps[b.stamp];
  if (b.kind === 'task') { const id = String(b.game || '').split(':')[1]; return !!id && !game[id]; }
  if (b.kind === 'char') return companions.some(c => c.id === b.char);
  return true;
}

const day = (d = new Date()) => d.toLocaleDateString('sv', { timeZone: 'Asia/Taipei' });
/** 今天點過哪些泡泡（點過的今天不再冒） */
export function seenToday(store = globalThis.localStorage, d = new Date()) {
  try { const v = JSON.parse(store?.getItem(SEEN_KEY) || '{}'); return v.day === day(d) ? v.ids || {} : {}; } catch { return {}; }
}
export function markSeen(id, store = globalThis.localStorage, d = new Date()) {
  const ids = { ...seenToday(store, d), [id]: 1 };
  try { store?.setItem(SEEN_KEY, JSON.stringify({ day: day(d), ids })); } catch { }
}

/** 資料檢查（測試用）：回傳錯誤訊息 */
export function validateEncounters(cfg, { wonders = {}, levels = {}, companions = [] } = {}) {
  const err = [], ids = new Set();
  for (const [place, p] of Object.entries(cfg.places || {})) for (const b of p.bubbles || []) {
    const at = `${place}.${b.id}`;
    if (ids.has(b.id)) err.push(at + ': id 重複'); ids.add(b.id);
    if (!['look', 'find', 'task', 'char'].includes(b.kind)) err.push(at + ': kind 不認得');
    if (b.kind !== 'char' && !(b.label && b.title && b.text)) err.push(at + ': 缺 label/title/text');
    if (b.at !== 'focus' && !resolveAnchor(b, wonders[place])) err.push(at + ': 位置找不到');
    if (b.kind === 'find' && !(wonders[place]?.stamps || []).some(s => s.id === b.stamp)) err.push(at + ': 章 ' + b.stamp + ' 不在 wonders.json');
    if (b.kind === 'task') { const [type, id] = String(b.game).split(':'), lv = levels[place]; if (!lv || !(type === 'diff' ? lv.diffs?.some(d => d.id === id) : lv.quiz?.id === id)) err.push(at + ': 任務 ' + b.game + ' 不在關卡裡'); }
    if (b.kind === 'char' && !companions.some(c => c.id === b.char)) err.push(at + ': 角色 ' + b.char + ' 不在 companions.json');
    if (b.kind === 'look' && !b.compare && !b.era) err.push(at + ': look 要有 compare 或 era');
  }
  return err;
}
