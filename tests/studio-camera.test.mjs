// 片場第二期：新運鏡、運鏡詞表、AI 提示詞、匹配剪接
import assert from 'node:assert/strict';
import { makeMove, MOVES, MOVE_GROUPS, DRONES, lapseEnd, sampleShot, focalToVFov } from '../src/studio/shot.js';
import { CAMERA_MOVES, TRANSITION_WORDS, inferMove, shotPrompt, filmPrompts, vocabJSON, timeWords } from '../src/studio/camera-vocab.js';
import { TRANSITIONS, normalizeTrans, timeline, locate, matchKeys, clipRange } from '../src/studio/edit.js';
import { emptyDoc, normalize, serialize } from '../src/studio/doc.js';
import { parseCommand } from '../src/studio/director.js';

const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);
const cam = { pos: [0, 1.6, 30], target: [0, 4, 0], focal: 35, roll: 0 };
const D = (k) => Math.hypot(...[0, 1, 2].map(i => k.target[i] - k.pos[i]));

// 每個運鏡都有分組、詞表
for (const [, ids] of MOVE_GROUPS) for (const id of ids) assert.ok(MOVES[id] && CAMERA_MOVES[id], id);
assert.equal(new Set(MOVE_GROUPS.flatMap(g => g[1])).size, Object.keys(MOVES).length, '每個地面運鏡都在選單裡');
for (const id of Object.keys(DRONES)) assert.ok(CAMERA_MOVES[id]?.ai, id);
for (const id of Object.keys(TRANSITIONS)) assert.ok(TRANSITION_WORDS[id], id);

// 希區柯克變焦：焦距／距離比固定 → 主體在畫面上一樣大
{ const K = makeMove('dollyzoom', cam, { seconds: 6, dist: 12 });
  assert.equal(K.length, 2); assert.ok(D(K[1]) > D(K[0]) && K[1].focal > K[0].focal);
  near(K[0].focal / D(K[0]), K[1].focal / D(K[1]), 0.02);
  const mid = sampleShot(K, 3, 'linear'); near(mid.focal / D(mid), K[0].focal / D(K[0]), 0.02); }
{ const K = makeMove('zoom', cam, { seconds: 5 }); assert.deepEqual(K[0].pos, K[1].pos); assert.equal(K[1].focal, 70); }
{ const K = makeMove('tilt', cam, { seconds: 5 }); assert.deepEqual(K[0].pos, K[1].pos); assert.ok(K[1].target[1] > K[0].target[1]); }
{ const K = makeMove('handheld', cam, { seconds: 4, dist: 12 }), K2 = makeMove('handheld', cam, { seconds: 4, dist: 12 });
  assert.equal(K.length, 9); assert.deepEqual(K, K2, '固定晃動，每次一樣');
  for (const k of K) assert.ok(Math.abs(k.roll) <= 1.7); assert.ok(K.at(-1).pos[2] < cam.pos[2], '往前走'); }
assert.equal(lapseEnd(9), 18); assert.equal(lapseEnd(16), 22.5); assert.equal(lapseEnd(3), 7.5); assert.equal(lapseEnd(21), 24);

// 從影格猜運鏡
for (const m of ['dolly', 'pullback', 'truck', 'crane', 'zoom', 'dollyzoom', 'tilt', 'still']) assert.equal(inferMove({ keys: makeMove(m, cam, { seconds: 6, dist: 12 }) }), m, m);
assert.equal(inferMove({ keys: makeMove('orbit', cam, { seconds: 6, dist: 12 }) }), 'orbit');
assert.equal(inferMove({ keys: [] }), 'still');

