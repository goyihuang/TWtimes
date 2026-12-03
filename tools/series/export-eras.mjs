// 車站系列：把 3D 場景自己的年代資料匯出成故事頁讀的 JSON（一份資料、不手抄）。
// 用法：node tools/series/export-eras.mjs
// 目前只有臺南驛（src/tainan/eras.js）不是資料檔架構；app.js 場景已經是 public/data/eras/*.json，故事頁直接讀。
import { writeFileSync, mkdirSync } from 'node:fs';
import { ERAS } from '../../src/tainan/eras.js';

const SHORT = { 1920: '木造站房與後藤銅像', 1936: '新站房落成・全島一の臺南驛', 1970: '漆白站房與站前圓環', 2019: '地面車站的最後時光', 2026: '列車走入地下' };
const eras = ERAS.map(e => ({ id: e.id, year: e.year, name: e.name, short: SHORT[e.id] || e.en, story: e.story, evidence: e.evidence || [] }));
mkdirSync('public/data/series', { recursive: true });
writeFileSync('public/data/series/tainan-station.eras.json', JSON.stringify({ note: '由 tools/series/export-eras.mjs 從 src/tainan/eras.js 產生，請改來源再重跑。', eras }, null, 1) + '\n');
console.log('tainan-station', eras.length, '個年代');
