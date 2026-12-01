// 全臺地圖「資料上色」：把開放資料畫成貼在地形上的一層顏色，和古地圖共用同一個貼圖槽（同時只疊一層）。
// 借鏡 usaciv（karpathy.ai/usaciv，MIT）的 Lenses：同一張地圖換一種資料上色，每層寫清楚資料、年份與色階。程式為本專案自寫。
// 目前的資料：文化部文化資產局國家文化資產網開放資料（政府資料開放授權第 1 版），依沿革裡最早的年份分成三個時代。
// 每張圖磚即時在 canvas 上畫光暈（不另外下載圖磚），資料檔只載一次。
import { toObj } from '../shared/heritage.js';

export const LENS_CREDIT = '文化資產 © 文化部文化資產局（政府資料開放授權）';

const ERA = {
  qing: { label: '清代以前（1895 年前）', color: [196, 120, 52], test: y => y != null && y < 1895 },
  japan: { label: '日治時期（1895–1945）', color: [200, 64, 44], test: y => y != null && y >= 1895 && y <= 1945 },
  postwar: { label: '戰後（1946 年以後）', color: [52, 132, 118], test: y => y != null && y > 1945 },
};

/** 圖磚 z/x/y 的經緯度範圍（Web Mercator） */
export function tileBounds(z, x, y) {
  const n = 2 ** z, lng = v => v / n * 360 - 180, lat = v => Math.atan(Math.sinh(Math.PI * (1 - 2 * v / n))) * 180 / Math.PI;
  return { w: lng(x), e: lng(x + 1), n: lat(y), s: lat(y + 1) };
}
/** 經緯度 → 圖磚內像素 */
export function toPx(lng, lat, z, x, y, size) {
  const n = 2 ** z, sin = Math.sin(lat * Math.PI / 180);
  const X = (lng + 180) / 360 * n, Y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * n;
  return [(X - x) * size, (Y - y) * size];
}
/** 光暈半徑（像素）：約 600 公尺，但全島尺度至少 5 像素、街區尺度最多 70 像素（以 512 計） */
export function blobRadius(z, size, lat = 23.7) {
  const mPerPx = 40075016 * Math.cos(lat * Math.PI / 180) / (2 ** z * size);
  return Math.max(5 * size / 256, Math.min(70 * size / 512, 600 / mPerPx));
}

let itemsP = null;
const loadItems = base => itemsP ||= fetch(new URL('data/heritage/tw-heritage.json', base)).then(r => r.json()).then(d => d.items.map(toObj).filter(h => Number.isFinite(h.lat))).catch(() => []);

function drawEras(eras, base) {
  return async (g, z, x, y, size) => {
    const items = await loadItems(base); if (!items.length) return false;
    const b = tileBounds(z, x, y), r = blobRadius(z, size, (b.n + b.s) / 2);
    const padLng = (b.e - b.w) * r / size, padLat = (b.n - b.s) * r / size;
    const pts = items.filter(h => h.lng > b.w - padLng && h.lng < b.e + padLng && h.lat > b.s - padLat && h.lat < b.n + padLat);
    let any = false;
    // 一般疊色（不用 lighter）：密集處會越來越飽和，但不會疊成白色、保留時代的色相
    for (const id of eras) {
      const E = ERA[id], [R, G, B] = E.color;
      for (const h of pts) {
        if (!E.test(h.year)) continue;
        const [px, py] = toPx(h.lng, h.lat, z, x, y, size), w = r * (h.level === 1 ? 1.5 : 1);
        const grad = g.createRadialGradient(px, py, 0, px, py, w);
        grad.addColorStop(0, `rgba(${R},${G},${B},.42)`); grad.addColorStop(0.5, `rgba(${R},${G},${B},.18)`); grad.addColorStop(1, `rgba(${R},${G},${B},0)`);
        g.fillStyle = grad; g.fillRect(px - w, py - w, w * 2, w * 2); any = true;
      }
    }
    return any;
  };
}

/** 給 history.js 的資料上色圖層（和中研院古地圖同一套介面；kind: 'lens'） */
export function dataLenses(base = document.baseURI) {
  const legend = ids => ids.map(id => ({ label: ERA[id].label, color: `rgb(${ERA[id].color.join(',')})` }));
  const mk = (id, label, eras, story) => ({ id, kind: 'lens', label, year: '資料', note: '每個光點是一處文化資產，國定古蹟畫得較大；年代取自沿革裡最早的年份，約略。', legend: legend(eras), credit: LENS_CREDIT, story, draw: drawEras(eras, base) });
  return [
    mk('lens-heritage-eras', '文化資產：三個時代一起看', ['qing', 'japan', 'postwar'], '文化資產依年代上色：棕色清代以前、紅色日治、青綠戰後。清代光點集中在府城、鹿港、淡水、金門這些老港口，日治光點則以臺北城內與大稻埕最密。'),
    mk('lens-heritage-qing', '文化資產：清代以前', ['qing'], '清代以前留下的文化資產：最多在臺南府城，其次是金門、鹿港、淡水、彰化、新竹與澎湖，也就是當年的港口與城市。'),
    mk('lens-heritage-japan', '文化資產：日治時期', ['japan'], '日治時期留下的文化資產：臺北城內與大稻埕最密集，宜蘭、嘉義、屏東、新竹、臺南等市街也很多，是全臺數量最多的一個時代。'),
    mk('lens-heritage-postwar', '文化資產：戰後', ['postwar'], '戰後的文化資產：金門的戰地設施最集中，其次是臺北與南投市（中興新村一帶）。'),
  ];
}
