// 下載內政部全國宗教資訊系統的寺廟與慶（祭）典開放資料，整理成全臺寺廟圖層（public/data/temples/tw-temples.json）。
// 用法：npm run fetch-temples（雲端容器連不到來源時，由 .github/workflows/bake-temples.yml 在 GitHub Actions 跑）
// 也可以先用瀏覽器把兩個 XML 存下來，再 node scripts/fetch-temples.mjs temple.xml Festival.xml
// 只保留名稱、主祀神祇、教別、行政區、座標與慶典名稱日期；電話、負責人等個人資料不保留，地址也不保留。
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { parseRecords, compactTemple, compactFestival, matchTemple, groupOf, FIELDS } from '../src/shared/temples.js';

const SRC = {
  temple: 'https://religion.moi.gov.tw/Report/temple.xml',
  festival: 'https://religion.moi.gov.tw/Report/Festival.xml',
};
const out = process.env.TEMPLES_OUT ? new URL('file://' + process.env.TEMPLES_OUT) : new URL('../public/data/temples/tw-temples.json', import.meta.url);
const MIN = Number(process.env.TEMPLES_MIN || 1000);   // 少於這個數量視為下載不完整，不寫檔

async function get(url, local, tries = 4) {
  if (local) return readFile(local, 'utf8');
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(180000), headers: { 'user-agent': 'twtimes-temple-layer' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = new Uint8Array(await r.arrayBuffer());
      // 有的檔案宣告 big5／utf-16；依 BOM 與 XML 宣告判斷
      const head = new TextDecoder('latin1').decode(buf.slice(0, 200));
      const enc = buf[0] === 0xff && buf[1] === 0xfe ? 'utf-16le' : buf[0] === 0xfe && buf[1] === 0xff ? 'utf-16be' : (head.match(/encoding="([^"]+)"/i)?.[1] || 'utf-8').toLowerCase();
      return new TextDecoder(enc).decode(buf);
    } catch (e) { if (i >= tries) throw e; console.warn(`  ${url} 第 ${i} 次失敗（${e.message}），重試…`); await new Promise(r => setTimeout(r, 5000 * i)); }
  }
}

const [localT, localF] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const t0 = Date.now();
let xmlT;
try { xmlT = await get(SRC.temple, localT); }
catch (e) {
  // 內政部網站擋國外連線（GitHub Actions 連不到）；--soft 時沿用現有資料、不算失敗
  if (process.argv.includes('--soft')) { console.warn(`連不到 ${SRC.temple}（${e.message}），沿用現有資料。請在臺灣的電腦執行 npm run fetch-temples 更新。`); process.exit(0); }
  throw e;
}
const rawT = parseRecords(xmlT);
console.log(`寺廟：${rawT.length} 筆，欄位：${Object.keys(rawT[0] || {}).join('、')}`);
const temples = rawT.map(compactTemple).filter(Boolean);
// 同名同座標只留一筆；北到南排序讓 diff 穩定
const seen = new Set(), uniq = temples.filter(t => { const k = t.name + t.lng + t.lat; return !seen.has(k) && seen.add(k); });
uniq.sort((a, b) => b.lat - a.lat || a.lng - b.lng || a.name.localeCompare(b.name));
console.log(`有座標 ${uniq.length} 間（${((Date.now() - t0) / 1000).toFixed(1)} 秒）`);

let rawF = [];
try { rawF = parseRecords(await get(SRC.festival, localF)); } catch (e) { console.warn('慶典資料下載失敗，只產生寺廟：' + e.message); }
console.log(`慶典：${rawF.length} 筆，欄位：${Object.keys(rawF[0] || {}).join('、')}`);
const byName = new Map();
uniq.forEach((t, i) => { const a = byName.get(t.name) || []; a.push({ i, city: t.city }); byName.set(t.name, a); });
const fests = [], fseen = new Set();
let unmatched = 0;
for (const r of rawF) {
  const f = compactFestival(r); if (!f) continue;
  const ti = matchTemple(f, byName); if (ti < 0) { unmatched++; continue; }
  const k = [ti, f.md, f.name].join('|'); if (fseen.has(k)) continue; fseen.add(k);
  fests.push([f.md[0], f.md[1], f.solar ? 1 : 0, f.name, ti]);
}
fests.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[4] - b[4] || a[3].localeCompare(b[3]));
console.log(`慶典對到寺廟 ${fests.length} 筆，對不到 ${unmatched} 筆`);

// 神祇、教別建字典縮小檔案
const dict = () => { const list = [], ix = new Map(); return { list, id: s => { if (!ix.has(s)) { ix.set(s, list.length); list.push(s); } return ix.get(s); } }; };
const gods = dict(), rels = dict();
const items = uniq.map(t => [t.name, gods.id(t.god), groupOf(t.god), rels.id(t.religion), t.city, t.dist, t.lng, t.lat]);

const doc = {
  source: '內政部 全國宗教資訊系統 開放資料（寺廟、慶（祭）典）',
  sourceUrl: 'https://data.gov.tw/dataset/8203',
  festivalUrl: 'https://data.gov.tw/dataset/8209',
  license: '政府資料開放授權條款－第 1 版',
  licenseUrl: 'https://data.gov.tw/license',
  note: '只收有座標的寺廟名稱、主祀神祇、教別、行政區；電話、負責人等個人資料與地址未收錄。慶典日期為各宮廟自行登記（多為農曆），以宮廟名稱對應寺廟。',
  fetched: new Date().toISOString().slice(0, 10),
  counts: { temples: rawT.length, mapped: items.length, festivals: rawF.length, festMatched: fests.length },
  fields: FIELDS,
  festFields: ['月', '日', '國曆', '慶典名稱', '寺廟索引'],
  gods: gods.list, religions: rels.list,
  items, festivals: fests,
};
let prev = null; try { prev = JSON.parse(await readFile(out, 'utf8')); } catch { }
if (prev && JSON.stringify([prev.items, prev.festivals, prev.gods]) === JSON.stringify([doc.items, doc.festivals, doc.gods])) { console.log('資料沒有變動，不改檔'); process.exit(0); }
if (items.length < MIN) throw new Error(`只整理出 ${items.length} 間，資料可能不完整，不寫檔`);
await mkdir(new URL('.', out), { recursive: true });
await writeFile(out, JSON.stringify(doc).replace(/\],\[/g, '],\n['));
console.log(`寫入 ${items.length} 間、${fests.length} 筆慶典 → public/data/temples/tw-temples.json`);
