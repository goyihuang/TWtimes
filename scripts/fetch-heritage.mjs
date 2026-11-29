// 下載文化部文化資產局開放資料，整理成全臺文化資產圖層（public/data/heritage/tw-heritage.json）。
// 用法：npm run fetch-heritage
// 每週由 .github/workflows/bake-heritage.yml 自動更新；資料有變才提交。
// 只保留事實欄位（名稱、類別、級別、座標、縣市、種類、自沿革擷取的最早年份），
// 照片與簡介／沿革全文不在開放授權內，不保留。
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { HERITAGE_CATS, compactCase, FIELDS } from '../src/shared/heritage.js';

const BASE = 'https://data.boch.gov.tw/opendata/v2/assetsCase/';
const out = new URL('../public/data/heritage/tw-heritage.json', import.meta.url);

async function get(code, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(BASE + code + '.json', { signal: AbortSignal.timeout(180000), headers: { 'user-agent': 'twtimes-heritage-layer' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const a = await r.json(); if (!Array.isArray(a)) throw new Error('格式不是陣列');
      return a;
    } catch (e) { if (i >= tries) throw e; console.warn(`  ${code} 第 ${i} 次失敗（${e.message}），重試…`); await new Promise(r => setTimeout(r, 5000 * i)); }
  }
}

const items = [], counts = {};
for (const cat of HERITAGE_CATS) {
  const t0 = Date.now(), raw = await get(cat.code);
  const rows = raw.map(r => compactCase(r, cat)).filter(Boolean);
  counts[cat.id] = { total: raw.length, mapped: rows.length, withYear: rows.filter(r => r[8] != null).length };
  items.push(...rows);
  console.log(`${cat.code} ${cat.label}：${raw.length} 筆，有座標 ${rows.length}，擷取到年份 ${counts[cat.id].withYear}（${((Date.now() - t0) / 1000).toFixed(1)} 秒）`);
}
// 同 id 只留一筆；依類別、北到南排序，讓 diff 穩定
const seen = new Set(), uniq = items.filter(r => !seen.has(r[0]) && seen.add(r[0]));
const order = Object.fromEntries(HERITAGE_CATS.map((c, i) => [c.id, i]));
uniq.sort((a, b) => order[a[2]] - order[b[2]] || b[4] - a[4] || a[0].localeCompare(b[0]));

const doc = {
  source: '文化部文化資產局 國家文化資產網 開放資料',
  sourceUrl: 'https://data.boch.gov.tw/',
  license: '政府資料開放授權條款－第 1 版',
  licenseUrl: 'https://data.gov.tw/license',
  note: '只收有座標的有形文化資產七類；照片與簡介不在開放授權內，未收錄。year 為自沿革文字擷取的最早年份（約略，僅供時間軸篩選）。',
  fetched: new Date().toISOString().slice(0, 10),
  counts,
  fields: FIELDS,
  items: uniq,
};
// 內容沒變就不改檔（只差下載日期不算）
let prev = null; try { prev = JSON.parse(await readFile(out, 'utf8')); } catch { }
if (prev && JSON.stringify(prev.items) === JSON.stringify(doc.items)) { console.log(`資料沒有變動（${uniq.length} 處），不改檔`); process.exit(0); }
await mkdir(new URL('.', out), { recursive: true });
await writeFile(out, JSON.stringify(doc).replace(/\],\[/g, '],\n['));
console.log(`寫入 ${uniq.length} 處 → public/data/heritage/tw-heritage.json`);
