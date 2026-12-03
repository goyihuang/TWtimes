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

# 101 處現代街景：Cloudflare 也要有預先下載的街區

背景下載（`bake-osm.yml`）把 104 處街區（約 11 MB）存在 GitHub Actions 快取，只有 GitHub Pages 的部署拿得到。Cloudflare Pages 的建置拿不到，手機打開現代街景就只能即時查 Overpass，常常一直停在「生成現代街景中…」。

- `npm run build` 先跑 `scripts/pull-osm.mjs`：在 Cloudflare 建置（`CF_PAGES=1`）時，從 GitHub Pages 那份（`https://goyihuang.github.io/TWtimes/data/osm/<id>.json`）拉過來。只收格式版本正確的街區檔，抓不到的略過，不會讓建置失敗。其他地方建置不會跑（要手動跑：`npm run pull-osm`）。
- 每天的 YouTube 同步會推一個 commit 到 main，Cloudflare 跟著重建，街區也就跟著更新。
- 即時查詢 Overpass 時，一台伺服器最多等 30 秒就換下一台（原本 75 秒）；進度（「向 OpenStreetMap 下載街廓…」）也寫在畫面中央，手機上看得到。
