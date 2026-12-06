# 3D 現場任務（scene-games）

2026-12-06 使用者：小遊戲不要都擠在 game.html 同一頁，拆到適合的位置，要有任務完成度、完成蓋章、互動感；提示要貼在按鈕旁、收起時光點飛進按鈕。決定：**在 3D 現場玩**。

## 玩法
- 3D 畫面左上「現場任務 n／4」：圓環是這個地點的完成度，點開是任務單；側欄「場景」區也有同一顆。
- **找不同**、**時代人物問答**直接在 3D 畫面上玩（蓋在畫面上的一層）。開始找不同時，背後的 3D 同時切到那個年代；關掉卡片就在那個年代裡。
- **找章**：回到 3D 裡點東西（`src/shared/wonders.js`），提示貼在「現場任務」旁。每找到一枚，光點飛回「現場任務」；蓋齊＝找章完成。
- 完成一項：大印蓋下去，按「回到 3D」縮成光點飛回「現場任務」（`src/shared/guide.js`）。
- 切到有找不同、還沒玩過的年代：提示貼在「現場任務」旁（每次進場每關只提一次）。
- 第一次到這個地點：提示一次「這裡有 N 個現場任務」（`twtimes.scenegames.seen`）。今天按鈕的每日提醒會等它收起再出來。
- 網址加 `&games=1` 直接打開任務單。

## 資料與程式
- `public/data/scene-games.json`：哪個 3D 地點（`?place=`）有現場任務、用哪個關卡、每項任務的章字。
- 關卡內容是遊戲台的 `public/data/game/<level>.json`（只讀，不改）。
- 進度和時光走讀共用：`tw-game-v1`（`logic.js markDone`）、`tw-stamps-v1` 的 `g-<任務 id>`。今日任務（日期種子）完成也會算進時光走讀連續天數。
- `src/shared/scene-games.js`（畫面）、`scene-games-logic.js`（純函式）、`scene-games.css`；`scene-panel.js` 在場景就緒時掛上，有現場任務的地點不再放「去 game.html 玩」的邀請。
- `stamps.js award()` 新蓋章會發 `tw-stamp` 事件。
- 測試 `tests/scene-games.test.mjs`：找不同的「後」年代必須在場景年代檔裡找得到。

## 加新地點
1. 遊戲台做好 `public/data/game/<level>.json`（diffs、quiz、hunt）。
2. 在 `scene-games.json` 加一行 `"<place>": { "level": "<level>", "seals": { … } }`。
3. 跑 `node tests/scene-games.test.mjs`。

## 接下來
- 臺南驛：需要同鏡位的找不同截圖與框（可用 compare/tainan 的寫實圖）。
- 夜巡伏魔：臺北城晚上的入口。
- game.html 改成任務中心＋印章帖（各地點完成度、全部的章、明信片）。
