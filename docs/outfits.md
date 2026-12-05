# 3D 年代行人換裝（人物造型庫第一期）

3D 街景、片場、衣櫥頁的人物共用一套「服裝件」積木（`src/shared/outfits.js`），衣服形狀依年代換，不再只換顏色。

## 資料
- `public/data/wardrobe.json` 每位衣櫥人物的 `kit`：性別 `g`、髮型 `hair`、袖子 `arms`（long/short/wide）、腿 `legs`、鞋 `feet`、服裝件 `pieces`（`件名:色位`，色位 t/b/a＝palette 三色、w 白、k 黑或色碼）、路人權重 `w`（0＝只在片場單獨放）。
- `public/data/cast.json` 固定主角的 `kit3d`（髮型、髮色、膚色）與每個自己造型的 `kit`。換穿衣櫥服裝時，衣服照衣櫥人物，髮色膚色照主角。

## 用在哪裡
- 臺南驛、彰化站、現代街景的行人（`createCrowd({ era })`）：依場景年份從衣櫥那一格挑人穿，1970 混戰後與現代。
- 片場「人物」類：**固定主角（3D 換裝）**（依這一鏡年代自動換裝／穿越版／指定年代，可原地走路）、**行人（依年代換裝）**。
- 衣櫥頁 **3D 試衣間**（`?fit=年代格`）與每張卡的「3D 試穿」。

## 服裝件
下身與長衣：及膝裙、長裙、長袍、袴、旗袍、和服、及膝長衫、短衣下擺、背心馬甲、腰帶、和服腰帶、圍裙。
上身配件：大平領、水手領、領帶、蝴蝶結、披肩雲肩、頸上毛巾、斜背書包、後背包、手提包、陽傘。
帽子頭巾：紳士帽、寬簷帽、斗笠、學生帽、大盤帽、棒球帽、瓜皮帽、方巾烏紗、清官暖帽、頭巾、白麻小帽、盔。
髮型：短髮、鮑伯、長髮、馬尾、盤髻、束髮高髻、辮子、雙麻花辮、及肩捲髮、剃頂髮。

## 第二期：Blender 手工素體（已做）
- `tools/blender/figure_base.py`（`pip install bpy`，雲端或本機都能跑）：關節點連線＋Skin 修改器手工捏出男、女素體（每段左右、前後半徑），加頭、鼻、耳、手掌，細分一次再減面到約 950 三角面；11 根骨頭（臀、軀幹、頭、上臂、前臂、大腿、小腿）用 Blender 自動權重蒙皮 → `public/models/figure-m.glb`、`figure-f.glb`（各約 30 KB）。
- `src/shared/figure.js`：大量行人用「骨頭貼圖」在頂點著色器蒙皮（每人一列：11 根骨頭矩陣＋8 個身體分區顏色），所以 220 人仍是十幾個 draw call；手肘、膝蓋會彎。
- 服裝件不變（kit 格式一樣），載入時做**權重傳遞**：上身的件抄最近素體頂點的骨頭權重（領子、背心跟著肩膀動），腰以下的長衣裙子跟臀部（雙腿不會把袍子撕開），帽子頭髮只跟頭；寬袖改成跟前臂動的喇叭袖。
- 素體還沒載到、或 Node 測試時，自動退回第一期積木人。`createCrowd({ figures: false })` 可強制用積木人。

## 第三期：原住民族、現代穿著、動作、舊街景接手（已做）
- **原住民族**：衣櫥第 ① 格開放，阿美（Pangcah）、泰雅、排灣、布農男女盛裝各一（`people` 欄標族名）。新服裝件：頭帶、羽冠、花環、珠串、斜背小袋（情人袋、檳榔袋）、胸前橫紋、裙襬飾帶、腰裙；`arms: 'bare'` 無袖。信心度 C：依族群常見盛裝特徵概括，部落、年齡階層、身分差異大，之後用博物館典藏與族人提供的正裝、日常照片校正。原住民族盛裝不會混進街上年代路人。
- **現代穿著**：`MODERN_KITS` 加上西裝上班族、套裝、高中制服男女、洋裝、戴漁夫帽阿伯、提菜籃阿嬤、外送員、撐遮陽傘、小孩（kit 可帶自己的 `palette`）。
- **動作** `kit.act`（`ACTS`）：`umbrella` 撐傘、`pole` 挑扁擔、`basket` 提籃；道具自動加上（`piecesOf`、`actColor` 指定顏色），拿東西的那隻手固定姿勢、另一手照常擺。衣櫥新增「挑擔小販」（日治初期）、「提菜籃的主婦」（戰後）。
- **下雨撐傘**：`setCrowdWeather('rain')` 後，跟著天氣的行人群（`followWeather`，預設是）七成撐傘，舊年代油紙傘、現代各色雨傘；臺南驛／彰化／基隆（station-engine）、全臺街景、首頁舊街景換天氣時都會通知。
- **舊街景接手**（`src/shared/legacy-crowd.js`）：首頁舊引擎（`public/app.js`，three r160）先 `useThree(window.THREE)`，`outfits／figure／crowd` 改用 `src/shared/three-ns.js` 的可換 three；`public/pedestrians.js` 的路線（臺中驛三處、彰化、臺北車站、高雄）與 `public/era-scene.js` 的 `crowd` 圖項（大稻埕、臺北城年代人群）排進佇列，載入後舊人形／色塊收起，換成依年代穿衣、會走路的素體行人；昔世界切年代時重新挑衣服。人多（40 人以上）的年代人群不投影以省效能。

![原住民族四族](outfits/indigenous-four-peoples.jpg)
![挑擔、提籃](outfits/acts-pole-basket.jpg)
![臺南驛 1936 雨天油紙傘](outfits/rain-tainan-1936.jpg)
![臺南驛 2026 雨天](outfits/rain-tainan-2026.jpg)
![大稻埕 1923 舊引擎換裝行人](outfits/legacy-dadaocheng-1923.jpg)
![大稻埕 1884](outfits/legacy-dadaocheng-1884.jpg)

## 分期
1. **積木服裝件＋共用衣櫥資料**（本期）。
2. **Blender 手工低面數素體＋綁骨、權重傳遞到每件衣服**（已做，見上）。
3. 更多服裝與動作：原住民族分族、戰後到現代多樣穿著；挑擔、撐傘、提籃；舊引擎場景（臺中、臺北、大稻埕）改用同一套（已做，見上；牽小孩留到之後）。
4. 紙娃娃自訂換裝：片場、遊戲裡自己挑件與配色，存成角色配方。

![素體八個年代](outfits/figure-eight-eras.jpg)
![第一期積木八個年代](outfits/fitting-eight-eras.jpg)
![臺南驛三年代](outfits/tainan-three-eras.jpg)
![片場小臺](outfits/studio-xiaotai-eras.jpg)
