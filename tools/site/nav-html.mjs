// 產生全站頁首主選單的 HTML，寫進每一頁的 <!-- site-nav --> … <!-- /site-nav --> 之間。
// 改選單項目：改 src/shared/site-nav.js 的 NAV_ITEMS 與這裡的圖示，再執行 node tools/site/nav-html.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { NAV_ITEMS } from '../../src/shared/site-nav.js';
const ICON = {
  scene: '<path d="M12 3 3 8v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8"/>',
  world: '<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>',
  zukan: '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M8 3v18M11 8h6M11 12h6M11 16h4"/>',
  chronicle: '<path d="M3 4h7l2 2 2-2h7v15h-7l-2 2-2-2H3zM12 6v14"/>',
  studio: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="3.7"/>',
  videos: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>',
  game: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v4.5l3 2"/><path d="M4 4l3 3M20 4l-3 3"/>',
};
const TITLE = {
  scene: '3D 今昔街景：同一個鏡位拖曳時間軸看百年變化',
  world: '島嶼全景：立體地景上搜尋景點、疊百年歷史地圖，可切換平面地圖',
  zukan: '圖鑑：建物、服飾、今昔對照分類收集，看過的會點亮',
  chronicle: '事件簿：臺灣年代記（史前到今天的圖文故事）與專題（捲動故事、事件互動地圖）',
  studio: '今昔片場：用各年代建物搭景、設定運鏡與天氣日夜，錄成影片',
  videos: 'AI 想像影片：果一ai想的音樂 MV 與今昔影片，每支都能跳到對應的 3D 場景',
  game: '時光走讀（小遊戲）：找不同、夜巡收服年代殘影、每日任務',
};
const NEW = { game: true };   // 旁邊標「新」（site-nav.js 在玩過之後拿掉）
const ID = { scene: 'navScene', world: 'navWorld', zukan: 'navZukan', chronicle: 'navChronicle', studio: 'navStudio', videos: 'navVideos', game: 'navGame' };
export const navHTML = (idOverrides = {}) => `<nav class="site-nav" aria-label="主選單">${NAV_ITEMS.map(([k, label, href]) =>
  `<a data-nav="${k}" id="${idOverrides[k] || ID[k]}" href="${href}" title="${TITLE[k]}"><svg aria-hidden="true" viewBox="0 0 24 24">${ICON[k]}</svg>${label}${NEW[k] ? '<i class="nav-new" aria-label="新功能">新</i>' : ''}</a>`).join('')}</nav>`;
export const brandHTML = `<a href="./" class="site-brand" title="回今昔街影首頁"><span class="site-mark" aria-hidden="true">街</span><span>今昔街影<small>FORMOSA STREET ATLAS</small></span></a>`;

const PAGES = { 'index.html': {}, 'map.html': { world: 'to3d' }, 'chronicle.html': {}, 'compare.html': {}, 'studio.html': {}, 'buildings.html': {}, 'about.html': {}, 'videos.html': {}, 'story.html': {}, 'learn.html': {}, 'terms.html': {}, 'wardrobe.html': {}, 'zukan.html': {}, 'buildlog.html': {}, 'making.html': {}, 'story-map.html': {} };
if (process.argv[1]?.endsWith('nav-html.mjs')) {
  for (const [file, ids] of Object.entries(PAGES)) {
    const s = readFileSync(file, 'utf8');
    const out = s.replace(/<!-- site-nav -->[\s\S]*?<!-- \/site-nav -->/, `<!-- site-nav -->${brandHTML}${navHTML(ids)}<!-- /site-nav -->`);
    if (out === s && !s.includes('<!-- site-nav -->')) console.warn('沒有 <!-- site-nav --> 標記：', file);
    writeFileSync(file, out);
  }
}
