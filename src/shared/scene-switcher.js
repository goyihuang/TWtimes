// 景點切換選單：3D 街景頁上方的景點列＋全螢幕景點目錄。資料全部來自 scene-registry.json。
// - 景點列：目前景點、上一個／下一個（北到南）、隨機、右側「今天」（節氣、節日、今日一處、今日問答：today-panel.js）
// - 全臺地點清單（左側抽屜：依縣市分組，可篩多年代專題／今昔兩景）＋隨機抽一處：places-101.json＋scene-registry 合成（places.js placeDirectory）
// - 找地點只有這一份清單：目前景點按鈕、Ctrl/⌘＋K、/ 都打開抽屜並游標進搜尋框（舊的「景點目錄」對話框已併入）
import './scene-switcher.css';
import { modeOf, MODE_LABEL, sceneHref, worldHref, currentScene, geoOrder } from './registry.js';
import './taiwanmd.css';
import { loadTaiwanMd, articlesFor, readingHTML } from './taiwanmd.js';
import { mountSiteNav, rememberThreeD } from './site-nav.js';
import { loadPlaces, groupByCity, placeHref, randomPlace, searchPlaces, placeDirectory } from './places.js';
import { mountTodayPanel } from './today-panel.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RECENT_KEY = 'twtimes.recent.v1', DRAWER_KEY = 'twtimes.places.open';
const readRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').filter(x => typeof x === 'string'); } catch { return []; } };

