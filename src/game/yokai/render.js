// 夜巡伏魔：畫圖（瀏覽器）。地圖切成 128 公尺的磚塊先畫好快取；人物、鬼怪每格現畫（可愛 Q 版）。
import { ROAD } from './world.js';

export const TILE = 128;
const INK = '#3a2e28';
const FONT = '"PingFang TC","Microsoft JhengHei","Noto Sans TC",sans-serif';

export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = n >> 8 & 255, b = n & 255;
  const m = v => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f);
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}
const lift = h => Math.min(h, 46) * 0.42;     // 斜俯視：建物往上「長」多少公尺

function path(c, pts, dx = 0, dy = 0) { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x + dx, y + dy) : c.moveTo(x + dx, y + dy)); }

/** 畫一塊地圖磚（tx,ty 是磚號），回傳 canvas */
export function drawTile(world, tx, ty, ppm) {
  const S = TILE * ppm, cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(S, S) : Object.assign(document.createElement('canvas'), { width: S, height: S });
  const c = cv.getContext('2d'), X0 = tx * TILE, Y0 = ty * TILE, X1 = X0 + TILE, Y1 = Y0 + TILE;
  c.scale(ppm, ppm); c.translate(-X0, -Y0);
  c.fillStyle = '#d8d3b3'; c.fillRect(X0, Y0, TILE, TILE);
  // 地面小紋理
  for (let i = 0; i < 26; i++) { const h = Math.sin((tx * 928 + ty * 131 + i) * 12.9898) * 43758.5453, fx = h - Math.floor(h), fy = (h * 7.13) % 1; c.fillStyle = 'rgba(160,150,110,.12)'; c.fillRect(X0 + fx * TILE, Y0 + Math.abs(fy) * TILE, 1.4, 1.4); }
  const hit = (bb, m = 0) => bb[2] >= X0 - m && bb[0] <= X1 + m && bb[3] >= Y0 - m && bb[1] <= Y1 + 50;
  // 公園
  for (const p of world.parks) {
    if (!hit(p.bbox ||= bboxOf(p.pts))) continue;
    path(c, p.pts); c.closePath(); c.fillStyle = '#b9d79a'; c.fill(); c.strokeStyle = '#8fb276'; c.lineWidth = .8; c.stroke();
  }
  // 鐵道
  for (const r of world.rails) { if (!hit(r.bbox ||= bboxOf(r.pts), 10)) continue; path(c, r.pts); c.strokeStyle = '#8a6d55'; c.lineWidth = 3; c.stroke(); c.strokeStyle = '#e9e3cc'; c.lineWidth = 1.4; c.setLineDash([2, 2]); c.stroke(); c.setLineDash([]); }
  // 道路：先描邊再填色
  c.lineCap = 'round'; c.lineJoin = 'round';
  const near = world.roads.filter(r => hit(r.bbox ||= bboxOf(r.pts), 20));
  for (const r of near) { const st = ROAD[r.type]; if (!st.edge) continue; path(c, r.pts); c.strokeStyle = st.edge; c.lineWidth = r.w + 2.2; c.stroke(); }
  for (const r of near) {
    const st = ROAD[r.type]; path(c, r.pts); c.strokeStyle = st.fill; c.lineWidth = r.w;
    if (!st.edge) c.setLineDash([2.2, 1.6]); c.stroke(); c.setLineDash([]);
    if (st.rank >= 3) { path(c, r.pts); c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = .5; c.setLineDash([4, 4]); c.stroke(); c.setLineDash([]); }
  }
  // 公園的樹（在路上面一點點也沒關係，插畫感）
  for (const p of world.parks) {
    if (!hit(p.bbox)) continue;
    const [a, b, cc, d] = p.bbox;
    for (let x = a + 4; x < cc; x += 9) for (let y = b + 4; y < d; y += 9) {
      const h = Math.abs(Math.sin(x * 12.9 + y * 78.2) * 43758.5) % 1; if (h < .45 || !inPoly(p.pts, x, y)) continue;
      const ox = x + (h - .5) * 5, oy = y + ((h * 7) % 1 - .5) * 5, rr = 2.6 + h * 1.6;
      c.fillStyle = 'rgba(60,80,40,.25)'; c.beginPath(); c.ellipse(ox + .8, oy + 1.2, rr, rr * .7, 0, 0, 7); c.fill();
      c.fillStyle = h > .75 ? '#6fa35a' : '#83b866'; c.beginPath(); c.arc(ox, oy - 1, rr, 0, 7); c.fill(); c.strokeStyle = '#4f7a3f'; c.lineWidth = .5; c.stroke();
    }
  }
  // 建物：牆面＋屋頂往上長（斜俯視插畫）
  for (const b of world.buildings) {
    if (!hit(b.bbox, 2)) continue;
    const up = b.roof ? 3 : lift(b.height);
    if (b.bbox[1] - up > Y1 || b.bbox[3] < Y0) continue;
    const wall = shade(b.color, -.38), wall2 = shade(b.color, -.22);
    if (!b.roof) {
      path(c, b.pts); c.closePath(); c.fillStyle = wall; c.fill();
      for (let i = 0; i + 1 < b.pts.length; i++) {
        const [ax, ay] = b.pts[i], [bx, by] = b.pts[i + 1];
        c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.lineTo(bx, by - up); c.lineTo(ax, ay - up); c.closePath();
        c.fillStyle = (bx - ax) > 0 ? wall : wall2; c.fill(); c.strokeStyle = 'rgba(58,46,40,.55)'; c.lineWidth = .35; c.stroke();
        // 窗戶小點
        const L = Math.hypot(bx - ax, by - ay);
        if (up > 5 && L > 6) for (let s = 3; s < L - 2; s += 4) for (let z = 3; z < up - 1; z += 3.4) {
          const t = s / L; c.fillStyle = (Math.floor(s + z) % 3 === 0) ? 'rgba(255,226,140,.85)' : 'rgba(40,50,70,.35)'; c.fillRect(ax + (bx - ax) * t - .6, ay + (by - ay) * t - z - 1, 1.2, 1.4);
        }
      }
    }
    path(c, b.pts, 0, -up); c.closePath(); c.fillStyle = b.roof ? 'rgba(200,180,150,.55)' : b.color; c.fill();
    c.strokeStyle = INK; c.lineWidth = .6; c.stroke();
    if (!b.roof && b.height > 14) { path(c, b.pts, 0, -up); c.closePath(); c.save(); c.clip(); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; c.stroke(); c.restore(); }
  }
  return cv;
}
export function bboxOf(pts) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of pts) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; } return [a, b, c, d]; }
export function inPoly(p, x, y) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }

