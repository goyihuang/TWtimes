// 全站搜尋：每一頁頁首右側的「⌕ 搜尋」，一個框同時找 3D 景點、全臺地點、建物、服飾人物、年代記故事、今昔對照、影片。
// 資料第一次打開時才下載（public/data/ 底下現有的 JSON，不另做索引檔），之後留在記憶體。
// 鍵盤：Ctrl/⌘＋K 打開（3D 街景、全臺地圖的 Ctrl＋K 仍是景點目錄、片場的 K 是加關鍵影格，這幾頁只用按鈕；各頁的 / 仍是聚焦本頁搜尋）、↑↓ 選、Enter 前往、Esc 關閉。
// 純函式 buildEntries、searchAll 可在 Node 測試（tests/site-search.test.mjs）。
import { normalize, scoreScene } from '../atlas/search.js';
import { sceneHref, modeOf } from './registry.js';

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
const field = (w, ...vals) => vals.flat().filter(v => v != null && v !== '').map(v => [normalize(v), w]).filter(([v]) => v);

/** 各份資料 → 統一的搜尋項目 { kind, id, title, sub, href, fields } */
export function buildEntries({ registry, places, buildings, wardrobe, chronicle, compare, videos } = {}) {
  const out = [];
  for (const s of registry?.scenes || []) {
    const live = modeOf(s) === 'history3d';
    out.push({ kind: live ? 'scene' : 'place', id: s.id, title: s.name, sub: [s.city, s.district, live ? `${(s.eras || []).length} 個年代` : ''].filter(Boolean).join('・'), href: sceneHref(s), thumb: s.thumbnail || '',
      fields: [...field(100, s.name), ...field(80, s.aliases || []), ...field(60, s.nameEn), ...field(50, s.city, s.district), ...field(40, s.types || [], s.themes || [], s.tags || []), ...field(30, (s.eras || []).map(e => e.year))] });
  }
  const seen = new Set(out.map(e => e.id));
  for (const p of places?.places || []) {
    if (seen.has(p.id)) continue;
    out.push({ kind: 'place', id: p.id, title: p.name, sub: [p.city, p.district, p.kind].filter(Boolean).join('・'), href: './?place=osm&id=' + enc(p.id),
      fields: [...field(100, p.name), ...field(80, p.aliases || []), ...field(50, p.city, p.district), ...field(40, p.kind)] });
  }
  for (const b of buildings?.buildings || []) out.push({ kind: 'building', id: b.id, title: b.name, sub: [b.city, b.type, b.status].filter(Boolean).join('・'), href: './buildings.html?id=' + enc(b.id),
    fields: [...field(100, b.name), ...field(80, b.aliases || []), ...field(60, b.nameEn), ...field(50, b.city, b.district), ...field(40, b.type, b.status), ...field(12, b.summary)] });
  const periodLabel = id => wardrobe?.periods?.find(p => p.id === id)?.label || '';
  for (const p of wardrobe?.personas || []) out.push({ kind: 'persona', id: p.id, title: p.name, sub: periodLabel(p.period), href: './wardrobe.html?p=' + enc(p.id),
    fields: [...field(100, p.name), ...field(60, p.en), ...field(50, periodLabel(p.period)), ...field(30, p.who?.zh), ...field(20, Object.values(p.parts || {}).map(x => x?.zh))] });
  for (const s of chronicle?.stories || []) out.push({ kind: 'story', id: s.id, title: s.title, sub: [s.yearLabel || s.year, s.place?.name].filter(Boolean).join('・'), href: './chronicle.html#s=' + enc(s.id),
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

// ── 畫面 ──
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let entriesP = null;
function loadEntries() {
  if (entriesP) return entriesP;
  const get = f => fetch(new URL('data/' + f, document.baseURI)).then(r => r.ok ? r.json() : null).catch(() => null);
  entriesP = Promise.all(['scene-registry.json', 'places-101.json', 'buildings.json', 'wardrobe.json', 'chronicle.json', 'compare.json', 'videos.json'].map(get))
    .then(([registry, places, buildings, wardrobe, chronicle, compare, videos]) => buildEntries({ registry, places, buildings, wardrobe, chronicle, compare, videos }));
  return entriesP;
}
const SUGGEST = ['臺中車站', '臺灣神社', '1936', '安平古堡', '總督府', '旗袍', '西門町', '鐵道'];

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
<input type="search" placeholder="搜尋景點、建物、服飾、年代記、影片…（如：臺南驛、1936、旗袍）" autocomplete="off" enterkeyhint="go" aria-controls="sseList" aria-autocomplete="list"><button type="button" class="sse-x" aria-label="關閉">Esc</button></form>
<div class="sse-list" id="sseList" role="listbox" aria-label="搜尋結果"></div>
<p class="sse-foot"><span><kbd>↑</kbd><kbd>↓</kbd> 選擇　<kbd>Enter</kbd> 前往　<kbd>Esc</kbd> 關閉</span><span class="sse-n"></span></p>`;
  document.body.append(dlg);
  const input = dlg.querySelector('input'), list = dlg.querySelector('.sse-list'), count = dlg.querySelector('.sse-n');
  let entries = [], sel = 0, flat = [];

  function render() {
    const q = input.value.trim();
    if (!q) {
      flat = [];
      list.innerHTML = `<div class="sse-empty"><b>試試看</b><div class="sse-sugg">${SUGGEST.map(s => `<button type="button" data-q="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`;
      count.textContent = entries.length ? `共 ${entries.length} 筆可搜尋` : '載入中…'; return;
    }
    const groups = searchAll(entries, q); flat = groups.flatMap(g => g.items); sel = Math.min(sel, Math.max(0, flat.length - 1));
    let i = 0;
    list.innerHTML = groups.length ? groups.map(g => `<section><h3>${esc(KINDS[g.kind].icon)} ${esc(g.label)}</h3>${g.items.map(e => `<a role="option" id="sse-${i}" data-i="${i}" href="${esc(e.href)}"${i++ === sel ? ' aria-selected="true"' : ''}><strong>${esc(e.title)}</strong><small>${esc(e.sub)}</small></a>`).join('')}</section>`).join('')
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
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  const open = () => {
    if (dlg.open) return; dlg.showModal(); input.select(); render();
    loadEntries().then(e => { entries = e; render(); });
  };
  btn.onclick = open;
  if (keys) addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); open(); }
  });
  return { open };
}
