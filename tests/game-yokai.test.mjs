// 夜巡伏魔（game.html#yokai）：資料、地圖、擺鬼、血量、升級、寶箱、存檔（docs/game.md「夜巡伏魔」）
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { buildWorld } from '../src/game/yokai/world.js';
import { validateYokai, placeSpirits, blocked, nearestFree, hurt, heal, maxHp, stats, levelOf, xpFor, perkChoices, canCapture, openChest, catchSpirit, caughtCount, loadSave, writeSave, freshSave } from '../src/game/yokai/logic.js';

const J = f => JSON.parse(readFileSync(f, 'utf8'));
const D = J('public/data/game/yokai-taipei.json');
const B = Object.fromEntries(J('public/data/buildings.json').buildings.map(b => [b.id, b]));
const S = Object.fromEntries(J('public/data/chronicle.json').stories.map(s => [s.id, s]));
assert.deepEqual(validateYokai(D, { buildings: B, stories: S }), [], '夜巡伏魔資料有錯');

// 主角用今昔時空的 cast.json（不另做一份）；小臺未成年，只有冒險、沒有戀愛線
const cast = J('public/data/cast.json');
assert.ok(cast.leads.some(l => l.id === D.hero.cast), '主角要在 cast.json');
assert.ok(existsSync('public/' + D.hero.portrait), '缺主角頭像 ' + D.hero.portrait);
assert.ok(!/戀|約會|喜歡你/.test(JSON.stringify(D)), '夜巡伏魔不能有戀愛內容');
assert.ok(existsSync('public/' + D.map.osm), '缺街道資料 ' + D.map.osm);

// 地圖與擺鬼
const world = buildWorld(J('public/' + D.map.osm), D.map.clip), { proj, grid } = world;
assert.ok(world.roads.length > 500 && world.buildings.length > 500, '街道或建物太少');
assert.ok(proj.W > 1500 && proj.H > 1500, '地圖範圍太小');
const sp = placeSpirits(D, { proj, grid, buildings: B, stories: S });
assert.ok(sp.length >= 60, '鬼怪要 60 隻，現在 ' + sp.length);
assert.ok(sp.length >= D.goal, '鬼比過關門檻少');
assert.equal(new Set(sp.map(g => g.id)).size, sp.length, '鬼怪 id 重複');
for (const k of ['fierce', 'sly', 'meek']) assert.ok(sp.filter(g => g.kind === k).length >= 10, k + ' 太少');
for (const g of sp) {
  assert.ok(g.x > 0 && g.y > 0 && g.x < proj.W && g.y < proj.H, g.id + ' 在地圖外');
  assert.ok(!blocked(grid, g.x, g.y), g.id + ' 卡在建物裡');
}
// 地點鬼離它的地點不遠（建物或故事位置）
for (const s of D.spirits) {
  const g = sp.find(x => x.id === s.id), ll = s.ll || [B[s.building].lat, B[s.building].lng], [x, y] = proj.fromLL(...ll);
  assert.ok(Math.hypot(g.x - x, g.y - y) < 70, `${s.id} 離 ${s.building || s.story} 太遠`);
}
// 同一份資料擺出來的位置一樣（每個人的鬼藏在同一處）
const sp2 = placeSpirits(D, { proj, grid, buildings: B, stories: S });
assert.deepEqual(sp2.map(g => [g.id, Math.round(g.x), Math.round(g.y)]), sp.map(g => [g.id, Math.round(g.x), Math.round(g.y)]));
// 出生點、寶箱走得到
assert.ok(nearestFree(grid, ...proj.fromLL(...D.map.spawn), { road: true }), '出生點找不到路');
for (const c of D.chests) assert.ok(nearestFree(grid, ...proj.fromLL(B[c.building].lat, B[c.building].lng), { road: true }), c.id + ' 放不下');
for (const [lat, lng] of D.map.wall1884.line) { const [x, y] = proj.fromLL(lat, lng); assert.ok(x > 0 && y > 0 && x < proj.W && y < proj.H, '城牆線超出地圖'); }

// 血量：3 滴血、被打扣半滴、補血不超過上限
const sv = freshSave();
assert.equal(maxHp(sv), 6, '一開始 3 滴血（6 個半滴）');
assert.equal(hurt(6), 5); assert.equal(hurt(1), 0); assert.equal(hurt(0), 0);
assert.equal(heal(5, 2, 6), 6); assert.equal(heal(3, 1, 6), 4);
for (const it of D.items.kinds) assert.ok(it.heal === 1 || it.heal === 2, it.id + ' 補血要是半滴或一滴');

// 升級與永久能力
assert.equal(levelOf(0), 1); assert.equal(levelOf(xpFor(1)), 2); assert.equal(levelOf(xpFor(1) - 1), 1);
const ch = perkChoices(sv, D, 2); assert.equal(ch.length, 3); assert.equal(new Set(ch.map(p => p.id)).size, 3);
assert.deepEqual(perkChoices(sv, D, 2), ch, '同一級抽到的能力要一樣');
const maxed = { ...sv, perks: Object.fromEntries(D.perks.map(p => [p.id, p.max])) };
assert.equal(perkChoices(maxed, D, 9).length, 0, '全部滿級就不再抽');
assert.equal(maxHp({ ...sv, perks: { heart: 1 } }), 8, '血格 +1');
assert.ok(stats({ ...sv, perks: { atk: 2 } }, D).dmg === stats(sv, D).dmg + 2);

// 寶箱：法器、血格；同一個寶箱只能開一次
const s2 = freshSave();
assert.equal(openChest(s2, { id: 'a', gives: 'heart' }), 'heart'); assert.equal(maxHp(s2), 8);
assert.equal(openChest(s2, { id: 'a', gives: 'heart' }), null);
openChest(s2, { id: 'b', gives: 'thunder' }); assert.equal(s2.weapon, 'thunder'); assert.ok(stats(s2, D).pierce);
openChest(s2, { id: 'c', gives: 'coins' }); assert.ok(stats(s2, D).coins); assert.equal(s2.weapon, 'thunder', '被動法器不換掉手上的');

// 收妖規則：乖乖靈直接收；凶煞靈、狡狐靈要先打暈
assert.ok(canCapture({ kind: 'meek' }));
assert.ok(!canCapture({ kind: 'fierce', stun: 0 })); assert.ok(canCapture({ kind: 'sly', stun: 2 }));
assert.ok(!canCapture({ kind: 'meek', caught: true }));
const s3 = freshSave();
assert.equal(catchSpirit(s3, sp[0], D).fresh, true); assert.equal(catchSpirit(s3, sp[0], D).fresh, false, '同一隻不能收兩次');
assert.equal(caughtCount(s3), 1);

// 存檔
const mem = new Map(), store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
writeSave(s3, store); assert.equal(caughtCount(loadSave(store)), 1);
assert.equal(caughtCount(loadSave({ getItem: () => '{壞掉' })), 0);

// 壞資料會被抓出來
assert.ok(validateYokai({ ...D, goal: 30, fictional: false, spirits: [{ id: 'x', kind: 'boss', building: 'nope' }] }, { buildings: B, stories: S }).length >= 4);
console.log('game-yokai tests passed');
