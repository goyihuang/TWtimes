// 3D 繪圖節流：看不到就暫停、卡頓降解析度、順了升回（src/shared/render-governor.js）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nextRatio, governRenderer, MIN_RATIO } from '../src/shared/render-governor.js';
assert.equal(nextRatio({ ratio: 1.75, max: 1.75, avgMs: 50 }), 1.5, '卡頓降一階');
assert.equal(nextRatio({ ratio: 0.75, max: 1.75, avgMs: 80 }), MIN_RATIO, '不低於下限');
assert.equal(nextRatio({ ratio: 1, max: 1.75, avgMs: 12, fastStreak: 4 }), 1.25, '順很久升一階');
assert.equal(nextRatio({ ratio: 1, max: 1.75, avgMs: 12, fastStreak: 1 }), 1, '順一下還不升');
assert.equal(nextRatio({ ratio: 1.75, max: 1.75, avgMs: 10, fastStreak: 9 }), 1.75, '不超過原本設定');
assert.equal(nextRatio({ ratio: 1.5, max: 1.75, avgMs: 28 }), 1.5, '普通就不動');

// 假的 renderer：看不到時不呼叫場景的繪圖函式
let io; const win = { document: { body: { classList: { contains: () => false } } }, location: { search: '' }, navigator: {}, IntersectionObserver: class { constructor(cb) { io = cb; } observe() { } } };
let loop = null, pr = 1.5, resized = 0; const r = { domElement: {}, getPixelRatio: () => pr, setPixelRatio: v => { pr = v; }, setAnimationLoop: fn => { loop = fn; } };
const st = governRenderer(r, { resize: () => resized++, win });
let drawn = 0; r.setAnimationLoop(() => drawn++);
loop(16); loop(32); assert.equal(drawn, 2);
io([{ isIntersecting: false }]); loop(48); loop(64); assert.equal(drawn, 2, '捲出畫面就不畫'); assert.equal(st.paused, 2);
io([{ isIntersecting: true }]); let t = 100; for (let i = 0; i < 95; i++) loop(t += 60);
assert.equal(pr, 1.25, '連續卡頓會降像素比'); assert.equal(resized, 1, '降了之後要重設畫布與後製大小');
assert.equal(governRenderer(r, { win }), st, '同一個 renderer 不重複包');
// 五個 3D 引擎都接上（臺南、彰化共用車站引擎）
for (const f of ['shared/station-engine.js', 'anping/main.js', 'streetscape/main.js', 'world/main.js', 'yuanshan/main.js']) assert.match(readFileSync(`src/${f}`, 'utf8'), /governRenderer\(/, f + ' 沒接上繪圖節流');
console.log('render-governor ok');
