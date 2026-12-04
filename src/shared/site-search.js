// 全站搜尋：每一頁頁首右側的「⌕ 搜尋」，一個框同時找 3D 景點、全臺地點、建物、服飾人物、年代記故事、今昔對照、影片。
// 資料第一次打開時才下載（public/data/ 底下現有的 JSON，不另做索引檔），之後留在記憶體。
// 鍵盤：Ctrl/⌘＋K 打開（3D 街景、全臺地圖的 Ctrl＋K 仍是景點目錄、片場的 K 是加關鍵影格，這幾頁只用按鈕；各頁的 / 仍是聚焦本頁搜尋）、↑↓ 選、Enter 前往、Esc 關閉。
// 純函式 buildEntries、searchAll 可在 Node 測試（tests/site-search.test.mjs）。
// 指令（「飛到臺南驛」「臺北車站的今昔檔案」「開古地圖 1904」…）：src/shared/commands.js 拆意圖，resolveCommand 換成連結；
// 全臺地圖頁另外直接在頁內執行（src/world/atlas-overlay.js 用 setSearchHandler 接管頁首搜尋鈕，全頁只有一個搜尋框）。
import { normalize, scoreScene } from '../atlas/search.js';
import { sceneHref, modeOf } from './registry.js';
import { parseCommand, speechCtor, listenOnce } from './commands.js';
import { dossierHref } from './place-dossier.js';
import { HISTORY_LAYERS } from '../atlas/layers.js';

export const KINDS = {
  scene: { label: '3D 今昔景點', icon: '◆' },
  place: { label: '全臺地點（現代街景）', icon: '●' },
  building: { label: '建物', icon: '▲' },
  persona: { label: '服飾人物', icon: '♟' },
  story: { label: '年代記故事', icon: '❖' },
  compare: { label: '今昔對照', icon: '◐' },
  video: { label: '影片', icon: '▶' },
};
const ORDER = Object.keys(KINDS);
// 分數加權：同名時 3D 今昔景點（網站主體）優先，其次建物、地點
const BOOST = { scene: 1.3, building: 1, place: 1, persona: 1, story: 1, compare: 0.9, video: 0.8 };
const enc = encodeURIComponent;
const pos = o => Number.isFinite(o?.lat) && Number.isFinite(o?.lng) ? { lat: o.lat, lng: o.lng } : {};
const field = (w, ...vals) => vals.flat().filter(v => v != null && v !== '').map(v => [normalize(v), w]).filter(([v]) => v);

/** 各份資料 → 統一的搜尋項目 { kind, id, title, sub, href, fields } */
export function buildEntries({ registry, places, buildings, wardrobe, chronicle, compare, videos } = {}) {
  const out = [];
  for (const s of registry?.scenes || []) {
    const live = modeOf(s) === 'history3d';
    out.push({ kind: live ? 'scene' : 'place', id: s.id, title: s.name, sub: [s.city, s.district, live ? `${(s.eras || []).length} 個年代` : ''].filter(Boolean).join('・'), href: sceneHref(s), thumb: s.thumbnail || '', ...pos(s),
      fields: [...field(100, s.name), ...field(80, s.aliases || []), ...field(60, s.nameEn), ...field(50, s.city, s.district), ...field(40, s.types || [], s.themes || [], s.tags || []), ...field(30, (s.eras || []).map(e => e.year))] });
  }
  const seen = new Set(out.map(e => e.id));
  for (const p of places?.places || []) {
    if (seen.has(p.id)) continue;
    out.push({ kind: 'place', id: p.id, title: p.name, sub: [p.city, p.district, p.kind].filter(Boolean).join('・'), href: './?place=osm&id=' + enc(p.id), ...pos(p),
      fields: [...field(100, p.name), ...field(80, p.aliases || []), ...field(50, p.city, p.district), ...field(40, p.kind)] });
  }
  for (const b of buildings?.buildings || []) out.push({ kind: 'building', id: b.id, title: b.name, sub: [b.city, b.type, b.status].filter(Boolean).join('・'), href: './buildings.html?id=' + enc(b.id), ...pos(b),
    fields: [...field(100, b.name), ...field(80, b.aliases || []), ...field(60, b.nameEn), ...field(50, b.city, b.district), ...field(40, b.type, b.status), ...field(12, b.summary)] });
  const periodLabel = id => wardrobe?.periods?.find(p => p.id === id)?.label || '';
  for (const p of wardrobe?.personas || []) out.push({ kind: 'persona', id: p.id, title: p.name, sub: periodLabel(p.period), href: './wardrobe.html?p=' + enc(p.id),
    fields: [...field(100, p.name), ...field(60, p.en), ...field(50, periodLabel(p.period)), ...field(30, p.who?.zh), ...field(20, Object.values(p.parts || {}).map(x => x?.zh))] });
  for (const s of chronicle?.stories || []) out.push({ kind: 'story', id: s.id, title: s.title, sub: [s.yearLabel || s.year, s.place?.name].filter(Boolean).join('・'), href: './chronicle.html#s=' + enc(s.id), ...pos(s.place?.ll ? { lat: s.place.ll[0], lng: s.place.ll[1] } : null),
    fields: [...field(100, s.title), ...field(60, s.place?.name, s.place?.city), ...field(50, String(s.year), s.yearLabel), ...field(40, s.themes || []), ...field(12, s.text)] });
  for (const c of compare?.scenes || []) out.push({ kind: 'compare', id: c.id, title: c.title + '・今昔對照', sub: (c.eras || []).map(e => e.id).filter(Boolean).join(' → '), href: './compare.html?scene=' + enc(c.id),
    fields: [...field(100, c.title), ...field(60, c.en), ...field(30, (c.eras || []).map(e => e.id))] });
  for (const v of videos?.videos || []) out.push({ kind: 'video', id: v.id, title: v.title, sub: [v.date, v.kind === 'mv' ? '音樂 MV' : v.short ? '短片' : '今昔影片'].filter(Boolean).join('・'), href: './videos.html?v=' + enc(v.id),
    fields: [...field(90, v.title), ...field(10, (v.desc || '').split(/https?:\/\/\S+/).join(' ').slice(0, 300))] });
  return out;
}

