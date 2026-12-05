// 彰化站與扇形車庫：五年代立體街景（一個地點一個入口：站前與車庫同一個場景、同一條時間軸）。
// 引擎共用 src/shared/station-engine.js；站房與車庫模型共用 src/sites/（現代街景也用同一份）。
import { createStationScene } from '../shared/station-engine.js';
import { ERAS, SHOTS } from './eras.js';
import { buildEra, PLATFORMS } from './scenery.js';
import { worldToStation } from '../sites/changhua-station-geo.js';
import { inRoundhouse } from '../sites/changhua-roundhouse.js';

// 彰化街區圖資（OSM 轉公尺，public/changhua-map.js；首頁舊引擎也用同一份）
export async function loadChanghuaMap(url = 'changhua-map.js') {
  if (globalThis.window?.CHANGHUA) return window.CHANGHUA;
  const r = await fetch(new URL(url, document.baseURI)); if (!r.ok) throw Error('彰化圖資載入失敗');
  const box = {}; new Function('window', await r.text())(box); return box.CHANGHUA;
}

export const CHANGHUA_SCENE = {
  key: 'changhua', title: '彰化站・扇形車庫', lat: 24.08, angle: -Math.PI / 2, ERAS, SHOTS, defaultEra: 1, defaultHour: 9.5,   // 站房面向東南東：上午順光
  sunTarget: [-12, 0, 192], shadowExtent: 170, followShadow: true,
  porchLights: [[-11.95 + 9, 4.5, 192.4 + 6, 30], [-11.95 + 14, 4.2, 192.4 - 4, 22], [-11.95 + 4, 4.2, 192.4 + 14, 22], [178, 6, -268, 40, 30]],
  walkBounds: [-260, 460, -520, 470],
  // 漫步：站房主體、扇形車庫為實體；月臺有高度
  groundAt(x, z, era) { const [u, v] = worldToStation(x, z); for (const p of PLATFORMS) if (v > p.z0 && v < p.z1 && u > p.x0 && u < p.x1) return p.h; return 0; },
  solids: [],
  comparePair: i => i >= 3 ? 1 : 4,
  eraAlias: { past: '1935', now: '2026' },   // 舊版首頁場景（昔／今兩態）的網址
  async loadAssets({ warn }) {
    const map = await loadChanghuaMap().catch(() => null);
    if (!map) warn.push('彰化圖資未載入，周邊以空地顯示');
    return { map: map || { roads: [], rails: [], buildings: [], squares: [] } };
  },
  buildEra: (era, a, opts) => buildEra(era, a.map, opts),
  statusText: () => '站房與扇形車庫：依館藏舊照積木重建｜街廓與軌道：© OpenStreetMap contributors',
  inSolid: (x, z) => { const [u, v] = worldToStation(x, z); return (u > -37.5 && u < 37.5 && v > -13.6 && v < 7.4) || inRoundhouse(x, z); },
};

export const createChanghua = (canvas, ui = {}) => createStationScene(canvas, ui, CHANGHUA_SCENE);
