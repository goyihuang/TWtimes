// 側欄分區、快捷鍵表、品質關卡設定（迭代三第二輪）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const panel = readFileSync('src/shared/scene-panel.js', 'utf8');
for (const sec of ['studio', 'wonders', 'evidence', 'keys']) assert.ok(panel.includes(`data-sec="${sec}"`), `側欄缺「${sec}」區`);
// 原本的元素 id 都還在（引擎與其他模組靠 id 找）
for (const id of ['shot', 'mm', 'weather', 'hour', 'tnWalk', 'compare', 'share', 'cleanView', 'spWonders', 'spParams', 'spToggles', 'spLinks', 'spStudio', 'evTable', 'status']) assert.ok(panel.includes(`id="${id}"`), `側欄少了 #${id}`);
// 快捷鍵表要和程式一致：表上列的單鍵，程式裡要真的有處理
const sc = readFileSync('src/shared/shortcuts.js', 'utf8');
const code = ['src/shared/scene-panel.js', 'src/shared/scene-switcher.js', 'src/shared/story.js'].map(f => readFileSync(f, 'utf8')).join('\n');
for (const k of ["'['", "']'", "'p'", "'h'", "'k'", "'Escape'"]) assert.ok(code.includes(`e.key === ${k}`), `快捷鍵 ${k} 在程式裡找不到`);
assert.ok(/\['\?', '開啟這張快捷鍵表'\]/.test(sc));
// 品質關卡：工作流程與工具都在
const wf = readFileSync('.github/workflows/scene-qa.yml', 'utf8');
assert.ok(wf.includes('tools/qa/scene-check.mjs') && wf.includes('--quick'));
console.log('panel ok');
