# 建物檢視器（buildings.html）

每棟建物一頁：360° 旋轉、切換年代、看考證出處與品質檢核，一鍵進 3D 街景、帶進片場、今昔對照、年代記。也是**新建物進街景前的品質關卡**。

靈感：Urbane 建物型錄（左欄依城市、類型篩選，格狀卡片顯示等角縮圖、名稱、城市、尺寸）。tinywarsaw.app 借的是「整座城統一低多邊形風格」「日夜跟真實時間」「出處一行小字」的做法，不用它的任何素材（它的模型沒有公開授權）。

## 一份資料，三個地方用

| 層 | 檔案 | 內容 |
|---|---|---|
| 模型 | `src/studio/catalog.js`（片場建物庫） | 怎麼蓋：`build()` 或 `glb`。**模型只登記在這裡**。現代街景的程序化地標（`src/landmarks/registry.js`）自動以 `lm-<id>` 加進來；基隆驛 1908 GLB 為 `keelung-1908`。 |
| 建物身分 | `public/data/buildings.json` | 一棟真實建物（或一種街屋樣式）一筆：城市、座標、類型、現況、可信度、出處，`versions` 把同一棟不同年代的模型串起來（`asset` 指建物庫 id、`street` 進街景網址、`params` 片場參數）。 |
| 縮圖與尺寸 | `public/thumbs/buildings/<id>.jpg`、`index.json` | `node tools/buildings/thumbs.mjs` 產生（要先 `npm run dev`）。 |

- 片場：物件面板多一個「建物檢視器」連結；`studio.html?asset=<id>&params={…}` 可帶參數放入（檢視器的「帶進片場」用）。
- 街景：地標仍由 `src/landmarks/place.js` 放進現代街景，跟檢視器、片場同一個建造器。
- 景點：`scene` 對到 `scene-registry.json`，今昔對照（`compare`）、年代記（`chronicle.json` 有這個景點才顯示）、全臺地圖（`?place=tw&ll=`）都由這裡帶。

## 加一棟建物

1. 模型：在 `catalog.js` 的 `ASSETS` 加一筆（GLB 放 `public/models/`），或在 `src/landmarks/registry.js` 加一個地標。
2. 身分：在 `buildings.json` 加一筆，版本依年份排序。出處、可信度（A 原圖面／實測、B 照片與公開尺寸、C 示意）一定要填。
3. `node tools/buildings/thumbs.mjs` 產生縮圖，`npm test`（`tests/buildings.test.mjs` 會檢查欄位、模型存在、縮圖、品質關卡）。

## 品質關卡（`qualityCheck`）

考證出處（必要）、可信度、座標、尺寸合理（0.5–400 m，擋公分當公尺）、貼地（底面離 y=0 不超過 0.3 m）、面數（15 萬內通過、40 萬以上擋）、GLB 檔案大小、街景入口。✕ 任一項就顯示「還不能進街景」；測試會要求每一筆都通過。

2026-12-04 加「零件浮空／陷入」（瀏覽器量測，先列為提醒）：零件彼此碰到就連成一團，整團離地才算浮空。逐棟逐年代跑一次：`node tools/qa/buildings-parts.mjs`。場景層級的穿插與效能預算見 [scene-qa.md](scene-qa.md)。

## 頁面操作

- 清單：左欄城市／類型／年代（scene-registry 的時代分期）／現況，數字是套用其他條件後的筆數；排序：精選（`featured`）、名稱、最早年代、高度、年代版本數；`/` 跳到搜尋。
- 單棟：`?id=<建物>&v=<版本序>`。拖曳旋轉、滾輪縮放；工具：自動旋轉（空白鍵）、白模、170 cm 比例人、夜、重設；← → 切年代（建物從地面長出來）；Esc 回清單。

## 之後

- 使用者投稿：需要審核、出處、授權聲明，投稿資料進 `buildings.json` 前一樣過品質關卡。
- 登入互動（收藏、留言）最後才做。
- 更多建物：高雄車站、新竹車站、臺南現代站等要先把街區模型拆成單棟圖項。

## 建物解剖（透視、樓層、拆層、標籤）
buildings.json 的建物加 `anatomy` 就會在檢視器左上多一排工具（src/buildings/anatomy.js）：
- **模型約定**：GLB 節點命名 `shell_L1…L4`（外殼，透視時變半透明）、`in_L1…L4`（內部空間）；L＝樓層段。範例 tools/blender/zhongshan_hall_1936.py（外牆做成中空分段，才看得到裡面）。
- `floors`：樓層按鈕（n＝只看到第 n 層，n≥4 當「全部」）。
- `labels`：`{ n, title, text, at:[x,y,z], level, inside }`；`at` 是 Blender 成品座標（x、y 平面，z 上），`inside: true` 的標籤要透視、選樓層或拆開才出現。
- 版本加 `"labels": false` 可以保留透視／樓層但不顯示標籤（例：含周邊街廓的大範圍版本，建物太小標籤會擠成一團）。周邊物件放在 GLB 節點 `site`，不參與分層。
- 第一棟：臺北公會堂（今中山堂）`?id=taipei-public-hall`。2026-12-06 第二版照原設計 1F／2F 平面圖與正面立面圖重做（可信度 B）：車寄→貴賓室（今堡壘廳）→廣間→大集會室（今中正廳）→舞臺→後棟大食堂（今光復廳）→廚房附屬棟，前後約 95 m；另有 1945 航照周邊街廓版（`--site`，周邊 C）。
