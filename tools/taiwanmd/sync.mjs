// Taiwan.md（https://taiwan.md，開源臺灣知識庫，內容 CC BY-SA 4.0）整合資料產生器。
//   node tools/taiwanmd/sync.mjs                 產生 public/data/taiwanmd.json（年代記、3D 景點、101 街景、文資圖層、現代指標共用）
//   node tools/taiwanmd/sync.mjs --check         只檢查：配對的文章都還在
//   node tools/taiwanmd/sync.mjs --suggest       列出還沒配對的景點、故事的候選文章（依名稱、別名比對標題與標籤），人工確認後加進下方清單
//   可在最後加 articles.json、indicators.json 的本機路徑，省得重新下載。
// 來源：Taiwan.md repo 的 public/api/articles.json（文章索引，約 16 MB）與 src/data/data-hub/indicators.json（資料台灣指標）。
// 本站轉載的只有文章標題、一句摘要（description 欄位）與指標數值；頁面上一律標出 Taiwan.md 與 CC BY-SA 4.0，指標另標原提供機關。
import fs from 'fs';

const RAW = 'https://raw.githubusercontent.com/frank890417/taiwan-md/main/';
const OUT = new URL('../../public/data/taiwanmd.json', import.meta.url);
const DATA = f => JSON.parse(fs.readFileSync(new URL(`../../public/data/${f}`, import.meta.url), 'utf8'));

