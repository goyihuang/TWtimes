# 離線快取（Service Worker）

借鏡 [tiny-maps](https://github.com/marselnenaj/tiny-maps) 的 `site/sw.js`（MIT，© marselnenaj）：程式依本站需求重寫，只沿用「頁面先上網、帶版本的檔長期存、看過的東西留著」的做法。

## 檔案
- `public/sw.js`：Service Worker 本體（部署在網站根目錄，範圍 `./`，GitHub Pages 子路徑也可用）
- `src/shared/offline.js`：註冊、斷線提示條、頁尾「離線存檔」
- `public/offline.html`：離線又沒存過的頁面顯示這張
- 每頁由 `site-ui.js` 的 `enhanceSite()` 註冊；遊戲頁 `src/game/main.js` 自己註冊

## 策略（`route()`，`tests/offline.test.mjs` 有測）
| 種類 | 例子 | 做法 |
|---|---|---|
| page 頁面 | `/?place=osm&id=…`、`/map`、`*.html` | 先上網，3.5 秒沒回應或離線就用存檔；同一頁不同 `?參數` 共用一份 |
| asset 帶雜湊的打包檔 | `assets/main-BxY12_ab.js` | 有存檔直接用（內容永遠不變） |
| fresh 沒帶雜湊的程式與資料 | `app.js`、`data/*.json` | 先上網、離線才用存檔（避免新頁配舊程式） |
| static 圖片、模型、街區檔 | `*.glb`、`*.jpg`、`data/osm/*.json` | 先給存檔、背景更新 |
| 不經手 | 外部圖磚、Overpass、`/api/`、影片、Range、非 GET | 照原本 |

上限：頁面 60、打包檔 400、程式資料 300、靜態 900 筆；單檔超過 40 MB 不存。

全臺立體地景的圖磚（`twtimes-tiles-v1`，`src/world/tile-worker.js`）與即時查詢的 OSM 街區（`twtimes-osm-v1`，`src/streetscape/osm.js`）原本就有自己的快取，Service Worker 不重複存，啟用新版時也不清它們。

## 更新版本
- 一般部署不用動 `sw.js`：頁面每次先上網，打包檔帶新雜湊自然換新。
- 改了快取規則才把 `sw.js` 的 `V` 加一（`v1` → `v2`），啟用時會清掉舊版 `tw-sw-*`。

## 使用者看得到的
- 斷線時頁面上方出現「目前離線」小條。
- 頁尾「離線存檔」：顯示已存幾筆、約多少 MB；「存下這一頁」會把這一頁目前用到的本站檔案全部存起來（3D 場景先看完再按最完整）；「清除離線存檔」連同圖磚、街區快取一起清。
- 疑難排解：網址加 `?nosw=1` 會解除註冊並略過快取。
