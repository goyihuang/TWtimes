// 景點效能預算量測：逐景點（有年代資料檔的逐年代）開 ?qa=1，讀畫面左下角同一套量測（src/shared/frame-probe.js），
// 和 public/data/scene-qa.json 的 budget 比。面數或繪圖次數超過預算就列為不通過（結束碼 1）。
// 用法：npm run build && npx vite preview --port 4173 & node tools/qa/scene-budget.mjs [網址，預設 http://localhost:4173/] [--gpu] [--only 景點id]
//   無頭瀏覽器是軟體繪圖，每張毫秒不準：預設只列出不判定；在有顯示卡的電腦加 --gpu 才把毫秒也算進預算。
//   全臺立體（tw）、全臺街景（osm）要連外部圖磚／Overpass，不在這裡量（各自有 e2e）。
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { budgetFor, budgetCheck } from '../../src/shared/scene-qa.js';
const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2), GPU = args.includes('--gpu'), only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const BASE = args.find(a => /^https?:/.test(a)) || 'http://localhost:4173/';
const read = p => JSON.parse(readFileSync(new URL('../../public/' + p, import.meta.url), 'utf8'));
const cfg = read('data/scene-qa.json'), reg = read('data/scene-registry.json');

// 量哪些：已上線、入口是 ./?place=…、不是 tw／osm；有年代資料檔的逐年代（&year=）
const targets = [];
for (const s of reg.scenes) {
  if (s.status !== 'live' || !/^\.\/\?place=/.test(s.entry || '') || /place=(tw|osm)\b/.test(s.entry)) continue;
  if (only && s.id !== only) continue;
  let eras = [null];
  if (s.eraFile) { try { eras = read(`data/eras/${s.eraFile}.json`).eras.filter(e => !e.goto).map(e => e.id); } catch { /* 沒有資料檔 */ } }
  for (const y of eras) targets.push({ id: s.id, name: s.name, url: s.entry.replace('./', '') + (y ? `&year=${encodeURIComponent(y)}` : '') + '&qa=1', year: y });
}

const browser = await chromium.launch({ args: GPU ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const rows = []; let bad = 0;
for (const t of targets) {
  try {
    await page.goto(new URL(t.url, BASE).href, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction(() => window.__sceneBudget?.()?.now?.n >= 4, null, { timeout: 150000, polling: 500 });
    await page.waitForTimeout(3500);   // 等非同步模型（GLB）、年代長出動畫跑完
    // 轉一下鏡頭，讓靜止時不重畫的引擎也多畫幾張
    const vp = page.viewportSize(); await page.mouse.move(vp.width / 2, vp.height / 2); await page.mouse.down(); await page.mouse.move(vp.width / 2 + 120, vp.height / 2, { steps: 12 }); await page.mouse.up();
    await page.waitForTimeout(800);
    const r = await page.evaluate(() => window.__sceneBudget());
    const budget = budgetFor(cfg.budget, t.id), m = { ...r.now }; if (!GPU) delete m.frameMs;
    const checks = budgetCheck(m, budget), over = checks.some(c => c.ok === false), fail = over && !budget.known;
    if (fail) bad++;
    rows.push({ ...t, ...r.now });
    console.log(`${fail ? '✗' : over || checks.some(c => c.ok === 'warn') ? '△' : '✓'} ${t.name}${t.year ? ' ' + t.year : ''}：${r.now.tris.toLocaleString('en')} 面、${r.now.calls} 次繪圖、${r.now.frameMs?.toFixed(1) ?? '?'} ms${GPU ? '' : '（軟體繪圖）'}`
      + (over ? '　超過預算：' + checks.filter(c => c.ok === false).map(c => c.label + ' ' + c.detail).join('；') + (budget.known ? `（已知待修：${budget.known}）` : '') : ''));
  } catch (e) { bad++; console.log(`✗ ${t.name}${t.year ? ' ' + t.year : ''}：量測失敗 ${e.message.split('\n')[0]}`); }
}
await browser.close();
const max = k => rows.reduce((a, r) => r[k] > (a?.[k] ?? -1) ? r : a, null);
if (rows.length) console.log(`\n最重：面數 ${max('tris').name} ${max('tris').year ?? ''}（${max('tris').tris.toLocaleString('en')}）、繪圖次數 ${max('calls').name} ${max('calls').year ?? ''}（${max('calls').calls}）`);
console.log(`效能預算：${targets.length} 個畫面，${bad ? bad + ' 個不通過' : '全部在預算內'}`);
process.exitCode = bad ? 1 : 0;
