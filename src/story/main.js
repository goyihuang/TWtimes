// 故事頁：往下捲＝鏡頭從高空降到景點、一路穿越年代（影片由 3D 場景逐格算出，捲動控制播放位置）。
// 網址 story.html?id=<故事 id>（見 public/data/stories.json）。年代內容讀 eras/<eraFile>.json，與 3D 場景同一份。
// 不播影片的情況（減少動態效果、省流量、影片載不到）改成靜態圖隨年代切換，內容一樣。
import { mountSiteNav } from '../shared/site-nav.js';
import { CHANNEL, thumbURL, videosForScene } from '../shared/videos.js';
import { scrollToVideo, eraAt, scrollForEra, eraEntry } from '../shared/story-flight.js';
import { placeKey } from '../shared/registry.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[k]));
const clamp = v => Math.max(0, Math.min(1, v));
const q = new URLSearchParams(location.search);

const [{ stories }, { scenes }, { videos = [] }] = await Promise.all(
  ['data/stories.json', 'data/scene-registry.json', 'data/videos.json'].map(u => fetch(u).then(r => r.json())));
const story = stories.find(s => s.id === q.get('id')) || stories[0];
const reg = scenes.find(s => s.id === story.id) || {};
// 年代檔：預設與 3D 場景同一份 eras/<eraFile>.json；臺南驛等自有引擎的場景由 story.eras 指定匯出檔
const { eras } = await fetch(story.eras || `data/eras/${reg.eraFile || story.id}.json`).then(r => r.json());
const eraURL = id => eraEntry(reg.entry, id, story.eraParam);
const n = eras.length;
mountSiteNav({ current: 'chronicle', sceneId: story.id });

// ── 文字 ──
document.title = `${story.title}｜今昔街影`;
$('kicker').textContent = story.kicker; $('h1').textContent = story.title; $('lede').textContent = story.lede;
const still = e => story.stills ? story.stills.replace('{era}', e.id) : reg.thumbnail;
const label = e => /^\d/.test(e.year) ? e.year : (e.year === '當代' ? '今天' : e.year);
$('eras').innerHTML = eras.map(e => `<article class="st-era"><img src="${esc(still(e))}" alt="${esc(reg.name)} ${esc(label(e))}（3D 重建）" loading="lazy" width="640" height="360"><div>
<h3><b>${esc(label(e))}</b>${esc(e.name)}・${esc(e.short)}</h3><p>${esc(e.story)}</p>
<ul>${(e.evidence || []).map(([what, c, src]) => `<li><b class="c-${esc(c)}" title="可信度 ${esc(c)}">${esc(c)}</b><span>${esc(what)}：${esc(src)}</span></li>`).join('')}</ul>
<a href="${esc(eraURL(e.id))}">在 3D 看 ${esc(label(e))} ↗</a></div></article>`).join('');
const vids = videosForScene(videos, story.id).slice(0, 6);
if (vids.length) {
  $('vidList').innerHTML = vids.map(v => `<a href="./videos.html?v=${esc(v.id)}"><img src="${thumbURL(v.id)}" alt="" loading="lazy" width="480" height="270"><b>${esc(v.title)}</b></a>`).join('');
  $('vids').hidden = false;
}
// 遊戲邀請（遊戲台 src/game/invites.js）：這個景點有時光走讀的關卡或鬼，就在結尾按鈕上方放一顆
{ const box = document.createElement('div'); box.className = 'st-game'; document.querySelector('.st-end')?.before(box);
  import('../game/invites.js').then(m => m.mountInvite(box, { story: story.id, place: placeKey(reg) })).catch(err => console.warn('遊戲邀請', err)); }
$('endGo').href = reg.entry || './?place=tainan'; $('subYT').href = CHANNEL.subscribe; $('fb').href = CHANNEL.facebook;
$('cCompare').href = story.compare || 'compare.html';

// ── 年代刻度 ──
const flight = $('flight'), stage = flight.firstElementChild;
flight.style.setProperty('--eras', n);
$('rail').innerHTML = eras.map((e, i) => `<li><button data-i="${i}"><i></i>${esc(label(e))}</button></li>`).join('');
const range = () => flight.offsetHeight - stage.offsetHeight;
const stick = () => parseFloat(getComputedStyle(stage).top) || 0;   // 舞台黏住的位置（頁首高度）
$('rail').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const top = flight.getBoundingClientRect().top + scrollY - stick();
  scrollTo({ top: top + scrollForEra(+b.dataset.i, n) * range() + 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
};

let shown = -1;
function showEra(i) {
  if (i === shown) return; shown = i;
  const e = eras[i];
  $('cYear').textContent = label(e); $('cName').textContent = `${e.name}・${e.short}`; $('cStory').textContent = e.story;
  $('cGo').href = eraURL(e.id) || './?place=tainan';
  for (const b of $('rail').querySelectorAll('button')) b.toggleAttribute('aria-current', +b.dataset.i === i);
  const c = $('card'); c.classList.remove('swap'); void c.offsetWidth; c.classList.add('swap');
  if (stillMode) $('still').src = still(e);
}

// ── 影片或靜態圖 ──
const film = $('film');
const tall = matchMedia('(max-aspect-ratio: 4/5)').matches;
let stillMode = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData === true;
function useStill() {
  stillMode = true; film.remove(); document.body.classList.add('still-mode');
  $('still').hidden = false; const i = shown; shown = -1; showEra(Math.max(0, i));
  for (const e of eras) new Image().src = still(e);   // 先載好，換年代不閃
}
if (stillMode) useStill();
else {
  film.poster = `story/${story.id}/poster${tall ? '-tall' : ''}.jpg`;
  film.src = `story/${story.id}/flight${tall ? '-tall' : ''}.mp4`;
  film.addEventListener('error', useStill, { once: true });
  // iOS 要先被使用者觸發播放過，之後改 currentTime 才會換畫面
  addEventListener('touchstart', () => film.play?.().then(() => film.pause()).catch(() => {}), { once: true, passive: true });
}

// ── 捲動 → 進度 ──
let target = 0, now = 0, running = false, visible = true;
function progress() {
  const r = flight.getBoundingClientRect();
  return clamp((stick() - r.top) / Math.max(1, range()));
}
function apply() {
  const p = progress(), u = scrollToVideo(p);
  stage.style.setProperty('--t', clamp(p / 0.07).toFixed(3));
  stage.style.setProperty('--c', clamp((p - 0.03) / 0.05).toFixed(3));
  stage.style.setProperty('--p', p.toFixed(4));
  showEra(eraAt(u, n));
  target = u;
  if (!stillMode && !running && visible) { running = true; requestAnimationFrame(tick); }
}
// 影片位置平滑追上捲動位置；影片還在跳格時不再下新指令，避免卡頓
function tick() {
  const d = film.duration;
  if (!d || stillMode) { running = false; return; }
  now += (target - now) * 0.22;
  if (Math.abs(target - now) < 0.0008) now = target;
  if (!film.seeking && Math.abs(film.currentTime - now * d) > 0.012) film.currentTime = Math.min(d - 0.02, now * d);
  if (now !== target && visible) requestAnimationFrame(tick); else running = false;
}
film.addEventListener?.('loadedmetadata', apply);
addEventListener('scroll', apply, { passive: true });
addEventListener('resize', apply);
new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) apply(); }).observe(flight);
apply();
