// 「今天」面板：節氣、農曆（含初一校正）、節日、今日一處、今日問答、紀錄（src/shared/today.js、lunar.js）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { termOf, lunarOf, lunarLabel, festivalsOn, nextFestival, dailyPick, dailyQuiz, markToday, loadToday, streak, addDays, ymdTW } from '../src/shared/today.js';
import { monthStart } from '../src/shared/lunar.js';

const data = JSON.parse(readFileSync('public/data/today.json', 'utf8'));
assert.equal(data.terms.length, 24); assert.equal(data.terms[0].name, '春分'); assert.equal(data.terms[21].name, '立春');
const T = d => data.terms[termOf(d).index].name;

// 節氣交節日（臺灣時間，中央氣象署公布的日期）
for (const [d, n] of [['2026-03-20', '春分'], ['2026-04-05', '清明'], ['2026-06-21', '夏至'], ['2026-12-07', '大雪'], ['2026-12-22', '冬至'], ['2027-02-04', '立春']]) {
  assert.equal(T(d), n, d); assert.equal(termOf(d).today, true, d + ' 交節');
  assert.equal(termOf(addDays(d, -1)).today, false);
}
assert.equal(T('2026-12-04'), '小雪'); assert.equal(termOf('2026-12-04').days, 3, '12/4 再 3 天大雪');

// 農曆：Intl 在 2027 春節差一天，要校正成 2/6
assert.deepEqual(lunarOf('2027-02-06'), { month: 1, leap: false, day: 1 });
assert.deepEqual(lunarOf('2027-02-05'), { month: 12, leap: false, day: 29 });
assert.deepEqual(lunarOf('2026-02-17'), { month: 1, leap: false, day: 1 });
assert.deepEqual(lunarOf('2026-09-25'), { month: 8, leap: false, day: 15 });
assert.equal(lunarOf('2025-08-01').leap, true, '2025 閏六月');
assert.equal(monthStart('2030-02-10'), '2030-02-03', '2030 春節 2/3');
assert.equal(lunarLabel({ month: 10, day: 26 }), '十月廿六');
assert.equal(lunarLabel({ month: 1, day: 1 }), '正月初一');
assert.equal(lunarLabel({ month: 6, day: 20, leap: true }), '閏六月二十');

// 節日
const F = d => festivalsOn(data.festivals, d).map(f => f.name);
assert.deepEqual(F('2027-02-05'), ['除夕']); assert.deepEqual(F('2027-02-06'), ['春節']);
assert.deepEqual(F('2026-02-16'), ['除夕'], '2026 臘月只有 29 天');
assert.ok(F('2026-06-19').includes('端午節')); assert.ok(F('2026-09-25').includes('中秋節'));
assert.deepEqual(F('2026-10-10'), ['國慶日']);
const nx = nextFestival(data.festivals, '2026-12-04');
assert.equal(nx.fest.name, '行憲紀念日'); assert.equal(nx.days, 21);
assert.equal(nextFestival(data.festivals, '2026-12-25').days, 0);

// 今日一處：同一天一樣、會換
const items = Array.from({ length: 50 }, (_, i) => ({ id: 'p' + i, href: '#' + i }));
assert.equal(dailyPick(items, '2026-12-04'), dailyPick(items, '2026-12-04'));
assert.ok(new Set(Array.from({ length: 10 }, (_, i) => dailyPick(items, addDays('2026-12-04', i)).id)).size > 5);
assert.equal(dailyPick([], '2026-12-04'), null);

// 今日問答：三選一、答案正確、選項不重複、三種題型輪流
const kinds = new Set();
for (let i = 0; i < 60; i++) {
  const d = addDays('2026-12-01', i), q = dailyQuiz(data, d); kinds.add(q.kind);
  assert.equal(q.options.length, 3, d); assert.equal(new Set(q.options).size, 3, d);
  assert.deepEqual(dailyQuiz(data, d), q, '同一天同一題');
  const right = q.options[q.answer];
  if (q.kind === 'lunar') assert.equal(right, lunarLabel(lunarOf(d)));
  if (q.kind === 'term') { const m = q.q.match(/「(.+)」/)[1], k = data.terms.findIndex(t => t.name === m); assert.equal(right, data.terms[(k + 1) % 24].name); }
  if (q.kind === 'fest') { const m = q.q.match(/「(.+)」/)[1], f = data.festivals.find(x => x.name === m); assert.equal(right, lunarLabel({ month: f.md[0], day: f.md[1] })); }
}
assert.equal(kinds.size, 3);

// 紀錄與連續天數
const mem = new Map(), store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
markToday('2026-12-02', { visit: true }, store); markToday('2026-12-03', { quiz: true, ok: false }, store);
assert.equal(streak(loadToday(store), '2026-12-04'), 2, '今天還沒做：從昨天算');
markToday('2026-12-04', { visit: true }, store);
assert.equal(streak(loadToday(store), '2026-12-04'), 3);
assert.equal(ymdTW(new Date('2026-12-03T17:00:00Z')), '2026-12-04', '臺灣時間跨日');
console.log('today ok（節氣、農曆校正、節日、今日一處、問答、連續天數）');
