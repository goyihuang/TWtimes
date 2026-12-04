// 全臺寺廟圖層＋神明生日日曆（圖層面板裡的一節）。
// 點：沿用文化資產圖層的繪製（heritage-layer.js），依主祀神祇分組上色；資料 public/data/temples/tw-temples.json（建置時下載）。
// 狀態寫進網址：tp=1（開）、tg=分組（逗號）、tq=文字、td=農曆月-日（只看那天過生日／有慶典的廟，today＝今天）。
import { gsap } from 'gsap';
import { createHeritageLayer } from './heritage-layer.js';
import { GOD_GROUPS, groupById, expand, filterTemples, countByGroup, birthdaysOn, festivalNamesOn, calendarCounts, BIRTHDAYS } from '../shared/temples.js';
import { nearby, fmtDist } from '../shared/heritage.js';
import { ymdTW, lunarOf, lunarDayName } from '../shared/today.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MONTH = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
const mdLabel = ([m, d]) => `農曆${MONTH[m - 1]}月${lunarDayName(d)}`;
const colorOf = t => groupById[t.group]?.color || '#7d8590';

export async function loadTemples(base = document.baseURI, src = 'data/temples/tw-temples.json') {
  const doc = await fetch(new URL(src, base)).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  return { ...doc, items: expand(doc) };
}

