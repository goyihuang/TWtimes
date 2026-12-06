// 雷達小地圖：3D 畫面左下角的小圓地圖，跟著鏡頭轉（面向的方向永遠朝上），標出所在位置、北方與附近景點。
// 構想借鏡 tiny-maps（MIT）與 tiny.london 的遊戲式小地圖；程式、配色為本站自寫（docs/radar.md）。
// 配色是「島嶼配色」：深海、近岸一圈淺水帶、細沙線、陸地紙色，建物依高度分三階藍灰。
//
// 全臺街景（?place=osm）用該處的 OSM 街廓畫底圖；島嶼全景（?place=tw）用縣市界畫整座島。
// 兩者都疊上「去哪走走」（101 處全臺街景＋已上線的 今昔時光）。
// 純函式（投影、方位、高度分級、最近景點）可在 Node 測試：tests/radar.test.mjs。

export const PALETTE = {
  sea: '#7fb3cf', shallow: '#b6dde6', sand: '#ecdcb0', land: '#f1efe3', green: '#c5dbab', wood: '#a9c79a',
  water: '#86bcd6', river: '#8ec3da', road: '#fffdf6', roadCase: '#d8d1bf', major: '#f3c873', majorCase: '#c9963f',
  path: '#d9cdb5', rail: '#6d6a63', county: '#d6d2bd',
  tiers: [['#d3dae0', '#b9c3cc'], ['#a8b6c4', '#8f9eae'], ['#7a8ea4', '#62758b']],   // 低（≤12 m）／中（≤40 m）／高
  landmark: '#a34730', scene: '#a34730', place: '#2f5c4c', me: '#253d35', ring: '#fffdf5',
};
export const TIER_LIMITS = [12, 40];

/** 建物高度（公尺）：OSM height → building:levels × 3.2 → 9 公尺 */
export function buildingHeight(tags = {}) {
  const h = parseFloat(tags.height); if (Number.isFinite(h) && h > 0) return h;
  const l = parseFloat(tags['building:levels']); if (Number.isFinite(l) && l > 0) return l * 3.2 + 1;
  return 9;
}
/** 高度分三階：0 低、1 中、2 高 */
export const heightTier = (h) => h <= TIER_LIMITS[0] ? 0 : h <= TIER_LIMITS[1] ? 1 : 2;

/** 經緯度 → 以 (lat0,lng0) 為原點的公尺（x 向東、z 向南），和 src/streetscape/osm.js 的 projector 相同 */
export function projector(lat0, lng0) {
  const kx = 111320 * Math.cos(lat0 * Math.PI / 180), kz = 110540;
  return (lat, lng) => [(lng - lng0) * kx, -(lat - lat0) * kz];
}

/** 方位角（度，北 0、順時針）→ 中文八方位 */
export function compass(deg) {
  const n = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
  return n[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}
/** 鏡頭看的方向（three.js 世界向量 dx, dz；-z 為北）→ 方位角 */
export const headingOf = (dx, dz) => ((Math.atan2(dx, -dz) * 180 / Math.PI) + 360) % 360;

/** 小地圖上的相對位置：以 (px,pz) 為中心、鏡頭方位 hd 朝上，回傳 [右, 上]（公尺） */
export function toRadar(x, z, px, pz, hd) {
  const a = hd * Math.PI / 180, dx = x - px, dz = z - pz;
  // 先轉成「東、北」，再轉 -hd 讓面向朝上
  const e = dx, n = -dz;
  return [e * Math.cos(a) - n * Math.sin(a), e * Math.sin(a) + n * Math.cos(a)];
}

/** 最近的景點（略過太近的自己：minDist 公尺內不算） */
export function nearest(points, px, pz, { maxDist = Infinity, minDist = 0 } = {}) {
  let best = null, bd = Infinity;
  for (const p of points) { const d = Math.hypot(p.x - px, p.z - pz); if (d < bd && d <= maxDist && d >= minDist) { bd = d; best = p; } }
  return best ? { ...best, dist: bd } : null;
}
export const fmtDist = (m) => m >= 1000 ? (m / 1000).toFixed(m >= 10000 ? 0 : 1) + ' 公里' : Math.round(m / 10) * 10 + ' 公尺';

// ───────────────────────── 底圖 ─────────────────────────
function canvas2d(w, h) { const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }); return c; }
const polyPath = (ctx, pts, px) => { ctx.moveTo(...px(pts[0])); for (let i = 1; i < pts.length; i++) ctx.lineTo(...px(pts[i])); };

