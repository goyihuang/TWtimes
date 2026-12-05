# Claude 環境可用的連接器與 Skills

這是在 Claude 專案裡已經連上、可以直接叫用的服務（不是外部參考）。付費生成（可靈、Higgsfield、Suno、Tripo）會花點數：先列清單與估價，經使用者同意才生成。

| 名稱 | 類型 | 能做什麼 | 方案 | 適用產線 | 建議用途 |
|---|---|---|---|---|---|
| 可靈 Kling（kling-ai 三個 skill＋MCP） | 連接器＋Skill | 文生圖、圖生圖、文生影片、圖生影片、動作控制、全能參考、角色主體 Elements | 付費點數 | 片場、影像生成、角色庫、放送台 | Reel、MV、AI 短片；Elements 鎖角色一致 |
| Higgsfield | 連接器 | 生圖、生影片、音訊、3D 生成、3D 場景搭建、剪輯室、畫布、AI 網紅、網站／小遊戲發布、TikTok | 付費點數 | 片場、影像生成、遊戲、角色庫、放送台 | 剪輯室可當剪輯產線；3D 場景搭建可試鏡頭角度 |
| Suno | 連接器 | 作曲、歌詞對位、分軌、MIDI、語音、音效、視覺與 MV 組裝 | 付費訂閱（訂閱期作品可商用） | 放送台、片場、影像生成 | MV、短片配樂、旁白 |
| Tripo Studio（tripo-studio-mcp skill） | 連接器＋Skill | 文字／圖片轉 3D、貼圖、分件、綁骨、動作、低面數、匯出 | 付費點數（約 25 點／件） | 角色庫、遊戲、影像生成 | 角色草模與綁骨；AI 模型不上網站 |
| MotionSites | 連接器 | 設計庫、現成 HTML、背景影片、頁面規劃 | 會員方案 | 網站、放送台 | 影片頁、短劇頁、委託頁版面 |
| Google 文件／雲端硬碟／試算表／簡報 | 連接器 | 讀寫 Google 檔案 | 帳號 | 全部 | 企劃、清單、簡報交付 |
| Claude Docs／Artifacts | 連接器 | 可共編文件、分享頁、簡報、資料頁 | — | 全部 | 企劃書、總表、分享頁 |
| Claude in Chrome／內建瀏覽器／電腦操作 | 連接器 | 操作使用者瀏覽器與電腦（排程後台、YT Studio、本機素材） | — | 放送台、網站 | 排程貼文、改 YT 標題、讀素材 |
| GitHub（gh） | 連接器 | goyihuang/twtimes 開分支、PR、Issues | — | 網站 | 今昔街影開發 |
| taipei-300-years-bible | Skill | 《一天走過台北三百年》故事聖經：角色、場景、分鏡、提示詞 | 自有 skill | 劇本、影像生成、片場 | 劇本產線第一個實際作品 |
| ccd | Skill | 參考圖反推／改寫成完整中文生圖提示詞 | — | 影像生成、放送台 | 預設人物風格固定（暗背景直閃），用前要指定風格 |
| unity:using-unity | Skill | Unity 全套技能索引 | — | 遊戲 | 遊戲 APP 若選 Unity |
| unreal-engine（unreal-mcp 等三個） | Skill | 在 Unreal 編輯器操作關卡、藍圖、Sequencer | — | 遊戲、片場 | 遊戲或電影級片場若選 Unreal |
| skill-creator | Skill | 把重複流程做成新 skill | — | 全部 | 例：今昔 Reel 製作流程技能化 |
| docs／docx／pdf／pptx／xlsx | Skill | 文件、Word、PDF、簡報、試算表 | — | 全部 | 提案、補助申請、劇本匯出 |
| dataviz | Skill | 圖表與儀表板 | — | 放送台、網站 | 粉專成效、網站數字卡 |
| deep-research | Skill | 多來源深度研究報告 | — | 全部 | 史料考證、市場調查 |
| code-review／simplify／security-review／run | Skill | 程式審查、精簡、資安、啟動驗證 | — | 網站、遊戲 | 開發品質 |
| loop／排程 | Skill | 定時重複任務 | — | 放送台、網站 | 每日 YT 同步、定期檢查 |
| artifact-emulator | Skill | 預覽分享頁實際樣子 | — | 全部 | 交付前檢查 |
