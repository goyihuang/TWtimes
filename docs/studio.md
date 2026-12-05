# 今昔片場（studio.html）

獨立的搭景工具＋虛擬攝影棚。從臺灣各年代建物庫挑建物擺出場景，設定攝影機、運鏡、天氣日夜，錄成影片或帶去 Blender／Unreal。

入口：`studio.html`（首頁上方「片場」）。網址參數：`?set=place%3Dtainan&era=1936&theme=&cam=px,py,pz,tx,ty,tz&mm=&t=&w=` 把 3D 景點整個搬進來當底景（3D 場景「片場工具」的「帶進片場拍攝」產生）、`?template=showa|qing|now|blank` 開範本、`?asset=<圖項 id>` 開啟時放入一個建物（給其他 3D 場景做「帶進片場」連結用）、`?view=shot` 直接透過鏡頭看、`#s=…` 開啟別人分享的搭景（上方「分享網址」產生）。

「環境」分頁的「自動街景（依鄰接）」：相鄰街屋騎樓自動接齊、門前長出緣石與路燈，站房前面空著就自動鋪廣場（`src/studio/adjacency.js`，詳見 [wonders.md](wonders.md)）。

## 程式

| 檔案 | 內容 |
| --- | --- |
| `src/studio/catalog.js` | 建物庫登記。每筆 `{ id, name, cat, era, year, note, credit, origin, params, build | glb }`。`params` 會自動長出右側欄位。 |
| `src/studio/legacy.js` | 載入 `public/` 的街景建物腳本（shophouse、landmark、taipei-station、pedestrians、era-scene），把 npm 版 three 傳進去，蓋出的物件可與片場一起渲染、匯出。 |
| `src/studio/doc.js` | 場景檔格式（`twtimes-studio` v2，多鏡頭；v1 自動升級）、讀檔檢查、復原／重做。 |
| `src/studio/shot.js` | 鏡頭數學：焦距↔視角（全片幅 36 mm）、關鍵影格 Catmull-Rom 路徑、運鏡範本、景別。純函式。 |
| `src/studio/env.js` | 天空、太陽陰影、時刻、天氣（晴陰雨霧揚塵）、夜間路燈、鏡頭後製（景深、年代調色 LUT、暗角、顆粒）。 |
| `src/studio/templates.js` | 範本場景。 |
| `src/studio/main.js` | 編輯器介面、雙視角渲染、時間軸、錄影與匯出。 |
| `src/studio/adjacency.js` | 自動街景：依鄰接補騎樓、緣石、路燈、站前廣場（純函式）。 |

座標：公尺，+Y 上、+X 東、+Z 南。圖項正面朝本地 +Z，底面在 y=0。

## 加新建物

在 `ASSETS` 加一筆，或執行時呼叫 `registerAsset()`：

```js
{ id: 'temple', name: '三川殿', cat: 'landmark', era: ['qing', 'japan'], year: '1800s', note: '…',
  origin: { href: './?place=…', label: '原址 3D 場景' },        // 選填：連回 3D 場景
  params: { width: { type: 'range', min: 8, max: 30, step: 1, def: 14, label: '面寬', unit: 'm' } },
  build: (T, p, ctx) => group }                                   // 或 glb: 'models/xxx.glb'
```

GLB 會自動置中、貼地。`ctx.kit` 是年代場景（era-scene.js）的圖項建構器，可直接用 `ctx.kit.add(group, { type: 'tree', at: [0, 0] })`。有夜燈的物件在 `userData.nightLight = { light, glow, power }`；會動的物件在 `userData.animate = t => …`（播放鏡頭時收到鏡頭時間，錄影時動作與運鏡同步）。

## 輸出

- 拍照：PNG，720p–4K，依畫幅比例，右下角蓋出處。
- 錄影：從第 0 秒播到最後一格，即時錄 CAM A（MediaRecorder；支援就錄 MP4，否則 WebM）。
- 場景 GLB：所有物件＋地面＋攝影機，`asset.copyright` 寫入出處。
- 鏡頭軌跡：`.chan`（每格 `frame tx ty tz rx ry rz vfov`，24 fps，Blender「Import Nuke chan」、Nuke、AE 可讀）與 JSON。座標與 GLB 一致。

