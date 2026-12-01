# 今昔街影 TWtimes｜Codex 開發交接

更新：2026-11-27（臺灣時間）  
用途：將本文件交給 Codex，接續既有專案實作、測試及發布，不重新製作已完成場景。

## 1. 專案定位與優先級

《今昔街影》是臺灣歷史地景互動圖鑑（FORMOSA STREET ATLAS），以史料、地理資料與即時 3D 重建，讓使用者在同一鏡位比較不同年代，並自由探索與攝影。保留原品牌名稱。

**當前最高優先：完成臺南火車站，達到可發布的精緻作品品質。** 全臺 MAP、搜尋、標籤與歷史圖層為下一階段，不應阻礙臺南完成。不要只交付方案或概念圖；實際修改程式、運行、測試、修復並交付可體驗版本。

- Repository：https://github.com/goyihuang/TWtimes
- 正式網站：https://goyihuang.github.io/TWtimes/
- 臺南開發分支：`feat/tainan-station`
- 草稿 PR #5：https://github.com/goyihuang/TWtimes/pull/5
- 本交接最後已知提交：`ef5b48a1bdee416af45e5c593427f5ef8ecd15f2`（須重新查詢是否已有更新）。
- 最後已知狀態：臺南尚未合併 main，未正式發布，未實機驗證。不可將原型當成完成品。

## 2. 開工前必做

1. 在使用者既有 TWtimes 工作區執行 `git status`，確認未提交修改，不覆蓋、不 reset、不強制推送。
2. `git fetch origin`，檢查 main、`origin/feat/tainan-station` 與 PR #5 的最新狀態；如有他人新增工作，先整合再續作。
3. 閱讀 README、package.json、lockfile、vite.config.js、index.html、部署 workflow，以及 `src/tainan/`、`src/yuanshan/` 和既有地標建模腳本。
4. 使用獨立分支延續臺南開發。若本機尚無該分支，且工作區乾淨，可用 `git switch --track origin/feat/tainan-station`。若已存在則直接切換，避免建立重複分支。
5. 確認 Node、npm、Blender/bpy 可用性及公司資安限制；不得擅自繞過限制或安裝未授權工具。若環境無法執行，清楚記錄阻塞與可行替代方案。

## 3. 既有技術架構（最後已知，需核對）

- Three.js（package.json 曾為 `^0.187.0`）、Vite（曾為 `^8.3.8`）、JavaScript ES modules。
- GitHub Pages 子路徑部署，Vite `base: './'`；main push 觸發 `.github/workflows/deploy.yml`，Node 22、npm ci、npm run build。
- `index.html` 原首頁；`taichung-1935.html` 原有臺中專頁；`yuanshan.html` 圓山劍潭四時代專頁；`tainan.html` 新增臺南專頁。
- `src/data.js` 讀取 OSM，`src/eras.js` 年代規則，`src/builders/` 建物、道路、模型等，`src/edits.js` 編輯圖層，`src/env.js` 環境，`src/render.js` 渲染，`src/controls.js` 操作。
- `src/yuanshan/` 為獨立多年代模組，可參考其地形、建築、天氣、光影、後製、鏡位與 UI，但不可破壞現有場景。
- `public/data/*.osm.json` 原始地理資料；`public/models/` GLB；`tools/blender/` 建模腳本；`scripts/fetch-osm.mjs` 下載並壓縮 OSM 資料。
- 臺南採獨立頁面與模組，已在 Vite input 加入 `tainan.html`，首頁增加入口及 `?place=tainan` 轉址。保留其他地點的 URL 與分享參數。

## 4. 臺南目前已提交的成果

| 檔案 | 最後已知內容 |
|---|---|
| `tainan.html` | 全畫面畫布、五年代選單、時刻、天氣、四鏡位、拍照、分享、純畫面模式；深綠與暖金介面 |
| `src/tainan/main.js` | Three.js 場景、OrbitControls、五組程序化年代、站房、廣場、鐵路、光影、雨線、URL 參數及截圖 |
| `src/tainan/osm.js` | 可選擇載入 `public/data/tainan-station.osm.json`；解析現代道路與建物，失敗回退示意場景 |
| `src/tainan/art.js` | 程序化鋪面、榕樹、街燈、騎樓、車廂、車輛與行人示意，夜間發光 |
| `index.html` | 臺南入口與 query redirect |
| `vite.config.js` | 新增臺南 build entry |
| `README.md` | 臺南原型及已知限制說明 |

### 已知提交索引

- `156f83329db15027a699f2a16a5d0763572e235b`：臺南頁面。
- `b61f407fb54e80a0418d87ea0f78aa6b763bdfd8`：五年代程序化原型。
- `f696d023802f9f9a687bff1ae49d1b72158d511f`：Vite entry。
- `b52e38b5ef2b819c7d20cd4b413fd0acd1befd92`：首頁整合。
- `efba77462e7c7cae67214da6dd80dc25c519c69f`：README。
- `ba61951027f63abf3edf267acf3e496eebae5b0d`：歷史站房圓拱門窗、壁柱、線腳及時鐘修正。
- `c3cb37fb9662389f6dc3eef3b6ad8c37ce2133dd`：OSM loader。
- `ca2e5ce435832ebac5593e6a2f51fb2ca5e5aa7d`：現代年代整合 loader。
- `ae122e3f5178764163e20271f2676c1cba956566`：街景美術模組。
- `0064dca48111f509a92610b0154a884954336b2a`：街景與光影整合，1936 預設開場。
- `ef5b48a1bdee416af45e5c593427f5ef8ecd15f2`：介面強化與純畫面模式。

上述為對話中 GitHub 回傳的提交紀錄，不等於已通過測試。

## 5. 臺南驛前・百年府城門戶：製作規格

場景以車站及站前街區為核心，約 600 公尺為初始考察範圍；實際高精度區域與外圍簡化區域依效能及史料調整。重點：前後站、站前廣場、北門路、成功路、中山路、民族路、大學路及鐵道設施。不可用現代地圖直接代替歷史街廓。

| 年代 | 美術與考證方向 |
|---|---|
| 1920 前後 | 第一代木造臺南驛、早期站前空間、蒸汽鐵道與符合年代的街景；參考早期照片與地圖 |
| 1936–1938 | 第二代臺南驛、鐵道飯店、對稱立面、中央圓拱門窗與壁柱；預設主視覺 |
| 1970 前後 | 戰後站房招牌、商業街區、復古公車與機車；依選定年份考證 |
| 2019 前後 | 地下化前的現代站房、地面鐵道、站前交通；依實際施工狀態重建 |
| 2026／未來 | 區分實際現況、新站與未完成公共空間規劃；未查證前不得將未來設施當成現況 |

1936 站房立面曾依三座圓拱入口、二樓七扇圓拱長窗、中央壁柱與時鐘等特徵修正，仍須以正面、側面、屋頂及圖面核對。先確認真正的建築比例、朝向、入口與候車棟，而非盲目沿用目前方盒尺寸。2026 地下站啟用日期在舊程式中寫為 2026-10-17；此日期未在本輪重新驗證，必須查官方公告再保留或修正。

### 史料入口（需重新確認連結、內容及授權）

- 中研院臺灣百年歷史地圖：https://gissrv4.sinica.edu.tw/gis/twhgis/
- 中研院圖磚服務：https://gis.sinica.edu.tw/tileserver/
- 國家文化資產網：https://nchdb.boch.gov.tw/
- 國家文化記憶庫：https://tcmb.culture.tw/
- 國家圖書館臺灣記憶：https://tm.ncl.edu.tw/
- 交通部鐵道局：https://www.rb.gov.tw/
- OpenStreetMap：https://www.openstreetmap.org/
- 參考地圖圖層候選：`JM20K_1904`、`Baotu_1904`、`JM50K_1920`、`AMCityPlan_1945`。需查實際 GetCapabilities、覆蓋範圍、年代與圖磚授權，不假定全部可用。

每個重建項目建立 evidence 表：年代、地點、來源連結、照片方向、可信度、推估部分、授權。對照影像只使用可合法發布的素材；不把生成圖片當原始史料。中研院歷史圖磚可能有 CC BY-NC 限制，公開或商業整合前查明各圖層條款與授權。

## 6. 立即執行的開發工作（P0–P6）

### P0：資料與座標

- 查證車站中心座標、站房長軸、正面朝向及 OSM building footprint；舊 loader 使用 `120.2128,22.9971` 和 `[-north,-east]`，只是待核對的初始基準。
- 以站區實際範圍決定 bbox；可參考 `npm run fetch-osm -- 120.2068,22.9911,120.2188,23.0031 public/data/tainan-station.osm.json`（示例範圍，先驗證）。
- 檢查原始資料格式、道路、鐵道、建築、地物及來源 attribution。資料不存在時保留明確示意狀態，不顯示已載入。
- 現代 OSM 與歷史資料獨立，處理座標投影與地面高度一致性；歷史街廓依古圖、航照與照片建立各年代資料。

