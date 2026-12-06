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

let S = null, map, layer, steps = [], cur = 0, timer = null;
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
  const persons = [...new Set(doc.events.flatMap(e => e.persons))].sort((a, b) => a.localeCompare(b, 'zh-Hant'));
  $('person').insertAdjacentHTML('beforeend', persons.map(p => `<option>${esc(p)}</option>`).join(''));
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
function refilter(keepIdx) {
  const keep = S.events[keepIdx] || steps[cur];
  const p = $('person').value;
  steps = S.events.filter(e => onLines.has(e.line) && (!p || e.persons.includes(p)));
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
    <div class="pl"><span class="sm-line" style="background:${lineColor(e.line)}">${esc(e.line)}</span>${esc(pl.name)}</div>${pl.now ? `<div class="now">今：${esc(pl.now)}</div>` : ''}
    <p>${esc(e.summary)}</p>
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
$('card').onclick = (ev) => { const b = ev.target.closest('button[data-p]'); if (b) { $('person').value = b.dataset.p; refilter(); } };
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
