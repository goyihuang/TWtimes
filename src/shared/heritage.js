// 全臺文化資產圖層的共用工具（純函式，Node 可直接測試）。
// 資料：文化部文化資產局「國家文化資產網」開放資料（https://data.boch.gov.tw/opendata/v2/assetsCase/<類別碼>.json），
// 政府資料開放授權條款第 1 版。下載整理由 scripts/fetch-heritage.mjs 做，網站只讀整理後的 public/data/heritage/tw-heritage.json。
// 注意：資料集說明「圖片」與「簡介」欄位不在開放授權內，所以整理時不保留照片與沿革全文，只保留名稱、類別、地點等事實欄位。

// 有座標的有形文化資產七類（無形文資與古物沒有定著地點，不放地圖）
export const HERITAGE_CATS = [
  { id: 'monument', code: '1.1', label: '古蹟', color: '#c2412d' },
  { id: 'historic', code: '1.2', label: '歷史建築', color: '#d9902a' },
  { id: 'memorial', code: '1.4', label: '紀念建築', color: '#a3568f' },
  { id: 'settlement', code: '1.3', label: '聚落建築群', color: '#7a5a3c' },
  { id: 'archaeology', code: '2.1', label: '考古遺址', color: '#4f7a3a' },
  { id: 'landscape', code: '3.1', label: '文化景觀', color: '#2f7f86' },
  { id: 'site', code: '3.2', label: '史蹟', color: '#3d5a9e' },
];
export const catById = Object.fromEntries(HERITAGE_CATS.map(c => [c.id, c]));
// 級別：1 國定、2 直轄市定、3 縣（市）定、0 登錄（歷史建築、紀念建築等沒有分級）
export const LEVELS = [
  { id: 'all', label: '全部級別', test: () => true },
  { id: 'national', label: '國定', test: l => l === 1 },
  { id: 'local', label: '直轄市定、縣（市）定', test: l => l === 2 || l === 3 },
  { id: 'registered', label: '登錄', test: l => l === 0 },
];
export const LEVEL_NAME = { 1: '國定', 2: '直轄市定', 3: '縣（市）定', 0: '登錄' };

