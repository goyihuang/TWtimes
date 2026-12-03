# 逐格算圖與年代轉場短片（2026-11-30，借鏡 CineMap）

## CineMap 評估

| 項目 | 結論 |
| --- | --- |
| 是什麼 | janelia-cellmap/CineMap：把 Neuroglancer（電子顯微鏡腦切片資料）的畫面存成關鍵影格，再交給 Blender（Cycles、NVIDIA GPU）一格一格算成影片；另有 Claude「導演」用自然語言產生關鍵影格 |
| 授權 | repo 沒有 LICENSE 檔、pyproject 也沒寫授權 → 預設保留所有權利。**只借構想，沒有複製任何程式碼** |
| 不採用 | Blender／GPU 伺服器算圖（本站是純靜態網站）；Claude 導演（要 API 金鑰與伺服器）；腦科學資料格式 |
| 借的構想 | ①「即時畫面只是取景，影片另外一格一格算」→ 瀏覽器內逐格算圖 ②關鍵影格不只記鏡位，也記圖層狀態並內插 → 短片中年代連續轉場 ③縮放用等比（指數）內插 → 推近／拉遠更自然 |

## 做了什麼

- `src/shared/frame-render.js`
  - `virtualClock(fps)`：暫時接管 `requestAnimationFrame`、`performance.now`、`Date.now`，每格只走 1/fps 秒。場景裡的行人、建物長出、天氣、煙火都照虛擬時間走，所以電腦再慢，影片速度也正確、不掉格。停止時把還沒執行的回呼交還真正的 rAF。
  - `openEncoder(canvas, { fps })`：用 [mediabunny](https://github.com/Vanilagy/mediabunny)（MPL-2.0，未修改、以 npm 套件使用，只在按下錄影時才載入）把畫布編成 MP4；優先 H.264，不行改 VP9／AV1。
  - `eraPosAt(t, from, to)`：短片進度 → 時間軸小數年代（頭尾各停 22%，中間平滑過渡，可跨多個年代或倒退）。
- 短片（`clip.js`、場景面板「短片」）：新增「年代轉場」（一鏡到底從目前年代長成選定年代，經由 `timeline.preview()`，可拖曳的場景用 `scrub` 連續長出）與「畫質」（逐格算圖 30／60 fps 或即時錄影）。瀏覽器沒有 WebCodecs 時不顯示畫質選單，照舊即時錄影。
- 片場 studio.html「輸出」：錄影方式可選逐格算圖 24／30／60 fps。
- 運鏡「推近」「升空拉遠」的距離改等比內插（頭尾位置不變）。

## 限制

- 逐格算圖要等：每格要算完才編碼，大約是影片長度的 1–4 倍時間（看電腦），期間面板顯示「逐格算圖 n / N 格」。
- 無頭測試（SwiftShader）很慢，只驗證流程與輸出檔；實際速度與畫質要在使用者瀏覽器確認。
- 片場全片可帶音軌（`openEncoder({ audio })`，見 studio.md「聲音」）；3D 場景面板的短片仍沒有聲音。
