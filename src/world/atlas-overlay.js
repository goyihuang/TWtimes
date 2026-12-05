// 島嶼全景整合進全臺立體地景：搜尋、景點標記與預覽卡、中研院古地圖貼地形、切換平面地圖。
// 平面地圖（map.html）保留為「平面」切換：兩邊用同一組經緯度與縮放換算，切過去位置不跑掉。
import { learnHref } from '../atlas/layers.js';
import { Vector3 } from 'three';
import { gsap } from 'gsap';
import { indexScene, scoreScene, normalize } from '../atlas/search.js';
import { sceneHref, modeOf, MODE_LABEL } from '../shared/registry.js';
import { loadPlaces, placeHref } from '../shared/places.js';
import { mountHeritageUI } from './heritage-ui.js';
import { mountTempleUI } from './temple-ui.js';
import { loadTaiwanMd, articlesFor, readingHTML } from '../shared/taiwanmd.js';
import { loadTourIndex, mountTour } from './tour.js';
import { showCredits, creditsOf } from '../shared/credits.js';
import { parseCommand, speechCtor, listenOnce } from '../shared/commands.js';
import { loadEntries, searchAll, bestPlace, histForYear, setSearchHandler, KINDS } from '../shared/site-search.js';
import { mountDossier } from './dossier-ui.js';
import { LC_YEARS, lcId, lcYearOf, loadLandcover, lcSummary } from './landcover.js';
import { ISLAND_VIEW } from './start.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 3D 鏡頭距離 ↔ Leaflet 縮放（約略：z14 ≈ 鳥瞰街區 950 m）
export const distToZoom = d => Math.max(6, Math.min(18, Math.round(14 - Math.log2(Math.max(50, d) / 950))));
export const zoomToDist = z => 950 * 2 ** (14 - z);
export function mapHref({ lat, lng, d }, hist, sel) {
  const p = new URLSearchParams(); if (sel) p.set('sel', sel);
  p.set('v', `${lat.toFixed(4)},${lng.toFixed(4)},${distToZoom(d)}`);
  if (hist) p.set('hist', hist);
  return './map.html#' + p.toString();
}

// 資料上色選單：土地覆蓋九個年份放在同一組
function lensOptions(layers) {
  const lens = layers.filter(l => l.kind === 'lens'), opt = l => `<option value="${l.id}">${esc(l.label)}</option>`;
  const lc = lens.filter(l => l.group === 'landcover');
  return lens.filter(l => l.group !== 'landcover').map(opt).join('') + (lc.length ? `<optgroup label="臺灣百年土地覆蓋（拖年份看變化）">${lc.map(opt).join('')}</optgroup>` : '');
}

