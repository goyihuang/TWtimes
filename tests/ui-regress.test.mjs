// 防止樣式名稱再撞名：景點切換列（scene-switcher）用 ss-，今昔數字卡（scene-stats）用 sst-
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const stats = readFileSync(new URL('../src/shared/scene-stats.js', import.meta.url), 'utf8');
const panelCss = readFileSync(new URL('../src/shared/scene-panel.css', import.meta.url), 'utf8');
assert.doesNotMatch(stats, /class="ss-/, '數字卡不能用 ss- 開頭（會套到景點切換列）');
assert.doesNotMatch(panelCss, /\.ss-(bar|block|stack|legend)\b/, 'scene-panel.css 不能定義 ss- 樣式');
const sw = readFileSync(new URL('../src/shared/scene-switcher.css', import.meta.url), 'utf8');
assert.match(sw, /body\.pl-open\{padding-left/, '寬螢幕抽屜要推開頁面');
console.log('ui-regress ok');
