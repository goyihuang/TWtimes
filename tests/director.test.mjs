// 用說的搭景：中文指令解析與套用（純函式）
import assert from 'node:assert/strict';
import { parseCommand, applyOps, cnNum, hourOf, eraOf, NOUNS, STAND_INS } from '../src/studio/director.js';
import { assetById, paramsOf } from '../src/studio/catalog.js';
import { TEMPLATES } from '../src/studio/templates.js';
import { emptyDoc } from '../src/studio/doc.js';
const ops = t => parseCommand(t).ops;
const one = t => { const o = ops(t); assert.equal(o.length, 1, t + ' → ' + JSON.stringify(o)); return o[0]; };

// 數字、時刻、年代
assert.equal(cnNum('三'), 3); assert.equal(cnNum('十二'), 12); assert.equal(cnNum('二十五'), 25); assert.equal(cnNum('兩'), 2); assert.equal(cnNum('7'), 7);
assert.equal(hourOf('下午三點半'), 15.5); assert.equal(hourOf('晚上八點'), 20); assert.equal(hourOf('20:30'), 20.5); assert.equal(hourOf('黃昏'), 17.9); assert.equal(hourOf('早上'), 9);
assert.equal(eraOf('日治時期'), 'japan'); assert.equal(eraOf('1966 年'), 'postwar'); assert.equal(eraOf('清末'), 'qing'); assert.equal(eraOf('隨便'), null);

// 每個名詞都對得到建物庫（依年代挑版本的也要）
for (const [, a] of NOUNS) for (const era of [null, 'qing', 'japan', 'postwar', 'now']) { const id = typeof a === 'function' ? a(era) : a; assert(assetById[id], '建物庫沒有 ' + id); }
assert(STAND_INS.length >= 5);

// 放東西
let o = one('在左邊放三棵椰子樹'); assert.deepEqual([o.op, o.asset, o.count, o.where], ['add', 'palm', 3, 'left']);
o = one('右邊一排日治街屋'); assert.equal(o.asset, 'shop-row'); assert.equal(o.params.era, 'old'); assert.equal(o.where, 'right');
o = one('放一座現代的臺北車站'); assert.equal(o.asset, 'taipei-station-5');
o = one('放清代的東門'); assert.equal(o.asset, 'gate-dongmen-qing');
o = one('在車站旁邊停兩台公車'); assert.equal(o.asset, 'bus'); assert.equal(o.count, 2); assert.equal(o.ref.asset, 'taichung-1917');
o = one('三棵椰子樹'); assert.equal(o.asset, 'palm');
assert.deepEqual(ops('放三棵樹和兩盞路燈').map(x => [x.asset, x.count]), [['tree', 3], ['lamp', 2]]);
o = one('放一座燈塔'); assert.equal(o.asset, 'block'); assert(o.standIn); assert.equal(o.params.h, 18);
const nope = parseCommand('放一隻恐龍'); assert.equal(nope.ops.length, 0); assert.match(nope.notes[0], /恐龍/);

// 環境、鏡頭、修改
assert.deepEqual(ops('改成黃昏下雨').map(x => x.hour ?? x.weather), [17.9, 'rain']);
assert.deepEqual(ops('下起雨來'), [{ op: 'env', weather: 'rain' }]);
assert.equal(ops('晚上八點起濃霧')[1].fog, 0.65);
assert.deepEqual(ops('地面換成柏油，範圍 2 公里'), [{ op: 'env', ground: 'asphalt' }, { op: 'env', groundSize: 2000 }]);
assert.deepEqual(one('鏡頭推軌 10 秒'), { op: 'camera', move: 'dolly', seconds: 10 });
assert.deepEqual(one('85mm 長鏡頭'), { op: 'lens', focal: 85 });
assert.deepEqual(one('刪掉所有人力車'), { op: 'remove', asset: 'rickshaw', label: '人力車', count: 0, standIn: undefined });
assert.deepEqual(one('改成五層樓'), { op: 'setSelected', params: { floors: 5 } });
assert.equal(one('換成府城北門範本').key, 'qing'); assert.equal(one('復原').op, 'undo'); assert.equal(one('清空').op, 'clear');
assert.equal(one('月臺放雨棚').asset, 'tainan-canopy', '「雨棚」不能被當成下雨');

