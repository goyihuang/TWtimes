// 景點切換選單：3D 街景頁上方的景點列＋全螢幕景點目錄。資料全部來自 scene-registry.json。
// - 景點列：目前景點、上一個／下一個（北到南）、已上線景點捷徑、搜尋、全臺地圖
// - 全臺地點清單（左側抽屜：多年代專題＋依縣市分組）＋隨機抽一處：places-101.json＋scene-registry 合成（places.js placeDirectory）
// - 景點目錄（Ctrl/⌘＋K 或 /）：搜尋（與地圖共用 search.js）、地區／年代／類型／呈現方式篩選、
//   臺灣小地圖、最近看過；已上線景點進 3D 今昔，其餘有座標的景點直接開 OSM 現代街景
import './scene-switcher.css';
import { indexScene, runQuery } from '../atlas/search.js';
import { REGIONS, regionOf, modeOf, MODE_LABEL, sceneHref, worldHref, currentScene, geoOrder, project, MINI } from './registry.js';
import './taiwanmd.css';
import { loadTaiwanMd, articlesFor, readingHTML } from './taiwanmd.js';
import { mountSiteNav, rememberThreeD } from './site-nav.js';
import { loadPlaces, groupByCity, placeHref, randomPlace, searchPlaces, placeDirectory } from './places.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RECENT_KEY = 'twtimes.recent.v1', DRAWER_KEY = 'twtimes.places.open';
const readRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').filter(x => typeof x === 'string'); } catch { return []; } };

// 選單自己的篩選維度（同組 OR、跨組 AND）
const GROUPS = [
  { key: 'region', label: '地區', get: s => [regionOf(s.city)], values: () => REGIONS.map(r => [r.id, r.label]) },
  { key: 'mode', label: '呈現', get: s => [modeOf(s)], values: () => Object.entries(MODE_LABEL) },
  { key: 'period', label: '年代', get: s => [...new Set((s.eras || []).map(e => e.period))], values: reg => reg.taxonomy.periods.map(p => [p.id, p.label]) },
  { key: 'type', label: '類型', get: s => s.types || [], values: reg => reg.taxonomy.types.map(t => [t, t]) },
];
export function filterScenes(entries, query, filters) {
  return runQuery(entries, query, {}).filter(({ scene: s }) => GROUPS.every(g => !filters[g.key]?.length || filters[g.key].some(v => g.get(s).includes(v))));
}

