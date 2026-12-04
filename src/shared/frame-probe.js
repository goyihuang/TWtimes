// 每張畫面的面數、繪圖次數、毫秒（所有 3D 引擎共用，不必改各引擎）：
// 包住 WebGL 的 draw 呼叫累計三角面與次數，每次 requestAnimationFrame 開頭結算上一張。
// 新舊兩版 three.js（模組與 public/three.min.js）、後製多次繪圖、陰影都一起算到，量的是 GPU 真正收到的量。
// 只在 ?qa=1（畫面角落顯示，src/shared/scene-budget.js）或 tools/qa/scene-budget.mjs 量測時安裝，平常不影響效能。

const MODES = { 4: 1, 5: 1, 6: 1 };   // TRIANGLES、TRIANGLE_STRIP、TRIANGLE_FAN
const triCount = (mode, count, inst = 1) => !MODES[mode] ? 0 : (mode === 4 ? Math.floor(count / 3) : Math.max(0, count - 2)) * inst;

export function installFrameProbe(win = globalThis) {
  if (win.__frameProbe) return win.__frameProbe;
  const cur = { tris: 0, calls: 0 }, probe = { frames: [], last: null, keep: 240 };
  const wrap = (proto, name, f) => { const o = proto?.[name]; if (!o || o.__probed) return; const w = function (...a) { f(a); return o.apply(this, a); }; w.__probed = true; proto[name] = w; };
  for (const P of [win.WebGLRenderingContext?.prototype, win.WebGL2RenderingContext?.prototype]) {
    wrap(P, 'drawArrays', ([m, , n]) => { cur.calls++; cur.tris += triCount(m, n); });
    wrap(P, 'drawElements', ([m, n]) => { cur.calls++; cur.tris += triCount(m, n); });
    wrap(P, 'drawArraysInstanced', ([m, , n, k]) => { cur.calls++; cur.tris += triCount(m, n, k); });
    wrap(P, 'drawElementsInstanced', ([m, n, , , k]) => { cur.calls++; cur.tris += triCount(m, n, k); });
    wrap(P, 'drawRangeElements', ([m, , , n]) => { cur.calls++; cur.tris += triCount(m, n); });
  }
  // ANGLE_instanced_arrays（WebGL1 的 InstancedMesh）
  const getExt = win.WebGLRenderingContext?.prototype?.getExtension;
  if (getExt && !getExt.__probed) {
    const g = function (name) { const e = getExt.call(this, name); if (e && name === 'ANGLE_instanced_arrays' && !e.__probed) { wrap(e, 'drawArraysInstancedANGLE', ([m, , n, k]) => { cur.calls++; cur.tris += triCount(m, n, k); }); wrap(e, 'drawElementsInstancedANGLE', ([m, n, , , k]) => { cur.calls++; cur.tris += triCount(m, n, k); }); e.__probed = true; } return e; };
    g.__probed = true; win.WebGLRenderingContext.prototype.getExtension = g;
  }
  // 一張畫面＝兩次 rAF 之間；有畫東西的那幾張才記（引擎靜止時不畫，不算進中位數）
  let t0 = 0;
  const tick = t => {
    if (cur.calls) {
      const f = { tris: cur.tris, calls: cur.calls, ms: t0 ? t - t0 : null, t };
      probe.last = f; probe.frames.push(f); if (probe.frames.length > probe.keep) probe.frames.shift();
    }
    cur.tris = 0; cur.calls = 0; t0 = t;
    win.requestAnimationFrame(tick);
  };
  win.requestAnimationFrame(tick);
  probe.reset = () => { probe.frames.length = 0; probe.last = null; };
  return (win.__frameProbe = probe);
}

/** 最近幾張的摘要：面數、繪圖次數取最大（最重的那張），毫秒取中位數 */
export function summarize(frames, { last = 60, warmup = 2 } = {}) {
  // 前兩張常是載入時的預編譯、環境貼圖、陰影初始化（一張裡畫了好幾次），不算
  const fs = frames.slice(frames.length > warmup ? warmup : 0).slice(-last); if (!fs.length) return null;
  const ms = fs.map(f => f.ms).filter(x => x != null && x < 1000).sort((a, b) => a - b);
  return { tris: Math.max(...fs.map(f => f.tris)), calls: Math.max(...fs.map(f => f.calls)), frameMs: ms.length ? ms[ms.length >> 1] : null, n: fs.length };
}
export { triCount };
