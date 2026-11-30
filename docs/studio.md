# 今昔片場（studio.html）

獨立的搭景工具＋虛擬攝影棚。從臺灣各年代建物庫挑建物擺出場景，設定攝影機、運鏡、天氣日夜，錄成影片或帶去 Blender／Unreal。

入口：`studio.html`（首頁上方「片場」）。網址參數：`?template=showa|qing|now|blank` 開範本、`?asset=<圖項 id>` 開啟時放入一個建物（給其他 3D 場景做「帶進片場」連結用）、`?view=shot` 直接透過鏡頭看、`#s=…` 開啟別人分享的搭景（上方「分享網址」產生）。

「環境」分頁的「自動街景（依鄰接）」：相鄰街屋騎樓自動接齊、門前長出緣石與路燈，站房前面空著就自動鋪廣場（`src/studio/adjacency.js`，詳見 [wonders.md](wonders.md)）。

## 程式

| 檔案 | 內容 |
| --- | --- |
| `src/studio/catalog.js` | 建物庫登記。每筆 `{ id, name, cat, era, year, note, credit, origin, params, build | glb }`。`params` 會自動長出右側欄位。 |
| `src/studio/legacy.js` | 載入 `public/` 的街景建物腳本（shophouse、landmark、taipei-station、pedestrians、era-scene），把 npm 版 three 傳進去，蓋出的物件可與片場一起渲染、匯出。 |
| `src/studio/doc.js` | 場景檔格式（`twtimes-studio` v1）、讀檔檢查、復原／重做。 |
| `src/studio/shot.js` | 鏡頭數學：焦距↔視角（全片幅 36 mm）、關鍵影格 Catmull-Rom 路徑、運鏡範本、景別。純函式。 |
| `src/studio/env.js` | 天空、太陽陰影、時刻、天氣（晴陰雨霧揚塵）、夜間路燈、鏡頭後製（景深、年代調色 LUT、暗角、顆粒）。 |
| `src/studio/templates.js` | 範本場景。 |
| `src/studio/main.js` | 編輯器介面、雙視角渲染、時間軸、錄影與匯出。 |
| `src/studio/adjacency.js` | 自動街景：依鄰接補騎樓、緣石、路燈、站前廣場（純函式）。 |

座標：公尺，+Y 上、+X 東、+Z 南。圖項正面朝本地 +Z，底面在 y=0。

## 加新建物

在 `ASSETS` 加一筆，或執行時呼叫 `registerAsset()`：

```js
{ id: 'temple', name: '三川殿', cat: 'landmark', era: ['qing', 'japan'], year: '1800s', note: '…',
  origin: { href: './?place=…', label: '原址 3D 場景' },        // 選填：連回 3D 場景
  params: { width: { type: 'range', min: 8, max: 30, step: 1, def: 14, label: '面寬', unit: 'm' } },
  build: (T, p, ctx) => group }                                   // 或 glb: 'models/xxx.glb'
```

GLB 會自動置中、貼地。`ctx.kit` 是年代場景（era-scene.js）的圖項建構器，可直接用 `ctx.kit.add(group, { type: 'tree', at: [0, 0] })`。有夜燈的物件在 `userData.nightLight = { light, glow, power }`；會動的物件在 `userData.animate = t => …`（播放鏡頭時收到鏡頭時間，錄影時動作與運鏡同步）。

## 輸出

- 拍照：PNG，720p–4K，依畫幅比例，右下角蓋出處。
- 錄影：從第 0 秒播到最後一格，即時錄 CAM A（MediaRecorder；支援就錄 MP4，否則 WebM）。
- 場景 GLB：所有物件＋地面＋攝影機，`asset.copyright` 寫入出處。
- 鏡頭軌跡：`.chan`（每格 `frame tx ty tz rx ry rz vfov`，24 fps，Blender「Import Nuke chan」、Nuke、AE 可讀）與 JSON。座標與 GLB 一致。

## 測試

`node tests/studio.test.mjs`（已加進 `npm test`）：鏡頭數學、場景檔、建物庫每筆的參數與 GLB 檔、範本。

## 已知限制

- 錄影是即時錄，電腦慢會掉格；之後可改 WebCodecs 逐格編碼。
- 高雄車站、臺南現代站前等需要街區地圖資料的建物還沒放進建物庫。
- 建物庫的真實建物另有身分表 `public/data/buildings.json`，給建物檢視器用（見 docs/buildings.md）；加模型後記得補一筆並重產縮圖。
- 景深是 three.js BokehPass，近似效果，非物理鏡頭。

## 用說的搭景（`src/studio/director.js`）

畫面下方的指令列：打字（按 `/`）或按住 `T`／麥克風說話，例如「左邊放一排日治街屋，在車站旁邊停兩台公車，改成黃昏下雨」「鏡頭推軌 10 秒」「刪掉所有人力車」。構想借自 CineMap（cinemap.studio）「說『放一座燈塔』」，做法是自己寫的。

- **全在瀏覽器裡、不連網、不需要 API 金鑰**：`parseCommand(text)` 用規則把中文拆成動作（放、刪、天氣、時刻、地面、調色、運鏡、焦距、範本、復原），`applyOps(doc, ops, { frame })` 依目前畫面中心與看的方向決定「左邊／右邊／遠處／兩側／在 X 旁邊」的位置，避開已經放的東西。
- **只放建物庫裡有的零件**（`NOUNS` 名詞表，依年代挑版本：說「現代的臺北車站」放第五代、「清代東門」放清代城樓）。建物庫沒有的常見建物（燈塔、廟、學校、倉庫、船…，`STAND_INS`）先放量體替身並保留名字，日後有正式模型再換。
- 語音用瀏覽器內建 Web Speech API（`zh-TW`；Chrome、Edge、Safari 可用，Firefox 不行）。
- 加新名詞：在 `NOUNS` 加一列 `[正規式, 圖項 id 或依年代挑的函式, 顯示名稱, 預設參數]`，`tests/director.test.mjs` 會檢查每個名詞都對得到建物庫。
- `window.studio.say('…')` 可從主控台或自動化測試下指令。

### 本機 AI 解讀（`src/studio/director-ai.js`，選用）

規則聽不懂的自由說法，可以交給在使用者自己瀏覽器裡跑的小模型改寫成標準指令，再交回規則解析器執行。

- 免費、免金鑰、不連 AI 伺服器：WebLLM（`@mlc-ai/web-llm`，Apache-2.0）在 WebGPU 上跑 Qwen2.5-1.5B-Instruct（Apache-2.0）。第一次按指令列的「AI」會詢問並下載約 1 GB 模型，之後存在瀏覽器快取；瀏覽器沒有 WebGPU 就不顯示按鈕。
- 模型只輸出 `{"commands":[…]}` 指令句（`cleanCommands` 清理），不能直接改場景，所以只會放建物庫裡有的東西。
- 沒採用 Chrome 內建 Prompt API：目前不支援中文；也沒採用雲端 API：要金鑰與付費。
