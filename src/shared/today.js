// 「今天」：二十四節氣、農曆／國曆節日、今日一處、今日小任務（純函式，Node 可測；畫面在 today-panel.js）。
//   ‧ 節氣：太陽視黃經每 15° 一個節氣（0° 春分），用 world/astro.js 的太陽位置算，不需要對照表，年年自動正確
//   ‧ 農曆：lunar.js（Intl 農曆＋自算朔校正初一）
//   ‧ 今日一處、今日問答：用日期當種子（seed.js），同一天每個人看到的一樣，隔天換一個
//   ‧ 紀錄只存在這個瀏覽器（localStorage twtimes.today.v1）；答對問答蓋這個節氣的章（stamps.js，term-<節氣>），一年可集滿 24 枚
import { julianDay, sunRaDec } from '../world/astro.js';
import { lunarOfYMD } from './lunar.js';
import { makeRng } from './seed.js';

const norm360 = a => ((a % 360) + 360) % 360;
/** 臺灣當地日期 'YYYY-MM-DD' */
export const ymdTW = (d = new Date()) => new Date(d.getTime() + 8 * 3600e3).toISOString().slice(0, 10);
export const addDays = (ymd, n) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

/** 某天某時（臺灣時間）的太陽視黃經（度） */
export const sunLon = (ymd, hour = 12) => norm360(sunRaDec(julianDay(ymd, hour)).lon);
/** 黃經 → 節氣序號（0 春分、1 清明……23 驚蟄） */
export const termIndex = lon => Math.floor(norm360(lon) / 15) % 24;

/**
 * 這一天的節氣：{ index, today（今天交節）, next（下一個節氣序號）, days（再幾天交下一個節氣） }
 * 「今天交節」＝這一天之內太陽跨過 15° 的倍數（臺灣時間 0–24 時）
 */
export function termOf(ymd) {
  const a = termIndex(sunLon(ymd, 0)), b = termIndex(sunLon(ymd, 24));
  let days = 1; while (days < 20 && termIndex(sunLon(addDays(ymd, days), 24)) === b) days++;
  return { index: b, today: a !== b, next: (b + 1) % 24, days };
}

const MONTH = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
const NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
export function lunarDayName(d) {
  if (d <= 10) return '初' + NUM[d];
  if (d < 20) return '十' + NUM[d - 10];
  if (d === 20) return '二十';
  if (d < 30) return '廿' + NUM[d - 20];
  return '三十';
}
/** { month, day, leap } → 「十月廿五」「閏六月初一」 */
export const lunarLabel = ({ month, day, leap }) => `${leap ? '閏' : ''}${MONTH[month - 1]}月${lunarDayName(day)}`;
export const lunarOf = ymd => lunarOfYMD(ymd);

/** 這一天是不是這個節日 */
export function isFestival(f, ymd) {
  if (f.cal === 'gregory') { const [, m, d] = ymd.split('-').map(Number); return m === f.md[0] && d === f.md[1]; }
  if (f.md === 'eve') { const n = lunarOf(addDays(ymd, 1)); return n.month === 1 && n.day === 1 && !n.leap; }
  const l = lunarOf(ymd); return !l.leap && l.month === f.md[0] && l.day === f.md[1];
}
export const festivalsOn = (list, ymd) => list.filter(f => isFestival(f, ymd));
/** 從今天起（含今天）最近的節日：{ fest, days, ymd }；within 天內都沒有就 null */
export function nextFestival(list, ymd, within = 70) {
  for (let i = 0; i <= within; i++) { const d = addDays(ymd, i), hit = festivalsOn(list, d)[0]; if (hit) return { fest: hit, days: i, ymd: d }; }
  return null;
}

/** 今日一處：用日期種子從清單裡抽一處（同一天每個人一樣） */
export function dailyPick(items, ymd) {
  if (!items?.length) return null;
  return items[Math.floor(makeRng('today|' + ymd)() * items.length)];
}

const shuffle = (arr, rng) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pickOthers = (pool, answer, n, rng) => shuffle([...new Set(pool)].filter(x => x !== answer), rng).slice(0, n);

/**
 * 今日問答（三選一，題目由資料生成，答案一定正確）：{ kind, q, options, answer }
 * 題型：節氣順序、節日的農曆日期、今天的農曆日期
 */
export function dailyQuiz(data, ymd) {
  const rng = makeRng('quiz|' + ymd), terms = data.terms.map(t => t.name);
  const lunarFests = data.festivals.filter(f => f.cal === 'chinese' && Array.isArray(f.md));
  const kinds = ['term', 'fest', 'lunar'], kind = kinds[Math.round(Date.parse(ymd) / 864e5) % 3]; // 三種題型輪流
  let q, answer, others;
  if (kind === 'term') {
    const i = Math.floor(rng() * 24); answer = terms[(i + 1) % 24];
    q = `「${terms[i]}」的下一個節氣是？`; others = pickOthers(terms.filter((_, k) => k !== i), answer, 2, rng);
  } else if (kind === 'fest') {
    const f = lunarFests[Math.floor(rng() * lunarFests.length)], lab = x => lunarLabel({ month: x.md[0], day: x.md[1] });
    answer = lab(f); q = `「${f.name}」是農曆哪一天？`; others = pickOthers(lunarFests.map(lab), answer, 2, rng);
  } else {
    const l = lunarOf(ymd); answer = lunarLabel(l); q = '今天是農曆哪一天？';
    const near = [-1, 1].map(dm => ({ month: ((l.month - 1 + dm + 12) % 12) + 1, day: l.day })).concat([{ month: l.month, day: l.day > 15 ? l.day - 10 : l.day + 10 }]);
    others = pickOthers(near.map(lunarLabel), answer, 2, rng);
  }
  const options = shuffle([answer, ...others], rng);
  return { kind, q, options, answer: options.indexOf(answer) };
}

// ── 這個瀏覽器的紀錄 ──
const KEY = 'twtimes.today.v1';
export function loadToday(store = globalThis.localStorage) {
  try { const v = JSON.parse(store?.getItem(KEY) || '{}'); return v && typeof v.days === 'object' ? v : { days: {} }; } catch { return { days: {} }; }
}
/** 記一筆今天的進度（patch 例：{ visit: true }、{ quiz: 1, ok: true }）；只留最近 90 天 */
export function markToday(ymd, patch, store = globalThis.localStorage) {
  const all = loadToday(store); all.days[ymd] = { ...all.days[ymd], ...patch };
  const keep = Object.keys(all.days).sort().slice(-90); all.days = Object.fromEntries(keep.map(k => [k, all.days[k]]));
  try { store?.setItem(KEY, JSON.stringify(all)); } catch { }
  return all.days[ymd];
}
/** 連續幾天有來做任務（今天還沒做時，從昨天往回算） */
export function streak(all, ymd) {
  const done = d => { const r = all.days[d]; return !!(r && (r.visit || r.quiz)); };
  let d = done(ymd) ? ymd : addDays(ymd, -1), n = 0;
  while (done(d)) { n++; d = addDays(d, -1); }
  return n;
}
/** 節氣章的 id */
export const termStampId = name => 'term-' + name;