### P1：地標模型

- Blender/bpy 製作第一代、第二代站房；必要時分離戰後招牌、現代修復外觀等可重用部件。
- 模型以公尺為單位，統一原點、軸向、材質和命名；遵循既有 native GLB 放置規則（原點在 footprint 外接矩形中心、長邊沿 x、Blender 正面 +y），實際依 loader 驗證。
- 建立可重現的建模腳本與 GLB，放 `tools/blender/`、`public/models/`；保留模型 fallback 但清楚標示降級。
- 避免平貼假窗；使用適度凹凸、柱廊、屋頂、真實材質、窗框、玻璃、遮雨棚及磨損細節。尺寸須有來源或明確標示推估。

### P2：街區與美術

- 先完成 1936 主鏡位，再延伸其他年代；避免一口氣生成大量低品質建物。
- 修正站前廣場、道路交叉口、月台與鐵軌關係；現在的程序化街屋、列車、人車皆是概略模型，不能當考證結果。
- 現代 OSM 載入時隱藏重疊的示意道路、街屋；同一地點不得有兩層重疊建築。
- 製作具有時代差異的屋頂、騎樓、店面、植栽、交通工具與道路材質。招牌不要亂造歷史店名。
- 高級寫實 PBR 材質、暖色午後、清晨薄霧、雨天濕地反射及夜間照明。不要以過量 bloom、霓虹、低模玩具感掩飾模型缺陷。
- 依效能加入 InstancedMesh、合併幾何、LOD、適當 shadow 範圍、材質共用；限制每年代 draw calls，必要時按需載入年代並釋放資源。

### P3：互動與攝影

- 五年代切換保留同一相機位置及方向，支援真正今昔比較；避免切換後自動跳鏡位，除非使用者選擇。
- 至少六鏡位：站前正面、站前廣場、北門路斜側、成功路方向、月台鐵道、空拍。依實際地理配置修正。
- 補上漫步（WASD／方向鍵，手機操作）、時代切換過渡、純畫面、全螢幕、攝影焦距、今昔並排截圖及分享參數；優先沿用原站已有效實作。
- 增加史料說明面板、重建可信度、錯誤與載入提示。分享應還原實際狀態（相機位置若可行也包含），不只預設鏡位。

### P4：已知程式風險（先檢查再修正）

- OSM loader 目前只準備載入資料，最後已知尚無真實資料檔；現代示意群組與 OSM 群組可能重疊。
- 五組年代一次建立，街景由大量獨立 Mesh 構成，可能有記憶體與 draw-call 問題。
- 圓拱、時鐘、文字招牌、車輪軸向、站房朝向、屋頂形狀、座標符號皆需實際畫面驗證。
- 夜間燈泡目前主要為 emissive 外觀，非真正照明光池；雨天目前僅雨線與霧，尚缺濕地材質與環境效果。
- 純畫面模式、手機控制、分享、截圖、WebGL 初始化失敗與無資料 fallback 尚未實機驗證。
- 舊 `index.html` 轉址可能受其他 hash 導航規則影響；檢查 `?place=tainan` 和分享 URL。
- 未建立或未執行 PR 專用建置檢查；先核對現行 CI，新增不具發布權限的 PR build/test workflow（如有需要），不可把草稿 PR 直接部署覆蓋正式站。

### P5：驗收（必須實測）

```bash
npm ci
npm run build
npm run dev
# 另開終端，必要時 npm run preview 驗證 dist
```

使用本機瀏覽器或已授權的瀏覽器自動化工具：逐一測試臺南五年代、天氣、日夜、鏡位、漫步、純畫面、分享重開、截圖下載、手機窄螢幕、OSM 失敗降級。檢查 console、network、GLB/圖資 404、相機穿模、互相重疊、效能與記憶體。輸出真實畫面截圖（1936 正面、1920、1970、現代、夜雨、手機）與測試紀錄。性能數據以實測裝置為準，不虛構 FPS。

回歸測試原首頁、臺中、彰化、臺北、高雄及圓山劍潭入口與分享 URL；依現有實際路由補齊所有場景。測試 GitHub Pages 子路徑及 Vite dist。

### P6：發布門檻

- 必須有可辨識且考證合理的主要站房、真實地理尺度、明顯年代差異、電影感光影、可操作介面。
- Build 通過、互動驗收完成、未發現阻斷性錯誤；來源及授權清楚，歷史推估與現況分離。
- 更新 README、資料來源、開發紀錄與已知限制；分階段 commit，更新 PR #5，確認 CI 狀態。
- 未達門檻不合併。達標後依使用者授權及專案流程合併 main，驗證 GitHub Actions 與正式網址 `https://goyihuang.github.io/TWtimes/tainan.html`。不要宣稱尚未實測的網址可用。

## 7. 臺南完成後：全臺 MAP V2

建立統一 `scene-registry.json`（或等效模組），每個地景新增一筆資料即可同步出現在地圖、圖鑑、時間軸。保留現有品牌、深綠／象牙白／暖金的歷史攝影編輯風格。

資料欄位：`id, name, nameEn, aliases, city, district, lat, lng, tags, eras, thumbnail, summary, sources, license, entry, status, confidence`。未知座標以 null 表示，不猜測；未完成場景標示開發中，不連到不存在的正式頁面。

- MAP：全臺22縣市及離島，拖曳縮放、地景標記群聚、點擊預覽與進入3D；可考慮 MapLibre GL JS（新增依賴前確認版本及授權）。
- ATLAS：縮圖圖鑑、縣市、分類、多標籤、建築狀態、完成狀態篩選。
- TIME：清領、日治、戰後、現代及未來規劃；選定年代顯示具備對應場景的地景。不要把所有年代區間視為每年皆有模型。
- 搜尋：臺／台正規化、歷史名稱、別名、關鍵字、模糊搜尋；如使用 Fuse.js，先確認依賴。多標籤篩選語意清楚，可清除。
- 主題：臺灣鐵道百年、消失的神社、百貨與商業、城門城牆、港口、公共建築。
- 三模式共用篩選狀態；返回地圖保留位置，手機底部資訊面板。首頁只載入輕量索引，不預載所有 Three.js 模型。
- 中研院 WMTS 歷史圖層：先查 GetCapabilities、CORS、CRS/TileMatrixSet、圖資覆蓋範圍、服務限制及授權；支援透明度疊圖、古今滑桿、年代選單。非商業授權不可直接用於商業產品。
- 參考介面：https://tools.oyasumi-gamedev.com/rokehan/ （先實際查看，先前未成功讀取，不假定其功能）。
- 後續地景：基隆、新竹、嘉義、花蓮、臺東車站、彰化扇形車庫、鹿港、臺南州廳、哈瑪星、離島聚落等；只是候選，非已完成。

## 8. Codex 工作與交接規則

每輪先讀實際 repository 狀態，再直接做最高優先未完成事項。不重做已完成資產；遇到無法取得的史料，標明推估與缺口，先完成可驗證部分。不要為了華麗犧牲地理與歷史正確性。禁止假造測試、截圖、史料、發布成功或模型成果。

每次工作結束更新 `docs/` 內的進度文件（若已有既定交接文件則沿用），記錄：本次修改、檔案、commit、資料來源、實測結果、畫面截圖、剩餘工作、已知問題、下一步。不要只回報計畫；交付可檢查的程式與成果。

### 貼給 Codex 的啟動指令

> 請讀取本份 TWtimes_Codex_HANDOFF.md，先檢查本機及 GitHub 最新狀態，接續 feat/tainan-station 與 PR #5。以臺南車站正式可發布品質為優先，依 P0–P6 實際執行，先完成真實 OSM、歷史考證及高精度站房，再改善街區、互動及光影。必須運行、測試、修復並提供真實畫面證據；保留所有既有場景。達發布門檻後依授權完成部署並驗證。臺南完成後再依第7節進行全臺 MAP V2。不要只提供方案，不要重做已完成項目。

## 9. 本文件限制

本文件依截至 2026-11-27 的對話與當時 GitHub 工具回傳整理，未在產出本文件時重新抓取 repository 或查驗歷史資料、圖資授權、正式網站及 CI 最新狀態。當時實際 OSM 檔、精細 Blender GLB、完整瀏覽器測試與發布均未完成；若已有更新，以最新實際程式與測試為準。本文件不包含模型或圖資檔本身。

