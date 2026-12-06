// 首頁（網站根目錄 ./ 不帶任何參數時）：華麗的入口導引，不再一打開就載 3D 引擎。
//   ① 時光之窗：同一個鏡位的兩個年代左右疊在一起，中線自己來回掃，也可以拖；每幾秒換一組年代、換一個車站。
//      圖是本站對照頁已對齊 3D 鏡位的 AI 寫實圖（compare.json 的 real），一律標註「AI 想像，不是老照片」。
//   ② 四扇門：依「想做什麼」把全站功能分成 逛街景／讀歷史／動手做／輕鬆玩。
//   ③ 今昔時光景點、捲動故事、最新影片、今天節氣，各給一排快速入口。
// 3D 街景在 ./?place=…（index.html 同一頁，帶參數才載引擎）。說明 docs/home.md。
import './home.css';
import { mountSiteNav } from '../shared/site-nav.js';
import { sceneHref } from '../shared/registry.js';
import { TERMS, siteCounts } from '../shared/terms.js';
import { thumbURL } from '../shared/videos.js';
import { termOf, lunarOf, lunarLabel, ymdTW } from '../shared/today.js';
import { WINDOWS, DOORS } from './home-data.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const get = f => fetch(new URL('data/' + f, document.baseURI)).then(r => r.ok ? r.json() : null).catch(() => null);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export async function mountHome() {
  document.documentElement.classList.add('tw-home');
  document.querySelector('body > header')?.classList.add('site-dark', 'hm-head');
  document.querySelector('body > footer')?.remove();   // 3D 頁的頁尾；首頁改用全站共用頁尾
  document.title = '今昔街影｜同一個鏡位，看見百年臺灣';
  const [reg, places, chron, vids, stories, today] = await Promise.all(['scene-registry.json', 'places-101.json', 'chronicle.json', 'videos.json', 'stories.json', 'today.json'].map(get));
  const scenes = (reg?.scenes || []).filter(s => s.status === 'live');
  const n = siteCounts({ registry: reg, places, chronicle: chron });
  const root = document.createElement('div'); root.id = 'home'; root.className = 'hm';
  root.innerHTML = heroHTML(n, (vids?.videos || []).length) + doorsHTML() + placesHTML(scenes, n) + storiesHTML(stories?.stories || [], scenes) + videosHTML(vids?.videos || []) + todayHTML(scenes, today) + endHTML();
  document.querySelector('body > main')?.before(root);
  mountSiteNav({ current: 'home' });
  runWindow(root.querySelector('.hm-window'));
  hoverPlay(root);
  reveal(root);
  const head = document.querySelector('.hm-head');
  const onScroll = () => head?.classList.toggle('scrolled', scrollY > 40);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
}

function heroHTML(n, videos) {
  const w = WINDOWS[0];
  return `<section class="hm-hero" aria-label="同一個鏡位，看見百年臺灣">
  <div class="hm-window" role="img" aria-label="${esc(w.name)} ${w.a[0]} 年與 ${w.b[0]} 年同一個鏡位的比較">
    <div class="hm-layer hm-a"><img alt="" src="${esc(w.a[1])}" fetchpriority="high"></div>
    <div class="hm-layer hm-b"><img alt="" src="${esc(w.b[1])}" fetchpriority="high"></div>
    <div class="hm-shade" aria-hidden="true"></div><div class="hm-grain" aria-hidden="true"></div>
    <div class="hm-split" aria-hidden="true"><span class="hm-ya">${w.a[0]}</span><i></i><span class="hm-yb">${w.b[0]}</span></div>
  </div>
  <div class="hm-copy">
    <p class="hm-kicker"><span></span>今昔街影・FORMOSA STREET ATLAS</p>
    <h1>同一個鏡位，<br>看見<em>百年臺灣</em>。</h1>
    <p class="hm-lede">走進車站、城門、古堡與老街。拖一下時間軸，眼前的街道就回到 1900 年代，再一路長回今天。</p>
    <div class="hm-cta"><a class="pill gold big" data-go="scene" href="./?place=tainan">走進 3D 街景 <b aria-hidden="true">→</b></a><a class="pill big" href="./?place=tw">飛越島嶼全景</a><a class="pill big hm-ghost" href="#hm-doors">我想先看看有什麼</a></div>
    <dl class="hm-stats"><div><dt>${TERMS.scene3d}</dt><dd>${n.scene3d}<small>處</small></dd></div><div><dt>${TERMS.street}</dt><dd>${n.street}<small>處</small></dd></div><div><dt>${TERMS.story}</dt><dd>${n.story}<small>則</small></dd></div><div><dt>今昔影片</dt><dd>${videos}<small>支</small></dd></div></dl>
  </div>
  <p class="hm-credit"><a class="hm-where" href="${esc(w.href)}">${esc(w.name)}</a> <span>拖曳中線比較今昔・AI 想像寫實圖（<b class="hm-cr">${esc(w.credit)}</b>），依本站 3D 同鏡位重繪，不是老照片</span></p>
  <a class="hm-down" href="#hm-doors" aria-label="往下看全站導覽"><span></span></a>
</section>`;
}

