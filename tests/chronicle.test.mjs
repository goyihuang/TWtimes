// 臺灣年代記（public/data/chronicle.json、src/chronicle/links.js）：資料完整、每個連結的場景與年代都存在、篩選與網址正確
import fs from 'fs';
import { periodOf, goKind, goHref, goLabel, filterStories, sortStories, ERA_PARAM } from '../src/chronicle/links.js';
import { placeKey } from '../src/shared/registry.js';
import { ERAS as ANPING } from '../src/anping/eras.js';
import { ERAS as TAINAN } from '../src/tainan/eras.js';
import { ERAS as YUANSHAN } from '../src/yuanshan/eras.js';
const read = f => JSON.parse(fs.readFileSync(new URL(`../public/data/${f}`, import.meta.url)));
const has = f => fs.existsSync(new URL(`../public/data/${f}`, import.meta.url));
const assert = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1 } else console.log('ok', m) };
const inTw = ([lat, lng]) => lat > 21.7 && lat < 26.5 && lng > 118 && lng < 122.2;

const C = read('chronicle.json'), reg = read('scene-registry.json');
const { periods, stories } = C;
const sceneIds = new Set(reg.scenes.map(s => s.id));

// 各 3D 街景可選的年代 id
const ids = a => a.map(e => e.id);
const eraFile = f => ids(read(`eras/${f}.json`).eras.filter(e => !e.goto));
const ERAS_OF = {
  station: eraFile('taichung-station'),
  ...Object.fromEntries(['taipei', 'beimen', 'dongmen', 'nanmen', 'xiaonanmen', 'ximen'].map(k => [k, eraFile('taipei-walls')])),
  tainan: ids(TAINAN), anping: ids(ANPING), yuanshan: ids(YUANSHAN),
  ...Object.fromEntries(['river', 'market', 'changhua', 'roundhouse', 'kaohsiung'].map(k => [k, ['past', 'now']])),
};
// 舊版 app.js 的地點 key 都要存在
const appPlaces = new Set([...fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8').matchAll(/key:'([a-z]+)'/g)].map(m => m[1]));

// ── 資料結構 ──
assert(Array.isArray(stories) && stories.length >= 30, `故事數量 ${stories.length} 則`);
assert(new Set(stories.map(s => s.id)).size === stories.length, '故事 id 不重複');
assert(periods[0].id === 'prehistory' && periods[0].from == null && periods.at(-1).to == null, '時代從史前開始、最後一段到今天');
for (let i = 1; i < periods.length; i++) assert(periods[i].from === periods[i - 1].to + 1, `時代 ${periods[i - 1].id}→${periods[i].id} 年份相接`);
assert(stories.some(s => s.year < 0) && stories.some(s => s.year >= 2020), '涵蓋史前到現代');
for (const p of periods) assert(stories.some(s => periodOf(s.year, periods) === p.id), `時代「${p.label}」至少一則`);

const errs = [];
for (const s of stories) {
  const at = `故事 ${s.id}`;
  if (!s.title || !s.text || s.text.length < 30) errs.push(`${at}：標題或內文太短`);
  if (!Number.isFinite(s.year) || !s.yearLabel) errs.push(`${at}：year 要是數字、要有 yearLabel`);
  if (!s.place?.name || !s.place?.city || !inTw(s.place.ll || [])) errs.push(`${at}：place 要有名稱、縣市與臺灣境內座標`);
  if (!s.themes?.length || s.themes.some(t => !C.themes.includes(t))) errs.push(`${at}：主題要在 themes 清單內`);
  if (s.scene && !sceneIds.has(s.scene)) errs.push(`${at}：scene「${s.scene}」不在 scene-registry.json`);
  if (!s.go?.length) errs.push(`${at}：至少要有一個 go`);
  for (const g of s.go || []) {
    const k = goKind(g);
    if (!k) { errs.push(`${at}：go 看不出種類 ${JSON.stringify(g)}`); continue; }
    if (k === 'scene') {
      if (!ERA_PARAM[g.place]) errs.push(`${at}：3D 地點「${g.place}」沒有登記在 links.js ERA_PARAM`);
      if (!['tainan', 'anping', 'yuanshan'].includes(g.place) && !appPlaces.has(g.place)) errs.push(`${at}：app.js 沒有地點「${g.place}」`);
      if (!ERAS_OF[g.place]?.includes(g.era)) errs.push(`${at}：${g.place} 沒有年代「${g.era}」（可用：${ERAS_OF[g.place]}）`);
    }
    if (k === 'epoch') {
      if (!has(`epochs/${g.epochs}.json`)) errs.push(`${at}：沒有時代層 ${g.epochs}`);
      else if (!read(`epochs/${g.epochs}.json`).eras.some(e => e.id === g.era)) errs.push(`${at}：時代層 ${g.epochs} 沒有年代 ${g.era}`);
    }
    if (k === 'tour') {
      if (!has(`tours/${g.tour}.json`)) errs.push(`${at}：沒有導覽 ${g.tour}`);
      else if (!(g.stop >= 0 && g.stop < read(`tours/${g.tour}.json`).stops.length)) errs.push(`${at}：導覽 ${g.tour} 沒有第 ${g.stop} 站`);
    }
    if (k === 'view' && !(inTw(g.view.ll || []) && g.view.d > 0)) errs.push(`${at}：view 座標或距離不對`);
    if (!goHref(g)?.startsWith('./?place=')) errs.push(`${at}：網址產生失敗`);
  }
}
assert(!errs.length, '每則故事的欄位與連結都正確' + (errs.length ? '\n  ' + errs.join('\n  ') : ''));
// 每個已上線的 3D 景點至少有一則故事提到或連過去
for (const sc of reg.scenes.filter(s => s.status === 'live')) assert(stories.some(s => s.scene === sc.id || s.go.some(g => (g.place || (g.epochs && 'tw:' + g.epochs)) === placeKey(sc))), `已上線景點「${sc.name}」有故事或連結`);

// ── 網址 ──
assert(goHref({ place: 'station', era: '1960' }) === './?place=station&year=1960', '臺中驛用 year 參數');
assert(goHref({ place: 'beimen', era: '1905' }) === './?place=beimen&year=1905', '臺北城門用 year 參數');
assert(goHref({ place: 'tainan', era: '1936' }) === './?place=tainan&era=1936', '臺南用 era 參數');
assert(goHref({ place: 'yuanshan', era: 'showa' }) === './?place=yuanshan&era=2', '圓山用第幾個年代（1 起算）');
assert(goHref({ place: 'kaohsiung', era: 'now' }) === './?place=kaohsiung&era=now', '舊版場景昔／今');
assert(goHref({ epochs: 'taipei-basin', era: 'lake' }) === './?place=tw&epochs=taipei-basin&era=lake', '時代層');
assert(goHref({ tour: 'taiwan-400', stop: 4 }) === './?place=tw&tour=taiwan-400&stop=4', '故事導覽某一站');
assert(goHref({ view: { ll: [23.4, 121.47], d: 3200, pt: 26, hd: -90 }, her: true }) === './?place=tw&ll=23.40000,121.47000&d=3200&pt=26&hd=-90&her=1', '全臺立體鳥瞰＋文化資產圖層');
assert(goLabel({ place: 'yuanshan', era: 'meiji' }, { placeName: () => '圓山' }) === '進入 3D・圓山（1901）', '按鈕文字：圓山年代顯示年份');
assert(goLabel({ tour: 'taiwan-400', stop: 0 }) === '故事導覽第 1 站' && goLabel({ place: 'x', label: '自訂' }) === '自訂', '按鈕文字：導覽與自訂');

// ── 時代與篩選 ──
assert(periodOf(-30000, periods) === 'prehistory' && periodOf(1624, periods) === 'dutch' && periodOf(1894, periods) === 'qing' && periodOf(1895, periods) === 'japanese' && periodOf(2026, periods) === 'modern', '年份歸到正確時代');
const sorted = sortStories(stories);
assert(sorted.every((s, i) => !i || sorted[i - 1].year <= s.year), '依年份排序');
const opt = { periods, sceneOf: id => reg.scenes.find(s => s.id === id) };
assert(filterStories(stories, { q: '台北 城門' }, opt).every(s => s.place.city === '臺北市') && filterStories(stories, { q: '台北 城門' }, opt).length >= 4, '搜尋：台→臺、多個字詞都要符合');
assert(filterStories(stories, { q: '臺灣神社' }, opt).some(s => s.id === 'taiwan-shrine'), '搜尋：景點別名');
assert(filterStories(stories, { periods: ['prehistory'] }, opt).every(s => s.year <= 1623), '篩選：時代');
assert(filterStories(stories, { themes: ['臺灣鐵道百年'], cities: ['臺南市'] }, opt).every(s => s.place.city === '臺南市' && s.themes.includes('臺灣鐵道百年')), '篩選：主題＋縣市同時');
assert(filterStories(stories, { only3d: true }, opt).every(s => s.go.some(g => g.place)), '篩選：只看可進 3D');
assert(filterStories(stories, { scene: 'tainan-station' }, opt).every(s => s.scene === 'tainan-station') && filterStories(stories, { scene: 'tainan-station' }, opt).length >= 4, '篩選：從 3D 場景帶過來的景點');

// ── 延伸閱讀（Taiwan.md，CC BY-SA 4.0）：tools/chronicle/taiwanmd-links.mjs 產生 ──
{
  const R = read('chronicle-read.json'); const { PICKS } = await import('../tools/chronicle/taiwanmd-links.mjs');
  const ids = new Set(stories.map(s => s.id)), keys = Object.keys(R.stories);
  assert(R.site?.name === 'Taiwan.md' && R.site.license === 'CC BY-SA 4.0' && /^https:\/\/creativecommons\.org\/licenses\/by-sa\/4\.0/.test(R.site.licenseUrl), '延伸閱讀：標明來源與授權');
  assert(keys.every(k => ids.has(k)), '延伸閱讀：每個 key 都是年代記的故事');
  assert(keys.length >= stories.length * 0.8, `延伸閱讀：${keys.length}/${stories.length} 則有文章`);
  assert(Object.values(R.stories).every(l => l.length >= 1 && l.length <= 3 && l.every(r => r.title && /^https:\/\/taiwan\.md\/[a-z]+\//.test(r.url))), '延伸閱讀：每則 1–3 篇、網址是 Taiwan.md 繁中文章');
  assert(keys.every(k => JSON.stringify(PICKS[k]) === JSON.stringify(R.stories[k].map(r => r.title))), '延伸閱讀：資料檔與產生器的配對一致（改 PICKS 後要重新執行）');
}
