// 天文：依日期、臺灣時間、經緯度算太陽與月亮的方位、高度，以及月相、恆星時（純函式，Node 可測）。
// 太陽：NOAA 太陽位置算法（誤差約 0.01°）；月亮：Meeus《天文算法》第 47 章取主要週期項（誤差約 0.3°，畫面上足夠）。
// 座標慣例與全臺立體地景相同：x 朝東、y 朝上、−z 朝北；方位角 az 由北往東量。
const D = Math.PI / 180;
const norm360 = a => ((a % 360) + 360) % 360;

/** 日期 'YYYY-MM-DD' 與臺灣時間（小時，可帶小數）→ 儒略日（UT） */
export function julianDay(date, hourTW, tz = 8) {
  const [Y, M, Dd] = String(date).split('-').map(Number);
  let y = Y, m = M; if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + Dd + B - 1524.5 + (hourTW - tz) / 24;
}
/** 格林威治平恆星時（度） */
export function gmst(jd) { const t = (jd - 2451545) / 36525; return norm360(280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * t * t - t * t * t / 38710000); }

/** 赤經、赤緯（度）→ 地平座標 { az, alt }（度） */
export function toHorizon(ra, dec, lat, lst) {
  const H = (lst - ra) * D, d = dec * D, p = lat * D;
  const sinAlt = Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(H);
  const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const az = Math.atan2(-Math.cos(d) * Math.sin(H), Math.sin(d) * Math.cos(p) - Math.cos(d) * Math.cos(H) * Math.sin(p));
  return { az: norm360(az / D), alt: alt / D };
}
/** 方位、高度 → 世界座標單位向量 [x, y, z] */
export const dirOf = (az, alt) => { const A = az * D, E = alt * D; return [Math.sin(A) * Math.cos(E), Math.sin(E), -Math.cos(A) * Math.cos(E)]; };

/** 太陽赤經、赤緯（度） */
export function sunRaDec(jd) {
  const t = (jd - 2451545) / 36525;
  const L0 = norm360(280.46646 + t * (36000.76983 + t * 0.0003032)), M = (357.52911 + t * (35999.05029 - 0.0001537 * t)) * D;
  const C = Math.sin(M) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(2 * M) * (0.019993 - 0.000101 * t) + Math.sin(3 * M) * 0.000289;
  const om = (125.04 - 1934.136 * t) * D, lam = (L0 + C - 0.00569 - 0.00478 * Math.sin(om)) * D;
  const eps = (23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om)) * D;
  return { ra: norm360(Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)) / D), dec: Math.asin(Math.sin(eps) * Math.sin(lam)) / D, lon: lam / D };
}
/** 月亮赤經、赤緯（度）與黃經（度） */
export function moonRaDec(jd) {
  const t = (jd - 2451545) / 36525;
  const Lp = norm360(218.3164477 + 481267.88123421 * t), Dm = norm360(297.8501921 + 445267.1114034 * t), M = norm360(357.5291092 + 35999.0502909 * t);
  const Mp = norm360(134.9633964 + 477198.8675055 * t), F = norm360(93.272095 + 483202.0175233 * t);
  const s = (a, b, c, d, k) => k * Math.sin((a * Dm + b * M + c * Mp + d * F) * D);
  const lon = Lp + (s(0, 0, 1, 0, 6288774) + s(2, 0, -1, 0, 1274027) + s(2, 0, 0, 0, 658314) + s(0, 0, 2, 0, 213618) + s(0, 1, 0, 0, -185116) + s(0, 0, 0, 2, -114332)
    + s(2, 0, -2, 0, 58793) + s(2, -1, -1, 0, 57066) + s(2, 0, 1, 0, 53322) + s(2, -1, 0, 0, 45758) + s(0, 1, -1, 0, -40923) + s(1, 0, 0, 0, -34720) + s(0, 1, 1, 0, -30383)) / 1e6;
  const lat = (s(0, 0, 0, 1, 5128122) + s(0, 0, 1, 1, 280602) + s(0, 0, 1, -1, 277693) + s(2, 0, 0, -1, 173237) + s(2, 0, -1, 1, 55413) + s(2, 0, -1, -1, 46271) + s(2, 0, 0, 1, 32573)) / 1e6;
  const eps = 23.4392911 * D, l = lon * D, b = lat * D;
  const ra = Math.atan2(Math.sin(l) * Math.cos(eps) - Math.tan(b) * Math.sin(eps), Math.cos(l));
  const dec = Math.asin(Math.sin(b) * Math.cos(eps) + Math.cos(b) * Math.sin(eps) * Math.sin(l));
  return { ra: norm360(ra / D), dec: dec / D, lon: norm360(lon) };
}

/**
 * 某地某時的天空：sun / moon 的 { az, alt, v:[x,y,z] }、月亮受光比例 illum（0 新月–1 滿月）、
 * 月相角 phase（0 新月、180 滿月，度）、本地恆星時 lst（度）
 */
export function sky(date, hourTW, lat, lng) {
  const jd = julianDay(date, hourTW), lst = norm360(gmst(jd) + lng);
  const S = sunRaDec(jd), Mo = moonRaDec(jd);
  const sun = toHorizon(S.ra, S.dec, lat, lst), moon = toHorizon(Mo.ra, Mo.dec, lat, lst);
  const phase = norm360(Mo.lon - S.lon), illum = (1 - Math.cos(phase * D)) / 2;
  return { jd, lst, sun: { ...sun, v: dirOf(sun.az, sun.alt) }, moon: { ...moon, v: dirOf(moon.az, moon.alt) }, phase, illum };
}

/** 今天（臺灣時間）的 'YYYY-MM-DD' */
export function todayTW(now = Date.now()) { return new Date(now + 8 * 3600e3).toISOString().slice(0, 10); }
/** 一年中的第幾天 ↔ 日期（用於「日期」滑桿；年份固定用 2026，只影響太陽、月亮，不影響年代） */
export function doyOf(date) { const [y, m, d] = date.split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 864e5) + 1; }
export function dateOfDoy(doy, year = 2026) { return new Date(Date.UTC(year, 0, 1) + (doy - 1) * 864e5).toISOString().slice(0, 10); }
export const fmtMD = date => { const [, m, d] = date.split('-').map(Number); return `${m} 月 ${d} 日`; };
