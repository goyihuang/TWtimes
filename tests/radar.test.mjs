// 雷達小地圖（src/shared/radar.js）：投影、方位、高度三階、最近景點
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { projector, compass, headingOf, toRadar, nearest, buildingHeight, heightTier, fmtDist, PALETTE } from '../src/shared/radar.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
// 方位：three.js -z 為北
near(headingOf(0, -1), 0); near(headingOf(1, 0), 90); near(headingOf(0, 1), 180); near(headingOf(-1, 0), 270);
assert.equal(compass(0), '北'); assert.equal(compass(44), '東北'); assert.equal(compass(-90), '西'); assert.equal(compass(359), '北');
// 面向的方向永遠朝上：面向東（90°）時，東邊 100 m 的點在正上方
let [e, n] = toRadar(100, 0, 0, 0, 90); near(e, 0); near(n, 100);
// 面向北時，東邊的點在右邊
[e, n] = toRadar(100, 0, 0, 0, 0); near(e, 100); near(n, 0);
// 面向南時，北邊的點在下方
[e, n] = toRadar(0, -50, 0, 0, 180); near(e, 0); near(n, -50);
// 投影和 src/streetscape/osm.js 一致
const P = projector(25, 121.5), [x, z] = P(25.001, 121.501);
near(x, 111320 * Math.cos(25 * Math.PI / 180) * 0.001, 1e-6); near(z, -110.54, 1e-6);
assert.ok(readFileSync('src/streetscape/osm.js', 'utf8').includes('const kx = 111320 * Math.cos(lat0 * Math.PI / 180), kz = 110540;'));
// 建物高度與三階
assert.equal(buildingHeight({ height: '50' }), 50); near(buildingHeight({ 'building:levels': '4' }), 13.8); assert.equal(buildingHeight({}), 9);
assert.deepEqual([9, 12, 13, 40, 41, 300].map(heightTier), [0, 0, 1, 1, 2, 2]);
assert.equal(PALETTE.tiers.length, 3);
// 最近景點：略過自己所在的那一點
const pts = [{ x: 0, z: 0, name: '自己' }, { x: 300, z: 0, name: '東邊' }, { x: 0, z: -900, name: '北邊' }];
assert.equal(nearest(pts, 0, 0, { minDist: 25 }).name, '東邊');
assert.equal(nearest(pts, 0, 0, { minDist: 25, maxDist: 100 }), null);
assert.equal(fmtDist(184), '180 公尺'); assert.equal(fmtDist(2345), '2.3 公里'); assert.equal(fmtDist(23456), '23 公里');
// 接在現代街景與全臺地圖
assert.ok(readFileSync('src/streetscape/platform.js', 'utf8').includes('radarForStreet(api, place)'));
assert.ok(readFileSync('src/world/platform.js', 'utf8').includes('radarForWorld(api)'));
console.log('radar ok');
