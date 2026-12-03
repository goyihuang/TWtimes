# 臺灣歷史車站系列：每集產線

以網站（3D 街景）為核心，一集一座車站。每集同時產出六樣東西，彼此互相連結：

| # | 產出 | 放在哪 | 由誰產生 |
|---|---|---|---|
| ① | 各年代 3D 重現＋今昔對照圖（站前正面、空拍、正上方配置圖） | `public/compare/<場景>/<年代>-<鏡位>.jpg`、`compare.html?scene=<場景>` | `tools/compare/shoot.mjs` |
| ② | 3D 站房模型逐年代置換、周邊街景修正 | 場景程式（例：`src/tainan/`）、`tools/blender/` | 手工建模＋OSM |
| ③ | 平面配置圖（各年代站房、月臺、軌道、廣場、道路的相對位置） | 同①的 `plan` 鏡位＋影片裡的標註版 | 3D 場景「正上方配置圖」鏡位 |
| ④ | 故事文案（每年代一段＋重建依據與可信度） | 年代資料（`eras.js` 或 `public/data/eras/*.json`）、故事頁 `story.html?id=<場景>` | 改年代資料 |
| ⑤ | 影片：捲動故事頁影片＋直式 Reel（9:16） | `public/story/<場景>/`、Reel 成品放 project files `series/<集>/` | `tools/story/render-flight.mjs`、ffmpeg 合成 |
| ⑥ | FB 貼文文案 | project files `series/<集>/FB貼文草稿.md` | 草稿給使用者確認後才發 |

**連結方向**：FB 貼文 → 故事頁（`twtimes.pages.dev/story.html?id=<場景>`）→ 3D 各年代、今昔對照、YouTube 影片。影片結尾卡寫網址；故事頁的影片區自動列出同景點的 YouTube 影片（`videos.json` 的 scene 欄位）。

## 每集 checklist

1. **選站**：優先觀眾留言點名的車站（FB 留言、私訊）；網站已有 3D 場景的先做。
2. **史料卡**：列出每個年代的依據（館藏照片、明信片、新聞稿、OSM），標可信度 A／B／C（見 `docs/source-cards.md`）。授權未確認的照片只當建模參考，不上站、不進影片。中研院古地圖只放學習區（`?learn=1`），不進影片與貼文。
3. **對照外部做法**：開 rokehan 同一地點（`tools.oyasumi-gamedev.com/rokehan/#ll=<緯>,<經>&s=300`）看現代街廓的量體、配色、屋頂；只借做法，不擷取畫面。
4. **修 3D**：
   - 站房：每個年代各一個模型（Blender 腳本），外觀與落成照、明信片對得上才算過。
   - 現代街廓：OSM 外框＋`wallFor` 臺灣常見外牆色、屋頂水泥灰與頂樓鐵皮加蓋、缺樓層者 3–6 層推估。
   - 歷史街廓：只在主要道路兩側示意密度，標 C；有古地圖或航照再升級。
5. **拍對照圖**：`npm run build && npx vite preview --port 4173 &`，`node tools/compare/shoot.mjs <場景> --force`。三個鏡位：站前正面、空拍、正上方配置圖。
6. **故事頁**：`public/data/stories.json` 加一筆（`series: "stations"`、`episode`）；`tools/story/flights.json` 加航線；`node tools/story/render-flight.mjs <場景>` 算出捲動影片。
7. **Reel**：`node tools/series/reel.mjs <場景>`（9:16、每年代一段、年代字卡、配置圖段落、結尾網址卡）。配樂用使用者自己的 Suno 曲（訂閱期間生成可商用）；要生成新曲或 AI 影片片段前先估點數、經使用者同意。
8. **FB 文案**：開頭一句畫面感＋三到五個年代重點＋「在 3D 裡自己走一趟」連結＋邀請留言點下一站＋標註「3D 為歷史數位重建，非原始影像」。
9. **檢查**：`npm test`；手機看故事頁；Reel 前 3 秒有字有動態；網址可點。
10. **發布**：開 PR → 使用者合併（Cloudflare Pages 自動部署）→ 使用者確認影片與文案 → 使用者發 FB（或同意後由 Claude 用 Meta Business Suite 排程）。發布後把 FB 網址、YouTube 網址回填 `videos.json`。

## 集數

| 集 | 車站 | 狀態 | 備註 |
|---|---|---|---|
| 0 | 臺中驛 | 已發 Reel（2026-12-03，1.5 萬觀看） | AI 影像＋3D 結尾；系列前導 |
| 1 | 臺南驛 | 製作中 | 1920／1936／1970／2019／2026 五年代 |
| 候選 | 彰化站、屏東站 | 觀眾留言點名（12-03） | 彰化已有 3D 場景（含扇形車庫）；屏東需新建 |
| 候選 | 高雄、臺北、基隆、新竹 | 3D 場景或模型已有 | 基隆 1908 站房模型尚未接網頁 |