/** 路名標籤（每條有名字的大路一個） */
export function roadLabels(world) {
  const seen = new Map();
  for (const r of world.roads) {
    if (!r.name || ROAD[r.type].rank < 2) continue;
    let best = null, bl = 0;
    for (let i = 0; i + 1 < r.pts.length; i++) { const l = Math.hypot(r.pts[i + 1][0] - r.pts[i][0], r.pts[i + 1][1] - r.pts[i][1]); if (l > bl) { bl = l; best = i; } }
    if (bl < 40) continue;
    const [ax, ay] = r.pts[best], [bx, by] = r.pts[best + 1];
    let ang = Math.atan2(by - ay, bx - ax); if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
    const lab = { name: r.name, x: (ax + bx) / 2, y: (ay + by) / 2, ang };
    const list = seen.get(r.name) || []; if (list.every(o => Math.hypot(o.x - lab.x, o.y - lab.y) > 260)) list.push(lab); seen.set(r.name, list);
  }
  return [...seen.values()].flat();
}

/** 小地圖（整張） */
export function drawMinimap(world, scale) {
  const W = Math.ceil(world.proj.W * scale), H = Math.ceil(world.proj.H * scale);
  const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = cv.getContext('2d');
  c.fillStyle = '#efe8d2'; c.fillRect(0, 0, W, H); c.scale(scale, scale);
  for (const p of world.parks) { path(c, p.pts); c.closePath(); c.fillStyle = '#b9d79a'; c.fill(); }
  for (const b of world.buildings) { if (b.roof) continue; path(c, b.pts); c.closePath(); c.fillStyle = shade(b.color, -.1); c.fill(); }
  c.lineCap = 'round';
  for (const r of world.roads) { if (ROAD[r.type].rank < 0) continue; path(c, r.pts); c.strokeStyle = ROAD[r.type].rank >= 3 ? '#e0b36a' : '#fffaf0'; c.lineWidth = Math.max(r.w, 1.5 / scale); c.stroke(); }
  return cv;
}

