# 年代場景：用資料檔加年代（街景引擎）

街區尺度（車站、廟埕、街廓、城門）的多年代場景，畫在 app.js 街景引擎上：照片材質、街屋、行人、雲天、時刻天氣都共用。每個年代「多了什麼、少了什麼」寫在資料檔裡，不必改程式。

- 資料：`public/data/eras/<id>.json`
- 建構器：`public/era-scene.js`（也在這裡登記資料檔對應哪個地點）
- 範例：`public/data/eras/taichung-station.json`（臺中驛六時代）
- 檢查：`npm test`（`tests/era-scenes.test.mjs`）

## 兩個世界、多個年代

app.js 每張街區地圖本來就蓋兩個世界：昔（`world: 0`，日治街屋、泥土路）與今（`world: 1`，OSM 現況）。年代場景在這兩個世界上加「群組」，每個年代列出要顯示哪些群組：

- 同一個世界裡換年代：只有兩個年代不同的群組會沉下或長出（共用的留著不動）。
- 昔、今世界之間換年代：整個世界轉場。
- 世界原本就有、但某些年代要收起來的東西（例：2015 年新站還沒蓋），用 `adopt` 收進群組。

## 檔案格式

```jsonc
{
  "id": "taichung-station",          // 與檔名一致
  "title": "臺中車站",
  "place": "station",                // app.js places 的 key
  "frame": { "x": 66.7, "y": 0.12, "z": 209.2, "yaw": -2.73 },   // 場景本地座標：原點與朝向（世界公尺、弧度）
  "shapes": { "PLAZA": [[72, 14], [-78, 14], …] },               // 共用多邊形，圖項用 "@PLAZA" 引用
  "materials": { "asphalt": { "color": "#8d8c88", "tex": "asphalt", "roughness": 0.92 } },  // 圖項用 "@asphalt"
  "eras": [
    { "id": "1930", "year": "1930", "world": 0, "groups": [], "name": "臺中驛", "short": "泥土站前廣場",
      "story": "…", "evidence": [["站房立面", "A", "出處"], …] },
    { "id": "1960", "year": "1960", "world": 0, "groups": ["1960"], … },
    { "id": "2017", "year": "2017", "world": 1, "groups": ["new", "scaffold"], … },
    { "id": "lake", "year": "史前", "name": "古臺北湖", "short": "地形鳥瞰", "story": "…",
      "goto": "./?place=tw&epochs=taipei-basin&era=lake" }      // 這個年代在別的引擎，選到就換頁
  ],
  "groups": {
    "1960": { "world": 0, "items": [ { "type": "statue", "at": [17, 40], "h": 7 }, … ] },
    "new":  { "world": 1, "adopt": ["$station", "臺中車站廣場與轉運區"] }   // $station＝model.js 的站房
  }
}
```

規則：
- 座標都是 **場景本地公尺** `[x, z]`（依 `frame` 擺到世界上），y 朝上。
- 年代的 `world` 與它的群組的 `world` 要一致。
- 第一個昔年代是「昔」預設、最後一個今年代是「今」預設（首頁「昔／今」按鈕切到這兩個）。
- 網址 `&year=<年代 id>` 直接開到該年代。
- 可信度 A 照片或官方文字直接佐證、B 依照片比例推估、C 示意（與 [source-cards.md](source-cards.md) 相同）。

## 圖項（`items`）

