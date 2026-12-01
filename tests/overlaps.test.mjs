// 建物重疊整理（src/streetscape/overlaps.js）
import assert from 'node:assert/strict';
import { resolveOverlaps } from '../src/streetscape/overlaps.js';
const sq = (x, z, s) => [[x, z], [x + s, z], [x + s, z + s], [x, z + s], [x, z]];
// 1. 外框裡只有一片懸空的雨遮分件 → 外框照畫（不會只剩屋頂）
let ws = [{ id: 1, tags: { building: 'yes' }, pts: sq(0, 0, 40) }, { id: 2, tags: { 'building:part': 'roof', min_height: '12' }, pts: sq(5, 5, 10) }];
resolveOverlaps(ws); assert.equal(ws[0].hasParts, false);
// 2. 貼地分件蓋滿外框 → 外框不畫
ws = [{ id: 1, tags: { building: 'yes' }, pts: sq(0, 0, 40) }, { id: 2, tags: { 'building:part': 'yes', height: '30' }, pts: sq(0, 0, 25) }, { id: 3, tags: { 'building:part': 'yes', height: '10' }, pts: [[25, 0], [40, 0], [40, 40], [25, 40], [25, 0]] }];
resolveOverlaps(ws); assert.equal(ws[0].hasParts, true);
// 3. 重複外框只留一筆
ws = [{ id: 1, tags: { building: 'yes' }, pts: sq(0, 0, 20) }, { id: 2, tags: { building: 'yes', name: '甲' }, pts: sq(0.3, 0, 20) }];
resolveOverlaps(ws); assert.equal(ws[0].dupe, true); assert.ok(!ws[1].dupe);
// 4. 沒高度的大基地外框包了兩棟 → 壓成一層；有高度的不壓
ws = [{ id: 1, tags: { building: 'yes' }, pts: sq(0, 0, 100) }, { id: 2, tags: { building: 'house' }, pts: sq(10, 10, 10) }, { id: 3, tags: { building: 'house' }, pts: sq(50, 50, 10) }];
resolveOverlaps(ws); assert.equal(ws[0].podium, true);
ws[0].tags.height = '20'; delete ws[0].podium; resolveOverlaps(ws); assert.equal(ws[0].podium, false);
console.log('overlaps ok');
// 5. 分件沿用外框的顏色與用途
ws = [{ id: 1, tags: { building: 'office', 'building:colour': '#f5deb3' }, pts: sq(0, 0, 40) }, { id: 2, tags: { 'building:part': 'yes', 'building:levels': '20' }, pts: sq(5, 5, 30) }];
resolveOverlaps(ws); assert.equal(ws[1].tags['building:colour'], '#f5deb3'); assert.equal(ws[1].tags._parentType, 'office');
console.log('overlaps inherit ok');
