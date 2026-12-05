// 全臺寺廟圖層與神明生日的共用工具（純函式，Node 可直接測試）。
// 資料：內政部「全國宗教資訊系統」開放資料，政府資料開放授權條款第 1 版
//   ‧ 寺廟 https://religion.moi.gov.tw/Report/temple.xml（data.gov.tw/dataset/8203）
//   ‧ 慶（祭）典 https://religion.moi.gov.tw/Report/Festival.xml（data.gov.tw/dataset/8209）
// 下載整理由 scripts/fetch-temples.mjs 在建置時做（Actions），網站只讀整理後的 public/data/temples/tw-temples.json。
// 只收名稱、主祀神祇、教別、行政區、座標；電話、負責人等個人資料一律不收。

// ── 主祀神祇分組（上色與篩選）：依資料中最多的幾類，其餘歸「其他」 ──
export const GOD_GROUPS = [
  { id: 'tudi', label: '土地公', color: '#b07a2a', re: /福德|土地|伯公|后土/ },
  { id: 'mazu', label: '媽祖', color: '#d2386c', re: /天上聖母|媽祖|天后|天妃/ },
  { id: 'buddha', label: '佛、菩薩', color: '#e0a400', re: /佛|菩薩|觀音|觀世音|地藏|彌勒|如來|世尊/ },
  { id: 'xuantian', label: '玄天上帝', color: '#3a5fa8', re: /玄天|上帝爺|北極|真武/ },
  { id: 'guan', label: '關聖帝君', color: '#b3261e', re: /關聖|關公|關帝|恩主公|協天|文衡/ },
  { id: 'wangye', label: '王爺、千歲', color: '#6b3fa0', re: /王爺|千歲|府王|代天|池府|李府|吳府|朱府|范府|溫府|邢府|五府/ },
  { id: 'baosheng', label: '保生大帝', color: '#2f8a5b', re: /保生|大道公|吳真人/ },
  { id: 'other', label: '其他神祇', color: '#7d8590', re: /.*/ },
];
export const groupById = Object.fromEntries(GOD_GROUPS.map(g => [g.id, g]));
/** 主祀神祇文字 → 分組 id */
export const groupOf = god => (GOD_GROUPS.find(g => g.id !== 'other' && g.re.test(god || '')) || groupById.other).id;

// ── 主要神明聖誕（農曆，臺灣民間通行說法；同一神祇各地日期可能不同，資料卡會附上當地宮廟自己登記的慶典） ──
export const BIRTHDAYS = [
  { md: [1, 6], name: '清水祖師聖誕', re: /清水祖師|祖師/ },
  { md: [1, 9], name: '玉皇大帝聖誕（天公生）', re: /玉皇|天公/ },
  { md: [1, 15], name: '天官大帝聖誕（上元）', re: /三官|天官|三界公/ },
  { md: [2, 2], name: '福德正神聖誕（頭牙）', re: /福德|土地|伯公/ },
  { md: [2, 3], name: '文昌帝君聖誕', re: /文昌/ },
  { md: [2, 15], name: '開漳聖王聖誕', re: /開漳|聖王公/ },
  { md: [2, 19], name: '觀世音菩薩聖誕', re: /觀音|觀世音/ },
  { md: [2, 25], name: '三山國王聖誕', re: /三山國王/ },
  { md: [3, 3], name: '玄天上帝聖誕', re: /玄天|北極/ },
  { md: [3, 15], name: '保生大帝聖誕', re: /保生|大道公/ },
  { md: [3, 20], name: '註生娘娘聖誕', re: /註生/ },
  { md: [3, 23], name: '天上聖母聖誕（媽祖生）', re: /天上聖母|媽祖|天后/ },
  { md: [4, 8], name: '釋迦牟尼佛聖誕（浴佛節）', re: /釋迦/ },
  { md: [4, 26], name: '神農大帝聖誕', re: /神農|五穀/ },
  { md: [5, 13], name: '霞海城隍聖誕', re: /城隍/ },
  { md: [6, 19], name: '觀世音菩薩成道日', re: /觀音|觀世音/ },
  { md: [6, 24], name: '關聖帝君聖誕', re: /關聖|關帝|恩主/ },
  { md: [7, 7], name: '七星娘娘聖誕（七娘媽生）', re: /七星|七娘|七夕/ },
  { md: [7, 15], name: '地官大帝聖誕（中元）', re: /三官|地官|三界公/ },
  { md: [7, 30], name: '地藏王菩薩聖誕', re: /地藏/ },
  { md: [8, 15], name: '福德正神秋祭、月下老人聖誕', re: /福德|土地|月老|月下老人/ },
  { md: [9, 9], name: '中壇元帥聖誕', re: /中壇|太子|哪吒/ },
  { md: [9, 19], name: '觀世音菩薩出家日', re: /觀音|觀世音/ },
  { md: [10, 15], name: '水官大帝聖誕（下元）', re: /三官|水官|三界公/ },
];

