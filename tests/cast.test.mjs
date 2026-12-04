// 影片固定主角（public/data/cast.json、src/shared/cast.js）＋片場角色配方
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { validateCast, leadRecipe, leadRef, parseLeadRef, looksOf, leadChoices, isPast, periodOfYear, autoLook } from '../src/shared/cast.js';

const wardrobe = JSON.parse(readFileSync('public/data/wardrobe.json', 'utf8'));
const cast = JSON.parse(readFileSync('public/data/cast.json', 'utf8'));
assert.deepEqual(validateCast(cast, wardrobe), []);
assert.ok(cast.leads.length >= 7, '七位固定主角');

// 參考圖：在、夠小
for (const l of cast.leads) for (const f of [l.ref, ...(l.refs || []), ...l.looks.map(k => k.ref).filter(Boolean)]) {
  assert.ok(existsSync('public/' + f), `缺 public/${f}`);
  assert.ok(statSync('public/' + f).size < 150_000, `public/${f} 太大`);
}

// 小臺：主要女主角，預設「依場景年代自動換裝」，也保留穿越版（現代制服）
const xt = cast.leads[0];
assert.equal(xt.id, 'xiaotai'); assert.equal(xt.looks[0].id, 'auto'); assert.ok(xt.looks.some(k => k.id === 'uniform')); assert.ok(xt.traveler);
assert.equal(periodOfYear(wardrobe, '1937'), 'jp-war'); assert.equal(periodOfYear(wardrobe, '1965'), 'postwar'); assert.equal(periodOfYear(wardrobe, '2026'), 'today'); assert.equal(periodOfYear(wardrobe, ''), '');
assert.equal(autoLook(wardrobe, xt, '1936'), 'w-schoolgirl-sailor');
assert.equal(autoLook(wardrobe, xt, '1955'), 'w-postwar-schoolgirl');
assert.equal(autoLook(wardrobe, xt, '2026'), 'uniform');
assert.equal(autoLook(wardrobe, xt, '1650'), 'uniform', '沒有對應年代的學生服就穿越版');
const a36 = leadRecipe(cast, wardrobe, 'xiaotai', 'auto', 'zh', { year: '1936' });
assert.ok(a36.includes('水手服') && a36.includes('鵝蛋臉') && !a36.includes('穿越'));
assert.ok(leadRecipe(cast, wardrobe, 'xiaotai', 'auto', 'zh', { year: '1650' }).includes('穿越'), '荷西時期退回穿越版');
assert.ok(!leadRecipe(cast, wardrobe, 'xiaotai', 'auto', 'zh', { year: '2026' }).includes('穿越'));
const now = leadRecipe(cast, wardrobe, 'xiaotai', 'uniform', 'zh');
assert.ok(now.startsWith('小臺（十七歲臺灣女高中生）') && now.includes('深藍百褶短裙') && now.includes('同一張臉'));
assert.ok(!now.includes('穿越'), '現代場景不加穿越句');
const past = leadRecipe(cast, wardrobe, 'xiaotai', 'uniform', 'zh', { past: true });
assert.ok(past.includes('穿越') && !past.includes('沒有現代物品'), '舊年代：穿越者句，不能寫「沒有現代物品」');
const pastEn = leadRecipe(cast, wardrobe, 'xiaotai', 'uniform', 'en', { past: true });
assert.ok(pastEn.startsWith('Xiaotai, a 17-year-old') && pastEn.includes('time traveler'));
// 換穿衣櫥服裝：臉不變、服裝與髮型換成那個年代，加史實句
const sailor = leadRecipe(cast, wardrobe, 'xiaotai', 'w-schoolgirl-sailor', 'zh', { past: true });
assert.ok(sailor.includes('鵝蛋臉') && sailor.includes('水手服') && sailor.includes('日治中期') && sailor.endsWith('沒有現代物品。') && !sailor.includes('穿越'));
// 自己的年代造型
const qp = leadRecipe(cast, wardrobe, 'aya', 'qipao-1935', 'en');
assert.ok(qp.includes('qipao') && qp.includes('1915–1937') && qp.includes('finger-waved'));
assert.equal(leadRecipe(cast, wardrobe, 'nobody', 'x'), '');
assert.equal(leadRecipe(cast, wardrobe, 'xiaotai', 'w-nope'), '');

// 每鏡代號
assert.deepEqual(parseLeadRef(leadRef('lin-mother', 'w-teacher-qipao')), { lead: 'lin-mother', look: 'w-teacher-qipao' });
assert.equal(parseLeadRef('schoolgirl-sailor'), null);
for (const g of leadChoices(cast, wardrobe)) for (const o of g.options) assert.match(o.value, /^[\w-]{1,40}$/, '要符合片場 cast 格式');
assert.equal(looksOf(cast, wardrobe, xt).length, xt.looks.length + wardrobe.personas.length);
assert.ok(isPast('1936') && !isPast('2026') && !isPast(''));

// 片場接上
const main = readFileSync('src/studio/main.js', 'utf8');
assert.ok(main.includes('data/cast.json') && main.includes('leadRecipe'));
assert.ok(readFileSync('src/studio/recipe.js', 'utf8').includes('影片固定主角'));
assert.ok(readFileSync('src/studio/doc.js', 'utf8').includes('slice(0, 4)'));
console.log('cast ok');
