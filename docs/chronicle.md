# 臺灣年代記（chronicle.html）

把站上所有今昔故事排在同一條時間線上：從八仙洞的長濱文化、大員熱蘭遮城、康熙臺北湖、臺北府城，到日治車站、戰後圓環與今天。可以依時代、主題、縣市篩選，或直接搜尋；每一則故事都有按鈕跳進對應的 3D 場景與年代、全臺立體地景的時代層、故事導覽的某一站，或在全臺立體地景上飛到那裡。

- 頁面：`chronicle.html`、`src/chronicle/main.js`、`src/chronicle/chronicle.css`
- 純函式（Node 可測）：`src/chronicle/links.js`（時代歸類、搜尋篩選、go → 網址與按鈕文字）
- 資料：`public/data/chronicle.json`
- 測試：`tests/chronicle.test.mjs`（`npm test` 會跑）

## 入口

- 3D 街景頁首「年代記」：自動帶上目前景點（`chronicle.html#sc=tainan-station`），打開只看這個景點的故事，可一鍵看全部。
- 平面地圖頁首「年代記」、首頁頁尾「臺灣年代記」。

## 網址（可分享）

`chronicle.html#q=文字&p=時代&t=主題&c=縣市&d=1&sc=景點&s=故事id`

- `p` 時代 id（逗號分隔）：prehistory、dutch、qing、japanese、postwar、modern
- `t` 主題、`c` 縣市（逗號分隔）、`d=1` 只看可進 3D 場景的
- `sc` scene-registry 的景點 id、`s` 捲到並標出某則故事（每張卡片的「連結」會複製這個網址）

## 新增一則故事

在 `stories` 加一筆，不用改程式：

```json
{
  "id": "taiwan-shrine", "year": 1901, "yearLabel": "1901", "title": "臺灣神社鎮座・鐵桁明治橋",
  "scene": "yuanshan",
  "place": { "name": "臺北 劍潭山", "city": "臺北市", "ll": [25.077333, 121.525783] },
  "themes": ["消失的神社", "河湖地形"],
  "text": "……",
  "go": [{ "place": "yuanshan", "era": "meiji" }, { "tour": "taiwan-400", "stop": 8 }],
  "sources": [{ "label": "出處名稱", "url": "https://…" }]
}
```

- `year`：排序用的數字。西元前用負數；史前用距今年代換算的近似值（距今 6,000 年 → -4000）。畫面上顯示 `yearLabel`。
- 時代由 `year` 自動歸類（`periods`），不用另外寫。
- `scene`（可省略）：scene-registry 的景點 id，用來顯示縮圖、讓 `#sc=` 篩得到、搜尋景點別名。
- `themes` 要在檔案上方的 `themes` 清單內；新主題先加到清單。
- `go` 第一個會是主要按鈕（深色）。四種：

| 寫法 | 跳到 | 網址 |
|---|---|---|
| `{ "place": "station", "era": "1960" }` | 3D 街景某個年代 | `./?place=station&year=1960` |
| `{ "epochs": "taipei-basin", "era": "lake" }` | 全臺立體地景的時代層 | `./?place=tw&epochs=taipei-basin&era=lake` |
| `{ "tour": "taiwan-400", "stop": 4 }` | 故事導覽從某一站開始（0 起算） | `./?place=tw&tour=taiwan-400&stop=4` |
| `{ "view": { "ll": [lat, lng], "d": 3000, "pt": 30, "hd": -20 }, "her": true }` | 全臺立體地景飛過去（`her` 開文化資產圖層） | `./?place=tw&ll=…&her=1` |

  每個 go 都可以加 `"label"` 自訂按鈕文字；沒寫就自動產生（例如「進入 3D・圓山・劍潭 四時代（1901）」）。

- 3D 街景的 `era` 寫各場景自己的年代 id：臺中驛看 `public/data/eras/taichung-station.json`、臺北城門與臺北車站看 `taipei-walls.json`、臺南／安平／圓山看 `src/<場景>/eras.js`；舊版昔／今兩態場景（綠川、第一市場、彰化、扇形車庫、高雄）用 `past`／`now`。
- 新的 3D 場景如果網址參數不同，在 `src/chronicle/links.js` 的 `ERA_PARAM` 加一行。

測試會檢查：id 不重複、每個時代至少一則、座標在臺灣、主題在清單內、每個 go 的場景、年代、時代層、導覽站都真的存在，以及每個已上線的 3D 景點至少有一則故事連過去。

## 與其他功能的關係

- 故事導覽（`public/data/tours/`）是「鏡頭帶著飛」的一條路線；年代記是可以查的資料庫，兩者互相連結（故事卡上的「故事導覽第 n 站」）。
- 場景內的故事模式（`&story=1`）只講單一地點的各年代；年代記把所有地點放在一起。
- 文字多取自各場景的年代敘事（eras），改場景敘事時，年代記這邊的對應故事記得一起看。

## Taiwan.md：延伸閱讀與「今天的臺灣」指標

[Taiwan.md](https://taiwan.md) 是開源的臺灣知識庫，文章附註腳出處，內容授權 CC BY-SA 4.0。站上四個地方用到它：

| 位置 | 顯示 |
| --- | --- |
| 年代記每則故事 | 「延伸閱讀」1–3 篇，點標題展開一句摘要，再連到全文 |
| 年代記「現代」段最後 | 「今天的臺灣」6 項全國指標（數值、時間、迷你折線、原提供機關） |
| 3D 場景與 101 街景的右側面板 | 「重建依據」下方的延伸閱讀（可展開摘要） |
| 全臺地圖的景點預覽卡、文資圖層的案件卡 | 延伸閱讀連結 |

- 資料檔 `public/data/taiwanmd.json` 由 `tools/taiwanmd/sync.mjs` 產生，不要手改。配對清單在那支程式裡：`STORIES`（年代記）、`SCENES`（3D 景點）、`PLACES`（101 街景）、`HERITAGE_EXTRA`／`HERITAGE_PREFIX`（文資；名稱和文章標題開頭相同的自動配對）、`INDICATORS`（指標）。配對寫文章標題開頭即可，對到多篇會報錯。

```
node tools/taiwanmd/sync.mjs              # 下載文章索引（約 16 MB）與指標，產生 taiwanmd.json
node tools/taiwanmd/sync.mjs --suggest    # 列出還沒配對的景點、故事的候選文章，人工確認後加進清單
node tools/taiwanmd/sync.mjs --check      # 只檢查：配對的文章都還在
```

- 來源：Taiwan.md repo 的 `public/api/articles.json` 與 `src/data/data-hub/indicators.json`（raw.githubusercontent.com）。taiwan.md 網站本身在雲端容器連不上。
- 授權：轉載的只有文章標題、一句摘要（description 欄位）與指標數值，每處都標「來自 Taiwan.md（CC BY-SA 4.0）」，摘要另註「轉載自原文」。指標數值依原提供機關的授權（政府資料開放授權條款第 1 版為主），卡片上逐項標出機關。
- 共用程式 `src/shared/taiwanmd.js`（純 JS，可測試），樣式 `src/shared/taiwanmd.css` 由 `scene-switcher.js`（首頁、3D 場景）與年代記頁引入。
- 新增年代記故事或景點時，跑 `--suggest` 找文章、補進清單、重新產生。測試會檢查 id 都存在、每筆 1–3 篇、資料檔與清單一致、指標都有原提供機關。
