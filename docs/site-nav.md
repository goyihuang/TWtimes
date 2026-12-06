# 全站頁首與主選單

每一頁（`index.html`、`map.html`、`compare.html`、`chronicle.html`、`buildings.html`、`studio.html`）頁首都是同一組：

品牌「街 今昔街影」＋主選單 **3D 街景・全臺地圖・今昔對照・年代記・建物・片場**＋（各頁自己的工具）

| 檔案 | 作用 |
|---|---|
| `src/shared/site-nav.js` | 選單項目 `NAV_ITEMS`；標出目前頁面；連結帶上正在看的景點（`navHrefs` 純函式） |
| `src/shared/site-nav.css` | 選單樣式。淺色頁首為預設，深色頁首（片場）在 header 加 `site-dark` |
| `tools/site/nav-html.mjs` | 產生 HTML，寫進各頁 `<!-- site-nav -->…<!-- /site-nav -->` 之間 |
| `tests/site-nav.test.mjs` | 檢查五頁一致、連結規則 |

## 連結帶上景點

- **3D 街景**：回到上次看的 3D 場景與年代、鏡位（3D 頁把網址記在 localStorage `twtimes.last3d.v1`；全臺立體不算）。今昔對照頁改成這張對照的右圖年代與鏡位。
- **全臺地圖**：`?place=tw&id=景點`，飛到這裡。平面地圖頁改成同一位置、同一張古地圖的立體版。
- **今昔對照**：`compare.html?scene=景點`。直接開對照頁時也預設最近看過的景點。
- **年代記**：從 3D 場景與對照頁進入時只看這個景點的故事（`#sc=`）。
- 景點 = 頁面正在看的；沒有就用「最近看過」（`twtimes.recent.v1`，由景點切換選單寫入）。

## 新增一頁或一個選單項目

1. 在新頁面 header 放 `<!-- site-nav --><!-- /site-nav -->`，head 加 `<link rel="stylesheet" href="./src/shared/site-nav.css">`。
2. 新項目：改 `NAV_ITEMS`、`tools/site/nav-html.mjs` 的圖示與說明，以及 `PAGES`。
3. `node tools/site/nav-html.mjs`，再 `npm test`。
4. 頁面 JS 呼叫 `mountSiteNav({ current: '項目 id', sceneId })`：同時掛上全站搜尋鈕、內容頁頁尾與回到頂端，不用另外寫。
5. 頁面有自己的 Ctrl＋K 或 K 快捷鍵：在 `site-nav.js` 把 current 加進不綁鍵盤的清單（目前 scene、world、studio）。
6. 新資料要能被全站搜尋找到：在 `src/shared/site-search.js` 的 `buildEntries` 加一段（標題、說明、連結、搜尋欄位與權重），`KINDS` 加類別名稱，`loadEntries` 加檔名；`tests/site-search.test.mjs` 會檢查每一類都至少有一筆、連結沒有 undefined。

## 手機底部分頁列與全站頁尾（2026-12-04）

- **手機（≤640 px）**：主選單改成畫面底部的七欄分頁列（圖示在上、字在下），頁首只留品牌與本頁工具。全部只用 CSS（`site-nav.css`），HTML 不變。
  - `--site-tabbar` 是分頁列高度（含 iPhone 安全區），`body` 自動留出底部空間；貼底的 toast 已往上讓。新頁面有貼底元件時用 `bottom: calc(var(--site-tabbar) + 14px)`。
  - 祖先若有 `backdrop-filter`／`transform`，`position:fixed` 會失效，手機上一律拿掉（`body *:has(.site-nav)`）。
  - 主選單項目數改了，要一起改 `repeat(7,1fr)`（`tests/site-nav.test.mjs` 會檢查）。
  - 橫拿手機（高度 ≤430 px）不顯示分頁列，讓 3D 畫面滿版。
- **全站頁尾**：`mountSiteNav` 會自動在內容頁（圖鑑、建物、服飾、對照、年代記、故事、影片、關於、條款、學習區）底部加一組頁尾（`mountSiteFooter`）。3D 街景、全臺地圖、片場等全螢幕操作頁不放；頁面已有 `<footer>` 或 `<body data-no-footer>` 也不放。連結清單在 `footerLinks()`。
- 全臺地圖（平面）頁的瀏覽方式「圖鑑」改名「清單」，避免和主選單的「圖鑑」撞名。

## 時光走讀進主選單與遊戲邀請（2026-12-06）

- 主選單第七項「時光走讀」（`game.html`），旁邊標紅色「新」字；瀏覽器有遊戲存檔（`tw-game-v1` 或 `tw-yokai-v1`）就不再標（`NAV_NEW`）。頁尾與首頁頁尾不再重複放。
- 遊戲台的 `src/game/invites.js` 接在五處（這個地方沒有遊戲就什麼都不放）：
  - 3D 場景面板「場景」區（一直展開那區）：`mountInvite(#spGame, { place })`，地點代號用 `scenePlaceKey()`（`registry.js`；時代層是 `tw:taipei-basin`）。
  - 「今天」面板：今日小任務下方 `mountMission`（遊戲自己的連續天數，和節氣問答分開算）。
  - 年代記每則故事按鈕列下方、故事頁 `story.html` 結尾按鈕上方、建物詳細頁連結列下方。
  - 印章帖與蓋章提示加一句「到時光走讀還有更多可以收集」。