## 10. 2026-11-27 臺南實作檢查點
本機實際 Git 工作樹位於 Downloads/新增資料夾/TWtimes。已 fetch 並核對 PR #5 為 draft，起點 ef5b48a；main 為 49682e0。使用既有 scripts/fetch-osm.mjs 匯入 bbox 120.2092,22.9938,120.2164,23.0004，共 1117 筆，僅作現代底圖。OSM attribution 與日期在 JSON。
Blender 5.3 實際輸出兩組門廊部件，腳本 tools/blender/tainan_station.py；樓高、柱距、門廊尺寸為視覺推估。GLB 經 GLTFLoader 附加到原程序站體。調整正面樹列避免遮蔽入口。站房仍需原圖定尺與完整建模。
Node 24、暫存官方 npm CLI 11.6.2 執行 ci、Vite build 成功。本機 Chrome 開啟 dist/tainan.html，1936 畫面及 OSM 載入狀態已核對，截圖 docs/tainan-1936-preview.jpg。此為開發圖。年代交互回歸、手機、地圖對位、歷史街廓、陰雨與夜景、P5 全套測試尚待完成。PR 保持草稿，未部署。MAP V2 待臺南驗收後進行。
史料：鐵道局 1936 二代站房材料說明 https://www.rb.gov.tw/zh-TW/main/main_188/news/main_347/20260910_210407/ ；2026 年10月17日第一階段通車與後續地面復舊工程 https://www.rb.gov.tw/zh-TW/main/main_188/news/main_347/20261019_105610/ 。以上為文字依據，未轉載館藏照片。

## 11. 全台車站收藏補充
G:\Ai Data\今昔\全台車站 共有 17 張 PNG、22 支 MP4。「10台南.png」為正面構圖參考：中央時鐘、七扇高拱窗、三開間凸出門廊、左右低矮廊棚；左側棕櫚與右側大冠幅樹木框住入口。下一次 1936 鏡位應比對門廊投影深度、屋簷與窗頂的間距及廣場留白。圖像來源與描繪年份待查；側立面、月臺及屋頂深度仍需其他史料。影片檔名未標站名，尚未逐支辨識。

## 12. 臺南驛館藏與1936站房修正
新收藏 G:\Ai Data\今昔\台南\台南驛 共179檔。已逐圖核對1936正面、斜側與月臺側，以及初代玄關改建前後等七張。1936正面及斜側可見低山形入口雨庇與畫面右端高起塔部，屋頂未見原模型的大型站名牌。本輪調整1936模型，雨庇出挑、塔部尺寸與紋章為視覺推估。月臺側可見柱列、地下道欄杆及對向棚架，後續應校正軌道與站房長軸。檔名1927重建與1936完工資訊有衝突，保留查證。收藏未確認授權，對照縮圖只留本機。

## 13. 2026-11-28 臺南站場
現代底圖依 OSM relation 6477070 外框與 way 436251041 校正中心和方位。歷史站後兩月臺沿站房長軸配置，間距與棚架尺寸為推估。站前與月臺共有六鏡位；重複方塊以 InstancedMesh 合批。Vite build 及桌面 Chrome 月臺鏡位實測通過；本機截圖「臺南第一月臺實測.jpg」。尚待手機效能量測、歷史月臺定尺與照明細修，未部署。

## 14. 臺南整合原站
臺南由首頁城市列進入 ?place=tainan，共用主畫布框架、街景索引、定位圖、年代列及本機相簿。舊 tainan.html 保留查詢參數導回首頁。src/tainan/platform.js 接合原站控制項與既有臺南引擎。已實測首頁選臺南、五年代與六鏡位載入、1970 拍攝入相簿、切回臺北。臺南尚無街屋工坊與步行模式。

## 15. 2026-11-28 臺南高品質重建（Claude Code，分支 `claude/project-thread-w08vgx`）
**起點核對**：PR #5 已於先前合併 main，main 為 `6c03c52`（臺南已整合首頁 `?place=tainan`）；本輪從 main 開新分支，未改動其他場景。

**本次修改**
- 站房改為 Blender 完整模型（取代先前方塊站體與兩組門廊部件，已刪除 `tainan-timber-porch.glb`、`tainan-hotel-gallery.glb`、`tools/blender/tainan_station.py`）：
  - `tools/blender/tainan_station_1936.py` → `public/models/tainan-1936.glb`：OSM 外框定位、布林開窗（內縮玻璃＋窗框＋窗台）、七扇高拱窗、八道壁柱與格紋柱頭、圓環紋章、三拱門廊與兩側圓窗、雨庇托架與低山形楣、翼棟、塔屋、煙囪、兩端廊棚、月臺側長簷。材質名稱固定（`tn_tile`、`tn_trim`、`tn_glass`…），網頁依年代換成戰後白漆、夜間窗光、雨天濕面。
  - `tools/blender/tainan_station_1900.py` → `tainan-1900.glb`（木造站房：寄棟瓦頂、中央高棟、玄關破風山牆、正面迴廊）與 `tainan-canopy.glb`（鋼軌雨棚 6 m 單元）。
  - 模型直接用站區本地座標（Blender X=x、Y=-z、Z=y），網頁端不旋轉、不位移。
- 引擎重寫（`src/tainan/`）：`main.js`（Sky 天空＋依太陽赤緯與時角算的太陽位置、PMREM 環境光、陰影、後製調色共用 `src/yuanshan/post.js`、雨線、晨霧、夜間路燈光池與站前暖光、年代淡入淡出且鏡頭不動、漫步、今昔並排、分享）、`scenery.js`（OSM 道路／路緣／標線、圓環、街廓立面貼圖與夜間窗光、樹與大王椰子、銅像、路燈、月臺、軌道、架空線、列車、車流、行人、2026 施工廊帶與鷹架）、`eras.js`（五年代資料、六鏡位、每年代依據與可信度）、`osm.js`（座標轉換與解析）、`kit.js`（程序貼圖與幾何）。`art.js` 已移除。
- `platform.js`：焦距滑桿、漫步、今昔並排、重建依據表、分享網址含年代／天氣／時刻／焦距／相機位置。
- 文件：`docs/tainan-evidence.md`（逐項依據與可信度）、`docs/tainan/*.jpg`（實測截圖）、README 臺南段落。

**實測（雲端容器 Chromium＋SwiftShader 軟體 WebGL；非實體 GPU，不提供 FPS）**
- `npm ci`、`npm run build` 通過；`vite preview` 的 dist 測試：五年代、六鏡位、晴／雨／霧／夜、漫步（鍵盤移動、碰撞）、分享網址重開還原（年代、漫步、相機）、今昔並排與拍攝存入「我的攝影」、舊 `tainan.html?era=0&shot=4` 轉址、390×844 手機版面皆實際操作過，無 console error、無 404。
- 回歸：首頁、臺中、彰化、臺北、高雄、`taichung-1935.html`、`yuanshan.html` 皆可載入且無錯誤。
- 截圖：`docs/tainan/1936-front.jpg`、`1920-front.jpg`、`1970-front.jpg`、`2019-front.jpg`、`2026-front.jpg`、`1936-night-rain.jpg`、`1936-platform.jpg`、`1936-beimen.jpg`、`2019-aerial.jpg`、`mobile-1936.jpg`。

**已知限制／下一步**
1. 歷史街廓仍是示意（現代外框位置＋年代外觀），需中研院 1930 年代市街圖、1945 航照重建。
2. 站房尺寸以照片比例推估；取得古蹟調查報告實測圖後校正 `tainan_station_1936.py` 頂部常數。
3. 行人、車輛、列車為低多邊形示意；可再以 Blender 製作年代車種。
4. 實機 GPU（桌機與手機）效能尚未量測。
5. 臺南達標並經使用者同意後才合併 main 部署；之後依第 7 節做全臺 MAP V2。

## 16. 2026-11-28 全臺 MAP V2（Claude Code，分支 `claude/project-thread-mjz9a1`）
**起點**：main `1bd5383`（臺南 PR #6 已合併並上線）。本輪只新增地圖首頁，未改動任何既有場景程式。

**本次修改**
- 新頁 `map.html`＋`src/atlas/`（main／map／search／layers／atlas.css），Vite input 已加入。根目錄 `./` 不帶查詢與 hash 時轉到 `map.html`；`?place=…`、`#era=…` 等既有分享網址照舊。街景首頁頁首加「全臺地圖」連結。
- 地景資料庫 `public/data/scene-registry.json`：10 處已上線（臺中驛、臺中 1935、綠川、第一市場、彰化驛、彰化機關庫、臺北五代、圓山劍潭、臺南驛前、高雄驛）＋ 8 處候選（新竹、基隆、嘉義、臺南州廳、打狗驛、花蓮、臺東舊站、鹿港龍山寺）。欄位依第 7 節，另加 `types/themes/buildingStatus/coordSource/extra`。座標：上線者取自 repo 內 OSM 資料，候選者取自 Wikipedia；新竹、嘉義、鹿港查不到可靠座標，填 null（只在圖鑑，不上地圖）。
- 縮圖 `public/thumbs/*.jpg`：全部是本專案場景實際畫面（5 張本輪 Playwright 擷取舊年代，其餘取自既有 scene-*.jpg、docs/tainan、圓山截圖）。
- 縣市界 `public/data/tw-counties.geo.json`（內政部開放資料，`scripts/build-counties.mjs` 可重製）。
- 新依賴：leaflet 1.9.4（BSD-2）、leaflet.markercluster 1.5.3（MIT）。搜尋自寫，未用 Fuse.js。
- 中研院歷史圖層 9 種、透明度、古今滑桿；授權查證：CC BY-NC，商業使用須另取授權（詳 `docs/atlas.md`）。
- `npm test`：`tests/atlas-search.test.mjs`（資料庫完整性＋搜尋／篩選行為）。

