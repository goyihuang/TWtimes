// 景點今昔數字卡：場景面板「今昔數字」一區。借鏡 usaciv（karpathy.ai/usaciv，MIT）的城市畫面資料卡、
// 日本 RESAS 的「人口與產業今昔」構想；程式為本專案自寫。
//   ① 車站每日進出旅客：日治／戰後初年 → 今天，附全臺鐵排名（public/data/scene-stats.json）
//   ② 方圓 1 公里內的文化資產，依年代分成清代以前、日治、戰後（即時從 tw-heritage.json 計算）
//   ③ 本景點收錄的年代跨度
// 每個數字都標出處，連到資料年鑑（about.html#src-<id>）。純函式可在 Node 測試（tests/scene-stats.test.mjs）。
import { nearby, LEVEL_NAME, catById, toObj } from './heritage.js';
import { currentScene } from './registry.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[k]));
export const fmtInt = n => Math.round(n).toLocaleString('zh-TW');
export const PERIODS = [
  { id: 'qing', label: '清代以前', test: y => y != null && y < 1895, color: '#7a5a3c' },
  { id: 'japan', label: '日治', test: y => y != null && y >= 1895 && y <= 1945, color: '#a34730' },
  { id: 'postwar', label: '戰後', test: y => y != null && y > 1945, color: '#3f6b4f' },
  { id: 'unknown', label: '年份不詳', test: y => y == null, color: '#b9b6a6' },
];

/** 倍數的口語說法：13.7 倍、約 2.5 倍 */
export function timesText(a, b) {
  if (!(a > 0) || !(b > 0)) return '';
  const r = b / a;
  return r >= 10 ? `${Math.round(r)} 倍` : `${r.toFixed(1)} 倍`;
}

/** 附近文化資產依年代分組：回傳 { total, groups: [{ id, label, color, n }], nearest } */
export function heritageByPeriod(items, at, r = 1000) {
  const near = nearby(items, at, r, 9999);
  const groups = PERIODS.map(p => ({ ...p, n: near.filter(x => p.test(x.h.year)).length }));
  return { total: near.length, groups, nearest: near[0] || null };
}

/** 年代跨度：eras 的 year 可能是「1930」「1930 年代」「今」「戰後」 */
export function eraSpan(eras, now = new Date().getFullYear()) {
  const ys = (eras || []).map(e => /今/.test(String(e.year)) ? now : parseInt(String(e.year), 10)).filter(Number.isFinite);
  if (!ys.length) return null;
  const a = Math.min(...ys), b = Math.max(...ys);
  return { from: a, to: b, years: b - a, count: (eras || []).length, toNow: /今/.test(String(eras.at(-1)?.year)) || b >= now - 1 };
}

const srcLink = (id, sources, base) => {
  const s = sources?.find(x => x.id === id); if (!s) return '';
  return `<a href="${esc(new URL('about.html#src-' + id, base).href)}" title="${esc(s.title + '｜' + s.license)}">${esc(s.title)}</a>`;
};

/** 數字卡 HTML（不含附近文資，那一段晚一點填進 .sst-her） */
export function statsHTML({ scene, stats, sources, base = 'https://x/' }) {
  const out = [], used = new Set();
  const R = stats?.riders;
  if (R?.now) {
    const rows = [R.then, R.mid, R.now].filter(Boolean), max = Math.max(...rows.map(r => r.perDay));
    rows.forEach(r => used.add(r.source));
    const t = R.then ? timesText(R.then.perDay, R.now.perDay) : '';
    out.push(`<div class="sst-block"><h4>車站每日進出旅客</h4>
      ${rows.map(r => `<div class="sst-bar"><span class="y">${r.year}</span><i style="--w:${(r.perDay / max * 100).toFixed(1)}%"></i><b>${fmtInt(r.perDay)}</b>${r.rank ? `<em title="臺鐵各站每日進出旅客排名">全臺鐵第 ${r.rank}</em>` : ''}</div>`).join('')}
      ${t ? `<p class="sst-stand">今天一天的旅客，是 ${R.then.year} 年的 <b>${t}</b>。</p>` : ''}</div>`);
  }
  const span = eraSpan(scene?.eras);
  if (span && span.years > 0) out.push(`<div class="sst-block sst-span"><h4>收錄年代</h4><p><b>${span.count}</b> 個年代，從 <b>${span.from}</b> 到 <b>${span.toNow ? '今天' : span.to}</b>，跨 <b>${span.years}</b> 年。</p></div>`);
  if (Number.isFinite(scene?.lat)) { out.push('<div class="sst-block sst-her" aria-live="polite"><h4>方圓 1 公里的文化資產</h4><p class="sst-wait">整理中…</p></div>'); used.add('boch'); }
  if (!out.length) return '';
  return out.join('') + `<p class="sst-src">出處：${[...used].map(id => srcLink(id, sources, base)).filter(Boolean).join('、')}。<a href="${esc(new URL('about.html', base).href)}">資料年鑑 ↗</a></p>`;
}

