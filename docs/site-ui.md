# 全站互動層（site-ui）

2026-12-03 依新版架構（故事頁、影片頁的玻璃質感與電影感開場）把全站的操作手感統一。只加一層共用樣式與一支小程式，不改各頁版面。

## 檔案
- `src/shared/site-ui.css`：每一頁都在 `site-nav.css` 後面載入（`tests/site-ui.test.mjs` 會檢查）。
- `src/shared/site-ui.js`：由 `mountSiteNav()` 呼叫，每頁跑一次。

## 做了什麼
| 項目 | 做法 |
|---|---|
| 換頁 | 跨頁淡入淡出（`@view-transition`）；頁首品牌與主選單固定不動，目前頁的底線滑到新位置 |
| 預先載入 | 滑過主選單、景點列、景點目錄的連結就先下載下一頁（Speculation Rules `prefetch`，`moderate`）。只下載、不預先執行 3D 頁；省流量模式不做 |
| 主選單 | 加「故事」；滑過時底線長出來；1240px 以下收起圖示 |
| 按鈕 | 按下縮一點（用獨立的 `scale` 屬性，不蓋掉元件原本的 `transform`）；鍵盤焦點一律鏽紅框，深色頁用暖金 |
| 滑桿、勾選框 | `accent-color` 改成品牌鏽紅（深色頁暖金），不再是瀏覽器預設藍 |
| 卡片 | 景點目錄、資料年鑑、年代記、建物、影片卡片滑過浮起（`translate`） |
| 捲動進場 | 年代記故事、建物、影片、資料年鑑段落捲進畫面時淡入上浮（CSS 捲動驅動動畫，不支援就直接顯示） |
| 標題開場 | 資料年鑑、年代記的標題依序淡入 |
| 圖片 | `loading="lazy"` 的圖載完才淡入 |
| 頁首 | 年代記、資料年鑑的固定頁首改成毛玻璃 |

全部尊重「減少動態效果」：開了就沒有轉場、浮起與進場動畫。

## 新頁面要做的
1. `<link rel="stylesheet" href="./src/shared/site-nav.css"><link rel="stylesheet" href="./src/shared/site-ui.css">` 緊接著放。
2. 呼叫 `mountSiteNav({ current })`，互動層就會掛上。
3. 新的卡片類別想要浮起或進場動畫，加到 `site-ui.css` 對應的 `:where(...)` 清單。
