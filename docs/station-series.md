# 臺灣歷史車站系列：每集產線

以網站（3D 街景）為核心，一集一座車站。每集同時產出六樣東西，彼此互相連結：

| # | 產出 | 放在哪 | 由誰產生 |
|---|---|---|---|
| ① | 各年代 3D 重現＋今昔對照圖（站前正面、空拍、正上方配置圖） | `public/compare/<場景>/<年代>-<鏡位>.jpg`、`compare.html?scene=<場景>` | `tools/compare/shoot.mjs` |
| ② | 3D 站房模型逐年代置換、周邊街景修正 | 場景程式（例：`src/tainan/`、`src/changhua/`）、`tools/blender/` | 手工建模＋OSM；新車站用共用車站引擎（`docs/station-engine.md`） |
| ③ | 平面配置圖（各年代站房、月臺、軌道、廣場、道路的相對位置） | 同①的 `plan` 鏡位＋影片裡的標註版 | 3D 場景「正上方配置圖」鏡位 |
| ④ | 故事文案（每年代一段＋重建依據與可信度） | 年代資料（`eras.js` 或 `public/data/eras/*.json`）、故事頁 `story.html?id=<場景>` | 改年代資料 |
| ⑤ | 影片：捲動故事頁影片＋16:9 主版本（網站、FB、YouTube）＋9:16 直式版（IG、限動、Reels） | `public/story/<場景>/`、Reel 成品放 project files `series/<集>/` | `tools/story/render-flight.mjs`、ffmpeg 合成 |
| ⑥ | FB 貼文文案 | project files `series/<集>/FB貼文草稿.md` | 草稿給使用者確認後才發 |

Reel 與故事頁算圖工具會找 `window.stationScene`，所以用車站引擎做的場景都能直接拍。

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
7. **影片**：`node tools/series/reel.mjs <場景>` 出 16:9 主版本（預設），加 `--aspect 9:16` 出直式版（每年代一段、年代字卡、配置圖段落、結尾網址卡）。配樂用使用者自己的 Suno 曲（訂閱期間生成可商用）；要生成新曲或 AI 影片片段前先估點數、經使用者同意。
7a. **拍攝用參考幀**：`tools/series/reels.json` 的 `refShots` 列鏡位，`node tools/series/ref-frames.mjs <場景>` 逐年代拍 16:9（1920×1080）乾淨畫面到 `public/series/<場景>/ref/<年代>-<鏡位>-wide.jpg`（`--tall` 出 9:16、`--shot=front` 只拍某鏡位）。給影片製作當首尾幀與剪輯對位。
7b. **可靈高品質版（選用，要扣點）**：3D 算圖當參考幀，讓 AI 影片構圖與年代正確。
   - 每個年代從 3D 拍一張 16:9「站前正面」（直式版另拍 9:16）（`tools/compare/shoot.mjs` 或 Reel 的第一格），站房、廣場、街廓位置都對。
   - 可靈圖生圖把 3D 畫面轉成寫實照片風（保留構圖，加年代人物、車輛；人物服裝用年代衣櫥的角色配方詞表，跨集一致）。
   - 可靈圖生影片：相鄰兩年代當首幀、尾幀，生成年代轉場片段；或單幀做 5 秒街頭生活。
   - 成片：可靈片段為主，3D 配置圖段與結尾網址卡沿用 `reel.mjs`。片尾註明「AI 生成畫面，構圖依 3D 數位重建」。
   - 先列片段數與點數估算給使用者，同意後才生成；生成後記下實扣點數，回填下面的集數表。
8. **FB 文案**：開頭一句畫面感＋三到五個年代重點＋「在 3D 裡自己走一趟」連結＋邀請留言點下一站＋標註「3D 為歷史數位重建，非原始影像」。
9. **檢查**：`npm test`；手機看故事頁；Reel 前 3 秒有字有動態；網址可點。
10. **發布**：開 PR → 使用者合併（Cloudflare Pages 自動部署）→ 使用者確認影片與文案 → 使用者發 FB（或同意後由 Claude 用 Meta Business Suite 排程）。發布後把 FB 網址、YouTube 網址回填 `videos.json`。

## 集數

| 集 | 車站 | 狀態 | 備註 |
|---|---|---|---|
| 0 | 臺中驛 | 已發 Reel（2026-12-03，1.5 萬觀看） | AI 影像＋3D 結尾；系列前導 |
| 1 | 臺南驛 | 已發（12-04 FB 直式 Reel＋橫式版、YouTube UEpuJg9VJvk） | 1920／1936／1970／2019／2026 五年代；可靈 16:9＋9:16 各 260 點 |
| 2 | 彰化站＋扇形車庫 | 3D 場景、故事頁、參考幀完成（2026-12-05），影片預計 12/25 發 | `?place=changhua`，1905／1935／1959／2019／2026 五年代；站房、車庫積木手工重建 |
| 候選 | 屏東站 | 觀眾留言點名（12-03） | 需新建 |
| 3 候選 | 基隆車站五代 | 3D 年代場景完成（2026-12-05） | `?place=keelung`，1891／1900／1935／1970／2026；FB「基隆五代」反應好 |
| 候選 | 高雄、臺北、新竹 | 3D 場景或模型已有 | |

## 固定主角

果一ai想影片的主要女主角「小臺」可出現在各集，長相與各年代造型照 project files `future/影片固定主角-cast.json`（`public/data/cast.json`）；在不同年代有合適的年代服裝就換，另有穿越版（全程現代制服）可選。
