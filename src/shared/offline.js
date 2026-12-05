// 離線快取的頁面端（Service Worker 本體在 public/sw.js，說明 docs/offline.md）。
//  1. 註冊 sw.js（開發模式、?nosw=1、或使用者關掉時不註冊；?nosw=1 會順便解除註冊）
//  2. 斷線時頁面上方出現「離線中」小條，連回來自動收起
//  3. 頁尾「離線存檔」：存下這一頁用到的程式、資料與模型，之後沒網路也能打開；也能一鍵清除
const OFF_KEY = 'tw-sw-off';
const readOff = () => { try { return localStorage.getItem(OFF_KEY) === '1'; } catch { return false; } };

/** 這一頁用到、值得存的本站網址（純函式，測試用）：同網域、非 API、非影片，去重 */
export function sameOriginUrls(entries, origin) {
  const out = new Set();
  for (const e of entries) {
    const name = typeof e === 'string' ? e : e?.name; if (!name) continue;
    let u; try { u = new URL(name); } catch { continue; }
    if (u.origin !== origin || /\/(api|functions)\//.test(u.pathname) || /\.(mp4|webm|mov)$/i.test(u.pathname)) continue;
    u.hash = ''; out.add(u.href);
  }
  return [...out];
}
export const formatMB = (bytes) => bytes >= 1e9 ? (bytes / 1e9).toFixed(1) + ' GB' : Math.max(0.1, bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0) + ' MB';

export function registerOffline({ dev = false } = {}) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  const q = new URLSearchParams(location.search);
  if (q.get('nosw') === '1' || readOff()) { navigator.serviceWorker.getRegistrations?.().then(rs => rs.forEach(r => r.unregister())).catch(() => { }); return null; }
  if (dev || !/^https?:$/.test(location.protocol)) return null;
  // 第一次來的時候，這一頁是在 Service Worker 啟用前載入的，沒經過快取：啟用後把這一頁用到的檔案補存一次，下次離線也開得起來
  const firstVisit = !navigator.serviceWorker.controller;
  const warm = (reg) => { if (!firstVisit || navigator.connection?.saveData) return; const urls = sameOriginUrls([location.href, ...performance.getEntriesByType('resource')], location.origin); (reg.active || reg.waiting || reg.installing)?.postMessage({ type: 'tw-save', urls }); };
  const go = () => navigator.serviceWorker.register(new URL('sw.js', document.baseURI), { scope: './' }).then(() => navigator.serviceWorker.ready).then(warm).catch(err => console.warn('離線快取未啟用', err));
  // 等頁面載完再註冊，不和 3D 場景搶頻寬
  if (document.readyState === 'complete') setTimeout(go, 1500); else addEventListener('load', () => setTimeout(go, 1500), { once: true });
  watchOnline(); mountFooterButton();
  return true;
}

function watchOnline() {
  let bar = null;
  const show = () => {
    if (navigator.onLine) { bar?.remove(); bar = null; return; }
    if (bar) return;
    bar = document.createElement('p'); bar.className = 'tw-offline-bar'; bar.setAttribute('role', 'status');
    bar.textContent = '目前離線：顯示這台裝置存過的內容，3D 街景只看得到之前開過的地點。';
    document.body.append(bar);
  };
  addEventListener('online', show); addEventListener('offline', show); show();
}

async function usage() {
  let n = 0;
  try { for (const name of await caches.keys()) if (/^(tw-sw-|twtimes-)/.test(name)) n += (await (await caches.open(name)).keys()).length; } catch { }
  const est = await navigator.storage?.estimate?.().catch(() => null);
  return { n, bytes: est?.usage || 0 };
}

async function saveThisPage(status) {
  const reg = await navigator.serviceWorker.ready.catch(() => null);
  if (!reg?.active) { status('離線快取還沒啟用，請重新整理一次再試。'); return; }
  const urls = sameOriginUrls([location.href, ...performance.getEntriesByType('resource')], location.origin);
  status(`存下這一頁的 ${urls.length} 個檔案中…`);
  await new Promise((ok) => {
    const on = (e) => { if (e.data?.type === 'tw-saved') { navigator.serviceWorker.removeEventListener('message', on); ok(); } };
    navigator.serviceWorker.addEventListener('message', on); reg.active.postMessage({ type: 'tw-save', urls });
    setTimeout(ok, 60000);
  });
  try { await navigator.storage?.persist?.(); } catch { }
  const u = await usage(); status(`已存好：沒網路時也能打開這一頁（這台裝置共存 ${u.n} 筆，約 ${formatMB(u.bytes)}）。`);
}
async function clearAll(status) {
  const reg = await navigator.serviceWorker.getRegistration().catch(() => null);
  reg?.active?.postMessage({ type: 'tw-clear' });
  try { for (const name of await caches.keys()) if (/^(tw-sw-|twtimes-tiles|twtimes-osm)/.test(name)) await caches.delete(name); } catch { }
  status('已清除這台裝置上的離線存檔（網站設定與我的攝影不受影響）。');
}

function mountFooterButton() {
  const add = () => {
    const host = document.querySelector('.site-foot .sf-fine, footer .foot-links'); if (!host || document.getElementById('twOffline')) return;
    const box = document.createElement('details'); box.id = 'twOffline'; box.className = 'tw-offline';
    box.innerHTML = `<summary title="把這一頁存在這台裝置，沒網路也能打開">離線存檔</summary><div class="tw-offline-pop" role="group" aria-label="離線存檔">
<p>看過的頁面、3D 街區與島嶼全景圖磚會自動存在這台裝置；也可以把目前這一頁完整存下來。</p>
<div class="tw-offline-btns"><button type="button" data-act="save">存下這一頁</button><button type="button" data-act="clear">清除離線存檔</button></div>
<p class="tw-offline-status" aria-live="polite"></p></div>`;
    const status = (t) => { box.querySelector('.tw-offline-status').textContent = t; };
    box.addEventListener('toggle', async () => { if (box.open) { const u = await usage(); status(u.n ? `目前存了 ${u.n} 筆，約 ${formatMB(u.bytes)}。` : '還沒有離線存檔。'); } });
    box.querySelector('[data-act=save]').onclick = () => saveThisPage(status);
    box.querySelector('[data-act=clear]').onclick = () => clearAll(status);
    host.append(box);
  };
  // 頁尾是 mountSiteNav 稍後才加上的
  setTimeout(add, 0); addEventListener('load', add, { once: true });
}