## 測試

`node tests/studio.test.mjs`（已加進 `npm test`）：鏡頭數學、場景檔、建物庫每筆的參數與 GLB 檔、範本。

## 已知限制

- 錄影是即時錄，電腦慢會掉格；之後可改 WebCodecs 逐格編碼。
- 高雄車站、臺南現代站前等需要街區地圖資料的建物還沒放進建物庫。
- 建物庫的真實建物另有身分表 `public/data/buildings.json`，給建物檢視器用（見 docs/buildings.md）；加模型後記得補一筆並重產縮圖。
- 景深是 three.js BokehPass，近似效果，非物理鏡頭。

## 用說的搭景（`src/studio/director.js`）

畫面下方的指令列：打字（按 `/`）或按住 `T`／麥克風說話，例如「左邊放一排日治街屋，在車站旁邊停兩台公車，改成黃昏下雨」「鏡頭推軌 10 秒」「刪掉所有人力車」。構想借自 CineMap（cinemap.studio）「說『放一座燈塔』」，做法是自己寫的。

- **全在瀏覽器裡、不連網、不需要 API 金鑰**：`parseCommand(text)` 用規則把中文拆成動作（放、刪、天氣、時刻、地面、調色、運鏡、焦距、範本、復原），`applyOps(doc, ops, { frame })` 依目前畫面中心與看的方向決定「左邊／右邊／遠處／兩側／在 X 旁邊」的位置，避開已經放的東西。
- **只放建物庫裡有的零件**（`NOUNS` 名詞表，依年代挑版本：說「現代的臺北車站」放第五代、「清代東門」放清代城樓）。建物庫沒有的常見建物（燈塔、廟、學校、倉庫、船…，`STAND_INS`）先放量體替身並保留名字，日後有正式模型再換。
- 語音用瀏覽器內建 Web Speech API（`zh-TW`；Chrome、Edge、Safari 可用，Firefox 不行）。
- 加新名詞：在 `NOUNS` 加一列 `[正規式, 圖項 id 或依年代挑的函式, 顯示名稱, 預設參數]`，`tests/director.test.mjs` 會檢查每個名詞都對得到建物庫。
- `window.studio.say('…')` 可從主控台或自動化測試下指令。

### 本機 AI 解讀（`src/studio/director-ai.js`，選用）

規則聽不懂的自由說法，可以交給在使用者自己瀏覽器裡跑的小模型改寫成標準指令，再交回規則解析器執行。

- 免費、免金鑰、不連 AI 伺服器：WebLLM（`@mlc-ai/web-llm`，Apache-2.0）在 WebGPU 上跑 Qwen2.5-1.5B-Instruct（Apache-2.0）。第一次按指令列的「AI」會詢問並下載約 1 GB 模型，之後存在瀏覽器快取；瀏覽器沒有 WebGPU 就不顯示按鈕。
- 模型只輸出 `{"commands":[…]}` 指令句（`cleanCommands` 清理），不能直接改場景，所以只會放建物庫裡有的東西。
- 沒採用 Chrome 內建 Prompt API：目前不支援中文；也沒採用雲端 API：要金鑰與付費。

## 場景底景：把 3D 景點整個搬進片場（`src/studio/set-scene.js`、`src/shared/set-bake.js`）

上方「場景底景」或「環境」分頁：選一個 3D 今昔景點（臺中驛、綠川、第一市場、彰化、臺北車站、臺南驛前、安平、高雄）或 101 處現代街景，再挑年代與節日換裝，整個場景（建物、街道、行人、節日燈籠）就變成片場的地面與背景，可以在上面繼續擺建物、設計鏡頭。3D 場景右側「片場工具」的「帶進片場拍攝」會連同目前的年代、鏡位、時刻、天氣一起帶過來。

