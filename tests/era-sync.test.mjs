// 年代資料同步：景點登記（scene-registry.json）與今昔對照（compare.json）的年代，必須和 3D 場景實際的年代檔（public/data/eras/*.json）一致。
// 起因（2026-11-30 檢驗）：臺北車站併進府城後，登記檔還是舊「五代站房」年代、對照頁指到不存在的年代，全臺地圖卡片和場景對不上。
// 規則：年代只在年代檔寫一次；登記檔用 eraFile 指向它。執行：node tests/era-sync.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const era = id => JSON.parse(read(`public/data/eras/${id}.json`));
const norm = y => (['今', '當代', 'today', '現在'].includes(String(y)) ? '今' : String(y));

// era-scene.js 的 INDEX：place → 年代檔
const INDEX = [...read('public/era-scene.js').matchAll(/\{ id: '([\w-]+)', place: '(\w+)'(?:, also: \[([^\]]*)\])?/g)]
  .flatMap(([, id, place, also]) => [place, ...(also ? [...also.matchAll(/'(\w+)'/g)].map(m => m[1]) : [])].map(p => [p, id]));
const byPlace = Object.fromEntries(INDEX);
assert.equal(byPlace.taipei, 'taipei-station', '臺北車站用五代站房時間軸');
assert.equal(byPlace.beimen, 'taipei-walls', '北門用府城城牆時間軸');

const { scenes } = JSON.parse(read('public/data/scene-registry.json'));
let n = 0;
for (const s of scenes) {
  const place = (s.entry || '').match(/place=(\w+)/)?.[1];
  if (place && byPlace[place]) assert.equal(s.eraFile, byPlace[place], `${s.id} 的 eraFile 應為 ${byPlace[place]}`);
  if (!s.eraFile) continue;
  const want = era(s.eraFile).eras.filter(e => !e.goto).map(e => norm(e.year));
  assert.deepEqual(s.eras.map(e => norm(e.year)), want, `${s.id} 登記年代與 ${s.eraFile}.json 不一致`); n++;
}
assert.ok(n >= 2);

const cmp = JSON.parse(read('public/data/compare.json')).scenes;
for (const c of cmp) {
  const id = byPlace[c.place]; if (!id) continue;
  const ids = new Set(era(id).eras.map(e => e.id));
  for (const e of c.eras) assert.ok(ids.has(e.scene), `對照 ${c.id} 年代 ${e.scene} 不在 ${id}.json`);
}

// 臺北車站每個年代都有鏡位與到府城的連結，府城每個年代都連回車站
for (const e of era('taipei-station').eras) { assert.ok(e.view?.at && e.view?.look, e.id + ' 缺鏡位'); assert.match(e.link?.href || '', /place=beimen&year=/); }
for (const e of era('taipei-walls').eras) assert.match(e.link?.href || '', /place=taipei&year=/);
const yearIn = (href, id) => assert.ok(era(id).eras.some(e => e.id === new URL(href, 'http://x/').searchParams.get('year')), href + ' 的年代不存在');
for (const e of era('taipei-station').eras) yearIn(e.link.href, 'taipei-walls');
for (const e of era('taipei-walls').eras) yearIn(e.link.href, 'taipei-station');
console.log('era-sync ok（登記 ' + n + ' 處、對照 ' + cmp.length + ' 組）');
