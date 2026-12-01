# 節日換裝主題層

一個節日一份 `public/data/themes/<id>.json`，清單與順序在 `index.json`。程式 `src/shared/themes.js`，測試 `tests/themes.test.mjs`。
換裝只疊一層（`festival-theme` 群組），關掉即回到原場景，不改動原始街景。

## 什麼時候出現
- 在 `dates` 範圍內自動套用。`calendar: "chinese"` 用瀏覽器內建農曆（Intl），`from`／`to` 是 [月, 日]，可跨年（臘月廿九到正月十五）；閏月不算。
- 網址 `?theme=spring` 強制套用、`?theme=off` 關掉；「複製場景網址」會帶上。
- 側欄「節日與小互動」→「節日換裝」可手動切換；手動選且現在是白天時，會跳到該節日的 `mood.hour`。

## 道具（props）
| type | 掛在 | 說明 |
|---|---|---|
| `garland` | `eaves` | 沿簷口線每 `every` 公尺一盞燈籠，`sag` 下垂量、`colors` 輪替、`scale` 大小 |
| `canopy` | `plaza` | 廣場燈籠架：中柱＋`arms` 條放射燈籠串，`radius`、`height` |
| `moon` | `sky` | 滿月，放在掛上時鏡頭方向偏右 `offset` 度、仰角 `elevation` |
| `fireworks` | `sky` | 夜裡在 `hours` 時段放煙火，`every` [最短, 最長] 秒、`palette` |

每個道具可加 `years: [起, 迄]`（年代限定，避免穿越），例：跨年煙火 `[2000, 2100]`，更早年代只掛燈串。
燈籠一種一次繪製（InstancedMesh＋光暈 Points），入夜（17:36 後）自動點亮。

## 錨點（anchors）
寫在 `public/data/wonders.json` 各地點的 `anchors`：
```json
"anchors": { "eaves": [[[x,y,z],[x,y,z],[1936,2026]]], "plaza": [x, 0, z], "sky": [x, z] }
```
- 沒寫 `eaves` 時，用該地點原有 `lanterns` 圖項的 from/to（連同 years，換年代只掛當代的屋簷）。
- 沒寫 `plaza`／`sky` 時用 `festival.at`。燈籠架放在廣場一側、不要擋住主體建物；煙火的 `sky` 放在主體後方，鏡頭才看得到。
- 座標 [x, z] 會用射線找地面（可能打到屋頂），廣場建議寫 [x, 0, z]。

## 新增一個節日
1. 新增 `public/data/themes/<id>.json`，在 `index.json` 加 id。
2. `npm test` 檢查格式與日期。
3. 用 `?place=tainan&t=20&theme=<id>` 看畫面。