const ROAD = {
  motorway: [16, 'major'], trunk: [14, 'major'], primary: [12, 'major'], secondary: [10, 'road'], tertiary: [9, 'road'],
  motorway_link: [8, 'major'], trunk_link: [8, 'major'], primary_link: [8, 'major'], secondary_link: [7, 'road'], tertiary_link: [7, 'road'],
  residential: [7, 'road'], unclassified: [7, 'road'], living_street: [6, 'road'], service: [4.5, 'road'], pedestrian: [6, 'path'],
  footway: [2.2, 'path'], path: [2, 'path'], steps: [2, 'path'], cycleway: [2.2, 'path'], track: [3, 'path'],
};
const GREEN = t => /^(park|garden|playground|pitch|stadium)$/.test(t.leisure) || /^(grass|recreation_ground|meadow|cemetery)$/.test(t.landuse) || /^(grassland|scrub)$/.test(t.natural);
const WOOD = t => t.natural === 'wood' || t.landuse === 'forest';
const isLandmark = t => !!(t.name || t['name:zh']) && !!(t.historic || t.heritage || t.tourism === 'attraction' || t.tourism === 'museum' || t.amenity === 'place_of_worship' || t.religion);

/** 全臺街景：OSM 街廓（本地公尺）畫成底圖。回傳 { canvas, x0, z0, mpp, landmarks } */
export function streetBase(ways, R = 520, size = 1024) {
  const mpp = (2 * R) / size, c = canvas2d(size, size), ctx = c.getContext('2d');
  const px = ([x, z]) => [(x + R) / mpp, (z + R) / mpp], P = PALETTE, landmarks = [];
  ctx.fillStyle = P.land; ctx.fillRect(0, 0, size, size);
  const closed = w => w.pts.length > 2 && w.pts[0][0] === w.pts.at(-1)[0] && w.pts[0][1] === w.pts.at(-1)[1];
  const fill = (list, color, stroke) => { ctx.beginPath(); for (const w of list) polyPath(ctx, w.pts, px); ctx.fillStyle = color; ctx.fill('evenodd'); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); } };
  const areas = ways.filter(closed);
  fill(areas.filter(w => GREEN(w.tags)), P.green);
  fill(areas.filter(w => WOOD(w.tags)), P.wood);
  fill(areas.filter(w => w.tags.natural === 'beach'), P.sand);
  // 水域：深色填滿 → 內側一圈淺水帶 → 細沙線
  const water = areas.filter(w => w.tags.natural === 'water' || w.tags.water || w.tags.waterway === 'riverbank');
  if (water.length) {
    ctx.beginPath(); for (const w of water) polyPath(ctx, w.pts, px);
    ctx.fillStyle = P.water; ctx.fill('evenodd');
    ctx.save(); ctx.clip('evenodd'); ctx.strokeStyle = P.shallow; ctx.lineWidth = 9 / mpp; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
    ctx.strokeStyle = P.sand; ctx.lineWidth = Math.max(1.2, 1.6 / mpp); ctx.stroke();
  }
  for (const w of ways) if (w.tags.waterway && !closed(w)) { ctx.beginPath(); polyPath(ctx, w.pts, px); ctx.strokeStyle = P.river; ctx.lineCap = 'round'; ctx.lineWidth = ({ river: 18, canal: 10, stream: 3 }[w.tags.waterway] || 2.5) / mpp; ctx.stroke(); }
  // 道路：先畫全部外框再畫路面，路口才不會斷開
  const roads = ways.filter(w => ROAD[w.tags.highway] && w.tags.area !== 'yes' && w.tags.tunnel !== 'yes');
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const pass of ['case', 'fill']) for (const kind of ['path', 'road', 'major']) {
    ctx.beginPath(); let any = false, wmax = 0;
    for (const w of roads) { const [wd, k] = ROAD[w.tags.highway]; if (k !== kind) continue; any = true; wmax = Math.max(wmax, wd); polyPath(ctx, w.pts, px); }
    if (!any) continue;
    if (kind === 'path') { if (pass === 'fill') { ctx.strokeStyle = P.path; ctx.lineWidth = Math.max(1, 2 / mpp); ctx.setLineDash([3, 2]); ctx.stroke(); ctx.setLineDash([]); } continue; }
    ctx.strokeStyle = pass === 'case' ? P[kind === 'major' ? 'majorCase' : 'roadCase'] : P[kind]; ctx.lineWidth = (wmax + (pass === 'case' ? 2.5 : 0)) / mpp; ctx.stroke();
  }
  // 分別畫：細路寬、主幹道寬（上面一次畫同類最大寬度，這裡補上細一級的道路寬度差異不大，可接受）
  const rails = ways.filter(w => w.tags.railway && w.tags.railway !== 'platform' && w.tags.tunnel !== 'yes' && w.tags.railway !== 'subway');
  if (rails.length) { ctx.beginPath(); for (const w of rails) polyPath(ctx, w.pts, px); ctx.strokeStyle = P.rail; ctx.lineWidth = Math.max(1.4, 2.4 / mpp); ctx.setLineDash([6, 4]); ctx.stroke(); ctx.setLineDash([]); }
  // 建物：依高度三階
  const tiers = [[], [], []];
  for (const w of ways) {
    const t = w.tags; if (!t.building || t._inner || w.pts.length < 3) continue;
    tiers[heightTier(buildingHeight(t))].push(w);
    if (isLandmark(t)) { const n = w.pts.length; let x = 0, z = 0; for (const [a, b] of w.pts) { x += a; z += b; } landmarks.push({ x: x / n, z: z / n, name: t['name:zh'] || t.name, kind: 'landmark' }); }
  }
  tiers.forEach((list, i) => list.length && fill(list, P.tiers[i][0], P.tiers[i][1]));
  return { canvas: c, x0: -R, z0: -R, mpp, w: size, h: size, landmarks };
}

