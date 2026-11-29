// 全臺文化資產圖層（src/shared/heritage.js、public/data/heritage）、故事導覽（public/data/tours）、
// 鏡頭預設（public/data/views.json）、鏡頭弧線飛行（src/world/fly.js 的純函式）
import fs from 'fs';
import { HERITAGE_CATS, earliestYear, cnNum, compactCase, toObj, filterHeritage, nearby, distM, caseUrl, catById } from '../src/shared/heritage.js';
import { HISTORY_LAYERS } from '../src/atlas/layers.js';
const read = f => JSON.parse(fs.readFileSync(new URL(`../public/data/${f}`, import.meta.url)));
const has = f => fs.existsSync(new URL(`../public/data/${f}`, import.meta.url));
const assert = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1 } else console.log('ok', m) };
const inTw = ([lat, lng]) => lat > 21.7 && lat < 26.5 && lng > 118 && lng < 122.2;

// ── 年份擷取 ──
assert(cnNum('二十三') === 23 && cnNum('十') === 10 && cnNum('元') === 1 && cnNum('九十九') === 99, '中文數字');
assert(earliestYear('清光緒十三年（1887）建，昭和三年重修') === 1887, '光緒十三年 → 1887');
assert(earliestYear('乾隆二十五年創建，道光年間重修') === 1760, '乾隆二十五年 → 1760');
assert(earliestYear('明治三十四年（1901）落成') === 1901, '明治三十四年 → 1901');
assert(earliestYear('昭和元年興建') === 1926, '昭和元年 → 1926');
assert(earliestYear('民國六十五年改建') === 1976, '民國六十五年 → 1976');
assert(earliestYear('建於1930年，1999年921地震受損') === 1930, '西元年取最早');
assert(earliestYear('面積 2500 平方公尺') === null, '非年份的四位數不算');
assert(earliestYear('') === null && earliestYear(null) === null, '沒有文字');

// ── 精簡列 ──
const cat = catById.monument;
const row = compactCase({ caseId: 'X1', caseName: ' 測試古蹟 ', assetsClassifyCode: '1.1.1', addresses: [{ cityName: '台南市', distName: '中西區' }], latitude: '22.99', longitude: '120.2', assetsTypes: [{ name: '寺廟' }], pastHistory: '乾隆元年建' }, cat);
const o = toObj(row);
assert(o.name === '測試古蹟' && o.level === 1 && o.city === '臺南市' && o.year === 1736 && o.types === '寺廟', '古蹟精簡欄位（級別、台→臺、年份、種類）');
assert(compactCase({ caseId: 'X2', latitude: 0, longitude: 0 }, cat) === null, '沒有座標的不收');
assert(toObj(compactCase({ caseId: 'X3', caseName: 'a', latitude: 23, longitude: 121, pastHistory: '1900年' }, catById.archaeology)).year === null, '考古遺址不擷取年份（多為史前）');
assert(caseUrl({ cat: 'archaeology', id: '2009' }).endsWith('/archaeologicalSite/2009'), '國家文化資產網個案頁');

// ── 篩選與附近 ──
const items = [
  { id: 'a', name: '甲廟', cat: 'monument', level: 1, lat: 23, lng: 120.2, city: '臺南市', dist: '', year: 1700, types: '' },
  { id: 'b', name: '乙站', cat: 'historic', level: 0, lat: 23.005, lng: 120.2, city: '臺南市', dist: '', year: 1936, types: '' },
  { id: 'c', name: '丙遺址', cat: 'archaeology', level: 2, lat: 23.5, lng: 120.5, city: '嘉義縣', dist: '', year: null, types: '' },
];
assert(filterHeritage(items, { year: 1800 }).map(h => h.id).join() === 'a,c', '年份篩選：留下 1800 年已存在與年份不明');
assert(filterHeritage(items, { cats: new Set(['historic']) }).length === 1, '類別篩選');
assert(filterHeritage(items, { level: 'national' }).map(h => h.id).join() === 'a', '級別：國定');
assert(filterHeritage(items, { text: '台南' }).length === 2, '文字篩選（台／臺不分）');
const nb = nearby(items, { lat: 23, lng: 120.2 }, 1000);
assert(nb.length === 2 && nb[0].h.id === 'a' && Math.abs(nb[1].d - 556) < 15, `附近依距離排序（${nb.map(x => Math.round(x.d)).join(',')} m）`);
assert(Math.abs(distM({ lat: 25, lng: 121 }, { lat: 25, lng: 121.01 }) - 1008) < 10, '距離換算');

