// 產生全站頁首主選單的 HTML，寫進每一頁的 <!-- site-nav --> … <!-- /site-nav --> 之間。
// 改選單項目：改 src/shared/site-nav.js 的 NAV_ITEMS 與這裡的圖示，再執行 node tools/site/nav-html.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { NAV_ITEMS } from '../../src/shared/site-nav.js';
const ICON = {
  scene: '<path d="M12 3 3 8v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8"/>',
  world: '<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>',
  compare: '<path d="M12 3v18M4 5h16v14H4z"/><path d="m8 10-2 2 2 2m8-4 2 2-2 2"/>',
  chronicle: '<path d="M3 4h7l2 2 2-2h7v15h-7l-2 2-2-2H3zM12 6v14"/>',
  buildings: '<path d="M4 21V9l5-4 5 4v12M14 21V12h6v9M3 21h18M7 12h4M7 16h4"/>',
  story: '<path d="M5 3h11l3 3v15H5z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  studio: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="3.7"/>',
  videos: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>',
};
const TITLE = {
  scene: '3D 今昔街景：同一個鏡位拖曳時間軸看百年變化',
  world: '全臺地圖：立體地景上搜尋景點、疊百年歷史地圖，可切換平面地圖',
  compare: '今昔對照：同一鏡位的不同年代，滑動或並排比較',
  chronicle: '臺灣年代記：從史前到今天的故事，每則可進入對應的 3D 場景',
  buildings: '建物檢視器：每棟建物 360° 旋轉、切換年代、看出處與考證，一鍵進街景或片場',
  story: '故事：往下捲，鏡頭從高空降到景點前，一路經過每個年代',
  studio: '今昔片場：用各年代建物搭景、設定運鏡與天氣日夜，錄成影片',
  videos: 'AI 想像影片：果一ai想的音樂 MV 與今昔影片，每支都能跳到對應的 3D 場景',
};
const ID = { scene: 'navScene', world: 'navWorld', compare: 'navCompare', chronicle: 'navChronicle', buildings: 'navBuildings', story: 'navStory', studio: 'navStudio', videos: 'navVideos' };
export const navHTML = (idOverrides = {}) => `<nav class="site-nav" aria-label="主選單">${NAV_ITEMS.map(([k, label, href]) =>
  `<a data-nav="${k}" id="${idOverrides[k] || ID[k]}" href="${href}" title="${TITLE[k]}"><svg aria-hidden="true" viewBox="0 0 24 24">${ICON[k]}</svg>${label}</a>`).join('')}</nav>`;
export const brandHTML = `<a href="./" class="site-brand" title="回今昔街影首頁"><span class="site-mark" aria-hidden="true">街</span><span>今昔街影<small>FORMOSA STREET ATLAS</small></span></a>`;

const PAGES = { 'index.html': {}, 'map.html': { world: 'to3d' }, 'chronicle.html': {}, 'compare.html': {}, 'studio.html': {}, 'buildings.html': {}, 'about.html': {}, 'videos.html': {}, 'story.html': {}, 'learn.html': {}, 'terms.html': {}, 'wardrobe.html': {} };
if (process.argv[1]?.endsWith('nav-html.mjs')) {
  for (const [file, ids] of Object.entries(PAGES)) {
    const s = readFileSync(file, 'utf8');
    const out = s.replace(/<!-- site-nav -->[\s\S]*?<!-- \/site-nav -->/, `<!-- site-nav -->${brandHTML}${navHTML(ids)}<!-- /site-nav -->`);
    if (out === s && !s.includes('<!-- site-nav -->')) console.warn('沒有 <!-- site-nav --> 標記：', file);
    writeFileSync(file, out);
  }
}