/** 島嶼全景：縣市界（GeoJSON，經緯度）畫成整座島的底圖。proj 為 projector(lat0,lng0) */
export function islandBase(geo, proj, { bounds = [118.0, 21.75, 122.25, 26.5], mpp = 260 } = {}) {
  const [w0, s0, e0, n0] = bounds, [x0, z0] = proj(n0, w0), [x1, z1] = proj(s0, e0);
  const W = Math.ceil((x1 - x0) / mpp), H = Math.ceil((z1 - z0) / mpp), c = canvas2d(W, H), ctx = c.getContext('2d'), P = PALETTE;
  const px = ([lng, lat]) => { const [x, z] = proj(lat, lng); return [(x - x0) / mpp, (z - z0) / mpp]; };
  ctx.beginPath();
  for (const f of geo.features || []) {
    const g = f.geometry; if (!g) continue;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const poly of polys) for (const ring of poly) if (ring.length > 2) { polyPath(ctx, ring, px); ctx.closePath(); }
  }
  ctx.lineJoin = 'round';
  ctx.strokeStyle = P.shallow; ctx.lineWidth = 9; ctx.stroke();      // 近岸淺水帶（約 1 公里寬）
  ctx.strokeStyle = P.sand; ctx.lineWidth = 2.4; ctx.stroke();        // 沙線
  ctx.fillStyle = P.land; ctx.fill('nonzero');
  ctx.strokeStyle = P.county; ctx.lineWidth = 0.8; ctx.stroke();      // 縣市界（淡）
  return { canvas: c, x0, z0, mpp, w: W, h: H };
}

