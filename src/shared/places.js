// 「全臺地點」選單的共用工具。純函式可在 Node 直接測試。
// 地點來源兩份：places-101.json（現代街景取景點，檔名沿用舊名）＋ scene-registry.json 已上線的 3D 今昔景點，
// 由 placeDirectory 合成一份清單，分兩類：今昔時光（自建的年代場景）／全臺街景（OpenStreetMap 今日街景）。
// 這份清單專收「現代街景」的取景點（車站、老街、古蹟、地標…），和 scene-registry.json 的今昔地景分開；
// 同一個地點兩邊都有時用同一個 id（如 tainan-station），清單項目旁會多一個「3D 今昔」捷徑。
import { REGIONS } from './registry.js';

// 縣市順序：臺北市優先，其餘依 REGIONS（北→中→南→東→離島）
export const CITY_ORDER = ['臺北市', ...REGIONS.flatMap(r => r.cities).filter(c => c !== '臺北市')];
export const cityShort = c => String(c || '').replace(/[市縣]$/, '');

// 依縣市分組，組內保持清單原本的順序（清單本身已按知名度／地理排好）
export function groupByCity(places) {
  const m = new Map(CITY_ORDER.map(c => [c, []]));
  for (const p of places) { if (!m.has(p.city)) m.set(p.city, []); m.get(p.city).push(p); }
  return [...m].filter(([, list]) => list.length).map(([city, list]) => ({ city, list }));
}

// 現代街景網址
export const placeHref = p => './?place=osm&id=' + encodeURIComponent(p.id);
// 清單上的顯示名稱：「臺北・西門町」
export const placeLabel = p => `${cityShort(p.city)}・${p.name}`;

// 隨機抽一處（避開目前這處）；rand 可注入以便測試
export function randomPlace(places, excludeId = null, rand = Math.random) {
  const pool = places.filter(p => p.id !== excludeId);
  return pool.length ? pool[Math.floor(rand() * pool.length) % pool.length] : null;
}

// 清單內搜尋：名稱、別名、縣市、鄉鎮、類型；空白分隔的每個詞都要符合
const norm = s => String(s || '').toLowerCase().replace(/台/g, '臺').replace(/\s+/g, '');
export function searchPlaces(places, query) {
  const terms = String(query || '').trim().split(/\s+/).map(norm).filter(Boolean);
  if (!terms.length) return places;
  return places.filter(p => {
    const hay = norm([p.name, p.city, p.district, p.kind, ...(p.aliases || [])].join('|'));
    return terms.every(t => hay.includes(t));
  });
}

// 分類：只分兩類（2026-12-05 使用者定案）
//   今昔（era）：我們自己一年代一年代重建的立體場景（不論兩個或八個年代，都是可升級、可延伸用途的自有資產）
//   全臺（atlas）：借鏡隨處勘景，依 OpenStreetMap 即時生成的今日街景
// tier 仍保留 multi／pair／modern 細分（排序、年代數用），介面只看 group。
export const GROUPS = {
  era: { label: '今昔時光', short: '今昔', note: '一年代一年代重建的立體今昔場景' },
  atlas: { label: '全臺街景', short: '', note: '依 OpenStreetMap 即時生成約 1 公里見方的今日街景' },
};
export const groupOf = tier => tier === 'modern' ? 'atlas' : 'era';
// 3D 景點的短名：去掉空白後的副標；太長就只留「・」前面（臺南驛前・百年府城門戶 → 臺南驛前）
export const sceneShort = n => { const a = String(n || '').replace(/\s.*$/, ''); return a.length > 8 ? a.replace(/・.*$/, '') : a; };
const isLive = s => s?.status === 'live' && !!s.entry;
export const tierOf = s => !isLive(s) ? 'modern' : (s.eras?.length || 0) >= 3 ? 'multi' : 'pair';

/**
 * 合成「全臺地點」清單。scenes：scene-registry 的景點（順序即北→南）。
 * 回傳 { items, featured }：items 依縣市分組前的完整清單（已上線而不在 places 的 3D 景點排在最前），
 * 每筆 { id, name, city, district, kind, aliases, tier, eras, href, modern, thumb, title }；
 * featured 是三個年代以上的今昔場景（依 scenes 順序；首頁導覽等處用）。
 */
export function placeDirectory(places, scenes = []) {
  const live = new Map(scenes.filter(isLive).map(s => [s.id, s]));
  const fromScene = (s, p) => ({
    id: s.id, name: sceneShort(s.name), title: s.name, city: s.city, district: s.district || p?.district || '',
    kind: p?.kind || (s.types || [])[0] || '', aliases: [...(p ? [p.name, ...(p.aliases || [])] : []), s.name, ...(s.aliases || [])],
    tier: tierOf(s), group: groupOf(tierOf(s)), eras: s.eras?.length || 0, href: s.entry, thumb: s.thumbnail || null,
    modern: p ? placeHref(p) : Number.isFinite(s.lat) && Number.isFinite(s.lng) ? placeHref(s) : null,
  });
  // 同一個地點：id 相同，或清單項目寫了 scene（如迪化街・大稻埕 → 大稻埕年代場景）
  const sceneOf = p => live.get(p.scene || p.id);
  const extra = [...live.values()].filter(s => !places.some(p => sceneOf(p) === s)).map(s => fromScene(s, null));
  const items = [...extra, ...places.map(p => sceneOf(p) ? fromScene(sceneOf(p), p)
    : { id: p.id, name: p.name, title: p.name, city: p.city, district: p.district || '', kind: p.kind || '', aliases: p.aliases || [], tier: 'modern', group: 'atlas', eras: 0, href: placeHref(p), modern: null, thumb: null })];
  const order = new Map(scenes.map((s, i) => [s.id, i]));
  const featured = items.filter(i => i.tier === 'multi').sort((a, b) => order.get(a.id) - order.get(b.id));
  return { items, featured };
}

let cache = null;
export function loadPlaces(base = document.baseURI) {
  return cache ||= fetch(new URL('data/places-101.json', base)).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { cache = null; throw e; });
}

// 用 id 找地點：先找 101 清單，再找今昔地景資料庫（現代街景、全臺立體地景共用）
export async function findPlaceById(id, base = document.baseURI) {
  if (!id) return null;
  try { const d = await loadPlaces(base); const p = d.places.find(x => x.id === id); if (p) return p; } catch { }
  try { const reg = await fetch(new URL('data/scene-registry.json', base)).then(r => r.json()); return reg.scenes.find(s => s.id === id) || null; } catch { return null; }
}
