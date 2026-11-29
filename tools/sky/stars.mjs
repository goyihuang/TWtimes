// 產生夜空星表 public/data/sky/stars.json：取 d3-celestial（BSD-3-Clause，Olaf Frohn）的 6 等以內恆星（源自 HYG／Hipparcos），
// 精簡成 [赤經°, 赤緯°, 星等, B−V 色指數] 的扁平陣列。用法：node tools/sky/stars.mjs
import { execSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
const dir = mkdtempSync(tmpdir() + '/celestial-');
execSync('npm pack d3-celestial@0.7.35 --silent', { cwd: dir });
execSync('tar xzf d3-celestial-0.7.35.tgz package/data/stars.6.json', { cwd: dir });
const src = JSON.parse(readFileSync(dir + '/package/data/stars.6.json', 'utf8'));
const out = [];
for (const f of src.features) {
  const [lon, lat] = f.geometry.coordinates, mag = f.properties.mag, bv = parseFloat(f.properties.bv);
  if (!(mag <= 6)) continue;
  out.push(+(((lon % 360) + 360) % 360).toFixed(2), +lat.toFixed(2), +mag.toFixed(2), Number.isFinite(bv) ? +bv.toFixed(2) : 0.6);
}
mkdirSync(new URL('../../public/data/sky/', import.meta.url), { recursive: true });
writeFileSync(new URL('../../public/data/sky/stars.json', import.meta.url), JSON.stringify({
  source: 'd3-celestial 0.7.35 data/stars.6.json（BSD-3-Clause，© Olaf Frohn；星表源自 HYG／Hipparcos）',
  fields: ['ra', 'dec', 'mag', 'bv'], stars: out,
}));
console.log(`${out.length / 4} 顆恆星 → public/data/sky/stars.json`);
