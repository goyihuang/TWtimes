// 地標重建與 OSM 屋頂形狀的純函式測試（Node，無 DOM：貼圖為 null，只驗幾何與對位）
import { roofOf, emitRoof, parseColour, obbOf, ROOF_SHAPES } from '../src/streetscape/roofs.js';
import { placeLandmarks, locate } from '../src/landmarks/place.js';
import { LANDMARKS } from '../src/landmarks/registry.js';
import { BUILDERS } from '../src/landmarks/models.js';
import { createKit } from '../src/landmarks/kit.js';
const assert = (c, m) => { if (!c) { console.error('✗ ' + m); process.exit(1); } };

assert(parseColour('#A25344') === '#a25344' && parseColour('red') && parseColour('dark_grey') && !parseColour('xyz'), '顏色解析');
assert(roofOf({ building: 'yes' }, 100, 10).shape === 'flat', '沒標屋頂 → 平頂');
assert(roofOf({ building: 'temple' }, 200, 6).shape === 'temple', '廟宇預設燕尾脊');
const rect = [[0, 0], [20, 0], [20, 10], [0, 10]];
assert(Math.abs(obbOf(rect).len - 20) < 1e-6 && Math.abs(obbOf(rect).wid - 10) < 1e-6, 'OBB 長邊在 u');
for (const shape of ROOF_SHAPES.filter(s => s !== 'flat')) {
  let n = 0, maxY = 0; const ok = emitRoof(rect, 10, { shape, rh: 4 }, (a, b, c) => { n++; maxY = Math.max(maxY, a[1], b[1], c[1]); });
  assert(ok && n >= 2 && maxY <= 10 + 4 + 2.2 && maxY > 10.5, `${shape} 屋頂幾何（${n} 個三角形，頂 ${maxY.toFixed(1)}）`);
}
assert(!emitRoof([[0, 0], [20, 0], [20, 2], [2, 2], [2, 20], [0, 20]], 5, { shape: 'hipped', rh: 3 }, () => { }), 'L 形腳印維持平頂');

// 每個建造器都能在 Node 建出幾何，腳印與高度合理
for (const L of LANDMARKS) {
  const k = createKit(); const r = BUILDERS[L.builder](k, { L: 80, W: 50, ...(L.params || {}) }); const { group } = k.finish(L.id);
  let tris = 0; group.traverse(o => { if (o.geometry) tris += o.geometry.attributes.position.count / 3; });
  assert(r.footprint.length >= 4 && r.height > 20 && r.height < (L.maxH || 80) && tris > 500, `${L.name}：${Math.round(tris)} 個三角形、高 ${r.height} m`);
  assert(L.sources?.length && ['B', 'C'].includes(L.grade), `${L.name} 有依據與可信度`);
}
// 對位：OSM 同名優先、方位取最接近 heading 的軸；腳印內 OSM 方塊被隱藏
const ways = [
  { tags: { building: 'public', name: '國家戲劇院' }, pts: [[-50, -30], [50, -30], [50, 30], [-50, 30]] },
  { tags: { building: 'yes' }, pts: [[-5, -5], [5, -5], [5, 5], [-5, 5]] },
  { tags: { building: 'yes' }, pts: [[300, 0], [310, 0], [310, 10], [300, 10]] },
];
const at = locate(LANDMARKS.find(l => l.id === 'national-theater'), ways, null);
assert(at.how === 'OSM' && Math.abs(at.fit.L - 100) < 1e-6 && Math.abs(Math.sin(at.rotY)) < 1e-6 && Math.cos(at.rotY) < 0, '戲劇院依 OSM 對位、正面朝北、立面沿長邊');
const { placed } = placeLandmarks({ ways }, { origin: [25.03458, 121.52178], radius: 400 });
assert(placed.some(p => p.id === 'national-theater') && placed.some(p => p.id === 'cks-memorial-hall'), '戲劇院（OSM）與紀念堂（座標）都放上');
assert(ways[0].landmark && ways[1].landmark && !ways[2].landmark, '腳印內的 OSM 方塊隱藏、範圍外保留');
assert(!placeLandmarks({ ways: [] }, { origin: [22.99, 120.21], radius: 400 }).placed.length, '其他城市不放臺北地標');
console.log(`landmarks：${ROOF_SHAPES.length - 1} 種屋頂、${LANDMARKS.length} 處地標檢查通過`);

// 不規則（L 形）腳印的斜屋頂：內縮一圈蓋出坡面，不回平頂
{
  const { insetRing } = await import('../src/streetscape/roofs.js');
  const L = [[0, 0], [30, 0], [30, 10], [10, 10], [10, 30], [0, 30]]; // 逆時針（x 東 z 南的平面）
  const inner = insetRing(L, 2); assert(inner && inner.length === 6, 'L 形能內縮');
  let n = 0; const ok = emitRoof(L, 10, { shape: 'hipped', rh: 4 }, () => n++);
  assert(ok && n > 12, 'L 形斜屋頂有畫出來');
  console.log('inset roof ok');
}