// ───────────────────────── 畫面 ─────────────────────────
// 樣式直接寫在這裡（只有 3D 頁用到），和其他共用樣式檔分開
const CSS = `
.tw-radar{position:absolute;left:18px;bottom:20px;z-index:2;display:flex;flex-direction:column;align-items:flex-start;gap:5px;pointer-events:none;--rs:148px}
.tw-radar[data-size=l]{--rs:228px}.tw-radar[data-size=s]{--rs:34px}
.tw-radar-dial{pointer-events:auto;position:relative;width:var(--rs);height:var(--rs);padding:0;border:0;border-radius:50%;background:#7fb3cf;box-shadow:0 6px 18px rgba(20,36,30,.28),0 1px 3px rgba(20,36,30,.2);cursor:pointer;transition:width .22s cubic-bezier(.22,1,.36,1),height .22s cubic-bezier(.22,1,.36,1)}
.tw-radar-dial canvas{width:100%;height:100%;display:block;border-radius:50%}
.tw-radar-n{position:absolute;left:0;top:0;width:17px;height:17px;border-radius:50%;background:#a34730;color:#fffdf5;font:700 10px/17px Georgia,serif;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.25)}
.tw-radar[data-size=s] .tw-radar-dial{background:#253d35 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23fffdf5' stroke-width='1.8'%3E%3Ccircle cx='12' cy='12' r='8'/%3E%3Cpath d='M12 6l3 8-3-1.6L9 14z' fill='%23fffdf5'/%3E%3C/svg%3E") center/22px no-repeat}
.tw-radar[data-size=s] :is(canvas,.tw-radar-n,.tw-radar-cap){display:none}
.tw-radar-cap{margin:0;max-width:calc(var(--rs) + 70px);padding:2px 9px;border-radius:999px;background:rgba(32,53,46,.78);color:#fffdf5;font:600 11px/1.6 "Microsoft JhengHei","PingFang TC",system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tw-radar-cap:empty{display:none}
body.has-radar .view-caption{left:calc(var(--radar-w,148px) + 40px)}
body.has-radar.radar-s .view-caption{left:64px}
body.clean-view .tw-radar{opacity:0;transition:opacity .25s}
.studio-mode .tw-radar,body.story-flying .tw-radar{display:none}
@media (max-width:620px){.tw-radar{left:10px;top:12px;bottom:auto;--rs:92px}.tw-radar[data-size=l]{--rs:150px}.tw-radar[data-size=s]{--rs:30px}.tw-radar-cap{font-size:10px}body.has-radar .view-caption,body.has-radar.radar-s .view-caption{left:16px}}
@media (prefers-reduced-motion:reduce){.tw-radar-dial{transition:none}}`;
function injectCSS() { if (document.getElementById('twRadarCSS')) return; const s = document.createElement('style'); s.id = 'twRadarCSS'; s.textContent = CSS; document.head.append(s); }
/**
 * src：{ pose() → { x, z, hd, span }（本地公尺、方位角、半徑公尺）, bases: [底圖…], points: [{ x, z, name, kind }], bg }
 */
