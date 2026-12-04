// 全站共用的小互動（樣式在 site-ui.css，說明 docs/site-ui.md）。由 mountSiteNav 呼叫，每頁只跑一次。
//  1. 主選單與景點列的連結：滑過（或手指按下）就先預先抓下一頁，點下去幾乎立刻換頁。
//     只「預先下載」(prefetch)，不預先執行 3D 頁，避免背景吃顯示卡。省流量模式不做。
//  2. 圖片載入完成才淡入，不會一格一格跳出來。
//  3. 離線快取（public/sw.js＋src/shared/offline.js，docs/offline.md）：註冊 Service Worker、斷線提示、頁尾「離線存檔」。
import { registerOffline } from './offline.js';

const saveData = () => navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType || '');

export function prefetchRules() {
  return { prefetch: [{ where: { and: [{ selector_matches: '.site-nav a, .site-brand, .ss-bar a, .ss-card' }, { not: { selector_matches: '[aria-current]' } }] }, eagerness: 'moderate' }] };
}

function speculate() {
  if (saveData()) return;
  if (HTMLScriptElement.supports?.('speculationrules')) {
    const s = document.createElement('script'); s.type = 'speculationrules';
    s.textContent = JSON.stringify(prefetchRules()); document.head.append(s); return;
  }
  // 舊瀏覽器：滑過才加 <link rel=prefetch>
  const done = new Set();
  const go = (e) => {
    const a = e.target.closest?.('.site-nav a, .site-brand'); if (!a || a.hasAttribute('aria-current')) return;
    const u = new URL(a.href, location.href); if (u.origin !== location.origin || done.has(u.pathname)) return;
    done.add(u.pathname); const l = document.createElement('link'); l.rel = 'prefetch'; l.href = u.pathname; document.head.append(l);
  };
  addEventListener('pointerover', go, { passive: true }); addEventListener('touchstart', go, { passive: true });
}

function fadeImages() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const prep = (img) => {
    if (img.dataset.uiImg || img.complete || img.loading !== 'lazy') return;
    img.dataset.uiImg = '1'; img.classList.add('ui-img');
    const show = () => img.classList.add('is-in');
    img.addEventListener('load', show, { once: true }); img.addEventListener('error', show, { once: true });
  };
  document.querySelectorAll('img[loading="lazy"]').forEach(prep);
  new MutationObserver((list) => {
    for (const m of list) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      if (n.tagName === 'IMG') prep(n); else n.querySelectorAll?.('img[loading="lazy"]').forEach(prep);
    }
  }).observe(document.body, { childList: true, subtree: true });
}

let done = false;
export function enhanceSite() {
  if (done || typeof document === 'undefined') return; done = true;
  speculate(); fadeImages(); registerOffline({ dev: !!import.meta.env?.DEV });
}
