// 故事導覽＋全臺文化資產圖層 e2e（改自 atlas3d-e2e）：圓山式氛圍、景點標記、搜尋、古地圖貼地形。改自 world-e2e：在無頭 Chromium 開 ?place=tw，向量圖磚用 world-fixtures.mjs 模擬（雲端連不到 OpenFreeMap），
// 地形圖磚走真的 AWS（連不到時用平地）。輸出截圖到 OUT 資料夾。
// 用法：npm run build && npx vite preview --port 4173 & node tests/world-e2e.mjs [輸出資料夾]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { tileServer } from './world-fixtures.mjs';

const OUT = process.argv[2] || 'tests/out-heritage'; mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE || 'http://localhost:4173/';
const vec = tileServer(['public/data/tainan-station.osm.json']);
const CACHE = '/tmp/twtimes-dem'; mkdirSync(CACHE, { recursive: true });

// 平地 PNG（海拔 10 m），地形下載失敗時用
function flatPng() {
  const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = ~0; for (const v of b) x = t[(x ^ v) & 255] ^ (x >>> 8); return (~x) >>> 0; };
  const chunk = (type, data) => { const b = Buffer.alloc(8 + data.length + 4); b.writeUInt32BE(data.length); b.write(type, 4); data.copy(b, 8); b.writeUInt32BE(crc(Buffer.concat([Buffer.from(type), data])), 8 + data.length); return b; };
  const raw = Buffer.alloc(256 * (1 + 256 * 3)); for (let y = 0; y < 256; y++) { raw[y * 769] = 0; for (let x = 0; x < 256; x++) raw.set([128, 10, 0], y * 769 + 1 + x * 3); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(256); ihdr.writeUInt32BE(256, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const FLAT = flatPng();
async function dem(url) {
  const f = CACHE + '/' + url.split('/terrarium/')[1].replaceAll('/', '_');
  if (existsSync(f)) return readFileSync(f);
  try { const r = await fetch(url); if (!r.ok) throw new Error(r.status); const b = Buffer.from(await r.arrayBuffer()); writeFileSync(f, b); return b; } catch { return FLAT; }
}

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
let vecHits = 0, demHits = 0;
await ctx.route('https://tiles.openfreemap.org/**', async route => {
  const u = new URL(route.request().url());
  if (u.pathname === '/planet') return route.fulfill({ json: { tiles: ['https://tiles.openfreemap.org/planet/test/{z}/{x}/{y}.pbf'], maxzoom: 14 }, headers: { 'access-control-allow-origin': '*' } });
  const m = u.pathname.match(/(\d+)\/(\d+)\/(\d+)\.pbf$/); if (!m) return route.fulfill({ status: 404 });
  vecHits++; route.fulfill({ body: vec(+m[1], +m[2], +m[3]), contentType: 'application/x-protobuf', headers: { 'access-control-allow-origin': '*' } });
});
await ctx.route('https://s3.amazonaws.com/elevation-tiles-prod/**', async route => { demHits++; route.fulfill({ body: await dem(route.request().url()), contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }); });

// 中研院圖磚：雲端連不到，用程式畫的「舊地圖」假圖磚（米黃底、等高線、格線）驗證貼圖流程與對位
const fakeOld = (() => { const raw = Buffer.alloc(256 * (1 + 256 * 4)); for (let y = 0; y < 256; y++) { raw[y * 1025] = 0; for (let x = 0; x < 256; x++) { const line = x % 64 < 2 || y % 64 < 2, wave = Math.abs(Math.sin((x + y * 0.7) / 9)) < 0.08; const c = line ? [120, 60, 40] : wave ? [150, 110, 70] : [226, 208, 166]; raw.set([...c, 255], y * 1025 + 1 + x * 4); } }
  const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = ~0; for (const v of b) x = t[(x ^ v) & 255] ^ (x >>> 8); return (~x) >>> 0; };
  const chunk = (type, data) => { const b = Buffer.alloc(8 + data.length + 4); b.writeUInt32BE(data.length); b.write(type, 4); data.copy(b, 8); b.writeUInt32BE(crc(Buffer.concat([Buffer.from(type), data])), 8 + data.length); return b; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(256); ihdr.writeUInt32BE(256, 4); ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); })();
let histHits = 0;
await ctx.route('https://gis.sinica.edu.tw/**', route => { histHits++; route.fulfill({ body: fakeOld, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }); });

await ctx.addInitScript(() => { try { localStorage.setItem('twtimes.places.open', '0'); } catch { } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
const settle = async (ms = 300000) => {
  const t0 = Date.now(); let last = -1;
  while (Date.now() - t0 < ms) {
    const n = await page.evaluate(() => window.world ? window.world.stats().loading : -1).catch(() => -1);
    if (n === 0) { await page.waitForTimeout(2500); return; }
    if (n !== last) { process.stderr.write(`  載入中 ${n}\n`); last = n; }
    await page.waitForTimeout(2000);
  }
  throw new Error('圖磚載入逾時');
};

const shot = async name => { await page.screenshot({ path: `${OUT}/${name}.jpg`, quality: 82 }); console.log('截圖', name); };
const check = (c, m) => { console.log(c ? 'ok' : 'FAIL', m); if (!c) process.exitCode = 1; };

// 1. 文化資產圖層：網址 her=1 打開，臺南府城一帶
await page.goto(BASE + '?place=tw&ll=22.9925,120.2030&d=2600&pt=50&hd=-20&her=1&t=15', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.worldAtlas?.heritage, null, { timeout: 120000 });
await settle();
await page.waitForFunction(() => /找到 [\d,]+ 處/.test(document.querySelector('#whCount')?.textContent || ''), null, { timeout: 30000 });
const count = await page.$eval('#whCount', e => e.textContent);
check(/找到/.test(count), `文化資產件數：${count}`);
await page.click('#waLayerBtn'); await page.waitForTimeout(600);
await shot('heritage-panel');
// 年份篩選到 1900：件數變少
const n0 = +count.replace(/\D/g, '');
await page.$eval('#whYear', e => { e.value = 1900; e.dispatchEvent(new Event('input', { bubbles: true })); }); await page.waitForTimeout(500);
const n1 = +(await page.$eval('#whCount', e => e.textContent)).replace(/\D/g, '');
check(n1 > 0 && n1 < n0, `年份篩選 1900：${n0} → ${n1}`);
await page.waitForTimeout(900); check(new URL(page.url()).searchParams.get('hy') === '1900', '網址記住年份');
await page.click('#whYearAll'); await page.waitForTimeout(300);
// 畫面中心附近 → 清單 → 資料卡
await page.click('#whNear'); await page.waitForTimeout(800);
const cardTxt = await page.$eval('#waCard', e => e.hidden ? '' : e.textContent);
check(/公里內/.test(cardTxt), '畫面中心附近清單');
await page.click('#waLayerBtn');
const first = await page.$('#waCard .wh-list button'); if (first) { await first.click(); await page.waitForTimeout(3500); }
await shot('heritage-card');
check(await page.$eval('#waCard', e => /國家文化資產網/.test(e.textContent)), '資料卡有國家文化資產網連結');
const url1 = new URL(page.url()); check(url1.searchParams.get('her') === '1', '網址記住文化資產圖層');

// 2. 鏡頭預設：全臺俯瞰（遠距離弧線飛行）
await page.click('#waCamBtn'); await page.click('[data-v="island"]');
await page.waitForTimeout(5000); await settle(120000);
check((await page.evaluate(() => window.world.cameraView().d)) > 300000, '鏡頭預設：全臺俯瞰');
await shot('heritage-island');

// 3. 故事導覽
await page.click('#waTourBtn'); await page.click('.wa-tourpick');
await page.waitForTimeout(5000); await settle(120000);
check(await page.$eval('.wt', e => !e.hidden), '導覽面板出現');
await shot('tour-1');
await page.click('.wt-next'); await page.waitForTimeout(5500); await settle(120000);
check(new URL(page.url()).searchParams.get('stop') === '1', '網址記住導覽站');
await shot('tour-2');
for (let i = 0; i < 4; i++) { await page.click('.wt-next'); await page.waitForTimeout(5000); }
await settle(120000); await page.waitForTimeout(2000);
check(await page.evaluate(() => window.world.state.hist === 'JM20K_1904'), '府城站疊上 1904 臺灣堡圖');
await shot('tour-4-hist');

// 手機
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(1500);
await shot('tour-mobile');
check(errors.length === 0, '沒有錯誤：' + errors.slice(0, 3).join(' | '));
await browser.close();
