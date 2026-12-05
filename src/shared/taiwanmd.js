// Taiwan.md 延伸閱讀與指標（資料：public/data/taiwanmd.json，由 tools/taiwanmd/sync.mjs 產生）。
// 年代記、島嶼全景預覽卡、文資卡、3D 場景面板共用（樣式 taiwanmd.css 由使用的頁面引入，這支保持純 JS 好測試）。轉載的只有文章標題、一句摘要與指標數值，一律標出處與授權。

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let cache = null;

/** 載入一次；失敗回傳 null（延伸閱讀只是加分，不擋畫面） */
export function loadTaiwanMd(base = document.baseURI) {
  cache ??= fetch(new URL('data/taiwanmd.json', base)).then(r => r.ok ? r.json() : null).catch(() => null);
  return cache;
}

/** group：'stories'｜'scenes'｜'places'｜'heritage'；回傳 [{ title, url, desc }] */
export function articlesFor(d, group, id) {
  return (d?.[group]?.[id] || []).map(k => d.articles[k]).filter(Boolean);
}

export const shortTitle = t => String(t).replace(/[：:].*$/, '');
export const credit = d => `來自 <a href="${esc(d.site.url)}" target="_blank" rel="noopener">${esc(d.site.name)}</a>（<a href="${esc(d.site.licenseUrl)}" target="_blank" rel="noopener">${esc(d.site.license)}</a>）`;

/**
 * 延伸閱讀區塊。expand：每篇可展開一句摘要（年代記、3D 場景面板）；否則只列連結（地圖上的小卡）。
 */
export function readingHTML(d, list, { expand = false, label = '延伸閱讀' } = {}) {
  if (!d || !list.length) return '';
  const item = a => expand && a.desc
    ? `<details class="tmd-item"><summary>${esc(shortTitle(a.title))}</summary><p>${esc(a.desc)}</p><a href="${esc(a.url)}" target="_blank" rel="noopener" title="${esc(a.title)}">讀全文 ↗</a></details>`
    : `<a class="tmd-link" href="${esc(a.url)}" target="_blank" rel="noopener" title="${esc(a.title)}">${esc(shortTitle(a.title))}</a>`;
  return `<div class="tmd${expand ? ' tmd-x' : ''}"><span class="tmd-h">${esc(label)}</span>${list.map(item).join('')}<small class="tmd-cr">${credit(d)}${expand ? '，摘要轉載自原文' : ''}</small></div>`;
}

// ── 指標 ──
const zhNum = (v, format) => {
  if (format === 'percent') return (Math.round(v * 10) / 10).toString();
  if (format === 'count') {
    if (v >= 1e8) return (Math.round(v / 1e6) / 100).toString() + ' 億';
    if (v >= 1e4) return (Math.round(v / 1e3) / 10).toString() + ' 萬';
  }
  return Number(v).toLocaleString('zh-TW');
};
export function formatIndicator(i) {
  if (i.display) return i.display;
  const n = zhNum(i.value, i.format), u = i.unit || '';
  return u === '%' ? n + '%' : n + (n.endsWith('萬') || n.endsWith('億') ? '' : ' ') + u;
}
export function sparkPath(series, W = 96, H = 26) {
  if (!series || series.length < 2) return '';
  const xs = series.map(p => p[0]), ys = series.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const X = x => 2 + (x - x0) / ((x1 - x0) || 1) * (W - 4), Y = y => H - 2 - (y - y0) / ((y1 - y0) || 1) * (H - 4);
  return series.map((p, k) => (k ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join(' ');
}
export function indicatorsHTML(d, { title = '今天的臺灣' } = {}) {
  const I = d?.indicators; if (!I?.items?.length) return '';
  const card = i => {
    const sp = sparkPath(i.series), yrs = i.series?.length > 1 ? `${i.series[0][0]}–${i.series.at(-1)[0]}` : '';
    return `<li class="tmd-ind"><a href="${esc(i.permalink)}" target="_blank" rel="noopener">
      <small>${esc(i.title)}</small><b>${esc(formatIndicator(i))}</b><em>${esc(i.period)}</em>
      ${sp ? `<svg viewBox="0 0 96 26" aria-label="${esc(yrs)} 趨勢" role="img"><path d="${sp}"/></svg>` : ''}
      <span>${esc(i.insight)}</span></a><small class="tmd-src">原提供：${i.sourceUrl ? `<a href="${esc(i.sourceUrl)}" target="_blank" rel="noopener">${esc(i.agency)}</a>` : esc(i.agency)}</small></li>`;
  };
  return `<section class="tmd-inds" aria-label="${esc(title)}"><h3>${esc(title)}<small>全國指標，對照上面這些地方的今昔</small></h3><ul>${I.items.map(card).join('')}</ul>
    <p class="tmd-cr">整理自 <a href="${esc(I.url)}" target="_blank" rel="noopener">${esc(d.site.name)} ${esc(I.title)}</a>（<a href="${esc(d.site.licenseUrl)}" target="_blank" rel="noopener">${esc(d.site.license)}</a>${I.verifiedAt ? `，${esc(I.verifiedAt)} 核對` : ''}）；各數值依原提供機關的授權（政府資料開放授權條款第 1 版為主），引用請標原機關。</p></section>`;
}
