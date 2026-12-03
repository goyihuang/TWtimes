// 片場多鏡頭分鏡表（場景檔 v2）：舊檔升級、shot ↔ shots[active] 綁定、存檔不重複、畫面氣氛、片長
import assert from 'node:assert/strict';
import { emptyDoc, normalize, bindDoc, serialize, plain, newShot, lookOf, normalizeLook, shotSeconds, filmSeconds, VERSION, MAX_SHOTS, encodeShare, decodeShare, history } from '../src/studio/doc.js';
import { TEMPLATES } from '../src/studio/templates.js';
import { applyOps, parseCommand } from '../src/studio/director.js';

const K = (t, x = 0) => ({ t, pos: [x, 2, 10], target: [x, 2, 0], focal: 35 });

// 新場景：一鏡，doc.shot 就是 shots[0]
const d0 = emptyDoc();
assert.equal(VERSION, 2); assert.equal(d0.shots.length, 1); assert.equal(d0.active, 0); assert.equal(d0.shot, d0.shots[0]);
assert.match(d0.shot.id, /^s/); assert.equal(d0.shot.name, '鏡頭 1');

// v1 舊檔（只有 shot）→ 一鏡
const v1 = { format: 'twtimes-studio', version: 1, title: '舊', items: [], shot: { aspect: '16:9', keys: [K(0), K(5)] } };
const { doc: up } = normalize(v1);
assert.equal(up.shots.length, 1); assert.equal(up.shot, up.shots[0]); assert.equal(up.shot.keys.length, 2); assert.equal(up.shot.aspect, '16:9');

// v2：多鏡、active、重複 id 改掉、look 檢查
const v2 = { title: '多鏡', active: 1, shots: [{ id: 'sa', name: '開場', keys: [K(0), K(4)], look: { hour: 6, weather: 'fog', era: '1935' } }, { id: 'sa', name: '', keys: [K(0, 5), K(3, 9)], look: { hour: 99, weather: 'snow', era: 'bad era!' } }, { id: 'sc' }] };
const { doc: m } = normalize(v2);
assert.equal(m.shots.length, 3); assert.equal(m.active, 1); assert.equal(m.shot, m.shots[1]);
assert.notEqual(m.shots[0].id, m.shots[1].id, '重複的鏡頭 id 要換掉');
assert.equal(m.shots[1].name, '鏡頭 2');
assert.deepEqual(m.shots[0].look, { hour: 6, weather: 'fog', era: '1935' });
assert.deepEqual(m.shots[1].look, { hour: 24 }, '不合法的天氣、年代丟掉，時刻夾在 0–24');
assert.equal(m.shots[2].look, null);
assert.equal(normalizeLook({}), null);

// 片長：少於兩格的鏡頭算 0
assert.equal(shotSeconds(m.shots[0]), 4); assert.equal(shotSeconds(m.shots[2]), 0); assert.equal(filmSeconds(m), 7);

// active 超出範圍會夾住；鏡頭數上限
assert.equal(normalize({ shots: [{}, {}], active: 9 }).doc.active, 1);
assert.equal(normalize({ shots: Array.from({ length: MAX_SHOTS + 5 }, () => ({})) }).doc.shots.length, MAX_SHOTS);

// 存檔只寫 shots，不重複寫 shot；讀回來一樣
const txt = serialize(m), back = JSON.parse(txt);
assert.equal(back.shot, undefined); assert.equal(back.version, 2); assert.equal(back.shots.length, 3);
const { doc: again } = normalize(back);
assert.equal(again.active, 1); assert.deepEqual(again.shot.keys, m.shot.keys);
assert.equal(plain(m).shot, undefined);

// 範本仍用 d.shot = {...} 換掉目前那一鏡：讀入時以 shot 為準
for (const [k, t] of Object.entries(TEMPLATES)) { const raw = t.make(); const { doc } = normalize(raw); assert.equal(doc.shot, doc.shots[doc.active], k); assert.deepEqual(doc.shot.keys.length, (raw.shot.keys || []).length, k); }

// bindDoc：復原（JSON 來回）後 shot 與 shots[active] 重新指向同一個物件
const h = history(); h.push(m); const m2 = structuredClone(m); m2.shot.name = '改名'; h.push(m2);
const u = bindDoc(h.undo());
assert.equal(u.shot, u.shots[u.active]); u.shot.focal = 85; assert.equal(u.shots[1].focal, 85);
const noShot = bindDoc({ shots: [newShot(undefined, 1), newShot(undefined, 2)], active: 1 }); assert.equal(noShot.shot, noShot.shots[1]);

// 用說的搭景（structuredClone）改到的是目前那一鏡
const ops = parseCommand('縮時到黃昏', { doc: m });
if (ops.ops?.length || Array.isArray(ops)) {
  const out = applyOps(m, Array.isArray(ops) ? ops : ops.ops, { frame: { center: [0, 0], dir: [0, -1] } });
  const nd = bindDoc(out.doc); assert.equal(nd.shot, nd.shots[nd.active]);
}

// 畫面氣氛：只記 look 欄位與底景年代
assert.deepEqual(lookOf({ hour: 7, weather: 'rain', fog: 0.2, lut: 'showa', lutAmt: 1, grain: 0.3 }, { era: '1935' }), { hour: 7, weather: 'rain', fog: 0.2, lut: 'showa', lutAmt: 1, era: '1935' });
assert.equal(lookOf({ hour: 7 }, null).era, undefined);

// 分享網址：多鏡來回
const enc = await encodeShare(m), dec = normalize(await decodeShare(enc)).doc;
assert.equal(dec.shots.length, 3); assert.equal(dec.active, 1);

console.log('studio-shots ok');
