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

## 名稱與標誌
站名、「FORMOSA STREET ATLAS」、「果一ai想」、分頁小圖示不隨 MIT／CC 授權（`LICENSE-CONTENT.md`「名稱與標誌不在授權範圍內」）。

## 不公開清單（2026-12-03）
這個 repo 是公開的，推上來的東西任何人都看得到。以下**不要**放進 repo：
| 類別 | 放哪裡 |
|---|---|
| 原始素材（本機素材資料夾的舊照片、AI 影片原檔、從社群下載的他人照片） | 只留在本機；網站只用自己算的圖或公眾領域照片 |
| 只限參考、不能轉載的資料（大學典藏、官網圖片、付費設計庫的原始碼與提示詞） | 只當本機考證參考，repo 裡只寫「借構想、自己重寫」 |
| 營利與合作細節（委託報價、合作對象、收入、廣告帳號） | 私人文件或私有 repo |
| 尚未公開的企劃（未來的劇本、遊戲、角色系統） | 私人文件或私有 repo |
| 金鑰、權杖、帳號密碼、個人信箱以外的聯絡資料 | 永遠不進 repo；需要時用 Cloudflare／GitHub 的環境變數 |
| 個人電腦路徑、裝置名稱 | 文件裡寫「本機素材資料夾」即可 |

本機要暫放的東西可放在 `private/` 資料夾，或檔名帶 `.private.`，`.gitignore` 已經排除。

公開 repo 本身就是作品集；程式 MIT 讓別人學得到做法，但模型、影片、考證內容受 CC BY-NC 保護，商用必須來洽。
