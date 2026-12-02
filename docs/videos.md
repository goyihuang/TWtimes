# AI 想像影片 × 3D 景點連動

果一ai想的 YouTube 影片（AI 想像的今昔影片、Suno 音樂 MV）和網站的 3D 考證場景互相連結：
影片帶人進 3D 場景，3D 場景裡也能播影片，每一次播放都算進 YouTube 頻道。

## 三個地方

| 位置 | 做什麼 |
|---|---|
| `videos.html`（頁首「影片」） | 影片牆：依類型（音樂 MV／今昔影片／短片）、3D 景點篩選，頁面內播放；每支有「在 3D 看這裡」與「在 3D 邊聽邊看」。網址 `?place=景點id`、`?kind=mv`、`?v=影片id` |
| 3D 場景面板「AI 想像影片」 | 這個景點的影片（MV 排前面），按一下在畫面左下播放，時間軸同時自動巡覽各年代（`src/shared/scene-videos.js`） |
| 3D 網址 `&mv=影片id` | 打開場景就備好那支影片，按一下播放並開始巡覽（瀏覽器不准自動播有聲影片） |

## 資料與自動更新

- `public/data/videos.json`：影片清單。`places` 依標題與說明比對 `scene-registry.json` 已上線景點的名稱與別名（台／臺視為相同）；`manualPlaces` 是人工指定，同步時保留。
- `tools/youtube/sync.mjs`：從頻道公開 RSS 抓最新 15 支併進清單（`npm run sync-videos`；`--offline` 只重算景點）。
- `.github/workflows/youtube-sync.yml`：每天臺灣時間清晨 5:17 執行，有變才提交到 main 並觸發部署。

上傳新影片時，標題寫清楚地名（例如「臺北車站」「大稻埕」「明治橋」），就會自動掛到對應的 3D 景點。
地名沒在景點別名裡時，可以在 `scene-registry.json` 的 aliases 加別名，或在影片的 `manualPlaces` 指定。

## 隱私

嵌入播放用 `youtube-nocookie.com`：按下播放前不設 YouTube cookie。縮圖直接取自 `i.ytimg.com`。
