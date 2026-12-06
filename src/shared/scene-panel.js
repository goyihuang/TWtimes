// 共用場景介面：所有 3D 場景（臺中、彰化、臺北、高雄、臺南、圓山）都用這一組控制項。
// 以臺南為標準：年代列、鏡位、焦距、天氣、時刻、漫步、今昔並排、拍照、分享、純畫面、重建依據與可信度。
//
// 用法：
//   const panel = mountScenePanel({ title, en, story? });
//   const api = await createXxx(canvas, panel.ui);   // 引擎在狀態改變時呼叫 panel.ui.onEra / onShot / onWalk
//   panel.bind(api);
//
// 場景 API（引擎回傳的物件，見 docs/scene-contract.md）：
//   eras: [{ id, year, name, en?, story, evidence: [[項目, 'A'|'B'|'C', 依據], …] }]
//   shots: [{ name }]
//   state: { era, shot, mm?, weather?, hour?, walk? }
//   setEra(i) setShot(i) snapshot() → canvas  compare() → { canvas, title }  shareURL() → string
//   選配：setFocal(mm) setWeather(key) weathers { key: 名稱 } setHour(h) toggleWalk() zoom(f) toggles [{ id, label, title?, on, set(on) }]
//         extraLinks [{ label, href }]
import './scene-panel.css';
import { mountStudio } from './scene-tools.js';
import { mountTimeline } from './timeline.js';
import { mountStory } from './story.js';
import { stampCredits, showCredits, creditsOf } from './credits.js';
import { fromThree } from '../compare/links.js';
import { mountWeatherFx, FX_WEATHERS, FX_BASE } from './weather-fx.js';
import { mountWonders } from './wonders.js';
import { mountThemes } from './themes.js';
import { shortcutsTable, mountShortcuts } from './shortcuts.js';
import { rememberSections } from './panel-sections.js';
import { makeShareCard, deliverCard } from './share-card.js';
import { requireSupporter } from './supporter.js';
import { mountSceneStats, sceneOfPage } from './scene-stats.js';
import { mountSceneVideos } from './scene-videos.js';
import { scenePlaceKey } from './registry.js';
import { mountSceneGames, placeGames } from './scene-games.js';
import { mountEncounters } from './encounters.js';

const el = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[k]));
export const fmtHour = h => String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.round((h % 1) * 60) % 60).padStart(2, '0');
export const CONFIDENCE = { A: '照片或官方文字直接佐證', B: '依照片比例推估', C: '示意' };

