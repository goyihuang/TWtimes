// 場景品質關卡（src/shared/scene-qa.js）：穿插、浮空、陷入、面數與繪圖預算；年代場景資料檔逐年代實際蓋一次檢查
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hull2d, sat2d, penetration2d, rectHull, findClashes, findFloatSink, checkScene, globMatch, budgetFor, budgetCheck, median, describe, DEFAULT_BUDGET } from '../src/shared/scene-qa.js';
import { eraSceneSolids, eraFiles, expand } from '../tools/qa/era-solids.mjs';
import { qaRules, qaConfig } from '../tools/qa/scene-qa-rules.mjs';
import { passed } from '../src/buildings/library.js';

// ── 幾何 ──
assert.equal(hull2d([[0, 0], [2, 0], [1, 1], [2, 2], [0, 2], [1, 0.5]]).length, 4, '凸包去掉內部點');
const A = rectHull([0, 0], 4, 4), B = rectHull([3, 0], 4, 4), C = rectHull([10, 0], 4, 4);
assert(Math.abs(penetration2d(A, B) - 1) < 1e-9, '插進去 1 m');
assert.equal(penetration2d(A, C), 0);
assert(Math.abs(sat2d(A, C) + 6) < 1e-9, '分開 6 m 回傳負值');
// 轉 45° 的方塊：外接框會重疊，但真正形狀沒有碰到
const D = rectHull([4.6, 4.6], 4, 4, Math.PI / 4);
assert.equal(penetration2d(A, D), 0, '用真正輪廓，不是外接框');

// ── 穿插 ──
const box = (id, at, w, d, y0, y1, extra = {}) => ({ id, label: id, hull: rectHull(at, w, d), y0, y1, ...extra });
let f = findClashes([box('屋', [0, 0], 10, 10, 0, 8), box('車', [4.5, 0], 4, 2, 0, 1.5), box('樹', [20, 0], 1, 1, 0, 5)]);
assert.equal(f.length, 1); assert.equal(f[0].kind, 'clash'); assert.match(describe(f[0]), /互相插進去 2 m/);
assert.equal(findClashes([box('屋', [0, 0], 10, 10, 0, 8), box('招牌', [0, 0], 2, 2, 9, 10)]).length, 0, '高度沒重疊不算');
assert.equal(findClashes([box('牆', [0, 0], 10, 10, 0, 8, { owner: 1 }), box('屋頂', [0, 0], 11, 11, 7, 10, { owner: 1 })]).length, 0, '同一棟的零件不互比');
assert.equal(findClashes([box('人', [5.1, 0], 0.4, 0.4, 0, 1.7, { tol: 0.3 }), box('屋', [0, 0], 10, 10, 0, 8)]).length, 0, '行人擦到牆邊不算');
assert.equal(findClashes([box('城牆', [0, 0], 40, 4, 0, 6), box('城門', [0, 0], 12, 10, 0, 12)], { allow: [['城牆', '城門']] }).length, 0, 'allow');
// 同一對圖項只報一次
f = findClashes([box('牆1', [0, 0], 10, 2, 0, 5, { owner: 'w' }), box('牆2', [10, 0], 10, 2, 0, 5, { owner: 'w' }), box('門', [5, 0], 12, 6, 0, 8, { owner: 'g' })]);
assert.equal(f.length, 1);

// ── 浮空、陷入 ──
f = findFloatSink([box('箱', [0, 0], 1, 1, 1.3, 1.9), box('月台', [5, 0], 4, 4, 0, 0.7)]);
assert.deepEqual(f.map(x => x.kind), ['float'], '什麼都沒碰到的箱子浮空');
assert.equal(findFloatSink([box('箱', [0, 0], 1, 1, 0.7, 1.3), box('月台', [0, 0], 4, 4, 0, 0.7)]).length, 0, '放在月台上不算');
assert.equal(findFloatSink([box('招牌', [5.1, 0], 0.2, 1.2, 6, 9), box('屋', [0, 0], 10, 10, 0, 12)]).length, 0, '掛在牆上不算');
f = findFloatSink([box('屋身', [0, 0], 10, 10, 0, 8), box('屋頂', [0, 0], 11, 11, 8.6, 11)]);
assert.equal(f.length, 1, '屋頂和屋身之間空 0.6 m → 屋頂浮空'); assert.match(describe(f[0]), /浮在空中 8\.6 m/);
f = findFloatSink([box('橋面', [0, 0], 8, 10, -0.6, 0.6)]);
assert.equal(f[0].kind, 'sink');
assert.equal(findFloatSink([box('橋面', [0, 0], 8, 10, -0.6, 0.6, { underground: true })]).length, 0);
assert(globMatch('*·model:tpe-gate-*', 'gates-qing·model:tpe-gate-beimen') && !globMatch('ramp·box', 'ramp·boxes'));

