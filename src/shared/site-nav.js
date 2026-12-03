// 全站主選單（每一頁頁首同一組 <nav class="site-nav">，樣式 site-nav.css，說明 docs/site-nav.md）。
// 這裡只做兩件事：標出目前所在的頁面，以及讓連結帶上「正在看的景點」，跨頁跳轉時不用重新找。
//   3D 街景 → 上次看的 3D 場景（含年代、鏡位）　故事 → 捲動穿越年代的故事頁　全臺地圖 → 飛到這個景點　今昔對照 → 這個景點的對照
// 純函式 navHrefs 可在 Node 測試（tests/site-nav.test.mjs）。

export const NAV_ITEMS = [
  ['scene', '3D 街景', './'],
  ['world', '全臺地圖', './?place=tw'],
  ['compare', '今昔對照', './compare.html'],
  ['chronicle', '年代記', './chronicle.html'],
  ['buildings', '建物', './buildings.html'],
  ['story', '故事', './story.html'],
  ['studio', '片場', './studio.html'],
  ['videos', '影片', './videos.html'],
];
import { enhanceSite } from './site-ui.js';
import { isLearnMode } from '../atlas/layers.js';
const RECENT_KEY = 'twtimes.recent.v1', LAST3D_KEY = 'twtimes.last3d.v1';

/** 依景點 id 與上次的 3D 網址，算出各連結。sceneId、last3d 都可省略。 */
export function navHrefs({ sceneId, last3d } = {}) {
  const id = sceneId ? encodeURIComponent(sceneId) : '';
  return {
    scene: last3d && /^\?place=(?!tw\b)/.test(last3d) ? './' + last3d : './',
    world: id ? './?place=tw&id=' + id : './?place=tw',
    compare: id ? './compare.html?scene=' + id : './compare.html',
    chronicle: './chronicle.html',
    buildings: './buildings.html',
    story: './story.html',
    studio: './studio.html',
    videos: id ? './videos.html?place=' + id : './videos.html',
  };
}

const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
export function recentScene() { try { return JSON.parse(read(RECENT_KEY) || '[]')[0] || null; } catch { return null; } }

/** 3D 頁記下目前網址（全臺立體除外），讓其他頁的「3D 街景」回到同一處 */
export function rememberThreeD(search = location.search) {
  if (/^\?place=(?!tw\b)/.test(search)) try { localStorage.setItem(LAST3D_KEY, search); } catch { }
}

/**
 * current：目前頁面（NAV_ITEMS 的 id）。sceneId：這一頁正在看的景點（省略就用最近看過的）。
 * keep：這一頁自己會更新的連結（例：地圖頁的全臺地圖帶目前縮放），不覆寫。
 */
export function mountSiteNav({ current, sceneId, keep = [] } = {}) {
  const nav = document.querySelector('.site-nav'); if (!nav) return null;
  enhanceSite(); markLearn(nav);
  const update = (id) => {
    const hrefs = navHrefs({ sceneId: id ?? recentScene(), last3d: read(LAST3D_KEY) });
    for (const a of nav.querySelectorAll('a[data-nav]')) {
      const k = a.dataset.nav;
      if (k === current) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      if (k !== current && !keep.includes(k)) a.href = hrefs[k];
    }
  };
  update(sceneId);
  return { update };
}

/** 學習區（?learn=1）：頁首下方掛一條說明，提醒這裡是非商業區、可離開回一般頁面 */
function markLearn(nav) {
  if (!isLearnMode() || document.querySelector('.learn-bar')) return;
  document.body.classList.add('learn-mode');
  const u = new URL(location.href); u.searchParams.delete('learn');
  const bar = document.createElement('div'); bar.className = 'learn-bar'; bar.setAttribute('role', 'note');
  bar.innerHTML = `<span>📚 學習區（非商業）：可疊中研院百年歷史地圖（CC BY-NC），本區不放贊助與委託。</span><a href="./learn.html">學習區說明</a><a href="${u.pathname.replace(/^.*\//, './') + u.search + u.hash}">離開學習區</a>`;
  const head = nav.closest('header') || nav.parentElement; head.after(bar);
}
