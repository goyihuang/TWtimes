# 全臺寺廟圖層與神明生日

## 資料
- 來源：內政部「全國宗教資訊系統」開放資料（政府資料開放授權條款第 1 版）
  - 寺廟 https://religion.moi.gov.tw/Report/temple.xml（data.gov.tw/dataset/8203）
  - 慶（祭）典 https://religion.moi.gov.tw/Report/Festival.xml（data.gov.tw/dataset/8209）
- 整理：`scripts/fetch-temples.mjs` → `public/data/temples/tw-temples.json`
  - 只收名稱、主祀神祇、教別、行政區、座標，以及各宮廟登記的慶典名稱與日期。
  - 電話、負責人等個人資料與地址**不收**（測試會檢查）。
  - 慶典用「宮廟名稱＋縣市」對到寺廟。
- **連線限制**：內政部網站擋國外連線，雲端容器與 GitHub Actions 都連不到。
  - 在臺灣的電腦跑 `npm run fetch-temples`，或先用瀏覽器存下兩個 XML 再
    `node scripts/fetch-temples.mjs temple.xml Festival.xml`，然後提交 `public/data/temples/`。
  - `.github/workflows/bake-temples.yml` 每週試一次（`--soft`），連不到就沿用現有資料，不算失敗。
- 資料檔還沒建置時，圖層面板自動不顯示這一節。

## 網站
- 全臺地圖圖層面板「寺廟與神明生日」（`src/world/temple-ui.js`，點的繪製沿用 `heritage-layer.js`）
  - 主祀神祇八組上色與篩選、文字篩選、資料卡（登記的慶典、附近 1 公里的廟）
  - 「今天過生日」：只亮今天（農曆）有慶典、或主祀神祇今天聖誕的廟
  - 「神明生日日曆」：農曆每月 30 格，顏色深淺＝有慶典的宮廟數；點一天只亮那天的廟
  - 網址：`tp=1`、`tg=分組`、`tq=文字`、`td=月-日` 或 `td=today`
- 「今天」面板：今天或 30 天內的神明聖誕，連到全臺地圖那天過生日的廟
- 節日換裝：新增 `tudi`（土地公生，農曆二月初一～初二）、`mazu`（媽祖生，農曆三月十九～廿三）
- 通行聖誕表 `BIRTHDAYS`（`src/shared/temples.js`）是臺灣民間通行說法；各地日期不同時以宮廟登記為準。
