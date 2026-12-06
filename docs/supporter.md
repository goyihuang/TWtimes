# 片場輸出分級與支持者通行證

片場**所有功能免費**；免費與支持者只差在輸出的方便性。

| | 免費 | ★ 支持者 |
|---|---|---|
| 解析度（長邊） | 960、1280 px（720p） | 到 3840 px（4K） |
| 網址浮水印 | 固定蓋上 | 可關 |
| 一支片長 | 60 秒 | 10 分鐘 |
| 專題素材包 | — | 有 |

規則在 `src/studio/tier.js`；浮水印強制在 `src/studio/compose.js`（`setForcedMark`）。

> 網站沒有自己的伺服器，前端限制擋得住一般人、擋不住懂程式的人，所以只鎖「方便性」，不鎖內容。

## 下載政策（2026-12-05 定案）

- 免費：片場「⬇ 下載影片」（720p、蓋網址浮水印、最長 60 秒）。拍照存進站內「我的攝影」、手機分享選單都照常。
- 支持者：照片／封面圖下載、3D 模型 GLB（片場、街景、全臺立體）、鏡頭軌跡、AI 提示詞、運鏡詞表、鏡頭包、分享圖與明信片下載、建造日誌照片下載。
- 自己的專案檔（.studio.json）、字幕 .srt 不鎖。
- 免費版在圖片、畫面上按右鍵或拖曳另存會被擋（只擋一般使用者，懂開發工具的人仍抓得到）。
- 程式：`src/studio/tier.js` 的 `DOWNLOADS`／`canDownload`，其他頁用 `src/shared/supporter.js` 的 `requireSupporter('名稱')`（不是支持者就跳出解鎖視窗並回傳 false）、`guardSaving()`（site-nav 自動掛上）。新增下載功能時記得包一層。

## 怎麼拿到通行證

1. **每月通行碼**：公布在 Ko-fi 會員限定貼文、FB 粉專訂閱者限定貼文。輸入後拿到 35 天通行證。
2. **Ko-fi 付款信箱**：Ko-fi 付款後 webhook 通知本站，記下「信箱雜湊 → 到期日」。輸入付款信箱就能領。
   - 會員每月扣款：+35 天；單次贊助、商店：+31 天（可調）。

通行證是 Cloudflare 簽章（HMAC）過的字串，只存在瀏覽器 `localStorage` 的 `twtimes.supporter.v1`，每 3 天跟伺服器確認一次。

## 程式

- `functions/`：Cloudflare Pages Functions（跟網站一起部署，推到 main 自動上線）
  - `POST /api/kofi`：Ko-fi webhook
  - `POST /api/supporter/redeem`：`{ code }` 或 `{ email }` → 通行證
  - `POST /api/supporter/check`：確認通行證
  - `POST /api/supporter/packs`：素材包連結（連結放在後台變數，不在原始碼）
- `src/shared/supporter.js`：瀏覽器端（讀通行證、解鎖方塊）；片場輸出分頁、資料年鑑／條款／影片頁的支持區塊都有
- 測試：`tests/supporter.test.mjs`

## Cloudflare 後台設定（Workers & Pages → twtimes → 設定）

**變數和祕密**（Production，類型選「祕密／加密」）：

| 名稱 | 內容 |
|---|---|
| `TOKEN_SECRET` | 40 字以上亂碼（少於 16 字會拒絕）（簽章金鑰；換掉＝所有通行證失效） |
| `SUPPORTER_CODE` | **站長碼**：只用來在 `/code.html` 查本月通行碼，不能拿來解鎖（2026-12-06 起） |
| `CODE_GRACE_DAYS` | （選）新月份頭幾天上個月的碼還能用，預設 7 |
| `KOFI_VERIFY_TOKEN` | Ko-fi 後台 Webhooks 頁的 Verification Token |
| `SUPPORTER_PACKS` | （選填）素材包 JSON：`[{"name":"臺南驛 4K 劇照","note":"五年代","url":"https://drive.google.com/..."}]` |
| `KOFI_SUB_DAYS`、`KOFI_DONATION_DAYS`、`KOFI_MIN_AMOUNT`、`CODE_DAYS` | （選填）天數與門檻，預設 35、31、0、35 |

**繫結 → KV 命名空間**：先在 Workers & Pages → KV 建一個 `twtimes-supporters`，再到 twtimes 專案「繫結」加 KV，變數名稱 `SUPPORTERS`。

