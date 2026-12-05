// 臺灣百年土地覆蓋（scripts/fetch-landcover.mjs、src/world/landcover.js）
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { readNetCDF } from '../scripts/lib/netcdf3.mjs';
import { readYear, resample, palettePNG, meta, YEARS, CLASSES } from '../scripts/fetch-landcover.mjs';
import { LC_YEARS, lcId, lcYearOf, lcPlan, lcSummary, landcoverLenses, LC_STORY } from '../src/world/landcover.js';

// ── 造一個小小的 CDF-1 檔：和原檔同樣的變數（nav_lon、nav_lat 二維，LU_TYPE 帶記錄維度） ──
function writeCDF(nx, ny, lng, lat, lu) {
  const parts = []; const i32 = v => { const b = Buffer.alloc(4); b.writeInt32BE(v); parts.push(b); };
  const str = s => { i32(s.length); const b = Buffer.alloc(Math.ceil(s.length / 4) * 4); b.write(s); parts.push(b); };
  parts.push(Buffer.from('CDF\x01', 'latin1')); i32(0);
  i32(10); i32(3); str('lon'); i32(nx); str('lat'); i32(ny); str('tstep'); i32(0);
  i32(0); i32(0);   // 無全域屬性
  const vs = [['nav_lon', [1, 0]], ['nav_lat', [1, 0]], ['LU_TYPE', [2, 1, 0]]], size = nx * ny * 4;
  // 先算標頭長度：最後再回填 begin
  const hdr = () => Buffer.concat(parts).length;
  i32(11); i32(vs.length); const begins = [];
  for (const [nm, ids] of vs) { str(nm); i32(ids.length); ids.forEach(i32); i32(0); i32(0); i32(5); i32(size); begins.push(parts.length); i32(0); }
  let at = hdr(); for (const k of begins) { parts[k] = Buffer.alloc(4); parts[k].writeInt32BE(at); at += size; }
  for (const arr of [lng, lat, lu]) { const b = Buffer.alloc(size); arr.forEach((v, i) => b.writeFloatBE(v, i * 4)); parts.push(b); }
  return new Uint8Array(Buffer.concat(parts));
}
// 稍微歪斜的格網（像 TWD97 投影的方格在經緯度上的樣子），列 0 在南
const nx = 40, ny = 50, lng = [], lat = [];
for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { lng.push(120.5 + i * 0.005 - j * 0.00004); lat.push(23 + j * 0.0045 + i * 0.00003); }
const luOf = shift => { const a = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) a.push(i < 3 ? NaN : i < 15 ? 1 : i < 25 + shift ? 4 : 8); return a; };

const nc = readNetCDF(writeCDF(nx, ny, lng, lat, luOf(0)));
assert.deepEqual(nc.dims.map(d => d.name), ['lon', 'lat', 'tstep']);
assert.deepEqual(nc.read('LU_TYPE').shape, [ny, nx]);
assert.ok(Math.abs(nc.read('nav_lat').data[nx] - 23.0045) < 1e-4);

const years = [{ year: 1904, data: readYear(writeCDF(nx, ny, lng, lat, luOf(0))) }, { year: 2015, data: readYear(writeCDF(nx, ny, lng, lat, luOf(-6))) }];
const r = resample(years);
assert.ok(r.fitErr < 0.05, '擬合誤差要小');
assert.ok(r.W > 30 && r.H > 40);
assert.ok(r.bounds.w < 120.52 && r.bounds.n > 23.2);
// 2015 建成區變多、農地變少
assert.ok(r.stats[2015].built > r.stats[1904].built && r.stats[2015].farm < r.stats[1904].farm);
assert.equal(r.stats[1904].forest, Math.round(12 * ny * 0.25));
// 重新取樣後東邊是建成區（索引 4）、西邊海是透明（0）
const mid = Math.floor(r.H / 2), g = r.grids[1904];
assert.equal(g[mid * r.W + r.W - 3], CLASSES.findIndex(c => c.code === 8) + 1);
assert.equal(g[mid * r.W + 3], 1, "西邊是森林"); assert.ok(g.includes(0), "範圍外透明");

// PNG：調色盤＋透明，解壓後每列第一個位元組是 0（無濾波）
const png = palettePNG(r.W, r.H, g);
assert.equal(png.subarray(1, 4).toString(), 'PNG');
assert.ok(png.includes(Buffer.from('tRNS')) && png.includes(Buffer.from('PLTE')));
const idat = png.indexOf(Buffer.from('IDAT')), len = png.readUInt32BE(idat - 4), raw = inflateSync(png.subarray(idat + 4, idat + 4 + len));
assert.equal(raw.length, (r.W + 1) * r.H); assert.equal(raw[0], 0);

const m = meta(r);
assert.equal(m.license, 'CC BY 4.0'); assert.deepEqual(m.years, [1904, 2015]); assert.equal(m.classes.length, 6);

// ── 網頁端 ──
assert.deepEqual(LC_YEARS, YEARS, '網頁端年份要和轉檔程式一致');
assert.equal(lcYearOf(lcId(1956)), 1956); assert.equal(lcYearOf('lens-heritage-eras'), null);
for (const y of LC_YEARS) assert.ok(LC_STORY[y], `${y} 要有說明`);
const lenses = landcoverLenses('http://x/');
assert.equal(lenses.length, 9); assert.ok(lenses.every(l => l.kind === 'lens' && l.group === 'landcover' && /CC BY 4\.0/.test(l.credit) && typeof l.draw === 'function'));
const M = { bounds: { w: 120, e: 122, s: 21.9, n: 25.3 }, size: [400, 756] };
assert.deepEqual(lcPlan(M, 10, 0, 0, 256), [], '範圍外的圖磚不畫');
// z7 臺灣中部圖磚：裁切區塊在年份圖內、目的地在圖磚內、上下相接
const p = lcPlan(M, 7, 107, 55, 256);
assert.ok(p.length > 0);
for (const q of p) { assert.ok(q.sx >= -1e-6 && q.sx + q.sw <= 400 + 1e-6 && q.sy >= -1e-6 && q.sy + q.sh <= 756 + 1e-6); assert.ok(q.dy >= -1e-6 && q.dy + q.dh <= 256 + 1e-6 && q.dh > 0); }
for (let i = 1; i < p.length; i++) { assert.ok(Math.abs(p[i].sy - (p[i - 1].sy + p[i - 1].sh)) < 1e-6); assert.ok(Math.abs(p[i].dy - (p[i - 1].dy + p[i - 1].dh)) < 1e-6); }
const sm = lcSummary({ years: [1904, 2015], statsKm2: { 1904: { forest: 50, farm: 40, built: 10 }, 2015: { forest: 50, farm: 20, built: 30 } } }, 2015);
assert.equal(sm.builtX, 3); assert.equal(sm.share.built, 0.3);

// 出處
const src = JSON.parse(readFileSync('public/data/sources.json', 'utf8')).sources.find(s => s.id === 'rcec-landcover');
assert.ok(src && src.commercial === 'yes' && /CC BY 4\.0/.test(src.license));
// 資料檔建好了的話，格式要對
if (existsSync('public/data/landcover/landcover.json')) {
  const d = JSON.parse(readFileSync('public/data/landcover/landcover.json', 'utf8'));
  assert.deepEqual(d.years, LC_YEARS); for (const y of d.years) assert.ok(existsSync(`public/data/landcover/lc-${y}.png`));
  assert.ok(d.statsKm2[2015].built > d.statsKm2[1904].built);
}
console.log('landcover ok');
