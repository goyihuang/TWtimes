# 今昔對照（compare.html）

獨立的今昔對照頁：任一景點、任兩個年代，用**滑動對照**、**並排全圖**或**全部年代**比較，並能一鍵跳到對應年代與鏡位的 3D 場景；3D 場景也能一鍵跳回來。原本只有臺北車站五代站房的 `taipei.html` 已併入這裡（舊網址會自動轉過來）。

- 頁面：`compare.html`、`src/compare/main.js`、`src/compare/compare.css`
- 資料：`public/data/compare.json`（一處一筆）
- 影像：`public/compare/<景點 id>/<年代 id>-<鏡位 id>.jpg`，由 `tools/compare/shoot.mjs` 從 3D 場景拍
- 年代說明：直接讀各 3D 場景自己的年代資料（`src/compare/eras.js`），不另抄一份
- 網址對應：`src/compare/links.js`（對照頁、3D 場景面板、拍攝工具共用）
- 檢查：`npm test`（`tests/compare.test.mjs`：年代對得上 3D、每格都有影像、跳轉網址正確）

## 網址

`compare.html?scene=<id>&left=<年代 id>&right=<年代 id>&angle=<鏡位 id>&mode=wipe|pair|all&split=0–100`

也可用 `?place=<3D 地點 key>` 開到該地點的對照。

## 與 3D 場景互跳

- 對照頁 → 3D：每張圖右上「在 3D 看這一年 ↗」、說明欄「進入這一年代的 3D 場景（同鏡位）」、頁首「進入 3D 場景」（右圖年代）。網址帶 `place`、年代（`year` 或 `era`）與 `shot`，到了 3D 就是同一個鏡位，可以接著轉動鏡頭。
- 3D → 對照頁：3D 畫面左上的「今昔對照 ↗」與側欄「今昔滑動對照 ↗」（`src/shared/scene-panel.js`），會帶目前的年代當右圖、目前鏡位對應的取景。對照裡沒有的年代（例：臺北 1905）會找年份最接近的。
- 全臺地圖（立體與平面）的景點預覽卡：`scene-registry.json` 的 `extra` 連到對照頁。

## 新增一處

1. 在 `compare.json` 的 `scenes` 加一筆：

```jsonc
{
  "id": "tainan-station",          // 與 scene-registry.json 的 id 相同（地圖預覽卡才會有連結）
  "title": "臺南驛前", "en": "TAINAN STATION",
  "place": "tainan",               // 3D 場景的 ?place=
  "text": "tainan",                // 年代說明來源：tainan｜anping｜yuanshan｜legacy（app.js 昔今兩年代）｜era:<資料檔>｜taipei-generations
  "eraParam": "era",               // 3D 網址用哪個參數帶年代：year（app.js 年代資料檔）或 era
  "shotBase": 0,                   // 3D 網址的鏡位從幾起算（圓山是 1）
  "angles": [ { "id": "front", "name": "站前正面", "shot": 0 }, { "id": "aerial", "name": "空拍", "shot": 5 } ],
  "eras": [ { "id": "1920", "scene": "1920" }, … ],   // scene＝3D 場景時間軸上的年代 id；q 可覆寫 3D 網址參數
  "left": "1936", "right": "2026"
}
```

2. 拍影像：`npm run build && npx vite preview --port 4173 &`，再 `node tools/compare/shoot.mjs tainan-station`（已有的會略過，`--force` 重拍）。每張 1280×720，3D 畫面撐滿視窗、隱藏所有按鈕。
3. `npm test`。

館藏照片或情境圖：鏡位設 `"render": false`，在年代上用 `"img": { "<鏡位 id>": "路徑" }` 指定，`"kind": { "<鏡位 id>": "收藏老照片" }` 標示類別；`"fallback": "<鏡位 id>"` 讓缺圖的年代借用別的鏡位（例：只有第三代有站場全景）。

## 目前收錄

臺中車站（6 年代）、臺北車站五代站房（館藏照片／情境圖＋3D 同鏡位）、臺北城北門（7 年代）、臺南驛前（5）、安平・大員（4）、圓山（4）、綠川、第一市場、彰化車站、彰化扇形車庫、高雄車站（昔今）。

尚未收錄：臺北盆地地形時代層（`?place=tw&epochs=`）。它的地形與圖磚要連網才拍得到，雲端環境連不到；要在使用者瀏覽器拍，或之後讓拍攝工具支援地形版。
