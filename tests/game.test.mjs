// 時光走讀（game.html）：關卡資料、點擊判定、今日任務、存檔（docs/game.md）
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { hitSpot, validateLevel, taskList, today, loadSave, markDone, streak, score, eraLabel } from '../src/game/logic.js';

const D = JSON.parse(readFileSync('public/data/game/taichung-station.json', 'utf8'));
assert.deepEqual(validateLevel(D), [], '臺中驛關卡資料有錯');
for (const df of D.diffs) for (const f of [df.fromImg, df.toImg]) assert.ok(existsSync('public/' + f), '缺圖 ' + f);
for (const y of D.postcard.eras) assert.ok(existsSync(`public/compare/${D.id}/${y}-plaza.jpg`), '明信片缺圖 ' + y);
// 3D 找章用的地點要在 wonders.json 有印章
const W = JSON.parse(readFileSync('public/data/wonders.json', 'utf8'));
assert.ok(W.places[D.hunt.place]?.stamps?.length >= 1, 'wonders.json 沒有 ' + D.hunt.place + ' 的印章');

// 點擊判定：每個框的中心都點得到自己（重疊時取最小的框）
for (const df of D.diffs) for (const s of df.spots) {
  const [l, t, w, h] = s.rect;
  assert.equal(hitSpot(df.spots, l + w / 2, t + h / 2)?.id, s.id, `${df.id}.${s.id} 的中心點不到自己`);
}
assert.equal(hitSpot(D.diffs[0].spots, 0.5, 0.1), null, '天空不該算找到');

// 壞資料會被抓出來
assert.ok(validateLevel({ id: 'x', name: 'x', diffs: [{ id: 'd', fromImg: 'a', toImg: 'b', spots: [{ id: 's', rect: [0.9, 0, 0.5, 0.1], say: 'x' }] }] }).length >= 2);
assert.ok(validateLevel({ id: 'x', name: 'x', guides: [], quiz: { host: 'nobody', pass: 1, items: [{ q: 'q', options: ['a'], answer: 3 }] } }).length >= 3);

// 今日任務：同一天相同、資料裡一定挑得到
const a = today(D, new Date(2026, 11, 3)), b = today(D, new Date(2026, 11, 3, 23));
assert.deepEqual(a, b, '同一天的今日任務要一樣');
assert.ok(taskList(D).some(t => t.id === a.task.id));
const seen = new Set(); for (let i = 1; i <= 28; i++) seen.add(today(D, new Date(2026, 1, i)).task.id);
assert.ok(seen.size >= 3, '一個月內今日任務應該會輪到不同任務');

// 存檔與連續天數
const mem = new Map(), store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
assert.equal(markDone('tc-quiz', { store, daily: '20261202' }), true);
assert.equal(markDone('tc-quiz', { store, daily: '20261203' }), false, '同一個任務第二次不算新完成');
assert.deepEqual(Object.keys(loadSave(store).days), ['20261202', '20261203']);
assert.equal(streak(loadSave(store).days, new Date(2026, 11, 3)), 2);
assert.equal(streak(loadSave(store).days, new Date(2026, 11, 4)), 2, '今天還沒做，從昨天往回算');
assert.equal(streak(loadSave(store).days, new Date(2026, 11, 6)), 0);
assert.deepEqual(loadSave({ getItem: () => '{壞掉' }), { done: {}, days: {} });

assert.equal(score(D.quiz.items, D.quiz.items.map(x => x.answer)), D.quiz.items.length);
assert.equal(eraLabel('1930'), '1930 年代'); assert.equal(eraLabel('2015'), '2015 年'); assert.equal(eraLabel('2025'), '今天');

// 頁面與建置
const html = readFileSync('game.html', 'utf8');
assert.ok(html.includes('game.webmanifest') && existsSync('public/game.webmanifest'), '要能加到主畫面');
assert.ok(readFileSync('vite.config.js', 'utf8').includes("'game.html'"), 'vite 沒有建置 game.html');
assert.ok(readFileSync('index.html', 'utf8').includes('./game.html'), '首頁頁尾要有入口');
console.log('game ok');
import './game-yokai.test.mjs';   // 夜巡伏魔
import './game-invites.test.mjs';   // 遊戲邀請
