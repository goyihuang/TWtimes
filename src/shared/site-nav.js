// 全站主選單（每一頁頁首同一組 <nav class="site-nav">，樣式 site-nav.css，說明 docs/site-nav.md）。
// 這裡只做兩件事：標出目前所在的頁面，以及讓連結帶上「正在看的景點」，跨頁跳轉時不用重新找。
//   3D 街景 → 上次看的 3D 場景（含年代、鏡位）　島嶼全景 → 飛到這個景點　影片 → 這個景點的影片
//   圖鑑 = 建物、服飾、今昔對照三分頁（分頁列在 zukan.js）；事件簿 = 年代記＋專題兩分頁（chronicle.html?tab=topics；專題含捲動故事 story.html 與訂閱者限定事件地圖 story-map.html）
//   時光走讀 = 小遊戲 game.html（2026-12-06 從頁尾搬進主選單，旁邊標「新」）
// 純函式 navHrefs 可在 Node 測試（tests/site-nav.test.mjs）。

export const NAV_ITEMS = [
  ['scene', '3D 街景', './?place=tainan'],
  ['world', '島嶼全景', './?place=tw'],
  ['zukan', '圖鑑', './zukan.html'],
  ['chronicle', '事件簿', './chronicle.html'],
  ['studio', '片場', './studio.html'],
  ['videos', '影片', './videos.html'],
  ['game', '時光走讀', './game.html'],
];
// 主選單下拉（桌機滑過或用鍵盤↓打開；手機底部分頁列不顯示）：每一項底下的相關頁面，全站功能都能從選單兩步內到達。
// 與首頁四扇門（src/home/home-data.js）同一套分類；新頁面上線記得兩邊都加。
export const NAV_SUB = {
  scene: [['./?place=tainan', '今昔時光', '自建多年代 3D 場景'], ['#places', '去哪走走', '依地區挑一處（Ctrl＋K）'], ['./', '首頁導引', '回到首頁的時光之窗']],
  world: [['./?place=tw', '島嶼全景', '立體臺灣地景與圖層'], ['./?place=tw&fly=drone', '飛行', '開空拍機或小飛機拍照'], ['./map.html', '平面地圖', '輕量版地圖，手機也順'], ['./learn.html', '學習區', '疊中研院百年古地圖']],
  zukan: [['./zukan.html', '建物圖鑑', '各年代建物，看過會點亮'], ['./wardrobe.html', '年代衣櫥', '各年代穿著與 3D 試衣'], ['./compare.html', '今昔對照', '同鏡位滑動比較年代'], ['./buildlog.html', '建造日誌', '地標從方塊一路升級']],
  chronicle: [['./chronicle.html', '臺灣年代記', '從史前到今天的圖文故事'], ['./chronicle.html?tab=topics', '專題', '捲動故事、事件互動地圖'], ['./about.html', '資料年鑑・出處', '重建依據與授權']],
  studio: [['./studio.html', '今昔片場', '搭景、運鏡、剪輯錄影'], ['./about.html#support', '支持者通行證', '4K、無浮水印、素材包']],
  videos: [['./videos.html', '全部影片', '今昔影片與音樂 MV'], ['./story.html?id=changhua-station', '車站系列故事', '每集一站，穿越百年']],
  game: [['./game.html', '時光走讀', '找不同、夜巡、每日任務']],
};
// 主選單旁標「新」的項目；玩過一次（瀏覽器有遊戲存檔）就不再標
// 首頁（./ 不帶參數）是導引頁；「3D 街景」沒有上次紀錄時進這一處（要和 scene-registry.json 的 home.scene 一致，有測試）
export const HOME_3D = './?place=tainan';
export const NAV_NEW = { game: ['tw-game-v1', 'tw-yokai-v1'] };
import { enhanceSite } from './site-ui.js';
import { isLearnMode } from '../atlas/layers.js';
import { SITE } from './site-config.js';
import { mountSiteSearch } from './site-search.js';
import { guardSaving } from './supporter.js';
const RECENT_KEY = 'twtimes.recent.v1', LAST3D_KEY = 'twtimes.last3d.v1';

