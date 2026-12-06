# 故事頁：捲動穿越年代（story.html）

往下捲，鏡頭從高空降到景點前，一路長出每個年代；左下卡片跟著換年代說明，右側年代刻度可點。下半頁是逐年代考證（可信度 A/B/C）、相關 AI 想像影片與「進入 3D」。

版面構想借自 MotionSites（Norva 捲動飛行、Mindloop 玻璃按鈕），程式與樣式全部自己重寫、用網站色（tokens.css），**不放 MotionSites 的原始碼、提示詞或影片**（條款不允許散布，本 repo 公開）。

## 檔案
- `story.html`、`src/story/main.js`、`src/story/story.css`
- `src/shared/story-flight.js`：捲動進度 → 影片進度 → 年代（Node 測試 `tests/story.test.mjs`）
- `src/shared/glass.css`：玻璃卡片 `.glass`、膠囊按鈕 `.pill`（影片頁頂部共用）
- `public/data/stories.json`：故事清單（標題、引言、靜態圖路徑）
- 年代內容直接讀 `public/data/eras/<eraFile>.json`（與 3D 場景同一份，改一處兩邊都變）
- `public/story/<id>/`：`flight.mp4`（16:9）、`flight-tall.mp4`（手機直式）、`poster*.jpg`、`hero.mp4`/`hero.jpg`（影片頁頂部背景）

## 加一個新故事
1. 景點要有年代檔（`eraFile`），且 3D 場景支援 `&year=`。
2. `tools/story/flights.json` 加鏡頭航點（eye/look/fov，場景公尺座標；可在 3D 用「分享」網址的 `cam=` 取點）。
3. `npm run build && npx vite preview --port 4173 &`，再 `node tools/story/render-flight.mjs <id>`（先加 `--test` 看 6 格）。
4. `public/data/stories.json` 加一筆；靜態圖可用今昔對照的 `compare/<id>/{era}-bird.jpg`。

## 分享預覽
- FB／LINE 爬蟲不跑 JS，`story.html` 寫死的 `<title>` 會變成每個故事的預覽。`functions/story.js`（Cloudflare Pages Function）依 `?id=` 改寫 `<title>`、description 並加上 og／twitter 標籤，圖用 `story/<id>/poster.jpg`。
- 換過預覽後，到 FB 分享偵錯工具重新抓取一次網址，舊的快取才會更新。

## 效能
- 只在平面頁，不碰 3D 場景，景點再多也不影響 3D。
- 影片 30fps、每 4 格一個關鍵格（跳格順）、無聲、faststart；桌機約 3.6 MB，手機直式另一支。
- 減少動態效果、省流量模式、影片載不到：改成靜態圖隨年代切換。
- 捲出畫面就停止更新；影片頁頂部背景看不到或切分頁就暫停，預設只載封面圖（preload none）。
