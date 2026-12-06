// 今昔對照（compare.html）資料檢查：public/data/compare.json 的年代、鏡位、影像與 3D 網址對應。
import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { threeURL, imagePath, fromThree, compareURL, hasReal } from '../src/compare/links.js';
import { ERAS as TAINAN } from '../src/tainan/eras.js';
import { ERAS as ANPING } from '../src/anping/eras.js';
import { ERAS as YUANSHAN } from '../src/yuanshan/eras.js';
import { ERAS as CHANGHUA } from '../src/changhua/eras.js';
import { ERAS as KEELUNG } from '../src/keelung/eras.js';
import { DATA as LEGACY } from '../src/shared/legacy-eras.js';

const { scenes } = JSON.parse(readFileSync('public/data/compare.json', 'utf8'));
const registry = JSON.parse(readFileSync('public/data/scene-registry.json', 'utf8')).scenes;
const taipeiGen = readFileSync('public/taipei-generations.js', 'utf8').match(/name:'/g).length;
let images = 0, missing = [];

const ids = new Set();
for (const s of scenes) {
  assert.ok(!ids.has(s.id), '重複的對照 id ' + s.id); ids.add(s.id);
  assert.ok(s.title && s.place && s.eras.length >= 2 && s.angles.length >= 1, s.id + ' 欄位不全');
  const eraIds = s.eras.map(e => e.id);
  assert.equal(new Set(eraIds).size, eraIds.length, s.id + ' 年代 id 重複');
  assert.ok(eraIds.includes(s.left) && eraIds.includes(s.right) && s.left !== s.right, s.id + ' left/right 不在年代清單');
  // 年代對得上 3D 場景自己的年代資料
  const src = s.text;
  const known = src === 'tainan' ? TAINAN.map(e => e.id) : src === 'anping' ? ANPING.map(e => e.id) : src === 'yuanshan' ? YUANSHAN.map(e => e.id) : src === 'changhua' ? CHANGHUA.map(e => e.id) : src === 'keelung' ? KEELUNG.map(e => e.id)
    : src === 'legacy' ? Object.keys(LEGACY[s.place] || {}) : src === 'taipei-generations' ? null
    : src.startsWith('era:') ? JSON.parse(readFileSync(`public/data/eras/${src.slice(4)}.json`, 'utf8')).eras.map(e => e.id) : assert.fail(s.id + ' 未知的 text 來源 ' + src);
  if (known) for (const e of s.eras) assert.ok(known.includes(e.scene), `${s.id} 年代 ${e.id} 的 scene「${e.scene}」不在 3D 年代資料裡`);
  else { assert.equal(s.eras.length, taipeiGen); for (const e of s.eras) assert.ok(JSON.parse(readFileSync('public/data/eras/taipei-station.json', 'utf8')).eras.some(x => x.id === e.scene)); }   // 五代站房時間軸（2026-11-30 與府城分開）
  // 每一格都有影像，或明確標示沒有（館藏照片鏡位）
  for (const e of s.eras) for (const a of s.angles) {
    const p = imagePath(s, e, a); if (!p) continue;
    images++; if (!existsSync('public/' + p)) missing.push(p);
  }
  // 每個鏡位至少兩個年代有影像，才能對照
  for (const a of s.angles) assert.ok(s.eras.filter(e => imagePath(s, e, a)).length >= 2, `${s.id} 鏡位 ${a.id} 不到兩個年代`);
  // 3D 網址
  const u = new URL(threeURL(s, s.eras[0], s.angles[0]), 'https://x/');
  assert.equal(u.searchParams.get('place'), s.place);
  // 登記在地景資料庫的，地圖預覽卡上有「今昔對照」
  const r = registry.find(x => x.id === s.id);
  if (r) assert.equal(r.extra?.href, 'compare.html?scene=' + s.id, s.id + ' 地景資料庫缺今昔對照連結');
}
assert.deepEqual(missing, [], '缺影像（執行 node tools/compare/shoot.mjs）：\n' + missing.join('\n'));

// 3D → 對照：年代、鏡位帶過去
const tn = scenes.find(s => s.id === 'tainan-station');
assert.equal(threeURL(tn, tn.eras[1], tn.angles[1]), './?place=tainan&era=1936&shot=5');
const ys = scenes.find(s => s.id === 'yuanshan');
assert.equal(threeURL(ys, ys.eras[0], ys.angles[0]), './?place=yuanshan&era=1&shot=1', '圓山網址的年代與鏡位從 1 起算');
let q = new URL(fromThree(scenes, 'tainan', '2019', 5), 'https://x/').searchParams;
assert.equal(q.get('scene'), 'tainan-station'); assert.equal(q.get('right'), '2019'); assert.equal(q.get('angle'), 'aerial');
assert.notEqual(q.get('left'), '2019');
q = new URL(fromThree(scenes, 'taipei', '1905', 0), 'https://x/').searchParams;
assert.equal(q.get('scene'), 'taipei-station'); assert.equal(q.get('right'), '2', '臺北 1905 對到最接近的第二代'); assert.equal(q.get('angle'), 'front');
q = new URL(fromThree(scenes, 'station', '1930', 0), 'https://x/').searchParams;
assert.equal(q.get('right'), '1930'); assert.notEqual(q.get('left'), '1930');
assert.equal(fromThree(scenes, 'tw', 'x', 0), null);
assert.equal(compareURL(tn, { left: '1920', right: '2026' }), './compare.html?scene=tainan-station&left=1920&right=2026');
// 寫實圖（AI 生成、對齊 3D 鏡位）：檔案存在、只在 look=real 時使用，景點要有 AI 出處說明
for (const s of scenes.filter(hasReal)) {
  assert.ok(s.realCredit && /AI/.test(s.realCredit), s.id + ' 寫實圖要標 AI 生成');
  for (const e of s.eras) for (const [ang, f] of Object.entries(e.real || {})) {
    assert.ok(existsSync('public/' + f), '缺寫實圖 ' + f);
    const a = s.angles.find(x => x.id === ang); assert.ok(a, s.id + ' 寫實圖鏡位不存在：' + ang);
    assert.equal(imagePath(s, e, a, 'real'), f); assert.notEqual(imagePath(s, e, a), f, '預設（3D）不用寫實圖');
  }
}
assert.ok(hasReal(tn), '臺南驛前有寫實圖');
assert.equal(imagePath(tn, tn.eras.find(e => e.id === '1936'), tn.angles.find(a => a.id === 'aerial'), 'real'), 'compare/tainan-station/1936-aerial.jpg', '沒有寫實圖的格子（空拍）退回 3D');
assert.ok(readFileSync('tools/compare/real-align.json', 'utf8').includes('tainan-station'));
// 舊網址 taipei.html 轉過來
assert.match(readFileSync('public/taipei.html', 'utf8'), /compare\.html\?/);
console.log(`compare：${scenes.length} 處、${images} 格影像 OK`);