// known：不擋但列出
const r = checkScene([box('a·building', [0, 0], 6, 6, 0, 9), box('b·building', [4, 0], 6, 6, 0, 9)], { known: [{ a: 'a·building', b: 'b·building', why: '等目視' }] });
assert.equal(r.errors.length, 0); assert.equal(r.known.length, 1); assert.equal(r.known[0].why, '等目視');

// ── 巢狀 repeat：位移要加進裡面每一件（臺中驛 2015 四座紅磚拱門原本全疊在站房中心） ──
const nested = expand([{ type: 'repeat', offsets: [[34, 36], [-38, 36]], item: [{ type: 'repeat', offsets: [[-8, 0], [8, 0]], item: [{ type: 'box', at: [0, 0], size: [1, 1, 1] }] }] }]);
assert.deepEqual(nested.map(i => i.at), [[26, 36], [42, 36], [-46, 36], [-30, 36]]);
const eraSrc = readFileSync(new URL('../public/era-scene.js', import.meta.url), 'utf8');
assert.match(eraSrc, /if \(it\.type === 'repeat'\) return \{ \.\.\.it, item:/, 'era-scene.js 的 shift 也要處理巢狀 repeat');

// ── 每份年代場景、每個年代都實際蓋一次：不能有穿插、浮空、陷入（allow／known 以外） ──
assert(qaConfig.eras && qaConfig.budget, 'scene-qa.json 要有 eras、budget');
let total = 0;
for (const id of eraFiles()) {
  const res = await eraSceneSolids(id), rule = qaRules(id);
  assert.deepEqual(res.skipped, [], `${id}：有圖項沒辦法量（${res.skipped.join('、')}）`);
  for (const e of res.eras) {
    const { errors, known, count } = checkScene(e.solids, rule);
    total += count;
    assert.deepEqual(errors.map(describe), [], `${id} ${e.year}：場景有穿插或浮空（node tools/qa/era-solids.mjs ${id} 看細節）`);
    for (const k of known) assert(k.why, '已知待修要寫原因');
  }
}
// 修過的問題不能再回來
const tc = await eraSceneSolids('taichung-station');
const arches = tc.eras.find(e => e.year === '2015').solids.filter(s => s.type === 'box' && s.y1 > 4 && s.y1 < 4.7);
assert(arches.some(s => s.hull.every(([x]) => x > 20)), '2015 紅磚拱門要在廣場上，不在站房中心');
const tw = readFileSync(new URL('../public/data/eras/taipei-walls.json', import.meta.url), 'utf8');
assert(JSON.parse(tw).groups['town-1977'].items.every(i => i.avoid?.length === 3), '1977 街屋避開忠孝橋引道');

// ── 預算 ──
assert.deepEqual(budgetFor({}, 'x'), DEFAULT_BUDGET);
assert.equal(budgetFor({ default: { tris: 9 }, scenes: { a: { calls: 5 } } }, 'a').calls, 5);
for (const [k, v] of Object.entries(qaConfig.budget.scenes || {})) for (const n of ['tris', 'calls', 'frameMs']) if (v[n] != null) assert(v[n] > 0, `${k} 的 ${n} 預算要是正數`);
const bud = { tris: 1000, calls: 100, frameMs: 33 };
assert(passed(budgetCheck({ tris: 500, calls: 50, frameMs: 16 }, bud)));
assert.equal(budgetCheck({ tris: 900, calls: 50 }, bud)[0].ok, 'warn', '超過八成提醒');
assert(!passed(budgetCheck({ tris: 1200, calls: 50 }, bud)), '超過預算擋下');
assert.equal(median([30, 10, 20, NaN]), 20);
console.log(`scene-qa：${eraFiles().length} 份年代場景、共 ${total.toLocaleString('en')} 件逐年代檢查通過`);

// 每張量測（frame-probe）：三角面計數與摘要；?qa=1 入口
const { triCount, summarize } = await import('../src/shared/frame-probe.js');
assert.equal(triCount(4, 300), 100); assert.equal(triCount(5, 10), 8); assert.equal(triCount(1, 100), 0, '線段不算面'); assert.equal(triCount(4, 36, 50), 600, 'InstancedMesh 乘上分身數');
assert.deepEqual(summarize([{ tris: 5, calls: 2, ms: 20 }, { tris: 9, calls: 1, ms: 40 }, { tris: 7, calls: 3, ms: 30 }], { warmup: 0 }), { tris: 9, calls: 3, frameMs: 30, n: 3 });
assert.equal(summarize([{ tris: 9e7, calls: 900, ms: 9000 }, { tris: 9e7, calls: 900, ms: 900 }, { tris: 5, calls: 2, ms: 20 }]).tris, 5, '載入時的前兩張不算');
assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /has\('qa'\)\)import\('\.\/src\/shared\/scene-budget\.js'\)/, '3D 頁 ?qa=1 掛上效能預算');
console.log('scene-qa 量測 ok');
