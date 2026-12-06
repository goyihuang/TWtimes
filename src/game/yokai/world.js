// 夜巡伏魔：把 OpenStreetMap 街道資料（data/taipei-city.osm.json，今昔時空那份）變成遊戲世界。
// 純資料處理，Node 也能跑（測試用）。畫圖在 render.js。
import { makeProj, makeGrid, fillPoly, strokeLine } from './logic.js';

// 道路寬度（公尺）與畫法
export const ROAD = {
  trunk: { w: 22, fill: '#fbe3a3', edge: '#6e5b45', rank: 5 },
  primary: { w: 18, fill: '#fbe3a3', edge: '#6e5b45', rank: 4 },
  secondary: { w: 14, fill: '#fdf1c9', edge: '#7a6850', rank: 3 },
  tertiary: { w: 11, fill: '#fffaf0', edge: '#85735a', rank: 2 },
  residential: { w: 8, fill: '#fffaf0', edge: '#958369', rank: 1 },
  unclassified: { w: 8, fill: '#fffaf0', edge: '#958369', rank: 1 },
  living_street: { w: 6, fill: '#fffaf0', edge: '#958369', rank: 1 },
  service: { w: 5, fill: '#f7f1e2', edge: '#a79679', rank: 0 },
  pedestrian: { w: 9, fill: '#f6dcc6', edge: '#a8896b', rank: 1 },
  footway: { w: 2.4, fill: '#f0d9c4', edge: null, rank: -1 },
  path: { w: 2.4, fill: '#e6d7b4', edge: null, rank: -1 },
  steps: { w: 2.4, fill: '#d8c3a3', edge: null, rank: -1 },
  cycleway: { w: 2.4, fill: '#cfe3c4', edge: null, rank: -1 },
};
const carTypes = new Set(['trunk', 'primary', 'secondary', 'tertiary']);
const typeHeight = { house: 7, residential: 12, apartments: 18, commercial: 15, office: 24, school: 13, hospital: 14, government: 14, roof: 4, service: 5, yes: 10 };
// 屋頂顏色（插畫風：粉彩）
export const ROOFS = ['#e48a6b', '#7fb7a8', '#f0c86e', '#9fb7d9', '#e8a3a8', '#b7cf8a', '#d9b48f', '#c6a6d8', '#f2dfb5', '#8fc7cf'];

const hash = n => { let h = Math.imul(n | 0, 2654435761) >>> 0; h ^= h >>> 15; return h >>> 0; };

/** osm：data/taipei-city.osm.json；clip：[x0,y0,x1,y1] 微度 */
export function buildWorld(osm, clip) {
  const proj = makeProj(clip), [x0, y0, x1, y1] = clip, pad = 600;
  const inside = pts => pts.some(([x, y]) => x > x0 - pad && x < x1 + pad && y > y0 - pad && y < y1 + pad);
  const roads = [], buildings = [], parks = [], rails = [];
  for (const [id, t, raw] of osm.ways) {
    if (!inside(raw)) continue;
    const pts = raw.map(([x, y]) => proj.fromU(x, y));
    const layer = +(t.layer || 0), under = layer < 0 || t.tunnel || t.highway === 'corridor';
    const closed = raw.length > 3 && raw[0][0] === raw.at(-1)[0] && raw[0][1] === raw.at(-1)[1];
    if (t.building && closed) {
      if (under) continue;
      const lv = parseFloat(t['building:levels']), h = parseFloat(t.height);
      const height = Number.isFinite(h) ? h : Number.isFinite(lv) ? lv * 3.2 : (typeHeight[t.building] || 10);
      const roof = t.building === 'roof';       // 雨遮、棚子：可以從底下走過
      let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
      for (const [x, y] of pts) { if (x < bx0) bx0 = x; if (y < by0) by0 = y; if (x > bx1) bx1 = x; if (y > by1) by1 = y; }
      buildings.push({ id, name: t.name || '', pts, height, roof, color: ROOFS[hash(id) % ROOFS.length], bbox: [bx0, by0, bx1, by1] });
    } else if (t.leisure === 'park' && closed) parks.push({ id, name: t.name || '', pts });
    else if (t.railway && !under && layer >= 0) rails.push({ id, type: t.railway, pts });
    else if (t.highway && ROAD[t.highway] && !under) {
      const r = ROAD[t.highway];
      roads.push({ id, name: t.name || '', type: t.highway, w: r.w, pts, bridge: !!t.bridge, layer, car: carTypes.has(t.highway) && !t.bridge && layer === 0 });
    }
  }
  // 由南往北畫（後畫的蓋前面）
  buildings.sort((a, b) => a.bbox[3] - b.bbox[3]);
  roads.sort((a, b) => ROAD[a.type].rank - ROAD[b.type].rank || a.layer - b.layer);
  const grid = makeGrid(proj.W, proj.H);
  for (const r of roads) if (r.layer <= 0 && !r.bridge) strokeLine(grid, grid.road, r.pts, Math.max(r.w, 4));
  for (const b of buildings) if (!b.roof) fillPoly(grid, grid.block, b.pts, 1);
  // 道路壓過建物的格子（OSM 有時建物和道路疊在一起，讓路通）
  for (let i = 0; i < grid.road.length; i++) if (grid.road[i] && grid.block[i]) grid.block[i] = 0;
  return { proj, roads, buildings, parks, rails, grid, carRoads: roads.filter(r => r.car && r.pts.length > 1) };
}

/** 折線長度與取點（車子沿路開） */
export function polyLen(pts) { let s = 0; for (let i = 0; i + 1 < pts.length; i++) s += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); return s; }
export function polyAt(pts, d) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], l = Math.hypot(bx - ax, by - ay);
    if (d <= l || i + 2 === pts.length) { const t = l ? Math.min(1, Math.max(0, d / l)) : 0; return [ax + (bx - ax) * t, ay + (by - ay) * t, Math.atan2(by - ay, bx - ax)]; }
    d -= l;
  }
  return [pts[0][0], pts[0][1], 0];
}
