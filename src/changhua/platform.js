// 把彰化站場景接到首頁共用框架（城市列、主畫布、年代列、我的攝影）與共用場景面板。
// ?place=changhua 與 ?place=roundhouse 是同一個場景（一個地點一個入口），roundhouse 只是預設鏡位不同。
import { mountScenePanel, showLoadError } from '../shared/scene-panel.js';
import { setupModuleFrame } from '../shared/platform-frame.js';
const el = id => document.getElementById(id);

const q = new URLSearchParams(location.search), key = q.get('place') === 'roundhouse' ? 'roundhouse' : 'changhua';
if (key === 'roundhouse' && !q.has('shot')) { q.set('shot', 'roundhouse'); history.replaceState(null, '', '?' + q); }
const canvas = setupModuleFrame({ key, heading: '彰化站・扇形車庫', cityEn: 'CHANGHUA CITY · TAIWAN', english: 'CHANGHUA STATION & ROUNDHOUSE', canvasLabel: '彰化車站與扇形車庫立體街景' });
const panel = mountScenePanel({ title: '彰化車站與扇形車庫', en: 'CHANGHUA STATION · ROUNDHOUSE' });
let api;
try {
  const { createChanghua } = await import('./main.js');
  api = await createChanghua(canvas, panel.ui);
} catch (err) { showLoadError('彰化街景', err); throw err; }
window.changhua = api; window.stationScene = api;   // 供測試、短片算圖與除錯
panel.bind(api);
// 城市列「彰化扇形車庫」按鈕：同一場景切鏡位，不重新載入
el('places')?.querySelectorAll('button').forEach(b => b.onclick = () => { const i = api.shots.findIndex(s => s.id === (b.dataset.key === 'roundhouse' ? 'roundhouse' : 'front')); api.setShot(i); el('places').querySelectorAll('button').forEach(x => { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', String(x === b)); }); });

el('sourceBtn').onclick = () => openDialog('CHANGHUA STATION', '彰化站房與扇形車庫：資料來源', `<p>站房四代（1905 木造平房、1918 唐破風、1959 混凝土塔樓、2021 年後新立面）與扇形車庫，依館藏舊照與現地照片的比例以積木手工重建（src/sites/changhua-station.js、changhua-roundhouse.js），沒有使用 AI 生成模型。樓高與屋頂坡度為照片比例推估。</p><p>街廓、路網、軌道與車庫外框：© OpenStreetMap contributors（ODbL）。1905–1959 年的街屋以主要道路兩側位置示意密度，非當年測繪。</p><p>年代依據：臺鐵站史（1905 開業、1918 改建、1959-06-15 新站啟用）；報導者 2022〈全台唯一扇形車庫〉（1922 年 10 月啟用、2022 國定古蹟）；聯合新聞網 2025（扇形車庫 10 月 10 日微改造完工）；彰化縣政府 2024-01-24（扇形車庫停車場啟用）。</p><p>館藏照片授權未確認，僅作建模參考，未於網站轉載。</p>`);
el('help').onclick = () => openDialog('CAMERA', '彰化取景', '<p>拖曳環繞、右鍵平移、滾輪縮放。站前與扇形車庫在同一個場景：鏡位選「扇形車庫正面」「轉車臺」直接飛過去。切換年代時鏡頭不動，可比較今昔；1905 年扇形車庫還沒蓋。「漫步」可以走上月臺、繞轉車臺。</p>');
const mini = el('mini'); if (mini) { el('coord') && (el('coord').textContent = '24.082° N / 120.538° E'); mini.onclick = () => api.setShot(+el('shot')?.value || 0); }
