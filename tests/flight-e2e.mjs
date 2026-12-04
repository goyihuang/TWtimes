// 空拍模式 e2e：小飛機、空拍機、像素風、拍照打卡。沿用 atlas3d-e2e 的圖磚模擬：在無頭 Chromium 開 ?place=tw，向量圖磚用 world-fixtures.mjs 模擬（雲端連不到 OpenFreeMap），
// 地形圖磚走真的 AWS（連不到時用平地）。輸出截圖到 OUT 資料夾。
// 用法：npm run build && npx vite preview --port 4173 & node tests/world-e2e.mjs [輸出資料夾]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { tileServer } from './world-fixtures.mjs';

const OUT = process.argv[2] || 'tests/out-flight'; mkdirSync(OUT, { recursive: true });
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
const report = {};
await page.goto(BASE + '?place=tw&id=tainan-station&d=900&pt=35&hd=-20&t=16.5', { waitUntil: 'load' });
await settle(120000).catch(e => console.warn(e.message));
await page.waitForFunction(() => window.worldFlight, null, { timeout: 30000 });
const fly = async (ms, input) => { await page.evaluate(i => Object.assign(window.world.flight.input, i), input); await page.waitForTimeout(ms); };
// 1. 小飛機起飛、追尾
await page.click('#flyBtn'); await page.waitForTimeout(800);
await page.mouse.move(720, 450);
await fly(2500, {}); await settle(60000).catch(() => { });
await page.screenshot({ path: `${OUT}/plane-chase.jpg`, quality: 84, type: 'jpeg' });
report.plane = await page.evaluate(() => { const p = window.world.flight.pilot; return { kind: p.kind, agl: Math.round(p.agl()), spd: Math.round(p.speed * 3.6), hud: document.getElementById('flNext').textContent }; });
// 2. 右轉壓坡度
await page.keyboard.down('d'); await page.waitForTimeout(1200); await page.screenshot({ path: `${OUT}/plane-bank.jpg`, quality: 84, type: 'jpeg' }); await page.keyboard.up('d');
// 3. 俯拍＋像素風
await page.keyboard.press('v'); await page.keyboard.press('v'); await page.keyboard.press('x'); await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/plane-down-pixel.jpg`, quality: 84, type: 'jpeg' });
await page.keyboard.press('x');
// 4. 空拍機：飛回臺南車站前，雲台朝車站拍照 → 蓋章
await page.click('[data-kind="drone"]'); await page.waitForTimeout(500);
await page.evaluate(() => { const w = window.world, F = w.flight, p = F.pilot, [x, z] = F.toWorld(120.2126, 22.9971); p.pos.set(x, w.heightAt(x, z) + 90, z + 260); p.yaw = Math.PI; p.gimbal = -0.33; });
await page.waitForTimeout(800); await settle(60000).catch(() => { }); await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/drone-gimbal.jpg`, quality: 84, type: 'jpeg' });
await page.keyboard.press('Space'); await page.waitForTimeout(900);
await page.screenshot({ path: `${OUT}/drone-stamp.jpg`, quality: 84, type: 'jpeg' });
report.stamp = await page.evaluate(() => ({ toast: document.getElementById('flToast').textContent, count: document.getElementById('flCount').textContent, stamps: Object.keys(JSON.parse(localStorage.getItem('tw-stamps-v1') || '{}')) }));
// 5. 手機
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/mobile.jpg`, quality: 84, type: 'jpeg' });
await page.setViewportSize({ width: 1440, height: 900 });
// 6. 結束回環繞
await page.keyboard.press('Escape'); await page.waitForTimeout(600);
report.exit = await page.evaluate(() => ({ on: window.world.flight.on, controls: window.world.controls.enabled, hud: document.querySelector('.fl-hud').hidden }));
// 7. 網址直接起飛
await page.goto(BASE + '?place=tw&id=tainan-station&fly=plane&px=1', { waitUntil: 'load' }); await page.waitForTimeout(6000);
report.url = await page.evaluate(() => ({ on: window.world?.flight.on, px: window.world?.flight.pixel }));
console.log(JSON.stringify({ report, errors: errors.slice(0, 10), vecHits, demHits }, null, 1));
await browser.close();
