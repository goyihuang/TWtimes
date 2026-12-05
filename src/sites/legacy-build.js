// 舊版街景引擎（public/app.js）裡的精緻站房，搬到現代街景用：直接呼叫原場景的建模程式（一般 <script>，收 T 當參數），
// 所以 ?place=station／taipei／kaohsiung／changhua 與現代街景看到的是同一個模型，改一處兩邊一起變。
// 蓋出的群組座標＝原場景地圖的本地座標（公尺，x 向東、z 向南）；放到街景的位置由 *-geo（src/sites/legacy-geo.js）的錨點決定。
// 只在瀏覽器用。外框（拿掉重疊 OSM 方塊用）由 tools/sites/footprints.mjs 用這裡同一套建模量出來。
import * as T from 'three';
import { loadScripts } from '../shared/legacy-scripts.js';

const BASE = ['surfaces.js', 'shophouse.js', 'precinct-data.js', 'elevated-station.js'];
export const BUILDERS = {
  // 臺中驛：landmark.js 的 makeStation（今＝1917 紅磚站房＋2016 高架新站），位置、方位同 model.js
  'taichung-station': { files: [...BASE, 'landmark.js'], build: () => { const g = new T.Group(), s = window.makeStation(T, true); s.position.set(66.7, 0.12, 209.2); s.rotation.y = -2.73; g.add(s); return g; } },
  // 臺北車站：taipei-station.js 第五代現站（1989），本地座標原點＝舊臺北站前地圖原點（121.517, 25.04775）
  'taipei-station': { files: [...BASE, 'taipei-generations.js', 'taipei-station.js'], build: () => { const g = new T.Group(); window.addTaipeiStation(T, g, true, 5); return g; } },
  // 高雄驛：kaohsiung-station.js（帝冠式站房＋今日新站大屋頂），座標以保存站房為原點
  'kaohsiung-station': { files: ['surfaces.js', 'kaohsiung-map.js', 'kaohsiung-station.js'], build: () => { const g = new T.Group(); window.addKaohsiungStation(T, g, true, window.KAOHSIUNG); return g; } },
  // 彰化：changhua-rail.js（站房、月臺雨棚、扇形車庫與轉車臺）
  'changhua-station': { files: ['surfaces.js', 'changhua-map.js', 'changhua-rail.js'], build: () => { const g = new T.Group(); window.addChanghuaRail(T, g, true); return g; } },
};

// 地面薄片（廣場鋪面、鐵軌、草地）交給街景自己的地面，不重複畫，免得深度打架
const LOW = 0.7;
function dropFlat(g) {
  g.updateMatrixWorld(true);
  const box = new T.Box3(), drop = [];
  g.traverse(o => { if (!o.isMesh) return; if (o.isInstancedMesh) o.computeBoundingBox?.(); box.setFromObject(o); if (box.max.y < LOW) drop.push(o); });
  for (const o of drop) o.parent.remove(o);
  return g;
}

export async function buildLegacy(id) {
  const b = BUILDERS[id]; if (!b) throw new Error('沒有這個舊場景建模：' + id);
  await loadScripts(b.files);
  return dropFlat(b.build());
}
export { T as THREE };
