// 臺灣年代記：把站上所有今昔故事排在一條時間線上，可依時代、地點、主題瀏覽與搜尋，每則可跳進對應 3D 場景與年代。
// 資料：public/data/chronicle.json（故事）＋ scene-registry.json（景點縮圖、別名）＋ epochs／tours（按鈕上的名稱）
//      ＋ taiwanmd.json（延伸閱讀與「今天的臺灣」指標：Taiwan.md，CC BY-SA 4.0，由 tools/taiwanmd/sync.mjs 產生）。
import '../shared/tokens.css';
import './chronicle.css';
import { placeKey } from '../shared/registry.js';
import '../shared/taiwanmd.css';
import { mountSiteNav } from '../shared/site-nav.js';
mountSiteNav({ current: 'chronicle' });
import { loadTaiwanMd, articlesFor, readingHTML, indicatorsHTML } from '../shared/taiwanmd.js';
import { fromThree } from '../compare/links.js';
import { periodOf, goKind, goHref, goLabel, defaultEraName, filterStories, sortStories, norm } from './links.js';
import { siteForScene, streetHref } from '../sites/index.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const getJSON = url => fetch(url).then(r => { if (!r.ok) throw Error(url + ' ' + r.status); return r.json(); });

const state = { q: '', periods: [], themes: [], cities: [], only3d: false, scene: null, focus: null };
// 時空手記（館藏老照片與史料，public/archives.js）：2026-12-05 起併進年代記，掛在對應故事卡下方
let notesByStory = new Map();
const loadArchives = () => new Promise(r => { const sc = document.createElement('script'); sc.src = new URL('archives.js', document.baseURI).href; sc.onload = () => r(window.ARCHIVES || []); sc.onerror = () => r([]); document.head.append(sc); });
let data, tmd = null, stories = [], periods = [], sceneById = new Map(), sceneByPlace = new Map(), epochs = {}, tours = {}, compareScenes = [];

// ---------- 網址狀態：#q=&p=&t=&c=&d=1&s=故事id（可分享） ----------
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1)), list = k => (p.get(k) || '').split(',').filter(Boolean);
  state.q = p.get('q') || ''; state.periods = list('p'); state.themes = list('t'); state.cities = list('c');
  state.only3d = p.get('d') === '1'; state.focus = p.get('s');
  // 從 3D 場景帶過來：#sc=景點id → 只看這個景點的故事
  const sc = p.get('sc'); state.scene = sc && sceneById.has(sc) ? sc : null;
}
function writeHash() {
  const p = new URLSearchParams();
  if (state.q) p.set('q', state.q);
  if (state.periods.length) p.set('p', state.periods.join(','));
  if (state.themes.length) p.set('t', state.themes.join(','));
  if (state.cities.length) p.set('c', state.cities.join(','));
  if (state.only3d) p.set('d', '1');
  if (state.scene) p.set('sc', state.scene);
  if (state.focus) p.set('s', state.focus);
  const h = p.toString().replace(/%2C/g, ',');
  history.replaceState(null, '', h ? '#' + h : location.pathname + location.search);
}

// ---------- 按鈕文字需要的名稱 ----------
const ctx = {
  placeName: k => sceneByPlace.get(k)?.name || data.placeNames?.[k] || k,
  epochTitle: id => epochs[id]?.title?.replace(/[：:].*$/, '') || id,
  tourTitle: id => tours[id]?.title?.replace(/[：:].*$/, ''),
  eraName(g) {
    if (goKind(g) === 'epoch') { const e = epochs[g.epochs]?.eras?.find(x => x.id === g.era); return e ? e.year : g.era; }
    return defaultEraName(g);
  },
};