- 做法：片場開一個隱藏的同源 iframe 載入景點頁（`?place=…&embed=set&theme=`），等共用面板掛上 `window.twBakeSet`（`scene-panel.js`），切到年代、套上節日換裝後，用 GLTFExporter 把看得到的模型烘成 GLB。全在瀏覽器裡、不需要伺服器或付費服務。
- 根節點：`api.exportRoot()`（臺南、安平、現代街景）；首頁舊引擎（`app.js`，舊版 three）用 `streetAtlas.currentWorld`。舊版 three 物件沒有 `pivot` 欄位，匯出期間補 `null`；`userData`（舊引擎在這裡掛整張街區地圖，臺中驛會多 60 MB）整個略過。光源、文字標籤、煙火點雲不帶。
- 快取：GLB 存在瀏覽器 IndexedDB（`twtimes-sets`，最多 8 份），key＝景點＋年代＋節日＋烘焙版本（`BAKE_VERSION`，烘法改了就加一）。場景檔只記 `set: { src, name, era, year, eraName, theme, eras, credits }`，分享網址打開時對方的瀏覽器自己再烘一次。
- 進片場後：光源拿掉、改由片場的太陽與天氣照明；會發光的材質（窗、招牌、燈籠）跟著片場的日夜與「夜間點亮路燈」開關；片場的地面與格線隱藏。出處（OSM 等）自動加進照片、影片與 GLB。
- 大小與時間：臺中驛當代約 20 MB、臺南驛前約 5 MB、安平約 2 MB；第一次烘約 5–20 秒。
- 不能當底景：全臺立體地景（圖磚串流、範圍太大）、圓山（引擎沒有可匯出的根節點）。年代帶 `goto`（在別的引擎）的不列出。

## 分鏡表（多鏡頭，場景檔 v2）

時間軸上方一排鏡頭卡就是這部片的分鏡表。一個場景檔可以有很多鏡（最多 40），每鏡有自己的關鍵影格、焦距、光圈、運鏡，以及「畫面氣氛」：時刻、天氣、霧、調色、底景年代。

- 操作：「＋ 新鏡頭」（N）從目前鏡位開新的一鏡（沿用目前氣氛）、「複製」連運鏡一起複製、拖曳卡片排序、點卡片或按 `,` `.` 切換；「▶▶ 全片」（P）照順序一鏡接一鏡播放（硬切）。鏡頭分頁可改鏡頭名稱與分鏡說明。
- 畫幅全片一致（改一鏡就全部改），這樣全片才能錄成同一支影片。
- 輸出：有兩鏡以上時「錄哪些鏡頭」可選全片連播或只錄目前這一鏡。逐格算圖會先把各鏡用到的底景年代都烘好，算圖途中換鏡不必等；即時錄影換年代時會頓一下，建議用逐格算圖。
- 格式：`shots:[{ id, name, note, look:{hour,weather,fog,lut,lutAmt,era}, aspect, focal, fstop, focus, ease, lapseTo, keys, cam }]`、`active`。記憶體裡 `doc.shot` 永遠指向 `doc.shots[doc.active]`，所以原本只看 `doc.shot` 的程式（用說的搭景、運鏡、錄影）不用改；存檔與分享網址只寫 `shots`（`plain()`）。復原、用說的搭景這類會複製整份場景的地方，換回來後呼叫 `bindDoc()` 重新綁定。
- 切換鏡頭時，目前的氣氛記回 `look`，下一鏡的 `look` 換進 `doc.env`；`look.era` 跟底景年代不同就換底景（IndexedDB 有快取就很快）。
- 縮圖：用該鏡第一格在小 render target 拍（沒有後製，只為認得出是哪一鏡），不存檔。
- 測試：`tests/studio-shots.test.mjs`。

## 剪輯時間軸（`src/studio/edit.js`、`src/studio/compose.js`）

分鏡表下方的「剪輯」列把各鏡排成整部片，錄影選「全片」就照這條時間軸輸出。

