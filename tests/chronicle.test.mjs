// 臺灣年代記（public/data/chronicle.json、src/chronicle/links.js）：資料完整、每個連結的場景與年代都存在、篩選與網址正確
import fs from 'fs';
import { periodOf, goKind, goHref, goLabel, filterStories, sortStories, ERA_PARAM } from '../src/chronicle/links.js';
import { placeKey } from '../src/shared/registry.js';
import { ERAS as ANPING } from '../src/anping/eras.js';
import { ERAS as TAINAN } from '../src/tainan/eras.js';
import { ERAS as CHANGHUA } from '../src/changhua/eras.js';
import { ERAS as KEELUNG } from '../src/keelung/eras.js';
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
  tainan: ids(TAINAN), anping: ids(ANPING), yuanshan: ids(YUANSHAN), dadaocheng: eraFile('dadaocheng'),
  changhua: ids(CHANGHUA), roundhouse: ids(CHANGHUA), keelung: ids(KEELUNG),
  ...Object.fromEntries(['river', 'market', 'kaohsiung'].map(k => [k, ['past', 'now']])),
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
      if (!['tainan', 'anping', 'yuanshan', 'keelung'].includes(g.place) && !appPlaces.has(g.place)) errs.push(`${at}：app.js 沒有地點「${g.place}」`);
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

// ── Taiwan.md 延伸閱讀與指標（CC BY-SA 4.0）：tools/taiwanmd/sync.mjs 產生 public/data/taiwanmd.json ──
{
  const D = read('taiwanmd.json'), M = await import('../tools/taiwanmd/sync.mjs');
  const { articlesFor, readingHTML, indicatorsHTML, formatIndicator, sparkPath } = await import('../src/shared/taiwanmd.js');
  const ids = new Set(stories.map(s => s.id)), scIds = new Set(reg.scenes.map(s => s.id));
  const p101 = read('places-101.json'), plIds = new Set((p101.places || p101).map(p => p.id));
  const herIds = new Set(read('heritage/tw-heritage.json').items.map(h => h[0]));
  assert(D.site?.name === 'Taiwan.md' && D.site.license === 'CC BY-SA 4.0' && /^https:\/\/creativecommons\.org\/licenses\/by-sa\/4\.0/.test(D.site.licenseUrl), 'Taiwan.md：標明來源與授權');
  const arts = Object.values(D.articles);
  assert(arts.every(a => a.title && /^https:\/\/taiwan\.md\/[a-z]+\//.test(a.url) && typeof a.desc === 'string'), `Taiwan.md：${arts.length} 篇文章都是 taiwan.md 繁中網址`);
  const groups = [['stories', ids], ['scenes', scIds], ['places', plIds], ['heritage', herIds]];
  for (const [g, set] of groups) {
    const keys = Object.keys(D[g] || {});
    assert(keys.length && keys.every(k => set.has(k)) && Object.values(D[g]).every(l => l.length >= 1 && l.length <= 3 && l.every(k => D.articles[k])), `Taiwan.md：${g} ${keys.length} 筆，id 都存在、每筆 1–3 篇`);
  }
  assert(Object.keys(D.stories).length === stories.length, '延伸閱讀：每則年代記都有文章');
  assert(Object.keys(D.stories).every(k => k in M.STORIES) && Object.keys(D.scenes).every(k => k in M.SCENES) && Object.keys(D.places).every(k => k in M.PLACES), '資料檔與產生器的配對一致（改清單後要重新執行）');
  assert(D.indicators.items.map(i => i.id).join() === M.INDICATORS.join() && D.indicators.items.every(i => i.agency && i.period && Number.isFinite(i.value)), '指標：都有原提供機關、時間與數值');
  // 畫面片段
  const html = readingHTML(D, articlesFor(D, 'stories', 'tayouan'), { expand: true });
  assert(/<details class="tmd-item">/.test(html) && /CC BY-SA 4\.0/.test(html) && /摘要轉載自原文/.test(html), '延伸閱讀：可展開摘要並標授權');
  assert(readingHTML(D, []) === '' && readingHTML(null, [{}]) === '', '沒有文章或資料沒載到時不顯示');
  assert(formatIndicator({ value: 23213251, format: 'count', unit: '人' }) === '2321.3 萬人' && formatIndicator({ value: 20.7, format: 'percent', unit: '%' }) === '20.7%' && formatIndicator({ value: 82070000, format: 'count', unit: '人次' }) === '8207 萬人次', '指標數字格式');
  assert(sparkPath([[2015, 1], [2025, 2]]).startsWith('M2.0 24.0') && sparkPath([[1, 1]]) === '', '迷你折線');
  assert(/原提供：/.test(indicatorsHTML(D)) && /政府資料開放授權條款/.test(indicatorsHTML(D)), '指標：標原提供機關與授權');
}

// 事件簿「專題」分頁：每個專題要有封面、連結；訂閱者限定的連到故事地圖，簡介公開
{
  const T = JSON.parse(fs.readFileSync("public/data/topics.json", "utf8"));
  assert(T.topics.length > 0, '至少一個專題');
  for (const t of T.topics) {
    assert(t.id && t.title && t.intro && t.href, `專題 ${t.id} 欄位齊全`);
    assert(fs.existsSync('public/' + t.poster), `專題 ${t.id} 封面存在`);
    if (t.locked) assert(t.href.startsWith('./story-map.html?topic=' + t.id), '限定專題連到故事地圖');
  }
}
