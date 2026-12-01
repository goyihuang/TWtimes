// 側欄可收合區塊：記住每一區的開合（localStorage twtimes.panel.v1），預設只展開「場景」。
// 區塊裡的內容都被隱藏時（例：場景沒有片場參數也沒有印章），整個區塊一起藏起來。
const KEY = 'twtimes.panel.v1';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
export function rememberSections(host) {
  const saved = read();
  for (const d of host.querySelectorAll('details[data-sec]')) {
    if (d.dataset.sec in saved) d.open = !!saved[d.dataset.sec];
    // 手機：今昔數字預設收起，側欄不會拉得很長（使用者自己打開過就照記住的）
    else if (d.dataset.sec === 'stats' && matchMedia('(max-width: 620px)').matches) d.open = false;
    d.addEventListener('toggle', () => { const s = read(); s[d.dataset.sec] = d.open; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { } });
  }
  // 內容變動後檢查空區塊
  const check = () => { for (const d of host.querySelectorAll('details[data-sec]')) { const kids = [...d.children].filter(n => n.tagName !== 'SUMMARY'), h = kids.length > 0 && kids.every(n => n.hidden || (!n.children.length && !n.textContent.trim())); if (d.hidden !== h) d.hidden = h; } };
  new MutationObserver(check).observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
  check();
}