**實測（雲端容器 Chromium，vite preview 的 dist）**
- 地圖首頁：根目錄轉址、22 縣市輪廓、群聚標記、搜尋（台中車站→臺中驛、臺灣神社→圓山）、Enter 選第一筆、多標籤 AND/OR、預覽卡入口連結、歷史圖層選擇與古今滑桿裁切、網址重開還原、進入 3D 後返回保留選取與視角、圖鑑 18 張卡、時間軸年代篩選、手機 390×844 底部面板與預覽卡，皆通過，無 JS 錯誤、無本站 404。
- 回歸：`?place=station／river／market／changhua／roundhouse／taipei&generation=2／kaohsiung／tainan`、騎樓分享網址、`#era=1935` 轉 taichung-1935、`taichung-1935.html`、`?place=yuanshan`、`yuanshan.html`、`tainan.html?era=0&shot=4`、`taipei.html` 皆正常。
- 圖磚：容器連不到圖磚伺服器，改在使用者電腦的 Claude 內建瀏覽器實測。底圖兩種和 9 個中研院圖層都載得到，疊在臺南、臺中、臺北站區時位置吻合；依實測結果為每個圖層設定 `maxNativeZoom`（詳見 `docs/atlas.md`）。完整 map.html 在實機上的畫面要等上線後確認。
- 截圖：`docs/atlas/*.jpg`。

**下一步**
1. 上線後在實機打開 map.html 做最後確認（圖層本身已實測）。
2. 補新竹、嘉義、鹿港座標（OSM 或官方資料）。
3. 新竹車站可作為下一個場景（使用者已有 `G:\Ai Data\今昔\新竹` 素材）；完成後在 registry 把 `status` 改 `live` 並填 `entry`、`thumbnail`。
4. 主題「城門城牆」、清領時期全臺圖層目前空缺。

## 17. 2026-11-28 統一場景介面與美術規範（Claude Code，分支 `claude/project-thread-eez0fh`）
**起點**：main `6c2b7cd`（MAP V2 已合併上線）。使用者要求「先統一，再擴張」：臺中兩版本只留正確的一版、以臺南介面為標準統一 3D 互動、建立美術規範、新景點先做平面圖文整理。本輪只在雲端用 repo 工作，未讀取 `G:\Ai Data\今昔`。

**本次修改**
- 共用模組 `src/shared/`：`tokens.css`（色票與字體）、`scene-panel.js/.css`（年代列、鏡位、焦距、天氣、時刻、漫步、今昔並排、複製網址、純畫面、場景開關、重建依據表；引擎不支援的功能自動隱藏）、`platform-frame.js`（獨立引擎接首頁框架、全站街景目錄）、`legacy-bridge.js`（`public/app.js` 場景轉成場景 API）。介面規格見 `docs/scene-contract.md`。
- 臺南 `src/tainan/platform.js` 改用共用面板，行為不變。
- `public/app.js`：新增 `window.streetAtlas`（鏡位組、焦距、今昔並排、分享網址含 era／shot／mm／cam／walk）、`atlas-change` 事件；舊參數 `view=arcade`、`generation` 照常。
- 圓山併入首頁框架：`src/yuanshan/main.js` 改成 `createYuanshan(canvas, ui)`，尺寸跟隨畫布、拍照改存「我的攝影」、新增今昔並排與含相機的分享網址、每個時代補上依據表（`eras.js`）；`yuanshan.html` 改為轉址頁；刪除 `yuanshan.css`，標註樣式移到 `tags.css`。registry 的圓山 entry 改為 `./?place=yuanshan`。
- 文件：`docs/art-direction.md`（美術與介面規範、驗收表）、`docs/scene-inventory.md`（盤點與臺中比對）、`docs/source-cards.md`（史料卡格式與進 3D 門檻）、`docs/scene-contract.md`、`docs/unify/*.jpg`。

**臺中兩版本**：以 `public/archive-station.jpg`（約 1931 年明信片，PDM）比對，`taichung-1935.html` 的站房（`station1917.glb`）塔與中央山牆不符，首頁版 `?place=station` 相符。未刪除，等使用者決定；建議先把 1935 版的天氣與時刻移植到首頁框架後再退場（詳見 `docs/scene-inventory.md` 第 1 節）。

**下一步**
1. 使用者確認臺中 1935 版處理方式。
2. `app.js` 場景補光影（色調映射、年代調色、時刻天氣），可沿用臺南做法；長期把 `app.js` 改 ES module，去掉 `three.min.js` 舊版。
3. 每個場景補到六鏡位；圓山加漫步。
4. 使用者電腦開機後，依 `docs/source-cards.md` 先整理臺中、新竹的史料卡。

### 17-1. 臺中 1935 版退場（使用者選「先移植功能再退場」）
- `public/app.js` 新增時刻（太陽方位、光色、夜間變暗）與天氣（晴、多雲、雨線、霧），經共用面板對臺中、彰化、臺北、高雄開放；使用者調整或網址帶 `t`、`w` 才啟用，預設畫面不變；分享網址含 `t`、`w`。
- `taichung-1935.html` 與首頁 `#era=…&v=…` 舊網址轉到 `?place=station`（綠川一帶轉 `river`），年代、時刻、天氣照帶。registry 移除 `taichung-1935`。
- 刪除 1935 版引擎：`src/main.js` 等根目錄模組、`src/builders/`、`station1917/2016.glb` 與腳本、`taichung-station.osm.json`、`thumbs/taichung-1935.jpg`。
- 未移植：街寬編輯、州廳／市役所／第二市場／臺中公園鏡位、夜間路燈光池。
- 實測：舊網址轉址（含 t、w）、時刻天氣切換、分享重開還原、彰化霧天，無錯誤。截圖 `docs/unify/taichung-night-rain.jpg`、`taichung-dusk.jpg`、`changhua-fog.jpg`。

## 18. 2026-11-28 首頁即 3D、景點切換選單、現代街景（Claude Code，分支 `claude/project-thread-x3ajhy`）
**起點**：main `e9964f9`（PR #9 已合併）。使用者要求：首頁打開就看到 3D 街景、全臺地圖仍是主功能、景點多所以要好擴充好切換的選單；研究 どこでもロケハン 與 街構 Streetform 兩個工具。安平場景由另一條工作處理，本輪未動。完整說明與研究見 `docs/streetscape.md`。

**本次修改**
- 首頁：根目錄 `./` 不再轉 `map.html`，改開 `?place=tainan`，加導覽卡 `src/shared/home-welcome.js`（精選景點取 `scene-registry.json` 的 `home.featured`）。地圖頁首加「3D 街景」。
- 景點切換：`src/shared/scene-switcher.js`＋`registry.js`＋`.css`。景點列取代舊城市列（舊元素留在 DOM 但隱藏，`app.js` 仍會操作它們）；景點目錄（Ctrl／⌘＋K、`/`）搜尋、篩選、小地圖、最近看過。
- 現代街景：`src/streetscape/`（osm／rules／build／main／platform），`?place=osm&id=` 或 `&lat=&lng=&name=`。`app.js` 的 `MODULE_PLACES` 加 `osm`；`platform-frame.js` 容許目錄外的 key。共用面板新增選配 `params`、`actions`（`docs/scene-contract.md`）。
- 地圖：候選地景預覽卡「看現代街景 3D」；z14 以上點地圖任一處可生成。
- 資料：registry 加 `home`。`scripts/bake-osm.mjs`、`npm run bake-osm`；部署流程在 build 前執行（`continue-on-error`），輸出 `public/data/osm/`（.gitignore）。
- 測試：`tests/switcher-streetscape.test.mjs`（區域、入口、place key、首頁一致性、投影、Overpass 轉換、烘焙往返、高度與路寬推估），`npm test` 兩支都跑。

**實測**
- 雲端容器 Chromium（SwiftShader）跑 vite preview：首頁導覽卡、景點列、景點目錄（篩選、搜尋、小地圖）、手機 390×844、臺中／臺北／高雄／圓山（只驗功能，圓山截圖在 SwiftShader 逾時，與本次無關）、地圖預覽卡與點地圖彈窗、現代街景（白天、黃昏、雨夜、白模、各鏡位），無 JS 錯誤。現代街景用臺南站區 OSM 資料模擬 Overpass 回應。
- 使用者電腦的 Claude 內建瀏覽器：Overpass 可從瀏覽器直接查（CORS 正常），基隆、花蓮、臺南州廳成功，打狗、臺東當下逾時；單次約 40 秒，所以正式站靠部署時預先下載。

