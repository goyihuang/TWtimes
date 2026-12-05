// 車站系列：把 3D 場景自己的年代資料匯出成故事頁讀的 JSON（一份資料、不手抄）。
// 用法：node tools/series/export-eras.mjs
// 共用車站引擎的場景（臺南、彰化）年代寫在 src/<場景>/eras.js，不是資料檔架構；app.js 場景已經是 public/data/eras/*.json，故事頁直接讀。
import { writeFileSync, mkdirSync } from 'node:fs';
import { ERAS as TAINAN } from '../../src/tainan/eras.js';
import { ERAS as CHANGHUA } from '../../src/changhua/eras.js';

const SCENES = {
  'tainan-station': { src: 'src/tainan/eras.js', eras: TAINAN,
    short: { 1920: '木造站房與後藤銅像', 1936: '新站房落成・全島一の臺南驛', 1970: '漆白站房與站前圓環', 2019: '地面車站的最後時光', 2026: '列車走入地下' } },
  'changhua-station': { src: 'src/changhua/eras.js', eras: CHANGHUA,
    short: { 1905: '縱貫線通車・木造小站', 1935: '唐破風站房與扇形車庫', 1959: '塔樓站房「站車化彰」', 2019: '米褐面磚・全臺僅存的扇形車庫', 2026: '菱格玻璃新立面・車庫國定古蹟' } },
};
mkdirSync('public/data/series', { recursive: true });
for (const [id, S] of Object.entries(SCENES)) {
  const eras = S.eras.map(e => ({ id: e.id, year: e.year, name: e.name, short: S.short[e.id] || e.en, story: e.story, evidence: e.evidence || [] }));
  writeFileSync(`public/data/series/${id}.eras.json`, JSON.stringify({ note: `由 tools/series/export-eras.mjs 從 ${S.src} 產生，請改來源再重跑。`, eras }, null, 1) + '\n');
  console.log(id, eras.length, '個年代');
}
