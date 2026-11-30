# 分頁圖示（favicon）

全站各頁（index、map、chronicle、compare、studio、buildings、taichung-1935、yuanshan、tainan、public/taipei）共用一組分頁圖示。

![三款比較](site-icons/three-designs.png)

| 款式 | 檔案 | 說明 |
| --- | --- | --- |
| A 小站娃娃（目前採用） | `tools/icons/designs/station.svg` | 紅磚小車站＋鐘樓，左半邊泛黃天空是「昔」、右半邊藍天是「今」 |
| B 寶島寶寶 | `tools/icons/designs/island.svg` | 臺灣島輪廓加笑臉，頭頂一間小站房 |
| C 街屋印章 | `tools/icons/designs/seal.svg` | 延續頁首紅色「街」字章，章裡是會笑的亭仔腳街屋 |

## 換款或修改

```
node tools/icons/build-icons.cjs            # 預設 station
node tools/icons/build-icons.cjs island     # 換 B
node tools/icons/build-icons.cjs seal       # 換 C
```

會重新產生 `public/` 下的 `favicon.svg`、`favicon.ico`（16/32/48）、`apple-touch-icon.png`（180，滿版不透明）、`icon-192.png`、`icon-512.png`、`site.webmanifest`，並更新每頁 `<!-- site-icons -->` 區塊。需要 Playwright（Chromium 算圖）。新頁面加進 `build-icons.cjs` 的 `PAGES`，`tests/site-icons.test.mjs` 會檢查。
