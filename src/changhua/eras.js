// 彰化站與扇形車庫五個年代。confidence：A 有照片或官方文字直接佐證；B 依照片比例推估；C 示意。
// 年代欄位：station 站房世代（src/sites/changhua-station.js）、skin 第三代站房外觀、roundhouse 扇形車庫（false／'1922'／'modern'）、
// locos 庫內機車 [[股, 車種]]、plaza／roads／blocks／traffic 街景、train 月臺列車、catenary 架空線。
import { stationToWorld } from '../sites/changhua-station-geo.js';

export const ERAS = [
  {
    id: '1905', year: '1905', name: '第一代木造彰化驛', en: 'SHŌKA STATION · 1905',
    story: '1905 年縱貫線通到彰化，車站是一棟木造平房，四坡瓦頂下整排雨庇，正中一座小山牆玄關；站前是黃土廣場，入口立著石柱與鐵欄杆。扇形車庫還要再等 17 年。',
    station: '1905', roundhouse: false, plaza: 'earth', roads: 'earth', blocks: 'tile', traffic: 'rickshaw', train: 'steam', gate: true,
    grade: { sat: 0.6, con: 1.12, warm: 0.45, sepia: 0.3, lift: 0.0, vig: 0.4, grain: 0.045, paper: 0.08, teal: 0 },
    evidence: [['站房外觀（平房、四坡頂、雨庇、山牆玄關）', 'A', '〈建於明治37年(1904年)彰化站第一代站房〉、〈山海線的匯合點－彰化站〉館藏照片'], ['通車年份', 'A', '1905 年 3 月 26 日彰化驛開業（臺鐵站史）'], ['站房長寬', 'B', '照片比例推估，長約 38 m'], ['站前石柱與欄杆', 'A', '同上兩張照片'], ['周邊街屋', 'C', '以現代主要道路兩側位置示意，非當年測繪']],
  },
  {
    id: '1935', year: '1935', name: '唐破風站房與扇形車庫', en: 'SHŌKA STATION & ROUNDHOUSE · 1935',
    story: '1918 年改建的第二代站房：三棟腰折大屋頂並列，中央山牆露出木骨與三個橢圓窗，正門是弧形唐破風玄關。1922 年海線通車、彰化成為山海線交會點，同年 10 月十二股扇形車庫啟用，蒸汽機車在轉車臺上調頭進庫。',
    station: '1918', roundhouse: '1922', locos: [[2, 'steam'], [5, 'steam'], [6, 'steam'], [9, 'steam']], waterTower: true,
    plaza: 'gravel', roads: 'gravel', blocks: 'shophouse', traffic: 'early', train: 'steam',
    grade: { sat: 0.8, con: 1.06, warm: 0.45, sepia: 0.14, lift: 0.03, vig: 0.34, grain: 0.03, paper: 0.06, teal: 0 },
    evidence: [['站房立面（三棟腰折屋頂、橢圓窗、唐破風）', 'A', '日治明信片〈彰化停車場〉兩張、〈約1930年代彰化車站〉上色照'], ['第二代站房落成年', 'A', '1918 年（臺鐵站史）'], ['扇形車庫啟用與股數', 'A', '1922 年 10 月啟用、十二股（報導者 2022、聯合新聞網 2025）'], ['車庫位置與庫門', 'A', 'OpenStreetMap 軌道與外框'], ['樓高與屋頂坡度', 'B', '照片比例推估'], ['水塔、機車停放位置', 'C', '示意']],
  },
  {
    id: '1959', year: '1959', name: '第三代混凝土站房落成', en: 'CHANGHUA STATION · 1959',
    story: '1958 年底完工、1959 年 6 月 15 日啟用的鋼筋混凝土站房：中央塔樓整面格子窗，塔頂一字排開「站車化彰」由右向左讀，兩側二層樓，前方十四跨連續弧形雨庇。扇形車庫仍是蒸汽機車的家。',
    station: '1959', skin: '1959', roundhouse: '1922', locos: [[1, 'steam'], [3, 'steam'], [6, 'steam'], [8, 'steam'], [11, 'steam']], waterTower: true,
    plaza: 'asphalt', roads: 'asphalt', blocks: 'postwar', traffic: 'postwar', train: 'steam',
    grade: { sat: 0.86, con: 1.05, warm: 0.36, sepia: 0.08, lift: 0.05, vig: 0.3, grain: 0.035, paper: 0, teal: 0.12 },
    evidence: [['站房外觀（塔樓格子窗、弧形雨庇、塔頂字）', 'A', '〈民國48年的彰化站〉照片'], ['完工與啟用日期', 'A', '1958-12-10 完工、1959-06-15 啟用（臺鐵站史）'], ['側翼長度、塔樓位置', 'B', 'OSM 外框＋照片比例推估'], ['街屋高度', 'C', '以現代街廓位置示意 2–4 層']],
  },
  {
    id: '2019', year: '2019', name: '整修前的彰化站', en: 'CHANGHUA STATION · 2019',
    story: '同一棟 1959 年站房，外牆換上米褐面磚與棕色壁柱，塔頂藍字「彰化車站 CHANGHUA STATION」。站前圓環種著大王椰子，扇形車庫成了全臺僅存、仍在使用的鐵道古蹟，柴電機車與保存的蒸汽機車並排進庫，觀景臺上擠滿遊客。',
    station: '1959', skin: '2019', roundhouse: 'modern', locos: [[0, 'steam'], [3, 'diesel'], [4, 'diesel'], [6, 'diesel'], [7, 'dieselBlue'], [9, 'diesel'], [11, 'steam']],
    plaza: 'roundabout', roads: 'asphalt', blocks: 'osm', traffic: 'modern', train: 'emu', catenary: true, palms: true, skip: ['扇形車庫停車場'],
    grade: { sat: 1.0, con: 1.03, warm: 0.12, sepia: 0, lift: 0.02, vig: 0.24, grain: 0.02, paper: 0, teal: 0.25 },
    evidence: [['站房外觀與招牌', 'A', '〈民國109年整修前的彰化站〉照片（2020 年以前）'], ['扇形車庫現況', 'A', '2000 年縣定古蹟、2022 年 8 月 1 日公告國定古蹟（報導者 2022）'], ['周邊建物', 'A', 'OpenStreetMap 外框（缺高度者以 3–5 層推估，外牆與屋頂色為示意）'], ['庫內機車', 'B', '照片可見 CK124、DT668 與 R 型柴電機車，停放股道為示意']],
  },
  {
    id: '2026', year: '2026', name: '今日彰化站', en: 'CHANGHUA STATION · TODAY',
    story: '站房正面換成深灰框與菱格玻璃屏，藍字站名嵌在玻璃後；側翼改成玻璃磚窗，屋頂加了欄杆。2024 年 1 月扇形車庫停車場啟用、天橋串起前後站；2025 年國慶日扇形車庫與車站同步完成微改造。鐵路高架化仍在規劃，車庫照常運作。',
    station: '1959', skin: '2026', roundhouse: 'modern', locos: [[0, 'steam'], [2, 'diesel'], [4, 'diesel'], [5, 'dieselBlue'], [7, 'diesel'], [10, 'diesel'], [11, 'steam']],
    plaza: 'roundabout', roads: 'asphalt', blocks: 'osm', traffic: 'modern', train: 'emu', catenary: true, palms: true,
    grade: { sat: 0.98, con: 1.04, warm: 0.08, sepia: 0, lift: 0.02, vig: 0.22, grain: 0.02, paper: 0, teal: 0.3 },
    evidence: [['站房新立面', 'A', '2021 年後現地照片（菱格玻璃屏、玻璃磚窗、屋頂欄杆）'], ['扇形車庫停車場', 'A', '彰化縣政府 2024-01-24 新聞稿；OSM 外框'], ['2025 微改造', 'A', '聯合新聞網 2025：扇形車庫 10 月 10 日整修完工、與台灣設計展同步'], ['高架化', 'B', '可行性研究階段（報導者 2022），本場景不畫新站'], ['行人與車輛', 'C', '示意']],
  },
];

