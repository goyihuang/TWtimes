// 片場「場景底景」與空拍運鏡（純函式，不開瀏覽器）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDrone, flightPath, DRONES, sampleShot, shotLength } from '../src/studio/shot.js';
import { normalize, normalizeSet, emptyDoc } from '../src/studio/doc.js';
import { setKey } from '../src/studio/set-scene.js';
import { parseCommand } from '../src/studio/director.js';
const near = (a, b, e = 1e-3) => assert(Math.abs(a - b) < e, `${a} ≠ ${b}`);
const hd = (p, c) => Math.hypot(p[0] - c[0], p[2] - c[2]);

// 空拍運鏡：每一種都產生 ≥2 格、長度等於指定秒數、路徑上每點都看得到（注視點不在鏡頭正後方）
const C = [10, 5, -20];
for (const k of Object.keys(DRONES)) {
  const K = makeDrone(k, { center: C, from: [10, 20, 60] }, { seconds: 9, radius: 50, height: 30 });
  assert(K.length >= 2, k); near(shotLength(K), 9);
  for (const key of K) { assert(key.pos.every(Number.isFinite) && key.target.every(Number.isFinite), k); assert(key.pos[1] >= C[1] + 2, `${k} 不能鑽到地下`); }
}
// 環繞拉升：距離固定、越來越高；從目前鏡位那一側開始
const orb = makeDrone('orbitRise', { center: C, from: [10, 20, 60] }, { radius: 50, height: 30 });
for (const k of orb) near(hd(k.pos, C), 50);
assert(orb.at(-1).pos[1] > orb[0].pos[1]);
assert(orb[0].pos[2] > C[2], '從 from 那一側開始');
// 飛越：經過主體正上方
const fly = makeDrone('flyover', { center: C, from: [10, 20, 60] }, { radius: 50, height: 30, seconds: 10 });
near(hd(sampleShot(fly, 5, 'linear').pos, C), 0, 1e-6);
// 俯衝：結束時比開始近得多也低得多
const dive = makeDrone('dive', { center: C, from: [10, 20, 60] }, { radius: 50, height: 30 });
assert(hd(dive.at(-1).pos, C) < hd(dive[0].pos, C) / 3 && dive.at(-1).pos[1] < dive[0].pos[1] / 3);
// 俯視：注視點幾乎在正下方
const top = makeDrone('topdown', { center: C }, { radius: 50, height: 30 });
for (const k of top) assert(hd(k.pos, k.target) < 1.01 && k.pos[1] - k.target[1] > 40);

// 空拍航線：等速、經過每個航點、少於 2 點回傳空
assert.deepEqual(flightPath([[0, 0]]), []);
const fp = flightPath([[0, 0], [100, 0], [100, 50]], { height: 40, speed: 10 });
assert.equal(fp.length, 3); near(fp[1].t, 10); near(fp[2].t, 15);
assert.deepEqual(fp[1].pos, [100, 40, 0]);
assert(fp[0].target[0] > 0 && fp[0].target[1] < 40, '看前進方向、略往下');
const fpT = flightPath([[0, 0], [100, 0]], { look: 'target', target: [50, 0, 50] });
assert.deepEqual(fpT[1].target, [50, 0, 50]);
const fpD = flightPath([[0, 0], [100, 0]], { look: 'down', height: 60 });
assert(fpD[0].pos[1] - fpD[0].target[1] === 60 && Math.hypot(fpD[0].target[0] - fpD[0].pos[0], fpD[0].target[2] - fpD[0].pos[2]) <= 1.0001, '垂直俯拍');
const fpR = flightPath([[0, 0], [100, 0]], { rise: true, height: 40 });
assert.equal(fpR.length, 3); assert(fpR[0].pos[1] < 5, '從地面起飛');
assert(fpR[0].target.every(Number.isFinite));

// 場景底景：只接受站內景點，年代、節日、出處都留著
assert.equal(normalizeSet({ src: 'https://evil.example' }), null);
assert.equal(normalizeSet({ src: 'place=tainan&x=<script>' }), null);
const s = normalizeSet({ src: 'place=osm&id=taipei-ximending', name: '西門町', era: 2026, eras: [{ id: '1936', year: '1936', name: '昭和' }], credits: ['© OSM'] });
assert.equal(s.era, '2026'); assert.equal(s.eras[0].year, '1936'); assert.deepEqual(s.credits, ['© OSM']);
assert.equal(emptyDoc().set, null);
const d = normalize({ ...emptyDoc(), set: { src: 'place=tainan', era: '1936', theme: 'midautumn' } }).doc;
assert.equal(d.set.src, 'place=tainan'); assert.equal(d.set.theme, 'midautumn');
assert.notEqual(setKey({ src: 'place=tainan', era: '1936' }), setKey({ src: 'place=tainan', era: '2019' }));
assert.notEqual(setKey({ src: 'place=tainan', era: '1936' }), setKey({ src: 'place=tainan', era: '1936', theme: 'spring' }));

// 景點清單都在站內：registry 的 live 景點（排除全臺地景）有 place=
const reg = JSON.parse(readFileSync(new URL('../public/data/scene-registry.json', import.meta.url)));
const live = (reg.scenes || reg).filter(x => x.status === 'live' && !/place=tw\b/.test(x.entry));
assert(live.length >= 8);
for (const x of live) assert(/^\.\/\?place=[\w-]+$/.test(x.entry), x.entry);

// 用說的：空拍指令
assert.equal(parseCommand('空拍環繞 15 秒').ops[0].drone, 'orbitRise');
assert.equal(parseCommand('空拍環繞 15 秒').ops[0].seconds, 15);
assert.equal(parseCommand('鏡頭飛越車站').ops[0].drone, 'flyover');
assert.equal(parseCommand('無人機俯衝').ops[0].drone, 'dive');
assert.equal(parseCommand('鏡頭推軌 10 秒').ops[0].move, 'dolly');

console.log('studio-set: ok');
