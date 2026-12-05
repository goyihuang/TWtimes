// 臺南驛前：五年代立體街景。引擎共用 src/shared/station-engine.js，這裡只放臺南的設定。UI 由 platform.js 接到首頁共用框架。
import { createStationScene } from '../shared/station-engine.js';
import { ERAS, SHOTS } from './eras.js';
import { loadOSM } from './osm.js';
import { buildEra, PLATFORMS } from './scenery.js';
import { dressStation } from '../sites/tainan-station.js';
import { ANGLE } from '../sites/tainan-station-geo.js';

export const TAINAN = {
  key: 'tainan', title: '臺南驛前', lat: 22.997, angle: ANGLE, ERAS, SHOTS, defaultEra: 1,
  sunTarget: [-4, 0, 10],
  // 站房、門廊與兩翼的碰撞盒（漫步模式）；最後一個是月臺邊，2026 軌道拆除後可走
  solids: [[-27, 24.2, -17.3, 14.3], [-13.8, 5.8, 14, 23], [-37, 32.5, -6.5, 6.5], [-180, 180, -21.2, -17.2]],
  solidOff: (era, box) => era.rail === false && box[2] === -21.2,
  porchLights: [[-4, 4.2, 24.5, 30], [-14, 4, 26, 18], [6, 4, 26, 18], [-4, 9.5, 40, 40, 45]],
  groundAt(x, z, era) { for (const p of PLATFORMS) if (era.rail && z > p.z0 && z < p.z1 && x > -95 && x < 75) return p.h; return 0; },
  async loadAssets({ loadGLB, warn }) {
    const [m1936, m1900, canopy, osm] = await Promise.all([loadGLB('tainan-1936.glb'), loadGLB('tainan-1900.glb'), loadGLB('tainan-canopy.glb'), loadOSM().catch(() => null)]);
    if (!m1936 || !m1900) warn.push('站房模型未載入');
    if (!osm) warn.push('OSM 街廓未載入，周邊以空地顯示');
    if (canopy) canopy.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    return { m1936, m1900, canopy, osm };
  },
  buildEra(era, a, { renderer, hooks }) {
    const s = buildEra(era, a.osm, { canopy: a.canopy, renderer });
    s.group.add(dressStation(era.station === '1900' ? a.m1900 : a.m1936, era, hooks)); return s;
  },
  statusText: a => `站房：Blender 重建（依館藏舊照）｜街廓：${a.osm?.source || 'OSM'}（${a.osm?.fetched || ''}）`,
};

export const createTainan = (canvas, ui = {}) => createStationScene(canvas, ui, TAINAN);
