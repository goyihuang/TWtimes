// 3D 場景偶遇泡泡（encounters.js）＋任務收納（quests.js）：隨機冒出、會消失、接下的任務收在「今天」
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateEncounters, eligible, resolveAnchor, seenToday, markSeen } from '../src/shared/encounters-logic.js';
import { addQuest, loadQuests, questDone, tidy, finishQuest, dropQuest } from '../src/shared/quests.js';

const J = f => JSON.parse(readFileSync(f, 'utf8'));
const cfg = J('public/data/encounters.json'), wd = J('public/data/wonders.json').places, sg = J('public/data/scene-games.json').places;
const levels = Object.fromEntries(Object.entries(sg).map(([p, c]) => [p, J(`public/data/game/${c.level}.json`)]));
const companions = J('public/data/game/companions.json').companions;
assert.deepEqual(validateEncounters(cfg, { wonders: wd, levels, companions }), []);
assert.ok(cfg.timing.life >= 10 && cfg.timing.life <= 40, '泡泡停留時間要短（會消失才有驚喜）');
// 位置
assert.deepEqual(resolveAnchor({ at: 'wonder:tc-clock', lift: 6 }, wd.station), [66, 22, 208.2]);
assert.deepEqual(resolveAnchor({ at: 'focus', lift: 10 }, {}, [1, 2, 3]), [1, 12, 3]);
assert.equal(resolveAnchor({ at: 'focus' }, {}, null), null);
// 誰可以冒
const cat = cfg.places.station.bubbles.find(b => b.id === 'tc-find-cat'), lan = cfg.places.station.bubbles.find(b => b.id === 'tc-find-lantern');
assert.ok(eligible(cat, { year: 2025 }));
assert.ok(!eligible(cat, { year: 2025, stamps: { 'tc-cat': 1 } }), '章蓋過就不冒');
assert.ok(!eligible(lan, { year: 2025 }), '燈籠只在日治時期');
assert.ok(!eligible(cat, { year: 2025, quests: [{ id: 'enc-tc-find-cat' }] }), '接過的任務不再冒');
assert.ok(!eligible(cat, { year: 2025, seen: { 'tc-find-cat': 1 } }), '今天點過不再冒');
const t60 = cfg.places.station.bubbles.find(b => b.id === 'tc-task-1960');
assert.ok(eligible(t60, { year: 1960 }) && !eligible(t60, { year: 1960, game: { 'tc-1930-1960': 1 } }));
// 今天點過
const mem = new Map(), store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
markSeen('a', store); assert.ok(seenToday(store).a); assert.deepEqual(seenToday(store, new Date(Date.now() + 2 * 864e5)), {});
// 任務收納
assert.ok(addQuest({ id: 'q1', stamp: 'tc-cat', title: '貓' }, { store }));
assert.ok(!addQuest({ id: 'q1', title: '貓' }, { store }), '同一個任務不重複');
addQuest({ id: 'q2', task: 'tc-quiz', title: '問答' }, { store });
assert.equal(loadQuests(store).length, 2);
assert.ok(questDone(loadQuests(store).find(q => q.id === 'q1'), { stamps: { 'tc-cat': {} } }), '蓋到章＝完成');
assert.ok(questDone(loadQuests(store).find(q => q.id === 'q2'), { game: { 'tc-quiz': 1 } }), '時光走讀完成＝完成');
const sorted = tidy(loadQuests(store), { stamps: { 'tc-cat': {} } });
assert.equal(sorted[0].id, 'q2', '未完成的排前面');
assert.equal(tidy([{ id: 'old', t: Date.now() - 20 * 864e5 }]).length, 0, '太久沒做的會清掉');
finishQuest('q2', { store }); assert.ok(loadQuests(store).find(q => q.id === 'q2').done);
dropQuest('q1', { store }); assert.equal(loadQuests(store).length, 1);
// 畫面接線
const enc = readFileSync('src/shared/encounters.js', 'utf8');
assert.ok(/coach\(c\.el/.test(enc) && /into/.test(enc) && /tdOpen/.test(enc), '提示卡貼在泡泡旁、收起飛進「今天」');
assert.ok(/timing\.life/.test(enc) && /Math\.random/.test(enc), '隨機出現、會消失');
assert.ok(/mountEncounters\(/.test(readFileSync('src/shared/scene-panel.js', 'utf8')));
const tp = readFileSync('src/shared/today-panel.js', 'utf8');
assert.ok(/td-inbox/.test(tp) && /tw-quests/.test(tp) && /td-scene/.test(tp), '今天面板有任務收納與各地現場任務');
assert.ok(/a\?\.onClick\?\.\(\); close\(\);/.test(readFileSync('src/shared/guide.js', 'utf8')), '提示卡的按鈕先做事再收起（收起時才知道飛去哪）');
console.log('encounters ok');
