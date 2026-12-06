# Claude Skills／Agent 技能

可以裝給 Claude 用的技能（SKILL.md）、MCP 與 Agent 工作方法。

欄位與狀態說明見 [README](README.md)。新增一列請照 README 的規則。

## 技能

| 名稱 | 網址 | 用途 | 適用產線 | 授權 | 狀態 | 評估 | 備註 |
|---|---|---|---|---|---|---|---|
| make-the-film | <https://github.com/JamesDimachkie/make-the-film> | AI 拍短片工作方法：分幕、聲畫同步、先草稿後正片、出片自動檢查 | 片場、影像生成 | Apache-2.0 | 待辦 | [評估](evals/make-the-film-評估.md) | 今昔待辦⑨：片場短片加合成音效＋成品檢查＋草稿模式（來自今昔） |
| manifest | <https://github.com/Kaivenofficial/manifest> | 用 Blender 程式化建模並拍 24 秒建造短片；一份時間表同步畫面/音效/字幕 | 片場、影像生成、遊戲、角色庫 | MIT | 待辦 | [評估](evals/manifest-評估.md) | ⑩ 建造短片五幕模板＋拍前節奏檢查（來自今昔） |
| Motion Prompt 運鏡詞典 | <https://github.com/showheyohtaki/motion-prompt> | 192 種動態元素（運鏡 48 種），受控詞表轉影片提示詞 | 片場、影像生成、劇本、遊戲 | MIT | 待辦 | [評估](evals/motion-prompt-運鏡詞典-評估.md) | ⑪ 運鏡選單分三類＋每鏡複製 AI 影片提示詞（來自今昔） |
| papercraft | — | three.js 紙雕立體書：移軸、柔和陰影、彈起動畫、9:16 短片 | 網站、片場 | MIT | 已用 | — | 今昔 PR #14 畫面風格／紙雕彈起（來自今昔） |
| shader-skills（gokayfem） | — | 侵蝕地形、坡度積雪、水面、大氣、體積雲 shader | 網站、遊戲 | MIT | 已用 | — | 今昔 PR #28 水面雲海參考；其餘可再移植（來自今昔） |
| blender-skills＋Blender MCP | <https://projects.blender.org/lab/blender_mcp> | 讓 Claude 在 Blender 建模、烘貼圖、輸出 GLB、跑 Python | 網站、遊戲、角色庫 | MIT／推定 GPL | 本機工具 | — | 建物手工重建與角色管線核心，在本機跑（來自今昔） |
| pixelfx | <https://github.com/patch-gg/pixelfx> | 244 種程式像素特效（螢火蟲、燭火、鞭炮），附做特效的 skill | 網站、遊戲、角色庫 | MIT（字型除外） | 待辦 | [評估](evals/Terrain3D-pixelfx-sprite-forge-評估.md) | ⑮ 場景小特效（來自今昔） |
| agent-sprite-forge | <https://github.com/0x0funky/agent-sprite-forge> | 一張定稿→全套動作精靈圖；hibit 像素化演算法 | 遊戲、角色庫、影像生成 | MIT（生圖要付費） | 借構想 | [評估](evals/Terrain3D-pixelfx-sprite-forge-評估.md) | ⑯ 只借 hibit 像素化做片場像素風（來自今昔） |
| marketingskills | <https://github.com/coreyhaines31/marketingskills> | 文案、SEO、轉換、成長 | 放送台、網站 | MIT | 待辦 | — | 建議優先：景點靜態頁 SEO、委託頁文案（來自今昔） |
| Humanizer-zh | <https://github.com/op7418/Humanizer-zh> | 去 AI 味中文改寫 | 放送台、劇本 | MIT | 待辦 | — | 建議優先：每月排程貼文先過一遍（來自今昔） |
| awesome-gpt-image-2 | <https://github.com/freestylefly/awesome-gpt-image-2> | GPT Image 2 提示詞案例庫 | 放送台、影像生成 | MIT | 可用 | — | YouTube 縮圖、FB 封面、MV 海報（來自今昔） |
| guizang-ppt-skill | <https://github.com/op7418/guizang-ppt-skill> | HTML 簡報產生 | 放送台 | AGPL-3.0 | 本機工具 | — | 只做提案／補助簡報，程式不可進網站（來自今昔） |
| anything-to-notebooklm | <https://github.com/joeseesun/qiaomu-anything-to-notebooklm> | 內容丟 NotebookLM 產 Podcast／心智圖 | 放送台、網站 | MIT | 可用 | — | 之後做語音導覽、教材；內容要人工校對（來自今昔） |
| scrolltide ai-studio-skill | <https://github.com/scrolltide/ai-studio-skill> | 捲動動畫網頁 | 網站、放送台 | 指令 MIT；範本 © 不可散布 | 借構想 | — | 只借 MIT patterns（逐格捲動影片）（來自今昔） |
| claude-youtube | <https://github.com/agricidaniel/claude-youtube> | YouTube SEO、腳本、縮圖、標題規劃 | 放送台 | MIT | 可用 | — | 推薦安裝；不會自動上傳（來自今昔） |
| geo-sleuth | — | 推定老照片拍攝地點並列理由 | 網站、劇本 | MIT | 本機工具 | — | 老照片定位、校正鏡位（來自今昔） |
| qgis-agent | — | QGIS 自動化，如 Sentinel-2 算 NDVI 樹林遮罩 | 網站 | MIT | 本機工具 | — | 需先裝 QGIS（來自今昔） |
| bazi-skill | <https://github.com/jinchenma94/bazi-skill> | 八字排盤（純標準庫）＋五行時辰表 | 網站、遊戲、劇本 | MIT | 可用 | — | ⑱ 人物出沒／占卜小玩法可改寫；標「娛樂用」（來自今昔） |
| Master-skill | <https://github.com/xr843/Master-skill> | 歷史人物 AI 角色框架：附出處、標 AI 合成、忠實度考題 | 遊戲、劇本、網站 | 程式 MIT；內容 CC BY-NC-SA | 借構想 | — | 遊戲 NPC、劇本角色防亂講（來自今昔） |
| yinyuan-skills（月老） | <https://github.com/Ming-H/yinyuan-skills> | 合婚、生肖、求籤、桃花六玩法 | 遊戲 | 無授權 | 借構想 | — | 籤詩要自寫（來自今昔） |
| tarot-skill | <https://github.com/daman-ovo-0404/tarot-skill> | 安全亂數抽牌、牌陣結構 | 遊戲 | 未確認 | 借構想 | — | 卡牌遊戲參考（來自今昔） |
| fengshui.skill | <https://github.com/voidforall/fengshui.skill> | 擇日、農曆計算 | 遊戲、網站 | 無授權 | 借構想 | — | 農曆改用 MIT 的 lunar 函式庫（來自今昔） |
| Numerologist_skills | <https://github.com/FANzR-arch/Numerologist_skills> | 奇門＋紫微＋八字 | 遊戲、劇本 | 無授權 | 借構想 | — | 借「計算交程式、AI 只解說」架構（來自今昔） |
| Meta Ads CLI | — | Meta 廣告管理 | 放送台 | 需系統權杖 | 付費選項 | — | 要投廣告再用；不能發一般貼文（來自今昔） |
| Hermoso | — | AI 廣告產生／排程 | 放送台 | 付費點數 | 不採用 | — | 現有工具已夠（來自今昔） |
| Unsloth MCP 引擎 | — | 本機模型透過 MCP 操控 Blender／Unity／Unreal／Godot | 遊戲、角色庫 | 依各工具 | 本機工具 | — | 需開著電腦；遊戲線可再看（來自今昔） |
| opengame | — | AI 遊戲工作室＋25 範本 | 遊戲 | Apache-2.0 | 不採用 | — | 今昔網站方向不合；做遊戲 C 時可再看（來自今昔） |
| Sprite Fusion 像素 MCP | — | 像素美術生成 | 遊戲 | 付費、產出授權不明 | 不採用 | — | 只借「年代調色表」觀念（來自今昔） |
| claude-animation-skills | <https://github.com/artemnovitckii/claude-animation-skills> | 本機 Reel 動畫 | 放送台、影像生成 | MIT | 本機工具 | [評估](evals/第九批-姿勢服裝與3D互動-評估.md) | 路線／圖表（來自今昔） |
| three-agent-skills | — | three.js 規範 | 網站 | MIT | 可用 | [評估](evals/第九批-姿勢服裝與3D互動-評估.md) | 開發用（來自今昔） |
| Blender 程序化建模 skill | — | Python 建模 | 角色庫 | Apache-2.0 | 可用 | [評估](evals/第九批-姿勢服裝與3D互動-評估.md) | 衣服部件（來自今昔） |
| pose-reference-skills | — | 姿勢圖 | — | ギア禁商用 | 不採用 | [評估](evals/第九批-姿勢服裝與3D互動-評估.md) | 含 18+（來自今昔） |
| image-to-sculpt | <https://github.com/gokayfem/image-to-sculpt> | 圖轉雕塑 | — | MIT＋付費 API | 不採用 | [評估](evals/第九批-姿勢服裝與3D互動-評估.md) | 付費、AI 3D（來自今昔） |
| OmniAiLab AI 導演（tomatoparkdao） | <https://github.com/tomatoparkdao/omniailab-ai-director> | 大型導演 Skill（簡中、綁 OmniAiLab 平台）：收劇本→風格鎖定→角色道具母板→分鏡首幀→影片提示詞，每階段確認門；「十一條鐵律」（只寫有什麼、不寫年齡、相鄰鏡景別角度要不同、台詞只放聲音段） | 劇本、影像生成、片場 | MIT（搬內容要保留署名與 MIT 全文） | 已用 | [評估](evals/劇本平台參考工具-評估.md) | 2026-12-05：鐵律改寫成繁中做進劇本平台的提示詞正向寫法與導演 QA 九項；素材命名與版本、表演／情緒欄、布光反查表待辦（來自影視台） |
| frontend-slides（zarazhangrui） | <https://github.com/zarazhangrui/frontend-slides> | 產單檔 HTML 簡報，或把 PowerPoint 轉成網頁簡報 | 放送台、全部 | MIT | 可用 | — | 2026-12-05 收錄；提案、平台介紹簡報可用（來自影視台） |
| diagram-design（cathrynlavery） | <https://github.com/cathrynlavery/diagram-design> | 產品牌一致的圖表，45 種圖型，單檔 HTML＋SVG | 全部 | MIT | 可用 | — | 2026-12-05 收錄；分期流程圖、架構圖可用（來自影視台） |
| LibTV 官方 Skill（libtv-labs） | <https://openclawlaunch.com/zh/libtv> | 用 Python 腳本＋個人金鑰呼叫 LibTV 生成 | 影像生成 | 付費服務（依帳號點數） | 付費選項 | [評估](evals/劇本平台參考工具-評估.md) | 劇本平台第 9d 期本機生成橋可接；只限帳號本人使用（來自影視台） |
| 影像分鏡導演 v2.0（自有 skill） | — | 繁中分鏡導演：Seedance 七段式提示詞、角色 Sheet、動作參考表、導演 QA 與連續性檢查、驗收測試 | 劇本、影像生成 | 自有 skill，不公開 | 已用 | — | 劇本平台 Seedance 提示詞與 QA 的規格來源；檔案在劇本平台專案，不放這裡（來自影視台） |
| story-bible-builder（自有 skill） | — | 訪談後把腳本整理成故事聖經：前提、時間線、時代外觀、導演風格 | 劇本、影像生成 | 自有 skill，不公開 | 借構想 | — | 劇本平台設定庫欄位參考（來自影視台） |
| AI 短片製作流程手冊（使用者提供） | — | 白模運鏡→3D 場景運鏡→AI 影片三階段流程：480p 草稿先行、花點數先報價、構圖跟運鏡參考走、回饋寫成規則、三階段對照片 | 片場、影像生成、放送台、劇本 | 使用者自己的筆記，只借構想 | 借構想 | [評估](evals/AI短片製作流程手冊-評估.md) | 2026-12-05 收錄；原文不公開，只記方法（來自放送台）；劇本平台待做：選段清單、FCPXML 匯出、三階段對照（來自影視台）；參考圖先行、定裝卡正交視圖可餵 Tripo、雲端 Blender 出運鏡片（來自今昔） |

| ratchet | <https://github.com/itsthecsguy/ratchet> | 把 CLAUDE.md／SKILL.md 的硬規則編成規則，Claude Code 動手前就擋；檢查 skill 檔壞連結、過期路徑 | 網站、片場、劇本、放送台、遊戲 | MIT | 待辦 | [評估](evals/地球儀特效與角色工坊-第十批評估.md) | 2026-12-06：之後整理工作環境時裝，擋「私人內容進公開 repo」等（來自今昔） |
| sleepy-character-lab（角色工坊） | <https://github.com/sleepy-zone/sleepy-character-lab> | 參考圖→角色卡→素材庫（髮型／服裝／鞋／姿勢白底圖）→角色圖 | 角色庫、影像生成 | PolyForm Noncommercial（商用另購）；需 DeepSeek Harness＋OpenAI Codex | 借構想 | [評估](evals/地球儀特效與角色工坊-第十批評估.md) | 2026-12-06：借「一張參考圖拆四類白底素材入庫」給人物造型庫與 cast.json（來自今昔） |
