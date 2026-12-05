// 臺南驛站房的位置、方位與外框（純資料，Node 測試也能用）。
// 本地座標：x 沿站房長軸（面向正面往右為 +x）、z 朝站前；原點為 OSM relation 6477070 外框中心。
export const SITE_ID = 'tainan-station';
export const ORIGIN = { lon: 120.2125815, lat: 22.9971425 };
// 站房後牆 way 436251041 定方位
export const ANGLE = Math.atan2(84 * 111320 * Math.cos(ORIGIN.lat * Math.PI / 180), 452 * 110540);
// 站房（含門廊、兩翼、鷹架）在本地座標的外框，用來把全臺街景裡重疊的 OSM 方塊拿掉
export const FOOTPRINT = [[-38, -22], [33.5, -22], [33.5, 24], [-38, 24]];
export const MODELS = { '1936': 'tainan-1936.glb', '1900': 'tainan-1900.glb' };

// 本地座標系在「x 向東、z 向南」的街景座標中的位置與旋轉。P = projector(lat0, lng0)
export function worldPose(P) {
  const [x, z] = P(ORIGIN.lat, ORIGIN.lon), c = Math.cos(ANGLE), s = Math.sin(ANGLE);
  // 本地 +x → (東 -s, 南 c)；three.js 繞 y 轉 θ：(1,0,0) → (cosθ, 0, -sinθ)
  return { x, z, rotY: Math.atan2(-c, -s), cx: x, cz: z };
}

