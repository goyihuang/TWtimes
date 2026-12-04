// 全臺地圖的「地點今昔檔案」卡：在地面點兩下（手機長按），或從預覽卡、搜尋、指令打開。
// 彙整邏輯在 src/shared/place-dossier.js（純函式）；這裡只負責選點、載資料、畫卡片與地面標記。
// 網址：dos=緯度,經度（或 dos=1 搭配 ll）打開就展開檔案；dos=me 用目前位置。
import { Vector3 } from 'three';
import { gsap } from 'gsap';
import { buildDossier, ERAS8, ICE_NOTE, parseDossierParam } from '../shared/place-dossier.js';
import { sceneHref } from '../shared/registry.js';
import { placeHref } from '../shared/places.js';
import { catById, fmtDist, caseUrl } from '../shared/heritage.js';
import { learnHref } from '../atlas/layers.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KIND_ICON = { scene: '◆', building: '▲', heritage: '●', story: '❖' };
const inTaiwan = p => p && p.lat > 21.7 && p.lat < 26.5 && p.lng > 118 && p.lng < 122.2;

let dataP = null;
/** 彙整需要的資料（第一次打開才下載；文化資產約 360 KB） */
export function loadDossierData(base = document.baseURI) {
  if (dataP) return dataP;
  const get = f => fetch(new URL('data/' + f, base)).then(r => r.ok ? r.json() : null).catch(() => null);
  dataP = Promise.all(['scene-registry.json', 'places-101.json', 'buildings.json', 'heritage/tw-heritage.json', 'chronicle.json', 'compare.json', 'videos.json'].map(get))
    .then(([registry, places, buildings, heritage, chronicle, compare, videos]) => ({ registry, places, buildings, heritage, chronicle, compare, videos }));
  return dataP;
}

/** 螢幕座標 → 地面經緯度：沿視線往前走，碰到地形高度就停（不用網格射線，地形圖磚還沒載完也能用） */
export function pickGround(api, clientX, clientY) {
  const cv = api.renderer.domElement, r = cv.getBoundingClientRect();
  const nx = ((clientX - r.left) / r.width) * 2 - 1, ny = -((clientY - r.top) / r.height) * 2 + 1;
  const cam = api.camera, o = cam.position.clone(), dir = new Vector3(nx, ny, 0.5).unproject(cam).sub(o).normalize();
  if (dir.y > -0.002) return null;   // 往天上看
  const g = (x, z) => api.heightAt(x, z);
  let step = Math.max(4, (o.y - g(o.x, o.z)) / 60), t = 0, prev = 0;
  for (let i = 0; i < 900 && t < cam.far; i++) {
    prev = t; t += step; step *= 1.012;
    const p = o.clone().addScaledVector(dir, t);
    if (p.y <= g(p.x, p.z)) {
      let a = prev, b = t; for (let k = 0; k < 22; k++) { const m = (a + b) / 2, q = o.clone().addScaledVector(dir, m); if (q.y <= g(q.x, q.z)) b = m; else a = m; }
      const q = o.clone().addScaledVector(dir, b), [lng, lat] = api.frame.toLngLat(q.x, q.z);
      return { lat, lng };
    }
  }
  return null;
}

/**
 * card：共用的資料卡（atlas-overlay 的 #waCard）；host：放地面標記的容器；
 * heritage：文化資產圖層控制（setOn）；setHist(id)：疊古地圖（學習區才有）；canHist：這一頁有沒有中研院圖層
 */
