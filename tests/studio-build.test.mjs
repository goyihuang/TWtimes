// 片場第六期：建造鏡時間表、計數器、落地聲、五幕模板、拍前節奏檢查、像素風、每鏡角色
import assert from 'node:assert/strict';
import { GROW, growFront, growDist, grownAt, buildProgress, buildSchedule, countAt, buildHits, fiveActs, pacingCheck, pixelate, pixelBlock, PIXEL_LEVELS } from '../src/studio/build.js';
import { normalizeBrand } from '../src/studio/reel.js';
import { soundPlan, HITS } from '../src/studio/audio.js';
import { timeline } from '../src/studio/edit.js';
import { emptyDoc, normalize, serialize } from '../src/studio/doc.js';
import { shotPrompt } from '../src/studio/camera-vocab.js';
import { makeMove } from '../src/studio/shot.js';

// 波紋公式：和 era-grow.js 一致（band 0.62、jit 0.2）
assert.equal(GROW.band, 0.62); assert.equal(GROW.jit, 0.2);
assert.equal(growFront(0), 0); assert.ok(Math.abs(growFront(1) - 1.82) < 1e-9);
assert.equal(growDist(0, 100), 0); assert.ok(growDist(50, 100) < growDist(300, 100) && growDist(1e6, 100) <= 1);
assert.ok(grownAt(0, 100, 1) && !grownAt(0, 100, 0) && grownAt(800, 100, 1), '進度 1 時連很遠的也長完');
assert.equal(buildProgress(0, 8), 0); assert.equal(buildProgress(8 * 0.85, 8), 1); assert.equal(buildProgress(8, 8), 1);

// 時間表：近的先長完、遞增、不超過鏡頭 85%
const dists = [5, 400, 30, 120, 60, 250, 10, 90];
const sch = buildSchedule(dists, 150, 8);
assert.equal(sch.length, dists.length);
for (let i = 1; i < sch.length; i++) assert.ok(sch[i] >= sch[i - 1]);
assert.ok(sch[0] > 0 && sch.at(-1) <= 8 * 0.85 + 1e-9);
// 二分搜尋找到的時間點就是剛好長完的那一刻
for (const d of [5, 120, 400]) { const k = buildSchedule([d], 150, 1)[0] / 0.85; assert.ok(grownAt(d, 150, k + 1e-3) && !grownAt(d, 150, k - 1e-3), String(d)); }
assert.equal(countAt(sch, -1), 0); assert.equal(countAt(sch, sch[2]), 3); assert.equal(countAt(sch, 99), sch.length);

// 落地聲：最多 36 聲、間隔至少 0.09 秒、越後面越響
const many = buildSchedule(Array.from({ length: 500 }, (_, i) => i * 0.8), 150, 8), hits = buildHits(many);
assert.ok(hits.length <= 36 && hits.length > 5);
for (let i = 1; i < hits.length; i++) { assert.ok(hits[i].t - hits[i - 1].t >= 0.09 - 1e-9); assert.ok(hits[i].gain >= hits[i - 1].gain); }
assert.deepEqual(buildHits([]), []);

// 音軌：落地聲進全片計畫
assert.ok(HITS.drop);
const K = t => ({ t, pos: [0, 2, 10], target: [0, 2, 0], focal: 35 });
const sdoc = { env: { hour: 15 }, items: [], subs: [], shots: [{ id: 'a', keys: [K(0), K(6)], look: { hour: 15 } }] };
const P = soundPlan(sdoc, timeline(sdoc), { extraHits: [{ t: 2.5, gain: 0.3 }, { kind: 'drop', t: 1 }] });
assert.equal(P.hits.filter(h => h.kind === 'drop').length, 2); assert.equal(P.hits.find(h => h.kind === 'drop').t, 1, '照時間排序');

// 五幕模板
const A = fiveActs({ place: '臺南驛', year: '1936 昭和', count: 335, hour: 15, now: 2025 });
assert.equal(A.shots.length, 5);
assert.deepEqual(A.shots.map(s => s.drone || s.move), ['topdown', 'orbitRise', 'timelapse', 'dive', 'dronie']);
assert.deepEqual(A.shots.map(s => !!s.build), [false, true, false, false, false], '只有第二幕是建造鏡');
assert.equal(A.shots[2].trans.kind, 'match'); assert.equal(A.shots[2].lapseTo, 19.6); assert.ok(A.shots[2].look.hour >= 15);
assert.equal(A.brand.title, '臺南驛 1936'); assert.equal(A.brand.end, '臺南驛・建物 335 件・距今 89 年');
assert.equal(A.shots.reduce((s, x) => s + x.sec, 0), 24);
assert.equal(fiveActs({ place: '臺南驛前・百年府城門戶', count: 0 }).brand.end, '', '名字太長、沒數字就不放片尾大字');
assert.equal(normalizeBrand(A.brand).end, A.brand.end);

