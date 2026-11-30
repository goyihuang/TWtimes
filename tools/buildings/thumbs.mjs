// 產生建物檢視器的等角縮圖與尺寸：public/thumbs/buildings/<id>.jpg、index.json
// 用法：先 npm run dev（或 vite preview），再 node tools/buildings/thumbs.mjs [網址，預設 http://localhost:5173/]
// 新增或修改 buildings.json、片場建物庫的模型後跑一次。
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] || 'http://localhost:5173/';
const out = new URL('../../public/thumbs/buildings/', import.meta.url);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[頁面]', m.text()); });
await page.goto(new URL('buildings.html?thumbs=1', base).href);
await page.waitForFunction(() => window.__thumbs, null, { timeout: 600000, polling: 1000 });
const list = await page.evaluate(() => window.__thumbs);
const index = {}, v = Date.now().toString(36);
for (const t of list) {
  if (t.error) { console.warn('失敗', t.id, t.error); continue; }
  writeFileSync(new URL(t.id + '.jpg', out), Buffer.from(t.url.split(',')[1], 'base64'));
  const r = n => Math.round(n * 10) / 10;
  index[t.id] = { size: t.stats.size.map(r), tris: t.stats.tris, minY: r(t.stats.minY), bytes: t.stats.bytes, v };
  console.log(t.id, index[t.id].size.join('×'), t.stats.tris);
}
writeFileSync(new URL('index.json', out), JSON.stringify(index, null, 1) + '\n');
await browser.close();
