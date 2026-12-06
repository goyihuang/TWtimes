// 3D 現場任務（src/shared/scene-games.js）：小遊戲搬進 3D 場景，完成度、蓋章、引導統一用 guide.js
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sceneTasks, progressOf, eraIndexOf } from '../src/shared/scene-games-logic.js';

const cfgAll = JSON.parse(readFileSync('public/data/scene-games.json', 'utf8'));
const wd = JSON.parse(readFileSync('public/data/wonders.json', 'utf8'));
for (const [place, cfg] of Object.entries(cfgAll.places)) {
  const lv = JSON.parse(readFileSync(`public/data/game/${cfg.level}.json`, 'utf8'));
  assert.equal(lv.place, place, `${cfg.level} 的 place 要是 ${place}`);
  const wonders = wd.places?.[place]?.stamps || [];
  const t = sceneTasks(lv, cfg, { wonders });
  assert.ok(t.length >= 3, place + ' 至少三個任務');
  for (const x of t) assert.ok(x.seal && x.seal.length === 1, `${x.id} 要有一個字的章`);
  assert.deepEqual(progressOf(t), { got: 0, total: t.length, all: false });
  // 找不同的「後」年代要在 3D 場景裡找得到（切年代用）
  const eraFile = `public/data/eras/${cfg.level}.json`;
  const eras = JSON.parse(readFileSync(eraFile, 'utf8')).eras;
  for (const d of lv.diffs) assert.ok(eraIndexOf(eras, d.to) >= 0, `${d.id} 的 ${d.to} 不在 ${eraFile}`);
  // 進度和時光走讀共用
  const done = Object.fromEntries(t.map(x => [x.id, 1]));
  assert.ok(progressOf(sceneTasks(lv, cfg, { done, wonders })).all);
  const stamps = Object.fromEntries(wonders.map(s => [s.id, { t: 1 }]));
  assert.ok(sceneTasks(lv, cfg, { stamps, wonders }).find(x => x.type === 'hunt').done, '章蓋齊＝找章完成');
}
assert.equal(eraIndexOf([{ id: '1930' }, { id: '2025', year: '當代' }], '當代'), 1);
assert.equal(eraIndexOf([{ id: '1930' }], '1800'), -1);

const ui = readFileSync('src/shared/scene-games.js', 'utf8');
assert.ok(/coach\(chip/.test(ui) && /flyInto\(/.test(ui), '提示貼在「現場任務」旁、完成時光點飛回');
assert.ok(/markDone\(/.test(ui) && /award\('g-'/.test(ui), '進度與章和時光走讀共用');
const panel = readFileSync('src/shared/scene-panel.js', 'utf8');
assert.ok(/mountSceneGames\(/.test(panel) && /sceneGames\?\.onEra\(i\)/.test(panel), '3D 面板要掛現場任務、切年代時通知');
assert.ok(/tw-stamp/.test(readFileSync('src/shared/stamps.js', 'utf8')), '蓋章要發 tw-stamp 事件');
assert.ok(/sg-layer/.test(readFileSync('src/shared/today-panel.js', 'utf8')), '今日任務提示要等現場任務收起');
console.log('scene-games ok');