export function mountDossier(api, { card, host, base = document.baseURI, heritage = null, setHist = null, canHist = false, onChange = () => { } }) {
  let cur = null, eraSel = null, run = 0;
  // 地面標記：投影到螢幕，只在檔案打開時更新
  const mark = document.createElement('div'); mark.className = 'wd-mark'; mark.hidden = true; mark.innerHTML = '<i></i>'; host.appendChild(mark);
  const V = new Vector3(); let raf = 0;
  // 同一張卡也給景點預覽、文資資料卡用：被別的內容換掉就當作關了
  const alive = () => !!cur && !card.hidden && !!card.querySelector('.wd');
  function track() {
    raf = 0; if (!alive()) { if (cur) { cur = null; card.classList.remove('wd-card'); onChange(); } mark.hidden = true; return; }
    const [x, z] = api.frame.toWorld(cur.at.lng, cur.at.lat); V.set(x, api.heightAt(x, z) + 4, z).project(api.camera);
    const r = host.getBoundingClientRect(), off = V.z > 1 || Math.abs(V.x) > 1.05 || Math.abs(V.y) > 1.05;
    mark.hidden = off; if (!off) mark.style.transform = `translate(${(V.x * 0.5 + 0.5) * r.width}px, ${(-V.y * 0.5 + 0.5) * r.height}px)`;
    raf = requestAnimationFrame(track);
  }

  async function open(at, { fly = true, d = null } = {}) {
    if (!inTaiwan(at)) return null;
    const my = ++run;
    if (fly) api.flyView({ ll: [at.lat, at.lng], d: d ?? Math.min(Math.max(api.view().d, 1400), 3200), pt: 42 });
    card.hidden = false; card.classList.add('wd-card');
    card.innerHTML = `<button class="wa-x" aria-label="關閉">×</button><div class="wd"><small>地點今昔檔案</small><h3>整理中…</h3><p class="fine">正在彙整這裡的景點、文化資產、古地圖與年代記</p></div>`;
    card.querySelector('.wa-x').onclick = close;
    const data = await loadDossierData(base);
    if (my !== run) return null;
    cur = buildDossier(at, data); eraSel = null;
    render(); onChange();
    if (!raf) raf = requestAnimationFrame(track);
    return cur;
  }
  function close() { run++; cur = null; card.hidden = true; card.classList.remove('wd-card'); mark.hidden = true; onChange(); }

  const li = (href, title, sub, ext, cls = '') => `<li${cls ? ` class="${cls}"` : ''}><a href="${esc(href)}"${ext ? ' target="_blank" rel="noreferrer"' : ''}><span>${title}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</a></li>`;
  function render() {
    const D = cur, N = D.near;
    const best = D.eras.filter(e => e.count).sort((a, b) => b.curated - a.curated || b.count - a.count)[0];
    const sel = eraSel ?? best?.id ?? 'ice';
    const E = D.eras.find(e => e.id === sel);
    const cells = D.eras.map(e => `<li><button data-era="${e.id}" class="${e.id === sel ? 'on' : ''}${e.count ? '' : ' none'}" aria-pressed="${e.id === sel}" title="${esc(e.label)}（${esc(e.range)}）：${e.id === 'ice' ? '全島共通背景' : `${e.curated} 筆網站紀錄、${e.heritage} 處文資`}"><b>${esc(e.label)}</b><span>${e.id === 'ice' ? '◌' : e.count || '–'}</span></button></li>`).join('');
    const eraBody = sel === 'ice' ? `<p>${esc(ICE_NOTE)}</p><p class="fine">冰期是全島共通的背景；冰期海岸線的 3D 場景之後會接在時間軸第一站。</p>`
      : E.items.length ? `<ol class="wd-items">${E.items.slice(0, 8).map(i => li(i.href, `<i>${KIND_ICON[i.kind] || '·'}</i>${esc(i.title)}`, i.yearLabel, i.kind === 'heritage', i.kind === 'heritage' ? 'wd-h' : '')).join('')}</ol>${E.items.length > 8 ? `<p class="fine">另有 ${E.items.length - 8} 筆</p>` : ''}${E.heritage ? '<p class="fine">文化資產的年份取自沿革文字最早提到的年份，可能早於建物本身。</p>' : ''}`
      : `<p class="fine">網站裡還沒有這裡${esc(E.label)}時期的紀錄。</p>`;
    const sec = (title, body) => body ? `<section class="wd-sec"><b>${title}</b>${body}</section>` : '';
    const hCount = {}; for (const { h } of N.heritage) hCount[h.cat] = (hCount[h.cat] || 0) + 1;
    const mapsBody = D.maps.length ? `<div class="wd-chips">${D.maps.map(m => canHist ? `<button data-hist="${esc(m.id)}" title="${esc(m.label)}${m.note ? '：' + esc(m.note) : ''}">${m.year}</button>` : `<span title="${esc(m.label)}">${m.year}</span>`).join('')}</div>`
      + (canHist ? '<p class="fine">點年份把古地圖疊到地形上（中研院 CC BY-NC）。</p>' : `<p class="fine">中研院百年歷史地圖是非商業授權，放在學習區。<a href="${esc(learnHref(location.href))}">到學習區疊古地圖 ↗</a></p>`) : '';
    const modernHref = `./?place=osm&lat=${D.at.lat.toFixed(5)}&lng=${D.at.lng.toFixed(5)}`;
    card.innerHTML = `<button class="wa-x" aria-label="關閉">×</button><div class="wd">
      <small>地點今昔檔案・${D.at.lat.toFixed(4)}° N, ${D.at.lng.toFixed(4)}° E</small>
      <h3>${esc(D.title)}</h3>
      <p class="wd-area">${esc(D.area || '')}${D.area ? '・' : ''}附近共 ${D.total} 筆紀錄</p>
      <ol class="wd-eras" aria-label="八時代">${cells}</ol>
      <div class="wd-era">${eraBody}</div>
      ${D.first ? `<p class="wd-first">網站裡這附近最早的紀錄：<a href="${esc(D.first.href)}"${D.first.kind === 'heritage' ? ' target="_blank" rel="noreferrer"' : ''}><b>${esc(D.first.yearLabel)}</b>・${esc(D.first.title)}</a></p>` : ''}
      <div class="wd-secs">
      ${sec('3D 今昔', N.scenes.length ? `<ol class="wd-items">${N.scenes.map(({ s, d }) => li(sceneHref(s), `<i>◆</i>${esc(s.name)}`, `${(s.eras || []).length} 個年代・${fmtDist(d)}`)).join('')}</ol>`
        : N.nearestScene ? `<p class="fine">附近沒有 3D 今昔景點；最近的是 <a href="${esc(sceneHref(N.nearestScene.s))}">${esc(N.nearestScene.s.name)}</a>（${fmtDist(N.nearestScene.d)}）。</p>` : '')}
      ${sec('建物', N.buildings.length ? `<ol class="wd-items">${N.buildings.slice(0, 6).map(({ b, d }) => li('./buildings.html?id=' + encodeURIComponent(b.id), `<i>▲</i>${esc(b.name)}`, `${(b.versions || []).length ? (b.versions.length + ' 個年代・') : ''}${fmtDist(d)}`)).join('')}</ol>` : '')}
      ${sec('今昔對照', N.compares.length ? `<ol class="wd-items">${N.compares.map(c => li('./compare.html?scene=' + encodeURIComponent(c.id), `<i>◐</i>${esc(c.title)}`, (c.eras || []).map(e => e.id).join(' → '))).join('')}</ol>` : '')}
      ${sec(`文化資產<small>1.5 公里內 ${N.heritage.length} 處</small>`, N.heritage.length ? `<p class="wd-cats">${Object.entries(hCount).map(([k, n]) => `<span><i class="wh-dot" style="background:${catById[k]?.color}"></i>${esc(catById[k]?.label)} ${n}</span>`).join('')}</p>
        <ol class="wd-items">${N.heritage.slice(0, 5).map(({ h, d }) => li(caseUrl(h), `<i class="wh-dot" style="background:${catById[h.cat]?.color}"></i>${esc(h.name)}`, fmtDist(d), true)).join('')}</ol>${heritage ? '<button class="wa-btn mini wd-her">在地圖上顯示文化資產</button>' : ''}` : '')}
      ${sec('古地圖', mapsBody)}
      ${sec('年代記', N.stories.length ? `<ol class="wd-items">${N.stories.slice(0, 5).map(({ s }) => li('./chronicle.html#s=' + encodeURIComponent(s.id), `<i>❖</i>${esc(s.title)}`, s.yearLabel || String(s.year))).join('')}</ol>` : '')}
      ${sec('影片', N.videos.length ? `<ol class="wd-items">${N.videos.map(v => li('./videos.html?v=' + encodeURIComponent(v.id), `<i>▶</i>${esc(v.title)}`, v.date)).join('')}</ol>` : '')}
      ${sec('現代街景', `<ol class="wd-items">${N.places.slice(0, 3).map(({ p, d }) => li(placeHref(p), `<i>●</i>${esc(p.name)}`, fmtDist(d))).join('')}${li(modernHref, '<i>＋</i>在這一點生成現代 3D 街景', 'OpenStreetMap')}</ol>`)}
      </div>
      <div class="wa-acts"><button class="fly">飛近一點</button><button class="copy">複製這張檔案的連結</button></div>
      <p class="fine">年份由各資料整理：文化資產年份是沿革文字裡最早提到的年份（約略），位置僅供參考。資料：本站景點與年代記、文化部文化資產局開放資料（政府資料開放授權）。</p>
    </div>`;
    card.querySelector('.wa-x').onclick = close;
    card.querySelector('.fly').onclick = () => api.flyView({ ll: [D.at.lat, D.at.lng], d: 600, pt: 40 });
    card.querySelector('.copy').onclick = e => { navigator.clipboard?.writeText(api.shareURL()).then(() => { e.target.textContent = '已複製連結'; setTimeout(() => { e.target.textContent = '複製這張檔案的連結'; }, 1800); }, () => { }); };
    card.querySelector('.wd-eras').onclick = e => { const b = e.target.closest('[data-era]'); if (!b) return; eraSel = b.dataset.era; render(); };
    card.querySelector('.wd-her')?.addEventListener('click', () => heritage.setOn(true));
    card.querySelectorAll('[data-hist]').forEach(b => { b.onclick = () => setHist?.(b.dataset.hist); });
  }

  // ── 觸發：桌機點兩下、手機長按地面 ──
  // 事件掛在畫布外層 #stage：拖曳鏡頭時畫布抓住指標，放開後的 click／dblclick 會落在 #stage 而不是畫布
  const canvasEl = api.renderer.domElement, cv = document.getElementById('stage') || canvasEl;
  const onGround = e => e.target === cv || e.target === canvasEl;
  const busy = () => api.state.walk || document.body.classList.contains('touring');
  cv.addEventListener('dblclick', e => { if (busy() || !onGround(e)) return; const p = pickGround(api, e.clientX, e.clientY); if (p) open(p, { fly: false }); });
  let press = null;
  cv.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || busy() || !onGround(e)) return;
    clearTimeout(press?.t); press = { x: e.clientX, y: e.clientY, id: e.pointerId, t: setTimeout(() => { const p = pickGround(api, press.x, press.y); press = null; if (p) { navigator.vibrate?.(15); open(p, { fly: false }); } }, 600) };
  });
  const cancel = e => { if (!press) return; if (e.type === 'pointermove' && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 10) return; clearTimeout(press.t); press = null; };
  for (const ev of ['pointermove', 'pointerup', 'pointercancel']) cv.addEventListener(ev, cancel);
  addEventListener('touchstart', e => { if (e.touches.length > 1) cancel({ type: 'multi' }); }, { passive: true });

  function nearMe(onFail = () => { }) {
    if (!navigator.geolocation) { onFail('這個瀏覽器不能定位'); return; }
    navigator.geolocation.getCurrentPosition(p => { const at = { lat: p.coords.latitude, lng: p.coords.longitude }; if (!inTaiwan(at)) { onFail('你目前不在臺灣範圍'); return; } open(at, { d: 2200 }); }, () => onFail('無法取得位置（可能沒有允許定位）'), { timeout: 10000, maximumAge: 60000 });
  }

  // 網址帶 dos：打開就展開
  const q = new URLSearchParams(location.search);
  if (q.get('dos') === 'me') nearMe();
  else { const at = parseDossierParam(location.search); if (at) setTimeout(() => open(at, { fly: !q.has('ll') }), 500); }

  return {
    open, close, nearMe, get current() { return cur; }, ERAS: ERAS8,
    url(u) { if (alive()) u.searchParams.set('dos', `${cur.at.lat.toFixed(5)},${cur.at.lng.toFixed(5)}`); else u.searchParams.delete('dos'); },
  };
}
