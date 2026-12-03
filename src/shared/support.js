// 「支持與聯絡」區塊：放進任何頁面的 <div data-support></div>（資料年鑑、影片頁、條款頁）。
//  · Ko-fi 贊助：SITE.kofi 有填才出現
//  · 社群帳號
//  · 聯絡信箱：先顯示「顯示信箱」按鈕，點了才組出 mailto（防爬蟲）
//  · 支持者通行證：輸入每月通行碼或 Ko-fi 付款信箱，解鎖片場無浮水印、高畫質（supporter.js）
//  · 學習區（?learn=1，中研院 CC BY-NC 圖層）不放贊助與委託，整個區塊隱藏
import { SITE, contactEmail, kofiHref } from './site-config.js';
import { isLearnMode } from '../atlas/layers.js';
import { mountSupporterBox } from './supporter.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function supportHTML({ kofi = kofiHref(), compact = false } = {}) {
  return `<div class="sup${compact ? ' sup-compact' : ''}">
    <p class="sup-lead">今昔街影是個人用業餘時間做的免費網站。喜歡的話，追蹤「${esc(SITE.brand)}」或請我喝杯咖啡，就是繼續做下去的動力。</p>
    <div class="sup-row">
      ${kofi ? `<a class="sup-btn sup-kofi" href="${esc(kofi)}" target="_blank" rel="noopener">☕ 在 Ko-fi 贊助</a>` : ''}
      ${SITE.social.map((s) => `<a class="sup-btn" href="${esc(s.href)}" target="_blank" rel="noopener" title="${esc(s.label)}">${esc(s.short)}</a>`).join('')}
      ${SITE.mail?.length ? `<button type="button" class="sup-btn sup-mail" data-mail>✉ 合作與授權洽詢</button>` : ''}
    </div>
    ${compact ? '' : '<div data-spx></div>'}
    <p class="sup-fine">商業使用本站的 3D 模型、影片或畫面，請先來信洽談授權（<a href="./terms.html#license">授權說明</a>）。</p>
  </div>`;
}

export function mountSupport(root = document) {
  const learn = isLearnMode();
  for (const host of root.querySelectorAll('[data-support]')) {
    if (learn) { host.hidden = true; continue; }
    host.innerHTML = supportHTML({ compact: host.dataset.support === 'compact' });
    mountSupporterBox(host.querySelector('[data-spx]'));
  }
  root.addEventListener?.('click', (e) => {
    const b = e.target.closest?.('[data-mail]'); if (!b) return;
    const m = contactEmail(); if (!m) return;
    const a = document.createElement('a'); a.className = b.className; a.href = 'mailto:' + m + '?subject=' + encodeURIComponent('今昔街影 合作／授權洽詢');
    a.textContent = '✉ ' + m; b.replaceWith(a); a.focus();
  });
}