// 配對寫「文章標題開頭」即可（例：'台中市'），對到多篇時要寫到能分辨為止。最多 3 篇，依相關程度排序。
// 年代記故事 id → 文章
export const STORIES = {
  changbin: ['史前時代與原住民：長濱2-3萬年到南島語族擴散起點'],
  dabenkeng: ['史前時代與原住民：長濱2-3萬年到南島語族擴散起點'],
  beinan: ['史前時代與原住民：長濱2-3萬年到南島語族擴散起點'],
  'yuanshan-shell': ['史前時代與原住民：長濱2-3萬年到南島語族擴散起點'],
  shisanhang: ['史前時代與原住民：長濱2-3萬年到南島語族擴散起點'],
  tayouan: ['熱蘭遮城：一座城堡的四個名字', '荷西明鄭時期', '台灣海洋貿易史'],
  'spanish-north': ['西班牙北台灣十六年：從和平島到淡水的殖民嘗試', '兩次登陸：道明會在台灣的 1626 與 1859'],
  koxinga: ['鄭成功', '東寧王國：二十一年，一個把台灣寫進國號的王朝', '熱蘭遮城：一座城堡的四個名字'],
  'qing-prefecture': ['清治時期', '台南市：261 年首府、400 年古蹟、21 世紀晶片，疊在同一片土地上'],
  'taipei-lake': ['台北市：一座城裡的三個時間，1738 龍山寺看著 2004 的 101'],
  'mengjia-dadaocheng': ['艋舺：清領台北最熱鬧的地方，現在是台北平均年齡最老的區', '大稻埕：800 公尺三個世紀，從 Formosa Tea 到二二八第一槍'],
  'anping-ruins': ['熱蘭遮城：一座城堡的四個名字'],
  'eternal-fortress': ['牡丹社事件：石門峽谷下的文明碰撞與主權覺醒', '台南市：261 年首府、400 年古蹟、21 世紀晶片，疊在同一片土地上'],
  'taipei-walled-city': ['清治時期', '台北市：一座城裡的三個時間，1738 龍山寺看著 2004 的 101'],
  'liu-railway': ['劉銘傳：點亮台灣第一盞電燈，在權力與爭議中奔跑的現代化先驅', '台灣鐵道史：肺病鐵道、黑頭仔，以及那條失去外國名字的譜系'],
  'tainan-timber-station': ['台灣鐵道史：肺病鐵道、黑頭仔，以及那條失去外國名字的譜系'],
  'west-wall-down': ['日治時期', '台北市：一座城裡的三個時間，1738 龍山寺看著 2004 的 101'],
  'taiwan-shrine': ['中山北路條通：日本人鋪的去神社的路，最後還是被日商接回來', '日治時期'],
  'three-line-road': ['西門町：日本人 1896 蓋的娛樂街，130 年後還是台北最年輕的街'],
  'tainan-prefecture-hall': ['台灣建築', '台南市：261 年首府、400 年古蹟、21 世紀晶片，疊在同一片土地上'],
  'taichu-station': ['台灣鐵道史：肺病鐵道、黑頭仔，以及那條失去外國名字的譜系', '台中市：1887 年差點當首都，2010 年才變第二大直轄市'],
  'changhua-roundhouse': ['台灣鐵道史：肺病鐵道、黑頭仔，以及那條失去外國名字的譜系', '彰化縣：打敗過杜邦，留不住年輕人的農業大縣'],
  'changhua-station-1905': ['縱貫鐵路：1908 年一條線把島嶼縫起來，也把殖民的速度留下來', '台灣鐵道史：肺病鐵道、黑頭仔，以及那條失去外國名字的譜系', '彰化縣：打敗過杜邦，留不住年輕人的農業大縣'],
  'changhua-station-1918': ['台灣鐵道史：肺病鐵道、黑頭仔，以及那條失去外國名字的譜系', '彰化縣：打敗過杜邦，留不住年輕人的農業大縣'],
  'changhua-station-1959': ['台灣鐵道史：肺病鐵道、黑頭仔，以及那條失去外國名字的譜系', '彰化縣：打敗過杜邦，留不住年輕人的農業大縣'],
  'changhua-station-2019': ['台灣鐵道史：肺病鐵道、黑頭仔，以及那條失去外國名字的譜系', '彰化縣：打敗過杜邦，留不住年輕人的農業大縣'],
  'changhua-station-today': ['彰化縣：打敗過杜邦，留不住年輕人的農業大縣', '台灣鐵道史：肺病鐵道、黑頭仔，以及那條失去外國名字的譜系'],
  'kirun-station-1908': ['縱貫鐵路：1908 年一條線把島嶼縫起來，也把殖民的速度留下來', '基隆市：離台北最近的港口，最被台北看不見', '台灣鐵道史：肺病鐵道、黑頭仔，以及那條失去外國名字的譜系'],
  'dadaocheng-1930': ['大稻埕：800 公尺三個世紀，從 Formosa Tea 到二二八第一槍', '台灣市場文化：一座市場不只賣菜，也保存城市的記憶'],
  'green-river': ['台中市：1887 年差點當首都，2010 年才變第二大直轄市', '台灣市場文化：一座市場不只賣菜，也保存城市的記憶'],
  'meiji-bridge-rc': ['中山北路條通：日本人鋪的去神社的路，最後還是被日商接回來'],
  'anping-museum': ['熱蘭遮城：一座城堡的四個名字'],
  'tainan-station-1936': ['台灣鐵道史：肺病鐵道、黑頭仔，以及那條失去外國名字的譜系'],
  'kaohsiung-station': ['高雄市：1979 升格直轄市那一年，台北的監獄裡關著八個高雄人', '台灣鐵道史：肺病鐵道、黑頭仔，以及那條失去外國名字的譜系'],
  'taichung-1950': ['國民政府遷台與戰後重建'],
  'grand-hotel-1952': ['圓山大飯店：紅色宮殿裡的祕密隧道與權力交替'],
  'taichung-1960': ['台中市：1887 年差點當首都，2010 年才變第二大直轄市'],
  'gates-rebuilt-1966': ['台灣古蹟保存運動史：從林安泰古厝被拆開始的三條路線'],
  'tainan-1970': ['台南市：261 年首府、400 年古蹟、21 世紀晶片，疊在同一片土地上'],
  'grand-hotel-1973': ['圓山大飯店：紅色宮殿裡的祕密隧道與權力交替'],
  'north-gate-ramps': ['台灣古蹟保存運動史：從林安泰古厝被拆開始的三條路線'],
  'taipei-station-1986': ['台北車站：把人送走的地下城市，也讓人留下來', '台灣鐵路地下化：鐵軌下地之後，地面上的帳才開始算'],
  'taichung-2015': ['台中市：1887 年差點當首都，2010 年才變第二大直轄市'],
  'taichung-elevated': ['台灣交通系統：一座島嶼怎麼把自己壓縮成 90 分鐘'],
  'north-gate-plaza': ['台灣古蹟保存運動史：從林安泰古厝被拆開始的三條路線', '台北車站：把人送走的地下城市，也讓人留下來'],
  'tainan-2019': ['台南鐵路地下化：城市縫合了，代價落在三百四十戶身上'],
  'kaohsiung-today': ['台灣鐵路地下化：鐵軌下地之後，地面上的帳才開始算', '高雄市：1979 升格直轄市那一年，台北的監獄裡關著八個高雄人'],
  'anping-today': ['熱蘭遮城：一座城堡的四個名字', '台灣老街文化與商業街區'],
  'tainan-underground': ['台南鐵路地下化：城市縫合了，代價落在三百四十戶身上', '台灣鐵路地下化：鐵軌下地之後，地面上的帳才開始算'],
};