| type | 欄位 | 說明 |
|---|---|---|
| `surface` | `points`（或 `"@形狀"`、`ring:{at,r:[rx,rz],n,phase}`、`rect:{at,size:[w,d]}`）、`y`、`mat`、`period` | 貼地面（廣場、草地、標線）；`period` 貼圖一格幾公尺 |
| `building` | `at`、`size:[寬,深,高]`、`wall`、`roof`、`kind`（`win`／`glass`／`plain`）、`yaw` | 有窗格的量體 |
| `sign` | `text`、`at`、`y`、`h`、`yaw`、`color`、`ink` | 直立招牌（直書） |
| `car` | `at`、`yaw`、`color`、`bus` | 汽車、公車 |
| `tree` | `at` 或 `points`、`scale`、`palm` | 行道樹、棕櫚 |
| `statue` | `at`、`h`、`bronze`、`base` | 基座銅像 |
| `fountain` | `at`、`r`、`sides`、`water`、`stone`、`jet` | 多角形噴水池 |
| `box`／`cylinder` | `at`、`y`、`size:[w,h,d]`／`r`、`h`、`mat`、`yaw` | 基本形體（旗桿、圍籬、拱柱） |
| `scaffold` | `min:[x,z]`、`max:[x,z]`、`h`、`color`、`net` | 鷹架與防塵網 |
| `station` | `modern`、`elevated` | 臺中驛站房（landmark.js） |
| `model` | `url`、`at`、`y`、`yaw`、`scale` | **GLB 模型**（Blender 匯出）；非同步載入，載完才出現 |
| `wall` | `points`、`h`、`w`、`mat`、`cap`、`merlon`、`crenel`、`closed` | 沿線的城牆（牆身＋垛口），`cap` 為牆頂材質 |
| `strip` | `points`、`w`、`y`、`mat` | 沿線的帶狀地面（街道、護城河、三線道） |
| `tpstation` | `gen`（1–5）、`at` | 臺北車站歷代站房（taipei-station.js），`at` 為舊臺北站前地圖原點在本場景的位置 |
| `repeat` | `offsets:[[dx,dz],…]` 或 `step:[dx,dz]`＋`count` 或 `ring:{at,r,count,step}`、`item`（單一或陣列，可巢狀） | 重複排列 |

`mat`：`"#色碼"`、`"@材質名"` 或 `{ color, tex, repeat:[x,y], roughness, metalness, opacity, double, depthWrite, lift }`（`lift`：貼地面的深度偏移，大片田地、路面設 2–4，避免被街區地面蓋住）。`tex` 可用 `window.streetTexture` 的名稱：asphalt、concrete、gravel、brick、pavers、leaves 等。

需要新的圖項型別：在 `era-scene.js` 的 `B` 加一個 `名稱(g, it)` 函式，測試會自動認得。

### GLB 模型

app.js 用舊版 three（`public/three.min.js`，r160），所以另外放了同版本的 `public/gltf-loader.js`。模型原點放在底面中心、正面朝本地 −z 最方便：`{ "type": "model", "url": "models/xxx.glb", "at": [0, 0], "yaw": 0 }`。

## 新增一個地點

1. 街區地圖：app.js 的 `cities` 每個城市一張地圖（`public/*-map.js`，OSM 道路、建物，「原點以東、以南公尺」）。要的範圍不在現有地圖裡，就加一張新地圖與一個城市。
2. 地點：app.js 的 `places` 加一筆（`key`、`city`、鏡頭 `camera`／`walk`／`look`）。
3. 資料檔：`public/data/eras/<id>.json`，並在 `era-scene.js` 的 `ERA_SCENE_INDEX` 登記 `{ id, place, geo }`（`geo` 是地圖的全域名稱，例如 `GEODATA`、`TAIPEI`）。
4. 景點清單：`public/data/scene-registry.json` 一筆，`entry` 指 `./?place=<key>`；`eras` 列出年代。
5. `npm test`、`npm run build`，截各年代畫面。

## 跨尺度的故事（地形 ↔ 街景）

同一個故事如果有地形尺度的年代（湖、海岸線，範圍數公里）和街區尺度的年代（城門、車站），兩個引擎各做自己擅長的年代，時間軸用 `goto` 接起來：

- 街景資料檔（本文件）列出全部年代；地形年代寫 `goto: "./?place=tw&epochs=<id>&era=<年代 id>"`。
- 時代層資料檔（[epochs.md](epochs.md)）也列出全部年代；街景年代寫 `goto: "./?place=<key>&year=<年代 id>"`。
- 兩邊年代順序、id 要一致，使用者看到的是同一條時間軸；拖曳經過 `goto` 年代時不播轉場，放開才換頁。
- 景點清單只留一筆（入口選故事開頭那一邊）。

