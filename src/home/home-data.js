// 首頁的兩份清單（純資料，Node 可測：tests/home.test.mjs）。新功能上線時在 DOORS 加一行，首頁就有入口。
import { TERMS } from '../shared/terms.js';

/** 時光之窗輪播：每組是同一個鏡位的「昔」「今」兩張圖（compare.json 的 real，已對齊 3D 鏡位） */
export const WINDOWS = [
  { scene: 'tainan-station', name: '臺南驛前', href: './?place=tainan', a: ['1920', 'compare/tainan-station/real/1920-front.jpg'], b: ['2026', 'compare/tainan-station/real/2026-front.jpg'], credit: '可靈 Kling' },
  { scene: 'taichung-station', name: '臺中驛前', href: './?place=station', a: ['1930', 'compare/taichung-station/real/1930-plaza.jpg'], b: ['2025', 'compare/taichung-station/real/2025-plaza.jpg'], credit: '即夢 Seedream' },
  { scene: 'tainan-station', name: '臺南驛前', href: './?place=tainan', a: ['1936', 'compare/tainan-station/real/1936-front.jpg'], b: ['1970', 'compare/tainan-station/real/1970-front.jpg'], credit: '可靈 Kling' },
  { scene: 'taichung-station', name: '臺中驛前', href: './?place=station', a: ['1960', 'compare/taichung-station/real/1960-plaza.jpg'], b: ['2017', 'compare/taichung-station/real/2017-plaza.jpg'], credit: '即夢 Seedream' },
];

/** 四扇門：全站功能依「想做什麼」分組（新功能加在這裡，首頁就有入口） */
export const DOORS = [
  { id: 'walk', icon: 'M12 3 3 8v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8', title: '逛街景', en: 'WANDER', lede: '走進 3D 街道，拖時間軸看同一個地方百年變化。', img: 'thumbs/dadaocheng.jpg', links: [
    ['./?place=tainan', TERMS.scene3d, '自建多年代 3D 場景，環繞、步行、飛行'],
    ['./?place=tw', '島嶼全景', '立體臺灣地景，疊寺廟、文資與歷史圖層'],
    ['#hm-places', '去哪走走', `今昔景點與${TERMS.street}，依地區挑一處`],
    ['./map.html', '平面地圖', '輕量版地圖，手機也順'],
  ] },
  { id: 'read', icon: 'M3 4h7l2 2 2-2h7v15h-7l-2 2-2-2H3zM12 6v14', title: '讀歷史', en: 'READ', lede: '圖文故事、捲動專題與圖鑑，看懂每個年代為什麼長這樣。', img: 'thumbs/taipei-basin.jpg', links: [
    ['./chronicle.html', '臺灣年代記', '從史前到今天，每則可跳進 3D'],
    ['./story.html?id=tainan-station', '捲動故事', '往下捲，從高空降到站前穿越年代'],
    ['./zukan.html', '圖鑑', '建物、服飾、今昔對照，看過會點亮'],
    ['./buildlog.html', '建造日誌', '地標從方塊一路升級的過程'],
  ] },
  { id: 'make', icon: 'M3 7h4l2-3h6l2 3h4v13H3zM12 9.3a3.7 3.7 0 1 0 0 7.4 3.7 3.7 0 0 0 0-7.4', title: '動手做', en: 'CREATE', lede: '用各年代建物搭景、設定運鏡天氣，拍照錄影帶走。', img: 'thumbs/changhua-roundhouse.jpg', links: [
    ['./studio.html', '今昔片場', '搭景、運鏡、剪輯，錄成影片'],
    ['./compare.html', '今昔對照', '滑動、並排比較同鏡位的年代'],
    ['./wardrobe.html', '年代衣櫥', '各年代穿著與 3D 試衣間'],
    ['./about.html#support', '支持本站', '支持者通行證：4K、無浮水印'],
  ] },
  { id: 'play', icon: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5v4.5l3 2', title: '輕鬆玩', en: 'PLAY', lede: '小遊戲、每日節氣問答蓋章，還有 AI 想像影片。', img: 'thumbs/yuanshan.jpg', links: [
    ['./game.html', '時光走讀', '找不同、夜巡收服年代殘影'],
    ['./?place=tw&fly=drone', '飛行', '開小飛機或空拍機，拍照打卡'],
    ['./videos.html', '影片', '果一ai想的今昔影片與 MV'],
    ['#hm-today', '今天', '今日節氣與一處推薦'],
  ] },
];