// ── 資料檔（每週由 GitHub Actions 更新） ──
if (has('heritage/tw-heritage.json')) {
  const doc = read('heritage/tw-heritage.json'), list = doc.items.map(toObj);
  assert(doc.license && doc.source && doc.fetched, '資料檔標示來源、授權、下載日期');
  assert(list.length > 2000, `文化資產 ${list.length} 處`);
  assert(new Set(list.map(h => h.id)).size === list.length, 'id 不重複');
  assert(list.every(h => inTw([h.lat, h.lng]) && catById[h.cat] && h.name), '座標在臺澎金馬、類別有效、有名稱');
  assert(HERITAGE_CATS.every(c => list.some(h => h.cat === c.id)), '七類都有資料');
  assert(!JSON.stringify(doc).includes('representImage') && !/\.jpg/.test(JSON.stringify(doc)), '不含照片（不在開放授權內）');
} else console.log('skip 尚未下載 public/data/heritage/tw-heritage.json');

// ── 圖層清單 ──
const ov = read('overlays.json').overlays;
assert(ov.every(o => o.id && o.kind && o.src && o.license && o.source), 'overlays.json 每層有來源與授權');

// ── 鏡頭預設 ──
const views = read('views.json').views;
assert(new Set(views.map(v => v.id)).size === views.length && views.every(v => inTw(v.ll) && v.d > 10 && v.pt > 0 && v.pt < 90 && v.label), `鏡頭預設 ${views.length} 個，座標與參數有效`);

// ── 故事導覽 ──
const idx = read('tours/index.json');
const reg = read('scene-registry.json');
for (const id of idx.tours) {
  const t = read(`tours/${id}.json`);
  assert(t.id === id && t.title && t.stops.length >= 2, `導覽 ${id}：${t.stops.length} 站`);
  t.stops.forEach((s, i) => {
    assert(s.title && s.year && s.text && s.view && inTw(s.view.ll), `${id} 第 ${i} 站「${s.title}」有標題、年份、文字、鏡位`);
    if (s.hist) assert(HISTORY_LAYERS.some(l => l.id === s.hist), `${id} 第 ${i} 站古地圖 ${s.hist} 存在`);
    if (s.link) {
      const u = new URL(s.link.href, 'https://x/'), place = u.searchParams.get('place'), ep = u.searchParams.get('epochs');
      const ok = ep ? has(`epochs/${ep}.json`) : reg.scenes.some(r => r.entry && new URL(r.entry, 'https://x/').searchParams.get('place') === place);
      assert(ok, `${id} 第 ${i} 站連結 ${s.link.href} 指向已上線場景`);
    }
  });
}

// ── 鏡頭弧線（fly.js 純函式；不載入 GSAP 以外的瀏覽器 API）──
globalThis.matchMedia ??= () => ({ matches: false });
const { arcView, flySeconds } = await import('../src/world/fly.js');
const A = { x: 0, z: 0, d: 950, pt: 48, hd: 0 }, B = { x: 200000, z: 0, d: 950, pt: 48, hd: 350 };
const mid = arcView(A, B, 0.5), end = arcView(A, B, 1);
assert(mid.d > 100000 && Math.abs(end.d - 950) < 1 && end.x === 200000, `遠距離先拉高（弧頂 ${Math.round(mid.d)} m）再落下`);
assert(Math.abs(arcView(A, B, 1).hd - (-10)) < 1e-6, '方位走最短路徑（0 → 350 為 −10°）');
assert(arcView(A, { ...A, d: 400 }, 0.5).d < 950, '原地拉近不繞遠');
assert(flySeconds(A, B) <= 4.5 && flySeconds(A, A) >= 0.8, '飛行秒數 0.8–4.5');
