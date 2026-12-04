// 圖鑑：主選單收成一項，建物／服飾／今昔對照共用分頁列，圖鑑首頁列出收集進度（src/shared/zukan.js、zukan.html）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ZUKAN_TABS, zukanHrefs, addSeen } from '../src/shared/zukan.js';

assert.deepEqual(ZUKAN_TABS.map(t => t[0]), ['home', 'buildings', 'wardrobe', 'compare']);
assert.equal(zukanHrefs().compare, './compare.html');
assert.equal(zukanHrefs({ sceneId: 'tainan-station' }).compare, './compare.html?scene=tainan-station');
assert.equal(zukanHrefs({ sceneId: 'a&b' }).compare, './compare.html?scene=a%26b');

// 收集紀錄：不重複、不動到其他類、壞資料也不會壞
let s = addSeen({}, 'buildings', 'taipei-station');
s = addSeen(s, 'buildings', 'taipei-station');
s = addSeen(s, 'wardrobe', 'farmer');
assert.deepEqual(s, { buildings: ['taipei-station'], wardrobe: ['farmer'] });
assert.deepEqual(addSeen({ compare: 'x' }, 'compare', 'y').compare, ['y']);
assert.deepEqual(addSeen(null, 'compare', 'y'), { compare: ['y'] });

// 三頁都掛分頁列、記錄看過；主選單亮在「圖鑑」
for (const [f, tab] of [['src/buildings/main.js', 'buildings'], ['src/wardrobe/main.js', 'wardrobe'], ['src/compare/main.js', 'compare'], ['src/zukan/main.js', 'home']]) {
  const js = readFileSync(f, 'utf8');
  assert.ok(js.includes(`mountZukanTabs('${tab}'`), f + ' 要掛圖鑑分頁列');
  assert.ok(js.includes("current: 'zukan'"), f + ' 主選單要亮在圖鑑');
  if (tab !== 'home') assert.ok(js.includes(`markSeen('${tab}'`), f + ' 要記錄看過');
}
// 故事捲動頁歸年代記
assert.ok(readFileSync('src/story/main.js', 'utf8').includes("current: 'chronicle'"));
assert.ok(readFileSync('chronicle.html', 'utf8').includes('id="features"'), '年代記要有專題故事區');
assert.ok(!readFileSync('chronicle.html', 'utf8').includes('wardrobe.html'), '年代記只放故事，衣櫥移到圖鑑');
assert.ok(readFileSync('vite.config.js', 'utf8').includes("'zukan.html'"));
console.log('zukan ok');
