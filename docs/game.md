# 時光走讀（game.html）：今昔小遊戲

未來專案 C「遊戲 APP」的第 0 期原型。規劃書：https://claude.ai/artifact/XNnruepX96iVxWFvAoKBji

- 決定（2026-12-03）：遊戲放在本 repo 的 `game.html`，直接共用 3D 場景、今昔對照圖、印章帖與日期種子。
- 引擎：沿用網站（Vite＋原生 JS；之後的 3D 玩法用 three.js）。可加到手機主畫面（`public/game.webmanifest`）。上架 Google Play 要付一次 25 美元，等使用者決定。

## 玩法（臺中驛）
| 任務 | 做法 | 章 |
|---|---|---|
| 找不同 ×2 | 畫面是新年代，按住按鈕看舊年代，點出不同處；每處附說明與可信度 A/B/C | 環、頂 |
| 時代人物問答 | 虛構人物阿福出題，5 題答對 4 題；每題附出處 | 答 |
| 走進 3D 找章 | 連到 `./?place=station&year=1930`，3D 場景的印章帖（wonders.json）四枚蓋齊即完成 | 驛 |

- 今日任務與今日嚮導：日期種子（`src/shared/seed.js`），同一天每個人都一樣。完成今日任務算連續天數。
- 明信片：1080×1350 PNG，可分享或下載，附「3D 重建、部分示意」說明。
- 存檔：`localStorage` 的 `tw-game-v1`（任務、每日）；章蓋在全站共用的 `tw-stamps-v1`（id 前綴 `g-`）。

## 角色互動（第一期：小臺、映菊）
規劃文件：https://claude.ai/artifact/JVApQQBUvGzqXqRDtqq2C3。長相與造型用 `public/data/cast.json`（影片固定主角），遊戲裡的出沒、對話、好感、禮物、她的家放 `public/data/game/companions.json`。

- 出沒：每天依日期種子決定她在不在、在哪（首頁「今天遇到的人」，或躲在某張找不同的畫面裡，點到她才算遇見）。
- 好感：見面 +1、找到躲著的她 +1、對話選得好 +1、送禮 +2（喜歡的 +4）、她在時完成任務 +3；每種一天只算一次。五級，第一期開放到 3 級（她的家）。
- 背包：每天第一次打開、每完成一個新任務各撿一件年代小物（`items`）。
- 回禮：升級後她送你的 YouTube 影片（`returns`，影片 id 要在 `videos.json`），收在「回憶冊」。
- 她的家：3 級解鎖，SVG 小房間，架上擺你送的禮物；4、5 級的房間下一期做。
- 界線：小臺 17 歲只走友情線（`bond: friend`），資料檢查會擋未成年角色設成戀愛線。
- 立牌：`public/game/companions/` 的去背設定圖（之後換成可靈轉台影片）。
- 存檔：`localStorage` 的 `tw-bond-v1`，只在這台裝置。
- 程式：`src/game/bond.js`（純邏輯）、`src/game/companions.js`（畫面）；測試 `tests/game-bond.test.mjs`（含「躲著時不能蓋住小的不同處」）。

## 檔案
- `game.html`、`src/game/main.js`（畫面）、`src/game/logic.js`（純邏輯，可測）、`src/game/game.css`
- 關卡資料：`public/data/game/<id>.json`。圖片用 `public/compare/` 今昔對照的同鏡位截圖。
- 測試：`tests/game.test.mjs`（資料檢查、每個框的中心點得到、今日任務、存檔）。

## 新增地點
1. 從 compare.json 挑同一鏡位的兩個年代，看圖標出不同處 `rect: [左, 上, 寬, 高]`（0–1 比例）。
2. 寫問答（每題都要出處）、嚮導（虛構人物要標 `fictional: true`）。
3. 若 wonders.json 有該地點的印章，就加 `hunt`。
4. `node tests/game.test.mjs` 會檢查每個框都點得到。

目前只開放臺中驛；之後的分期（多地點、時代人物 characters.json、小遊戲、社群）見規劃書。
