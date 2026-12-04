// 建物檢視器每棟每個年代版本的「零件浮空／陷入」檢查（要開瀏覽器量模型）。
// 用法：先 npm run dev（或 vite preview），再 node tools/qa/buildings-parts.mjs [網址，預設 http://localhost:5173/]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] || 'http://localhost:5173/';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.goto(new URL('buildings.html?qa=parts', base).href);
await page.waitForFunction(() => window.__partsQa, null, { timeout: 600000, polling: 1000 });
const list = await page.evaluate(() => window.__partsQa);
let bad = 0;
for (const r of list) {
  if (r.error) { console.log(`✗ ${r.id} ${r.v}：量測失敗 ${r.error}`); bad++; continue; }
  if (r.floats.length) { bad++; console.log(`△ ${r.id} ${r.v}（${r.asset}，${r.parts} 個零件）：${r.floats.join('；')}`); }
}
console.log(`建物零件檢查：${list.length} 個年代版本，${bad ? bad + ' 個有問題' : '都沒問題'}`);
await browser.close();
