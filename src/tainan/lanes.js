// 臺南驛前車道（純函式，可在 Node 測試）：北門路四線＋圓環或站前廣場的循環路線。
// 座標是真實方位旋轉後的結果（不是鏡像），所以「俯視逆時針」「靠右」跟現場一致。
export const ISLAND = { x: 5, z: 88, rx: 33, rz: 39 };   // 與 scenery.js 相同
export function loopOf(pts) {   // 封閉或來回的折線 → 依弧長取點
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = cum[cum.length - 1];
  const at = (u, o) => { u = ((u % len) + len) % len; let lo = 1, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < u) lo = m + 1; else hi = m; } const a = pts[lo - 1], b = pts[lo], t = (u - cum[lo - 1]) / ((cum[lo] - cum[lo - 1]) || 1); o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; return o; };
  return { len, at };
}
const ellipse = (cx, cz, rx, rz, ccw = true) => { const pts = []; for (let i = 0; i <= 160; i++) { const t = (ccw ? -1 : 1) * i / 160 * Math.PI * 2; pts.push([cx + Math.cos(t) * rx, cz + Math.sin(t) * rz]); } return pts; };   // ccw：從上往下看逆時針（x 東、z 南）
export function tainanLanes(era) {
  const lanes = [];
  // 北門路四線：往東（+x）走南側兩線、往西走北側兩線；從 −280 繞到 280 再從頭進來（遠處畫面外）
  for (const z of [36.2, 39.4]) lanes.push({ id: 'w' + z, loop: loopOf([[280, z], [-280, z]]), stopAt: era.roads === 'asphalt' ? 278 : 0, wrap: true });
  for (const z of [43.0, 45.8]) lanes.push({ id: 'e' + z, loop: loopOf([[-280, z], [280, z]]), stopAt: era.roads === 'asphalt' ? 278 : 0, wrap: true });
  if (era.plaza === 'roundabout') lanes.push({ id: 'ring', loop: loopOf(ellipse(ISLAND.x, ISLAND.z, ISLAND.rx + 6.5, ISLAND.rz + 6.5)) });
  else lanes.push({ id: 'plaza', loop: loopOf(ellipse(-4, 32, 30, 6)) });
  return lanes;
}
/** 第 u 公尺處的位置與車頭角度（模型車頭 +x，繞 y 轉 a 後朝向行進方向） */
export function laneAt(lane, u) {
  const len = lane.loop.len, uu = ((u % len) + len) % len;
  // 直線車道（wrap）從另一端重新進場：前後取樣不跨過接頭，不然進場那一瞬間車頭會反過來
  const fu = lane.wrap ? Math.min(uu + 0.6, len - 1e-6) : uu + 0.6, bu = lane.wrap ? Math.max(uu - 0.6, 0) : uu - 0.6;
  const p = lane.loop.at(uu, [0, 0]), f = lane.loop.at(fu, [0, 0]), b = lane.loop.at(bu, [0, 0]);
  return [p[0], p[1], Math.atan2(-(f[1] - b[1]), f[0] - b[0])];
}
