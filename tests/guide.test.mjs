// 全站統一引導（src/shared/guide.js）：今日任務提示改用 coach 貼在「今天」按鈕旁，不再在畫面左下另做浮卡
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const g = readFileSync('src/shared/guide.js', 'utf8');
for (const f of ['export function coach', 'export function flyInto', 'export function pulse']) assert.ok(g.includes(f), '少了 ' + f);
assert.ok(/prefers-reduced-motion/.test(g), '減少動態時不飛光點');
const tp = readFileSync('src/shared/today-panel.js', 'utf8');
assert.ok(/coach\(btn,/.test(tp), '今日任務提示要貼在今天按鈕旁');
assert.ok(!/td-nudge/.test(tp), '舊的左下提醒卡要拿掉');
assert.ok(/--td-p/.test(tp) && /flyInto\(from/.test(tp), '今天按鈕有完成度環、答對時光點飛進印');
console.log('guide ok');