export async function mountSceneSwitcher({ host = document.querySelector('.destination-bar') } = {}) {
  let reg;
  try { reg = await fetch(new URL('data/scene-registry.json', document.baseURI)).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  catch (err) { console.warn('景點資料庫載入失敗，保留原本的城市列', err); return null; }
  // 現代街景清單載入失敗不影響原本的景點列
  const places = await loadPlaces().then(d => d.places).catch(err => { console.warn('現代街景清單載入失敗', err); return []; });
  const scenes = reg.scenes, ordered = geoOrder(scenes.filter(s => modeOf(s) !== 'card'));
  const q = new URLSearchParams(location.search);
  // 101 清單的 id 優先（與 streetscape/platform.js 的查找順序一致）
  const curPlace = ['osm', 'tw'].includes(q.get('place')) ? places.find(p => p.id === q.get('id')) || null : null;
  const cur = currentScene(scenes, location.search);
  // OSM 現代街景也能用任意座標開啟（地圖上點選空白處）
  const adhoc = !cur && q.get('place') === 'osm' ? { id: null, name: q.get('name') || '自選地點', city: '', lat: +q.get('lat'), lng: +q.get('lng') } : null;

  // 最近看過
  if (cur) { const r = [cur.id, ...readRecent().filter(id => id !== cur.id)].slice(0, 8); try { localStorage.setItem(RECENT_KEY, JSON.stringify(r)); } catch { } }

  // ── 景點列 ──
  const bar = document.createElement('nav');
  bar.className = 'ss-bar'; bar.id = 'sceneSwitcher'; bar.setAttribute('aria-label', '切換景點');
  const me = curPlace || cur || adhoc;
  // 在 101 清單的地點上，上一個／下一個就沿著 101 清單走；否則沿著今昔地景（北到南）
  const stepList = curPlace ? places : ordered, stepHref = curPlace ? placeHref : sceneHref;
  const idx = curPlace ? places.indexOf(curPlace) : cur ? ordered.findIndex(s => s.id === cur.id) : -1;
  const near = (d) => stepList.length ? stepList[(idx + d + stepList.length) % stepList.length] : null;
  bar.innerHTML = `
    <button class="ss-places" id="plOpen" aria-controls="plDrawer" aria-expanded="false" title="全臺地點：多年代專題、今昔兩景與現代街景，依縣市分組"><span aria-hidden="true">☰</span> <span class="ss-lbl">全臺地點</span></button>
    <button class="ss-current" id="ssOpen" aria-controls="plDrawer" title="找地點：打開全臺地點清單並搜尋（Ctrl＋K）">
      <span class="ss-thumb">${me?.thumbnail ? `<img src="${esc(me.thumbnail)}" alt="">` : `<i>${esc((me?.name || '景').slice(0, 1))}</i>`}</span>
      <span class="ss-name"><small>${esc(me ? [me.city, me.district].filter(Boolean).join('・') || '自選座標' : '選擇景點')}${me ? `・${esc(MODE_LABEL[modeOf(me)] || '現代街景')}` : ''}</small><strong>${esc(me?.name || '景點目錄')}</strong></span>
      <span class="ss-caret" aria-hidden="true">⌕ ▾</span>
    </button>
    <div class="ss-steps">
      <a class="ss-step" id="ssPrev" href="${esc(near(-1) ? stepHref(near(-1)) : '#')}" title="上一個：${esc(near(-1)?.name || '')}" aria-label="上一個景點">‹</a>
      <a class="ss-step" id="ssNext" href="${esc(near(1) ? stepHref(near(1)) : '#')}" title="下一個：${esc(near(1)?.name || '')}" aria-label="下一個景點">›</a>
    </div>
    <button class="ss-random" id="plRandom" title="從全臺地點隨機抽一個地方"><span aria-hidden="true">🎲</span> <span class="ss-lbl">隨機</span></button>
    <div class="ss-today-slot" id="tdSlot"></div>
`;
  // 全臺地圖（立體為主、可切平面）放在頁首主選單（index.html #navWorld），這裡只更新連結帶上目前景點
  const navWorld = $('navWorld');
  if (navWorld) { navWorld.href = cur ? worldHref(cur) : './?place=tw'; }
  // 臺灣年代記：帶上目前景點，打開就篩出這裡的故事
  const navChron = $('navChronicle'); if (navChron && cur) navChron.href = './chronicle.html#sc=' + encodeURIComponent(cur.id);
  // 全站主選單：標出目前頁面；今昔對照帶上這個景點；記下這個 3D 網址給其他頁的「3D 街景」
  const onWorld = q.get('place') === 'tw' && !q.get('epochs');
  if (!onWorld) rememberThreeD();
  mountSiteNav({ current: onWorld ? 'world' : 'scene', sceneId: cur?.id || null, keep: ['world', 'chronicle'] });
  host.before(bar); document.body.classList.add('ss-ready');
  // 右側「今天」：節氣、節日、今日一處、今日問答（資料載入失敗就不顯示，不影響景點列）
  const dir = placeDirectory(places, scenes);
  let todayP = null;
  mountTodayPanel($('tdSlot'), { items: dir.items, hereId: curPlace?.id || cur?.id || null }).then(p => { todayP = p; }).catch(err => console.warn('今天面板', err));
  // Taiwan.md 延伸閱讀：放在場景面板「重建依據」下方（面板可能比目錄晚掛上，等一下）
  const tmdKey = curPlace ? ['places', curPlace.id] : cur ? ['scenes', cur.id] : null;
  if (tmdKey) loadTaiwanMd().then(d => {
    const html = readingHTML(d, articlesFor(d, ...tmdKey), { expand: true }); if (!html) return;
    let n = 0; (function put() {
      const ev = document.querySelector('.sp-evidence'); if (!ev) { if (++n < 30) setTimeout(put, 400); return; }
      if (!document.querySelector('.sp-read')) ev.insertAdjacentHTML('afterend', `<div class="sp-read">${html}</div>`);
    })();
  });
  // 舊街景引擎（臺中、彰化、臺北、高雄）在同一頁換地點時不重新載入：網址變了就同步景點列的目前景點與上一個／下一個
  let shownId = cur?.id || null;
  addEventListener('atlas-change', () => {
    const now = currentScene(scenes, location.search);
    if (!now || now.id === shownId || curPlace) return;
    shownId = now.id;
    const th = bar.querySelector('.ss-current .ss-thumb');
    if (th) th.innerHTML = now.thumbnail ? `<img src="${esc(now.thumbnail)}" alt="">` : `<i>${esc(now.name.slice(0, 1))}</i>`;
    const nm = bar.querySelector('.ss-current .ss-name');
    if (nm) nm.innerHTML = `<small>${esc([now.city, now.district].filter(Boolean).join('・'))}・${esc(MODE_LABEL[modeOf(now)] || '現代街景')}</small><strong>${esc(now.name)}</strong>`;
    const i = ordered.findIndex(x => x.id === now.id);
    if (i >= 0) for (const [id, d] of [['ssPrev', -1], ['ssNext', 1]]) {
      const n = ordered[(i + d + ordered.length) % ordered.length], el = bar.querySelector('#' + id);
      if (n && el) { el.href = sceneHref(n); el.title = (d < 0 ? '上一個：' : '下一個：') + n.name; }
    }
    todayP?.here(now.id);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify([now.id, ...readRecent().filter(x => x !== now.id)].slice(0, 8))); } catch { }
    mountSiteNav({ current: 'scene', sceneId: now.id, keep: ['world', 'chronicle'] });
    rememberThreeD();
  });

  // ── 找地點：只有一份清單（左側「全臺地點」抽屜）──
  // 以前另有一個「景點目錄」對話框，內容與抽屜重複，已併進抽屜；目前景點按鈕、Ctrl＋K、/ 都打開抽屜並游標進搜尋框。
  const drawer = mountPlacesDrawer(dir, curPlace?.id || cur?.id || null);
  const open = () => drawer.find(), close = () => drawer.toggle(false);
  $('plOpen').onclick = () => drawer.toggle();
  $('ssOpen').onclick = () => (document.body.classList.contains('pl-open') && document.activeElement === $('plQ') ? close() : open());
  $('plRandom').onclick = () => drawer.random();
  const footDir = $('footDir'); if (footDir) footDir.onclick = e => { e.preventDefault(); open(); };
  addEventListener('keydown', e => {
    const typing = /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.target.isContentEditable;
    if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) { e.preventDefault(); open(); }
  });
  window.__switcher = { open, close, scenes, current: cur, places, currentPlace: curPlace, drawer };
  return { open, current: cur, registry: reg, places };
}

