// 把基隆車站場景接到首頁共用框架（城市列、主畫布、年代列、我的攝影）與共用場景面板。
import { mountScenePanel, showLoadError } from '../shared/scene-panel.js';
import { setupModuleFrame } from '../shared/platform-frame.js';
const el = id => document.getElementById(id);

const canvas = setupModuleFrame({ key: 'keelung', heading: '基隆車站・五代站房', cityEn: 'KEELUNG CITY · TAIWAN', english: 'KEELUNG STATION · FIVE GENERATIONS', canvasLabel: '基隆車站五代站房立體街景' });
const panel = mountScenePanel({ title: '基隆車站', en: 'KEELUNG STATION' });
let api;
try {
  const { createKeelung } = await import('./main.js');
  api = await createKeelung(canvas, panel.ui);
} catch (err) { showLoadError('基隆街景', err); throw err; }
window.keelung = api; window.stationScene = api;   // 供測試、短片算圖與除錯
panel.bind(api);

el('sourceBtn').onclick = () => openDialog('KEELUNG STATION', '基隆車站五代站房：資料來源', `<p>五代站房全部以積木手工重建，沒有使用 AI 生成模型：第一代閩南長屋、第二代明治木造站房依舊照比例推估；第三代 1908 鐘塔驛舍依 1/200 正、背立面圖建模（public/models/keelung-station-1908.glb，規格 specs/keelung-station-1908.json）；第四代大理石平頂站房與第五代南站、北站依現地照片與 OpenStreetMap 外框（src/sites/keelung-station.js）。</p><p>站址：第一、二代在今站北方約 650 公尺的牛稠港口（約今西四碼頭附近），依〈基隆第一代至第五代火車站之位置圖〉與 1895 年地形圖概略定位；第三代起在今址。</p><p>街廓、路網、軌道、碼頭與港灣水域：© OpenStreetMap contributors（ODbL）。1891–1970 年的街屋只用現代道路兩側示意密度，非當年測繪；清代海岸線依舊地圖概繪；山坡為示意地形。</p><p>年代依據：1891-10-20 雞籠火車票房開業、1908-10-30 第三代驛舍啟用（168 坪）、1967-01-23 第四代站房落成、2015-06-29 第五代南北站啟用、2019 舊站停用、2024-07-01 城際轉運站啟用（臺鐵站史、維基百科、中央社、ETtoday）。</p><p>舊照與明信片授權未確認，僅作建模參考，未於網站轉載。</p>`);
el('help').onclick = () => openDialog('CAMERA', '基隆取景', '<p>拖曳環繞、右鍵平移、滾輪縮放。切換年代時鏡頭不動，可以比較今昔。1891、1900 年的車站在北邊的牛稠港口，鏡位選「第一、二代站址」直接飛過去；1935 年起車站搬到今址。「漫步」可以走上月臺、站前廣場。</p>');
const mini = el('mini'); if (mini) { el('coord') && (el('coord').textContent = '25.132° N / 121.739° E'); mini.onclick = () => api.setShot(+el('shot')?.value || 0); }