- **裁頭尾**：每鏡 `in`／`out`（鏡頭自己的秒數，`out: null`＝到最後一格）。在時間軸拖片段左右邊緣，或在「鏡頭」分頁填入點／出點。
- **轉場**：每鏡 `trans: { kind, dur }`＝從上一鏡切進來的方式（`TRANSITIONS`）：溶接、黑場、白閃、甩鏡、定格、網點溶解、像素化、光圈。第一鏡只能黑場／白閃（從黑或白亮出來）。
- **鏡頭不重疊**：每一刻只算一個鏡頭的 3D 畫面。轉場用上一鏡最後一格的定格畫面在 2D 畫布合成（`createComposer().cut()`），所以兩鏡不同年代底景也能溶接，不必同時載入兩個場景。定格會在兩鏡之間多停 `dur` 秒（3D 畫面停在上一鏡出點，褪成老照片）。黑場／白閃一半在上一鏡尾、一半在下一鏡頭。
- **字幕**：`doc.subs: [{ id, t0, t1, text, style }]`，時間是全片時間；樣式 `bottom` 底部字幕、`title` 置中大標題、`caption` 左下地點年代牌。淡入淡出 0.25 秒，直式畫面字會照短邊放大。可匯出／匯入 SRT（`toSRT`、`fromSRT`）。
- **預覽＝輸出**：全片模式（按「▶▶ 全片」或點時間軸）時，畫面上疊一張 `#filmFx` 畫布，用跟錄影同一個合成器（3D 畫面 → 轉場 → 字幕 → 出處）。跳到轉場中間時會先算一張上一鏡最後一格當定格畫面。
- **時間計算**：`timeline(doc)` → `{ segs, total }`；`locate(tl, t)` → `{ k, shotT, fx }`。逐格算圖每格用 `locate` 決定換鏡，換年代前先把底景烘好。
- 測試：`tests/studio-edit.test.mjs`。

## 聲音（`src/studio/audio.js`）

剪輯列的「♪ 聲音」：全片音軌＝環境音＋音效＋（選用）配樂，全片預覽與錄影用同一條（先用 OfflineAudioContext 一次算好整部片）。構想借自 make-the-film（Apache-2.0）「依時間表程式合成同步音效」，程式自己寫。

- **環境音**（`bedsFor`）：依每鏡的年代（底景年份，沒有就看調色）、天氣、時刻自動配：雨聲、風聲、鳥叫、蟬鳴（夏日正午晴天）、蟲鳴（夜）、人聲、市集叫賣（清代日治白天）、車流（現代）。跨鏡 0.4 秒交叉淡入淡出。
- **音效**：日治街上人力車鈴、現代機車、場景有車站就有火車汽笛（位置用固定種子亂數，每次一樣）；轉場音效：甩鏡風聲、定格快門、黑場低鳴、白閃鈴音、網點溶解等像素音。
- **全部程式合成**（噪音＋濾波＋振盪器），沒有任何音效檔，沒有授權問題。
- **配樂**：使用者自己選音樂檔，只存在這台電腦的瀏覽器 IndexedDB（`twtimes-music`），場景檔只記檔名；分享網址打開的人聽不到配樂。可調音量、淡入淡出、從第幾秒開始、重複播放；底部字幕（旁白）期間自動壓低到 35%。
- **錄進影片**：逐格算圖時音軌跟著畫面每格交錯寫進 MP4（`openEncoder({ audio })`），編碼優先 AAC、不行用 Opus；即時錄影把預覽音軌接進 MediaRecorder 串流。
- **成品檢查**：逐格算圖完成後自動跳出，用 mediabunny 把 MP4 讀回來檢查長度、有沒有聲音，加上開頭／每個接點／結尾的縮圖表與全黑偵測，以及節奏提醒（超過 8 秒又沒字幕的鏡頭）。借鏡 make-the-film 的成品檢查與 manifest 的節奏檢查。
- **草稿**：解析度選 960 px（草稿）先快速看節奏，確定後再出 1920 px 正片。
- 測試：`tests/studio-audio.test.mjs`。

## 運鏡詞表與 AI 影片提示詞（`src/studio/camera-vocab.js`）

