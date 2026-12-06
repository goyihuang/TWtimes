# 其他專案怎麼取用今昔平台

給劇本與小說平台、放送台、影視台、遊戲台、音樂台。各專案分工的完整版見 [projects.md](projects.md)。原則：**只讀取、不直接改這個 repo 的網站程式**；缺什麼，請使用者轉告今昔時空專案來做（例外：`docs/knowledge/` 知識庫大家都可以開 PR 補）。

網站：<https://twtimes.pages.dev>　資料檔都能直接用網址讀，例如 <https://twtimes.pages.dev/data/scene-registry.json>。

## 一、可以直接用的東西

| 要什麼 | 去哪裡拿 | 備註 |
|---|---|---|
| 某地點的 3D 年代場景 | `https://twtimes.pages.dev/?place=<key>`（例：`tainan`、`changhua`、`keelung`、`dadaocheng`、`taipei`、`yuanshan`、`anping`） | 景點清單：`data/scene-registry.json`；全臺 101 處現代街景：`data/places-101.json` |
| 今昔對照圖 | `compare.html?scene=<場景>`；圖檔 `compare/<場景>/<年代>-<鏡位>.jpg` | 清單 `data/compare.json` |
| 故事頁＋捲動影片 | `story.html?id=<場景>`；影片 `story/<場景>/` | FB 貼文連這頁 |
| 影片用參考幀、Reel 分鏡 | `series/<場景>/ref/`；`tools/series/reels.json` | 給放送台拿去做可靈／AI 影片 |
| 每年代故事文字 | `data/series/<場景>.eras.json`、`data/chronicle.json` | 附可信度與出處 |
| 建物模型與縮圖 | 圖鑑 `buildings.html`；`data/buildings.json` | 片場可單獨放入：`studio.html?asset=<id>` |
| 固定主角與造型 | `data/cast.json`（小臺等主角的長相、各年代造型、3D 換裝 kit） | 角色設定圖著作權屬果一，只供本站與果一專案使用 |
| 年代服裝 | 衣櫥 `wardrobe.html`；`data/wardrobe.json` | 3D 試衣：`wardrobe.html?fit=<年代格>` |
| 運鏡詞表 | `data/camera-vocab.json` | 每鏡寫 AI 影片提示詞用 |
| YouTube 影片清單 | `data/videos.json`（每天自動同步頻道） | 影片標題寫清楚地名就會自動掛到 3D 景點 |

## 二、片場（拍 3D 畫面、鏡頭）

入口 `studio.html`，說明 [studio.md](../studio.md)。

- **把某地點整個搬進片場當底景**：`studio.html?set=place%3D<key>&era=<年份>&view=shot`，可再加 `t=時刻`、`w=天氣`、`mm=焦距`。能當底景的景點清單：`data/studio-places.json`。
- **輸出**：拍照 PNG（720p–4K）、錄影 MP4、GLB 模型、鏡頭軌跡。免費版有浮水印與長度限制，支持者版無（[supporter.md](../supporter.md)）。

## 三、鏡頭包（劇本 ↔ 片場）

劇本與小說平台（twscript）和片場用「鏡頭包」交換一個鏡頭（[studio.md](../studio.md)「劇本鏡頭包」、程式 `src/studio/shot-package.js`）。

- **劇本 → 片場**：開 `studio.html?set=…&era=<年份>&t=&w=&mm=&move=<運鏡>&aspect=<畫幅>&sec=<秒>&shot=<鏡號>&view=shot`。
- **片場 → 劇本**：輸出 `<鏡號>-set.zip`，內含 `first-frame.png`（首格畫面）、`depth.png`（深度圖，可接 ControlNet）、`pose.png`、`camera-path.json`（每格相機位置與焦距）。
- **直連**：劇本用 `window.open` 開片場並帶 `reply=<代碼>&reply_to=<劇本網址>`，片場按「傳回劇本」就用 postMessage 把 zip 傳回去。

## 四、各專案的分工

| 專案 | 做什麼 | 不做什麼 |
|---|---|---|
| 今昔時空 | 網站所有 2D／3D 資產、片場、角色造型庫、地景資料 | 不直接發片 |
| 放送台 | 用網站的參考幀與故事頁做影片、寫文案、FB／YouTube 排程；發布後把影片網址回報 | 不改網站 repo；缺網站資產請使用者轉告今昔時空 |
| 劇本與小說平台 | 劇本、小說、分鏡；用鏡頭包向片場要畫面 | 不改網站 repo |
| 影視台 | AI 影片生成：用片場首幀、運鏡片、定裝圖生成鏡頭與成片 | 不搭 3D 場景、不做定裝 |
| 遊戲台 | 玩法、關卡、對白設計；遊戲在 `game.html`（[game.md](../game.md)），讀場景、模型、cast、wardrobe | 不另做一份場景或角色；改網站請轉告今昔時空（或照 projects.md 只改 game 檔） |
| 音樂台 | 配樂、主題曲、片頭片尾；交曲目表與音樂檔 | 不剪片；音樂檔不進公開 repo |

**車站系列每集流程**（[station-series.md](../station-series.md)）：今昔時空先做完網站資產①–⑨並上線 → 交參考幀與故事頁網址給放送台 → 放送台出片發布 → 回報 YouTube／FB 網址 → 今昔時空補 `videos.json`。

## 五、要新東西時

請使用者在今昔時空專案說一聲（例：「放送台要基隆站 1935 的 9:16 參考幀」）。各專案的 Claude 彼此不能直接傳訊息，由使用者轉達最可靠；也可以在 GitHub 開 Issue 寫清楚需求：<https://github.com/goyihuang/TWtimes/issues/new>。
