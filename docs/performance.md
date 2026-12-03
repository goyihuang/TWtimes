# 效能：3D 舊街景按需載入城市圖資

舊街景引擎（`public/app.js`：臺中、彰化、臺北、高雄）原本開場就下載四個城市的圖資（約 1.1 MB），不管你看的是哪一個。2026-12-03 起：

- `index.html` 依網址 `?place=` 判斷城市，只載這個城市的圖資；其他城市在同一頁切過去時，`app.js` 的 `choose()` 先呼叫 `window.loadLegacyCity(city)` 補載，再切換（畫面中央顯示「載入街區中…」）。
- `app.js` 開場需要所有地點的位置，改讀小檔 `public/legacy-landmarks.js`（約 1 KB），由 `node tools/maps/legacy-landmarks.mjs` 從五份圖資產生；`tests/site-ui.test.mjs` 會檢查它沒過期。
- 舊的臺北站前圖 `taipei-map.js`（195 KB）只剩定位點有用，已不再下載（檔案保留，資料來源對話框可下載）。

| 城市 | 圖資檔 |
|---|---|
| 臺中（預設） | `geodata.js`（核心，一律載入） |
| 彰化 | `changhua-map.js`、`changhua-rail.js` |
| 臺北 | `taipei-first-roads.js`、`taipeicity-map.js` |
| 高雄 | `kaohsiung-map.js`、`kaohsiung-station.js` |

新增城市：`index.html` 的 `CITY_FILES`、`CITY_OF` 各加一筆，`app.js` 的 `cities` 用 `get map(){…}`。
