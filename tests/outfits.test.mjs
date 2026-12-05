// 3D 年代行人換裝（src/shared/outfits.js、crowd.js 換裝、衣櫥 kit、固定主角 kit3d、片場人物、衣櫥 3D 試衣間）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { PIECES, HAIRS, validateKit, crowdLooks, leadLook, dressList, personaLook, periodsOfEra, MODERN_KITS, ACTS, piecesOf, makeLook } from '../src/shared/outfits.js';
import { createCrowd, legSwing, setCrowdWeather } from '../src/shared/crowd.js';
import { eraOfYear, eraOfGroup } from '../src/shared/legacy-crowd.js';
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
  assert.ok(b.min.y >= -0.01 && b.max.y <= 2.1 && Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z) <= (["parasol", "umbrella"].includes(id) ? 0.7 : id === "pole" ? 1.0 : 0.5), `${id} 範圍合理`);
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

// ── 第三期 ──
// 原住民族：四族男女，標族名，kit 合法；年代格不再是「整理中」
const ind = wardrobe.personas.filter(p => p.period === 'indigenous');
for (const zh of ['阿美族', '泰雅族', '排灣族', '布農族']) {
  const two = ind.filter(p => p.people?.zh === zh);
  assert.deepEqual(two.map(p => p.kit.g).sort(), ['f', 'm'], zh + ' 男女各一');
  for (const p of two) assert.ok(p.name.startsWith(zh), p.id + ' 名稱有正確族名');
}
for (const p of ind) assert.deepEqual(validateKit(p.kit, p.id), []);
assert.ok(!wardrobe.periods.find(x => x.id === 'indigenous').status, '原住民族格已開放');
// 原住民族不會混進街上年代路人
for (const era of ['1900', '1936', 'qing', 'dutch']) assert.ok(!crowdLooks(era, wardrobe, 60, 3).some(L => ind.some(p => p.id === L.id)), era + ' 路人沒有原住民族盛裝');
// 現代穿著變多，有制服、上班族、小孩、提籃
assert.ok(MODERN_KITS.length >= 20 && MODERN_KITS.some(k => k.age === 'child') && MODERN_KITS.some(k => k.act === 'basket'), '現代穿著 20 款以上');
// 動作：道具自動加上、手臂姿勢
for (const [id, A] of Object.entries(ACTS)) { assert.ok(PIECES[A.piece], id + ' 有道具'); assert.ok(A.L || A.R, id + ' 有手臂姿勢'); }
assert.ok(piecesOf({ g: 'm', act: 'pole', pieces: ['jacket:t'] }).some(s => s.startsWith('pole:')), '挑扁擔自動加扁擔');
assert.ok(wardrobe.personas.some(p => p.kit.act === 'pole') && wardrobe.personas.some(p => p.kit.act === 'basket'), '衣櫥有挑擔、提籃的人');
assert.ok(dressList(makeLook({ g: 'f', act: 'umbrella' }, null)).some(d => d.key === 'p:umbrella'), '撐傘的人畫出傘');
// 下雨：跟著天氣的行人七成撐傘；停雨收傘
{
  const c = createCrowd({ zones: [{ x0: 0, x1: 30, z0: 0, z1: 30 }], count: 60, seed: 4, era: 'now', figures: false });
  const umb = () => c.people.filter(p => p.act === ACTS.umbrella).length;
  const before = umb(); setCrowdWeather('rain'); c.update(0.05);
  assert.ok(umb() > 30 && umb() > before, `下雨撐傘 ${umb()}/60`);
  setCrowdWeather('clear'); c.update(0.05); assert.equal(umb(), before, '停雨收傘');
  const y = c.people.find(p => p.act === ACTS.umbrella);
  if (y) assert.ok(y.B.foreR.elements[13] > 0.9, '撐傘的手舉在胸前');
}
// 舊街景接手：站位＋路線混用，路線可指定人數
{
  const c = createCrowd({ routes: [{ pts: [[0, 0], [20, 0]], n: 5 }, { pts: [[0, 10], [30, 10]], n: 3 }], spots: [{ x: 5, z: 5, yaw: 1 }], count: 8, seed: 2, figures: false });
  assert.equal(c.count, 9, '8 個走路＋1 個等人');
  assert.equal(c.people.filter(p => p.R && p.R.pts[1][0] === 20).length, 5, '第一條路 5 人');
}
assert.equal(eraOfYear('1923'), '1923'); assert.equal(eraOfYear('1986'), 'now'); assert.equal(eraOfYear('1975'), '1970');
assert.equal(eraOfGroup({ name: '大稻埕 crowd-1884' }), '1884'); assert.equal(eraOfGroup({ name: '大稻埕 crowd-today' }), 'now');
assert.equal(eraOfGroup({ name: '', parent: { name: '臺北城 town-1891' } }), '1891');
const ped = read('public/pedestrians.js'), es = read('public/era-scene.js');
assert.ok(ped.includes('window.twCrowd') && es.includes('window.twCrowd') && es.includes('twCrowdTick'), '舊街景行人、年代人群交給共用換裝行人');
assert.ok(read('src/shared/legacy-bridge.js').includes('legacy-crowd.js'), '首頁舊引擎載入換裝行人');
assert.ok(read('src/shared/station-engine.js').includes('setCrowdWeather') && read('src/streetscape/main.js').includes('setCrowdWeather'), '新引擎換天氣時通知行人');
console.log('outfits：服裝件、衣櫥 kit、主角換裝、片場人物、第三期（原住民族、現代穿著、動作、下雨撐傘、舊街景接手）檢查通過');
