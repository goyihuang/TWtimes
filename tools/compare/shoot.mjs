// 今昔對照影像：依 public/data/compare.json，從 3D 場景逐年代、逐鏡位拍下同一個畫面。
// 用法：npm run build && npx vite preview --port 4173 &
//       node tools/compare/shoot.mjs [場景 id …] [--force]
// 輸出：public/compare/<場景 id>/<年代 id>-<鏡位 id>.jpg（已存在的會略過，--force 重拍）
import { createRequire } from 'node:module';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.env.BASE || 'http://localhost:4173/';
const W = 1280, H = 720;
const args = process.argv.slice(2), force = args.includes('--force'), only = args.filter(a => !a.startsWith('--'));
const { scenes } = JSON.parse(readFileSync('public/data/compare.json', 'utf8'));
const { threeURL, imagePath } = await import('../../src/compare/links.js');

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = []; page.on('pageerror', e => errors.push(e.message));
// 只拍 3D 畫面：舞台撐滿視窗，隱藏所有疊在畫面上的按鈕與字
const CLEAN = `#stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:2147483000!important;margin:0!important;border-radius:0!important;aspect-ratio:auto!important;max-height:none!important}
body *{visibility:hidden!important}#stage,#stage>canvas{visibility:visible!important}`;

let n = 0;
for (const s of scenes) {
  if (only.length && !only.includes(s.id)) continue;
  mkdirSync('public/compare/' + s.id, { recursive: true });
  for (const e of s.eras) for (const a of s.angles) {
    if (a.render === false) continue;
    const out = 'public/' + imagePath(s, e, a);
    if (!force && existsSync(out)) continue;
    const url = new URL(threeURL(s, e, a), BASE).href;
    const t0 = Date.now();
    try {
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForFunction(() => document.getElementById('loading')?.hidden && document.querySelector('#stage canvas'), null, { timeout: 180000 });
    await page.addStyleTag({ content: CLEAN });
    await page.evaluate(() => dispatchEvent(new Event('resize')));
    await page.waitForTimeout(s.settle || 3500);   // 年代轉場、貼圖、雲
    // 舞台已撐滿視窗：直接拍整個視窗（等元素穩定在重場景會逾時）
    // 圓山這類後製很重的場景，軟體繪圖下整頁截圖會逾時：直接請引擎畫一張再讀畫布
    const data = await page.evaluate(() => { const a = window.__yuanshan; if (!a) return null; a.post.composer.render(); return a.renderer.domElement.toDataURL('image/jpeg', 0.8); });
    if (data) writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'));
    else await page.screenshot({ path: out, type: 'jpeg', quality: 80, timeout: 120000 });
    n++; console.log(`${out}  ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    } catch (err) { console.log(`失敗 ${out}：${err.message.split('\n')[0]}`); }
  }
}
await browser.close();
// 同一鏡位、不同年代拍出一模一樣的圖：通常是鏡位沒對到該年代的主體，或年代沒切成功（2026-11-30 檢驗發現臺中鳥瞰 1930=1960、臺北鳥瞰三代相同）
const { createHash } = await import('node:crypto');
for (const s of scenes) {
  if (only.length && !only.includes(s.id)) continue;
  for (const a of s.angles) {
    if (a.render === false) continue;
    const seen = new Map();
    for (const e of s.eras) {
      const f = 'public/' + imagePath(s, e, a); if (!existsSync(f)) continue;
      const h = createHash('md5').update(readFileSync(f)).digest('hex');
      if (seen.has(h)) console.log(`⚠ 年代畫面相同：${f} = ${seen.get(h)}（檢查鏡位是否對準該年代主體）`); else seen.set(h, f);
    }
  }
}
console.log(`拍了 ${n} 張`); if (errors.length) console.log('頁面錯誤：', [...new Set(errors)].slice(0, 8));
