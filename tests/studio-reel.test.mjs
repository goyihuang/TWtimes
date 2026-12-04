// 片場主版＋副版：重新構圖倍數、副版鏡頭不動原檔、片頭片尾時間、安全區、場景檔欄位
import assert from 'node:assert/strict';
import { reframeFactor, reframeShot, variantShots, cardsAt, safeInsets, normalizeBrand, VARIANTS, SAFE_ZONES } from '../src/studio/reel.js';
import { focalToVFov, aspectOf } from '../src/studio/shot.js';
import { emptyDoc, normalize, serialize } from '../src/studio/doc.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);
// 16:9 → 9:16：焦距不變＝1，最緊＝16/9（正好裁主版中間：垂直視角一樣），平衡取幾何平均
near(reframeFactor('16:9', '9:16', 0), 1);
near(reframeFactor('16:9', '9:16', 1), 16 / 9);
near(reframeFactor('16:9', '9:16', 0.5), 4 / 3);
near(focalToVFov(35 * reframeFactor('16:9', '9:16', 1), 9 / 16), focalToVFov(35, 16 / 9), 1e-9);
near(reframeFactor('9:16', '9:16', 1), 1);
// 2.39 → 1:1 最緊時，方形的寬等於主版的高
{ const f = reframeFactor('2.39', '1:1', 1), A = aspectOf('2.39'); near(focalToVFov(35 * f, 1), focalToVFov(35, A), 1e-9); }

const shot = { aspect: '16:9', focal: 35, keys: [{ t: 0, pos: [0, 2, 30], target: [0, 4, 0], focal: 35, roll: 0 }, { t: 4, pos: [0, 2, 20], target: [0, 4, 0], focal: 50, roll: 0 }], cam: { pos: [0, 2, 30], target: [0, 4, 0], focal: 35, roll: 0 } };
const r = reframeShot(shot, '9:16', 0.5);
assert.equal(r.aspect, '9:16'); assert.deepEqual(r.keys.map(k => k.focal), [46.7, 66.7]); assert.deepEqual(r.keys[0].target, [0, 4, 0], '主體（目標點）不動');
assert.equal(shot.keys[0].focal, 35, '原鏡頭不變');
assert.equal(reframeShot({ ...shot, keys: [{ ...shot.keys[0], focal: 500 }] }, '9:16', 1).keys[0].focal, 600, '焦距夾在 600 以內');

const d = emptyDoc('測試'); d.shots[0] = { ...d.shots[0], ...shot }; d.shot = d.shots[0];
assert.equal(d.shot.aspect, '16:9'); assert.equal(emptyDoc().shot.aspect, '16:9', '新片場預設 16:9');
const vs = variantShots(d, 'vertical');
assert.notEqual(vs, d.shots); assert.equal(vs[0].aspect, '9:16'); assert.equal(d.shots[0].aspect, '16:9');
assert.equal(variantShots(d, 'main'), d.shots);
assert.equal(variantShots(d, 'square')[0].aspect, '1:1');
assert.ok(VARIANTS.vertical[1] === '9:16');

// 片頭片尾
const b = { title: '臺南驛 1936', end: '你家門口一百年前長什麼樣？', titleSec: 2.5, endSec: 2.5 };
assert.equal(cardsAt(b, 0, 20).title, 1); assert.equal(cardsAt(b, 2.5, 20).title, 0); assert.ok(cardsAt(b, 2.2, 20).title > 0 && cardsAt(b, 2.2, 20).title < 1);
assert.equal(cardsAt(b, 17, 20).end, 0); assert.equal(cardsAt(b, 20, 20).end, 1); assert.ok(cardsAt(b, 17.8, 20).end > 0);
assert.deepEqual(cardsAt({ title: '', end: '', endSub: '' }, 0, 20), { title: 0, end: 0 }, '沒字就不出現');
assert.ok(cardsAt(b, 2.1, 4).end > 0 && cardsAt(b, 1.9, 4).end === 0, '片子很短時片尾最多占一半');

// 安全區：橫式一般邊界，直式照平台
assert.equal(safeInsets(1920, 1080, { safe: 'yt' }).top, 0.05);
assert.deepEqual(safeInsets(1080, 1920, { safe: 'yt' }), SAFE_ZONES.yt[1]);
for (const [, [, z]] of Object.entries(SAFE_ZONES)) assert.ok(z.top + z.bottom < 0.5 && z.left + z.right < 0.3);

// 場景檔：brand 存檔讀回、壞值修正
const nb = normalizeBrand({ title: 'x'.repeat(80), titleSec: 99, safe: 'nope', reframe: 'tight', mark: false });
assert.equal(nb.title.length, 40); assert.equal(nb.titleSec, 8); assert.equal(nb.safe, 'ig'); assert.equal(nb.reframe, 'tight'); assert.equal(nb.mark, false);
d.brand = { ...d.brand, title: '臺南驛', mark: false };
const back = normalize(JSON.parse(serialize(d))).doc;
assert.equal(back.brand.title, '臺南驛'); assert.equal(back.brand.mark, false);
assert.equal(normalize({}).doc.brand.mark, true, '舊檔沒有 brand：預設開浮水印');
console.log('studio-reel ok');