// 拍前節奏檢查
const doc = emptyDoc('五幕'); doc.set = { year: '1936', eras: [{ id: 'e', year: '1936' }] };
doc.shots = A.shots.map((a, i) => ({ ...structuredClone(doc.shot), id: 's' + i, name: a.name, keys: makeMove('dolly', { pos: [0, 2, 30], target: [0, 2, 0], focal: 35, roll: 0 }, { seconds: a.sec, dist: 6 }), trans: a.trans, build: a.build }));
doc.shot = doc.shots[0]; doc.brand = normalizeBrand(A.brand); doc.subs = A.subs;
const sch335 = buildSchedule(Array.from({ length: 335 }, (_, i) => i * 0.6), 150, 8), tl = timeline(doc), all = pacingCheck(doc, tl, { schedules: { 1: sch335 } });
assert.equal(all.length, 4); assert.ok(all.every(r => r.pass === true), JSON.stringify(all));
assert.match(all[2].text, /第 2 鏡計數器/);
// 片尾數字不在資料裡 → 不通過
doc.brand.end = '建物 9999 件'; assert.equal(pacingCheck(doc, tl, { schedules: { 1: sch } }).at(-1).pass, false);
// 鏡頭不動又很長 → 提醒；計數器停太久 → 提醒
const still = pacingCheck({ ...doc, subs: [], brand: {} }, tl, { moving: () => false, schedules: { 1: [0.5, 4] } });
assert.equal(still[0].pass, false, '開頭沒動作也沒標題'); assert.equal(still[1].pass, null); assert.equal(still[2].pass, null);
assert.deepEqual(pacingCheck(doc, { segs: [], total: 0 }), []);

// 像素風：每格取多數決顏色（不是平均）
const W = 4, H = 2, px = new Uint8ClampedArray(W * H * 4);
const put = (x, y, r, g, b) => px.set([r, g, b, 255], (y * W + x) * 4);
put(0, 0, 255, 0, 0); put(1, 0, 255, 0, 0); put(0, 1, 255, 0, 0); put(1, 1, 0, 0, 255);   // 左格：三紅一藍
put(2, 0, 0, 255, 0); put(3, 0, 0, 255, 0); put(2, 1, 0, 255, 0); put(3, 1, 0, 255, 0);   // 右格：全綠
const out = pixelate(px, W, H, 2);
assert.equal(out.w, 2); assert.equal(out.h, 1);
assert.deepEqual([...out.data.slice(0, 4)], [255, 0, 0, 255]); assert.deepEqual([...out.data.slice(4, 8)], [0, 255, 0, 255]);
assert.equal(pixelBlock(0, 1920, 1080), 0); assert.equal(pixelBlock(6, 1920, 1080), 6); assert.equal(pixelBlock(4, 1080, 1920), 4); assert.equal(pixelBlock(9, 720, 1280), 6);
assert.deepEqual(Object.keys(PIXEL_LEVELS).map(Number), [0, 4, 6, 9]);
assert.equal(normalizeBrand({ pixel: 6 }).pixel, 6); assert.equal(normalizeBrand({ pixel: 5 }).pixel, 0);

// 場景檔：建造鏡、角色存檔讀回，壞值丟掉
doc.shots[1].cast = ['qing-farmer', 'bad id!', 'japan-student']; doc.brand.pixel = 4;
const back = normalize(JSON.parse(serialize(doc))).doc;
assert.equal(back.shots[1].build, true); assert.equal(back.shots[0].build, false);
assert.deepEqual(back.shots[1].cast, ['qing-farmer', 'japan-student']); assert.equal(back.brand.pixel, 4);
assert.deepEqual(normalize({ shots: [{ cast: 'x', build: 'yes' }] }).doc.shots[0].cast, []);
assert.equal(normalize({ shots: [{ build: 'yes' }] }).doc.shots[0].build, false);

// AI 提示詞：有角色就加人物一行
const pd = emptyDoc('臺南'); pd.shot.keys = makeMove('dolly', { pos: [0, 2, 30], target: [0, 2, 0], focal: 35, roll: 0 }, { seconds: 5, dist: 6 });
const p0 = shotPrompt(pd, 0), p1 = shotPrompt(pd, 0, { cast: [{ en: 'a 1930s schoolgirl in sailor uniform', zh: '1930 年代穿水手服的女學生' }] });
assert.doesNotMatch(p0.en, /Characters:/); assert.match(p1.en, /Characters: a 1930s schoolgirl in sailor uniform/); assert.match(p1.zh, /人物：1930 年代穿水手服的女學生/);
console.log('studio-build ok');
