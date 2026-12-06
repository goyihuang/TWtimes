// 專題製作花絮（making.html?topic=…）：支持者限定。內容放在 Cloudflare KV，經 /api/supporter/making 拿；網站原始碼裡沒有花絮文字和圖。
import { mountSiteNav } from '../shared/site-nav.js';
import { readPass, revalidate, mountSupporterBox, apiBase, isAdminDevice, adminToken, adminLogin } from '../shared/supporter.js';

mountSiteNav({ current: 'chronicle' });
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const topic = (new URLSearchParams(location.search).get('topic') || 'taipei-1947').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
const api = (body) => fetch(apiBase() + '/api/supporter/making', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  .then(async r => ({ status: r.status, ...(await r.json().catch(() => ({}))) }));

async function show() {
  const gate = $('gate'), list = $('entries');
  await revalidate();
  const p = readPass();
  if (!p) {
    list.innerHTML = '';
    gate.hidden = false;
    mountSupporterBox(gate, { onChange: t => t === 'supporter' && show() });
    return;
  }
  gate.hidden = true;
  list.innerHTML = '<p class="mk-empty">讀取中…</p>';
  let doc;
  try { doc = await api({ token: p.token, topic }); } catch { list.innerHTML = '<p class="mk-empty">連不上網站伺服器，請稍後再試。</p>'; return; }
  if (doc.status === 401) { list.innerHTML = '<p class="mk-empty">通行證過期了，請重新解鎖。</p>'; gate.hidden = false; mountSupporterBox(gate, { onChange: t => t === 'supporter' && show() }); return; }
  if (!doc.entries) { list.innerHTML = `<p class="mk-empty">${esc(doc.msg || '花絮整理中，上架後會在這裡出現。')}</p>`; return; }
  $('title').textContent = doc.title; if (doc.intro) $('intro').textContent = doc.intro;
  document.title = `${doc.title}（支持者限定）｜今昔街影`;
  list.innerHTML = doc.entries.map(e => `<article class="mk-entry">${e.date ? `<time>${esc(e.date)}</time>` : ''}<h2>${esc(e.title)}</h2>
    ${String(e.text || '').split(/\n{2,}/).map(t => `<p>${esc(t)}</p>`).join('')}
    ${e.imgs.length ? `<div class="mk-imgs">${e.imgs.map(n => `<img data-img="${n}" alt="${esc(e.title)}">`).join('')}</div>` : ''}</article>`).join('');
  // 圖片一張一張拿（KV 一個鍵一張），捲到附近才載
  const io = new IntersectionObserver(es => es.forEach(async x => {
    if (!x.isIntersecting) return; io.unobserve(x.target);
    const r = await api({ token: p.token, topic, img: Number(x.target.dataset.img) }).catch(() => ({}));
    if (r.data) x.target.src = r.data;
  }), { rootMargin: '600px' });
  list.querySelectorAll('img[data-img]').forEach(i => io.observe(i));
}
$('entries').addEventListener('click', e => {
  const img = e.target.closest('img[src]'); if (!img) return;
  const lb = $('lightbox'); lb.querySelector('img').src = img.src; lb.showModal();
});
$('lightbox').addEventListener('click', () => $('lightbox').close());

function adminUI() {
  const on = isAdminDevice();
  $('adminLogin').hidden = on; $('adminOn').hidden = !on;
  if (on || location.hash === '#admin') $('admin').open = true;
}
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault(); const msg = $('upMsg'); msg.textContent = '確認中…';
  const r = await adminLogin(e.target.admin.value.trim());
  msg.textContent = r.ok ? '已記住這台裝置。' : r.msg;
  if (r.ok) { adminUI(); show(); }
});
$('upForm').addEventListener('submit', async e => {
  e.preventDefault(); const msg = $('upMsg');
  const file = e.target.file.files[0]; if (!file) return;
  msg.textContent = '上傳中…';
  try {
    const pack = JSON.parse(await file.text());
    const r = await api({ adminToken: adminToken(), topic, pack });
    msg.textContent = r.ok ? `完成：${r.entries} 則、${r.images} 張圖。` : (r.msg || '上傳失敗');
    if (r.ok) show();
  } catch { msg.textContent = '檔案不是花絮包 JSON'; }
});
adminUI();
show();
