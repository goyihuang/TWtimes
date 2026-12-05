// 基隆車站五個年代（五代站房）。confidence：A 有照片、圖面或官方文字直接佐證；B 依照片比例或地圖推估；C 示意。
// 年代欄位：station 站房世代（src/sites/keelung-station.js：qing／meiji／1908／1967／2015）、skin 第四代外觀、
// rails 軌道（qing 清代舊線通到牛稠港口／jp 日治新線終點在今站／under 地下化）、shore 海岸（old 築港前／now 今）、
// blocks 街屋（tile 瓦厝／row 二三層店屋／postwar 戰後四五層／osm 今日）、roads、traffic、train、ships、catenary。
import { stationToWorld, FIRST_AT } from '../sites/keelung-station-geo.js';

export const ERAS = [
  {
    id: '1891', year: '1891', name: '第一代・雞籠火車票房', en: 'KELUNG STATION · 1891',
    story: '1891 年 10 月，劉銘傳主持的鐵路從雞籠通到水返腳（汐止）。車站設在今站北方約 650 公尺的牛稠港口，是一棟閩南式長屋：土埆牆抹白灰、紅瓦兩坡頂、山牆頂圓弧的「馬背」，鐵道側整排磚柱簷廊，旁邊一座木棧橋伸進港內，貨物直接上船。',
    station: 'qing', rails: 'qing', shore: 'old', blocks: 'tile', roads: 'earth', traffic: null, train: 'steam', ships: 'junk',
    grade: { sat: 0.5, con: 1.12, warm: 0.5, sepia: 0.36, lift: 0.0, vig: 0.42, grain: 0.05, paper: 0.1, teal: 0 },
    evidence: [['站址（今站北方、牛稠港口西四碼頭附近）', 'A', '〈基隆第一代至第五代火車站之位置圖〉、1895 年地形圖標註'], ['站房外觀（閩南長屋、馬背山牆、磚柱簷廊）', 'A', '1895 年日軍畫報〈雞籠火車票房〉'], ['通車日期與面積', 'A', '1891-10-20 雞籠—水返腳通車、票房 73 坪（站史）'], ['棧橋長度、港岸線', 'B', '1898 年基隆港圖比例推估'], ['老街瓦厝', 'C', '以今日街道位置示意，非當年測繪']],
  },
  {
    id: '1900', year: '1900', name: '第二代・明治木造站房', en: 'KĪRUN STATION · 1900',
    story: '1895 年日軍登陸基隆，接收清代鐵路。原址改建一棟日本瓦頂的木造站房，只有 56 坪；鐵道側搭起月臺雨庇，棧橋加長到一百多公尺。港內還是帆船與舢舨，築港工程即將開始，海岸線比今天往內陸多了一大片。',
    station: 'meiji', rails: 'qing', shore: 'old', blocks: 'tile', roads: 'earth', traffic: 'rickshaw', train: 'steam', ships: 'junk',
    grade: { sat: 0.58, con: 1.1, warm: 0.48, sepia: 0.3, lift: 0.0, vig: 0.4, grain: 0.045, paper: 0.08, teal: 0 },
    evidence: [['站址同第一代', 'A', '〈基隆第一代至第五代火車站之位置圖〉、1898 年港圖「停車場」標註'], ['木造瓦頂、56 坪、造價 9,350 圓', 'A', '站史（使用者素材資料夾說明）'], ['站房外形、屋頂樣式', 'B', '同期木造站房照片比例推估'], ['棧橋', 'A', '1898 年港圖「鐵路臨港線棧橋」'], ['港內船隻、街屋', 'C', '示意']],
  },
  {
    id: '1935', year: '1935', name: '第三代・鐘塔紅磚基隆驛', en: 'KĪRUN STATION · 1935',
    story: '市區改正與築港後，車站南移到今址，1908 年 10 月 30 日啟用：紅磚牆、白色飾帶、石板瓦馬薩屋頂，中央鐘塔高 24 公尺，與新竹驛、臺中驛同屬文藝復興樣式。站前是寬闊的廣場，臨港線沿著西岸碼頭一路通到大船旁，蒸汽機車在月臺邊冒煙。',
    station: '1908', rails: 'jp', shore: 'now', blocks: 'row', roads: 'gravel', traffic: 'early', train: 'steam', ships: 'steam', piers: true,
    grade: { sat: 0.82, con: 1.06, warm: 0.42, sepia: 0.12, lift: 0.03, vig: 0.34, grain: 0.03, paper: 0.05, teal: 0 },
    evidence: [['站房立面（鐘塔、馬薩屋頂、紅磚白帶）', 'A', '基隆驛正、背立面圖 1/200；日治彩色明信片〈基隆停車場〉'], ['啟用日期、168 坪', 'A', '1908-10-30（站史）'], ['站房深度', 'B', '立面圖看不到，依 168 坪推估'], ['臨港線、西岸碼頭', 'A', '〈基隆市名所案內圖〉1932；OSM 廢線軌跡'], ['店屋高度與密度', 'C', '沿今日街道示意 2–3 層']],
  },
  {
    id: '1970', year: '1970', name: '第四代・大理石平頂站房', en: 'KEELUNG STATION · 1970',
    story: '1965 年拆掉鐘塔站房，1967 年 1 月 23 日新站落成：鋼筋混凝土平頂、白色大理石外牆、一圈大挑簷，屋頂架著「基隆車站」站名牌。鐵路還沒電氣化，柴電機車拉著客車進站；港邊碼頭停滿貨輪，四、五層的戰後樓房沿街長高。',
    station: '1967', skin: '1967', rails: 'jp', shore: 'now', blocks: 'postwar', roads: 'asphalt', traffic: 'postwar', train: 'diesel', ships: 'cargo', piers: true,
    grade: { sat: 0.86, con: 1.05, warm: 0.3, sepia: 0.06, lift: 0.05, vig: 0.3, grain: 0.035, paper: 0, teal: 0.14 },
    evidence: [['落成日期、造價', 'A', '1967-01-23 完成、造價 800 萬元（站史）'], ['站房外觀（平頂、大挑簷、白牆、屋頂站名牌）', 'A', '使用者素材〈第四代基隆車站〉照片（2010 年代，外牆已加飾板）'], ['站房外框', 'A', 'OSM（今 ANIVERSE 體驗館，43.6 × 17.4 m）'], ['大理石牆面、帶窗', 'B', '照片比例推估'], ['街屋高度', 'C', '示意 3–5 層']],
  },
  {
    id: '2026', year: '2026', name: '第五代・南站與北站', en: 'KEELUNG STATION · TODAY',
    story: '2015 年 6 月 29 日新站啟用，月臺下到地下一樓：南站有菱格玻璃量體、波浪大屋頂和圓筒電梯塔，北站在港西街郵局對面。舊站房 2019 年停用，改成 ANIVERSE 體驗館，日治時期的雕花雨棚月臺保留下來；2024 年 7 月城際轉運站在鐵道上方啟用，站前國門廣場直通海洋廣場。',
    station: '2015', rails: 'under', shore: 'now', blocks: 'osm', roads: 'asphalt', traffic: 'modern', train: 'emu', ships: 'modern', piers: true, catenary: true, elevated: true,
    grade: { sat: 0.98, con: 1.04, warm: 0.08, sepia: 0, lift: 0.02, vig: 0.22, grain: 0.02, paper: 0, teal: 0.3 },
    evidence: [['南、北站啟用與配置', 'A', '2015-06-29 啟用、南站地上多層、北站地面僅出入口（站史）；OSM 外框'], ['南站外觀（波浪屋頂、菱格玻璃、電梯塔）', 'A', '使用者素材〈第五代基隆車站〉照片'], ['城際轉運站', 'A', '2024-07-01 啟用（ETtoday 2024）；OSM 外框 4 層'], ['舊站房改作 ANIVERSE', 'A', '港西街 5 號（yam 2022）；外牆招牌為示意'], ['周邊建物', 'B', 'OSM 外框；OSM 缺建物的街廓以 3–7 層示意補齊（C）']],
  },
];