- **運鏡選單分類**（借鏡 Motion Prompt，MIT，分類與「先選詞、AI 照做」的做法；句子自己寫）：空拍 8 種；鏡頭移動：推軌、拉遠、橫移、搖攝、直搖、升降、環繞、變焦推近、希區柯克變焦；拍攝風格與時間：手持、縮時、定鏡。新運鏡在 `shot.js makeMove`：希區柯克變焦往後退同時拉長焦距（焦距／距離比固定，主體一樣大）；手持每 0.5 秒一格固定晃動（每次算都一樣）；縮時定鏡、自動設 `lapseTo`（`lapseEnd`：白天推到入夜等，不跨午夜）。
- **運鏡代號**：套用運鏡會記在每鏡 `shot.move`（場景檔欄位）；沒有記的鏡頭由 `inferMove` 從關鍵影格推測。
- **共用詞表**：`CAMERA_MOVES`（代號 → 中文、英文、給 AI 的英文句子、中文句子）與 `TRANSITION_WORDS`。輸出面板「運鏡詞表 JSON」下載 `format: twtimes-camera-vocab`，劇本工具 shot.json 的 `camera.move` 用同一套代號。
- **AI 影片提示詞**（`shotPrompt`）：鏡頭面板「✦ 複製 AI 影片提示詞」或輸出面板，依景別、地點、年代、時刻天氣、運鏡、焦距光圈、畫幅秒數、分鏡說明寫成中英文兩份；進場轉場另起一行當剪接備註。輸出面板「全片提示詞 .txt」照剪輯順序列出每一鏡。
- **匹配剪接**（轉場 `match`）：本身是硬切、不佔時間；選它時把這一鏡整段平移、焦距等比縮放，讓入點構圖正好等於上一鏡出點（`edit.js matchKeys`），同構圖一剪換年代。
- 用說的搭景認得：希區柯克／眩暈鏡頭、縮時／一整天、手持／晃動、直搖／往上搖、變焦。
- 測試：`tests/studio-camera.test.mjs`。

## 作品分享頁（`src/studio/share.js`）

- **分享作品**（頁首「分享網址」）：整份場景壓縮在網址 `#s=` 後面，不經過伺服器、你的配樂不會放進去。對話框給兩種連結：
  - **觀看連結** `studio.html?watch=1#s=…`：作品分享頁。打開只有畫面（片場工具全部收起來），先看到片名、地點年代、鏡數與片長、▶ 播放；點畫面或空白鍵暫停；播完出現「再看一次／在片場打開，改一改／分享／我也要做一支」。觀看模式不能改作品，也不會覆蓋這台電腦上自己的片場存檔。免費版的網址浮水印照樣在畫面上。
  - **編輯連結** `studio.html#s=…`：原本的分享網址，打開就是同一個搭景與鏡頭，可以接著改。
- **分享到**：Facebook、Threads、LINE、X 的分享視窗（`shareTargets`），手機另有系統分享選單。分享文字（`shareText`）＝片名＋地點＋年代。
- **分享圖**：1600 × 900，剪輯列目前時間的畫面，下方說明條寫片名、年代、地點、鏡數片長、出處與網址（共用 `src/shared/share-card.js`）。社群抓不到 `#` 後面的作品內容，連結預覽只會是片場首頁，所以貼文先放分享圖再附觀看連結。
- **網址太長提醒**（`linkCheck`）：超過約 8 KB 提醒可能被截斷，超過約 30 KB 建議改傳場景檔或影片。
- 測試：`tests/studio-share.test.mjs`。

## 建造短片：五幕模板、計數器、像素風（`src/studio/build.js`）

借鏡 manifest（MIT, Kaivenofficial）的五幕公式與「一份時間表驅動畫面、計數器、音效」，程式自己寫。

