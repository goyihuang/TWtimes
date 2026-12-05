// 首頁舊街景引擎（public/app.js：臺中驛三處、彰化、臺北車站五代、臺北城門、高雄、大稻埕）接上共用換裝行人。
//
// 舊引擎用 public/three.min.js（r160），所以先 useThree(window.THREE)，outfits／figure／crowd 建出來的東西才放得進它的場景。
// 舊腳本比這支早執行：public/pedestrians.js（街上行人）與 public/era-scene.js 的 crowd 圖項（年代人群）先建舊人形／色塊、
// 把路線排進 window.__twCrowdQueue；這支載入後一一接手——舊的收起，換成依年代穿衣服、會走路的素體行人。
// 年代：今世界＝現代；昔世界依目前年代（臺北車站第幾代、臺中驛時代、其他地點的昔年）換裝，切年代時重新挑衣服。
// 年代人群（era-scene crowd）：名稱裡的年份（crowd-1923、town-1891）決定服裝；points＝站著看熱鬧、rect＝在範圍內走動。
import { useThree } from './three-ns.js';
import { createCrowd, loadWardrobe, setCrowdWeather } from './crowd.js';
import { crowdLooks } from './outfits.js';

const year4 = v => { const m = String(v ?? '').match(/(1[5-9]\d\d|20\d\d)/); return m ? m[1] : null; };
/** 年份 → crowd 的 era（1970 以後算現代，1970 年代混一半戰後） */
export function eraOfYear(y) {
  if (y == null || y === 'now' || y === 'today') return 'now';
  const n = +y; if (!Number.isFinite(n)) return 'now';
  if (n >= 1980) return 'now'; if (n >= 1970) return '1970';
  return String(n);
}
/** 舊引擎昔世界目前的年份 */
function pastYear() {
  const s = window.streetAtlas; if (!s) return '1930';
  if (s.isTaipei) return year4(window.TAIPEI_GENERATIONS?.[s.tpPast - 1]?.year) || '1941';
  if (s.isTc) { const e = s.eraScene?.eras?.[s.tcEra]; const y = year4(e?.year); if (y) return y; }
  return year4(s.pastYear?.()) || '1930';
}
/** 年代人群所在群組的年份（群組名「大稻埕 crowd-1923」「臺北城 town-1891」「… crowd-today」） */
export function eraOfGroup(g, it) {
  if (it?.era) return eraOfYear(year4(it.era) || it.era);
  for (let o = g; o; o = o.parent) {
    const name = o.name || ''; if (/today|now|當代/.test(name)) return 'now';
    const y = year4(name.split(' ').pop()); if (y) return eraOfYear(y);
  }
  return 'now';
}
const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };

let wardrobe = null;
const crowds = [];   // { crowd, era: () => string, cur, seed, group, last }
function redress(c) {
  const want = c.era(); if (want === c.cur) return;
  c.cur = want;
  const go = () => { if (c.cur === want) c.crowd.dress(crowdLooks(want, wardrobe, c.crowd.count, c.seed)); };
  if (wardrobe) go(); else loadWardrobe().then(w => { wardrobe = w; go(); });
}
function step(c, t) {
  const dt = c.last == null ? 0.016 : Math.max(0, Math.min(0.1, t - c.last)); c.last = t;
  if (!shown(c.crowd.group)) return;
  redress(c); setCrowdWeather(window.streetAtlas?.weather); c.crowd.update(dt);
}

/** 接手 public/pedestrians.js 的一群行人 */
function ped(api) {
  const { spec } = api; if (!spec || api.twCrowd) return;
  const routes = spec.routes.map(R => ({ pts: [R.a, R.b], y: R.y, width: 1.6, n: R.n }));
  const spots = spec.waits.map(W => ({ x: W.x, z: W.z, y: W.y, yaw: W.yaw }));
  const count = spec.routes.reduce((s, R) => s + R.n, 0);
  const seed = (spec.modern ? 31 : 17) + (spec.city || '').length * 7;
  const era = spec.modern ? () => 'now' : () => eraOfYear(pastYear());
  const crowd = createCrowd({ routes, spots, count, seed, era: era(), idle: 0 });
  if (!crowd.count) return;
  for (const o of api.group.children) o.visible = false;   // 舊人形（一區一個 SkinnedMesh）收起
  crowd.group.name = '換裝行人'; api.group.add(crowd.group);
  const c = { crowd, era, cur: era(), seed }; crowds.push(c); api.twCrowd = crowd;
  api.update = t => step(c, Number.isFinite(t) ? t : 0);
}

/** 接手 era-scene.js 的 crowd 圖項（rect 範圍內走動，points 站著） */
function era(g, it, blobs, pts) {
  const era0 = eraOfGroup(g, it), y = it.y || 0;
  let seed = (it.seed ?? 7) * 31 + 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let opt;
  if (it.points) {
    // 沿街看熱鬧：大致面向這群人的中心（街道中間），加一點亂數
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    opt = { spots: pts.map(([x, z]) => ({ x, z, y, yaw: Math.atan2(cx - x, cz - z) + (rnd() - 0.5) * 1.2 })) };
  } else {
    const [ax, az] = it.rect.at, [w, d] = it.rect.size;
    opt = { zones: [{ x0: ax - w / 2, x1: ax + w / 2, z0: az - d / 2, z1: az + d / 2, y }], count: it.count ?? 40, idle: 0.3 };
  }
  // 人多的年代人群（看熱鬧的人潮動輒上百人）不投影：影子要再畫一次全部的人，遠看又幾乎看不出來
  const n = it.points ? pts.length : it.count ?? 40;
  const crowd = createCrowd({ ...opt, seed: it.seed ?? 7, era: era0, shadows: n <= 40 });
  if (!crowd.count) return;
  for (const b of blobs) { g.remove(b); b.dispose?.(); }
  crowd.group.name = '年代人群'; g.add(crowd.group);
  crowds.push({ crowd, era: () => era0, cur: era0, seed: it.seed ?? 7 });
}

/** legacy-bridge.js 呼叫：換成舊版 three、接手已排隊的行人，之後新建的直接接手 */
export function installLegacyCrowd() {
  if (!window.THREE || window.twCrowd) return;
  useThree(window.THREE);
  window.twCrowd = { ped, era };
  // 年代人群：app.js 每次畫行人時呼叫 eraSceneTick → 這裡（街上行人由各自的 update 驅動）
  window.twCrowdTick = t => { for (const c of crowds) if (!c.crowd.group.parent?.userData?.isPedestrianCrowd) step(c, t); };
  for (const [kind, ...args] of window.__twCrowdQueue || []) { try { window.twCrowd[kind](...args); } catch (err) { console.warn('換裝行人接手失敗', err); } }
  window.__twCrowdQueue = [];
  window.streetAtlas?.redraw?.();
  return crowds;
}