// AI 提示詞
const d = emptyDoc('臺南');
d.set = { src: 'place=tainan', name: '臺南驛', era: 'e2', year: '1936', eraName: '昭和', eras: [{ id: 'e1', year: '1900', name: '明治' }, { id: 'e2', year: '1936', name: '昭和' }, { id: 'now', year: '2025', name: '現今' }], credits: [] };
d.env.hour = 17.5; d.env.weather = 'rain';
Object.assign(d.shot, { name: 'SC01', note: '人力車排班等客', move: 'dolly', keys: makeMove('dolly', cam, { seconds: 6, dist: 12 }), fstop: 2.8 });
let p = shotPrompt(d, 0);
assert.match(p.en, /Taiwan/); assert.match(p.en, /臺南驛 in 1936 \(昭和\)/); assert.match(p.en, /Golden hour/); assert.match(p.en, /rain/); assert.match(p.en, /dolly-in/); assert.match(p.en, /35mm lens, shallow depth of field f\/2.8/); assert.match(p.en, /6 seconds/); assert.match(p.en, /Scene: 人力車排班等客/); assert.match(p.en, /no watermark/);
assert.match(p.zh, /1936 年（昭和）的臺南驛/); assert.match(p.zh, /鏡頭緩緩往前推近主體/); assert.match(p.zh, /黃昏/); assert.match(p.zh, /下雨/);
// 第二鏡：另一個年代、匹配剪接、沒有運鏡代號（用猜的）
d.shots.push({ ...structuredClone(d.shot), id: 's2', name: 'SC02', note: '', move: null, look: { hour: 10, weather: 'clear', era: 'now' }, keys: makeMove('crane', { ...cam, pos: [5, 1.6, 40] }, { seconds: 5, dist: 12 }), trans: { kind: 'match', dur: 0 }, fstop: 0 });
p = shotPrompt(d, 1);
assert.equal(p.move, 'crane'); assert.match(p.en, /in 2025 \(現今\)/); assert.match(p.en, /Morning/); assert.match(p.en, /Transition in: match cut/); assert.doesNotMatch(p.en, /of 2025/, '現代不加年代服裝');
assert.match(p.zh, /進場轉場：匹配剪接/);
const all = filmPrompts(d); assert.match(all, /#1 SC01（推軌・6 秒）/); assert.match(all, /#2 SC02（升降・5 秒）/);
assert.equal(timeWords(23)[1].slice(0, 2), '夜晚'); assert.equal(timeWords(12)[0], 'bright midday sun');

// 運鏡代號存檔讀回、壞值丟掉
assert.equal(normalize(JSON.parse(serialize(d))).doc.shots[0].move, 'dolly');
assert.equal(normalize({ shots: [{ move: '<script>' }] }).doc.shots[0].move, null);

// 匹配剪接：本身是硬切（不佔時間、沒有效果），構圖對齊上一鏡最後一格
assert.deepEqual(normalizeTrans({ kind: 'match', dur: 3 }), { kind: 'match', dur: 0 });
const tl = timeline(d); assert.equal(tl.segs[1].trans.kind, 'match'); assert.equal(tl.segs[1].hold, 0);
assert.equal(locate(tl, tl.segs[1].start + 0.05).fx, null);
const sample = (s, t) => sampleShot(s.keys, t, s.ease);
const mk = matchKeys(d.shots[0], d.shots[1], sample), A = sample(d.shots[0], clipRange(d.shots[0])[1]), B = sample({ ...d.shots[1], keys: mk }, clipRange(d.shots[1])[0]);
for (let i = 0; i < 3; i++) { near(A.pos[i], B.pos[i]); near(A.target[i], B.target[i]); }
near(A.focal, B.focal, 0.06);
assert.equal(mk.length, d.shots[1].keys.length); assert.ok(mk.at(-1).pos[1] > mk[0].pos[1], '升降的動作保留');
assert.ok(focalToVFov(B.focal) > 0);

// 詞表 JSON（給劇本工具）
const v = vocabJSON(); assert.equal(v.format, 'twtimes-camera-vocab'); assert.equal(v.moves.dollyzoom.zh, '希區柯克變焦'); assert.equal(v.transitions.match.en, 'match cut');
assert.ok(v.order.includes('handheld') && v.order.includes('orbitRise'));

// 用說的搭景認得新運鏡
const mv = t => parseCommand(t).ops.find(o => o.op === 'camera')?.move;
assert.equal(mv('希區柯克變焦 6 秒'), 'dollyzoom'); assert.equal(mv('手持往前走'), 'handheld'); assert.equal(mv('鏡頭往上搖'), 'tilt'); assert.equal(mv('變焦推近'), 'zoom'); assert.equal(mv('縮時拍一整天'), 'timelapse'); assert.equal(mv('鏡頭推近'), 'dolly');
console.log('studio-camera ok');