// ───────── 角色（以 ppm=4 為準設計，k = ppm/4） ─────────
function shadow(c, x, y, r) { c.fillStyle = 'rgba(40,30,30,.22)'; c.beginPath(); c.ellipse(x, y, r, r * .42, 0, 0, 7); c.fill(); }

/** 小臺（現代制服：白襯衫、淺藍領結、深藍百褶裙；深棕鮑伯短髮、齊瀏海；cast.json） */
export function drawHero(c, x, y, k, p, col, t) {
  const bob = p.moving ? Math.abs(Math.sin(t * 12)) * 1.4 * k : 0, fx = p.face[0] < -0.2 ? -1 : p.face[0] > 0.2 ? 1 : 0, back = p.face[1] < -0.5;
  shadow(c, x, y, 7 * k);
  if (p.inv > 0 && Math.floor(t * 18) % 2) c.globalAlpha = .45;
  c.save(); c.translate(x, y - bob); c.scale(k, k); c.lineWidth = 1.3; c.strokeStyle = INK;
  if (p.ride) { // 腳踏車
    c.strokeStyle = INK; c.lineWidth = 1.6; c.beginPath(); c.arc(-7, -2, 4, 0, 7); c.stroke(); c.beginPath(); c.arc(7, -2, 4, 0, 7); c.stroke();
    c.strokeStyle = '#f2b632'; c.lineWidth = 2; c.beginPath(); c.moveTo(-7, -2); c.lineTo(0, -9); c.lineTo(7, -2); c.stroke(); c.lineWidth = 1.3; c.strokeStyle = INK;
  }
  const legY = p.ride ? -8 : 0, sw = p.moving && !p.ride ? Math.sin(t * 12) * 2 : 0;
  c.fillStyle = col.skin; c.fillRect(-3.4 + sw * .3, legY - 9, 2.4, 9); c.fillRect(1 - sw * .3, legY - 9, 2.4, 9);
  c.fillStyle = '#fff'; c.fillRect(-3.8 + sw * .3, legY - 2.4, 3, 2.4); c.fillRect(.8 - sw * .3, legY - 2.4, 3, 2.4);
  // 裙子
  c.fillStyle = col.skirt; c.beginPath(); c.moveTo(-5, legY - 15); c.lineTo(5, legY - 15); c.lineTo(7.4, legY - 8); c.lineTo(-7.4, legY - 8); c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,.25)'; for (let i = -4; i <= 4; i += 2.6) { c.beginPath(); c.moveTo(i, legY - 14); c.lineTo(i * 1.4, legY - 8.5); c.stroke(); } c.strokeStyle = INK;
  // 身體（襯衫）
  c.fillStyle = col.shirt; c.beginPath(); c.roundRect(-5, legY - 24, 10, 10, 3); c.fill(); c.stroke();
  // 手臂
  c.fillStyle = col.skin; c.beginPath(); c.roundRect(-7.6, legY - 22 - sw * .4, 2.8, 8, 1.4); c.fill(); c.beginPath(); c.roundRect(4.8, legY - 22 + sw * .4, 2.8, 8, 1.4); c.fill();
  // 葫蘆（收妖器）掛腰
  c.fillStyle = '#e39a3b'; c.beginPath(); c.arc(fx >= 0 ? 6.4 : -6.4, legY - 13, 2.4, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.arc(fx >= 0 ? 6.4 : -6.4, legY - 16.4, 1.6, 0, 7); c.fill(); c.stroke();
  // 領結
  if (!back) { c.fillStyle = col.bow; c.beginPath(); c.moveTo(0, legY - 22); c.lineTo(-3, legY - 23.6); c.lineTo(-3, legY - 20.4); c.closePath(); c.moveTo(0, legY - 22); c.lineTo(3, legY - 23.6); c.lineTo(3, legY - 20.4); c.closePath(); c.fill(); }
  // 頭
  const hy = legY - 32;
  c.fillStyle = col.hair; c.beginPath(); c.arc(0, hy, 9.6, 0, 7); c.fill(); c.stroke();          // 後髮
  c.fillRect(-9.6, hy, 19.2, 6.4); c.beginPath(); c.moveTo(-9.6, hy + 6.4); c.lineTo(9.6, hy + 6.4); c.stroke();
  if (!back) {
    c.fillStyle = col.skin; c.beginPath(); c.ellipse(fx * 1.2, hy + 1.4, 7.4, 7.2, 0, 0, 7); c.fill();
    c.fillStyle = col.hair; c.beginPath(); c.moveTo(-8.6 + fx, hy - 1.6); c.quadraticCurveTo(fx, hy - 11, 8.6 + fx, hy - 1.6); c.lineTo(8.6 + fx, hy - 2.4); c.lineTo(-8.6 + fx, hy - 2.4); c.closePath(); c.fill();
    c.fillRect(-8.6 + fx, hy - 4, 17.2, 2.6);                                                          // 齊瀏海
    c.fillStyle = INK; c.beginPath(); c.ellipse(-2.8 + fx * 2, hy + 2, 1, 1.4, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(2.8 + fx * 2, hy + 2, 1, 1.4, 0, 0, 7); c.fill();
    c.fillStyle = 'rgba(240,120,120,.45)'; c.beginPath(); c.arc(-4.6 + fx * 2, hy + 4.4, 1.5, 0, 7); c.fill(); c.beginPath(); c.arc(4.6 + fx * 2, hy + 4.4, 1.5, 0, 7); c.fill();
  }
  c.restore(); c.globalAlpha = 1;
}

/** 鬼怪：三種外型 */
export function drawSpirit(c, x, y, k, g, kinds, t, alpha = 1, sepia = false) {
  const col = sepia ? '#c9a87a' : kinds[g.kind].color, fl = Math.sin(t * 3 + g.x) * 2.2 * k, s = g.suck ? Math.max(.2, 1 - g.suck) : 1;
  c.save(); c.globalAlpha = alpha; shadow(c, x, y, 6 * k * s);
  c.translate(x, y - 12 * k + fl); c.scale(k * s, k * s); c.lineWidth = 1.3; c.strokeStyle = INK;
  if (g.kind === 'sly') { // 狐狸尾巴、耳朵
    c.fillStyle = col; c.beginPath(); c.ellipse(9, 4, 6, 3, -0.6 + Math.sin(t * 6) * .2, 0, 7); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-7, -8); c.lineTo(-4, -16); c.lineTo(-1, -9); c.fill(); c.stroke(); c.beginPath(); c.moveTo(7, -8); c.lineTo(4, -16); c.lineTo(1, -9); c.fill(); c.stroke();
  }
  if (g.kind === 'fierce') { c.fillStyle = '#f4d35e'; c.beginPath(); c.moveTo(-6, -8); c.lineTo(-5, -15); c.lineTo(-2, -9); c.fill(); c.stroke(); c.beginPath(); c.moveTo(6, -8); c.lineTo(5, -15); c.lineTo(2, -9); c.fill(); c.stroke(); }
  // 身體：上圓下波浪
  c.fillStyle = col; c.beginPath(); c.arc(0, -2, 9, Math.PI, 0);
  const w = Math.sin(t * 8 + g.x) * 1.2; c.lineTo(9, 7); c.quadraticCurveTo(6, 10 + w, 4.5, 7); c.quadraticCurveTo(1.5, 10 - w, 0, 7); c.quadraticCurveTo(-1.5, 10 + w, -4.5, 7); c.quadraticCurveTo(-6, 10 - w, -9, 7); c.closePath(); c.fill(); c.stroke();
  // 臉
  c.fillStyle = INK;
  if (g.stun > 0) { c.lineWidth = 1.2; for (const ex of [-3.4, 3.4]) { c.beginPath(); c.moveTo(ex - 1.6, -3.6); c.lineTo(ex + 1.6, -.4); c.moveTo(ex + 1.6, -3.6); c.lineTo(ex - 1.6, -.4); c.stroke(); } }
  else { c.beginPath(); c.ellipse(-3.4, -2, 1.3, 1.9, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(3.4, -2, 1.3, 1.9, 0, 0, 7); c.fill(); }
  if (g.kind === 'fierce' && !(g.stun > 0)) { c.lineWidth = 1.4; c.beginPath(); c.moveTo(-5.6, -6); c.lineTo(-1.6, -4.4); c.moveTo(5.6, -6); c.lineTo(1.6, -4.4); c.stroke(); c.beginPath(); c.arc(0, 3.4, 2.4, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
  else if (g.kind === 'meek') { c.fillStyle = 'rgba(240,120,130,.6)'; c.beginPath(); c.arc(-5.6, 1.2, 1.7, 0, 7); c.fill(); c.beginPath(); c.arc(5.6, 1.2, 1.7, 0, 7); c.fill(); c.strokeStyle = INK; c.beginPath(); c.arc(0, 1.4, 1.8, .2, Math.PI - .2); c.stroke(); }
  else { c.beginPath(); c.moveTo(-2, 2.4); c.lineTo(0, 3.6); c.lineTo(2, 2.4); c.stroke(); }
  if (g.landmark) { c.fillStyle = '#c23a2b'; c.strokeStyle = '#f4d35e'; c.lineWidth = 1; c.beginPath(); c.moveTo(-6, -10); c.lineTo(0, -14.5); c.lineTo(6, -10); c.closePath(); c.fill(); c.stroke(); }
  c.restore();
  if (g.stun > 0) { c.fillStyle = '#f4d35e'; for (let i = 0; i < 3; i++) { const a = t * 4 + i * 2.1; star(c, x + Math.cos(a) * 9 * k, y - 26 * k + Math.sin(a) * 3 * k, 2.4 * k); } }
}
function star(c, x, y, r) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * .45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill(); }

/** 路人：人、動物、小怪獸 */
export function drawFolk(c, x, y, k, f, kind, t) {
  const bob = f.moving ? Math.abs(Math.sin(t * 9 + f.x)) * k : 0;
  shadow(c, x, y, (kind.type === 'animal' ? 4 : 5.5) * k);
  c.save(); c.translate(x, y - bob); c.scale(k, k); c.lineWidth = 1.1; c.strokeStyle = INK;
  if (kind.type === 'human') {
    c.fillStyle = '#5b4a40'; c.fillRect(-3, -7, 2.2, 7); c.fillRect(.8, -7, 2.2, 7);
    c.fillStyle = kind.body; c.beginPath(); c.roundRect(-5, -18, 10, 12, 3.5); c.fill(); c.stroke();
    c.fillStyle = kind.head; c.beginPath(); c.arc(0, -23.5, 6.5, 0, 7); c.fill(); c.stroke();
    c.fillStyle = kind.id === 'grandma' ? '#d9d4cc' : kind.id === 'uncle' ? '#9a9a9a' : '#3b2b22';
    c.beginPath(); c.arc(0, -25, 6.6, Math.PI, 0); c.fill();
    c.fillStyle = INK; c.fillRect(-2.6, -23, 1.2, 1.6); c.fillRect(1.4, -23, 1.2, 1.6);
  } else if (kind.type === 'animal') {
    if (kind.id === 'pigeon' || kind.id === 'magpie') {
      c.fillStyle = kind.body; c.beginPath(); c.ellipse(0, -4, 4.4, 3.4, 0, 0, 7); c.fill(); c.stroke();
      if (kind.id === 'magpie') { c.beginPath(); c.moveTo(-4, -4); c.lineTo(-11, -2); c.lineTo(-4, -2.4); c.fill(); c.stroke(); }
      c.fillStyle = kind.head; c.beginPath(); c.arc(3.4, -7.4, 2.4, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#f2a33a'; c.beginPath(); c.moveTo(5.6, -7.6); c.lineTo(7.6, -7); c.lineTo(5.6, -6.4); c.fill();
    } else {
      c.fillStyle = kind.body; c.beginPath(); c.ellipse(0, -4.4, 6, 4, 0, 0, 7); c.fill(); c.stroke();
      c.beginPath(); c.arc(5, -9, 4, 0, 7); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(2.6, -12); c.lineTo(3.4, -15.4); c.lineTo(5, -12.6); c.fill(); c.stroke(); c.beginPath(); c.moveTo(5.6, -12.6); c.lineTo(7.4, -15.4); c.lineTo(8, -11.6); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-6, -5); c.quadraticCurveTo(-10, -10 + Math.sin(t * 10) * 2, -8, -11); c.stroke();
      c.fillStyle = INK; c.fillRect(5.6, -9.8, 1, 1.2); c.fillRect(3.2, -9.8, 1, 1.2);
      if (kind.id === 'shiba') { c.fillStyle = '#fff'; c.beginPath(); c.arc(5.4, -7.4, 2, 0, Math.PI); c.fill(); }
    }
  } else {
    c.fillStyle = kind.body;
    if (kind.id === 'riceball') { c.beginPath(); c.moveTo(0, -18); c.quadraticCurveTo(9, -4, 7, 0); c.lineTo(-7, 0); c.quadraticCurveTo(-9, -4, 0, -18); c.fill(); c.stroke(); c.fillStyle = '#2f3b2f'; c.fillRect(-5, -6, 10, 6); }
    else if (kind.id === 'cloud') { for (const [a, b, r] of [[-4, -8, 5], [3, -10, 6], [6, -5, 4.4], [-6, -4, 4]]) { c.beginPath(); c.arc(a, b, r, 0, 7); c.fill(); c.stroke(); } }
    else { c.beginPath(); c.ellipse(0, -7, 8, 6, 0, 0, 7); c.fill(); c.stroke(); c.strokeStyle = '#a8742e'; c.beginPath(); c.ellipse(0, -7, 5, 3.4, 0, 0, 7); c.stroke(); c.strokeStyle = INK; }
    c.fillStyle = INK; c.beginPath(); c.arc(-2.4, -8, 1, 0, 7); c.fill(); c.beginPath(); c.arc(2.4, -8, 1, 0, 7); c.fill();
    c.fillStyle = 'rgba(240,120,130,.6)'; c.beginPath(); c.arc(-4.4, -6, 1.3, 0, 7); c.fill(); c.beginPath(); c.arc(4.4, -6, 1.3, 0, 7); c.fill();
  }
  c.restore();
}

export function drawCar(c, x, y, k, car, t) {
  c.save(); c.translate(x, y); c.rotate(car.ang); c.scale(k, k);
  c.fillStyle = 'rgba(40,30,30,.22)'; c.beginPath(); c.roundRect(-9, -3.4, 18, 9, 3); c.fill();
  c.fillStyle = car.color; c.strokeStyle = INK; c.lineWidth = 1.1; c.beginPath(); c.roundRect(-9, -5, 18, 10, 3.4); c.fill(); c.stroke();
  c.fillStyle = 'rgba(190,225,240,.95)'; c.beginPath(); c.roundRect(1.6, -3.8, 4.4, 7.6, 1.4); c.fill(); c.beginPath(); c.roundRect(-6.6, -3.4, 3.4, 6.8, 1.2); c.fill();
  c.fillStyle = '#fff6b0'; c.fillRect(8, -4, 1.4, 2); c.fillRect(8, 2, 1.4, 2);
  if (car.taxi) { c.fillStyle = '#fffbe8'; c.fillRect(-2, -1.6, 3, 3.2); }
  c.restore();
}
export function drawBike(c, x, y, k) {
  c.save(); c.translate(x, y); c.scale(k, k); c.lineWidth = 1.3; c.strokeStyle = INK;
  c.beginPath(); c.arc(-5, -3, 3, 0, 7); c.stroke(); c.beginPath(); c.arc(5, -3, 3, 0, 7); c.stroke();
  c.strokeStyle = '#f2b632'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(-5, -3); c.lineTo(-1, -8); c.lineTo(5, -3); c.moveTo(-1, -8); c.lineTo(4, -9); c.stroke();
  c.restore();
}
export function drawItem(c, x, y, k, kind, t) {
  const fl = Math.sin(t * 3 + x) * 1.5 * k;
  shadow(c, x, y, 3.6 * k);
  c.save(); c.translate(x, y - 8 * k + fl); c.scale(k, k); c.strokeStyle = INK; c.lineWidth = 1;
  if (kind.id === 'boba') { c.fillStyle = kind.color; c.beginPath(); c.moveTo(-3.6, -5); c.lineTo(3.6, -5); c.lineTo(2.8, 5); c.lineTo(-2.8, 5); c.closePath(); c.fill(); c.stroke(); c.fillStyle = INK; for (const [a, b] of [[-1.4, 3], [1, 3.4], [0, 1.8]]) { c.beginPath(); c.arc(a, b, .9, 0, 7); c.fill(); } c.strokeStyle = '#e35d5d'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(1, -5); c.lineTo(2.4, -9); c.stroke(); }
  else if (kind.id === 'guabao') { c.fillStyle = kind.color; c.beginPath(); c.ellipse(0, 0, 5.4, 3.6, 0, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#9b5b36'; c.fillRect(-3.6, -.6, 7.2, 1.6); c.fillStyle = '#6fae5a'; c.fillRect(-2, -1.6, 3, 1); }
  else if (kind.id === 'douhua') { c.fillStyle = '#c9a272'; c.beginPath(); c.arc(0, 0, 5, 0, Math.PI); c.fill(); c.stroke(); c.fillStyle = kind.color; c.beginPath(); c.ellipse(0, 0, 5, 1.6, 0, 0, 7); c.fill(); c.stroke(); }
  else { c.fillStyle = kind.color; c.beginPath(); c.roundRect(-4.4, -3.4, 8.8, 6.8, 1.4); c.fill(); c.stroke(); c.strokeStyle = '#b37a1c'; c.strokeRect(-2.6, -1.6, 5.2, 3.2); }
  c.restore();
  c.fillStyle = 'rgba(255,240,170,.7)'; star(c, x + 6 * k, y - 15 * k + fl, 1.8 * k);
}
export function drawChest(c, x, y, k, t) {
  shadow(c, x, y, 7 * k);
  c.save(); c.translate(x, y); c.scale(k, k); c.strokeStyle = INK; c.lineWidth = 1.2;
  c.fillStyle = '#c23a2b'; c.beginPath(); c.roundRect(-7, -10, 14, 10, 2); c.fill(); c.stroke();
  c.fillStyle = '#d94c3d'; c.beginPath(); c.roundRect(-7.4, -14, 14.8, 5, 2.4); c.fill(); c.stroke();
  c.fillStyle = '#f4d35e'; c.fillRect(-1.6, -11, 3.2, 4); c.strokeRect(-1.6, -11, 3.2, 4);
  c.restore();
  c.fillStyle = 'rgba(255,230,120,.8)'; star(c, x + Math.cos(t * 2) * 9 * k, y - 18 * k, 2 * k);
}
/** 城門小圖示（今日樣貌；西門已拆，只畫基座） */
export function drawGate(c, x, y, k, name, qing) {
  c.save(); c.translate(x, y); c.scale(k, k); c.strokeStyle = INK; c.lineWidth = 1.2;
  c.fillStyle = '#b8aa92'; c.beginPath(); c.roundRect(-13, -12, 26, 12, 1.5); c.fill(); c.stroke();
  c.fillStyle = '#4a3b33'; c.beginPath(); c.arc(0, 0, 4.4, Math.PI, 0); c.fill();
  if (name !== '西門' || qing) {
    const green = !qing && name !== '北門';
    c.fillStyle = '#e9dfc9'; c.fillRect(-9, -19, 18, 7); c.strokeRect(-9, -19, 18, 7);
    c.fillStyle = green ? '#4f9a6f' : '#8c4a32'; c.beginPath(); c.moveTo(-14, -18); c.quadraticCurveTo(0, -25, 14, -18); c.lineTo(10, -24); c.quadraticCurveTo(0, -29, -10, -24); c.closePath(); c.fill(); c.stroke();
  }
  c.restore();
  c.font = `bold ${Math.round(11 * Math.max(.8, k))}px ${FONT}`; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = 'rgba(255,250,235,.95)'; c.strokeText(name, x, y + 12 * k); c.fillStyle = INK; c.fillText(name, x, y + 12 * k);
}
export function drawTalisman(c, x, y, ang, k, thunder) {
  c.save(); c.translate(x, y); c.rotate(ang); c.scale(k, k);
  c.fillStyle = thunder ? '#9fd8ff' : '#f7d748'; c.strokeStyle = INK; c.lineWidth = .8; c.fillRect(-4.6, -2.2, 9.2, 4.4); c.strokeRect(-4.6, -2.2, 9.2, 4.4);
  c.strokeStyle = '#c23a2b'; c.lineWidth = 1; c.beginPath(); c.moveTo(-3, 0); c.lineTo(-1, -1.2); c.lineTo(1, 1.2); c.lineTo(3, 0); c.stroke();
  c.restore();
}
export function drawWisp(c, x, y, k, t) {
  const r = (3.4 + Math.sin(t * 20) * .5) * k;
  const g = c.createRadialGradient(x, y, 0, x, y, r * 2.2); g.addColorStop(0, 'rgba(230,220,255,1)'); g.addColorStop(.4, 'rgba(150,110,230,.9)'); g.addColorStop(1, 'rgba(120,80,200,0)');
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 2.2, 0, 7); c.fill();
}
export function bubble(c, x, y, text, k) {
  c.font = `${Math.round(12 * Math.max(.85, Math.min(1.2, k)))}px ${FONT}`; const w = Math.min(c.measureText(text).width, 220) + 14, h = 22;
  c.fillStyle = 'rgba(255,253,245,.96)'; c.strokeStyle = INK; c.lineWidth = 1.2;
  c.beginPath(); c.roundRect(x - w / 2, y - h - 8, w, h, 8); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(x - 4, y - 8.6); c.lineTo(x, y - 2); c.lineTo(x + 4, y - 8.6); c.fill();
  c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x, y - h / 2 - 8, 220); c.textBaseline = 'alphabetic';
}
export { FONT, INK };
