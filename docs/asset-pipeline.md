# 素材管線：老照片修復 → 立面拉正 → Blender 年代建物（2026-11-29）

從老照片到網頁上的 3D 建物，分三步。每一步都會留下紀錄（.json），可以追溯素材出處。

```
老照片（原檔只讀） ──restore.py──▶ 修復圖 ──rectify.py──▶ 立面貼圖＋尺寸 ──building_kit.py＋規格 JSON──▶ GLB ──▶ 網頁
```

## 1. 老照片修復（`tools/photo/restore.py`）

```
python3 tools/photo/restore.py "原圖.jpg" out/修復.png --scale 2 [--gray] [--cutout]
```

- 依序做：色偏校正（或 `--gray` 轉灰階）、直向刮痕、灰塵、降噪（依估計的雜訊量）、自動色階、局部對比、放大、去背。
- 放大：`tools/photo/models/realesrgan-x4.onnx` 存在時用 Real-ESRGAN（onnxruntime，分塊推論）；沒有就用 Lanczos 加銳化。
  - ONNX 模型由 `tools/photo/export_esrgan_onnx.py` 產生，需要 PyTorch，只做一次。
  - 也可以到 GitHub Actions 執行「老照片修復工具」，下載 artifact `realesrgan-x4-onnx`，放進 `tools/photo/models/`。
- 去背 `--cutout`：要先 `pip install rembg`。預設用小模型 u2netp，第一次執行會下載約 5 MB；可用 `REMBG_MODEL` 換模型。
- 輸出旁邊有同名 .json，記下原檔名、每一步做了什麼。
- 上色明信片、印刷品有網點與筆觸：同一段命中太多欄就不當刮痕修，異常點超過 2% 就略過去灰塵（紀錄裡會寫明），免得把細節抹成橫條。
- 原則：修復是為了看清細節，不補畫不存在的東西，建模與考證以原圖為準。
- 素材資料夾（例如 `G:\Ai Data\今昔`）只讀，輸出請寫到別的資料夾。
- 照片版權各有不同，原圖與修復圖都不進 repo，網頁上只放自己做的模型與貼圖。

## 2. 立面拉正（`tools/photo/rectify.py`）

```
python3 tools/photo/rectify.py out/修復.png out/立面.png --pts 左上x,y 右上x,y 右下x,y 左下x,y --size 24x12.5 --ppm 40
```

- 在照片上量出立面四個角的像素座標，再填入這四角的實際寬、高（公尺）。寬可用 OSM 建物輪廓量，高可用層數推估或查文獻。
- 輸出固定比例（每公尺幾像素）的正視立面。可以拿來直接量窗距、層高、簷口高度，回填到規格 JSON；也可以當貼圖用（規格的 `facadeTex`、`facadeTile`）。

## 3. Blender 年代建物積木（`tools/blender/building_kit.py`）

```
pip install bpy pillow numpy          # bpy＝Blender 當 Python 模組（PyPI，免安裝 Blender）
python3 tools/blender/building_kit.py tools/blender/specs/<id>.json      # → public/models/<id>.glb＋_preview/<id>.png（斜看）＋<id>-front.png（正立面正投影）
```

規格 JSON（例：`specs/tainan-prefecture-1916.json`）：

