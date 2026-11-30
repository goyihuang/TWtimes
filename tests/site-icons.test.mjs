// 全站分頁圖示：每一頁都掛同一組 favicon／apple-touch-icon（tools/icons/build-icons.cjs 產生）
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
const { PAGES, ICON_HTML } = createRequire(import.meta.url)('../tools/icons/build-icons.cjs');
for (const f of PAGES) {
  const html = readFileSync(f, 'utf8');
  assert.ok(html.includes(`<!-- site-icons -->${ICON_HTML}<!-- /site-icons -->`), `${f} 沒有分頁圖示：請執行 node tools/icons/build-icons.cjs`);
}
for (const f of ['favicon.svg', 'favicon.ico', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'site.webmanifest']) assert.ok(existsSync('public/' + f), '缺 public/' + f);
const ico = readFileSync('public/favicon.ico');
assert.equal(ico.readUInt16LE(2), 1); assert.equal(ico.readUInt16LE(4), 3, 'favicon.ico 要有 16/32/48 三種尺寸');
const png = readFileSync('public/apple-touch-icon.png');
assert.equal(png.readUInt32BE(16), 180, 'apple-touch-icon 要 180×180');
const m = JSON.parse(readFileSync('public/site.webmanifest', 'utf8'));
for (const i of m.icons) assert.ok(existsSync('public/' + i.src), 'manifest 圖示不存在：' + i.src);
console.log('site-icons ok');
