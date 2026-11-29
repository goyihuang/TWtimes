# 故事導覽、鏡頭預設、全臺文化資產圖層（2026-11-29）

使用者在研究奈良文化財研究所「文化財総覧 WebGIS」與一批互動地圖網站後，選了第一批兩項：**故事導覽流暢化**與**全臺文化資產圖層**，並要求架構方便日後擴充更多景點。研究清單在專案資料夾 `twtimes/research/`。

截圖：`docs/heritage/*.jpg`（雲端無頭瀏覽器，地形為平地、向量圖磚為臺南站假資料；真實地形與古地圖請在瀏覽器確認）。

## 1. 三個資料檔，新增內容不用改程式

| 檔案 | 用途 | 新增方式 |
|---|---|---|
| `public/data/tours/index.json`＋`tours/<id>.json` | 故事導覽，一站一個鏡位與字卡 | 放一個導覽檔、在 index 加 id |
| `public/data/views.json` | 「鏡頭」選單的預設鏡位 | 加一筆 `{ id, label, ll, d, pt, hd }` |
| `public/data/overlays.json` | 資料圖層清單（目前：文化資產） | 加一筆，`kind` 對應 `src/world/atlas-overlay.js` 裡的呈現方式 |

鏡位格式全站一致：`ll` 焦點 [緯度, 經度]、`d` 鏡頭距離（公尺）、`pt` 俯角（度）、`hd` 方位（度，0 朝北）。可以在立體地景調好畫面後，從網址的 `ll`、`d`、`pt`、`hd` 抄過來。

### 導覽站點欄位

```json
{ "title": "臺北府城", "year": "1884", "text": "…",
  "view": { "ll": [25.0418, 121.5126], "d": 1900, "pt": 42, "hd": -20 },
  "hist": "JM20K_1904", "hop": 0.8, "modern": false,
  "hour": 9, "heritage": true,
  "link": { "label": "進入臺北府城時間軸", "href": "./?place=tw&epochs=taipei-basin&era=qing" } }
```

- `hist`：中研院古地圖 id（`src/atlas/layers.js`），到站後淡入；下一站沒有就淡出。`hop` 透明度。
- `modern: false`：藏起現代建物與道路（看古地圖時用）。
- `hour`：時刻，飛行途中光線漸變。`date`：日期（`YYYY-MM-DD`，太陽、月亮、星星依此計算）。`cs`：雲海高度（公尺，0 關閉；導覽裡有站用過雲海，沒指定的站會關掉）。`heritage: true`：打開文化資產圖層。
- `link`：「進入 3D 場景」按鈕，測試會檢查指向已上線場景。
- 測試 `tests/heritage-tours.test.mjs` 檢查每站有標題、年份、文字、鏡位在臺灣、古地圖 id 存在。

## 2. 鏡頭飛行（`src/world/fly.js`，GSAP）

- 焦點、距離、俯角、方位一起補間；距離用對數內插，兩地相隔遠時先拉高到能同時看見兩地，再落下（弧線）。
- 秒數依距離自動 0.8–4.5 秒；使用者一拖曳或滾輪就中斷；系統設定「減少動態」時直接切換。
- 引擎 API：`world.flyView({ ll, d, pt, hd })`（回傳 Promise，到達為 true、被中斷為 false）、`world.cameraView()`、`world.setOrbit(on)`、`world.stopFly()`。原本的 `flyTo(lat, lng, d)` 也改走飛行。
- 自動環繞：OrbitControls `autoRotate`，網址 `orbit=1`；一操作就停。
- GSAP 3.15（Standard no-charge license，可免費用於商業網站）。

## 3. 全臺文化資產圖層

- 資料：文化部文化資產局開放資料 API `https://data.boch.gov.tw/opendata/v2/assetsCase/<類別碼>.json`（Swagger：`https://data.boch.gov.tw/`）。收有座標的七類：古蹟 1.1、歷史建築 1.2、聚落建築群 1.3、紀念建築 1.4、考古遺址 2.1、文化景觀 3.1、史蹟 3.2。授權：政府資料開放授權條款第 1 版。
- **照片與簡介不在開放授權內**（資料集說明），整理時只留名稱、類別、級別、座標、縣市鄉鎮、種類，以及從沿革文字擷取的最早年份（只取數字，例如「光緒十三年」→ 1887；考古遺址不擷取）。
- 整理：`npm run fetch-heritage` → `public/data/heritage/tw-heritage.json`（約 3,000 處）。這台雲端容器連不到文資局；**GitHub Actions 可以**，所以由 `.github/workflows/bake-heritage.yml` 每週二凌晨下載，有變動才提交，提交到 main 後觸發部署。整理程式改了也會跑（含 `claude/**` 分支，方便測試）。文資局伺服器偶爾很慢，單一類別等待上限 3 分鐘、重試 4 次。
- 立體（`src/world/heritage-layer.js`）：一組 three.js 點，依類別上色、白邊、固定螢幕大小，每秒依已載入地形重算高度貼地。點擊 14 像素內有多處就列清單讓使用者挑（同 WebGIS 的展開），一處就開資料卡。
- 面板（`src/world/heritage-ui.js`，在「圖層」裡）：類別勾選（各類件數）、級別、文字、年份滑桿（只顯示該年已存在的；年份不明一律顯示）、透明度、「畫面中心附近」「我附近」（3 公里內依距離排序），即時顯示「找到 n 處」。
- 資料卡：類別・級別・種類、地點、約略年份、附近 2 公里、國家文化資產網個案頁、800 公尺內有已上線的 3D 今昔場景就給入口。
- 網址：`her=1`、`hc=類別,…`、`hl=級別`、`hy=年份`、`hq=文字`、`hop2=透明度`。
- 平面地圖（`map.html` 圖層面板）也有「文化資產」開關（Leaflet canvas 圓點，`#her=1`），兩邊切換時帶著。

## 4. 網址記住畫面

全臺立體地景現在操作後約 0.7 秒就把位置、鏡頭、古地圖、文化資產篩選、導覽站寫回網址（`history.replaceState`），複製網址分享出去打開就是同一畫面（文化財総覧 WebGIS、openespoo、cheyenne 都這樣做）。

## 5. 擴充更多景點的流程

1. 新景點做好 3D 場景 → 在 `scene-registry.json` 加一筆（已有流程）。
2. 在導覽檔加一站，`link` 指向它；或新寫一個導覽（例如「縱貫線車站」「府城到安平」）。
3. 想讓使用者快速跳到某區，就在 `views.json` 加一個鏡位。
4. 新的資料圖層（例如老照片拍攝點、日治町名）：資料檔＋`overlays.json` 一筆＋一個呈現模組。
