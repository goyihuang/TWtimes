// AI 想像影片頁：果一ai想的 YouTube 影片牆，依類型、3D 景點篩選，點了在頁面內播放，並可跳到對應的 3D 場景。
// 資料：public/data/videos.json（tools/youtube/sync.mjs 每天更新）＋ scene-registry.json（景點名稱與 3D 網址）。
// 網址：?place=景點id 篩選、?v=影片id 直接開播放器、?kind=mv|video|short。
import { mountSiteNav } from '../shared/site-nav.js';
import { mountSupport } from '../shared/support.js';
import { CHANNEL, thumbURL, embedURL, watchURL, fmtDuration, videosForScene } from '../shared/videos.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[k]));
const KIND = { mv: '音樂 MV', video: '今昔影片', short: '短片' };
const q = new URLSearchParams(location.search);

const [{ videos = [] }, { scenes = [] }] = await Promise.all([
  fetch('data/videos.json').then(r => r.json()),
  fetch('data/scene-registry.json').then(r => r.json()),
]);
const byId = Object.fromEntries(scenes.map(s => [s.id, s]));
let kind = KIND[q.get('kind')] ? q.get('kind') : 'all', place = byId[q.get('place')] ? q.get('place') : '';
const nav = mountSiteNav({ current: 'videos', sceneId: place || undefined });
mountSupport();

$('subYT').href = CHANNEL.subscribe; $('fb').href = CHANNEL.facebook; $('ig').href = CHANNEL.instagram; $('th').href = CHANNEL.threads;
// 景點選單：只列有影片的景點
const used = scenes.filter(s => videos.some(v => v.places?.includes(s.id)));
for (const s of used) $('place').add(new Option(`${s.name}（${videosForScene(videos, s.id).length}）`, s.id));
$('place').value = place;

const scene3D = id => byId[id]?.entry ? byId[id].entry : null;
function card(v) {
  const places = (v.places || []).filter(scene3D);
  return `<article class="vd-card" data-id="${esc(v.id)}">
<button class="vd-thumb" data-play="${esc(v.id)}" aria-label="播放：${esc(v.title)}"><img src="${thumbURL(v.id)}" alt="" loading="lazy" width="480" height="360"><span class="vd-kind k-${v.kind}">${KIND[v.kind] || ''}</span>${v.seconds ? `<span class="vd-dur">${fmtDuration(v.seconds)}</span>` : ''}<span class="vd-play" aria-hidden="true">▶</span></button>
<h2>${esc(v.title)}</h2><p class="vd-date">${esc(v.date)}</p>
${places.length ? `<p class="vd-3d">${places.map(id => `<a href="${esc(scene3D(id))}">在 3D 看${esc(byId[id].name)} ↗</a>`).join('')}</p>` : ''}</article>`;
}
function render() {
  const list = videos.filter(v => (kind === 'all' || v.kind === kind) && (!place || v.places?.includes(place)));
  $('grid').innerHTML = list.map(card).join('') || '<p class="vd-empty">這個條件下還沒有影片。</p>';
  $('count').textContent = `${list.length} 支影片`;
  for (const b of document.querySelectorAll('.chips button')) b.setAttribute('aria-pressed', String(b.dataset.kind === kind));
  const u = new URL(location.href);
  for (const [k, val] of [['kind', kind === 'all' ? '' : kind], ['place', place]]) val ? u.searchParams.set(k, val) : u.searchParams.delete(k);
  history.replaceState(null, '', u);
  nav?.update(place || undefined);
}
document.querySelector('.chips').onclick = e => { const b = e.target.closest('button[data-kind]'); if (b) { kind = b.dataset.kind; render(); } };
$('place').onchange = () => { place = $('place').value; render(); };

// 播放器：頁面內播；附「到 YouTube 按讚留言」「在 3D 邊聽邊看」
const dlg = $('player');
function open(id) {
  const v = videos.find(x => x.id === id); if (!v) return;
  $('vpTitle').textContent = v.title;
  $('vpFrame').innerHTML = `<iframe src="${embedURL(v.id)}" title="${esc(v.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  const go = (v.places || []).filter(scene3D).map(pid => {
    const u = new URL(scene3D(pid), location.href); u.searchParams.set('mv', v.id);
    return `<a class="go" href="${esc(u.pathname.replace(/^.*\//, './') + u.search)}">在 3D 邊聽邊看：${esc(byId[pid].name)} ↗</a>`;
  }).join('');
  $('vpLinks').innerHTML = `${go}<a href="${watchURL(v.id)}" target="_blank" rel="noopener">到 YouTube 按讚、留言 ↗</a><a href="${CHANNEL.subscribe}" target="_blank" rel="noopener">訂閱頻道</a>`;
  const u = new URL(location.href); u.searchParams.set('v', v.id); history.replaceState(null, '', u);
  if (!dlg.open) dlg.showModal();
}
function close() { $('vpFrame').replaceChildren(); if (dlg.open) dlg.close(); const u = new URL(location.href); u.searchParams.delete('v'); history.replaceState(null, '', u); }
$('grid').onclick = e => { const b = e.target.closest('[data-play]'); if (b) open(b.dataset.play); };
$('vpClose').onclick = close;
dlg.addEventListener('close', () => $('vpFrame').replaceChildren());
dlg.addEventListener('click', e => { if (e.target === dlg) close(); });

render();
if (q.get('v')) open(q.get('v'));

// 頂部背景影片：臺中驛 3D 飛越的中段來回播。減少動態效果、省流量時只顯示封面圖；捲出畫面或切到別的分頁就暫停。
{
  const film = $('heroFilm'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData === true;
  if (film && !calm) {
    let on = false;
    const sync = () => { if (on && !document.hidden) film.play().catch(() => {}); else film.pause(); };
    new IntersectionObserver(([e]) => {
      on = e.isIntersecting;
      if (on && !film.src) { film.src = 'story/taichung-station/hero.mp4'; }
      sync();
    }).observe(film);
    document.addEventListener('visibilitychange', sync);
  }
}
