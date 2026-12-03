// 時光走讀（game.html）的純邏輯：不碰畫面，方便測試。說明見 docs/game.md。
import { makeRng, dailyLuck } from '../shared/seed.js';

export const SAVE_KEY = 'tw-game-v1';

/** 點擊位置（0–1 比例）落在哪個找不同的框；多個框重疊時取面積最小的；pad 是手指容錯 */
export function hitSpot(spots, x, y, pad = 0.015) {
  let best = null, area = Infinity;
  for (const s of spots) {
    const [l, t, w, h] = s.rect;
    if (x >= l - pad && x <= l + w + pad && y >= t - pad && y <= t + h + pad && w * h < area) { best = s; area = w * h; }
  }
  return best;
}

/** 關卡資料檢查（測試與載入時用）：回傳錯誤訊息陣列 */
export function validateLevel(d) {
  const err = [];
  if (!d?.id || !d.name) err.push('缺 id 或 name');
  const guides = new Set((d.guides || []).map(g => g.id));
  for (const df of d.diffs || []) {
    if (!df.fromImg || !df.toImg) err.push(`${df.id}: 缺圖片`);
    if (!(df.spots?.length >= 3)) err.push(`${df.id}: 至少 3 個不同處`);
    const ids = new Set();
    for (const s of df.spots || []) {
      if (ids.has(s.id)) err.push(`${df.id}.${s.id}: id 重複`); ids.add(s.id);
      const r = s.rect;
      if (!(Array.isArray(r) && r.length === 4 && r.every(Number.isFinite) && r[0] >= 0 && r[1] >= 0 && r[2] > 0 && r[3] > 0 && r[0] + r[2] <= 1.001 && r[1] + r[3] <= 1.001)) err.push(`${df.id}.${s.id}: rect 要在 0–1 之間`);
      if (!s.say) err.push(`${df.id}.${s.id}: 缺說明`);
    }
  }
  const q = d.quiz;
  if (q) {
    if (q.host && !guides.has(q.host)) err.push(`quiz.host ${q.host} 不在 guides`);
    for (const [i, it] of (q.items || []).entries()) {
      if (!(it.options?.length >= 2 && Number.isInteger(it.answer) && it.answer >= 0 && it.answer < it.options.length)) err.push(`quiz[${i}]: 答案超出選項`);
      if (!it.source) err.push(`quiz[${i}]: 缺出處`);
    }
    if (!(q.pass > 0 && q.pass <= (q.items || []).length)) err.push('quiz.pass 不合理');
  }
  return err;
}

/** 這個地點可以做的任務（今日任務從這裡挑） */
export function taskList(d) {
  return [
    ...(d.diffs || []).map(x => ({ type: 'diff', id: x.id, title: `找不同：${x.title}` })),
    ...(d.quiz ? [{ type: 'quiz', id: d.quiz.id, title: '答對時代人物的問題' }] : []),
    ...(d.hunt ? [{ type: 'hunt', id: 'hunt', title: d.hunt.title }] : []),
  ];
}

/** 今日任務與今日嚮導：同一天每個人都一樣（日期種子），換一天就不同 */
export function today(d, date = new Date()) {
  const luck = dailyLuck(date), rng = makeRng('game|' + d.id + '|' + luck);
  const tasks = taskList(d), guides = d.guides || [];
  return { luck, task: tasks[Math.floor(rng() * tasks.length)] || null, guide: guides[Math.floor(rng() * guides.length)] || null, line: Math.floor(rng() * 3) };
}

/** 存檔：{ done: { 任務id: 時間 }, days: { YYYYMMDD: 任務id } } */
export function loadSave(store = globalThis.localStorage) {
  try { const v = JSON.parse(store?.getItem(SAVE_KEY) || '{}'); return { done: v.done || {}, days: v.days || {} }; } catch { return { done: {}, days: {} }; }
}
export function markDone(id, { daily = null, store = globalThis.localStorage, now = Date.now() } = {}) {
  const s = loadSave(store); const fresh = !s.done[id];
  if (fresh) s.done[id] = now;
  if (daily) s.days[daily] ||= id;
  try { store?.setItem(SAVE_KEY, JSON.stringify(s)); } catch { }
  return fresh;
}

/** 連續幾天完成今日任務（含今天；今天還沒做就從昨天算） */
export function streak(days, date = new Date()) {
  const d = new Date(date); let n = 0;
  if (!days[dailyLuck(d)]) d.setDate(d.getDate() - 1);
  while (days[dailyLuck(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/** 問答計分 */
export const score = (items, picks) => items.reduce((n, it, i) => n + (picks[i] === it.answer ? 1 : 0), 0);

/** 年代 id → 顯示用文字 */
export const eraLabel = y => (!/^\d{4}$/.test(y) ? y : +y >= 2020 ? '今天' : +y < 2000 && +y % 10 === 0 ? y + ' 年代' : y + ' 年');
