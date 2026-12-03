# 授權、學習區與營利

2026-12-03 使用者決定（營利計畫「都照建議」）：
- 程式碼 **MIT**（`LICENSE`）；本站自製 3D 模型、影片、圖片、文字 **CC BY-NC 4.0**，商用請洽（`LICENSE-CONTENT.md`）。
- 贊助用 **Ko-fi**；帳號由使用者自己註冊，註冊後把帳號名填進 `src/shared/site-config.js` 的 `kofi`，贊助按鈕就會出現。
- 中研院「臺灣百年歷史地圖」（CC BY-NC）移到不營利的**學習區**。

## 學習區（`?learn=1`）
- `src/atlas/layers.js`：`isLearnMode()`、`historyLayersFor()`。一般頁面中研院圖層是空陣列，全臺地圖與平面地圖的「古地圖」改成到學習區的連結。
- 進入點 `learn.html`；網址帶 `learn=1` 時頁首下方有提示條（`site-nav.js` 的 `markLearn`），可「離開學習區」。
- 學習區不放贊助與委託：`support.js` 在學習區把 `[data-support]` 整塊隱藏。
- 開放資料的「資料上色」不受影響，到處都能用。

## 對外資訊集中一處：`src/shared/site-config.js`
| 欄位 | 用途 |
|---|---|
| `social` | FB、YouTube、IG、Threads（沿用 `videos.js` 的 `CHANNEL`） |
| `kofi` | Ko-fi 帳號名；空字串就不顯示贊助按鈕 |
| `mail` | 聯絡信箱，兩段反寫（防爬蟲）；網頁上點「合作與授權洽詢」才組出 mailto |

換信箱：把 `abc@gmail.com` 寫成 `['moc.liamg', 'cba']`。

## 支持區塊
任何頁面放 `<div data-support></div>` 並呼叫 `mountSupport()`：資料年鑑、使用條款頁、影片頁底部。

## 頁面
- `terms.html`：授權表、隱私（無會員、無追蹤、資料存在瀏覽器、第三方圖磚與 YouTube、Cloudflare 紀錄）、使用條款、聯絡。
- `about.html`：每筆出處加「可否商用」標籤（`sources.json` 的 `commercial`：yes／sa／nc／self）。