// 今昔時光（scene-registry.json 的 id）→ 文章
export const SCENES = {
  'taichung-station': ['台中市：', '縱貫鐵路：'],
  'taichung-greenriver': ['台中市：'],
  'taichung-market': ['台灣市場文化', '台中市：'],
  'changhua-station': ['縱貫鐵路：', '彰化縣：'],
  'changhua-roundhouse': ['台灣鐵道史', '彰化縣：'],
  'taipei-station': ['台北車站：', '台灣鐵路地下化'],
  'taipei-basin': ['台北市：', '艋舺：', '大稻埕：'],
  yuanshan: ['圓山大飯店', '中山北路條通'],
  'tainan-station': ['台南市：', '台南鐵路地下化'],
  'anping-zeelandia': ['熱蘭遮城', '荷西明鄭時期'],
  'kaohsiung-station': ['高雄市：', '台灣鐵路地下化'],
  'hsinchu-station': ['縱貫鐵路：', '新竹都城隍廟'],
  'keelung-station': ['基隆市：', '縱貫鐵路：'],
  'chiayi-station': ['阿里山林業鐵路'],
  'tainan-prefecture-hall': ['台南市：', '台灣建築'],
  'takao-railway': ['高雄港：'],
  'hualien-railway': ['花蓮縣：'],
  'taitung-old-station': ['台東縣：'],
};

// 101 處全臺街景（places-101.json 的 id）→ 文章
export const PLACES = {
  'taipei-ximending': ['西門町：', '西門紅樓'],
  'taipei-npm': ['國立故宮博物院'],
  'taipei-cks': ['中正紀念堂', '兩廳院'],
  'taipei-longshan': ['艋舺：', '台北市：'],
  'taipei-presidential': ['總統府：'],
  'taipei-station': ['台北車站：'],
  'taipei-dihua': ['大稻埕：'],
  'taipei-xingtian': ['關聖帝君'],
  'taipei-beitou': ['北投溫泉街', '溫泉文化'],
  'taipei-ntu': ['公館：'],
  'newtaipei-tamsui': ['清法戰爭', '西班牙北台灣十六年'],
  'newtaipei-fort-santo-domingo': ['西班牙北台灣十六年'],
  'newtaipei-jiufen': ['九份：'],
  'newtaipei-shifen': ['天燈：'],
  'newtaipei-sanxia': ['三峽老街'],
  'newtaipei-yingge': ['鶯歌陶瓷老街', '鶯歌陶瓷博物館'],
  'keelung-miaokou': ['基隆市：', '中元節'],
  'keelung-zhengbin': ['西班牙北台灣十六年'],
  'taoyuan-station': ['桃園市：'],
  'taoyuan-zhongli': ['中壢：'],
  'hsinchu-station': ['縱貫鐵路：', '新竹都城隍廟'],
  'yilan-station': ['宜蘭縣：'],
  'yilan-jiaoxi': ['溫泉文化'],
  'miaoli-station': ['苗栗縣：'],
  'taichung-station': ['台中市：', '縱貫鐵路：'],
  'taichung-opera': ['台中國家歌劇院'],
  'taichung-dajia': ['大甲媽祖遶境'],
  'changhua-station': ['彰化縣：', '台灣鐵道史'],
  'nantou-sunmoonlake': ['日月潭：'],
  'chiayi-station': ['阿里山林業鐵路'],
  'chiayi-hinoki': ['阿里山林業鐵路'],
  'chiayi-fenqihu': ['阿里山林業鐵路'],
  'tainan-station': ['台南市：', '台南鐵路地下化'],
  'anping-zeelandia': ['熱蘭遮城', '荷西明鄭時期'],
  'tainan-chimei': ['奇美實業'],
  'tainan-yanshui': ['鹽水蜂炮'],
  'kaohsiung-station': ['高雄市：', '台灣鐵路地下化'],
  'kaohsiung-85': ['高雄港：'],
  'kaohsiung-formosa': ['美麗島事件'],
  'kaohsiung-weiwuying': ['衛武營'],
  'pingtung-station': ['屏東縣：'],
  'pingtung-donggang': ['東港迎王'],
  'hualien-station': ['花蓮縣：'],
  'hualien-taroko': ['太魯閣族'],
  'taitung-old-station': ['台東縣：'],
  'matsu-jieshou': ['馬祖國際藝術島'],
};

