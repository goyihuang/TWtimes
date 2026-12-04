// 節日換裝主題層（src/shared/themes.js、public/data/themes/）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lunarMD, inRange, themeForDate, validateTheme, anchorsOf } from '../src/shared/themes.js';

const ix = JSON.parse(readFileSync('public/data/themes/index.json', 'utf8'));
const themes = ix.themes.map(id => JSON.parse(readFileSync(`public/data/themes/${id}.json`, 'utf8')));
themes.forEach((t, i) => { assert.equal(t.id, ix.themes[i], '檔名與 id 要一致'); assert.deepEqual(validateTheme(t), []); });

// 農曆：2026 春節 2/17、元宵 3/3、中秋 9/25；2025 中秋 10/6
const D = s => new Date(s + 'T12:00:00+08:00');
assert.deepEqual(lunarMD(D('2026-02-17')), { month: 1, day: 1, leap: false });
assert.deepEqual(lunarMD(D('2026-09-25')), { month: 8, day: 15, leap: false });
assert.equal(lunarMD(D('2025-08-01')).leap, true, '2025 閏六月');
assert.ok(inRange({ month: 12, day: 30 }, [12, 29], [1, 15]) && inRange({ month: 1, day: 3 }, [12, 29], [1, 15]) && !inRange({ month: 2, day: 1 }, [12, 29], [1, 15]), '跨年區間');
const on = s => themeForDate(themes, D(s))?.id ?? null;
assert.equal(on('2026-02-16'), 'spring');   // 除夕
assert.equal(on('2026-03-03'), 'spring');   // 元宵
assert.equal(on('2026-03-04'), null);
assert.equal(on('2026-09-25'), 'midautumn');
assert.equal(on('2025-10-06'), 'midautumn');
assert.equal(on('2026-12-31'), 'newyear');
assert.equal(on('2027-01-01'), 'newyear');
assert.equal(on('2026-12-01'), null);
assert.equal(on('2026-05-09'), 'mazu');     // 媽祖生（農曆三月廿三）
assert.equal(on('2026-05-04'), null);
assert.equal(on('2026-03-20'), 'tudi');     // 土地公生（農曆二月初二）

// 有小互動資料的三處都有錨點；原有燈籠線帶年代，避免掛到別代屋簷
const w = JSON.parse(readFileSync('public/data/wonders.json', 'utf8'));
for (const k of ['station', 'tainan', 'anping']) { const a = anchorsOf(w.places[k]); assert.ok(a && a.eaves.length && a.plaza && a.sky, `${k} 缺錨點`); }
assert.deepEqual(anchorsOf(w.places.station).eaves[0][2], [1917, 1945]);
// 年代限定：跨年煙火只在 2000 年以後
assert.deepEqual(themes.find(t => t.id === 'newyear').props.find(p => p.type === 'fireworks').years, [2000, 2100]);
console.log(`themes ok（${themes.map(t => t.name).join('、')}）`);