export function heritageHTML(h) {
  if (!h.total) return '<h4>方圓 1 公里的文化資產</h4><p>這一帶沒有登錄有座標的文化資產。</p>';
  const segs = h.groups.filter(g => g.n);
  const nearest = h.nearest ? `<p class="sst-near">最近的是 <b>${esc(h.nearest.h.name)}</b>（${esc(LEVEL_NAME[h.nearest.h.level] || '')}${esc(catById[h.nearest.h.cat]?.label || '')}，${h.nearest.d < 1000 ? Math.round(h.nearest.d / 10) * 10 + ' 公尺' : (h.nearest.d / 1000).toFixed(1) + ' 公里'}）。</p>` : '';
  return `<h4>方圓 1 公里的文化資產 <small>${h.total} 處</small></h4>
    <div class="sst-stack" role="img" aria-label="${segs.map(g => g.label + ' ' + g.n + ' 處').join('，')}">${segs.map(g => `<i style="flex:${g.n};background:${g.color}" title="${esc(g.label)} ${g.n} 處"></i>`).join('')}</div>
    <ul class="sst-legend">${segs.map(g => `<li><i style="background:${g.color}"></i>${esc(g.label)} <b>${g.n}</b></li>`).join('')}</ul>${nearest}
    <p class="sst-fine">年代取自文資沿革裡最早的年份，約略。</p>`;
}

let cache = null;
const load = base => cache ||= Promise.all([
  fetch(new URL('data/scene-registry.json', base)).then(r => r.json()).catch(() => ({ scenes: [] })),
  fetch(new URL('data/scene-stats.json', base)).then(r => r.json()).catch(() => ({ scenes: {} })),
  fetch(new URL('data/sources.json', base)).then(r => r.json()).catch(() => ({ sources: [] })),
]);
let herP = null;
const loadHeritage = base => herP ||= fetch(new URL('data/heritage/tw-heritage.json', base)).then(r => r.json()).then(d => d.items.map(toObj)).catch(() => []);

/** 目前網址對應的景點（scene-registry）；分享圖用它的名稱與授權文字 */
export async function sceneOfPage(base = document.baseURI, search = location.search) {
  const [reg] = await load(base); return currentScene(reg.scenes, search);
}

/** 掛在場景面板：依網址找景點；沒有資料就整區藏起來 */
export async function mountSceneStats(host, { base = document.baseURI, search = location.search } = {}) {
  if (!host) return;
  host.replaceChildren(); host.hidden = true;
  const q = new URLSearchParams(search);
  if (q.get('place') === 'tw' && !q.get('epochs')) return;      // 島嶼全景本身不放單一景點的數字
  const [reg, st, src] = await load(base);
  const scene = currentScene(reg.scenes, search);
  if (!scene) return;
  const html = statsHTML({ scene, stats: st.scenes?.[scene.id], sources: src.sources, base });
  if (!html) return;
  host.innerHTML = html; host.hidden = false;
  const her = host.querySelector('.sst-her'); if (!her) return;
  const fill = () => loadHeritage(base).then(items => { if (her.isConnected) her.innerHTML = heritageHTML(heritageByPeriod(items, scene)); });
  // 文資檔約 360 KB：等畫面空閒或使用者打開這一區才載
  const sec = host.closest('details');
  if (sec && !sec.open) sec.addEventListener('toggle', fill, { once: true });
  else if (window.requestIdleCallback) requestIdleCallback(fill, { timeout: 2500 }); else setTimeout(fill, 1500);
}
