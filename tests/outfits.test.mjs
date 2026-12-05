// 3D 年代行人換裝（src/shared/outfits.js、crowd.js 換裝、衣櫥 kit、固定主角 kit3d、片場人物、衣櫥 3D 試衣間）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { PIECES, HAIRS, validateKit, crowdLooks, leadLook, dressList, personaLook, periodsOfEra, MODERN_KITS } from '../src/shared/outfits.js';
import { createCrowd, legSwing } from '../src/shared/crowd.js';
import { ASSETS } from '../src/studio/catalog.js';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const wardrobe = JSON.parse(read('public/data/wardrobe.json')), cast = JSON.parse(read('public/data/cast.json'));

// 每位衣櫥人物都有合法的 3D 服裝
for (const p of wardrobe.personas) assert.deepEqual(validateKit(p.kit, p.id), [], p.id);
for (const k of MODERN_KITS) assert.deepEqual(validateKit(k, 'modern'), []);
assert.ok(Object.keys(PIECES).length >= 30 && Object.keys(HAIRS).length >= 10, '服裝件 30 種以上、髮型 10 種以上');
// 用到的服裝件夠多樣（不是只有換顏色）
const used = new Set(wardrobe.personas.flatMap(p => (p.kit.pieces || []).map(s => s.split(':')[0])));
assert.ok(used.size >= 22, `衣櫥用到 ${used.size} 種服裝件`);
for (const id of ['robe', 'hakama', 'qipao', 'collar-sailor', 'hat-bamboo', 'cap-melon', 'cap-student']) assert.ok(used.has(id), '有 ' + id);
assert.ok(new Set(wardrobe.personas.map(p => p.kit.hair)).has('queue'), '清代男子留辮子');
// 幾何：每件都在人身上（腳底 0 到頭頂 2.1 m 以內、左右半徑 0.5 m 內，陽傘 0.7）
for (const [id, P] of Object.entries(PIECES)) {
  const g = P.geo(); g.computeBoundingBox(); const b = g.boundingBox;
  assert.ok(b.min.y >= -0.01 && b.max.y <= 2.1 && Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z) <= (id === "parasol" ? 0.7 : 0.5), `${id} 範圍合理`);
  assert.ok(g.attributes.color, `${id} 有頂點色`);
}

// 年代 → 衣櫥格
assert.deepEqual(periodsOfEra('1936'), ['jp-modern', 'jp-early']);
assert.deepEqual(periodsOfEra('1959'), ['postwar']);
assert.equal(periodsOfEra('now'), null); assert.equal(periodsOfEra('2026'), null);
assert.deepEqual(periodsOfEra('1885'), ['qing-late', 'qing-early']);

// 路人依年代從衣櫥挑人；只在片場單獨放的（國姓爺 w=0）不混進路人
const q = crowdLooks('qing', wardrobe, 60, 4);
assert.ok(q.every(l => ['qing-late', 'qing-early'].includes(wardrobe.personas.find(p => p.id === l.id)?.period)), '清代路人都來自清領格');
assert.ok(new Set(q.map(l => l.id)).size >= 5, '清代路人至少 5 種穿著');
assert.ok(!crowdLooks('1670', wardrobe, 200, 1).some(l => l.id === 'koxinga'), '國姓爺不會混在路人裡');
assert.ok(crowdLooks('now', wardrobe, 30, 2).every(l => !l.id), '現代用內建現代穿著');
const m70 = crowdLooks('1970', wardrobe, 80, 2); assert.ok(m70.some(l => l.id) && m70.some(l => !l.id), '1970 混戰後衣櫥人物與現代穿著');
// 同一位人物在路人裡只微調深淺（同一套衣服）
const a = personaLook(wardrobe.personas[0], Math.random), b = personaLook(wardrobe.personas[0], Math.random, { exact: true });
assert.deepEqual(a.kit, b.kit); assert.equal(b.colors.t, wardrobe.personas[0].palette[0]);

// 固定主角：小臺依年代換學生服、穿越版現代制服；髮色膚色是她自己的
const xt = y => leadLook(cast, wardrobe, 'xiaotai', 'auto', y);
assert.equal(xt('1935').period, 'jp-modern'); assert.ok(xt('1935').kit.pieces.includes('collar-sailor:t'), '1935 小臺穿水手服');
assert.ok(xt('1910').kit.pieces.some(s => s.startsWith('hakama')), '1910 小臺穿行燈袴');
assert.ok(xt('1955').kit.pieces.includes('skirt:b'), '1955 小臺白衣黑裙');
assert.equal(xt('2026').lookId, 'uniform');
for (const y of ['1885', '1935', '1955', '2026']) assert.equal(xt(y).colors.h, cast.leads[0].kit3d.hairColor, '髮色固定');
for (const l of cast.leads) for (const k of l.looks) assert.ok(leadLook(cast, wardrobe, l.id, k.id, '1935'), `${l.id}/${k.id} 有 3D 造型`);
assert.ok(leadLook(cast, wardrobe, 'lin-baby', '1935').scale < 0.5, '嬰兒比較小');

// 換裝：同一群人換年代後，服裝件跟著換；長袍、裙子的人步子小
const crowd = createCrowd({ zones: [{ x0: -10, x1: 10, z0: -10, z1: 10 }], count: 30, seed: 3, looks: crowdLooks('qing', wardrobe, 30, 3) });
for (let i = 0; i < 60; i++) crowd.update(1 / 30);
const names = () => new Set(crowd.group.children.map(m => m.name));
assert.ok(names().has('crowd-h:queue') && names().has('crowd-p:robe'), '清代：辮子、長袍');
crowd.dress(crowdLooks('1936', wardrobe, 30, 3)); crowd.update(1 / 30);
assert.ok(!names().has('crowd-h:queue') && (names().has('crowd-p:qipao') || names().has('crowd-p:hat-fedora')), '換到 1936：沒有辮子，有旗袍或紳士帽');
const total = crowd.group.children.reduce((s, m) => s + m.count, 0);
assert.equal(crowd.group.children.find(m => m.name === 'crowd-torso').count, 30);
assert.ok(total < 30 * 16, '每人 16 件以內');
assert.ok(crowd.people.every(p => Number.isFinite(p.x) && p.B.head.elements.every(Number.isFinite)), '位置與骨架數值正常');
assert.ok(legSwing({ pieces: ['robe:t'] }) < legSwing({ pieces: ['jacket:t'] }));
// 站定（片場、試衣）：原地走路不會移動
const st = createCrowd({ spots: [{ x: 2, z: 1, yaw: 0.5, walk: true }], looks: [xt('1935')] });
for (let i = 0; i < 30; i++) st.update(1 / 30);
assert.ok(st.people[0].x === 2 && st.people[0].z === 1 && st.people[0].v > 0.5, '原地走路');
// 每件掛的部位存在
for (const d of dressList(xt('1935'))) assert.ok(st.people[0].B[d.bone], d.key + ' 掛在 ' + d.bone);

// 片場：固定主角 3D、依年代行人；衣櫥頁：3D 試衣間
assert.ok(ASSETS.find(x => x.id === 'lead3d') && ASSETS.find(x => x.id === 'crowd-era'), '片場有固定主角 3D 與依年代行人');
assert.ok(read('wardrobe.html').includes('id="fit"') && read('src/wardrobe/main.js').includes('data-fit3d'), '衣櫥頁有 3D 試衣間與每張卡的 3D 試穿');
assert.ok(read('src/changhua/scenery.js').includes("era.year"), '彰化依年份換裝');
console.log('outfits：服裝件、衣櫥 kit、主角換裝、片場人物檢查通過');