改完要對**最新一筆正式部署**按「重試部署」（排隊中的部署不會吃到新設定）（部署 → 最新一筆 → 重試部署）才會生效。

## Ko-fi 設定

1. ko-fi.com → Settings → API → Webhook URL 填 `https://twtimes.pages.dev/api/kofi`，複製 Verification Token 貼到 Cloudflare 的 `KOFI_VERIFY_TOKEN`。可按「Send Test」測試（測試付款不會記錄，正常）。
2. Memberships 開一個會員等級（例：今昔支持者），等級說明寫上「解鎖片場無浮水印、4K、素材包」。
3. 每月發一篇**會員限定貼文**，寫本月通行碼。通行碼每月 1 日（臺灣時間）由 `TOKEN_SECRET`＋月份自動算出（格式 `TW2612-XXXX`），不用改後台；到 https://twtimes.pages.dev/code.html 輸入站長碼就能看到本月、下個月的碼和可直接複製的貼文。

## FB 粉專訂閱者

粉專有開「訂閱」的話，每月發一篇**訂閱者限定貼文**放同一組通行碼即可。

## 專題製作花絮（making.html，2026-12-06）
- 網址 `making.html?topic=<專題>`（預設 `taipei-1947`）。只有支持者看得到：花絮文字與圖片放在 KV（`making:<專題>`、`making:<專題>:img:<n>`），經 `POST /api/supporter/making` 驗通行證才給，**不進這個公開倉庫**。
- 上架：把圖片和 `making.json` 放同一個資料夾（專案檔案區或自己電腦），`node tools/making/pack.mjs <資料夾>` 做成花絮包，到 making.html 最下面「站長上傳花絮包」輸入站長碼（`SUPPORTER_CODE`）選檔上傳。同一個專題再傳會整份換掉。
- 花絮只放建物與街景的製作過程；電影的人物、劇情、鏡頭不放。

## 站長模式（記住這台裝置，2026-12-07）
- making.html 站長區（或 /code.html 第一次查詢）輸入一次站長碼 → `POST /api/supporter/admin` 換一張一年期站長通行證（`via:'admin'`，存在支持者通行證同一位置）。
- 有站長通行證的裝置：全站支持者解鎖、/code.html 自動顯示本月碼、making.html 直接選檔上傳花絮，都不用再打站長碼。按「在這台裝置登出」或換 TOKEN_SECRET 就失效。
- 忘了站長碼：Cloudflare 祕密看不到原值，到 Pages 專案 twtimes → 設定 → 變數和祕密，把 SUPPORTER_CODE 改成新的，再對最新正式部署按「重試部署」。

## 故事地圖（story-map.html，訂閱者限定，2026-12-07）
- 網址 `story-map.html?topic=<專題>`（預設 `1947`）。依時間拉出的事件地圖：時間軸、章節、播放、人物與路線篩選，地圖跟著事件飛到發生地點。
- 資料只在 KV（`story:<專題>`），經 `POST /api/supporter/story` 驗通行證才給；沒通行證只回標題、則數、更新日（頁面當預告）。
- 更新：在私人資料夾產生上傳包，用站長模式裝置打開 story-map.html，頁尾「站長區：更新地圖」選檔上傳；整份換掉，訂閱者重新整理就看到新版。

## 開發者通行證（給其他專案用，2026-12-07）
- 站長裝置打開 /code.html →「產生開發者通行證」，得到一段文字：連結 `https://twtimes.pages.dev/story-map.html#pass=<通行證>` ＋ API 用法。貼到放送台、遊戲台、影視台的專案說明，或在別台電腦、手機打開連結，就解鎖所有訂閱者限定內容。
- 開發者通行證 `via:'dev'`，一年期，只能看：不能上傳、不能查每月碼、不能再發新的。全部作廢：換 TOKEN_SECRET（所有訂閱者也要重新解鎖）。
- 任何頁面網址帶 `#pass=<通行證>` 都會存進這台裝置並從網址拿掉（src/shared/supporter.js takePassFromUrl）。

## 事件簿與專題（2026-12-07）
- 主選單「年代記」改名「事件簿」：chronicle.html 兩個分頁「年代記」「專題」（?tab=topics）。專題＝public/data/topics.json（訂閱者限定專題，簡介與封面公開，locked 連到 story-map）＋ public/data/stories.json（捲動故事）。
- 新專題：topics.json 加一筆（id、title、kicker、lede、intro、poster、href、locked），地圖內容用站長裝置上傳到 story-map.html?topic=<id>。
