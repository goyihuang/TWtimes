# 時代層：用資料加年代（`src/world/epochs.js`）

全臺立體地景（`?place=tw`）是一張「現代底稿」：地形、道路、建物、水域、地名。時代層把同一個地方不同年代的樣貌寫成一個 JSON，疊在底稿上，**新增年代只要加資料，不必寫程式**。

開啟：`./?place=tw&epochs=<id>`，資料放 `public/data/epochs/<id>.json`。範例：`taipei-basin.json`（康熙臺北湖 → 臺北府城六時代 → 北門廣場）。要出現在景點選單，再到 `scene-registry.json` 加一筆，`entry` 填同一個網址。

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

想要新的圖層型別（例如田埂、碼頭），在 `epochs.js` 的 `B` 加一個函式即可，回傳 three 物件。資料多的區域可以寫產生器，以公尺配置再輸出經緯度。

## 驗收

- `npm test` 的 `tests/epochs.test.mjs` 會檢查每個檔案：id 與檔名一致、年代 id 不重複、可信度只用 A／B／C、圖層欄位齊全、座標在臺灣範圍內。
- 每個年代都要有 `evidence`；湖岸、聚落這類推估一律標 C 並寫明推估方法（`docs/art-direction.md`）。

## 臺北盆地的依據與限制

- 康熙臺北湖：依郁永河《裨海紀遊》（1697）與康熙《臺灣府志》附圖；範圍學界有爭論。湖岸是「現代地形淹到海拔 8 m」的示意，現代填土會讓部分湖區顯得比當年小。
- 清代臺北府城到今天：見下方「臺北盆地與府城七時代」。
- 雲端測試環境連不到 OpenFreeMap，截圖裡的「現代臺北」沒有建物；真實瀏覽器會看到 OSM 建物。

## 臺中車站六時代：只留街景版

2026-11-28 起臺中車站只有一個入口「臺中驛」（`./?place=station&year=1930…2025`，資料在 `public/data/eras/taichung-station.json`）。原本的地形鳥瞰版（`?place=tw&epochs=taichung-station`）已刪除，舊連結會轉到臺中驛。刪掉的原因：地形圖磚有高低起伏，貼地的廣場、圓環、噴水池常被地形蓋住；而且同一地點兩個入口，畫質不一樣。

## 新場景要選哪一種做法

一個故事只做一條時間軸。街區尺度的年代用街景引擎（[era-scenes.md](era-scenes.md)），地形尺度的年代用這份文件的時代層；兩邊的年代都可以用 `goto` 指到對方，時間軸接在一起（例：臺北湖 → 清代府城 → 城門近景）。

## 臺北盆地與府城七時代（`?place=tw&epochs=taipei-basin`）

1697 康熙臺北湖 → 1884 建城・石城五門 → 1900 拆城開始・西牆先倒 → 1905 西門拆除・三線道 → 1966 東門、南門、小南門改建北方宮殿式 → 1977 北門被忠孝橋引道包圍 → 2017 引道拆除・北門廣場。資料由 `tools/epochs/taipei-basin.mjs` 產生（臺北湖一代為手寫資料 `tools/epochs/taipei-lake.json`），改配置請改產生器再執行。使用者指示臺北城與臺北盆地為同一場景的變化故事，所以不另開景點；舊網址 `era=qing`（1884）、`era=today`（2017）仍有效。

地形版只做 1697 臺北湖與 1884 府城全景；1900 以後是街區尺度，時間軸 `goto` 到街景引擎的城門近景（`./?place=beimen&year=<年代 id>`，資料 `public/data/eras/taipei-walls.json`，見 [era-scenes.md](era-scenes.md)）。五城門各是一個街景入口（beimen、dongmen、nanmen、xiaonanmen、ximen），共用同一份年代資料。

- **城門模型**：`tools/blender/taipei_gates.py` 產生 8 個 GLB（`public/models/tpe-gate-*.glb`）：北門（各代共用）、東門／南門／小南門的清代版與 1966 宮殿式版、西門清代版。原點在城台中心，正面朝城外；時代層 `rot` 為立面方位。
- **位置與方位**：取 OSM 城門輪廓外接矩形（北門 way 238316480、東門 209580573、南門 245993047、小南門 246651384）；西門依 OSM「臺北府城西門（寶成門）原址」node 5173474719。南門的 OSM 範圍含外圍台座（34×20 m），城台依照片縮成 21×15 m。各代用 `clear` 收起 OSM 裡的城門輪廓，避免與模型重疊。
- **外形依據**：使用者素材 `G:\Ai Data\今昔\台北\台北城門`（各城門子資料夾的日治初期照片、今昔對照）。北門單簷碉堡式為現存原貌（A）；東門、南門、西門清代為重簷碉堡式、小南門為開敞式燕尾脊（B，依照片，細部簡化）；1966 改建外形依現況照片（A）。高度以照片人物比例推估。素材裡的 AI 生成圖、Kling 影片只當風格參考，沒有拿來當依據。
- **城牆、甕城、護城河**：城牆沿今中華路、忠孝西路、中山南路、愛國西路（B），高 4.8 m、寬 3.8 m（文獻一丈五尺、一丈二尺）；北門、東門甕城依照片（平面形狀 C）；護城河以城牆外 14 m 示意（C）。1900 年先拆西牆、甕城同期拆除為簡化（B／C）。
- **三線道**：1905 年起城牆原址成為林蔭大道，道寬 40 m、兩排行道樹為示意。1966 之後改用 OSM 現代道路。
- **忠孝橋引道（1977）**：沿忠孝西路架高約 9 m，在北門北側、南側各一支落地，線形與高度為示意（C）。
- **1966、1977 的街區**：用現代 OSM 建物降低高度表示，不是當年實際建物（C）。
- 舊版府城時代的東門座標偏東約 450 m，已改用 OSM。