export function mountRadar(src, { host = document.getElementById('viewer') } = {}) {
  if (!host || document.querySelector('.tw-radar')) return null;
  const KEY = 'tw-radar-size';
  let big = (() => { try { return localStorage.getItem(KEY) || 'm'; } catch { return 'm'; } })();
  injectCSS();
  const wrap = document.createElement('div'); wrap.className = 'tw-radar';
  wrap.innerHTML = `<button type="button" class="tw-radar-dial" title="雷達小地圖：面向的方向朝上。點一下放大／縮小，按 M 鍵收合"><canvas aria-hidden="true"></canvas><span class="tw-radar-n" aria-hidden="true">N</span></button><p class="tw-radar-cap" aria-live="off"></p>`;
  host.append(wrap); document.body.classList.add('has-radar');
  const btn = wrap.querySelector('button'), cv = wrap.querySelector('canvas'), cap = wrap.querySelector('.tw-radar-cap'), north = wrap.querySelector('.tw-radar-n'), ctx = cv.getContext('2d');
  const apply = () => { wrap.dataset.size = big; document.body.classList.toggle('radar-s', big === 's'); document.body.style.setProperty('--radar-w', big === 'l' ? (innerWidth <= 620 ? '150px' : '228px') : innerWidth <= 620 ? '96px' : '148px'); btn.setAttribute('aria-label', big === 's' ? '展開雷達小地圖' : '雷達小地圖（點一下切換大小）'); try { localStorage.setItem(KEY, big); } catch { } last = null; };
  btn.onclick = () => { big = big === 'm' ? 'l' : big === 'l' ? 's' : 'm'; apply(); };
  addEventListener('keydown', e => { if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !e.target.isContentEditable) { big = big === 's' ? 'm' : 's'; apply(); } });
  let last = null, raf = 0, stop = false;
  apply();

  function draw(p) {
    const css = cv.clientWidth || 140, dpr = Math.min(2, devicePixelRatio || 1), S = Math.round(css * dpr);
    if (cv.width !== S) { cv.width = cv.height = S; }
    const r = S / 2, k = r / p.span, P = PALETTE;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, S, S);
    ctx.save(); ctx.beginPath(); ctx.arc(r, r, r - 1, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = src.bg || P.land; ctx.fillRect(0, 0, S, S);
    ctx.translate(r, r); ctx.rotate(-p.hd * Math.PI / 180); ctx.scale(k, k); ctx.translate(-p.x, -p.z);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    for (const b of src.bases) if (b) ctx.drawImage(b.canvas, b.x0, b.z0, b.w * b.mpp, b.h * b.mpp);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // 景點：今昔時光（紅）、全臺街景（綠）、OSM 地標（小紅點）
    const dot = (x, y, rad, fill) => { ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 1.5 * dpr; ctx.strokeStyle = P.ring; ctx.stroke(); };
    for (const q of src.points) {
      const [e, n] = toRadar(q.x, q.z, p.x, p.z, p.hd); if (Math.hypot(e, n) > p.span * 0.94) continue;
      const x = r + e * k, y = r - n * k;
      if (q.kind === 'landmark') dot(x, y, 2.6 * dpr, P.landmark); else dot(x, y, (q.kind === 'scene' ? 4.4 : 3.6) * dpr, q.kind === 'scene' ? P.scene : P.place);
    }
    ctx.restore();
    // 外圈與自己的位置（箭頭朝上＝面向）
    ctx.beginPath(); ctx.arc(r, r, r - 1.5 * dpr, 0, Math.PI * 2); ctx.lineWidth = 3 * dpr; ctx.strokeStyle = P.ring; ctx.stroke();
    ctx.beginPath(); ctx.arc(r, r, r - 3.5 * dpr, 0, Math.PI * 2); ctx.lineWidth = 1 * dpr; ctx.strokeStyle = 'rgba(37,61,53,.35)'; ctx.stroke();
    const a = 7 * dpr; ctx.beginPath(); ctx.moveTo(r, r - a * 1.25); ctx.lineTo(r + a * 0.8, r + a * 0.85); ctx.lineTo(r, r + a * 0.4); ctx.lineTo(r - a * 0.8, r + a * 0.85); ctx.closePath();
    ctx.fillStyle = P.me; ctx.fill(); ctx.lineWidth = 1.5 * dpr; ctx.strokeStyle = P.ring; ctx.stroke();
    // 北方標記沿外圈轉
    const t = -p.hd * Math.PI / 180, R0 = css / 2 - 1;
    north.style.transform = `translate(${R0 + Math.sin(t) * R0}px, ${R0 - Math.cos(t) * R0}px) translate(-50%,-50%)`;
    const near = nearest(src.points, p.x, p.z, { maxDist: p.span * 3, minDist: Math.min(25, p.span * 0.05) });
    cap.textContent = `面向${compass(p.hd)}` + (near ? `・${near.name} ${fmtDist(near.dist)}` : '');
  }
  function tick() {
    raf = 0; if (stop) return;
    if (!document.hidden && big !== 's' && !document.body.classList.contains('clean-view')) {
      let p = null; try { p = src.pose(); } catch { }
      if (p && Number.isFinite(p.x) && Number.isFinite(p.hd)) {
        const moved = !last || Math.abs(p.x - last.x) > p.span * 0.004 || Math.abs(p.z - last.z) > p.span * 0.004 || Math.abs(((p.hd - last.hd + 540) % 360) - 180) > 0.4 || Math.abs(p.span / last.span - 1) > 0.01 || cv.clientWidth !== last.w || p.rev !== last.rev;
        if (moved) { draw(p); last = { ...p, w: cv.clientWidth }; }
      }
    }
    setTimeout(() => { raf = requestAnimationFrame(tick); }, 66);   // 約每秒 15 次，不搶 3D 的繪圖時間
  }
  tick();
  return { el: wrap, redraw: () => { last = null; }, destroy() { stop = true; cancelAnimationFrame(raf); wrap.remove(); document.body.classList.remove('has-radar'); } };
}

// ───────────────────────── 兩種場景的接法 ─────────────────────────
async function placePoints(proj, base = document.baseURI) {
  const out = [];
  try {
    const [d, reg] = await Promise.all([fetch(new URL('data/places-101.json', base)).then(r => r.json()), fetch(new URL('data/scene-registry.json', base)).then(r => r.json()).catch(() => ({ scenes: [] }))]);
    const live = new Set();
    for (const s of reg.scenes || []) if (s.status === 'live' && Number.isFinite(s.lat) && Number.isFinite(s.lng)) { const [x, z] = proj(s.lat, s.lng); out.push({ x, z, name: String(s.name || '').replace(/\s.*$/, ''), kind: 'scene' }); live.add(s.id); }
    for (const p of d.places || []) if (!live.has(p.id) && Number.isFinite(p.lat)) { const [x, z] = proj(p.lat, p.lng); out.push({ x, z, name: p.name, kind: 'place' }); }
  } catch { }
  return out;
}

