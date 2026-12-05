// 島嶼全景「資料上色」：臺灣百年土地覆蓋 1904–2015（森林、草地、農地、建成區、水域、裸地）。
// 資料：Chen 等 2019（中研院環境變遷研究中心），Zenodo 10.5281/zenodo.1256484，CC BY 4.0（可商用，須註明出處）。
// scripts/fetch-landcover.mjs 把原始 NetCDF 轉成 public/data/landcover/lc-<年>.png（500 m 經緯度等距格，調色盤 PNG）＋ landcover.json。
// 這裡每張地形圖磚從整張年份圖裁一塊畫上去（不另外下載圖磚），和古地圖共用貼圖槽（history.js）。
import { tileBounds } from './data-lens.js';

export const LC_YEARS = [1904, 1924, 1956, 1982, 1994, 2000, 2005, 2010, 2015];
export const LC_CREDIT = '土地覆蓋 © Chen 等 2019（中研院環境變遷研究中心），CC BY 4.0';
export const lcId = y => `lens-lc-${y}`;
export const lcYearOf = id => { const m = /^lens-lc-(\d{4})$/.exec(id || ''); return m ? +m[1] : null; };

// 每個年份一句話：那一年的資料從哪來、當時的臺灣在發生什麼
export const LC_STORY = {
  1904: '1904 年（日治初期）：資料來自臺灣堡圖。西部平原已是成片稻田，城市只有臺北、臺南、鹿港等幾個小點，中央山脈幾乎全是森林。',
  1924: '1924 年：縱貫鐵路通車十多年，市街沿著鐵路車站長大；嘉南大圳、桃園大圳正在興建，農地持續往外擴。',
  1956: '1956 年（戰後）：臺北盆地仍以農田為主，城市集中在舊市街周邊；中部橫貫公路還沒開通。',
  1982: '1982 年：加工出口與十大建設時期，臺北、臺中、高雄外圍的建成區明顯擴張。',
  1994: '1994 年起改用 SPOT 衛星影像分類，判讀方法和前面的歷史地圖不同，請看大趨勢。',
  2000: '2000 年：建成區沿著西部走廊連成帶狀，高速公路交流道旁長出新市鎮。',
  2005: '2005 年：高鐵與科學園區用地陸續開發，沿海沙洲與河川裸地被填成工業區。',
  2010: '2010 年：六輕、彰濱等填海工業區成形，河口與海岸的裸地大幅減少。',
  2015: '2015 年：建成區已是 1904 年的好幾倍，森林大致守住，農地則被城市一塊塊吃掉。',
};

let metaP = null; const imgs = new Map();
export const loadLandcover = (base = document.baseURI) => metaP ||= fetch(new URL('data/landcover/landcover.json', base)).then(r => r.ok ? r.json() : null).catch(() => null);
function yearImage(base, y) {
  if (!imgs.has(y)) imgs.set(y, fetch(new URL(`data/landcover/lc-${y}.png`, base)).then(r => r.ok ? r.blob() : null).then(b => b && createImageBitmap(b)).catch(() => null));
  return imgs.get(y);
}

const mercY = lat => { const s = Math.sin(lat * Math.PI / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
const latOfMercY = v => Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * 180 / Math.PI;

/**
 * 一張圖磚要從年份圖裁哪些區塊：回傳 [{ sx, sy, sw, sh, dx, dy, dw, dh }]。
 * 年份圖是經緯度等距格，圖磚是 Web Mercator：橫向是線性，縱向分成 strips 段各自線性，誤差小於一格。
 */
export function lcPlan(meta, z, x, y, size, strips = 8) {
  const { w, e, s, n } = meta.bounds, [W, H] = meta.size, b = tileBounds(z, x, y);
  if (b.e <= w || b.w >= e || b.n <= s || b.s >= n) return [];
  const pxPerLng = size / (b.e - b.w), sxPerLng = W / (e - w);
  // 橫向：圖磚與資料範圍的交集
  const L = Math.max(b.w, w), R = Math.min(b.e, e);
  const dx = (L - b.w) * pxPerLng, dw = (R - L) * pxPerLng, sx = (L - w) * sxPerLng, sw = (R - L) * sxPerLng;
  const out = [], n2 = 2 ** z;
  for (let k = 0; k < strips; k++) {
    const dy0 = size * k / strips, dy1 = size * (k + 1) / strips;
    let top = latOfMercY((y + dy0 / size) / n2), bot = latOfMercY((y + dy1 / size) / n2);
    if (bot >= n || top <= s) continue;
    const t2 = Math.min(top, n), b2 = Math.max(bot, s);
    // 被資料範圍裁掉時，目的地的上下緣也要跟著移（在這一段內用線性內插）
    const f = v => dy0 + (top - v) / (top - bot) * (dy1 - dy0);
    out.push({ sx, sw, dx, dw, sy: (n - t2) / (n - s) * H, sh: (t2 - b2) / (n - s) * H, dy: f(t2), dh: f(b2) - f(t2) });
  }
  return out;
}

function drawYear(y, base) {
  return async (g, z, x, ty, size) => {
    const meta = await loadLandcover(base); if (!meta) return false;
    const plan = lcPlan(meta, z, x, ty, size, z <= 8 ? 16 : 8); if (!plan.length) return false;
    const img = await yearImage(base, y); if (!img) return false;
    g.imageSmoothingEnabled = false;   // 分類資料不內插，保留格子邊界
    for (const p of plan) g.drawImage(img, p.sx, p.sy, p.sw, p.sh, p.dx, p.dy, p.dw, p.dh);
    return true;
  };
}

export const LC_CLASSES = [
  { id: 'forest', label: '森林', color: 'rgb(52,112,64)' },
  { id: 'grass', label: '草地', color: 'rgb(156,186,96)' },
  { id: 'farm', label: '農地', color: 'rgb(226,196,92)' },
  { id: 'built', label: '建成區', color: 'rgb(204,58,48)' },
  { id: 'water', label: '河湖水域', color: 'rgb(58,128,204)' },
  { id: 'bare', label: '裸地', color: 'rgb(168,146,124)' },
];

/** 給 history.js 的資料上色圖層（kind: 'lens'，group: 'landcover'），一個年份一層 */
export function landcoverLenses(base = document.baseURI) {
  return LC_YEARS.map(y => ({
    id: lcId(y), kind: 'lens', group: 'landcover', year: y, label: `土地覆蓋 ${y}`,
    note: '500 公尺格網，本島資料。1982 年以前由歷史地圖判讀、1994 年起由衛星影像分類，方法不同，比較時看大趨勢。',
    legend: LC_CLASSES, credit: LC_CREDIT, story: LC_STORY[y], draw: drawYear(y, base),
  }));
}

/** 統計摘要：{ total, share: {id: 0–1}, built, builtX }（builtX＝建成區是第一個年份的幾倍） */
export function lcSummary(meta, y) {
  const st = meta?.statsKm2?.[y]; if (!st) return null;
  const total = Object.values(st).reduce((a, b) => a + b, 0) || 1;
  const first = meta.statsKm2[meta.years[0]]?.built || 0;
  return { total, share: Object.fromEntries(Object.entries(st).map(([k, v]) => [k, v / total])), built: st.built, builtX: first ? st.built / first : null };
}