| 欄位 | 說明 |
| --- | --- |
| `id`、`name`、`year`、`confidence`、`sources` | 識別與出處。confidence 寫明哪些是量的、哪些是推估的 |
| `materials` | `wall`、`trim`、`base`、`roof`、`glass`、`frame`、`metal` 的顏色 |
| `facadeTex`、`facadeTile` | 選填。用拉正的立面照片當牆面貼圖，並給它代表的公尺數 |
| `blocks[]` | 量體：`x0 x1 y0 y1`（公尺，正面朝 +Y）、`floors`、`floorH`、`base`、`parapet` |
| `blocks[].windows` | `bay` 開間、`w`/`h`/`sill` 窗寬、窗高、窗臺高、`arch` 拱心石、`sides`、`skip`（例 `"front1"`） |
| `blocks[].roof` | `type`：`hip`（寄棟）、`mansard`（馬薩，可設 `rise`、`inset`、`top`、`dormers`、`dormerBay`）、`flat` |
| `materials.brick` | 紅磚色（牆面 `wall: "brick"` 時用磚紋貼圖） |
| `blocks[].wall` | `"brick"`＝紅磚牆，預設為灰泥 |
| `blocks[].bands`、`bandH` | 辰野式白色水平飾帶的高度（公尺）與帶寬 |
| `blocks[].quoins` | `true`＝四個轉角加長短交錯的白石隅石 |
| `blocks[].gable` | 正面山牆：`w`、`h`、`depth`、`out`（凸出牆面）、`wall`；中央有牛眼窗 |
| `blocks[].doors[]` | 拱形大門：`side`、`u`（沿牆位置，預設中央）、`w`、`h` |
| `windows.arch: "round"`、`pilasterStyle: "quoin"` | 半圓拱窗（扇形窗＋白拱圈＋拱心石）；壁柱改成紅磚加白石塊；`skip` 可寫 `"front1@0"` 只略過某一層 |
| `roof.cresting`、`dormerW`、`dormerH`、`dormerBody` | 馬薩屋頂平頂四周的鑄鐵飾欄高度；老虎窗大小，`dormerBody: "roof"` 改成石板瓦小窗 |
| `towers[]` | 鐘塔：`x y z half h spire finial wall clock`，四面鐘（鐘面不會左右顛倒） |
| `verandas[]` | 雨庇長廊：`x0 x1 y depth h drop bay side`（`front`／`back`），單坡屋頂、鐵柱、斜撐、簷口垂板 |
| `porch.iron` | 鑄鐵門廊：細鐵柱加斜格花飾 |
| `domes[]` | 方形鐘形圓頂（`x y z half h drum`），含牛眼窗、燈籠亭、尖頂 |
| `porch` | 門廊：列柱數、深度、高度，可加二樓陽臺欄杆 |

- 輸出原點在底面中心，正面朝網頁的 −z，可直接放進年代場景的 `model` 圖層（見 `docs/era-scenes.md`）。
- 舊的單棟腳本（臺南驛、臺北城門）照舊在 `tools/blender/*.py`。新的建物優先寫規格 JSON；積木不夠用時再加功能到 `building_kit.py`。
- GitHub Actions「重建 Blender 年代建物模型」（`bake-models.yml`）：腳本或規格一改就在雲端重建全部模型，有變動才提交，預覽圖放在 artifact。

## 目前的模型

- `keelung-station-1908.glb`（第三代基隆驛，1908）：第一棵依實際資料做的模型。尺寸從 1/200 正、背立面圖量（以一樓約 5 m 推比例，全寬約 37 m，含雨庇約 45 m），色彩與細部對照兩張彩色明信片：紅磚牆、白石帶與隅石、半圓拱窗、灰白山牆、四面鐘的紅磚鐘塔、石板瓦馬薩屋頂與鑄鐵飾欄、前後雨庇與鑄鐵門廊。深度看不到立面，依文獻 168 坪推估。還沒做：中央樓前方的曲面屋頂、圓形老虎窗、雨庇的鑄鐵花飾。還沒放進網頁，下一步是做基隆驛年代場景（原址座標、方位、今日街景）。
  - 做法紀錄：正立面正投影 `_preview/keelung-station-1908-front.png` 和立面圖並排比對，調到輪廓、層高、窗位一致；明信片先修復，再把中央樓二樓拉正（每公尺 40 px），確認窗形與壁柱樣式。

- `tainan-prefecture-1916.glb`（臺南州廳）：只是**草模**，用來示範積木。量體、馬薩屋頂與中央圓頂依公開照片的一般印象推估，還沒接上網頁。要放進網頁，需要原址的 OSM 輪廓與方位，再用老照片校正窗距、層高與圓頂比例。

## 授權

- bpy（Blender，GPL）只是工具。產出的模型不受 GPL 拘束。
- Real-ESRGAN 程式與權重：BSD-3-Clause（xinntao/Real-ESRGAN）。
- rembg：MIT。u2netp 模型：Apache-2.0。
- 修復後的照片沿用原照片的授權。

## 測試

- `python3 tools/photo/test_photo_tools.py [--esrgan]` 會合成一張斜拍、泛黃、有灰塵與刮痕的照片，檢查三件事：刮痕補掉、窗戶直邊沒被抹掉、拉正後 6 扇窗等距（誤差 ±1 px）。Actions「老照片修復工具」也會跑。
