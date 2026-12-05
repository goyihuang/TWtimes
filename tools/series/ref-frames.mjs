// 車站系列：拍攝用參考幀（可靈首尾幀、剪輯對位用）。同一鏡位逐年代各拍一張，乾淨畫面不含按鈕與字。
// 用法：npm run build && npx vite preview --port 4173 &
//       node tools/series/ref-frames.mjs <故事 id> [--tall] [--shot=front,plaza]
// 鏡位清單在 tools/series/reels.json 的 refShots（鏡位 id 對應場景 SHOTS；skip 列出不拍的年代）。
// 輸出：public/series/<故事 id>/ref/<年代>-<鏡位>-wide.jpg（16:9 主版本，1920×1080）；--tall 另出 9:16（1080×1920，不加 -wide）
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.env.BASE || 'http://localhost:4173/';
const [id] = process.argv.slice(2).filter(a => !a.startsWith('--')), tall = process.argv.includes('--tall');
const onlyShots = process.argv.find(a => a.startsWith('--shot='))?.slice(7).split(',');
const R = JSON.parse(readFileSync('tools/series/reels.json', 'utf8')).reels[id];
if (!R?.refShots) throw new Error(`reels.json 的 ${id} 沒有 refShots`);
const [W, H] = tall ? [1080, 1920] : [1920, 1080];
const url0 = new URL(R.url, BASE);
const CLEAN = `#stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:2147483000!important;margin:0!important;border-radius:0!important;aspect-ratio:auto!important;max-height:none!important}
body *{visibility:hidden!important}#stage,#stage>canvas{visibility:visible!important}`;

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const dir = `public/series/${id}/ref`; mkdirSync(dir, { recursive: true });
for (const e of R.eras) for (const s of R.refShots) {
  if (s.skip?.includes(e.year) || (onlyShots && !onlyShots.includes(s.id))) continue;
  const u = new URL(url0); u.searchParams.set('era', e.year); u.searchParams.set('shot', s.id);
  const out = `${dir}/${e.year}-${s.id}${tall ? '' : '-wide'}.jpg`, t0 = Date.now();
  await page.goto(u.href, { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('loading')?.hidden && document.querySelector('#stage canvas'), null, { timeout: 180000 });
  await page.addStyleTag({ content: CLEAN });
  await page.evaluate(() => dispatchEvent(new Event('resize')));
  await page.waitForTimeout(4000);
  await page.screenshot({ path: out, type: 'jpeg', quality: 85, timeout: 120000 });
  console.log(`${out}  ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
await browser.close();
