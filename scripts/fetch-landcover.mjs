// 臺灣百年土地覆蓋（1904–2015）→ 網站用的小圖檔＋統計。
// 資料：Chen, Y.-Y. 等（中研院環境變遷研究中心），Taiwan land cover data，Zenodo 10.5281/zenodo.1256484，CC BY 4.0。
// 論文：Chen et al. 2019, Scientific Reports, https://doi.org/10.1038/s41598-019-40063-1（CC BY 4.0）
// 原檔是 500 m 格網（TWD97 投影）的 NetCDF，每年一檔；這裡重新取樣成經緯度等距格，存成調色盤 PNG（透明＝海或無資料）。
//
// 用法：
//   node scripts/fetch-landcover.mjs                 從 Zenodo 下載九個年份
//   node scripts/fetch-landcover.mjs a.nc b.nc ...   用已下載的檔案（檔名要含年份，例如 1904_500m_6PFT.nc）
//   --soft  下載失敗時沿用現有資料、不算失敗（給 GitHub Actions 用）
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { readNetCDF } from './lib/netcdf3.mjs';

export const YEARS = [1904, 1924, 1956, 1982, 1994, 2000, 2005, 2010, 2015];
// Zenodo 對沒有 User-Agent 的請求會回 403；兩個網址輪流試
const ZENODO = y => [`https://zenodo.org/api/records/1256484/files/${y}_500m_6PFT.nc/content`, `https://zenodo.org/records/1256484/files/${y}_500m_6PFT.nc?download=1`];
const UA = { 'User-Agent': 'twtimes-landcover/1.0 (+https://twtimes.pages.dev)', Accept: 'application/octet-stream,*/*' };
async function download(y) {
  let last = '';
  for (const u of ZENODO(y)) for (let k = 0; k < 3; k++) {
    try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(120000) }); if (r.ok) return new Uint8Array(await r.arrayBuffer()); last = `HTTP ${r.status}`; }
    catch (e) { last = e.message; }
    await new Promise(res => setTimeout(res, 2000 * (k + 1)));
  }
  throw new Error(`${y} 下載失敗 ${last}`);
}
const OUT = 'public/data/landcover';
// 原檔 LU_TYPE 代碼 → 調色盤索引（0 留給透明）
export const CLASSES = [
  { code: 1, id: 'forest', label: '森林', color: [52, 112, 64] },
  { code: 2, id: 'grass', label: '草地', color: [156, 186, 96] },
  { code: 4, id: 'farm', label: '農地', color: [226, 196, 92] },
  { code: 8, id: 'built', label: '建成區', color: [204, 58, 48] },
  { code: 13, id: 'water', label: '河湖水域', color: [58, 128, 204] },
  { code: 26, id: 'bare', label: '裸地', color: [168, 146, 124] },
];
const IDX = new Map(CLASSES.map((c, i) => [c.code, i + 1]));
const STEP = { lng: 0.005, lat: 0.0045 };   // 約 500 m

/** 以二次多項式擬合 (lng,lat) → 原格網的欄、列（原格網是 TWD97 投影的方格，在經緯度上略為彎曲） */
export function fitInverse(lng, lat, nx, ny, every = 5) {
  const rows = [], cs = [], rs = [];
  for (let j = 0; j < ny; j += every) for (let i = 0; i < nx; i += every) {
    const k = j * nx + i, x = lng[k], y = lat[k]; if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    rows.push(terms(x, y)); cs.push(i); rs.push(j);
  }
  const a = lstsq(rows, cs), b = lstsq(rows, rs);
  let err = 0; for (let n = 0; n < rows.length; n++) { const t = rows[n]; err = Math.max(err, Math.abs(dot(a, t) - cs[n]), Math.abs(dot(b, t) - rs[n])); }
  return { col: (x, y) => dot(a, terms(x, y)), row: (x, y) => dot(b, terms(x, y)), maxErr: err };
}
const X0 = 121, Y0 = 23.8;
const terms = (x, y) => { const u = x - X0, v = y - Y0; return [1, u, v, u * u, u * v, v * v]; };
const dot = (a, t) => a.reduce((s, v, i) => s + v * t[i], 0);
function lstsq(A, y) {
  const n = A[0].length, M = Array.from({ length: n }, () => new Array(n + 1).fill(0));
  for (let r = 0; r < A.length; r++) for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) M[i][j] += A[r][i] * A[r][j]; M[i][n] += A[r][i] * y[r]; }
  for (let i = 0; i < n; i++) {   // 高斯消去（部分主元）
    let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k;
    [M[i], M[p]] = [M[p], M[i]];
    for (let k = 0; k < n; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}

/** 讀一個年份的 NetCDF → { nx, ny, lng, lat, lu } */
export function readYear(buf) {
  const nc = readNetCDF(buf);
  const nx = nc.dims.find(d => d.name === 'lon').len, ny = nc.dims.find(d => d.name === 'lat').len;
  return { nx, ny, lng: nc.read('nav_lon').data, lat: nc.read('nav_lat').data, lu: nc.read('LU_TYPE').data };
}

/** 把所有年份重新取樣到同一個經緯度等距格 → { bounds, W, H, grids: {year: Uint8Array}, stats } */
export function resample(years, { step = STEP } = {}) {
  const g0 = years[0].data, fit = fitInverse(g0.lng, g0.lat, g0.nx, g0.ny);
  if (fit.maxErr > 0.6) throw new Error(`格網擬合誤差 ${fit.maxErr.toFixed(2)} 格，太大`);
  // 範圍：任一年份有資料的格子
  let w = 999, e = -999, s = 999, n = -999;
  for (const { data: d } of years) for (let k = 0; k < d.lu.length; k++) {
    if (!IDX.has(d.lu[k])) continue; const x = g0.lng[k], y = g0.lat[k];
    if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y;
  }
  const r4 = v => Math.round(v * 1e4) / 1e4;
  w = r4(w - step.lng); e = r4(e + step.lng); s = r4(s - step.lat); n = r4(n + step.lat);
  const W = Math.round((e - w) / step.lng), H = Math.round((n - s) / step.lat);
  e = r4(w + W * step.lng); n = r4(s + H * step.lat);
  // 每個輸出格對到原格網的哪一格（各年份共用）
  const map = new Int32Array(W * H).fill(-1);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = w + (i + 0.5) * step.lng, y = n - (j + 0.5) * step.lat;   // 第 0 列在北
    const c = Math.round(fit.col(x, y)), r = Math.round(fit.row(x, y));
    if (c >= 0 && c < g0.nx && r >= 0 && r < g0.ny) map[j * W + i] = r * g0.nx + c;
  }
  const grids = {}, stats = {};
  for (const { year, data: d } of years) {
    if (d.nx !== g0.nx || d.ny !== g0.ny) throw new Error(`${year} 格網大小不同`);
    const g = new Uint8Array(W * H); for (let k = 0; k < g.length; k++) { const m = map[k]; if (m >= 0) g[k] = IDX.get(d.lu[m]) || 0; }
    grids[year] = g;
    const cnt = {}; for (const c of CLASSES) cnt[c.id] = 0;
    for (const v of d.lu) { const i = IDX.get(v); if (i) cnt[CLASSES[i - 1].id]++; }
    stats[year] = Object.fromEntries(Object.entries(cnt).map(([k, v]) => [k, Math.round(v * 0.25)]));   // 一格 0.25 km²
  }
  return { bounds: { w, e, s, n }, W, H, grids, stats, fitErr: +fit.maxErr.toFixed(3) };
}

