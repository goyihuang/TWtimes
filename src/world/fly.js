// 鏡頭飛行：用 GSAP 時間軸補間「焦點、距離、俯角、方位」。
// 兩地相隔遠時先拉高再落下（弧線），距離用對數內插，所以從全臺俯瞰飛到街區也是等速感。
// 使用者一拖曳或滾輪就中斷，不搶鏡頭。prefers-reduced-motion 時直接切過去。
import { gsap } from 'gsap';

const lerp = (a, b, k) => a + (b - a) * k;
/** 兩個鏡位之間第 k（0–1）點的鏡位；v = { x, z, d, pt, hd }（世界座標公尺、距離公尺、俯角度、方位度） */
export function arcView(a, b, k) {
  const span = Math.hypot(b.x - a.x, b.z - a.z);
  const la = Math.log(Math.max(1, a.d)), lb = Math.log(Math.max(1, b.d));
  // 弧頂：至少能同時看到起訖兩點（約為兩地距離的 1.1 倍），沒有比兩端高就不拉
  const top = Math.log(Math.max(1, span * 1.1)), bump = Math.max(0, top - Math.max(la, lb));
  const s = Math.sin(Math.PI * k);
  const dh = ((b.hd - a.hd) % 360 + 540) % 360 - 180;
  return {
    x: lerp(a.x, b.x, k), z: lerp(a.z, b.z, k),
    d: Math.exp(lerp(la, lb, k) + bump * s),
    pt: lerp(a.pt, b.pt, k) + (bump > 0.3 ? (60 - lerp(a.pt, b.pt, k)) * 0.5 * s : 0),
    hd: a.hd + dh * k,
  };
}
/** 飛行秒數：依距離倍率與水平距離，0.8–4.5 秒 */
export function flySeconds(a, b) {
  const span = Math.hypot(b.x - a.x, b.z - a.z), zoom = Math.abs(Math.log(b.d / a.d));
  return Math.min(4.5, Math.max(0.8, 0.9 + zoom * 0.25 + Math.log10(1 + span / 500) * 0.7));
}

/**
 * getView(): 目前鏡位；setView(v)：套用鏡位；canvas：使用者操作就中斷
 * 回傳 fly(target, { seconds, onDone }) → Promise；stop()；busy
 */
export function createFlyer({ getView, setView, canvas }) {
  let tween = null;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function stop() { if (tween) { tween.kill(); tween = null; } }
  if (canvas) { canvas.addEventListener('pointerdown', stop); canvas.addEventListener('wheel', stop, { passive: true }); }
  function fly(b, { seconds, ease = 'power2.inOut' } = {}) {
    stop();
    const a = getView();
    if (reduce) { setView(b); return Promise.resolve(true); }
    const p = { k: 0 };
    return new Promise(res => {
      tween = gsap.to(p, {
        k: 1, duration: seconds ?? flySeconds(a, b), ease,
        onUpdate: () => setView(arcView(a, b, p.k)),
        onComplete: () => { tween = null; res(true); },
        onInterrupt: () => res(false),
      });
    });
  }
  return { fly, stop, get busy() { return !!tween; } };
}