例：臺北「古臺北湖 → 清代府城 → 城門近景（1900、1966）→ 現代」：湖與府城全景在 `taipei-basin`（地形），城門近景是街景場景，各自把對方的年代寫成 `goto`。

實例：`public/data/eras/taipei-walls.json`（由 `tools/eras/taipei-walls.mjs` 產生）是臺北車站與五城門的近景，從臺北盆地鳥瞰側欄的入口點進來，本身不 goto：1891、1900、1905 在昔世界，1966、1977、1986、2017 在今世界（OSM 現代街區）。臺北車站歷代站房用 `tpstation` 圖項（`{ gen: 1–5, at }`，呼叫 taipei-station.js）；OSM 裡的臺北車站與站體附屬棚架在 `tools/maps/taipei-city-map.mjs` 排除。舊網址 `?place=taipei&generation=n` 會換成對應的 `year`。

## 一份資料給多個地點（`also`）

`ERA_SCENE_INDEX` 的一筆可以加 `also: ['dongmen', …]`，同一份年代資料就會掛到多個景點（例：五城門各是一個入口、相機不同，但年代與群組共用）。測試會檢查每個地點都在 `app.js` 的 `places` 裡。

## 昔世界的專用街區（`pastRoads`／`pastBuildings`）

街區地圖檔（如 `public/taipeicity-map.js`）可以另外提供 `pastRoads`、`pastBuildings`；有的話，昔世界改用它們，不再拿 OSM 現代建物降高度。臺北府城用 `tools/maps/taipei-city-map.mjs` 依清代街路（`tools/maps/taipei-qing.mjs`，示意 C）排出沿街街屋與衙署、廟宇院落。注意：昔世界 0.1 m 以下的路面會被田地蓋住，要看得到的路面請用 `strip` 畫在 0.2 m 左右。

### 同一張地圖兩條時間軸：臺北車站 ↔ 北門／府城（2026-11-30）

使用者決定車站和府城分開，用連結互跳：

- `taipei-walls.json`（place `beimen`，五城門共用）：府城城牆時間軸 1891 → 2017，負責定義所有群組。
- `taipei-station.json`（place `taipei`）：五代站房時間軸 1891、1901、1941、1986、今。檔案寫 `"groupsFrom": "taipei-walls"`，只列年代，不再定義群組（同一張地圖只建一次）。
- 年代可帶 `view: { at, look }`，資料檔設 `"follow": true` 時，切換年代鏡頭會對準該年代主體（`app.js` 的 `tcFrame`）。鏡位以 `taipeicity-map.js` 建物輪廓檢查過視線不被擋。
- 年代可帶 `link: { label, href }`，側欄顯示成「看這一年的北門與府城城牆 ↗」，隨年代更新（`legacy-bridge.js`）。
- 兩份都由 `tools/eras/taipei-walls.mjs` 產生。景點登記（`scene-registry.json` 的 `eraFile`）與今昔對照的年代要和年代檔一致，`tests/era-sync.test.mjs` 會檢查。

#### 站區地景（2026-11-30）
使用者說五代站房的鐵道與周邊太冷清、部分年代有不該存在的建物。新增圖項：
- `rail`：沿 points 的道碴＋鋼軌＋枕木（InstancedMesh），`tracks` 股數。1891 劉銘傳線、1901–1986 今中華路與市民大道的舊平面鐵路走廊。
- `blocks`：多邊形擠出的街屋群（合成一個網格）；產生器的 `rowHouses()` 沿路排連棟街屋。
- `osmtown`：執行時把目前地圖的 OSM 輪廓降成指定高度區間的舊街屋（不把輪廓寫進資料檔）。
- `crowd`：上身、雙腿、頭三個 InstancedMesh 的路人，`colors` 是年代服裝色盤。
- 年代 `hideOsm: true`：收起該世界的 OSM 現代建物（1941、1986 用），由 `osmtown` 代替，避免出現 1990 年代以後的高樓。
- 府城地圖不再擠出 `building=roof`（棚架、雨庇），以前會變成站前 11 m 的實心方塊。