/** 調色盤 PNG（色彩型態 3，tRNS 讓索引 0 透明） */
export function palettePNG(W, H, idx) {
  const pal = [[0, 0, 0], ...CLASSES.map(c => c.color)];
  const raw = Buffer.alloc((W + 1) * H);
  for (let j = 0; j < H; j++) { raw[j * (W + 1)] = 0; for (let i = 0; i < W; i++) raw[j * (W + 1) + 1 + i] = idx[j * W + i]; }
  const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'ascii'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 3; ihdr[10] = ihdr[11] = ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('PLTE', Buffer.from(pal.flat())), chunk('tRNS', Buffer.from(pal.map((_, i) => i ? 255 : 0))), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

export function meta(r) {
  return {
    title: '臺灣百年土地覆蓋 1904–2015',
    source: 'Chen, Y.-Y., Huang, W., Wang, W.-H., Juang, J.-Y., Kato, T., Luyssaert, S. Taiwan land cover data (Zenodo, 2018); Reconstructing Taiwan’s land cover changes between 1904 and 2015 from historical maps and satellite images, Scientific Reports (2019).',
    url: 'https://doi.org/10.5281/zenodo.1256484',
    paper: 'https://doi.org/10.1038/s41598-019-40063-1',
    license: 'CC BY 4.0',
    credit: '土地覆蓋 © Chen 等 2019（中研院環境變遷研究中心），CC BY 4.0',
    note: '500 公尺格網。1904–1982 由歷史地圖（臺灣堡圖等）判讀，1994 起由 SPOT 衛星影像分類，前後方法不同，比較時請看大趨勢。本島資料，不含離島。',
    years: Object.keys(r.grids).map(Number),
    bounds: r.bounds, size: [r.W, r.H],
    classes: CLASSES.map(c => ({ id: c.id, label: c.label, color: `rgb(${c.color.join(',')})` })),
    statsKm2: r.stats,
  };
}

async function main() {
  const args = process.argv.slice(2), soft = args.includes('--soft'), files = args.filter(a => !a.startsWith('--'));
  const years = [];
  try {
    if (files.length) for (const f of files) { const y = +(/(\d{4})/.exec(f.split('/').pop())?.[1]); if (!YEARS.includes(y)) throw new Error(`看不出 ${f} 的年份`); years.push({ year: y, data: readYear(readFileSync(f)) }); }
    else for (const y of YEARS) {
      years.push({ year: y, data: readYear(await download(y)) }); console.log('已下載', y);
    }
  } catch (e) {
    if (soft && existsSync(`${OUT}/landcover.json`)) { console.warn('下載失敗，沿用現有資料：', e.message); return; }
    throw e;
  }
  years.sort((a, b) => a.year - b.year);
  const r = resample(years);
  mkdirSync(OUT, { recursive: true });
  for (const [y, g] of Object.entries(r.grids)) writeFileSync(`${OUT}/lc-${y}.png`, palettePNG(r.W, r.H, g));
  writeFileSync(`${OUT}/landcover.json`, JSON.stringify(meta(r), null, 1) + '\n');
  console.log(`完成：${r.W}×${r.H} 格，擬合誤差最多 ${r.fitErr} 格，範圍`, r.bounds);
  for (const y of Object.keys(r.stats)) console.log(y, JSON.stringify(r.stats[y]));
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e.message); process.exit(1); });
