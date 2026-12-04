// 農曆（臺灣時間）：月份用瀏覽器內建 Intl 農曆，每月「初一是哪一天」用自己算的朔（新月）時刻校正。
// 原因：Intl（ICU）的農曆在朔接近午夜時會差一天，例如 2027 春節實際是 2/6（朔在 2/6 23:56），ICU 給 2/7。
// 朔：Meeus《天文算法》第 49 章（誤差約一分鐘），ΔT 取 70 秒；初一＝朔所在的臺灣（UTC+8）日期。
const D = Math.PI / 180;
const ymdOfJD = jd => new Date((jd - 2440587.5) * 864e5).toISOString().slice(0, 10);
const jdOf = ymd => Date.parse(ymd + 'T00:00:00Z') / 864e5 + 2440587.5;

/** 第 k 個朔（k=0 約在 2000-01-06）的儒略日（UT） */
export function newMoonJD(k) {
  const T = k / 1236.85, T2 = T * T, T3 = T2 * T, T4 = T3 * T;
  const jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T2 - 0.00000015 * T3 + 0.00000000073 * T4;
  const E = 1 - 0.002516 * T - 0.0000074 * T2;
  const M = (2.5534 + 29.1053567 * k - 0.0000014 * T2 - 0.00000011 * T3) * D;
  const Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T2 + 0.00001238 * T3 - 0.000000058 * T4) * D;
  const F = (160.7108 + 390.67050284 * k - 0.0016118 * T2 - 0.00000227 * T3 + 0.000000011 * T4) * D;
  const Om = (124.7746 - 1.56375588 * k + 0.0020672 * T2 + 0.00000215 * T3) * D;
  const s = Math.sin;
  let c = -0.4072 * s(Mp) + 0.17241 * E * s(M) + 0.01608 * s(2 * Mp) + 0.01039 * s(2 * F) + 0.00739 * E * s(Mp - M)
    - 0.00514 * E * s(Mp + M) + 0.00208 * E * E * s(2 * M) - 0.00111 * s(Mp - 2 * F) - 0.00057 * s(Mp + 2 * F)
    + 0.00056 * E * s(2 * Mp + M) - 0.00042 * s(3 * Mp) + 0.00042 * E * s(M + 2 * F) + 0.00038 * E * s(M - 2 * F)
    - 0.00024 * E * s(2 * Mp - M) - 0.00017 * s(Om) - 0.00007 * s(Mp + 2 * M) + 0.00004 * s(2 * Mp - 2 * F)
    + 0.00004 * s(3 * M) + 0.00003 * s(Mp + M - 2 * F) + 0.00003 * s(2 * Mp + 2 * F) - 0.00003 * s(Mp + M + 2 * F)
    + 0.00003 * s(Mp - M + 2 * F) - 0.00002 * s(Mp - M - 2 * F) - 0.00002 * s(3 * Mp + M) + 0.00002 * s(4 * Mp);
  const A = [[299.77, 0.107408, 0.000325], [251.88, 0.016321, 0.000165], [251.83, 26.651886, 0.000164], [349.42, 36.412478, 0.000126],
    [84.66, 18.206239, 0.00011], [141.74, 53.303771, 0.000062], [207.14, 2.453732, 0.00006], [154.84, 7.30686, 0.000056],
    [34.52, 27.261239, 0.000047], [207.19, 0.121824, 0.000042], [291.34, 1.844379, 0.00004], [161.72, 24.198154, 0.000037],
    [239.56, 25.513099, 0.000035], [331.55, 3.592518, 0.000023]];
  A.forEach(([a, b, w], i) => { c += w * s((a + b * k - (i === 0 ? 0.009173 * T2 : 0)) * D); });
  return jde + c - 70 / 86400;
}
/** 第 k 個朔在臺灣的日期 */
export const newMoonDayTW = k => ymdOfJD(newMoonJD(k) + 8 / 24);

/** 這一天（臺灣日期 'YYYY-MM-DD'）所在農曆月的初一日期 */
export function monthStart(ymd) {
  const jd = jdOf(ymd);
  let k = Math.floor((jd - 2451550.1) / 29.530588861) + 1;
  while (newMoonDayTW(k) > ymd) k--;
  return newMoonDayTW(k);
}

const intlMD = date => {
  const parts = new Intl.DateTimeFormat('en-u-ca-chinese', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric' }).formatToParts(date);
  const m = parts.find(p => p.type === 'month')?.value || '';
  return { month: parseInt(m, 10), leap: /bis/.test(m) };
};
/** 臺灣日期 → 農曆 { month, day, leap } */
export function lunarOfYMD(ymd) {
  const start = monthStart(ymd);
  const day = Math.round(jdOf(ymd) - jdOf(start)) + 1;
  // 月份在月中問 Intl（避開初一前後差一天的問題）
  const mid = new Date(Date.parse(start + 'T12:00:00+08:00') + 14 * 864e5);
  return { ...intlMD(mid), day };
}