// 鏡位：站房本地座標換算（x 沿長軸、z 朝站前）。第一代站址另有兩個鏡位。
const S = (x, y, z) => { const [X, Z] = stationToWorld(x, z); return [+X.toFixed(1), y, +Z.toFixed(1)]; };
const F = (dx, y, dz) => [FIRST_AT[0] + dx, y, FIRST_AT[1] + dz];
export const SHOTS = [
  { id: 'front', name: '站前正面', pos: S(0, 6, 62), target: S(0, 8, 2), mm: 26 },
  { id: 'plaza', name: '站前廣場（人眼）', pos: S(-22, 1.65, 40), target: S(4, 7, 4), mm: 26 },
  { id: 'harbor', name: '港邊回望', pos: S(16, 12, 112), target: S(0, 9, 0), mm: 30 },
  { id: 'platform', name: '月臺', pos: S(140, 2.6, -26), target: S(-20, 3.2, -30), mm: 26 },
  { id: 'south', name: '南站與轉運站', pos: S(-60, 18, 40), target: S(-90, 8, -56), mm: 24 },
  { id: 'first', name: '第一、二代站址（牛稠港口）', pos: F(70, 24, 85), target: F(0, 3, 0), mm: 28 },
  { id: 'first-eye', name: '棧橋（人眼）', pos: F(48, 3.6, 40), target: F(0, 3, -4), mm: 24 },
  { id: 'aerial', name: '空拍（港灣到車站）', pos: [620, 300, 180], target: [180, 0, -300], mm: 30 },
  { id: 'plan', name: '正上方配置圖', pos: [200, 1500, -300], target: [200, 0, -301], mm: 50 },
];
