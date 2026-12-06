// 支持者通行證（瀏覽器端）。驗證與簽章在 Cloudflare（functions/api/supporter/*），這裡只存簽好的通行證、看到期日。
//   免費：片場全開，輸出 720p、帶網址浮水印、片長 60 秒
//   支持者：無浮水印（可關）、1080p／1440p／4K、片長 10 分鐘、素材包
// 取得方式：① 每月通行碼（Ko-fi 會員限定貼文、FB 粉專訂閱者限定貼文）② Ko-fi 付款信箱（webhook 自動記錄）
import { kofiHref } from './site-config.js';

export const STORE = 'twtimes.supporter.v1';
const RECHECK = 3 * 86400e3; // 每 3 天跟伺服器確認一次（離線就先照本機到期日）
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** API 位置：Cloudflare Pages 上用同網域；舊 GitHub Pages 站、其他網址呼叫 twtimes.pages.dev */
export function apiBase(host = globalThis.location?.hostname || '') {
  return /(^|\.)twtimes\.pages\.dev$|^localhost$|^127\.0\.0\.1$/.test(host) ? '' : 'https://twtimes.pages.dev';
}
/** 只讀通行證中間那段（不驗簽章，簽章由伺服器驗） */
export function decodePass(token) {
  const m = /^v1\.([\w-]+)\.[\w-]+$/.exec(String(token || '')); if (!m) return null;
  try { const s = atob(m[1].replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((m[1].length + 3) % 4)); const p = JSON.parse(s); return p?.t === 'supporter' && p.exp ? p : null; } catch { return null; }
}
const ls = () => { try { return globalThis.localStorage || null; } catch { return null; } };
/** 目前的通行證（過期或沒有就回 null） */
export function readPass(storage = ls(), now = Date.now()) {
  try { const s = JSON.parse(storage?.getItem(STORE) || 'null'); const p = decodePass(s?.token); return p && p.exp * 1000 > now ? { ...p, token: s.token, checked: s.checked || 0 } : null; } catch { return null; }
}
export const currentTier = (storage, now) => readPass(storage, now) ? 'supporter' : 'free';
const emit = () => globalThis.dispatchEvent?.(new CustomEvent('twtimes:tier', { detail: { tier: currentTier() } }));
export function onTierChange(fn) { globalThis.addEventListener?.('twtimes:tier', e => fn(e.detail.tier)); globalThis.addEventListener?.('storage', e => { if (e.key === STORE) fn(currentTier()); }); }
function save(token) { ls()?.setItem(STORE, JSON.stringify({ token, checked: Date.now() })); emit(); }
export function forgetPass() { ls()?.removeItem(STORE); emit(); }

