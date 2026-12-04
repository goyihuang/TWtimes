// 全臺寺廟圖層與神明生日（src/shared/temples.js、scripts/fetch-temples.mjs）
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseRecords, compactTemple, compactFestival, groupOf, splitArea, expand, filterTemples, birthdaysOn, festivalNamesOn, calendarCounts, BIRTHDAYS, GOD_GROUPS } from '../src/shared/temples.js';

const xml = readFileSync('tests/fixtures/temples-sample.xml', 'utf8');
const recs = parseRecords(xml);
assert.equal(recs.length, 6);
assert.equal(recs[5]['寺廟名稱'], '行天宮 & 測試', '實體字元要還原');
const t0 = compactTemple(recs[0]);
assert.deepEqual(Object.keys(t0).sort(), ['city', 'dist', 'god', 'lat', 'lng', 'name', 'religion'], '只留事實欄位，電話、負責人、地址不收');
assert.equal(t0.name, '臺北天后宮'); assert.equal(t0.city, '臺北市'); assert.equal(t0.dist, '萬華區');
assert.equal(compactTemple(recs[4]), null, '座標 0,0 要濾掉');
assert.deepEqual(splitArea('台北市中山區'), ['臺北市', '中山區']);
assert.deepEqual(splitArea('彰化縣鹿港鎮'), ['彰化縣', '鹿港鎮']);

assert.equal(groupOf('福德正神'), 'tudi'); assert.equal(groupOf('天上聖母'), 'mazu'); assert.equal(groupOf('觀世音菩薩'), 'buddha');
assert.equal(groupOf('關聖帝君'), 'guan'); assert.equal(groupOf('池府千歲'), 'wangye'); assert.equal(groupOf('保生大帝'), 'baosheng');
assert.equal(groupOf('玄天上帝'), 'xuantian'); assert.equal(groupOf('三山國王'), 'other');
assert.equal(new Set(GOD_GROUPS.map(g => g.id)).size, GOD_GROUPS.length);

const f = compactFestival({ 慶祭典名稱: '觀音佛祖誕辰', 宗教團體: '艋舺龍山寺', 日期: '農曆2月19日' });
assert.deepEqual(f.md, [2, 19]); assert.equal(f.solar, false);
assert.equal(compactFestival({ 慶祭典名稱: '建廟紀念', 宗教團體: 'X', 日期: '國曆10/10' }).solar, true);
assert.equal(compactFestival({ 慶祭典名稱: 'X', 宗教團體: 'Y', 日期: '不定期' }), null);

// 聖誕表：日期合法、沒有重複
for (const b of BIRTHDAYS) assert.ok(b.md[0] >= 1 && b.md[0] <= 12 && b.md[1] >= 1 && b.md[1] <= 30, b.name);
assert.equal(new Set(BIRTHDAYS.map(b => b.md.join('-') + b.name)).size, BIRTHDAYS.length);

// 整理程式：用範例 XML 跑一次（不連網），檢查輸出
const dir = mkdtempSync(join(tmpdir(), 'temples-'));
const out = join(dir, 'tw-temples.json');
execFileSync(process.execPath, ['scripts/fetch-temples.mjs', 'tests/fixtures/temples-sample.xml', 'tests/fixtures/festival-sample.xml'], { env: { ...process.env, TEMPLES_OUT: out, TEMPLES_MIN: '1' }, stdio: 'pipe' });
const doc = JSON.parse(readFileSync(out, 'utf8'));
assert.equal(doc.items.length, 5); assert.ok(doc.license.includes('政府資料開放授權'));
assert.ok(!JSON.stringify(doc).includes('02-0000') && !JSON.stringify(doc).includes('某某') && !JSON.stringify(doc).includes('成都路'), '個資與地址不可出現在輸出');
const all = expand(doc);
const tianhou = all.find(t => t.name === '臺北天后宮');
assert.deepEqual(tianhou.fests, [{ md: [3, 23], solar: false, name: '天上聖母聖誕' }]);
const daan = all.find(t => t.name === '福德宮' && t.city === '臺北市'), tainan = all.find(t => t.name === '福德宮' && t.city === '臺南市');
assert.equal(daan.fests.length, 1, '同名的廟依縣市對到正確那間'); assert.equal(tainan.fests.length, 0);
// 媽祖生：天后宮有登記；土地公生：大安福德宮有登記，臺南福德宮沒登記但主祀福德正神也算
assert.deepEqual(birthdaysOn(all, { month: 3, day: 23 }).temples.map(t => t.name), ['臺北天后宮']);
assert.deepEqual(birthdaysOn(all, { month: 2, day: 2 }).temples.map(t => t.city).sort(), ['臺北市', '臺南市']);
assert.equal(birthdaysOn(all, { month: 3, day: 23, leap: true }).temples.length, 0, '閏月不算');
assert.deepEqual(festivalNamesOn(birthdaysOn(all, { month: 2, day: 19 }).temples, { month: 2, day: 19 }), [['觀音佛祖誕辰', 1]]);
assert.equal(calendarCounts(all)[2][22], 1);
assert.equal(filterTemples(all, { text: '台北' }).length, 4, '「台」當「臺」搜尋');
assert.equal(filterTemples(all, { groups: new Set(['tudi']) }).length, 2);

// 已建置的正式資料（有的話）也檢查格式與個資
const real = 'public/data/temples/tw-temples.json';
if (existsSync(real)) {
  const d = JSON.parse(readFileSync(real, 'utf8'));
  assert.ok(d.items.length > 5000, '正式資料筆數太少');
  for (const r of d.items) assert.ok(r[7] > 21.7 && r[7] < 26.5 && r[6] > 118 && r[6] < 122.2);
}
const ov = JSON.parse(readFileSync('public/data/overlays.json', 'utf8')).overlays.find(o => o.kind === 'temple-points');
assert.ok(ov && ov.src === 'data/temples/tw-temples.json' && ov.license);
console.log(`temples ok（範例 ${all.length} 間${existsSync(real) ? '，正式資料已建置' : '，正式資料尚未建置'}）`);
