// 任務收納：在 3D 場景偶遇泡泡（encounters.js）接下的任務，統一收在「今天」面板（2026-12-06 使用者：
// 偶遇角色觸發任務、找東西集章……但還是要有一個統一的每日任務收納介面）。
// 存在這個瀏覽器 localStorage twtimes.quests.v1；完成與否不另外記，直接看印章（tw-stamps-v1）和時光走讀存檔（tw-game-v1）。
// 純函式在上（Node 可測），變動時發 tw-quests 事件讓「今天」重畫。

export const QUEST_KEY = 'twtimes.quests.v1';
const DAY = 864e5, KEEP_DONE = 3 * DAY, KEEP_OPEN = 14 * DAY;

export function loadQuests(store = globalThis.localStorage) {
  try { const v = JSON.parse(store?.getItem(QUEST_KEY) || '{}'); return Array.isArray(v.list) ? v.list : []; } catch { return []; }
}
function save(list, store) {
  try { store?.setItem(QUEST_KEY, JSON.stringify({ list })); } catch { }
  try { globalThis.dispatchEvent?.(new CustomEvent('tw-quests')); } catch { }
  return list;
}

/** 任務完成了沒：q.stamp 看印章、q.task 看時光走讀存檔、q.done 是手動完成時間 */
export const questDone = (q, { stamps = {}, game = {} } = {}) => !!(q.done || (q.stamp && stamps[q.stamp]) || (q.task && game[q.task]));

/** 整理：完成超過 3 天、沒完成超過 14 天的拿掉；未完成的排前面、新的在前 */
export function tidy(list, ctx = {}, now = Date.now()) {
  return list
    .filter(q => questDone(q, ctx) ? now - (q.done || q.t) < KEEP_DONE + KEEP_OPEN : now - q.t < KEEP_OPEN)
    .sort((a, b) => (questDone(a, ctx) - questDone(b, ctx)) || b.t - a.t);
}

/** 接下任務（同 id 不重複）；回傳 true 表示是新的 */
export function addQuest(q, { store = globalThis.localStorage, now = Date.now() } = {}) {
  const list = loadQuests(store);
  if (!q?.id || list.some(x => x.id === q.id)) return false;
  list.unshift({ ...q, t: now });
  save(list.slice(0, 30), store);
  return true;
}
export function finishQuest(id, { store = globalThis.localStorage, now = Date.now() } = {}) {
  const list = loadQuests(store), q = list.find(x => x.id === id); if (!q || q.done) return false;
  q.done = now; save(list, store); return true;
}
export function dropQuest(id, { store = globalThis.localStorage } = {}) {
  save(loadQuests(store).filter(x => x.id !== id), store);
}
