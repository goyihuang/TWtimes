# 首頁導引（2026-12-06）

網站根目錄 `./` 不帶任何參數時，是首頁導引，不載 3D 引擎；帶 `?place=…` 才是 3D 街景（同一個 index.html）。

| 段落 | 內容 | 檔案 |
| --- | --- | --- |
| 時光之窗 | 同一個鏡位的兩個年代左右疊在一起，中線自己來回掃、可拖，每 8 秒換一組。圖是對照頁已對齊 3D 鏡位的 AI 寫實圖，固定標註「AI 想像，不是老照片」 | `src/home/home-data.js` 的 `WINDOWS` |
| 四扇門 | 依「想做什麼」把全站功能分成 逛街景／讀歷史／動手做／輕鬆玩 | `DOORS` |
| 今昔時光景點列 | scene-registry.json 裡 live 的景點，橫向捲動 | `home.js` |
| 捲動故事 | stories.json；滑鼠移上去才下載並播放飛行影片 | `home.js` |
| 最新影片、今天 | videos.json 最新 4 支；今日節氣、農曆、今日一處 | `home.js` |

- 新功能上線：在 `DOORS` 加一行連結（tests/home.test.mjs 會檢查連到的頁面存在）。
- 主選單「3D 街景」沒有上次紀錄時開 `HOME_3D`（`src/shared/site-nav.js`，要和 scene-registry.json 的 `home.scene` 一致）。品牌「今昔街影」回首頁。
- 動態：尊重 prefers-reduced-motion（不輪播、不自動掃、不播影片）與省流量模式（不播故事影片）。
- MotionSites 只借構想（深色電影感、液態玻璃、捲動進場），程式與圖都是本站自己的；沒有用他們的影片背景。