export function mountScenePanel({ title, en, story = '', host = el('scenePanel') || el('places'), eraHost } = {}) {
  document.body.classList.add('scene-panel-ready');
  host.classList.add('sp');
  // 面板分三區（2026-12-01 迭代三）：「場景」一直展開；「片場工具」「印章與小互動」可收合，展開狀態記在瀏覽器
  // 2026-12-06 使用者要每一區都能收放：這個年代、畫面設定、帶走這個畫面也改成可收合（展開狀態一樣記在瀏覽器），頂端有「全部收合／展開」
  host.innerHTML = `<div class="sp-top"><button type="button" class="sp-fold" id="spFold" aria-label="全部收合或展開">全部收合</button></div>
<details class="sp-sec" data-sec="story" open><summary>這個年代<small>重建說明</small></summary><p id="story" class="sp-story">${esc(story)}</p></details>
<details class="sp-sec sp-main" data-sec="view" open aria-label="場景"><summary>畫面設定<small>鏡位、焦距、天氣、時刻</small></summary>
<label class="sp-row" data-need="shots">鏡位<select id="shot"></select></label>
<label class="sp-row" data-need="setFocal">焦距 <output id="mmOut">35 mm</output><input id="mm" type="range" min="16" max="105" step="1" value="35"></label>
<label class="sp-row" data-need="setWeather">天氣<select id="weather"></select></label>
<label class="sp-row" data-need="setHour">時刻 <output id="clock"></output><input id="hour" type="range" min="0" max="23.75" step=".25" value="15.5"></label>
</details>
<details class="sp-sec" data-sec="take" open><summary>帶走這個畫面<small>並排、網址、分享圖、純畫面</small></summary><div class="sp-actions"><button id="tnWalk" data-need="toggleWalk" aria-pressed="false">漫步</button><button id="compare" data-need="compare">今昔並排</button><a id="spCompare" class="sp-compare" hidden title="同一個鏡位，滑動或並排比較這裡的各個年代">今昔滑動對照 ↗</a><button id="share" data-need="shareURL" title="複製網址：年代、鏡位、天氣時刻都會一樣">複製網址</button><button id="shareCard" data-need="snapshot" title="1600×900 圖片，下方附景點、年代、出處與網址（手機可直接分享）">分享圖</button><button id="cleanView" aria-pressed="false" title="隱藏畫面上的按鈕與標題（H）">純畫面</button></div>
</details>
<div class="sp-sec sp-extra"><div class="sp-links" id="spLinks" hidden></div><div class="sp-game" id="spGame"></div></div>
<details class="sp-sec sp-stats" data-sec="stats" open><summary>今昔數字<small>旅客、文化資產、年代</small></summary><div id="spStats" hidden></div></details>
<details class="sp-sec sp-videos" data-sec="videos" id="spVideos" open><summary>AI 想像影片<small>果一ai想的音樂 MV 與今昔影片</small></summary><div class="spv-body" hidden><div class="spv-list"></div><p class="sp-note">按一下就在畫面上播放，鏡頭會跟著年代自動巡覽。<a class="spv-more" href="./videos.html">全部影片 ↗</a></p></div></details>
<details class="sp-sec" data-sec="studio"><summary>片場工具<small>轉場、縮時、運鏡、參數</small></summary>
<div class="sp-params" id="spParams" hidden></div>
<div class="sp-toggles" id="spToggles" hidden></div>
<div class="sp-studio" id="spStudio"></div></details>
<details class="sp-sec" data-sec="wonders"><summary>節日與小互動<small>節日換裝、蓋章、祭典之夜</small></summary><div class="sp-theme" id="spTheme" hidden></div><div class="sp-wonders" id="spWonders"></div></details>
<details id="evidence" class="sp-sec sp-evidence" data-sec="evidence"><summary>重建依據與可信度</summary><table id="evTable"></table><p class="sp-note">A：${CONFIDENCE.A}　B：${CONFIDENCE.B}　C：${CONFIDENCE.C}　<a href="./about.html">全站資料年鑑 ↗</a></p><p class="sp-ev-more" id="spEvMore"></p></details>
<details class="sp-sec" data-sec="keys"><summary>快捷鍵<small>按 ? 隨時開啟</small></summary>${shortcutsTable('scene', ...(document.body.classList.contains('world-platform') ? ['world'] : []))}</details>
<p id="status" class="sp-status" role="status">載入中…</p>`;

  rememberSections(host);
  // 全部收合／全部展開：看目前有沒有任何一區是打開的
  {
    const fold = el('spFold'), secs = () => [...host.querySelectorAll('details[data-sec]:not([hidden])')];
    const sync = () => { fold.textContent = secs().some(d => d.open) ? '全部收合' : '全部展開'; };
    fold.onclick = () => { const close = secs().some(d => d.open); for (const d of secs()) d.open = !close; sync(); };
    host.addEventListener('toggle', sync, true); sync();
  }
  mountShortcuts('scene', ...(document.body.classList.contains('world-platform') ? ['world'] : []));

  // 年代列：沿用首頁「時空切換」的位置
  // 舊的「昔／今」兩鍵留在頁面上（app.js 仍會更新它們）但隱藏，旁邊放新的年代列
  let bar = eraHost || document.querySelector('.time-switch');
  if (bar.querySelector('#old')) { const nb = bar.cloneNode(false); bar.after(nb); bar.hidden = true; bar = nb; }
  bar.id = 'eras'; bar.classList.add('sp-eras'); bar.replaceChildren();
  // 年代列改成可拖曳的時間軸（src/shared/timeline.js）：年代之間連續過渡
  const timeline = mountTimeline(bar);
  // 故事模式（捲動敘事，src/shared/story.js）：每個年代一章，捲動時連續過渡
  const storyMode = mountStory(timeline);
  // 全站快捷鍵：[ ] 上一個／下一個年代，P 依序播放（輸入框、漫步中不作用）
  addEventListener('keydown', e => {
    if (!api || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || api.state?.walk) return;
    if (e.key === '[' || e.key === ']') { timeline.go(Math.round(timeline.pos) + (e.key === ']' ? 1 : -1)); e.preventDefault(); }
    else if ((e.key === 'p' || e.key === 'P') && !e.target.closest?.('.tl-track')) timeline.toggleTour();
  });

  // 走路提示
  const stage = el('stage');
  if (stage && !el('walkHint')) stage.insertAdjacentHTML('beforeend', '<div id="walkHint" hidden></div>');

  let api = null, studio = null, wonders = null, wonderSeq = 0, themes = null, sceneGames = null, encounters = null;
  const fxHost = el('viewer') || el('stage')?.parentElement;
  const fx = fxHost ? mountWeatherFx(fxHost, { hour: () => api?.state?.hour ?? 12 }) : null;
  // 今昔對照頁（compare.html）：依目前地點、年代、鏡位帶過去；畫面左上也放一顆
  let compareScenes = null;
  fetch('data/compare.json').then(r => r.json()).then(d => { compareScenes = d.scenes; refreshCompare(); }).catch(() => {});
  const info = document.querySelector('.scene-info');
  if (info && !el('viewCompare')) info.insertAdjacentHTML('beforeend', '<a id="viewCompare" class="view-compare" hidden title="同一個鏡位，滑動或並排比較這裡的各個年代">今昔對照 ↗</a>');
  // 畫面左上已有「今昔對照」就不在面板重複放一顆（只在沒有畫面標題列的頁面才用面板那顆）
  if (el('viewCompare')) el('spCompare')?.remove();
  function refreshCompare() {
    if (!api || !compareScenes) return;
    const place = api.placeKey || new URLSearchParams(location.search).get('place'), e = api.eras?.[api.state.era];
    const href = e ? fromThree(compareScenes, place, e.id, api.state.shot ?? 0) : null;
    for (const n of [el('spCompare'), el('viewCompare')]) if (n) { n.hidden = !href; if (href) n.href = href; }
  }
  const status = t => { el('status').textContent = t; };
  const renderEvidence = e => {
    el('evTable').innerHTML = (e.evidence || []).map(([k, c, s]) => `<tr><td>${esc(k)}</td><td class="c-${esc(c)}">${esc(c)}</td><td>${esc(s)}</td></tr>`).join('') || '<tr><td colspan="3">尚未整理</td></tr>';
  };
  const ui = {
    status,
    onEra(i) {
      if (!api) { ui._pendingEra = i; return; }
      const e = api.eras[i]; if (!e) return;
      timeline.setEra(i); storyMode?.setEra(i);
      const set = (id, v) => { const n = el(id); if (n && v != null) n.textContent = v; };
      if (!api.keepCaption) { set('viewYear', e.year); set('viewName', e.name); set('viewEnglish', e.en || en); set('modelInfo', `${e.year}・${e.name}（第 ${i + 1}／${api.eras.length} 個年代）　${matchMedia('(hover: hover)').matches ? '拖曳時間軸或按 [ ] 切換年代' : '拖曳下方時間軸切換年代'}`); }
      set('story', e.story);
      renderEvidence(e);
      studio?.refresh(); refreshCompare(); sceneGames?.onEra(i);
    },
    onShot(i) {
      if (!api) return;
      el('shot').value = String(i); refreshCompare();
      if (api.setFocal && api.state.mm) { el('mm').value = api.state.mm; el('mmOut').textContent = api.state.mm + ' mm'; }
    },
    onHour(h) { const n = el('hour'); if (n && document.activeElement !== n) n.value = h; const c = el('clock'); if (c) c.textContent = fmtHour(h); },
    onWeather(w) { const n = el('weather'); if (!n || FX_BASE[n.value] === w) return; n.value = w; fx?.set(w); },
    onToggle() { (api?.toggles || []).forEach(t => t.button?.setAttribute('aria-pressed', String(!!t.on()))); },
    onWalk(on) { el('tnWalk').setAttribute('aria-pressed', String(on)); el('orbitBtn')?.classList.toggle('on', !on); el('walkBtn')?.classList.toggle('on', !!on); const h = el('walkHint'); if (h) { h.hidden = !on || !api?.walkHint; if (api?.walkHint) h.textContent = api.walkHint; } },
  };

  function bind(a) {
    api = a; host.classList.add('sp-bound');
    // 依能力隱藏控制項：不支援的功能不放假按鈕
    host.querySelectorAll('[data-need]').forEach(n => { const k = n.dataset.need; n.hidden = !(k === 'shots' ? a.shots?.length : a[k]); });
    timeline.bind(a); storyMode?.bind(a);
    el('shot').replaceChildren(...(a.shots || []).map((s, i) => new Option(s.name, i)));
    el('shot').value = String(a.state.shot ?? 0);
    el('shot').onchange = () => a.setShot(+el('shot').value);
    if (a.setFocal) {
      el('mm').value = a.state.mm ?? 35; el('mmOut').textContent = (a.state.mm ?? 35) + ' mm';
      el('mm').oninput = () => { a.setFocal(+el('mm').value); el('mmOut').textContent = el('mm').value + ' mm'; };
    }
    if (a.setWeather) {
      // 引擎有雨天就加上雷雨、颱風（引擎照樣下雨，閃電與強風由畫面特效疊上）
      const ws = { ...(a.weathers || { clear: '晴天', cloudy: '多雲', rain: '雨天', fog: '晨霧' }) };
      if (ws.rain) Object.assign(ws, FX_WEATHERS);
      el('weather').replaceChildren(...Object.entries(ws).map(([k, v]) => new Option(v, k)));
      el('weather').value = a.state.weather; fx?.set(a.state.weather);
      // 分享網址的畫面特效天氣（?fx=storm|typhoon）：引擎照樣收 rain
      const fxq = new URLSearchParams(location.search).get('fx');
      if (FX_BASE[fxq] && !bind.fxDone) { bind.fxDone = true; el('weather').value = fxq; fx?.set(fxq); a.setWeather(FX_BASE[fxq]); }
      el('weather').onchange = () => { const w = el('weather').value; fx?.set(w); a.setWeather(FX_BASE[w] || w); };
    } else fx?.set(null);
    if (a.setHour) {
      el('hour').value = a.state.hour; el('clock').textContent = fmtHour(a.state.hour);
      el('hour').oninput = () => { studio?.stopLapse(); a.setHour(+el('hour').value); el('clock').textContent = fmtHour(+el('hour').value); };
    }
    el('tnWalk').onclick = () => a.toggleWalk();
    // 畫面右下的「環繞／步行」與面板的「漫步」同步
    const modes = document.querySelector('.view-modes');
    if (modes) modes.hidden = !a.toggleWalk;
    // 畫面右下已有「環繞／步行／飛行」，面板的「漫步」不重複顯示（按鈕留著給快捷鍵與舊引擎同步狀態）
    if (modes && !modes.hidden) el('tnWalk').hidden = true;
    if (a.toggleWalk) { el('orbitBtn').onclick = () => { if (a.state.walk) a.toggleWalk(); }; el('walkBtn').onclick = () => { if (!a.state.walk) a.toggleWalk(); }; }
    // 出處集中在「重建依據與可信度」：畫面下方的「街景與資料來源」、左上的「對照原照」收進這裡（同一個對話框，只是換入口）
    {
      const more = el('spEvMore'), pairs = [['plate', '老照片對照'], ['sourceBtn', '完整出處與重建方法']];
      if (more) {
        more.innerHTML = pairs.filter(([id]) => el(id) && getComputedStyle(el(id)).display !== 'none').map(([id, l]) => `<button type="button" data-open="${id}">${l} ↗</button>`).join('');
        more.onclick = e => { const b = e.target.closest('[data-open]'); if (b) el(b.dataset.open)?.click(); };
        for (const [id] of pairs) el(id)?.classList.add('sp-moved');
      }
    }
    // 第三種看法「飛行」：環繞、步行、飛行並列（scene-flight.js；島嶼全景有自己的飛行模式）
    if ((a.camera || a.app?.camera) && !a.flight?.native) {
      if (modes) { modes.hidden = false; el('walkBtn').hidden = !a.toggleWalk; }
      import('./scene-flight.js').then(m => m.mountSceneFlight(a)).catch(err => console.warn('飛行模式載入失敗', err));
    }
    el('compare').onclick = () => { const { canvas, title: t } = a.compare(); window.saveScenePhoto(stampCredits(canvas, creditsOf(a)), t); status('今昔並排已存入「我的攝影」'); };
    // 種子網址：加上畫面特效天氣（雷雨、颱風）、場景小互動的種子與祭典之夜，打開就是同一刻
    const fullURL = () => {
      let u = studio?.decorateURL ? studio.decorateURL(a.shareURL()) : a.shareURL();
      const url = new URL(u, location.href), w = el('weather')?.value;
      if (FX_BASE[w]) url.searchParams.set('fx', w); else url.searchParams.delete('fx');
      u = wonders ? wonders.decorateURL(url.href) : url.href;
      if (themes) u = themes.decorateURL(u);
      return u;
    };
    el('share').onclick = async () => {
      const u = fullURL(); history.replaceState(null, '', u);
      try { await navigator.clipboard.writeText(u); status('已複製場景網址：年代、鏡位、天氣時刻與場景裡的小變化都會一樣'); } catch { status(u); }
    };
    // 分享圖（src/shared/share-card.js）：1600×900，下方說明條寫景點、年代、出處與網址
    el('shareCard').onclick = async () => {
      const u = a.shareURL ? fullURL() : location.href; if (a.shareURL) history.replaceState(null, '', u);
      const e = a.eras?.[a.state.era] || {}, sc = await sceneOfPage().catch(() => null);
      const place = sc?.name || title || el('viewName')?.textContent || '';
      const credits = creditsOf(a).length ? creditsOf(a) : sc?.license ? [sc.license] : [];
      const card = makeShareCard(fx ? fx.composite(a.snapshot()) : a.snapshot(), { place, year: e.year || '', era: e.name && e.name !== place ? e.name : (e.story || '').slice(0, 40), credits, url: u });
      const r = await deliverCard(card, { filename: `${place}${e.year ? '-' + e.year : ''}.jpg`, title: `${place} ${e.year || ''}`.trim(), url: u });
      status(r === 'shared' ? '已叫出分享選單' : r === 'download' ? '分享圖已下載（1600×900，附景點、年代、出處與網址）' : r === 'cancel' ? '' : '分享圖產生失敗，請改用快門');
    };
    el('cleanView').onclick = toggleClean;
    const tg = el('spToggles'); tg.hidden = !a.toggles?.length;
    tg.replaceChildren(...(a.toggles || []).map(t => {
      const b = document.createElement('button'); b.textContent = t.label; if (t.title) b.title = t.title; b.setAttribute('aria-pressed', String(!!t.on()));
      b.onclick = () => { t.set(!t.on()); b.setAttribute('aria-pressed', String(!!t.on())); }; t.button = b; return b;
    }));
    // 片場參數（選配）：params [{ id, label, min, max, step, unit, format?(v), get(), set(v) }]、actions [{ label, title?, run() }]
    const pr = el('spParams'); pr.hidden = !a.params?.length;
    pr.replaceChildren(...(a.params || []).map(p => {
      const row = document.createElement('label'); row.className = 'sp-row';
      const fmt = v => p.format ? p.format(+v) : (p.unit === '×' ? (+v).toFixed(2) : v) + (p.unit || '');
      row.innerHTML = `${esc(p.label)} <output>${esc(fmt(p.get()))}</output><input type="range" min="${p.min}" max="${p.max}" step="${p.step}" value="${p.get()}" data-param="${esc(p.id)}">`;
      const inp = row.querySelector('input'), out = row.querySelector('output');
      inp.oninput = () => { p.set(+inp.value); out.textContent = fmt(inp.value); };
      return row;
    }));
    for (const act of a.actions || []) {
      const b = document.createElement('button'); b.textContent = act.label; if (act.title) b.title = act.title; b.className = 'sp-action';
      b.onclick = () => act.run(); el('spToggles').append(b); el('spToggles').hidden = false;
    }
    studio = mountStudio(el('spStudio'), a, { ui, status, title: title || el('viewName')?.textContent || '', timeline });
    showCredits(creditsOf(a)); refreshCompare();
    // 今昔數字卡（src/shared/scene-stats.js）：車站旅客、附近文化資產、年代跨度，每個數字標出處
    mountSceneStats(el('spStats')).catch(err => console.warn('scene-stats', err));
    // AI 想像影片（src/shared/scene-videos.js）：這個景點的 MV，可在畫面上邊聽邊巡覽年代
    mountSceneVideos(el('spVideos'), { timeline }).catch(err => console.warn('scene-videos', err));
    const links = el('spLinks'); links.hidden = !a.extraLinks?.length;
    links.innerHTML = (a.extraLinks || []).map(l => `<a href="${esc(l.href)}">${esc(l.label)}　↗</a>`).join('');
    // 共用框架按鈕（首頁原有場景保留自己的快門與縮放）
    const on = (id, fn) => { const n = el(id); if (n && a.frameButtons !== false) n.onclick = fn; };
    on('resetView', () => a.setShot(+el('shot').value));
    if (a.zoom) { on('plus', () => a.zoom(0.82)); on('minus', () => a.zoom(1.22)); }
    on('shutter', () => { const c = stampCredits(window.cropToGuide(fx ? fx.composite(a.snapshot()) : a.snapshot()), creditsOf(a)); window.saveScenePhoto(c, (el('viewYear')?.textContent || '') + ' · ' + (el('viewName')?.textContent || title)); });
    on('full', () => document.fullscreenElement ? document.exitFullscreen() : el('viewer').requestFullscreen());
    ui.onEra(ui._pendingEra ?? a.state.era); ui.onShot(a.state.shot ?? 0); ui.onWalk(!!a.state.walk);
    // 遊戲邀請（遊戲台 src/game/invites.js）：這個地點有時光走讀的鬼或關卡，就在場景區放一顆按鈕；沒有就不放
    mountGameInvite(a);
    // 場景裡的小互動（src/shared/wonders.js）：鴿子、燈籠、人力車、貓、印章帖、祭典之夜
    wonders?.dispose(); wonders = null; el('spWonders').replaceChildren();
    const seq = ++wonderSeq;
    mountWonders(a, { viewer: el('viewer'), bookHost: el('spWonders'), status, onHour: h => ui.onHour(h) })
      .then(w => { if (seq !== wonderSeq || api !== a) { w?.dispose(); return; } wonders = w; window.twWonders = w; })
      .catch(err => console.warn('wonders', err));
    // 偶遇泡泡（src/shared/encounters.js）：隨機冒出、一陣子就消失的「看我」「找東西」「找不同」「角色搭話」
    encounters?.dispose(); encounters = null;
    mountEncounters(a, { viewer: el('viewer'), place: scenePlaceKey(a.placeKey, location.search), games: () => sceneGames, status })
      .then(e => { if (seq !== wonderSeq || api !== a) { e?.dispose(); return; } encounters = e; window.twEncounters = e; })
      .catch(err => console.warn('偶遇泡泡', err));
    // 節日換裝主題層（src/shared/themes.js）：春節、中秋、跨年；日期內自動套用
    themes?.dispose(); themes = null;
    mountThemes(a, { host: el('spTheme'), status, onHour: h => ui.onHour(h) })
      .then(t => { if (seq !== wonderSeq || api !== a) { t?.dispose(); return; } themes = t; window.twThemes = t; })
      .catch(err => console.warn('themes', err));
    // 片場「場景底景」：片場用隱藏 iframe 開這頁，呼叫 twBakeSet() 把目前年代烘成 GLB（src/shared/set-bake.js）
    window.twScene = a; window.twBakeSet = opts => import('./set-bake.js').then(m => m.bakeSet(a, opts));
    dispatchEvent(new CustomEvent('tw-scene-ready'));
    const loading = el('loading'); if (loading) loading.hidden = true;
    if (el('status').textContent === '載入中…') status('');
  }
  let gameSeq = 0;
  function mountGameInvite(a) {
    const host = el('spGame'); if (!host) return;
    host.replaceChildren(); const seq = ++gameSeq, place = scenePlaceKey(a.placeKey, location.search);
    sceneGames?.dispose(); sceneGames = null;
    if (!place) return;
    // 有「現場任務」的地點（public/data/scene-games.json）：小遊戲直接在 3D 畫面上玩（src/shared/scene-games.js），不再邀去另一頁
    placeGames(place).then(cfg => {
      if (seq !== gameSeq || api !== a) return;
      if (cfg) return mountSceneGames(a, { viewer: el('viewer'), place, panelHost: host, status }).then(g => { if (seq !== gameSeq || api !== a) { g?.dispose(); return; } sceneGames = g; window.twSceneGames = g; });
      const box = document.createElement('div');
      return import('../game/invites.js').then(m => m.mountInvite(box, { place })).then(x => { if (x && seq === gameSeq) host.append(box); });
    }).catch(err => console.warn('遊戲邀請', err));
  }
  function sync() { if (!api) return; ui.onEra(api.state.era); ui.onShot(api.state.shot ?? 0); ui.onWalk(!!api.state.walk); (api.toggles || []).forEach(t => t.button?.setAttribute('aria-pressed', String(!!t.on()))); }
  function toggleClean() { const c = document.body.classList.toggle('clean-view'); el('cleanView').setAttribute('aria-pressed', String(c)); }
  addEventListener('keydown', e => { if ((e.key === 'h' || e.key === 'H') && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !api?.state.walk) toggleClean(); });

  return { ui, bind, sync, status, timeline, storyMode, setStory(t) { el('story').textContent = t; } };
}

// 「我的攝影」：首頁框架提供 saveTainanPhoto；沒有框架時直接下載
window.saveScenePhoto = (canvas, title) => {
  if (window.saveTainanPhoto) return window.saveTainanPhoto(canvas, title);
  if (!requireSupporter('下載照片')) return;
  const a = document.createElement('a'); a.download = (title || '今昔街影') + '.jpg'; a.href = canvas.toDataURL('image/jpeg', 0.9); a.click();
};

// 失敗時的統一訊息
export function showLoadError(name, err) {
  console.error(err);
  const l = el('loading'); if (l) { l.hidden = false; const msg = String(err?.message || err), net = /連線|fetch|network|逾時|timeout/i.test(msg);
    l.textContent = net ? `${name}載入失敗：${msg.replace(/（.*$/, '')}。資料來源暫時連不上，請稍後重新整理，或從上方換一處。` : `${name}載入失敗：${msg}。請確認瀏覽器已開啟硬體加速後重新整理。`; }
}
