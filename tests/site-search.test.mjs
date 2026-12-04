// 全站搜尋：各份資料都能被找到，連結指向正確的頁面（src/shared/site-search.js）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildEntries, searchAll, KINDS } from '../src/shared/site-search.js';
const j = f => JSON.parse(readFileSync('public/data/' + f, 'utf8'));
const entries = buildEntries({ registry: j('scene-registry.json'), places: j('places-101.json'), buildings: j('buildings.json'), wardrobe: j('wardrobe.json'), chronicle: j('chronicle.json'), compare: j('compare.json'), videos: j('videos.json') });
for (const k of Object.keys(KINDS)) assert.ok(entries.some(e => e.kind === k), '少了一類：' + k);
for (const e of entries) { assert.ok(e.title && e.href && e.fields.length, '項目缺欄位 ' + e.kind + ' ' + e.id); assert.ok(!/undefined|null/.test(e.href), '連結有誤 ' + e.href); }
const top = (q) => searchAll(entries, q)[0]?.items[0];
assert.equal(top('台中車站')?.kind, 'scene', '臺中車站應先找到 3D 景點');
assert.ok(searchAll(entries, '西門町').some(g => g.kind === 'place'), '西門町在全臺地點');
assert.ok(searchAll(entries, '總督府').some(g => g.kind === 'building'), '總督府在建物');
assert.ok(searchAll(entries, '荷蘭').some(g => g.kind === 'persona'), '荷蘭人物在服飾');
assert.ok(searchAll(entries, '長濱').some(g => g.kind === 'story'), '長濱文化在年代記');
assert.deepEqual(searchAll(entries, ''), []);
assert.deepEqual(searchAll(entries, 'zzzxxqqq'), []);
for (const g of searchAll(entries, '臺')) assert.ok(g.items.length <= 5, '每類最多 5 筆');
console.log('site-search ok（' + entries.length + ' 筆）');