**下一步**
1. 合併後確認 Actions 的 bake-osm 步驟有成功下載，正式站開啟候選景點的速度。
2. 美術：真實 PBR 貼圖組、天空可見度 AO、依 OSM 店名的直式招牌、單棟覆寫（`docs/streetscape.md` 第 4 節）。
3. 安平等新景點上線時，只要在 registry 加一筆（有 `entry` 走歷史場景，否則自動是現代街景）。
4. 首頁場景目前寫死臺南（`index.html` 與 `registry.home.scene` 由測試保證一致）；要輪播或改精選，改這兩處。

## 19. 2026-11-28 安平・大員（Claude Code，分支 `claude/project-thread-2a32rl`）
**需求**：使用者提到臺南四百年前荷蘭人在大員建熱蘭遮城與大員市鎮，今天是安平古堡與安平老街。本輪依 PR #8 的流程，先整理史料卡，再建 3D。首頁改版與參考網站研究由另一條處理。

**本次修改**
- 新場景 `?place=anping`：`src/anping/`（main、world、eras、plan、platform），共用面板與首頁框架。四年代 1644／1871／1935／2026，各六鏡位。
- 平面對位：成大博物館疊圖（`G:\Ai Data\今昔\台南\熱蘭遮\018c38e5….jpg`）比例尺 0.532 m/px，以 OSM「熱蘭遮城殘跡」（外堡南牆）校正，不旋轉、平移東 3 m 北 8 m。
- `public/data/anping.osm.json`：容器連不到 OSM，在使用者電腦的瀏覽器下載後壓成精簡格式（kind、name、本地公尺座標）。
- 接線：`index.html` 啟動分支、`public/app.js` 取景地點與 `MODULE_PLACES`、`platform-frame.js` CATALOG、`scene-registry.json` 新 entry 與新年代分類 `dutch`（荷西・明鄭 1624–1682）、類型「城堡古蹟」、主題「荷蘭時代」；地圖時間軸改為 6 欄；測試補安平。
- 文件：`docs/anping-evidence.md`、`docs/sources/anping-zeelandia/cards.json`（第一份史料卡）、`docs/anping/*.jpg`、README、scene-inventory。

**注意**
- 開闊天際線的 HDR 天空會讓白天光暈把整幅畫面泛白，安平只在夜間開 bloom。臺南沿用原設定（街道視角天空少，影響小）。
- 疊圖與館藏照片授權未確認，沒有進 repo，也沒有在網站轉載。湯姆生照片原件是公眾領域，但使用者資料夾裡的掃描來源未確認。

**下一步**
1. 熱蘭遮城考古報告或荷蘭國家檔案館原件：校正城堡高度與下層主堡位置（目前 C）。
2. 1871、1935 年代的街屋改用中研院歷史地圖的街廓（目前以今天老街外框示意）。
3. 加上明鄭（1662 安平鎮城）年代與「城堡的四百年」導覽動線。
4. OSM 安平建物不完整，可補老街實際店屋外框。

## 20. 2026-11-28 統一年代轉場與片場工具（Claude Code，分支 `claude/project-thread-jd7is2`）
**需求**：使用者看到圓山切換年代時「建物長出來」的效果，希望其他地點也能做到，但地理與建物細節要保持精準；並希望每個地點有統一的畫面表現與更多元的控制功能。

**本次修改**
- `src/shared/era-grow.js`：共用轉場。只做動畫、不改模型（轉場期間暫換材質複本，結束換回原材質，幾何與座標不動）。以注視點為圓心波紋外推，舊年代沉下、新年代從地面長高並亮金色樓層線，地面互補溶解，陰影同步。支援 npm three r187 與 `public/three.min.js` 舊版。
- 接上：臺南、安平（取代原本的淡黑轉場，淡出淡入仍可選）、現代街景（進場與「重擲推估高度」時長出）、`public/app.js` 的臺中三處、彰化兩處、臺北五代（同一世界內換站房也會長）、高雄。圓山保留原著色器，只共用轉場時間與「直接切換」設定。
- `src/shared/scene-tools.js`＋`scene-panel.js`：共用面板加「片場工具」：年代轉場（建物長出／淡出淡入／直接切換）與轉場時間、構圖框（快門依比例裁切）、縮時、緩緩環繞、白模檢視、匯出 GLB。依場景能力自動顯示。
- 文件：`docs/scene-contract.md`（新 API 欄位與兩個模組）、`docs/scene-inventory.md` 第 5 節、`docs/unify/grow-*.jpg` 截圖。

**注意**
- 轉場設定是全站共用，存在 localStorage `tw-transition-v1`；系統開「減少動態效果」時預設直接切換。
- 第一次轉場會編譯一批新的著色器，低階機器可能頓一下；之後重用。
- 白模不處理透明、alphaTest（樹葉）與 MeshBasic（燈光、招牌）材質。
- app.js 場景（臺中、彰化、臺北、高雄）暫不提供匯出 GLB：npm 版 GLTFExporter 讀舊版 three 物件會失敗（缺 `pivot`），要等 app.js 改成 ES module。臺南、安平實測可匯出（臺南約 5.7 MB）。
- 測試：`grow.hold = true`、`grow.seek(k)` 可逐格截圖；SwiftShader 下約 1 fps，要用 seek，不要等動畫。

**下一步**
1. 圓山改用共用模組（目前效果一致，但程式是兩份）。
2. 分享網址帶轉場、構圖框設定。
3. 樓高、路寬等片場參數目前只有現代街景；歷史場景可評估沿用 app.js 的「街屋工坊」。
## 21. 2026-11-28 全臺立體地景（Claude Code，分支 `claude/project-thread-1j6pe5`）
**需求**：使用者看到どこでもロケハン，希望「先把臺灣基本立體地景都搭建好」，之後各景點的年代與故事疊在上面。同意的方案：全臺預先切好的圖磚、依鏡頭位置串流；地形用 DEM；樓高缺的用推估補。統一轉場與控制功能由另一條處理。完整說明見 `docs/world.md`。

**本次修改**
- 新場景 `?place=tw`：`src/world/`（tiles 四分樹 LOD、heights 樓高推估、sources 資料來源、tile-worker 背景生成、main 引擎、platform 掛載）。共用面板（鏡位、時刻、天氣、漫步、分享、片場參數、GLB）。
- 資料：向量圖磚 OpenFreeMap（OpenMapTiles 架構，OSM ODbL），地形 AWS Terrain Tiles（Terrarium）。本站不存全臺資料，不受 Pages 容量限制。
- 接線：`index.html` 啟動分支、`public/app.js` 的 `MODULE_PLACES` 加 `tw`、`registry.js` 的 `worldHref` 與 `currentScene`、景點列「全臺立體」、首頁導覽卡、地圖點選彈窗。
- 依賴：`@mapbox/vector-tile`、`pbf`、`earcut`；測試用 devDependencies `geojson-vt`、`vt-pbf`。
- 測試：`tests/world-tiles.test.mjs`（併入 `npm test`）；`tests/world-e2e.mjs`＋`world-fixtures.mjs`（雲端用臺南站區 OSM 模擬向量圖磚）。

**注意**
- 雲端容器連不到 OpenFreeMap（AWS 地形可以）。真實圖磚只在使用者瀏覽器驗證過資料可讀；整個畫面要上線後在使用者瀏覽器看。
- OpenMapTiles 的 `render_height` 在沒有樓高標籤時是 5 m，程式視為未知再推估。
- 地形圖磚的 z14 取 z13 的四分之一；Worker 內需要 OffscreenCanvas（Safari 16.4+）。

**下一步**
1. 合併後在使用者瀏覽器檢查臺北、臺中市區的建物量與幀率，必要時調 `tiles.js` 的 `FACTOR`。
2. 選配：自架臺灣 PMTiles（Planetiler）、內政部 20 m DEM、國土測繪中心建物樓高。
3. 把各景點的歷史層疊上來（建物「長出來」轉場可直接套用在這層的建物量體上）。
## 22. 2026-11-28 畫面風格、紙雕彈起、短片輸出（Claude Code，分支 `claude/project-thread-flj8fd`）
**需求**：評估 opengame、papercraft、Sprite Fusion、どこでもロケハン後，使用者同意一次做完：どこでもロケハン外連、移軸鏡頭、柔和陰影、年代調色表、線稿＋網點、紙雕彈起、9:16 短片，並自動標示 OSM／OpenMapTiles 出處、圖磚快取 7 天。完整說明見 `docs/look.md`。

