// 片場聲音計畫（audio.js 的純函式部分）：年代判斷、環境音床、轉場音效、配樂曲線、場景檔欄位
import assert from 'node:assert/strict';
import { eraOf, bedsFor, soundPlan, musicEnvelope, normalizeAudio, rng, BEDS, HITS, AUDIO_DEFAULT } from '../src/studio/audio.js';
import { timeline } from '../src/studio/edit.js';
import { normalize, serialize } from '../src/studio/doc.js';
const K = t => ({ t, pos: [0, 2, 10], target: [0, 2, 0], focal: 35 });

// 年代：底景年份優先，其次調色
assert.equal(eraOf({}, '1880'), 'qing'); assert.equal(eraOf({}, '1935 昭和'), 'japan'); assert.equal(eraOf({}, '1966'), 'postwar'); assert.equal(eraOf({ lut: 'qing' }, '2025'), 'now');
assert.equal(eraOf({ lut: 'showa' }), 'japan'); assert.equal(eraOf({}), 'now');

// 環境音床
let b = bedsFor({ era: 'now', hour: 13, weather: 'clear' }); assert(b.traffic && b.birds && b.cicadas && !b.insects && !b.rain);
b = bedsFor({ era: 'japan', hour: 22, weather: 'rain' }); assert(b.rain && b.insects && !b.birds && !b.traffic && !b.market);
b = bedsFor({ era: 'qing', hour: 9, weather: 'clear' }); assert(b.market && b.crowd && !b.traffic);
b = bedsFor({ era: 'now', hour: 9, weather: 'fog' }); assert(b.wind >= 0.4);
for (const o of [bedsFor({ era: 'japan', hour: 6 }), bedsFor({ era: 'now', hour: 23, weather: 'dust' })]) for (const [k, v] of Object.entries(o)) { assert(BEDS[k], k); assert(v > 0 && v <= 1, k); }

// 全片計畫
const doc = { env: { hour: 15, weather: 'clear', lut: 'showa' }, items: [{ asset: 'taichung-1917' }], subs: [{ t0: 1, t1: 3, text: '旁白', style: 'bottom' }, { t0: 0, t1: 2, text: '片名', style: 'title' }],
  shots: [{ id: 'a', keys: [K(0), K(6)], look: { hour: 15, weather: 'clear', lut: 'showa' } }, { id: 'b', keys: [K(0), K(5)], look: { hour: 21, weather: 'rain', lut: 'now' }, trans: { kind: 'whip', dur: 0.4 } }, { id: 'c', keys: [K(0), K(4)], look: { hour: 12, lut: 'now' }, trans: { kind: 'freeze', dur: 1 } }] };
const TL = timeline(doc), P = soundPlan(doc, TL);
assert.equal(P.total, TL.total);
assert(P.beds.some(x => x.kind === 'rain' && x.t0 === 6), '第二鏡下雨');
assert(!P.beds.some(x => x.kind === 'rain' && x.t0 === 0), '第一鏡沒下雨');
assert(P.hits.some(h => h.kind === 'whoosh' && Math.abs(h.t - 5.88) < 1e-6), '甩鏡前 0.12 秒有風聲');
assert(P.hits.some(h => h.kind === 'shutter' && h.t === 11), '定格開始有快門聲');
assert(P.hits.some(h => h.kind === 'bell'), '日治白天有人力車鈴');
assert(P.hits.some(h => h.kind === 'horn'), '有車站就有汽笛');
assert(P.hits.every(h => HITS[h.kind] && h.t >= 0 && h.t <= P.total));
assert.deepEqual(P.duck, [[1, 3]], '只有底部字幕會壓低配樂');
assert.deepEqual(soundPlan(doc, TL), P, '同一份場景每次算出一樣（固定種子）');
const r = rng(5), r2 = rng(5); assert.equal(r(), r2());

// 目前在編輯的鏡頭用場景現在的天氣（還沒記回 look）
const d2 = { ...doc, active: 0, env: { hour: 22, weather: 'rain', lut: 'showa' } };
assert(soundPlan(d2, timeline(d2)).beds.some(x => x.kind === 'rain' && x.t0 === 0));

// 配樂曲線：淡入淡出、字幕時壓低
const env = musicEnvelope(10, { fadeIn: 1, fadeOut: 2, duck: true }, [[4, 6]]);
const at = t => { for (let i = 1; i < env.length; i++) if (t <= env[i][0]) { const [a, ga] = env[i - 1], [c, gc] = env[i]; return c === a ? gc : ga + (gc - ga) * (t - a) / (c - a); } return env.at(-1)[1]; };
assert.equal(at(0), 0); assert.equal(at(2), 1); assert(Math.abs(at(5) - 0.35) < 1e-9); assert.equal(at(10), 0); assert(at(9) < 1 && at(9) > 0);
assert(musicEnvelope(5, { fadeIn: 0, fadeOut: 0, duck: false }).every(([, g]) => g === 1));

// 場景檔
assert.deepEqual(normalizeAudio(null), AUDIO_DEFAULT);
const a = normalizeAudio({ on: false, amb: 5, music: { name: 'x.mp3', vol: -1, fadeOut: 99 } });
assert.equal(a.on, false); assert.equal(a.amb, 1); assert.equal(a.music.vol, 0); assert.equal(a.music.fadeOut, 10); assert.equal(a.music.duck, true);
const { doc: d } = normalize({ audio: { amb: 0.3, music: { name: '老歌.m4a' } } });
assert.equal(normalize(JSON.parse(serialize(d))).doc.audio.music.name, '老歌.m4a');
assert.equal(normalize({}).doc.audio.on, true);

console.log('studio-audio ok');