#### 1891 依古地圖校正（2026-11-30）
中研院臺北百年歷史地圖 WMTS（`https://gis.sinica.edu.tw/taipei/wmts`，`Taipei_1895`、`Taipei_1897`、`Taipei_1903`）套疊後校正：
- 清代鐵道不是東西直線：由淡水河岸彎進大稻埕停車場（今塔城街北段），往東南斜行，貼北城牆外到東北角。城西沿中華路的鐵道是 1901 年改線才有，1891 不放。
- 第一代站房移到停車場位置並轉向順著鐵道（`taipei-generations.js` 的 `rot`）。
- 加機器局（圍牆＋四棟廠房）與機器局支線，北門口街、河溝頭街兩側街屋。
- 1903 年圖的縱貫線走廊與現有 `CORRIDOR` 相符，不改。
- 驗證法：在瀏覽器裡把 WMTS 圖磚拼起來，再用府城地圖本地公尺換算經緯度畫上產生器的線（原點 121.5128E、25.0412N；1° 經度 100850 m、1° 緯度 111320 m）。

#### 1941／1986 依歷史航照校正、畫面閃爍（2026-12-01）
- 參考：臺北市都發局歷史航照 `https://www.historygis.udd.gov.taipei/UDDWMTS/tile/<層>/{z}/{y}/{x}`（Image_Image_1945_B 轟炸前、Aerial_Ortho_1957 等）。有浮水印、未見開放授權，只拿來校正，不放上網站。
- 1945 年站北是一大片調車場：`rail-postwar` 加 `YARD`（12 股）；站東（OSM 沒輪廓的站區）沿與忠孝西路平行的巷道補街屋。
- `osmtown` 新參數：`split: [面寬, 進深]` 把超過 maxArea 的今日大樓輪廓切成小街屋；`cap` 改用 OSM 實際樓高但不超過上限（1966：15 m、1977：30 m、1986：50 m）。
- 府城 1966／1977／1986 也收起今日 OSM（`hideOsm`），改用 cap 版本，保留當年已有的樓房、壓低之後的超高樓。
- 收起 OSM 時只收有建物的網格（`buildingRanges.length`），道路不再跟著消失。
- 閃爍：近裁切面依鏡頭高度拉遠（app.js render、src/shared/depth.js 的 fitNear），貼圖異向過濾改 16；府城地圖站前廣場沒標高度的出入口、棚架改 3.6–5 m（`PLAZAS`）。

## 大稻埕・永樂町（2026-12-04）

使用者說「大稻埕可以重現 1930 地景，像永樂座、永樂市場、城隍廟和迪化街」，街道配置參考使用者原創作品《島都物語》（1920–30 年代永樂町還原，個人作品可用）。第一期：1930 與今日兩個年代，一個入口 `./?place=dadaocheng`。

- 地圖：`public/dadaocheng-map.js`（`window.DADAOCHENG`，城市 `dadaocheng`），由 `tools/maps/dadaocheng-map.mjs` 從 `tools/maps/dadaocheng-osm.txt`（OSM 摘錄，ODbL）產生。原點同臺北府城地圖，所以座標在 z≈-1400～-2200。
  - 昔世界去掉戰後的環河道路、堤外道路與河裡的路；沿 1930 年代既有街道排連棟街屋（迪化街進深 26–36 m）。陳天來故居、辜宅、新芳春沿用 OSM 輪廓。
  - 今世界迪化街精緻段（南京西路到民生西路）臨街 30 m 的 OSM 建物不擠出，由年代場景的立面店屋代替，昔今同一套街屋。
  - 共用設定在 `tools/maps/dadaocheng-osm.mjs`：迪化街中心線 `DIHUA`、精緻段 `FOCUS`、地標 `SITES`、1930 河岸 `BANK`（示意 C）。