async function post(path, body) {
  const r = await fetch(apiBase() + '/api/supporter/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let j = {}; try { j = await r.json(); } catch { }
  return { ok: r.ok, status: r.status, ...j };
}
/** 用通行碼或 Ko-fi 信箱換通行證；回 { ok, msg } */
export async function redeem({ code, email }) {
  try {
    const r = await post('redeem', code ? { code } : { email });
    if (!r.ok || !r.token) return { ok: false, msg: r.msg || '暫時連不上，請稍後再試' };
    save(r.token); return { ok: true, exp: r.exp };
  } catch { return { ok: false, msg: '連不上網站伺服器，請確認網路後再試' }; }
}
/** 隔幾天跟伺服器確認通行證還有效（伺服器明確說無效才刪；連不上就照舊） */
export async function revalidate(force = false) {
  const p = readPass(); if (!p) return currentTier();
  if (!force && Date.now() - p.checked < RECHECK) return 'supporter';
  try {
    const r = await post('check', { token: p.token });
    if (r.status === 401) forgetPass(); else if (r.ok) ls()?.setItem(STORE, JSON.stringify({ token: p.token, checked: Date.now() }));
  } catch { }
  return currentTier();
}
/** 站長模式（開發者快速通關）：這台裝置輸入一次站長碼，換一年期站長通行證，存在同一個位置（所以也同時是支持者） */
export const isAdminDevice = (storage, now) => readPass(storage, now)?.via === 'admin';
export const adminToken = () => isAdminDevice() ? readPass().token : null;
export async function adminLogin(code) {
  try {
    const r = await post('admin', { admin: code });
    if (!r.ok || !r.token) return { ok: false, msg: r.msg || '暫時連不上，請稍後再試' };
    save(r.token); return { ok: true, exp: r.exp };
  } catch { return { ok: false, msg: '連不上網站伺服器，請確認網路後再試' }; }
}
/** 素材包清單（連結放在 Cloudflare 後台，不在原始碼） */
export async function fetchPacks() { const p = readPass(); if (!p) return []; try { const r = await post('packs', { token: p.token }); return r.packs || []; } catch { return []; } }

export const PERKS = [['無浮水印', '影片、照片、封面不蓋網址（可自己選要不要留）'], ['高畫質', '1080p、1440p、4K 輸出（免費版 720p）'], ['更長片長', '一支最長 10 分鐘（免費版 60 秒）'], ['專題素材包', '高解析劇照、建物模型、片頭片尾範本'], ['限定故事地圖', '依時間拉出的歷史事件地圖，持續更新，正式公開前先看']];
const fmtDate = (s) => { const d = new Date(s * 1000); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };

/** 支持者方塊：輸入通行碼／Ko-fi 信箱、顯示到期日與素材包。compact 給片場側欄用 */
export function supporterBoxHTML({ compact = false } = {}) {
  const p = readPass(), kofi = kofiHref();
  if (p) return `<div class="spx spx-on"><p class="spx-lead">★ 支持者已解鎖，到 <b>${fmtDate(p.exp)}</b>（${p.via === 'kofi' ? 'Ko-fi 付款' : p.via === 'admin' ? '站長模式' : p.via === 'dev' ? '開發者通行證' : '通行碼'}）。謝謝你！</p>
    <div class="spx-row"><a class="spx-btn" href="./story-map.html">限定故事地圖</a><button type="button" class="spx-btn" data-spx-packs>專題素材包</button><button type="button" class="spx-btn spx-ghost" data-spx-out>在這台裝置登出</button></div><div data-spx-list></div></div>`;
  return `<div class="spx"><p class="spx-lead">${compact ? '免費版：720p、左上角網址浮水印、片長 60 秒。' : '片場免費全開；成為支持者另外解鎖：'}</p>
    ${compact ? '' : `<ul class="spx-perks">${PERKS.map(([a, b]) => `<li><b>${a}</b>　${b}</li>`).join('')}</ul>`}
    <p class="spx-how">${kofi ? `在 <a href="${esc(kofi)}" target="_blank" rel="noopener">Ko-fi</a> 加入會員或贊助，` : ''}或是 FB 粉專的訂閱者，到限定貼文拿本月<b>支持者通行碼</b>：</p>
    <form class="spx-form" data-spx-form><input name="v" autocomplete="off" placeholder="通行碼，或 Ko-fi 付款信箱" aria-label="通行碼或 Ko-fi 付款信箱" maxlength="80"><button class="spx-btn">解鎖</button></form>
    <p class="spx-msg" data-spx-msg role="status"></p></div>`;
}
/** 掛上事件；onChange(tier) 解鎖／登出後呼叫 */
export function mountSupporterBox(host, { compact = false, onChange } = {}) {
  if (!host) return;
  const draw = () => { host.innerHTML = supporterBoxHTML({ compact }); wire(); };
  function wire() {
    const f = host.querySelector('[data-spx-form]'), msg = host.querySelector('[data-spx-msg]');
    if (f) f.onsubmit = async (e) => {
      e.preventDefault(); const v = f.v.value.trim(); if (!v) return;
      const btn = f.querySelector('button'); btn.disabled = true; msg.textContent = '確認中…';
      const r = await redeem(v.includes('@') ? { email: v } : { code: v });
      btn.disabled = false;
      if (r.ok) { draw(); onChange?.('supporter'); } else msg.textContent = r.msg;
    };
    const out = host.querySelector('[data-spx-out]'); if (out) out.onclick = () => { forgetPass(); draw(); onChange?.('free'); };
    const pk = host.querySelector('[data-spx-packs]'), list = host.querySelector('[data-spx-list]');
    if (pk) pk.onclick = async () => {
      list.textContent = '讀取中…'; const packs = await fetchPacks();
      list.innerHTML = packs.length ? `<ul class="spx-packs">${packs.map(p => `<li><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)}</a>${p.note ? `<small>${esc(p.note)}</small>` : ''}</li>`).join('')}</ul>` : '<p class="spx-msg">素材包整理中，上架後會在這裡出現。</p>';
    };
  }
  draw();
}