- **建造鏡**（鏡頭面板「建造鏡」，場景檔 `shot.build`）：播到這一鏡時，底景與物件照 `era-grow.js` 的波紋從注視點往外一棟棟長出來（鏡頭前 85% 長完、最後留一點時間看全貌）。貼地的地面、道路（高不到 0.5 m）不跟著長，一直都在。
- **單一時間表**（`buildSchedule`）：每棟（高 2.5 m 以上）到波紋中心的距離 → 用與著色器相同的公式二分搜尋長完的秒數。右上角計數器（`countAt`）、每棟落地的「叮」聲（`buildHits`，最多 36 聲）、拍前檢查都讀這一份，畫面、數字、聲音永遠對得上。
- **五幕模板**（鏡頭面板「用目前場景排五幕建造短片」，`fiveActs`）：一 輸入（正上方俯視＋片頭標題）→ 二 建造（環繞上升、長出＋計數）→ 三 開關（縮時到入夜，匹配剪接接上一鏡最後一格）→ 四 俯衝 → 五 結尾（拉高遠離＋片尾真數字：建物件數、距今幾年），共 24 秒。片尾數字全部來自場景資料。
- **拍前節奏檢查**（輸出面板，`pacingCheck`；也併進成品檢查）：開頭 1.5 秒內有動作或標題、大約每 3 秒有新東西（換鏡、字幕、計數、運鏡）、計數器不要停超過 1 秒、片尾數字要在場景資料裡找得到。
- **每鏡角色**（鏡頭面板「人物」，場景檔 `shot.cast`，最多 4 位）：從臺灣年代衣櫥 `data/wardrobe.json` 選時代人物，配方（臉、服裝、姿勢）自動加進這一鏡的 AI 影片提示詞「Characters／人物」一行，讓 AI 短片同一角色前後一致。
- **像素風**（輸出面板，`doc.brand.pixel`：關／細／中／粗）：每格取出現最多的顏色（多數決，不是平均；借 agent-sprite-forge 的構想自己重寫），放大時不平滑，邊緣乾淨。預覽、錄影、照片都套；定格轉場不套。
- 測試：`tests/studio-build.test.mjs`。

## 主版＋副版（`src/studio/reel.js`）

今昔影片以 **16:9 橫式為主版**（網站、FB 貼文、YouTube；新片場預設 16:9），同一份剪輯可一鍵另出 **9:16 直式副版**（IG、限動、Reels、Shorts）或 **1:1 方形**，不必重剪。

- **切換**：輸出面板「版本」。切到副版時 `doc.shots` 暫時換成重新構圖的複本（`variantShots`），原本的鏡頭存在 `variant.saved`；副版預覽中改鏡頭不進復原、不存檔，存檔與分享網址一律用主版。剪輯列會出現紅色「副版預覽中 · 回主版」。
- **自動重新構圖**（`reframeShot`）：每鏡每格看的目標點不動，只重算焦距。鬆緊三段：寬（焦距不變，片場感光片長邊固定 36 mm，所以直式上下看得多）、平衡（建議，16:9→9:16 約 ×1.33）、緊（等同裁主版正中間，×1.78）。
- **安全區**（`SAFE_ZONES`，約略值）：IG Reels／限動、FB Reels、YouTube Shorts、TikTok 上下左右會被帳號名、說明、按鈕蓋住的範圍。預覽時畫成紅色區（不會錄進去），字幕、片頭片尾、浮水印自動避開。
- **片頭片尾**（`doc.brand`）：片頭標題＋副標在開頭 `titleSec` 秒（下半壓暗、左下大標），片尾字＋小字在最後 `endSec` 秒（畫面變暗、置中）；疊在畫面上，不加長影片；沒填字就不出現。主版副版共用。
- **浮水印**：左上角「今昔時空 twtimes.pages.dev」，預設開、可關（照片、單鏡錄影也會蓋）。
- **封面圖**：剪輯列目前時間的畫面＋片頭標題，PNG，主版副版各拍一張（檔名帶「-直式」「-方形」）。
- 測試：`tests/studio-reel.test.mjs`。

## 劇本鏡頭包（`src/studio/shot-package.js`）

跟劇本工具 twscript 對接（格式見 twscript 的鏡頭包說明）。

