# 地點共用資產（src/sites/）

同一個地點的主角建物只做一份模型，所有功能都從這裡拿，改一次處處一致。

| 用到的地方 | 怎麼用 |
| --- | --- |
| 3D 年代場景（`?place=tainan`、`station`、`taipei`…） | 各場景自己的建模（臺南驛 GLB 依年代穿衣；臺中、臺北、高雄、彰化是 `public/*.js` 建模程式） |
| 現代街景（`?place=osm&id=tainan-station`） | `src/landmarks/place.js` 依 `*-geo.js` 的位置與方位放上同一個模型的**最新年代**外觀，拿掉重疊的 OSM 方塊；時間軸前段列出該場景的歷史年代，點了直接前往 |
| 圖鑑今昔對照、年代記、地點檔案 | 截圖與「在 3D 看」連結都指向同一個 3D 場景 |

## 目前接上的地點（2026-12-05）

| 地點（全臺地點 id） | 場景 | 街景裡的模型 | 時間軸 |
| --- | --- | --- | --- |
| 臺南車站 `tainan-station` | `?place=tainan` | 臺南驛 1936 GLB（2026 外觀） | 1920、1936、1970、2019 |
| 臺中車站 `taichung-station` | `?place=station` | `landmark.js` makeStation：紅磚站房＋高架新站 | 1930、1950、1960、2015、2017 |
| 臺北車站 `taipei-station` | `?place=taipei` | `taipei-station.js` 第五代 | 1891、1901、1941、1986 |
| 高雄車站 `kaohsiung-station` | `?place=kaohsiung` | `kaohsiung-station.js` | 1940 年代 |
| 彰化車站・扇形車庫 `changhua-station` | `?place=changhua`（`roundhouse` 為車庫鏡位） | 積木站房 `changhua-station.js`（2026 外觀）＋扇形車庫 `changhua-roundhouse.js` | 1905、1935、1959、2019 |
| 基隆車站 `keelung-station` | `?place=keelung` | 積木 `keelung-station.js`（第四代站房改 ANIVERSE＋2015 南站、北站、轉運站）；1908 驛舍 GLB 只在年代場景用 | 1891、1900、1935、1970 |
| 安平古堡 `anping-zeelandia` | `?place=anping` | （沿用 OSM） | 1644、1871、1935 |
| 迪化街・大稻埕 `taipei-dihua` | `?place=dadaocheng` | （沿用 OSM） | 1884、1930 |

基隆車站不在全臺 101 處清單：`place` 用今昔地景那筆 `keelung-station`，`scene-registry.json` 標 `"street": true`，背景下載（`scripts/bake-osm.mjs`）就會補它的現代街區。其他不在 101 清單的地點也照這個做。

## 舊場景的建模程式（臺中、臺北、高雄、彰化）

- `src/sites/legacy-build.js`：載入原場景的一般 `<script>`（`src/shared/legacy-scripts.js`，片場共用），把 npm 版 three 傳進去蓋「今」的樣子；廣場鋪面、鐵軌等 0.7 m 以下的薄片交給街景自己的地面。
- `src/sites/legacy-geo.js`：錨點（原場景地圖上已知經緯度的一點）。地圖軸向與街景相同（東、南），只平移不旋轉。
- `src/sites/legacy-footprints.js`：外框，由 `tools/sites/footprints.mjs` 量（`npm run dev` 後執行）；改了建模程式要重跑。
- 只接時間軸的地點（安平、大稻埕）在 `SITES` 裡沒有 `geo`。

## 各頁一致

- 年代網址參數 `ERA_PARAM`（`src/shared/registry.js`）：街景時間軸、年代記、地點檔案共用；地點檔案的年代直接開到那一年（`sceneEraHref`）。
- 全臺地點清單的項目若和 3D 場景 id 不同，寫 `"scene"`（迪化街・大稻埕 → `dadaocheng`），選單合成一筆。
- 年代記故事、今昔對照頁有對應地點時多一顆「今天的街景」；地點檔案的「現代街景」在 300 m 內有清單地點時開那一處。

## 檔案

- `src/sites/index.js`：登記表 `SITES`（id、地點 id、場景、年代資料或 `eraFile`、年代網址、依據），`pastErasForPlace` 給街景時間軸。
- `src/sites/tainan-station-geo.js`：站房原點、方位、外框、模型檔名（純資料，Node 測試可用）。
- `src/sites/tainan-station.js`：依年代穿衣（原本在 `src/tainan/main.js`，搬出來共用）。
- `src/sites/block-kit.js`：積木工具（盒、柱、斜屋頂、四坡、馬薩、看板），程式直接拼出建物，不用 GLB。
- `src/sites/changhua-station*.js`：彰化站三代站房（1905 木造、1918 唐破風、1959 現站＋2019／2026 外觀）。
- `src/sites/keelung-station*.js`：基隆五代站房（清代閩南長屋、明治木造、1908 GLB 鐘塔驛舍、1967 大理石平頂、2015 南北站）；第一、二代在今站北方約 650 m 的牛稠港口。地圖 `public/data/keelung-map.json` 由 `tools/maps/keelung-map.mjs` 從 `tools/maps/keelung-osm.txt` 產生。
- `src/sites/changhua-roundhouse.js`：扇形車庫 12 股道、轉車臺、機車頭停放；`rolling-stock.js` 蒸汽／柴電機車與客車。

## 新增一個地點

1. 做好模型（Blender 腳本 → `public/models/*.glb`），或用 `block-kit.js` 寫程式建物，模組匯出 `buildSite(年代, hooks)`，`loadSiteModel` 會直接呼叫。
2. 寫 `<id>-geo.js`（ORIGIN、ANGLE、FOOTPRINT、MODELS、worldPose）與穿衣函式。
3. 在 `SITES` 加一筆 → `npm test`（`tests/sites.test.mjs` 會檢查模型檔、位置一致、街景取代 OSM）。

## OSM 拆段建物

OSM 的多邊形關係常把一棟建物外框拆成好幾段 way（臺南車站拆 6 段），每段單獨畫會變破片或消失。
`stitchRelations()`（`src/streetscape/osm.js`）在載入時把同一關係的開放線段首尾接成封閉環，不必重新下載資料。
2026-12-05 盤點正式站 101 處預先下載檔：16 處、47 棟受影響，全部能接回。