function doorsHTML() {
  return `<section class="hm-sec hm-doors" id="hm-doors" aria-labelledby="hm-doors-h">
  <div class="hm-sh"><p class="hm-eyebrow">從哪裡開始</p><h2 id="hm-doors-h">你今天想怎麼逛？</h2></div>
  <div class="hm-door-grid">${DOORS.map((d, i) => `<article class="hm-door hm-in" style="--i:${i}" data-door="${d.id}">
    <div class="hm-door-bg" style="background-image:url('${esc(d.img)}')"></div>
    <div class="hm-door-in"><p class="hm-en">${d.en}</p><h3><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${d.icon}"/></svg>${esc(d.title)}</h3><p class="hm-door-lede">${esc(d.lede)}</p>
    <ul>${d.links.map(([h, t, s]) => `<li><a href="${esc(h)}"><b>${esc(t)}</b><span>${esc(s)}</span></a></li>`).join('')}</ul></div>
  </article>`).join('')}</div>
</section>`;
}

const ERA_SPAN = s => {
  const ys = (s.eras || []).map(e => parseInt(e.year, 10)), y = ys.filter(Number.isFinite); if (!y.length) return '';
  const lo = Math.min(...y), hi = Math.max(...y), now = hi >= 2015 || ys.some(v => !Number.isFinite(v));
  return now ? `${lo}–今` : lo === hi ? `${lo}` : `${lo}–${hi}`;
};
function placesHTML(scenes, n) {
  return `<section class="hm-sec hm-places" id="hm-places" aria-labelledby="hm-places-h">
  <div class="hm-sh"><p class="hm-eyebrow">${TERMS.scene3d}</p><h2 id="hm-places-h">挑一處，走進去</h2><p>每一處都是依照片與史料一棟一棟重建，同一個鏡位拖時間軸切換年代，最多一處有 ${scenes.length ? Math.max(...scenes.map(s => (s.eras || []).length)) : ''} 個年代。</p></div>
  <div class="hm-rail" tabindex="0" aria-label="今昔時光景點">${scenes.map((s, i) => `<a class="hm-place hm-in" style="--i:${i % 6}" href="${esc(sceneHref(s))}"><img src="${esc(s.thumbnail)}" alt="" loading="lazy"><span class="hm-pn">${esc(s.name.replace(/[・·].*$/, ''))}</span><span class="hm-pm">${esc(s.city || '')}・${(s.eras || []).length} 個年代 ${ERA_SPAN(s)}</span></a>`).join('')}
  <a class="hm-place hm-more" href="./?place=tw"><span class="hm-pn">還有 ${n.street} 處${TERMS.street}</span><span class="hm-pm">到島嶼全景挑一處，看今日街景 →</span></a></div>
</section>`;
}

function storiesHTML(stories, scenes) {
  if (!stories.length) return '';
  return `<section class="hm-sec hm-stories" aria-labelledby="hm-st-h">
  <div class="hm-sh"><p class="hm-eyebrow">捲動故事</p><h2 id="hm-st-h">往下捲，一路穿越百年</h2><p>鏡頭從高空降到站前，畫面由本站 3D 場景逐格算出。</p></div>
  <div class="hm-st-grid">${stories.map((s, i) => `<a class="hm-story hm-in" style="--i:${i}" href="./story.html?id=${encodeURIComponent(s.id)}">
    <video muted loop playsinline preload="none" poster="story/${esc(s.id)}/poster.jpg" data-src="story/${esc(s.id)}/flight.mp4" aria-hidden="true"></video>
    <span class="hm-st-k">${esc(s.kicker || '')}</span><b>${esc(s.title)}</b><span class="hm-st-l">${esc((s.lede || '').slice(0, 54))}…</span></a>`).join('')}</div>
</section>`;
}

function videosHTML(videos) {
  const list = videos.filter(v => !v.short).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 4);
  if (!list.length) return '';
  return `<section class="hm-sec hm-vids" aria-labelledby="hm-v-h">
  <div class="hm-sh"><p class="hm-eyebrow">AI 想像影片・果一ai想</p><h2 id="hm-v-h">最新影片</h2></div>
  <div class="hm-v-grid">${list.map((v, i) => `<a class="hm-vid hm-in" style="--i:${i}" href="./videos.html?v=${encodeURIComponent(v.id)}"><img src="${esc(thumbURL(v.id))}" alt="" loading="lazy"><span class="hm-play" aria-hidden="true"></span><b>${esc(v.title)}</b></a>`).join('')}</div>
  <p class="hm-more-line"><a href="./videos.html">看全部影片 →</a></p>
</section>`;
}