// 文資圖層：案件名稱與文章標題開頭相同時自動配對（tw-heritage.json 的名稱，去掉括號），下面是另外手動加的
export const HERITAGE_EXTRA = {
  '熱蘭遮堡遺構': ['熱蘭遮城'],
  '二鯤鯓礮臺(億載金城)': ['牡丹社事件'],
  '臺北府城—東門、南門、小南門、北門': ['清治時期', '台北市：'],
  '臺灣府城城門及城垣殘蹟': ['清治時期', '台南市：'],
  '原臺南州廳': ['台灣建築', '台南市：'],
  '淡水紅毛城': ['西班牙北台灣十六年'],
  '赤嵌樓': ['荷西明鄭時期', '台南市：'],
};

// 文資案件名稱以這些字開頭時配對（例：縱貫鐵路(海線)─日南車站）
export const HERITAGE_PREFIX = { '縱貫鐵路': ['縱貫鐵路：'], '阿里山鐵路': ['阿里山林業鐵路'] };

// 年代記「現代」段的全國指標（Taiwan.md 資料台灣的 id）
export const INDICATORS = ['population', 'aged-65-share', 'monuments', 'museums', 'thsr-ridership', 'taipei-metro-daily'];

const norm = s => String(s || '').replace(/臺/g, '台').replace(/（.*?）|\(.*?\)/g, '').trim();
const head = t => norm(t.split(/[：:]/)[0]);

async function load(name, url) {
  const local = process.argv.find(a => a.endsWith(name));
  return JSON.parse(local ? fs.readFileSync(local, 'utf8') : await (await fetch(url)).text());
}

export function makeFinder(zh) {
  return pick => {
    const p = norm(pick), hits = zh.filter(a => norm(a.title).startsWith(p));
    const exact = hits.filter(a => norm(a.title) === p);
    return exact.length === 1 ? exact[0] : hits.length === 1 ? hits[0] : { error: hits.length ? `「${pick}」對到 ${hits.length} 篇，寫長一點` : `找不到「${pick}」` };
  };
}

function suggest(zh, names) {
  const ns = [...new Set(names.map(norm).filter(n => n.length >= 2))], out = [];
  for (const a of zh) {
    if (['People', 'Food', 'Music'].includes(a.category)) continue;
    const h = head(a.title), t = norm(a.title), tags = (a.tags || []).map(norm); let s = 0;
    for (const n of ns) s = Math.max(s, h === n ? 10 : h.includes(n) ? 6 : t.includes(n) ? 4 : tags.includes(n) ? 3 : 0);
    if (s) out.push([s, a.title]);
  }
  return out.sort((a, b) => b[0] - a[0]).slice(0, 4).map(x => x[1]);
}

