// 自動品質關卡：每個 3D 今昔景點、每個年代開一次，檢查
//   ① 畫面不是空白或全黑（亮度標準差太小）　② 同一景點不同年代的畫面不完全相同（年代沒切成功、鏡位沒對準）
//   ③ 沒有頁面錯誤（JavaScript 例外、console.error）　④ 在時限內載完
// 景點與年代取自 public/data/compare.json（與今昔對照頁同一份），鏡位用每個景點的第一個鏡位。
// 用法：npm run build && npx vite preview --port 4173 &
//       node tools/qa/scene-check.mjs [--quick] [景點 id …]
//   --quick：每個景點只看第一個與最後一個年代（GitHub Actions 每個 PR 跑這個）
// 輸出：qa-report/report.md、qa-report/<景點>-<年代>.jpg；有問題時 exit 1。
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const { chromium } = createRequire(import.meta.url)('playwright');
const { threeURL } = await import('../../src/compare/links.js');

const BASE = process.env.BASE || 'http://localhost:4173/';
const OUT = process.env.OUT || 'qa-report'; mkdirSync(OUT, { recursive: true });
const args = process.argv.slice(2), quick = args.includes('--quick'), only = args.filter(a => !a.startsWith('--'));
const { scenes } = JSON.parse(readFileSync('public/data/compare.json', 'utf8'));
// 已知、不影響畫面的訊息（外部圖磚偶發失敗等）
// 軟體繪圖下太重的場景用低畫質檢查（圓山後製很重）
const LOW = { yuanshan: '&q=low' };
// 算一張圖的時限：GitHub Actions 的雙核機器上圓山要 2–3 分鐘，預設 5 分鐘（QA_RENDER_MS 可改）
const RENDER_MS = +process.env.QA_RENDER_MS || 300000;
const withTimeout = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(what + ' 逾時')), ms))]);
const IGNORE = [/Failed to load resource/, /net::ERR_/, /favicon/, /Multiple instances of Three\.js/, /webgl.*context lost/i];

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let errs = [], page;
// 出錯後換一個新分頁，不讓卡住的場景拖垮後面的檢查
async function freshPage() {
  await page?.close().catch(() => { });
  page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !IGNORE.some(r => r.test(m.text()))) errs.push(m.text()); });
}
await freshPage();
const CLEAN = `#stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:2147483000!important;margin:0!important;border-radius:0!important;max-height:none!important}
body *{visibility:hidden!important}#stage,#stage>canvas{visibility:visible!important}`;

const rows = [], problems = [];
for (const s of scenes) {
  if (only.length && !only.includes(s.id)) continue;
  const angle = s.angles.find(a => a.render !== false); if (!angle) continue;
  const eras = quick && s.eras.length > 2 ? [s.eras[0], s.eras.at(-1)] : s.eras;
  const seen = new Map();
  for (const e of eras) {
    const url = new URL(threeURL(s, e, angle) + (LOW[s.place] || ''), BASE).href, t0 = Date.now(), name = `${s.id}-${e.id}`;
    errs = []; const row = { name, url: threeURL(s, e, angle), issues: [] };
    try {
      await page.goto(url, { waitUntil: 'load', timeout: 60000 });
      await page.waitForFunction(() => document.getElementById('loading')?.hidden && document.querySelector('#stage canvas'), null, { timeout: 150000 });
      await page.addStyleTag({ content: CLEAN }); await page.evaluate(() => dispatchEvent(new Event('resize')));
      await page.waitForTimeout(s.settle || 3500);
      // 圓山這類後製很重的場景，軟體繪圖下整頁截圖會逾時：請引擎畫一張再讀畫布（同 tools/compare/shoot.mjs）
      const data = await withTimeout(page.evaluate(() => { const a = window.__yuanshan; if (!a) return null; a.post.composer.render(); return a.renderer.domElement.toDataURL('image/jpeg', 0.7); }), RENDER_MS, '算圖');
      const jpg = data ? Buffer.from(data.split(',')[1], 'base64') : await page.screenshot({ type: 'jpeg', quality: 70, timeout: 120000 });
      writeFileSync(`${OUT}/${name}.jpg`, jpg);
      // 亮度統計：在瀏覽器裡把截圖縮小再算
      const st = await page.evaluate(async b64 => {
        const img = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + b64)).blob());
        const c = new OffscreenCanvas(96, 54), g = c.getContext('2d'); g.drawImage(img, 0, 0, 96, 54);
        const d = g.getImageData(0, 0, 96, 54).data; let s = 0, s2 = 0, n = d.length / 4;
        for (let i = 0; i < d.length; i += 4) { const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; s += y; s2 += y * y; }
        const m = s / n; return { mean: m, sd: Math.sqrt(Math.max(0, s2 / n - m * m)) };
      }, jpg.toString('base64'));
      row.sec = (Date.now() - t0) / 1000; Object.assign(row, st);
      if (st.sd < 6) row.issues.push(`畫面幾乎單色（標準差 ${st.sd.toFixed(1)}）`);
      if (st.mean < 18) row.issues.push(`畫面太暗（平均亮度 ${st.mean.toFixed(0)}）`);
      // 縮圖雜湊：比「完全相同的檔案」寬鬆一點，抓到年代沒切換的畫面
      const h = createHash('md5').update(jpg).digest('hex');
      if (seen.has(h)) row.issues.push(`與 ${seen.get(h)} 畫面完全相同`); else seen.set(h, name);
    } catch (err) { row.issues.push('載入失敗：' + err.message.split('\n')[0]); await freshPage(); }
    const pe = [...new Set(errs)]; if (pe.length) row.issues.push('頁面錯誤：' + pe.slice(0, 3).join('｜').slice(0, 300));
    rows.push(row); if (row.issues.length) problems.push(row);
    console.log(`${row.issues.length ? '✗' : '✓'} ${name}  ${row.sec?.toFixed(1) ?? '-'}s  ${row.issues.join('；')}`);
  }
}
await browser.close();
const md = [`# 3D 景點品質關卡（${new Date().toISOString().slice(0, 16)}Z${quick ? '，快速模式' : ''}）`, '',
  `檢查 ${rows.length} 個畫面，${problems.length ? `**${problems.length} 個有問題**` : '全部通過'}。`, '',
  '| 景點・年代 | 秒數 | 亮度 | 結果 |', '|---|---|---|---|',
  ...rows.map(r => `| [${r.name}](${r.url}) | ${r.sec?.toFixed(1) ?? '-'} | ${r.mean?.toFixed(0) ?? '-'}±${r.sd?.toFixed(0) ?? '-'} | ${r.issues.length ? '✗ ' + r.issues.join('；') : '✓'} |`)].join('\n');
writeFileSync(`${OUT}/report.md`, md + '\n');
console.log(`\n${problems.length ? `✗ ${problems.length} 個畫面有問題` : '✓ 全部通過'}，報告：${OUT}/report.md`);
process.exit(problems.length ? 1 : 0);