- 年代：`public/data/eras/dadaocheng.json`，由 `tools/eras/dadaocheng.mjs` 產生。新圖項：
  - `shophouses`：呼叫 `shophouse.js` 的 `makeShopHouse`（加了 `config.front` 指定臨街邊），建完依材質合併成幾個網格。
  - `temple`：閩南式單殿（紅瓦兩坡、燕尾脊、簷廊柱），霞海城隍廟用 OSM 輪廓中心、正面朝迪化街。
  - `hall`：大棚建築（兩坡頂＋越屋頂），永樂市場、永樂座。
- 永樂座位置：迪化街一段 46 巷內（約 25.0549N、121.5091E，B）；外觀示意 C。永樂市場 1908 年原建築外觀未查到可靠資料，兩棟大棚為示意。
- 大稻埕離地圖原點 1.6 km，超過天空穹頂半徑（1450 m）：`app.js` render 讓穹頂跟著鏡頭水平移動。頂端城市按鈕沒有大稻埕，`app.js` 對沒有按鈕的城市略過。
- 之後：1923 城隍祭（《島都物語》）、1945 大空襲（《妖都異人不見天》）年代；依老照片補永樂市場、永樂座外觀；淡水河碼頭與戎克船細節。

### 依《島都物語》與老照片校正（2026-12-04 第二輪）
使用者說第一版「不太對」，提供《島都物語》遊戲影片、場景配置圖、1923 迪化街明信片、今昔永樂町街景、1931 永樂市場入口照片、霞海城隍廟正面老照片與建築圖解、1930 年代永樂町店舖地圖（圖片授權未確認，只當校正參考，不上站）。修正：
- 街道：迪化街路寬 10 m、立面距中心線 6 m；兩側明溝（`strip`）、東側電線桿（新圖項 `poles`）、沿街帆布攤（新圖項 `stall`）。
- 店屋：二三層為主；`shophouse.js` 新增 `config.parapet`（`flat` 平女兒牆、`balustrade` 欄杆、`crest` 巴洛克山頭，取代三角山牆）、`parapetColor`、`awning`；亭仔腳只有約三成。
- 直立招牌：一半店家掛，店名取自店舖地圖（乾元藥行、神農氏大藥房、福民醫院…）與《島都物語》招牌（永樂茶棧、高砂名產店…），逐棟位置為示意。
- 永樂市場：方整石圍牆、兩根門柱（門柱掛「永樂市場」）、門旁大樹、長邊順著街的長條本館，前院攤販。
- 霞海城隍廟：`temple` 改成拜殿＋較高正殿兩落燕尾脊（脊飾塔、雙龍積木示意）、南側偏殿；日治時偏殿旁的圓筒水塔。
- 新圖項 `merged`：把很多小方塊（攤販、電線桿）依材質合併，1930 年代繪圖次數由約 1,470 降到約 790。
- 永樂座：tdal.tw 有 CC BY 的 SketchUp 模型（C202509260004，需付費購買），只拿位置對照（迪化街一段 46 巷 18 弄口），與場景位置一致。

### 港町河道（第三輪）

使用者提供 1945 年航照（中研院「臺北市百年歷史地圖」）：港町（貴德街）與永樂町（迪化街）之間有一條南北向河道，
對位後約在今西寧北路南段（南京西路往北到迪化街一段 72 巷）。1930 年代把它做成水面寬 6 m 的石岸河道，兩岸土路與臨水街屋，
接到河道的巷子（14、32、46、72 巷等）各架一座石板橋；這段西寧北路在 1930 年代不畫成路。座標在 `tools/maps/dadaocheng-osm.mjs` 的 `CANAL`。

### 清末 1884（第四輪）

