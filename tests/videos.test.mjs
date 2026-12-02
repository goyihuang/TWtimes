// AI 想像影片與 3D 景點連動（src/shared/videos.js、tools/youtube/sync.mjs、public/data/videos.json）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { norm, videoKind, matchScenes, mergeVideos, videosForScene, parseRSS, embedURL } from '../src/shared/videos.js';

const { scenes } = JSON.parse(readFileSync('public/data/scene-registry.json', 'utf8'));
const data = JSON.parse(readFileSync('public/data/videos.json', 'utf8'));

assert.equal(norm('台北 車站'), '臺北車站');
assert.equal(videoKind({ title: '［頻率］音樂故事MV：西門町' }), 'mv');
assert.equal(videoKind({ title: '［老人］MV音樂故事' }), 'mv');
assert.equal(videoKind({ title: 'AI想像的臺北車站今昔', seconds: 55 }), 'video');
assert.equal(videoKind({ title: '舞蹈挑戰', short: true }), 'short');

// 台／臺都比對得到；只比對已上線景點
assert.deepEqual(matchScenes('AI想像的台北車站今昔', scenes), ['taipei-station']);
assert.ok(matchScenes('用AI想像的明治橋／中山橋與台灣神社', scenes).includes('yuanshan'));
assert.deepEqual(matchScenes('AI想像的新竹車站', scenes), [], 'planned 的新竹驛不掛');
assert.deepEqual(matchScenes('AI想像的國軍戰機擬人化', scenes), []);

// 合併：新資料更新標題、保留人工指定、依日期新到舊
const merged = mergeVideos(
  [{ id: 'a', title: '舊標題', date: '2026-01-01', manualPlaces: ['taipei-basin'] }, { id: 'b', title: 'AI想像的臺灣神宮', date: '2026-02-01' }],
  [{ id: 'a', title: '新標題', date: '2026-01-01' }, { id: 'c', title: '[x]音樂故事MV：安平古堡', date: '2026-03-01' }], scenes);
assert.deepEqual(merged.map(v => v.id), ['c', 'b', 'a']);
assert.equal(merged[2].title, '新標題');
assert.deepEqual(merged[2].places, ['taipei-basin']);
assert.deepEqual(merged[1].places, ['yuanshan']);
assert.equal(merged[0].kind, 'mv'); assert.deepEqual(merged[0].places, ['anping-zeelandia']);
// 景點的影片：MV 在前
assert.deepEqual(videosForScene([...merged, { id: 'd', title: 'x', kind: 'video', date: '2026-09-09', places: ['anping-zeelandia'] }], 'anping-zeelandia').map(v => v.id), ['c', 'd']);

// RSS 解析（YouTube Atom 格式）
const xml = `<feed><entry><id>yt:video:abc12345678</id><yt:videoId>abc12345678</yt:videoId><title>AI想像的 &amp; 大稻埕</title><link rel="alternate" href="https://www.youtube.com/shorts/abc12345678"/><published>2026-11-30T10:00:00+00:00</published><media:group><media:description>說明
第二行</media:description></media:group></entry></feed>`;
assert.deepEqual(parseRSS(xml), [{ id: 'abc12345678', title: 'AI想像的 & 大稻埕', date: '2026-11-30', desc: '說明 第二行', short: true }]);
assert.ok(embedURL('abc').startsWith('https://www.youtube-nocookie.com/embed/abc?'));

// 資料檔：每支都有 id、標題、日期、類型；景點都存在
const ids = new Set(scenes.map(s => s.id));
assert.ok(data.videos.length >= 40);
for (const v of data.videos) {
  assert.match(v.id, /^[\w-]{11}$/); assert.ok(v.title && /^\d{4}-\d\d-\d\d$/.test(v.date), v.id);
  assert.ok(['mv', 'video', 'short'].includes(v.kind), v.id);
  for (const p of v.places) assert.ok(ids.has(p), `${v.id} 的景點 ${p} 不存在`);
}
assert.ok(data.videos.filter(v => v.places.length).length >= 15, '至少 15 支影片掛到 3D 景點');

// 影片頁與面板都接上
const html = readFileSync('videos.html', 'utf8');
assert.ok(html.includes('src/videos/main.js') && html.includes('id="grid"'));
assert.ok(readFileSync('src/shared/scene-panel.js', 'utf8').includes('mountSceneVideos'));
assert.ok(readFileSync('vite.config.js', 'utf8').includes("'videos.html'"));
console.log('videos ok');
