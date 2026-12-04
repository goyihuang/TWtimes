// 時光走讀角色互動（src/game/bond.js、public/data/game/companions.json）
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { levelOf, progress, encounter, pickTalk, addPoints, dailyItem, giveGift, returnsFor, homeStage, validateCompanions, loadBond, saveBond, metToday } from '../src/game/bond.js';

const C = JSON.parse(readFileSync('public/data/game/companions.json', 'utf8'));
const L = JSON.parse(readFileSync('public/data/game/taichung-station.json', 'utf8'));
const cast = JSON.parse(readFileSync('public/data/cast.json', 'utf8'));
const videos = new Set(JSON.parse(readFileSync('public/data/videos.json', 'utf8')).videos.map(v => v.id));
assert.deepEqual(validateCompanions(C, { diffIds: L.diffs.map(d => d.id), castIds: cast.leads.map(l => l.id) }), []);
for (const c of C.companions) {
  for (const f of [c.stand, c.face, c.standPast].filter(Boolean)) { assert.ok(existsSync('public/' + f), '缺圖 ' + f); assert.ok(statSync('public/' + f).size < 60_000, f + ' 太大'); }
  for (const r of c.returns) assert.ok(videos.has(r.id), `${c.id} 回禮影片 ${r.id} 不在 videos.json`);
}
// 小臺未成年：只能是友情線
assert.equal(C.companions.find(c => c.id === 'xiaotai').bond, 'friend');
assert.ok(validateCompanions({ ...C, companions: [{ ...C.companions[0], bond: 'romance' }] }).some(e => e.includes('未成年')));

// 等級
assert.equal(levelOf(C, 0), 0); assert.equal(levelOf(C, 1), 1); assert.equal(levelOf(C, 8), 2); assert.equal(levelOf(C, 25), 3);
assert.equal(levelOf(C, 500), 3, '第一期最高 3 級');
assert.equal(progress(C, 500).next, null);
assert.ok(progress(C, 4).ratio > 0 && progress(C, 4).ratio < 1);

// 出沒：同一天一樣；一個月內兩人都會出現、也有沒出現的日子；地點都在資料裡
for (const c of C.companions) {
  assert.deepEqual(encounter(c, new Date(2026, 11, 5, 8)), encounter(c, new Date(2026, 11, 5, 22)));
  let seen = 0, miss = 0; for (let i = 1; i <= 30; i++) { const e = encounter(c, new Date(2026, 10, i)); e ? (seen++, assert.ok(c.spots.includes(e))) : miss++; }
  assert.ok(seen >= 5 && miss >= 1, `${c.id} 出沒機率不合理 ${seen}/${miss}`);
  assert.ok(pickTalk(c, 1)?.ask && pickTalk(c, 3)?.ask && pickTalk(c, 9)?.ask);
}

// 好感：每種一天只算一次
const mem = new Map(), store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
const s = loadBond(store), d1 = new Date(2026, 11, 5), d2 = new Date(2026, 11, 6);
assert.equal(addPoints(C, s, 'xiaotai', 'meet', { date: d1 }), 1);
assert.equal(addPoints(C, s, 'xiaotai', 'meet', { date: d1 }), 0, '同一天見面只算一次');
assert.ok(metToday(s, 'xiaotai', d1) && !metToday(s, 'xiaotai', d2));
assert.equal(addPoints(C, s, 'xiaotai', 'meet', { date: d2 }), 1);
// 背包：一天一件、完成任務另一件
const a = dailyItem(C, s, 'login', d1); assert.ok(a); assert.equal(dailyItem(C, s, 'login', d1), null);
const b = dailyItem(C, s, 'task', d1); assert.ok(b);
// 送禮：喜歡的加 4、一天一次、背包會少
const xt = C.companions[0]; s.bag.film = 2;
const g = giveGift(C, s, xt, 'film', d1); assert.deepEqual(g, { mood: 'liked', points: 4 }); assert.equal(s.bag.film, 1);
assert.equal(giveGift(C, s, xt, 'film', d1), null, '一天只能送一次');
assert.equal(giveGift(C, s, xt, 'nothing', d2), null, '背包沒有的東西不能送');
saveBond(s, store); assert.equal(loadBond(store).c.xiaotai.pts, 1 + 1 + 4);
// 解鎖
assert.equal(returnsFor(xt, 1).length, 0); assert.ok(returnsFor(xt, 3).length >= 2);
assert.equal(homeStage(xt, 2), null); assert.equal(homeStage(xt, 3).lv, 3);

// 畫面接上
const main = readFileSync('src/game/main.js', 'utf8');
assert.ok(main.includes('initCompanions') && main.includes('decorateDiff') && main.includes('onTaskDone'));
console.log('game-bond ok');
// 躲在找不同畫面裡時，不能蓋住小的不同處（大面積的路、草地除外）
for (const c of C.companions) for (const sp of c.spots.filter(x => x.where === 'diff')) {
  const df = L.diffs.find(d => d.id === sp.diff), w = sp.h * 0.4 * 9 / 16, box = [sp.x - w / 2, sp.y - sp.h, w, sp.h];
  for (const s of df.spots) {
    const [l, t, ww, hh] = s.rect; if (ww * hh > 0.05) continue;
    assert.ok(!(l < box[0] + box[2] && box[0] < l + ww && t < box[1] + box[3] && box[1] < t + hh), `${c.id} 在 ${sp.diff} 蓋住了 ${s.id}`);
  }
}
console.log('game-bond 位置 ok');
