// 遊戲邀請（src/game/invites.js）：3D 街景、年代記、圖鑑、首頁邀人玩時光走讀（docs/game.md「到處都能玩到」）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveInvite, inviteHref, parseGameHash, inviteState, todayMission, streak } from '../src/game/invites.js';
import { dailyLuck } from '../src/shared/seed.js';

const J = f => JSON.parse(readFileSync(f, 'utf8'));
const inv = J('public/data/game/invites.json'), yokai = J('public/data/game/yokai-taipei.json');
const B = new Set(J('public/data/buildings.json').buildings.map(b => b.id)), S = new Set(J('public/data/chronicle.json').stories.map(s => s.id));
const spirits = new Set(yokai.spirits.map(s => s.id));

// 每一筆邀請都解得開、鬼存在、建物與故事 id 都在網站資料裡
for (const [table, keys] of [['places', null], ['buildings', B], ['stories', S]]) for (const [k, v] of Object.entries(inv[table])) {
  if (keys) assert.ok(keys.has(k), `${table}.${k} 不在網站資料裡`);
  if (typeof v === 'string') assert.ok(inv.places[v], `${table}.${k} 指向不存在的 places.${v}`);
  const e = resolveInvite(inv, { [table === 'places' ? 'place' : table === 'buildings' ? 'building' : 'story']: k });
  assert.ok(e && e.line, `${table}.${k} 解不開或缺台詞`);
  if (e.game === 'yokai') assert.ok(spirits.has(e.at), `${table}.${k} 的鬼 ${e.at} 不在 yokai-taipei.json`);
  else assert.equal(e.game, 'taichung');
}
for (const s of yokai.spirits) assert.ok(s.where, s.id + ' 缺 where（任務標題用）');
assert.equal(resolveInvite(inv, { place: 'nowhere' }), null);
assert.equal(inviteHref(resolveInvite(inv, { building: 'taipei-beimen' })), './game.html#yokai&at=beimen');
assert.deepEqual(parseGameHash('#yokai&at=beimen'), { mode: 'yokai', at: 'beimen' });
assert.deepEqual(parseGameHash('#yokai'), { mode: 'yokai', at: null });
assert.equal(parseGameHash('').mode, '');

// 現況
const e = resolveInvite(inv, { place: 'beimen' });
assert.equal(inviteState(e, yokai, {}).caught, false);
assert.equal(inviteState(e, yokai, { caught: { beimen: 1 } }).left, yokai.spirits.length - 1);

// 今日任務：同一天一樣、完成條件、連續天數
const d = new Date(2026, 11, 6, 20), luck = dailyLuck(d);
const m1 = todayMission({ inv, yokai, date: d }), m2 = todayMission({ inv, yokai, date: new Date(2026, 11, 6, 9) });
assert.equal(m1.id, m2.id, '同一天的任務要一樣');
assert.equal(m1.done, false);
const kinds = new Set(); for (let i = 1; i <= 40; i++) kinds.add(todayMission({ inv, yokai, date: new Date(2026, 0, i) }).id.split('-')[0] + (todayMission({ inv, yokai, date: new Date(2026, 0, i) }).id === 'yk-street' ? 's' : ''));
assert.ok(kinds.size >= 3, '任務要有地點鬼、街頭鬼、臺中驛幾種');
// 讓它完成
let done = null;
for (let i = 1; i <= 60 && !done; i++) { const dd = new Date(2026, 0, i, 21), m = todayMission({ inv, yokai, date: dd }); if (m.id.startsWith('yk-') && m.id !== 'yk-street') done = { dd, m }; }
const caughtToday = { [done.m.id.slice(3)]: done.dd.getTime() };
assert.equal(todayMission({ inv, yokai, ysave: { caught: caughtToday }, date: done.dd }).id === done.m.id, false, '收過的鬼不會再被挑成任務');
const street = Object.fromEntries(['st-01', 'st-02', 'st-03'].map(id => [id, d.getTime()]));
for (let i = 1; i <= 60; i++) { const dd = new Date(2026, 1, i, 21), m = todayMission({ inv, yokai, ysave: { caught: Object.fromEntries(Object.keys(street).map(k => [k, dd.getTime()])) }, date: dd }); if (m.id === 'yk-street') { assert.ok(m.done, '收滿 3 隻街頭鬼要算完成'); break; } }
for (let i = 1; i <= 60; i++) { const dd = new Date(2026, 2, i), m = todayMission({ inv, yokai, gsave: { days: { [dailyLuck(dd)]: 1 } }, date: dd }); if (m.id === 'tc-today') { assert.ok(m.done); break; } }
assert.equal(streak({ 20261204: 'a', 20261205: 'b', 20261206: 'c' }, d), 3);
assert.equal(streak({ 20261204: 'a', 20261205: 'b' }, d), 2, '今天還沒做，從昨天算');
assert.equal(streak({ 20261204: 'a' }, d), 0);
assert.equal(luck, '20261206');
console.log('game-invites tests passed');