function todayHTML(scenes, data) {
  const NAMES = (data?.terms || []).map(t => t.name); if (NAMES.length < 24) return '';
  const ymd = ymdTW(), t = termOf(ymd); let lunar = '';
  try { lunar = lunarLabel(lunarOf(ymd)); } catch { }
  const pick = scenes.length ? scenes[[...ymd].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % scenes.length] : null;
  return `<section class="hm-sec hm-today" id="hm-today" aria-labelledby="hm-t-h">
  <div class="hm-t-card hm-in"><p class="hm-eyebrow">今天・${esc(ymd.replace(/-/g, '/'))}</p>
    <h2 id="hm-t-h">${esc(NAMES[t.index])}${t.today ? '<small>今天交節</small>' : ''}</h2>
    <p>農曆${esc(lunar)}・再 ${t.days} 天是${esc(NAMES[t.next])}</p>
    ${pick ? `<p class="hm-t-pick">今日一處：<a href="${esc(sceneHref(pick))}">${esc(pick.name)} →</a></p>` : ''}
    <p class="hm-t-note">進 3D 街景後，右上「今天」面板有每日節氣問答，答對蓋章。</p></div>
</section>`;
}

function endHTML() {
  return `<section class="hm-end" aria-label="開始">
  <p class="hm-eyebrow">準備好了嗎</p><h2>拖一下時間軸，<br>街就回到一百年前。</h2>
  <div class="hm-cta"><a class="pill gold big" data-go="scene" href="./?place=tainan">走進 3D 街景 <b aria-hidden="true">→</b></a><a class="pill big" href="./game.html">玩時光走讀</a></div>
</section>`;
}

/** 時光之窗：中線自己慢慢來回；滑鼠／手指拖曳就交給使用者；每 8 秒換下一組 */
function runWindow(box) {
  if (!box) return;
  const hero = box.closest('.hm-hero'), split = box.querySelector('.hm-split');
  let x = 0.5, user = false, t0 = performance.now(), idx = 0, dragging = false, lastUser = 0;
  const set = v => { x = Math.min(0.95, Math.max(0.05, v)); box.style.setProperty('--x', (x * 100).toFixed(2) + '%'); };
  set(0.5);
  const pos = e => (e.clientX - box.getBoundingClientRect().left) / box.clientWidth;
  // 只有中線附近（或手機上整條中線區）可以拖，其他地方照常點按鈕
  split.addEventListener('pointerdown', e => { dragging = true; user = true; lastUser = performance.now(); split.setPointerCapture(e.pointerId); set(pos(e)); });
  split.addEventListener('pointermove', e => { if (dragging) { set(pos(e)); lastUser = performance.now(); } });
  split.addEventListener('pointerup', () => { dragging = false; });
  hero.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !dragging && e.target.closest('.hm-window')) { user = true; lastUser = performance.now(); set(pos(e)); } });
  hero.addEventListener('pointerleave', () => { user = false; t0 = performance.now() - phase() * 1000; });
  const phase = () => Math.asin(Math.max(-1, Math.min(1, (x - 0.5) / 0.22))) / 0.55;
  const swap = () => {
    if (document.hidden || dragging || performance.now() - lastUser < 4000) return;
    idx = (idx + 1) % WINDOWS.length; const w = WINDOWS[idx];
    const pre = [w.a[1], w.b[1]].map(src => new Promise(ok => { const im = new Image(); im.onload = im.onerror = ok; im.src = src; }));
    Promise.all(pre).then(() => {
      box.classList.add('swap');
      setTimeout(() => {
        box.querySelector('.hm-a img').src = w.a[1]; box.querySelector('.hm-b img').src = w.b[1];
        box.querySelector('.hm-ya').textContent = w.a[0]; box.querySelector('.hm-yb').textContent = w.b[0];
        box.setAttribute('aria-label', `${w.name} ${w.a[0]} 年與 ${w.b[0]} 年同一個鏡位的比較`);
        const where = hero.querySelector('.hm-where'); where.textContent = w.name; where.href = w.href;
        hero.querySelector('.hm-cr').textContent = w.credit;
        box.classList.remove('swap');
      }, 650);
    });
  };
  if (calm()) return;   // 減少動態：停在中間，不輪播、不自動掃
  setInterval(swap, 8000);
  const tick = now => {
    if (!user && !dragging) set(0.5 + 0.22 * Math.sin((now - t0) / 1000 * 0.55));
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** 故事卡：滑鼠移上去才下載、播放飛行影片 */
function hoverPlay(root) {
  if (calm() || navigator.connection?.saveData) return;
  for (const card of root.querySelectorAll('.hm-story')) {
    const v = card.querySelector('video');
    card.addEventListener('pointerenter', () => { if (!v.src) v.src = v.dataset.src; v.play().catch(() => { }); });
    card.addEventListener('pointerleave', () => v.pause());
  }
}

/** 捲動進場：卡片依序浮上來 */
function reveal(root) {
  const els = root.querySelectorAll('.hm-in');
  if (calm() || !('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('on')); return; }
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('on'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  els.forEach(e => io.observe(e));
}
