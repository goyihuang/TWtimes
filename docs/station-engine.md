# 共用車站引擎（src/shared/station-engine.js）

臺南驛、彰化站與基隆車站共用同一套 3D 引擎：天空、調色、霧、雨、夜燈、年代長出轉場、鏡位、走路模式、今昔對照、分享網址。
新車站只要寫一份設定（cfg），不必複製引擎。

```js
import { createStationScene } from '../shared/station-engine.js';
export const createX = (canvas, ui) => createStationScene(canvas, ui, CFG);
```

## cfg 欄位

| 欄位 | 用途 |
|---|---|
| `key`、`title`、`lat`、`angle` | 網址 place 名稱、標題、太陽緯度、場景北方角度 |
| `ERAS`、`SHOTS` | 年代資料與鏡位（鏡位可用 id，`?shot=roundhouse`） |
| `defaultEra`、`defaultHour`、`defaultShot` | 開場年代、時刻、鏡位 |
| `sunTarget`、`shadowExtent`、`followShadow` | 陰影範圍；場景大時讓陰影跟著鏡頭走 |
| `porchLights` | 夜間門廊燈 `[x, y, z, 距離, 強度]` |
| `groundAt`、`inSolid`、`walkBounds` | 走路模式的地面高度（月臺）、不能穿過的建物、邊界 |
| `comparePair`、`eraAlias` | 今昔對照左右年代；`?era=past` / `now` 別名 |
| `loadAssets`、`buildEra` | 載入模型、蓋出某年代（回傳 group、夜燈材質、濕地材質、會動的物件） |
| `statusText`、`credits`、`loading` | 狀態列、出處、載入字 |

範例：`src/tainan/main.js`（GLB 站房）、`src/changhua/main.js`（積木站房＋扇形車庫，地圖用 `public/changhua-map.js`）、`src/keelung/main.js`（積木＋GLB、山坡地形與港灣，`groundAt`／`inSolid` 依年代不同，地圖用 `public/data/keelung-map.json`）。