// ── XML → 物件陣列（不靠套件；資料是一層層的 <列><欄>值</欄>…</列>） ──
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unent = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m);
/** 把重複出現的「只有葉子欄位」的元素轉成 { 欄名: 值 } 陣列 */
export function parseRecords(xml) {
  const out = [], stack = [];
  const re = /<!\[CDATA\[[\s\S]*?\]\]>|<(\/?)([^\s>\/!?]+)[^>]*?(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(xml))) {
    if (m[0].startsWith('<![CDATA[')) { if (stack.length) stack.at(-1).text += m[0]; continue; }
    if (m[4] != null) { if (stack.length) stack.at(-1).text += m[4]; continue; }
    const [, close, tag, self] = m;
    if (!close && !self) { stack.push({ tag, text: '', kids: null }); continue; }
    if (self) { if (stack.length) (stack.at(-1).kids ||= {})[tag] = ''; continue; }
    const node = stack.pop(); if (!node) continue;
    const parent = stack.at(-1);
    if (node.kids) { out.push(node.kids); }
    else if (parent) { (parent.kids ||= {})[node.tag] = unent(node.text).trim(); }
  }
  return out;
}
/** 從一筆資料挑出第一個欄名符合的值 */
export function pick(rec, ...res) {
  const keys = Object.keys(rec);
  for (const r of res) { const k = keys.find(k => r.test(k)); if (k != null && rec[k] !== '') return rec[k]; }
  return '';
}
/** 「臺北市中正區」→ ['臺北市', '中正區'] */
export function splitArea(s) {
  s = String(s || '').replace(/台/g, '臺').trim();
  const m = s.match(/^(.{2,3}?[縣市])(.*)$/);
  return m ? [m[1], m[2]] : [s, ''];
}
const normName = s => String(s || '').replace(/台/g, '臺').replace(/[\s（）()「」]/g, '');

/** 寺廟原始一筆 → 精簡列 [名稱, 神祇索引, 分組, 教別索引, 縣市, 鄉鎮區, 經度, 緯度]；座標不在臺澎金馬就 null */
export function compactTemple(rec) {
  const name = normName(pick(rec, /寺廟名稱|^名稱$|TempleName|^Name$/i));
  const lng = Number(pick(rec, /WGS84X|經度|^lng$|longitude/i)), lat = Number(pick(rec, /WGS84Y|緯度|^lat$|latitude/i));
  if (!name || !(lat > 21.7 && lat < 26.5 && lng > 118 && lng < 122.2)) return null;
  let [city, dist] = splitArea(pick(rec, /行政區|區別|縣市|^區域$/));
  const [addrCity, rest] = splitArea(pick(rec, /地址|Address/i));
  // 行政區欄只有縣市時，鄉鎮區從地址取（只取到鄉鎮區，不保留門牌）
  if (!dist && (addrCity === city || !/[縣市]$/.test(city))) dist = (rest.match(/^(.{1,4}?[區鄉鎮市])/) || [])[1] || '';
  return {
    name, god: pick(rec, /主祀神|主祀|Deity/i).replace(/\s+/g, '') || '（未登記）',
    religion: pick(rec, /^教別$|^宗教別$/) || '', city: /[縣市]$/.test(city) ? city : addrCity, dist,
    lng: Math.round(lng * 1e5) / 1e5, lat: Math.round(lat * 1e5) / 1e5,
  };
}
/** 慶典原始一筆 → { name, org, md:[月,日], solar, city }；日期讀不出來就 null */
export function compactFestival(rec) {
  const name = String(pick(rec, /慶.*典名稱|祭典名稱|慶典|活動名稱/) || '').trim();
  const org = normName(pick(rec, /宗教團體|寺廟名稱|團體名稱|主辦/));
  const ds = String(pick(rec, /日期|時間/) || '');
  const m = ds.match(/(\d{1,2})\s*[\/月.-]\s*(\d{1,2})/);
  if (!name || !org || !m) return null;
  const mm = +m[1], dd = +m[2]; if (!(mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31)) return null;
  return { name, org, md: [mm, dd], solar: /國曆|陽曆|西曆/.test(ds + name), city: splitArea(pick(rec, /區別|行政區|地址/))[0] };
}
/** 慶典對到寺廟：同名（同縣市優先）；回傳寺廟索引或 -1 */
export function matchTemple(fest, index) {
  const cands = index.get(fest.org); if (!cands) return -1;
  return (cands.find(c => c.city === fest.city) || cands[0]).i;
}

