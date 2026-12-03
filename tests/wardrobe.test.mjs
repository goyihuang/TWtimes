// 臺灣年代衣櫥（wardrobe.html、src/shared/wardrobe.js、public/data/wardrobe.json）
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { recipe, shotPrompt, groupByPeriod, validate, periodOf } from '../src/shared/wardrobe.js';

const data = JSON.parse(readFileSync('public/data/wardrobe.json', 'utf8'));
assert.deepEqual(validate(data), []);
assert.equal(data.periods.length, 10, '衣櫥 10 格');
assert.ok(data.personas.length >= 30);

// 轉台影片：檔案在、夠小（每支 < 400 KB）、出處標明是 AI
const tts = data.personas.filter(p => p.turntable);
assert.ok(tts.length >= 20, '伸展台至少 20 位');
for (const p of tts) {
  for (const f of [p.turntable.video, p.turntable.poster]) {
    assert.ok(existsSync('public/' + f), `缺 public/${f}`);
    assert.ok(statSync('public/' + f).size < 400_000, `public/${f} 太大`);
  }
  assert.match(p.turntable.credit, /AI/);
}

// 角色配方
const w = data.personas.find(p => p.id === 'qing-sugar-worker');
const zh = recipe(data, w, 'zh'), en = recipe(data, w, 'en');
assert.ok(zh.startsWith('清領前中期（1683–1874）臺灣糖廍工人'));
assert.ok(zh.includes('辮子盤頭') && zh.endsWith('沒有現代物品。'));
assert.ok(!zh.includes('帶著無'), '配件寫「無」時不出現');
assert.ok(en.includes('sugar mill worker in Taiwan (1683–1874)') && en.endsWith('no modern items.'));
assert.ok(!recipe(data, w, 'en', { withSuffix: false }).includes('no modern items'));
const sp = shotPrompt(data, w, { lang: 'en', shot: 'medium shot', focal: 35.4, aspect: '9:16' });
assert.ok(sp.startsWith('medium shot, 35mm lens, 9:16 frame. young Han Chinese man'));
assert.equal(shotPrompt(data, w, { lang: 'zh' }), zh);
assert.ok(shotPrompt(data, w, { lang: 'en', aspect: '2.39' }).startsWith('2.39:1 frame.'));
assert.equal(periodOf(data, w).chronicle, 'qing');

// 年代格分組：每個開放的格至少 2 人
for (const g of groupByPeriod(data)) if (g.status !== 'soon') assert.ok(g.personas.length >= 2, `${g.id} 人物太少`);

// 年代格對得上年代記的時期
const chron = new Set(JSON.parse(readFileSync('public/data/chronicle.json', 'utf8')).periods.map(p => p.id));
for (const p of data.periods) assert.ok(chron.has(p.chronicle), `${p.id} 的年代記時期 ${p.chronicle} 不存在`);

// 驗證會抓錯
assert.ok(validate({ ...data, personas: [{ ...w, palette: ['red'] }] }).length);

// 頁面：有進入點、在 build 清單、片場有角色配方
const html = readFileSync('wardrobe.html', 'utf8');
assert.ok(html.includes('src/wardrobe/main.js') && html.includes('data-support'));
assert.ok(readFileSync('vite.config.js', 'utf8').includes("'wardrobe.html'"));
assert.ok(readFileSync('src/studio/main.js', 'utf8').includes('mountRecipe'));
assert.ok(readFileSync('src/shared/zukan.js', 'utf8').includes('./wardrobe.html'), '衣櫥要在圖鑑分頁列裡');
console.log('wardrobe ok');
