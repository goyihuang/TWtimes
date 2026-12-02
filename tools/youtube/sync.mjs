// 每天從果一ai想的 YouTube 頻道公開 RSS 抓最新影片（最多 15 支），併進 public/data/videos.json，
// 並依標題與說明比對 3D 景點（src/shared/videos.js）。不需要金鑰。
// 用法：node tools/youtube/sync.mjs　　（離線重算景點：node tools/youtube/sync.mjs --offline）
// 由 .github/workflows/youtube-sync.yml 每天執行；人工指定景點寫在影片的 manualPlaces，之後同步會保留。
import { readFileSync, writeFileSync } from 'node:fs';
import { RSS_URL, parseRSS, mergeVideos } from '../../src/shared/videos.js';

const FILE = 'public/data/videos.json';
const data = JSON.parse(readFileSync(FILE, 'utf8'));
const { scenes } = JSON.parse(readFileSync('public/data/scene-registry.json', 'utf8'));

let fresh = [];
if (!process.argv.includes('--offline')) {
  const r = await fetch(RSS_URL, { headers: { 'user-agent': 'twtimes-sync' } });
  if (!r.ok) throw new Error(`YouTube RSS ${r.status}`);
  fresh = parseRSS(await r.text());
  if (!fresh.length) throw new Error('YouTube RSS 沒有影片（格式可能改了）');
}
const before = JSON.stringify(data.videos);
data.videos = mergeVideos(data.videos, fresh, scenes);
if (JSON.stringify(data.videos) !== before) data.updated = new Date().toISOString().slice(0, 10);
writeFileSync(FILE, JSON.stringify(data, null, 1) + '\n');
const linked = data.videos.filter(v => v.places.length).length;
console.log(`影片 ${data.videos.length} 支（RSS 新抓 ${fresh.length} 支），掛到 3D 景點的 ${linked} 支`);
