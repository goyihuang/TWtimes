// 載入 public/ 裡 app.js 街景引擎用的建物腳本（街屋、臺中驛、臺北車站五代、年代場景圖項…）。
// 這些腳本是一般 <script>，建構函式都收 T（three 命名空間）當參數，所以片場直接把 npm 版 three 傳進去，
// 蓋出的物件跟片場同一份 three，可以一起渲染、一起匯出 GLB。少數腳本在載入時用全域 THREE（surfaces.js），先掛上。
import { loadScripts } from '../shared/legacy-scripts.js';

const FILES = ['surfaces.js', 'shophouse.js', 'precinct-data.js', 'elevated-station.js', 'landmark.js', 'taipei-generations.js', 'taipei-station.js', 'pedestrians.js', 'era-scene.js'];
let ready = null;
// async=false：全部同時下載、依清單順序執行（原本一支下載完才開始下一支）

export function loadLegacy() {
  if (ready) return ready;
  // shophouse.js 用目前街區地圖找「面向道路的那一面」；片場沒有地圖，改由每次蓋街屋前設定一條假想道路（見 catalog.js 的 __studioMap）
  ready = loadScripts(FILES);
  return ready;
}
