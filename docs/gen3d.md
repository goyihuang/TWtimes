# AI 生成建物模型（離線素材管線）

> **2026-12-01 結論**：新竹車站試做後，使用者認為 AI 生成的模型（前景雜塊、背面靠猜、寫實貼圖）跟網站的低多邊形風格不合，**不放上網站**。這套工具保留在本機當參考：用來快速看一棟建物的量體比例、屋頂形狀，再用程序化積木（src/landmarks）或 Blender 手工重建成網站風格。`gen-assets.json` 保持空的。

建物庫缺的建物（燈塔、廟、學校、日式宿舍…），用照片在自己的電腦上生成 3D 模型，整理後放進片場建物庫與建物檢視器。全部免費：模型與程式都是開源授權，在本機顯示卡上跑，不用雲端。

```
老照片／明信片 ─(素材管線修復、去背)→ 照片.png
  ─ tools/gen3d/trellis_run.py（TRELLIS，MIT）→ 原始.glb
  ─ tools/gen3d/import.mjs（減面、依真實高度縮放、貼地置中、朝 +Z）→ public/models/gen/<id>.glb ＋ src/studio/gen-assets.json
  ─ 片場建物庫自動出現（note 會標「AI 生成」與出處）
  ─（要進建物檢視器）public/data/buildings.json 加一筆 → npm run thumbs-buildings → npm test 品質關卡
```

## 工具

| 檔案 | 作用 |
| --- | --- |
| `tools/gen3d/trellis_run.py` | 照片 → GLB。`--low-vram` 給 10 GB 顯示卡用（半精度、貼圖 1024）。要在裝好 TRELLIS 的 Python 環境裡跑。 |
| `tools/gen3d/import.mjs` | 整理 GLB 並登記：`--id gen-…`、`--name`、`--height`（真實高度，公尺）、`--era`、`--source`（出處，必填）、`--yaw`（轉正面）、`--tris`（面數上限，預設 6 萬）。 |
| `src/studio/gen-assets.json` | AI 生成模型的登記表，`catalog.js` 會讀進片場建物庫（`generated: true`）。 |
| `tests/gen3d.test.mjs` | 參數檢查、縮放矩陣、實際匯入一個合成方塊；登記表每筆都要有出處與模型檔。 |

## 原則

- **出處必填**：每個模型記下用了哪張照片或圖面；建物檢視器的可信度標 C（示意）。
- **真實高度必填**：AI 生成的模型沒有比例，要依文獻或照片推估高度。
- **授權**：TRELLIS 程式是 MIT，但 Windows 版（trellis-stable-projectorz）用到 nvdiffrast 等只限研究／非商業的元件，所以生成的模型標「限非商業使用」（gen-assets.json 的 license 欄，片場說明會顯示），不併入網站以 MIT 釋出的模型；照片本身的授權另外確認（文資局圖片不在開放授權內，只能當參考不能直接用來生成再釋出時要小心）。
- **品質**：AI 從單張照片猜背面與屋頂，正面像、背面常常是猜的；拍片取景用正面最可靠。

## 安裝（Windows，RTX 3080 10 GB）

官方 TRELLIS 建議 16 GB 以上顯存、以 Linux 為主。10 GB 顯示卡要用省顯存設定，實際能不能跑要裝起來試一張才知道；裝在 C 槽（環境＋模型約 20–30 GB），Hugging Face 快取也設在 C 槽。
使用 IgorAherne/trellis-stable-projectorz（v40，自帶 Python 3.11＋CUDA 12.8＋Torch 2.7 預編譯，不需 CUDA Toolkit／VS Build Tools，約 15 GB）：
- 程式：`C:\AI\trellis\app`；照片放 `C:\AI\trellis\inputs`，輸出 `C:\AI\trellis\outputs`；模型快取 `HF_HOME=C:\AI\hf`（只在啟動腳本裡設定）。
- `C:\AI\trellis\install_only.bat` 只安裝不啟動；生成：`C:\AI\trellis\scripts\run_gen.bat 照片 輸出.glb 1024`。
- 實測（2026-11-30，RTX 3080 10 GB）：半精度，一棟約 2 分鐘（生成 81 秒＋轉 GLB 20 秒），整卡顯存峰值約 8.3 GB；安裝共約 12.7 GB（另有 DINOv2 約 1.2 GB 在 `%USERPROFILE%\.cache\torch\hub`）。跑之前關掉占顯示卡的程式。

## 試做紀錄：新竹車站（已撤下）

用 2009 年正面照片生成，匯入：`node tools/gen3d/import.mjs hsinchu_station_2009.glb --id gen-hsinchu-station --name "新竹車站（AI 生成・2009 照片）" --height 22 --yaw=-90 --era japan,postwar,now --year 1913 --source …`。
- TRELLIS 輸出正面朝 +X，所以 `--yaw=-90`（負數要用 `=` 連寫）。
- 匯入時自動補法線、把金屬度 1 改成 0（不然沒有環境光時一片黑）、雙面、量化頂點。
- 品質：鐘樓、屋頂、拱窗正確；照片前景的機車、路燈變成邊緣雜塊，背面與側面是推測。下次先去背或裁掉前景再生成。
- 片場可直接說「放新竹車站」（AI 生成模型會自動登記成名詞）。
