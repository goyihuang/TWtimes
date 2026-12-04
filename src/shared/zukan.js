// 圖鑑：建物（buildings.html）、服飾（wardrobe.html）、今昔對照（compare.html）收在同一個主選單項目底下，
// 三頁頂端共用一排分頁，圖鑑首頁（zukan.html）列出三類與「已看過」的收集進度。
// 收集紀錄只存在瀏覽器（localStorage），不上傳。純函式 zukanHrefs、addSeen 可在 Node 測試（tests/zukan.test.mjs）。

export const ZUKAN_TABS = [
  ['home', '總覽', './zukan.html'],
  ['buildings', '建物', './buildings.html'],
  ['wardrobe', '服飾', './wardrobe.html'],
  ['compare', '今昔對照', './compare.html'],
];
export const SEEN_KEY = 'twtimes.zukan.v1';

/** 分頁連結：今昔對照帶上正在看（或最近看過）的景點 */
export function zukanHrefs({ sceneId } = {}) {
  const h = Object.fromEntries(ZUKAN_TABS.map(([k, , href]) => [k, href]));
  if (sceneId) h.compare = './compare.html?scene=' + encodeURIComponent(sceneId);
  return h;
}

/** 在收集紀錄裡加一筆（不重複），回傳新紀錄 */
export function addSeen(store, kind, id) {
  const s = { ...(store || {}) };
  const list = Array.isArray(s[kind]) ? s[kind] : [];
  s[kind] = list.includes(id) ? list : [...list, id];
  return s;
}

function load() { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') || {}; } catch { return {}; } }
export function markSeen(kind, id) {
  if (!id) return;
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(addSeen(load(), kind, id))); } catch { }
}
export function seenIds(kind) { const l = load()[kind]; return Array.isArray(l) ? l : []; }

/** 在頁首下方掛圖鑑分頁列。current：ZUKAN_TABS 的 id。 */
export function mountZukanTabs(current, { sceneId } = {}) {
  const head = document.querySelector('header'); if (!head || document.querySelector('.zk-tabs')) return null;
  const nav = document.createElement('nav');
  nav.className = 'zk-tabs'; nav.setAttribute('aria-label', '圖鑑分類');
  const render = (id) => {
    const h = zukanHrefs({ sceneId: id });
    nav.innerHTML = `<span class="zk-tabs-t">圖鑑</span>` + ZUKAN_TABS.map(([k, label]) =>
      `<a href="${h[k]}" data-zk="${k}"${k === current ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  };
  render(sceneId); head.after(nav);
  return { update: render };
}
