// 基隆車站各代站房的位置、方位、外框（純資料，Node 測試也能用）。
// 世界座標：public/data/keelung-map.json（OSM 轉公尺，x 東、z 南，原點 121.7384E 25.1316N，比例同現代街景 projector）。
// 站房本地座標：x 沿站房長軸（面向正面往右為 +x，大致朝東北、沿鐵道）、z 朝站前（港西街、基隆港）。
// 原點：第三代（1908）到第四代（1967）站房的原址，取 OSM「Aniverse Keelung」（第四代站房改作體驗館）外框中心。
export const SITE_ID = 'keelung-station';
export const MAP_ORIGIN = { lon: 121.7384, lat: 25.1316 };
const KX = 111320 * Math.cos(MAP_ORIGIN.lat * Math.PI / 180), KZ = 110540;
export const toLonLat = (x, z) => [MAP_ORIGIN.lon + x / KX, MAP_ORIGIN.lat - z / KZ];

export const YAW = 1.014;                 // three.js rotation.y；長軸沿鐵道（東北），正面朝東南東（港西街）
export const STATION_AT = [102.3, -78.8];
const [lon, lat] = toLonLat(...STATION_AT);
export const ORIGIN = { lon, lat };
export const ANGLE = YAW;
// 現代街景裡要拿掉的範圍：第四代站房（今 ANIVERSE）＋北側舊月臺雨棚一帶
export const FOOTPRINT = [[-24, -16], [24, -16], [24, 16], [-24, 16]];
export const MODELS = { '1908': 'keelung-station-1908.glb' };

// 第一、二代（1891 清代雞籠火車票房、1895–1908 日本木造站房）：在今站北方約 650 m、牛稠港口（今西四碼頭附近）
// 位置依〈基隆第一代至第五代火車站之位置圖〉與 1895 年地形圖判讀（信心度 B）
export const FIRST_AT = [330, -680];

// 平地（盆底）範圍：示意街屋只排在這裡；以西是山坡（地形升起）
export const BASIN = [[-130, 470], [-70, 250], [-40, 60], [40, -130], [120, -330], [190, -560], [230, -900], [820, -900], [820, 480]];

/** 站房本地 (x, z) → 世界座標 */
export function stationToWorld(x, z) {
  const c = Math.cos(YAW), s = Math.sin(YAW);
  return [STATION_AT[0] + x * c + z * s, STATION_AT[1] - x * s + z * c];
}
/** 世界座標 → 站房本地 */
export function worldToStation(X, Z) {
  const c = Math.cos(YAW), s = Math.sin(YAW), dx = X - STATION_AT[0], dz = Z - STATION_AT[1];
  return [dx * c - dz * s, dx * s + dz * c];
}

// 現代街景（x 東、z 南）中的位置與旋轉。P = projector(lat0, lng0)
export function worldPose(P) {
  const [x, z] = P(ORIGIN.lat, ORIGIN.lon);
  return { x, z, rotY: YAW, cx: x, cz: z };
}
