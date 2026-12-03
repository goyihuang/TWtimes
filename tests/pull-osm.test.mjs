// Cloudflare 建置時從 GitHub Pages 拉預先下載的街區（scripts/pull-osm.mjs）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { idsToPull, validBake, MIRROR } from '../scripts/pull-osm.mjs';
import { OSM_FORMAT } from '../src/streetscape/osm.js';

const { places } = JSON.parse(readFileSync('public/data/places-101.json', 'utf8'));
const { scenes } = JSON.parse(readFileSync('public/data/scene-registry.json', 'utf8'));
const ids = idsToPull(places, scenes);
assert.ok(ids.includes('taoyuan-zhongli'), '101 處的中壢車站要拉');
assert.ok(ids.length >= places.length);
assert.ok(!idsToPull([{ id: '../x' }], []).length, '奇怪的 id 不拉');
// 只收街區檔：GitHub Pages／Cloudflare 的 404 頁面、舊格式都不收
assert.ok(validBake(`{"v":${OSM_FORMAT},"origin":[1,2]}`));
assert.ok(!validBake('<!doctype html><html>'));
assert.ok(!validBake(`{"v":${OSM_FORMAT - 1},"origin":[1,2]}`));
assert.match(MIRROR, /^https:\/\/goyihuang\.github\.io\/TWtimes\/data\/osm\/$/);
// Cloudflare 的建置指令要先跑 pull-osm
assert.match(JSON.parse(readFileSync('package.json', 'utf8')).scripts.build, /^node scripts\/pull-osm\.mjs && vite build$/);
console.log('pull-osm ok');