- **劇本 → 片場（網址）**：`studio.html?set=place%3Dtaipei&era=1901&year=1901&t=17.5&w=clear&mm=35&move=dolly&aspect=16:9&sec=15&shot=SC07-01&view=shot`。`era` 可以是景點的年代 id，也可以只是年份：對不上 id 時找「不晚於該年的最後一個年代」（`matchEra`）。`move` 用運鏡選單的代號（一般運鏡或空拍），`sec` 1–120 秒，`shot` 是鏡號（變成鏡頭名稱），`t`／`w` 時刻天氣，`mm` 焦距。
- **劇本 → 片場（檔案）**：「開啟」選一個或多個 `shot.json`（`format: "twscript-shot"`），每個變成分鏡表的一鏡，帶鏡號、標題、動作說明（備註）、運鏡、焦距、畫幅、秒數、時刻天氣；第一個有景點的鏡頭決定底景。
- **片場 → 劇本**：輸出面板「給劇本工具（鏡頭包）」→ 下載 `<鏡號>-set.zip`，內含 `<鏡號>/set/first-frame.png`（入點那一格的乾淨畫面）、`depth.png`（反比深度，近白遠黑，與 MiDaS／ControlNet depth 同方向；近／遠先低解析度量畫面距離取 10%／98% 分位）、`pose.png`（目前全黑，等角色系統）、`camera-path.json`（`format: twtimes-camera-path`，24 fps 每格 pos／target／quat／焦距／垂直視角／roll，公尺、+Y 上 +X 東 +Z 南，與片場 GLB 一致）。
- 測試：`tests/studio-shotpkg.test.mjs`。

### 片場直連（劇本 ⇄ 片場不必下載 zip）

- **傳回劇本**：劇本工具用 `window.open` 開「在片場開這一鏡」，網址多帶 `reply=<一次性代碼>&reply_to=<劇本網站來源>`（`replyTarget`）。這樣開的片場，頁首多一顆「↩ 傳回劇本」（輸出面板「給劇本工具」也有）：算出跟 `<鏡號>-set.zip` 一樣的檔案，用 `postMessage` 把 zip（Blob）丟回開它的劇本分頁（`replyMessage`，`format: twtimes-set-reply`）。劇本收下後回 `format: twscript-set-ack`；4 秒沒回（劇本分頁關了、不是從劇本開的）就改成下載 zip。
- **為什麼用 postMessage**：檔案在同一台電腦的兩個分頁之間傳，不經過伺服器，所以劇本網站前面的 Cloudflare Access 登入不會擋（跨站 fetch 會被 Access 擋下）。只傳給 `REPLY_ORIGINS` 名單內的網站：`https://twscript.pages.dev`、預覽網址 `https://*.twscript.pages.dev`、本機 `http://localhost`／`127.0.0.1`。
- **公開資料給劇本工具讀**：`public/_headers` 讓 `/data/*` 回 `Access-Control-Allow-Origin: *`（只讀、不帶 cookie）。劇本工具執行時直接讀 `data/wardrobe.json`（衣櫥）、`data/studio-places.json`（能當底景的景點與年份）、`data/camera-vocab.json`（運鏡詞表）。後兩個由 `node tools/studio/feeds.mjs` 從 `scene-registry.json` 與 `camera-vocab.js` 產生；改了景點登記或詞表要重跑，`tests/studio-feeds.test.mjs` 會檢查有沒有同步。

## 一鍵運鏡與空拍航線（`src/studio/shot.js`）

「鏡頭」分頁的「一鍵運鏡」：選主體（鏡頭注視點、選取的物件、編輯視角中心），點一下就算出整段鏡頭並播放。距離、高度依主體大小自動估，可再拉滑桿。

- 空拍 `makeDrone(kind, { center, from }, { seconds, radius, height })`：環繞拉升、揭幕上升、飛越、俯衝推進、螺旋下降、正上方俯視、拉高遠離、低空弧線（`DRONES`）。從目前攝影機那一側開始，等速播放（`ease: 'linear'`）。
- 地面：原本的推軌、拉遠、橫移、升降、環繞、搖攝、定鏡（`makeMove`），移動距離是「距離」滑桿的四分之一。
- 空拍航線 `flightPath(points, { height, speed, look, target, rise })`：按「✈ 規劃空拍航線」切到俯視圖，在畫面上點出航點（點在屋頂、廣場都可以；右鍵或 Backspace 刪最後一點、Enter 完成、Esc 取消），設定高度、速度、鏡頭朝向（看前進方向／一直看著目標／垂直俯拍）、是否從地面起飛，時間依距離自動分配成等速飛行。
- 用說的：「空拍環繞 15 秒」「鏡頭飛越車站」「無人機俯衝」「正上方俯視」「拉高遠離」都會用空拍版（`director.js` 的 `DRONE_MOVES`）。
- 測試：`tests/studio-set.test.mjs`。
