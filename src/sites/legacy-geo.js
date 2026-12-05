// 舊場景站房（臺中驛、臺北車站、高雄驛、彰化）放進現代街景的位置（純資料，Node 測試可用）。
// 建模在原場景地圖的本地座標（公尺，x 向東、z 向南）；錨點＝原場景地圖上一個已知經緯度的點。
// 放到街景：錨點對到街景同一經緯度，地圖軸向與街景相同（都是東、南），所以不用旋轉。
import { FOOTPRINTS } from './legacy-footprints.js';

export function legacyGeo(id, anchor) {
  return {
    SITE_ID: id, ANCHOR: anchor, FOOTPRINTS: FOOTPRINTS[id] || [],
    // P = projector(lat0, lng0)：回傳群組位置（原場景地圖原點）與這個地點的中心（錨點）
    worldPose(P) { const [x, z] = P(anchor.lat, anchor.lng); return { x: x - anchor.x, z: z - anchor.z, rotY: 0, cx: x, cz: z }; },
  };
}

// 錨點：public/geodata.js、changhua-map.js 的 landmarks；臺北、高雄地圖原點本身就是站址
export const TAICHUNG = legacyGeo('taichung-station', { x: 66.7, z: 209.2, lat: 24.136911, lng: 120.685256 });
export const TAIPEI = legacyGeo('taipei-station', { x: 0, z: 0, lat: 25.04775, lng: 121.517 });
export const KAOHSIUNG = legacyGeo('kaohsiung-station', { x: 0, z: 0, lat: 22.63832, lng: 120.30252 });
export const CHANGHUA = legacyGeo('changhua-station', { x: -12.41, z: 197.5, lat: 24.081516865294333, lng: 120.5383779228189 });
