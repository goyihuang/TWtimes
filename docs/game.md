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
