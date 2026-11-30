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
