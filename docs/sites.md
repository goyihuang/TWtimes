# 地點共用資產（src/sites/）

同一個地點的主角建物只做一份模型，所有功能都從這裡拿，改一次處處一致。

| 用到的地方 | 怎麼用 |
| --- | --- |
| 3D 年代場景（`?place=tainan`） | 每個年代 `dressStation(模型, 年代)` 穿上當年外觀（漆色、招牌、鷹架） |
| 現代街景（`?place=osm&id=tainan-station`） | `src/landmarks/place.js` 依 `*-geo.js` 的位置與方位放上同一個模型的**最新年代**外觀，拿掉重疊的 OSM 方塊；時間軸前段列出該場景的歷史年代，點了直接前往 |
| 圖鑑今昔對照、年代記、地點檔案 | 截圖與「在 3D 看」連結都指向同一個 3D 場景 |

## 檔案

- `src/sites/index.js`：登記表 `SITES`（id、地點 id、場景、年代資料、依據）。
- `src/sites/tainan-station-geo.js`：站房原點、方位、外框、模型檔名（純資料，Node 測試可用）。
- `src/sites/tainan-station.js`：依年代穿衣（原本在 `src/tainan/main.js`，搬出來共用）。
- `src/sites/block-kit.js`：積木工具（盒、柱、斜屋頂、四坡、馬薩、看板），程式直接拼出建物，不用 GLB。
- `src/sites/changhua-station*.js`：彰化站三代站房（1905 木造、1918 唐破風、1959 現站＋2019／2026 外觀）。
- `src/sites/changhua-roundhouse.js`：扇形車庫 12 股道、轉車臺、機車頭停放；`rolling-stock.js` 蒸汽／柴電機車與客車。

## 新增一個地點

1. 做好模型（Blender 腳本 → `public/models/*.glb`），或用 `block-kit.js` 寫程式建物，模組匯出 `buildSite(年代, hooks)`，`loadSiteModel` 會直接呼叫。
2. 寫 `<id>-geo.js`（ORIGIN、ANGLE、FOOTPRINT、MODELS、worldPose）與穿衣函式。
3. 在 `SITES` 加一筆 → `npm test`（`tests/sites.test.mjs` 會檢查模型檔、位置一致、街景取代 OSM）。

## OSM 拆段建物

OSM 的多邊形關係常把一棟建物外框拆成好幾段 way（臺南車站拆 6 段），每段單獨畫會變破片或消失。
`stitchRelations()`（`src/streetscape/osm.js`）在載入時把同一關係的開放線段首尾接成封閉環，不必重新下載資料。
2026-12-05 盤點正式站 101 處預先下載檔：16 處、47 棟受影響，全部能接回。
