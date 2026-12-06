// 印章帖：在場景裡不經意找到的東西會悄悄蓋一枚章（不跳視窗）。
// 紀錄存在這個瀏覽器（localStorage tw-stamps-v1），全站共用。
// 一個地點的章蓋齊了，就解鎖那裡的「祭典之夜」（燈籠全亮、夜空放煙火）。

const KEY = 'tw-stamps-v1';
const esc = s => String(s ?? '').replace(/[&<>"']/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[k]));

export function loadStamps(store = globalThis.localStorage) {
  try { const v = JSON.parse(store?.getItem(KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}
/** 蓋章；回傳 true 表示這次是新蓋的 */
export function award(id, place, store = globalThis.localStorage) {
  const all = loadStamps(store); if (all[id]) return false;
  all[id] = { t: Date.now(), place };
  try { store?.setItem(KEY, JSON.stringify(all)); } catch { }
  // 同一頁的其他地方（3D 現場任務 scene-games.js）要知道剛蓋了章
  try { globalThis.dispatchEvent?.(new CustomEvent('tw-stamp', { detail: { id, place } })); } catch { }
  return true;
}
export const hasStamp = (id, store) => !!loadStamps(store)[id];
/** 這個地點蓋了幾枚／共幾枚 */
export function progress(list, store) { const all = loadStamps(store); const got = list.filter(s => all[s.id]).length; return { got, total: list.length, done: list.length > 0 && got === list.length }; }

/** 畫面右上角蓋一下章（約 2 秒淡出）；減少動態時只淡入淡出 */
export function sealFlash(viewer, stamp) {
  if (!viewer) return;
  const n = document.createElement('div'); n.className = 'wd-seal'; n.setAttribute('aria-hidden', 'true');
  n.innerHTML = `<b>${esc(stamp.seal || stamp.name?.[0] || '印')}</b><small>${esc(stamp.name)}</small>`;
  viewer.append(n); setTimeout(() => n.remove(), 2600);
}

/** 場景面板裡的印章帖（折疊）：已蓋的是朱印，沒蓋的只給一句提示 */
export function mountStampBook(host, { list, onFestival, festivalOn }) {
  const box = document.createElement('details'); box.className = 'wd-book'; host.append(box);
  function render() {
    const all = loadStamps(), p = progress(list), total = Object.keys(all).length;
    box.hidden = !list.length;
    box.innerHTML = `<summary><span class="wd-dots" aria-hidden="true">${list.map(s => `<i class="${all[s.id] ? 'on' : ''}"></i>`).join('')}</span>印章帖 <b>${p.got}／${p.total}</b></summary>
<div class="wd-grid">${list.map(s => all[s.id]
      ? `<div class="wd-stamp on" title="${esc(new Date(all[s.id].t).toLocaleDateString('zh-TW'))} 蓋章"><b>${esc(s.seal || s.name[0])}</b><span>${esc(s.name)}</span></div>`
      : `<div class="wd-stamp"><b>？</b><span>${esc(s.hint || '還沒找到')}</span></div>`).join('')}</div>
<p class="wd-note">${p.done ? '這裡的章蓋齊了。' : '在畫面裡點點看：鴿子、燈籠、屋簷上的貓……有些只在某個年代出現。'}全站已蓋 ${total} 枚。<a class="wd-game" href="./game.html">到時光走讀還有更多可以收集 →</a></p>
${p.done || festivalOn() ? `<button class="wd-fest" aria-pressed="${festivalOn()}">${festivalOn() ? '結束祭典之夜' : '祭典之夜 🎆'}</button>` : ''}`;
    const b = box.querySelector('.wd-fest'); if (b) b.onclick = () => { onFestival(!festivalOn()); render(); };
  }
  render();
  return { render, el: box, open() { box.open = true; } };
}
