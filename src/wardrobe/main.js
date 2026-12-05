// 臺灣年代衣櫥（wardrobe.html）：伸展台轉身影片＋10 格年代人物卡，每張卡可複製角色配方、帶進片場。
// 資料：public/data/wardrobe.json；組提示詞：src/shared/wardrobe.js。網址：?p=人物id 跳到那張卡。
import { mountSiteNav } from '../shared/site-nav.js';
import { mountZukanTabs, markSeen } from '../shared/zukan.js';
import { mountSupport } from '../shared/support.js';
import { recipe, groupByPeriod } from '../shared/wardrobe.js';
import { mountFitting } from './fitting.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[k]));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData === true;
mountSiteNav({ current: 'zukan' });
mountZukanTabs('wardrobe');
mountSupport();

const data = await fetch('data/wardrobe.json').then(r => r.json());
const groups = groupByPeriod(data), byId = Object.fromEntries(data.personas.map(p => [p.id, p]));
const perOf = p => data.periods.find(x => x.id === p.period);

// 沒有轉身影片的人物：用配色畫一個簡單人形（上衣、下身、配件色）
const figure = (p) => {
  const [a, b, c = b] = p.palette;
  return `<svg class="wd-fig" viewBox="0 0 60 120" aria-hidden="true"><circle cx="30" cy="14" r="9" fill="#d9bfa0"/><path d="M21 9q9-9 18 0v-2q-9-8-18 0z" fill="${c}"/><path d="M16 28q14-6 28 0l5 34H11z" fill="${a}"/><path d="M14 60h32l4 52H36l-6-34-6 34H10z" fill="${b}"/><rect x="11" y="56" width="38" height="4" fill="${c}"/></svg>`;
};
const media = (p, big) => p.turntable
  ? `<video class="wd-vid" muted loop playsinline preload="none" poster="${esc(p.turntable.poster)}" data-src="${esc(p.turntable.video)}" aria-label="${esc(p.name)} 360° 轉身（AI 生成）"></video><span class="wd-ai">AI</span>`
  : `<div class="wd-figbox" style="--bg:${esc(p.palette[0])}22">${figure(p)}</div>`;

// 伸展台
$('runway').innerHTML = data.personas.filter(p => p.turntable).map(p =>
  `<a class="wd-model" href="?p=${esc(p.id)}" data-go="${esc(p.id)}">${media(p)}<span class="wd-tag"><b>${esc(perOf(p).no)}</b>${esc(p.name)}</span></a>`).join('');

// 年代尺
$('ruler').innerHTML = groups.map(g => `<a href="#${esc(g.id)}" class="${g.status === 'soon' ? 'soon' : ''}"><b>${esc(g.no)}</b>${esc(g.name)}<small>${esc(g.years)}</small></a>`).join('');

const PART = { head: '頭髮', top: '上衣', bottom: '下身', acc: '配件' };
function card(p) {
  const parts = Object.entries(PART).filter(([k]) => !/^(無|none)$/i.test(p.parts[k].zh)).map(([k, l]) => `<dt>${l}</dt><dd>${esc(p.parts[k].zh)}<small>${esc(p.parts[k].en)}</small></dd>`).join('');
  return `<article class="wd-card" id="p-${esc(p.id)}">
  <div class="wd-media">${media(p)}</div>
  <div class="wd-body">
    <h3>${esc(p.name)} <span class="conf c-${p.confidence}" title="信心度：${esc(data.confidence[p.confidence])}">${p.confidence}</span></h3>
    <p class="wd-en">${esc(p.en)} · ${esc(p.who.zh)}</p>
    <dl>${parts}</dl>
    <p class="wd-pal" aria-label="配色">${p.palette.map(c => `<i style="background:${esc(c)}" title="${esc(c)}"></i>`).join('')}</p>
    <div class="wd-act"><button data-copy="zh" data-id="${esc(p.id)}">複製角色配方（中）</button><button data-copy="en" data-id="${esc(p.id)}">English prompt</button>${p.kit ? `<button data-fit3d="${esc(p.id)}" title="在 3D 試衣間看這套衣服（和街景行人同一套）">3D 試穿</button>` : ''}<a href="./studio.html?persona=${esc(p.id)}" title="打開片場，輸出分頁已選好這個人物">在片場用 ↗</a></div>
  </div></article>`;
}
$('list').innerHTML = groups.map(g => `<section class="wd-period${g.status === 'soon' ? ' soon' : ''}" id="${esc(g.id)}">
  <header><span class="no">${esc(g.no)}</span><div><h2>${esc(g.name)}</h2><p>${esc(g.en)} · ${esc(g.years)}</p></div><a class="wd-chron" href="./chronicle.html#p=${esc(g.chronicle)}">年代記這一期 →</a></header>
  ${g.note ? `<p class="wd-note">${esc(g.note)}</p>` : ''}
  ${g.personas.length ? `<div class="wd-grid">${g.personas.map(card).join('')}</div>` : ''}
  ${g.sources?.length ? `<p class="wd-src">考證依據：${g.sources.map(esc).join('；')}</p>` : ''}
</section>`).join('');
const fitting = mountFitting(data, { calm });
$('reading').innerHTML = (data.reading || []).map(r => `<li>${esc(r.title)}，${esc(r.by)}。<small>${esc(r.note)}</small></li>`).join('');

// 影片：進入畫面才載入播放，離開就暫停；減少動態效果、省流量時只顯示封面
if (!calm) {
  const io = new IntersectionObserver(es => { for (const e of es) { const v = e.target; if (e.isIntersecting) { if (!v.src) v.src = v.dataset.src; v.play().catch(() => {}); } else v.pause(); } }, { rootMargin: '80px' });
  document.querySelectorAll('video[data-src]').forEach(v => io.observe(v));
  document.addEventListener('visibilitychange', () => { if (document.hidden) document.querySelectorAll('video').forEach(v => v.pause()); });
}

// 複製配方
let tid;
const toast = (t) => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(tid); tid = setTimeout(() => $('toast').classList.remove('on'), 2200); };
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copy]');
  if (b) {
    const text = recipe(data, byId[b.dataset.id], b.dataset.copy);
    try { await navigator.clipboard.writeText(text); toast('已複製：' + text.slice(0, 40) + '…'); } catch { prompt('複製這段角色配方', text); }
    return;
  }
  const f = e.target.closest('[data-fit3d]');
  if (f) { const p = byId[f.dataset.fit3d]; fitting?.show(p.period, p.id); return; }
  const g = e.target.closest('[data-go]');
  if (g) { e.preventDefault(); focus(g.dataset.go); }
});
function focus(id) {
  const el = document.getElementById('p-' + id); if (!el) return;
  el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
  el.classList.remove('hi'); void el.offsetWidth; el.classList.add('hi');
  const u = new URL(location.href); u.searchParams.set('p', id); u.hash = ''; history.replaceState(null, '', u);
}
const q = new URLSearchParams(location.search).get('p');
if (q && byId[q]) requestAnimationFrame(() => focus(q));

// 圖鑑收集：人物卡在畫面上停留 1.2 秒就算「看過」
{
  const timers = new Map();
  const io = new IntersectionObserver(es => {
    for (const e of es) {
      const id = e.target.id.slice(2);
      if (e.isIntersecting) timers.set(id, setTimeout(() => { markSeen('wardrobe', id); io.unobserve(e.target); }, 1200));
      else clearTimeout(timers.get(id));
    }
  }, { threshold: 0.6 });
  document.querySelectorAll('.wd-card[id^="p-"]').forEach(el => io.observe(el));
}
