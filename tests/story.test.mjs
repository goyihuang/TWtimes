// 故事頁（捲動穿越年代）：進度換算、年代判斷、資料檔與影片檔齊全
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { storyMeta } from '../functions/_lib/story-meta.js';
import { scrollToVideo, eraAt, scrollForEra, eraEntry } from '../src/shared/story-flight.js';

// 捲動 → 影片：最後 12% 停在最後一個年代
assert.equal(scrollToVideo(0), 0); assert.equal(scrollToVideo(0.88), 1); assert.equal(scrollToVideo(1), 1);
assert.equal(scrollToVideo(-1), 0); assert.ok(Math.abs(scrollToVideo(0.44) - 0.5) < 1e-9);
// 影片 → 年代：6 個年代 5 段，每段前 35% 停在舊年代，長過一半才換
assert.equal(eraAt(0, 6), 0); assert.equal(eraAt(1, 6), 5);
assert.equal(eraAt(0.1, 6), 0);            // 第一段 50%：還在長，算 1930
assert.equal(eraAt(0.17, 6), 1);           // 第一段 85%：已長過一半
for (let i = 0; i < 6; i++) assert.equal(eraAt(scrollToVideo(scrollForEra(i, 6)), 6), i, `點年代 ${i} 要停在該年代`);
assert.equal(eraAt(0.5, 1), 0);
// 3D 網址加年代
assert.equal(eraEntry('./?place=station', '1930'), './?place=station&year=1930');
assert.equal(eraEntry('./?place=station&shot=2', '2025'), './?place=station&shot=2&year=2025');
assert.equal(eraEntry(null, '1930'), null);
assert.equal(eraEntry('./?place=tainan', '1936', 'era'), './?place=tainan&era=1936');

// 資料：每個故事都要有景點、年代檔、影片、封面、靜態圖
const { stories } = JSON.parse(readFileSync('public/data/stories.json', 'utf8'));
const { scenes } = JSON.parse(readFileSync('public/data/scene-registry.json', 'utf8'));
const { flights } = JSON.parse(readFileSync('tools/story/flights.json', 'utf8'));
assert.ok(stories.length >= 1);
for (const s of stories) {
  const reg = scenes.find(x => x.id === s.id); assert.ok(reg, s.id + ' 不在 scene-registry');
  const { eras } = JSON.parse(readFileSync(s.eras ? 'public/' + s.eras : `public/data/eras/${reg.eraFile}.json`, 'utf8'));
  assert.equal(flights[s.id].eras, eras.length, s.id + ' 影片年代數要等於年代檔');
  for (const f of ['flight.mp4', 'flight-tall.mp4', 'poster.jpg', 'poster-tall.jpg']) {
    const p = `public/story/${s.id}/${f}`; assert.ok(existsSync(p), p);
    if (f.endsWith('.mp4')) assert.ok(statSync(p).size < 6e6, p + ' 太大（捲動影片要壓在 6 MB 內）');
  }
  for (const e of eras) assert.ok(existsSync('public/' + s.stills.replace('{era}', e.id)), `${s.id} ${e.id} 缺靜態圖`);
  for (const k of ['title', 'kicker', 'lede']) assert.ok(s[k], `${s.id} 缺 ${k}`);
}
// 影片頁頂部背景
assert.ok(existsSync('public/story/taichung-station/hero.mp4') && statSync('public/story/taichung-station/hero.mp4').size < 2e6);
assert.ok(existsSync('public/story/taichung-station/hero.jpg'));
// 頁面都要進建置與主選單產生器
for (const f of ['vite.config.js', 'tools/site/nav-html.mjs']) assert.ok(readFileSync(f, 'utf8').includes('story.html'), f);
// 背景影片不能自己一直播：要有減少動態效果、省流量與看不到就暫停
const vm = readFileSync('src/videos/main.js', 'utf8'), sm = readFileSync('src/story/main.js', 'utf8');
for (const src of [vm, sm]) { assert.ok(src.includes('prefers-reduced-motion')); assert.ok(src.includes('saveData')); assert.ok(src.includes('IntersectionObserver')); }
console.log('story ok');

// 分享預覽（functions/story.js）：每個故事要有自己的標題與封面，不能都變成臺中驛
{
  const ch = stories.find(s => s.id === 'changhua-station');
  const m = storyMeta(ch, 'https://twtimes.pages.dev');
  assert.equal(m.title, '彰化站・百年｜今昔街影');
  assert.equal(m.image, 'https://twtimes.pages.dev/story/changhua-station/poster.jpg');
  assert.equal(m.url, 'https://twtimes.pages.dev/story?id=changhua-station');
  assert.equal(storyMeta(undefined, 'https://x'), null);
  const fn = readFileSync('functions/story.js', 'utf8');
  for (const k of ['og:title', 'og:image', 'og:description', 'HTMLRewriter']) assert.ok(fn.includes(k), 'functions/story.js 缺 ' + k);
}