// 鏡位：位置、目標、焦距（mm，35mm 等效）。站前鏡位用站房本地座標換算（x 沿站房、z 朝廣場）。
const S = (x, y, z) => { const [X, Z] = stationToWorld(x, z); return [+X.toFixed(1), y, +Z.toFixed(1)]; };
export const SHOTS = [
  { id: 'front', name: '站前正面', pos: S(0, 5.5, 60), target: S(0, 7.5, 4), mm: 26 },
  { id: 'plaza', name: '站前廣場（人眼）', pos: S(-24, 1.65, 42), target: S(2, 6, 8), mm: 26 },
  { id: 'side', name: '斜側街景', pos: S(-72, 12, 62), target: S(0, 6, 0), mm: 32 },
  { id: 'platform', name: '月臺', pos: S(58, 2.6, -33.6), target: S(-30, 3.2, -19), mm: 26 },
  { id: 'roundhouse', name: '扇形車庫正面', pos: [177, 8, -219], target: [166, 4, -276], mm: 22 },
  { id: 'turntable', name: '轉車臺（人眼）', pos: [184, 1.65, -244], target: [165, 3.5, -277], mm: 22 },
  { id: 'roundhouse-air', name: '扇形車庫鳥瞰', pos: [236, 72, -186], target: [166, 0, -268], mm: 30 },
  { id: 'aerial', name: '空拍（車站到車庫）', pos: [340, 270, 250], target: [70, 0, -30], mm: 30 },
  { id: 'plan', name: '正上方配置圖', pos: [80, 1500, -24], target: [80, 0, -25], mm: 60 },
];