**本次修改**
- `src/shared/look.js`（畫法、LUT、移軸、柔和陰影，插在 Post 組合器裡）、`clip.js`（短片）、`credits.js`（出處、GLB 出處、どこでもロケハン連結）；`scene-tools.js` 面板加「畫面風格」「短片」與外連；`scene-panel.js` 照片／並排蓋出處、分享網址帶風格參數、畫面右下出處列。
- 全臺地景：`src/world/pop.js` 紙雕彈起（worker 輸出每頂點 `pop`），開關「紙雕彈起」、動作「重播彈起」；`tile-worker.js` 圖磚寫入 Cache Storage 7 天；`sources.js` 的 `pruneTileCache`；GLB 寫入 `asset.copyright`。
- 現代街景、臺南、安平：API 加 `credits`（現代街景另加 `post`、`focusLatLng`）。
- 測試：`tests/look-tools.test.mjs`（併入 `npm test`）、`tests/look-e2e.mjs`。

**注意**
- どこでもロケハン不能嵌入（CSP `frame-ancestors`），條款禁止把輸出當素材再配布；只放連結，不要抓它的資料。
- 畫面風格與短片只在有 `api.post` 的場景出現（全臺地景、現代街景、臺南、安平）。
- 線稿通道每幀多畫一次場景（法線＋深度），只在選了線稿時才啟用。

**下一步**
1. app.js 舊場景與圓山接上畫面風格與短片。
2. 視需要做真正的接觸硬化陰影（PCSS）與紙紋材質（papercraft 的 paper material）。
3. 短片加字幕卡（地名、年份）與配樂。
## 23. 2026-11-28 全臺 101 處現代街景清單（Claude Code，分支 `claude/project-thread-l8c2yh`）
**需求**：使用者想要像どこでもロケハン左側的「臺灣 101」選單：依縣市分組，點一下就載入那裡的現代 3D 街景，另加隨機抽一處。完整說明見 `docs/places.md`。

**本次修改**
- 新資料 `public/data/places-101.json`（101 處、22 縣市，座標逐筆以 OSM Nominatim 核對；與今昔地景同地點者共用 id）。
- `src/shared/places.js`（分組、搜尋、隨機、`findPlaceById`）；`scene-switcher.js/.css` 加「☰ 臺灣 101」左側抽屜與「🎲 隨機」；`streetscape/platform.js`、`world/platform.js` 改用 `findPlaceById`。
- `scripts/bake-osm.mjs` 下載 101 處＋候選地景，支援 `--budget`、`--max-age`，略過 30 天內已下載的；`deploy.yml` 把 `public/data/osm` 存進 Actions 快取、每次部署最多補 20 分鐘，可手動執行並填 `bake_minutes`。
- 測試 `tests/places.test.mjs`（併入 `npm test`）。

**注意**
- 雲端容器連不到 Overpass／Nominatim；座標核對是在使用者 Chrome 做的。101 處的實際街景要合併部署後才看得到。
- 第一次全部下載約 60–80 分鐘。2026-11-28 改成網站先部署上線（`deploy.yml` 只取用快取），下載移到背景工作流程 `bake-osm.yml`（清單改動、每天、手動），補到新街區就自動觸發部署。

**下一步**
1. 合併後在使用者瀏覽器抽查幾處（含山區、離島），看建物量與載入時間。
2. 每處加預設鏡位；清單放上全臺地圖圖層。
## 24. 2026-11-28 年代時間軸、時代層、故事模式（Claude Code，分支 `claude/project-thread-32rgtw`，PR #17）
**需求**：使用者覺得一直按按鈕切換年代不流暢，要整體改版，並方便之後加入更多時代的立體地景（例：臺北湖 → 清代臺北城 → 現代）。分三輪做。

**本次修改**
1. **時間軸**（`src/shared/timeline.js`，所有場景共用，取代年代按鈕列）：拖曳把手時兩個年代之間連續過渡（建物長到一半、地面溶解到一半）；放開後以剩下的進度滑到最近年代；點刻度播放轉場；▶／P 依序播放；`[` `]` 上下一個年代；時間軸上 ← → Home End、滾輪。`era-grow.js` 新增 `scrub`／`settle`／`eraScrubber`。臺南、安平、圓山、app.js 場景（臺中、彰化、高雄昔今）支援連續過渡；臺北五代站房越過中點切換。
2. **時代層**（`src/world/epochs.js`，說明 `docs/epochs.md`）：一個地方一個 JSON（`public/data/epochs/<id>.json`），圖層 water／wall／gates／settlement／label，疊在全臺立體地景上；現代建物、道路、地名依年代整批沉下或長回，地表顏色漸變。開啟 `?place=tw&epochs=<id>`。第一個：`taipei-basin`（1697 康熙臺北湖 → 1884 清代臺北府城 → 現代），已登錄景點 `taipei-basin`。
3. **故事模式**（`src/shared/story.js`）：畫面右上「故事」或網址 `&story=1`；每個年代一章（取自場景 eras，不必另寫），往下捲畫面跟著連續過渡，停下來對齊最近一章。
- 測試：`tests/timeline.test.mjs`、`tests/epochs.test.mjs`（併入 `npm test`）；`docs/scene-contract.md` 補時間軸。

**注意**
- 雲端容器連不到 OpenFreeMap，「現代臺北」截圖沒有建物；合併部署後要在使用者瀏覽器確認現代建物沉下／長回與地表改色。
- 湖岸是現代地形淹到海拔 8 m 的示意（C）；城牆依今日道路概略重建（B）。
- SwiftShader 約 1 fps，捲動與轉場在測試中很慢，真實瀏覽器正常。

**下一步**
1. 時代層加鏡位（每章 `view`，故事模式捲到該章時鏡頭飛過去）與更多圖層（鐵道、田埂、碼頭）。
2. 用時代層做更多地方：臺南（府城城牆）、高雄（打狗）、基隆。
3. 臺北五代站房改成每代一個群組，接上連續過渡。
## 25. 2026-11-28 臺中車站六時代（Claude Code，分支 `claude/project-thread-c8suhm`）
**需求**：使用者上傳六張臺中車站站前鳥瞰參考圖（1930、1950、1960、2015、2017、2025），要做臺中車站的變化。

**本次修改**
1. 時代層加街區尺度圖層（`src/world/epochs.js`）：`model`（glTF 地標）、`buildings`（單棟量體自動畫窗）、`surface`（廣場、圓環、六角水池）、`road`、`trees`、`statue`、`scaffold`（鷹架）；年代的 `clear` 清空區（`src/world/pop.js` 在著色器裡收起矩形內的 OSM 建物與樹，隨拖曳漸變）；檔案頂層 `shared` 常駐物件。說明見 `docs/epochs.md`。
2. `public/data/epochs/taichung-station.json`（產生器 `tools/epochs/taichung-station.mjs`）：六個年代，登錄景點 `taichung-station-eras`，開啟 `?place=tw&epochs=taichung-station`。
3. 找回 PR #9 刪掉的 `public/models/station1917.glb`、`station2016.glb` 與 Blender 腳本。使用者 2026-11-28 指出鐘塔尖頂、三扇拱窗的 1917 模型才正確，這裡各代共用它。

**注意**
- 參考圖多張疑為 AI 生成或上色，只當構圖參考；廣場細部、周邊房舍、客運站位置標 C。
- 首頁 `?place=station`（public/app.js、landmark.js）的站房仍是使用者說不對的版本，尚未換。
- 截圖用舊的 taichung-station.osm.json（git 05799d3^）模擬 OSM 圖磚；真實瀏覽器用 OpenFreeMap。
## 26. 2026-11-28 臺中車站六時代改進「臺中驛」街景（Claude Code，分支 `claude/project-thread-c8suhm`）
**需求**：使用者說原本的「台中驛」做得很精美，六時代沒沿用它、整體不好看。

**本次修改**
1. `public/taichung-eras.js`：在 app.js 臺中驛場景的昔、今兩個世界上加年代差異群組（站房本地座標）。1930＝原昔世界；1950 柏油廣場、客運站、車輛、國旗；1960 圓環、銅像、六角噴水池、復興大飯店（直立招牌）、弧形立面大樓；2015 用不帶高架站的站房（`makeStation(T, true, { elevated: false })`）＋紅磚廣場、磚柱拱門、公共藝術；2017 新站＋鷹架；當代＝原今世界。
2. `public/model.js`：今世界的新站與廣場收進「臺中車站 新站與廣場」群組，2015 整組收起。`public/landmark.js` 加 `opts.elevated`。
3. `public/app.js`：`changeTc`／`tcScrub`／`tcEndScrub`，同一世界內只長出或沉下差異群組，跨昔今用原本的世界轉場；網址 `&year=`。`legacy-bridge.js` 臺中驛時間軸六格。
4. 景點「臺中驛」（`?place=station`）本身就是六時代；`taichung-station-eras` 改名「臺中車站六時代・地形鳥瞰」，仍指向 `?place=tw&epochs=taichung-station`。

