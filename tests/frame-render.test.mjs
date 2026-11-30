// 逐格算圖：虛擬時鐘、年代轉場位置、格數（node tests/frame-render.test.mjs）
import assert from 'node:assert/strict';
import { virtualClock, eraPosAt, frameCount, canFrameRender } from '../src/shared/frame-render.js';
import { movePose } from '../src/shared/clip.js';

// 年代轉場：頭尾停住、中間單調前進、可倒退、可跨多個年代
assert.equal(eraPosAt(0, 0, 3), 0);
assert.equal(eraPosAt(0.1, 0, 3), 0);
assert.equal(eraPosAt(0.9, 0, 3), 3);
assert.equal(eraPosAt(1, 2, 0), 0);
assert.ok(Math.abs(eraPosAt(0.5, 0, 2) - 1) < 1e-9);
let prev = -1; for (let t = 0; t <= 1; t += 0.01) { const p = eraPosAt(t, 0, 5); assert.ok(p >= prev - 1e-12); prev = p; }

assert.equal(frameCount(10, 30), 300);
assert.equal(frameCount(0, 30), 1);
assert.equal(typeof canFrameRender(), 'boolean');

// 推近／升空：距離倍率等比內插，頭尾數值不變
assert.ok(Math.abs(movePose('push', 1)[1] - 0.62) < 1e-9);
assert.ok(Math.abs(movePose('rise', 0)[1] - 0.75) < 1e-9 && Math.abs(movePose('rise', 1)[1] - 1.6) < 1e-9);

// 虛擬時鐘：接管 rAF 與時間，每格前進 1/fps，停止後還原並把未執行的回呼交回
{
  let realNow = 1000; const realQ = [];
  const w = { performance: { now: () => realNow }, requestAnimationFrame: cb => { realQ.push(cb); return realQ.length; }, cancelAnimationFrame() { } };
  const origRaf = w.requestAnimationFrame, origDate = Date.now;
  // 讓 yieldReal 立刻結束：真 rAF 立即呼叫
  w.requestAnimationFrame = cb => { realQ.push(cb); Promise.resolve().then(() => { const f = realQ.shift(); f && f(realNow); }); return 1; };
  const realRaf = w.requestAnimationFrame;
  const vc = virtualClock(25, w);
  const seen = [];
  const loop = t => { seen.push(t); if (seen.length < 4) w.requestAnimationFrame(loop); };
  w.requestAnimationFrame(loop);
  assert.equal(w.performance.now(), 1000);
  await vc.step(); await vc.step(); await vc.step();
  assert.deepEqual(seen, [1040, 1080, 1120]);
  assert.equal(w.performance.now(), 1120);
  assert.equal(Date.now() - origDate() <= 120 + 5, true);
  const id = w.requestAnimationFrame(() => { throw new Error('canceled should not run'); }); w.cancelAnimationFrame(id);
  vc.stop();
  assert.equal(w.requestAnimationFrame, realRaf);
  assert.equal(w.performance.now(), 1000);
  assert.ok(Math.abs(Date.now() - origDate()) < 50);
  await new Promise(r => setTimeout(r, 0));
  assert.equal(seen.length, 4, '停止後場景迴圈交回真正的 rAF 繼續跑');
  void origRaf;
}
console.log('frame-render ok');
