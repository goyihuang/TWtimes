// 部署到 Cloudflare Pages 時，把「預先下載的街區」（public/data/osm/<id>.json）從 GitHub Pages 那份拉過來。
// 背景下載（bake-osm.yml）把街區存在 GitHub Actions 快取，只有 GitHub Pages 的部署拿得到；
// Cloudflare 的建置拿不到，101 處現代街景就只能在手機上即時查 Overpass，常常很久都出不來。
// 這支在 Cloudflare 建置時（環境變數 CF_PAGES=1，或手動 PULL_OSM=1）執行：已有的檔不重抓，抓不到的略過（網頁會退回即時查詢）。
// 用法：node scripts/pull-osm.mjs [--base=https://…/data/osm/] [--budget=秒]
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { OSM_FORMAT } from '../src/streetscape/osm.js';

export const MIRROR = 'https://goyihuang.github.io/TWtimes/data/osm/';
const args = process.argv.slice(2), opt = (k, d) => args.find(a => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=') ?? d;

/** 要拉哪些地點：101 處清單＋今昔地景裡有座標、未上線的（與 scripts/bake-osm.mjs 相同） */
export function idsToPull(places, scenes) {
  const ids = new Set(places.map(p => p.id));
  for (const s of scenes) if (Number.isFinite(s.lat) && s.status !== 'live') ids.add(s.id);
  return [...ids].filter(id => /^[\w-]+$/.test(id));
}
/** 下載下來的內容要是街區檔（不是 404 頁面），格式版本對才收 */
export const validBake = (text) => new RegExp(`^\\{"v":${OSM_FORMAT}[,}]`).test(text.slice(0, 40));

async function main() {
  if (!process.env.CF_PAGES && !process.env.PULL_OSM) { console.log('pull-osm：不在 Cloudflare 建置，略過（要手動跑請設 PULL_OSM=1）'); return; }
  const base = opt('base', MIRROR), budget = Number(opt('budget', 240)) * 1000, t0 = Date.now();
  const read = async f => JSON.parse(await readFile(new URL(`../public/data/${f}`, import.meta.url), 'utf8'));
  const ids = idsToPull((await read('places-101.json')).places, (await read('scene-registry.json')).scenes);
  const dir = new URL('../public/data/osm/', import.meta.url); await mkdir(dir, { recursive: true });
  let got = 0, had = 0, miss = 0, bytes = 0;
  const queue = [...ids];
  async function worker() {
    for (let id; (id = queue.shift());) {
      const f = new URL(`${id}.json`, dir);
      try { await access(f); had++; continue; } catch { }
      if (Date.now() - t0 > budget) { miss++; continue; }
      try {
        const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
        const r = await fetch(base + id + '.json', { signal: ctl.signal }); clearTimeout(t);
        const text = r.ok ? await r.text() : '';
        if (!validBake(text)) { miss++; continue; }
        await writeFile(f, text); got++; bytes += text.length;
      } catch { miss++; }
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker));
  console.log(`pull-osm：新拉 ${got} 處（${(bytes / 1e6).toFixed(1)} MB）、已有 ${had}、沒拿到 ${miss}，共 ${ids.length} 處，${((Date.now() - t0) / 1000).toFixed(0)} 秒`);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => console.warn('pull-osm 失敗（不影響建置）：', e.message));
