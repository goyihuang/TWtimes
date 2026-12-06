// 故事地圖（story-map.html?topic=…）：訂閱者限定的「依時間拉出的事件地圖」。
// 地圖資料放在 Cloudflare KV，經 /api/supporter/story 驗通行證才給；網站原始碼裡沒有事件內容。站長模式裝置可在頁尾上傳更新包。
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { mountSiteNav } from '../shared/site-nav.js';
import { readPass, revalidate, mountSupporterBox, apiBase, isAdminDevice, adminToken } from '../shared/supporter.js';
import { BASEMAPS } from '../atlas/layers.js';

mountSiteNav({ current: 'chronicle' });
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const topic = (new URLSearchParams(location.search).get('topic') || '1947').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
const api = (body) => fetch(apiBase() + '/api/supporter/story', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  .then(async r => ({ status: r.status, ...(await r.json().catch(() => ({}))) }));
const LINE_COLORS = ['#b4472c', '#2f5d8a', '#6b6b3a', '#7a4d8c', '#2f7a5d'];
const fmtDate = (d) => { const [y, m, dd] = d.split('-').map(Number); return `${y}/${m}/${dd}`; };

/** 地點沒有單一座標（全臺各地、中國各地）時的視野 */
const WIDE = { tw: [[21.8, 119.9], [25.4, 122.1]], cn: [[21, 108], [41, 123]] };
function viewFor(place) {
  if (!place?.ll) return { bounds: place?.name?.includes('中國') ? WIDE.cn : WIDE.tw };
  const [lat, lng] = place.ll;
  const inTW = lat > 21.7 && lat < 25.5 && lng > 119.9 && lng < 122.2;
  if (!inTW) return { center: place.ll, zoom: 6 };
  const inTaipei = lat > 25.0 && lat < 25.1 && lng > 121.48 && lng < 121.56;
  return { center: place.ll, zoom: inTaipei ? 15 : 12 };
}

let S = null, map, layer, steps = [], cur = 0, timer = null, route = 'history';
const filmOpen = () => S?.film && !S.film.locked;
const personInfo = (n) => S.persons?.[n] || (route === 'film' && S.film?.characters?.find(c => c.name === n)) || null;
const lineColor = (l) => LINE_COLORS[Math.max(0, Object.keys(S.lines || {}).indexOf(l))] || LINE_COLORS[0];
const onLines = new Set();

function build(doc) {
  S = doc;
  $('title').textContent = doc.title; if (doc.intro) $('intro').textContent = doc.intro;
  $('meta').textContent = `收錄 ${doc.events.length} 則事件、${Object.keys(doc.places).length} 個地點${doc.updated ? `・最後更新 ${fmtDate(doc.updated)}` : ''}・持續更新中`;
  document.title = `${doc.title}（訂閱者限定）｜今昔街影`;
  $('app').hidden = false;
  Object.keys(doc.lines || {}).forEach(l => onLines.add(l));
  $('lineBoxes').innerHTML = Object.entries(doc.lines || {}).map(([k, v]) => `<label><input type="checkbox" data-line="${esc(k)}" checked><span class="sm-line" style="background:${lineColor(k)}">${esc(k)}</span></label>`).join('') ;
  $('legend').innerHTML = Object.entries(doc.lines || {}).map(([k, v]) => `<div><i style="background:${lineColor(k)}"></i>${esc(v)}</div>`).join('') + '<div style="color:#777">淡色＝已發生</div>';
  fillPersons();
  const branches = [...new Set(doc.events.map(e => e.branch).filter(Boolean))];
  $('branch').insertAdjacentHTML('beforeend', branches.map(b => `<option>${esc(b)}</option>`).join(''));
  if (doc.film) $('filmTab').innerHTML = `電影改編路線${doc.film.locked ? `<small>🔒 ${fmtDate(doc.film.openAt)} 開放</small>` : ''}`; else $('filmTab').hidden = true;
  $('chapters').innerHTML = doc.chapters.map(c => `<button type="button" role="tab" data-ch="${c.id}">${esc(c.title)}<small>${esc(c.range)}</small></button>`).join('');
  $('sources').innerHTML = (doc.sources || []).map(s => `<li>${esc(s).replace(/(https:\/\/\S+)/, '<a href="$1" target="_blank" rel="noreferrer">$1</a>')}</li>`).join('');
  if (!map) {
    map = L.map('map', { zoomControl: true, attributionControl: true, worldCopyJump: false }).fitBounds(WIDE.tw);
    const osm = BASEMAPS.find(b => b.id === 'osm');
    L.tileLayer(osm.url, { attribution: osm.attribution, maxZoom: 18 }).addTo(map);
    layer = L.layerGroup().addTo(map);
  }
  refilter(doc.events.findIndex(e => e.date >= '1947-02-27'));
}
function fillPersons() {
  const names = [...new Set(S.events.flatMap(e => e.persons))];
  const sides = S.sides || {}, groups = {};
  for (const n of names) (groups[S.persons?.[n]?.side || '其他'] ||= []).push(n);
  let html = '<option value="">全部</option>';
  if (route === 'film' && filmOpen()) html += `<optgroup label="電影角色">${S.film.characters.map(c => `<option>${esc(c.name)}</option>`).join('')}</optgroup>`;
  for (const [k, list] of Object.entries(groups)) html += `<optgroup label="${esc(sides[k] || k)}">${list.sort((a, b) => a.localeCompare(b, 'zh-Hant')).map(n => `<option>${esc(n)}</option>`).join('')}</optgroup>`;
  $('person').innerHTML = html;
}
function showPerson(n) {
  const c = $('personCard'), p = n && personInfo(n);
  if (!p) { c.hidden = true; return; }
  const film = !S.persons?.[n];
  c.hidden = false; c.className = 'sm-person' + (p.look ? '' : ' noimg');
  c.innerHTML = `${p.look ? `<figure><img src="${p.look}" alt="${esc(n)}"><figcaption>${film ? '電影角色定裝' : 'AI 繪製造型示意，非真實照片'}</figcaption></figure>` : ''}
    <div><div class="sd">${esc(film ? '電影改編角色（虛構）' : (S.sides?.[p.side] || p.side || ''))}</div><b>${esc(n)}</b><p>${esc(p.role || '')}</p>
    ${p.acts && p.acts !== '—' ? `<p><strong>行動：</strong>${esc(p.acts)}</p>` : ''}${p.fate && p.fate !== '—' ? `<p><strong>結果：</strong>${esc(p.fate)}</p>` : ''}</div>`;
}
function refilter(keepIdx) {
  const keep = S.events[keepIdx] || steps[cur];
  const p = $('person').value;
  const br = $('branch').value, fs = route === 'film' && filmOpen() ? S.film.scenes : null;
  const isFilmChar = p && fs && S.film.characters.some(c => c.name === p);
  steps = S.events.filter(e => onLines.has(e.line) && (!br || e.branch === br) && (!p ? true : isFilmChar ? !!fs[e.id] : e.persons.includes(p)));
  showPerson(p);
  $('slider').max = Math.max(0, steps.length - 1);
  $('tFrom').textContent = steps[0] ? fmtDate(steps[0].date) : ''; $('tTo').textContent = steps.at(-1) ? fmtDate(steps.at(-1).date) : '';
  $('list').innerHTML = steps.map((e, i) => `<li data-i="${i}"><b>${fmtDate(e.date)}</b>${esc(S.places[e.place]?.name || '')}｜${esc(e.summary.slice(0, 34))}${e.summary.length > 34 ? '…' : ''}</li>`).join('');
  const k = keep ? steps.findIndex(e => e.date >= keep.date) : 0;
  go(k < 0 ? steps.length - 1 : k, true);
}
function go(i, jump = false) {
  if (!steps.length) { $('card').innerHTML = '<p>這個篩選沒有事件。</p>'; layer.clearLayers(); return; }
  cur = Math.max(0, Math.min(steps.length - 1, i));
  const e = steps[cur], pl = S.places[e.place] || {};
  $('slider').value = cur;
  $('card').innerHTML = `<div class="d">${fmtDate(e.date)}<small>${esc(e.time)}</small></div>
    <div class="pl"><span class="sm-line" style="background:${lineColor(e.line)}">${esc(e.line)}</span>${esc(pl.name)}${e.branch ? `<span class="br">${esc(e.branch)}線</span>` : ''}</div>${pl.now ? `<div class="now">今：${esc(pl.now)}</div>` : ''}
    <p><strong>${esc(e.summary)}</strong></p>${e.detail ? `<div class="detail">${esc(e.detail)}</div>` : ''}
    ${route === 'film' && filmOpen() && S.film.scenes[e.id] ? `<div class="sm-film">🎬 電影場次：${S.film.scenes[e.id].map(esc).join('、')}</div>` : ''}
    <div class="sm-acts">${pl.scene3d ? `<button type="button" data-3d="1">🧊 ${pl.scene3d.studio ? '立體街景' : '立體地景'}</button>` : ''}${pl.scene3d?.studio ? `<a href="${esc(pl.scene3d.studio)}" target="_blank" rel="noopener">🎬 進片場拍白模</a>` : ''}</div>
    ${e.persons.length ? `<div class="tags">${e.persons.map(p => `<button type="button" data-p="${esc(p)}">${esc(p)}</button>`).join('')}</div>` : ''}
    <div class="ft">可信度 ${esc(e.conf || '—')}${pl.conf ? `・位置 ${esc(pl.conf)}` : ''}${e.src ? `・出處：${esc(e.src)}` : ''}</div>`;
  $('chapters').querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String(+b.dataset.ch === e.chapter)));
  $('list').querySelectorAll('li').forEach((li, k) => { li.className = k === cur ? 'on' : k < cur ? 'past' : 'future'; });
  $('list').querySelector('li.on')?.scrollIntoView({ block: 'nearest' });
  draw(e);
  const v = viewFor(pl);
  if (v.bounds) map.flyToBounds(v.bounds, { duration: jump ? 0 : 1.2 });
  else map.flyTo(v.center, v.zoom, { duration: jump ? 0 : 1.2 });
}
function draw(e) {
  layer.clearLayers();
  const seen = new Map();   // 地點 → 最近一則已發生事件
  for (const x of steps.slice(0, cur + 1)) seen.set(x.place, x);
  for (const [k, x] of seen) {
    const pl = S.places[k]; if (!pl?.ll) continue;
    const now = k === e.place;
    const m = L.circleMarker(pl.ll, { radius: now ? 11 : 6, color: lineColor(x.line), weight: now ? 3 : 1, fillColor: lineColor(x.line), fillOpacity: now ? .9 : .35, opacity: now ? 1 : .6 })
      .bindTooltip(`${esc(pl.name)}｜${fmtDate(x.date)}`, { direction: 'top' }).addTo(layer);
    m.on('click', () => go(steps.lastIndexOf(x)));
    if (now) L.circleMarker(pl.ll, { radius: 11, color: lineColor(x.line), fill: false, className: 'sm-pulse', interactive: false }).addTo(layer);
  }
}
function play() {
  if (timer) { clearInterval(timer); timer = null; $('play').textContent = '▶ 播放'; return; }
  $('play').textContent = '❚❚ 暫停';
  timer = setInterval(() => { if (cur >= steps.length - 1) return play(); go(cur + 1); }, 3200);
}
$('prev').onclick = () => go(cur - 1);
$('next').onclick = () => go(cur + 1);
$('play').onclick = play;
$('slider').oninput = (ev) => go(+ev.target.value, true);
$('list').onclick = (ev) => { const li = ev.target.closest('li[data-i]'); if (li) go(+li.dataset.i); };
$('chapters').onclick = (ev) => { const b = ev.target.closest('button[data-ch]'); if (!b) return; const k = steps.findIndex(e => e.chapter === +b.dataset.ch); if (k >= 0) go(k); };
$('person').onchange = () => refilter();
$('lineBoxes').onchange = (ev) => { const l = ev.target.dataset.line; if (!l) return; ev.target.checked ? onLines.add(l) : onLines.delete(l); refilter(); };
$('card').onclick = (ev) => {
  const b = ev.target.closest('button[data-p]'); if (b) { $('person').value = b.dataset.p; refilter(); return; }
  if (ev.target.closest('button[data-3d]')) open3d(S.places[steps[cur].place]);
};
function open3d(pl) {
  const s3 = pl?.scene3d; if (!s3) return;
  $('frame3d').src = s3.url; $('label3d').textContent = `${pl.name}｜${s3.label}`;
  $('open3d').href = s3.url; $('studio3d').hidden = !s3.studio; if (s3.studio) $('studio3d').href = s3.studio;
  $('view3d').hidden = false;
}
$('close3d').onclick = () => { $('view3d').hidden = true; $('frame3d').src = 'about:blank'; };
$('branch').onchange = () => refilter();
$('routes').onclick = (ev) => {
  const b = ev.target.closest('button[data-route]'); if (!b) return;
  if (b.dataset.route === 'film' && !filmOpen()) { $('card').insertAdjacentHTML('afterbegin', `<p class="sm-film">電影改編路線 ${S.film ? fmtDate(S.film.openAt) : ''} 上映當天開放，訂閱者可以切換看劇中角色在各事件裡的場次。</p>`); return; }
  route = b.dataset.route;
  $('routes').querySelectorAll('button').forEach(x => x.setAttribute('aria-selected', String(x === b)));
  $('person').value = ''; fillPersons(); refilter();
};
document.addEventListener('keydown', (ev) => { if (!S || ev.target.closest('input,select,textarea')) return; if (ev.key === 'ArrowRight') go(cur + 1); if (ev.key === 'ArrowLeft') go(cur - 1); });

