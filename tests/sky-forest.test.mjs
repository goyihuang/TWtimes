// 真實日照與星空（src/world/astro.js）、星表（public/data/sky/stars.json）、山林與天象導覽資料
import fs from 'fs';
import { julianDay, sky, toHorizon, dirOf, doyOf, dateOfDoy, fmtMD, todayTW } from '../src/world/astro.js';
const assert = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1 } else console.log('ok', m) };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const TPE = [25.04, 121.51];

// 儒略日：J2000.0 = 2000-01-01 12:00 UT = 臺灣 20:00
assert(near(julianDay('2000-01-01', 20), 2451545, 1e-6), '儒略日 J2000');
// 太陽：夏至正午幾乎在頭頂（北回歸線附近），冬至正午高度約 90 − 25 − 23.4 ≈ 41.5°
const sSum = sky('2026-06-21', 12, ...TPE).sun, sWin = sky('2026-12-21', 12, ...TPE).sun;
assert(sSum.alt > 86 && sSum.alt < 90, `夏至正午太陽高度 ${sSum.alt.toFixed(1)}°`);
assert(near(sWin.alt, 41.5, 0.6) && near(sWin.az, 180, 6), `冬至正午太陽高度 ${sWin.alt.toFixed(1)}°、方位 ${sWin.az.toFixed(0)}°`);
// 日出日落：春分前後早上 6 點太陽約在正東地平線
const eq = sky('2026-03-20', 6.0, ...TPE).sun;
assert(near(eq.az, 90, 4) && near(eq.alt, 0, 3), `春分 6 點太陽在東方地平線（方位 ${eq.az.toFixed(0)}°、高度 ${eq.alt.toFixed(1)}°）`);
assert(sky('2026-07-01', 0, ...TPE).sun.alt < -40, '半夜太陽在地平線下');
// 月相：2026-03-03 是月全食（滿月）、2026-03-19 新月
assert(sky('2026-03-03', 19.5, ...TPE).illum > 0.99, '2026-03-03 滿月');
assert(sky('2026-03-19', 9.5, ...TPE).illum < 0.01, '2026-03-19 新月');
// 中秋（2026-09-25）傍晚月亮在東方升起
const mf = sky('2026-09-25', 18.3, ...TPE).moon;
assert(mf.alt > 5 && mf.az > 80 && mf.az < 130, `中秋傍晚月亮在東方（方位 ${mf.az.toFixed(0)}°、高度 ${mf.alt.toFixed(1)}°）`);
// 地平座標：北極星（赤緯 89.26°）高度約等於緯度
const lst = sky('2026-01-01', 21, ...TPE).lst, pol = toHorizon(37.95, 89.26, TPE[0], lst);
assert(near(pol.alt, TPE[0], 1) && (pol.az < 2 || pol.az > 358), `北極星高度 ${pol.alt.toFixed(1)}° ≈ 緯度`);
// 方向向量：x 東、y 上、−z 北
const dE = dirOf(90, 0), dN = dirOf(0, 0), dU = dirOf(0, 90);
assert(near(dE[0], 1, 1e-9) && near(dN[2], -1, 1e-9) && near(dU[1], 1, 1e-9), '方位 → 世界座標（東 +x、北 −z、上 +y）');
// 日期滑桿
assert(doyOf('2026-01-01') === 1 && doyOf('2026-12-31') === 365 && dateOfDoy(32) === '2026-02-01', '一年中的第幾天');
assert(fmtMD('2026-09-25') === '9 月 25 日' && /^\d{4}-\d{2}-\d{2}$/.test(todayTW()), '日期格式');

// 星表：約五千顆、[ra, dec, mag, bv] 扁平陣列、天狼星最亮
const st = JSON.parse(fs.readFileSync(new URL('../public/data/sky/stars.json', import.meta.url)));
const S = st.stars, n = S.length / 4;
assert(n > 4000 && n < 9000 && S.length % 4 === 0, `星表 ${n} 顆`);
let bi = 0; for (let i = 0; i < n; i++) if (S[i * 4 + 2] < S[bi * 4 + 2]) bi = i;
assert(near(S[bi * 4], 101.29, 0.5) && near(S[bi * 4 + 1], -16.72, 0.5), '最亮的是天狼星（赤經 101.3°、赤緯 −16.7°）');
assert(/BSD/.test(st.source), '星表標出處與授權');

// 導覽資料：每站的日期、雲海欄位格式
const idx = JSON.parse(fs.readFileSync(new URL('../public/data/tours/index.json', import.meta.url)));
assert(idx.tours.includes('sky-forest'), '山林與天象導覽在清單裡');
for (const id of idx.tours) {
  const t = JSON.parse(fs.readFileSync(new URL(`../public/data/tours/${id}.json`, import.meta.url)));
  const bad = t.stops.filter(s => (s.date != null && !/^\d{4}-\d{2}-\d{2}$/.test(s.date)) || (s.cs != null && !(s.cs >= 0 && s.cs <= 3500)));
  assert(!bad.length, `${id}：日期、雲海欄位格式正確`);
}
