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
4. 頁面 JS 呼叫 `mountSiteNav({ current: '項目 id', sceneId })`。
