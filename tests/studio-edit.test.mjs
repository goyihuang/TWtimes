// 片場剪輯時間軸（edit.js）：裁頭尾、轉場、定格、字幕、SRT
import assert from 'node:assert/strict';
import { TRANSITIONS, timeline, locate, clipRange, keySpan, normalizeTrans, normalizeSubs, subsAt, toSRT, fromSRT } from '../src/studio/edit.js';
import { normalize, serialize } from '../src/studio/doc.js';
const near = (a, b, e = 1e-6) => assert(Math.abs(a - b) < e, `${a} ≠ ${b}`);
const K = t => ({ t, pos: [0, 2, 10], target: [0, 2, 0], focal: 35 });
const shot = (len, x = {}) => ({ keys: [K(0), K(len)], ...x });

// 裁頭尾
assert.deepEqual(clipRange(shot(10)), [0, 10]);
assert.deepEqual(clipRange(shot(10, { in: 2, out: 7 })), [2, 7]);
assert.deepEqual(clipRange(shot(10, { in: 12 })), [9.8, 10], '入點超過結尾 → 至少留 0.2 秒');
assert.deepEqual(clipRange(shot(10, { in: 5, out: 3 })), [5, 5.2]);
assert.deepEqual(clipRange({ keys: [K(0)] }), [0, 0]); assert.equal(keySpan({ keys: [] }), 0);

// 轉場檢查
assert.equal(normalizeTrans({ kind: 'cut', dur: 1 }), null); assert.equal(normalizeTrans({ kind: 'nope' }), null);
assert.deepEqual(normalizeTrans({ kind: 'dissolve' }), { kind: 'dissolve', dur: 1 });
assert.equal(normalizeTrans({ kind: 'dip', dur: 99 }).dur, 6);
for (const [k, v] of Object.entries(TRANSITIONS)) assert(v[0] && v[2], k);

// 時間軸：空鏡跳過、第一鏡只保留黑場／白閃、定格多停時間
const doc = { shots: [shot(4, { trans: { kind: 'dissolve', dur: 1 } }), { keys: [] }, shot(6, { in: 1, out: 5, trans: { kind: 'dissolve', dur: 1 } }), shot(3, { trans: { kind: 'freeze', dur: 1.5 } }), shot(2, { trans: { kind: 'dip', dur: 1 } })] };
const TL = timeline(doc);
assert.deepEqual(TL.segs.map(s => s.k), [0, 2, 3, 4]);
assert.equal(TL.segs[0].trans, null, '第一鏡溶接沒有上一鏡 → 硬切');
assert.equal(TL.segs[1].start, 4); assert.equal(TL.segs[1].len, 4);
assert.equal(TL.segs[2].hold, 1.5); assert.equal(TL.segs[2].start, 9.5);
assert.equal(TL.total, 4 + 4 + 1.5 + 3 + 2);
assert.equal(timeline({ shots: [shot(3, { trans: { kind: 'dip', dur: 1 } })] }).segs[0].trans.kind, 'dip', '第一鏡可從黑場亮出');

// locate
let p = locate(TL, 2); assert.equal(p.k, 0); assert.equal(p.shotT, 2); assert.equal(p.fx, null);
p = locate(TL, 4.5); assert.equal(p.k, 2); assert.equal(p.shotT, 1.5, '入點 1 秒 + 0.5'); assert.equal(p.fx.kind, 'dissolve'); near(p.fx.p, 0.5);
p = locate(TL, 8.5); assert.equal(p.k, 2); assert.equal(p.shotT, 5, '定格期間停在上一鏡出點'); assert.equal(p.fx.kind, 'freeze'); near(p.fx.p, 1 / 3);
p = locate(TL, 9.6); assert.equal(p.k, 3); assert.equal(p.fx, null, '定格結束後硬切');
p = locate(TL, 12.25); assert.equal(p.k, 3); assert.equal(p.fx.kind, 'dip'); near(p.fx.p, 0.25, 1e-6); // 下一鏡黑場：上一鏡最後 0.5 秒變暗
p = locate(TL, 12.75); assert.equal(p.k, 4); assert.equal(p.fx.kind, 'dip'); near(p.fx.p, 0.75);
p = locate(TL, 999); assert.equal(p.k, 4); assert.equal(p.shotT, 2);
assert.equal(locate({ segs: [], total: 0 }, 1), null);

// 字幕
const subs = normalizeSubs([{ t0: 5, t1: 4, text: '晚' }, { t0: 1, t1: 3, text: '早', style: 'title' }, { t0: 0, text: '' }, { t0: 2, t1: 6, text: 'x', style: 'weird' }]);
assert.deepEqual(subs.map(s => s.text), ['早', 'x', '晚']);
assert.equal(subs[1].style, 'bottom'); assert.equal(subs[2].t1, 5.2, '結束早於開始 → 至少 0.2 秒');
assert.deepEqual(subsAt(subs, 2.5).map(s => s.text), ['早', 'x']);
near(subsAt(subs, 1.1)[0].alpha, 0.4);
const srt = toSRT(subs);
assert.match(srt, /^1\n00:00:01,000 --> 00:00:03,000\n早\n/);
const back = fromSRT(srt); assert.equal(back.length, 3); assert.equal(back[0].t1, 3); assert.equal(back[2].text, '晚');
assert.equal(fromSRT('1\r\n00:01:02,500 --> 00:01:04,000\r\n第一行\r\n第二行\r\n').at(0).text, '第一行\n第二行');

// 場景檔帶剪輯欄位
const { doc: d } = normalize({ shots: [{ keys: [K(0), K(5)], in: 1, out: 4, trans: { kind: 'whip', dur: 0.4 } }], subs: [{ t0: 0, t1: 2, text: '臺中驛・1935', style: 'caption' }] });
assert.equal(d.shot.in, 1); assert.equal(d.shot.out, 4); assert.deepEqual(d.shot.trans, { kind: 'whip', dur: 0.4 }); assert.equal(d.subs[0].style, 'caption');
const again = normalize(JSON.parse(serialize(d))).doc; assert.deepEqual(again.subs, d.subs); assert.deepEqual(again.shot.trans, d.shot.trans);
assert.equal(normalize({}).doc.shot.out, null);

console.log('studio-edit ok');
