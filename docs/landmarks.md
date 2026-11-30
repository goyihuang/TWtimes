# 地標建物：從方塊到可辨認的樣貌（2026-11-30）

使用者需求：3D 街景的臺灣地標要像どこでもロケハン（rokehan）一樣還原建物樣貌，不要是方塊；另評估一批動畫、3D、AI 工具能不能讓畫面更生動。

## 1. rokehan 怎麼做的（2026-11-30 用使用者的 Chrome 實測總統府、西門一帶）

- **不是手工模型**。網路請求只有 `packs/taipei/osm/15/x/y.json.gz`（預先整理的 OSM 街區圖磚）、`packs/taipei/big/<way|relation>.json.gz`（跨圖磚的大型多邊形）與車輛、電線桿等道具 GLB（himesh）。沒有任何地標模型檔。
- 地標像不像，關鍵在 **OSM 的 Simple 3D Buildings 標籤**：臺北這張圖磚就有 262 個 `building:part`，加上 `roof:shape`、`roof:colour`、`building:colour`、`min_height`。總統府在 OSM 被拆成塔樓、各翼、中庭（多邊形內環），顏色是 `#a25344` 紅磚、屋頂 `#bed0bd`。
- 外觀再依顏色與用途換立面貼圖（紅色 → 紅磚加白色窗框），斜屋頂依 `roof:shape` 生成，中庭挖空。
- 結論：**資料面我們拿得到同樣的東西**（同樣是 OSM），差在我們的解析把屋頂、顏色、內環丟掉，以及立面只有一種臺灣街屋樣式。

## 2. 這次做了什麼

| 項目 | 內容 | 程式 |
|---|---|---|
| 保留 3D 標籤 | Overpass／預先下載都保留 `roof:*`、`building:material`、`historic`、`heritage` 等 | `src/streetscape/osm.js` |
| 屋頂形狀 | gabled、hipped、half-hipped、pyramidal、skillion、dome、onion、round、gambrel、mansard；`building=temple` 未標屋頂時用紅瓦凹曲面＋燕尾脊 | `src/streetscape/roofs.js` |
| 中庭 | 建物多邊形關係的內環挖空（牆朝中庭、屋頂開洞） | `osm.js`、`build.js` |
| 立面風格 | 紅褐色或 brick 的古蹟／公共建築畫紅磚砌縫＋白窗框飾帶；公共建築不畫店招鐵窗；分件（`min_height`）不再在半空畫一樓店面 | `build.js` 的 `facadeStyle` 與著色器 |
| 地標重建 | OSM 標得不夠細、或我們要比 OSM 更像的地標，用程序化組件拼出：台基、柱廊、階梯、欄杆、中式曲面屋頂（廡殿、歇山、硬山、重簷）、攢尖頂、寶頂、塔樓、紅磚白飾帶立面。先找 OSM 同名建物對位（中心、方位、長寬），找不到才用經緯度，並隱藏腳印內的 OSM 方塊 | `src/landmarks/` |
| 試做 | 總統府、中正紀念堂；國家戲劇院、國家音樂廳（依 OSM 腳印縮放的宮殿式通用造型） | `src/landmarks/registry.js`、`models.js` |
| 開關 | 片場面板「地標模型」，網址 `lm=0` 可看原本方塊 | `src/streetscape/main.js` |

前後對照圖：專案檔案 `twtimes/landmarks/`。

## 3. 新增一棟地標

1. 能用 OSM 解決的先修 OSM：在 openstreetmap.org 補 `building:part`、`roof:shape`、顏色（所有用 OSM 的網站一起受惠，rokehan 也是這樣）。
2. 要更像時，在 `registry.js` 加一筆（names、lat/lng、heading、builder、sources、grade），沿用現成建造器（`palaceHall` 宮殿式可用參數調）或在 `models.js` 寫新的。零件都在 `kit.js`。
3. 精緻度要再往上（雕花、斗拱、彩繪）時，改走 Blender 管線（`tools/blender/`，見 `docs/asset-pipeline.md`）做 GLB，登記方式相同。

## 4. 使用者列的工具評估

| 工具 | 適用？ | 說明 |
|---|---|---|
| three.js | 已在用 | 全站引擎 |
| GSAP | 可用（已是相依套件） | 鏡頭推移、年代轉場、建物長出的節奏與緩動，比手寫插值好調；下一步可把導覽與年代切換改用 timeline |
| Lottie | 可用，少量 | 介面小動畫（載入中、年代切換徽章），檔案小；不適合 3D 場景本身 |
| Motion、Remotion | 不適用 | React 專用，本站是原生 JS＋Vite；短片已有 `src/shared/clip.js` 直接錄 canvas |
| taste-skill | 參考 | 是給 AI 寫前端的設計規範，可借來檢查介面一致性，不影響 3D 畫面 |
| PaperWorld | 參考 | 紙雕風格，與現有「紙雕彈起」（look.js、pop.js）同方向，可借材質與光影 |
| Blender MCP | 可用於離線做模型 | 讓 Claude 在使用者電腦的 Blender 搭模型，產出 GLB 再放進 `public/models/`；雲端已有 bpy 管線 |
| Hunyuan3D-2、TRELLIS | 只當草稿 | 一張照片生成模型，造型會失真、拓樸雜亂，不適合當「還原」證據；Hunyuan3D-2 社群授權排除歐盟、英國、韓國且有使用門檻，TRELLIS 為 MIT。若用，需標示 AI 生成、可信度 C |
| ComfyUI、Wan 2.1、FramePack | 宣傳短片用 | 可把截圖做成動態影片，但會改動建物細節，不能當史料；影片需標示 AI 生成 |
| FFmpeg、yt-dlp、Upscayl | 工具 | FFmpeg 已用於短片轉檔；yt-dlp 只抓自己有權使用的參考影片；Upscayl 可放大老照片做貼圖，但放大結果不能當證據 |

## 5. 限制

- 雲端開發環境連不到 Overpass，截圖用 `public/data/taipei-city.osm.json`（東界 121.521°E），中正紀念堂東半邊沒有資料；總統府在那份測試資料缺多邊形關係，「之前」圖是補上一個同尺寸腳印模擬。正式網站會用完整 OSM。
- 地標尺寸依公開資料與照片比例推估，可信度 B／C，見依據表。
- 斜屋頂只蓋在接近矩形的腳印上（腳印面積／外接矩形 < 0.78 時維持平頂）。