## 27. 2026-11-28 臺中車站只留「臺中驛」一個入口（Claude Code，分支 `claude/project-thread-c8suhm`）

- 使用者：臺中驛和六時代只要留一個，臺中驛比較好看；六時代地形版有東西被地形擋住。
- 刪除景點 `taichung-station-eras`、`public/data/epochs/taichung-station.json`、`tools/epochs/taichung-station.mjs`、`station1917.glb`／`station2016.glb` 與 Blender 腳本、縮圖。別名併入 `taichung-station`。
- `index.html`：舊網址 `?place=tw&epochs=taichung-station` 轉到 `?place=station`。
- 時代層引擎（`src/world/epochs.js` 的 model／clear 等圖層）保留給地形尺度的場景用；測試改用內嵌範例。
- 新場景選擇做法見 `docs/epochs.md`「新場景要選哪一種做法」。

## 28. 2026-11-28 年代場景改成資料檔（Claude Code，分支 `claude/project-thread-c8suhm`）

- 新格式：`public/data/eras/<id>.json`＋共用建構器 `public/era-scene.js`，說明在 `docs/era-scenes.md`。臺中驛六時代改用 `taichung-station.json`，刪除 `public/taichung-eras.js`；app.js 的年代切換改成讀資料（年代列出要顯示的群組，同世界只長出／沉下差異）。
- `src/shared/era-grow.js`：`start`／`scrub` 的 from、to 可以是群組陣列。
- `public/gltf-loader.js`：three r160 的 GLTFLoader 改成掛在 `window.THREE`，資料檔可用 `model` 圖項放 GLB。
- 跨尺度：年代可帶 `goto`（街景與時代層兩邊都支援），選到就換頁，讓「臺北湖 → 府城 → 城門近景」是同一條時間軸。
- 測試：`tests/era-scenes.test.mjs`。

## 29. 2026-11-29 故事導覽、鏡頭預設、全臺文化資產圖層（Claude Code，分支 `claude/project-thread-437ckb`）

- 起因：使用者請研究奈良「文化財総覧 WebGIS」等網站後，選了第一批「故事導覽流暢化」＋「全臺文化資產圖層」，並要求方便擴充景點。說明見 `docs/heritage-tours.md`。
- 資料驅動：`public/data/tours/`（導覽）、`views.json`（鏡頭預設）、`overlays.json`（資料圖層）。
- `src/world/fly.js`：GSAP 鏡頭弧線飛行；`main.js` 新增 `flyView`、`cameraView`、`setOrbit`、`stopFly`，`flyTo` 改走飛行；`orbit=1`。
- `src/world/tour.js`、`heritage-layer.js`、`heritage-ui.js`；`atlas-overlay.js` 工具列改為「故事導覽／鏡頭／圖層」，網址即時記住畫面。
- 文資資料：`scripts/fetch-heritage.mjs`＋`.github/workflows/bake-heritage.yml`（每週、GitHub Actions 下載；雲端容器連不到文資局）。照片與簡介不在開放授權內，不收。
- 平面地圖 `map.html` 也有文化資產開關（`#her=1`）。
- 測試：`tests/heritage-tours.test.mjs`（npm test）；e2e `tests/heritage-tour-e2e.mjs`。

## 30. 2026-11-29 真實日照與星空、雲海、水面、地形細節、大片樹林（Claude Code，分支 `claude/project-thread-437ckb`）

- 起因：使用者要「真實日照和星空、升級水面雲霧地形、大片樹林」。說明見 `docs/sky-forest.md`。
- `src/world/astro.js`：依日期、臺灣時間、經緯度算太陽（NOAA）、月亮（Meeus 主項）方位高度、月相、恆星時（純函式，`tests/sky-forest.test.mjs` 驗證）。網址 `date=YYYY-MM-DD`（預設今天），參數面板有「日期」滑桿。
- `src/world/sky.js`：五千顆真實星星（`public/data/sky/stars.json`，由 `tools/sky/stars.mjs` 從 d3-celestial〔BSD-3〕產生）、依月相畫的月亮；夜裡主光改為月光。
- `src/world/forest.js`＋`tile-worker.js` 的 `forest()`：z11–14 山區撒看板樹（程序樹形，海拔分闊葉／針葉），遠的圖磚一棵代表一叢。`forest=0` 關閉。
- `src/world/water.js`：海面與年代湖面波紋；地形貼圖上的河川水庫反光、陡坡岩壁色、近看細部；雲海（`cs=<公尺>`，參數面板「雲海高度」）。
- 導覽站點新欄位 `date`、`cs`；新導覽 `public/data/tours/sky-forest.json`（玉山雲海日出、阿里山森林、日月潭、太魯閣、中秋月出、合歡山星空）。
- e2e：`tests/sky-forest-e2e.mjs`（截圖到 `tests/out-sky/`）。

## 31. 2026-11-29 素材管線：老照片修復、立面拉正、Blender 年代建物積木（Claude Code）

- 起因：使用者提到「Blender、老照片修復等工具適合用來做素材。建物造型重現」。說明見 `docs/asset-pipeline.md`。
- `tools/photo/restore.py`：去刮痕、灰塵、降噪、色階、放大。Real-ESRGAN 用 ONNX（`export_esrgan_onnx.py` 或 Actions 產生），去背用 rembg。輸出會附修復紀錄 .json。
- `tools/photo/rectify.py`：四點透視校正，輸出每公尺固定像素的立面，可量窗距、可當貼圖。
- `tools/blender/building_kit.py`＋`specs/*.json`：用規格 JSON 生成年代建物（量體、窗、寄棟／馬薩屋頂、老虎窗、圓頂、門廊）。PyPI 的 `bpy` 就能跑，不用另外裝 Blender。示範用的臺南州廳是草模，還沒放進網頁。
- Actions：`bake-models.yml`（重建 GLB）、`photo-tools.yml`（轉 ONNX 並測試）。冒煙測試：`tools/photo/test_photo_tools.py`。

## 32. 2026-11-29 第三代基隆驛（1908）模型、積木擴充（Claude Code，分支 `claude/project-thread-437ckb`）

- 起因：使用者問基隆資料夾（`G:\Ai Data\今昔\基隆`）能不能做老照片對照。資料夾裡有 1/200 正、背立面圖與同角度彩色明信片，足夠建模。`基隆車站/no/` 是 AI 生成圖，不當證據。
- `tools/blender/specs/keelung-station-1908.json` → `public/models/keelung-station-1908.glb`，量法與還沒做的部分見 `docs/asset-pipeline.md`「目前的模型」。
- 積木新增：紅磚牆、白色飾帶、隅石、山牆、拱形大門、半圓拱窗、磚石壁柱、屋脊鐵飾、鐘塔（四面鐘）、雨庇長廊、鑄鐵門廊、單層略過窗。預覽多一張正立面正投影，方便和立面圖疊比。
- `common.world_uv` 會略過 `keep_uv` 物件（鐘面）。注意：bmesh 建的 UV 層名稱和 `uv_layers.new()` 不同，合併時會掉，自訂 UV 一律用 bmesh。
- `restore.py`：上色明信片的網點、筆觸原本會被當成刮痕修成橫條，現在同一段命中太多欄就跳過，異常點超過 2% 就略過去灰塵。
- 還沒放進網頁：下一步做基隆驛年代場景（1908 ↔ 今）。

## 33. 2026-11-29 年代記延伸閱讀接 Taiwan.md（Claude Code，分支 `claude/project-thread-437ckb`）

- 使用者評估第三批臺灣資料庫後說「接 Taiwan.md」。評估見 `/mnt/project-files/twtimes/research/第三批-臺灣資料庫評估.md`（專案檔案，不在 repo）。
- 年代記 42 則故事都配了 1–3 篇 Taiwan.md 文章（CC BY-SA 4.0）。本站只放標題與連結，每則故事都標出來源與授權。
- 資料檔是 `public/data/chronicle-read.json`，產生器是 `tools/chronicle/taiwanmd-links.mjs`（`--check` 檢查連結是否失效）。說明見 `docs/chronicle.md`「延伸閱讀」。

## 34. 2026-11-29 Taiwan.md 深度整合（Claude Code，分支 `claude/project-thread-437ckb`）

- 使用者選「全做，含現代指標」。現在四個地方用到 Taiwan.md：年代記延伸閱讀（可展開摘要）；年代記「現代」段的「今天的臺灣」6 項指標；3D 場景與 101 街景的面板；全臺地圖景點卡與文資卡。
- 原本的 `chronicle-read.json`、`tools/chronicle/taiwanmd-links.mjs` 併入 `public/data/taiwanmd.json`，產生器改為 `tools/taiwanmd/sync.mjs`，新增 `--suggest` 自動列候選文章。說明見 `docs/chronicle.md`。


