// 首頁原有場景（臺中三處、彰化兩處、臺北五代、高雄）接上共用場景面板。
// 引擎仍是 public/app.js；這裡只把它的狀態轉成與臺南相同的場景 API（docs/scene-contract.md）。
import { mountScenePanel } from './scene-panel.js';
import { CATALOG, placeButton } from './platform-frame.js';
import { createEraGrow, TRANSITION } from './era-grow.js';
import { SCREEN_MODES, isScreenMode, screenTransition, screenSeconds } from './pixel-transition.js';
import { DATA } from './legacy-eras.js';

// 年代轉場「建物長出來」：app.js 用的是舊版 three（public/three.min.js），把同一套轉場用它的命名空間建立
if (window.THREE) window.eraGrow = createEraGrow(window.THREE);
// 像素風轉場：app.js 換年代前呼叫；目前設定不是像素轉場時回傳 false，照舊走「建物長出」
window.twScreenTransition = canvas => { if (!isScreenMode(TRANSITION.mode)) return false; screenTransition(canvas, { mode: TRANSITION.mode, seconds: screenSeconds(TRANSITION.seconds) }); return true; };

// 街上行人與年代人群換成共用換裝行人（src/shared/legacy-crowd.js；依年代穿衣服、Blender 素體）
import('./legacy-crowd.js').then(m => m.installLegacyCrowd()).catch(err => console.warn('換裝行人載入失敗，保留舊人形', err));

const SA = () => window.streetAtlas;

function eras() {
  const s = SA(), key = s.place.key;
  if (s.isTaipei) return window.TAIPEI_GENERATIONS.map((r, i) => ({
    id: String(i + 1), year: r.year, name: r.short, story: r.note,
    evidence: [['站房外觀', i === 3 ? 'B' : 'A', r.reference], ['站址', i === 0 || i === 3 ? 'B' : 'A', i === 0 || i === 3 ? '概略定位' : 'OpenStreetMap 與館前路軸線'], ['周邊街屋、人物', 'C', '示意']],
  }));
  if (s.isTc) return s.eraScene.eras.map(e => ({ id: e.id, year: e.year, name: e.short || e.name, story: e.story, evidence: e.evidence, goto: e.goto, link: e.link }));
  const d = DATA[key];
  return [{ id: 'past', year: s.pastYear() + ' 年代', ...d.past }, { id: 'now', year: '當代', ...d.now }];
}

const panel = mountScenePanel({ title: '', en: '' });
let boundKey = null;
const api = {
  keepCaption: true, frameButtons: false, get placeKey() { return SA()?.place?.key; },
  transitions: ['grow', ...Object.keys(SCREEN_MODES), 'cut'], get grow() { return window.eraGrow; }, THREE: window.THREE,
  // 不提供匯出 GLB：npm 版 GLTFExporter 讀不了舊版 three 物件（缺 pivot），要等 app.js 改成 ES module
  // 飛行模式（scene-flight.js）：app.js 的 render() 看到 window.skyCam.on 就交給飛行擺相機
  legacySky: true, legacyRedraw: () => SA().redraw(),
  get scene() { return SA().scene; }, get camera() { return SA().camera; }, get renderer() { return SA().renderer; }, redraw: () => SA().redraw(),
  get spin() { return SA().spin; }, setSpin: v => SA().setSpin(v),
  get state() { const s = SA(); return { era: s.isTaipei ? (s.modern ? 4 : s.tpPast - 1) : s.isTc ? s.tcEra : (s.modern ? 1 : 0), shot: s.shot, mm: s.mm, walk: s.walking, hour: s.hour, weather: s.weather }; },
  weathers: { clear: '晴天', cloudy: '多雲', rain: '雨天', fog: '霧' },
  setHour: h => SA().setHour(h), setWeather: w => SA().setWeather(w),
  setEra(i) { const s = SA(); if (s.isTaipei) s.setGeneration(i + 1); else if (s.isTc) s.setTcEra(i); else if (i) s.setNow(); else s.setPast(); },
  // 時間軸拖曳：昔今兩個年代之間連續過渡（臺北五代站房沒有 scrub，時間軸改成越過中點就切換）
  get scrub() { const s = SA(); return s?.isTc ? (a, b, k) => s.scrubTc(a, b, k) : s && !s.isTaipei && s.scrubEra ? (a, b, k) => s.scrubEra(k) : undefined; },
  get endScrub() { const s = SA(); return s?.isTc ? t => s.endScrubTc(t) : s && !s.isTaipei && s.endScrubEra ? t => s.endScrubEra(t === 1) : undefined; },
  setShot: i => SA().setShot(i), setFocal: mm => SA().setFocal(mm), toggleWalk: () => SA().toggleWalk(), zoom: f => SA().zoom(f),
  compare: () => SA().compare(), snapshot: () => SA().snapshot(), shareURL: () => SA().shareURL(),
};

function refresh() {
  const s = SA(); if (!s?.ready) return;
  // 臺北的街景索引加上圓山
  if (s.city === 'taipei' && !document.querySelector('#places [data-key=yuanshan]')) {
    document.getElementById('places').insertAdjacentHTML('beforeend', placeButton(CATALOG.find(p => p.key === 'yuanshan'), false));
    document.querySelector('#places [data-key=yuanshan]').onclick = () => location.assign('?place=yuanshan');
  }
  const key = s.place.key;
  if (key !== boundKey) {
    boundKey = key; api.eras = eras(); api.shots = s.shots();
    panel.bind(api);
  } else { panel.sync(); panel.ui.onHour(s.hour); panel.ui.onWeather(s.weather); }
  // 年代互跳連結（例：臺北車站某一代 ↔ 同一年的北門與府城），跟著目前年代換
  const links = document.getElementById('spLinks'), link = s.isTc ? s.eraScene?.eras?.[s.tcEra]?.link : null;
  if (links) { links.hidden = !link; links.innerHTML = ''; if (link) { const a = document.createElement('a'); a.href = link.href; a.textContent = link.label + '　↗'; links.append(a); } }
}
addEventListener('atlas-change', refresh);
refresh();
