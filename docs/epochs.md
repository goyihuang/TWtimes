# 時代層：用資料加年代（`src/world/epochs.js`）

全臺立體地景（`?place=tw`）是一張「現代底稿」：地形、道路、建物、水域、地名。時代層把同一個地方不同年代的樣貌寫成一個 JSON，疊在底稿上，**新增年代只要加資料，不必寫程式**。

開啟：`./?place=tw&epochs=<id>`，資料放 `public/data/epochs/<id>.json`。範例：`taipei-basin.json`（康熙臺北湖 → 清代臺北府城 → 現代臺北）。要出現在景點選單，再到 `scene-registry.json` 加一筆，`entry` 填同一個網址。

切換方式與其他場景相同：底部時間軸拖曳時，舊年代的城牆、房舍沉下、新年代從地面長出（共用 `era-grow.js`），現代建物整批沉下或長回，地表顏色在兩個年代之間漸變。

## 檔案格式

```jsonc
{
  "id": "taipei-basin",                 // 與檔名相同
  "title": "臺北盆地三時代", "titleEn": "TAIPEI BASIN …",
  "place": { "name": "臺北盆地", "lat": 25.058, "lng": 121.508 },   // 開場焦點
  "view": { "d": 8500, "pt": 32, "hd": -25 },                        // 開場鏡頭：距離（m）、俯角、方位
  "start": 0,                                                         // 開場年代（網址 &era=<id> 優先）
  "eras": [
    {
      "id": "lake", "year": "1697", "name": "康熙臺北湖", "en": "THE TAIPEI LAKE · 1697",
      "story": "…", "evidence": [["湖的存在", "B", "郁永河《裨海紀遊》"]],   // A／B／C 同其他場景
      "modern": 0,                                // 現代建物、道路、樹、地名：0 全收起，1 全顯示
      "land": { "tint": "#6f8a55", "amount": 0.92 },   // 地表改色：把現代土地利用洗成水田／荒野色（保留地形明暗，河流不改）
      "mood": { "hour": 7.2, "weather": "cloudy" },     // 選配：切到此年代的時刻與天氣
      "layers": [ … ]
    }
  ]
}
```

座標一律 **[經度, 緯度]**。高度單位公尺，會乘上「地形起伏」倍率。

## 圖層

| type | 欄位 | 用途 |
|---|---|---|
| `water` | `polygon`、`level`（海拔 m）、`color` | 湖、潟湖、舊河道。水面平放在 `level`，地形高於水面處自然露出，所以多邊形可以畫寬一點，湖岸由地形決定 |
| `wall` | `path`、`closed`、`height`、`width`、`color`、`cap` | 城牆、堤防、路堤。每 40 m 一段各自貼地，頂上有雉堞 |
| `gates` | `points: [{ at, name, rot }]`、`size`、`color`、`hall`、`roof` | 城門、砲台、廟宇等單點建物，附名稱標籤 |
| `settlement` | `polygon`、`count`、`seed`、`size: [最小, 最大]`、`height`、`angle`、`wall`、`roof` | 聚落：在範圍內以固定亂數散布低矮房舍（同一 seed 每次一樣） |
| `label` | `at`、`text`、`kind`（city／town）、`lift` | 地名標籤 |

### 街區尺度（車站、廣場）

| type | 欄位 | 用途 |
|---|---|---|
| `model` | `url`、`at`、`rot`、`scale`、`name`、`labelLift` | 以公尺建模的 glTF 地標（`public/models/`）：原點在輪廓中心、正面朝本地 -z、`rot` 為長軸方位（度，由東往北）。所有模型在建群組前先載入 |
| `buildings` | `items: [{ at, size: [寬, 深, 高], rot, lift, name, wall, roof, face, roofType }]`、`wall`、`roof`、`face`（win／shop／glass／none）、`roofType`（flat／hip／gable／canopy） | 單棟量體（飯店、客運站、倉庫、月台雨棚），牆面依每層 3.4 m 自動畫窗 |
| `surface` | `polygon` 或 `ellipse: { at, r: [長, 短], rot }` 或 `hexes: { at, r, list: [[du, dv]…], rot }`、`color`、`lift`、`water`、`rim` | 貼地鋪面：廣場、圓環草地、水池 |
| `road` | `path`、`width`、`color`、`lift` | 貼地帶狀：舊道路、鐵軌、月台 |
| `trees` | `points`，或 `polygon`＋`count`＋`seed`，或 `line`＋`count`；`size`、`color` | 行道樹 |
| `statue` | `at`、`height`、`color`、`base`、`name` | 銅像、公共藝術（基座＋人像） |
| `scaffold` | `at`、`size: [長, 深, 高]`、`rot`、`step` | 施工鷹架（格狀線框） |