/** 依景點 id 與上次的 3D 網址，算出各連結。sceneId、last3d 都可省略。 */
export function navHrefs({ sceneId, last3d } = {}) {
  const id = sceneId ? encodeURIComponent(sceneId) : '';
  return {
    scene: last3d && /^\?place=(?!tw\b)/.test(last3d) ? './' + last3d : HOME_3D,
    world: id ? './?place=tw&id=' + id : './?place=tw',
    zukan: './zukan.html',
    chronicle: './chronicle.html',
    studio: './studio.html',
    videos: id ? './videos.html?place=' + id : './videos.html',
    game: './game.html',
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
 * keep：這一頁自己會更新的連結（例：地圖頁的島嶼全景帶目前縮放），不覆寫。
 */
export function mountSiteNav({ current, sceneId, keep = [] } = {}) {
  const nav = document.querySelector('.site-nav'); if (!nav) return null;
  enhanceSite(); markLearn(nav); guardSaving();
  const update = (id) => {
    const hrefs = navHrefs({ sceneId: id ?? recentScene(), last3d: read(LAST3D_KEY) });
    for (const a of nav.querySelectorAll('a[data-nav]')) {
      const k = a.dataset.nav;
      if (k === current) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      if (k !== current && !keep.includes(k)) a.href = hrefs[k];
    }
  };
  update(sceneId);
  for (const [k, keys] of Object.entries(NAV_NEW)) if (keys.some(read)) nav.querySelector(`a[data-nav="${k}"] .nav-new`)?.remove();
  mountNavMenus(nav);
  mountSiteFooter({ current });
  mountSiteSearch({ keys: !['scene', 'world', 'studio'].includes(current) });
  return { update };
}

/**
 * 主選單下拉：一個共用的浮層，滑鼠移到選單項目（或鍵盤在項目上按↓）就列出那一組的相關頁面。
 * 主連結照常可點；觸控裝置與手機分頁列不出現（點了直接換頁）。
 */
function mountNavMenus(nav) {
  if (nav.dataset.menus || !matchMedia('(hover: hover) and (min-width: 641px)').matches) return;
  nav.dataset.menus = '1';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pop = document.createElement('div'); pop.className = 'site-sub'; pop.hidden = true; pop.setAttribute('role', 'menu');
  document.body.append(pop);
  let owner = null, timer = 0;
  const hide = () => { clearTimeout(timer); pop.hidden = true; owner?.removeAttribute('aria-expanded'); owner = null; };
  const later = () => { clearTimeout(timer); timer = setTimeout(hide, 220); };
  const show = (a, focus) => {
    const list = NAV_SUB[a.dataset.nav]; if (!list) return hide();
    clearTimeout(timer); if (owner === a && !pop.hidden) { if (focus) pop.querySelector('a')?.focus(); return; }
    owner?.removeAttribute('aria-expanded'); owner = a; a.setAttribute('aria-expanded', 'true');
    pop.innerHTML = list.map(([h, t, d]) => `<a role="menuitem" href="${esc(h)}"${h === '#places' ? ' data-places' : ''}><b>${esc(t)}</b><span>${esc(d)}</span></a>`).join('');
    pop.classList.toggle('dark', !!nav.closest('.site-dark'));
    pop.hidden = false;
    const r = a.getBoundingClientRect(), w = pop.offsetWidth;
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    pop.style.top = (r.bottom + 6) + 'px';
    if (focus) pop.querySelector('a')?.focus();
  };
  for (const a of nav.querySelectorAll('a[data-nav]')) {
    if (!NAV_SUB[a.dataset.nav]) continue;
    a.setAttribute('aria-haspopup', 'true');
    a.addEventListener('pointerenter', () => { clearTimeout(timer); timer = setTimeout(() => show(a), 120); });
    a.addEventListener('pointerleave', later);
    a.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { e.preventDefault(); show(a, true); } if (e.key === 'Escape') hide(); });
  }
  pop.addEventListener('pointerenter', () => clearTimeout(timer));
  pop.addEventListener('pointerleave', later);
  pop.addEventListener('keydown', e => {
    const items = [...pop.querySelectorAll('a')], i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); i <= 0 ? owner?.focus() : items[i - 1].focus(); }
    if (e.key === 'Escape') { const o = owner; hide(); o?.focus(); }
  });
  pop.addEventListener('focusout', e => { if (!pop.contains(e.relatedTarget)) later(); });
  // 「去哪走走」：在 3D 頁直接打開左側清單，其他頁到 3D 頁打開
  pop.addEventListener('click', e => {
    const a = e.target.closest('a[data-places]'); if (!a) return;
    e.preventDefault(); hide();
    if (window.__switcher?.open) window.__switcher.open(); else location.assign('./?place=tainan&places=1');
  });
  addEventListener('scroll', hide, { passive: true });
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

// ── 全站頁尾：內容頁（圖鑑、年代記、影片、關於…）同一組，底部連到全站其他功能與社群 ──
// 全螢幕操作頁（3D 街景、島嶼全景、片場）不放；頁面自己已有 <footer> 也不放。純函式 footerLinks 可測試。
export const FOOTER_SKIP = ['scene', 'world', 'studio'];
export function footerLinks() {
  return [
    ['./?place=tw', '島嶼全景'], ['./map.html', '平面地圖'], ['./zukan.html', '圖鑑'], ['./chronicle.html', '臺灣年代記'],
    ['./about.html', '資料年鑑・出處'], ['./learn.html', '學習區（古地圖）'], ['./terms.html', '使用條款與授權'],
  ];
}
export function mountSiteFooter({ current } = {}) {
  if (FOOTER_SKIP.includes(current) || document.querySelector('footer, .site-foot') || document.body.dataset.noFooter != null) return null;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f = document.createElement('footer'); f.className = 'site-foot';
  const here = location.pathname.replace(/^.*\//, './');
  f.innerHTML = `<div class="sf-in"><div class="sf-brand"><span class="site-mark" aria-hidden="true">街</span><div><b>${esc(SITE.name)}</b><small>臺灣街景觀測所・同一個鏡位，看百年今昔</small></div></div>
<nav class="sf-links" aria-label="全站連結">${footerLinks().map(([h, l]) => `<a href="${h}"${h === here ? ' aria-current="page"' : ''}>${esc(l)}</a>`).join('')}</nav>
<div class="sf-social">${SITE.social.map(x => `<a href="${esc(x.href)}" target="_blank" rel="noopener">${esc(x.short)}</a>`).join('')}<a href="./about.html#support">支持本站</a></div>
<p class="sf-fine">程式碼 MIT・自製模型與文字 CC BY-NC 4.0・地圖 © OpenStreetMap 貢獻者</p></div>`;
  document.body.append(f);
  mountToTop();
  return f;
}

/** 長頁面（年代記、衣櫥、影片…）捲過兩個畫面高後，右下角出現「回到頂端」 */
function mountToTop() {
  if (document.querySelector('.site-totop')) return;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'site-totop'; b.hidden = true;
  b.setAttribute('aria-label', '回到頂端'); b.title = '回到頂端';
  b.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 19V5m-6 6 6-6 6 6"/></svg>';
  b.onclick = () => scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  document.body.append(b);
  let raf = 0; addEventListener('scroll', () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; b.hidden = scrollY < innerHeight * 2; }); }, { passive: true });
}