async function main() {
  const mode = process.argv.includes('--check') ? 'check' : process.argv.includes('--suggest') ? 'suggest' : 'build';
  const all = await load('articles.json', RAW + 'public/api/articles.json');
  const zh = all.filter(a => a.lang === 'zh-TW'), find = makeFinder(zh);
  const chron = DATA('chronicle.json'), reg = DATA('scene-registry.json'), p101 = DATA('places-101.json'), her = DATA('heritage/tw-heritage.json');
  const places = p101.places || p101;
  if (mode === 'suggest') {
    for (const s of reg.scenes) if (!SCENES[s.id]) console.log('3D 景點', s.id, s.name, '→', suggest(zh, [s.name, ...(s.aliases || [])]));
    for (const s of places) if (!PLACES[s.id]) console.log('101 街景', s.id, s.name, '→', suggest(zh, [s.name, ...(s.aliases || [])]));
    for (const s of chron.stories) if (!STORIES[s.id]) console.log('年代記', s.id, s.title, '→', suggest(zh, [s.title, s.place?.name, ...(s.themes || [])]));
    return;
  }
  let bad = 0;
  const articles = {}, keyOf = new Map();
  const ref = a => { if (!keyOf.has(a.url)) { const k = 'a' + keyOf.size; keyOf.set(a.url, k); articles[k] = { title: a.title, url: a.url, desc: (a.description || '').trim(), cat: a.category }; } return keyOf.get(a.url); };
  const resolve = (group, ids, map) => {
    const out = {};
    for (const [id, picks] of Object.entries(map)) {
      if (ids && !ids.has(id)) { console.error(`${group}：沒有 ${id}`); bad++; continue; }
      out[id] = picks.map(p => { const a = find(p); if (a.error) { console.error(`${group} ${id}：${a.error}`); bad++; return null; } return ref(a); }).filter(Boolean);
    }
    return out;
  };
  const stories = resolve('年代記', new Set(chron.stories.map(s => s.id)), STORIES);
  const scenes = resolve('3D 景點', new Set(reg.scenes.map(s => s.id)), SCENES);
  const placeMap = resolve('101 街景', new Set(places.map(s => s.id)), PLACES);
  // 文資：名稱完全等於文章標題開頭（至少 3 個字，避免「城隍廟」這種泛稱）
  const byHead = new Map();
  for (const a of zh) if (!['People', 'Food', 'Music'].includes(a.category)) { const h = head(a.title); if (h.length >= 3) (byHead.get(h) || byHead.set(h, []).get(h)).push(a); }
  const heritage = {};
  for (const h of her.items) {
    const [id, name] = h, n = norm(name), picks = [];
    if (byHead.get(n)?.length === 1) picks.push(byHead.get(n)[0]);
    for (const [pre, ps] of Object.entries(HERITAGE_PREFIX)) if (name.startsWith(pre)) for (const p of ps) { const a = find(p); if (!a.error) picks.push(a); }
    for (const p of HERITAGE_EXTRA[name] || []) { const a = find(p); if (a.error) { console.error(`文資 ${name}：${a.error}`); bad++; } else picks.push(a); }
    if (picks.length) heritage[id] = [...new Set(picks.map(ref))];
  }
  for (const name of Object.keys(HERITAGE_EXTRA)) if (!her.items.some(h => h[1] === name)) { console.error(`文資：沒有「${name}」`); bad++; }
  // 指標
  const ind = await load('indicators.json', RAW + 'src/data/data-hub/indicators.json');
  const zhs = o => (o && typeof o === 'object' ? o['zh-TW'] : o) || '';
  const items = INDICATORS.map(id => {
    const i = ind.indicators.find(x => x.id === id); if (!i) { console.error(`指標：沒有 ${id}`); bad++; return null; }
    return { id, title: zhs(i.title), value: i.value, format: i.format, unit: i.format === 'percent' && !i.unit ? '%' : zhs(i.unit), display: zhs(i.display) || null,
      period: zhs(i.period), asOf: i.asOf, insight: zhs(i.insight), agency: zhs(i.source?.agency), sourceUrl: i.source?.url || '', series: i.series || null,
      compare: i.compare ? { value: i.compare.value, period: zhs(i.compare.period) } : null, permalink: `https://taiwan.md/data/#ind-${id}` };
  }).filter(Boolean);
  if (mode === 'check') {
    const old = JSON.parse(fs.readFileSync(OUT, 'utf8'));
    for (const [k, a] of Object.entries(old.articles)) if (!zh.some(x => x.url === a.url)) { console.error(`文章已不在：${a.title}`); bad++; }
  } else if (!bad) {
    fs.writeFileSync(OUT, JSON.stringify({
      note: '由 tools/taiwanmd/sync.mjs 產生，不要手改。改配對請改該檔的清單再執行。只轉載文章標題、一句摘要與指標數值。',
      site: { name: 'Taiwan.md', url: 'https://taiwan.md', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hant' },
      checked: new Date().toISOString().slice(0, 10),
      articles, stories, scenes, places: placeMap, heritage,
      indicators: { title: '資料台灣', url: 'https://taiwan.md/data/', verifiedAt: ind.meta?.verifiedAt || '', license: zhs(ind.meta?.license), items },
    }) + '\n');
  }
  console.log(bad ? `有 ${bad} 處要處理` : mode === 'check' ? '配對的文章都還在' : `已寫入 taiwanmd.json：文章 ${Object.keys(articles).length} 篇、故事 ${Object.keys(stories).length}、3D 景點 ${Object.keys(scenes).length}、101 街景 ${Object.keys(placeMap).length}、文資 ${Object.keys(heritage).length}、指標 ${items.length}`);
  if (bad) process.exitCode = 1;
}
if (import.meta.url === `file://${process.argv[1]}`) main();
