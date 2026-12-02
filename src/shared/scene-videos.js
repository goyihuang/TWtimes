// 景點面板「AI 想像影片」與「邊聽邊看」：在 3D 場景裡播果一ai想的 MV，同時沿時間軸自動巡覽各年代。
// 影片清單與比對：src/shared/videos.js、public/data/videos.json。網址帶 ?mv=影片id 時，打開就備好那支影片。
import { videosForScene, thumbURL, embedURL, watchURL, fmtDuration, CHANNEL } from './videos.js';
import { sceneOfPage } from './scene-stats.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[k]));
const KIND = { mv: '音樂 MV', video: '今昔影片', short: '短片' };
let cache = null;
const loadVideos = () => cache ||= fetch('data/videos.json').then(r => r.json()).then(d => d.videos || []).catch(() => []);

/** 掛在場景面板：沒有對應影片就整區藏起來（內容藏起來，panel-sections 會把空區塊藏掉）。timeline：scene-panel 的時間軸（用來自動巡覽年代） */
export async function mountSceneVideos(sec, { timeline, viewer = document.getElementById('viewer'), search = location.search } = {}) {
  if (!sec) return null;
  const list = sec.querySelector('.spv-list'), body = sec.querySelector('.spv-body');
  body.hidden = true; list.replaceChildren();
  const [scene, videos] = await Promise.all([sceneOfPage().catch(() => null), loadVideos()]);
  if (!scene) return null;
  const mine = videosForScene(videos, scene.id);
  if (!mine.length) return null;
  body.hidden = false;
  sec.querySelector('.spv-more').href = `./videos.html?place=${encodeURIComponent(scene.id)}`;
  list.innerHTML = mine.slice(0, 6).map(v => `<button class="spv-item" data-id="${esc(v.id)}" title="在畫面上播放，並自動巡覽各年代">
<img src="${thumbURL(v.id)}" alt="" loading="lazy" width="96" height="54"><span><b>${esc(v.title)}</b><small>${KIND[v.kind] || ''}${v.seconds ? '・' + fmtDuration(v.seconds) : ''}</small></span></button>`).join('');
  const player = mountPlayer(viewer, timeline);
  list.onclick = e => { const b = e.target.closest('.spv-item'); if (b) player.play(mine.find(v => v.id === b.dataset.id)); };
  // 從影片頁按「在 3D 邊聽邊看」過來：先放好影片卡，按一下才出聲（瀏覽器不准自動播有聲影片）
  const want = new URLSearchParams(search).get('mv');
  const pre = videos.find(v => v.id === want);
  if (pre) { player.cue(pre); sec.open = true; }
  return player;
}

/** 畫面左下的小播放器：播放時同步開始年代巡覽，關掉就停 */
function mountPlayer(viewer, timeline) {
  let box = document.getElementById('mvDock');
  if (!box) {
    box = document.createElement('div'); box.id = 'mvDock'; box.className = 'mv-dock'; box.hidden = true;
    box.setAttribute('role', 'region'); box.setAttribute('aria-label', '邊聽邊看');
    (viewer || document.body).append(box);
  }
  const close = () => { box.hidden = true; box.replaceChildren(); if (timeline?.touring) timeline.stopTour(); };
  const head = v => `<div class="mv-head"><b title="${esc(v.title)}">♪ ${esc(v.title)}</b><button class="mv-x" aria-label="關閉影片">×</button></div>`;
  const foot = v => `<div class="mv-foot"><span>影像由 AI 生成，是想像而非史實</span><a href="${watchURL(v.id)}" target="_blank" rel="noopener">到 YouTube 按讚留言 ↗</a><a href="${CHANNEL.subscribe}" target="_blank" rel="noopener">訂閱</a></div>`;
  function play(v) {
    if (!v) return;
    box.hidden = false;
    box.innerHTML = `${head(v)}<div class="mv-frame"><iframe src="${embedURL(v.id)}" title="${esc(v.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>${foot(v)}`;
    box.querySelector('.mv-x').onclick = close;
    if (timeline && !timeline.touring) timeline.toggleTour();
  }
  function cue(v) {
    box.hidden = false;
    box.innerHTML = `${head(v)}<button class="mv-cue" style="background-image:url('${thumbURL(v.id)}')"><span>▶ 播放 MV，鏡頭跟著年代走</span></button>${foot(v)}`;
    box.querySelector('.mv-x').onclick = close;
    box.querySelector('.mv-cue').onclick = () => play(v);
  }
  return { play, cue, close };
}