// ---------- 畫面 ----------
// 有今昔對照的景點，多一顆「今昔對照」：同一鏡位，這一年對照另一個年代（public/data/compare.json）
function compareGo(s) {
  const g = (s.go || []).find(x => goKind(x) === 'scene' && compareScenes.some(c => c.place === x.place)); if (!g) return '';
  let href = fromThree(compareScenes, g.place, g.era); if (!href) return '';
  // 左圖放較早的年代
  const u = new URL(href, location.href), sc = compareScenes.find(c => c.id === u.searchParams.get('scene')), at = id => sc.eras.findIndex(e => e.id === id);
  const l = u.searchParams.get('left'), r = u.searchParams.get('right');
  if (at(l) > at(r)) { u.searchParams.set('left', r); u.searchParams.set('right', l); href = './compare.html' + u.search; }
  return `<a class="c-go k-compare" href="${esc(href)}">今昔對照<span aria-hidden="true">⇆</span></a>`;
}
// 這則故事的 3D 場景有對應的全臺街景（同一個模型，src/sites/）：多一顆「今天的街景」
function streetGo(s) {
  const site = (s.go || []).filter(g => goKind(g) === 'scene').map(g => siteForScene(g.place)).find(Boolean); if (!site) return '';
  return `<a class="c-go k-street" href="${esc(streetHref(site))}">今天的街景<span aria-hidden="true">→</span></a>`;
}
function notesHTML(s) {
  const list = notesByStory.get(s.id); if (!list?.length) return '';
  const one = a => `<figure class="c-note">${a.image ? `<img src="${esc(a.image)}" alt="${esc(a.title)}" loading="lazy">` : ''}<figcaption><b>${esc(a.title)}</b><small>${esc(a.era || '')}</small>
    <span>${esc(a.description || '')}</span><small class="c-src">${esc(a.credit || '')} ${a.source ? `<a href="${esc(a.source)}" target="_blank" rel="noopener">${esc(a.sourceLabel || '館藏原件')} ↗</a>` : ''} ${esc(a.license || '')}${a.more ? `　<a href="${esc(a.more)}" target="_blank" rel="noopener">${esc(a.moreLabel || '延伸')} ↗</a>` : ''}</small></figcaption></figure>`;
  return `<details class="c-notes"><summary>時空手記<small>老照片與史料 ${list.length} 則</small></summary>${list.map(one).join('')}</details>`;
}
function storyCard(s) {
  const sc = sceneById.get(s.scene), per = periods.find(p => p.id === periodOf(s.year, periods));
  const go = (s.go || []).map((g, i) => {
    const k = goKind(g), href = goHref(g); if (!href) return '';
    return `<a class="c-go k-${k}${i === 0 ? ' primary' : ''}" href="${esc(href)}">${esc(goLabel(g, ctx))}<span aria-hidden="true">→</span></a>`;
  }).join('') + compareGo(s) + streetGo(s);
  const thumb = sc?.thumbnail ? `<img class="c-thumb" src="${esc(sc.thumbnail)}" alt="" loading="lazy">` : '';
  const tags = (s.themes || []).map(t => `<button type="button" class="c-tag" data-theme="${esc(t)}">${esc(t)}</button>`).join('');
  const src = (s.sources || []).map(x => x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.label)}</a>` : esc(x.label)).join('、');
  const read = readingHTML(tmd, articlesFor(tmd, 'stories', s.id), { expand: true });
  return `<article class="c-story${state.focus === s.id ? ' focus' : ''}" id="s-${esc(s.id)}" data-id="${esc(s.id)}">
    <div class="c-year"><b>${esc(s.yearLabel)}</b><small>${esc(per?.label || '')}</small></div>
    <div class="c-card">
      ${thumb}
      <div class="c-place"><span>${esc(s.place?.name || '')}</span>${s.place?.city && !String(s.place.name).includes(s.place.city.slice(0, 2)) ? `<small>${esc(s.place.city)}</small>` : ''}</div>
      <h3>${esc(s.title)}</h3>
      <p>${esc(s.text)}</p>
      ${go ? `<div class="c-gos">${go}</div>` : ''}
      <div class="c-game" data-story="${esc(s.id)}"></div>
      ${notesHTML(s)}
      ${read}
      <div class="c-meta"><span class="c-tags">${tags}</span>${src ? `<small class="c-src">出處：${src}</small>` : ''}<button type="button" class="c-link" data-copy="${esc(s.id)}" title="複製這則故事的連結">連結</button></div>
    </div>
  </article>`;
}

function render() {
  const res = filterStories(stories, state, { periods, sceneOf: id => sceneById.get(id) });
  const shown = new Set(res.map(s => s.id));
  // 依時代分段
  $('list').innerHTML = res.length ? periods.map(p => {
    const inP = res.filter(s => periodOf(s.year, periods) === p.id); if (!inP.length) return '';
    return `<section class="c-period" id="p-${p.id}" data-period="${p.id}"><h2><span>${esc(p.label)}</span><small>${esc(p.en || '')}</small><em>${esc(rangeText(p))}</em></h2>${inP.map(storyCard).join('')}${p.to == null ? indicatorsHTML(tmd) : ''}</section>`;
  }).join('') : `<p class="c-empty">沒有符合的故事。<button type="button" id="emptyReset">清除篩選</button></p>`;
  $('emptyReset')?.addEventListener('click', resetAll);
  // 遊戲邀請（遊戲台 src/game/invites.js）：這則故事有對應的鬼或關卡，就在按鈕列下方放一顆；沒有就不放
  const slots = [...document.querySelectorAll('.c-game[data-story]')];
  if (slots.length) import('../game/invites.js').then(m => slots.forEach(el => m.mountInvite(el, { story: el.dataset.story })))
    .catch(err => console.warn('遊戲邀請', err));
  $('count').innerHTML = (state.scene ? `<b>${esc(sceneById.get(state.scene)?.name)}</b> 的故事・` : '') + (res.length === stories.length ? `共 ${stories.length} 則，依年代排序` : `符合 ${res.length} / ${stories.length} 則`) + (state.scene ? '<button type="button" id="allScenes">看全部年代記</button>' : '');
  $('allScenes')?.addEventListener('click', () => { state.scene = null; render(); });
  const n = state.periods.length + state.themes.length + state.cities.length + (state.only3d ? 1 : 0) + (state.scene ? 1 : 0);
  $('activeCount').textContent = n ? `（${n}）` : '';
  // 時代尺上的圓點跟著篩選亮暗
  document.querySelectorAll('.c-dot').forEach(d => d.classList.toggle('off', !shown.has(d.dataset.id)));
  document.querySelectorAll('.c-seg').forEach(b => b.setAttribute('aria-pressed', String(state.periods.includes(b.dataset.period))));
  document.querySelectorAll('[data-f]').forEach(b => b.setAttribute('aria-pressed', String(state[b.dataset.f].includes(b.dataset.v))));
  $('only3d').checked = state.only3d;
  if ($('q').value !== state.q) $('q').value = state.q;
  writeHash();
}
const rangeText = p => p.from == null ? `～${p.to}` : p.to == null ? `${p.from}～` : `${p.from}～${p.to}`;

function buildRuler() {
  $('ruler').innerHTML = periods.map(p => {
    const inP = stories.filter(s => periodOf(s.year, periods) === p.id);
    // 時代內依序平均分布（史前跨數萬年、現代只有二十幾年，用比例尺會擠在一起）
    const dots = inP.map((s, i) => `<a class="c-dot" href="#s=${esc(s.id)}" data-id="${esc(s.id)}" style="left:${((i + 0.5) / inP.length * 100).toFixed(1)}%" title="${esc(s.yearLabel + '・' + s.title)}" aria-label="${esc(s.yearLabel + ' ' + s.title)}"></a>`).join('');
    return `<div class="c-seg-wrap" style="flex:${Math.max(3, inP.length)}"><button type="button" class="c-seg" data-period="${p.id}" aria-pressed="false" title="只看${esc(p.label)}"><b>${esc(p.label)}</b><small>${inP.length}</small></button><div class="c-dots">${dots}</div></div>`;
  }).join('');
}

function buildFilters() {
  const cities = [...new Set(stories.map(s => s.place?.city).filter(Boolean))];
  const ORDER = ['基隆市', '臺北市', '新北市', '桃園市', '新竹市', '新竹縣', '宜蘭縣', '苗栗縣', '臺中市', '彰化縣', '南投縣', '雲林縣', '嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣', '花蓮縣', '臺東縣', '澎湖縣', '金門縣', '連江縣'];
  cities.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  const themes = data.themes.filter(t => stories.some(s => s.themes?.includes(t)));
  const group = (label, key, vals, count) => `<div class="c-group"><span>${label}</span>${vals.map(v => `<button type="button" data-f="${key}" data-v="${esc(v)}" aria-pressed="false">${esc(v)}<small>${count(v)}</small></button>`).join('')}</div>`;
  $('filters').innerHTML =
    group('主題', 'themes', themes, t => stories.filter(s => s.themes?.includes(t)).length) +
    group('地點', 'cities', cities, c => stories.filter(s => s.place?.city === c).length);
}

function toggle(list, v) { const i = list.indexOf(v); if (i >= 0) list.splice(i, 1); else list.push(v); }
function resetAll() { Object.assign(state, { q: '', periods: [], themes: [], cities: [], only3d: false, scene: null, focus: null }); render(); }
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 1800); }

function focusStory(id, smooth = true) {
  let el = document.getElementById('s-' + id);
  if (!el) { resetAll(); el = document.getElementById('s-' + id); }   // 被篩掉了：先清除篩選
  if (!el) return;
  state.focus = id; document.querySelectorAll('.c-story.focus').forEach(x => x.classList.remove('focus')); el.classList.add('focus');
  el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'center' }); writeHash();
}

function wire() {
  let qt = 0;
  $('q').addEventListener('input', e => { clearTimeout(qt); qt = setTimeout(() => { state.q = e.target.value.trim(); state.focus = null; render(); }, 120); });
  $('searchForm').addEventListener('submit', e => { e.preventDefault(); const first = document.querySelector('.c-story'); if (first) focusStory(first.dataset.id); });
  $('only3d').addEventListener('change', e => { state.only3d = e.target.checked; render(); });
  $('reset').addEventListener('click', resetAll);
  document.addEventListener('click', e => {
    const f = e.target.closest('[data-f]'); if (f) { toggle(state[f.dataset.f], f.dataset.v); state.focus = null; render(); return; }
    const seg = e.target.closest('.c-seg'); if (seg) { toggle(state.periods, seg.dataset.period); state.focus = null; render(); document.getElementById('p-' + seg.dataset.period)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const tag = e.target.closest('.c-tag'); if (tag) { state.themes = [tag.dataset.theme]; state.focus = null; render(); $('list').scrollIntoView({ behavior: 'smooth' }); return; }
    const dot = e.target.closest('.c-dot'); if (dot) { e.preventDefault(); focusStory(dot.dataset.id); return; }
    const cp = e.target.closest('[data-copy]'); if (cp) {
      state.focus = cp.dataset.copy; const u = new URL(location.href); u.hash = 's=' + cp.dataset.copy;
      navigator.clipboard?.writeText(u.href).then(() => toast('已複製這則故事的連結'), () => toast(u.href)); focusStory(cp.dataset.copy); return;
    }
  });
  addEventListener('keydown', e => { if (e.key === '/' && document.activeElement !== $('q')) { e.preventDefault(); $('q').focus(); } });
  addEventListener('hashchange', () => { const before = state.focus; readHash(); render(); if (state.focus && state.focus !== before) focusStory(state.focus); });
  // 捲動時時代尺標出目前讀到的時代
  const io = new IntersectionObserver(es => {
    for (const x of es) if (x.isIntersecting) document.querySelectorAll('.c-seg').forEach(b => b.classList.toggle('here', b.dataset.period === x.target.dataset.period));
  }, { rootMargin: '-35% 0px -60% 0px' });
  new MutationObserver(() => document.querySelectorAll('.c-period').forEach(s => io.observe(s))).observe($('list'), { childList: true });
}

async function main() {
  const [chron, reg, rd, cmp] = await Promise.all([getJSON('./data/chronicle.json'), getJSON('./data/scene-registry.json'), loadTaiwanMd(), getJSON('./data/compare.json').catch(() => ({ scenes: [] }))]);
  compareScenes = cmp.scenes || [];
  tmd = rd;
  data = chron; periods = chron.periods; stories = sortStories(chron.stories);
  for (const s of reg.scenes) { sceneById.set(s.id, s); const k = placeKey(s); if (k && !sceneByPlace.has(k)) sceneByPlace.set(k, s); }
  // 按鈕上要顯示時代層與導覽的名稱
  const epIds = new Set(), tourIds = new Set();
  for (const s of stories) for (const g of s.go || []) { if (g.epochs) epIds.add(g.epochs); if (g.tour) tourIds.add(g.tour); }
  await Promise.all([
    loadArchives().then(list => { for (const a of list) if (a.story) notesByStory.set(a.story, [...(notesByStory.get(a.story) || []), a]); }),
    ...[...epIds].map(id => getJSON(`./data/epochs/${id}.json`).then(d => { epochs[id] = d; }).catch(() => {})),
    ...[...tourIds].map(id => getJSON(`./data/tours/${id}.json`).then(d => { tours[id] = d; }).catch(() => {})),
  ]);
  $('heroTitle').firstChild.textContent = chron.title; $('heroEn').textContent = chron.en; $('heroSummary').textContent = chron.summary;
  $('nAll').textContent = stories.length;
  $('n3d').textContent = stories.filter(s => s.go?.some(g => goKind(g) === 'scene')).length;
  $('nPlaces').textContent = new Set(stories.map(s => norm(s.place?.name))).size;
  if (matchMedia('(max-width: 860px)').matches) $('filterBox').open = false;   // 手機先收起篩選
  buildRuler(); buildFilters(); readHash(); wire(); render();
  if (state.focus) requestAnimationFrame(() => focusStory(state.focus, false));
}
main().catch(err => { $('list').innerHTML = `<p class="c-empty">年代記資料載入失敗：${esc(err.message)}</p>`; console.error(err); });

// ---------- 事件簿兩個分頁：年代記（預設）／專題（?tab=topics）----------
// 專題＝捲動故事（data/stories.json）＋事件互動地圖等專題（data/topics.json；locked＝訂閱者限定，簡介公開、地圖要訂閱）
const TOPICS_TAB = new URLSearchParams(location.search).get('tab') === 'topics';
$('tabChron').setAttribute('aria-selected', String(!TOPICS_TAB)); $('tabTopics').setAttribute('aria-selected', String(TOPICS_TAB));
$('chronPane').hidden = TOPICS_TAB; if (TOPICS_TAB) document.querySelector('.c-stat').style.display = 'none';
let topicsAbout = '';
const fixHero = () => { if (!TOPICS_TAB) return; $('heroTitle').firstChild.textContent = '專題'; $('heroEn').textContent = 'TOPICS'; if (topicsAbout) $('heroSummary').textContent = topicsAbout; };
if (TOPICS_TAB) { document.title = '專題｜事件簿｜今昔街影'; fixHero(); [600, 1500, 3000].forEach(t => setTimeout(fixHero, t)); }   // 年代記資料載入後會改標題，再蓋回來
const card = (f) => `<a class="c-feat${f.locked ? ' c-feat-locked' : ''}" href="${esc(f.href)}">
    <span class="c-feat-pic"><img src="${esc(f.poster)}" alt="" loading="lazy">${f.locked ? '<i class="c-lock">★ 訂閱者限定</i>' : ''}</span>
    <span class="c-feat-t"><small>${esc(f.kicker || '')}</small><b>${esc(f.title)}</b><span>${esc(f.lede || '')}</span></span></a>`;
Promise.all([getJSON('data/stories.json').catch(() => ({})), getJSON('data/topics.json').catch(() => ({}))]).then(([st, tp]) => {
  const feats = (st.stories || []).map(f => ({ ...f, href: `./story.html?id=${encodeURIComponent(f.id)}`, poster: `story/${encodeURIComponent(f.id)}/poster.jpg` }));
  const all = [...(tp.topics || []), ...feats];
  if (!TOPICS_TAB || !all.length) return;
  topicsAbout = tp.about || ''; fixHero();
  $('featAbout').textContent = `${all.length} 個專題`;
  $('featList').innerHTML = all.map(card).join('');
  $('features').hidden = false;
});
