// 臺灣年代記的共用工具（純函式，Node 可直接測試）：時代歸類、搜尋篩選、把 go 轉成網址與按鈕文字。
// 資料在 public/data/chronicle.json；說明 docs/chronicle.md。
import { ERAS as YUANSHAN_ERAS } from '../yuanshan/eras.js';

// 各 3D 街景引擎在網址上選年代的參數。新場景若用別的參數，在這裡加一行。
//  year：public/era-scene.js 的年代場景資料檔（臺中驛、臺北城門）；era：其他引擎。
export const ERA_PARAM = {
  station: 'year', taipei: 'year', beimen: 'year', dongmen: 'year', nanmen: 'year', xiaonanmen: 'year', ximen: 'year', dadaocheng: 'year',
  tainan: 'era', anping: 'era', yuanshan: 'era', changhua: 'era', roundhouse: 'era',
  // 舊版 app.js 的昔／今兩態場景
  river: 'era', market: 'era', kaohsiung: 'era',
};
// 圓山場景的網址用第幾個年代（1 起算），資料檔寫年代 id
const yuanshanIndex = id => YUANSHAN_ERAS.findIndex(e => e.id === id) + 1;

export const norm = s => String(s ?? '').replace(/台/g, '臺').toLowerCase();

/** 年份歸到哪個時代（periods 由早到晚，最早一段可以沒有 from、最後一段可以沒有 to） */
export function periodOf(year, periods) {
  return periods.find(p => (p.from == null || year >= p.from) && (p.to == null || year <= p.to))?.id || periods.at(-1).id;
}

/** go 的種類：scene（3D 街景年代）、epoch（全臺立體時代層）、tour（故事導覽）、view（全臺立體鳥瞰） */
export const goKind = g => g.place ? 'scene' : g.epochs ? 'epoch' : g.tour ? 'tour' : g.view ? 'view' : null;

/** go → 站內網址（相對於網站根目錄） */
export function goHref(g) {
  const u = new URLSearchParams();
  switch (goKind(g)) {
    case 'scene': {
      u.set('place', g.place);
      if (g.era != null) {
        const p = ERA_PARAM[g.place] || 'era';
        u.set(p, g.place === 'yuanshan' ? String(yuanshanIndex(g.era) || 1) : g.era);
      }
      break;
    }
    case 'epoch': u.set('place', 'tw'); u.set('epochs', g.epochs); if (g.era) u.set('era', g.era); break;
    case 'tour': u.set('place', 'tw'); u.set('tour', g.tour); u.set('stop', String(g.stop ?? 0)); break;
    case 'view': {
      const v = g.view; u.set('place', 'tw'); u.set('ll', v.ll.map(n => (+n).toFixed(5)).join(','));
      if (v.d) u.set('d', String(Math.round(v.d))); if (v.pt != null) u.set('pt', String(v.pt)); if (v.hd != null) u.set('hd', String(v.hd));
      if (g.her) u.set('her', '1');
      break;
    }
    default: return null;
  }
  return './?' + u.toString().replace(/%2C/g, ',');
}

/** 按鈕文字。ctx：{ placeName(place)→名稱, eraName(go)→年代文字, epochTitle(id), tourTitle(id) }（都可省略） */
export function goLabel(g, ctx = {}) {
  if (g.label) return g.label;
  switch (goKind(g)) {
    case 'scene': {
      const era = ctx.eraName?.(g) ?? defaultEraName(g);
      return `進入 3D・${ctx.placeName?.(g.place) || g.place}${era ? `（${era}）` : ''}`;
    }
    case 'epoch': { const era = ctx.eraName?.(g); return `全臺立體・${ctx.epochTitle?.(g.epochs) || g.epochs}${era ? `（${era}）` : ''}`; }
    case 'tour': { const t = ctx.tourTitle?.(g.tour); return `故事導覽${t ? `「${t}」` : ''}第 ${(g.stop ?? 0) + 1} 站`; }
    case 'view': return g.her ? '飛過去看文化資產' : '在全臺立體地景飛過去';
    default: return '';
  }
}
export function defaultEraName(g) {
  if (g.era === 'past') return '昔'; if (g.era === 'now' || g.era === 'today') return '今';
  if (g.place === 'yuanshan') { const e = YUANSHAN_ERAS.find(x => x.id === g.era); return e ? e.year : g.era; }
  return g.era;
}

/** 搜尋用文字：標題、內文、地點、年份、主題、景點名稱與別名 */
export function haystack(s, scene) {
  return norm([s.title, s.text, s.yearLabel, s.place?.name, s.place?.city, ...(s.themes || []), scene?.name, ...(scene?.aliases || [])].join(' '));
}

/** 篩選：q 文字（空白分隔都要符合）、periods／themes／cities（各組內任一符合）、only3d 只留能進 3D 街景的、scene 只留這個景點的 */
export function filterStories(stories, f = {}, { periods, sceneOf = () => null } = {}) {
  const words = norm(f.q || '').split(/\s+/).filter(Boolean);
  return stories.filter(s => {
    if (f.periods?.length && !f.periods.includes(periodOf(s.year, periods))) return false;
    if (f.themes?.length && !(s.themes || []).some(t => f.themes.includes(t))) return false;
    if (f.cities?.length && !f.cities.includes(s.place?.city)) return false;
    if (f.scene && s.scene !== f.scene) return false;
    if (f.only3d && !(s.go || []).some(g => goKind(g) === 'scene')) return false;
    if (words.length) { const h = haystack(s, sceneOf(s.scene)); if (!words.every(w => h.includes(w))) return false; }
    return true;
  });
}

/** 依年份排序（同年維持資料檔順序） */
export const sortStories = stories => stories.map((s, i) => [s, i]).sort((a, b) => a[0].year - b[0].year || a[1] - b[1]).map(([s]) => s);