/** 全站下載關卡：支持者直接過；免費版跳出解鎖視窗並回 false。what：要下載的東西（例「照片」） */
export function requireSupporter(what = '這個下載') {
  if (currentTier() === 'supporter') return true;
  if (typeof document === 'undefined') return false;
  let dlg = document.getElementById('spxGate');
  if (!dlg) {
    dlg = document.createElement('dialog'); dlg.id = 'spxGate'; dlg.className = 'spx-gate';
    dlg.innerHTML = `<button type="button" class="spx-x" aria-label="關閉">×</button><h3></h3><p class="spx-gate-lead">網站上都能免費看、免費玩；下載素材是給支持者的感謝。免費版可以下載帶網址浮水印的 720p 短片。</p><div data-spx-host></div>`;
    document.body.append(dlg);
    dlg.querySelector('.spx-x').onclick = () => dlg.close();
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  }
  dlg.querySelector('h3').textContent = `★ ${what}是支持者功能`;
  mountSupporterBox(dlg.querySelector('[data-spx-host]'), { onChange: (t) => { if (t === 'supporter') setTimeout(() => dlg.close(), 900); } });
  dlg.showModal?.() ?? dlg.setAttribute('open', '');
  return false;
}

/** 免費版：網站上的圖片、3D 畫面、影片不給右鍵另存、不給拖曳（只擋一般操作，不是真的防盜） */
export function guardSaving(root = globalThis.document) {
  if (!root || root.__spxGuard) return; root.__spxGuard = true;
  const media = (el) => el?.closest?.('img,canvas,video,picture,svg image');
  root.addEventListener('contextmenu', (e) => { if (currentTier() !== 'supporter' && media(e.target)) e.preventDefault(); });
  root.addEventListener('dragstart', (e) => { if (currentTier() !== 'supporter' && media(e.target)) e.preventDefault(); });
}

/** 網址帶 #pass=<通行證>（開發者通行證連結）：存起來、把網址上的通行證拿掉。回 true 表示剛存了一張 */
export function takePassFromUrl(loc = globalThis.location, storage = ls()) {
  const m = /[#&?]pass=(v1\.[\w-]+\.[\w-]+)/.exec((loc?.hash || '') + '&' + (loc?.search || ''));
  if (!m || !decodePass(m[1]) || !storage) return false;
  storage.setItem(STORE, JSON.stringify({ token: m[1], checked: 0 }));   // checked 0：下次開頁就跟伺服器驗一次
  try { globalThis.history?.replaceState(null, '', loc.pathname + loc.search.replace(/[?&]pass=[^&]*/, '').replace(/^&/, '?') + loc.hash.replace(/#?&?pass=[^&]*/, '')); } catch { }
  emit(); return true;
}
takePassFromUrl();

// 給非模組腳本（public/app.js）用
if (typeof globalThis !== 'undefined') globalThis.twtimesRequireSupporter = requireSupporter;