另外兩個欄位：

- 年代的 `clear: [{ at, size: [長, 深], rot }]`：這個年代把矩形內的 OSM 現代建物與樹收起來（例如換成自建站房模型、或新站還沒蓋），拖曳時隨年代漸變，最多 8 個。
- 檔案頂層的 `shared: [圖層…]`：每個年代都在、不參與轉場的常駐物件（例如各代都保留的老站房）。

想要新的圖層型別（例如田埂、碼頭），在 `epochs.js` 的 `B` 加一個函式即可，回傳 three 物件。資料多的街區可以寫產生器（例：`tools/epochs/taichung-station.mjs` 用「站房座標」u／v 公尺配置，再輸出經緯度）。

## 驗收

- `npm test` 的 `tests/epochs.test.mjs` 會檢查每個檔案：id 與檔名一致、年代 id 不重複、可信度只用 A／B／C、圖層欄位齊全、座標在臺灣範圍內。
- 每個年代都要有 `evidence`；湖岸、聚落這類推估一律標 C 並寫明推估方法（`docs/art-direction.md`）。

## 臺北盆地的依據與限制

- 康熙臺北湖：依郁永河《裨海紀遊》（1697）與康熙《臺灣府志》附圖；範圍學界有爭論。湖岸是「現代地形淹到海拔 8 m」的示意，現代填土會讓部分湖區顯得比當年小。
- 清代臺北府城：城牆 1900–1904 年拆除，依原址道路（中華路、忠孝西路、中山南路、愛國西路）概略重建；四座城門現存，西門依文獻定位。城牆高度、城樓外形為簡化量體。
- 雲端測試環境連不到 OpenFreeMap，截圖裡的「現代臺北」沒有建物；真實瀏覽器會看到 OSM 建物。

## 臺中車站六時代（全臺地形鳥瞰版 `?place=tw&epochs=taichung-station`）

> 2026-11-28 起，主要版本改在「臺中驛」街景裡（`./?place=station&year=1930…2025`，`public/taichung-eras.js`），用同一套照片材質、街屋、行人與雲天；這裡的時代層留作全臺地形上的鳥瞰版。

1930 泥土廣場 → 1950 鋪上柏油 → 1960 圓環銅像噴水池 → 2015 紅磚拱門廣場 → 2017 高架新站與鷹架 → 2025 開闊廣場。資料由 `tools/epochs/taichung-station.mjs` 產生，改配置請改產生器再執行。

- **站房**：各代共用 `public/models/station1917.glb`（`tools/blender/station1917.py`，鐘塔尖頂、中央山牆三扇高拱窗）。這是 PR #9 退場時刪掉、使用者之後指出才是正確的版本；首頁 `?place=station` 的 landmark.js 站房仍是另一個版本，尚未統一。新站用 `station2016.glb`。位置都取自 OSM 輪廓外接矩形（臺中驛 way 223056023、臺中車站 way 442234244）。
- **現代建物**：2015 之後顯示 OSM；`clear` 收起 OSM 裡兩座站房的輪廓（避免與模型重疊；2015 年新站還沒啟用）。OSM 的高架橋墩與現況鐵道在 2015 也會出現，這是已知的不準。
- **參考圖**：使用者提供的六張鳥瞰圖（1930、1950、1960、2015、2017、2025）只當構圖參考；其中多張疑為 AI 生成或上色。1960 那張與留存的彩色照片一致，圓環、六角噴水池、復興大飯店招牌可信度較高。廣場細部、周邊房舍、客運站位置都標 C。