export async function mountSceneSwitcher({ host = document.querySelector('.destination-bar') } = {}) {
  let reg;
  try { reg = await fetch(new URL('data/scene-registry.json', document.baseURI)).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  catch (err) { console.warn('景點資料庫載入失敗，保留原本的城市列', err); return null; }
  // 現代街景清單載入失敗不影響原本的景點列
  const places = await loadPlaces().then(d => d.places).catch(err => { console.warn('現代街景清單載入失敗', err); return []; });
  const scenes = reg.scenes, ordered = geoOrder(scenes.filter(s => modeOf(s) !== 'card'));
  const entries = scenes.map(scene => ({ scene, fields: indexScene(scene) }));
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
  const live = ordered.filter(s => modeOf(s) === 'history3d');
  bar.innerHTML = `${places.length ? `
    <button class="ss-places" id="plOpen" aria-controls="plDrawer" aria-expanded="false" title="全臺地點：多年代專題、今昔兩景與現代街景，依縣市分組"><span aria-hidden="true">☰</span> <span class="ss-lbl">全臺地點</span></button>` : ''}
    <button class="ss-current" id="ssOpen" aria-haspopup="dialog" title="開啟景點目錄（Ctrl＋K）">
      <span class="ss-thumb">${me?.thumbnail ? `<img src="${esc(me.thumbnail)}" alt="">` : `<i>${esc((me?.name || '景').slice(0, 1))}</i>`}</span>
      <span class="ss-name"><small>${esc(me ? [me.city, me.district].filter(Boolean).join('・') || '自選座標' : '選擇景點')}${me ? `・${esc(MODE_LABEL[modeOf(me)] || '現代街景')}` : ''}</small><strong>${esc(me?.name || '景點目錄')}</strong></span>
      <span class="ss-caret" aria-hidden="true">⌕ ▾</span>
    </button>
    <div class="ss-steps">
      <a class="ss-step" id="ssPrev" href="${esc(near(-1) ? stepHref(near(-1)) : '#')}" title="上一個：${esc(near(-1)?.name || '')}" aria-label="上一個景點">‹</a>
      <a class="ss-step" id="ssNext" href="${esc(near(1) ? stepHref(near(1)) : '#')}" title="下一個：${esc(near(1)?.name || '')}" aria-label="下一個景點">›</a>
    </div>${places.length ? `
    <button class="ss-random" id="plRandom" title="從全臺地點隨機抽一個地方"><span aria-hidden="true">🎲</span> <span class="ss-lbl">隨機</span></button>` : ''}
    <div class="ss-strip" role="list" aria-label="已上線的 3D 今昔景點">${live.map(s => `<a role="listitem" class="ss-chip ${s.id === cur?.id ? 'on' : ''}" href="${esc(sceneHref(s))}" ${s.id === cur?.id ? 'aria-current="page"' : ''}><img src="${esc(s.thumbnail)}" alt="" loading="lazy"><span>${esc(shortName(s))}</span></a>`).join('')}</div>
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
  // Taiwan.md 延伸閱讀：放在場景面板「重建依據」下方（面板可能比目錄晚掛上，等一下）
  const tmdKey = curPlace ? ['places', curPlace.id] : cur ? ['scenes', cur.id] : null;
  if (tmdKey) loadTaiwanMd().then(d => {
    const html = readingHTML(d, articlesFor(d, ...tmdKey), { expand: true }); if (!html) return;
    let n = 0; (function put() {
      const ev = document.querySelector('.sp-evidence'); if (!ev) { if (++n < 30) setTimeout(put, 400); return; }
      if (!document.querySelector('.sp-read')) ev.insertAdjacentHTML('afterend', `<div class="sp-read">${html}</div>`);
    })();
  });
  bar.querySelector('.ss-chip.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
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
    for (const a of bar.querySelectorAll('.ss-chip')) {
      const on = a.getAttribute('href') === sceneHref(now);
      a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
    const i = ordered.findIndex(x => x.id === now.id);
    if (i >= 0) for (const [id, d] of [['ssPrev', -1], ['ssNext', 1]]) {
      const n = ordered[(i + d + ordered.length) % ordered.length], el = bar.querySelector('#' + id);
      if (n && el) { el.href = sceneHref(n); el.title = (d < 0 ? '上一個：' : '下一個：') + n.name; }
    }
    bar.querySelector('.ss-chip.on')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    try { localStorage.setItem(RECENT_KEY, JSON.stringify([now.id, ...readRecent().filter(x => x !== now.id)].slice(0, 8))); } catch { }
    mountSiteNav({ current: 'scene', sceneId: now.id, keep: ['world', 'chronicle'] });
    rememberThreeD();
  });

  // ── 景點目錄 ──
  const dlg = document.createElement('dialog');
  dlg.className = 'ss-dialog'; dlg.id = 'ssDialog'; dlg.setAttribute('aria-label', '景點目錄');
  dlg.innerHTML = `
    <div class="ss-head">
      <div><div class="ss-kicker">SCENE DIRECTORY · 全臺景點目錄</div><h2>要去哪裡？</h2></div>
      <form class="ss-q" role="search" method="dialog"><input id="ssQ" type="search" placeholder="地名、舊名、別名、年份…（如：台中車站、臺灣神社、1936）" autocomplete="off" enterkeyhint="go"><button type="submit" aria-label="前往第一筆">↵</button></form>
      <button class="ss-close" id="ssClose" aria-label="關閉">×</button>
    </div>
    <div class="ss-filters" id="ssFilters"></div>
    <div class="ss-body">
      <figure class="ss-mini" aria-label="臺灣景點分布"><svg id="ssMap" viewBox="0 0 ${MINI.w} ${MINI.h}" role="img"></svg><figcaption><i class="d history3d"></i>3D 今昔 <i class="d modern"></i>現代街景（OSM 自動生成）</figcaption></figure>
      <div class="ss-list" id="ssList"></div>
    </div>
    <p class="ss-foot">現代街景依 OpenStreetMap 即時生成，作為逐步加入歷史年代的底稿。${places.length ? `<a href="#" id="ssToPlaces">☰ 全臺地點清單</a>` : ''}<a href="./?place=tw&ll=23.65,120.95&d=520000&pt=62&hd=0">在全臺地圖上看全部 ↗</a></p>`;
  document.body.append(dlg);

  const st = { q: '', f: {} };
  function renderFilters() {
    $('ssFilters').innerHTML = GROUPS.map(g => `<div class="ss-group"><span>${g.label}</span>${g.values(reg).map(([v, l]) => {
      const n = scenes.filter(s => g.get(s).includes(v)).length; if (!n) return '';
      const on = st.f[g.key]?.includes(v);
      return `<button data-g="${g.key}" data-v="${esc(v)}" aria-pressed="${!!on}">${esc(l)}<small>${n}</small></button>`;
    }).join('')}</div>`).join('');
  }
  function card(s) {
    const m = modeOf(s), here = s.id === cur?.id;
    return `<a class="ss-card ${m} ${here ? 'here' : ''}" href="${esc(sceneHref(s))}" data-id="${esc(s.id)}" ${here ? 'aria-current="page"' : ''}>
      <span class="ss-cthumb">${s.thumbnail ? `<img src="${esc(s.thumbnail)}" alt="" loading="lazy">` : `<i>${esc(s.name.slice(0, 1))}</i>`}</span>
      <span class="ss-cbody"><strong>${esc(s.name)}</strong><small>${esc(s.city)}${s.district ? '・' + esc(s.district) : ''}</small>
      <em>${(s.eras || []).map(e => esc(e.year)).join(' · ')}</em></span>
      <span class="ss-badge ${m}">${here ? '目前位置' : MODE_LABEL[m]}</span></a>`;
  }
  function renderList() {
    const res = filterScenes(entries, st.q, st.f).map(r => r.scene);
    const hasQuery = st.q || Object.values(st.f).some(v => v.length);
    let html = '';
    if (!hasQuery) {
      const rec = readRecent().map(id => scenes.find(s => s.id === id)).filter(Boolean).filter(s => s.id !== cur?.id).slice(0, 4);
      if (rec.length) html += `<section><h3>最近看過</h3><div class="ss-grid">${rec.map(card).join('')}</div></section>`;
      for (const r of REGIONS) {
        const list = geoOrder(res.filter(s => regionOf(s.city) === r.id)); if (!list.length) continue;
        html += `<section><h3>${r.label}<small>${list.length} 處</small></h3><div class="ss-grid">${list.map(card).join('')}</div></section>`;
      }
    } else html = res.length ? `<section><h3>找到 ${res.length} 處</h3><div class="ss-grid">${res.map(card).join('')}</div></section>` : '<p class="ss-empty">沒有符合的景點。試試舊名或別名（如「台中驛」「臺灣神社」），或清除部分篩選。</p>';
    $('ssList').innerHTML = html;
    drawDots(res);
  }
  let outline = null;
  async function drawMap() {
    if (outline !== null) return; outline = '';
    try {
      const geo = await fetch(new URL('data/tw-counties.geo.json', document.baseURI)).then(r => r.json());
      const ring = r => 'M' + r.map(([x, y]) => project(x, y).map(v => v.toFixed(1)).join(',')).join('L') + 'Z';
      outline = geo.features.map(f => `<path d="${(f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(p => ring(p[0])).join('')}"><title>${esc(f.properties.name)}</title></path>`).join('');
    } catch { outline = ''; }
    renderList();
  }
  function drawDots(res) {
    const show = new Set(res.map(s => s.id));
    const dots = scenes.filter(s => Number.isFinite(s.lat)).map(s => {
      const [x, y] = project(Math.max(MINI.lng0 + 0.05, s.lng), Math.min(MINI.lat1 - 0.05, s.lat));
      return `<a href="${esc(sceneHref(s))}" data-id="${esc(s.id)}" class="dot ${modeOf(s)} ${show.has(s.id) ? '' : 'dim'} ${s.id === cur?.id ? 'here' : ''}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${s.id === cur?.id ? 6 : 4.2}"/><title>${esc(s.name)}</title></a>`;
    }).join('');
    $('ssMap').innerHTML = `<g class="land">${outline || ''}</g>${dots}`;
  }
  const hover = (id, on) => { dlg.querySelectorAll(`[data-id="${CSS.escape(id)}"]`).forEach(n => n.classList.toggle('hot', on)); };
  dlg.addEventListener('pointerover', e => { const n = e.target.closest('[data-id]'); if (n) hover(n.dataset.id, true); });
  dlg.addEventListener('pointerout', e => { const n = e.target.closest('[data-id]'); if (n) hover(n.dataset.id, false); });
  $('ssFilters').onclick = e => {
    const b = e.target.closest('button[data-g]'); if (!b) return;
    const arr = st.f[b.dataset.g] ||= []; const i = arr.indexOf(b.dataset.v); if (i >= 0) arr.splice(i, 1); else arr.push(b.dataset.v);
    renderFilters(); renderList();
  };
  $('ssQ').oninput = () => { st.q = $('ssQ').value; renderList(); };
  dlg.querySelector('.ss-q').onsubmit = e => { e.preventDefault(); const a = $('ssList').querySelector('.ss-card:not(.here)') || $('ssList').querySelector('.ss-card'); if (a) location.assign(a.href); };
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  $('ssClose').onclick = () => dlg.close();

  function open(focus = true) {
    renderFilters(); renderList(); drawMap();
    if (!dlg.open) dlg.showModal();
    if (focus) $('ssQ').focus();
  }
  $('ssOpen').onclick = () => open();
  const footDir = $('footDir'); if (footDir) footDir.onclick = e => { e.preventDefault(); open(); };
  addEventListener('keydown', e => {
    const typing = /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.target.isContentEditable;
    if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) { e.preventDefault(); open(); }
  });
  const drawer = places.length ? mountPlacesDrawer(placeDirectory(places, scenes), curPlace?.id || cur?.id || null) : null;
  if (drawer) {
    $('plOpen').onclick = () => drawer.toggle();
    $('plRandom').onclick = () => drawer.random();
    $('ssToPlaces').onclick = e => { e.preventDefault(); dlg.close(); drawer.toggle(true); };
  }
  window.__switcher = { open, close: () => dlg.close(), scenes, current: cur, places, currentPlace: curPlace, drawer };
  return { open, current: cur, registry: reg, places };
}

const shortName = s => s.name.replace(/[・·].*$/, '').replace(/\s.*$/, '');

// ── 全臺地點：左側抽屜清單（最上面多年代專題，下面依縣市分組；可搜尋、隨機抽一處）──
// 地點＝現代街景取景點（places-101.json）＋已上線的 3D 今昔景點（scene-registry），由 placeDirectory 合成並分類。
// 開合狀態記在 localStorage，換地點後維持原狀，像工具軟體的側欄一樣一路開著。
function mountPlacesDrawer(dir, hereId) {
  const { items, featured } = dir;
  const el = document.createElement('aside');
  el.className = 'pl-drawer'; el.id = 'plDrawer'; el.setAttribute('aria-label', `全臺地點 ${items.length} 處`);
  el.innerHTML = `
    <div class="pl-head"><div><small>TAIWAN · ${items.length} PLACES</small><strong>全臺地點<b>${items.length}</b></strong></div><button class="pl-close" id="plClose" aria-label="收合清單">‹</button></div>
    <div class="pl-tools"><input id="plQ" type="search" placeholder="搜尋地名、別名、縣市…" autocomplete="off" aria-label="搜尋全臺地點"><button id="plRand" title="隨機抽一個地方">🎲 隨機抽一處</button></div>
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
    const q = input.value.trim(), res = searchPlaces(items, input.value);
    const feat = q ? [] : featured;
    list.innerHTML = (feat.length ? `<section class="pl-feat" aria-label="多年代專題"><h3>多年代專題<small>同一個地方，好幾個年代</small></h3><div class="pl-feat-grid">${feat.map(i => `
      <a class="pl-card ${i.id === hereId ? 'here' : ''}" href="${esc(i.href)}" title="${esc(i.title)}"><span class="pl-card-pic">${i.thumb ? `<img src="${esc(i.thumb)}" alt="" loading="lazy">` : ''}<b>${i.eras} 個年代</b></span><span>${esc(i.name)}</span></a>`).join('')}</div></section>` : '')
      + (res.length ? groupByCity(res).map(({ city, list: ps }) => `
      <details ${q || !here || here.city === city || ps.length < 5 ? 'open' : ''}><summary>${esc(city)}<small>${ps.length}</small></summary><ul>${ps.map(row).join('')}</ul></details>`).join('') : '<p class="pl-empty">沒有符合的地點</p>');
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
  input.onkeydown = e => { if (e.key === 'Enter') { const a = list.querySelector('.pl-item'); if (a) location.assign(a.href); } if (e.key === 'Escape') toggle(false); };
  el.querySelector('#plClose').onclick = () => toggle(false);
  el.querySelector('#plRand').onclick = random;
  let stored = null; try { stored = localStorage.getItem(DRAWER_KEY); } catch { }
  // 第一次來到清單上的地點、且螢幕夠寬時預設展開
  if (stored === '1' || (stored === null && here && innerWidth >= 1100)) toggle(true);
  return { toggle, random, render };
}