/** 搜尋：依分數排序，再依類別分組；每類最多 per 筆。回傳 [{ kind, label, items }] */
export function searchAll(entries, query, { per = 5 } = {}) {
  const q = String(query ?? '').trim(); if (!q) return [];
  const hits = entries.map(e => ({ e, s: scoreScene(q, e.fields) * (BOOST[e.kind] || 1) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
  const groups = new Map();
  for (const { e } of hits) { const g = groups.get(e.kind) || []; if (g.length < per) g.push(e); groups.set(e.kind, g); }
  // 類別順序：最高分那筆所在的類別先，其餘照固定順序
  const first = hits[0]?.e.kind;
  return [...groups.entries()].sort(([a], [b]) => (b === first) - (a === first) || ORDER.indexOf(a) - ORDER.indexOf(b)).map(([kind, items]) => ({ kind, label: KINDS[kind].label, items }));
}

/** 搜尋結果裡最適合「飛過去」的一筆：有座標、分數最高（同分 3D 景點優先） */
export function bestPlace(entries, q) {
  const t = String(q ?? '').trim(); if (!t) return null;
  return entries.filter(e => Number.isFinite(e.lat)).map(e => ({ e, s: scoreScene(t, e.fields) * (BOOST[e.kind] || 1) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s)[0]?.e || null;
}
/** 年份 → 最接近的中研院古地圖圖層（不給年份就 1904 堡圖） */
export function histForYear(year, layers = HISTORY_LAYERS) {
  if (!layers.length) return null; if (!year) return layers.find(l => l.id === 'JM20K_1904') || layers[0];
  return [...layers].sort((a, b) => Math.abs(a.year - year) - Math.abs(b.year - year))[0];
}
/**
 * 不在全臺地圖頁時，指令換成一個連結：{ label, sub, href }；做不到回傳 null。
 * 全臺地圖頁不用這個，直接在頁內執行（atlas-overlay.js）。rand 可注入以便測試。
 */
export function resolveCommand(cmd, entries, { rand = Math.random } = {}) {
  if (!cmd) return null;
  const W = './?place=tw';
  const worldOf = e => e.kind === 'scene' || e.kind === 'place' ? `${W}&id=${enc(e.id)}` : `${W}&ll=${e.lat.toFixed(5)},${e.lng.toFixed(5)}&d=950`;
  switch (cmd.type) {
    case 'fly': { const e = bestPlace(entries, cmd.q); return e ? { label: `飛到 ${e.title}`, sub: '全臺地圖', href: worldOf(e) } : null; }
    case 'dossier': { if (cmd.here) return { label: '到全臺地圖，點兩下任一處看今昔檔案', sub: '全臺地圖', href: W }; const e = bestPlace(entries, cmd.q); return e ? { label: `${e.title}・地點今昔檔案`, sub: '八時代摘要、附近景點、文資、古地圖、年代記', href: dossierHref(e) } : null; }
    case 'hist': { if (cmd.off) return null; const L = histForYear(cmd.year); return L ? { label: `疊上 ${L.label}`, sub: '學習區・全臺地圖（中研院 CC BY-NC）', href: `${W}&learn=1&hist=${enc(L.id)}&hop=0.85&modern=0` } : null; }
    case 'hour': return { label: cmd.label, sub: '全臺地圖', href: `${W}&t=${cmd.h}` };
    case 'weather': return { label: cmd.label, sub: '全臺地圖', href: `${W}&w=${cmd.w}` };
    case 'heritage': return cmd.on ? { label: cmd.label, sub: '全臺地圖', href: `${W}&her=1` } : null;
    case 'island': return { label: cmd.label, sub: '全臺地圖', href: W };
    case 'near': return { label: cmd.label, sub: '全臺地圖（需要定位權限）', href: `${W}&dos=me` };
    case 'random': { const pool = entries.filter(e => (e.kind === 'scene' || e.kind === 'place') && Number.isFinite(e.lat)); const e = pool[Math.floor(rand() * pool.length) % Math.max(1, pool.length)]; return e ? { label: `隨機：${e.title}`, sub: '全臺地圖・地點今昔檔案', href: dossierHref(e) } : null; }
    case 'map2d': return { label: cmd.label, sub: '平面地圖', href: './map.html' };
    case 'tour': return { label: cmd.label, sub: '全臺地圖', href: `${W}&tour=${enc(cmd.q || '')}` };
  }
  return null;
}

// 全臺地圖頁接管頁首的搜尋鈕（全頁只留一個搜尋框）：handler(預填文字) 回傳 true 表示已處理
let handler = null;
export function setSearchHandler(fn) { handler = fn; }

// ── 畫面 ──
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let entriesP = null;
export function loadEntries() {
  if (entriesP) return entriesP;
  const get = f => fetch(new URL('data/' + f, document.baseURI)).then(r => r.ok ? r.json() : null).catch(() => null);
  entriesP = Promise.all(['scene-registry.json', 'places-101.json', 'buildings.json', 'wardrobe.json', 'chronicle.json', 'compare.json', 'videos.json'].map(get))
    .then(([registry, places, buildings, wardrobe, chronicle, compare, videos]) => buildEntries({ registry, places, buildings, wardrobe, chronicle, compare, videos }));
  return entriesP;
}
const SUGGEST = ['臺中車站', '臺灣神社', '1936', '安平古堡', '總督府', '旗袍', '西門町', '鐵道'];
const SUGGEST_CMD = ['飛到臺南驛', '臺北車站的今昔檔案', '開古地圖 1904', '隨便帶我去一個地方'];

export function mountSiteSearch({ keys = true } = {}) {
  const head = document.querySelector('.site-nav')?.parentElement; if (!head || document.querySelector('.site-search-btn')) return null;
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'site-search-btn'; btn.title = '全站搜尋（景點、建物、服飾、故事、影片）' + (keys ? '　Ctrl＋K' : '');
  btn.setAttribute('aria-label', '全站搜尋'); btn.setAttribute('aria-haspopup', 'dialog');
  btn.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg><span>搜尋</span>';
  const nav = head.querySelector('.site-nav'); nav.after(btn);

  const dlg = document.createElement('dialog');
  dlg.className = 'site-search'; dlg.setAttribute('aria-label', '全站搜尋');
  dlg.innerHTML = `<form method="dialog" class="sse-q" role="search"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
<input type="search" placeholder="搜尋景點、建物、服飾、年代記…，也可以說「飛到臺南驛」" autocomplete="off" enterkeyhint="go" aria-controls="sseList" aria-autocomplete="list">${speechCtor() ? '<button type="button" class="sse-mic" aria-label="用說的（中文語音指令）" title="用說的：飛到臺南驛、臺北車站的今昔檔案…"><svg aria-hidden="true" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>' : ''}<button type="button" class="sse-x" aria-label="關閉">Esc</button></form>
<div class="sse-list" id="sseList" role="listbox" aria-label="搜尋結果"></div>
<p class="sse-foot"><span><kbd>↑</kbd><kbd>↓</kbd> 選擇　<kbd>Enter</kbd> 前往　<kbd>Esc</kbd> 關閉</span><span class="sse-n"></span></p>`;
  document.body.append(dlg);
  const input = dlg.querySelector('input'), list = dlg.querySelector('.sse-list'), count = dlg.querySelector('.sse-n');
  let entries = [], sel = 0, flat = [];

  function render() {
    const q = input.value.trim();
    if (!q) {
      flat = [];
      list.innerHTML = `<div class="sse-empty"><b>試試看</b><div class="sse-sugg">${SUGGEST.map(s => `<button type="button" data-q="${esc(s)}">${esc(s)}</button>`).join('')}</div>
<b class="sse-cmdh">也可以下指令${speechCtor() ? '（按麥克風用說的）' : ''}</b><div class="sse-sugg">${SUGGEST_CMD.map(s => `<button type="button" data-q="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`;
      count.textContent = entries.length ? `共 ${entries.length} 筆可搜尋` : '載入中…'; return;
    }
    const cmd = entries.length ? resolveCommand(parseCommand(q), entries) : null;
    const groups = searchAll(entries, q); flat = [...(cmd ? [cmd] : []), ...groups.flatMap(g => g.items)]; sel = Math.min(sel, Math.max(0, flat.length - 1));
    let i = 0;
    const row = e => `<div class="sse-row"><a role="option" id="sse-${i}" data-i="${i}" href="${esc(e.href)}"${i++ === sel ? ' aria-selected="true"' : ''}><strong>${esc(e.title || e.label)}</strong><small>${esc(e.sub)}</small></a>${Number.isFinite(e.lat) ? `<a class="sse-dos" href="${esc(dossierHref(e))}" title="這裡的地點今昔檔案：八時代摘要、附近景點、文資、古地圖">今昔檔案</a>` : ''}</div>`;
    const cmdHtml = cmd ? `<section class="sse-cmd"><h3>➤ 指令</h3>${row(cmd)}</section>` : '';
    list.innerHTML = cmd || groups.length ? cmdHtml + groups.map(g => `<section><h3>${esc(KINDS[g.kind].icon)} ${esc(g.label)}</h3>${g.items.map(row).join('')}</section>`).join('')
      : `<div class="sse-empty">找不到「${esc(q)}」。換個寫法試試（舊名、別名、年份都可以），或到 <a href="./?place=tw">全臺地圖</a> 找。</div>`;
    count.textContent = flat.length ? `${flat.length} 筆` : '';
    input.setAttribute('aria-activedescendant', flat.length ? 'sse-' + sel : '');
  }
  const move = d => { if (!flat.length) return; sel = (sel + d + flat.length) % flat.length; render(); list.querySelector('[aria-selected]')?.scrollIntoView({ block: 'nearest' }); };
  input.addEventListener('input', () => { sel = 0; render(); });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); const t = flat[sel]; if (t) location.href = t.href; }
  });
  list.addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) { input.value = b.dataset.q; sel = 0; render(); input.focus(); } });
  list.addEventListener('pointermove', e => { const a = e.target.closest('[data-i]'); if (a && +a.dataset.i !== sel) { sel = +a.dataset.i; for (const x of list.querySelectorAll('[aria-selected]')) x.removeAttribute('aria-selected'); a.setAttribute('aria-selected', 'true'); } });
  dlg.querySelector('.sse-x').onclick = () => dlg.close();
  const mic = dlg.querySelector('.sse-mic'); let stopMic = null;
  if (mic) mic.onclick = () => {
    if (stopMic) { stopMic(); return; }
    mic.classList.add('on'); input.placeholder = '請說：飛到臺南驛、臺北車站的今昔檔案…';
    stopMic = listenOnce((t, fin) => { input.value = t; sel = 0; render(); if (fin) input.focus(); }, () => { stopMic = null; mic.classList.remove('on'); input.placeholder = '搜尋景點、建物、服飾、年代記…，也可以說「飛到臺南驛」'; });
  };
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  const open = () => {
    if (handler?.()) return;
    if (dlg.open) return; dlg.showModal(); input.select(); render();
    loadEntries().then(e => { entries = e; render(); });
  };
  btn.onclick = open;
  if (keys) addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); open(); }
  });
  return { open };
}
