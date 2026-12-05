// 基隆車站：五個年代（五代站房）立體街景。一個地點一個入口：第一、二代站址（牛稠港口）與今站在同一個場景、同一條時間軸。
// 引擎共用 src/shared/station-engine.js；站房積木與 1908 驛舍模型共用 src/sites/（全臺街景也用同一份）。
import { createStationScene } from '../shared/station-engine.js';
import { ERAS, SHOTS } from './eras.js';
import { buildEra, PLATFORMS, makeTerrain } from './scenery.js';
import { worldToStation, MODELS } from '../sites/keelung-station-geo.js';
import { FOOTPRINTS, FIRST_LOCAL } from '../sites/keelung-station.js';

const inPoly = (x, z, P) => { let on = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) on = !on; } return on; };
let terrain = () => 0;

export const KEELUNG_SCENE = {
  key: 'keelung', title: '基隆車站', lat: 25.13, angle: -Math.PI / 2, ERAS, SHOTS, defaultEra: 2, defaultHour: 9,   // 站房面向港口（東北）：上午順光
  sunTarget: [100, 0, -80], shadowExtent: 180, followShadow: true,
  porchLights: [[102, 5, -60, 30], [70, 5, -40, 22]],
  walkBounds: [-260, 700, -900, 300],
  groundAt(x, z, era) {
    const [u, v] = worldToStation(x, z);
    if (era?.rails !== 'under') for (const p of PLATFORMS) if (v > p.z0 && v < p.z1 && u > p.x0 && u < p.x1) return p.h;
    return terrain(x, z);
  },
  solids: [],
  comparePair: i => i >= 3 ? 2 : 4,
  eraAlias: { past: '1935', now: '2026' },
  async loadAssets({ loadGLB, warn }) {
    const [map, glb] = await Promise.all([
      fetch(new URL('data/keelung-map.json', document.baseURI)).then(r => r.ok ? r.json() : null).catch(() => null),
      loadGLB(MODELS['1908']),
    ]);
    if (!map) warn.push('基隆圖資未載入，周邊以空地顯示');
    if (!glb) warn.push('1908 驛舍模型未載入，改用簡化量體');
    const m = map || { roads: [], rails: [], buildings: [], piers: [], squares: [], water: [], fill: [], row: [], tile: [] };
    terrain = makeTerrain(m.water?.length ? m.water : null);
    return { map: m, glb };
  },
  buildEra: (era, a, opts) => buildEra(era, a.map, { ...opts, glb: a.glb }),
  statusText: () => '五代站房：依舊照、立面圖與現地照片比例積木重建（1908 驛舍依 1/200 立面圖）｜街廓與港灣：© OpenStreetMap contributors',
  // 各年代站房外框不同：清代、明治站房在牛稠港口；1908、1967 在今址；2015 加南站、轉運站、北站
  inSolid(x, z, era) {
    const [u, v] = worldToStation(x, z), s = era?.station;
    if (s === 'qing' || s === 'meiji') return Math.abs(u - FIRST_LOCAL[0]) < 15 && Math.abs(v - FIRST_LOCAL[1]) < 5;
    if (s === '2015') return FOOTPRINTS.slice(1).some(P => inPoly(u, v, P)) || inPoly(u, v, FOOTPRINTS[0]);
    return inPoly(u, v, FOOTPRINTS[0]);
  },
};

export const createKeelung = (canvas, ui = {}) => createStationScene(canvas, ui, KEELUNG_SCENE);