/** box：圖層面板裡的容器；card：共用資料卡；meta：overlays.json 的這一筆 */
export function mountTempleUI(api, { box, card, meta, base = document.baseURI, onChange = () => { } }) {
  const q = new URLSearchParams(location.search);
  const today = lunarOf(ymdTW());
  const parseDay = v => { if (v === 'today') return today.leap ? null : [today.month, today.day]; const m = String(v || '').match(/^(\d{1,2})-(\d{1,2})$/); return m && +m[1] <= 12 && +m[2] <= 30 ? [+m[1], +m[2]] : null; };
  const st = {
    on: q.get('tp') === '1',
    groups: new Set((q.get('tg') || '').split(',').filter(id => groupById[id])),
    text: (q.get('tq') || '').slice(0, 30),
    day: parseDay(q.get('td')), dayRaw: q.get('td') === 'today' ? 'today' : null,
  };
  if (q.get('td') && st.day) st.on = true;
  if (!st.groups.size) GOD_GROUPS.forEach(g => st.groups.add(g.id));
  let layer = null, loading = null, all = [];

  const todayNames = today.leap ? [] : BIRTHDAYS.filter(b => b.md[0] === today.month && b.md[1] === today.day);
  box.innerHTML = `
    <label class="row wh-on"><input id="wtOn" type="checkbox"> <b>${esc(meta.label)}</b><span class="wh-count" id="wtCount"></span></label>
    <div class="wh-body" id="wtBody">
      <div class="wh-cats" id="wtGroups">${GOD_GROUPS.map(g => `<label class="wh-cat"><input type="checkbox" value="${g.id}"><i style="background:${g.color}"></i>${esc(g.label)}<small data-n="${g.id}"></small></label>`).join('')}</div>
      <div class="wh-row"><input id="wtText" type="search" placeholder="廟名、神明、鄉鎮…" aria-label="篩選寺廟"></div>
      <div class="wh-row"><button id="wtToday" class="wa-btn" aria-pressed="false">今天過生日（${esc(mdLabel([today.month, today.day]).slice(2))}）</button><button id="wtCal" class="wa-btn">神明生日日曆</button></div>
      <p class="wt-day" id="wtDay" hidden></p>
      ${todayNames.length ? `<p class="wt-hint">🏮 今天是${todayNames.map(b => esc(b.name)).join('、')}</p>` : ''}
      <p class="fine">慶典日期是各宮廟自行登記（多為農曆），同一位神明各地日子可能不同。</p>
      <p class="fine">${esc(meta.source)}（<a href="${esc(meta.licenseUrl)}" target="_blank" rel="noreferrer">${esc(meta.license)}</a>）<span id="wtDate"></span>。${esc(meta.disclaimer || '')}</p>
    </div>`;
  const $ = id => box.querySelector('#' + id);
  $('wtOn').checked = st.on; $('wtText').value = st.text;
  box.querySelectorAll('.wh-cat input').forEach(i => { i.checked = st.groups.has(i.value); });

  async function ensure() {
    if (layer) return layer;
    if (!loading) loading = loadTemples(base, meta.src).then(doc => {
      all = doc.items;
      layer = createHeritageLayer(api, { ...doc, items: all }, { name: 'temples', size: 7, colorOf, filter: (_, f) => filterTemples(all, f) });
      layer.onPick = hits => hits.length > 1 ? openList(hits, '這裡有 ' + hits.length + ' 間') : openCard(hits[0]);
      $('wtDate').textContent = doc.fetched ? `，${doc.fetched} 下載` : '';
      return layer;
    });
    return loading;
  }
  let dayHits = null;   // 選了某天：那天過生日／有慶典的廟
  async function apply() {
    $('wtBody').hidden = !st.on; box.classList.toggle('on', st.on);
    $('wtToday').setAttribute('aria-pressed', String(!!st.day && st.day[0] === today.month && st.day[1] === today.day));
    if (!st.on) { layer?.setVisible(false); $('wtCount').textContent = ''; onChange(); return; }
    $('wtCount').textContent = '載入中…';
    try { await ensure(); } catch (e) { $('wtCount').textContent = '資料載入失敗'; console.warn(e); return; }
    layer.setVisible(true);
    dayHits = st.day ? birthdaysOn(all, { month: st.day[0], day: st.day[1] }) : null;
    const only = dayHits ? new Set(dayHits.temples.map(t => t.id)) : null;
    const cur = layer.setFilter({ groups: st.groups, text: st.text, only });
    const byG = countByGroup(filterTemples(all, { text: st.text, only }));
    box.querySelectorAll('[data-n]').forEach(s => { s.textContent = byG[s.dataset.n] || 0; });
    $('wtCount').textContent = `${cur.length.toLocaleString()} 間`;
    const dl = $('wtDay');
    dl.hidden = !st.day;
    if (st.day) {
      dl.innerHTML = `<b>${esc(mdLabel(st.day))}</b>${dayHits.names.length ? '・' + dayHits.names.map(b => esc(b.name)).join('、') : ''}：${dayHits.temples.length.toLocaleString()} 間 <button class="wa-btn mini" id="wtDayList">看清單</button> <button class="wa-btn mini" id="wtDayX">不限日期</button>`;
      $('wtDayX').onclick = () => { st.day = null; st.dayRaw = null; apply(); };
      $('wtDayList').onclick = () => openDay(st.day);
    }
    onChange();
  }
  let t = 0; const soon = () => { clearTimeout(t); t = setTimeout(apply, 120); };
  $('wtOn').onchange = e => { st.on = e.target.checked; apply(); };
  $('wtGroups').onchange = e => { const i = e.target; if (i.checked) st.groups.add(i.value); else st.groups.delete(i.value); soon(); };
  $('wtText').oninput = e => { st.text = e.target.value.trim().slice(0, 30); soon(); };
  $('wtToday').onclick = async () => {
    const isToday = st.day && st.day[0] === today.month && st.day[1] === today.day;
    st.day = isToday || today.leap ? null : [today.month, today.day]; st.dayRaw = st.day ? 'today' : null;
    await setOn(true); if (st.day) openDay(st.day);
  };
  $('wtCal').onclick = async () => { await setOn(true); openCalendar(st.day?.[0] || today.month); };
  async function setOn(v) { st.on = v; $('wtOn').checked = v; await apply(); }

  // ── 資料卡 ──
  function show(html) {
    card.innerHTML = `<button class="wa-x" aria-label="關閉">×</button><div class="wh-card wt-card">${html}</div>`; card.hidden = false;
    card.querySelector('.wa-x').onclick = () => { card.hidden = true; layer?.select(null); };
    gsap.fromTo(card, { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, ease: 'power2.out' });
  }
  const dot = x => `<i class="wh-dot" style="background:${colorOf(x)}"></i>`;
  const fine = `<p class="fine">${esc(meta.source)}，${esc(meta.license)}。位置僅供參考。</p>`;
  function openCard(tp) {
    layer?.select(tp);
    const near = nearby(layer.current, tp, 1000, 6, tp.id);
    const fests = [...tp.fests].sort((a, b) => a.md[0] - b.md[0] || a.md[1] - b.md[1]);
    show(`<small>${dot(tp)}主祀 ${esc(tp.god)}${tp.religion ? '・' + esc(tp.religion) : ''}</small>
      <h3>${esc(tp.name)}</h3><p>${esc(tp.city)}${esc(tp.dist)}</p>
      ${fests.length ? `<p class="wh-near-h">登記的慶典</p><ul class="wt-fests">${fests.map(f => `<li><button data-md="${f.solar ? '' : f.md.join('-')}" ${f.solar ? 'disabled' : ''}><b>${f.solar ? `國曆 ${f.md[0]}/${f.md[1]}` : esc(mdLabel(f.md).slice(2))}</b>${esc(f.name)}</button></li>`).join('')}</ul>` : ''}
      <div class="wa-acts"><button class="fly">飛過去</button><a href="https://www.openstreetmap.org/?mlat=${tp.lat}&mlon=${tp.lng}#map=18/${tp.lat}/${tp.lng}" target="_blank" rel="noreferrer">OpenStreetMap ↗</a></div>
      ${near.length ? `<p class="wh-near-h">附近 1 公里的廟</p><ol class="wh-list">${near.map(({ h: x, d }) => `<li><button data-id="${esc(x.id)}">${dot(x)}${esc(x.name)}<small>${esc(x.god)}・${fmtDist(d)}</small></button></li>`).join('')}</ol>` : ''}
      ${fine}`);
    card.querySelector('.fly').onclick = () => api.flyView({ ll: [tp.lat, tp.lng], d: 500, pt: 40 });
    card.querySelectorAll('.wt-fests button[data-md]:not([disabled])').forEach(b => { b.onclick = () => pickDay(b.dataset.md.split('-').map(Number)); });
    bindList();
  }
  function openList(hits, title) {
    show(`<h3>${esc(title)}</h3><ol class="wh-list">${hits.slice(0, 12).map(x => `<li><button data-id="${esc(x.id)}">${dot(x)}${esc(x.name)}<small>${esc(x.god)}</small></button></li>`).join('')}</ol>`);
    bindList();
  }
  function bindList() {
    card.querySelectorAll('.wh-list button[data-id]').forEach(b => {
      const x = all.find(t => t.id === b.dataset.id); if (!x) return;
      b.onclick = () => { openCard(x); api.flyView({ ll: [x.lat, x.lng], d: Math.min(api.view().d, 1200), pt: 42 }); };
      b.onpointerenter = () => layer.select(x);
    });
  }
  async function pickDay(md) { st.day = md; st.dayRaw = null; await setOn(true); openDay(md); }
  // 某一天：通行聖誕、登記的慶典名稱排行、畫面附近過生日的廟
  function openDay(md) {
    const h = birthdaysOn(all, { month: md[0], day: md[1] }), names = festivalNamesOn(h.temples, { month: md[0], day: md[1] });
    const v = api.view(), near = nearby(h.temples, { lat: v.lat, lng: v.lng }, 15000, 8);
    show(`<small>神明生日</small><h3>${esc(mdLabel(md))}</h3>
      ${h.names.length ? `<p>🏮 ${h.names.map(b => esc(b.name)).join('、')}</p>` : ''}
      <p>全臺 <b>${h.temples.length.toLocaleString()}</b> 間廟這天過生日或有慶典${h.temples.length ? '，地圖上只亮這些廟。' : '。'}</p>
      ${names.length ? `<p class="wh-near-h">各宮廟登記的慶典</p><ol class="wt-rank">${names.slice(0, 6).map(([n, c]) => `<li>${esc(n)}<small>${c} 間</small></li>`).join('')}</ol>` : ''}
      ${near.length ? `<p class="wh-near-h">畫面中心 15 公里內</p><ol class="wh-list">${near.map(({ h: x, d }) => `<li><button data-id="${esc(x.id)}">${dot(x)}${esc(x.name)}<small>${esc(x.god)}・${fmtDist(d)}</small></button></li>`).join('')}</ol>` : ''}
      <div class="wa-acts"><button class="wt-cal">打開日曆</button></div>${fine}`);
    card.querySelector('.wt-cal').onclick = () => openCalendar(md[0]);
    bindList();
  }
  // 日曆：一個農曆月 30 格，顏色深淺＝有慶典的宮廟數；有通行聖誕的格子標字
  let grid = null;
  function openCalendar(month) {
    grid ||= calendarCounts(all);
    const row = grid[month - 1], max = Math.max(1, ...grid.flat());
    const cells = row.map((n, i) => {
      const d = i + 1, b = BIRTHDAYS.find(x => x.md[0] === month && x.md[1] === d);
      const k = Math.sqrt(n / max), isT = month === today.month && d === today.day && !today.leap, isSel = st.day && st.day[0] === month && st.day[1] === d;
      return `<button class="wt-c${isT ? ' today' : ''}${isSel ? ' sel' : ''}" data-d="${d}" style="--k:${k.toFixed(3)}" title="${esc(mdLabel([month, d]))}：${n} 間${b ? '・' + esc(b.name) : ''}"><b>${lunarDayName(d)}</b>${b ? `<i>${esc(b.name.replace(/聖誕.*|成道日|出家日|秋祭.*/, ''))}</i>` : ''}<small>${n || ''}</small></button>`;
    }).join('');
    show(`<small>神明生日日曆・農曆</small>
      <div class="wt-mon"><button class="wa-btn mini" data-m="${month === 1 ? 12 : month - 1}" aria-label="上個月">‹</button><h3>${MONTH[month - 1]}月</h3><button class="wa-btn mini" data-m="${month === 12 ? 1 : month + 1}" aria-label="下個月">›</button></div>
      <div class="wt-grid">${cells}</div>
      <p class="fine">數字是登記這天有慶典的宮廟數；點一天，地圖只亮那天過生日的廟。</p>${fine}`);
    card.querySelectorAll('.wt-mon [data-m]').forEach(b => { b.onclick = () => openCalendar(+b.dataset.m); });
    card.querySelectorAll('.wt-c').forEach(b => { b.onclick = () => pickDay([month, +b.dataset.d]); });
  }

  // 資料還沒建置（來源只能從臺灣連線下載）就先不顯示這一節
  fetch(new URL(meta.src, base), { method: 'HEAD' }).then(r => { if (!r.ok) throw 0; if (st.on) apply(); }).catch(() => { box.hidden = true; });
  return {
    setOn, get on() { return st.on; },
    openDay: md => pickDay(md),
    url(u) {
      const S = (k, v, on) => { if (on) u.searchParams.set(k, v); else u.searchParams.delete(k); };
      S('tp', '1', st.on);
      S('tg', [...st.groups].join(','), st.on && st.groups.size < GOD_GROUPS.length);
      S('tq', st.text, st.on && !!st.text);
      S('td', st.dayRaw || (st.day ? st.day.join('-') : ''), st.on && !!st.day);
    },
    credit: () => st.on ? `${meta.label}：${meta.source}（${meta.license}）` : '',
  };
}