使用者說清法戰爭（1884）時大稻埕已有很多南北貨市集與茶葉買賣，清代今西寧北路一帶泥沙未淤積、水道和水池更多，並提供清末大稻埕地圖（有 1891 年後才有的鐵道虛線，1884 版不放鐵道；授權未確認，只當對位參考）。
- `model.js`：`pastRoads`／`pastBuildings` 可帶 `layer`，同一圖層另外合併成名為「層:名稱」的群組，年代場景用 `adopt` 收進年代群組。大稻埕 1930 的路與街屋是「層:1930」，清末街屋是「層:1884」，換年代時各自收起。`style: 'minnan'` 蓋紅磚／白灰牆、紅瓦兩坡頂、臨街木門的閩南街屋。
- 清末只留南街、中北街（今迪化街一段）、建昌街（今貴德街）與通往河邊的小巷；河岸比 1930 東移約 12 m（`BANK_1884`）；寬 11 m 的水道（`CANAL_1884`）往北延到今民生西路以北，土堤、木板橋、運茶小舟；田間五個池塘；東邊水田；河上戎克船。
- 城隍廟旁的圓筒水塔拆成 `tank-1930` 群組（清末沒有）。

### 1923 城隍祭、1945 大空襲、北段到老好（第五輪）

使用者同意做下一期，用在 2027/1 老好聯展主片與粉專影片。
- 精緻段延到沿線 930 m（`FOCUS.to`），過民生西路、歸綏街、涼州街到 312 巷以北；與迪化街交會的路由 OSM 自動算出留空（`CROSS`）。老好（迪化街一段 300 號，`LAOHAO`）今日版掛直立招牌，位置示意 C。
- 1923：沿用 1930 的街屋與市場（永樂座 1924 才開，不放），加跨街燈籠串（新圖項 `lanterns`）、神轎、旗隊、八將與兩側人潮。
- 1945：挑四處燒毀附近店屋（`HITS`，示意 C），只剩斷牆（`wall`，name `ruin`）與瓦礫（name `rubble`）、煙柱（新圖項 `smoke`）；沙包、防空壕、防火用水桶，招牌跟著燒毀的店屋拿掉。QA 例外在 `public/data/scene-qa.json` 的 `dadaocheng`。

### 清末街廓內部補密（第六輪，2026-12-06）

清末、1915 從上面看，臨街店屋後面是一大片空地，不像清末大稻埕密集的街廓。`tools/maps/dadaocheng-map.mjs` 沿主街（南街、建昌街、後街、清末小巷）與水道 70 m 內每 10 m 試放一格：茶倉／店屋後落（閩南街屋 4.2–5.6 m）、小厝、菜園、水井、樹，避開路與巷（留 1.6 m 走道）、溝圳、池塘、城隍廟、三合院和已排的店屋。房子進「1884」圖層，菜園井樹寫成 `qingYards`，年代場景的 `yards-qing` 群組蓋出來（樹放進 `merged`，否則一棵一次繪圖）。約 800 處，位置與用途都是示意 C。
- 老好展覽鏡位（`tools/series/expo-shots.json`）加 1915；「老好門前」鏡頭往街心移（side 4 → 1.5），清末街較窄時不會穿進東側房子。

## 外掛場景包（`?pack=`，2026-12-06）

不公開的專案（影片、委託案）要在既有地點加自己的年代，但內容不能進公開 repo、也不能出現在公開網站時用：

- 網址加 `&pack=<名稱>`（多個用逗號），引擎會同步讀 `public/packs/<名稱>.json`。名稱只能是小寫英數與 `-`。
- `public/packs/` 在 `.gitignore` 裡，不進 repo、不會部署。場景包的原始檔與產生器放在各專案自己的私人倉庫，要用時複製到本機的 `public/packs/`。
- 包格式：

```jsonc
{
  "target": "dadaocheng",            // 要加在哪一份年代資料檔（data/eras/<id>.json）
  "materials": { … }, "shapes": { … }, "groups": { … },   // 與年代資料檔同格式，合併進去（同名覆蓋）
  "eras": [ { "id": "1947", "year": "1947", "world": 0, "groups": [ … ], "name": "…", "story": "…", "after": "1945" } ]
}
```

- 年代用 `after` 指定插在哪個年代後面；沒寫就排到同一世界的最後。與原本同 id 的年代會被取代（沒寫 `after` 時留在原位）。
- 群組可以直接引用原資料檔的群組名稱（例：沿用 1945 的街屋 `shops-1945`），不用複製。
- 合併規則在 `window.eraScenePack(def, pack)`，`tests/era-scenes.test.mjs` 有測試。