// ── 從沿革文字擷取最早年份（只取數字，不保留文字）──
const CN = { 〇: 0, 零: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
/** 中文數字（一～九十九，含「元」）或阿拉伯數字 → 整數 */
export function cnNum(s) {
  s = String(s).trim();
  if (/^\d+$/.test(s)) return +s;
  if (s === '元') return 1;
  let n = 0, cur = 0;
  for (const ch of s) {
    if (ch === '十') { n += (cur || 1) * 10; cur = 0; }
    else if (ch === '百') { n += (cur || 1) * 100; cur = 0; }
    else if (ch in CN) cur = CN[ch];
    else return NaN;
  }
  return n + cur;
}
// 年號：元年的西元年
const ERAS = { 永曆: 1647, 康熙: 1662, 雍正: 1723, 乾隆: 1736, 嘉慶: 1796, 道光: 1821, 咸豐: 1851, 同治: 1862, 光緒: 1875, 明治: 1868, 大正: 1912, 昭和: 1926, 民國: 1912 };
const NUM = '[元〇零一二兩三四五六七八九十百\\d]{1,4}';
const ERA_RE = new RegExp(`(${Object.keys(ERAS).join('|')})(${NUM})年`, 'g');
/** 沿革文字中提到的最早年份（1550–今年）；找不到回傳 null */
export function earliestYear(text, now = new Date().getFullYear()) {
  if (!text) return null;
  const s = String(text); let best = Infinity;
  for (const m of s.matchAll(ERA_RE)) { const k = cnNum(m[2]); if (Number.isFinite(k) && k > 0 && k < 100) best = Math.min(best, ERAS[m[1]] + k - 1); }
  for (const m of s.matchAll(/(?<![\d.])(1[5-9]\d\d|20[0-4]\d)\s*年/g)) best = Math.min(best, +m[1]);
  for (const m of s.matchAll(/西元\s*(1[5-9]\d\d|20[0-4]\d)/g)) best = Math.min(best, +m[1]);
  return best >= 1550 && best <= now ? best : null;
}

/** 文資局原始資料一筆 → 精簡列：[id, 名稱, 類別, 級別, 緯度, 經度, 縣市, 鄉鎮區, 約略年份, 種類] */
export function compactCase(raw, cat) {
  const lat = Number(raw.latitude), lng = Number(raw.longitude);
  if (!(lat > 21.7 && lat < 26.5 && lng > 118 && lng < 122.2)) return null;   // 沒座標或不在臺澎金馬
  const code = String(raw.assetsClassifyCode || ''), last = +code.split('.')[2];
  const level = (cat.id === 'monument' || cat.id === 'archaeology') && last >= 1 && last <= 3 ? last : 0;
  const a = (raw.addresses || [])[0] || {};
  const types = (raw.assetsTypes || []).map(t => t.name).filter(Boolean).slice(0, 2).join('、');
  const year = cat.id === 'archaeology' ? null : earliestYear([raw.pastHistory, raw.buildingFeatures, raw.content].filter(Boolean).join('\n'));
  return [String(raw.caseId), String(raw.caseName || '').trim(), cat.id, level, +lat.toFixed(6), +lng.toFixed(6), (a.cityName || '').replace(/^台/, '臺'), a.distName || '', year, types];
}
export const FIELDS = ['id', 'name', 'cat', 'level', 'lat', 'lng', 'city', 'dist', 'year', 'types'];
export const toObj = r => Object.fromEntries(FIELDS.map((k, i) => [k, r[i]]));
/** 國家文化資產網個案頁 */
export const caseUrl = (h, base = 'https://nchdb.boch.gov.tw/assets/advanceSearch/') => {
  const path = { monument: 'monument', historic: 'historicalBuilding', memorial: 'memorialBuilding', settlement: 'groupsOfBuildings', archaeology: 'archaeologicalSite', landscape: 'culturalLandscape', site: 'historicalSite' }[h.cat];
  return path ? `${base}${path}/${encodeURIComponent(h.id)}` : 'https://nchdb.boch.gov.tw/';
};

// ── 篩選與附近 ──
/** f: { cats:Set|null, level:'all'|…, year:number|null（只留該年已存在或年份不明者）, text:'' } */
export function filterHeritage(items, f = {}) {
  const lv = LEVELS.find(l => l.id === (f.level || 'all')) || LEVELS[0];
  const t = String(f.text || '').trim().replace(/台/g, '臺');
  return items.filter(h => (!f.cats || f.cats.has(h.cat)) && lv.test(h.level)
    && (f.year == null || h.year == null || h.year <= f.year)
    && (!t || (h.name + h.city + h.dist + h.types).replace(/台/g, '臺').includes(t)));
}
export function distM(a, b) {
  const k = Math.PI / 180, x = (b.lng - a.lng) * k * Math.cos((a.lat + b.lat) / 2 * k), y = (b.lat - a.lat) * k;
  return Math.hypot(x, y) * 6371000;
}
/** 半徑 r 公尺內，依距離排序 */
export function nearby(items, at, r = 2000, max = 12, skipId = null) {
  return items.filter(h => h.id !== skipId && Math.abs(h.lat - at.lat) < r / 100000 && Math.abs(h.lng - at.lng) < r / 90000)
    .map(h => ({ h, d: distM(at, h) })).filter(x => x.d <= r).sort((a, b) => a.d - b.d).slice(0, max);
}
export const fmtDist = d => d < 1000 ? `${Math.round(d / 10) * 10} 公尺` : `${(d / 1000).toFixed(1)} 公里`;
export function countByCat(items) { const c = {}; for (const h of items) c[h.cat] = (c[h.cat] || 0) + 1; return c; }
