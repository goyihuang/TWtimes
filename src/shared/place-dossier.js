// 地點今昔檔案（OSIRIS「點地圖一下彙整該地所有資料」的借鏡，自己重寫）：
// 給一個經緯度，把網站裡所有和這裡有關的東西收成一張卡：3D 今昔景點、建物、今昔對照、文化資產、
// 年代記故事、影片、古地圖年代、現代街景，再依「八時代」（冰期→史前→荷西→明鄭→清領→日治→戰後→今）排成摘要，
// 並找出附近「第一次留下紀錄」的年份。純函式，無 DOM，可在 Node 測試（tests/place-dossier.test.mjs）。
// 資料全部是 public/data/ 底下現有的 JSON，不另做索引檔；文化資產只用開放授權的事實欄位（名稱、類別、年份）。
import { toObj, distM, caseUrl, catById } from './heritage.js';
import { sceneHref, sceneEraHref, modeOf } from './registry.js';
import { HISTORY_LAYERS } from '../atlas/layers.js';

const enc = encodeURIComponent;
const NOW = new Date().getFullYear();

// 八時代（臺灣三萬年地圖的八站構想；年代邊界同年代記 chronicle.json 的 periods，荷西與明鄭拆開）
export const ERAS8 = [
  { id: 'ice', label: '冰期', range: '約 2 萬年前', to: -10001 },
  { id: 'prehistory', label: '史前', range: '新石器～鐵器', from: -10000, to: 1623 },
  { id: 'dutch', label: '荷西', range: '1624–1661', from: 1624, to: 1661 },
  { id: 'koxinga', label: '明鄭', range: '1662–1682', from: 1662, to: 1682 },
  { id: 'qing', label: '清領', range: '1683–1894', from: 1683, to: 1894 },
  { id: 'japanese', label: '日治', range: '1895–1945', from: 1895, to: 1945 },
  { id: 'postwar', label: '戰後', range: '1946–1999', from: 1946, to: 1999 },
  { id: 'modern', label: '今', range: '2000–', from: 2000 },
];
// 冰期是全島共通的背景（不是這一點的紀錄），只當第一格的說明文字
export const ICE_NOTE = '末次冰期海平面比今天低約 120 公尺，臺灣海峽大半是陸地，臺灣和大陸相連。';

/** 年份 → 八時代 id；年份不明回傳 null */
export function eraOf(year) {
  if (!Number.isFinite(year)) return null;
  for (const e of ERAS8) if ((e.from == null || year >= e.from) && (e.to == null || year <= e.to)) return e.id;
  return null;
}
// 資料裡年份的寫法：1936、「1930 年代」、「今」、「戰後」→ 數字
const PERIOD_YEAR = { dutch: 1640, qing: 1800, japanese: 1920, postwar: 1960, modern: NOW, future: NOW };
export function yearNum(y, period) {
  if (typeof y === 'number') return y;
  const s = String(y ?? '').trim();
  const m = s.match(/-?\d{3,5}/); if (m) return +m[0];
  if (/^今|現在|現今/.test(s)) return NOW;
  if (/戰後/.test(s)) return 1960;
  return PERIOD_YEAR[period] ?? NaN;
}

// 搜尋半徑（公尺）
export const RADIUS = { scene: 3000, epochScene: 12000, place: 2000, building: 2000, heritage: 1500, story: 10000, storyEra: 4000 };
const ll = o => o && Number.isFinite(o.lat) && Number.isFinite(o.lng) ? o : o?.ll ? { lat: o.ll[0], lng: o.ll[1] } : null;
const isLiveScene = s => modeOf(s) === 'history3d';
const sceneRadius = s => /epochs=/.test(s.entry || '') ? RADIUS.epochScene : RADIUS.scene;

/** 古地圖：這一點有哪些年代的中研院圖層（Corona 只涵蓋嘉義以北；1945 美軍城市圖只有主要城市） */
export function mapsAt(at, layers = HISTORY_LAYERS) {
  return layers.filter(L => !(L.id === 'Taiwan_Corona_1966' && at.lat < 23.45))
    .map(L => ({ id: L.id, year: L.year, label: L.label, note: L.note || '' }));
}

