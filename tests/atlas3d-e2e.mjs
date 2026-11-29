// 全臺地圖（立體為主）e2e：圓山式氛圍、景點標記、搜尋、古地圖貼地形。改自 world-e2e：在無頭 Chromium 開 ?place=tw，向量圖磚用 world-fixtures.mjs 模擬（雲端連不到 OpenFreeMap），
// 地形圖磚走真的 AWS（連不到時用平地）。輸出截圖到 OUT 資料夾。
// 用法：npm run build && npx vite preview --port 4173 & node tests/world-e2e.mjs [輸出資料夾]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { tileServer } from './world-fixtures.mjs';

const OUT = process.argv[2] || 'tests/out-atlas3d'; mkdirSync(OUT, { recursive: true });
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

const shots = (process.env.SHOTS ? process.env.SHOTS.split(';').map(x => x.split('|')) : [
  ['yuanshan-golden', '?place=tw&id=yuanshan&d=2600&pt=16&hd=-30&t=16.8'],
  ['tainan-bird', '?place=tw&id=tainan-station'],
  ['tainan-dawn-mist', '?place=tw&id=tainan-station&d=700&pt=22&hd=80&t=6.4'],
  ['yushan-ridge', '?place=tw&ll=23.47,120.957&d=16000&pt=14&hd=60&t=17.2'],
  ['island', '?place=tw&ll=23.65,120.95&d=520000&pt=62&hd=0'],
  ['tainan-hist', '?place=tw&id=tainan-station&hist=JM20K_1904&modern=0&d=1600&pt=40'],
]);
const report = {};
for (const [name, q] of shots) {
  const t0 = Date.now();
  await page.goto(BASE + q, { waitUntil: 'load' });
  await settle(); await page.waitForTimeout(3000);
  await page.screenshot({ path: `${OUT}/${name}.jpg`, quality: 84, type: 'jpeg' });
  report[name] = { at: await page.evaluate(() => document.elementFromPoint(617, 460)?.outerHTML.slice(0, 160)), ms: Date.now() - t0, pins: await page.evaluate(() => [...document.querySelectorAll('.wa-pin')].filter(b => !b.hidden).length) };
}
// 搜尋＋預覽卡
await page.goto(BASE + '?place=tw&ll=23.65,120.95&d=520000&pt=62&hd=0', { waitUntil: 'load' }); await settle();
await page.fill('#waQ', '圓山'); await page.waitForTimeout(400);
const found = await page.$$eval('.wa-res b', l => l.map(b => b.textContent));
await page.keyboard.press('Enter'); await page.waitForTimeout(1500); await settle(); await page.waitForTimeout(2500);
await page.screenshot({ path: `${OUT}/search-card.jpg`, quality: 84, type: 'jpeg' });
const link2d = await page.evaluate(() => { document.getElementById('wa2d').dispatchEvent(new Event('pointerenter')); return document.getElementById('wa2d').getAttribute('href'); });
// 平面地圖：切回立體的連結帶位置與古地圖
await page.goto(BASE + 'map.html#v=25.0773,121.5258,14&hist=JM20K_1904', { waitUntil: 'load' }); await page.waitForTimeout(2500);
const link3d = await page.evaluate(() => document.getElementById('to3d').getAttribute('href'));
// 手機
const m = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await m.addInitScript(() => { try { localStorage.setItem('twtimes.places.open', '0'); } catch { } });
await m.goto(BASE + '?place=tw&id=yuanshan&d=2600&pt=16&hd=-80', { waitUntil: 'load' });
for (let i = 0; i < 150; i++) { const n = await m.evaluate(() => window.world ? window.world.stats().loading : -1).catch(() => -1); if (n === 0) break; await m.waitForTimeout(2000); }
await m.waitForTimeout(3000); await m.screenshot({ path: `${OUT}/mobile.jpg`, quality: 80, type: 'jpeg' });
console.log(JSON.stringify({ report, found, link2d, link3d, vecHits, demHits, histHits, errors: errors.slice(0, 10) }, null, 1));
await browser.close();