export async function mountAtlasOverlay(api, { base = document.baseURI, currentId = null, ui = {} } = {}) {
  let tmd = null; loadTaiwanMd(base).then(d => { tmd = d; });                      // Taiwan.md 延伸閱讀（預覽卡用，晚到就下次打開才有）
  const viewer = document.getElementById('stage')?.parentElement; if (!viewer) return null;
  const [registry, places, overlays, views, tours] = await Promise.all([
    fetch(new URL('data/scene-registry.json', base)).then(r => r.json()).catch(() => ({ scenes: [] })),
    loadPlaces(base).then(d => d.places).catch(() => []),
    fetch(new URL('data/overlays.json', base)).then(r => r.json()).then(d => d.overlays).catch(() => []),
    fetch(new URL('data/views.json', base)).then(r => r.json()).then(d => d.views).catch(() => []),
    loadTourIndex(base).catch(() => []),
  ]);
  api.state.atlasPins = true;   // 景點標記由這裡畫，關掉引擎內建的單一景點標記
  const scenes = registry.scenes.filter(s => Number.isFinite(s.lat) && Number.isFinite(s.lng));
  const regIds = new Set(registry.scenes.map(s => s.id));
  // 搜尋對象：地景資料庫（今昔）＋ 101 處全臺街景
  const items = [
    ...registry.scenes.map(s => ({ kind: 'scene', s, idx: indexScene(s) })),
    ...places.filter(p => !regIds.has(p.id)).map(p => ({ kind: 'place', s: p, idx: indexScene({ name: p.name, aliases: p.aliases, city: p.city, district: p.district, types: [p.kind] }) })),
  ];

  const root = document.createElement('div'); root.className = 'wa'; root.innerHTML = `
    <div class="wa-search" role="search">
      <input id="waQ" type="search" placeholder="搜尋，或說「飛到臺南驛」" autocomplete="off" aria-label="全站搜尋與地圖指令" title="搜尋地名、建物、年代記、影片；也能下指令：飛到臺南驛、臺北車站的今昔檔案、這裡有什麼、開古地圖 1904、切到晚上、下雨。地面點兩下（手機長按）看那一點的今昔檔案。">
      ${speechCtor() ? '<button id="waMic" class="wa-mic" type="button" aria-label="用說的（中文語音指令）" title="用說的：飛到臺南驛、這裡有什麼、切到晚上…"><svg aria-hidden="true" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>' : ''}
      <ol id="waRes" class="wa-res" hidden></ol>
    </div>
    <div class="wa-tools">
      <a id="wa2d" class="wa-btn" href="./map.html" title="切換到平面地圖（同一位置）">平面地圖</a>
      <button id="waTourBtn" class="wa-btn accent" aria-expanded="false" aria-controls="waTours" ${tours.length ? '' : 'hidden'}>故事導覽</button>
      <button id="waCamBtn" class="wa-btn" aria-expanded="false" aria-controls="waCam">鏡頭</button>
      <button id="waLayerBtn" class="wa-btn" aria-expanded="false" aria-controls="waLayer">圖層</button>
      <div id="waTours" class="wa-layer wa-pop" hidden>${tours.map(t => `<button class="wa-tourpick" data-id="${esc(t.id)}"><b>${esc(t.title)}</b><small>${t.stops.length} 站・${esc(t.summary || '')}</small></button>`).join('')}</div>
      <div id="waCam" class="wa-layer wa-pop" hidden>
        <div class="wa-views">${views.map(v => `<button class="wa-btn" data-v="${esc(v.id)}">${esc(v.label)}</button>`).join('')}</div>
        <label class="row"><input id="waOrbit" type="checkbox"> 自動環繞（一操作就停）</label>
      </div>
      <div id="waLayer" class="wa-layer wa-pop" hidden>
        ${api.historyLayers.some(l => l.kind !== 'lens') ? `        <section class="wa-sec"><b>古地圖</b>
        <label>中研院百年歷史地圖<select id="waHist"><option value="">（不疊古地圖）</option>${api.historyLayers.filter(l => l.kind !== 'lens').map(l => `<option value="${l.id}">${esc(l.label)}</option>`).join('')}</select></label>
        <label>透明度<input id="waOp" type="range" min="0.1" max="1" step="0.05"></label>
        <p class="fine" id="waNote"></p>
        <p class="fine">中央研究院「臺灣百年歷史地圖」，CC BY-NC 非商業授權。</p></section>` : `<section class="wa-sec"><b>古地圖</b>
        <p class="fine">中研院百年歷史地圖是非商業授權（CC BY-NC），放在<b>學習區</b>：那裡不放贊助與委託。</p>
        <a class="wa-btn wa-learn" href="${esc(learnHref(location.href))}">到學習區疊古地圖 ↗</a><select id="waHist" hidden></select><input id="waOp" type="range" min="0.1" max="1" step="0.05" hidden><p id="waNote" hidden></p></section>`}
        <section class="wa-sec wa-lens"><b>資料上色</b>
        <label>用開放資料替山形上色<select id="waLens"><option value="">（不上色）</option>${lensOptions(api.historyLayers)}</select></label>
        <div class="wa-lc" id="waLc" hidden>
          <div class="wa-lc-row"><button id="waLcPlay" class="wa-btn" type="button" aria-label="從 1904 播到 2015">▶ 播放</button><b id="waLcYear"></b></div>
          <input id="waLcSlider" type="range" min="0" max="${LC_YEARS.length - 1}" step="1" aria-label="土地覆蓋年份" list="waLcTicks">
          <div class="wa-lc-ticks" aria-hidden="true">${LC_YEARS.map(y => `<span>${String(y).slice(2)}</span>`).join('')}</div>
          <div class="wa-lc-bar" id="waLcBar" aria-label="各類土地比例"></div>
          <p class="fine" id="waLcStat"></p>
        </div>
        <ul class="wa-legend" id="waLegend" hidden></ul><p class="fine" id="waLensNote"></p>
        <p class="fine">和古地圖同時只能疊一層；透明度共用上面的滑桿。<a href="./about.html#sources">出處 ↗</a></p></section>
        ${overlays.map(o => `<section class="wa-sec" data-overlay="${esc(o.id)}"></section>`).join('')}
        <section class="wa-sec"><label class="row"><input id="waModern" type="checkbox"> 顯示現代建物與道路</label></section>
        <p class="fine" id="waCredits"></p>
      </div>
    </div>
    <div class="wa-pins" id="waPins" aria-label="景點標記"></div>
    <article class="wa-card" id="waCard" hidden aria-live="polite"></article>`;
  viewer.appendChild(root);
  const $ = id => root.querySelector('#' + id);

  // ── 搜尋（全頁唯一的搜尋框）：地圖上的景點＋全站資料（建物、年代記、服飾、對照、影片）＋規則式指令 ──
  // 頁首的「搜尋」鈕在這一頁改成聚焦這個框（site-search.js setSearchHandler）
  const q = $('waQ'), res = $('waRes'); let rows = [], hi = 0, site = [];
  loadEntries().then(e => { site = e; if (q.value.trim()) search(); });
  const cmdLabel = c => c.type === 'fly' || c.type === 'dossier' && !c.here ? (() => { const e = findTarget(c.q); return e ? (c.type === 'fly' ? `飛到 ${e.name}` : `${e.name}・地點今昔檔案`) : null; })() : c.label;
  function findTarget(t) {
    const loc = items.map(it => ({ it, sc: scoreScene(t, it.idx) * (it.kind === 'scene' ? 1.15 : 1) })).filter(h => h.sc > 0 && Number.isFinite(h.it.s.lat)).sort((a, b) => b.sc - a.sc)[0];
    if (loc) return { name: loc.it.s.name, lat: loc.it.s.lat, lng: loc.it.s.lng, it: loc.it };
    const e = bestPlace(site, t); return e ? { name: e.title, lat: e.lat, lng: e.lng } : null;
  }
  function search() {
    const t = q.value.trim(); if (!t) { res.hidden = true; return; }
    const cmd = parseCommand(t), cl = cmd && cmdLabel(cmd);
    const local = items.map(it => ({ it, sc: scoreScene(t, it.idx) * (it.kind === 'scene' ? 1.15 : 1) })).filter(h => h.sc > 0).sort((a, b) => b.sc - a.sc).slice(0, cmd ? 4 : 7).map(h => ({ type: 'local', it: h.it }));
    const other = searchAll(site.filter(e => e.kind !== 'scene' && e.kind !== 'place'), t, { per: 2 }).flatMap(g => g.items).slice(0, 4).map(e => ({ type: 'site', e }));
    rows = [...(cl ? [{ type: 'cmd', cmd, label: cl }] : []), ...local, ...other]; hi = 0;
    res.innerHTML = rows.length ? rows.map((r, i) => `<li><button data-i="${i}" ${i === 0 ? 'class="on"' : ''}>${r.type === 'cmd' ? `<b>➤ ${esc(r.label)}</b><small>指令・按 Enter 執行</small>`
      : r.type === 'local' ? `<b>${esc(r.it.s.name)}</b><small>${esc(r.it.s.city || '')}${r.it.s.district ? '・' + esc(r.it.s.district) : ''}・${r.it.kind === 'scene' ? MODE_LABEL[modeOf(r.it.s)] : '全臺街景'}</small>`
      : `<b>${esc(KINDS[r.e.kind].icon)} ${esc(r.e.title)}</b><small>${esc(KINDS[r.e.kind].label)}${r.e.sub ? '・' + esc(r.e.sub) : ''}${Number.isFinite(r.e.lat) ? '・在地圖上看' : ''}</small>`}</button></li>`).join('')
      : `<li class="none">找不到「${esc(t)}」。試試舊名、年份，或指令「這裡有什麼」</li>`;
    res.hidden = false;
  }
  function pick(it) {
    res.hidden = true; q.blur();
    if (!Number.isFinite(it.s.lat)) { location.href = sceneHref(it.s); return; }
    api.flyTo(it.s.lat, it.s.lng, 950).then(() => syncSoon()); openCard(it.kind === 'scene' ? it.s : { ...it.s, _place: true });
  }
  function choose(r) {
    if (!r) return;
    if (r.type === 'local') return pick(r.it);
    res.hidden = true; q.blur();
    if (r.type === 'cmd') return run(r.cmd);
    // 全站其他資料：有座標（建物、年代記）就在地圖上打開那一點的今昔檔案，沒有就到那一頁
    if (Number.isFinite(r.e.lat)) dossier.open({ lat: r.e.lat, lng: r.e.lng }); else location.href = r.e.href;
  }
  const say = t => { const s = document.getElementById('status'); if (s) s.textContent = t; };
  /** 執行指令（只在島嶼全景頁；其他頁 site-search.js 把指令換成連結） */
  function run(c) {
    switch (c.type) {
      case 'fly': { const e = findTarget(c.q); if (!e) return say(`找不到「${c.q}」`); if (e.it) return pick(e.it); api.flyTo(e.lat, e.lng, 950).then(syncSoon); return; }
      case 'dossier': { if (c.here) { const v = api.view(); return dossier.open({ lat: v.lat, lng: v.lng }, { fly: false }); } const e = findTarget(c.q); if (!e) return say(`找不到「${c.q}」`); return dossier.open({ lat: e.lat, lng: e.lng }); }
      case 'hist': {
        if (c.off) { hs.value = ''; hs.onchange(); return; }
        const L = histForYear(c.year, api.historyLayers.filter(l => l.kind !== 'lens'));
        if (!L) { const u = new URL(learnHref(location.href), location.href); const H = histForYear(c.year); if (H) { u.searchParams.set('hist', H.id); u.searchParams.set('modern', '0'); } location.href = u.href; return; }
        hs.value = L.id; hs.onchange(); say(`已疊上 ${L.label}`); return;
      }
      case 'hour': api.setHour(c.h); ui.onHour?.(c.h); syncSoon(); return;
      case 'weather': api.setWeather(c.w); ui.onWeather?.(c.w); syncSoon(); return;
      case 'heritage': heritage?.setOn(c.on); return;
      case 'island': api.flyView({ ll: [ISLAND_VIEW.lat, ISLAND_VIEW.lng], ...ISLAND_VIEW.view }).then(syncSoon); return;
      case 'near': dossier.nearMe(say); return;
      case 'random': { const pool = items.filter(it => Number.isFinite(it.s.lat)); const it = pool[Math.floor(Math.random() * pool.length)]; if (it) dossier.open({ lat: it.s.lat, lng: it.s.lng }, { d: 1800 }); return; }
      case 'map2d': refresh2d(); location.href = a2d.href; return;
      case 'tour': { const t = c.q ? tours.find(x => normalize(x.title).includes(normalize(c.q))) : null; if (t) { card.hidden = true; tour.start(t.id); } else $('waTourBtn').click(); return; }
    }
  }
  q.addEventListener('input', search);
  q.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hi = (hi + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % Math.max(1, rows.length); res.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === hi)); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(rows[hi]); }
    else if (e.key === 'Escape') { res.hidden = true; q.blur(); }
  });
  res.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) choose(rows[+b.dataset.i]); });
  addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) { e.preventDefault(); q.focus(); } });
  setSearchHandler(() => { q.focus(); q.select(); if (q.value.trim()) search(); return true; });
  const mic = $('waMic'); let stopMic = null;
  if (mic) mic.onclick = () => {
    if (stopMic) { stopMic(); return; }
    mic.classList.add('on'); q.value = ''; q.placeholder = '請說：飛到臺南驛、這裡有什麼…';
    stopMic = listenOnce((t, fin) => { q.value = t; search(); if (fin) { const c = parseCommand(t); if (c && rows[0]?.type === 'cmd') choose(rows[0]); } },
      err => { stopMic = null; mic.classList.remove('on'); q.placeholder = '搜尋，或說「飛到臺南驛」'; if (err && err !== 'no-speech' && err !== 'aborted') say(err === 'not-allowed' ? '沒有麥克風權限' : '語音辨識失敗，改用打字也可以'); });
  };

  // ── 古地圖 ──
  const lb = $('waLayerBtn'), lp = $('waLayer'), hs = $('waHist'), op = $('waOp'), mo = $('waModern');
  // 三個彈出面板（導覽、鏡頭、圖層）同時只開一個
  const pops = [[$('waTourBtn'), $('waTours')], [$('waCamBtn'), $('waCam')], [lb, lp]];
  for (const [b, p] of pops) b.onclick = () => { const open = p.hidden; for (const [b2, p2] of pops) { p2.hidden = true; b2.setAttribute('aria-expanded', 'false'); } p.hidden = !open; b.setAttribute('aria-expanded', String(open)); if (open) gsap.fromTo(p, { opacity: 0, y: -6 }, { opacity: 1, y: 0, duration: 0.25, ease: 'power2.out' }); };
  // 資料上色（data-lens.js）和古地圖共用一個貼圖槽：兩個選單互斥
  const ls = $('waLens'), isLens = id => api.historyLayers.find(l => l.id === id)?.kind === 'lens';
  const syncSel = () => { const id = api.state.hist || ''; hs.value = isLens(id) ? '' : id; ls.value = isLens(id) ? id : ''; };
  syncSel(); op.value = api.state.histOp; mo.checked = api.state.modern;
  const note = () => {
    const L = api.historyLayers.find(l => l.id === (api.state.hist || ''));
    const lens = L?.kind === 'lens';
    $('waNote').textContent = !lens && L?.note || '';
    $('waLensNote').textContent = lens ? L.note : '';
    const lg = $('waLegend'); lg.hidden = !lens; lg.innerHTML = lens ? L.legend.map(x => `<li><i style="background:${x.color}"></i>${esc(x.label)}</li>`).join('') : '';
    lcSync(L);
    lb.classList.toggle('on', !!L || !!heritage?.on || !!temples?.on); lb.textContent = L ? (lens ? '圖層・資料' : `圖層・${L.year}`) : '圖層';
    credits(); syncSoon();
  };
  ls.onchange = () => { api.setHistory(ls.value || null, ls.value ? Math.max(+op.value, 0.85) : +op.value); if (ls.value) op.value = api.state.histOp; hs.value = ''; note(); };
  hs.onchange = () => { ls.value = ''; api.setHistory(hs.value || null, +op.value); if (hs.value && api.state.modern) { mo.checked = false; api.setModern(false); } if (!hs.value && !api.state.modern) { mo.checked = true; api.setModern(true); } note(); };
  op.oninput = () => { api.setHistoryOpacity(+op.value); syncSoon(); };
  // ── 土地覆蓋：年份滑桿＋播放＋各類比例條（選了任一年份才出現） ──
  const lcBox = $('waLc'), lcS = $('waLcSlider'), lcPlay = $('waLcPlay'); let lcMeta = null, lcTimer = null;
  loadLandcover(base).then(m => { lcMeta = m; if (!m) root.querySelectorAll('#waLens optgroup').forEach(g => g.remove()); lcSync(api.historyLayers.find(l => l.id === api.state.hist)); });
  function lcSync(L) {
    const y = lcYearOf(L?.id); lcBox.hidden = !y || !lcMeta; if (lcBox.hidden) { lcStop(); return; }
    lcS.value = LC_YEARS.indexOf(y); $('waLcYear').textContent = `${y} 年`;
    const sm = lcSummary(lcMeta, y);
    $('waLcBar').innerHTML = sm ? L.legend.map(c => `<i style="background:${c.color};flex:${(sm.share[c.id] || 0).toFixed(4)}" title="${esc(c.label)} ${Math.round((sm.share[c.id] || 0) * 100)}%"></i>`).join('') : '';
    $('waLcStat').textContent = sm ? `建成區 ${sm.built.toLocaleString()} km²（占 ${(sm.share.built * 100).toFixed(1)}%）${sm.builtX && y !== lcMeta.years[0] ? `，是 ${lcMeta.years[0]} 年的 ${sm.builtX.toFixed(1)} 倍` : ''}；森林占 ${Math.round(sm.share.forest * 100)}%、農地占 ${Math.round(sm.share.farm * 100)}%。` : '';
  }
  const lcSet = i => { ls.value = lcId(LC_YEARS[i]); api.setHistory(ls.value, api.state.histOp); note(); };
  lcS.oninput = () => { lcStop(); lcSet(+lcS.value); };
  function lcStop() { clearInterval(lcTimer); lcTimer = null; lcPlay.textContent = '▶ 播放'; }
  lcPlay.onclick = () => {
    if (lcTimer) return lcStop();
    let i = +lcS.value >= LC_YEARS.length - 1 ? 0 : +lcS.value; lcSet(i);
    lcPlay.textContent = '❚❚ 暫停';
    lcTimer = setInterval(() => { i++; if (i >= LC_YEARS.length) return lcStop(); lcSet(i); }, 1800);
  };

  mo.onchange = () => { api.setModern(mo.checked); syncSoon(); };

  // ── 資料圖層（overlays.json）：目前有文化資產；新的 kind 在這裡接 ──
  let heritage = null, temples = null;
  const layerOn = () => { lb.classList.toggle('on', !!api.state.hist || !!heritage?.on || !!temples?.on); credits(); syncSoon(); };
  for (const o of overlays) {
    const box2 = root.querySelector(`[data-overlay="${o.id}"]`);
    if (o.kind === 'heritage-points') heritage = mountHeritageUI(api, { box: box2, card: $('waCard'), meta: o, scenes: registry.scenes, base, onChange: layerOn });
    if (o.kind === 'temple-points') temples = mountTempleUI(api, { box: box2, card: $('waCard'), meta: o, base, onChange: layerOn });
  }
  // ── 地點今昔檔案：地面點兩下（手機長按）、預覽卡、搜尋、指令都能打開 ──
  const dossier = mountDossier(api, { card: $('waCard'), host: $('waPins'), base, heritage,
    canHist: api.historyLayers.some(l => l.kind !== 'lens'),
    setHist: id => { hs.value = id; hs.onchange(); }, onChange: () => syncSoon() });
  function credits() { $('waCredits').textContent = [heritage?.credit(), temples?.credit()].filter(Boolean).join('；'); showCredits(creditsOf(api)); }

  // ── 鏡頭：預設鏡位（views.json）、自動環繞 ──
  $('waCam').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; const v = views.find(x => x.id === b.dataset.v); api.setOrbit(false); orb.checked = false; api.flyView(v).then(syncSoon); });
  const orb = $('waOrbit'); orb.checked = !!api.state.orbit; orb.onchange = () => { api.setOrbit(orb.checked); syncSoon(); };
  addEventListener('pointerdown', () => { setTimeout(() => { orb.checked = !!api.state.orbit; }, 0); }, true);

  // ── 故事導覽 ──
  const tour = mountTour(api, viewer, tours, { setHeritage: v => heritage?.setOn(v), onChange: () => { syncSel(); op.value = api.state.histOp; mo.checked = api.state.modern; note(); } });
  $('waTours').onclick = e => { const b = e.target.closest('[data-id]'); if (!b) return; $('waTours').hidden = true; $('waTourBtn').setAttribute('aria-expanded', 'false'); card.hidden = true; tour.start(b.dataset.id); };

  // ── 網址記住畫面：位置、鏡頭、古地圖、圖層篩選、導覽站；分享出去打開就是同一個畫面 ──
  const baseShare = api.shareURL.bind(api);
  api.shareURL = () => { const u = new URL(baseShare()); heritage?.url(u); temples?.url(u); tour.url(u); dossier.url(u); return u.href; };
  let syncT = 0;
  function syncSoon() { clearTimeout(syncT); syncT = setTimeout(() => { try { history.replaceState(history.state, '', api.shareURL()); } catch { } }, 700); }
  api.controls.addEventListener('end', syncSoon);
  note(); credits();

  // ── 景點標記：HTML 標記跟著 3D 位置投影；已上線的今昔場景一律顯示，全臺街景在近處才顯示 ──
  const pinsBox = $('waPins');
  const pins = [
    ...scenes.map(s => ({ s, live: modeOf(s) === 'history3d' })),
    ...places.filter(p => !regIds.has(p.id)).map(p => ({ s: { ...p, _place: true }, live: false, minor: true })),
  ].map(p => {
    const b = document.createElement('button'); b.type = 'button';
    b.className = 'wa-pin' + (p.live ? ' live' : '') + (p.minor ? ' minor' : '') + (p.s.id === currentId ? ' cur' : '');
    b.innerHTML = `<i></i><span>${esc(p.s.name)}<em class="wa-more" hidden></em></span>`; b.title = p.s.name;
    b.onclick = e => {
      e.stopPropagation();
      // 遠近分級：被收起來的鄰近景點掛在這個標記上（「＋2」），點徽章就飛近一點展開
      if (e.target.closest('.wa-more') && p.group?.length) { const g = [p, ...p.group], lat = g.reduce((a, q) => a + q.s.lat, 0) / g.length, lng = g.reduce((a, q) => a + q.s.lng, 0) / g.length; const d = api.camera.position.distanceTo(api.controls.target); api.flyTo(lat, lng, Math.max(900, d / 4)); return; }
      openCard(p.s);
    };
    pinsBox.appendChild(b);
    const [x, z] = api.frame.toWorld(p.s.lng, p.s.lat);
    return { ...p, b, x, z };
  });
  const V = new Vector3(); let lastKey = '';
  function place() {
    const cam = api.camera, r = pinsBox.getBoundingClientRect(), d = cam.position.distanceTo(api.controls.target);
    const clean = document.body.classList.contains('clean-view') || api.state.walk;
    const key = [cam.position.x, cam.position.y, cam.position.z, r.width, r.height, clean].map(v => typeof v === 'number' ? v.toFixed(1) : v).join();
    if (key === lastKey) return; lastKey = key;
    for (const p of pins) {
      const show = !clean && (p.minor ? d < 25000 : d < 2500000 || p.live);
      if (!show) { p.b.hidden = true; continue; }
      // 太遠的標記擠在地平線上：全臺街景只顯示鏡頭距離 4 倍內、今昔景點 25 倍內（全臺俯瞰時全部顯示）
      const far = Math.hypot(p.x - cam.position.x, p.z - cam.position.z);
      if (d < 150000 && far > Math.max(3000, d * (p.live ? 25 : 4))) { p.b.hidden = true; continue; }
      V.set(p.x, api.heightAt(p.x, p.z) + 10, p.z).project(cam);
      const off = V.z > 1 || Math.abs(V.x) > 1.05 || Math.abs(V.y) > 1.05 || (-V.y * 0.5 + 0.5) * r.height < 70;
      p.b.hidden = off; if (off) continue;
      p.sx = (V.x * 0.5 + 0.5) * r.width; p.sy = (-V.y * 0.5 + 0.5) * r.height;
      p.b.style.transform = `translate(${p.sx}px, ${p.sy}px)`;
      p.b.classList.toggle('far', d > 60000 && !p.live);
    }
    declutter();
  }
  // ── 遠近分級（借鏡 usaciv 的 LOD）：拉遠時標籤互相重疊的景點收成一個，標上「＋N」；拉近自然分開 ──
  const prio = p => (p.s.id === currentId ? 4 : 0) + (p.live ? 2 : 0) + (p.minor ? 0 : 1);
  function declutter() {
    const shown = pins.filter(p => !p.b.hidden && !p.b.classList.contains('far')).sort((a, b) => prio(b) - prio(a) || a.s.lat - b.s.lat);
    const kept = [];
    for (const p of shown) {
      p.group = [];
      p.w ||= p.b.querySelector('span').offsetWidth || 80;
      const host = kept.find(k => Math.abs(k.sx - p.sx) < (k.w + p.w) / 2 + 6 && Math.abs(k.sy - p.sy) < 26);
      if (host) { host.group.push(p); p.b.hidden = true; } else kept.push(p);
    }
    for (const k of kept) {
      const m = k.b.querySelector('.wa-more'), n = k.group.length;
      m.hidden = !n; if (n) { m.textContent = '＋' + n; m.title = '附近還有：' + k.group.map(q => q.s.name).join('、') + '（點一下飛近展開）'; }
    }
  }
  (function loop() { place(); requestAnimationFrame(loop); })();

  // ── 預覽卡 ──
  const card = $('waCard');
  function openCard(s) {
    const isPlace = s._place || !regIds.has(s.id), href = isPlace ? placeHref(s) : sceneHref(s);
    const years = (s.eras || []).map(e => e.year).filter(Boolean);
    card.innerHTML = `<button class="wa-x" aria-label="關閉">×</button>
      ${s.thumbnail ? `<img src="${esc(new URL(s.thumbnail, base).href)}" alt="">` : ''}
      <div><small>${esc(s.city || '')}${s.district ? '・' + esc(s.district) : ''}・${isPlace ? '全臺街景' : MODE_LABEL[modeOf(s)]}</small>
      <h3>${esc(s.name)}</h3>${years.length ? `<p class="yrs">${years.map(esc).join(' → ')}</p>` : ''}
      ${s.summary ? `<p>${esc(s.summary.slice(0, 90))}${s.summary.length > 90 ? '…' : ''}</p>` : ''}
      ${readingHTML(tmd, articlesFor(tmd, isPlace ? 'places' : 'scenes', s.id))}
      <div class="wa-acts"><a class="go" href="${esc(href)}">${isPlace || modeOf(s) === 'modern' ? '進入全臺街景' : '進入 3D 今昔'} ↗</a>
      ${s.extra ? `<a href="${esc(new URL(s.extra.href, base).href)}">${esc(s.extra.label)}</a>` : ''}<button class="fly">飛近一點</button><button class="dos" title="八時代摘要、附近建物、文化資產、古地圖年代、年代記">今昔檔案</button><a href="${esc(mapHref({ lat: s.lat, lng: s.lng, d: 950 }, api.state.hist, isPlace ? null : s.id))}">平面地圖</a></div></div>`;
    card.hidden = false;
    card.querySelector('.wa-x').onclick = () => { card.hidden = true; };
    card.querySelector('.fly').onclick = () => api.flyTo(s.lat, s.lng, 420);
    card.querySelector('.dos').onclick = () => dossier.open({ lat: s.lat, lng: s.lng });
  }

  // ── 平面地圖連結：帶目前位置與古地圖 ──
  const a2d = $('wa2d');
  const refresh2d = () => { a2d.href = mapHref(api.view(), isLens(api.state.hist) ? null : api.state.hist) + (heritage?.on ? '&her=1' : ''); };
  a2d.addEventListener('pointerenter', refresh2d); a2d.addEventListener('focus', refresh2d); a2d.addEventListener('click', refresh2d);
  return { openCard, heritage, temples, tour, views, dossier, run: t => { const c = parseCommand(t); if (c) run(c); return c; }, search: t => { q.value = t; search(); return rows.filter(r => r.type === 'local').map(r => r.it.s.id); } };
}
export { normalize };
