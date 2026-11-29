// 年代記「延伸閱讀」：每則故事連到 Taiwan.md（https://taiwan.md，內容 CC BY-SA 4.0）的相關文章。
//   node tools/chronicle/taiwanmd-links.mjs            依下方 PICKS 產生 public/data/chronicle-read.json（年代記頁會一起載入）
//   node tools/chronicle/taiwanmd-links.mjs --check    只檢查：每篇文章還在、標題沒改
// 文章清單取自 Taiwan.md repo 的 public/api/articles.json（raw.githubusercontent.com，約 16 MB）。
// 本站只放標題與連結，不轉載內文；頁面上標明來源與授權（CC BY-SA 4.0）。
import fs from 'fs';

const INDEX = 'https://raw.githubusercontent.com/frank890417/taiwan-md/main/public/api/articles.json';
const FILE = new URL('../../public/data/chronicle-read.json', import.meta.url);
const CHRON = new URL('../../public/data/chronicle.json', import.meta.url);

// 故事 id → Taiwan.md 文章標題（繁中，依相關程度排序，最多 3 篇）
export const PICKS = {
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

async function index(src) {
  const raw = src ? fs.readFileSync(src, 'utf8') : await (await fetch(INDEX)).text();
  const zh = JSON.parse(raw).filter(a => a.lang === 'zh-TW');
  return new Map(zh.map(a => [a.title, a]));
}

async function main() {
  const check = process.argv.includes('--check');
  const local = process.argv.find(a => a.endsWith('.json'));            // 可先下載 articles.json 再指定路徑
  const byTitle = await index(local);
  const ids = new Set(JSON.parse(fs.readFileSync(CHRON, 'utf8')).stories.map(s => s.id)); let bad = 0;
  for (const id of Object.keys(PICKS)) if (!ids.has(id)) { console.error(`年代記沒有這則：${id}`); bad++; }
  const stories = {};
  for (const [id, titles] of Object.entries(PICKS)) stories[id] = titles.map(t => {
    const a = byTitle.get(t); if (!a) { console.error(`找不到文章：${id} → ${t}`); bad++; return null; }
    return { title: t, url: a.url };
  }).filter(Boolean);
  if (check) {
    const old = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    for (const [id, list] of Object.entries(old.stories)) for (const r of list) { const a = byTitle.get(r.title); if (!a || a.url !== r.url) { console.error(`已變動：${id} → ${r.title}`); bad++; } }
  } else if (!bad) {
    const out = {
      note: '由 tools/chronicle/taiwanmd-links.mjs 產生，改配對請改該檔的 PICKS 再執行。只放標題與連結，不轉載內文。',
      site: { id: 'taiwanmd', name: 'Taiwan.md', url: 'https://taiwan.md', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hant' },
      checked: new Date().toISOString().slice(0, 10),
      stories,
    };
    fs.writeFileSync(FILE, JSON.stringify(out, null, 1) + '\n');
  }
  console.log(bad ? `有 ${bad} 處要處理` : (check ? '延伸閱讀連結都還在' : '已寫入 chronicle-read.json'));
  if (bad) process.exitCode = 1;
}
if (import.meta.url === `file://${process.argv[1]}`) main();
