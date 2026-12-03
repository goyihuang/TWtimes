// 片場「用說的搭景」：把中文指令（打字或語音）轉成片場動作。純函式，不需要網路、不需要 API 金鑰，可在 Node 測試。
// 構想借自 CineMap（cinemap.studio）「說『放一座燈塔』」，做法是自己的：規則式解析 → 只放建物庫裡已有的零件、改環境與鏡頭。
//
//   const r = parseCommand('在左邊放三棵椰子樹，改成黃昏下雨', { doc });
//   r.ops   → [{ op:'add', asset:'palm', count:3, where:'left' }, { op:'env', hour:17.9 }, { op:'env', weather:'rain' }]
//   r.notes → 解析時的提醒（找不到的東西、改用替身…）
//   applyOps(doc, r.ops, { frame, assetById, paramsOf }) → { doc, said, added, ui:[…] }
//
// frame：放置參考 { center:[x,z], dir:[dx,dz] }，dir 是攝影機看出去的水平方向（單位向量）。
import { newId } from './doc.js';

// ── 文字正規化與數字 ──
const norm = s => String(s || '').replace(/台/g, '臺').replace(/[，。；;！!？?\n]+/g, '，').replace(/\s+/g, '').trim();
const CN = { 零: 0, 〇: 0, 一: 1, 壹: 1, 二: 2, 兩: 2, 俩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
/** 「三」「十二」「二十五」「12」→ 數字；認不得回傳 NaN */
export function cnNum(s) {
  if (s == null || s === '') return NaN;
  if (/^\d+(\.\d+)?$/.test(s)) return +s;
  if (/^[零〇一壹二兩俩三四五六七八九]$/.test(s)) return CN[s];
  const m = /^([一二兩三四五六七八九])?十([一二三四五六七八九])?$/.exec(s);
  if (m) return (m[1] ? CN[m[1]] : 1) * 10 + (m[2] ? CN[m[2]] : 0);
  return NaN;
}
const NUM = '\\d+(?:\\.\\d+)?|[零〇一壹二兩俩三四五六七八九十]+';
const CLS = '座|棟|間|輛|台|臺|部|棵|株|個|盞|支|根|排|位|隻|條|段|片|塊|塊|處|組|群|張|面';

// ── 年代 ──
const ERA_WORDS = [[/清代|清末|清朝|清國|劉銘傳|府城時/, 'qing'], [/日治|日據|日本時代|昭和|大正|明治|殖民時期/, 'japan'], [/戰後|光復|民國[四五六七]十|五〇年代|六〇年代|七〇年代|眷村/, 'postwar'], [/現代|現在|今天|今日|當代|如今|最新/, 'now']];
export function eraOf(text) {
  for (const [re, k] of ERA_WORDS) if (re.test(text)) return k;
  const y = /(1[6-9]\d\d|20\d\d)\s*年?/.exec(text);
  if (y) { const n = +y[1]; return n < 1895 ? 'qing' : n < 1945 ? 'japan' : n < 1990 ? 'postwar' : 'now'; }
  return null;
}

// ── 名詞 → 建物庫圖項。順序重要：長詞在前。asset 可以是函式（依年代挑版本）──
const byEra = (m, d) => era => m[era] || d;
export const NOUNS = [
  [/臺北車站|臺北驛|臺北停車場|北車/, byEra({ qing: 'taipei-station-1', japan: 'taipei-station-3', postwar: 'taipei-station-4', now: 'taipei-station-5' }, 'taipei-station-5'), '臺北車站'],
  [/臺中驛|臺中車站|臺中火車站/, byEra({ now: 'taichung-2016' }, 'taichung-1917'), '臺中車站'],
  [/臺南停車場|臺南木造站/, 'tainan-1900', '臺南停車場'],
  [/臺南驛|臺南車站|臺南火車站/, 'tainan-1936', '臺南驛'],
  [/基隆驛|基隆車站|基隆火車站/, 'keelung-1908', '基隆驛'],
  [/臺南州廳|文學館/, 'tainan-prefecture-1916', '臺南州廳'],
  [/總統府|總督府/, 'lm-presidential-office', '總統府'],
  [/中正紀念堂|紀念堂/, 'lm-cks-memorial-hall', '中正紀念堂'],
  [/戲劇院/, 'lm-national-theater', '國家戲劇院'],
  [/音樂廳/, 'lm-national-concert-hall', '國家音樂廳'],
  [/雨棚|月臺棚|月臺/, 'tainan-canopy', '月臺雨棚'],
  [/火車站|車站|站房|驛/, byEra({ now: 'taichung-2016', qing: 'taipei-station-1' }, 'taichung-1917'), '車站'],
  [/小南門|重熙門/, byEra({ postwar: 'gate-xiaonanmen-1966', now: 'gate-xiaonanmen-1966' }, 'gate-xiaonanmen-qing'), '小南門'],
  [/北門|承恩門/, 'gate-beimen', '北門'],
  [/東門|景福門/, byEra({ postwar: 'gate-dongmen-1966', now: 'gate-dongmen-1966' }, 'gate-dongmen-qing'), '東門'],
  [/南門|麗正門/, byEra({ postwar: 'gate-nanmen-1966', now: 'gate-nanmen-1966' }, 'gate-nanmen-qing'), '南門'],
  [/西門|寶成門/, 'gate-ximen-qing', '西門'],
  [/城門/, 'gate-beimen', '城門'],
  [/城牆|城垣/, 'city-wall', '城牆'],
  [/一排街屋|整排街屋|連棟街屋|整條街屋|商店街|街屋群|一排店/, 'shop-row', '整排街屋'],
  [/街屋|店屋|騎樓|店面|商店|店鋪|店舖|老屋/, 'shophouse', '騎樓街屋'],
  [/鷹架|工地|施工/, 'scaffold', '鷹架'],
  [/大樓|高樓|摩天樓|辦公樓|玻璃帷幕/, 'block', '大樓', { h: 60, kind: 'glass', w: 24, d: 20 }],
  [/量體|方塊建築|建築物|建物|房子|房屋/, 'block', '建物量體'],
  [/人力車|黃包車/, 'rickshaw', '人力車'],
  [/公車|客運|巴士|公共汽車/, 'bus', '公車'],
  [/汽車|轎車|計程車|車子|小客車/, 'car', '汽車'],
  [/椰子樹|椰子|棕櫚|大王椰/, 'palm', '椰子樹'],
  [/行道樹|榕樹|大樹|樹木|樹/, 'tree', '樹'],
  [/路燈|街燈|燈柱/, 'lamp', '路燈'],
  [/電線桿|電桿|電線/, 'pole', '電線桿'],
  [/招牌|看板/, 'vsign', '直式招牌'],
  [/銅像|雕像|塑像/, 'statue', '銅像'],
  [/噴水池|噴泉|水池/, 'fountain', '噴水池'],
  [/稻田|水田|田地|農田/, 'paddy', '稻田'],
  [/護城河|河道|河流|小河|溪|水道|河|運河/, 'water', '河道'],
  [/鐵軌|鐵道|軌道|鐵路/, 'rail', '鐵軌'],
  [/廣場|空地/, 'plaza', '廣場'],
  [/馬路|街道|道路|大街|小巷|巷子|路面|路/, 'road', '街道'],
  [/行人|路人|人群|人潮|群眾/, byEra({ japan: 'crowd-old', qing: 'crowd-old' }, 'crowd-now'), '行人'],
  [/演員|站位|主角|替身演員/, 'standin', '演員站位'],
  [/箱子|木箱|方塊|道具/, 'crate', '方塊'],
];
/** 加名詞（AI 生成模型等動態登記的建物）；放在最前面，比通用詞（車站）優先 */
export function registerNoun(word, asset, label = word) {
  const esc = String(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/台/g, '臺');
  if (!esc || NOUNS.some(n => n[1] === asset)) return;
  NOUNS.unshift([new RegExp(esc), asset, label]);
}
// 建物庫沒有的常見建物：用「量體」當替身，名字照叫，提醒使用者
export const STAND_INS = [
  [/燈塔/, '燈塔', { w: 5, d: 5, h: 18, kind: 'plain', wall: '#f2efe6', roof: '#c0392b' }],
  [/廟|寺|宮|祠|媽祖/, '廟（替身）', { w: 14, d: 20, h: 8, kind: 'plain', wall: '#b8452f', roof: '#3d3a36' }],
  [/教堂/, '教堂（替身）', { w: 12, d: 24, h: 14, kind: 'plain', wall: '#ddd5c4' }],
  [/學校|校舍/, '學校（替身）', { w: 60, d: 12, h: 10, kind: 'win', wall: '#e3d8b8' }],
  [/醫院/, '醫院（替身）', { w: 40, d: 20, h: 20, kind: 'win', wall: '#e8e6df' }],
  [/倉庫|工廠|廠房/, '倉庫（替身）', { w: 30, d: 20, h: 9, kind: 'plain', wall: '#9a958a' }],
  [/水塔|塔/, '塔（替身）', { w: 4, d: 4, h: 16, kind: 'plain', wall: '#cfc8b8' }],
  [/碼頭|堤防|防波堤/, '堤防（替身）', { w: 60, d: 6, h: 2, kind: 'plain', wall: '#8d8a83' }],
  [/船|漁船/, '船（替身）', { w: 3, d: 9, h: 2, kind: 'plain', wall: '#4d6d80' }],
];
const CAT_OF = { shophouse: 'shop', 'shop-row': 'shop' };
const SPACING = { shop: 5.5, landmark: 60, gate: 40, block: 26, ground: 0, nature: 7, prop: 4, people: 2.5 };
const DIST = { shop: 14, landmark: 45, gate: 30, block: 40, ground: 0, nature: 10, prop: 8, people: 6 };

// ── 環境字彙 ──
const HOURS = [[/清晨|破曉|日出|天剛亮/, 6.3], [/早上|上午|早晨/, 9], [/中午|正午|正中午/, 12], [/午後|下午/, 15.5], [/斜陽|夕照/, 16.3], [/黃昏|傍晚|夕陽|日落/, 17.9], [/藍調|入夜|天黑/, 18.6], [/深夜|半夜|凌晨/, 0.5], [/晚上|夜晚|夜裡|夜景|夜/, 21]];
const WEATHER = [[/雷雨|颱風|大雨|下雨|雨天|小雨|毛毛雨|雨(?!棚)/, 'rain'], [/濃霧|起霧|霧/, 'fog'], [/陰天|多雲|烏雲|陰/, 'cloudy'], [/沙塵|揚塵|塵土/, 'dust'], [/放晴|晴天|大晴天|晴朗|好天氣|晴/, 'clear']];
const GROUNDS = [[/草地|草皮/, 'grass'], [/柏油/, 'asphalt'], [/石板|磚/, 'pavers'], [/泥土|土路|黃土/, 'dirt'], [/水泥/, 'concrete'], [/攝影棚|灰色/, 'studio']];
const LOOKS = [[/清末|手彩/, 'qing'], [/銀鹽|褐調|老照片|昭和|日治色/, 'showa'], [/褪色|六〇年代|戰後色/, 'fade60'], [/負片|八〇年代/, 'film85'], [/數位|今日色/, 'now'], [/原色|不要調色|取消調色/, 'none']];
const MOVES = [[/希區柯克|眩暈鏡頭|滑動變焦|dolly ?zoom|vertigo/i, 'dollyzoom'], [/縮時|時間流逝|一整天|日轉夜|time.?lapse/i, 'timelapse'], [/手持|晃動|跟著走|紀錄片感/, 'handheld'], [/直搖|往上搖|由下往上|抬頭看|仰拍上去|tilt/i, 'tilt'], [/變焦|zoom ?in|光學推近/i, 'zoom'], [/推軌|推近|往前推|推進/, 'dolly'], [/拉遠|往後拉|後退/, 'pullback'], [/橫移|平移|側移/, 'truck'], [/升降|升起|上升|空拍|升高/, 'crane'], [/環繞|繞一圈|繞著|轉一圈/, 'orbit'], [/搖攝|搖鏡|甩鏡/, 'pan'], [/定鏡|固定鏡頭|不動/, 'still']];
// 空拍運鏡（shot.js DRONES）：說到空拍、無人機或這些動作就用空拍版
const DRONE_MOVES = [[/環繞拉升|繞.{0,4}(升|拉高)|空拍.{0,4}環繞|無人機.{0,4}環繞/, 'orbitRise'], [/揭幕|升起.{0,6}看到|揭開/, 'reveal'], [/飛越|飛過/, 'flyover'], [/俯衝/, 'dive'], [/螺旋/, 'spiral'], [/正上方|垂直俯拍|俯視|上帝視角/, 'topdown'], [/拉高遠離|往後上方|飛遠|退開/, 'dronie'], [/低空|掠過|掃過/, 'sweep']];
const TEMPLATE_WORDS = [[/日治站前|臺中驛站前|昭和街/, 'showa'], [/府城北門|北門外|清末城外/, 'qing'], [/現代站前|臺中車站前/, 'now'], [/空白片場|空白|從頭開始/, 'blank']];
const pick = (list, s) => { for (const [re, v] of list) if (re.test(s)) return v; return null; };

/** 時刻：「下午三點半」「20:00」「晚上八點」「黃昏」→ 小時（0–24）；沒有就 null */
export function hourOf(s) {
  const m = new RegExp(`(${NUM})\\s*(?:[:：](\\d{1,2})|[點点時]\\s*(半|${NUM}分?)?)`).exec(s);
  if (m) {
    let h = cnNum(m[1]); if (!Number.isFinite(h)) return null;
    let min = m[2] != null ? +m[2] : m[3] === '半' ? 30 : m[3] ? cnNum(m[3].replace('分', '')) : 0;
    if (!Number.isFinite(min)) min = 0;
    if (/下午|晚上|傍晚|黃昏|夜/.test(s) && h < 12) h += 12;
    if (/凌晨|半夜/.test(s) && h === 12) h = 0;
    if (h >= 0 && h <= 24) return Math.min(24, h + min / 60);
  }
  return pick(HOURS, s);
}

function findNoun(s, era) {
  for (const [re, asset, label, preset] of NOUNS) {
    const m = re.exec(s); if (!m) continue;
    return { asset: typeof asset === 'function' ? asset(era) : asset, label, preset, index: m.index, word: m[0] };
  }
  for (const [re, label, params] of STAND_INS) { const m = re.exec(s); if (m) return { asset: 'block', label, preset: params, standIn: true, index: m.index, word: m[0] }; }
  return null;
}
function countOf(s) {
  const m = new RegExp(`(${NUM})\\s*(?:${CLS})`).exec(s);
  if (m) { const n = cnNum(m[1]); if (Number.isFinite(n)) return Math.max(1, Math.min(40, Math.round(n))); }
  if (/一排|整排|一列|一整條/.test(s)) return 6;
  if (/很多|一堆|一片|大片|滿滿|許多|成排/.test(s)) return 8;
  if (/幾|一些|一點|數/.test(s)) return 3;
  return 1;
}
function whereOf(s) {
  if (/兩側|兩邊|兩旁|沿路|沿街|夾道|左右/.test(s)) return 'both';
  if (/左/.test(s)) return 'left';
  if (/右/.test(s)) return 'right';
  if (/遠處|遠方|後面|後方|背景|盡頭|遠景/.test(s)) return 'far';
  if (/前面|前方|近處|眼前|鏡頭前|前景/.test(s)) return 'near';
  if (/中間|中央|正中|中心/.test(s)) return 'center';
  return null;
}
function paramsFrom(s, asset) {
  const p = {};
  const fl = new RegExp(`(${NUM})\\s*(?:層樓?|樓)`).exec(s); if (fl && /shop/.test(asset)) p.floors = Math.max(1, Math.min(12, cnNum(fl[1])));
  const h = new RegExp(`(?:高|高度)\\s*(${NUM})\\s*(?:米|公尺|m)`).exec(s); if (h) p.h = cnNum(h[1]);
  const w = new RegExp(`(?:寬|路寬|寬度)\\s*(${NUM})\\s*(?:米|公尺|m)`).exec(s); if (w) p.width = cnNum(w[1]);
  const L = new RegExp(`(?:長|長度)\\s*(${NUM})\\s*(?:米|公尺|m)`).exec(s); if (L) p.length = cnNum(L[1]);
  const era = eraOf(s);
  if (era && /shop/.test(asset)) p.era = era === 'now' || era === 'postwar' ? 'new' : 'old';
  if (asset === 'lamp' && era) p.style = era === 'now' || era === 'postwar' ? 'modern' : 'showa';
  if (asset === 'road') { const g = pick(GROUNDS, s); if (g && g !== 'grass' && g !== 'studio') p.surface = g; }
  for (const k of Object.keys(p)) if (!Number.isFinite(p[k]) && typeof p[k] !== 'string') delete p[k];
  return p;
}
const REF_RE = /在(.{1,10}?)(?:的)?(旁邊|附近|前面|前方|後面|後方|左邊|右邊|左側|右側|兩側|兩邊|周圍|對面)/;

/** 把一段話切成子句，逐句解析成動作 */
export function parseCommand(text, { doc = null, era: eraDefault = null } = {}) {
  const ops = [], notes = [], unknown = [];
  const all = norm(text); if (!all) return { ops, notes, unknown };
  const era0 = eraOf(all) || eraDefault;
  // 「然後」「再」「並且」「還有」也當作分隔；「和」「跟」只在後面接動詞時分句（「放樹和路燈」保持一句再拆名詞）
  const clauses = all.split(/，|然後|接著|並且|還有|另外|再來|(?=再(?:放|加|擺|蓋|種|改|換|把))/).filter(Boolean);
  for (const c of clauses) {
    let hit = false;
    if (/^(復原|還原|取消|上一步|undo)$|復原一下|退回上一步|回到上一步/.test(c)) { ops.push({ op: 'undo' }); continue; }
    if (/清空|全部清掉|全部刪掉|全部拿掉|砍掉重練|全部移除/.test(c)) { ops.push({ op: 'clear' }); continue; }
    const tpl = /換成|改成|打開|開啟|用|載入|來個/.test(c) && pick(TEMPLATE_WORDS, c);
    if (tpl && /範本|片場|站前|北門外|空白/.test(c)) { ops.push({ op: 'template', key: tpl }); continue; }

    // 刪除
    if (/刪|拿掉|移除|去掉|清掉|不要|拆掉|搬走/.test(c)) {
      const n = findNoun(c, era0);
      if (n) { const cnt = new RegExp(`(${NUM})\\s*(?:${CLS})`).test(c) && !/全部|所有/.test(c) ? countOf(c) : 0; /* 0＝全部 */ ops.push({ op: 'remove', asset: n.asset, label: n.label, count: cnt, standIn: n.standIn }); continue; }
      if (/這個|選取|它|那個/.test(c)) { ops.push({ op: 'removeSelected' }); continue; }
    }

    // 鏡頭
    const dr = pick(DRONE_MOVES, c) || (/空拍|無人機|鳥瞰/.test(c) && /鏡頭|運鏡|拍|飛|來/.test(c) && !pick(MOVES, c.replace(/空拍/g, '')) ? 'orbitRise' : null);
    if (dr && (/空拍|無人機|鏡頭|運鏡|攝影機|拍|飛/.test(c) || !findNoun(c, era0))) {
      const sec = new RegExp(`(${NUM})\\s*秒`).exec(c);
      ops.push({ op: 'camera', drone: dr, seconds: sec ? Math.max(3, Math.min(60, cnNum(sec[1]))) : 12 }); hit = true;
    }
    const mv = dr ? null : pick(MOVES, c);
    if (mv && /鏡頭|運鏡|攝影機|鏡|拍/.test(c) || mv && !findNoun(c, era0)) {
      const sec = new RegExp(`(${NUM})\\s*秒`).exec(c);
      ops.push({ op: 'camera', move: mv, seconds: sec ? Math.max(2, Math.min(60, cnNum(sec[1]))) : 8 }); hit = true;
    }
    const lens = /(\d{2,3})\s*(?:mm|毫米|釐米)/i.exec(c) || (/廣角/.test(c) ? [0, 24] : /長鏡頭|望遠/.test(c) ? [0, 85] : /標準鏡/.test(c) ? [0, 50] : null);
    if (lens) { ops.push({ op: 'lens', focal: +lens[1] }); hit = true; }

    // 新增（有動詞，或句子只有名詞）
    const ref = REF_RE.exec(c);
    let body = ref ? c.replace(ref[0], ref[2]) : c;
    const refNoun = ref ? findNoun(ref[1], era0) : null;
    const addVerb = /放|加|擺|蓋|種|建|來|新增|插|停|立|搭|弄|要|給我|安排|生成|造/.test(body);
    // 一句多個名詞：「放三棵樹和兩盞路燈」→ 依「和、跟、與、及、、」拆開
    const parts = body.split(/和|跟|與|及|、|以及/).filter(Boolean);
    let addedHere = false;
    for (const part of parts) {
      const n = findNoun(part, era0); if (!n) continue;
      if (!addVerb) { // 沒有動詞時，只有「三棵椰子樹」「左邊一排街屋」這種純名詞句才算放東西
        const rest = part.replace(n.word, '').replace(new RegExp(`(${NUM})\\s*(?:${CLS})?`), '').replace(/左邊|右邊|左側|右側|兩側|兩邊|兩旁|沿路|遠處|遠方|前面|後面|中間|日治|清代|現代|戰後|的|一排|很多|一些/g, '');
        if (rest.length > 2 || hit) continue;
      }
      const params = { ...(n.preset || {}), ...paramsFrom(part + (parts.length === 1 ? '' : c), n.asset) };
      const op = { op: 'add', asset: n.asset, label: n.label, count: countOf(part), where: whereOf(part) || whereOf(c.replace(part, '')) || (ref ? whereOf(ref[2]) : null), params };
      if (refNoun) op.ref = { asset: refNoun.asset, label: refNoun.label };
      if (n.standIn) { op.standIn = true; notes.push(`建物庫還沒有「${n.word}」，先放量體替身「${n.label}」，之後可換成正式模型。`); }
      if (n.asset === 'shophouse' && (op.count >= 3 || /排|列|整條/.test(part))) { if (/排|列|整條/.test(part) && !new RegExp(`(${NUM})\\s*(?:棟|間)`).test(part)) op.count = 6; op.asset = 'shop-row'; op.label = '整排街屋'; op.params = { ...op.params, count: op.count }; op.count = 1; }
      ops.push(op); addedHere = hit = true;
    }

    // 環境
    const h = /點燈|一點點|有點/.test(c) && !/[0-9一二兩三四五六七八九十]+[點:：]/.test(c) ? pick(HOURS, c) : hourOf(c);
    if (h != null) { ops.push({ op: 'env', hour: h }); hit = true; }
    const w = pick(WEATHER, c.replace(/雨棚|晴空/, ''));
    if (w) { ops.push({ op: 'env', weather: w, ...(w === 'fog' ? { fog: /濃霧|大霧/.test(c) ? 0.65 : 0.35 } : w === 'clear' ? { fog: 0 } : {}) }); hit = true; }
    if (/地面|地板|地上|鋪/.test(c)) { const g = pick(GROUNDS, c); if (g) { ops.push({ op: 'env', ground: g }); hit = true; } }
    const gs = new RegExp(`(?:地面|範圍|場地)[^，]*?(${NUM})\\s*(公里|km|公尺|米|m)`, 'i').exec(c);
    if (gs) { const v = cnNum(gs[1]) * (/公里|km/i.test(gs[2]) ? 1000 : 1); if (Number.isFinite(v)) { ops.push({ op: 'env', groundSize: Math.max(60, Math.min(2000, v)) }); hit = true; } }
    if (/調色|色調|濾鏡|風格|色彩/.test(c)) { const l = pick(LOOKS, c); if (l) { ops.push({ op: 'env', lut: l }); hit = true; } }
    if (/關(掉)?路燈|路燈關|不要開燈/.test(c)) { ops.push({ op: 'env', lights: false }); hit = true; }
    else if (/開(啟)?路燈|點亮路燈|點燈/.test(c)) { ops.push({ op: 'env', lights: true }); hit = true; }
    if (/縮時|時間流逝/.test(c)) { const to = hourOf(c.split(/到|至/)[1] || '') ?? null; ops.push({ op: 'lapse', to }); hit = true; }

    // 修改選取的物件：「改成五層樓」「高 30 米」
    if (!hit && /改|變|調|換|加高|降/.test(c)) {
      const p = paramsFrom(c, 'shop'); delete p.era;
      if (Object.keys(p).length) { ops.push({ op: 'setSelected', params: p }); hit = true; }
    }
    if (!hit && addVerb) {
      const what = body.replace(/^.*?(放|加|擺|蓋|種|建|來|新增|插|停|立|搭|弄|要|給我|安排|生成|造)/, '').replace(new RegExp(`^(${NUM})?\\s*(?:${CLS})?`), '').slice(0, 12);
      notes.push(`建物庫找不到「${what || c}」。試試：街屋、車站、城門、椰子樹、路燈、人力車、公車、稻田、河道…`);
    }
    if (!hit) unknown.push(c);
  }
  if (unknown.length && !ops.length && !notes.length) notes.push('聽不太懂。可以這樣說：「左邊放一排日治街屋」「改成黃昏下雨」「鏡頭推軌 10 秒」。');
  return { ops, notes, unknown };
}

// ── 套用 ──
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const yawToward = (vx, vz) => Math.round(deg(Math.atan2(vx, vz)) / 15) * 15;

/** 估一個物件的平面半徑（避讓用），不必建模型 */
function radiusOf(it, assetById) {
  const a = assetById[it.asset], cat = CAT_OF[it.asset] || a?.cat, p = it.params || {};
  if (it.asset === 'shop-row') return (p.count || 6) * (p.width || 5) / 2;
  if (cat === 'block') return Math.max(p.w || 16, p.d || 14) / 2;
  if (cat === 'ground') return 0;
  return { shop: 4, landmark: 30, gate: 15, nature: 3, prop: 1.5, people: 1 }[cat] ?? 3;
}

/**
 * 依序套用動作，回傳新的場景（不改原本的）。
 * ctx: { frame:{center,dir}, assetById, paramsOf, selected }
 * 回傳 ui：給介面處理的動作（undo、template、camera、lens、removeSelected、setSelected）
 */
export function applyOps(doc0, ops, { frame = { center: [0, 0], dir: [0, -1] }, assetById, paramsOf = (a, r) => ({ ...r }), selected = null, rng = Math.random } = {}) {
  const doc = structuredClone(doc0), said = [], added = [], ui = [];
  const [dx0, dz0] = frame.dir; const L0 = Math.hypot(dx0, dz0) || 1; const fwd = [dx0 / L0, dz0 / L0], right = [-fwd[1], fwd[0]];
  const WEATHER_NAME = { clear: '晴', cloudy: '陰', rain: '雨', fog: '霧', dust: '揚塵' };
  const hh = h => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`;
  const occupied = (x, z, r) => doc.items.some(o => { const R = radiusOf(o, assetById); return R > 0 && Math.hypot(o.at[0] - x, o.at[1] - z) < R + r; });
  for (const op of ops) {
    if (op.op === 'env') {
      const parts = [];
      if (op.hour != null) { doc.env.hour = op.hour; parts.push('時刻 ' + hh(op.hour)); }
      if (op.weather) { doc.env.weather = op.weather; parts.push('天氣 ' + WEATHER_NAME[op.weather]); }
      if (op.fog != null) doc.env.fog = op.fog;
      if (op.ground) { doc.env.ground = op.ground; parts.push('地面換了'); }
      if (op.groundSize) { doc.env.groundSize = op.groundSize; parts.push(`地面範圍 ${op.groundSize >= 1000 ? op.groundSize / 1000 + ' km' : op.groundSize + ' m'}`); }
      if (op.lut) { doc.env.lut = op.lut; parts.push('調色換了'); }
      if (op.lights != null) { doc.env.lights = op.lights; parts.push(op.lights ? '路燈開' : '路燈關'); }
      if (parts.length) said.push(parts.join('、'));
    } else if (op.op === 'lapse') {
      doc.shot.lapseTo = op.to ?? Math.min(24, doc.env.hour + 3); said.push('縮時到 ' + hh(doc.shot.lapseTo));
    } else if (op.op === 'clear') {
      doc.items = []; said.push('清空了片場');
    } else if (op.op === 'remove') {
      const match = doc.items.filter(o => o.asset === op.asset && (!op.standIn || o.name === op.label));
      const kill = new Set((op.count ? match.slice(-Math.min(match.length, op.count)) : match).map(o => o.id));
      doc.items = doc.items.filter(o => !kill.has(o.id));
      said.push(kill.size ? `拿掉 ${kill.size} 個${op.label}` : `場上沒有${op.label}`);
    } else if (op.op === 'add') {
      const a = assetById[op.asset]; if (!a) continue;
      const cat = CAT_OF[op.asset] || a.cat;
      // 錨點：指名參考物（「在車站旁邊」）→ 那個物件；否則畫面中心
      let anchor = frame.center, anchorR = 0;
      if (op.ref) {
        const r = [...doc.items].reverse().find(o => o.asset === op.ref.asset) || [...doc.items].reverse().find(o => (assetById[o.asset]?.name || '').includes(op.ref.label));
        if (r) { anchor = r.at; anchorR = radiusOf(r, assetById); } else said.push(`（場上沒有${op.ref.label}，改放在畫面中央）`);
      }
      const sp = op.asset === 'shop-row' ? 0 : SPACING[cat] ?? 5, n = op.count || 1;
      const base = anchorR ? anchorR + (SPACING[cat] || 4) : DIST[cat] ?? 8;
      const lines = [];
      const P = (u, v) => [anchor[0] + right[0] * u + fwd[0] * v, anchor[1] + right[1] * u + fwd[1] * v];
      const w = op.where;
      if (w === 'both') {
        const off = Math.max(op.ref ? anchorR + 4 : 8, 7);
        for (const s of [-1, 1]) for (let i = 0; i < Math.ceil(n / (n > 1 ? 2 : 1)); i++) lines.push({ at: P(s * off, (i - (Math.ceil(n / 2) - 1) / 2) * Math.max(sp, 4)), face: [-right[0] * s, -right[1] * s] });
      } else {
        const u0 = w === 'left' ? -base : w === 'right' ? base : 0;
        const v0 = w === 'far' ? base * 1.6 : w === 'near' ? -base * 0.6 : (w === 'left' || w === 'right' ? 0 : (cat === 'ground' ? 0 : op.ref ? -base : base * 0.5));
        const along = (w === 'left' || w === 'right') ? fwd : right;
        for (let i = 0; i < n; i++) { const k = (i - (n - 1) / 2) * sp; const p = P(u0, v0); lines.push({ at: [p[0] + along[0] * k, p[1] + along[1] * k], face: w === 'left' ? right : w === 'right' ? [-right[0], -right[1]] : [-fwd[0], -fwd[1]] }); }
      }
      // 街屋排、道路：沿著視線方向放；街屋正面朝路中央
      const r0 = radiusOf({ asset: op.asset, params: op.params }, assetById);
      let seed = Math.floor(rng() * 90) + 3;
      for (const L of lines) {
        let [x, z] = L.at;
        if (cat !== 'ground') for (let t = 0; t < 14 && occupied(x, z, r0 * 0.8); t++) { x += fwd[0] * Math.max(3, r0); z += fwd[1] * Math.max(3, r0); }
        let yaw = yawToward(L.face[0], L.face[1]);
        if (op.asset === 'road' || op.asset === 'rail' || op.asset === 'water') yaw = yawToward(right[0], right[1]) + (op.asset === 'road' ? 0 : 90);
        if (op.asset === 'road') yaw = yawToward(fwd[0], fwd[1]);
        if (op.asset === 'shop-row' && (w === 'left' || w === 'right' || w === 'both')) yaw += 0; // 整排沿 local X 展開，正面朝路即可
        const raw = { ...op.params }; if ('seed' in (a.params || {}) && raw.seed == null) raw.seed = seed++;
        const it = { id: newId(), asset: op.asset, at: [Math.round(x * 2) / 2, Math.round(z * 2) / 2], y: 0, yaw, scale: 1, params: paramsOf(a, raw) };
        if (op.standIn) it.name = op.label;
        if (op.asset === 'shop-row' && (w === 'left' || w === 'right' || w === 'both')) it.yaw = yawToward(L.face[0], L.face[1]);
        doc.items.push(it); added.push(it.id);
      }
      said.push(`放了${lines.length > 1 ? ' ' + lines.length + ' 個' : ''}${op.label}${w ? '（' + { left: '左邊', right: '右邊', far: '遠處', near: '前面', center: '中間', both: '兩側' }[w] + '）' : ''}`);
    } else ui.push(op);
  }
  return { doc, said, added, ui };
}

/** 語音辨識是否可用（Chrome、Edge、Safari 有；Firefox 沒有） */
export const speechSupported = () => typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);