// 套用：放在畫面裡、避開既有物件、朝向合理、不改原場景
const d0 = TEMPLATES.showa.make(), before = JSON.stringify(d0);
const frame = { center: [0, 0], dir: [0, -1] };
const r = applyOps(d0, ops('在車站旁邊停兩台公車，左邊放三棵椰子樹，黃昏下雨，刪掉所有人力車'), { frame, assetById, paramsOf });
assert.equal(JSON.stringify(d0), before, '不能改到原本的場景');
assert.equal(r.added.length, 5); assert.equal(r.doc.env.hour, 17.9); assert.equal(r.doc.env.weather, 'rain');
assert.equal(r.doc.items.filter(i => i.asset === 'rickshaw').length, 0);
const buses = r.doc.items.filter(i => i.asset === 'bus'); assert.equal(buses.length, 2);
for (const b of buses) assert(Math.hypot(b.at[0], b.at[1] + 78) < 60, '公車要在車站附近');
for (const p of r.doc.items.filter(i => r.added.includes(i.id) && i.asset === 'palm')) { assert(p.at[0] < 0, '左邊＝畫面左側（-X）'); assert.equal(p.yaw, 90, '朝向畫面中央'); }
for (const id of r.added) { const it = r.doc.items.find(i => i.id === id); assert(assetById[it.asset]); assert(Number.isFinite(it.at[0]) && Number.isFinite(it.at[1])); }
// 兩側：左右各一半、互相面對
const both = applyOps(emptyDoc(), ops('兩側放四盞路燈'), { frame, assetById, paramsOf });
assert.deepEqual(both.doc.items.map(i => Math.sign(i.at[0])).sort(), [-1, -1, 1, 1]);
// 替身留名字、刪除只刪同名替身
const li = applyOps(emptyDoc(), ops('放一座燈塔'), { frame, assetById, paramsOf }).doc;
assert.equal(li.items[0].name, '燈塔');
// 介面動作交回去
assert.deepEqual(applyOps(emptyDoc(), ops('鏡頭環繞'), { frame, assetById, paramsOf }).ui.map(u => u.op), ['camera']);
// 本機 AI：只接受乾淨的指令句，而且範例句都要能被規則解析
import('../src/studio/director-ai.js').then(({ cleanCommands, systemPrompt, AI_SCHEMA }) => {
  assert.deepEqual(cleanCommands('{"commands":["放日治的車站","下雨"]}'), ['放日治的車站', '下雨']);
  assert.deepEqual(cleanCommands('好的：{"commands":["<script>改成黃昏"]} 完成'), ['script改成黃昏']);
  assert.deepEqual(cleanCommands('壞掉的回覆'), []); assert.deepEqual(cleanCommands({ commands: [1, null, '放樹'] }), ['放樹']);
  assert.equal(cleanCommands({ commands: Array(20).fill('放樹') }).length, 8);
  const sp = systemPrompt(); assert.match(sp, /椰子樹/); assert.match(sp, /燈塔/); assert.equal(AI_SCHEMA.required[0], 'commands');
  for (const ex of sp.matchAll(/"commands":\[("[^\]]+)\]/g)) for (const c of JSON.parse('[' + ex[1] + ']')) { const r = parseCommand(c); assert(r.ops.length && !r.unknown.length, '範例指令要能解析：' + c + ' ' + JSON.stringify(r)); }
    console.log('director ok');
});
// 動態登記名詞（AI 生成模型）
import('../src/studio/director.js').then(({ registerNoun }) => { registerNoun('新竹車站', 'gen-hsinchu-station'); const o = parseCommand('在遠處放新竹車站').ops[0]; assert.equal(o.asset, 'gen-hsinchu-station'); assert.equal(o.where, 'far'); assert.equal(parseCommand('放車站').ops[0].asset, 'taichung-1917'); });