// ── 網站端 ──
export const FIELDS = ['name', 'godIdx', 'group', 'relIdx', 'city', 'dist', 'lng', 'lat'];
/** 精簡資料 → 物件陣列（網站載入後用） */
export function expand(doc) {
  const temples = doc.items.map((r, i) => ({ i, id: 't' + i, name: r[0], god: doc.gods[r[1]], group: r[2], religion: doc.religions[r[3]], city: r[4], dist: r[5], lng: r[6], lat: r[7], fests: [] }));
  for (const f of doc.festivals || []) { const [m, d, solar, name, ti] = f; const t = temples[ti]; if (t) t.fests.push({ md: [m, d], solar: !!solar, name }); }
  return temples;
}
/** 篩選：groups（Set）、text（名稱／神祇／地名）、only（Set of temple id，例如今天過生日的） */
export function filterTemples(all, { groups, text, only } = {}) {
  const q = String(text || '').replace(/台/g, '臺').trim();
  return all.filter(t => (!groups || groups.has(t.group)) && (!only || only.has(t.id)) && (!q || (t.name + t.god + t.city + t.dist).includes(q)));
}
export const countByGroup = list => list.reduce((o, t) => (o[t.group] = (o[t.group] || 0) + 1, o), {});
const sameMD = (a, month, day) => a[0] === month && a[1] === day;
/** 某個農曆月日（非閏月）：通行的神明聖誕＋全臺有登記慶典的宮廟 */
export function birthdaysOn(all, { month, day, leap }) {
  if (leap) return { names: [], temples: [] };
  const names = BIRTHDAYS.filter(b => sameMD(b.md, month, day));
  const hit = new Set();
  // 宮廟自己登記的慶典（農曆）
  for (const t of all) if (t.fests.some(f => !f.solar && sameMD(f.md, month, day))) hit.add(t);
  // 沒登記慶典、但主祀神祇是今天聖誕的
  if (names.length) for (const t of all) if (!t.fests.length && names.some(b => b.re.test(t.god))) hit.add(t);
  return { names, temples: [...hit] };
}
/** 某天登記的慶典名稱排行（例：福德正神聖誕 812 間） */
export function festivalNamesOn(temples, { month, day }) {
  const c = {};
  for (const t of temples) for (const f of t.fests) if (!f.solar && sameMD(f.md, month, day)) c[f.name] = (c[f.name] || 0) + 1;
  return Object.entries(c).sort((a, b) => b[1] - a[1]);
}
/** 一年 12 個農曆月，每天有幾間宮廟過慶典（日曆用） */
export function calendarCounts(all) {
  const grid = Array.from({ length: 12 }, () => new Array(30).fill(0));
  for (const t of all) for (const f of t.fests) if (!f.solar && f.md[1] <= 30) grid[f.md[0] - 1][f.md[1] - 1]++;
  return grid;
}
