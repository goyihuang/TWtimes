// 地景資料庫的共用工具（純函式，Node 可直接測試）。
// 景點切換選單、首頁與島嶼全景都從 public/data/scene-registry.json 讀資料：新增景點只要加一筆。

// 縣市所屬區域（依國發會區域劃分；離島另列）
export const REGIONS = [
  { id: 'north', label: '北部', cities: ['基隆市', '臺北市', '新北市', '桃園市', '新竹市', '新竹縣', '宜蘭縣'] },
  { id: 'central', label: '中部', cities: ['苗栗縣', '臺中市', '彰化縣', '南投縣', '雲林縣'] },
  { id: 'south', label: '南部', cities: ['嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣'] },
  { id: 'east', label: '東部', cities: ['花蓮縣', '臺東縣'] },
  { id: 'islands', label: '離島', cities: ['澎湖縣', '金門縣', '連江縣'] },
];
export const regionOf = city => REGIONS.find(r => r.cities.includes(String(city || '').replace(/^台/, '臺')))?.id || 'north';

// 景點的呈現方式：3D 今昔（已上線）／全臺街景（有座標，可用 OSM 自動生成）／僅圖文（座標待查）
export function modeOf(s) {
  if (s.status === 'live' && s.entry) return 'history3d';
  if (Number.isFinite(s.lat) && Number.isFinite(s.lng)) return 'modern';
  return 'card';
}
export const MODE_LABEL = { history3d: '今昔時光', modern: '全臺街景', card: '僅圖文' };

// entry「./?place=station」→ station
export function placeKey(s) {
  if (!s?.entry) return null;
  // 時代層景點（./?place=tw&epochs=taipei-basin）→ tw:taipei-basin
  try { const q = new URL(s.entry, 'https://x/').searchParams, p = q.get('place'); return p === 'tw' && q.get('epochs') ? 'tw:' + q.get('epochs') : p; } catch { return null; }
}

// 3D 頁目前的地點代號（給遊戲邀請 src/game/invites.js 用）：場景自己報的 placeKey 優先，
// 其次網址 ?place=；時代層 ?place=tw&epochs=taipei-basin → tw:taipei-basin；全臺立體本身（tw）不算地點
export function scenePlaceKey(apiKey, search = '') {
  const q = new URLSearchParams(search), p = apiKey || q.get('place');
  if (p === 'tw') return q.get('epochs') ? 'tw:' + q.get('epochs') : null;
  return p || null;
}

// 進入景點的網址：已上線走原本的 3D 場景；其餘有座標的走 OSM 全臺街景
export function sceneHref(s) {
  const m = modeOf(s);
  if (m === 'history3d') return s.entry;
  if (m === 'modern') return './?place=osm&id=' + encodeURIComponent(s.id);
  return './map.html#sel=' + encodeURIComponent(s.id) + '&mode=atlas';
}

// 各 3D 街景引擎在網址上選年代的參數。新場景若用別的參數，在這裡加一行。
//  year：public/era-scene.js 的年代場景資料檔（臺中驛、臺北城門、大稻埕）；era：其他引擎。
export const ERA_PARAM = {
  station: 'year', taipei: 'year', beimen: 'year', dongmen: 'year', nanmen: 'year', xiaonanmen: 'year', ximen: 'year', dadaocheng: 'year',
  tainan: 'era', anping: 'era', yuanshan: 'era',
  // 舊版 app.js 的昔／今兩態場景
  river: 'era', market: 'era', changhua: 'era', roundhouse: 'era', keelung: 'era', kaohsiung: 'era',
};
// 直接開到景點的某個年代（資料庫的年代欄位：'1930'、'1930 年代'、'今'）；開不了的回到景點入口
export function sceneEraHref(s, e) {
  const key = placeKey(s), param = ERA_PARAM[key], y = String(e?.year ?? '');
  if (modeOf(s) !== 'history3d' || !param || key === 'yuanshan' || !y || y === '今') return sceneHref(s);
  if (/年代/.test(y)) return param === 'era' ? `${s.entry}&era=past` : sceneHref(s);
  return /^\d{3,4}$/.test(y) ? `${s.entry}&${param}=${encodeURIComponent(y)}` : sceneHref(s);
}

// 在全臺立體地景中飛到這個景點（有座標才有）
export function worldHref(s) {
  return Number.isFinite(s?.lat) && Number.isFinite(s?.lng) ? './?place=tw&id=' + encodeURIComponent(s.id) : './?place=tw';
}

// 依目前網址找出對應的景點
export function currentScene(scenes, search) {
  const q = new URLSearchParams(search);
  const place = q.get('place');
  if (place === 'tw' && q.get('epochs')) return scenes.find(s => placeKey(s) === 'tw:' + q.get('epochs')) || null;
  if (place === 'osm' || place === 'tw') return scenes.find(s => s.id === q.get('id')) || null;
  return scenes.find(s => placeKey(s) === place) || null;
}

// 北到南排序（同區內依緯度），讓「上一個／下一個」符合地理直覺
export function geoOrder(scenes) {
  const ri = id => REGIONS.findIndex(r => r.id === id);
  return [...scenes].sort((a, b) => ri(regionOf(a.city)) - ri(regionOf(b.city)) || (b.lat ?? 0) - (a.lat ?? 0));
}

// 經緯度投影到 SVG 小地圖（臺灣本島＋離島，等距圓柱，緯度 23.5° 修正）
export const MINI = { w: 260, h: 360, lng0: 119.2, lng1: 122.1, lat0: 21.85, lat1: 25.35 };
export function project(lng, lat) {
  const k = Math.cos(23.5 * Math.PI / 180);
  const sx = MINI.w / ((MINI.lng1 - MINI.lng0) * k), sy = MINI.h / (MINI.lat1 - MINI.lat0), s = Math.min(sx, sy);
  return [(lng - MINI.lng0) * k * s, (MINI.lat1 - lat) * s];
}