/** 全臺街景（src/streetscape）：api 為 createStreetscape 的回傳值 */
export async function radarForStreet(api, place) {
  const proj = projector(place.lat, place.lng), base = streetBase(api.data.ways);
  const points = [...base.landmarks, ...await placePoints(proj)];
  const cam = api.camera, ctl = api.controls, dir = new api.THREE.Vector3();
  return mountRadar({
    bases: [base], points,
    pose() {
      cam.getWorldDirection(dir); const c = api.state.walk ? cam.position : ctl.target;
      const span = api.state.walk ? 140 : Math.max(110, Math.min(520, cam.position.distanceTo(ctl.target) * 0.75));
      return { x: c.x, z: c.z, hd: headingOf(dir.x, dir.z), span };
    },
  });
}

/** 島嶼全景（src/world）：api 為 createWorld 的回傳值，用 api.view() 取經緯度與方位 */
export async function radarForWorld(api) {
  const lat0 = 23.7, lng0 = 121, proj = projector(lat0, lng0);
  const geo = await fetch(new URL('data/tw-counties.geo.json', document.baseURI)).then(r => r.json());
  const island = islandBase(geo, proj), points = await placePoints(proj);
  // 拉近到街區（半徑 6 公里內）時，縣市界底圖只剩一片陸地色 → 改用場景本身由正上方拍的鳥瞰小圖當底（街道、建物、河流都有）
  const near = await nearBase(api, proj);
  const bases = [island, null];
  return mountRadar({
    bases, points, bg: PALETTE.sea,
    pose() {
      const v = api.view(); const [x, z] = proj(v.lat, v.lng);
      const span = Math.max(900, Math.min(200000, v.d * 0.5));
      bases[1] = near ? near.update(v, x, z, span) : null;
      return { x, z, hd: ((v.hd % 360) + 360) % 360, span, rev: near?.rev };
    },
  });
}

/**
 * 島嶼全景近距離的鳥瞰底圖：用正交相機從正上方把已載入的 3D 圖磚畫進 256×256 小圖（約每秒最多一次、只在移動後），
 * 不另外下載資料。回傳 { update(view, x, z, span) → base | null }。
 */
export async function nearBase(api, proj, { size = 256, maxSpan = 6000 } = {}) {
  if (!api?.renderer || !api.scene || !api.frame) return null;
  let T; try { T = await import('three'); } catch { return null; }
  const rt = new T.WebGLRenderTarget(size, size), cam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 20000);
  cam.up.set(0, 0, -1);
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const c2 = cv.getContext('2d'), img = c2.createImageData(size, size), buf = new Uint8Array(size * size * 4);
  let base = null, at = null, t0 = 0, rev = 0;
  return {
    get rev() { return rev; },
    update(v, x, z, span) {
      if (span > maxSpan) return null;
      const R = span * 1.6, now = performance.now();
      const stale = !at || Math.hypot(x - at.x, z - at.z) > R * 0.25 || Math.abs(R / at.R - 1) > 0.3;
      if (stale && now - t0 > 900) {
        t0 = now;
        try {
          const [wx, wz] = api.frame.toWorld(v.lng, v.lat), y = (api.heightAt?.(wx, wz) || 0) + 4000;
          cam.left = -R; cam.right = R; cam.top = R; cam.bottom = -R; cam.near = 1; cam.far = 12000; cam.updateProjectionMatrix();
          cam.position.set(wx, y, wz); cam.lookAt(wx, y - 1, wz);
          const r = api.renderer, prev = r.getRenderTarget(), fog = api.scene.fog; api.scene.fog = null;
          r.setRenderTarget(rt); r.render(api.scene, cam); r.readRenderTargetPixels(rt, 0, 0, size, size, buf); r.setRenderTarget(prev); api.scene.fog = fog;
          // WebGL 的列是由下往上，翻過來
          for (let row = 0; row < size; row++) img.data.set(buf.subarray((size - 1 - row) * size * 4, (size - row) * size * 4), row * size * 4);
          for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
          c2.putImageData(img, 0, 0);
          at = { x, z, R }; rev++; base = { canvas: cv, x0: x - R, z0: z - R, w: size, h: size, mpp: 2 * R / size };
        } catch { return null; }
      }
      return base;
    },
  };
}
