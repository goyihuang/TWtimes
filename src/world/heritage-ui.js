// 文化資產圖層的介面：圖層面板裡的開關、分類、級別、年份、文字篩選與即時件數；資料卡與附近探索。
// 狀態寫進網址：her=1（開）、hc=類別（逗號）、hl=級別、hy=年份、hq=文字、hop2=透明度。
import { gsap } from 'gsap';
import { loadHeritage, createHeritageLayer } from './heritage-layer.js';
import { HERITAGE_CATS, catById, LEVELS, LEVEL_NAME, caseUrl, nearby, fmtDist, countByCat, distM } from '../shared/heritage.js';
import { sceneHref, modeOf, MODE_LABEL } from '../shared/registry.js';
import { loadTaiwanMd, articlesFor, readingHTML } from '../shared/taiwanmd.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NOW = new Date().getFullYear();

/** box：圖層面板裡要放這一節的容器；card：共用資料卡；meta：overlays.json 的這一筆；scenes：地景資料庫（附近有 3D 場景就給入口） */
export function mountHeritageUI(api, { box, card, meta, scenes = [], base = document.baseURI, onChange = () => { } }) {
  let tmd = null; loadTaiwanMd(base).then(d => { tmd = d; });
  const q = new URLSearchParams(location.search);
  const st = {
    on: q.get('her') === '1',
    cats: new Set((q.get('hc') || '').split(',').filter(id => catById[id])),
    level: LEVELS.some(l => l.id === q.get('hl')) ? q.get('hl') : 'all',
    year: Number(q.get('hy')) >= 1600 && Number(q.get('hy')) <= NOW ? Number(q.get('hy')) : null,
    text: (q.get('hq') || '').slice(0, 30),
    op: Math.min(1, Math.max(0.2, Number(q.get('hop2')) || 1)),
  };
  if (!st.cats.size) HERITAGE_CATS.forEach(c => st.cats.add(c.id));
  let layer = null, loading = null;

  box.innerHTML = `
    <label class="row wh-on"><input id="whOn" type="checkbox"> <b>${esc(meta.label)}</b><span class="wh-count" id="whCount"></span></label>
    <div class="wh-body" id="whBody">
      <div class="wh-cats" id="whCats">${HERITAGE_CATS.map(c => `<label class="wh-cat"><input type="checkbox" value="${c.id}"><i style="background:${c.color}"></i>${esc(c.label)}<small data-n="${c.id}"></small></label>`).join('')}</div>
      <div class="wh-row"><select id="whLevel" aria-label="級別">${LEVELS.map(l => `<option value="${l.id}">${esc(l.label)}</option>`).join('')}</select>
        <input id="whText" type="search" placeholder="名稱、鄉鎮…" aria-label="篩選文化資產名稱"></div>
      <label>年份：只顯示這一年已存在的 <output id="whYearOut"></output>
        <span class="wh-row"><input id="whYear" type="range" min="1620" max="${NOW}" step="1"><button id="whYearAll" class="wa-btn mini">不限</button></span></label>
      <label>透明度<input id="whOp" type="range" min="0.2" max="1" step="0.05"></label>
      <div class="wh-row"><button id="whNear" class="wa-btn">畫面中心附近</button><button id="whMe" class="wa-btn">我附近</button></div>
      <p class="fine">年份由沿革文字擷取，約略；年份不明的一律顯示。考古遺址多為史前，不受年份篩選。</p>
      <p class="fine">${esc(meta.source)}（<a href="${esc(meta.licenseUrl)}" target="_blank" rel="noreferrer">${esc(meta.license)}</a>）<span id="whDate"></span>。${esc(meta.disclaimer || '')}</p>
    </div>`;
  const $ = id => box.querySelector('#' + id);
  $('whOn').checked = st.on; $('whLevel').value = st.level; $('whText').value = st.text; $('whOp').value = st.op;
  box.querySelectorAll('.wh-cat input').forEach(i => { i.checked = st.cats.has(i.value); });
  const yearUI = () => { $('whYear').value = st.year ?? NOW; $('whYearOut').textContent = st.year ? `${st.year} 年` : '（不限）'; $('whYearAll').hidden = st.year == null; };
  yearUI();

  async function ensure() {
    if (layer) return layer;
    if (!loading) loading = loadHeritage(base, meta.src).then(doc => {
      layer = createHeritageLayer(api, doc); layer.onPick = hits => hits.length > 1 ? openList(hits, '這裡有 ' + hits.length + ' 處') : openCard(hits[0]);
      $('whDate').textContent = doc.fetched ? `，${doc.fetched} 下載` : '';
      return layer;
    });
    return loading;
  }
  async function apply() {
    $('whBody').hidden = !st.on; box.classList.toggle('on', st.on);
    if (!st.on) { layer?.setVisible(false); $('whCount').textContent = ''; onChange(); return; }
    $('whCount').textContent = '載入中…';
    try { await ensure(); } catch (e) { $('whCount').textContent = '資料載入失敗'; console.warn(e); return; }
    layer.setVisible(true); layer.setOpacity(st.op);
    const cur = layer.setFilter({ cats: st.cats, level: st.level, year: st.year, text: st.text });
    // 各類件數：在其他條件下、不論類別勾選
    const byCat = countByCat(layer.items.filter(passOther));
    box.querySelectorAll('[data-n]').forEach(s => { s.textContent = byCat[s.dataset.n] || 0; });
    $('whCount').textContent = `找到 ${cur.length.toLocaleString()} 處`;
    onChange();
  }
  const passOther = h => LEVELS.find(l => l.id === st.level).test(h.level) && (st.year == null || h.year == null || h.year <= st.year) && (!st.text || (h.name + h.city + h.dist + h.types).includes(st.text.replace(/台/g, '臺')));
  let t = 0; const soon = () => { clearTimeout(t); t = setTimeout(apply, 120); };
  $('whOn').onchange = e => { st.on = e.target.checked; apply(); };
  $('whCats').onchange = e => { const i = e.target; if (i.checked) st.cats.add(i.value); else st.cats.delete(i.value); soon(); };
  $('whLevel').onchange = e => { st.level = e.target.value; soon(); };
  $('whText').oninput = e => { st.text = e.target.value.trim().slice(0, 30); soon(); };
  $('whYear').oninput = e => { st.year = +e.target.value >= NOW ? null : +e.target.value; yearUI(); soon(); };
  $('whYearAll').onclick = () => { st.year = null; yearUI(); soon(); };
  $('whOp').oninput = e => { st.op = +e.target.value; layer?.setOpacity(st.op); onChange(); };
  $('whNear').onclick = async () => { await setOn(true); const v = api.view(); listNear({ lat: v.lat, lng: v.lng }, '畫面中心附近'); };
  $('whMe').onclick = () => {
    if (!navigator.geolocation) return;
    $('whMe').textContent = '定位中…';
    navigator.geolocation.getCurrentPosition(async p => {
      $('whMe').textContent = '我附近'; const at = { lat: p.coords.latitude, lng: p.coords.longitude };
      if (!(at.lat > 21.7 && at.lat < 26.5 && at.lng > 118 && at.lng < 122.2)) { $('whMe').textContent = '不在臺灣範圍'; setTimeout(() => { $('whMe').textContent = '我附近'; }, 2500); return; }
      await setOn(true); api.flyView({ ll: [at.lat, at.lng], d: 2600, pt: 45 }); listNear(at, '你附近');
    }, () => { $('whMe').textContent = '無法定位'; setTimeout(() => { $('whMe').textContent = '我附近'; }, 2500); }, { timeout: 10000, maximumAge: 60000 });
  };
  async function setOn(v) { if (st.on === v) { await ensure(); return; } st.on = v; $('whOn').checked = v; await apply(); }

  // ── 資料卡 ──
  function show(html) {
    card.innerHTML = `<button class="wa-x" aria-label="關閉">×</button><div class="wh-card">${html}</div>`; card.hidden = false;
    card.querySelector('.wa-x').onclick = () => { card.hidden = true; layer?.select(null); };
    gsap.fromTo(card, { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, ease: 'power2.out' });
  }
  const meta1 = h => `${esc(catById[h.cat].label)}${h.level ? '・' + LEVEL_NAME[h.level] : ''}${h.types ? '・' + esc(h.types) : ''}`;
  function openCard(h) {
    layer?.select(h);
    const near = nearby(layer.current, h, 2000, 6, h.id);
    const sc = scenes.filter(s => Number.isFinite(s.lat) && modeOf(s) === 'history3d').map(s => ({ s, d: distM(h, s) })).filter(x => x.d < 800).sort((a, b) => a.d - b.d)[0];
    show(`<small><i class="wh-dot" style="background:${catById[h.cat].color}"></i>${meta1(h)}</small>
      <h3>${esc(h.name)}</h3>
      <p>${esc(h.city)}${esc(h.dist)}${h.year ? `・約 ${h.year} 年（沿革最早年份）` : ''}</p>
      <div class="wa-acts">${sc ? `<a class="go" href="${esc(sceneHref(sc.s))}">進入 3D 今昔：${esc(sc.s.name)} ↗</a>` : ''}
        <button class="fly">飛過去</button><a href="${esc(caseUrl(h))}" target="_blank" rel="noreferrer">國家文化資產網 ↗</a></div>
      ${readingHTML(tmd, articlesFor(tmd, 'heritage', h.id))}
      ${near.length ? `<p class="wh-near-h">附近 2 公里</p><ol class="wh-list">${near.map(({ h: x, d }) => `<li><button data-id="${esc(x.id)}"><i class="wh-dot" style="background:${catById[x.cat].color}"></i>${esc(x.name)}<small>${fmtDist(d)}</small></button></li>`).join('')}</ol>` : ''}
      <p class="fine">${esc(meta.source)}，${esc(meta.license)}。位置僅供參考。</p>`);
    card.querySelector('.fly').onclick = () => api.flyView({ ll: [h.lat, h.lng], d: 600, pt: 40 });
    bindList();
  }
  function openList(hits, title) {
    show(`<h3>${esc(title)}</h3><ol class="wh-list">${hits.slice(0, 12).map(x => `<li><button data-id="${esc(x.id)}"><i class="wh-dot" style="background:${catById[x.cat].color}"></i>${esc(x.name)}<small>${meta1(x)}</small></button></li>`).join('')}</ol>`);
    bindList();
  }
  function listNear(at, title) {
    const near = nearby(layer.current, at, 3000, 12);
    if (!near.length) { show(`<h3>${esc(title)}</h3><p>3 公里內沒有符合目前篩選的文化資產。</p>`); return; }
    show(`<h3>${esc(title)} 3 公里內 ${near.length} 處</h3><ol class="wh-list">${near.map(({ h: x, d }) => `<li><button data-id="${esc(x.id)}"><i class="wh-dot" style="background:${catById[x.cat].color}"></i>${esc(x.name)}<small>${fmtDist(d)}・${esc(catById[x.cat].label)}</small></button></li>`).join('')}</ol>`);
    bindList();
  }
  function bindList() {
    card.querySelectorAll('.wh-list button[data-id]').forEach(b => {
      b.onclick = () => { const h = layer.items.find(x => x.id === b.dataset.id); if (!h) return; openCard(h); api.flyView({ ll: [h.lat, h.lng], d: Math.min(api.view().d, 1400), pt: 42 }); };
      b.onpointerenter = () => layer.select(layer.items.find(x => x.id === b.dataset.id));
    });
  }

  if (st.on) apply();
  return {
    setOn, get on() { return st.on; },
    url(u) {
      const S = (k, v, on) => { if (on) u.searchParams.set(k, v); else u.searchParams.delete(k); };
      S('her', '1', st.on);
      S('hc', [...st.cats].join(','), st.on && st.cats.size < HERITAGE_CATS.length);
      S('hl', st.level, st.on && st.level !== 'all'); S('hy', st.year, st.on && st.year != null); S('hq', st.text, st.on && !!st.text);
      S('hop2', st.op.toFixed(2), st.on && st.op < 1);
    },
    credit: () => st.on ? `${meta.label}：${meta.source}（${meta.license}）` : '',
  };
}
