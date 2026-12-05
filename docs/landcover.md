# 臺灣百年土地覆蓋圖層（1904–2015）

## 資料
- Chen, Y.-Y. 等（中央研究院環境變遷研究中心），Taiwan land cover data，Zenodo https://doi.org/10.5281/zenodo.1256484 ，**CC BY 4.0**（可商用，註明出處）。
- 論文：Reconstructing Taiwan’s land cover changes between 1904 and 2015 from historical maps and satellite images，Scientific Reports 2019，https://doi.org/10.1038/s41598-019-40063-1 （CC BY 4.0）。
- 九個年份：1904、1924、1956、1982、1994、2000、2005、2010、2015。1982 年以前由歷史地圖（臺灣堡圖等）判讀，1994 年起由 SPOT 衛星影像分類，方法不同，比較時看大趨勢。
- 500 m 格網（TWD97 投影）、本島資料。六類：森林、草地、農地、建成區、河湖水域、裸地（原檔 LU_TYPE 代碼 1、2、4、8、13、26）。

## 轉檔
- `node scripts/fetch-landcover.mjs`：下載九個 NetCDF（每個約 8 MB）→ 以二次多項式擬合原格網，重新取樣成經緯度等距格（0.005°×0.0045°，約 500 m）→ `public/data/landcover/lc-<年>.png`（調色盤 PNG，透明＝海）＋ `landcover.json`（範圍、類別、各年面積 km²）。
- 也可以先存下 NetCDF 再 `node scripts/fetch-landcover.mjs 1904_500m_6PFT.nc …`（檔名要含年份）。
- 雲端開發環境連不到 Zenodo；`.github/workflows/bake-landcover.yml` 在轉檔程式改動時於 GitHub Actions 執行並提交資料。
- NetCDF 讀取器 `scripts/lib/netcdf3.mjs` 只支援 classic 格式（原檔是 CDF-1）。

## 網站
- 島嶼全景（`?place=tw`）→ 圖層 →「資料上色」選單的「臺灣百年土地覆蓋」九個年份（`src/world/landcover.js`，和文化資產光點同一套 `kind: 'lens'`，與古地圖共用貼圖槽）。
- 選了任一年份會出現年份滑桿、▶ 播放（每 1.8 秒換一年）、各類比例條、建成區面積與倍數。
- 網址 `hist=lens-lc-1956` 直接打開那一年。
- 出處自動進畫面下方出處列與截圖浮水印，資料年鑑（about.html）有一筆 `rcec-landcover`。
