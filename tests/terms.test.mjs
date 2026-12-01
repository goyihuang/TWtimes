// 全站名詞與數字一致（src/shared/terms.js）＋全臺地圖起始鏡位（src/world/start.js）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TERMS, siteCounts } from '../src/shared/terms.js';
import { worldStart, DEFAULT_HOUR, ISLAND_VIEW } from '../src/world/start.js';

const registry = JSON.parse(readFileSync('public/data/scene-registry.json', 'utf8'));
const places = JSON.parse(readFileSync('public/data/places-101.json', 'utf8'));
const n = siteCounts({ registry, places });
assert.equal(n.scene3d, registry.scenes.filter(s => s.status === 'live').length);
assert.equal(n.street, places.places.length);
// 各頁的數字標題要用統一名詞，不能再出現「處已上線」「候選地」這類舊說法
const pages = { 'map.html': [TERMS.scene3d, TERMS.street], 'chronicle.html': [TERMS.story, TERMS.scene3d], 'src/shared/home-welcome.js': ['TERMS.scene3d', 'TERMS.street'] };
for (const [f, words] of Object.entries(pages)) {
  const src = readFileSync(f, 'utf8');
  for (const w of words) assert.ok(src.includes(w), `${f} 應使用「${w}」`);
  assert.ok(!/處已上線|候選地，/.test(src), `${f} 還有舊名詞`);
}

// 全臺地圖：沒帶地點 → 全島；只帶 id → 全島飛入；帶鏡位 → 照網址
const Q = s => new URLSearchParams(s);
assert.deepEqual(worldStart(Q('place=tw')), { island: true, intro: false });
assert.deepEqual(worldStart(Q('place=tw&id=tainan-station')), { island: false, intro: true });
assert.deepEqual(worldStart(Q('place=tw&id=tainan-station'), { reducedMotion: true }), { island: false, intro: false });
assert.deepEqual(worldStart(Q('place=tw&id=x&ll=23,120&d=900')), { island: false, intro: false });
assert.deepEqual(worldStart(Q('place=tw&ll=23,120')), { island: false, intro: false });
assert.deepEqual(worldStart(Q('place=tw&epochs=taipei-basin'), { epochs: true }), { island: false, intro: false });
assert.ok(DEFAULT_HOUR <= 16, '預設時刻要在冬天日落前');
assert.ok(ISLAND_VIEW.view.d >= 400000, '全島鳥瞰要看得到整座島');
console.log(`terms ok（${n.scene3d} 處 3D 今昔景點、${n.street} 處現代街景）`);