// ── 全臺地點：左側抽屜清單（依縣市分組；可搜尋、篩「多年代專題／今昔兩景」、隨機抽一處）──
// 地點＝現代街景取景點（places-101.json）＋已上線的 3D 今昔景點（scene-registry），由 placeDirectory 合成並分類。
// 開合狀態記在 localStorage，換地點後維持原狀，像工具軟體的側欄一樣一路開著。
function mountPlacesDrawer(dir, hereId) {
  const { items } = dir;
  let tierF = 'all';
  const el = document.createElement('aside');
  el.className = 'pl-drawer'; el.id = 'plDrawer'; el.setAttribute('aria-label', `全臺地點 ${items.length} 處`);
  el.innerHTML = `
    <div class="pl-head"><div><small>TAIWAN · ${items.length} PLACES</small><strong>全臺地點<b>${items.length}</b></strong></div><button class="pl-close" id="plClose" aria-label="收合清單">‹</button></div>
    <div class="pl-tools"><input id="plQ" type="search" placeholder="搜尋地名、別名、縣市…（Ctrl＋K）" autocomplete="off" aria-label="搜尋全臺地點">
      <div class="pl-chips" role="group" aria-label="篩選">${PL_FILTERS.map(([k, l]) => `<button type="button" data-f="${k}" aria-pressed="${k === 'all'}">${l}<small>${k === 'all' ? items.length : items.filter(i => i.tier === k).length}</small></button>`).join('')}</div></div>
    <div class="pl-list" id="plList"></div>
    <p class="pl-foot"><b class="pl-tag t-multi">專題</b> 多年代專題：同一個地方三個年代以上的精緻 3D 場景　<b class="pl-tag t-pair">今昔</b> 今昔兩景：過去與現在<br>沒標記的是現代街景，點一下依 © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> 生成約 1 公里見方的 3D 街景。</p>`;
  document.body.append(el);
  const list = el.querySelector('#plList'), input = el.querySelector('#plQ');
  const here = items.find(i => i.id === hereId) || null;
  const tag = i => i.tier === 'multi' ? `<b class="pl-tag t-multi" title="多年代專題：${i.eras} 個年代">專題 ${i.eras}</b>` : i.tier === 'pair' ? '<b class="pl-tag t-pair" title="今昔兩景：過去與現在">今昔</b>' : '';
  const row = i => {
    const on = i.id === hereId;
    return `<li><a class="pl-item ${on ? 'here' : ''}" href="${esc(i.href)}" data-id="${esc(i.id)}" ${on ? 'aria-current="page"' : ''} title="${esc(i.title)}">${tag(i)}<span>${esc(i.name)}</span><em>${esc(i.kind)}</em></a>${i.modern ? `<a class="pl-h" href="${esc(i.modern)}" title="${esc(i.name)}：今天的 3D 現代街景">現代</a>` : ''}</li>`;
  };
  function render() {
    const q = input.value.trim(), res = searchPlaces(items, input.value).filter(i => tierF === 'all' || i.tier === tierF);
    const allOpen = q || tierF !== 'all';
    list.innerHTML = res.length ? groupByCity(res).map(({ city, list: ps }) => `
      <details ${allOpen || !here || here.city === city || ps.length < 5 ? 'open' : ''}><summary>${esc(city)}<small>${ps.length}</small></summary><ul>${ps.map(row).join('')}</ul></details>`).join('') : '<p class="pl-empty">沒有符合的地點</p>';
  }
  function toggle(force) {
    const open = force ?? !document.body.classList.contains('pl-open');
    document.body.classList.toggle('pl-open', open);
    document.getElementById('plOpen')?.setAttribute('aria-expanded', String(open));
    try { localStorage.setItem(DRAWER_KEY, open ? '1' : '0'); } catch { }
    if (open) { if (!list.firstChild) render(); list.querySelector('.pl-item.here')?.scrollIntoView({ block: 'center' }); }
  }
  function random() { const p = randomPlace(items, hereId); if (p) location.assign(p.href); }
  input.oninput = render;
  el.querySelector('.pl-chips').onclick = e => {
    const b = e.target.closest('button[data-f]'); if (!b) return;
    tierF = b.dataset.f; el.querySelectorAll('.pl-chips [data-f]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); render();
  };
  input.onkeydown = e => { if (e.key === 'Enter') { const a = list.querySelector('.pl-item'); if (a) location.assign(a.href); } if (e.key === 'Escape') toggle(false); };
  el.querySelector('#plClose').onclick = () => toggle(false);
  let stored = null; try { stored = localStorage.getItem(DRAWER_KEY); } catch { }
  // 第一次來到清單上的地點、且螢幕夠寬時預設展開
  if (stored === '1' || (stored === null && here && innerWidth >= 1100)) toggle(true);
  // 打開清單並把游標放進搜尋框（景點列目前景點、Ctrl＋K、/ 都走這裡）
  function find() { toggle(true); input.focus(); input.select(); }
  return { toggle, random, render, find };
}
const PL_FILTERS = [['all', '全部'], ['multi', '多年代專題'], ['pair', '今昔兩景']];