/**
 * 彙整一點的今昔檔案。
 * at：{ lat, lng }；data：{ registry, places, buildings, heritage（tw-heritage.json 原檔或已轉物件）, chronicle, compare, videos }
 * 回傳 { at, title, area, near: {...}, eras: [{ ...ERAS8, items, count }], first, maps, total }
 */
export function buildDossier(at, data = {}) {
  const P = { lat: +at.lat, lng: +at.lng };
  const dist = o => { const q = ll(o); return q ? distM(P, q) : Infinity; };
  const within = (list, r, f = x => x) => list.map(x => ({ x, d: dist(f(x)) })).filter(o => o.d <= (typeof r === 'function' ? r(o.x) : r)).sort((a, b) => a.d - b.d);

  const scenesAll = (data.registry?.scenes || []).filter(s => Number.isFinite(s.lat));
  const live = scenesAll.filter(isLiveScene);
  const scenes = within(live, sceneRadius).map(({ x, d }) => ({ s: x, d }));
  const nearestScene = scenes.length ? null : live.map(s => ({ s, d: dist(s) })).sort((a, b) => a.d - b.d)[0] || null;
  const sceneIds = new Set(scenes.map(o => o.s.id));
  const placeList = [...(data.places?.places || []), ...scenesAll.filter(s => !isLiveScene(s))];
  const seenPlace = new Set();
  const places = within(placeList, RADIUS.place).filter(({ x }) => !sceneIds.has(x.id) && !sceneIds.has(x.scene) && !seenPlace.has(x.id) && seenPlace.add(x.id)).slice(0, 6).map(({ x, d }) => ({ p: x, d }));
  const buildings = within(data.buildings?.buildings || [], RADIUS.building).map(({ x, d }) => ({ b: x, d }));
  const rawH = data.heritage?.items || [];
  const hAll = rawH.length && Array.isArray(rawH[0]) ? rawH.map(toObj) : rawH;
  const heritage = within(hAll, RADIUS.heritage).map(({ x, d }) => ({ h: x, d }));
  const stories = within(data.chronicle?.stories || [], RADIUS.story, s => s.place).map(({ x, d }) => ({ s: x, d })).sort((a, b) => a.s.year - b.s.year);
  const cmpIds = new Set([...sceneIds, ...buildings.map(o => o.b.compare).filter(Boolean)]);
  const compares = (data.compare?.scenes || []).filter(c => cmpIds.has(c.id));
  const placeIds = new Set([...sceneIds, ...places.map(o => o.p.id)]);
  const videos = (data.videos?.videos || []).filter(v => (v.places || []).some(id => placeIds.has(id))).slice(0, 4);

  // ── 八時代：每一筆有年份的紀錄放進它的時代 ──
  const items = [];
  const add = (kind, title, year, href, extra = {}) => { const y = yearNum(year, extra.period); const era = extra.era || eraOf(y); if (era) items.push({ kind, title, year: Number.isFinite(y) ? y : null, yearLabel: extra.yearLabel || (Number.isFinite(y) ? (y < 0 ? `距今約 ${Math.round(-y / 1000)} 千年` : String(y)) : ''), href, era, d: extra.d }); };
  for (const { s, d } of scenes) for (const e of s.eras || []) add('scene', `${s.name}・${e.year}`, e.year, sceneEraHref(s, e), { period: e.period, d, yearLabel: String(e.year) });
  for (const { b, d } of buildings) for (const v of b.versions || []) add('building', `${b.name}・${v.label || v.year}`, v.year, './buildings.html?id=' + enc(b.id), { d });
  for (const { h, d } of heritage) {
    const label = `${h.name}（${catById[h.cat]?.label || '文化資產'}）`;
    if (h.cat === 'archaeology' && !Number.isFinite(h.year)) add('heritage', label, null, caseUrl(h), { era: 'prehistory', d, yearLabel: '史前' });
    // 沿革擷取的年份 1624 以前多半是背景敘述（如「明萬曆年間」），不當成這處的紀錄
    else if (Number.isFinite(h.year) && h.year >= 1624) add('heritage', label, h.year, caseUrl(h), { d, yearLabel: `沿革提到 ${h.year}` });
  }
  // 年代記故事多半是大範圍的事件：年代記一節收 10 公里內，八時代只收 4 公里內（免得安平的格子出現臺南驛）
  for (const { s, d } of stories.filter(o => o.d <= RADIUS.storyEra)) add('story', s.title, s.year, './chronicle.html#s=' + enc(s.id), { d, yearLabel: s.yearLabel || String(s.year) });
  items.sort((a, b) => (a.year ?? -1e9) - (b.year ?? -1e9));
  // 每個時代先列網站自己的紀錄（3D 景點、建物、年代記），文化資產（年份約略）排後面
  const curatedFirst = (a, b) => (a.kind === 'heritage') - (b.kind === 'heritage');
  const eras = ERAS8.map(e => { const list = items.filter(i => i.era === e.id).sort(curatedFirst); return { ...e, items: list, count: list.length }; });
  // 第一次留下紀錄：離這裡 3 公里內、年份最早的一筆。文化資產的年份是從沿革文字擷取的「最早提到的年份」，
  // 常是背景敘述，不拿來當第一筆；只有史前考古遺址例外（沒有其他紀錄時）。冰期是全島背景也不算。
  const first = items.filter(i => i.kind !== 'heritage' && i.era !== 'ice' && (i.d ?? 0) <= 3000 && i.year != null).sort((a, b) => a.year - b.year)[0]
    || items.find(i => i.era === 'prehistory' && i.kind === 'heritage') || null;
  for (const e of eras) { e.curated = e.items.filter(i => i.kind !== 'heritage').length; e.heritage = e.count - e.curated; }

  // ── 標題：最近的具名地點；沒有就用縣市鄉鎮 ──
  const named = [
    scenes[0]?.d < 1200 && { name: scenes[0].s.name, d: scenes[0].d },
    buildings[0]?.d < 400 && { name: buildings[0].b.name, d: buildings[0].d },
    places[0]?.d < 600 && { name: places[0].p.name, d: places[0].d },
    heritage[0]?.d < 250 && { name: heritage[0].h.name, d: heritage[0].d },
  ].filter(Boolean).sort((a, b) => a.d - b.d)[0];
  const areaSrc = heritage[0]?.h || places[0]?.p || within(hAll, 4000).map(o => o.x)[0] || within(placeList, 4000).map(o => o.x)[0] || null;
  const area = areaSrc ? [areaSrc.city, areaSrc.dist || areaSrc.district].filter(Boolean).join('') : '';
  const title = named?.name || (area ? area + '一帶' : '這裡');

  const near = { scenes, nearestScene, places, buildings, heritage, stories, compares, videos };
  // 現代街景：300 公尺內有清單上的地點就開那一處（時間軸接得上精緻年代場景、標題是地名），否則開這一點
  const spot = within((data.places?.places || []), 300)[0]?.x;
  const modernHref = spot ? './?place=osm&id=' + enc(spot.id) : `./?place=osm&lat=${P.lat.toFixed(5)}&lng=${P.lng.toFixed(5)}`;
  const total = scenes.length + places.length + buildings.length + heritage.length + stories.length + compares.length + videos.length;
  return { at: P, title, area, near, eras, first, maps: mapsAt(P), total, modernHref };
}

/** 今昔檔案的網址（全臺地圖打開就飛到這裡並展開檔案） */
export const dossierHref = (at, d = 2200) => `./?place=tw&ll=${(+at.lat).toFixed(5)},${(+at.lng).toFixed(5)}&d=${d}&pt=42&dos=1`;
/** 網址參數 dos=1（配合 ll）或 dos=緯度,經度 → { lat, lng }；沒有回傳 null */
export function parseDossierParam(search) {
  const q = new URLSearchParams(search), v = q.get('dos'); if (!v) return null;
  const src = v === '1' ? q.get('ll') : v; const [lat, lng] = String(src || '').split(',').map(Number);
  return lat > 21.7 && lat < 26.5 && lng > 118 && lng < 122.2 ? { lat, lng } : null;
}
