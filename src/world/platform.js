// 全臺立體地景接到首頁共用框架與共用場景面板。
// 網址：?place=tw（全島鳥瞰）、?place=tw&id=<地景資料庫 id>、?place=tw&ll=緯度,經度&d=距離&hd=方位&pt=俯角
import { mountScenePanel, showLoadError } from '../shared/scene-panel.js';
import { setupModuleFrame } from '../shared/platform-frame.js';
import { SOURCES } from './sources.js';
import { findPlaceById } from '../shared/places.js';
import { loadEpochs } from './epochs.js';
const el = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const q = new URLSearchParams(location.search);
// 時代層：?place=tw&epochs=<id>（public/data/epochs/<id>.json），同一片地形疊上不同年代
const epochs = q.get('epochs') ? await loadEpochs(q.get('epochs')).catch(err => { console.warn(err); return null; }) : null;
// 第一印象：沒指定地點（頁首「島嶼全景」、首訪）→ 白天的全島鳥瞰；只帶景點 id（從別頁跳來）→ 先看全島再飛進該處。
// 帶了 ll／d（分享網址、重新整理）就照網址鏡位，不重播飛入。
const { ISLAND_VIEW, worldStart } = await import('./start.js');
const start = worldStart(q, { epochs: !!epochs, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches });
let place = epochs?.place ? { id: null, ...epochs.place } : start.island ? { id: null, name: '臺灣', ...ISLAND_VIEW } : await findPlaceById(q.get('id') || '');
if (!place || !Number.isFinite(place.lat)) place = { id: null, name: q.get('name')?.slice(0, 24) || '', lat: 22.9971, lng: 120.2126 };
if (start.intro && place.id) place = { ...place, view: ISLAND_VIEW.view };
document.body.classList.add('osm-platform', 'world-platform');

const canvas = setupModuleFrame({ key: 'tw', heading: epochs?.title || '島嶼全景', cityEn: epochs?.titleEn || 'TAIWAN ATLAS · 3D TERRAIN & CITY', english: epochs?.titleEn || 'TAIWAN ATLAS', canvasLabel: '全臺立體地景：拖曳旋轉、右鍵平移、滾輪縮放，鏡頭移到哪裡就載入哪裡' });
const panel = mountScenePanel({ title: epochs?.title || '島嶼全景', en: epochs?.titleEn || 'TAIWAN ATLAS' });
el('loading').hidden = false; el('loading').textContent = '載入全臺地形與街道圖磚…';
let api;
try {
  const { createWorld } = await import('./main.js');
  api = await createWorld(canvas, panel.ui, place, epochs);
} catch (err) { showLoadError('全臺立體地景', err); throw err; }
window.world = api;
if (start.intro && place.id) setTimeout(() => api.flyTo(place.lat, place.lng, 950), 400);
// 時代層的街景入口（epochs.entries）：城門、車站近景用點的進去，不在時間軸上跳；年代帶到街景裡最接近的那一代
const E = epochs?.entries;
if (E?.places?.length) {
  const yr = id => parseInt(epochs.eras.find(e => e.id === id)?.year ?? id, 10) || 0;
  const pick = i => { const y = parseInt(epochs.eras[i]?.year, 10) || 0; let best = E.years[0]; for (const id of E.years) if (yr(id) <= y) best = id; return best; };
  const links = i => E.places.map(p => ({ label: p.label, href: `./?place=${p.place}&year=${pick(i)}` }));
  api.extraLinks = links(api.state?.era ?? 0);
  const onEra = panel.ui.onEra;
  panel.ui.onEra = i => { onEra?.(i); const box = document.getElementById('spLinks'); if (!box) return; const L = links(i); box.querySelectorAll('a').forEach((a, k) => { if (L[k]) a.href = L[k].href; }); };
}
panel.bind(api);
el('loading').hidden = true;
// 雷達小地圖（左下角，整座島＋景點；src/shared/radar.js）
import('../shared/radar.js').then(m => m.radarForWorld(api)).catch(err => console.warn('雷達小地圖載入失敗', err));
// 島嶼全景整合：搜尋、景點標記、古地圖貼地形、切換平面地圖（時代層頁面有自己的時間軸，不掛）
// 空拍模式：小飛機／空拍機飛越全臺、拍照打卡（flight.js、flight-ui.js）
import('./flight-ui.js').then(m => { window.worldFlight = m.mountFlightUI(api); }).catch(err => console.warn('空拍模式載入失敗', err));
// data-lens.css（資料上色圖例、土地覆蓋滑桿、景點標記徽章）要在這裡動態載入：這支是 index.html 行內 import() 進來的，靜態 import 的 CSS 不會被補載
if (!epochs) import('./data-lens.css').catch(() => { });
if (!epochs) import('./atlas-overlay.js').then(m => m.mountAtlasOverlay(api, { currentId: place.id, ui: panel.ui })).then(o => { window.worldAtlas = o; }).catch(err => console.warn('島嶼全景工具列載入失敗', err));
el('sourceBtn').onclick = () => openDialog('TAIWAN IN 3D', '全臺立體地景：資料來源', `<div class="prose">
<p>道路、建物外框與樓高、水域、土地覆蓋、地名：© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>（ODbL），經 <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a> 架構切片、由 <a href="${SOURCES.vector.home}" target="_blank" rel="noreferrer">OpenFreeMap</a> 免費提供。</p>
<p>地形：<a href="${SOURCES.terrain.home}" target="_blank" rel="noreferrer">${esc(SOURCES.terrain.name)}</a>，${esc(SOURCES.terrain.attribution)}。</p>
<p>建物高度：有 OSM 高度或樓層者照用，其餘依面積與街區密度推估（可在「片場參數」重擲）。立面窗格、樹木為程序化示意，不代表實景。</p>
<p>全臺圖磚依鏡頭位置載入：遠處用粗的地形圖磚，近處（約 2–4 公里）切到最細並長出立體建物。歷史年代與故事會疊在這層現代底稿上。</p></div>`);
el('help').onclick = () => openDialog('CAMERA', '全臺立體地景操作', '<div class="prose"><p>拖曳旋轉、右鍵（或兩指）平移、滾輪往游標方向縮放。鏡位「全臺俯瞰」看整座島，從景點目錄或島嶼全景可以直接飛到任一處。「漫步」以人眼高度貼地行走。右下「空拍」（或按 F）開小飛機或空拍機飛越全臺：小飛機滑鼠指哪飛哪、按住加速；空拍機 WASD 移動、R F 升降；空白鍵拍照存進「我的攝影」，畫面中間有景點就蓋一枚空拍章。右側「片場參數」可調地形起伏、推估樓高、路寬與遠近細緻度；複製場景網址會記住位置、鏡頭與所有參數。</p></div>');
