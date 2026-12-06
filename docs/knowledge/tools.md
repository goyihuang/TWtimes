# 程式庫與本機工具

可放進程式的函式庫，以及只在自己電腦跑的軟體（建模、AI 生成、影片處理）。

欄位與狀態說明見 [README](README.md)。新增一列請照 README 的規則。

## 工具

| 名稱 | 網址 | 用途 | 適用產線 | 授權 | 狀態 | 評估 | 備註 |
|---|---|---|---|---|---|---|---|
| GSAP | <https://gsap.com> | 鏡頭與轉場時間軸動畫 | 網站、片場 | 免費（自有授權） | 可用 | [評估](evals/參考網址總清單.md) | 備選 anime.js、Theatre.js（來自今昔） |
| mediabunny | <https://mediabunny.dev> | 瀏覽器編 MP4 | 片場 | MPL-2.0 | 已用 | — | 今昔 PR #42 逐格算圖短片（來自今昔） |
| d3-celestial | — | 五千顆星星表 | 網站 | BSD-3 | 已用 | — | 今昔 PR #28 真實星空（來自今昔） |
| WebLLM＋Qwen2.5 | — | 瀏覽器內免費 AI，把口語改寫成搭景指令 | 片場 | Apache-2.0 | 已用 | — | 今昔 PR #44/45 用說的搭景（來自今昔） |
| TRELLIS | <https://github.com/microsoft/TRELLIS> | 單圖轉 3D | 影像生成、角色庫 | MIT＋研究授權元件 | 本機工具 | — | AI 模型不上站，只當量體參考（來自今昔） |
| TripoSR／Hunyuan3D／WorldGen | <https://github.com/VAST-AI-Research/TripoSR> | 圖轉 3D、場景生成 | 影像生成 | MIT／社群授權／Apache | 不採用 | [評估](evals/3D角色製作工具鏈-評估.md) | 已有 TRELLIS；WorldGen 要大 GPU（來自今昔） |
| lingbot-map | — | 影片→相機軌跡＋點雲 | 片場 | v1 Apache；v2 NC | 本機工具 | — | 有實拍影片再試（來自今昔） |
| 衛星影像超解析（QGIS 外掛） | <https://github.com/Yuji-Kobayashi-orbitalnet/HighRes_Satellite_SuperResolution_CPU> | 衛星／航照放大 4 倍 | 網站 | GPL＋RAIL++-M | 本機工具 | [評估](evals/衛星影像超解析-評估.md) | 暫不做（來自今昔） |
| Real-ESRGAN／rembg | — | 老照片修復放大、去背 | 網站、影像生成 | BSD／MIT | 已用 | — | 今昔 PR #29 素材管線（來自今昔） |
| MarkovJunior | <https://github.com/mxgmn/MarkovJunior> | 程序化聚落、街庄配置 | 網站、遊戲 | MIT | 本機工具 | [評估](evals/參考網址總清單.md) | 史前聚落、清代街庄示意（來自今昔） |
| Remotion／Motion Canvas／FFmpeg | — | 程式剪片、片頭、解說短片 | 片場、影像生成、放送台 | 各自授權 | 可用 | — | 剪輯產線基礎（來自今昔） |
| ComfyUI／Wan／HunyuanVideo／LTX-Video | — | 本機 AI 影片生成 | 影像生成 | 各自授權 | 本機工具 | — | 需 GPU，歷史畫面要小心不實（來自今昔） |
| Excalidraw | <https://excalidraw.com> | 分鏡與流程草圖 | 劇本、影像生成 | MIT | 可用 | [評估](evals/參考網址總清單.md) | 劇本節點圖、分鏡（來自今昔） |
| 八面體看板樹（kvyverse） | <https://kvyverse.com/octahedral-tree-impostors> | 遠景樹多角度圖集，省效能 | 網站、遊戲 | CC BY 4.0 | 已用 | [評估](evals/第五批-參考網址評估.md) | 今昔 PR #54（來自今昔） |
| Codevember Tangle | <https://ttillberg.github.io/codevember-2026/04/> | 逐車車流、夜間窗戶熄燈 | 網站 | MIT | 已用 | [評估](evals/第五批-參考網址評估.md) | 今昔 PR #54（來自今昔） |
| 像素轉場八種 | — | Dither、Iris、Diamonds 等年代轉場 | 網站、片場 | 無授權 | 已用 | [評估](evals/第五批-參考網址評估.md) | 今昔 PR #54 自己重寫（來自今昔） |
| MengTo 程序化汽車 | — | 程序化年代車輛 | 網站、遊戲 | MIT | 待辦 | [評估](evals/第四批-參考網址評估.md) | 待使用者選（來自今昔） |
| world-taste | — | 美術把關流程 | 網站 | MIT | 待辦 | [評估](evals/第四批-參考網址評估.md) | 待使用者選（來自今昔） |
| Terrain3D | <https://github.com/TokisanGames/Terrain3D> | Godot 大地形系統 | 遊戲、網站 | MIT | 借構想 | [評估](evals/Terrain3D-pixelfx-sprite-forge-評估.md) | ⑰ 地面去重複、雷雨變濕；遊戲用 Godot 可直接用（來自今昔） |
| tiny-maps | <https://github.com/marselnenaj/tiny-maps> | 離線快取、島嶼配色、雷達小地圖 | 網站 | MIT（資料 ODbL） | 待辦 | [評估](evals/tiny-maps-評估.md) | ⑤⑧（來自今昔） |
| origami_weather | — | 天氣卡：閃電、流星、陣風 | 網站 | GPL-3.0 | 借構想 | — | 今昔 PR #38 雷雨颱風流星（來自今昔） |
| CineMap | — | 逐格算圖＋導演流程 | 片場 | 無授權 | 借構想 | [評估](evals/自動生成3D場景-評估.md) | 今昔 PR #42（來自今昔） |
| forma | <https://github.com/wrong-nebula/forma> | 給 AI 用的無頭 CAD 建模 | 網站、遊戲、角色庫、片場 | GPL-3.0 | 借構想 | [評估](evals/forma-評估.md) | 品質關卡破面檢查、四視圖；12/05 複查 v0.4.5 新增牆體特徵與組裝規劃，結論不變（來自今昔）；劇本平台 9c／9d：只當本機外部工具（CLI／MCP）做攤車、亭仔腳等道具白模，GPL 不可打包進網頁（來自影視台）；12/06 複查 v0.4.5 新增 GLB 匯入與場景零件保留、跨引擎「目標規劃器」，主程式仍 GPL、結論不變；配套的 BoneDry（綁骨動畫）、Jolteon（無頭算圖）、Hullyeah 是 MIT 可另評（來自影視台） |
| OpenGeoWorld（perezjoan） | <https://github.com/perezjoan/opengeoworld> | 任意點用開放資料在瀏覽器蓋 3D 城市，空拍機⇄步行，匯出 GLB／GeoJSON／3D Tiles | 網站、遊戲、片場 | MIT（立面貼圖 CC0 但為 AI 生成歐式，不用） | 借構想 | [評估](evals/opengeoworld-評估.md) | 12/05：資料可信度四分類（①）、Overpass 多台競速、立面一開間貼圖規格、河岸堤防切牆（來自今昔）；劇本平台 9c：先用線上版匯出街區灰模當運鏡底景，片場再支援匯入外部 GLB；Esri 航照商用受限、Sentinel-2 不可商用（來自影視台） |
| craft-anything | <https://github.com/storytold/craft-anything> | 研究原作→重做→截圖比對→改進 | 網站、遊戲 | MIT／Apache | 借構想 | [評估](evals/craft-anything-評估.md) | ①②③ 信心度、三寬度比對、設計刻度（來自今昔） |
| Blender | <https://www.blender.org> | 建模、Rigify 綁骨、形狀鍵捏臉 | 網站、遊戲、角色庫 | GPL（產出歸使用者） | 本機工具 | [評估](evals/3D角色製作工具鏈-評估.md) | 本機 Blender（來自今昔） |
| QuadriFlow／Instant Meshes | <https://github.com/hjwdzh/QuadriFlow> | 自動四邊面重拓撲 | 角色庫 | BSD 類 | 本機工具 | [評估](evals/3D角色製作工具鏈-評估.md) | ⑭ 角色管線（來自今昔） |
| Robust Weight Transfer | <https://github.com/sentfromspacevr/robust-weight-transfer> | 素體權重傳到每件衣服 | 角色庫、遊戲 | GPL-3.0 | 本機工具 | [評估](evals/3D角色製作工具鏈-評估.md) | ⑭ 紙娃娃換裝關鍵（來自今昔） |
| Dem Bones | <https://github.com/electronicarts/dem-bones> | 布料、表情烘成少量骨頭 | 角色庫、遊戲 | BSD-3 | 本機工具 | [評估](evals/3D角色製作工具鏈-評估.md) | ⑭（來自今昔） |
| Bone Widget／Magic UV／Principled Baker | <https://github.com/waylow/boneWidget> | 控制器外形、共用 UV、一鍵烘貼圖 | 角色庫、遊戲 | GPL | 本機工具 | [評估](evals/3D角色製作工具鏈-評估.md) | ⑭（來自今昔） |
| Cloudflare Durable Objects | <https://developers.cloudflare.com/durable-objects/> | 多人房間、聊天、留言免費後端 | 網站、遊戲 | 免費額度 | 待辦 | — | ⑱ 第二期以後（來自今昔） |
| Cloudflare Pages | <https://pages.cloudflare.com> | 網站主機（可商用） | 網站 | 免費 | 已用 | — | twtimes.pages.dev（來自今昔） |
| satellite.js | <https://github.com/shashwatak/satellite-js> | 真實衛星過境 | 網站 | MIT | 待辦 | — | ㉒（來自今昔） |
| Ko-fi | <https://ko-fi.com> | 贊助 | 網站、放送台 | 服務條款 | 已用 | — | 今昔網站贊助按鈕（來自今昔） |
| Tripo MCP | <https://github.com/Tripo-Developer/tripo-mcp> | 自然語言生成 3D 模型並匯入 Blender | 影像生成 | MIT；需 Tripo 付費點數 | 付費選項 | [評估](evals/3D角色製作工具鏈-評估.md) | 2026-12-03（來自今昔）；實作經驗：角色要 3–4 張同尺寸同地線白底視圖，出來的 GLB 無骨架，小道具適合批量做（來自影視台） |
| ComfyUI-Tripo | <https://github.com/Tripo-Developer/ComfyUI-Tripo> | ComfyUI 節點串生成、貼圖、分件、綁骨 | 影像生成 | MIT；呼叫付費 API | 付費選項 | [評估](evals/3D角色製作工具鏈-評估.md) | 2026-12-03（來自今昔） |
| awe 引擎 | <https://github.com/oncyberio/awe> | Rapier 物理角色控制、VRM 人偶、程式生成走跑跳動畫 | 遊戲 | MIT | 借構想 | [評估](evals/opengeoworld-評估.md) | 2026-12-05，開放世界底層參考（來自今昔） |
| Toonflow（HBAI-Ltd） | <https://github.com/HBAI-Ltd/Toonflow-app> | 自架的 AI 短劇／漫劇工具：小說→劇本→分鏡→素材→生圖生影片，無限畫布 | 劇本、影像生成 | MIT（v1.0.8–1.1.8 為 Apache-2.0 附條款，更早 AGPL-3.0） | 借構想 | [評估](evals/劇本平台參考工具-評估.md) | 2026-12-05：借「改編策略＋角色／場景／道具自動清單」；不當底座（無登入保護、要自架、影片走付費 API）（來自影視台） |
| Dreamina CLI（即夢國際版） | <https://dreamina.capcut.com/zh-tw/tools/dreamina-cli> | 命令列呼叫 Seedance 2.0／2.5 文生／圖生影片、首尾幀、多模態參考 | 影像生成 | 付費服務（扣帳號點數） | 付費選項 | [評估](evals/劇本平台參考工具-評估.md) | 劇本平台第 9d 期本機生成橋主力；網頁版 Seedance 2.0 全方位參考 720P 約 17 點／秒（2026-12-05 實測）；Windows 支援待核（來自影視台） |
| Topaz Video | <https://www.topazlabs.com> | 影片放大、補幀 | 影像生成、放送台、片場 | 付費軟體；[API 另計](https://developer.topazlabs.com/getting-started/pricing) | 付費選項 | — | 劇本平台後製：選定的生成結果交給本機 Topaz 處理（來自影視台）；加顆粒時不要跑 denoise |
| DaVinci Resolve（免費版） | <https://www.blackmagicdesign.com/products/davinciresolve> | 剪輯、調色、Fusion 震動；匯入 FCPXML 時間軸 | 片場、影像生成、放送台 | 免費版（Studio 付費） | 本機工具 | [評估](evals/AI短片製作流程手冊-評估.md) | 免費版 Film Grain 會出浮水印，改疊顆粒素材；FCPXML 匯入後合成模式要逐層確認（來自影視台） |
| vlm-judged-pen-trace（nekomimianko） | <https://github.com/nekomimianko/vlm-judged-pen-trace> | 漫畫風點陣圖→乾淨向量墨線，輸出 CLIP STUDIO `.clip`；演算法描線、AI 只回選擇題判斷（附 Claude Skill） | 劇本、影像生成、遊戲 | MIT（含 clipvec，MIT） | 借構想 | [評估](evals/vlm-judged-pen-trace-評估.md) | 2026-12-06：劇本→漫畫參考；不是分鏡工具，是最後的清稿上墨。借「程式排版＋AI 只回選擇題」「拼圖＋編號審查頁」「交可修分層檔」；要出漫畫稿時可裝本機當清稿工具（Python，看結果要 CLIP STUDIO）（來自影視台） |
| OhMyGame（WhiteTowerAI） | <https://github.com/WhiteTowerAI/ohmygame> | AI 遊戲開發桌面工作台：跟 AI 講需求→寫企劃、寫程式（Three.js／Phaser）、生圖生 3D 配音、自動試玩；也能當 MCP 給 Claude Code 用 | 遊戲 | Apache-2.0（名稱與 Logo 除外）；模型與生成服務自帶 Key 另計 | 本機工具 | [評估](evals/ohmygame-評估.md) | 2026-12-06：約 5.6k 星、beta 版、更新很勤。適合新點子做原型，不拿來改《時光走讀》（不守統一資產規則、發布綁官方帳號雲端）；多人、存檔、排行榜發布後靠官方雲端。可借「AI 自動試玩」做冒煙測試（來自遊戲台） |
| three.quarks | <https://github.com/Alchemist0823/three.quarks> | three.js 粒子特效庫＋線上視覺編輯器（火、煙、鞭炮、螢火蟲、蒸汽） | 網站、片場、遊戲 | MIT | 可用 | [評估](evals/地球儀特效與角色工坊-第十批評估.md) | 2026-12-06：⑮ 小特效與片場「特效積木」首選；編輯器 quarks.art 只取它輸出的 JSON（來自今昔） |
| vork（voyager-so） | <https://github.com/voyager-so/vork> | 給 Claude Code 用的 3D／特效／動態圖形算圖引擎：寫場景→本機 GPU 算→看圖修；煙、流體、霧、布料，可輸出透明背景 .mov、深度圖 | 影像生成、放送台、片場 | Preview License（預覽期免費含商用；不可轉賣、改版散布、當算圖服務；只保證當下版本） | 本機工具 | [評估](evals/地球儀特效與角色工坊-第十批評估.md) | 2026-12-06 複查改判（第五批記不採用）：影視台做可控的火、煙特效疊加層；放送台做動態圖表、片頭字卡。需 NVIDIA 光追顯卡，雲端算圖付費不用；記下版本號（來自今昔） |
| globe.gl | <https://github.com/vasturiano/globe.gl> | 地球儀上畫航線光弧、光點、標籤，轉到某地 | 放送台、網站 | MIT | 可用 | [評估](evals/地球儀特效與角色工坊-第十批評估.md) | 2026-12-06：放送台「舞台在這裡」開場、海盜／貿易航線動畫；地球貼圖用 NASA 公有領域（來自今昔） |
| Effekseer | <https://github.com/effekseer/Effekseer> | Windows 特效編輯器（火焰、爆炸、光束），可輸出圖片序列；另有網頁播放器 | 影像生成、遊戲 | MIT | 本機工具 | [評估](evals/地球儀特效與角色工坊-第十批評估.md) | 2026-12-06：影視台短促爆炸火花素材備案、遊戲台技能光效；網頁播放器 2024 後未更新，網站改用 three.quarks（來自今昔） |
| three-nebula | <https://github.com/creativelifeform/three-nebula> | three.js 光粒、拖尾、雪 | 網站 | MIT | 不採用 | [評估](evals/地球儀特效與角色工坊-第十批評估.md) | 2026-12-06：功能被 three.quarks 涵蓋（來自今昔） |
| CesiumJS | <https://github.com/CesiumGS/cesium> | 衛星地球一路推到城市建物 | 網站、放送台 | Apache-2.0；Cesium ion 雲端圖資免費方案只限個人非商用 | 不採用 | [評估](evals/地球儀特效與角色工坊-第十批評估.md) | 2026-12-06：商用要付費、與 three.js 兩套引擎；全臺立體已用國土測繪中心圖磚（來自今昔） |
