// 借鏡 usaciv 的四項：分享圖、資料年鑑、今昔數字卡、全臺地圖資料上色（純函式與資料檔一致性）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { timesText, eraSpan, heritageByPeriod, statsHTML, heritageHTML, fmtInt } from '../src/shared/scene-stats.js';
import { shortURL } from '../src/shared/share-card.js';
import { tileBounds, toPx, blobRadius } from '../src/world/data-lens.js';
import { toObj } from '../src/shared/heritage.js';

const J = f => JSON.parse(readFileSync(f, 'utf8'));
const sources = J('public/data/sources.json').sources, stats = J('public/data/scene-stats.json'), reg = J('public/data/scene-registry.json');
const ids = new Set(sources.map(s => s.id));
assert.equal(ids.size, sources.length, 'sources.json 的 id 不能重複');
for (const s of sources) for (const k of ['id', 'group', 'title', 'publisher', 'license']) assert.ok(s[k], `${s.id} 缺 ${k}`);
// 數字卡的每個數字都要有出處、景點要存在
for (const [id, st] of Object.entries(stats.scenes)) {
  assert.ok(reg.scenes.some(s => s.id === id), `scene-stats 的 ${id} 不在 scene-registry`);
  for (const r of Object.values(st.riders || {})) { assert.ok(ids.has(r.source), `${id} 的出處 ${r.source} 不在 sources.json`); assert.ok(r.perDay > 0 && r.year > 1890); }
}
assert.equal(timesText(3624, 49540), '14 倍');
assert.equal(timesText(10150, 50173), '4.9 倍');
assert.equal(timesText(0, 5), '');
assert.equal(fmtInt(49540), '49,540');
assert.deepEqual(eraSpan([{ year: '1930' }, { year: '1960' }, { year: '今' }], 2026), { from: 1930, to: 2026, years: 96, count: 3, toNow: true });
assert.equal(eraSpan([{ year: '戰後' }]), null);
const tc = reg.scenes.find(s => s.id === 'taichung-station');
const html = statsHTML({ scene: tc, stats: stats.scenes['taichung-station'], sources });
assert.match(html, /49,540/); assert.match(html, /全臺鐵第 5/); assert.match(html, /about\.html#src-tra-2025/); assert.match(html, /sst-her/);
assert.equal(statsHTML({ scene: { name: 'x' }, stats: null, sources }), '');
// 附近文資：臺南驛前一定有（臺南車站本身是國定古蹟）
const her = J('public/data/heritage/tw-heritage.json').items.map(toObj);
const tn = reg.scenes.find(s => s.id === 'tainan-station'), h = heritageByPeriod(her, tn);
assert.ok(h.total > 5, '臺南驛前 1 公里內應有多處文資');
assert.equal(h.groups.reduce((a, g) => a + g.n, 0), h.total);
assert.match(heritageHTML(h), /sst-stack/);
assert.match(heritageHTML({ total: 0, groups: [] }), /沒有/);
// 分享圖網址縮短
assert.equal(shortURL('https://goyihuang.github.io/TWtimes/?place=tainan'), 'goyihuang.github.io/TWtimes/?place=tainan');
assert.ok(shortURL('https://a.b/' + 'x'.repeat(80)).endsWith('…'));
// 資料上色：圖磚座標換算
const b = tileBounds(8, 213, 111);
const [px, py] = toPx((b.w + b.e) / 2, b.n, 8, 213, 111, 256);
assert.ok(Math.abs(px - 128) < 1e-6 && Math.abs(py) < 1e-6);
assert.ok(blobRadius(7, 256) >= 5 && blobRadius(16, 1024) <= 180);
// 資料年鑑頁
const about = readFileSync('about.html', 'utf8');
assert.match(about, /src\/about\/main\.js/);
assert.ok(readFileSync('vite.config.js', 'utf8').includes("'about.html'"), 'vite 要建置 about.html');
console.log('usaciv 借鏡：分享圖、資料年鑑、數字卡、資料上色 測試通過');