## 35. 2026-11-30 地標建物從方塊到可辨認樣貌（Claude Code，分支 `claude/project-thread-8th8xf`）

- rokehan 實測：地標像，是因為 OSM 的 `building:part`、`roof:shape`、顏色標籤＋依顏色換立面貼圖，不是手工模型。
- 現代街景：保留 OSM 3D 標籤、12 種屋頂（`src/streetscape/roofs.js`）、中庭挖空、紅磚古蹟／公共建築立面（`facadeStyle`）、分件不在半空畫店面。
- 地標程序化重建 `src/landmarks/`（kit 零件、models 建造器、registry 登記、place 對位與隱藏重疊方塊）：總統府、中正紀念堂、國家戲劇院、國家音樂廳。片場「地標模型」開關、網址 `lm=0`。
- 說明與工具評估：`docs/landmarks.md`；測試 `tests/landmarks.test.mjs`。

## 36. 2026-11-30 畫面天氣特效：雷雨、颱風、晴夜流星（Claude Code，分支 `claude/project-thread-thxhfo`）

- 新增 `src/shared/weather-fx.js`，場景面板自動掛在 `#viewer` 上；天氣選單在引擎支援雨天時多出「雷雨」「颱風」，引擎收到 `rain`（`FX_BASE` 對照）。
- 參考 origami_weather（GPL-3.0）的構想，程式自寫未複製。說明見 `docs/weather-fx.md`。
- 待辦：短片錄影（clip.js）與分享網址還不含特效。

## 37. 2026-11-30 建物檢視器（Claude Code，分支 `claude/project-thread-2ch186`）

- 新頁 `buildings.html`（頁首新增「建物」）：型錄清單（城市／類型／年代／現況篩選、等角縮圖、尺寸）＋單棟檢視（360° 旋轉、年代切換、白模、比例人、夜、考證出處、品質檢核、進街景／帶進片場／今昔對照／年代記）。
- 建物資料一份：模型只在片場建物庫 `src/studio/catalog.js`（補登 PR #37 四個地標 `lm-*`、基隆驛 1908 `keelung-1908`）；建物身分 `public/data/buildings.json` 串年代版本；縮圖 `tools/buildings/thumbs.mjs`。
- 片場 `?asset=&params=` 可帶參數；物件面板連到檢視器。說明 `docs/buildings.md`，測試 `tests/buildings.test.mjs`。

## 38. 2026-11-30 場景小互動、印章帖、種子網址、片場自動街景（Claude Code，分支 `claude/project-thread-gnt63e`）

- 使用者要「不跳視窗、在 3D 場景裡不經意發現的小互動」，並採用三個構想：Little City（依鄰接決定建物）、Cold Smoke（種子網址）、Summer Festival（找東西集章、解鎖夜景煙火）。只借構想，程式自寫。
- 場景小互動 `src/shared/wonders.js`＋模型 `wonder-kit.js`＋資料 `public/data/wonders.json`：鴿群（點了飛起、漫步走近驚飛）、燈籠（點亮、入夜自動亮）、人力車（沿路來回、點了搖鈴）、貓（點了跳到別處）、地點章（點建物某處）。已登記臺中驛、臺南驛前、安平；其他場景自動放一群鴿子，全臺地景不放。
- 印章帖 `src/shared/stamps.js`：悄悄蓋章（畫面右上角朱印一閃、狀態列一句），面板裡折疊的「印章帖」；一個地點蓋齊解鎖「祭典之夜」（燈籠全亮、入夜放煙火、點夜空放一發）。
- 種子網址：場景網址多 `luck`（小變化種子，預設今天日期）、`fx`（雷雨／颱風，補上 #36 的待辦）、`fest=1`。
- 片場：`adjacency.js` 自動街景（相鄰街屋騎樓統一、門前緣石與路燈；站前空著自動鋪廣場與椰子樹；環境分頁可關）；「分享網址」把整份搭景壓進 `#s=`。
- app.js `streetAtlas` 加 `camera` getter；`legacy-bridge.js` 傳 `camera`、`renderer`。
- 說明 `docs/wonders.md`，測試 `tests/wonders.test.mjs`。效能：低面數、遠處不動、手機減半、減少動態時降級。

## 39. 2026-11-30 逐格算圖與年代轉場短片（Claude Code，分支 `claude/project-thread-hjmk6i`）

- 借鏡 CineMap（無授權檔，只借構想）：短片與片場錄影改成虛擬時鐘逐格算圖、WebCodecs＋mediabunny 編 MP4，不掉格；短片可一鏡到底從目前年代長成選定年代；推近／拉遠等比內插。
- 程式：`src/shared/frame-render.js`、`src/shared/clip.js`、`src/shared/scene-tools.js`（年代轉場、畫質選單）、`src/studio/main.js`（錄影方式）。測試 `tests/frame-render.test.mjs`。說明 `docs/frame-render.md`。

## 40. 2026-12-01 片場「場景底景」與空拍運鏡（Claude Code，分支 `claude/project-thread-4kfxuw`）

- 片場可以把任一 3D 景點（臺中驛、綠川、第一市場、彰化、臺北車站、臺南驛前、安平、高雄，以及 101 處現代街景）的某個年代、含節日換裝，整個搬進來當拍攝場地：上方「場景底景」、「環境」分頁換年代，或在 3D 場景的片場工具按「帶進片場拍攝」（連鏡位、時刻、天氣）。
- 做法：隱藏同源 iframe 開景點頁 → `window.twBakeSet()`（`src/shared/set-bake.js`，scene-panel.js 掛上）用 GLTFExporter 烘 GLB → IndexedDB 快取（`src/studio/set-scene.js`）。舊引擎 app.js 物件補 `pivot = null`、略過 userData（否則臺中驛多 60 MB）。場景檔只存 `doc.set`。
- 一鍵運鏡：空拍 8 種（`makeDrone`）＋地面 7 種，主體／距離／高度自動估；空拍航線（`flightPath`）在俯視圖點航點、等速飛行。用說的也能叫空拍。
- 說明 docs/studio.md「場景底景」「一鍵運鏡與空拍航線」；測試 tests/studio-set.test.mjs。
- 限制：全臺立體地景與圓山不能當底景；底景沒有自己的燈，夜裡靠片場補光與發光材質；底景裡的行人、車是靜止的。

## 41. 2026-12-01 第五批：八面體看板樹、現代街景車流、像素風轉場（Claude Code，分支 `claude/project-thread-ecgc1w`）

- 看板樹 `src/shared/impostor-trees.js`（構想 Kvyverse 教學 CC BY 4.0，自行改寫）：現代街景、臺南、安平的樹改成 64 方向烘焙的看板樹，三角形少約四分之三；`trees=box` 退回低模；匯出 GLB／片場底景時換低模替身。
- 車流 `src/streetscape/traffic.js`（構想 Codevember 04 Tangle，MIT）：OSM 道路車道網、IDM 跟車、紅綠燈、機車為主；車量與窗戶熄燈跟著片場時刻（立面著色器 `uHour`）。`traffic=0` 或面板「車流」關。
- 像素轉場 `src/shared/pixel-transition.js`（只借構想）：網點溶解、像素化、光圈、菱形、百葉窗，加進全站轉場選單。
- 說明 docs/fifth-batch.md；測試 tests/fifth-batch.test.mjs。

## 42. 2026-12-01 修跑版、建物重疊、海面閃爍、街景配色（Claude Code，分支 `claude/project-thread-lcalf3`，PR #55）

- 跑版原因：今昔數字卡（scene-stats.js）的 `.ss-bar` 跟景點切換列同名；數字卡樣式改 `sst-` 開頭，`tests/ui-regress.test.mjs` 擋撞名。寬螢幕 101 處抽屜改成推開整頁。
- 建物重疊 `src/streetscape/overlaps.js`（`tests/overlaps.test.mjs`）：貼地分件蓋滿外框一半以上才不畫外框（以前只要有一個分件在裡面就整棟藏起來，只剩懸空屋頂）；重複外框留一筆；沒高度又包住兩棟以上的大基地外框壓成一層。
- 全臺地圖海面閃爍：高空時 near 上限 400 → 25000（深度精度），海面隨高度微降。
- 現代街景配色：二丁掛磁磚色票（高樓另一組灰米色）、深灰水泥屋頂、磁磚縫、玻璃帷幕（fst=3：glass 材質、40 m 以上辦公商業、60 m 以上高樓）；晴天霾減半、環境光減半、調色飽和提高。
- 預先下載街區加格式版本 `OSM_FORMAT`（osm.js），bake-osm 會重抓舊版檔（舊檔缺 building:colour、roof:shape 等）；合併後背景下載會自動跑。
