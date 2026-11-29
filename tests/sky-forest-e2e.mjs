// 真實日照星空、雲海、水面、大片樹林 e2e（改自 heritage-tour-e2e）：在無頭 Chromium 開幾個山區與夜景鏡位截圖。
// 地形圖磚走真的 AWS（連不到時用平地）。輸出截圖到 OUT 資料夾。
// 用法：npm run build && npx vite preview --port 4173 & node tests/world-e2e.mjs [輸出資料夾]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { tileServer } from './world-fixtures.mjs';

const OUT = process.argv[2] || 'tests/out-sky'; mkdirSync(OUT, { recursive: true });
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
const shot = async name => { await page.screenshot({ path: `${OUT}/${name}.jpg`, quality: 85 }); console.log('截圖', name); };
const check = (c, m) => { console.log(c ? 'ok' : 'FAIL', m); if (!c) process.exitCode = 1; };
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const views = [
  ['yushan-sunrise', 'll=23.47,120.957&d=16000&pt=9&hd=115&date=2026-01-01&t=6.75&cs=2500'],
  ['alishan-forest', 'll=23.51,120.80&d=5200&pt=28&hd=80&t=9&date=2026-04-20'],
  ['forest-far', 'll=23.6,120.95&d=60000&pt=30&hd=20&t=10&date=2026-04-20'],
  ['sunmoon-lake', 'll=23.857,120.915&d=7000&pt=22&hd=250&t=16.4&date=2026-10-10'],
  ['taroko', 'll=24.172,121.567&d=3200&pt=30&hd=-60&t=11&date=2026-11-15'],
  ['moonrise', 'll=25.034,121.5645&d=6500&pt=5&hd=101&t=17.9&date=2026-09-25'],
  ['hehuan-stars', 'll=24.14,121.27&d=30000&pt=4&hd=180&t=23&date=2026-07-14'],
];
for (const [name, qs] of views) {
  if (only && !only.includes(name)) continue;
  await page.goto(BASE + '?place=tw&' + qs, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.world?.stats, null, { timeout: 120000 });
  await settle(); await page.waitForTimeout(1500);
  await shot(name);
}
const info = await page.evaluate(() => { const s = window.world.state; return { stars: !!s.sky, forest: (() => { let n = 0; window.world.scene?.traverse?.(o => { if (o.userData?.forestZ) n++; }); return n; })() }; });
check(info.stars, '天象已計算');
check(errors.length === 0, '沒有錯誤：' + errors.slice(0, 3).join(' | '));
await browser.close();
