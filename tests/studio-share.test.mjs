// 片場第七期：作品分享頁（觀看／編輯連結、社群分享網址、分享文字、網址長度提醒）
import assert from 'node:assert/strict';
import { shareLinks, isWatch, shareText, shareTargets, linkCheck, watchInfo, LINK_LIMITS } from '../src/studio/share.js';
import { emptyDoc, encodeShare, decodeShare, normalize } from '../src/studio/doc.js';
import { SITE_URL } from '../src/studio/reel.js';

// 連結：去掉原本的查詢與片段
const L = shareLinks('https://twtimes.pages.dev/studio.html?set=x&view=shot#s=old', 'ABC');
assert.equal(L.watch, 'https://twtimes.pages.dev/studio.html?watch=1#s=ABC');
assert.equal(L.edit, 'https://twtimes.pages.dev/studio.html#s=ABC');
assert.ok(isWatch('?watch=1') && isWatch('?a=1&watch=1') && !isWatch('') && !isWatch('?watch=0'));

// 分享文字：片名＋地點＋年代，不重複
const d = emptyDoc('我的片');
assert.equal(shareText(d), '我的片｜用今昔時空片場拍的 3D 今昔短片');
d.set = { name: '臺南驛前', era: 'e2', year: '1936', eras: [{ id: 'e2', year: '1936', name: '昭和' }] };
assert.equal(shareText(d), '我的片・臺南驛前・1936｜用今昔時空片場拍的 3D 今昔短片');
d.brand = { ...d.brand, title: '臺南驛前 1936' };
assert.equal(shareText(d), '臺南驛前 1936｜用今昔時空片場拍的 3D 今昔短片');
assert.match(shareText({}), /今昔片場作品/);

// 社群分享網址：網址要編碼（# 不能直接出現在查詢參數裡）
const T = shareTargets(L.watch, '臺南驛 1936');
assert.deepEqual(Object.keys(T), ['fb', 'threads', 'line', 'x']);
for (const [, [name, u]] of Object.entries(T)) { assert.ok(name && u.startsWith('https://'), name); assert.ok(!u.includes('#s='), name); assert.ok(u.includes(encodeURIComponent('#s=ABC')), name); }
assert.match(T.x[1], /text=%E8%87%BA/);

// 長度提醒
assert.equal(linkCheck('x'.repeat(100)), null);
assert.equal(linkCheck('x'.repeat(LINK_LIMITS.warn + 1)).level, 'warn');
assert.equal(linkCheck('x'.repeat(LINK_LIMITS.bad + 1)).level, 'bad');

// 觀看頁資訊列
assert.equal(watchInfo(d, 23.6), `臺南驛前・1936・1 鏡・24 秒｜${SITE_URL}`);

// 真的壓縮成連結再解回來：觀看頁看到的是同一份作品
const enc = await encodeShare(d), back = normalize(await decodeShare(enc)).doc;
assert.equal(back.brand.title, '臺南驛前 1936'); assert.equal(back.shots.length, 1);
assert.ok(/^[\w-]+$/.test(enc), '只有網址安全字元');
console.log('studio-share ok');