async function show() {
  await revalidate();
  const p = readPass();
  let doc; try { doc = await api({ token: p?.token, topic }); } catch { $('meta').textContent = '連不上網站伺服器，請稍後再試。'; return; }
  if (doc.events) { $('gate').hidden = true; build(doc); return; }
  $('app').hidden = true;
  if (doc.status === 404) { $('meta').textContent = doc.msg || '這張地圖還沒上架。'; if (!p) gate(null); return; }
  gate(doc);
}
async function gate(doc) {
  $('gate').hidden = false;
  const t = await fetch('./data/topics.json').then(r => r.json()).then(j => j.topics.find(x => x.id === topic)).catch(() => null);
  if (t) {
    $('title').textContent = t.title; $('intro').textContent = t.intro; document.title = `${t.title}（訂閱者限定）｜今昔街影`;
    if (t.poster) $('teaser').style.background = `#d9d2bf url("${t.poster}") center/cover no-repeat`;
  }
  $('teaser').innerHTML = `<p>${doc?.title ? `《${esc(doc.title)}》目前收錄 <b>${doc.count}</b> 則事件${doc.updated ? `，最後更新 ${fmtDate(doc.updated)}` : ''}。` : ''}這張地圖會持續更新，訂閱者先看；正式公開前，越早訂閱越早看到完整的故事。${t?.street ? `<br><a href="${esc(t.street)}" style="color:#f5e6b8">先免費逛 1947 年的 3D 街景 →</a>` : ''}</p>`;
  mountSupporterBox($('gateBox'), { onChange: t => t === 'supporter' && show() });
}

if (isAdminDevice()) {
  $('admin').hidden = false;
  $('upForm').onsubmit = async (ev) => {
    ev.preventDefault(); const f = ev.target.file.files[0], msg = $('upMsg'); if (!f) return;
    msg.textContent = '上傳中…';
    try {
      const story = JSON.parse(await f.text());
      const r = await api({ adminToken: adminToken(), topic, story });
      msg.textContent = r.ok ? `完成：${r.events} 則事件、${r.places} 個地點。` : (r.msg || '上傳失敗');
      if (r.ok) location.reload();
    } catch { msg.textContent = '檔案不是地圖上傳包 JSON'; }
  };
}
show();
