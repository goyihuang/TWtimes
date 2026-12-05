# 今昔街影平台：建立過程概要

給其他專案的 Claude 快速了解「這個平台是什麼、怎麼一步步做出來、有哪些固定原則」。細節都在 `docs/` 各說明檔，這裡只列重點與連結。
網站：<https://twtimes.pages.dev>（Cloudflare Pages，`main` 合併後自動部署）。程式 MIT；自製模型、圖、文 CC BY-NC 4.0（見 [licensing.md](../licensing.md)）。

## 目標

用立體方式呈現臺灣各地的今昔對照：同一個地點、所有年代在同一條時間軸上切換，可以在街上漫步、也可以像空拍機一樣鳥瞰。
技術：Vite＋原生 three.js（沒有 React），純靜態網站，資料都是 `public/data/*.json`。

## 固定原則（做任何東西前先看）

- **一地點一入口**：所有 3D 場景都在首頁框架 `?place=<key>` 開，年代、鏡位、天氣、時刻、漫步、今昔並排等控制項共用一套（[scene-contract.md](../scene-contract.md)、[art-direction.md](../art-direction.md)）。
- **同一地點只做一份模型**：街景、年代場景、圖鑑、片場共用 `src/sites/`（[sites.md](../sites.md)）。
- **建物手工重建**：用積木程式或 Blender 手工做；AI 生成的 3D（TRELLIS、Tripo）只當量體參考，不上站（[asset-pipeline.md](../asset-pipeline.md)）。
- **每個年代都標重建依據與可信度 A／B／C**（[source-cards.md](../source-cards.md)、資料年鑑 `about.html`）。
- **只用免費方案**；授權不明的參考只借構想自己重寫。
- **品質關卡**：穿插、浮空、效能預算，網址加 `?qa=1` 檢查（[scene-qa.md](../scene-qa.md)、[performance.md](../performance.md)）。

## 建立歷程（2026-11 下旬起）

| 階段 | 做了什麼 | 說明檔 |
|---|---|---|
| 1. 試點場景 | 臺南驛前、圓山・劍潭四時代、臺中驛六時代、安平・大員 | [tainan-evidence.md](../tainan-evidence.md)、[anping-evidence.md](../anping-evidence.md)、[epochs.md](../epochs.md) |
| 2. 統一框架 | 首頁即 3D、景點列與 Ctrl＋K 目錄、共用面板、年代「長出來」轉場、時間軸拖曳 | [scene-contract.md](../scene-contract.md)、[timeline/](../timeline/)、[era-scenes.md](../era-scenes.md) |
| 3. 全臺尺度 | OSM 自動生成現代街景（101 處）、全臺立體地景（圖磚串流）、全臺地圖＋中研院古地圖（學習區） | [streetscape.md](../streetscape.md)、[world.md](../world.md)、[atlas.md](../atlas.md)、[places.md](../places.md) |
| 4. 地標與建物 | OSM 屋頂與立面、程序化地標、建物檢視器（圖鑑）、建造日誌 | [landmarks.md](../landmarks.md)、[buildings.md](../buildings.md)、[build-log.md](../build-log.md) |
| 5. 畫面與氛圍 | 畫面風格（線稿網點、年代調色、移軸）、真實日照星空雲海、天氣特效、場景小互動 | [look.md](../look.md)、[sky-forest.md](../sky-forest.md)、[weather-fx.md](../weather-fx.md)、[wonders.md](../wonders.md) |
| 6. 內容頁 | 年代記、今昔對照頁、故事導覽與捲動故事頁、文資圖層、寺廟與神明生日、地點今昔檔案、影片頁 | [chronicle.md](../chronicle.md)、[compare.md](../compare.md)、[story.md](../story.md)、[heritage-tours.md](../heritage-tours.md)、[temples.md](../temples.md)、[place-dossier.md](../place-dossier.md)、[videos.md](../videos.md) |
| 7. 片場 | 搭景＋虛擬攝影棚、場景底景、運鏡與剪輯七期、逐格算圖短片、輸出分級與支持者 | [studio.md](../studio.md)、[frame-render.md](../frame-render.md)、[supporter.md](../supporter.md) |
| 8. 人物 | 年代衣櫥、固定主角 cast、3D 行人換裝三期（Blender 手工素體＋綁骨、原住民族四族、撐傘挑擔） | [wardrobe.md](../wardrobe.md)、[outfits.md](../outfits.md)、[street-life.md](../street-life.md) |
| 9. 車站系列 | 共用車站引擎；EP1 臺南驛、EP2 彰化站＋扇形車庫、基隆五代站房；每集網站資產清單 | [station-series.md](../station-series.md)、[station-engine.md](../station-engine.md) |
| 10. 街區場景 | 大稻埕（1884／1930／今，港町河道依 1945 航照對位）、臺北城／臺北湖 | 年代場景資料 `public/data/eras/`（[era-scenes.md](../era-scenes.md)） |
| 11. 其他 | 離線快取、雷達小地圖、全臺空拍模式（小飛機）、遊戲雛形 `game.html` | [offline.md](../offline.md)、[radar.md](../radar.md)、[flight.md](../flight.md)、[game.md](../game.md) |

## 重要決定（為什麼這樣做）

- **不嵌入別人的 3D 工具**（例：rokehan 擋 iframe、條款禁止再配布）→ 學它的做法自己寫。
- **中研院古地圖是 CC BY-NC**，網站有贊助 → 移到不營利的學習區 `?learn=1`。
- **街區場景比照臺中驛的精緻做法**；地形時代層只用在數公里尺度的題材（臺北湖、海岸線）。
- **專案拆分（2026-12-05）**：本專案只留核心（今昔街影平台、3D 片場與地景資料庫、人物造型庫）；劇本與小說平台、放送台各自獨立，遊戲之後再開。
- **分工**：放送台只出片；網站上的 2D／3D 資產一律回今昔時空專案做（[station-series.md](../station-series.md)「分工」）。

## 要找某功能怎麼做的

1. 看 `docs/` 對應說明檔（上表）。
2. 看 PR：<https://github.com/goyihuang/TWtimes/pulls?q=is%3Apr+is%3Amerged>，PR 說明都是繁中。
3. 查待辦：GitHub Issues（①–㉘ 編號的優化清單）。
