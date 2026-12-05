// 彰化站房與扇形車庫的位置、方位、外框（純資料，Node 測試也能用）。
// 站房本地座標：x 沿站房長軸（面向正面往右為 +x）、z 朝站前廣場；原點為 OSM 彰化車站外框中心。
// 彰化場景的世界座標沿用 public/changhua-map.js（OSM 轉成公尺，x 向東、z 向南，原點 120.5385E 24.0833N）。
export const SITE_ID = 'changhua-station';
export const MAP_ORIGIN = { lon: 120.5385, lat: 24.0833 };
const KX = 111320 * Math.cos(MAP_ORIGIN.lat * Math.PI / 180), KY = 110540;
export const toLonLat = (x, z) => [MAP_ORIGIN.lon + x / KX, MAP_ORIGIN.lat - z / KY];

// 站房：OSM 外框（way「彰化車站」）四邊與 YAW 對齊，外框 73.8 × 26 m
export const YAW = 1.02;                  // three.js rotation.y；站房正面朝東南東
export const STATION_AT = [-11.95, 192.38];   // 世界座標（x 東、z 南）
const [lon, lat] = toLonLat(...STATION_AT);
export const ORIGIN = { lon, lat };
export const ANGLE = YAW;
export const FOOTPRINT = [[-37, -13.2], [37, -13.2], [37, 17], [-37, 17]];   // 含前方雨庇
export const MODELS = {};                 // 積木程序化建模，不用 GLB

// 扇形車庫：轉車臺中心（OSM），十二股庫門依 OSM 軌道末端
export const ROUNDHOUSE_PIVOT = [171.41, -250.62];
export const ROUNDHOUSE = { lon: toLonLat(...ROUNDHOUSE_PIVOT)[0], lat: toLonLat(...ROUNDHOUSE_PIVOT)[1] };

/** 站房本地 (x, z) → 彰化世界座標 */
export function stationToWorld(x, z) {
  const c = Math.cos(YAW), s = Math.sin(YAW);
  return [STATION_AT[0] + x * c + z * s, STATION_AT[1] - x * s + z * c];
}
/** 彰化世界座標 → 站房本地 */
export function worldToStation(X, Z) {
  const c = Math.cos(YAW), s = Math.sin(YAW), dx = X - STATION_AT[0], dz = Z - STATION_AT[1];
  return [dx * c - dz * s, dx * s + dz * c];
}

// 現代街景（x 東、z 南）中的位置與旋轉。P = projector(lat0, lng0)
export function worldPose(P) {
  const [x, z] = P(ORIGIN.lat, ORIGIN.lon);
  return { x, z, rotY: YAW, cx: x, cz: z };
}

// 扇形車庫當作另一個共用資產（同一個地點 changhua-station；現代街景半徑內才會放）
export const ROUNDHOUSE_GEO = {
  SITE_ID: 'changhua-roundhouse', ORIGIN: ROUNDHOUSE, ANGLE: 0, MODELS: {},
  // 以轉車臺為原點的扇環外框（x 東、z 南），涵蓋十二股與轉車臺
  FOOTPRINT: [[-40, -18], [-30, -45], [-12, -58], [8, -58], [28, -50], [40, -30], [14, 12], [-14, 12]],
  worldPose(P) { const [x, z] = P(ROUNDHOUSE.lat, ROUNDHOUSE.lon); return { x, z, rotY: 0, cx: x, cz: z }; },
};
